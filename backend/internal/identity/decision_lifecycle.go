package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type decisionChange struct {
	Revision    int        `json:"revision"`
	Action      string     `json:"action"`
	Reason      string     `json:"reason,omitempty"`
	Assignee    string     `json:"assignee_id,omitempty"`
	ReviewOn    string     `json:"review_on,omitempty"`
	Listing     string     `json:"listing_id,omitempty"`
	EffectiveAt *time.Time `json:"effective_at,omitempty"`
	Reference   string     `json:"reference,omitempty"`
}

type decisionState struct {
	Status    string
	Revision  int
	Assignee  pgtype.UUID
	Review    pgtype.Date
	Base      decisionBaseline
	Execution *decisionExecution
	Owner     bool
	Assigned  bool
}

func (h *Handler) updateDecision(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		decision, valid := parseCatalogID(chi.URLParam(r, "decisionId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body decisionChange
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		body.Reason, body.Reference = strings.TrimSpace(body.Reason), strings.TrimSpace(body.Reference)
		if !validDecisionChange(body) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var current decisionState
		err := tx.QueryRow(ctx, `SELECT d.status,d.revision,d.assignee_id,d.review_on,d.baseline,d.execution,
			EXISTS(SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=d.workspace_id
			  AND m.user_id=current_setting('nexora.user_id')::uuid AND m.revoked_at IS NULL AND m.role='owner'),
			d.assignee_id=current_setting('nexora.user_id')::uuid `+decisionVisible+` FOR UPDATE OF d`,
			workspace, decision).Scan(&current.Status, &current.Revision, &current.Assignee, &current.Review, &current.Base, &current.Execution,
			&current.Owner, &current.Assigned)
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}
		requested, _ := json.Marshal(body)
		if current.Revision != body.Revision {
			if current.Revision == body.Revision+1 {
				match, _, err := decisionEventMatches(ctx, tx, workspace, decision, current.Revision, requested)
				if err == nil && match {
					raw, err := readDecision(ctx, tx, workspace, decision)
					analysisReply(w, err, raw)
					return
				}
				if err != nil {
					analysisReply(w, err, nil)
					return
				}
			}
			fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
			return
		}
		next, allowed := decisionTransition(current, body.Action)
		if !allowed {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		if next == "" {
			fail(w, http.StatusConflict, "INVALID_DECISION_TRANSITION")
			return
		}
		details := map[string]any{"status": next}
		if body.Reason != "" {
			details["reason"] = body.Reason
		}
		if body.Action == "reassign" {
			current.Assignee, _ = parseCatalogID(body.Assignee)
			details["assignee_id"] = current.Assignee
		}
		if body.ReviewOn != "" {
			date, valid := discoveryDate(body.ReviewOn)
			if !valid || !date.Valid || body.ReviewOn <= current.Base.Run.Through {
				fail(w, http.StatusBadRequest, "INVALID_DECISION_REVIEW_DATE")
				return
			}
			current.Review = date
			details["review_on"] = body.ReviewOn
		}
		if body.Action == "approve" || body.Action == "reassign" || body.Action == "resume" {
			active, err := decisionMember(ctx, tx, workspace, current.Assignee)
			if err != nil || !active {
				decisionAssigneeError(w, err)
				return
			}
		}
		if body.Action == "implement" || body.Action == "correct" {
			execution, err := decisionImplementation(ctx, tx, workspace, decision, current, body)
			if errors.Is(err, errDecisionEffectiveTime) {
				fail(w, http.StatusBadRequest, "INVALID_DECISION_EFFECTIVE_TIME")
				return
			}
			if err != nil {
				analysisReply(w, err, nil)
				return
			}
			if current.Execution != nil {
				details["previous_execution"] = current.Execution
			}
			current.Execution = &execution
			details["execution"] = execution
		}
		revision := current.Revision + 1
		tag, err := tx.Exec(ctx, `UPDATE workspace_decisions SET status=$3,assignee_id=$4,review_on=$5,
			revision=$6,execution=$7,updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2 AND revision=$8`,
			workspace, decision, next, current.Assignee, current.Review, revision, current.Execution, current.Revision)
		if err == nil && tag.RowsAffected() == 0 {
			fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
			return
		}
		if err == nil {
			err = insertDecisionEvent(ctx, tx, workspace, decision, revision, body.Action, requested, details)
		}
		finishDecisionWrite(w, r, tx, workspace, decision, err)
	})
}

func validDecisionChange(body decisionChange) bool {
	if body.Revision < 1 || body.Revision > 2147483646 {
		return false
	}
	reason := body.Reason != "" && decisionText(body.Reason, 500)
	noListing := body.Listing == "" && body.EffectiveAt == nil && body.Reference == ""
	switch body.Action {
	case "approve", "resume":
		return noListing && body.Assignee == "" && body.ReviewOn == "" && body.Reason == ""
	case "cancel":
		return noListing && body.Assignee == "" && body.ReviewOn == "" && reason
	case "postpone":
		return noListing && body.Assignee == "" && body.ReviewOn != "" && reason
	case "reassign":
		_, assignee := parseCatalogID(body.Assignee)
		return noListing && assignee && body.ReviewOn != "" && reason
	case "implement", "correct":
		_, listing := parseCatalogID(body.Listing)
		return body.Assignee == "" && body.ReviewOn == "" && listing && body.EffectiveAt != nil &&
			decisionText(body.Reference, 300) && (body.Action == "implement" && body.Reason == "" || body.Action == "correct" && reason)
	}
	return false
}

func decisionTransition(current decisionState, action string) (next string, allowed bool) {
	switch action {
	case "approve":
		if current.Status == "proposed" {
			next = "planned"
		}
	case "reassign":
		if current.Status == "proposed" || current.Status == "planned" || current.Status == "postponed" {
			next = current.Status
		}
	case "postpone":
		if current.Status == "planned" {
			next = "postponed"
		}
	case "resume":
		if current.Status == "postponed" {
			next = "planned"
		}
	case "cancel":
		if current.Status == "proposed" || current.Status == "planned" || current.Status == "postponed" {
			next = "cancelled"
		}
	case "implement":
		if current.Status == "planned" {
			next = "implemented"
		}
	case "correct":
		if current.Status == "implemented" {
			next = "implemented"
		}
	}
	return next, current.Owner || (current.Assigned && (action == "implement" || action == "correct"))
}

var errDecisionEffectiveTime = errors.New("invalid effective time for the baseline period")

func decisionImplementation(ctx context.Context, tx pgx.Tx, workspace, decision pgtype.UUID, current decisionState, body decisionChange) (decisionExecution, error) {
	var result decisionExecution
	var effectiveDay, firstFullDate string
	var serverNow time.Time
	effective := body.EffectiveAt.UTC().Truncate(time.Microsecond)
	err := tx.QueryRow(ctx, `SELECT local_day::text,(local_day+CASE WHEN partial THEN 1 ELSE 0 END)::text,clock_timestamp()
		FROM (SELECT local_stamp::date AS local_day,local_stamp::time<>time '00:00' AS partial
		  FROM (SELECT $1::timestamptz AT TIME ZONE $2 AS local_stamp) stamp) bounds`,
		effective, current.Base.Run.Timezone).Scan(&effectiveDay, &firstFullDate, &serverNow)
	if err != nil {
		return result, err
	}
	if effective.After(serverNow) || effectiveDay <= current.Base.Run.Through {
		return result, errDecisionEffectiveTime
	}
	result.EffectiveAt, result.FirstFullDate, result.Reference = effective, firstFullDate, body.Reference
	listing, _ := parseCatalogID(body.Listing)
	if current.Execution != nil && current.Execution.Listing.ID == listing.String() {
		result.Listing = current.Execution.Listing
		return result, nil
	}
	err = tx.QueryRow(ctx, `SELECT to_jsonb(eligible) FROM (SELECT entry.* FROM workspace_decisions d
		CROSS JOIN LATERAL (`+decisionListings+` AND l.id=$3) entry WHERE d.workspace_id=$1 AND d.id=$2) eligible`,
		workspace, decision, listing).Scan(&result.Listing)
	return result, err
}
