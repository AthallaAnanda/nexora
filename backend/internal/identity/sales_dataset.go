package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/ingestion"
	"nexora/internal/platform/platformdb"
)

type salesConfirmation struct {
	Revision      int64              `json:"revision"`
	ImportID      pgtype.UUID        `json:"import_id"`
	DatasetMode   string             `json:"dataset_mode"`
	ConfirmedAt   pgtype.Timestamptz `json:"confirmed_at"`
	AddedRows     int32              `json:"added_rows"`
	UpdatedRows   int32              `json:"updated_rows"`
	DuplicateRows int32              `json:"duplicate_rows"`
	RejectedRows  int32              `json:"rejected_rows"`
	UnmappedRows  int32              `json:"unmapped_rows"`
}

func (h *Handler) confirmSalesImport(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		importID, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		if err := q.LockSalesDataset(ctx, workspaceID); err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		status, err := q.LockSalesImportForConfirmation(ctx, platformdb.LockSalesImportForConfirmationParams{
			WorkspaceID: workspaceID, ID: importID,
		})
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		case err != nil:
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
		case status == "confirmed":
			result, err := q.GetSalesImportConfirmation(ctx, platformdb.GetSalesImportConfirmationParams{
				WorkspaceID: workspaceID, ImportID: importID,
			})
			if err != nil {
				fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			writeCatalogJSON(w, http.StatusOK, salesConfirmation(result))
		case status == "preview_ready":
			input, err := q.GetSalesImportMappingInput(ctx, platformdb.GetSalesImportMappingInputParams{WorkspaceID: workspaceID, ID: importID})
			if !salesImportQueryOK(w, err) {
				return
			}
			var report ingestion.SalesReport
			if !salesImportQueryOK(w, json.Unmarshal(input.ValidationReport, &report)) {
				return
			}
			changed, err := refreshSalesPreview(ctx, q, workspaceID, importID, input, &report)
			if !salesImportQueryOK(w, err) {
				return
			}
			if changed {
				if salesImportQueryOK(w, tx.Commit(ctx)) {
					fail(w, http.StatusConflict, "SKU_MAPPING_CHANGED")
				}
				return
			}
			result, err := writeSalesDatasetRevision(r, tx, q, workspaceID, importID)
			if err != nil {
				fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			writeCatalogJSON(w, http.StatusCreated, result)
		default:
			fail(w, http.StatusConflict, "VALIDATION_NOT_READY")
		}
	})
}

func writeSalesDatasetRevision(r *http.Request, tx pgx.Tx, q *platformdb.Queries, workspaceID, importID pgtype.UUID) (salesConfirmation, error) {
	ctx := r.Context()
	compared, err := q.CompareSalesImport(ctx, platformdb.CompareSalesImportParams{WorkspaceID: workspaceID, ImportID: importID})
	if err != nil {
		return salesConfirmation{}, err
	}
	revision, err := q.CreateSalesDatasetRevision(ctx, platformdb.CreateSalesDatasetRevisionParams{
		WorkspaceID: workspaceID, ImportID: importID,
		AddedRows: compared.AddedRows, UpdatedRows: compared.UpdatedRows, DuplicateRows: compared.DuplicateRows,
	})
	if err != nil {
		return salesConfirmation{}, err
	}
	if err := q.InsertSalesRowRevisions(ctx, platformdb.InsertSalesRowRevisionsParams{
		WorkspaceID: workspaceID, Revision: revision.Revision, ChangedRows: compared.ChangedRows,
	}); err != nil {
		return salesConfirmation{}, err
	}
	count, err := q.MarkSalesImportConfirmed(ctx, platformdb.MarkSalesImportConfirmedParams{WorkspaceID: workspaceID, ID: importID})
	if err != nil {
		return salesConfirmation{}, err
	}
	if count != 1 {
		return salesConfirmation{}, errors.New("sales import status changed during confirmation")
	}
	if err := tx.Commit(ctx); err != nil {
		return salesConfirmation{}, err
	}
	return salesConfirmation(revision), nil
}

func (h *Handler) getSalesDatasetSnapshot(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		revision, err := strconv.ParseInt(chi.URLParam(r, "revision"), 10, 64)
		if err != nil || revision < 1 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		result, err := h.queries.WithTx(tx).GetSalesDatasetSnapshot(r.Context(), platformdb.GetSalesDatasetSnapshotParams{
			WorkspaceID: workspaceID, Revision: revision,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, struct {
			Revision    int64           `json:"revision"`
			DatasetMode string          `json:"dataset_mode"`
			Stores      json.RawMessage `json:"stores"`
		}{result.Revision, result.DatasetMode, result.Stores})
	})
}

func (h *Handler) getSalesConfirmation(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		importID, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		row, err := h.queries.WithTx(tx).GetSalesImportConfirmation(r.Context(), platformdb.GetSalesImportConfirmationParams{
			WorkspaceID: workspaceID, ImportID: importID,
		})
		if !salesImportQueryOK(w, err) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, salesConfirmation(row))
	})
}
