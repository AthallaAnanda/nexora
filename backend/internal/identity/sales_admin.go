package identity

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

func (h *Handler) setSalesAdminStore(w http.ResponseWriter, r *http.Request) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var userID, storeID pgtype.UUID
		if userID.Scan(chi.URLParam(r, "userId")) != nil || !userID.Valid ||
			storeID.Scan(chi.URLParam(r, "storeId")) != nil || !storeID.Valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}

		ctx := r.Context()
		q := h.queries.WithTx(tx)
		var count int64
		var err error
		if r.Method == http.MethodPut {
			count, err = q.RestrictViewerToTasks(ctx, platformdb.RestrictViewerToTasksParams{
				WorkspaceID: workspaceID, UserID: userID,
			})
			if err == nil && count > 0 {
				count, err = q.GrantSalesAdminStore(ctx, platformdb.GrantSalesAdminStoreParams{
					WorkspaceID: workspaceID, StoreID: storeID, UserID: userID,
				})
			}
		} else {
			count, err = q.RevokeSalesAdminStore(ctx, platformdb.RevokeSalesAdminStoreParams{
				WorkspaceID: workspaceID, StoreID: storeID, UserID: userID,
			})
			if err == nil && count > 0 {
				err = q.FlagSalesAdminTasks(ctx, platformdb.FlagSalesAdminTasksParams{
					WorkspaceID: workspaceID, AssigneeID: userID, StoreID: storeID,
				})
			}
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "SALES_ACCESS_UNAVAILABLE")
			return
		}
		if count == 0 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err := tx.Commit(ctx); err != nil {
			fail(w, http.StatusServiceUnavailable, "SALES_ACCESS_UNAVAILABLE")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

func (h *Handler) listSalesAdminStoreGrants(w http.ResponseWriter, r *http.Request) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(jsonb_build_object(
			'user_id',g.user_id,'store_id',g.store_id,'store_name',s.name) ORDER BY s.name,g.user_id),'[]')
			FROM sales_admin_store_grants g JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
			WHERE g.workspace_id=$1 AND g.revoked_at IS NULL`, workspace).Scan(&raw)
		analysisReply(w, err, raw)
	})
}
