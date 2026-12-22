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

func billingVerification(ctx context.Context, pool *pgxpool.Pool, inspect bool) error {
	input := json.NewDecoder(io.LimitReader(os.Stdin, 64<<10))
	input.DisallowUnknownFields()
	var request billing.ManualPayment
	var lookup billing.InvoiceLookup
	var target any = &request
	if inspect {
		target = &lookup
	}
	if err := input.Decode(target); err != nil {
		return fmt.Errorf("read billing verification request: %w", err)
	}
	if err := input.Decode(new(any)); !errors.Is(err, io.EOF) {
		return errors.New("expected one billing verification request")
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var output any
	if inspect {
		output, err = billing.InspectPayment(ctx, tx, lookup)
	} else {
		id, verifyErr := billing.VerifyManualPayment(ctx, tx, request)
		err = verifyErr
		output = map[string]string{"invoice_id": id.String()}
	}
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(output)
}
