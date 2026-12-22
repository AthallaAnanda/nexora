package identity

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/ingestion"
)

func (h *Handler) setSocialCSVPermission(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAdmin, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			Platform string `json:"platform"`
			Account  string `json:"account"`
			Active   *bool  `json:"active"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Active == nil || !validImportAccount(body.Platform, body.Account) {
			fail(w, 400, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		_, err := tx.Exec(ctx, `
			INSERT INTO social_csv_sources (workspace_id,platform,account,active,authorized_by)
			VALUES ($1,$2,$3,$4,current_setting('nexora.user_id')::uuid)
			ON CONFLICT (workspace_id,platform,account) DO UPDATE
			SET active=excluded.active, generation=social_csv_sources.generation+1, authorized_by=excluded.authorized_by
			WHERE social_csv_sources.active<>excluded.active
		`, workspaceID, body.Platform, body.Account, *body.Active)
		if sourceQueryOK(w, err) && sourceQueryOK(w, tx.Commit(ctx)) {
			w.WriteHeader(204)
		}
	})
}

func validImportAccount(platform, account string) bool {
	return (platform == "x" || platform == "tiktok") && len(account) > 0 && len(account) <= 100 &&
		strings.TrimSpace(account) == account && !strings.ContainsAny(account, "\x00\n\r\t")
}

func (h *Handler) prepareSocialCSV(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		platform, account := r.URL.Query().Get("platform"), r.URL.Query().Get("account")
		if !validImportAccount(platform, account) {
			fail(w, 400, "INVALID_INPUT")
			return
		}
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, ingestion.MaxSalesCSVBytes))
		if err != nil {
			fail(w, 400, "INVALID_INPUT")
			return
		}
		report, err := ingestion.ParseSocialCSV(raw, platform, account)
		if err != nil {
			fail(w, 400, "INVALID_SOCIAL_CSV")
			return
		}
		reportJSON, err := json.Marshal(report)
		if !sourceQueryOK(w, err) {
			return
		}
		ctx := r.Context()
		var generation int64
		err = tx.QueryRow(ctx, `SELECT generation FROM social_csv_sources WHERE workspace_id=$1 AND platform=$2 AND account=$3 AND active FOR SHARE`, workspaceID, platform, account).Scan(&generation)
		if !sourceQueryOK(w, err) {
			return
		}
		var id pgtype.UUID
		err = tx.QueryRow(ctx, `
			INSERT INTO social_csv_imports(workspace_id,platform,account,generation,digest,report,mode)
			SELECT $1,$2,$3,$4,$5,$6,dataset_mode FROM workspaces WHERE id=$1
			ON CONFLICT(workspace_id,platform,account,generation,digest)
			DO UPDATE SET digest=excluded.digest RETURNING id
		`, workspaceID, platform, account, generation, fmt.Sprintf("%x", digest(string(raw))), reportJSON).Scan(&id)
		if !sourceQueryOK(w, err) || !sourceQueryOK(w, tx.Commit(ctx)) {
			return
		}
		preview := report.Rows[:min(20, len(report.Rows))]
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, 200, map[string]any{"id": id, "valid_rows": len(report.Rows), "issues": report.Issues, "preview": preview})
	})
}

func (h *Handler) confirmSocialCSV(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, 404, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		var rows int
		err := tx.QueryRow(ctx, `
			SELECT jsonb_array_length(i.report -> 'rows')
			FROM social_csv_imports i JOIN social_csv_sources s USING(workspace_id,platform,account,generation)
			WHERE i.workspace_id=$1 AND i.id=$2 AND s.active FOR SHARE OF s FOR UPDATE OF i
		`, workspaceID, id).Scan(&rows)
		if !sourceQueryOK(w, err) {
			return
		}
		if rows == 0 {
			fail(w, 409, "VALIDATION_NOT_READY")
			return
		}
		_, err = tx.Exec(ctx, `
			WITH confirmed AS (
				UPDATE social_csv_imports SET confirmed_at=now() WHERE workspace_id=$1 AND id=$2 AND confirmed_at IS NULL
				RETURNING workspace_id,platform,account,generation,id,report
			)
			INSERT INTO social_csv_records(workspace_id,platform,account,generation,source_id,import_id,record)
			SELECT workspace_id,platform,account,generation,item->>'source_id',id,item
			FROM confirmed CROSS JOIN LATERAL jsonb_array_elements(report->'rows') AS records(item)
			ON CONFLICT DO NOTHING
		`, workspaceID, id)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 404, "RESOURCE_NOT_FOUND")
			return
		}
		if sourceQueryOK(w, err) && sourceQueryOK(w, tx.Commit(ctx)) {
			w.WriteHeader(204)
		}
	})
}

type socialReference struct {
	ID       pgtype.UUID `json:"id"`
	Platform string      `json:"platform"`
	URL      string      `json:"url"`
	Note     string      `json:"note"`
}

func (h *Handler) socialReferenceLinks(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		ctx := r.Context()
		w.Header().Set("Cache-Control", "no-store")
		switch r.Method {
		case http.MethodPost:
			var body socialReference
			if !decodeWorkspaceRequest(w, r, &body) {
				return
			}
			canonical, ok := ingestion.SocialReferenceURL(body.Platform, body.URL)
			body.Note = strings.TrimSpace(body.Note)
			if !ok || body.Note == "" || len(body.Note) > 2000 {
				fail(w, 400, "INVALID_INPUT")
				return
			}
			_, err := tx.Exec(ctx, `INSERT INTO social_reference_links(workspace_id,platform,source_url,note,created_by)
				VALUES($1,$2,$3,$4,current_setting('nexora.user_id')::uuid) ON CONFLICT DO NOTHING`,
				workspaceID, body.Platform, canonical, body.Note)
			if sourceQueryOK(w, err) && sourceQueryOK(w, tx.Commit(ctx)) {
				w.WriteHeader(204)
			}
		case http.MethodDelete:
			id, ok := parseCatalogID(chi.URLParam(r, "referenceId"))
			if !ok {
				fail(w, 404, "RESOURCE_NOT_FOUND")
				return
			}
			_, err := tx.Exec(ctx, `DELETE FROM social_reference_links WHERE workspace_id=$1 AND id=$2`, workspaceID, id)
			if sourceQueryOK(w, err) && sourceQueryOK(w, tx.Commit(ctx)) {
				w.WriteHeader(204)
			}
		case http.MethodGet:
			rows, err := tx.Query(ctx, `SELECT id,platform,source_url,note FROM social_reference_links WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 30`, workspaceID)
			if !sourceQueryOK(w, err) {
				return
			}
			defer rows.Close()
			result := make([]socialReference, 0, 30)
			for rows.Next() {
				var row socialReference
				if !sourceQueryOK(w, rows.Scan(&row.ID, &row.Platform, &row.URL, &row.Note)) {
					return
				}
				result = append(result, row)
			}
			if sourceQueryOK(w, rows.Err()) {
				writeCatalogJSON(w, 200, result)
			}
		}
	})
}
