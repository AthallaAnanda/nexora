package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"

	"nexora/internal/billing"
)

func publishBillingOffer(ctx context.Context, pool *pgxpool.Pool) error {
	input := json.NewDecoder(io.LimitReader(os.Stdin, 64<<10))
	input.DisallowUnknownFields()
	var offer billing.Offer
	if err := input.Decode(&offer); err != nil {
		return fmt.Errorf("read billing offer: %w", err)
	}
	if err := input.Decode(new(any)); !errors.Is(err, io.EOF) {
		return errors.New("expected one billing offer")
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	id, err := billing.PublishOffer(ctx, tx, offer)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(map[string]string{"offer_id": id.String()})
}
