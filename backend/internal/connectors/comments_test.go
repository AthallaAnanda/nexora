package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestYouTubeReplyPagination(t *testing.T) {
	published := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	historical := time.Now().AddDate(0, 0, -20).UTC().Format(time.RFC3339)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Goog-Api-Key") != "test" {
			t.Error("missing API key")
		}
		query := r.URL.Query()
		switch r.URL.Path {
		case "/commentThreads":
			if query.Get("videoId") != "video" {
				t.Error("unexpected video scope")
			}
			if query.Get("pageToken") == "thread-page-2" {
				fmt.Fprint(w, `{"items":[]}`)
			} else {
				fmt.Fprintf(w, `{"nextPageToken":"thread-page-2","items":[{"snippet":{"videoId":"video","totalReplyCount":2,"topLevelComment":{"id":"parent","snippet":{"publishedAt":%q}}}}]}`, historical)
			}
		case "/comments":
			if query.Get("parentId") != "parent" {
				t.Error("unexpected reply parent")
			}
			if query.Get("pageToken") == "reply-page-2" {
				fmt.Fprintf(w, `{"items":[{"id":"reply-2","snippet":{"parentId":"parent","publishedAt":%q,"likeCount":0}}]}`, published)
			} else {
				fmt.Fprintf(w, `{"nextPageToken":"reply-page-2","items":[{"id":"reply-1","snippet":{"parentId":"parent","publishedAt":%q,"textDisplay":"Answer","authorChannelId":{"value":"UCabcdefghijklmnopqrstuv"},"channelId":"video-owner"}}]}`, published)
			}
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	feed, err := makeFeed(profileConfig{Adapter: "youtube", Platform: "youtube", Account: "video", Streams: []string{"comments", "replies"}}, base, "test")
	if err != nil {
		t.Fatal(err)
	}
	var cursor string
	for index, expected := range []string{"", "reply-1", "reply-2", ""} {
		page, err := feed.Fetch(context.Background(), "", cursor)
		if err != nil {
			t.Fatal(err)
		}
		if expected != "" && (len(page.Records) != 1 || page.Records[0].SourceID != expected ||
			page.Records[0].Stream != "replies" || !strings.Contains(string(page.Records[0].Payload), `"parent_id":"parent"`)) {
			t.Fatalf("unexpected replies: %+v", page)
		}
		if expected == "" && len(page.Records) != 0 {
			t.Fatalf("unexpected page: %+v", page)
		}
		if expected == "reply-1" && (!strings.Contains(string(page.Records[0].Payload), `"author_channel_id":"UCabcdefghijklmnopqrstuv"`) ||
			strings.Contains(string(page.Records[0].Payload), "video-owner")) {
			t.Fatalf("unexpected author identity: %s", page.Records[0].Payload)
		}
		if expected == "reply-2" && strings.Contains(string(page.Records[0].Payload), "author_channel_id") {
			t.Fatalf("missing author should be omitted: %s", page.Records[0].Payload)
		}
		if index < 3 && (page.NextCursor == "" || page.NextCheckpoint != "") {
			t.Fatalf("checkpoint advanced early: %+v", page)
		}
		if index == 3 && (page.NextCursor != "" || page.NextCheckpoint == "") {
			t.Fatalf("missing final checkpoint: %+v", page)
		}
		cursor = page.NextCursor
	}
}

func TestInstagramCommentsStayOnConfiguredHost(t *testing.T) {
	published := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v23.0/123/comments" || r.Header.Get("Authorization") != "Bearer test" {
			t.Error("unexpected request scope")
		}
		if r.URL.Query().Get("after") == "safe-cursor" {
			fmt.Fprintf(w, `{"data":[{"id":"comment-2","timestamp":%q,"like_count":0}]}`, published)
		} else {
			fmt.Fprintf(w, `{"data":[{"id":"comment-1","text":"Hello","timestamp":%q}],"paging":{"next":"https://example.invalid","cursors":{"after":"safe-cursor"}}}`, published)
		}
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL + "/v23.0")
	feed, err := makeFeed(profileConfig{Adapter: "instagram", Platform: "instagram", Account: "123", Streams: []string{"comments"}}, base, "test")
	if err != nil {
		t.Fatal(err)
	}
	first, err := feed.Fetch(context.Background(), "", "")
	if err != nil || first.NextCursor == "" || len(first.Records) != 1 || first.Records[0].Stream != "comments" {
		t.Fatalf("unexpected first page: %+v %v", first, err)
	}
	last, err := feed.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || last.NextCheckpoint == "" || len(last.Records) != 1 {
		t.Fatalf("unexpected final page: %+v %v", last, err)
	}
	raw := string(last.Records[0].Payload)
	if !strings.Contains(raw, `"media_id":"123"`) || !strings.Contains(raw, `"like_count":0`) || strings.Contains(raw, `"text":`) {
		t.Fatalf("bad normalization: %s", raw)
	}
}

func TestInstagramRepliesKeepParentAndMedia(t *testing.T) {
	published := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v23.0/123/comments":
			fmt.Fprintf(w, `{"data":[{"id":"456","timestamp":%q}]}`, published)
		case "/v23.0/456/replies":
			fmt.Fprintf(w, `{"data":[{"id":"789","parent_id":"456","timestamp":%q,"text":"A reply"}]}`, published)
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL + "/v23.0")
	feed, err := makeFeed(profileConfig{Adapter: "instagram", Platform: "instagram", Account: "123", Streams: []string{"comments", "replies"}}, base, "test")
	if err != nil {
		t.Fatal(err)
	}
	first, err := feed.Fetch(context.Background(), "", "")
	if err != nil || first.NextCursor == "" || first.NextCheckpoint != "" || len(first.Records) != 1 {
		t.Fatalf("expected parent page before completing cycle: %+v %v", first, err)
	}
	last, err := feed.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || last.NextCheckpoint == "" || len(last.Records) != 1 || last.Records[0].Stream != "replies" {
		t.Fatalf("unexpected reply page: %+v %v", last, err)
	}
	payload := string(last.Records[0].Payload)
	if !strings.Contains(payload, `"media_id":"123"`) || !strings.Contains(payload, `"parent_id":"456"`) {
		t.Fatalf("missing reply provenance: %s", payload)
	}
}
