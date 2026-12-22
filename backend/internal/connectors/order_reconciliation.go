package connectors

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"
)

type orderReconciliation struct {
	Platform string           `json:"platform"`
	Hidden   *bool            `json:"hidden"`
	AsOf     *time.Time       `json:"as_of,omitempty"`
	Items    []reconciledItem `json:"items,omitempty"`
}

type reconciledItem struct {
	LineID    string `json:"line_id"`
	SKU       string `json:"sku"`
	Ordered   *int   `json:"ordered_quantity"`
	Fulfilled *int   `json:"fulfilled_quantity"`
	Returned  *int   `json:"physical_returned_quantity"`
	Reference string `json:"evidence_reference"`
}

func normalizeOrderReconciliation(record *Record, platform string) error {
	var report orderReconciliation
	if err := json.Unmarshal(record.Payload, &report); err != nil {
		return err
	}
	if record.Stream != "reconciliation" || report.Platform != platform || report.Hidden == nil || !validSourceIdentifier(record.SourceID) {
		return fmt.Errorf("invalid reconciliation identity or visibility")
	}
	if *report.Hidden {
		report.AsOf, report.Items = nil, nil
	} else {
		if report.AsOf == nil || report.AsOf.IsZero() || report.AsOf.UTC().Year() < 1 ||
			report.AsOf.After(record.SourceUpdatedAt) || report.AsOf.After(time.Now()) ||
			len(report.Items) == 0 || len(report.Items) > maxPageRecords {
			return fmt.Errorf("invalid reconciliation cutoff or item count")
		}
		seen := make(map[string]bool, len(report.Items))
		for _, item := range report.Items {
			if !validSourceIdentifier(item.LineID) || !validSourceIdentifier(item.SKU) ||
				!validSourceIdentifier(item.Reference) || seen[item.LineID] {
				return fmt.Errorf("invalid or duplicate reconciliation item identity")
			}
			if item.Ordered == nil || item.Fulfilled == nil || item.Returned == nil ||
				*item.Ordered < 1 || *item.Ordered > 999999999 || *item.Fulfilled < 0 ||
				*item.Fulfilled > *item.Ordered || *item.Returned < 0 || *item.Returned > *item.Fulfilled {
				return fmt.Errorf("invalid reconciliation quantities")
			}
			seen[item.LineID] = true
		}
		asOf := report.AsOf.UTC()
		report.AsOf = &asOf
		slices.SortFunc(report.Items, func(a, b reconciledItem) int { return strings.Compare(a.LineID, b.LineID) })
	}
	payload, err := json.Marshal(report)
	if err == nil {
		record.Payload = payload
	}
	return err
}
