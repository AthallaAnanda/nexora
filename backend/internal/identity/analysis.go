package identity

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func analysisReply(w http.ResponseWriter, err error, payload json.RawMessage) {
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
	} else if err != nil {
		fail(w, http.StatusServiceUnavailable, "ANALYSIS_UNAVAILABLE")
	} else {
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, payload)
	}
}

func (h *Handler) analysisCommerceProfiles(workspaceID pgtype.UUID) []analysis.CommerceProfile {
	profiles := []analysis.CommerceProfile{}
	if h.sources != nil {
		for _, profile := range h.sources.List(workspaceID) {
			if profile.CommerceAccount == "" && !(profile.ReviewPreview && profile.Platform != "shopee") {
				continue
			}
			for _, stream := range profile.Streams {
				if stream == "orders" || stream == "returns" || stream == "reconciliation" || stream == "purchase_identity" ||
					stream == "reviews" || (profile.Platform == "shopee" && stream == "catalog") ||
					(stream == "product_content" && profile.ListingReviewProfile != "") {
					profiles = append(profiles, analysis.CommerceProfile{
						ID: profile.ID, Binding: profile.Binding, Account: profile.CommerceAccount, Stream: stream,
						StoreID: profile.CatalogStoreID, OrderProfile: profile.OrderProfile,
						ListingReference: profile.ListingReference, ListingReviewProfile: profile.ListingReviewProfile,
						ListingReviewBinding: profile.ListingReviewBinding, PartnerProductID: profile.PartnerProductID,
					})
				}
			}
		}
	}
	return profiles
}

func (h *Handler) createAnalysisRun(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			ID      string `json:"id"`
			Scope   string `json:"scope"`
			From    string `json:"from_date"`
			Through string `json:"through_date"`
			Period  string `json:"period"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, valid := parseCatalogID(body.ID)
		if !valid || (body.Period != "" && analysisPeriods[body.Period] == 0) ||
			(body.From == "") != (body.Through == "") || (body.Period == "" && body.From == "") ||
			(body.Scope != "business" && body.Scope != "market" && body.Scope != "combined") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "ANALYSIS_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		var receipt analysisPeriod
		var originalScope string
		err := tx.QueryRow(ctx, `SELECT scope,coalesce(relative_period,''),to_char(from_date,'YYYY-MM-DD'),to_char(through_date,'YYYY-MM-DD'),timezone
			FROM analysis_runs WHERE workspace_id=$1 AND id=$2`, workspaceID, id).
			Scan(&originalScope, &receipt.Preset, &receipt.From, &receipt.Through, &receipt.Timezone)
		if err == nil {
			if originalScope != body.Scope || receipt.Preset != body.Period ||
				(body.From != "" && (body.From != receipt.From || body.Through != receipt.Through)) {
				fail(w, http.StatusConflict, "ANALYSIS_REQUEST_CONFLICT")
				return
			}
			writeAnalysisAccepted(w, id, receipt)
			return
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			analysisReply(w, err, nil)
			return
		}
		if body.Period != "" {
			receipt, err = resolveAnalysisPeriod(ctx, tx, workspaceID, body.Period)
			if err != nil {
				analysisReply(w, err, nil)
				return
			}
			if body.From != "" && (body.From != receipt.From || body.Through != receipt.Through) {
				fail(w, http.StatusConflict, "ANALYSIS_PERIOD_CHANGED")
				return
			}
			body.From, body.Through = receipt.From, receipt.Through
		}
		from, fromErr := time.Parse(time.DateOnly, body.From)
		through, throughErr := time.Parse(time.DateOnly, body.Through)
		if fromErr != nil || throughErr != nil || from.Year() < 2 || through.Year() > 9998 ||
			through.Before(from) || through.After(from.AddDate(0, 0, 365)) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		receipt.From, receipt.Through = body.From, body.Through
		err = tx.QueryRow(ctx, `INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,relative_period,quota_month)
			SELECT id,$2,current_setting('nexora.user_id')::uuid,dataset_mode,$3,$4,$5,timezone,nullif($6,''),
			       date_trunc('month',now() AT TIME ZONE timezone)::date
			FROM workspaces WHERE id=$1 ON CONFLICT (workspace_id,id) DO NOTHING RETURNING timezone`,
			workspaceID, id, body.Scope, from, through, body.Period).Scan(&receipt.Timezone)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "ANALYSIS_CONCURRENT_UPDATE")
			return
		}
		if err == nil {
			profiles := analysis.SnapshotProfiles{}
			if h.sources != nil {
				profiles.Social = analysis.SocialProfiles(h.sources.List(workspaceID))
			}
			if body.Scope != "business" && h.sources != nil {
				for _, profile := range h.sources.List(workspaceID) {
					if profile.CatalogStoreID != "" && slices.Contains(profile.Streams, "catalog") {
						profiles.Opportunity = append(profiles.Opportunity, analysis.OpportunityCatalogProfile{
							Profile: profile.ID, Binding: profile.Binding, StoreID: profile.CatalogStoreID,
						})
					}
				}
			}
			if body.Scope != "market" {
				profiles.Commerce = h.analysisCommerceProfiles(workspaceID)
			}
			err = analysis.PrepareSnapshot(ctx, tx, workspaceID, id, body.Scope, profiles)
		}
		if errors.Is(err, analysis.ErrSnapshotRange) {
			fail(w, http.StatusUnprocessableEntity, "ANALYSIS_RANGE_TOO_LARGE")
			return
		}
		if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
		}
		if err == nil {
			_, err = h.jobs.InsertTx(ctx, tx, analysis.Args{WorkspaceID: workspaceID, RunID: id}, nil)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			if analysisWriteError(w, err) {
				return
			}
			slog.Error("create analysis run", "error", err)
			fail(w, http.StatusServiceUnavailable, "ANALYSIS_UNAVAILABLE")
			return
		}
		writeAnalysisAccepted(w, id, receipt)
	})
}

// Results are visible only when all captured records are still covered by their original grants.
const analysisVisibility = analysis.EvidenceVisible

func (h *Handler) listAnalysisRuns(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH latest AS (
			SELECT id,request_number,status,scope,from_date,through_date,timezone,dataset_mode,model_version,created_at,completed_at,
			       relative_period,execution,failure_code,EXISTS (
			           SELECT 1 FROM workspace_monitor_checks c WHERE c.workspace_id=a.workspace_id AND c.generated_run_id=a.id) AS scheduled
			FROM analysis_runs a WHERE workspace_id=$1 ORDER BY request_number DESC LIMIT 30
		), available AS (
			SELECT DISTINCT ON (a.scope) a.scope,a.id FROM analysis_runs a
			WHERE a.workspace_id=$1 AND a.status='completed' AND `+analysisVisibility+`
			ORDER BY a.scope,a.request_number DESC
		), quota AS (
			SELECT q.month,workspace_analysis_capacity(w.id) AS capacity,coalesce(u.used,0) AS used,coalesce(u.reserved,0) AS reserved
			FROM workspaces w CROSS JOIN LATERAL (SELECT date_trunc('month',now() AT TIME ZONE w.timezone)::date AS month) q
			LEFT JOIN workspace_analysis_usage u ON u.workspace_id=w.id AND u.month=q.month
			WHERE w.id=$1
		)
		SELECT jsonb_build_object('runs',coalesce((SELECT jsonb_agg(to_jsonb(latest)-'request_number' ORDER BY request_number DESC) FROM latest),'[]'),
		'active',coalesce((SELECT jsonb_object_agg(scope,id) FROM available),'{}'),'quota',(SELECT to_jsonb(quota) FROM quota))`, workspaceID).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

func (h *Handler) getAnalysisRun(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, ok := parseCatalogID(chi.URLParam(r, "runId"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT to_jsonb(a)-'workspace_id'-'actor_id'-'execution_actor_id'-'request_number'-'result'-'inputs' ||
			jsonb_build_object('inputs',a.inputs-'commerce_count'-'monitor_sync') ||
			jsonb_build_object('result',CASE WHEN visibility.allowed THEN a.result END,
				'access_revoked',a.status='completed' AND NOT visibility.allowed,
				'stale',a.status='completed' AND (
					(a.inputs->>'sales_revision')::bigint IS DISTINCT FROM (
						SELECT max(revision) FROM sales_dataset_revisions WHERE workspace_id=a.workspace_id AND dataset_mode=a.dataset_mode)
					OR a.inputs->'rules' IS DISTINCT FROM coalesce((
						SELECT jsonb_object_agg(id,revision) FROM monitoring_rules WHERE workspace_id=a.workspace_id),'{}')
					OR a.inputs->'catalog' IS DISTINCT FROM coalesce((
						SELECT jsonb_object_agg(id,revision) FROM catalog_products WHERE workspace_id=a.workspace_id),'{}')
					OR EXISTS (SELECT FROM source_connections c WHERE c.workspace_id=a.workspace_id AND c.synced_at>a.created_at)
					OR EXISTS (SELECT FROM social_csv_imports i WHERE i.workspace_id=a.workspace_id AND i.confirmed_at>a.created_at)))
			FROM analysis_runs a CROSS JOIN LATERAL (SELECT `+analysisVisibility+` AS allowed) visibility
			WHERE a.workspace_id=$1 AND a.id=$2`, workspaceID, id).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

var analysisAspectID = regexp.MustCompile(`^[a-z][a-z0-9-]{0,39}$`)
var analysisSourceProfile = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,63}$`)

func (h *Handler) listAnalysisEvidence(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, ok := parseCatalogID(chi.URLParam(r, "runId"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		kind, product, store := query.Get("kind"), query.Get("product"), query.Get("store")
		period, signal := query.Get("period"), query.Get("signal")
		aspect, unmapped := query.Get("aspect"), query.Get("unmapped_product")
		thread, threadPlatform := query.Get("thread"), query.Get("thread_platform")
		trendFilter, valid := parseTrendEvidenceFilter(query)
		if !valid || (trendFilter != nil && (kind != "mention" || (thread != "" && trendFilter.ExcludeThread != ""))) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var contribution *analysis.ContributionFilter
		if name := query.Get("contribution_kind"); name != "" {
			contribution = &analysis.ContributionFilter{Kind: name, Reference: query.Get("contribution_ref"),
				Platform: query.Get("contribution_platform"), Source: query.Get("contribution_source"), Page: 1}
			if raw := query.Get("contribution_page"); raw != "" {
				page, err := strconv.Atoi(raw)
				if err != nil || page < 1 || page > 20000 {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				contribution.Page = page
			}
			if kind != "mention" || thread != "" || (name != "creator" && name != "campaign") ||
				(contribution.Reference == "" && (contribution.Platform != "" || contribution.Source != "")) ||
				(contribution.Reference != "" && (len(contribution.Reference) > 300 || !utf8.ValidString(contribution.Reference) ||
					strings.TrimSpace(contribution.Reference) != contribution.Reference || strings.ContainsAny(contribution.Reference, "\x00\r\n\t") ||
					!slices.Contains(trendPlatforms, contribution.Platform) || !analysisSourceProfile.MatchString(contribution.Source))) {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		} else if query.Has("contribution_ref") || query.Has("contribution_platform") ||
			query.Has("contribution_source") || query.Has("contribution_page") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		threadPage := 1
		if raw := query.Get("thread_page"); raw != "" {
			var err error
			threadPage, err = strconv.Atoi(raw)
			if err != nil || threadPage < 1 || threadPage > 20000 || kind != "mention" {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		rating, sentiment := query.Get("rating"), query.Get("sentiment")
		include, exclude := query.Get("include"), query.Get("exclude")
		platform, contentType, sort := query.Get("platform"), query.Get("content_type"), query.Get("sort")
		var benchmarkFilter *analysis.BenchmarkEvidenceFilter
		own, competitor := query.Get("benchmark_own"), query.Get("competitor_product")
		if own != "" && own != "true" && own != "false" {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if own == "true" || competitor != "" {
			if kind != "mention" || (own == "true" && (product == "" || competitor != "")) ||
				(competitor != "" && product != "") {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			benchmarkFilter = &analysis.BenchmarkEvidenceFilter{OwnProduct: own == "true"}
			if competitor != "" {
				competitorID, valid := parseCatalogID(competitor)
				if !valid {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				benchmarkFilter.CompetitorProduct = competitorID.String()
			}
		}
		after, err := strconv.ParseInt(query.Get("after"), 10, 64)
		if query.Get("after") == "" {
			after, err = 0, nil
		}
		if err != nil || after < 0 || len(platform) > 32 ||
			(aspect != "" && !analysisAspectID.MatchString(aspect)) ||
			(thread == "" && threadPlatform != "") ||
			(thread != "" && (kind != "mention" || utf8.RuneCountInString(thread) > 300 || strings.ContainsAny(thread, "\x00\r\n") ||
				!slices.Contains(trendPlatforms, threadPlatform))) ||
			(unmapped != "" && unmapped != "true" && unmapped != "false") || (unmapped == "true" && product != "") ||
			(contentType != "" && contentType != "post" && contentType != "comment" && contentType != "reply") ||
			!slices.Contains([]string{"", "latest", "oldest", "rating-high", "rating-low", "likes", "comments", "shares", "views", "followers"}, sort) || len(include) > 200 || len(exclude) > 200 ||
			(kind != "" && kind != "sale" && kind != "review" && kind != "mention") ||
			(period != "" && period != "previous" && period != "all") || (signal != "" && signal != "cap-leak") ||
			(rating != "" && (len(rating) != 1 || rating < "1" || rating > "5")) || (sentiment != "" && sentiment != "unclassified") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		for _, raw := range []string{product, store} {
			if raw != "" {
				if _, valid := parseCatalogID(raw); !valid {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
			}
		}
		var payload json.RawMessage
		err = tx.QueryRow(r.Context(), analysis.EvidenceSQL, workspaceID, id, kind, product, store, period,
			include, exclude, after, signal, rating, sentiment, platform, contentType, sort, aspect, unmapped == "true", thread, threadPlatform, threadPage, contribution, trendFilter, benchmarkFilter).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
