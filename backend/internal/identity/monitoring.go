package identity

import (
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type monitoringRule struct {
	ID        pgtype.UUID `json:"id"`
	BrandID   pgtype.UUID `json:"brand_id"`
	ProductID pgtype.UUID `json:"product_id"`
	Kind      string      `json:"kind"`
	Platform  string      `json:"platform"`
	Term      string      `json:"term"`
	Active    bool        `json:"active"`
	Revision  int64       `json:"revision"`
}

type monitoringInput struct {
	ID        string `json:"id"`
	BrandID   string `json:"brand_id"`
	ProductID string `json:"product_id"`
	Kind      string `json:"kind"`
	Platform  string `json:"platform"`
	Term      string `json:"term"`
	Active    *bool  `json:"active"`
	Revision  int64  `json:"revision"`
}

var hashtagPattern = regexp.MustCompile(`^#[\pL\pM\pN_]+$`)
var handlePattern = regexp.MustCompile(`^@[\pL\pM\pN_.-]+$`)

func (input monitoringInput) rule() (monitoringRule, bool) {
	id, idOK := parseCatalogID(input.ID)
	brandID, brandOK := parseCatalogID(input.BrandID)
	if !idOK || !brandOK || input.Active == nil {
		return monitoringRule{}, false
	}
	var productID pgtype.UUID
	if input.ProductID != "" {
		var ok bool
		if productID, ok = parseCatalogID(input.ProductID); !ok {
			return monitoringRule{}, false
		}
	}
	switch input.Platform {
	case "instagram", "tiktok", "x", "youtube":
	default:
		return monitoringRule{}, false
	}
	term := strings.ToLower(strings.Join(strings.Fields(input.Term), " "))
	switch input.Kind {
	case "keyword":
	case "hashtag":
		term = "#" + strings.TrimPrefix(term, "#")
		if !hashtagPattern.MatchString(term) {
			return monitoringRule{}, false
		}
	case "account":
		term = "@" + strings.TrimPrefix(term, "@")
		if !handlePattern.MatchString(term) {
			return monitoringRule{}, false
		}
	default:
		return monitoringRule{}, false
	}
	if !validCatalogName(term) {
		return monitoringRule{}, false
	}
	return monitoringRule{
		ID: id, BrandID: brandID, ProductID: productID, Kind: input.Kind,
		Platform: input.Platform, Term: term, Active: *input.Active, Revision: input.Revision,
	}, true
}

func (h *Handler) listMonitoringRules(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		rows, err := q.ListMonitoringRules(ctx, workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		targets, err := q.ListMonitoringCompetitorTargets(ctx, workspaceID)
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		grouped := make(map[pgtype.UUID][]monitoringCompetitorTarget)
		for _, target := range targets {
			grouped[target.RuleID] = append(grouped[target.RuleID], monitoringCompetitorTarget{
				CompetitorID: target.CompetitorID, CompetitorProductID: target.CompetitorProductID,
				CompetitorName: target.CompetitorName, ProductName: target.ProductName, Available: target.Available,
			})
		}
		type ruleWithTargets struct {
			monitoringRule
			CompetitorTargets []monitoringCompetitorTarget `json:"competitor_targets"`
		}
		result := make([]ruleWithTargets, 0, len(rows))
		for _, row := range rows {
			items := grouped[row.ID]
			if items == nil {
				items = []monitoringCompetitorTarget{}
			}
			result = append(result, ruleWithTargets{monitoringRule: monitoringRule(row), CompetitorTargets: items})
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createMonitoringRule(w http.ResponseWriter, r *http.Request) {
	h.saveMonitoringRule(w, r, true)
}

func (h *Handler) updateMonitoringRule(w http.ResponseWriter, r *http.Request) {
	h.saveMonitoringRule(w, r, false)
}

func (h *Handler) saveMonitoringRule(w http.ResponseWriter, r *http.Request, create bool) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var input monitoringInput
		if !decodeWorkspaceRequest(w, r, &input) {
			return
		}
		if !create {
			input.ID = chi.URLParam(r, "ruleId")
		}
		rule, valid := input.rule()
		if !valid || (!create && rule.Revision < 1) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		var err error
		if rule.ProductID.Valid {
			_, err = q.LockMonitoringProduct(ctx, platformdb.LockMonitoringProductParams{
				WorkspaceID: workspaceID, BrandID: rule.BrandID, ID: rule.ProductID,
			})
		} else {
			_, err = q.GetCatalogBrand(ctx, platformdb.GetCatalogBrandParams{WorkspaceID: workspaceID, ID: rule.BrandID})
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}

		var result monitoringRule
		status := http.StatusCreated
		if create {
			var row platformdb.InsertMonitoringRuleRow
			row, err = q.InsertMonitoringRule(ctx, platformdb.InsertMonitoringRuleParams{
				WorkspaceID: workspaceID, ID: rule.ID, BrandID: rule.BrandID, ProductID: rule.ProductID,
				Kind: rule.Kind, Platform: rule.Platform, Term: rule.Term, Active: rule.Active,
			})
			result = monitoringRule(row)
		} else {
			var row platformdb.UpdateMonitoringRuleRow
			row, err = q.UpdateMonitoringRule(ctx, platformdb.UpdateMonitoringRuleParams{
				WorkspaceID: workspaceID, ID: rule.ID, BrandID: rule.BrandID, ProductID: rule.ProductID,
				Kind: rule.Kind, Platform: rule.Platform, Term: rule.Term, Active: rule.Active, ExpectedRevision: rule.Revision,
			})
			result, status = monitoringRule(row), http.StatusOK
		}
		if errors.Is(err, pgx.ErrNoRows) {
			existing, lookupErr := q.GetMonitoringRule(ctx, platformdb.GetMonitoringRuleParams{WorkspaceID: workspaceID, ID: rule.ID})
			switch {
			case create && errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case lookupErr != nil:
				catalogWriteFailure(w, lookupErr)
			case !create:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			default:
				rule.Revision = existing.Revision
				if monitoringRule(existing) != rule {
					fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
				} else {
					writeCatalogJSON(w, http.StatusOK, monitoringRule(existing))
				}
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			var postgres *pgconn.PgError
			if errors.As(err, &postgres) && postgres.ConstraintName == "monitoring_rules_unique_target" {
				fail(w, http.StatusConflict, "MONITORING_RULE_EXISTS")
			} else {
				catalogWriteFailure(w, err)
			}
			return
		}
		writeCatalogJSON(w, status, result)
	})
}

func (h *Handler) archiveMonitoringRule(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "ruleId"))
		revision, err := strconv.ParseInt(r.URL.Query().Get("revision"), 10, 64)
		if !valid || err != nil || revision < 1 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		count, err := q.ArchiveMonitoringRule(ctx, platformdb.ArchiveMonitoringRuleParams{
			WorkspaceID: workspaceID, ID: id, ExpectedRevision: revision,
		})
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if count == 0 {
			_, err := q.GetMonitoringRule(ctx, platformdb.GetMonitoringRuleParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case err != nil:
				catalogWriteFailure(w, err)
			default:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			}
			return
		}
		if err := tx.Commit(ctx); err != nil {
			catalogWriteFailure(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
