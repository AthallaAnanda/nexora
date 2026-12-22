package connectors

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	textunicode "golang.org/x/text/encoding/unicode"
)

type providerFeed struct {
	config profileConfig
	base   *url.URL
	token  string
}

func makeFeed(config profileConfig, address *url.URL, token string) (Feed, error) {
	if config.ReverseTracking && (config.Adapter != "shopee" || !slices.Equal(config.Streams, []string{"returns"})) {
		return nil, fmt.Errorf("reverse_tracking requires a Shopee returns profile")
	}
	switch config.Adapter {
	case "feed":
		return &HTTPFeed{endpoint: address, account: config.Account, token: token, streams: config.Streams}, nil
	case "order_reconciliation":
		if !slices.Contains(Platforms[:3], config.Platform) || !slices.Equal(config.Streams, []string{"reconciliation"}) ||
			!profileName.MatchString(config.OrderProfile) || config.OrderProfile == config.ID {
			return nil, fmt.Errorf("order_reconciliation requires a marketplace, the reconciliation stream and a native order_profile")
		}
		return &HTTPFeed{
			endpoint: address, account: config.Account, token: token, streams: config.Streams,
			reconciliationPlatform: config.Platform,
		}, nil
	case "licensed_purchase_identity":
		if !slices.Contains(Platforms[:3], config.Platform) || !slices.Equal(config.Streams, []string{"purchase_identity"}) ||
			!profileName.MatchString(config.OrderProfile) || config.OrderProfile == config.ID {
			return nil, fmt.Errorf("licensed_purchase_identity requires a marketplace, the purchase_identity stream and a native order_profile")
		}
		return &HTTPFeed{
			endpoint: address, account: config.Account, token: token, streams: config.Streams,
			purchaseIdentityPlatform: config.Platform,
		}, nil
	case "licensed_social":
		if !slices.Contains(Platforms[3:], config.Platform) {
			return nil, fmt.Errorf("licensed_social requires a social platform")
		}
		for _, stream := range config.Streams {
			if !slices.Contains([]string{"posts", "comments", "replies", "hashtags", "search"}, stream) {
				return nil, fmt.Errorf("licensed_social only supports content streams")
			}
		}
		return &HTTPFeed{
			endpoint: address, account: config.Account, token: token, streams: config.Streams,
			socialPlatform: config.Platform,
		}, nil
	case "marketplace_reviews":
		if !slices.Contains(Platforms[:3], config.Platform) || !slices.Equal(config.Streams, []string{"reviews"}) {
			return nil, fmt.Errorf("marketplace_reviews requires a marketplace and the reviews stream")
		}
		return &HTTPFeed{
			endpoint: address, account: config.Account, token: token, streams: config.Streams,
			reviewMarketplace: config.Platform,
		}, nil
	case "x_profile":
		id, err := strconv.ParseUint(config.Account, 10, 64)
		if err != nil || id == 0 || config.Platform != "x" || !slices.Equal(config.Streams, []string{"profiles"}) {
			return nil, fmt.Errorf("x_profile requires a numeric X account ID and profiles stream")
		}
	case "brandwatch", "meltwater", "x":
		if (config.Adapter == "x" && config.Platform != "x") || config.Query == "" || len(config.Streams) != 1 || config.Streams[0] != "posts" {
			return nil, fmt.Errorf("social search adapters require a query and the posts stream")
		}
		if config.Adapter != "x" {
			if _, err := strconv.ParseUint(config.Query, 10, 64); err != nil {
				return nil, fmt.Errorf("expected numeric saved search or query ID")
			}
		}
		if config.Adapter == "brandwatch" {
			if _, err := strconv.ParseUint(config.Account, 10, 64); err != nil {
				return nil, fmt.Errorf("brandwatch requires a numeric project ID")
			}
		}
		if config.Adapter == "meltwater" && (config.DownloadHost == "" || strings.ContainsAny(config.DownloadHost, "/?#@")) {
			return nil, fmt.Errorf("meltwater requires an explicit export download host")
		}
	case "tiktok_shop":
		if (config.Platform != "tiktok_shop" && config.Platform != "tokopedia") || len(config.Streams) != 1 ||
			!slices.Contains([]string{"catalog", "orders", "product_content", "returns"}, config.Streams[0]) || config.PartnerID == "" || config.SigningKeyEnv == "" {
			return nil, fmt.Errorf("partner center requires a shop cipher, app key, signing key ref and catalog, orders, product_content or returns stream")
		}
		if config.Streams[0] == "product_content" {
			productID, err := strconv.ParseUint(config.Query, 10, 64)
			if err != nil || productID == 0 {
				return nil, fmt.Errorf("product_content requires a numeric Partner Center product ID in query")
			}
		}
	case "shopee":
		_, partnerErr := strconv.ParseUint(config.PartnerID, 10, 64)
		_, storeErr := strconv.ParseUint(config.Account, 10, 64)
		if config.Platform != "shopee" || len(config.Streams) != 1 || !slices.Contains([]string{"catalog", "orders", "reviews", "returns"}, config.Streams[0]) || partnerErr != nil || storeErr != nil || config.SigningKeyEnv == "" {
			return nil, fmt.Errorf("shopee requires a numeric partner ID, shop ID, signing key ref and catalog, orders, reviews or returns stream")
		}
		if config.Streams[0] == "reviews" {
			item, err := strconv.ParseUint(config.Query, 10, 63)
			if err != nil || item == 0 {
				return nil, fmt.Errorf("shopee reviews require a listing item ID in query")
			}
		}
	case "tiktok_display":
		if config.Platform != "tiktok" || len(config.Streams) != 1 || config.Streams[0] != "posts" {
			return nil, fmt.Errorf("tiktok_display requires an authorized open_id and posts stream")
		}
	case "instagram_hashtag":
		if _, err := strconv.ParseUint(config.Account, 10, 64); err != nil || config.Platform != "instagram" ||
			!slices.Equal(config.Streams, []string{"hashtags"}) || config.Query == "" || len(config.Query) > 120 ||
			strings.ContainsFunc(config.Query, func(c rune) bool { return c != '_' && !unicode.IsLetter(c) && !unicode.IsDigit(c) }) ||
			!strings.HasPrefix(strings.TrimPrefix(address.Path, "/"), "v") {
			return nil, fmt.Errorf("instagram_hashtag requires a versioned Graph API endpoint, professional account ID, hashtag without # and hashtags stream")
		}
	case "instagram":
		validStreams := slices.Equal(config.Streams, []string{"posts"}) || slices.Equal(config.Streams, []string{"comments"}) ||
			slices.Equal(config.Streams, []string{"comments", "replies"})
		if config.Platform != "instagram" || !validStreams ||
			!strings.HasPrefix(strings.TrimPrefix(address.Path, "/"), "v") {
			return nil, fmt.Errorf("instagram requires a versioned Graph API endpoint, an account or media ID and posts or comments with optional replies")
		}
		if _, err := strconv.ParseUint(config.Account, 10, 64); err != nil {
			return nil, fmt.Errorf("instagram requires a numeric professional account ID")
		}
	case "youtube":
		isComments := slices.Equal(config.Streams, []string{"comments"}) || slices.Equal(config.Streams, []string{"comments", "replies"})
		isSearch := slices.Equal(config.Streams, []string{"search"})
		isVideo := slices.Equal(config.Streams, []string{"posts"})
		isProfile := slices.Equal(config.Streams, []string{"profiles"})
		if config.Platform != "youtube" || (!isComments && !isSearch && !isVideo && !isProfile) ||
			((isProfile || (isSearch && config.Query == "")) && !youtubeChannelID.MatchString(config.Account)) ||
			(isVideo && !youtubeVideoID.MatchString(config.Account)) ||
			(isSearch && (len(config.Query) > 500 || strings.TrimSpace(config.Query) != config.Query || strings.ContainsAny(config.Query, "\x00\r\n"))) {
			return nil, fmt.Errorf("youtube requires comments with optional replies, posts for a video ID, profiles for a channel ID, or search with a query or channel ID")
		}
	default:
		return nil, fmt.Errorf("unknown adapter")
	}
	if config.MaxPages < 0 || config.MaxPages > 100 {
		return nil, fmt.Errorf("max_pages must be between 0 and 100")
	}
	return &providerFeed{config: config, base: address, token: token}, nil
}

type providerCursor struct {
	Start      time.Time
	End        time.Time
	Token      string
	Page       int
	Export     string
	Parents    []string `json:",omitempty"`
	ReplyToken string   `json:",omitempty"`
	HashtagID  string   `json:",omitempty"`
}

func invalidPage() (Page, error) {
	return Page{}, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
}

func (f *providerFeed) Fetch(ctx context.Context, checkpoint, cursor string) (Page, error) {
	state := providerCursor{End: time.Now().UTC().Truncate(time.Second)}
	shopeeCatalog := f.config.Adapter == "shopee" && f.config.Streams[0] == "catalog"
	catalog := shopeeCatalog || (f.config.Adapter == "tiktok_shop" && f.config.Streams[0] == "catalog")
	if !catalog {
		state.Start = state.End.AddDate(0, 0, -7).Add(time.Minute)
	}
	if checkpoint != "" {
		t, err := time.Parse(time.RFC3339, checkpoint)
		if err != nil {
			return invalidPage()
		}
		if t.After(state.Start) {
			state.Start = t.Add(-time.Minute)
		}
		if shopeeCatalog {
			windowEnd := state.Start.AddDate(0, 0, 7)
			if windowEnd.Before(state.End) {
				state.End = windowEnd
			}
		}
	}
	if cursor != "" && json.Unmarshal([]byte(cursor), &state) != nil {
		return invalidPage()
	}
	page := Page{Account: f.config.Account, Records: []Record{}}
	var more bool
	var err error
	switch f.config.Adapter {
	case "x":
		more, err = f.fetchX(ctx, &state, &page)
	case "x_profile":
		err = f.fetchXProfile(ctx, &state, &page)
	case "brandwatch":
		more, err = f.fetchBrandwatch(ctx, &state, &page)
	case "meltwater":
		more, err = f.fetchMeltwater(ctx, &state, &page)
	case "youtube":
		switch f.config.Streams[0] {
		case "search", "posts", "profiles":
			more, err = f.fetchYouTubeDiscovery(ctx, &state, &page)
		default:
			more, err = f.fetchYouTube(ctx, &state, &page)
		}
	case "tiktok_display":
		more, err = f.fetchTikTok(ctx, &state, &page)
	case "instagram":
		more, err = f.fetchInstagram(ctx, &state, &page)
	case "instagram_hashtag":
		more, err = f.fetchInstagramHashtag(ctx, &state, &page)
	case "shopee":
		switch f.config.Streams[0] {
		case "catalog":
			more, err = f.fetchShopeeCatalog(ctx, &state, &page)
		case "reviews":
			more, err = f.fetchShopeeReviews(ctx, &state, &page)
		case "returns":
			more, err = f.fetchShopeeReturns(ctx, &state, &page)
		default:
			more, err = f.fetchShopeeOrders(ctx, &state, &page)
		}
	case "tiktok_shop":
		switch f.config.Streams[0] {
		case "catalog":
			more, err = f.fetchPartnerCatalog(ctx, &state, &page)
		case "product_content":
			err = f.fetchPartnerProductContent(ctx, &state, &page)
		case "returns":
			more, err = f.fetchPartnerReturns(ctx, &state, &page)
		default:
			more, err = f.fetchPartnerOrders(ctx, &state, &page)
		}
	}
	if err != nil {
		return Page{}, err
	}
	if more {
		state.Page++
		limit := f.config.MaxPages
		if limit == 0 {
			limit = 20
			if f.config.Adapter == "x" {
				limit = 2
			}
			if shopeeCatalog {
				limit = 100
			}
		}
		if state.Page >= limit {
			return Page{}, &feedError{code: "PAGE_LIMIT_EXCEEDED"}
		}
		data, err := json.Marshal(state)
		if err != nil {
			return invalidPage()
		}
		page.NextCursor = string(data)
	} else {
		page.NextCheckpoint = state.End.Format(time.RFC3339)
	}
	return validatePage(page, cursor, f.config.Streams)
}

func providerJSON(ctx context.Context, method string, address *url.URL, header, token string, input, output any) error {
	var body io.Reader
	if input != nil {
		data, err := json.Marshal(input)
		if err != nil {
			return err
		}
		body = bytes.NewReader(data)
	}
	req, err := http.NewRequestWithContext(ctx, method, address.String(), body)
	if err != nil {
		return &feedError{code: "INVALID_CONFIGURATION"}
	}
	if header != "" {
		req.Header.Set(header, token)
	}
	req.Header.Set("Accept", "application/json")
	if input != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := feedClient.Do(req)
	if err != nil {
		return &feedError{code: "PROVIDER_UNAVAILABLE", retryable: method == http.MethodGet}
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == 401 || res.StatusCode == 403:
		return &feedError{code: "AUTHORIZATION_REQUIRED"}
	case res.StatusCode == 429:
		return &feedError{code: "RATE_LIMITED", retryable: true, retryAfter: parseRetryAfter(res.Header.Get("Retry-After"))}
	case res.StatusCode >= 500 || res.StatusCode == 408:
		return &feedError{code: "PROVIDER_UNAVAILABLE", retryable: method == http.MethodGet}
	case res.StatusCode < 200 || res.StatusCode >= 300:
		return &feedError{code: "PROVIDER_REJECTED"}
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxResponseBytes+1))
	if err == nil && len(data) <= maxResponseBytes && len(data) >= 2 && (bytes.HasPrefix(data, []byte{0xff, 0xfe}) || bytes.HasPrefix(data, []byte{0xfe, 0xff})) {
		data, err = textunicode.UTF16(textunicode.LittleEndian, textunicode.ExpectBOM).NewDecoder().Bytes(data)
	}
	if err != nil || len(data) > maxResponseBytes || json.Unmarshal(data, output) != nil {
		_, err := invalidPage()
		return err
	}
	return nil
}

func (f *providerFeed) fetchX(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	address := *f.base
	query := url.Values{"query": {f.config.Query}, "start_time": {state.Start.Format(time.RFC3339)}, "end_time": {state.End.Add(-30 * time.Second).Format(time.RFC3339)},
		"max_results": {"10"}, "tweet.fields": {"created_at,conversation_id,referenced_tweets,public_metrics,author_id"}}
	if state.Token != "" {
		query.Set("next_token", state.Token)
	}
	address.RawQuery = query.Encode()
	var result struct {
		Data []json.RawMessage
		Meta struct {
			NextToken   string `json:"next_token"`
			ResultCount *int   `json:"result_count"`
		}
	}
	if err := providerJSON(ctx, "GET", &address, "Authorization", "Bearer "+f.token, nil, &result); err != nil {
		return false, err
	}
	if result.Meta.ResultCount == nil || *result.Meta.ResultCount != len(result.Data) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, raw := range result.Data {
		var post struct {
			ID      string
			Created time.Time `json:"created_at"`
		}
		if err := json.Unmarshal(raw, &post); err != nil || post.Created.IsZero() {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		page.Records = append(page.Records, Record{Stream: "posts", SourceID: post.ID, SourceUpdatedAt: state.End, Payload: raw})
	}
	if result.Meta.NextToken != "" && result.Meta.NextToken == state.Token {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	state.Token = result.Meta.NextToken
	return state.Token != "", nil
}

func (f *providerFeed) fetchBrandwatch(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	project, err := strconv.ParseUint(f.config.Account, 10, 64)
	if err != nil {
		return false, &feedError{code: "INVALID_CONFIGURATION"}
	}
	address := f.base.JoinPath("projects", strconv.FormatUint(project, 10), "data", "mentions")
	address.RawQuery = url.Values{"queryId": {f.config.Query}, "startDate": {state.Start.Format(time.RFC3339)}, "endDate": {state.End.Format(time.RFC3339)},
		"pageSize": {"500"}, "page": {strconv.Itoa(state.Page)}}.Encode()
	var result struct {
		Results      []json.RawMessage
		ResultsTotal *int
	}
	if err := providerJSON(ctx, "GET", address, "Authorization", "Bearer "+f.token, nil, &result); err != nil {
		return false, err
	}
	if result.Results == nil || result.ResultsTotal == nil {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, raw := range result.Results {
		var item struct {
			GUID     string
			Date     string
			Updated  string
			PageType string
		}
		if json.Unmarshal(raw, &item) != nil {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if !providerPlatform(f.config.Platform, item.PageType) {
			continue
		}
		page.Records = append(page.Records, Record{Stream: "posts", SourceID: item.GUID, SourceUpdatedAt: parseSourceTime(item.Updated, item.Date), Payload: raw})
	}
	return (state.Page+1)*500 < *result.ResultsTotal, nil
}

func providerPlatform(platform, value string) bool {
	if platform == "x" {
		return value == "twitter" || value == "x"
	}
	return value == platform
}

func parseSourceTime(values ...string) time.Time {
	for _, value := range values {
		for _, layout := range []string{time.RFC3339Nano, "2006-01-02T15:04:05-0700", "2006-01-02T15:04:05.999999999Z"} {
			if parsed, err := time.Parse(layout, value); err == nil {
				return parsed
			}
		}
	}
	return time.Time{}
}

func (f *providerFeed) fetchMeltwater(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	type export struct {
		Job struct {
			ID     string
			Status string
			URL    string `json:"data_url"`
		} `json:"onetime_export"`
	}
	var result export
	root := f.base.JoinPath("v3", "exports", "one-time")
	if state.Export == "" {
		id, _ := strconv.ParseUint(f.config.Query, 10, 64)
		body := map[string]any{"onetime_export": map[string]any{
			"search_ids": []uint64{id}, "start_date": state.Start.Format(time.RFC3339), "end_date": state.End.Format(time.RFC3339),
			"format": "json", "template": map[string]string{"name": "api.json"},
		}}
		if err := providerJSON(ctx, "POST", root, "apikey", f.token, body, &result); err != nil {
			return false, err
		}
		state.Export = result.Job.ID
		if !profileName.MatchString(strings.ToLower(state.Export)) {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		page.Pause = 30 * time.Second
		return true, nil
	}
	if time.Since(state.End) > 2*time.Hour {
		return false, &feedError{code: "EXPORT_TIMEOUT"}
	}
	if err := providerJSON(ctx, "GET", root.JoinPath(state.Export), "apikey", f.token, nil, &result); err != nil {
		return false, err
	}
	switch result.Job.Status {
	case "PENDING", "RUNNING", "PROCESSING":
		return false, &feedError{code: "EXPORT_PENDING"}
	case "FINISHED":
	default:
		return false, &feedError{code: "PROVIDER_REJECTED"}
	}
	download, err := url.Parse(result.Job.URL)
	if err != nil || download.Scheme != "https" || download.Host != f.config.DownloadHost ||
		download.User != nil || download.Fragment != "" {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	var content struct{ Docs []json.RawMessage }
	if err := providerJSON(ctx, "GET", download, "", "", nil, &content); err != nil {
		return false, err
	}
	if content.Docs == nil {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	start, err := strconv.Atoi(state.Token)
	if state.Token == "" {
		start, err = 0, nil
	}
	if err != nil || start < 0 || start > len(content.Docs) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	end := min(start+maxPageRecords, len(content.Docs))
	for _, raw := range content.Docs[start:end] {
		var doc struct {
			ID        string
			Published string `json:"published_date"`
			Source    struct{ ID string }
		}
		if err := json.Unmarshal(raw, &doc); err != nil {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if providerPlatform(f.config.Platform, strings.TrimPrefix(doc.Source.ID, "social:")) {
			page.Records = append(page.Records, Record{Stream: "posts", SourceID: doc.ID, SourceUpdatedAt: parseSourceTime(doc.Published), Payload: raw})
		}
	}
	state.Token = strconv.Itoa(end)
	return end < len(content.Docs), nil
}

func (f *providerFeed) fetchTikTok(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	profileURL := f.base.JoinPath("v2", "user", "info")
	profileURL.Path += "/"
	profileURL.RawQuery = url.Values{"fields": {"open_id"}}.Encode()
	var profile struct {
		Data struct {
			User struct {
				ID string `json:"open_id"`
			}
		}
		Error struct{ Code string }
	}
	if err := providerJSON(ctx, "GET", profileURL, "Authorization", "Bearer "+f.token, nil, &profile); err != nil {
		return false, err
	}
	if profile.Error.Code != "ok" || profile.Data.User.ID != f.config.Account {
		return false, &feedError{code: "AUTHORIZATION_REQUIRED"}
	}
	videoURL := f.base.JoinPath("v2", "video", "list")
	videoURL.Path += "/"
	videoURL.RawQuery = url.Values{"fields": {"id,create_time,title,video_description,share_url,view_count,like_count,comment_count,share_count"}}.Encode()
	request := map[string]any{"max_count": 20, "cursor": state.End.UnixMilli()}
	if state.Token != "" {
		cursor, err := strconv.ParseInt(state.Token, 10, 64)
		if err != nil {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		request["cursor"] = cursor
	}
	var result struct {
		Data struct {
			Videos  []json.RawMessage
			Cursor  int64
			HasMore bool `json:"has_more"`
		}
		Error struct{ Code string }
	}
	if err := providerJSON(ctx, "POST", videoURL, "Authorization", "Bearer "+f.token, request, &result); err != nil {
		return false, err
	}
	if result.Error.Code != "ok" || result.Data.Videos == nil {
		return false, &feedError{code: "PROVIDER_REJECTED"}
	}
	older := false
	for _, raw := range result.Data.Videos {
		var video struct {
			ID      string
			Created int64 `json:"create_time"`
		}
		if err := json.Unmarshal(raw, &video); err != nil || video.Created <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if time.Unix(video.Created, 0).Before(state.Start) {
			older = true
			continue
		}
		page.Records = append(page.Records, Record{Stream: "posts", SourceID: video.ID, SourceUpdatedAt: state.End, Payload: raw})
	}
	next := strconv.FormatInt(result.Data.Cursor, 10)
	if result.Data.HasMore && (result.Data.Cursor <= 0 || next == state.Token) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	state.Token = next
	return result.Data.HasMore && !older, nil
}

func (f *providerFeed) fetchInstagram(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	stream := f.config.Streams[0]
	node, edge, fields, cursor := f.config.Account, "media", "id,caption,media_type,permalink,timestamp,like_count,comments_count", &state.Token
	limit := "50"
	var parent string
	if stream == "comments" {
		edge, fields = "comments", "id,text,timestamp,like_count"
		if slices.Contains(f.config.Streams, "replies") {
			limit = "10"
		}
	}
	if len(state.Parents) != 0 {
		parent = state.Parents[0]
		node, edge, fields, cursor, stream = parent, "replies", "id,text,timestamp,like_count,parent_id", &state.ReplyToken, "replies"
	}
	address := f.base.JoinPath(node, edge)
	query := url.Values{"fields": {fields}, "limit": {limit}}
	if *cursor != "" {
		query.Set("after", *cursor)
	}
	address.RawQuery = query.Encode()
	var result struct {
		Data   []json.RawMessage
		Paging struct {
			Next    string
			Cursors struct{ After string }
		}
	}
	if err := providerJSON(ctx, "GET", address, "Authorization", "Bearer "+f.token, nil, &result); err != nil {
		return false, err
	}
	if result.Data == nil || (limit == "10" && len(result.Data) > 10) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, raw := range result.Data {
		var item struct {
			ID        string
			Timestamp string
		}
		if json.Unmarshal(raw, &item) != nil || parseSourceTime(item.Timestamp).IsZero() {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if stream == "comments" && limit == "10" {
			if _, err := strconv.ParseUint(item.ID, 10, 64); err != nil {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			state.Parents = append(state.Parents, item.ID)
		}
		when := parseSourceTime(item.Timestamp)
		if when.Before(state.Start) || when.After(state.End) {
			continue
		}
		if stream != "posts" {
			var comment struct {
				ID        string  `json:"id"`
				Text      *string `json:"text,omitempty"`
				Timestamp string  `json:"timestamp"`
				LikeCount *int    `json:"like_count,omitempty"`
				MediaID   string  `json:"media_id"`
				ParentID  string  `json:"parent_id,omitempty"`
			}
			if err := json.Unmarshal(raw, &comment); err != nil {
				return false, err
			}
			if comment.ParentID != "" && comment.ParentID != parent {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			comment.MediaID, comment.ParentID = f.config.Account, parent
			payload, err := json.Marshal(comment)
			if err != nil {
				return false, err
			}
			raw = payload
		}
		page.Records = append(page.Records, Record{Stream: stream, SourceID: item.ID, SourceUpdatedAt: state.End, Payload: raw})
	}
	next := result.Paging.Cursors.After
	if result.Paging.Next == "" {
		next = ""
	} else if next == "" || next == *cursor {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	*cursor = next
	if parent != "" && next == "" {
		state.Parents = state.Parents[1:]
	}
	return len(state.Parents) > 0 || state.Token != "", nil
}

func (f *providerFeed) partnerJSON(ctx context.Context, method, path string, query url.Values, body json.RawMessage, output any) error {
	address := f.base.JoinPath(path)
	key := os.Getenv(f.config.SigningKeyEnv)
	if key == "" {
		return &feedError{code: "CONFIGURATION_REQUIRED"}
	}
	query.Set("app_key", f.config.PartnerID)
	query.Set("shop_cipher", f.config.Account)
	query.Set("timestamp", strconv.FormatInt(time.Now().Unix(), 10))
	keys := make([]string, 0, len(query))
	for name := range query {
		keys = append(keys, name)
	}
	sort.Strings(keys)
	signer := hmac.New(sha256.New, []byte(key))
	_, _ = io.WriteString(signer, key+"/"+strings.TrimPrefix(address.EscapedPath(), "/"))
	for _, name := range keys {
		_, _ = io.WriteString(signer, name+query.Get(name))
	}
	_, _ = signer.Write(body)
	_, _ = io.WriteString(signer, key)
	query.Set("sign", hex.EncodeToString(signer.Sum(nil)))
	address.RawQuery = query.Encode()
	var input any
	if body != nil {
		input = body
	}
	return providerJSON(ctx, method, address, "x-tts-access-token", f.token, input, output)
}

func partnerOrderPlatform(platform string) string {
	switch platform {
	case "TOKOPEDIA":
		return "tokopedia"
	case "TIKTOK_SHOP", "TIKTOK_SHOP_APP":
		return "tiktok_shop"
	default:
		return ""
	}
}

type partnerOrder struct {
	ID       string `json:"id"`
	Platform string `json:"commerce_platform"`
	Status   string `json:"status"`
	Updated  int64  `json:"update_time"`
	Created  *int64 `json:"create_time,omitempty"`
	PaidAt   *int64 `json:"paid_time,omitempty"`
	Payment  *struct {
		Currency string `json:"currency"`
		Total    string `json:"total_amount"`
	} `json:"payment,omitempty"`
	Items []struct {
		ID        string `json:"id"`
		Product   string `json:"product_id"`
		SKU       string `json:"sku_id"`
		SellerSKU string `json:"seller_sku,omitempty"`
		Status    string `json:"display_status,omitempty"`
		Currency  string `json:"currency,omitempty"`
		SalePrice string `json:"sale_price,omitempty"`
		Gift      *bool  `json:"is_gift,omitempty"`
	} `json:"line_items,omitempty"`
}

func (f *providerFeed) fetchPartnerOrders(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	query := url.Values{"page_size": {"50"}}
	if state.Token != "" {
		query.Set("page_token", state.Token)
	}
	body, err := json.Marshal(map[string]int64{"update_time_ge": state.Start.Unix(), "update_time_lt": state.End.Unix()})
	if err != nil {
		return false, err
	}
	var result struct {
		Code *int
		Data struct {
			Next   string `json:"next_page_token"`
			Orders []partnerOrder
		}
	}
	if err := f.partnerJSON(ctx, http.MethodPost, "order/202309/orders/search", query, body, &result); err != nil {
		return false, err
	}
	if result.Code == nil || *result.Code != 0 {
		return false, &feedError{code: "PROVIDER_REJECTED"}
	}
	if result.Data.Next != "" && result.Data.Next == state.Token {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, order := range result.Data.Orders {
		platform := partnerOrderPlatform(order.Platform)
		if platform == "" {
			return false, &feedError{code: "ORDER_CHANNEL_UNAVAILABLE"}
		}
		if platform != f.config.Platform {
			continue
		}
		if order.Updated <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		seenLines := make(map[string]bool, len(order.Items))
		for _, item := range order.Items {
			if item.ID == "" || seenLines[item.ID] {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			seenLines[item.ID] = true
		}
		payload, err := json.Marshal(order)
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "orders", SourceID: order.ID, SourceUpdatedAt: time.Unix(order.Updated, 0).UTC(), Payload: payload})
	}
	state.Token = result.Data.Next
	return state.Token != "", nil
}
