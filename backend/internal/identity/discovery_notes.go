package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) withDiscoveryNotes(w http.ResponseWriter, r *http.Request, requireTask bool,
	action func(pgx.Tx, pgtype.UUID, pgtype.UUID, pgtype.UUID)) {
	actor, ok := h.workspaceActor(w, r)
	if !ok {
		return
	}
	workspace, valid := parseCatalogID(chi.URLParam(r, "workspaceId"))
	if !valid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	var task pgtype.UUID
	if requireTask {
		task, valid = parseCatalogID(chi.URLParam(r, "taskId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
	}
	ctx := r.Context()
	options := pgx.TxOptions{IsoLevel: pgx.RepeatableRead}
	if r.Method == http.MethodGet {
		options.AccessMode = pgx.ReadOnly
	}
	tx, err := h.pool.BeginTx(ctx, options)
	if err != nil {
		analysisReply(w, err, nil)
		return
	}
	defer tx.Rollback(ctx)
	err = analysis.SetScope(ctx, tx, workspace)
	if err == nil {
		err = setWorkspaceActor(ctx, tx, actor.ID)
	}
	var member int
	if err == nil {
		err = tx.QueryRow(ctx, `SELECT 1 FROM workspace_memberships
			WHERE workspace_id=$1 AND user_id=$2 AND revoked_at IS NULL
			  AND (role IN ('owner','editor') OR task_only)`, workspace, actor.ID).Scan(&member)
	}
	if err != nil {
		analysisReply(w, err, nil)
		return
	}
	if requireTask {
		var allowed bool
		err = tx.QueryRow(ctx, "SELECT discovery_task_notes_allowed($1,$2,$3)", workspace, task, actor.ID).Scan(&allowed)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !allowed {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
	}
	action(tx, workspace, task, actor.ID)
}

const discoveryNoteFields = `SELECT n.id,n.body,n.created_at,n.author_id,u.display_name AS author_name,
	coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.recipient_id,'name',recipient.display_name)
			ORDER BY recipient.display_name,m.recipient_id)
		FROM discovery_note_mentions m JOIN identity_users recipient ON recipient.id=m.recipient_id
		WHERE m.workspace_id=n.workspace_id AND m.task_id=n.task_id AND m.note_id=n.id),'[]') AS mentions
	FROM discovery_task_notes n JOIN identity_users u ON u.id=n.author_id
	WHERE n.workspace_id=$1 AND n.task_id=$2`

func (h *Handler) listDiscoveryNotes(w http.ResponseWriter, r *http.Request) {
	h.withDiscoveryNotes(w, r, true, func(tx pgx.Tx, workspace, task, actor pgtype.UUID) {
		var before, focus pgtype.UUID
		for key, target := range map[string]*pgtype.UUID{"before": &before, "focus": &focus} {
			if query := r.URL.Query().Get(key); query != "" {
				id, valid := parseCatalogID(query)
				if !valid {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				*target = id
			}
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH page AS MATERIALIZED (`+discoveryNoteFields+`
			AND ($3::uuid IS NULL OR (n.created_at,n.id)<(SELECT p.created_at,p.id FROM discovery_task_notes p
				WHERE p.workspace_id=$1 AND p.task_id=$2 AND p.id=$3))
			ORDER BY n.created_at DESC,n.id DESC LIMIT 21)
			SELECT jsonb_build_object(
			  'notes',coalesce((SELECT jsonb_agg(to_jsonb(items) ORDER BY created_at DESC,id DESC)
				FROM (SELECT * FROM page ORDER BY created_at DESC,id DESC LIMIT 20) items),'[]'),
			  'next',CASE WHEN (SELECT count(*) FROM page)>20 THEN (SELECT id FROM page ORDER BY created_at DESC,id DESC OFFSET 19 LIMIT 1) END,
			  'focused',CASE WHEN $5::uuid IS NOT NULL THEN (SELECT to_jsonb(focused) FROM (`+discoveryNoteFields+`
			    AND n.id=$5) focused) END,
			  'recipients',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.name,m.id) FROM (
				 SELECT u.id,u.display_name AS name FROM workspace_memberships membership JOIN identity_users u ON u.id=membership.user_id
				 WHERE membership.workspace_id=$1 AND membership.user_id<>$4 AND membership.revoked_at IS NULL
				   AND discovery_task_notes_allowed($1,$2,membership.user_id)
			  ) m),'[]'))`, workspace, task, before, actor, focus).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

func (h *Handler) createDiscoveryNote(w http.ResponseWriter, r *http.Request) {
	h.withDiscoveryNotes(w, r, true, func(tx pgx.Tx, workspace, task, actor pgtype.UUID) {
		var body struct {
			ID       string   `json:"id"`
			Body     string   `json:"body"`
			Mentions []string `json:"mentions"`
		}
		if !decodeWorkspaceRequestLimit(w, r, &body, 16<<10) {
			return
		}
		id, valid := parseCatalogID(body.ID)
		body.Body = strings.TrimSpace(body.Body)
		if !valid || body.Body == "" || utf8.RuneCountInString(body.Body) > 1000 || len(body.Mentions) > 8 ||
			strings.ContainsFunc(body.Body, func(r rune) bool { return unicode.IsControl(r) && r != '\n' && r != '\t' && r != '\r' }) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		seen := make(map[pgtype.UUID]bool)
		recipients := make([]pgtype.UUID, 0, len(body.Mentions))
		for _, mention := range body.Mentions {
			recipient, valid := parseCatalogID(mention)
			if !valid || recipient == actor || seen[recipient] {
				fail(w, http.StatusBadRequest, "INVALID_DISCOVERY_MENTION")
				return
			}
			recipients = append(recipients, recipient)
			seen[recipient] = true
		}

		ctx := r.Context()
		var existing, identical bool
		err := tx.QueryRow(ctx, `SELECT n.id IS NOT NULL,coalesce(n.author_id=$4 AND n.body=$5 AND
			  ARRAY(SELECT m.recipient_id FROM discovery_note_mentions m
				WHERE m.workspace_id=n.workspace_id AND m.task_id=n.task_id AND m.note_id=n.id ORDER BY m.recipient_id)
			  = ARRAY(SELECT id FROM unnest($6::uuid[]) id ORDER BY id),false)
			FROM (SELECT $1::uuid AS workspace,$2::uuid AS task,$3::uuid AS id) key
			LEFT JOIN discovery_task_notes n ON n.workspace_id=key.workspace AND n.task_id=key.task AND n.id=key.id`,
			workspace, task, id, actor, body.Body, recipients).Scan(&existing, &identical)
		if err == nil && existing && !identical {
			fail(w, http.StatusConflict, "DISCOVERY_NOTE_CONFLICT")
			return
		}
		if err == nil && !existing {
			var authorized bool
			err = tx.QueryRow(ctx, `SELECT coalesce(bool_and(discovery_task_notes_allowed($1,$2,recipient)),true)
				FROM unnest($3::uuid[]) recipient`, workspace, task, recipients).Scan(&authorized)
			if err == nil && !authorized {
				fail(w, http.StatusBadRequest, "INVALID_DISCOVERY_MENTION")
				return
			}
			if err == nil {
				err = tx.QueryRow(ctx, `INSERT INTO discovery_task_notes (workspace_id,task_id,id,author_id,body)
					VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`, workspace, task, id, actor, body.Body).Scan(&id)
			}
			if err == nil && len(recipients) > 0 {
				_, err = tx.Exec(ctx, `INSERT INTO discovery_note_mentions (workspace_id,task_id,note_id,recipient_id)
					SELECT $1,$2,$3,recipient FROM unnest($4::uuid[]) recipient`, workspace, task, id, recipients)
			}
		}
		var payload json.RawMessage
		if err == nil {
			err = tx.QueryRow(ctx, `SELECT to_jsonb(note) FROM (`+discoveryNoteFields+` AND n.id=$3) note`,
				workspace, task, id).Scan(&payload)
		}
		if err == nil && !existing {
			err = tx.Commit(ctx)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "DISCOVERY_NOTE_CONFLICT")
			return
		}
		if err != nil && analysisWriteError(w, err) {
			return
		}
		analysisReply(w, err, payload)
	})
}

func (h *Handler) listDiscoveryNoteMentions(w http.ResponseWriter, r *http.Request) {
	h.withDiscoveryNotes(w, r, false, func(tx pgx.Tx, workspace, _, actor pgtype.UUID) {
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH visible AS MATERIALIZED (
			SELECT n.id,n.task_id,left(n.body,140) AS excerpt,n.created_at,u.display_name AS author_name,m.read_at,
			  s.name AS store_name
			FROM discovery_note_mentions m JOIN discovery_task_notes n
			  ON n.workspace_id=m.workspace_id AND n.task_id=m.task_id AND n.id=m.note_id
			JOIN identity_users u ON u.id=n.author_id
			JOIN conversation_tasks t ON t.workspace_id=n.workspace_id AND t.id=n.task_id
			JOIN store_connections s ON s.workspace_id=t.workspace_id AND s.id=t.store_id
			WHERE m.workspace_id=$1 AND m.recipient_id=$2
		)
		SELECT jsonb_build_object('unread',(SELECT count(*) FROM visible WHERE read_at IS NULL),
		  'items',coalesce((SELECT jsonb_agg(to_jsonb(items) ORDER BY read_at IS NOT NULL,created_at DESC,id DESC)
			FROM (SELECT * FROM visible ORDER BY read_at IS NOT NULL,created_at DESC,id DESC LIMIT 20) items),'[]'))`,
			workspace, actor).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

func (h *Handler) markDiscoveryMentionRead(w http.ResponseWriter, r *http.Request) {
	h.withDiscoveryNotes(w, r, true, func(tx pgx.Tx, workspace, task, actor pgtype.UUID) {
		note, valid := parseCatalogID(chi.URLParam(r, "noteId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		tag, err := tx.Exec(ctx, `UPDATE discovery_note_mentions
			SET read_at=coalesce(read_at,clock_timestamp())
			WHERE workspace_id=$1 AND task_id=$2 AND note_id=$3 AND recipient_id=$4`, workspace, task, note, actor)
		if err == nil && tag.RowsAffected() == 0 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
