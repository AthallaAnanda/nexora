package identity

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/billing"
)

func billingCheckoutError(w http.ResponseWriter, err error) {
	var pgErr *pgconn.PgError
	if errors.Is(err, billing.ErrCheckoutConflict) ||
		(errors.As(err, &pgErr) && (pgErr.Code == "23P01" || pgErr.Code == "23505")) {
		fail(w, http.StatusConflict, "BILLING_PERIOD_CONFLICT")
		return
	}
	reportReply(w, err, nil)
}

func (h *Handler) startBillingCheckout(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		if !h.dokuEnabled || h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "DOKU_SANDBOX_UNAVAILABLE")
			return
		}
		var body struct {
			Offer string `json:"offer_id"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		offer, valid := parseCatalogID(body.Offer)
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		id, err := billing.OpenCheckout(ctx, tx, h.jobs, workspace, offer)
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			billingCheckoutError(w, err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusAccepted, map[string]string{"invoice_id": id.String()})
	})
}

func (h *Handler) requestBillingPaymentCheck(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		if !h.dokuEnabled || h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "DOKU_SANDBOX_UNAVAILABLE")
			return
		}
		invoice, valid := parseCatalogID(chi.URLParam(r, "invoiceId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		err := billing.RequestPaymentCheck(ctx, tx, h.jobs, workspace, invoice)
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			billingCheckoutError(w, err)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	})
}
