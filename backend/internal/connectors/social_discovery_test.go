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

func TestYouTubeVideoDiscoveryPagesAndEngagement(t *testing.T) {
	const channel = "UCabcdefghijklmnopqrstuv"
	const unavailableChannel = "UC0123456789abcdefghijkl"
	published := time.Now().UTC().Add(-time.Hour).Format(time.RFC3339)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.Header.Get("X-Goog-Api-Key") != "fixture" || query.Has("key") {
			t.Error("expected the API key in the request header")
		}
		switch r.URL.Path {
		case "/youtube/v3/search":
			if query.Get("q") != "Serum Demo" || query.Get("type") != "video" ||
				query.Get("publishedAfter") == "" || query.Get("publishedBefore") == "" {
				t.Error("expected a bounded keyword search")
			}
			if query.Get("pageToken") == "next" {
				fmt.Fprint(w, `{"items":[]}`)
			} else {
				fmt.Fprint(w, `{"nextPageToken":"next","items":[{"id":{"videoId":"abcdefghijk"}},{"id":{"videoId":"abcdefghijk"}}]}`)
			}
		case "/youtube/v3/videos":
			if query.Get("id") != "abcdefghijk" {
				t.Error("expected deduplicated search IDs")
			}
			fmt.Fprintf(w, `{"items":[{"id":"abcdefghijk","snippet":{"channelId":%q,"title":"Demo","publishedAt":%q},"statistics":{"viewCount":"9007199254740993","commentCount":"0"},"other":"ignored"}]}`, channel, published)
		case "/youtube/v3/channels":
			if query.Get("id") == unavailableChannel {
				fmt.Fprint(w, `{"items":[]}`)
				return
			}
			if query.Get("id") != channel {
				t.Error("expected the configured channel")
			}
			fmt.Fprintf(w, `{"items":[{"id":%q,"snippet":{"title":"Demo"},"statistics":{"subscriberCount":"42","hiddenSubscriberCount":true}}]}`, channel)
		default:
			t.Errorf("unexpected endpoint %s", r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL + "/youtube/v3")
	makeYouTube := func(account, query, stream string) Feed {
		t.Helper()
		f, err := makeFeed(profileConfig{Adapter: "youtube", Platform: "youtube", Account: account, Query: query, Streams: []string{stream}}, address, "fixture")
		if err != nil {
			t.Fatal(err)
		}
		return f
	}
	ctx := context.Background()
	feed := makeYouTube("demo-keyword", "Serum Demo", "search")
	first, err := feed.Fetch(ctx, "", "")
	if err != nil || len(first.Records) != 1 || first.NextCursor == "" || first.NextCheckpoint != "" {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	payload := string(first.Records[0].Payload)
	if first.Records[0].Stream != "search" || !strings.Contains(payload, `"viewCount":"9007199254740993"`) ||
		!strings.Contains(payload, `"commentCount":"0"`) || strings.Contains(payload, "likeCount") || strings.Contains(payload, "ignored") {
		t.Fatalf("unexpected video statistics: %s", payload)
	}
	last, err := feed.Fetch(ctx, "", first.NextCursor)
	if err != nil || len(last.Records) != 0 || last.NextCheckpoint == "" || last.NextCursor != "" {
		t.Fatalf("last page = %+v, %v", last, err)
	}
	page, err := makeYouTube(channel, "", "profiles").Fetch(ctx, "", "")
	if err != nil || len(page.Records) != 1 || strings.Contains(string(page.Records[0].Payload), `"subscriberCount"`) {
		t.Fatalf("channel = %+v, %v", page, err)
	}
	page, err = makeYouTube(unavailableChannel, "", "profiles").Fetch(ctx, "", "")
	if err != nil || len(page.Records) != 1 || page.Records[0].SourceID != unavailableChannel ||
		string(page.Records[0].Payload) != `{"hidden":true}` || page.NextCheckpoint == "" {
		t.Fatalf("unavailable channel = %+v, %v", page, err)
	}
}

func TestInstagramHashtagUsesConfiguredGraphEndpointForPages(t *testing.T) {
	published := time.Now().UTC().Add(-2 * time.Minute).Format(time.RFC3339)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.Header.Get("Authorization") != "Bearer fixture" || query.Get("user_id") != "123" || query.Has("access_token") {
			t.Error("expected professional account and authorization header")
		}
		switch r.URL.Path {
		case "/v27.0/ig_hashtag_search":
			if query.Get("q") != "serum" {
				t.Error("hashtag search did not use the configured term")
			}
			fmt.Fprint(w, `{"data":[{"id":"321"}]}`)
		case "/v27.0/321/recent_media":
			if query.Get("after") == "forward" {
				fmt.Fprint(w, `{"data":[]}`)
				return
			}
			fmt.Fprintf(w, `{"data":[{"id":"456","timestamp":%q,"caption":"Demo","like_count":0,"username":"ignored"}],"paging":{"next":"https://elsewhere.invalid/path?after=forward&access_token=ignored","cursors":{"after":"old"}}}`, published)
		default:
			t.Errorf("unexpected endpoint %s", r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL + "/v27.0")
	f, err := makeFeed(profileConfig{Adapter: "instagram_hashtag", Platform: "instagram", Account: "123", Query: "serum", Streams: []string{"hashtags"}}, address, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	first, err := f.Fetch(context.Background(), "", "")
	if err != nil || len(first.Records) != 1 || first.NextCursor == "" || first.NextCheckpoint != "" {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	payload := string(first.Records[0].Payload)
	if !strings.Contains(payload, `"hashtag":"serum"`) || !strings.Contains(payload, `"like_count":0`) || strings.Contains(payload, "ignored") {
		t.Fatalf("unexpected hashtag media: %s", payload)
	}
	last, err := f.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || len(last.Records) != 0 || last.NextCheckpoint == "" || last.NextCursor != "" {
		t.Fatalf("last page = %+v, %v", last, err)
	}
}

func TestXProfileHonorsProtectedStatus(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/2/users/123" || r.Header.Get("Authorization") != "Bearer fixture" {
			t.Error("unexpected profile request")
		}
		fmt.Fprint(w, `{"data":{"id":"123","username":"withheld-name","name":"withheld-name","description":"withheld-name","protected":true,"public_metrics":{"followers_count":42}}}`)
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL + "/2/users")
	f, err := makeFeed(profileConfig{Adapter: "x_profile", Platform: "x", Account: "123", Streams: []string{"profiles"}}, address, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	page, err := f.Fetch(context.Background(), "", "")
	if err != nil || len(page.Records) != 1 || page.Records[0].Stream != "profiles" ||
		strings.Contains(string(page.Records[0].Payload), "withheld-name") || strings.Contains(string(page.Records[0].Payload), "followers_count") {
		t.Fatalf("protected profile not masked: %+v, %v", page, err)
	}
}
