package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestLicensedSocialFeed(t *testing.T) {
	const visible = `{"platform":"youtube","hidden":false,"published_at":"2026-01-01T07:00:00+07:00","text":"  Serum!  ","source_account":"channel-1","parent_id":"parent","thread_id":"video","creator_id":"creator-1","campaign_id":"campaign-1","source_url":"https://www.youtube.com/watch?v=video","metrics":{"likes":0,"followers":12},"extra":"discard"}`
	tests := []struct {
		name, stream, payload string
		want                  string
	}{
		{"reply", "replies", visible, `{"platform":"youtube","hidden":false,"published_at":"2026-01-01T00:00:00Z","text":"  Serum!  ","source_account":"channel-1","parent_id":"parent","thread_id":"video","creator_id":"creator-1","campaign_id":"campaign-1","source_url":"https://www.youtube.com/watch?v=video","metrics":{"likes":0,"followers":12}}`},
		{"attested human", "replies", strings.Replace(visible, `"extra":"discard"`, `"human_response":true`, 1),
			`{"platform":"youtube","hidden":false,"published_at":"2026-01-01T00:00:00Z","text":"  Serum!  ","source_account":"channel-1","parent_id":"parent","thread_id":"video","creator_id":"creator-1","campaign_id":"campaign-1","source_url":"https://www.youtube.com/watch?v=video","metrics":{"likes":0,"followers":12},"human_response":true}`},
		{"bot", "replies", strings.Replace(visible, `"extra":"discard"`, `"human_response":false`, 1),
			`{"platform":"youtube","hidden":false,"published_at":"2026-01-01T00:00:00Z","text":"  Serum!  ","source_account":"channel-1","parent_id":"parent","thread_id":"video","creator_id":"creator-1","campaign_id":"campaign-1","source_url":"https://www.youtube.com/watch?v=video","metrics":{"likes":0,"followers":12}}`},
		{"withdrawal", "replies", strings.Replace(visible, `"hidden":false`, `"hidden":true`, 1), `{"platform":"youtube","hidden":true}`},
		{"cross platform", "replies", strings.Replace(visible, `"platform":"youtube"`, `"platform":"x"`, 1), ""},
		{"missing visibility", "replies", strings.Replace(visible, `"hidden":false,`, "", 1), ""},
		{"missing publication", "replies", strings.Replace(visible, `"published_at":"2026-01-01T07:00:00+07:00",`, "", 1), ""},
		{"missing parent", "replies", strings.Replace(visible, `"parent_id":"parent",`, "", 1), ""},
		{"negative metric", "replies", strings.Replace(visible, `"likes":0`, `"likes":-1`, 1), ""},
		{"foreign URL", "replies", strings.Replace(visible, "www.youtube.com", "www.youtube.com.example.test", 1), ""},
		{"invalid creator ID", "replies", strings.Replace(visible, `"creator-1"`, `"creator\u0000-1"`, 1), ""},
		{"invalid campaign ID", "replies", strings.Replace(visible, `"campaign-1"`, `" campaign-1 "`, 1), ""},
		{"undeclared stream", "comments", visible, ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Query().Get("account") != "licensed-account" || r.URL.Query().Get("checkpoint") != "previous" ||
					r.URL.Query().Get("streams") != "replies" || r.Header.Get("Authorization") != "Bearer fixture" {
					t.Error("unexpected feed request")
				}
				fmt.Fprintf(w, `{"account":"licensed-account","records":[{"stream":%q,"source_id":"reply","source_updated_at":"2026-01-02T00:00:00Z","payload":%s}],"next_checkpoint":"next"}`, tc.stream, tc.payload)
			}))
			defer server.Close()
			base, err := url.Parse(server.URL)
			if err != nil {
				t.Fatal(err)
			}
			feed, err := makeFeed(profileConfig{Adapter: "licensed_social", Platform: "youtube", Account: "licensed-account", Streams: []string{"replies"}}, base, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			page, err := feed.Fetch(context.Background(), "previous", "")
			if tc.want == "" {
				failure, ok := err.(*feedError)
				if !ok || failure.code != "INVALID_PROVIDER_RESPONSE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
					t.Fatalf("invalid feed advanced: %+v %v", page, err)
				}
			} else if err != nil || page.NextCheckpoint != "next" || len(page.Records) != 1 || string(page.Records[0].Payload) != tc.want {
				t.Fatalf("unexpected normalized page: %+v %v", page, err)
			}
		})
	}
}
