package billing

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	ErrManualVerificationConflict = errors.New("invoice cannot be verified with the supplied payment evidence")
	billingInvoiceCode            = regexp.MustCompile(`^NX[A-Z2-7]{26}$`)
	billingEvidenceReference      = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._/-]{0,159}$`)
)

type InvoiceLookup struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	InvoiceCode string      `json:"invoice_code"`
}

type ManualPayment struct {
	InvoiceLookup
	ProviderReference string    `json:"provider_reference"`
	AmountIDR         int64     `json:"amount_idr"`
	PaidAt            time.Time `json:"paid_at"`
	EvidenceReference string    `json:"evidence_reference"`
	Reason            string    `json:"reason"`
}

type PaymentInspection struct {
	InvoiceID         pgtype.UUID `json:"invoice_id"`
	InvoiceStatus     string      `json:"invoice_status"`
	ReviewReason      *string     `json:"review_reason"`
	AmountIDR         int64       `json:"amount_idr"`
	StartsAt          time.Time   `json:"starts_at"`
	EndsAt            time.Time   `json:"ends_at"`
	ProviderReference *string     `json:"provider_reference"`
	CheckoutStatus    *string     `json:"checkout_status"`
	CheckoutStartedAt *time.Time  `json:"checkout_started_at"`
	CheckoutExpiresAt *time.Time  `json:"checkout_expires_at"`
	VerifiedAt        *time.Time  `json:"verified_at"`
	Verification      *string     `json:"verification_source"`
	attempt           pgtype.UUID
}

func verificationScope(ctx context.Context, tx pgx.Tx, lookup InvoiceLookup) error {
	if !lookup.WorkspaceID.Valid || !billingInvoiceCode.MatchString(lookup.InvoiceCode) {
		return errors.New("invalid invoice lookup")
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_billing_verifier"); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.billing_verifier_workspace',$1,true)", lookup.WorkspaceID.String())
	return err
}

// InspectPayment exposes the provider reference to the internal verifier without
// returning the hosted checkout URL or evidence content.
func InspectPayment(ctx context.Context, tx pgx.Tx, lookup InvoiceLookup) (PaymentInspection, error) {
	if err := verificationScope(ctx, tx, lookup); err != nil {
		return PaymentInspection{}, err
	}
	return inspectPayment(ctx, tx, lookup)
}

func inspectPayment(ctx context.Context, tx pgx.Tx, lookup InvoiceLookup) (PaymentInspection, error) {
	var info PaymentInspection
	err := tx.QueryRow(ctx, `SELECT i.id,i.status,i.review_reason,i.amount_idr,i.starts_at,i.ends_at,
		a.id,a.provider_reference,a.status,a.started_at,a.expires_at,i.verified_at,
		CASE WHEN i.status='paid' THEN CASE WHEN v.invoice_id IS NOT NULL THEN 'manual' ELSE 'doku' END END
		FROM workspace_billing_invoices i
		LEFT JOIN LATERAL (SELECT id,provider_reference,status,started_at,expires_at FROM workspace_doku_attempts
			WHERE workspace_id=i.workspace_id AND invoice_id=i.id
			ORDER BY (id=i.paid_attempt_id) DESC NULLS LAST,created_at DESC,id DESC LIMIT 1) a ON true
		LEFT JOIN workspace_billing_manual_verifications v ON v.workspace_id=i.workspace_id AND v.invoice_id=i.id
		WHERE i.workspace_id=$1 AND i.code=$2`, lookup.WorkspaceID, lookup.InvoiceCode).
		Scan(&info.InvoiceID, &info.InvoiceStatus, &info.ReviewReason, &info.AmountIDR, &info.StartsAt, &info.EndsAt,
			&info.attempt, &info.ProviderReference, &info.CheckoutStatus, &info.CheckoutStartedAt, &info.CheckoutExpiresAt,
			&info.VerifiedAt, &info.Verification)
	return info, err
}

// VerifyManualPayment records evidence supplied by an internal billing verifier.
// The invoice, audit record, attempt, and grant commit together.
func VerifyManualPayment(ctx context.Context, tx pgx.Tx, payment ManualPayment) (pgtype.UUID, error) {
	var id pgtype.UUID
	payment.Reason = strings.TrimSpace(payment.Reason)
	payment.PaidAt = payment.PaidAt.UTC().Truncate(time.Microsecond)
	if !billingInvoiceCode.MatchString(payment.ProviderReference) || !billingEvidenceReference.MatchString(payment.EvidenceReference) ||
		payment.Reason == "" || utf8.RuneCountInString(payment.Reason) > 500 || strings.ContainsFunc(payment.Reason, unicode.IsControl) ||
		payment.AmountIDR < 1 || payment.AmountIDR > 999999999999 || payment.PaidAt.Year() < 2 || payment.PaidAt.Year() > 9998 {
		return id, errors.New("invalid manual payment evidence")
	}
	lookup := payment.InvoiceLookup
	if err := verificationScope(ctx, tx, lookup); err != nil {
		return id, err
	}
	if err := paymentLock(ctx, tx, lookup.WorkspaceID); err != nil {
		return id, err
	}
	info, err := inspectPayment(ctx, tx, lookup)
	if err != nil {
		return id, err
	}
	if info.ProviderReference == nil || *info.ProviderReference != payment.ProviderReference || info.AmountIDR != payment.AmountIDR {
		return id, ErrManualVerificationConflict
	}
	id = info.InvoiceID
	if info.InvoiceStatus == "paid" {
		var same bool
		err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM workspace_billing_manual_verifications
			WHERE workspace_id=$1 AND invoice_id=$2 AND attempt_id=$3 AND verified_by=session_user
				AND amount_idr=$4 AND paid_at=$5 AND evidence_reference=$6 AND reason=$7)`,
			lookup.WorkspaceID, id, info.attempt, payment.AmountIDR, payment.PaidAt, payment.EvidenceReference, payment.Reason).Scan(&same)
		if err == nil && !same {
			err = ErrManualVerificationConflict
		}
		return id, err
	}
	tag, err := tx.Exec(ctx, `INSERT INTO workspace_billing_manual_verifications
		(workspace_id,invoice_id,attempt_id,amount_idr,paid_at,evidence_reference,reason,previous_review_reason)
		SELECT i.workspace_id,i.id,a.id,$4,$5,$6,$7,i.review_reason
		FROM workspace_billing_invoices i JOIN workspace_doku_attempts a ON a.workspace_id=i.workspace_id AND a.invoice_id=i.id
		WHERE i.workspace_id=$1 AND i.id=$2 AND a.id=$3 AND i.review_reason IS DISTINCT FROM 'refund_reported'
			AND i.ends_at>now() AND a.status IN ('ready','expired')
			AND $5 BETWEEN a.started_at-interval '5 minutes' AND a.expires_at AND $5<=now()+interval '5 minutes'`,
		lookup.WorkspaceID, id, info.attempt, payment.AmountIDR, payment.PaidAt, payment.EvidenceReference, payment.Reason)
	if err != nil {
		return id, err
	}
	if tag.RowsAffected() != 1 {
		return id, ErrManualVerificationConflict
	}
	return id, grantPaidInvoice(ctx, tx, lookup.WorkspaceID, id, info.attempt, payment.PaidAt)
}
