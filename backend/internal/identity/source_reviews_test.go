package identity

import "testing"

func TestSourceReviewPreviewOmitsHiddenContentAndPreservesListingID(t *testing.T) {
	input := []byte(`[
		{"source_review_id":"1","source_listing_id":9007199254740993,"published_at":"2026-12-21T00:00:00Z","hidden":true,"text":"hidden","rating":5},
		{"source_review_id":"2","source_listing_id":"listing","published_at":"2026-12-21T00:00:00Z","hidden":false,"text":"visible","rating":0}
	]`)
	reviews, err := projectSourceReviews(input)
	if err != nil {
		t.Fatal(err)
	}
	if len(reviews) != 2 || reviews[0].ListingID != "9007199254740993" || !reviews[0].Hidden ||
		reviews[0].Text != "" || reviews[0].Rating != nil || reviews[1].ListingID != "listing" ||
		reviews[1].Text != "visible" || reviews[1].Rating != nil {
		t.Fatalf("unexpected preview: %+v", reviews)
	}
}
