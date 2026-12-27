package identity

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLoginCanonicalizesLoopbackBeforeSettingCookie(t *testing.T) {
	handler := &Handler{origin: "http://127.0.0.1:5173", publicHost: "127.0.0.1:5173"}
	req := httptest.NewRequest(http.MethodGet, "http://localhost:5173/login", nil)
	response := httptest.NewRecorder()

	handler.Routes().ServeHTTP(response, req)

	if response.Code != http.StatusFound || response.Header().Get("Location") != handler.origin+"/api/auth/login" {
		t.Fatalf("got status %d and location %q", response.Code, response.Header().Get("Location"))
	}
	if response.Header().Get("Set-Cookie") != "" {
		t.Fatal("login attempt cookie was issued on the wrong host")
	}
}

func TestInvalidLoginCallbackRecoversBrowserWithoutSession(t *testing.T) {
	router := (&Handler{}).Routes()
	for _, accept := range []string{"text/html,application/xhtml+xml", "application/json"} {
		req := httptest.NewRequest(http.MethodGet, "/callback", nil)
		req.Header.Set("Accept", accept)
		response := httptest.NewRecorder()

		router.ServeHTTP(response, req)

		if response.Header().Get("Set-Cookie") != "" {
			t.Fatal("invalid callback issued a session cookie")
		}
		if strings.HasPrefix(accept, "text/html") {
			if response.Code != http.StatusSeeOther || response.Header().Get("Location") != "/?login=retry" {
				t.Fatalf("browser got status %d and location %q", response.Code, response.Header().Get("Location"))
			}
		} else if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "INVALID_LOGIN") {
			t.Fatalf("API got status %d and body %q", response.Code, response.Body.String())
		}
	}
}
