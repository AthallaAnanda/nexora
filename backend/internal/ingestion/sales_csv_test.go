package ingestion

import (
	"strings"
	"testing"
	"time"
)

func TestParseSalesCSV(t *testing.T) {
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	through := from.AddDate(0, 0, 30)
	t.Run("reordered headers and physical line numbers", func(t *testing.T) {
		input := "\xef\xbb\xbfsku,units_sold,source_row_id,business_date\r\n" +
			"\"invalid\nSKU\",2,source-1,2026-01-01\r\n" +
			"SKU,2147483648,source-2,2026-01-02\r\n" +
			"SKU,0,source-3,2026-01-31\r\n" +
			"extra,SKU,1,source-4,2026-01-31\r\n"
		report := parseSalesCSV([]byte(input), from, through)
		if report.FileError != "" || report.ValidRows != 1 || report.RejectedRows != 3 ||
			report.Rows[0].Line != 5 || report.Rows[0].UnitsSold != 0 ||
			report.Issues[0] != (rowIssue{Line: 2, Code: "INVALID_SKU"}) ||
			report.Issues[1] != (rowIssue{Line: 4, Code: "INVALID_UNITS_SOLD"}) ||
			report.Issues[2] != (rowIssue{Line: 6, Code: "INVALID_CSV_ROW"}) {
			t.Fatalf("unexpected report: %+v", report)
		}
	})
	const header = "source_row_id,business_date,sku,units_sold\n"
	for _, tc := range []struct{ name, input, want string }{
		{"duplicate header", "source_row_id,business_date,sku,sku\n", "INVALID_HEADER"},
		{"invalid encoding", header + "\xff", "INVALID_ENCODING"},
		{"no data", header, "EMPTY_FILE"},
		{"row cap", header + strings.Repeat("row,2026-01-01,SKU,1\n", maxSalesRows+1), "TOO_MANY_ROWS"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			report := parseSalesCSV([]byte(tc.input), from, through)
			if report.FileError != tc.want || report.ValidRows != 0 {
				t.Fatalf("wanted %s, got %+v", tc.want, report)
			}
		})
	}
}
