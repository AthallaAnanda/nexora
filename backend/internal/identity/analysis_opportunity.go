package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func opportunityScope(query url.Values, read bool) (pgtype.UUID, string, []byte, bool) {
	rawProduct, rawAmount := query.Get("product"), query.Get("amount_ml")
	product, valid := parseCatalogID(rawProduct)
	amount := rawAmount
	if strings.Contains(amount, ".") {
		amount = strings.TrimRight(strings.TrimRight(amount, "0"), ".")
	}
	filter, validFilter := parseTrendEvidenceFilter(query)
	platform, reviewPlatform := query.Get("platform"), query.Get("review_platform")
	if (!valid && !(read && rawProduct == "")) || !validFilter ||
		((!packagingAmount.MatchString(rawAmount) || amount == "0") && !(read && rawAmount == "")) ||
		(filter != nil && filter.Topic != "") || (platform != "" && !slices.Contains(trendPlatforms, platform)) ||
		(reviewPlatform != "" && !slices.Contains([]string{"shopee", "tiktok_shop", "tokopedia"}, reviewPlatform)) {
		return product, "", nil, false
	}
	if amount == "" {
		amount = "0"
	}
	values := map[string]string{}
	if platform != "" {
		values["platform"] = platform
	}
	if reviewPlatform != "" {
		values["review_platform"] = reviewPlatform
	}
	if filter != nil && filter.Rule != "" {
		values["rule"] = filter.Rule
	}
	if filter != nil && filter.ExcludeThread != "" {
		values["exclude_thread"] = filter.ExcludeThread
		values["exclude_thread_platform"] = filter.ExcludePlatform
	}
	payload, _ := json.Marshal(values)
	return product, amount, payload, true
}

func (h *Handler) analysisOpportunity(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		product, amount, filters, valid := opportunityScope(r.URL.Query(), r.Method == http.MethodGet)
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var raw json.RawMessage
		err := tx.QueryRow(ctx, analysis.OpportunitySQL, workspace, run, product, amount, filters).Scan(&raw)
		if err != nil || r.Method == http.MethodGet {
			analysisReply(w, err, raw)
			return
		}
		var body struct {
			ID     string `json:"id"`
			Action string `json:"action"`
			Reason string `json:"reason"`
			Effort string `json:"effort"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, valid := parseCatalogID(body.ID)
		reason := strings.TrimSpace(body.Reason)
		if !valid || !slices.Contains([]string{"confirm_catalog", "monitor", "resume_review", "save_candidate", "prioritize", "restore_priority"}, body.Action) ||
			(body.Action == "save_candidate" && !slices.Contains([]string{"low", "medium", "high"}, body.Effort)) ||
			(body.Action != "save_candidate" && body.Effort != "") ||
			reason == "" || !utf8.ValidString(reason) || utf8.RuneCountInString(reason) > 500 || strings.ContainsRune(reason, '\x00') {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var snapshot struct {
			Version    *string `json:"version"`
			CanConfirm bool    `json:"can_confirm"`
		}
		if err := json.Unmarshal(raw, &snapshot); err != nil {
			analysisReply(w, err, nil)
			return
		}
		if snapshot.Version == nil || (body.Action == "confirm_catalog" && !snapshot.CanConfirm) {
			fail(w, http.StatusConflict, "CATALOG_REVIEW_UNAVAILABLE")
			return
		}
		if body.Action == "prioritize" || body.Action == "restore_priority" {
			var registered bool
			err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM analysis_opportunity_events
				WHERE workspace_id=$1 AND run_id=$2 AND product_id=$3 AND amount_ml=$4::text::numeric AND filters=$5::jsonb
				  AND action IN ('save_candidate','monitor','resume_review'))`, workspace, run, product, amount, filters).Scan(&registered)
			if err != nil {
				analysisReply(w, err, nil)
				return
			}
			if !registered {
				fail(w, http.StatusConflict, "OPPORTUNITY_NOT_SAVED")
				return
			}
		}
		tag, err := tx.Exec(ctx, `INSERT INTO analysis_opportunity_events (workspace_id,run_id,id,product_id,amount_ml,action,reason,filters,actor_id,effort)
			VALUES ($1,$2,$3,$4,$5::text::numeric,$6,$7,$8::jsonb,current_setting('nexora.user_id')::uuid,nullif($9,''))
			ON CONFLICT (workspace_id,run_id,id) DO NOTHING`, workspace, run, id, product, amount, body.Action, reason, filters, body.Effort)
		if err == nil && tag.RowsAffected() == 0 {
			var identical bool
			err = tx.QueryRow(ctx, `SELECT product_id=$4 AND amount_ml=$5::text::numeric AND action=$6 AND reason=$7 AND filters=$8::jsonb
				AND actor_id=current_setting('nexora.user_id')::uuid AND effort IS NOT DISTINCT FROM nullif($9,'')
				FROM analysis_opportunity_events WHERE workspace_id=$1 AND run_id=$2 AND id=$3`,
				workspace, run, id, product, amount, body.Action, reason, filters, body.Effort).Scan(&identical)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && !identical) {
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
				return
			}
		}
		if err == nil {
			err = tx.QueryRow(ctx, analysis.OpportunitySQL, workspace, run, product, amount, filters).Scan(&raw)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		analysisReply(w, err, raw)
	})
}

func (h *Handler) getOpportunityPriorities(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.OpportunityPrioritiesSQL, workspace, run).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
