package identity

import (
	"encoding/csv"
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

func (h *Handler) queueSalesValidation(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if h.jobs == nil || h.salesUploads == nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		queued, err := q.QueueSalesImport(ctx, platformdb.QueueSalesImportParams{WorkspaceID: workspaceID, ID: id})
		if errors.Is(err, pgx.ErrNoRows) {
			previous, err := q.GetSalesImport(ctx, platformdb.GetSalesImportParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case err != nil:
				fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			default:
				writeValidationStatus(w, http.StatusOK, previous.Status)
			}
			return
		}
		if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
		}
		if err == nil {
			_, err = h.jobs.InsertTx(ctx, tx, ingestion.SalesValidationArgs{
				WorkspaceID: workspaceID, ImportID: id, ValidationID: queued.ValidationID, ActorID: queued.ActorID,
			}, nil)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		writeValidationStatus(w, http.StatusAccepted, "queued")
	})
}

func writeValidationStatus(w http.ResponseWriter, statusCode int, status string) {
	w.Header().Set("Cache-Control", "no-store")
	writeCatalogJSON(w, statusCode, struct {
		Status string `json:"status"`
	}{status})
}

func (h *Handler) withSalesValidation(w http.ResponseWriter, r *http.Request, action func(platformdb.GetSalesValidationReportRow)) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		row, err := h.queries.WithTx(tx).GetSalesValidationReport(r.Context(), platformdb.GetSalesValidationReportParams{
			WorkspaceID: workspaceID, ID: id,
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
		action(row)
	})
}

func (h *Handler) getSalesValidation(w http.ResponseWriter, r *http.Request) {
	h.withSalesValidation(w, r, func(row platformdb.GetSalesValidationReportRow) {
		writeCatalogJSON(w, http.StatusOK, struct {
			Status string          `json:"status"`
			Report json.RawMessage `json:"report"`
		}{row.Status, row.Report})
	})
}

func (h *Handler) downloadSalesValidationIssues(w http.ResponseWriter, r *http.Request) {
	h.withSalesValidation(w, r, func(row platformdb.GetSalesValidationReportRow) {
		var result struct {
			FileError string `json:"file_error"`
			Issues    []struct {
				Line int    `json:"line"`
				Code string `json:"code"`
			} `json:"issues"`
		}
		if row.Report == nil {
			fail(w, http.StatusConflict, "VALIDATION_NOT_READY")
			return
		}
		if err := json.Unmarshal(row.Report, &result); err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", `attachment; filename="sales-import-issues.csv"`)
		out := csv.NewWriter(w)
		_ = out.Write([]string{"line", "code"})
		if result.FileError != "" {
			_ = out.Write([]string{"", result.FileError})
		}
		for _, issue := range result.Issues {
			_ = out.Write([]string{strconv.Itoa(issue.Line), issue.Code})
		}
		out.Flush()
	})
}
