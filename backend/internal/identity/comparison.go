package identity

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type productComparison struct {
	DefaultCompetitorProductID pgtype.UUID        `json:"default_competitor_product_id"`
	DefaultStatus              string             `json:"default_status"`
	Revision                   int64              `json:"revision"`
	Selected                   *competitorProduct `json:"selected"`
}

func (h *Handler) getProductComparison(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, _ pgx.Tx, workspaceID, productID pgtype.UUID) {
		ctx := r.Context()
		current, err := q.GetCatalogProductComparison(ctx, platformdb.GetCatalogProductComparisonParams{
			WorkspaceID: workspaceID, ProductID: productID,
		})
		result := productComparison{DefaultStatus: "not_configured"}
		if err == nil {
			result.Revision, result.DefaultCompetitorProductID = current.Revision, current.CompetitorProductID
			item, err := q.GetCatalogCompetitorProduct(ctx, platformdb.GetCatalogCompetitorProductParams{WorkspaceID: workspaceID, ID: current.CompetitorProductID})
			if err != nil {
				catalogWriteFailure(w, err)
				return
			}
			if item.ArchivedAt.Valid {
				result.DefaultStatus = "archived"
			} else {
				result.DefaultStatus = "active"
				result.Selected = &competitorProduct{
					ID: item.ID, CompetitorID: item.CompetitorID, Name: item.Name, Category: item.Category, Revision: item.Revision,
				}
			}
		} else if !errors.Is(err, pgx.ErrNoRows) {
			catalogWriteFailure(w, err)
			return
		}

		if raw := r.URL.Query().Get("competitor_product_id"); raw != "" {
			id, valid := parseCatalogID(raw)
			if !valid {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			item, err := q.GetCatalogCompetitorProduct(ctx, platformdb.GetCatalogCompetitorProductParams{WorkspaceID: workspaceID, ID: id})
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && item.ArchivedAt.Valid) {
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				return
			}
			if err != nil {
				catalogWriteFailure(w, err)
				return
			}
			result.Selected = &competitorProduct{
				ID: item.ID, CompetitorID: item.CompetitorID, Name: item.Name, Category: item.Category, Revision: item.Revision,
			}
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) saveProductComparison(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, tx pgx.Tx, workspaceID, productID pgtype.UUID) {
		var body struct {
			CompetitorProductID string `json:"competitor_product_id"`
			Revision            *int64 `json:"revision"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, valid := parseCatalogID(body.CompetitorProductID)
		if !valid || body.Revision == nil || *body.Revision < 0 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}

		ctx := r.Context()
		peerRevision, err := q.LockActiveCompetitorProduct(ctx, platformdb.LockActiveCompetitorProductParams{WorkspaceID: workspaceID, ID: id})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		_, err = q.SaveCatalogProductComparison(ctx, platformdb.SaveCatalogProductComparisonParams{
			WorkspaceID: workspaceID, ProductID: productID, CompetitorProductID: id,
			CompetitorProductRevision: peerRevision, ExpectedRevision: *body.Revision,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "REVISION_CONFLICT")
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
