package billing

import (
	"context"
	"encoding/base32"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/riverqueue/river"
)

const PaymentQueue = "billing_doku"
const CheckDelay = time.Minute

var ErrCheckoutConflict = errors.New("checkout is unavailable for this billing period")

type CheckoutArgs struct {
	Workspace pgtype.UUID `json:"workspace_id"`
	Attempt   pgtype.UUID `json:"attempt_id"`
}

func (CheckoutArgs) Kind() string { return "billing_doku_checkout" }
func (CheckoutArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: PaymentQueue, MaxAttempts: 3}
}

type CheckPaymentArgs struct {
	Workspace pgtype.UUID `json:"workspace_id"`
	Attempt   pgtype.UUID `json:"attempt_id"`
}

func (CheckPaymentArgs) Kind() string { return "billing_doku_check" }
func (CheckPaymentArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: PaymentQueue, MaxAttempts: 3}
}

func paymentRef(id pgtype.UUID) string {
	return "NX" + base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(id.Bytes[:])
}

func paymentLock(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID) error {
	_, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,107971))", workspace.String())
	return err
}

func paymentScope(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID) error {
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_billing_payments"); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.payment_workspace',$1,true)", workspace.String())
	return err
}

// OpenCheckout records one invoice for a service interval and commits the
// checkout job in the same transaction as the attempt.
func OpenCheckout(ctx context.Context, tx pgx.Tx, jobs *river.Client[pgx.Tx], workspace, offer pgtype.UUID) (pgtype.UUID, error) {
	var invoice pgtype.UUID
	if err := paymentLock(ctx, tx, workspace); err != nil {
		return invoice, err
	}
	var simulated bool
	if err := tx.QueryRow(ctx, "SELECT dataset_mode='simulated' FROM workspaces WHERE id=$1", workspace).Scan(&simulated); err != nil {
		return invoice, err
	}
	if !simulated {
		return invoice, ErrCheckoutConflict
	}
	var status string
	err := tx.QueryRow(ctx, `SELECT id,status FROM workspace_billing_invoices WHERE workspace_id=$1 AND offer_id=$2`,
		workspace, offer).Scan(&invoice, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		var starts, ends time.Time
		var amount int64
		var overlaps bool
		if err := tx.QueryRow(ctx, `SELECT o.starts_at,o.ends_at,o.approved_price_idr,EXISTS (
			SELECT 1 FROM workspace_billing_periods p WHERE p.workspace_id=o.workspace_id
			AND tstzrange(p.starts_at,p.ends_at,'[)') && tstzrange(o.starts_at,o.ends_at,'[)'))
			FROM workspace_billing_offers o WHERE o.workspace_id=$1 AND o.id=$2 AND o.kind='subscription' AND o.ends_at>now()`,
			workspace, offer).Scan(&starts, &ends, &amount, &overlaps); err != nil {
			return invoice, err
		}
		if overlaps {
			return invoice, ErrCheckoutConflict
		}
		if err := tx.QueryRow(ctx, "SELECT gen_random_uuid()").Scan(&invoice); err != nil {
			return invoice, err
		}
		_, err = tx.Exec(ctx, `INSERT INTO workspace_billing_invoices(workspace_id,id,offer_id,code,starts_at,ends_at,amount_idr)
			VALUES ($1,$2,$3,$4,$5,$6,$7)`, workspace, invoice, offer, paymentRef(invoice), starts, ends, amount)
		status = "open"
	}
	if err != nil || status != "open" {
		return invoice, err
	}
	var latest string
	var eligible bool
	err = tx.QueryRow(ctx, `SELECT coalesce((SELECT a.status FROM workspace_doku_attempts a WHERE a.workspace_id=i.workspace_id
		AND a.invoice_id=i.id ORDER BY a.created_at DESC,a.id DESC LIMIT 1),''),
		i.ends_at>now() AND NOT EXISTS (SELECT 1 FROM workspace_billing_periods p WHERE p.workspace_id=i.workspace_id
		    AND tstzrange(p.starts_at,p.ends_at,'[)') && tstzrange(i.starts_at,i.ends_at,'[)'))
		FROM workspace_billing_invoices i WHERE i.workspace_id=$1 AND i.id=$2`, workspace, invoice).Scan(&latest, &eligible)
	if err != nil {
		return invoice, err
	}
	if !eligible {
		return invoice, ErrCheckoutConflict
	}
	if latest != "" && latest != "expired" && latest != "stopped" {
		return invoice, nil
	}
	var attempt pgtype.UUID
	if err := tx.QueryRow(ctx, "SELECT gen_random_uuid()").Scan(&attempt); err != nil {
		return invoice, err
	}
	_, err = tx.Exec(ctx, `INSERT INTO workspace_doku_attempts(workspace_id,id,invoice_id,creator_id,provider_reference,provider_request_id)
		VALUES ($1,$2,$3,current_setting('nexora.user_id')::uuid,$4,gen_random_uuid())`, workspace, attempt, invoice, paymentRef(attempt))
	if err != nil {
		return invoice, err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return invoice, err
	}
	_, err = jobs.InsertTx(ctx, tx, CheckoutArgs{Workspace: workspace, Attempt: attempt}, nil)
	return invoice, err
}

func RequestPaymentCheck(ctx context.Context, tx pgx.Tx, jobs *river.Client[pgx.Tx], workspace, invoice pgtype.UUID) error {
	if err := paymentLock(ctx, tx, workspace); err != nil {
		return err
	}
	var attempt pgtype.UUID
	var started *time.Time
	err := tx.QueryRow(ctx, `UPDATE workspace_doku_attempts a SET manual_check_at=now()
		FROM workspace_billing_invoices i
		WHERE i.workspace_id=$1 AND i.id=$2 AND i.status='open' AND a.workspace_id=i.workspace_id
		  AND a.id=(SELECT latest.id FROM workspace_doku_attempts latest WHERE latest.workspace_id=i.workspace_id AND latest.invoice_id=i.id
		    ORDER BY latest.created_at DESC,latest.id DESC LIMIT 1)
		  AND a.status IN ('ready','unknown','creating')
		  AND (a.manual_check_at IS NULL OR a.manual_check_at<=now()-interval '60 seconds')
		RETURNING a.id,a.started_at`, workspace, invoice).Scan(&attempt, &started)
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		err = tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM workspace_billing_invoices WHERE workspace_id=$1 AND id=$2)`,
			workspace, invoice).Scan(&exists)
		if err != nil {
			return err
		}
		if !exists {
			return pgx.ErrNoRows
		}
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return err
	}
	opts := CheckPaymentArgs{}.InsertOpts()
	if started != nil {
		opts.ScheduledAt = started.Add(CheckDelay)
	}
	_, err = jobs.InsertTx(ctx, tx, CheckPaymentArgs{Workspace: workspace, Attempt: attempt}, &opts)
	return err
}
