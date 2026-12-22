package identity

import (
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

const invitationLifetime = 7 * 24 * time.Hour

func (h *Handler) workspaceActor(w http.ResponseWriter, r *http.Request) (platformdb.GetSessionUserRow, bool) {
	w.Header().Set("Cache-Control", "no-store")
	user, err := h.sessionUser(r)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		fail(w, http.StatusUnauthorized, "AUTH_REQUIRED")
	case err != nil:
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
	case r.Method != http.MethodGet && r.Header.Get("Origin") != h.origin:
		fail(w, http.StatusForbidden, "ACCESS_DENIED")
	default:
		return user, true
	}
	return user, false
}

func decodeWorkspaceRequest(w http.ResponseWriter, r *http.Request, dst any) bool {
	return decodeWorkspaceRequestLimit(w, r, dst, 4096)
}

func decodeWorkspaceRequestLimit(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBytes))
	decoder.DisallowUnknownFields()
	if decoder.Decode(dst) != nil || decoder.Decode(new(any)) != io.EOF {
		fail(w, http.StatusBadRequest, "INVALID_INPUT")
		return false
	}
	return true
}

func (h *Handler) issueInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := h.workspaceActor(w, r)
	if !ok {
		return
	}
	var workspaceID pgtype.UUID
	if err := workspaceID.Scan(chi.URLParam(r, "workspaceId")); err != nil || !workspaceID.Valid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	var body struct {
		Email string `json:"email"`
		Role  string `json:"role"`
	}
	if !decodeWorkspaceRequest(w, r, &body) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(body.Email))
	parsed, err := mail.ParseAddress(email)
	if err != nil || parsed.Address != email || len(email) > 254 || (body.Role != "editor" && body.Role != "viewer") {
		fail(w, http.StatusBadRequest, "INVALID_INPUT")
		return
	}

	ctx := r.Context()
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_invites"); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	if err := setWorkspaceActor(ctx, tx, user.ID); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}

	token := randomToken()
	expiration := expiresIn(invitationLifetime)
	count, err := h.queries.WithTx(tx).InsertWorkspaceInvitation(ctx, platformdb.InsertWorkspaceInvitationParams{
		TokenHash: digest(token), WorkspaceID: workspaceID, Email: email,
		Role: body.Role, InvitedBy: user.ID, ExpiresAt: expiration,
	})
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	if count == 0 {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]any{"token": token, "expires_at": expiration.Time.UTC()})
}

func (h *Handler) acceptInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := h.workspaceActor(w, r)
	if !ok {
		return
	}
	if user.Email == "" {
		fail(w, http.StatusForbidden, "VERIFIED_EMAIL_REQUIRED")
		return
	}
	var body struct {
		Token string `json:"token"`
	}
	if !decodeWorkspaceRequest(w, r, &body) {
		return
	}
	token := strings.TrimSpace(body.Token)
	if _, err := base64.RawURLEncoding.DecodeString(token); len(token) != 43 || err != nil {
		fail(w, http.StatusBadRequest, "INVALID_INPUT")
		return
	}

	ctx := r.Context()
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_invites"); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	if err := setWorkspaceActor(ctx, tx, user.ID); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	hash := digest(token)
	if _, err := tx.Exec(ctx, "SELECT set_config('nexora.verified_email', $1, true), set_config('nexora.invite_hash', $2, true)",
		strings.ToLower(user.Email), hex.EncodeToString(hash)); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}

	q := h.queries.WithTx(tx)
	invitation, err := q.ClaimWorkspaceInvitation(ctx, platformdb.ClaimWorkspaceInvitationParams{UserID: user.ID, TokenHash: hash})
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "INVITATION_UNAVAILABLE")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	count, err := q.InsertInvitedMembership(ctx, platformdb.InsertInvitedMembershipParams{
		WorkspaceID: invitation.WorkspaceID, UserID: user.ID, Role: invitation.Role,
	})
	if err != nil {
		var pgErr *pgconn.PgError
		var exceeded quotaExceeded
		if errors.As(err, &pgErr) && pgErr.Code == "NX002" && json.Unmarshal([]byte(pgErr.Detail), &exceeded) == nil {
			writeCatalogQuotaError(w, &exceeded)
			return
		}
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	if count == 0 {
		fail(w, http.StatusConflict, "MEMBERSHIP_EXISTS")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"workspace_id": invitation.WorkspaceID})
}

func (h *Handler) listInvitations(w http.ResponseWriter, r *http.Request) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListWorkspaceInvitations(r.Context(), workspaceID)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
			return
		}
		type invitation struct {
			ID        pgtype.UUID `json:"id"`
			Email     string      `json:"email"`
			Role      string      `json:"role"`
			Status    string      `json:"status"`
			ExpiresAt time.Time   `json:"expires_at"`
		}
		result := make([]invitation, 0, len(rows))
		for _, row := range rows {
			result = append(result, invitation{
				ID: row.ID, Email: row.Email, Role: row.Role, Status: row.Status, ExpiresAt: row.ExpiresAt.Time.UTC(),
			})
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(result)
	})
}

func (h *Handler) revokeInvitation(w http.ResponseWriter, r *http.Request) {
	h.withManagedWorkspace(w, r, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		var invitationID pgtype.UUID
		if invitationID.Scan(chi.URLParam(r, "invitationId")) != nil || !invitationID.Valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		count, err := h.queries.WithTx(tx).RevokeWorkspaceInvitation(ctx, platformdb.RevokeWorkspaceInvitationParams{
			WorkspaceID: workspaceID, ID: invitationID,
		})
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
			return
		}
		if count == 0 {
			fail(w, http.StatusNotFound, "INVITATION_UNAVAILABLE")
			return
		}
		if err := tx.Commit(ctx); err != nil {
			fail(w, http.StatusServiceUnavailable, "INVITATIONS_UNAVAILABLE")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
