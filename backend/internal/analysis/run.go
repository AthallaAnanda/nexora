package analysis

import (
	"context"
	_ "embed"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
)

const Queue = "workspace_analysis"

//go:embed capture.sql
var CaptureSQL string

//go:embed capture_public_profiles.sql
var CapturePublicProfilesSQL string

//go:embed aggregate.sql
var aggregateSQL string

//go:embed evidence.sql
var EvidenceSQL string

//go:embed trends.sql
var TrendsSQL string

//go:embed capture_benchmark_catalog.sql
var CaptureBenchmarkCatalogSQL string

//go:embed capture_benchmark_listings.sql
var CaptureBenchmarkListingsSQL string

//go:embed benchmark.sql
var BenchmarkSQL string

//go:embed needs.sql
var NeedsSQL string

//go:embed capture_opportunity_stores.sql
var CaptureOpportunityStoresSQL string

//go:embed capture_opportunity_listings.sql
var CaptureOpportunityListingsSQL string

//go:embed opportunity.sql
var OpportunitySQL string

//go:embed opportunity_priorities.sql
var OpportunityPrioritiesSQL string

type OpportunityCatalogProfile struct {
	Profile string `json:"profile"`
	Binding string `json:"binding"`
	StoreID string `json:"store_id"`
}

type TrendEvidenceFilter struct {
	Rule            string `json:"rule,omitempty"`
	Topic           string `json:"topic,omitempty"`
	ExcludeThread   string `json:"exclude_thread,omitempty"`
	ExcludePlatform string `json:"exclude_platform,omitempty"`
}

type BenchmarkEvidenceFilter struct {
	OwnProduct        bool   `json:"own_product,omitempty"`
	CompetitorProduct string `json:"competitor_product,omitempty"`
}

type ContributionFilter struct {
	Kind      string `json:"kind"`
	Reference string `json:"reference,omitempty"`
	Platform  string `json:"platform,omitempty"`
	Source    string `json:"source,omitempty"`
	Page      int    `json:"page"`
}

//go:embed capture_commerce.sql
var CaptureCommerceSQL string

//go:embed commerce.sql
var CommerceSQL string

//go:embed purchase_cohorts.sql
var PurchaseCohortsSQL string

//go:embed capture_listing_checks.sql
var CaptureListingChecksSQL string

//go:embed listing_checks.sql
var ListingChecksSQL string

type CommerceProfile struct {
	ID                   string `json:"profile"`
	Binding              string `json:"binding"`
	Account              string `json:"account"`
	Stream               string `json:"stream"`
	StoreID              string `json:"store_id,omitempty"`
	OrderProfile         string `json:"order_profile,omitempty"`
	ListingReference     string `json:"listing_reference,omitempty"`
	ListingReviewProfile string `json:"listing_review_profile,omitempty"`
	ListingReviewBinding string `json:"listing_review_binding,omitempty"`
	PartnerProductID     string `json:"partner_product_id,omitempty"`
}

// SocialProfile identifies the configured adapter and binding of a published source.
type SocialProfile struct {
	ID      string   `json:"id"`
	Binding string   `json:"binding"`
	Adapter string   `json:"adapter"`
	Streams []string `json:"streams"`
}

type Args struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	RunID       pgtype.UUID `json:"run_id"`
	Execution   int         `json:"execution,omitempty"`
}

func (Args) Kind() string                 { return "workspace_analysis" }
func (Args) InsertOpts() river.InsertOpts { return river.InsertOpts{Queue: Queue, MaxAttempts: 3} }

type Worker struct {
	river.WorkerDefaults[Args]
	Pool *pgxpool.Pool
}

// Ordinary runs have no monitor check. A generated run may publish only while
// its originating check remains queued and the original Owner is authorized.
const scheduledPublicationAllowed = `NOT EXISTS (
	SELECT 1 FROM workspace_monitor_checks c JOIN workspace_monitors s ON s.workspace_id=c.workspace_id AND s.id=c.monitor_id
	WHERE c.workspace_id=a.workspace_id AND c.generated_run_id=a.id AND (
		c.status<>'queued' OR s.status<>'active' OR s.revision<>c.monitor_revision OR NOT EXISTS (
			SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=s.workspace_id AND m.user_id=s.creator_id
			AND m.role='owner' AND m.revoked_at IS NULL AND NOT m.task_only
		)
	)
)`

func SetScope(ctx context.Context, tx pgx.Tx, workspaceID pgtype.UUID) error {
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_analysis"); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.analysis_workspace_id',$1,true)", workspaceID.String())
	return err
}

func (w *Worker) Work(ctx context.Context, job *river.Job[Args]) error {
	args := job.Args
	execution := max(args.Execution, 1)
	scoped := func(ctx context.Context, action func(pgx.Tx) error) error {
		tx, err := w.Pool.Begin(ctx)
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx)
		if err = SetScope(ctx, tx, args.WorkspaceID); err != nil {
			return err
		}
		if err = action(tx); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	started := false
	err := scoped(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE analysis_runs a SET status='running'
			WHERE workspace_id=$1 AND id=$2 AND execution=$3 AND status IN ('queued','running') AND EXISTS (
			   SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=a.workspace_id AND m.user_id=coalesce(a.execution_actor_id,a.actor_id)
			   AND m.revoked_at IS NULL AND m.role IN ('owner','editor')
			) AND `+scheduledPublicationAllowed, args.WorkspaceID, args.RunID, execution)
		started = tag.RowsAffected() == 1
		if err == nil && !started {
			_, err = tx.Exec(ctx, `UPDATE analysis_runs SET status='cancelled',completed_at=now(),failure_code='actor_access_revoked'
			   WHERE workspace_id=$1 AND id=$2 AND execution=$3 AND status IN ('queued','running')`, args.WorkspaceID, args.RunID, execution)
		}
		return err
	})
	if err != nil || !started {
		return err
	}
	err = scoped(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, aggregateSQL+" AND "+scheduledPublicationAllowed, args.WorkspaceID, args.RunID, execution)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			_, err = tx.Exec(ctx, `UPDATE analysis_runs a SET status=CASE WHEN `+scheduledPublicationAllowed+` THEN 'failed' ELSE 'cancelled' END,
				completed_at=now(),failure_code=CASE WHEN `+scheduledPublicationAllowed+` THEN 'inputs_unavailable' ELSE 'monitor_cancelled' END
				WHERE workspace_id=$1 AND id=$2 AND execution=$3 AND status='running'`, args.WorkspaceID, args.RunID, execution)
		}
		return err
	})
	if err != nil && job.Attempt >= job.MaxAttempts {
		finalizeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		statusErr := scoped(finalizeCtx, func(tx pgx.Tx) error {
			_, err := tx.Exec(finalizeCtx, `UPDATE analysis_runs SET status='failed',completed_at=now(),failure_code='aggregation_failed'
				WHERE workspace_id=$1 AND id=$2 AND execution=$3 AND status='running'`, args.WorkspaceID, args.RunID, execution)
			return err
		})
		if statusErr != nil {
			return fmt.Errorf("analysis failed: %w; recording failure: %v", err, statusErr)
		}
	}
	return err
}
