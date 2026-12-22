package ingestion

import (
	"bytes"
	"encoding/csv"
	"errors"
	"io"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const maxSalesRows = 10000
const salesPreviewSize = 20

type salesRow struct {
	Line            int    `json:"line"`
	SourceRowID     string `json:"source_row_id"`
	BusinessDate    string `json:"business_date"`
	SKU             string `json:"sku"`
	UnitsSold       int64  `json:"units_sold"`
	ListingID       string `json:"listing_id,omitempty"`
	ListingRevision int64  `json:"listing_revision,omitempty"`
}

type rowIssue struct {
	Line int    `json:"line"`
	Code string `json:"code"`
}

type SalesReport struct {
	FileError    string     `json:"file_error,omitempty"`
	ValidRows    int        `json:"valid_rows"`
	RejectedRows int        `json:"rejected_rows"`
	UnmappedRows int        `json:"unmapped_rows"`
	Issues       []rowIssue `json:"issues"`
	Preview      []salesRow `json:"preview"`
	Rows         []salesRow `json:"rows"`
}

func emptySalesReport() SalesReport {
	return SalesReport{Issues: []rowIssue{}, Preview: []salesRow{}, Rows: []salesRow{}}
}

func parseSalesCSV(data []byte, from, through time.Time) SalesReport {
	report := emptySalesReport()
	if !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0 {
		report.FileError = "INVALID_ENCODING"
		return report
	}
	reader := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))))
	header, err := reader.Read()
	columns := map[string]int{}
	for i, field := range header {
		columns[strings.TrimSpace(field)] = i
	}
	required := [...]string{"source_row_id", "business_date", "sku", "units_sold"}
	if err != nil || len(header) != len(required) || len(columns) != len(required) {
		report.FileError = "INVALID_HEADER"
		return report
	}
	for _, field := range required {
		if _, found := columns[field]; !found {
			report.FileError = "INVALID_HEADER"
			return report
		}
	}

	seen := map[string]bool{}
	for n := 0; ; n++ {
		fields, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if n >= maxSalesRows {
			failed := emptySalesReport()
			failed.FileError = "TOO_MANY_ROWS"
			return failed
		}
		if err != nil {
			var parseErr *csv.ParseError
			if !errors.As(err, &parseErr) {
				failed := emptySalesReport()
				failed.FileError = "INVALID_CSV"
				return failed
			}
			report.Issues = append(report.Issues, rowIssue{Line: parseErr.StartLine, Code: "INVALID_CSV_ROW"})
			continue
		}
		line, _ := reader.FieldPos(0)
		row := salesRow{
			Line: line, SourceRowID: strings.TrimSpace(fields[columns["source_row_id"]]),
			BusinessDate: strings.TrimSpace(fields[columns["business_date"]]), SKU: strings.TrimSpace(fields[columns["sku"]]),
		}
		date, dateErr := time.Parse(time.DateOnly, row.BusinessDate)
		units, unitsErr := strconv.ParseInt(strings.TrimSpace(fields[columns["units_sold"]]), 10, 32)
		switch {
		case !validSalesIdentifier(row.SourceRowID):
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "INVALID_SOURCE_ROW_ID"})
		case seen[row.SourceRowID]:
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "DUPLICATE_SOURCE_ROW_ID"})
		case !validSalesIdentifier(row.SKU):
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "INVALID_SKU"})
		case dateErr != nil || date.Before(from) || date.After(through):
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "INVALID_BUSINESS_DATE"})
		case unitsErr != nil || units < 0:
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "INVALID_UNITS_SOLD"})
		default:
			row.UnitsSold = units
			report.Rows = append(report.Rows, row)
			seen[row.SourceRowID] = true
		}
	}
	report.RejectedRows, report.ValidRows = len(report.Issues), len(report.Rows)
	if report.ValidRows == 0 && report.RejectedRows == 0 {
		report.FileError = "EMPTY_FILE"
	}
	return report
}

func validSalesIdentifier(value string) bool {
	return value != "" && len(value) <= 200 && !strings.ContainsAny(value, "\r\n\t")
}
