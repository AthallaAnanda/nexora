package identity

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type monitoringCompetitorTarget struct {
	CompetitorID        pgtype.UUID `json:"competitor_id"`
	CompetitorProductID pgtype.UUID `json:"competitor_product_id"`
	CompetitorName      string      `json:"competitor_name"`
	ProductName         string      `json:"product_name"`
	Available           bool        `json:"available"`
}

func (h *Handler) updateMonitoringCompetitorTargets(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		ruleID, valid := parseCatalogID(chi.URLParam(r, "ruleId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Revision int64 `json:"revision"`
			Targets  []struct {
				CompetitorID        string `json:"competitor_id"`
				CompetitorProductID string `json:"competitor_product_id"`
			} `json:"targets"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Revision < 1 || body.Targets == nil || len(body.Targets) > 25 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		targets := make([]platformdb.InsertMonitoringCompetitorTargetParams, 0, len(body.Targets))
		seen := make(map[platformdb.InsertMonitoringCompetitorTargetParams]bool, len(body.Targets))
		for _, item := range body.Targets {
			competitorID, valid := parseCatalogID(item.CompetitorID)
			if !valid {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			target := platformdb.InsertMonitoringCompetitorTargetParams{
				WorkspaceID: workspaceID, RuleID: ruleID, CompetitorID: competitorID,
			}
			var err error
			if item.CompetitorProductID == "" {
				_, err = q.GetCatalogCompetitor(ctx, platformdb.GetCatalogCompetitorParams{WorkspaceID: workspaceID, ID: competitorID})
			} else {
				productID, valid := parseCatalogID(item.CompetitorProductID)
				if !valid {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				target.CompetitorProductID = productID
				var product platformdb.GetCatalogCompetitorProductRow
				product, err = q.GetCatalogCompetitorProduct(ctx, platformdb.GetCatalogCompetitorProductParams{WorkspaceID: workspaceID, ID: productID})
				if err == nil && product.CompetitorID != competitorID {
					err = pgx.ErrNoRows
				}
				if err == nil {
					_, err = q.LockActiveCompetitorProduct(ctx, platformdb.LockActiveCompetitorProductParams{WorkspaceID: workspaceID, ID: productID})
				}
			}
			if errors.Is(err, pgx.ErrNoRows) {
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				return
			}
			if err != nil {
				catalogWriteFailure(w, err)
				return
			}
			if seen[target] {
				fail(w, http.StatusBadRequest, "DUPLICATE_TARGET")
				return
			}
			seen[target] = true
			targets = append(targets, target)
		}

		revision, err := q.LockMonitoringRuleRevision(ctx, platformdb.LockMonitoringRuleRevisionParams{WorkspaceID: workspaceID, ID: ruleID})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if revision != body.Revision {
			fail(w, http.StatusConflict, "REVISION_CONFLICT")
			return
		}
		if err := q.ClearMonitoringCompetitorTargets(ctx, platformdb.ClearMonitoringCompetitorTargetsParams{
			WorkspaceID: workspaceID, RuleID: ruleID,
		}); err != nil {
			catalogWriteFailure(w, err)
			return
		}
		for _, target := range targets {
			if err := q.InsertMonitoringCompetitorTarget(ctx, target); err != nil {
				catalogWriteFailure(w, err)
				return
			}
		}
		if _, err := q.AdvanceMonitoringRuleRevision(ctx, platformdb.AdvanceMonitoringRuleRevisionParams{
			WorkspaceID: workspaceID, ID: ruleID,
		}); err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			catalogWriteFailure(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
