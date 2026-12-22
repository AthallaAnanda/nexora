package billing

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type Offer struct {
	WorkspaceID pgtype.UUID    `json:"workspace_id"`
	Reference   string         `json:"reference"`
	Plan        string         `json:"plan_id"`
	Kind        string         `json:"kind"`
	StartsAt    time.Time      `json:"starts_at"`
	EndsAt      time.Time      `json:"ends_at"`
	Price       *int64         `json:"approved_price_idr"`
	Limits      map[string]int `json:"limits"`
}

var units = []string{"brands", "products", "stores", "monitoring_terms", "social_accounts", "competitors", "competitor_products", "members", "analysis_runs"}

func (offer Offer) valid() bool {
	if !offer.WorkspaceID.Valid || offer.Reference == "" || utf8.RuneCountInString(offer.Reference) > 120 ||
		strings.ContainsFunc(offer.Reference, unicode.IsControl) || offer.StartsAt.Year() < 2 || offer.EndsAt.Year() > 9998 ||
		!offer.StartsAt.Before(offer.EndsAt) || !slices.Contains([]string{"starter", "growth", "scale"}, offer.Plan) ||
		!(offer.Kind == "pilot" && offer.Price == nil || offer.Kind == "subscription" && offer.Price != nil && *offer.Price > 0 && *offer.Price <= 999999999999) ||
		len(offer.Limits) != len(units) {
		return false
	}
	for _, unit := range units {
		if capacity, exists := offer.Limits[unit]; !exists || capacity < 0 || capacity > 1_000_000 {
			return false
		}
	}
	return true
}

// PublishOffer provisions pilot access, or records an approved quote awaiting
// payment. Only the internal command calls this operation.
func PublishOffer(ctx context.Context, tx pgx.Tx, offer Offer) (pgtype.UUID, error) {
	var id pgtype.UUID
	offer.Reference = strings.TrimSpace(offer.Reference)
	offer.StartsAt, offer.EndsAt = offer.StartsAt.UTC().Truncate(time.Microsecond), offer.EndsAt.UTC().Truncate(time.Microsecond)
	if !offer.valid() {
		return id, errors.New("invalid billing offer")
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_billing_operator"); err != nil {
		return id, err
	}
	if _, err := tx.Exec(ctx, "SELECT set_config('nexora.billing_operator_workspace',$1,true)", offer.WorkspaceID.String()); err != nil {
		return id, err
	}
	// Coordinate administrative grants with catalog mutations and invitation acceptance.
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1, 107971))", offer.WorkspaceID.String()); err != nil {
		return id, err
	}
	limits, err := json.Marshal(offer.Limits)
	if err != nil {
		return id, err
	}
	args := []any{offer.WorkspaceID, offer.Reference, offer.Plan, offer.Kind, offer.StartsAt, offer.EndsAt, offer.Price, limits}
	err = tx.QueryRow(ctx, `INSERT INTO workspace_billing_offers(workspace_id,reference,plan_id,kind,starts_at,ends_at,approved_price_idr,limits)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (workspace_id,reference) DO NOTHING RETURNING id`, args...).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		var same bool
		err = tx.QueryRow(ctx, `SELECT id,(plan_id,kind,starts_at,ends_at,approved_price_idr,limits)
			IS NOT DISTINCT FROM ($3::text,$4::text,$5::timestamptz,$6::timestamptz,$7::bigint,$8::jsonb)
			FROM workspace_billing_offers WHERE workspace_id=$1 AND reference=$2`, args...).Scan(&id, &same)
		if err == nil && !same {
			return id, errors.New("billing offer reference already used for different terms")
		}
	}
	if err != nil {
		return id, err
	}
	if offer.Kind == "pilot" {
		_, err = tx.Exec(ctx, `INSERT INTO workspace_billing_periods(workspace_id,offer_id,kind,starts_at,ends_at)
			VALUES ($1,$2,'pilot',$3,$4) ON CONFLICT (workspace_id,offer_id) DO NOTHING`, offer.WorkspaceID, id, offer.StartsAt, offer.EndsAt)
	}
	return id, err
}
