package connectors

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"
)

type marketplaceReview struct {
	Marketplace        string    `json:"marketplace"`
	ID                 string    `json:"source_review_id"`
	ListingID          string    `json:"source_listing_id"`
	VariantID          string    `json:"variant_id,omitempty"`
	PublishedAt        time.Time `json:"published_at"`
	Hidden             *bool     `json:"hidden"`
	Rating             *int      `json:"rating,omitempty"`
	Text               string    `json:"text,omitempty"`
	VerifiedPurchase   *bool     `json:"verified_purchase,omitempty"`
	ReviewerVisibility string    `json:"reviewer_visibility,omitempty"`
}

func normalizeMarketplaceReview(record *Record, platform string) error {
	const maxTextBytes = 16000
	var review marketplaceReview
	if err := json.Unmarshal(record.Payload, &review); err != nil {
		return err
	}
	if record.Stream != "reviews" || review.Marketplace != platform || review.ID != record.SourceID ||
		!validSourceIdentifier(review.ID) || !validSourceIdentifier(review.ListingID) ||
		(review.VariantID != "" && !validSourceIdentifier(review.VariantID)) ||
		review.PublishedAt.IsZero() || review.PublishedAt.Year() < 1 ||
		review.PublishedAt.After(record.SourceUpdatedAt) || review.Hidden == nil {
		return fmt.Errorf("invalid review identity, timestamp or visibility")
	}
	review.PublishedAt = review.PublishedAt.UTC()
	if *review.Hidden {
		review.Rating = nil
		review.Text = ""
		review.VariantID = ""
		review.VerifiedPurchase = nil
		review.ReviewerVisibility = ""
	} else {
		if len(review.Text) > maxTextBytes || strings.ContainsRune(review.Text, 0) {
			return fmt.Errorf("invalid review text")
		}
		if review.Rating != nil && (*review.Rating < 1 || *review.Rating > 5) {
			review.Rating = nil
		}
		if !slices.Contains([]string{"anonymous", "masked", "public"}, review.ReviewerVisibility) {
			review.ReviewerVisibility = ""
		}
	}
	payload, err := json.Marshal(review)
	if err == nil {
		record.Payload = payload
	}
	return err
}
