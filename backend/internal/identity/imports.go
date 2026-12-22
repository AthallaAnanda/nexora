package identity

import (
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/ingestion"
	"nexora/internal/platform/platformdb"
)

type salesImport struct {
	ID             pgtype.UUID `json:"id"`
	StoreID        pgtype.UUID `json:"store_id"`
	SourceRevision int64       `json:"source_revision"`
	Platform       string      `json:"platform"`
	Timezone       string      `json:"timezone"`
	FromDate       pgtype.Date `json:"from_date"`
	ThroughDate    pgtype.Date `json:"through_date"`
	Sha256         string      `json:"sha256"`
	ByteSize       int64       `json:"byte_size"`
	Status         string      `json:"status"`
}

func (h *Handler) saveSalesCSVSource(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesSourceAdmin, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		storeID, valid := parseCatalogID(chi.URLParam(r, "storeId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Active *bool `json:"active"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Active == nil {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		result, err := h.queries.WithTx(tx).SaveSalesCSVSource(ctx, platformdb.SaveSalesCSVSourceParams{
			WorkspaceID: workspaceID, StoreID: storeID, Active: *body.Active,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		writeCatalogJSON(w, http.StatusOK, struct {
			StoreID  pgtype.UUID `json:"store_id"`
			Active   bool        `json:"active"`
			Revision int64       `json:"revision"`
		}{result.StoreID, result.Active, result.Revision})
	})
}

func (h *Handler) prepareSalesImport(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			StoreID     string `json:"store_id"`
			FromDate    string `json:"from_date"`
			ThroughDate string `json:"through_date"`
			SHA256      string `json:"sha256"`
			ByteSize    int64  `json:"byte_size"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		storeID, valid := parseCatalogID(body.StoreID)
		from, fromErr := time.Parse(time.DateOnly, body.FromDate)
		through, throughErr := time.Parse(time.DateOnly, body.ThroughDate)
		hash := strings.ToLower(body.SHA256)
		sum, sumErr := hex.DecodeString(hash)
		if !valid || fromErr != nil || throughErr != nil || through.Before(from) ||
			sumErr != nil || len(sum) != 32 || body.ByteSize < 1 || body.ByteSize > ingestion.MaxSalesCSVBytes {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if h.salesUploads == nil {
			fail(w, http.StatusServiceUnavailable, "UPLOADS_UNAVAILABLE")
			return
		}

		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.PrepareSalesImport(ctx, platformdb.PrepareSalesImportParams{
			WorkspaceID: workspaceID, StoreID: storeID,
			FromDate: pgtype.Date{Time: from, Valid: true}, ThroughDate: pgtype.Date{Time: through, Valid: true},
			Sha256: hash, ByteSize: body.ByteSize,
		})
		result, status := salesImport(row), http.StatusCreated
		if errors.Is(err, pgx.ErrNoRows) {
			previous, lookupErr := q.FindSalesImportForChecksum(ctx, platformdb.FindSalesImportForChecksumParams{
				WorkspaceID: workspaceID, StoreID: storeID, Sha256: hash,
			})
			switch {
			case errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "SOURCE_UNAVAILABLE")
			case lookupErr != nil:
				fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			case previous.ByteSize != body.ByteSize || !previous.FromDate.Time.Equal(from) || !previous.ThroughDate.Time.Equal(through):
				fail(w, http.StatusConflict, "IMPORT_CHECKSUM_CONFLICT")
			default:
				result, status = salesImport(previous), http.StatusOK
			}
			if status != http.StatusOK {
				return
			}
		} else if err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		var upload *ingestion.UploadForm
		if result.Status == "awaiting_upload" {
			form, err := h.salesUploads.SalesCSV(ctx, workspaceID.String(), result.ID.String(), result.ByteSize)
			if err != nil {
				fail(w, http.StatusServiceUnavailable, "UPLOADS_UNAVAILABLE")
				return
			}
			upload = &form
		}
		if err := tx.Commit(ctx); err != nil {
			fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, status, struct {
			salesImport
			Upload *ingestion.UploadForm `json:"upload,omitempty"`
		}{result, upload})
	})
}

func (h *Handler) getSalesImport(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "importId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		row, err := h.queries.WithTx(tx).GetSalesImport(r.Context(), platformdb.GetSalesImportParams{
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
		writeCatalogJSON(w, http.StatusOK, salesImport(row))
	})
}

func (h *Handler) getSalesCSVSource(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		storeID, valid := parseCatalogID(chi.URLParam(r, "storeId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		row, err := h.queries.WithTx(tx).GetSalesCSVSource(r.Context(), platformdb.GetSalesCSVSourceParams{
			WorkspaceID: workspaceID, ID: storeID,
		})
		if !salesImportQueryOK(w, err) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, struct {
			StoreID  pgtype.UUID `json:"store_id"`
			Active   bool        `json:"active"`
			Revision int64       `json:"revision"`
		}{row.StoreID, row.Active, row.Revision})
	})
}

func (h *Handler) listSalesImports(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListSalesImports(r.Context(), workspaceID)
		if !salesImportQueryOK(w, err) {
			return
		}
		result := make([]salesImport, 0, len(rows))
		for _, row := range rows {
			result = append(result, salesImport(row))
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, result)
	})
}
