package billing

import (
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func PricingHandler(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		body, err := readPricing(r, pool)
		if err != nil {
			http.Error(w, "Pricing unavailable", http.StatusServiceUnavailable)
			return
		}
		w.Header().Set("Cache-Control", "public, max-age=300")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(body)
	}
}

func readPricing(r *http.Request, pool *pgxpool.Pool) ([]byte, error) {
	ctx := r.Context()
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_analysis"); err != nil {
		return nil, err
	}
	var raw []byte
	err = tx.QueryRow(ctx, `SELECT coalesce(jsonb_agg(to_jsonb(p)-'display_order' ORDER BY display_order),'[]') FROM billing_plan_catalog p`).Scan(&raw)
	return raw, err
}
