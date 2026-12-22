package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type catalogVariant struct {
	ID        pgtype.UUID     `json:"id"`
	Name      string          `json:"name"`
	Packaging json.RawMessage `json:"packaging"`
	Revision  int64           `json:"revision"`
}

type packaging struct {
	AmountPerUnit string `json:"amount_per_unit"`
	Unit          string `json:"unit"`
	UnitsPerPack  int    `json:"units_per_pack"`
	Concentration string `json:"concentration"`
	Tester        bool   `json:"tester"`
}

type variantInput struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Revision  int64           `json:"revision"`
	Packaging *packagingInput `json:"packaging"`
}

type packagingInput struct {
	AmountPerUnit string `json:"amount_per_unit"`
	Unit          string `json:"unit"`
	UnitsPerPack  int    `json:"units_per_pack"`
	Concentration string `json:"concentration"`
	Tester        *bool  `json:"tester"`
}

var packagingAmount = regexp.MustCompile(`^(0|[1-9][0-9]{0,6})(\.[0-9]{1,3})?$`)

func (input variantInput) serializePackaging() ([]byte, bool) {
	return input.Packaging.serialize()
}

func (p *packagingInput) serialize() ([]byte, bool) {
	if p == nil {
		return nil, true
	}
	amount := strings.TrimSpace(p.AmountPerUnit)
	concentration := strings.Join(strings.Fields(p.Concentration), " ")
	if !packagingAmount.MatchString(amount) || !validCatalogName(concentration) ||
		p.UnitsPerPack < 1 || p.UnitsPerPack > 10000 || p.Tester == nil ||
		(p.Unit != "ml" && p.Unit != "g" && p.Unit != "unit") {
		return nil, false
	}
	if strings.Contains(amount, ".") {
		amount = strings.TrimRight(strings.TrimRight(amount, "0"), ".")
	}
	if amount == "0" || (p.Unit == "unit" && strings.Contains(amount, ".")) {
		return nil, false
	}
	body, err := json.Marshal(packaging{
		AmountPerUnit: amount, Unit: p.Unit, UnitsPerPack: p.UnitsPerPack,
		Concentration: concentration, Tester: *p.Tester,
	})
	return body, err == nil
}

func samePackaging(a, b []byte) bool {
	if len(a) == 0 || len(b) == 0 {
		return len(a) == len(b)
	}
	var left, right packaging
	return json.Unmarshal(a, &left) == nil && json.Unmarshal(b, &right) == nil && left == right
}

func (h *Handler) listVariants(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, _ pgx.Tx, workspaceID, productID pgtype.UUID) {
		rows, err := q.ListCatalogVariants(r.Context(), platformdb.ListCatalogVariantsParams{
			WorkspaceID: workspaceID, ProductID: productID,
		})
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "CATALOG_UNAVAILABLE")
			return
		}
		result := make([]catalogVariant, 0, len(rows))
		for _, row := range rows {
			result = append(result, catalogVariant{ID: row.ID, Name: row.Name, Packaging: row.Packaging, Revision: row.Revision})
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}

func (h *Handler) createVariant(w http.ResponseWriter, r *http.Request) {
	h.saveVariant(w, r, true)
}

func (h *Handler) updateVariant(w http.ResponseWriter, r *http.Request) {
	h.saveVariant(w, r, false)
}

func (h *Handler) saveVariant(w http.ResponseWriter, r *http.Request, create bool) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, tx pgx.Tx, workspaceID, productID pgtype.UUID) {
		var input variantInput
		if !decodeWorkspaceRequest(w, r, &input) {
			return
		}
		if !create {
			input.ID = chi.URLParam(r, "variantId")
		}
		id, valid := parseCatalogID(input.ID)
		name := strings.TrimSpace(input.Name)
		packagingJSON, validPackaging := input.serializePackaging()
		if !valid || !validCatalogName(name) || !validPackaging || (!create && input.Revision < 1) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var result catalogVariant
		var err error
		status := http.StatusCreated
		if create {
			var row platformdb.InsertCatalogVariantRow
			row, err = q.InsertCatalogVariant(ctx, platformdb.InsertCatalogVariantParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id, Name: name, Packaging: packagingJSON,
			})
			result = catalogVariant{ID: row.ID, Name: row.Name, Packaging: row.Packaging, Revision: row.Revision}
		} else {
			var row platformdb.UpdateCatalogVariantRow
			row, err = q.UpdateCatalogVariant(ctx, platformdb.UpdateCatalogVariantParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id, Name: name,
				Packaging: packagingJSON, ExpectedRevision: input.Revision,
			})
			result = catalogVariant{ID: row.ID, Name: row.Name, Packaging: row.Packaging, Revision: row.Revision}
			status = http.StatusOK
		}
		if errors.Is(err, pgx.ErrNoRows) {
			existing, lookupErr := q.GetCatalogVariant(ctx, platformdb.GetCatalogVariantParams{
				WorkspaceID: workspaceID, ProductID: productID, ID: id,
			})
			switch {
			case errors.Is(lookupErr, pgx.ErrNoRows):
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			case lookupErr != nil:
				catalogWriteFailure(w, lookupErr)
			case !create:
				fail(w, http.StatusConflict, "REVISION_CONFLICT")
			case existing.Name != name || !samePackaging(existing.Packaging, packagingJSON):
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
			default:
				writeCatalogJSON(w, http.StatusOK, catalogVariant{
					ID: existing.ID, Name: existing.Name, Packaging: existing.Packaging, Revision: existing.Revision,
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
		writeCatalogJSON(w, status, result)
	})
}

func (h *Handler) compareVariantPackaging(w http.ResponseWriter, r *http.Request) {
	h.withCatalogProduct(w, r, func(q *platformdb.Queries, _ pgx.Tx, workspaceID, productID pgtype.UUID) {
		left, leftOK := parseCatalogID(r.URL.Query().Get("left"))
		right, rightOK := parseCatalogID(r.URL.Query().Get("right"))
		if !leftOK || !rightOK || left == right {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		rows, err := q.GetVariantComparisonPair(r.Context(), platformdb.GetVariantComparisonPairParams{
			WorkspaceID: workspaceID, ProductID: productID, LeftID: left, RightID: right,
		})
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		if len(rows) != 2 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}

		result := struct {
			Status      string   `json:"status"`
			Differences []string `json:"differences"`
		}{Status: "insufficient_data", Differences: []string{}}
		var a, b packaging
		if len(rows[0].Packaging) > 0 && len(rows[1].Packaging) > 0 &&
			json.Unmarshal(rows[0].Packaging, &a) == nil && json.Unmarshal(rows[1].Packaging, &b) == nil {
			result.Status = "equivalent"
			for _, field := range []struct {
				name    string
				changed bool
			}{
				{"amount_per_unit", a.AmountPerUnit != b.AmountPerUnit},
				{"unit", a.Unit != b.Unit},
				{"units_per_pack", a.UnitsPerPack != b.UnitsPerPack},
				{"concentration", !strings.EqualFold(a.Concentration, b.Concentration)},
				{"tester", a.Tester != b.Tester},
			} {
				if field.changed {
					result.Status = "different"
					result.Differences = append(result.Differences, field.name)
				}
			}
		}
		writeCatalogJSON(w, http.StatusOK, result)
	})
}
