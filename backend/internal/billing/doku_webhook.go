package billing

import (
	"errors"
	"io"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/billing/doku"
)

func DOKUWebhook(pool *pgxpool.Pool, jobs *river.Client[pgx.Tx], client *doku.Client) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 128<<10))
		if err != nil {
			http.Error(w, "Invalid notification", http.StatusBadRequest)
			return
		}
		requestID, payment, err := client.Notification(r.Header, raw)
		if err != nil {
			http.Error(w, "Invalid notification", http.StatusBadRequest)
			return
		}
		ctx := r.Context()
		tx, err := pool.Begin(ctx)
		if err != nil {
			http.Error(w, "Notification unavailable", http.StatusServiceUnavailable)
			return
		}
		defer tx.Rollback(ctx)
		var args CheckPaymentArgs
		if _, err = tx.Exec(ctx, "SET LOCAL ROLE nexora_billing_payment_locator"); err == nil {
			err = tx.QueryRow(ctx, `SELECT workspace_id,id FROM workspace_doku_attempts WHERE provider_reference=$1`, payment.Reference).
				Scan(&args.Workspace, &args.Attempt)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			// The merchant account may also serve invoices from another application.
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if err == nil {
			err = paymentScope(ctx, tx, args.Workspace)
		}
		var inserted bool
		if err == nil {
			var original pgtype.UUID
			err = tx.QueryRow(ctx, `SELECT provider_request_id FROM workspace_doku_attempts WHERE workspace_id=$1 AND id=$2`,
				args.Workspace, args.Attempt).Scan(&original)
			if err == nil && original.String() != payment.RequestID {
				http.Error(w, "Invalid notification", http.StatusBadRequest)
				return
			}
		}
		if err == nil {
			tag, writeErr := tx.Exec(ctx, `INSERT INTO workspace_doku_events(workspace_id,attempt_id,request_id,provider_status)
				VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, args.Workspace, args.Attempt, requestID, payment.Status)
			err, inserted = writeErr, tag.RowsAffected() == 1
		}
		switch payment.Status {
		case "SUCCESS", "EXPIRED", "REFUNDED", "PARTIAL_REFUNDED":
			if err == nil && inserted {
				_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
				if err == nil {
					opts := CheckPaymentArgs{}.InsertOpts()
					opts.ScheduledAt = time.Now().Add(CheckDelay)
					_, err = jobs.InsertTx(ctx, tx, args, &opts)
				}
			}
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			http.Error(w, "Notification unavailable", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
