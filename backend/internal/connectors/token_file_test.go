package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
)

func TestTokenFileCanBeProvisionedAndRotatedWithoutRestart(t *testing.T) {
	seen := make(chan string, 2)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen <- r.Header.Get("Authorization")
		fmt.Fprint(w, `{"account":"demo","records":[],"next_checkpoint":"done"}`)
	}))
	defer server.Close()
	secret := filepath.Join(t.TempDir(), "provider-secret")
	const workspaceID = "00000000-0000-4000-8000-000000000001"
	registry, err := LoadRegistry(fmt.Sprintf(`[{"workspace_id":%q,"id":"source","platform":"youtube","account":"demo","endpoint":%q,"token_file":%q,"streams":["posts"]}]`, workspaceID, server.URL, secret))
	if err != nil {
		t.Fatal(err)
	}
	var workspace pgtype.UUID
	_ = workspace.Scan(workspaceID)
	profile, _ := registry.Lookup(workspace, "source")
	if profile.Ready() {
		t.Fatal("missing credentials reported ready")
	}
	for _, token := range []string{"first-fixture", "rotated-fixture"} {
		staged := secret + ".next"
		if err := os.WriteFile(staged, []byte(token+"\n"), 0600); err != nil {
			t.Fatal(err)
		}
		if err := os.Rename(staged, secret); err != nil {
			t.Fatal(err)
		}
		if !profile.Ready() {
			t.Fatal("available credentials reported missing")
		}
		if _, err := profile.feed.Fetch(context.Background(), "", ""); err != nil {
			t.Fatal(err)
		}
		if header := <-seen; header != "Bearer "+token {
			t.Fatal("unexpected authorization header")
		}
	}
	if err := os.Remove(secret); err != nil {
		t.Fatal(err)
	}
	if profile.Ready() {
		t.Fatal("removed credentials reported ready")
	}
}
