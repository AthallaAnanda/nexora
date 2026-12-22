package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type benchmarkListingEvidence struct {
	Marketplace     string          `json:"marketplace"`
	Variant         string          `json:"variant"`
	SourceReference string          `json:"source_reference"`
	SourceURL       string          `json:"source_url,omitempty"`
	Packaging       json.RawMessage `json:"packaging"`
	NormalPrice     string          `json:"normal_price,omitempty"`
	PromoPrice      string          `json:"promo_price,omitempty"`
	Rating          *float64        `json:"rating,omitempty"`
}

var benchmarkPrice = regexp.MustCompile(`^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$`)

func (h *Handler) createBenchmarkListing(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, catalogAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var body struct {
			ID         string          `json:"id"`
			Kind       string          `json:"kind"`
			ProductID  string          `json:"product_id"`
			ObservedAt time.Time       `json:"observed_at"`
			Packaging  *packagingInput `json:"packaging"`
			benchmarkListingEvidence
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, validID := parseCatalogID(body.ID)
		product, validProduct := parseCatalogID(body.ProductID)
		evidence := body.benchmarkListingEvidence
		evidence.Variant = strings.TrimSpace(evidence.Variant)
		evidence.SourceReference = strings.TrimSpace(evidence.SourceReference)
		evidence.SourceURL = strings.TrimSpace(evidence.SourceURL)
		if evidence.SourceURL != "" {
			source, err := url.Parse(evidence.SourceURL)
			if err != nil || source.Scheme != "https" || source.Hostname() == "" || source.User != nil || len(evidence.SourceURL) > 1000 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			if evidence.SourceReference == "" {
				evidence.SourceReference = evidence.SourceURL
			}
		}
		pack, validPackaging := body.Packaging.serialize()
		evidence.Packaging = pack
		normal, _ := strconv.ParseFloat(evidence.NormalPrice, 64)
		promo, _ := strconv.ParseFloat(evidence.PromoPrice, 64)
		if !validID || !validProduct || !validPackaging || !validCatalogName(evidence.Variant) ||
			(evidence.SourceURL == "" && evidence.SourceReference == "") || len(evidence.SourceReference) > 1000 ||
			!slices.Contains([]string{"shopee", "tiktok_shop", "tokopedia"}, evidence.Marketplace) ||
			(body.Kind != "own" && body.Kind != "peer") ||
			body.ObservedAt.Year() < 2 || body.ObservedAt.After(time.Now()) ||
			(evidence.NormalPrice != "" && !benchmarkPrice.MatchString(evidence.NormalPrice)) ||
			(evidence.PromoPrice != "" && !benchmarkPrice.MatchString(evidence.PromoPrice)) ||
			(evidence.NormalPrice != "" && evidence.PromoPrice != "" && promo > normal) ||
			(evidence.Rating != nil && (*evidence.Rating < 0 || *evidence.Rating > 5)) ||
			(evidence.NormalPrice == "" && evidence.PromoPrice == "" && evidence.Rating == nil) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		payload, err := json.Marshal(evidence)
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		observed := body.ObservedAt.Truncate(time.Microsecond)
		tag, err := tx.Exec(ctx, `INSERT INTO benchmark_listing_observations (workspace_id,id,kind,product_id,dataset_mode,observed_at,evidence)
			SELECT w.id,$2,$3,$4,w.dataset_mode,$5,$6::jsonb FROM workspaces w WHERE w.id=$1 AND (
				($3='own' AND EXISTS (SELECT 1 FROM catalog_products p WHERE p.workspace_id=w.id AND p.id=$4 AND p.archived_at IS NULL))
				OR ($3='peer' AND EXISTS (SELECT 1 FROM catalog_competitor_products p WHERE p.workspace_id=w.id AND p.id=$4 AND p.archived_at IS NULL))
			) ON CONFLICT (workspace_id,id) DO NOTHING`, workspaceID, id, body.Kind, product, observed, payload)
		status := http.StatusCreated
		if err == nil && tag.RowsAffected() == 0 {
			var identical bool
			err = tx.QueryRow(ctx, `SELECT kind=$3 AND product_id=$4 AND observed_at=$5 AND evidence=$6::jsonb
				FROM benchmark_listing_observations WHERE workspace_id=$1 AND id=$2`, workspaceID, id, body.Kind, product, observed, payload).Scan(&identical)
			if errors.Is(err, pgx.ErrNoRows) {
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				return
			}
			if err == nil && !identical {
				fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
				return
			}
			status = http.StatusOK
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			catalogWriteFailure(w, err)
			return
		}
		writeCatalogJSON(w, status, map[string]string{"id": id.String()})
	})
}
