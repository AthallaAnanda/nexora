package identity

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type sourceReview struct {
	ID          string    `json:"id"`
	ListingID   string    `json:"listing_id"`
	PublishedAt time.Time `json:"published_at"`
	Hidden      bool      `json:"hidden"`
	Rating      *int      `json:"rating"`
	Text        string    `json:"text,omitempty"`
}

func (h *Handler) previewSourceReviews(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		profile, ok := h.sourceProfile(workspaceID, chi.URLParam(r, "profile"))
		if !ok || !profile.ReviewPreview {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		payload, err := h.queries.WithTx(tx).PreviewSourceReviews(r.Context(), platformdb.PreviewSourceReviewsParams{
			WorkspaceID: workspaceID, Profile: profile.ID, Binding: profile.Binding,
		})
		if !sourceQueryOK(w, err) {
			return
		}
		reviews, err := projectSourceReviews(payload)
		if !sourceQueryOK(w, err) {
			return
		}
		writeCatalogJSON(w, http.StatusOK, reviews)
	})
}

func projectSourceReviews(payload []byte) ([]sourceReview, error) {
	var fields []struct {
		ID          string          `json:"source_review_id"`
		ListingID   json.RawMessage `json:"source_listing_id"`
		PublishedAt time.Time       `json:"published_at"`
		Hidden      bool            `json:"hidden"`
		Rating      *int            `json:"rating"`
		Text        string          `json:"text"`
	}
	if err := json.Unmarshal(payload, &fields); err != nil {
		return nil, err
	}
	result := make([]sourceReview, 0, len(fields))
	for _, row := range fields {
		review := sourceReview{ID: row.ID, PublishedAt: row.PublishedAt, Hidden: row.Hidden}
		if err := json.Unmarshal(row.ListingID, &review.ListingID); err != nil {
			// Native Shopee records store the listing identifier as a JSON number.
			id, parseErr := strconv.ParseUint(string(row.ListingID), 10, 64)
			if parseErr != nil {
				return nil, parseErr
			}
			review.ListingID = strconv.FormatUint(id, 10)
		}
		if !row.Hidden {
			review.Text = row.Text
			if row.Rating != nil && *row.Rating >= 1 && *row.Rating <= 5 {
				review.Rating = row.Rating
			}
		}
		result = append(result, review)
	}
	return result, nil
}
