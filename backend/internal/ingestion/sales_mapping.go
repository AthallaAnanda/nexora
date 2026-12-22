package ingestion

import (
	"context"
	"slices"

	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

func (report SalesReport) HasSKU(sku string) bool {
	return slices.ContainsFunc(report.Rows, func(row salesRow) bool { return row.SKU == sku })
}

func (report *SalesReport) RefreshMappings(ctx context.Context, q *platformdb.Queries, workspaceID, storeID pgtype.UUID, sourceRevision int64) (bool, error) {
	if len(report.Rows) == 0 {
		return false, nil
	}
	skus := make([]string, 0, len(report.Rows))
	for _, row := range report.Rows {
		skus = append(skus, row.SKU)
	}
	listings, err := q.FindSalesValidationListings(ctx, platformdb.FindSalesValidationListingsParams{
		WorkspaceID: workspaceID, StoreID: storeID, SourceRevision: sourceRevision, Skus: skus,
	})
	if err != nil {
		return false, err
	}
	bySKU := make(map[string]platformdb.FindSalesValidationListingsRow, len(listings))
	for _, listing := range listings {
		bySKU[listing.Sku] = listing
	}
	report.Issues = slices.DeleteFunc(report.Issues, func(issue rowIssue) bool { return issue.Code == "SKU_UNMAPPED" })
	report.UnmappedRows = 0
	changed := false
	for i := range report.Rows {
		row := &report.Rows[i]
		var nextID string
		var nextRevision int64
		if listing, ok := bySKU[row.SKU]; ok {
			nextID, nextRevision = listing.ID.String(), listing.Revision
		} else {
			report.UnmappedRows++
			report.Issues = append(report.Issues, rowIssue{Line: row.Line, Code: "SKU_UNMAPPED"})
		}
		changed = changed || row.ListingID != nextID || row.ListingRevision != nextRevision
		row.ListingID, row.ListingRevision = nextID, nextRevision
	}
	report.Preview = report.Rows[:min(salesPreviewSize, len(report.Rows))]
	return changed, nil
}
