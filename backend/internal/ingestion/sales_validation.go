package ingestion

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/riverqueue/river"

	"nexora/internal/platform/platformdb"
)

const SalesValidationQueue = "sales_csv"

type SalesValidationArgs struct {
	WorkspaceID  pgtype.UUID `json:"workspace_id"`
	ImportID     pgtype.UUID `json:"import_id"`
	ValidationID pgtype.UUID `json:"validation_id"`
	ActorID      pgtype.UUID `json:"actor_id"`
}

func (SalesValidationArgs) Kind() string { return "sales_csv_validation" }

func (SalesValidationArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: SalesValidationQueue, MaxAttempts: 10}
}

type SalesValidationWorker struct {
	river.WorkerDefaults[SalesValidationArgs]
	Pool    *pgxpool.Pool
	Uploads *UploadSigner
}

func (w *SalesValidationWorker) Work(ctx context.Context, job *river.Job[SalesValidationArgs]) error {
	args := job.Args
	if !args.WorkspaceID.Valid || !args.ImportID.Valid || !args.ValidationID.Valid || !args.ActorID.Valid {
		return river.JobCancel(errors.New("sales validation job has no valid scope"))
	}
	input, err := w.validationInput(ctx, args)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	report := emptySalesReport()
	status := "awaiting_upload"
	if input.ActorAllowed && input.StoreActive {
		data, err := w.Uploads.readSalesCSV(ctx, args.WorkspaceID.String(), args.ImportID.String())
		sum := sha256.Sum256(data)
		switch {
		case err != nil && minio.ToErrorResponse(err).Code == "NoSuchKey":
			report.FileError = "UPLOAD_MISSING"
		case err != nil && job.Attempt < job.MaxAttempts:
			return fmt.Errorf("read sales CSV from storage: %w", err)
		case err != nil:
			report.FileError = "STORAGE_UNAVAILABLE"
		case int64(len(data)) != input.ByteSize:
			report.FileError = "SIZE_MISMATCH"
		case hex.EncodeToString(sum[:]) != input.Sha256:
			report.FileError = "CHECKSUM_MISMATCH"
		default:
			report = parseSalesCSV(data, input.FromDate.Time, input.ThroughDate.Time)
			status = "preview_ready"
			if report.ValidRows == 0 {
				status = "rejected"
			}
		}
	}
	return w.saveResult(ctx, args, input.StoreID, input.SourceRevision, status, report)
}

func (w *SalesValidationWorker) beginScoped(ctx context.Context, args SalesValidationArgs) (pgx.Tx, error) {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	_, err = tx.Exec(ctx, "SET LOCAL ROLE nexora_sales_ingestion")
	if err == nil {
		_, err = tx.Exec(ctx, "SELECT set_config('nexora.ingestion_workspace_id', $1, true), set_config('nexora.user_id', $2, true)",
			args.WorkspaceID.String(), args.ActorID.String())
	}
	if err != nil {
		tx.Rollback(ctx)
		return nil, err
	}
	return tx, nil
}

func (w *SalesValidationWorker) validationInput(ctx context.Context, args SalesValidationArgs) (platformdb.GetSalesValidationInputRow, error) {
	tx, err := w.beginScoped(ctx, args)
	if err != nil {
		return platformdb.GetSalesValidationInputRow{}, err
	}
	defer tx.Rollback(ctx)
	return platformdb.New(tx).GetSalesValidationInput(ctx, platformdb.GetSalesValidationInputParams{
		WorkspaceID: args.WorkspaceID, ID: args.ImportID, ValidationID: args.ValidationID, ActorID: args.ActorID,
	})
}

func (w *SalesValidationWorker) saveResult(ctx context.Context, args SalesValidationArgs, storeID pgtype.UUID, sourceRevision int64, status string, report SalesReport) error {
	tx, err := w.beginScoped(ctx, args)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := platformdb.New(tx)
	if _, err := report.RefreshMappings(ctx, q, args.WorkspaceID, storeID, sourceRevision); err != nil {
		return err
	}
	payload, err := json.Marshal(report)
	if err != nil {
		return err
	}
	if err := q.SaveSalesValidationResult(ctx, platformdb.SaveSalesValidationResultParams{
		WorkspaceID: args.WorkspaceID, ID: args.ImportID, ActorID: args.ActorID, ValidationID: args.ValidationID,
		Status: status, Report: payload,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
