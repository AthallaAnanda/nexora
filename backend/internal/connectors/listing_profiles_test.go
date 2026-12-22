package connectors

import (
	"fmt"
	"strings"
	"testing"
)

func TestPartnerListingProfileRequiresExplicitReviewBinding(t *testing.T) {
	const workspace = "00000000-0000-4000-8000-000000000001"
	const store = "00000000-0000-4000-8000-000000000002"
	review := fmt.Sprintf(`{"workspace_id":%q,"id":"reviews","adapter":"marketplace_reviews","platform":"tokopedia",
		"account":"licensed-shop","endpoint":"https://reviews.example.test","token_env":"REVIEWS_TOKEN","streams":["reviews"]}`, workspace)
	catalog := fmt.Sprintf(`{"workspace_id":%q,"id":"product","adapter":"tiktok_shop","platform":"tokopedia",
		"account":"seller","partner_id":"app","signing_key_env":"SIGNING_KEY","token_env":"TOKEN","streams":["product_content"],
		"query":"999","catalog_store_id":%q,"listing_reference":"external-listing-12","listing_review_profile":"reviews"}`, workspace, store)
	load := func(reviewConfig string) (Profile, Profile) {
		t.Helper()
		registry, err := LoadRegistry("[" + catalog + "," + reviewConfig + "]")
		if err != nil {
			t.Fatal(err)
		}
		for workspaceID := range registry.profiles {
			product, _ := registry.Lookup(workspaceID, "product")
			reviews, _ := registry.Lookup(workspaceID, "reviews")
			return product, reviews
		}
		t.Fatal("missing workspace profiles")
		return Profile{}, Profile{}
	}
	product, reviews := load(review)
	rebound, _ := load(strings.Replace(review, "licensed-shop", "different-shop", 1))
	if product.ListingReviewBinding != reviews.Binding || product.ListingReference != "external-listing-12" ||
		product.PartnerProductID != "999" || product.CatalogStoreID != store || product.Binding == rebound.Binding {
		t.Fatalf("incorrect listing review binding: %+v", product)
	}
	for _, raw := range []string{
		"[" + catalog + "]",
		"[" + catalog + "," + strings.Replace(review, "tokopedia", "tiktok_shop", 1) + "]",
		"[" + catalog + "," + strings.Replace(review, workspace, "00000000-0000-4000-8000-000000000003", 1) + "]",
		"[" + catalog + "," + review + "," + strings.Replace(catalog, `"id":"product"`, `"id":"duplicate"`, 1) + "]",
		"[" + strings.Replace(catalog, `"listing_reference":"external-listing-12"`, `"listing_reference":""`, 1) + "," + review + "]",
	} {
		if _, err := LoadRegistry(raw); err == nil {
			t.Fatalf("accepted incorrect listing review binding: %s", raw)
		}
	}
}
