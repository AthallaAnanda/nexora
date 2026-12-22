package connectors

import (
	"context"
	"encoding/json"
	"net/url"
	"slices"
	"time"
)

type youtubeComment struct {
	ID      string
	Snippet struct {
		ParentID        string
		VideoID         string
		PublishedAt     time.Time
		UpdatedAt       time.Time
		TextDisplay     *string
		LikeCount       *int
		AuthorChannelID struct {
			Value string
		}
	}
}

func (f *providerFeed) fetchYouTube(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	if len(state.Parents) > 0 {
		return f.fetchYouTubeReplies(ctx, state, page)
	}
	replies := slices.Contains(f.config.Streams, "replies")
	address := f.base.JoinPath("commentThreads")
	query := url.Values{"part": {"snippet"}, "videoId": {f.config.Account}, "order": {"time"}, "textFormat": {"plainText"}, "maxResults": {"100"}}
	if replies {
		// Keep the persisted list of pending parent IDs bounded.
		query.Set("maxResults", "10")
	}
	if state.Token != "" {
		query.Set("pageToken", state.Token)
	}
	address.RawQuery = query.Encode()
	var content struct {
		NextPageToken string
		Items         []struct {
			Snippet struct {
				VideoID         string
				TopLevelComment youtubeComment
				TotalReplyCount int
			}
		}
	}
	if err := providerJSON(ctx, "GET", address, "X-Goog-Api-Key", f.token, nil, &content); err != nil {
		return false, err
	}
	if content.Items == nil || (replies && len(content.Items) > 10) || (content.NextPageToken != "" && content.NextPageToken == state.Token) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	olderThread := false
	for _, item := range content.Items {
		comment := item.Snippet.TopLevelComment
		if item.Snippet.VideoID != f.config.Account || comment.ID == "" || len(comment.ID) > 128 || comment.Snippet.ParentID != "" {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		olderThread = olderThread || comment.Snippet.PublishedAt.Before(state.Start)
		if err := appendYouTubeComment(state, page, comment, "comments", f.config.Account); err != nil {
			return false, err
		}
		if replies && item.Snippet.TotalReplyCount > 0 {
			state.Parents = append(state.Parents, comment.ID)
		}
	}
	state.Token = content.NextPageToken
	if olderThread && !replies {
		state.Token = ""
	}
	return state.Token != "" || len(state.Parents) > 0, nil
}

func (f *providerFeed) fetchYouTubeReplies(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	parent := state.Parents[0]
	address := f.base.JoinPath("comments")
	query := url.Values{"part": {"snippet"}, "parentId": {parent}, "textFormat": {"plainText"}, "maxResults": {"100"}}
	if state.ReplyToken != "" {
		query.Set("pageToken", state.ReplyToken)
	}
	address.RawQuery = query.Encode()
	var content struct {
		NextPageToken string
		Items         []youtubeComment
	}
	if err := providerJSON(ctx, "GET", address, "X-Goog-Api-Key", f.token, nil, &content); err != nil {
		return false, err
	}
	if content.Items == nil || (content.NextPageToken != "" && content.NextPageToken == state.ReplyToken) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, reply := range content.Items {
		if reply.Snippet.ParentID != parent {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if err := appendYouTubeComment(state, page, reply, "replies", f.config.Account); err != nil {
			return false, err
		}
	}
	state.ReplyToken = content.NextPageToken
	if state.ReplyToken == "" {
		state.Parents = state.Parents[1:]
	}
	return len(state.Parents) > 0 || state.Token != "", nil
}

func appendYouTubeComment(state *providerCursor, page *Page, comment youtubeComment, stream, videoID string) error {
	meta := comment.Snippet
	if comment.ID == "" || meta.PublishedAt.IsZero() || (meta.VideoID != "" && meta.VideoID != videoID) {
		return &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	updated := meta.UpdatedAt
	if updated.IsZero() {
		updated = meta.PublishedAt
	}
	if updated.Before(state.Start) || updated.After(state.End) {
		return nil
	}
	author := meta.AuthorChannelID.Value
	if !youtubeChannelID.MatchString(author) {
		author = ""
	}
	payload, err := json.Marshal(struct {
		Video     string    `json:"video_id"`
		Parent    string    `json:"parent_id,omitempty"`
		Published time.Time `json:"published_at"`
		Text      *string   `json:"text,omitempty"`
		Likes     *int      `json:"like_count,omitempty"`
		Author    string    `json:"author_channel_id,omitempty"`
	}{videoID, meta.ParentID, meta.PublishedAt, meta.TextDisplay, meta.LikeCount, author})
	if err != nil {
		return err
	}
	page.Records = append(page.Records, Record{Stream: stream, SourceID: comment.ID, SourceUpdatedAt: state.End, Payload: payload})
	return nil
}
