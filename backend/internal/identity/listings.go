package identity

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type catalogListing struct {
	ID                pgtype.UUID `json:"id"`
	StoreID           pgtype.UUID `json:"store_id"`
	VariantID         pgtype.UUID `json:"variant_id"`
	Sku               string      `json:"sku"`
	ExternalListingID pgtype.Text `json:"external_listing_id"`
	Revision          int64       `json:"revision"`
}

type listingRequest struct {
	ID                string `json:"id"`
	StoreID           string `json:"store_id"`
	VariantID         string `json:"variant_id"`
	SKU               string `json:"sku"`
	ExternalListingID string `json:"external_listing_id"`
	Revision          int64  `json:"revision"`
}

func (h *Handler) listListings(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, _ pgx.Tx, workspaceID, productID pgtype.UUID) {
		rows, err := q.ListCatalogListings(r.Context(), platformdb.ListCatalogListingsParams{
			WorkspaceID: workspaceID, ProductID: productID,
		})
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		result := make([]catalogListing, 0, len(rows))
		for _, row := range rows {
			result = append(result, catalogListing(row))
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createListing(w http.ResponseWriter, r *http.Request) {
	h.saveListing(w, r, true)
}

func (h *Handler) updateListing(w http.ResponseWriter, r *http.Request) {
	h.saveListing(w, r, false)
}

func (h *Handler) saveListing(w http.ResponseWriter, r *http.Request, create bool) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, tx pgx.Tx, workspaceID, productID pgtype.UUID) {
		var body listingRequest
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if !create {
			body.ID = chi.URLParam(r, "listingId")
		}
		id, validID := parseCatalogID(body.ID)
		storeID, validStore := parseCatalogID(body.StoreID)
		variantID, validVariant := parseCatalogID(body.VariantID)
		sku := strings.TrimSpace(body.SKU)
		externalID := strings.TrimSpace(body.ExternalListingID)
		if !validID || !validStore || !validVariant || !validCatalogName(sku) ||
			(externalID != "" && !validCatalogName(externalID)) || (!create && body.Revision < 1) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}

		ctx := r.Context()
		_, err := q.LockListingTargets(ctx, platformdb.LockListingTargetsParams{
			WorkspaceID: workspaceID, ProductID: productID, StoreID: storeID, VariantID: variantID,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		external := pgtype.Text{String: externalID, Valid: externalID != ""}
		var listing catalogListing
		status := http.StatusCreated
		if create {
			var row platformdb.InsertCatalogListingRow
			row, err = q.InsertCatalogListing(ctx, platformdb.InsertCatalogListingParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id, StoreID: storeID, VariantID: variantID,
				Sku: sku, ExternalListingID: external,
			})
			listing = catalogListing(row)
		} else {
			var row platformdb.UpdateCatalogListingRow
			row, err = q.UpdateCatalogListing(ctx, platformdb.UpdateCatalogListingParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id, StoreID: storeID, VariantID: variantID,
				Sku: sku, ExternalListingID: external, ExpectedRevision: body.Revision,
			})
			listing, status = catalogListing(row), http.StatusOK
		}
		if errors.Is(err, pgx.ErrNoRows) {
			existing, lookupErr := q.GetCatalogListing(ctx, platformdb.GetCatalogListingParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id,
			})
			switch {
			case create && errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case lookupErr != nil:
				fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			case !create:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			case existing.StoreID != storeID || existing.VariantID != variantID || existing.Sku != sku || existing.ExternalListingID != external:
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			default:
				writeCatalogJSON(w, http.StatusOK, catalogListing(existing))
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			var postgres *pgconn.PgError
			if errors.As(err, &postgres) && postgres.Code == "23505" && postgres.ConstraintName == "catalog_listings_active_sku_unique" {
				fail(w, http.StatusConflict, "SKU_CONFLICT")
			} else {
				catalogWriteFailure(w, err)
			}
			return
		}
		writeCatalogJSON(w, status, listing)
	})
}

func (h *Handler) archiveListing(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, tx pgx.Tx, workspaceID, productID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "listingId"))
		revision, err := strconv.ParseInt(r.URL.Query().Get("revision"), 10, 64)
		if !valid || err != nil || revision < 1 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		count, err := q.ArchiveCatalogListing(ctx, platformdb.ArchiveCatalogListingParams{
			WorkspaceID: workspaceID, ProductID: productID, ID: id, ExpectedRevision: revision,
		})
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if count == 0 {
			_, err := q.GetCatalogListing(ctx, platformdb.GetCatalogListingParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id,
			})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case err != nil:
				catalogWriteFailure(w, err)
			default:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			}
			return
		}
		if err := tx.Commit(ctx); err != nil {
			catalogWriteFailure(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
