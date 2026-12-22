package identity

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type competitorProduct struct {
	ID           pgtype.UUID `json:"id"`
	CompetitorID pgtype.UUID `json:"competitor_id"`
	Name         string      `json:"name"`
	Category     string      `json:"category"`
	Revision     int64       `json:"revision"`
}

type competitor struct {
	ID       pgtype.UUID         `json:"id"`
	Name     string              `json:"name"`
	Kind     string              `json:"kind"`
	Products []competitorProduct `json:"products"`
}

func (h *Handler) listCompetitors(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		q := h.queries.WithTx(tx)
		ctx := r.Context()
		rows, err := q.ListCatalogCompetitors(ctx, workspaceID)
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		products, err := q.ListCatalogCompetitorProducts(ctx, workspaceID)
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		grouped := make(map[pgtype.UUID][]competitorProduct, len(rows))
		for _, row := range products {
			grouped[row.CompetitorID] = append(grouped[row.CompetitorID], competitorProduct{
				ID: row.ID, CompetitorID: row.CompetitorID, Name: row.Name, Category: row.Category, Revision: row.Revision,
			})
		}
		result := make([]competitor, 0, len(rows))
		for _, row := range rows {
			items := grouped[row.ID]
			if items == nil {
				items = []competitorProduct{}
			}
			result = append(result, competitor{ID: row.ID, Name: row.Name, Kind: row.Kind, Products: items})
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createCompetitor(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			ID, Name, Kind string
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, valid := parseCatalogID(body.ID)
		name := strings.TrimSpace(body.Name)
		if !valid || !validCatalogName(name) || (body.Kind != "brand" && body.Kind != "store") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		row, err := q.InsertCatalogCompetitor(ctx, platformdb.InsertCatalogCompetitorParams{
			WorkspaceID: workspaceID, ID: id, Name: name, Kind: body.Kind,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			current, err := q.GetCatalogCompetitor(ctx, platformdb.GetCatalogCompetitorParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows), err == nil && (current.Name != name || current.Kind != body.Kind):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case err != nil:
				catalogWriteFailure(w, err)
			default:
				writeCatalogJSON(w, http.StatusOK, competitor{ID: current.ID, Name: current.Name, Kind: current.Kind, Products: []competitorProduct{}})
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
		writeCatalogJSON(w, http.StatusCreated, competitor{ID: row.ID, Name: row.Name, Kind: row.Kind, Products: []competitorProduct{}})
	})
}

func (h *Handler) createCompetitorProduct(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		competitorID, validCompetitor := parseCatalogID(chi.URLParam(r, "competitorId"))
		if !validCompetitor {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			ID, Name, Category string
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, validID := parseCatalogID(body.ID)
		name, category := strings.TrimSpace(body.Name), strings.TrimSpace(body.Category)
		if !validID || !validCatalogName(name) || !validCatalogName(category) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		_, err := q.GetCatalogCompetitor(ctx, platformdb.GetCatalogCompetitorParams{WorkspaceID: workspaceID, ID: competitorID})
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		row, err := q.InsertCatalogCompetitorProduct(ctx, platformdb.InsertCatalogCompetitorProductParams{
			WorkspaceID: workspaceID, CompetitorID: competitorID, ID: id, Name: name, Category: category,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			current, err := q.GetCatalogCompetitorProduct(ctx, platformdb.GetCatalogCompetitorProductParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows), err == nil && (current.ArchivedAt.Valid || current.Name != name || current.Category != category || current.CompetitorID != competitorID):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			case err != nil:
				catalogWriteFailure(w, err)
			default:
				writeCatalogJSON(w, http.StatusOK, competitorProduct{
					ID: current.ID, CompetitorID: current.CompetitorID, Name: current.Name, Category: current.Category, Revision: current.Revision,
				})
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
		writeCatalogJSON(w, http.StatusCreated, competitorProduct{
			ID: row.ID, CompetitorID: row.CompetitorID, Name: row.Name, Category: row.Category, Revision: row.Revision,
		})
	})
}

func (h *Handler) archiveCompetitorProduct(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		competitorID, validProfile := parseCatalogID(chi.URLParam(r, "competitorId"))
		id, validProduct := parseCatalogID(chi.URLParam(r, "competitorProductId"))
		revision, err := strconv.ParseInt(r.URL.Query().Get("revision"), 10, 64)
		if !validProfile || !validProduct || err != nil || revision < 1 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		q := h.queries.WithTx(tx)
		count, err := q.ArchiveCatalogCompetitorProduct(ctx, platformdb.ArchiveCatalogCompetitorProductParams{
			WorkspaceID: workspaceID, CompetitorID: competitorID, ID: id, ExpectedRevision: revision,
		})
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if count == 0 {
			current, err := q.GetCatalogCompetitorProduct(ctx, platformdb.GetCatalogCompetitorProductParams{WorkspaceID: workspaceID, ID: id})
			switch {
			case errors.Is(err, pgx.ErrNoRows), err == nil && (current.ArchivedAt.Valid || current.CompetitorID != competitorID):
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
