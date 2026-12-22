package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

type instagramHashtagMedia struct {
	ID        string `json:"id"`
	Caption   string `json:"caption,omitempty"`
	MediaType string `json:"media_type,omitempty"`
	Permalink string `json:"permalink,omitempty"`
	Timestamp string `json:"timestamp"`
	Likes     *int   `json:"like_count,omitempty"`
	Comments  *int   `json:"comments_count,omitempty"`
}

func (f *providerFeed) fetchInstagramHashtag(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	token := "Bearer " + f.token
	if state.HashtagID == "" {
		var result struct{ Data []struct{ ID string } }
		address := f.base.JoinPath("ig_hashtag_search")
		address.RawQuery = url.Values{"user_id": {f.config.Account}, "q": {f.config.Query}}.Encode()
		if err := providerJSON(ctx, http.MethodGet, address, "Authorization", token, nil, &result); err != nil {
			return false, err
		}
		if result.Data == nil || len(result.Data) > 1 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if len(result.Data) == 0 {
			return false, nil
		}
		state.HashtagID = result.Data[0].ID
	}
	if _, err := strconv.ParseUint(state.HashtagID, 10, 64); err != nil {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	address := f.base.JoinPath(state.HashtagID, "recent_media")
	query := url.Values{"user_id": {f.config.Account}, "limit": {"50"},
		"fields": {"id,caption,media_type,permalink,timestamp,like_count,comments_count"}}
	if state.Token != "" {
		query.Set("after", state.Token)
	}
	address.RawQuery = query.Encode()
	var content struct {
		Data   []instagramHashtagMedia
		Paging struct {
			Next    string
			Cursors struct{ After string }
		}
	}
	if err := providerJSON(ctx, http.MethodGet, address, "Authorization", token, nil, &content); err != nil {
		return false, err
	}
	if content.Data == nil || len(content.Data) > 50 {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, item := range content.Data {
		published := parseSourceTime(item.Timestamp)
		if _, err := strconv.ParseUint(item.ID, 10, 64); err != nil || published.IsZero() {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		// Recent Media has a rolling provider window. Scan the returned window so
		// the last sync's engagement can be updated as long as an item is in it.
		if published.After(state.End) || published.Before(state.End.Add(-24*time.Hour)) {
			continue
		}
		payload, err := json.Marshal(struct {
			Hashtag   string                `json:"hashtag"`
			HashtagID string                `json:"hashtag_id"`
			Media     instagramHashtagMedia `json:"media"`
		}{f.config.Query, state.HashtagID, item})
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "hashtags", SourceID: item.ID, SourceUpdatedAt: state.End, Payload: payload})
	}
	if content.Paging.Next == "" {
		return false, nil
	}
	// Extract only the pagination value. Never forward a token to the URL
	// supplied in the response.
	next, err := url.Parse(content.Paging.Next)
	if err != nil {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	after := next.Query().Get("after")
	if after == "" {
		after = content.Paging.Cursors.After
	}
	if after == "" || after == state.Token {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	state.Token = after
	return true, nil
}
