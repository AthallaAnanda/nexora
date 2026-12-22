package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/discovery"
)

type discoverySearch struct {
	run            pgtype.UUID
	filters        discovery.Filters
	from, through  pgtype.Date
	groups         [][]string
	exclusions     []string
	page           int
	semanticStatus string
}

func (h *Handler) searchDiscovery(w http.ResponseWriter, r *http.Request) {
	var pending *discoverySearch
	var searchWorkspace pgtype.UUID
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		text := query.Get("q")
		if !validDiscoveryText(text) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var anchor string
		err := tx.QueryRow(ctx, `SELECT to_char(through_date,'YYYY-MM-DD') FROM analysis_runs a
			WHERE workspace_id=$1 AND id=$2 AND status='completed' AND scope IN ('market','combined')`,
			workspace, run).Scan(&anchor)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		day, err := time.Parse(time.DateOnly, anchor)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		filters := discovery.Interpret(text, day)
		for key, field := range map[string]*string{
			"terms": &filters.Terms, "exclude": &filters.Exclude, "from": &filters.From, "through": &filters.Through,
			"platform": &filters.Platform, "intent": &filters.Intent, "matching": &filters.Matching, "assignment_status": &filters.Assignment,
		} {
			if query.Has(key) {
				*field = strings.TrimSpace(query.Get(key))
			}
		}
		if !validDiscoveryText(filters.Terms) || !validDiscoveryText(filters.Exclude) ||
			!slices.Contains([]string{"alias", "keyword", "hybrid"}, filters.Matching) ||
			(filters.Intent != "" && !discoveryIntent(filters.Intent)) ||
			!slices.Contains([]string{"", "x", "tiktok", "instagram", "youtube"}, filters.Platform) ||
			!slices.Contains([]string{"", "unassigned", "assigned", "needs_reassignment", "closed"}, filters.Assignment) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if query.Has("include_inactive") {
			filters.IncludeInactive, err = strconv.ParseBool(query.Get("include_inactive"))
			if err != nil {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		from, fromValid := discoveryDate(filters.From)
		through, throughValid := discoveryDate(filters.Through)
		if !fromValid || !throughValid || (from.Valid && through.Valid && through.Time.Before(from.Time)) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		page := 1
		if query.Has("page") {
			page, err = strconv.Atoi(query.Get("page"))
			if err != nil || page < 1 || page > 500 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		expand := filters.Matching != "keyword"
		groups := discovery.Groups(filters.Terms, expand)
		if len(groups) > 16 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		search := discoverySearch{
			run: run, filters: filters, from: from, through: through, groups: groups,
			exclusions: discovery.Exclusions(filters.Exclude, expand), page: page, semanticStatus: "not_requested",
		}
		if filters.Matching == "hybrid" && len(groups) > 0 {
			ready, err := discoveryQueryIndexReady(ctx, tx, workspace, run, h.discoveryEmbeddingModel())
			if err != nil {
				analysisReply(w, err, nil)
				return
			}
			if ready && h.discoveryEmbeddingModel() != "" {
				pending = &search
				searchWorkspace = workspace
				return
			}
			search.semanticStatus = "index_unavailable"
		}
		writeDiscoverySearch(w, r, tx, workspace, search, nil)
	})
	if pending == nil {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	vector, err := h.embedder.EmbedQuery(ctx, searchWorkspace.String()+"/"+pending.run.String(), pending.filters.Terms)
	cancel()
	if err == nil {
		pending.semanticStatus = "available"
	} else {
		pending.semanticStatus = "provider_unavailable"
		vector = nil
	}
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		if vector != nil {
			ready, err := discoveryQueryIndexReady(r.Context(), tx, workspace, pending.run, h.discoveryEmbeddingModel())
			if err != nil {
				analysisReply(w, err, nil)
				return
			}
			if !ready {
				pending.semanticStatus = "index_unavailable"
				vector = nil
			}
		}
		writeDiscoverySearch(w, r, tx, workspace, *pending, vector)
	})
}

func writeDiscoverySearch(w http.ResponseWriter, r *http.Request, tx pgx.Tx, workspace pgtype.UUID, search discoverySearch, vector []float32) {
	var raw json.RawMessage
	err := tx.QueryRow(r.Context(), discovery.SearchSQL, workspace, search.run, search.from, search.through,
		search.filters.Platform, search.groups, search.exclusions, search.filters.Intent, search.filters.IncludeInactive,
		(search.page-1)*20, search.filters.Assignment, vector, discovery.MinimumSimilarity).Scan(&raw)
	if err != nil {
		analysisReply(w, err, nil)
		return
	}
	method := discovery.MethodVersion
	if search.semanticStatus == "available" {
		method = discovery.HybridMethodVersion
	}
	w.Header().Set("Cache-Control", "no-store")
	writeCatalogJSON(w, http.StatusOK, struct {
		WorkspaceID    string            `json:"workspace_id"`
		Filters        discovery.Filters `json:"filters"`
		Method         string            `json:"method"`
		SemanticStatus string            `json:"semantic_status"`
		Page           int               `json:"page"`
		Result         json.RawMessage   `json:"result"`
	}{workspace.String(), search.filters, method, search.semanticStatus, search.page, raw})
}

func validDiscoveryText(value string) bool {
	return utf8.RuneCountInString(value) <= 160 && !strings.ContainsAny(value, "\x00\r\n")
}

func discoveryDate(value string) (pgtype.Date, bool) {
	if value == "" {
		return pgtype.Date{}, true
	}
	date, err := time.Parse(time.DateOnly, value)
	return pgtype.Date{Time: date, Valid: err == nil}, err == nil
}

func discoveryIntent(value string) bool {
	return slices.Contains([]string{"service", "purchase", "consideration", "promotion", "inactive"}, value)
}

func (h *Handler) reviewDiscoveryIntent(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		evidence, parseErr := strconv.ParseInt(chi.URLParam(r, "evidenceId"), 10, 64)
		if !valid || parseErr != nil || evidence < 1 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Revision *int   `json:"revision"`
			Intent   string `json:"intent"`
			Reason   string `json:"reason"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		body.Reason = strings.TrimSpace(body.Reason)
		if body.Revision == nil || *body.Revision < 0 || *body.Revision > 2147483646 || !discoveryIntent(body.Intent) ||
			body.Reason == "" || utf8.RuneCountInString(body.Reason) > 300 || strings.ContainsRune(body.Reason, 0) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var platform, sourceKey, reference string
		var sourceGeneration int64
		var revision int
		err := tx.QueryRow(ctx, `SELECT e.platform,e.source_key,e.source_generation,e.reference,coalesce((
			SELECT max(v.revision) FROM discovery_intent_reviews v
			WHERE v.workspace_id=e.workspace_id AND v.platform=e.platform AND v.source_key=e.source_key
			  AND v.source_generation=e.source_generation AND v.reference=e.reference),0)
			FROM analysis_runs a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
			WHERE a.workspace_id=$1 AND a.id=$2 AND e.id=$3 AND a.status='completed' AND a.scope IN ('market','combined')
			  AND e.kind='mention' AND e.happened_on BETWEEN a.from_date AND a.through_date
			  AND e.body ~ '[^[:space:]]' AND `+analysisVisibility, workspace, run, evidence).
			Scan(&platform, &sourceKey, &sourceGeneration, &reference, &revision)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if revision != *body.Revision {
			fail(w, http.StatusConflict, "DISCOVERY_STALE_REVISION")
			return
		}
		err = tx.QueryRow(ctx, `INSERT INTO discovery_intent_reviews
			(workspace_id,platform,source_key,source_generation,reference,revision,intent,reason,actor_id)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,current_setting('nexora.user_id')::uuid)
			ON CONFLICT DO NOTHING RETURNING revision`, workspace, platform, sourceKey, sourceGeneration, reference,
			revision+1, body.Intent, body.Reason).Scan(&revision)
		if err == nil {
			err = tx.Commit(ctx)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "DISCOVERY_STALE_REVISION")
			return
		}
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, map[string]int{"revision": revision})
	})
}
