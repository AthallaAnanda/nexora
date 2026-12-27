package identity

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"golang.org/x/oauth2"

	"nexora/internal/analysis"
	"nexora/internal/connectors"
	"nexora/internal/ingestion"
	"nexora/internal/platform/platformdb"
)

const (
	attemptCookie   = "nexora_login"
	sessionCookie   = "nexora_session"
	loginLifetime   = 10 * time.Minute
	sessionLifetime = 12 * time.Hour
)

type Config struct {
	Sources                                      *connectors.Registry
	Issuer, ClientID, ClientSecret, PublicOrigin string
	SalesUploads                                 *ingestion.UploadSigner
	Jobs                                         *river.Client[pgx.Tx]
	AskRouter                                    *analysis.AskRouter
	Classifier                                   *analysis.Classifier
	DiscoveryEmbedder                            discoveryQueryEmbedder
	MonitorEmailEnabled                          bool
	DOKUEnabled                                  bool
}

type Handler struct {
	sources             *connectors.Registry
	salesUploads        *ingestion.UploadSigner
	jobs                *river.Client[pgx.Tx]
	askRouter           *analysis.AskRouter
	classifier          *analysis.Classifier
	embedder            discoveryQueryEmbedder
	pool                *pgxpool.Pool
	queries             *platformdb.Queries
	oauth               oauth2.Config
	verifier            *oidc.IDTokenVerifier
	origin              string
	publicHost          string
	secure              bool
	monitorEmailEnabled bool
	dokuEnabled         bool
}

func New(ctx context.Context, pool *pgxpool.Pool, config Config) (*Handler, error) {
	origin, err := url.Parse(config.PublicOrigin)
	if err != nil || !validURL(origin) || origin.Path != "" || origin.RawQuery != "" || origin.Fragment != "" {
		return nil, errors.New("PUBLIC_ORIGIN must be an HTTPS origin or an HTTP loopback origin")
	}
	issuer, err := url.Parse(config.Issuer)
	if err != nil || !validURL(issuer) || config.ClientID == "" || config.ClientSecret == "" {
		return nil, errors.New("OIDC issuer and confidential client configuration are required")
	}
	provider, err := oidc.NewProvider(ctx, config.Issuer)
	if err != nil {
		return nil, err
	}
	return &Handler{
		sources:             config.Sources,
		salesUploads:        config.SalesUploads,
		jobs:                config.Jobs,
		askRouter:           config.AskRouter,
		classifier:          config.Classifier,
		embedder:            config.DiscoveryEmbedder,
		monitorEmailEnabled: config.MonitorEmailEnabled,
		dokuEnabled:         config.DOKUEnabled,
		pool:                pool,
		queries:             platformdb.New(pool),
		oauth: oauth2.Config{
			ClientID: config.ClientID, ClientSecret: config.ClientSecret,
			Endpoint: provider.Endpoint(), RedirectURL: config.PublicOrigin + "/api/auth/callback",
			Scopes: []string{oidc.ScopeOpenID, "profile", "email"},
		},
		verifier:   provider.Verifier(&oidc.Config{ClientID: config.ClientID}),
		origin:     config.PublicOrigin,
		publicHost: origin.Host,
		secure:     origin.Scheme == "https",
	}, nil
}

func validURL(u *url.URL) bool {
	if u == nil || u.Hostname() == "" || u.User != nil {
		return false
	}
	return u.Scheme == "https" || (u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost" || u.Hostname() == "::1"))
}

func (h *Handler) Routes() http.Handler {
	r := chi.NewRouter()
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Referrer-Policy", "no-referrer")
			next.ServeHTTP(w, req)
		})
	})
	r.Get("/login", h.login)
	r.Get("/callback", h.callback)
	r.Get("/session", h.session)
	r.Post("/logout", h.logout)
	return r
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	// A loopback alias would otherwise receive the cookie on a different host from the callback.
	if !h.secure && r.Host != h.publicHost {
		http.Redirect(w, r, h.origin+"/api/auth/login", http.StatusFound)
		return
	}
	state, nonce, verifier := randomToken(), randomToken(), oauth2.GenerateVerifier()
	ctx := r.Context()
	if err := h.queries.DeleteExpiredLoginAttempts(ctx); err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	err := h.queries.CreateLoginAttempt(ctx, platformdb.CreateLoginAttemptParams{
		TokenHash: digest(state), Nonce: nonce, Verifier: verifier, ExpiresAt: expiresIn(loginLifetime),
	})
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	h.cookie(w, attemptCookie, "/api/auth", state, int(loginLifetime.Seconds()))
	http.Redirect(w, r, h.oauth.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier), oidc.Nonce(nonce)), http.StatusFound)
}

func (h *Handler) callback(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie(attemptCookie)
	state, code := r.URL.Query().Get("state"), r.URL.Query().Get("code")
	if err != nil || state == "" || code == "" || subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(state)) != 1 {
		invalidLogin(w, r)
		return
	}
	h.cookie(w, attemptCookie, "/api/auth", "", -1)
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	attempt, err := h.queries.ConsumeLoginAttempt(ctx, digest(state))
	if errors.Is(err, pgx.ErrNoRows) {
		invalidLogin(w, r)
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	token, err := h.oauth.Exchange(ctx, code, oauth2.VerifierOption(attempt.Verifier))
	if err != nil {
		fail(w, http.StatusBadGateway, "OIDC_EXCHANGE_FAILED")
		return
	}
	raw, _ := token.Extra("id_token").(string)
	idToken, err := h.verifier.Verify(ctx, raw)
	if err != nil || idToken.Subject == "" || subtle.ConstantTimeCompare([]byte(idToken.Nonce), []byte(attempt.Nonce)) != 1 {
		fail(w, http.StatusUnauthorized, "INVALID_IDENTITY")
		return
	}
	var claims struct {
		Name          string `json:"name"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
	}
	if err := idToken.Claims(&claims); err != nil {
		fail(w, http.StatusUnauthorized, "INVALID_IDENTITY")
		return
	}
	if !claims.EmailVerified {
		claims.Email = ""
	}

	session := randomToken()
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	defer tx.Rollback(ctx)
	q := h.queries.WithTx(tx)
	if err := q.DeleteExpiredSessions(ctx); err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	user, err := q.UpsertIdentityUser(ctx, platformdb.UpsertIdentityUserParams{
		Issuer: idToken.Issuer, Subject: idToken.Subject, Email: claims.Email, DisplayName: claims.Name,
	})
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	if old, err := r.Cookie(sessionCookie); err == nil {
		if err := q.DeleteSession(ctx, digest(old.Value)); err != nil {
			fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
			return
		}
	}
	if err := q.CreateSession(ctx, platformdb.CreateSessionParams{
		TokenHash: digest(session), UserID: user, ExpiresAt: expiresIn(sessionLifetime),
	}); err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	h.cookie(w, sessionCookie, "/", session, int(sessionLifetime.Seconds()))
	http.Redirect(w, r, "/", http.StatusSeeOther)
}

func invalidLogin(w http.ResponseWriter, r *http.Request) {
	if strings.Contains(r.Header.Get("Accept"), "text/html") {
		http.Redirect(w, r, "/?login=retry", http.StatusSeeOther)
		return
	}
	fail(w, http.StatusBadRequest, "INVALID_LOGIN")
}

func (h *Handler) session(w http.ResponseWriter, r *http.Request) {
	user, err := h.sessionUser(r)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusUnauthorized, "AUTH_REQUIRED")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"id": user.ID, "email": user.Email, "display_name": user.DisplayName})
}

func (h *Handler) sessionUser(r *http.Request) (platformdb.GetSessionUserRow, error) {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return platformdb.GetSessionUserRow{}, pgx.ErrNoRows
	}
	return h.queries.GetSessionUser(r.Context(), digest(cookie.Value))
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Origin") != h.origin {
		fail(w, http.StatusForbidden, "ACCESS_DENIED")
		return
	}
	if cookie, err := r.Cookie(sessionCookie); err == nil {
		if err := h.queries.DeleteSession(r.Context(), digest(cookie.Value)); err != nil {
			fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
			return
		}
	}
	h.cookie(w, sessionCookie, "/", "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) cookie(w http.ResponseWriter, name, path, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: value, Path: path, MaxAge: maxAge, HttpOnly: true,
		Secure: h.secure, SameSite: http.SameSiteLaxMode,
	})
}

func randomToken() string {
	raw := make([]byte, 32)
	_, _ = rand.Read(raw)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func digest(value string) []byte {
	sum := sha256.Sum256([]byte(value))
	return sum[:]
}

func expiresIn(duration time.Duration) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: time.Now().Add(duration), Valid: true}
}

func fail(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code})
}
