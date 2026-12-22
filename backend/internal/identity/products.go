package identity

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type catalogName struct {
	ID   pgtype.UUID `json:"id"`
	Name string      `json:"name"`
}

type catalogProduct struct {
	ID       pgtype.UUID `json:"id"`
	BrandID  pgtype.UUID `json:"brand_id"`
	Name     string      `json:"name"`
	Category string      `json:"category"`
	Aliases  []string    `json:"aliases"`
	Revision int64       `json:"revision"`
}

type productInput struct {
	Name     string   `json:"name"`
	Category string   `json:"category"`
	Aliases  []string `json:"aliases"`
}

func (p *productInput) normalize() bool {
	p.Name, p.Category = strings.TrimSpace(p.Name), strings.TrimSpace(p.Category)
	if !validCatalogName(p.Name) || !validCatalogName(p.Category) || len(p.Aliases) > 20 {
		return false
	}
	aliases := make([]string, 0, len(p.Aliases))
	seen := make(map[string]bool, len(p.Aliases))
	for _, raw := range p.Aliases {
		alias := strings.TrimSpace(raw)
		if !validCatalogName(alias) {
			return false
		}
		key := strings.ToLower(alias)
		if !seen[key] {
			aliases = append(aliases, alias)
			seen[key] = true
		}
	}
	p.Aliases = aliases
	return true
}

func parseCatalogID(raw string) (pgtype.UUID, bool) {
	var id pgtype.UUID
	err := id.Scan(raw)
	return id, err == nil && id.Valid && id.Bytes != [16]byte{}
}

func catalogWriteFailure(w http.ResponseWriter, err error) {
	var quota *quotaExceeded
	if errors.As(err, &quota) {
		writeCatalogQuotaError(w, quota)
		return
	}
	var postgres *pgconn.PgError
	if errors.As(err, &postgres) && postgres.Code == "23505" {
		fail(w, http.StatusConflict, "NAME_CONFLICT")
		return
	}
	fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
}

func (h *Handler) listBrands(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListCatalogBrands(r.Context(), workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		result := make([]catalogName, 0, len(rows))
		for _, row := range rows {
			result = append(result, catalogName(row))
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createBrand(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			ID, Name string
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		name := strings.TrimSpace(body.Name)
		id, valid := parseCatalogID(body.ID)
		if !valid || !validCatalogName(name) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.InsertCatalogBrand(ctx, platformdb.InsertCatalogBrandParams{WorkspaceID: workspaceID, ID: id, Name: name})
		if errors.Is(err, pgx.ErrNoRows) {
			existing, err := q.GetCatalogBrand(ctx, platformdb.GetCatalogBrandParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows), err == nil && existing.Name != name:
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case err != nil:
				catalogWriteFailure(w, err)
			default:
				writeCatalogJSON(w, http.StatusOK, catalogName(existing))
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		writeCatalogJSON(w, http.StatusCreated, catalogName(row))
	})
}

func (h *Handler) listProducts(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListCatalogProducts(r.Context(), workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		result := make([]catalogProduct, 0, len(rows))
		for _, row := range rows {
			result = append(result, catalogProduct(row))
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createProduct(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			productInput
			ID      string `json:"id"`
			BrandID string `json:"brand_id"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, idValid := parseCatalogID(body.ID)
		brandID, brandValid := parseCatalogID(body.BrandID)
		if !idValid || !brandValid || !body.normalize() {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.InsertCatalogProduct(ctx, platformdb.InsertCatalogProductParams{
			WorkspaceID: workspaceID, BrandID: brandID, ID: id, Name: body.Name, Category: body.Category, Aliases: body.Aliases,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			if _, err := q.GetCatalogBrand(ctx, platformdb.GetCatalogBrandParams{WorkspaceID: workspaceID, ID: brandID}); err != nil {
				if errors.Is(err, pgx.ErrNoRows) {
					fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				} else {
					catalogWriteFailure(w, err)
				}
				return
			}
			existing, err := q.GetCatalogProduct(ctx, platformdb.GetCatalogProductParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case err != nil:
				catalogWriteFailure(w, err)
			case existing.BrandID != brandID || existing.Name != body.Name || existing.Category != body.Category || !slices.Equal(existing.Aliases, body.Aliases):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			default:
				writeCatalogJSON(w, http.StatusOK, catalogProduct(existing))
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		writeCatalogJSON(w, http.StatusCreated, catalogProduct(row))
	})
}

func (h *Handler) updateProduct(w http.ResponseWriter, r *http.Request) {
	h.mutateProduct(w, r, false)
}

func (h *Handler) archiveProduct(w http.ResponseWriter, r *http.Request) {
	h.mutateProduct(w, r, true)
}

func (h *Handler) mutateProduct(w http.ResponseWriter, r *http.Request, archive bool) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "productId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		var product catalogProduct
		var err error
		if archive {
			revision, parseErr := strconv.ParseInt(r.URL.Query().Get("revision"), 10, 64)
			if parseErr != nil || revision < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			var count int64
			count, err = q.ArchiveCatalogProduct(ctx, platformdb.ArchiveCatalogProductParams{
				WorkspaceID: workspaceID, ID: id, ExpectedRevision: revision,
			})
			if err == nil && count == 0 {
				err = pgx.ErrNoRows
			}
		} else {
			var body struct {
				productInput
				Revision int64 `json:"revision"`
			}
			if !decodeWorkspaceRequest(w, r, &body) {
				return
			}
			if body.Revision < 1 || !body.normalize() {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			var updated platformdb.UpdateCatalogProductRow
			updated, err = q.UpdateCatalogProduct(ctx, platformdb.UpdateCatalogProductParams{
				WorkspaceID: workspaceID, ID: id, ExpectedRevision: body.Revision,
				Name: body.Name, Category: body.Category, Aliases: body.Aliases,
			})
			product = catalogProduct(updated)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			_, lookupErr := q.GetCatalogProduct(ctx, platformdb.GetCatalogProductParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case lookupErr != nil:
				catalogWriteFailure(w, lookupErr)
			default:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			}
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if archive {
			w.WriteHeader(http.StatusNoContent)
		} else {
			writeCatalogJSON(w, http.StatusOK, product)
		}
	})
}

func (h *Handler) withCatalogProduct(w http.ResponseWriter, r *http.Request, action func(*platformdb.Queries, pgx.Tx, pgtype.UUID, pgtype.UUID)) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		productID, valid := parseCatalogID(chi.URLParam(r, "productId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		q := h.queries.WithTx(tx)
		_, err := q.GetCatalogProduct(r.Context(), platformdb.GetCatalogProductParams{WorkspaceID: workspaceID, ID: productID})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		action(q, tx, workspaceID, productID)
	})
}
