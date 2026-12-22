package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

type sourceCoverage struct {
	Stream             string     `json:"stream"`
	RecordCount        int64      `json:"record_count"`
	OldestSourceUpdate *time.Time `json:"oldest_source_update"`
	LatestSourceUpdate *time.Time `json:"latest_source_update"`
}

type sourceStatus struct {
	Coverage        []sourceCoverage   `json:"coverage,omitempty"`
	ReviewPreview   bool               `json:"review_preview,omitempty"`
	OrderEvidence   bool               `json:"order_evidence,omitempty"`
	Profile         string             `json:"profile"`
	Platform        string             `json:"platform"`
	Status          string             `json:"status"`
	Configured      bool               `json:"configured"`
	Active          bool               `json:"active"`
	Streams         []string           `json:"streams"`
	IntervalMinutes int                `json:"interval_minutes"`
	SyncedAt        pgtype.Timestamptz `json:"synced_at"`
	ErrorCode       pgtype.Text        `json:"error_code"`
}

func (h *Handler) listSourceConnections(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		rows, err := h.queries.WithTx(tx).ListSourceConnections(r.Context(), workspaceID)
		if !sourceQueryOK(w, err) {
			return
		}
		statuses := make(map[string]sourceStatus, len(rows))
		for _, row := range rows {
			statuses[row.Profile] = sourceStatus{
				Profile: row.Profile, Platform: row.Platform, Status: row.Status, Active: row.Active,
				Streams: []string{}, SyncedAt: row.SyncedAt, ErrorCode: row.ErrorCode,
			}
		}
		if h.sources != nil {
			for _, profile := range h.sources.List(workspaceID) {
				status, exists := statuses[profile.ID]
				if !exists {
					status = sourceStatus{Profile: profile.ID, Platform: profile.Platform, Status: "disconnected"}
				}
				status.Configured, status.Streams = profile.Ready(), profile.Streams
				status.ReviewPreview = profile.ReviewPreview
				status.OrderEvidence = profile.CommerceAccount != "" && slices.Contains(profile.Streams, "orders")
				if !profile.Ready() {
					status.Status = "configuration_required"
				}
				status.IntervalMinutes = int(profile.Interval / time.Minute)
				statuses[profile.ID] = status
			}
			for _, row := range rows {
				profile, ok := h.sources.Lookup(workspaceID, row.Profile)
				if row.Active && (!ok || profile.Binding != row.Binding) {
					status := statuses[row.Profile]
					status.Status = "configuration_required"
					status.OrderEvidence = false
					status.ReviewPreview = false
					status.SyncedAt = pgtype.Timestamptz{}
					status.ErrorCode = pgtype.Text{}
					statuses[row.Profile] = status
				} else if row.Active && row.SyncedAt.Valid && ok {
					var published []sourceCoverage
					if err := json.Unmarshal(row.Coverage, &published); !sourceQueryOK(w, err) {
						return
					}
					status := statuses[row.Profile]
					for _, stream := range profile.Streams {
						summary := sourceCoverage{Stream: stream}
						if i := slices.IndexFunc(published, func(v sourceCoverage) bool { return v.Stream == stream }); i >= 0 {
							summary = published[i]
						}
						status.Coverage = append(status.Coverage, summary)
					}
					statuses[row.Profile] = status
				}
			}
		}
		result := make([]sourceStatus, 0, len(statuses))
		for _, status := range statuses {
			result = append(result, status)
		}
		slices.SortFunc(result, func(a, b sourceStatus) int { return strings.Compare(a.Profile, b.Profile) })
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, struct {
			Platforms []string       `json:"platforms"`
			Sources   []sourceStatus `json:"sources"`
		}{connectors.Platforms, result})
	})
}

func (h *Handler) enableSourceConnection(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAdmin, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		profile, ok := h.sourceProfile(workspaceID, chi.URLParam(r, "profile"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if !profile.Ready() {
			fail(w, http.StatusConflict, "CONNECTOR_NOT_CONFIGURED")
			return
		}
		ctx := r.Context()
		_, err := h.queries.WithTx(tx).EnableSourceConnection(ctx, platformdb.EnableSourceConnectionParams{
			WorkspaceID: workspaceID, Profile: profile.ID, Platform: profile.Platform, Binding: profile.Binding,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			err = nil
		}
		if !sourceQueryOK(w, err) || !sourceQueryOK(w, tx.Commit(ctx)) {
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

func (h *Handler) disableSourceConnection(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAdmin, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		ctx := r.Context()
		err := h.queries.WithTx(tx).DisableSourceConnection(ctx, platformdb.DisableSourceConnectionParams{
			WorkspaceID: workspaceID, Profile: chi.URLParam(r, "profile"),
		})
		if !sourceQueryOK(w, err) {
			return
		}
		err = h.queries.WithTx(tx).ClearConnectorStaging(ctx, platformdb.ClearConnectorStagingParams{
			WorkspaceID: workspaceID, Profile: chi.URLParam(r, "profile"),
		})
		if !sourceQueryOK(w, err) || !sourceQueryOK(w, tx.Commit(ctx)) {
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

func (h *Handler) queueSourceConnection(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, connectorAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		profile, ok := h.sourceProfile(workspaceID, chi.URLParam(r, "profile"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if !profile.Ready() {
			fail(w, http.StatusConflict, "CONNECTOR_NOT_CONFIGURED")
			return
		}
		if h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "CONNECTORS_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		err := connectors.Enqueue(ctx, tx, h.jobs, workspaceID, profile, pgtype.Timestamptz{})
		if errors.Is(err, pgx.ErrNoRows) {
			row, readErr := h.queries.WithTx(tx).GetSourceConnection(ctx, platformdb.GetSourceConnectionParams{
				WorkspaceID: workspaceID, Profile: profile.ID,
			})
			if !sourceQueryOK(w, readErr) {
				return
			}
			if row.Active && row.Binding == profile.Binding && row.Status == "queued" {
				w.WriteHeader(http.StatusAccepted)
				return
			}
			fail(w, http.StatusConflict, "CONNECTOR_NOT_CONNECTED")
			return
		}
		if !sourceQueryOK(w, err) || !sourceQueryOK(w, tx.Commit(ctx)) {
			return
		}
		w.WriteHeader(http.StatusAccepted)
	})
}

func (h *Handler) sourceProfile(workspaceID pgtype.UUID, id string) (connectors.Profile, bool) {
	if h.sources == nil {
		return connectors.Profile{}, false
	}
	return h.sources.Lookup(workspaceID, id)
}

func sourceQueryOK(w http.ResponseWriter, err error) bool {
	if err == nil {
		return true
	}
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
	} else {
		fail(w, http.StatusServiceUnavailable, "CONNECTORS_UNAVAILABLE")
	}
	return false
}
