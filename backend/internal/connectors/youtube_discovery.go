package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

var (
	youtubeVideoID   = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	youtubeChannelID = regexp.MustCompile(`^UC[A-Za-z0-9_-]{22}$`)
)

type youtubeVideo struct {
	ID      string `json:"id"`
	Snippet struct {
		ChannelID   string    `json:"channelId"`
		Title       string    `json:"title"`
		Description string    `json:"description,omitempty"`
		PublishedAt time.Time `json:"publishedAt"`
	} `json:"snippet"`
	Statistics *struct {
		Views    *string `json:"viewCount,omitempty"`
		Likes    *string `json:"likeCount,omitempty"`
		Comments *string `json:"commentCount,omitempty"`
	} `json:"statistics,omitempty"`
}

func (f *providerFeed) youtubeGET(ctx context.Context, path string, query url.Values, output any) error {
	address := f.base.JoinPath(path)
	address.RawQuery = query.Encode()
	return providerJSON(ctx, http.MethodGet, address, "X-Goog-Api-Key", f.token, nil, output)
}

func (f *providerFeed) fetchYouTubeDiscovery(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	stream := f.config.Streams[0]
	if stream == "profiles" {
		return false, f.fetchYouTubeChannel(ctx, state, page)
	}
	ids := []string{f.config.Account}
	if stream == "search" {
		var err error
		ids, err = f.searchYouTubeVideos(ctx, state)
		if err != nil {
			return false, err
		}
	}
	if len(ids) == 0 {
		return state.Token != "", nil
	}
	expected := make(map[string]bool, len(ids))
	for _, id := range ids {
		expected[id] = true
	}
	var result struct{ Items []youtubeVideo }
	query := url.Values{"id": {strings.Join(ids, ",")}, "part": {"snippet,statistics"},
		"fields": {"items(id,snippet(channelId,title,description,publishedAt),statistics(viewCount,likeCount,commentCount))"}}
	if err := f.youtubeGET(ctx, "videos", query, &result); err != nil {
		return false, err
	}
	if result.Items == nil || (stream == "posts" && len(result.Items) == 0) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, video := range result.Items {
		if !expected[video.ID] || !youtubeChannelID.MatchString(video.Snippet.ChannelID) || video.Snippet.PublishedAt.IsZero() {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		delete(expected, video.ID)
		if stream == "search" {
			if f.config.Query == "" && video.Snippet.ChannelID != f.config.Account {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			if video.Snippet.PublishedAt.Before(state.Start) || video.Snippet.PublishedAt.After(state.End) {
				continue
			}
		}
		payload, err := json.Marshal(video)
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: stream, SourceID: video.ID, SourceUpdatedAt: state.End, Payload: payload})
	}
	return state.Token != "", nil
}

func (f *providerFeed) searchYouTubeVideos(ctx context.Context, state *providerCursor) ([]string, error) {
	query := url.Values{"part": {"snippet"}, "type": {"video"}, "maxResults": {"50"}, "fields": {"nextPageToken,items(id(videoId))"},
		"publishedAfter": {state.Start.Format(time.RFC3339)}, "publishedBefore": {state.End.Format(time.RFC3339)}}
	if f.config.Query == "" {
		query.Set("channelId", f.config.Account)
	} else {
		query.Set("q", f.config.Query)
	}
	if state.Token != "" {
		query.Set("pageToken", state.Token)
	}
	var result struct {
		NextPageToken string
		Items         []struct{ ID struct{ VideoID string } }
	}
	if err := f.youtubeGET(ctx, "search", query, &result); err != nil {
		return nil, err
	}
	if result.Items == nil || len(result.Items) > 50 || (result.NextPageToken != "" && result.NextPageToken == state.Token) {
		return nil, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	ids := make([]string, 0, len(result.Items))
	seen := make(map[string]bool, len(result.Items))
	for _, item := range result.Items {
		video := item.ID.VideoID
		if !youtubeVideoID.MatchString(video) {
			return nil, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if !seen[video] {
			ids = append(ids, video)
			seen[video] = true
		}
	}
	state.Token = result.NextPageToken
	return ids, nil
}

func (f *providerFeed) fetchYouTubeChannel(ctx context.Context, state *providerCursor, page *Page) error {
	var result struct {
		Items []struct {
			ID      string `json:"id"`
			Snippet struct {
				Title       string `json:"title"`
				Description string `json:"description,omitempty"`
			} `json:"snippet"`
			Statistics *struct {
				Videos      *string `json:"videoCount,omitempty"`
				Views       *string `json:"viewCount,omitempty"`
				Subscribers *string `json:"subscriberCount,omitempty"`
				Hidden      *bool   `json:"hiddenSubscriberCount,omitempty"`
			} `json:"statistics,omitempty"`
		}
	}
	query := url.Values{"id": {f.config.Account}, "part": {"snippet,statistics"},
		"fields": {"items(id,snippet(title,description),statistics(videoCount,viewCount,subscriberCount,hiddenSubscriberCount))"}}
	if err := f.youtubeGET(ctx, "channels", query, &result); err != nil {
		return err
	}
	if result.Items == nil || len(result.Items) > 1 || (len(result.Items) == 1 && result.Items[0].ID != f.config.Account) {
		return &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	if len(result.Items) == 0 {
		page.Records = append(page.Records, Record{Stream: "profiles", SourceID: f.config.Account, SourceUpdatedAt: state.End, Payload: json.RawMessage(`{"hidden":true}`)})
		return nil
	}
	channel := result.Items[0]
	if channel.Statistics != nil && (channel.Statistics.Hidden == nil || *channel.Statistics.Hidden) {
		channel.Statistics.Subscribers = nil
	}
	payload, err := json.Marshal(channel)
	if err != nil {
		return err
	}
	page.Records = append(page.Records, Record{Stream: "profiles", SourceID: channel.ID, SourceUpdatedAt: state.End, Payload: payload})
	return nil
}
