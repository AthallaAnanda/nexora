package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func insightProduct(items []analysis.InsightProduct, id string) *analysis.InsightProduct {
	for _, item := range items {
		if item.ID == id {
			return &item
		}
	}
	return nil
}

var errInvalidInsightScope = errors.New("invalid insight scope")

func buildWorkspaceInsight(ctx context.Context, tx pgx.Tx, workspace, run pgtype.UUID, scope analysis.InsightContext, cfg analysis.InsightConfig) (analysis.InsightReport, error) {
	productID, valid := parseCatalogID(cfg.Product)
	product := insightProduct(scope.Products, productID.String())
	if !valid || product == nil {
		return analysis.InsightReport{}, errInvalidInsightScope
	}
	cfg.Product = product.ID
	var competitorID, storeID pgtype.UUID
	var peer *analysis.InsightProduct
	var store *analysis.InsightStore
	switch cfg.Template {
	case "product-complaints":
		valid = cfg.Competitor == "" && ((cfg.Kind == "mention" && scope.Run.Scope != "business" && cfg.Store == "") ||
			(cfg.Kind == "review" && scope.Run.Scope != "market"))
		if valid && cfg.Store != "" {
			storeID, valid = parseCatalogID(cfg.Store)
			for _, entry := range scope.Stores {
				if entry.ID == storeID.String() && (cfg.Platform == "" || entry.Platform == cfg.Platform) {
					store = &entry
					cfg.Store = entry.ID
					break
				}
			}
			valid = valid && store != nil
		}
	case "competitor-comparison":
		if cfg.Competitor == "" && product.DefaultPeer != nil {
			cfg.Competitor = *product.DefaultPeer
		}
		competitorID, valid = parseCatalogID(cfg.Competitor)
		peer = insightProduct(scope.Competitors, competitorID.String())
		valid = valid && peer != nil && cfg.Kind == "" && cfg.Store == "" && scope.Run.Scope != "business"
		if valid {
			cfg.Competitor = peer.ID
		}
	case "variant-opportunities":
		valid = cfg.Competitor == "" && cfg.Kind == "" && cfg.Store == "" && scope.Run.Scope != "business"
	default:
		valid = false
	}
	platforms := trendPlatforms
	if cfg.Kind == "review" {
		platforms = []string{"shopee", "tiktok_shop", "tokopedia"}
	}
	if !valid || (cfg.Platform != "" && !slices.Contains(platforms, cfg.Platform)) {
		return analysis.InsightReport{}, errInvalidInsightScope
	}

	return analysis.BuildInsight(ctx, tx, workspace, run, productID, competitorID, storeID, scope, *product, peer, store, cfg)
}

func (h *Handler) analysisInsights(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		var raw json.RawMessage
		if err := tx.QueryRow(ctx, analysis.InsightContextSQL, workspace, run).Scan(&raw); err != nil {
			analysisReply(w, err, nil)
			return
		}
		query := r.URL.Query()
		cfg := analysis.InsightConfig{Template: query.Get("template"), Product: query.Get("product"),
			Competitor: query.Get("competitor_product"), Kind: query.Get("kind"), Platform: query.Get("platform"), Store: query.Get("store")}
		if cfg.Template == "" && r.Method == http.MethodGet {
			analysisReply(w, nil, raw)
			return
		}
		var scope analysis.InsightContext
		if err := json.Unmarshal(raw, &scope); err != nil {
			analysisReply(w, err, nil)
			return
		}
		report, err := buildWorkspaceInsight(ctx, tx, workspace, run, scope, cfg)
		if errors.Is(err, errInvalidInsightScope) {
			fail(w, http.StatusBadRequest, "INVALID_INSIGHT_SCOPE")
			return
		}
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		cfg = report.Configuration
		result, err := json.Marshal(report)
		if err != nil || r.Method == http.MethodGet {
			analysisReply(w, err, result)
			return
		}
		var body struct{ ID string }
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, valid := parseCatalogID(body.ID)
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		configuration, _ := json.Marshal(cfg)
		tag, err := tx.Exec(ctx, `INSERT INTO analysis_saved_insights (workspace_id,run_id,id,actor_id,template,configuration,result)
			VALUES ($1,$2,$3,current_setting('nexora.user_id')::uuid,$4,$5::jsonb,$6::jsonb)
			ON CONFLICT (workspace_id,id) DO NOTHING`, workspace, run, id, cfg.Template, configuration, result)
		if err == nil && tag.RowsAffected() == 0 {
			var identical bool
			err = tx.QueryRow(ctx, `SELECT run_id=$2 AND actor_id=current_setting('nexora.user_id')::uuid AND configuration=$4::jsonb
				FROM analysis_saved_insights WHERE workspace_id=$1 AND id=$3`, workspace, run, id, configuration).Scan(&identical)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && !identical) {
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
				return
			}
		}
		if err == nil {
			err = tx.QueryRow(ctx, analysis.SavedInsightSQL, workspace, id).Scan(&raw)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		analysisReply(w, err, raw)
	})
}

func (h *Handler) listSavedInsights(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		var before int64
		if cursor := r.URL.Query().Get("before"); cursor != "" {
			var err error
			before, err = strconv.ParseInt(cursor, 10, 64)
			if err != nil || before <= 0 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.SavedInsightsSQL, workspace, before).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) getSavedInsight(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "insightId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.SavedInsightSQL, workspace, id).Scan(&raw)
		analysisReply(w, err, raw)
	})
}
