package connectors

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
)

var profileName = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,63}$`)

var marketplaceStreams = []string{"shops", "catalog", "listings", "skus", "variants", "orders", "returns", "sales", "reviews", "product_content", "reconciliation", "purchase_identity"}
var socialStreams = []string{"profiles", "posts", "comments", "replies", "engagement", "search", "hashtags", "creators", "competitors"}

var Platforms = []string{"shopee", "tiktok_shop", "tokopedia", "tiktok", "instagram", "x", "youtube"}

type profileConfig struct {
	Adapter              string   `json:"adapter"`
	Query                string   `json:"query"`
	PartnerID            string   `json:"partner_id"`
	SigningKeyEnv        string   `json:"signing_key_env"`
	DownloadHost         string   `json:"download_host"`
	MaxPages             int      `json:"max_pages"`
	WorkspaceID          string   `json:"workspace_id"`
	ID                   string   `json:"id"`
	Platform             string   `json:"platform"`
	Account              string   `json:"account"`
	CatalogStoreID       string   `json:"catalog_store_id"`
	ReplyStoreID         string   `json:"reply_store_id"`
	ReplyAccountID       string   `json:"reply_account_id"`
	ListingReference     string   `json:"listing_reference"`
	ListingReviewProfile string   `json:"listing_review_profile"`
	OrderProfile         string   `json:"order_profile"`
	ReverseTracking      bool     `json:"reverse_tracking"`
	Endpoint             string   `json:"endpoint"`
	TokenEnv             string   `json:"token_env"`
	TokenFile            string   `json:"token_file"`
	IntervalMinutes      *int     `json:"interval_minutes"`
	Streams              []string `json:"streams"`
}

type Profile struct {
	ID                   string
	Platform             string
	Interval             time.Duration
	Streams              []string
	Binding              string
	CommerceAccount      string
	CatalogStoreID       string
	ReplyStoreID         pgtype.UUID
	ReplyAccountID       string
	ListingReference     string
	ListingReviewProfile string
	ListingReviewBinding string
	PartnerProductID     string
	OrderProfile         string
	ReviewPreview        bool
	ReverseTracking      bool
	SocialAdapter        string
	feed                 Feed
}

func (p Profile) Ready() bool {
	if feed, ok := p.feed.(*tokenFileFeed); ok {
		return feed.ready()
	}
	return p.feed != nil
}

type Registry struct {
	profiles map[pgtype.UUID]map[string]Profile
}

func LoadRegistry(raw string) (*Registry, error) {
	registry := &Registry{profiles: make(map[pgtype.UUID]map[string]Profile)}
	if raw == "" {
		return registry, nil
	}
	var configs []profileConfig
	if err := json.Unmarshal([]byte(raw), &configs); err != nil {
		return nil, fmt.Errorf("invalid SOURCE_CONNECTOR_PROFILES JSON")
	}
	for i, config := range configs {
		profile, workspaceID, err := newProfile(config)
		if err != nil {
			return nil, fmt.Errorf("source profile %d: %w", i+1, err)
		}
		if registry.profiles[workspaceID] == nil {
			registry.profiles[workspaceID] = make(map[string]Profile)
		}
		if _, exists := registry.profiles[workspaceID][profile.ID]; exists {
			return nil, fmt.Errorf("source profile %d: duplicate workspace and profile", i+1)
		}
		registry.profiles[workspaceID][profile.ID] = profile
	}
	for _, profiles := range registry.profiles {
		bound := make(map[[2]string]bool)
		for id, profile := range profiles {
			if profile.OrderProfile == "" {
				continue
			}
			order, exists := profiles[profile.OrderProfile]
			if !exists || order.Platform != profile.Platform || order.CommerceAccount == "" || !slices.Equal(order.Streams, []string{"orders"}) {
				return nil, fmt.Errorf("source profile %q: order_profile must refer to a native order profile for the same workspace and platform", id)
			}
			key := [2]string{order.ID, profile.Streams[0]}
			if bound[key] {
				return nil, fmt.Errorf("source profile %q: %q already has a %s feed", id, order.ID, key[1])
			}
			if key[1] == "purchase_identity" && order.CatalogStoreID == "" {
				return nil, fmt.Errorf("source profile %q: purchase_identity requires catalog_store_id on the native order profile", id)
			}
			bound[key] = true
			profile.CommerceAccount = order.CommerceAccount
			binding, _ := json.Marshal([]string{profile.Binding, order.ID, order.Binding})
			profile.Binding = fmt.Sprintf("%x", sha256.Sum256(binding))
			profiles[id] = profile
		}
		if err := bindListingReviewProfiles(profiles); err != nil {
			return nil, err
		}
	}
	return registry, nil
}

func bindListingReviewProfiles(profiles map[string]Profile) error {
	type reviewScope struct {
		commerceAccount string
		store           string
	}
	reviewScopes := make(map[string]reviewScope)
	storeReviews := make(map[string]string)
	accountStores := make(map[string]string)
	listings := make(map[[2]string]bool)
	products := make(map[[2]string]bool)
	for id, profile := range profiles {
		if profile.ListingReviewProfile == "" {
			continue
		}
		review, exists := profiles[profile.ListingReviewProfile]
		if !exists || review.Platform != profile.Platform || !review.ReviewPreview {
			return fmt.Errorf("source profile %q: listing_review_profile must refer to a review feed in the same workspace and platform", id)
		}
		scope := reviewScope{profile.CommerceAccount, profile.CatalogStoreID}
		if previous, ok := reviewScopes[review.ID]; ok && previous != scope {
			return fmt.Errorf("source profile %q: a listing review feed must stay within one seller account and catalog store", id)
		}
		if other := storeReviews[profile.CatalogStoreID]; other != "" && other != review.ID {
			return fmt.Errorf("source profile %q: catalog store already has a different listing review feed", id)
		}
		if other := accountStores[profile.CommerceAccount]; other != "" && other != profile.CatalogStoreID {
			return fmt.Errorf("source profile %q: seller account already belongs to a different catalog store", id)
		}
		listingKey := [2]string{review.ID, profile.ListingReference}
		productKey := [2]string{profile.CommerceAccount, profile.PartnerProductID}
		if listings[listingKey] || products[productKey] {
			return fmt.Errorf("source profile %q: duplicate listing reference or Partner Center product", id)
		}
		reviewScopes[review.ID], storeReviews[profile.CatalogStoreID] = scope, review.ID
		accountStores[profile.CommerceAccount] = profile.CatalogStoreID
		listings[listingKey], products[productKey] = true, true
		binding, _ := json.Marshal([]string{profile.Binding, review.ID, review.Binding})
		profile.Binding = fmt.Sprintf("%x", sha256.Sum256(binding))
		profile.ListingReviewBinding = review.Binding
		profiles[id] = profile
	}
	return nil
}

func newProfile(config profileConfig) (Profile, pgtype.UUID, error) {
	var workspaceID pgtype.UUID
	if workspaceID.Scan(config.WorkspaceID) != nil || !workspaceID.Valid || !profileName.MatchString(config.ID) ||
		!slices.Contains(Platforms, config.Platform) || config.Account == "" || len(config.Account) > 200 {
		return Profile{}, workspaceID, fmt.Errorf("invalid workspace, profile, platform or account")
	}
	if config.Adapter == "" {
		config.Adapter = "feed"
	}
	var replyStore pgtype.UUID
	if config.ReplyStoreID != "" || config.ReplyAccountID != "" {
		if config.Adapter != "licensed_social" || !slices.Contains(config.Streams, "replies") ||
			!validSourceIdentifier(config.ReplyAccountID) || replyStore.Scan(config.ReplyStoreID) != nil || !replyStore.Valid {
			return Profile{}, workspaceID, fmt.Errorf("reply binding requires licensed_social with replies, a store UUID and a native account ID")
		}
	}
	if config.ListingReference != "" || config.ListingReviewProfile != "" {
		if config.Adapter != "tiktok_shop" || !slices.Equal(config.Streams, []string{"product_content"}) ||
			config.CatalogStoreID == "" || !validSourceIdentifier(config.ListingReference) ||
			!profileName.MatchString(config.ListingReviewProfile) || config.ListingReviewProfile == config.ID {
			return Profile{}, workspaceID, fmt.Errorf("listing_reference and listing_review_profile require a Partner Center product_content profile with catalog_store_id")
		}
	}
	if (config.OrderProfile != "" && config.Adapter != "order_reconciliation" && config.Adapter != "licensed_purchase_identity") ||
		(slices.Contains(config.Streams, "reconciliation") && config.Adapter != "order_reconciliation") ||
		(slices.Contains(config.Streams, "purchase_identity") && config.Adapter != "licensed_purchase_identity") {
		return Profile{}, workspaceID, fmt.Errorf("order_profile and supplemental order streams require a dedicated adapter")
	}
	if config.Endpoint == "" {
		config.Endpoint = map[string]string{
			"x":              "https://api.x.com/2/tweets/search/recent",
			"x_profile":      "https://api.x.com/2/users",
			"brandwatch":     "https://api.brandwatch.com",
			"meltwater":      "https://api.meltwater.com",
			"youtube":        "https://www.googleapis.com/youtube/v3",
			"tiktok_display": "https://open.tiktokapis.com",
			"shopee":         "https://partner.shopeemobile.com",
			"tiktok_shop":    "https://open-api.tiktokglobalshop.com",
		}[config.Adapter]
	}
	endpoint, err := url.Parse(config.Endpoint)
	if err != nil || endpoint.Hostname() == "" || endpoint.User != nil || endpoint.Fragment != "" || endpoint.RawQuery != "" ||
		(endpoint.Scheme != "https" && !(endpoint.Scheme == "http" && net.ParseIP(endpoint.Hostname()).IsLoopback())) {
		return Profile{}, workspaceID, fmt.Errorf("endpoint must be an HTTPS URL or HTTP loopback URL without query or credentials")
	}
	token := os.Getenv(config.TokenEnv)
	if (config.TokenEnv == "") == (config.TokenFile == "") || (config.TokenFile != "" && !filepath.IsAbs(config.TokenFile)) {
		return Profile{}, workspaceID, fmt.Errorf("configure either token_env or an absolute token_file")
	}
	allowed := socialStreams
	if slices.Contains(Platforms[:3], config.Platform) {
		allowed = marketplaceStreams
	}
	if len(config.Streams) == 0 {
		return Profile{}, workspaceID, fmt.Errorf("at least one stream is required")
	}
	slices.Sort(config.Streams)
	if len(slices.Compact(config.Streams)) != len(config.Streams) {
		return Profile{}, workspaceID, fmt.Errorf("streams must be unique")
	}
	for _, stream := range config.Streams {
		if !slices.Contains(allowed, stream) {
			return Profile{}, workspaceID, fmt.Errorf("unsupported stream for platform")
		}
	}
	interval := 60
	if config.Adapter == "x" || config.Adapter == "x_profile" || config.Adapter == "brandwatch" || config.Adapter == "meltwater" ||
		(config.Adapter == "youtube" && slices.Equal(config.Streams, []string{"search"})) {
		interval = 0
	}
	if config.IntervalMinutes != nil {
		interval = *config.IntervalMinutes
	}
	if interval < 0 || interval > 10080 {
		return Profile{}, workspaceID, fmt.Errorf("interval_minutes must be between 0 and 10080")
	}
	bindingMaterial, _ := json.Marshal([]any{config.Platform, config.Account, config.Endpoint, config.Streams})
	profile := Profile{ID: config.ID, Platform: config.Platform, Streams: config.Streams, Interval: time.Duration(interval) * time.Minute, Binding: fmt.Sprintf("%x", sha256.Sum256(bindingMaterial)), ReverseTracking: config.ReverseTracking}
	profile.OrderProfile = config.OrderProfile
	if config.Adapter != "feed" {
		binding := []any{config.Adapter, config.Platform, config.Account, config.Endpoint, config.Query, config.DownloadHost, config.PartnerID, config.Streams}
		if config.ReverseTracking {
			binding = append(binding, config.ReverseTracking)
		}
		if config.ListingReviewProfile != "" {
			binding = append(binding, config.CatalogStoreID, config.ListingReference)
			profile.ListingReference, profile.ListingReviewProfile, profile.PartnerProductID = config.ListingReference, config.ListingReviewProfile, config.Query
		}
		if replyStore.Valid {
			binding = append(binding, replyStore.String(), config.ReplyAccountID)
			profile.ReplyStoreID, profile.ReplyAccountID = replyStore, config.ReplyAccountID
		}
		bindingMaterial, _ = json.Marshal(binding)
		profile.Binding = fmt.Sprintf("%x", sha256.Sum256(bindingMaterial))
	}
	if config.Adapter == "shopee" || config.Adapter == "tiktok_shop" {
		accountMaterial, _ := json.Marshal([]string{config.Adapter, config.Platform, config.Endpoint, config.PartnerID, config.Account})
		profile.CommerceAccount = fmt.Sprintf("%x", sha256.Sum256(accountMaterial))
	}
	if config.CatalogStoreID != "" {
		var storeID pgtype.UUID
		supportsStore := slices.Equal(config.Streams, []string{"orders"}) ||
			(config.Adapter == "shopee" && (slices.Equal(config.Streams, []string{"catalog"}) || slices.Equal(config.Streams, []string{"reviews"}))) ||
			profile.ListingReviewProfile != ""
		if profile.CommerceAccount == "" || !supportsStore ||
			storeID.Scan(config.CatalogStoreID) != nil || !storeID.Valid {
			return Profile{}, workspaceID, fmt.Errorf("catalog_store_id requires a store UUID plus an order, Shopee catalog or review, or mapped Partner Center product_content profile")
		}
		profile.CatalogStoreID = storeID.String()
	}
	switch config.Adapter {
	case "x", "x_profile", "instagram", "instagram_hashtag", "youtube", "tiktok_display", "licensed_social":
		profile.SocialAdapter = config.Adapter
	}
	profile.ReviewPreview = (config.Adapter == "shopee" || config.Adapter == "marketplace_reviews") && slices.Equal(config.Streams, []string{"reviews"})
	feed, err := makeFeed(config, endpoint, token)
	if err != nil {
		return Profile{}, workspaceID, err
	}
	if config.TokenFile != "" {
		profile.feed = &tokenFileFeed{config: config, address: endpoint}
	} else if token != "" && (config.SigningKeyEnv == "" || os.Getenv(config.SigningKeyEnv) != "") {
		profile.feed = feed
	}
	return profile, workspaceID, nil
}

func (r *Registry) Lookup(workspaceID pgtype.UUID, id string) (Profile, bool) {
	profile, ok := r.profiles[workspaceID][id]
	return profile, ok
}

func (r *Registry) List(workspaceID pgtype.UUID) []Profile {
	profiles := make([]Profile, 0, len(r.profiles[workspaceID]))
	for _, profile := range r.profiles[workspaceID] {
		profiles = append(profiles, profile)
	}
	slices.SortFunc(profiles, func(a, b Profile) int {
		return strings.Compare(a.ID, b.ID)
	})
	return profiles
}
