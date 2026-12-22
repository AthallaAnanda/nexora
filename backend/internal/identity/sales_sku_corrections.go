package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/ingestion"
	"nexora/internal/platform/platformdb"
)

type salesSKUCorrection struct {
	Revision    int64              `json:"revision"`
	ListingID   pgtype.UUID        `json:"listing_id"`
	ImportID    pgtype.UUID        `json:"import_id"`
	CorrectedBy pgtype.UUID        `json:"corrected_by"`
	CorrectedAt pgtype.Timestamptz `json:"corrected_at"`
}

type salesSKUCorrectionRequest struct {
	ExpectedRevision *int64  `json:"expected_revision"`
	ListingID        *string `json:"listing_id"`
	RestoreRevision  *int64  `json:"restore_revision"`
}

func (h *Handler) salesSKUCorrections(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, salesImportAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		importID, valid := parseCatalogID(chi.URLParam(r, "importId"))
		sku := strings.TrimSpace(r.URL.Query().Get("sku"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if sku == "" || len(sku) > 200 || strings.ContainsAny(sku, "\x00\r\n\t") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		write := r.Method == http.MethodPut
		var body salesSKUCorrectionRequest
		if write {
			if !decodeWorkspaceRequest(w, r, &body) {
				return
			}
			if body.ExpectedRevision == nil || *body.ExpectedRevision < 0 ||
				(body.ListingID == nil) == (body.RestoreRevision == nil) || (body.RestoreRevision != nil && *body.RestoreRevision < 0) {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			if err := q.LockSalesDataset(ctx, workspaceID); err != nil {
				fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
				return
			}
			if _, err := q.LockSalesImportForConfirmation(ctx, platformdb.LockSalesImportForConfirmationParams{
				WorkspaceID: workspaceID, ID: importID,
			}); !salesImportQueryOK(w, err) {
				return
			}
		}
		input, err := q.GetSalesImportMappingInput(ctx, platformdb.GetSalesImportMappingInputParams{WorkspaceID: workspaceID, ID: importID})
		if !salesImportQueryOK(w, err) {
			return
		}
		if input.Status != "preview_ready" && input.Status != "confirmed" {
			fail(w, http.StatusConflict, "VALIDATION_NOT_READY")
			return
		}
		var report ingestion.SalesReport
		if !salesImportQueryOK(w, json.Unmarshal(input.ValidationReport, &report)) {
			return
		}
		if !report.HasSKU(sku) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		params := platformdb.ListSalesSKUCorrectionsParams{
			WorkspaceID: workspaceID, StoreID: input.StoreID, SourceRevision: input.SourceRevision, Sku: sku,
		}
		history, err := q.ListSalesSKUCorrections(ctx, params)
		if !salesImportQueryOK(w, err) {
			return
		}
		if write {
			if !saveSalesSKUCorrection(w, r, q, importID, input, params, body, history, report) {
				return
			}
			history, err = q.ListSalesSKUCorrections(ctx, params)
			if !salesImportQueryOK(w, err) || !salesImportQueryOK(w, tx.Commit(ctx)) {
				return
			}
		}
		result := make([]salesSKUCorrection, 0, len(history))
		var revision int64
		for _, row := range history {
			result = append(result, salesSKUCorrection(row))
		}
		if len(result) > 0 {
			revision = result[0].Revision
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, struct {
			SKU      string               `json:"sku"`
			Revision int64                `json:"revision"`
			History  []salesSKUCorrection `json:"history"`
		}{sku, revision, result})
	})
}

func saveSalesSKUCorrection(
	w http.ResponseWriter, r *http.Request, q *platformdb.Queries, importID pgtype.UUID,
	input platformdb.GetSalesImportMappingInputRow, params platformdb.ListSalesSKUCorrectionsParams,
	body salesSKUCorrectionRequest, history []platformdb.ListSalesSKUCorrectionsRow, report ingestion.SalesReport,
) bool {
	ctx := r.Context()
	var revision int64
	var current pgtype.UUID
	if len(history) > 0 {
		revision, current = history[0].Revision, history[0].ListingID
	}
	if revision != *body.ExpectedRevision {
		fail(w, http.StatusConflict, "REVISION_CONFLICT")
		return false
	}
	var target pgtype.UUID
	if body.ListingID != nil {
		var valid bool
		target, valid = parseCatalogID(*body.ListingID)
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return false
		}
	} else if *body.RestoreRevision > 0 {
		var err error
		target, err = q.GetSalesSKUCorrectionTarget(ctx, platformdb.GetSalesSKUCorrectionTargetParams{
			WorkspaceID: params.WorkspaceID, StoreID: params.StoreID, SourceRevision: params.SourceRevision, Sku: params.Sku,
			Revision: *body.RestoreRevision,
		})
		if !salesImportQueryOK(w, err) {
			return false
		}
	}
	if target.Valid {
		if _, err := q.CheckSalesSKUCorrectionTarget(ctx, platformdb.CheckSalesSKUCorrectionTargetParams{
			WorkspaceID: params.WorkspaceID, StoreID: params.StoreID, ID: target,
		}); !salesImportQueryOK(w, err) {
			return false
		}
	}
	if current != target {
		if err := q.InsertSalesSKUCorrection(ctx, platformdb.InsertSalesSKUCorrectionParams{
			WorkspaceID: params.WorkspaceID, StoreID: params.StoreID, SourceRevision: params.SourceRevision,
			Sku: params.Sku, Revision: revision + 1, ListingID: target, ImportID: importID,
		}); !salesImportQueryOK(w, err) {
			return false
		}
	}
	if input.Status == "preview_ready" {
		_, err := refreshSalesPreview(ctx, q, params.WorkspaceID, importID, input, &report)
		return salesImportQueryOK(w, err)
	}
	return true
}

func refreshSalesPreview(ctx context.Context, q *platformdb.Queries, workspaceID, importID pgtype.UUID,
	input platformdb.GetSalesImportMappingInputRow, report *ingestion.SalesReport,
) (bool, error) {
	changed, err := report.RefreshMappings(ctx, q, workspaceID, input.StoreID, input.SourceRevision)
	if err != nil || !changed {
		return changed, err
	}
	payload, err := json.Marshal(report)
	if err != nil {
		return false, err
	}
	count, err := q.UpdateSalesPreviewMappings(ctx, platformdb.UpdateSalesPreviewMappingsParams{
		WorkspaceID: workspaceID, ID: importID, Report: payload,
	})
	if err == nil && count != 1 {
		err = errors.New("sales preview status changed during mapping update")
	}
	return true, err
}

func salesImportQueryOK(w http.ResponseWriter, err error) bool {
	if err == nil {
		return true
	}
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
	} else {
		fail(w, http.StatusServiceUnavailable, "IMPORTS_UNAVAILABLE")
	}
	return false
}
