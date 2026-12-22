package reporting

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/csv"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"unicode"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func ExportPermission(cutoff string) string {
	return `EXISTS (
    SELECT 1 FROM workspace_memberships m
    WHERE m.workspace_id=$1 AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND m.revoked_at IS NULL
      AND (m.role='owner' OR (m.role='editor' AND EXISTS (
          SELECT 1 FROM workspace_report_export_grants g WHERE g.workspace_id=m.workspace_id AND g.user_id=m.user_id
            AND (` + cutoff + ` IS NULL OR g.granted_at<=` + cutoff + `)
      )))
)`
}

//go:embed store_comparison.sql
var StoreComparisonSQL string

var ErrInvalidFilters = errors.New("report filters do not belong to the snapshot")

type Filter struct {
	Run     pgtype.UUID
	Product pgtype.UUID
	Store   pgtype.UUID
}

type comparison struct {
	Run struct {
		ID          string
		From        string `json:"from_date"`
		Through     string `json:"through_date"`
		Timezone    string
		DatasetMode string `json:"dataset_mode"`
		Scope       string
	}
	ValidFilters bool `json:"valid_filters"`
	Rows         []struct {
		ID            string
		Name          string
		Platform      string
		Units         *int64
		AverageRating *float64 `json:"average_rating"`
		Reviews       int64
		RatedReviews  int64 `json:"rated_reviews"`
		Positive      int64
		Neutral       int64
		Negative      int64
	}
}

func Comparison(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID, filter Filter) (json.RawMessage, error) {
	var raw json.RawMessage
	if err := tx.QueryRow(ctx, StoreComparisonSQL, workspace, filter.Run, filter.Product, filter.Store).Scan(&raw); err != nil {
		return nil, err
	}
	var result struct {
		Valid bool `json:"valid_filters"`
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		return nil, err
	}
	if !result.Valid {
		return nil, ErrInvalidFilters
	}
	return raw, nil
}

func number(value *int64) string {
	if value == nil {
		return ""
	}
	return strconv.FormatInt(*value, 10)
}

func csvText(value string) string {
	trimmed := strings.TrimLeftFunc(value, func(r rune) bool {
		return unicode.IsSpace(r) || unicode.IsControl(r) || r == '\uFEFF'
	})
	if len(trimmed) < len(value) || strings.HasPrefix(trimmed, "=") || strings.HasPrefix(trimmed, "+") ||
		strings.HasPrefix(trimmed, "-") || strings.HasPrefix(trimmed, "@") {
		return "'" + value
	}
	return value
}

func exportCSV(raw json.RawMessage, filter Filter) ([]byte, error) {
	var result comparison
	if err := json.Unmarshal(raw, &result); err != nil {
		return nil, err
	}
	var content bytes.Buffer
	content.WriteString("\uFEFF")
	out := csv.NewWriter(&content)
	out.UseCRLF = true
	_ = out.Write([]string{"snapshot_id", "from_date", "through_date", "timezone", "dataset_mode", "scope", "product_filter", "store_filter",
		"store_id", "store", "platform", "units_sold_csv", "avg_rating", "review_count", "rated_review_count",
		"positive_count", "neutral_count", "negative_count"})
	run := result.Run
	for _, row := range result.Rows {
		rating := ""
		if row.AverageRating != nil {
			rating = strconv.FormatFloat(*row.AverageRating, 'f', 1, 64)
		}
		_ = out.Write([]string{run.ID, run.From, run.Through, run.Timezone, run.DatasetMode, run.Scope, filter.Product.String(),
			filter.Store.String(), row.ID, csvText(row.Name), row.Platform, number(row.Units), rating, number(&row.Reviews),
			number(&row.RatedReviews), number(&row.Positive), number(&row.Neutral), number(&row.Negative)})
	}
	out.Flush()
	return content.Bytes(), out.Error()
}
