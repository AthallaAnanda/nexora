package identity

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

type workspaceMember struct {
	UserID      pgtype.UUID `json:"user_id"`
	DisplayName string      `json:"display_name"`
	Email       string      `json:"email"`
	Role        string      `json:"role"`
}

type workspaceScope int

const (
	memberManagement workspaceScope = iota
	catalogAccess
	salesImportAccess
	salesSourceAdmin
	connectorAccess
	connectorAdmin
	analysisAccess
	analysisOwner
	analysisRead
	analysisInbox
)

func (h *Handler) withManagedWorkspace(w http.ResponseWriter, r *http.Request, action func(pgx.Tx, pgtype.UUID)) {
	h.withWorkspaceScope(w, r, memberManagement, action)
}

func (h *Handler) withWorkspaceScope(w http.ResponseWriter, r *http.Request, scope workspaceScope, action func(pgx.Tx, pgtype.UUID)) {
	actor, ok := h.workspaceActor(w, r)
	if !ok {
		return
	}
	var workspaceID pgtype.UUID
	if workspaceID.Scan(chi.URLParam(r, "workspaceId")) != nil || !workspaceID.Valid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	ctx := r.Context()
	errorCode := "MEMBERS_UNAVAILABLE"
	if scope == catalogAccess {
		errorCode = "CATALOG_UNAVAILABLE"
	} else if scope == salesImportAccess || scope == salesSourceAdmin {
		errorCode = "IMPORTS_UNAVAILABLE"
	} else if scope == connectorAccess || scope == connectorAdmin {
		errorCode = "CONNECTORS_UNAVAILABLE"
	}
	var options pgx.TxOptions
	analysisScope := scope == analysisAccess || scope == analysisOwner || scope == analysisRead || scope == analysisInbox
	if analysisScope {
		options.IsoLevel = pgx.RepeatableRead
	}
	if r.Method == http.MethodGet || scope == analysisRead {
		options.AccessMode = pgx.ReadOnly
	}
	tx, err := h.pool.BeginTx(ctx, options)
	if err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_reader"); err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	if err := setWorkspaceActor(ctx, tx, actor.ID); err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	memberWorkspace, err := h.queries.WithTx(tx).GetMemberWorkspace(ctx, workspaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	if analysisScope {
		if (scope == analysisOwner && memberWorkspace.Role != "owner") ||
			(scope == analysisAccess && r.Method != http.MethodGet && memberWorkspace.Role == "viewer") {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		if err := analysis.SetScope(ctx, tx, workspaceID); err != nil {
			fail(w, http.StatusServiceUnavailable, "ANALYSIS_UNAVAILABLE")
			return
		}
		action(tx, workspaceID)
		return
	}

	if scope == connectorAccess || scope == connectorAdmin {
		if (scope == connectorAdmin && memberWorkspace.Role != "owner") ||
			(r.Method != http.MethodGet && memberWorkspace.Role == "viewer") {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		if err := connectors.SetScope(ctx, tx, workspaceID); err != nil {
			fail(w, http.StatusServiceUnavailable, errorCode)
			return
		}
		action(tx, workspaceID)
		return
	}
	switchRole := "SET LOCAL ROLE nexora_workspace_manager"
	setScope := "SELECT set_config('nexora.managed_workspace_id', $1, true)"
	if scope == catalogAccess {
		if r.Method != http.MethodGet && memberWorkspace.Role != "owner" && memberWorkspace.Role != "editor" {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		switchRole = "SET LOCAL ROLE nexora_store_catalog"
		setScope = "SELECT set_config('nexora.catalog_workspace_id', $1, true)"
	} else if scope == salesImportAccess || scope == salesSourceAdmin {
		if (scope == salesSourceAdmin && memberWorkspace.Role != "owner") ||
			(r.Method != http.MethodGet && memberWorkspace.Role == "viewer") {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		switchRole = "SET LOCAL ROLE nexora_sales_ingestion"
		setScope = "SELECT set_config('nexora.ingestion_workspace_id', $1, true)"
	} else if memberWorkspace.Role != "owner" {
		fail(w, http.StatusForbidden, "ACCESS_DENIED")
		return
	}
	if _, err := tx.Exec(ctx, switchRole); err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	if _, err := tx.Exec(ctx, setScope, workspaceID.String()); err != nil {
		fail(w, http.StatusServiceUnavailable, errorCode)
		return
	}
	if scope == catalogAccess && r.Method != http.MethodGet {
		scoped, err := startCatalogQuota(ctx, tx, workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, errorCode)
			return
		}
		tx = scoped
	}
	action(tx, workspaceID)
}

func (h *Handler) listMembers(w http.ResponseWriter, r *http.Request) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		rows, err := q.ListActiveWorkspaceMembers(ctx, workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
			return
		}
		ids := make([]pgtype.UUID, 0, len(rows))
		for _, row := range rows {
			ids = append(ids, row.UserID)
		}

		// Resolve profiles only for the member IDs returned by the scoped query.
		if _, err := tx.Exec(ctx, "RESET ROLE"); err != nil {
			fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
			return
		}
		profiles, err := q.ListIdentityProfiles(ctx, ids)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
			return
		}
		byID := make(map[pgtype.UUID]platformdb.ListIdentityProfilesRow, len(profiles))
		for _, profile := range profiles {
			byID[profile.ID] = profile
		}
		result := make([]workspaceMember, 0, len(rows))
		for _, row := range rows {
			profile := byID[row.UserID]
			result = append(result, workspaceMember{
				UserID: row.UserID, Role: row.Role, Email: profile.Email, DisplayName: profile.DisplayName,
			})
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(result)
	})
}

func (h *Handler) changeMemberRole(w http.ResponseWriter, r *http.Request) {
	h.mutateMember(w, r, false)
}

func (h *Handler) revokeMember(w http.ResponseWriter, r *http.Request) {
	h.mutateMember(w, r, true)
}

func (h *Handler) mutateMember(w http.ResponseWriter, r *http.Request, revoke bool) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var userID pgtype.UUID
		if userID.Scan(chi.URLParam(r, "userId")) != nil || !userID.Valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		var count int64
		var err error
		removeSalesAccess := revoke
		if revoke {
			count, err = q.RevokeWorkspaceMember(ctx, platformdb.RevokeWorkspaceMemberParams{
				WorkspaceID: workspaceID, UserID: userID,
			})
		} else {
			var body struct {
				Role string `json:"role"`
			}
			if !decodeWorkspaceRequest(w, r, &body) {
				return
			}
			if body.Role != "editor" && body.Role != "viewer" {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			removeSalesAccess = body.Role != "viewer"
			count, err = q.ChangeWorkspaceMemberRole(ctx, platformdb.ChangeWorkspaceMemberRoleParams{
				WorkspaceID: workspaceID, UserID: userID, MemberRole: body.Role,
			})
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
			return
		}
		if count == 0 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if removeSalesAccess {
			if err := q.FlagAllGrantedSalesAdminTasks(ctx, platformdb.FlagAllGrantedSalesAdminTasksParams{
				WorkspaceID: workspaceID, AssigneeID: userID,
			}); err != nil {
				fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
				return
			}
			if err := q.RevokeAllSalesAdminStores(ctx, platformdb.RevokeAllSalesAdminStoresParams{
				WorkspaceID: workspaceID, UserID: userID,
			}); err != nil {
				fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
				return
			}
		}
		if err := tx.Commit(ctx); err != nil {
			fail(w, http.StatusServiceUnavailable, "MEMBERS_UNAVAILABLE")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
