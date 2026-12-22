package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type catalogStore struct {
	ID       pgtype.UUID `json:"id"`
	Name     string      `json:"name"`
	Platform string      `json:"platform"`
	Status   string      `json:"status"`
	Revision int64       `json:"revision"`
}

func (h *Handler) listStores(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListCatalogStores(r.Context(), workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "STORES_UNAVAILABLE")
			return
		}
		result := make([]catalogStore, 0, len(rows))
		for _, row := range rows {
			result = append(result, catalogStore(row))
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createStore(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			ID       string `json:"id"`
			Name     string `json:"name"`
			Platform string `json:"platform"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		var id pgtype.UUID
		name := strings.TrimSpace(body.Name)
		if id.Scan(body.ID) != nil || !id.Valid || id.Bytes == [16]byte{} ||
			!validCatalogName(name) || !validStorePlatform(body.Platform) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.InsertCatalogStore(ctx, platformdb.InsertCatalogStoreParams{
			WorkspaceID: workspaceID, ID: id, Name: name, Platform: body.Platform,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			existing, err := q.GetCatalogStore(ctx, platformdb.GetCatalogStoreParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case err != nil:
				fail(w, http.StatusServiceUnavailable, "STORES_UNAVAILABLE")
			case existing.Name != name || existing.Platform != body.Platform:
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			default:
				writeCatalogJSON(w, http.StatusOK, catalogStore(existing))
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		writeCatalogJSON(w, http.StatusCreated, catalogStore(row))
	})
}

func (h *Handler) updateStore(w http.ResponseWriter, r *http.Request) {
	h.mutateStore(w, r, false)
}

func (h *Handler) archiveStore(w http.ResponseWriter, r *http.Request) {
	h.mutateStore(w, r, true)
}

func (h *Handler) mutateStore(w http.ResponseWriter, r *http.Request, archive bool) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var id pgtype.UUID
		if id.Scan(chi.URLParam(r, "storeId")) != nil || !id.Valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		input := platformdb.UpdateCatalogStoreParams{WorkspaceID: workspaceID, ID: id}
		if archive {
			revision, err := strconv.ParseInt(r.URL.Query().Get("revision"), 10, 64)
			if err != nil || revision < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			input.ExpectedRevision = revision
			input.Status = pgtype.Text{String: "archived", Valid: true}
		} else {
			var body struct {
				Name     *string `json:"name"`
				Platform *string `json:"platform"`
				Status   *string `json:"status"`
				Revision int64   `json:"revision"`
			}
			if !decodeWorkspaceRequest(w, r, &body) {
				return
			}
			if body.Revision < 1 || (body.Name == nil && body.Platform == nil && body.Status == nil) {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			input.ExpectedRevision = body.Revision
			if body.Name != nil {
				name := strings.TrimSpace(*body.Name)
				if !validCatalogName(name) {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				input.Name = pgtype.Text{String: name, Valid: true}
			}
			if body.Platform != nil {
				if !validStorePlatform(*body.Platform) {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				input.Platform = pgtype.Text{String: *body.Platform, Valid: true}
			}
			if body.Status != nil {
				if *body.Status != "active" && *body.Status != "paused" {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				input.Status = pgtype.Text{String: *body.Status, Valid: true}
			}
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.UpdateCatalogStore(ctx, input)
		if errors.Is(err, pgx.ErrNoRows) {
			_, err := q.GetCatalogStore(ctx, platformdb.GetCatalogStoreParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case err != nil:
				fail(w, http.StatusServiceUnavailable, "STORES_UNAVAILABLE")
			default:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if archive {
			w.WriteHeader(http.StatusNoContent)
		} else {
			writeCatalogJSON(w, http.StatusOK, catalogStore(row))
		}
	})
}

func validCatalogName(name string) bool {
	return name != "" && utf8.RuneCountInString(name) <= 100 && !strings.ContainsRune(name, 0)
}

func validStorePlatform(platform string) bool {
	switch platform {
	case "shopee", "tiktok_shop", "tokopedia", "instagram", "website":
		return true
	default:
		return false
	}
}

func writeCatalogJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
