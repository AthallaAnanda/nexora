package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/platform/platformdb"
)

type workspace struct {
	ID          pgtype.UUID `json:"id"`
	Name        string      `json:"name"`
	Timezone    string      `json:"timezone"`
	DatasetMode string      `json:"dataset_mode"`
	Role        string      `json:"role"`
}

func (h *Handler) WorkspaceRoutes() http.Handler {
	router := chi.NewRouter()
	router.Get("/{workspaceId}/analysis-runs", h.listAnalysisRuns)
	router.Post("/{workspaceId}/analysis-runs", h.createAnalysisRun)
	router.Get("/{workspaceId}/analysis-runs/period", h.getAnalysisPeriod)
	router.Get("/{workspaceId}/analysis-runs/{runId}", h.getAnalysisRun)
	router.Post("/{workspaceId}/analysis-runs/{runId}/cancel", h.cancelAnalysisRun)
	router.Post("/{workspaceId}/analysis-runs/{runId}/retry", h.retryAnalysisRun)
	router.Get("/{workspaceId}/analysis-runs/{runId}/commerce", h.getAnalysisCommerce)
	router.Get("/{workspaceId}/analysis-runs/{runId}/listing-checks", h.listAnalysisListingChecks)
	router.Get("/{workspaceId}/analysis-runs/{runId}/trends", h.getAnalysisTrends)
	router.Get("/{workspaceId}/analysis-runs/{runId}/benchmark", h.getAnalysisBenchmark)
	router.Get("/{workspaceId}/analysis-runs/{runId}/needs", h.getAnalysisNeeds)
	router.Get("/{workspaceId}/analysis-runs/{runId}/opportunity", h.analysisOpportunity)
	router.Get("/{workspaceId}/analysis-runs/{runId}/opportunity-priorities", h.getOpportunityPriorities)
	router.Get("/{workspaceId}/analysis-runs/{runId}/purchase-cohorts", h.getPurchaseCohorts)
	router.Get("/{workspaceId}/analysis-runs/{runId}/insights", h.analysisInsights)
	router.Post("/{workspaceId}/analysis-runs/{runId}/ask", h.askAnalysisInsight)
	router.Get("/{workspaceId}/analysis-runs/{runId}/classification", h.getAnalysisClassification)
	router.Post("/{workspaceId}/analysis-runs/{runId}/classification", h.startAnalysisClassification)
	router.Post("/{workspaceId}/analysis-runs/{runId}/insights", h.analysisInsights)
	router.Get("/{workspaceId}/decisions", h.listDecisions)
	router.Post("/{workspaceId}/decisions", h.createDecision)
	router.Get("/{workspaceId}/decisions/source", h.decisionSource)
	router.Get("/{workspaceId}/decisions/assignees", h.listDecisionAssignees)
	router.Get("/{workspaceId}/decisions/{decisionId}", h.getDecision)
	router.Patch("/{workspaceId}/decisions/{decisionId}", h.updateDecision)
	router.Get("/{workspaceId}/decisions/{decisionId}/evaluations", h.getDecisionEvaluations)
	router.Post("/{workspaceId}/decisions/{decisionId}/evaluations", h.saveDecisionEvaluation)
	router.Get("/{workspaceId}/reports/store-comparison", h.getStoreReport)
	router.Get("/{workspaceId}/billing", h.getWorkspaceBilling)
	router.Post("/{workspaceId}/billing/checkout", h.startBillingCheckout)
	router.Post("/{workspaceId}/billing/invoices/{invoiceId}/check", h.requestBillingPaymentCheck)
	router.Get("/{workspaceId}/monitors", h.listMonitors)
	router.Post("/{workspaceId}/monitors", h.createMonitor)
	router.Post("/{workspaceId}/monitors/preview", h.monitorPreview)
	router.Put("/{workspaceId}/monitors/{monitorId}/state", h.changeMonitorState)
	router.Put("/{workspaceId}/monitors/{monitorId}/email", h.changeMonitorEmail)
	router.Get("/{workspaceId}/monitors/{monitorId}/checks", h.monitorCheckHistory)
	router.Put("/{workspaceId}/monitor-checks/{checkId}/cancel", h.cancelMonitorCheck)
	router.Get("/{workspaceId}/monitor-notifications", h.listMonitorNotifications)
	router.Put("/{workspaceId}/monitor-notifications/{notificationId}/read", h.readMonitorNotification)
	router.Get("/{workspaceId}/reminders", h.listReminders(false))
	router.Put("/{workspaceId}/reminders/{reminderId}/read", h.markReminderRead(false))
	router.Get("/{workspaceId}/sales-reminders", h.listReminders(true))
	router.Put("/{workspaceId}/sales-reminders/{reminderId}/read", h.markReminderRead(true))
	router.Get("/{workspaceId}/reports/views", h.listReportViews)
	router.Post("/{workspaceId}/reports/views", h.saveReportView)
	router.Delete("/{workspaceId}/reports/views/{viewId}", h.removeReportView)
	router.Get("/{workspaceId}/reports/export-permissions", h.reportExportPermissions)
	router.Put("/{workspaceId}/reports/export-permissions/{userId}", h.updateReportGrant)
	router.Post("/{workspaceId}/exports", h.createReportExport)
	router.Get("/{workspaceId}/exports/{exportId}", func(w http.ResponseWriter, r *http.Request) { h.reportExport(w, r, false) })
	router.Get("/{workspaceId}/exports/{exportId}/csv", func(w http.ResponseWriter, r *http.Request) { h.reportExport(w, r, true) })
	router.Get("/{workspaceId}/saved-insights", h.listSavedInsights)
	router.Get("/{workspaceId}/saved-insights/{insightId}", h.getSavedInsight)
	router.Post("/{workspaceId}/analysis-runs/{runId}/opportunity", h.analysisOpportunity)
	router.Get("/{workspaceId}/analysis-runs/{runId}/evidence", h.listAnalysisEvidence)
	router.Get("/{workspaceId}/analysis-runs/{runId}/discovery/index", h.getDiscoveryIndex)
	router.Post("/{workspaceId}/analysis-runs/{runId}/discovery/index", h.startDiscoveryIndex)
	router.Get("/{workspaceId}/analysis-runs/{runId}/discovery", h.searchDiscovery)
	router.Post("/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/intent", h.reviewDiscoveryIntent)
	router.Put("/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/assignment", h.assignDiscoveryTask)
	router.Get("/{workspaceId}/discovery/note-mentions", h.listDiscoveryNoteMentions)
	router.Get("/{workspaceId}/conversation-tasks/{taskId}/notes", h.listDiscoveryNotes)
	router.Post("/{workspaceId}/conversation-tasks/{taskId}/notes", h.createDiscoveryNote)
	router.Put("/{workspaceId}/conversation-tasks/{taskId}/notes/{noteId}/read", h.markDiscoveryMentionRead)
	router.Get("/{workspaceId}/discovery/assignment-options", h.discoveryAssignmentOptions)
	router.Post("/{workspaceId}/discovery/tasks/{taskId}/verify-response", h.verifyDiscoveryResponse)
	router.Get("/{workspaceId}/analysis-runs/{runId}/discovery/response-metrics", h.discoveryResponseMetrics)
	router.Get("/sales-inbox", h.listSalesInboxWorkspaces)
	router.Get("/{workspaceId}/assigned-tasks", h.listAssignedSalesTasks)

	router.Get("/", h.readWorkspaces)
	router.Post("/", h.createWorkspace)
	router.Get("/{workspaceId}", h.readWorkspaces)
	router.Get("/{workspaceId}/brands", h.listBrands)
	router.Post("/{workspaceId}/brands", h.createBrand)
	router.Get("/{workspaceId}/competitors", h.listCompetitors)
	router.Post("/{workspaceId}/competitors", h.createCompetitor)
	router.Post("/{workspaceId}/competitors/{competitorId}/products", h.createCompetitorProduct)
	router.Delete("/{workspaceId}/competitors/{competitorId}/products/{competitorProductId}", h.archiveCompetitorProduct)
	router.Get("/{workspaceId}/products/{productId}/comparison", h.getProductComparison)
	router.Post("/{workspaceId}/benchmark-listings", h.createBenchmarkListing)
	router.Put("/{workspaceId}/products/{productId}/comparison", h.saveProductComparison)
	router.Get("/{workspaceId}/products", h.listProducts)
	router.Post("/{workspaceId}/products", h.createProduct)
	router.Patch("/{workspaceId}/products/{productId}", h.updateProduct)
	router.Delete("/{workspaceId}/products/{productId}", h.archiveProduct)
	router.Get("/{workspaceId}/products/{productId}/variants", h.listVariants)
	router.Post("/{workspaceId}/products/{productId}/variants", h.createVariant)
	router.Patch("/{workspaceId}/products/{productId}/variants/{variantId}", h.updateVariant)
	router.Get("/{workspaceId}/products/{productId}/variants/compare", h.compareVariantPackaging)
	router.Get("/{workspaceId}/products/{productId}/listings", h.listListings)
	router.Post("/{workspaceId}/products/{productId}/listings", h.createListing)
	router.Patch("/{workspaceId}/products/{productId}/listings/{listingId}", h.updateListing)
	router.Delete("/{workspaceId}/products/{productId}/listings/{listingId}", h.archiveListing)
	router.Get("/{workspaceId}/monitoring-rules", h.listMonitoringRules)
	router.Post("/{workspaceId}/monitoring-rules", h.createMonitoringRule)
	router.Patch("/{workspaceId}/monitoring-rules/{ruleId}", h.updateMonitoringRule)
	router.Delete("/{workspaceId}/monitoring-rules/{ruleId}", h.archiveMonitoringRule)
	router.Put("/{workspaceId}/monitoring-rules/{ruleId}/competitor-targets", h.updateMonitoringCompetitorTargets)
	router.Get("/{workspaceId}/catalog-usage", h.listCatalogUsage)
	router.Get("/{workspaceId}/stores", h.listStores)
	router.Get("/{workspaceId}/source-connections", h.listSourceConnections)
	router.Get("/{workspaceId}/source-connections/{profile}/order-evidence", h.marketplaceOrderEvidence)
	router.Get("/{workspaceId}/source-connections/{profile}/reviews", h.previewSourceReviews)
	router.Put("/{workspaceId}/social-csv-source", h.setSocialCSVPermission)
	router.Get("/{workspaceId}/social-references", h.socialReferenceLinks)
	router.Post("/{workspaceId}/social-references", h.socialReferenceLinks)
	router.Delete("/{workspaceId}/social-references/{referenceId}", h.socialReferenceLinks)
	router.Post("/{workspaceId}/social-imports", h.prepareSocialCSV)
	router.Post("/{workspaceId}/social-imports/{importId}/confirm", h.confirmSocialCSV)
	router.Put("/{workspaceId}/source-connections/{profile}", h.enableSourceConnection)
	router.Delete("/{workspaceId}/source-connections/{profile}", h.disableSourceConnection)
	router.Post("/{workspaceId}/source-connections/{profile}/sync", h.queueSourceConnection)
	router.Put("/{workspaceId}/stores/{storeId}/sales-csv-source", h.saveSalesCSVSource)
	router.Get("/{workspaceId}/stores/{storeId}/sales-csv-source", h.getSalesCSVSource)
	router.Get("/{workspaceId}/imports", h.listSalesImports)
	router.Post("/{workspaceId}/imports", h.prepareSalesImport)
	router.Get("/{workspaceId}/imports/{importId}", h.getSalesImport)
	router.Post("/{workspaceId}/imports/{importId}/confirm", h.confirmSalesImport)
	router.Get("/{workspaceId}/imports/{importId}/confirm", h.getSalesConfirmation)
	router.Get("/{workspaceId}/imports/{importId}/sku-mapping", h.salesSKUCorrections)
	router.Put("/{workspaceId}/imports/{importId}/sku-mapping", h.salesSKUCorrections)
	router.Get("/{workspaceId}/sales-dataset/revisions/{revision}", h.getSalesDatasetSnapshot)
	router.Post("/{workspaceId}/imports/{importId}/validation", h.queueSalesValidation)
	router.Get("/{workspaceId}/imports/{importId}/validation", h.getSalesValidation)
	router.Get("/{workspaceId}/imports/{importId}/validation/issues.csv", h.downloadSalesValidationIssues)
	router.Post("/{workspaceId}/stores", h.createStore)
	router.Patch("/{workspaceId}/stores/{storeId}", h.updateStore)
	router.Delete("/{workspaceId}/stores/{storeId}", h.archiveStore)
	router.Post("/{workspaceId}/invitations", h.issueInvitation)
	router.Get("/{workspaceId}/invitations", h.listInvitations)
	router.Delete("/{workspaceId}/invitations/{invitationId}", h.revokeInvitation)
	router.Post("/invitations/accept", h.acceptInvitation)
	router.Get("/{workspaceId}/members", h.listMembers)
	router.Patch("/{workspaceId}/members/{userId}", h.changeMemberRole)
	router.Delete("/{workspaceId}/members/{userId}", h.revokeMember)
	router.Get("/{workspaceId}/members/store-grants", h.listSalesAdminStoreGrants)
	router.Put("/{workspaceId}/members/{userId}/store-grants/{storeId}", h.setSalesAdminStore)
	router.Delete("/{workspaceId}/members/{userId}/store-grants/{storeId}", h.setSalesAdminStore)
	router.Get("/{workspaceId}/assigned-tasks/{taskId}", h.readAssignedSalesTask)
	router.Post("/{workspaceId}/assigned-tasks/{taskId}/first-response", h.recordDiscoveryResponse)
	return router
}

func (h *Handler) readWorkspaces(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	user, err := h.sessionUser(r)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusUnauthorized, "AUTH_REQUIRED")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}

	ctx := r.Context()
	tx, err := h.pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_reader"); err != nil {
		fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
		return
	}
	if err := setWorkspaceActor(ctx, tx, user.ID); err != nil {
		fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
		return
	}

	q := h.queries.WithTx(tx)
	var response any
	if rawID := chi.URLParam(r, "workspaceId"); rawID != "" {
		var id pgtype.UUID
		if err := id.Scan(rawID); err != nil || !id.Valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		row, err := q.GetMemberWorkspace(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
			return
		}
		response = workspace(row)
	} else {
		rows, err := q.ListMemberWorkspaces(ctx)
		if err != nil {
			fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
			return
		}
		items := make([]workspace, 0, len(rows))
		for _, row := range rows {
			items = append(items, workspace(row))
		}
		response = items
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(response)
}

func setWorkspaceActor(ctx context.Context, tx pgx.Tx, userID pgtype.UUID) error {
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.user_id', $1, true)", userID.String())
	return err
}

var errWorkspaceConflict = errors.New("workspace id conflicts with a prior request")

func (h *Handler) createWorkspace(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	user, err := h.sessionUser(r)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusUnauthorized, "AUTH_REQUIRED")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE")
		return
	}
	if r.Header.Get("Origin") != h.origin {
		fail(w, http.StatusForbidden, "ACCESS_DENIED")
		return
	}

	var body struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	if !decodeWorkspaceRequest(w, r, &body) {
		return
	}
	name := strings.TrimSpace(body.Name)
	var id pgtype.UUID
	if id.Scan(body.ID) != nil || !id.Valid || id.Bytes == [16]byte{} ||
		name == "" || utf8.RuneCountInString(name) > 100 || strings.ContainsRune(name, 0) {
		fail(w, http.StatusBadRequest, "INVALID_INPUT")
		return
	}

	created, replay, err := h.insertWorkspace(r.Context(), user.ID, id, name)
	if errors.Is(err, errWorkspaceConflict) {
		fail(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT")
		return
	}
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "WORKSPACES_UNAVAILABLE")
		return
	}
	status := http.StatusCreated
	if replay {
		status = http.StatusOK
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Location", "/api/workspaces/"+created.ID.String())
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(created)
}

func (h *Handler) insertWorkspace(ctx context.Context, userID, id pgtype.UUID, name string) (workspace, bool, error) {
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return workspace{}, false, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_creator"); err != nil {
		return workspace{}, false, err
	}
	if err := setWorkspaceActor(ctx, tx, userID); err != nil {
		return workspace{}, false, err
	}
	q := h.queries.WithTx(tx)
	row, err := q.InsertOwnedWorkspace(ctx, platformdb.InsertOwnedWorkspaceParams{
		ID: id, Name: name, CreatedBy: userID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_reader"); err != nil {
			return workspace{}, false, err
		}
		existing, err := q.GetMemberWorkspace(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return workspace{}, false, errWorkspaceConflict
		}
		if err != nil {
			return workspace{}, false, err
		}
		if existing.Name != name || existing.Role != "owner" || existing.DatasetMode != "actual" {
			return workspace{}, false, errWorkspaceConflict
		}
		return workspace(existing), true, nil
	}
	if err != nil {
		return workspace{}, false, err
	}
	if err := q.InsertInitialOwner(ctx, platformdb.InsertInitialOwnerParams{WorkspaceID: id, UserID: userID}); err != nil {
		return workspace{}, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return workspace{}, false, err
	}
	return workspace{ID: row.ID, Name: row.Name, Timezone: row.Timezone, DatasetMode: row.DatasetMode, Role: "owner"}, false, nil
}
