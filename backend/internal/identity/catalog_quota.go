package identity

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type quotaExceeded struct {
	Unit  string `json:"unit"`
	Used  int64  `json:"used"`
	Limit int64  `json:"limit"`
}

func (e *quotaExceeded) Error() string { return "catalog quota exceeded" }

type catalogQuotaTx struct {
	pgx.Tx
	queries     *platformdb.Queries
	workspaceID pgtype.UUID
	before      map[string]int64
	limits      []platformdb.ListCatalogLimitsRow
}

func startCatalogQuota(ctx context.Context, tx pgx.Tx, workspaceID pgtype.UUID) (pgx.Tx, error) {
	// Obtain the lock before reading usage so concurrent writes to this workspace are counted in order.
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1, 107971))", workspaceID.String()); err != nil {
		return nil, err
	}
	q := platformdb.New(tx)
	limits, err := q.ListCatalogLimits(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	if len(limits) == 0 {
		return tx, nil
	}
	before, err := catalogUsage(ctx, q, workspaceID)
	if err != nil {
		return nil, err
	}
	return &catalogQuotaTx{Tx: tx, queries: q, workspaceID: workspaceID, before: before, limits: limits}, nil
}

func (tx *catalogQuotaTx) Commit(ctx context.Context) error {
	after, err := catalogUsage(ctx, tx.queries, tx.workspaceID)
	if err != nil {
		return err
	}
	for _, limit := range tx.limits {
		used := tx.before[limit.Unit]
		if after[limit.Unit] > limit.Capacity && after[limit.Unit] > used {
			return &quotaExceeded{Unit: limit.Unit, Used: used, Limit: limit.Capacity}
		}
	}
	return tx.Tx.Commit(ctx)
}

func catalogUsage(ctx context.Context, q *platformdb.Queries, workspaceID pgtype.UUID) (map[string]int64, error) {
	rows, err := q.ListCatalogUsage(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	counts := make(map[string]int64, len(rows))
	for _, row := range rows {
		counts[row.UsageUnit] = row.UsageUsed
	}
	return counts, nil
}

func (h *Handler) listCatalogUsage(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListCatalogUsage(r.Context(), workspaceID)
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		type entry struct {
			Unit  string      `json:"unit"`
			Used  int64       `json:"used"`
			Limit pgtype.Int8 `json:"limit"`
		}
		result := make([]entry, 0, len(rows))
		for _, row := range rows {
			result = append(result, entry{Unit: row.UsageUnit, Used: row.UsageUsed, Limit: row.Capacity})
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func writeCatalogQuotaError(w http.ResponseWriter, error *quotaExceeded) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusConflict)
	_ = json.NewEncoder(w).Encode(struct {
		Code string `json:"code"`
		*quotaExceeded
	}{Code: "QUOTA_EXCEEDED", quotaExceeded: error})
}
