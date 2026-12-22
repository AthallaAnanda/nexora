package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/reporting"
)

type reportFilterInput struct {
	Run     string `json:"run_id"`
	Product string `json:"product_id,omitempty"`
	Store   string `json:"store_id,omitempty"`
}

func (input reportFilterInput) parse() (reporting.Filter, bool) {
	run, valid := parseCatalogID(input.Run)
	product, validProduct := parseCatalogID(input.Product)
	store, validStore := parseCatalogID(input.Store)
	return reporting.Filter{Run: run, Product: product, Store: store},
		valid && (input.Product == "" || validProduct) && (input.Store == "" || validStore)
}

func reportReply(w http.ResponseWriter, err error, raw json.RawMessage) {
	switch {
	case errors.Is(err, reporting.ErrInvalidFilters):
		fail(w, http.StatusBadRequest, "INVALID_REPORT_FILTER")
	case analysisWriteError(w, err):
	default:
		analysisReply(w, err, raw)
	}
}

func (h *Handler) getStoreReport(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		query := r.URL.Query()
		filter, valid := (reportFilterInput{query.Get("run_id"), query.Get("product_id"), query.Get("store_id")}).parse()
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_REPORT_FILTER")
			return
		}
		raw, err := reporting.Comparison(r.Context(), tx, workspace, filter)
		reportReply(w, err, raw)
	})
}

func (h *Handler) listReportViews(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH views AS (
			SELECT v.id,v.name,v.run_id,v.product_id,v.store_id,v.created_at,a.scope,
				a.status='completed' AND `+analysisVisibility+` AS accessible
			FROM workspace_report_views v JOIN analysis_runs a ON a.workspace_id=v.workspace_id AND a.id=v.run_id
			WHERE v.workspace_id=$1
		) SELECT coalesce(jsonb_agg(CASE WHEN accessible THEN to_jsonb(views) ELSE
			jsonb_build_object('id',id,'accessible',false) END ORDER BY created_at DESC,id),'[]') FROM views`, workspace).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) saveReportView(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		var body struct {
			reportFilterInput
			ID   string `json:"id"`
			Name string `json:"name"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, validID := parseCatalogID(body.ID)
		filter, valid := body.parse()
		name := strings.TrimSpace(body.Name)
		if !validID || !valid || !decisionText(name, 100) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		if _, err := reporting.Comparison(ctx, tx, workspace, filter); err != nil {
			reportReply(w, err, nil)
			return
		}
		tag, err := tx.Exec(ctx, `INSERT INTO workspace_report_views(workspace_id,id,actor_id,run_id,product_id,store_id,name)
			VALUES ($1,$2,current_setting('nexora.user_id')::uuid,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
			workspace, id, filter.Run, filter.Product, filter.Store, name)
		if err == nil && tag.RowsAffected() == 0 {
			var same bool
			err = tx.QueryRow(ctx, `SELECT (run_id,product_id,store_id,name) IS NOT DISTINCT FROM ($3::uuid,$4::uuid,$5::uuid,$6::text)
				FROM workspace_report_views WHERE workspace_id=$1 AND id=$2`, workspace, id, filter.Run, filter.Product, filter.Store, name).Scan(&same)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && !same) {
				fail(w, http.StatusConflict, "REPORT_ID_CONFLICT")
				return
			}
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		raw, _ := json.Marshal(map[string]string{"id": id.String()})
		reportReply(w, err, raw)
	})
}

func (h *Handler) removeReportView(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "viewId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		_, err := tx.Exec(ctx, `DELETE FROM workspace_report_views WHERE workspace_id=$1 AND id=$2`, workspace, id)
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
