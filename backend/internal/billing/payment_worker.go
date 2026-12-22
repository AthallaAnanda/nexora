package billing

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/billing/doku"
)

type Gateway interface {
	Checkout(context.Context, string, string, string, string, int64) (doku.Checkout, error)
	Check(context.Context, string, string) (doku.Payment, error)
}

func paymentTransaction(ctx context.Context, pool *pgxpool.Pool, workspace pgtype.UUID, action func(pgx.Tx) error) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := paymentScope(ctx, tx, workspace); err != nil {
		return err
	}
	if err := action(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

type CheckoutWorker struct {
	river.WorkerDefaults[CheckoutArgs]
	Pool    *pgxpool.Pool
	Gateway Gateway
}

func (w *CheckoutWorker) Work(ctx context.Context, job *river.Job[CheckoutArgs]) error {
	if w.Gateway == nil {
		return river.JobSnooze(time.Minute)
	}
	args := job.Args
	var launch bool
	var providerRef, invoiceCode string
	var requestID pgtype.UUID
	var amount int64
	err := paymentTransaction(ctx, w.Pool, args.Workspace, func(tx pgx.Tx) error {
		if err := paymentLock(ctx, tx, args.Workspace); err != nil {
			return err
		}
		var status string
		var allowed bool
		err := tx.QueryRow(ctx, `SELECT a.status,a.provider_reference,a.provider_request_id,i.code,i.amount_idr,
			w.dataset_mode='simulated' AND i.status='open' AND i.ends_at>now() AND EXISTS (
				SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=a.workspace_id AND m.user_id=a.creator_id
			    AND m.role='owner' AND m.revoked_at IS NULL AND NOT m.task_only)
			FROM workspace_doku_attempts a JOIN workspace_billing_invoices i ON i.workspace_id=a.workspace_id AND i.id=a.invoice_id
			JOIN workspaces w ON w.id=a.workspace_id WHERE a.workspace_id=$1 AND a.id=$2 FOR UPDATE OF a`,
			args.Workspace, args.Attempt).Scan(&status, &providerRef, &requestID, &invoiceCode, &amount, &allowed)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		switch status {
		case "creating":
			// The previous worker may have sent the request before it stopped.
			_, err = tx.Exec(ctx, `UPDATE workspace_doku_attempts SET status='unknown' WHERE workspace_id=$1 AND id=$2`, args.Workspace, args.Attempt)
		case "queued":
			launch = allowed
			if allowed {
				_, err = tx.Exec(ctx, `UPDATE workspace_doku_attempts SET status='creating',started_at=clock_timestamp()
					WHERE workspace_id=$1 AND id=$2`, args.Workspace, args.Attempt)
			} else {
				_, err = tx.Exec(ctx, `UPDATE workspace_doku_attempts SET status='stopped' WHERE workspace_id=$1 AND id=$2`, args.Workspace, args.Attempt)
			}
		}
		return err
	})
	if err != nil || !launch {
		return err
	}

	link, callErr := w.Gateway.Checkout(ctx, args.Workspace.String(), invoiceCode, providerRef, requestID.String(), amount)
	finish, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	return paymentTransaction(finish, w.Pool, args.Workspace, func(tx pgx.Tx) error {
		status := "unknown"
		var url string
		var expiry *time.Time
		if callErr == nil {
			status, url, expiry = "ready", link.URL, &link.ExpiresAt
		}
		_, err := tx.Exec(finish, `UPDATE workspace_doku_attempts SET status=$3,checkout_url=nullif($4,''),expires_at=$5
			WHERE workspace_id=$1 AND id=$2 AND status IN ('creating','unknown')`, args.Workspace, args.Attempt, status, url, expiry)
		return err
	})
}

type PaymentCheckWorker struct {
	river.WorkerDefaults[CheckPaymentArgs]
	Pool    *pgxpool.Pool
	Gateway Gateway
}

func (w *PaymentCheckWorker) Work(ctx context.Context, job *river.Job[CheckPaymentArgs]) error {
	if w.Gateway == nil {
		return river.JobSnooze(time.Minute)
	}
	args := job.Args
	var ref string
	err := paymentTransaction(ctx, w.Pool, args.Workspace, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `SELECT provider_reference FROM workspace_doku_attempts
		    WHERE workspace_id=$1 AND id=$2 AND started_at IS NOT NULL`, args.Workspace, args.Attempt).Scan(&ref)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	})
	if err != nil || ref == "" {
		return err
	}
	result, err := w.Gateway.Check(ctx, ref, uuid.NewString())
	if err != nil {
		return err
	}
	return paymentTransaction(ctx, w.Pool, args.Workspace, func(tx pgx.Tx) error {
		return ApplyPaymentCheck(ctx, tx, args, result)
	})
}

// ApplyPaymentCheck processes an authenticated provider observation. The grant
// and the invoice verification are published in one transaction.
func ApplyPaymentCheck(ctx context.Context, tx pgx.Tx, args CheckPaymentArgs, result doku.Payment) error {
	if err := paymentLock(ctx, tx, args.Workspace); err != nil {
		return err
	}
	var invoice, expectedRequest, paidAttempt pgtype.UUID
	var expectedRef, status, mode string
	var amount int64
	var started, expiry *time.Time
	var ends, now time.Time
	err := tx.QueryRow(ctx, `SELECT i.id,i.status,i.amount_idr,i.ends_at,i.paid_attempt_id,
		a.provider_reference,a.provider_request_id,a.started_at,a.expires_at,w.dataset_mode,clock_timestamp()
		FROM workspace_doku_attempts a JOIN workspace_billing_invoices i ON i.workspace_id=a.workspace_id AND i.id=a.invoice_id
		JOIN workspaces w ON w.id=a.workspace_id WHERE a.workspace_id=$1 AND a.id=$2 FOR UPDATE OF i,a`, args.Workspace, args.Attempt).
		Scan(&invoice, &status, &amount, &ends, &paidAttempt, &expectedRef, &expectedRequest, &started, &expiry, &mode, &now)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "UPDATE workspace_doku_attempts SET checked_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
		args.Workspace, args.Attempt); err != nil {
		return err
	}
	review := func(reason string) error {
		_, err := tx.Exec(ctx, `UPDATE workspace_billing_invoices SET status=CASE WHEN status='paid' THEN status ELSE 'review' END,
			review_reason=CASE WHEN $3='refund_reported' THEN $3 ELSE coalesce(review_reason,$3) END
			WHERE workspace_id=$1 AND id=$2`, args.Workspace, invoice, reason)
		return err
	}
	switch result.Status {
	case "REFUNDED", "PARTIAL_REFUNDED":
		if started == nil || result.Reference != expectedRef {
			return review("payment_mismatch")
		}
		return review("refund_reported")
	case "SUCCESS", "EXPIRED":
		if started == nil || result.Reference != expectedRef || result.RequestID != expectedRequest.String() ||
			(result.Currency != "" && result.Currency != "IDR") {
			return review("payment_mismatch")
		}
	default:
		// A failed payment method can be retried on the same hosted page.
		return nil
	}
	switch result.Status {
	case "EXPIRED":
		if status != "open" || result.Amount != amount {
			return nil
		}
		_, err := tx.Exec(ctx, `UPDATE workspace_doku_attempts SET status='expired'
			WHERE workspace_id=$1 AND id=$2 AND status IN ('creating','unknown','ready')`, args.Workspace, args.Attempt)
		return err
	case "SUCCESS":
		if result.Type == "AUTHORIZE" {
			return nil
		}
		if result.Amount != amount || (result.Type != "" && result.Type != "SALE" && result.Type != "PAYMENT" && result.Type != "CAPTURE") {
			return review("payment_mismatch")
		}
	}
	if status == "paid" {
		if paidAttempt != args.Attempt {
			return review("multiple_payments")
		}
		return nil
	}
	if status != "open" {
		return nil
	}
	// Without an authoritative expiry, payment timing must be reviewed.
	if mode != "simulated" || expiry == nil || result.OccurredAt.IsZero() || result.OccurredAt.Before(started.Add(-5*time.Minute)) ||
		result.OccurredAt.After(now.Add(5*time.Minute)) || result.OccurredAt.After(*expiry) || !ends.After(now) {
		return review("payment_timing")
	}

	savepoint, err := tx.Begin(ctx)
	if err != nil {
		return err
	}
	defer savepoint.Rollback(ctx)
	err = grantPaidInvoice(ctx, savepoint, args.Workspace, invoice, args.Attempt, result.OccurredAt)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && (pgErr.Code == "23P01" || pgErr.Code == "23505") {
		if err := savepoint.Rollback(ctx); err != nil {
			return err
		}
		return review("period_conflict")
	}
	if err != nil {
		return err
	}
	return savepoint.Commit(ctx)
}

// grantPaidInvoice records the payment and entitlement in the caller's transaction.
func grantPaidInvoice(ctx context.Context, tx pgx.Tx, workspace, invoice, attempt pgtype.UUID, paidAt time.Time) error {
	tag, err := tx.Exec(ctx, `UPDATE workspace_billing_invoices
		SET status='paid',review_reason=NULL,paid_at=$3,verified_at=clock_timestamp(),paid_attempt_id=$4
		WHERE workspace_id=$1 AND id=$2 AND status IN ('open','review')`, workspace, invoice, paidAt, attempt)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return ErrCheckoutConflict
	}
	_, err = tx.Exec(ctx, `INSERT INTO workspace_billing_periods(workspace_id,offer_id,kind,starts_at,ends_at)
		SELECT workspace_id,offer_id,kind,starts_at,ends_at FROM workspace_billing_invoices WHERE workspace_id=$1 AND id=$2`, workspace, invoice)
	if err != nil {
		return err
	}
	tag, err = tx.Exec(ctx, `UPDATE workspace_doku_attempts SET status='paid' WHERE workspace_id=$1 AND id=$2`, workspace, attempt)
	if err == nil && tag.RowsAffected() != 1 {
		return ErrCheckoutConflict
	}
	return err
}
