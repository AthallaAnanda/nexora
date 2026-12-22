package billing

import (
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"nexora/internal/billing/doku"
)

func TestManualBillingVerification(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	id := func(query string, args ...any) pgtype.UUID {
		t.Helper()
		var value pgtype.UUID
		if err := pool.QueryRow(ctx, query, args...).Scan(&value); err != nil {
			t.Fatal(err)
		}
		return value
	}

	suffix := strings.ReplaceAll(uuid.NewString(), "-", "")
	verifier := pgx.Identifier{"billing_verifier_fixture_" + suffix}.Sanitize()
	other := pgx.Identifier{"billing_owner_fixture_" + suffix}.Sanitize()
	exec("CREATE ROLE " + verifier)
	defer exec("DROP ROLE " + verifier)
	exec("CREATE ROLE " + other)
	defer exec("DROP ROLE " + other)
	exec("GRANT nexora_billing_verifier TO " + verifier)
	exec("GRANT nexora_analysis,nexora_billing_operator TO " + other)

	creator := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('billing-manual-test',gen_random_uuid()::text,'','Owner') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", creator)
	workspace := id("INSERT INTO workspaces(name,dataset_mode) VALUES ('Manual payment fixture','simulated') RETURNING id")
	actual := id("INSERT INTO workspaces(name,dataset_mode) VALUES ('Actual payment fixture','actual') RETURNING id")
	defer exec("DELETE FROM workspaces WHERE id IN ($1,$2)", workspace, actual)

	now := time.Now().UTC().Truncate(time.Second)
	const quota = `{"brands":1,"products":2,"stores":1,"monitoring_terms":1,"social_accounts":1,"competitors":1,"competitor_products":1,"members":1,"analysis_runs":1}`
	newPayment := func(target pgtype.UUID, offset int, reason string) (ManualPayment, pgtype.UUID, pgtype.UUID) {
		t.Helper()
		start, end := now.AddDate(0, 0, offset), now.AddDate(0, 0, offset+1)
		offer := id(`INSERT INTO workspace_billing_offers (workspace_id,reference,plan_id,kind,starts_at,ends_at,approved_price_idr,limits)
			VALUES ($1,gen_random_uuid()::text,'starter','subscription',$2,$3,850000,$4::jsonb) RETURNING id`, target, start, end, quota)
		invoice := pgtype.UUID{Bytes: uuid.New(), Valid: true}
		attempt := pgtype.UUID{Bytes: uuid.New(), Valid: true}
		exec(`INSERT INTO workspace_billing_invoices(workspace_id,id,offer_id,code,starts_at,ends_at,amount_idr,status,review_reason)
			VALUES ($1,$2,$3,$4,$5,$6,850000,'review',$7)`, target, invoice, offer, paymentRef(invoice), start, end, reason)
		exec(`INSERT INTO workspace_doku_attempts(workspace_id,id,invoice_id,creator_id,provider_reference,provider_request_id,status,started_at,expires_at)
			VALUES ($1,$2,$3,$4,$5,gen_random_uuid(),'ready',$6,$7)`, target, attempt, invoice, creator, paymentRef(attempt), now.Add(-time.Minute), now.Add(time.Hour))
		return ManualPayment{InvoiceLookup: InvoiceLookup{WorkspaceID: target, InvoiceCode: paymentRef(invoice)},
			ProviderReference: paymentRef(attempt), AmountIDR: 850000, PaidAt: now,
			EvidenceReference: "BILLING-CASE/123", Reason: "Reference and amount confirmed independently."}, invoice, offer
	}
	withLogin := func(login string, action func(pgx.Tx) error) error {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		if _, err := tx.Exec(ctx, "SET LOCAL SESSION AUTHORIZATION "+login); err != nil {
			t.Fatal(err)
		}
		if err := action(tx); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	verify := func(login string, payment ManualPayment) error {
		t.Helper()
		return withLogin(login, func(tx pgx.Tx) error {
			_, err := VerifyManualPayment(ctx, tx, payment)
			return err
		})
	}

	payment, invoice, offer := newPayment(workspace, 0, "payment_mismatch")
	actualPayment, _, _ := newPayment(actual, 0, "payment_mismatch")
	if err := verify(other, payment); err == nil {
		t.Fatal("non-verifier was allowed to approve payment")
	}
	if err := verify(verifier, actualPayment); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("actual payment error = %v", err)
	}
	if err := withLogin(verifier, func(tx pgx.Tx) error {
		info, err := InspectPayment(ctx, tx, payment.InvoiceLookup)
		if err == nil && (info.InvoiceStatus != "review" || info.ProviderReference == nil || *info.ProviderReference != payment.ProviderReference || info.Verification != nil) {
			t.Fatalf("unexpected invoice inspection: %+v", info)
		}
		return err
	}); err != nil {
		t.Fatal(err)
	}
	mismatch := payment
	mismatch.AmountIDR--
	if err := verify(verifier, mismatch); !errors.Is(err, ErrManualVerificationConflict) {
		t.Fatalf("mismatched amount error = %v", err)
	}
	late := payment
	late.PaidAt = now.Add(2 * time.Hour)
	if err := verify(verifier, late); !errors.Is(err, ErrManualVerificationConflict) {
		t.Fatalf("late approval error = %v", err)
	}
	refunded, _, _ := newPayment(workspace, 2, "refund_reported")
	if err := verify(verifier, refunded); !errors.Is(err, ErrManualVerificationConflict) {
		t.Fatalf("refunded approval error = %v", err)
	}
	conflicting, conflictInvoice, conflictingOffer := newPayment(workspace, 3, "period_conflict")
	exec(`INSERT INTO workspace_billing_periods(workspace_id,offer_id,kind,starts_at,ends_at)
		SELECT workspace_id,id,kind,starts_at,ends_at FROM workspace_billing_offers WHERE workspace_id=$1 AND id=$2`, workspace, conflictingOffer)
	if err := verify(verifier, conflicting); err == nil {
		t.Fatal("approved overlapping grant")
	}
	var rejectedAudits int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM workspace_billing_manual_verifications WHERE workspace_id=$1 AND invoice_id=$2",
		workspace, conflictInvoice).Scan(&rejectedAudits); err != nil || rejectedAudits != 0 {
		t.Fatalf("failed grant left an audit row: %d, %v", rejectedAudits, err)
	}

	for range 2 {
		if err := verify(verifier, payment); err != nil {
			t.Fatal(err)
		}
	}
	var attempt pgtype.UUID
	var requestID string
	if err := pool.QueryRow(ctx, `SELECT id,provider_request_id::text FROM workspace_doku_attempts WHERE workspace_id=$1 AND invoice_id=$2`,
		workspace, invoice).Scan(&attempt, &requestID); err != nil {
		t.Fatal(err)
	}
	if err := paymentTransaction(ctx, pool, workspace, func(tx pgx.Tx) error {
		return ApplyPaymentCheck(ctx, tx, CheckPaymentArgs{Workspace: workspace, Attempt: attempt}, doku.Payment{
			Reference: payment.ProviderReference, RequestID: requestID, Status: "SUCCESS", Type: "CAPTURE",
			Amount: payment.AmountIDR, Currency: "IDR", OccurredAt: payment.PaidAt,
		})
	}); err != nil {
		t.Fatal(err)
	}
	if err := withLogin(verifier, func(tx pgx.Tx) error {
		info, err := InspectPayment(ctx, tx, payment.InvoiceLookup)
		if err == nil && (info.InvoiceStatus != "paid" || info.Verification == nil || *info.Verification != "manual" || info.VerifiedAt == nil || info.ReviewReason != nil) {
			t.Fatalf("unexpected verification: %+v", info)
		}
		return err
	}); err != nil {
		t.Fatal(err)
	}
	var actor, evidence, previous string
	var grants int
	err = pool.QueryRow(ctx, `SELECT v.verified_by::text,v.evidence_reference,v.previous_review_reason,
		(SELECT count(*) FROM workspace_billing_periods p WHERE p.workspace_id=v.workspace_id AND p.offer_id=$3)
		FROM workspace_billing_manual_verifications v WHERE v.workspace_id=$1 AND v.invoice_id=$2`,
		workspace, invoice, offer).Scan(&actor, &evidence, &previous, &grants)
	if err != nil || actor != strings.Trim(verifier, `"`) || evidence != payment.EvidenceReference || previous != "payment_mismatch" || grants != 1 {
		t.Fatalf("unexpected audit or grant: %q %q %q %d %v", actor, evidence, previous, grants, err)
	}
	mismatch = payment
	mismatch.EvidenceReference = "OTHER-CASE"
	if err := verify(verifier, mismatch); !errors.Is(err, ErrManualVerificationConflict) {
		t.Fatalf("rewriting audit error = %v", err)
	}
}
