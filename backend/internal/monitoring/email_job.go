package monitoring

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/analysis"
)

const EmailQueue = "workspace_monitor_email"

type EmailArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	CheckID     pgtype.UUID `json:"check_id"`
	RecipientID pgtype.UUID `json:"recipient_id"`
}

func (EmailArgs) Kind() string { return "workspace_monitor_email" }
func (EmailArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: EmailQueue, MaxAttempts: 5}
}

type EmailWorker struct {
	river.WorkerDefaults[EmailArgs]
	Pool   *pgxpool.Pool
	sender emailSender
	origin *url.URL
	from   string
}

func NewEmailWorker(pool *pgxpool.Pool, smtp *SMTP) *EmailWorker {
	worker := &EmailWorker{Pool: pool}
	if smtp != nil {
		worker.sender, worker.origin, worker.from = smtp, smtp.origin, smtp.config.From
	}
	return worker
}

func enqueueEmails(ctx context.Context, tx pgx.Tx, args CheckArgs, jobs *river.Client[pgx.Tx], enabled bool) error {
	rows, err := tx.Query(ctx, `INSERT INTO workspace_monitor_emails(workspace_id,check_id,recipient_id,email_revision,status,reason)
		SELECT s.workspace_id,$3,m.user_id,s.email_revision,CASE WHEN $4 THEN 'queued' ELSE 'skipped' END,
		    CASE WHEN NOT $4 THEN 'transport_unavailable' END
		FROM workspace_monitors s JOIN workspace_memberships m ON m.workspace_id=s.workspace_id
		WHERE s.workspace_id=$1 AND s.id=$2 AND s.email_enabled AND m.user_id=ANY(s.recipients) AND `+EligibleMember+`
		ON CONFLICT DO NOTHING RETURNING recipient_id`,
		args.WorkspaceID, args.MonitorID, args.CheckID, enabled)
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
	if err != nil || !enabled || len(recipients) == 0 {
		return err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return err
	}
	for _, recipient := range recipients {
		if _, err := jobs.InsertTx(ctx, tx, EmailArgs{WorkspaceID: args.WorkspaceID, CheckID: args.CheckID, RecipientID: recipient}, nil); err != nil {
			return err
		}
	}
	return nil
}

type emailTarget struct {
	address, status, reason string
}

func (w *EmailWorker) scope(ctx context.Context, tx pgx.Tx, args EmailArgs) error {
	if err := analysis.SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.user_id',$1,true)", args.RecipientID.String())
	return err
}

func loadEmailTarget(ctx context.Context, tx pgx.Tx, args EmailArgs) (emailTarget, error) {
	var target emailTarget
	err := tx.QueryRow(ctx, `SELECT coalesce(monitor_email_address(),''),c.status,coalesce(c.reason,'')
		FROM workspace_monitor_emails e
		JOIN workspace_monitor_notifications n ON n.workspace_id=e.workspace_id AND n.check_id=e.check_id AND n.recipient_id=e.recipient_id
		JOIN workspace_monitor_checks c ON c.workspace_id=n.workspace_id AND c.id=n.check_id
		JOIN workspace_monitors s ON s.workspace_id=c.workspace_id AND s.id=c.monitor_id
		JOIN catalog_products p ON p.workspace_id=s.workspace_id AND p.id=s.product_id AND p.archived_at IS NULL
		LEFT JOIN analysis_runs a ON a.workspace_id=c.workspace_id AND a.id=c.run_id
		WHERE e.workspace_id=$1 AND e.check_id=$2 AND e.recipient_id=$3 AND $3=ANY(s.recipients)
		  AND s.status='active' AND s.revision=c.monitor_revision AND s.email_enabled AND s.email_revision=e.email_revision
		  AND `+CreatorAllowed+` AND ((c.status='sync_status' AND c.run_id IS NULL)
		    OR (c.status='alert' AND a.status='completed' AND `+analysis.EvidenceVisible+`))`,
		args.WorkspaceID, args.CheckID, args.RecipientID).Scan(&target.address, &target.status, &target.reason)
	return target, err
}

func setEmailState(ctx context.Context, tx pgx.Tx, args EmailArgs, from, to, reason string) error {
	_, err := tx.Exec(ctx, `UPDATE workspace_monitor_emails SET status=$5,reason=nullif($6,''),
		sent_at=CASE WHEN $5='sent' THEN clock_timestamp() END
		WHERE workspace_id=$1 AND check_id=$2 AND recipient_id=$3 AND status=$4`,
		args.WorkspaceID, args.CheckID, args.RecipientID, from, to, reason)
	return err
}

func (w *EmailWorker) authorize(ctx context.Context, args EmailArgs, address string) (bool, error) {
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	if err := w.scope(ctx, tx, args); err != nil {
		return false, err
	}
	target, err := loadEmailTarget(ctx, tx, args)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return target.address == address, err
}

func (w *EmailWorker) Work(ctx context.Context, job *river.Job[EmailArgs]) error {
	args := job.Args
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := w.scope(ctx, tx, args); err != nil {
		return err
	}
	var status string
	err = tx.QueryRow(ctx, `SELECT status FROM workspace_monitor_emails WHERE workspace_id=$1 AND check_id=$2 AND recipient_id=$3
		FOR UPDATE`, args.WorkspaceID, args.CheckID, args.RecipientID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if status == "sending" {
		// A previous process may have handed this message to SMTP before it stopped.
		if err := setEmailState(ctx, tx, args, status, "unknown", "delivery_uncertain"); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	if status != "queued" {
		return nil
	}

	target, err := loadEmailTarget(ctx, tx, args)
	skip := ""
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		skip = "permission_changed"
	case err != nil:
		return err
	case !validEmail(target.address):
		skip = "address_unavailable"
	case w.sender == nil:
		skip = "transport_unavailable"
	}
	if skip != "" {
		if err := setEmailState(ctx, tx, args, status, "skipped", skip); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	if err := setEmailState(ctx, tx, args, status, "sending", ""); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}

	message := emailMessage(w.origin, w.from, target.address, args, target.status, target.reason)
	result := w.sender.Send(ctx, target.address, message, func(ctx context.Context) (bool, error) {
		return w.authorize(ctx, args, target.address)
	})
	next, reason := "failed", "delivery_rejected"
	switch result {
	case emailSent:
		next, reason = "sent", ""
	case emailSuppressed:
		next, reason = "skipped", "permission_changed"
	case emailUnknown:
		next, reason = "unknown", "delivery_uncertain"
	case emailTemporary:
		if job.Attempt < job.MaxAttempts {
			next, reason = "queued", ""
		}
	}
	finalizeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	final, err := w.Pool.Begin(finalizeCtx)
	if err != nil {
		return err
	}
	defer final.Rollback(finalizeCtx)
	if err := w.scope(finalizeCtx, final, args); err != nil {
		return err
	}
	if err := setEmailState(finalizeCtx, final, args, "sending", next, reason); err != nil {
		return err
	}
	if err := final.Commit(finalizeCtx); err != nil {
		return err
	}
	if next == "queued" {
		return errors.New("monitor email temporarily unavailable")
	}
	return nil
}
