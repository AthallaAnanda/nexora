package identity

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

func (h *Handler) marketplaceOrderEvidence(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	h.withWorkspaceScope(w, r, connectorAdmin, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		profile, exists := h.sourceProfile(workspaceID, chi.URLParam(r, "profile"))
		if !exists || profile.CommerceAccount == "" || !slices.Contains(profile.Streams, "orders") {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		orderID := r.URL.Query().Get("order_id")
		if orderID == "" || len(orderID) > 300 || strings.TrimSpace(orderID) != orderID || strings.ContainsRune(orderID, 0) {
			fail(w, http.StatusBadRequest, "INVALID_ORDER_ID")
			return
		}
		type returnProfile struct {
			Profile string `json:"profile"`
			Binding string `json:"binding"`
		}
		profiles := []returnProfile{}
		for _, candidate := range h.sources.List(workspaceID) {
			if candidate.CommerceAccount == profile.CommerceAccount && slices.Contains(candidate.Streams, "returns") {
				profiles = append(profiles, returnProfile{candidate.ID, candidate.Binding})
			}
		}
		pairs, _ := json.Marshal(profiles)
		row, err := h.queries.WithTx(tx).GetMarketplaceOrderEvidence(r.Context(), platformdb.GetMarketplaceOrderEvidenceParams{
			WorkspaceID: workspaceID, OrderProfile: profile.ID, OrderBinding: profile.Binding,
			OrderID: orderID, ReturnProfiles: pairs,
		})
		if !sourceQueryOK(w, err) {
			return
		}
		report, err := connectors.MarketplaceEvidence(profile.Platform, row.OrderPayload, row.ReturnPayloads)
		if err != nil || report.OrderID != orderID {
			fail(w, http.StatusServiceUnavailable, "CONNECTORS_UNAVAILABLE")
			return
		}
		truncated := len(report.Returns) > 100
		if truncated {
			report.Returns = report.Returns[:100]
		}
		writeCatalogJSON(w, http.StatusOK, struct {
			connectors.MarketplaceOrderEvidence
			OrderUpdatedAt   pgtype.Timestamptz `json:"order_updated_at"`
			OrderRevision    int64              `json:"order_revision"`
			ReturnsSyncedAt  pgtype.Timestamptz `json:"returns_synced_at"`
			ReturnsTruncated bool               `json:"returns_truncated"`
		}{report, row.OrderUpdatedAt, row.OrderRevision, row.ReturnsSyncedAt, truncated})
	})
}
