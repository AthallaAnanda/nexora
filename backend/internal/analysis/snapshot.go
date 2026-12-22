package analysis

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/connectors"
)

const MaxSnapshotRecords = 100000

var ErrSnapshotRange = errors.New("snapshot exceeds evidence limit")

type SnapshotProfiles struct {
	Social      []SocialProfile
	Opportunity []OpportunityCatalogProfile
	Commerce    []CommerceProfile
}

func SocialProfiles(configured []connectors.Profile) []SocialProfile {
	profiles := []SocialProfile{}
	for _, profile := range configured {
		if profile.SocialAdapter != "" {
			profiles = append(profiles, SocialProfile{ID: profile.ID, Binding: profile.Binding, Adapter: profile.SocialAdapter, Streams: profile.Streams})
		}
	}
	return profiles
}

// PrepareSnapshot captures inputs inside the caller's run reservation transaction.
func PrepareSnapshot(ctx context.Context, tx pgx.Tx, workspace, run pgtype.UUID, scope string, profiles SnapshotProfiles) error {
	if profiles.Social == nil {
		profiles.Social = []SocialProfile{}
	}
	if profiles.Opportunity == nil {
		profiles.Opportunity = []OpportunityCatalogProfile{}
	}
	if profiles.Commerce == nil {
		profiles.Commerce = []CommerceProfile{}
	}
	captured, err := tx.Exec(ctx, CaptureSQL, workspace, run, profiles.Social)
	if err != nil {
		return err
	}
	if captured.RowsAffected() > MaxSnapshotRecords {
		return ErrSnapshotRange
	}
	if scope != "business" {
		if _, err := tx.Exec(ctx, CapturePublicProfilesSQL, workspace, run, profiles.Social); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, CaptureBenchmarkCatalogSQL, workspace, run); err != nil {
		return err
	}
	if scope != "business" {
		for _, statement := range []struct {
			query string
			args  []any
		}{
			{CaptureBenchmarkListingsSQL, []any{workspace, run}},
			{CaptureOpportunityStoresSQL, []any{workspace, run, profiles.Opportunity}},
			{CaptureOpportunityListingsSQL, []any{workspace, run}},
		} {
			if _, err := tx.Exec(ctx, statement.query, statement.args...); err != nil {
				return err
			}
		}
	}
	var commerceCount int64
	if scope != "market" {
		commerce, err := tx.Exec(ctx, CaptureCommerceSQL, workspace, run, profiles.Commerce)
		if err != nil {
			return err
		}
		commerceCount = commerce.RowsAffected()
		if commerceCount > MaxSnapshotRecords {
			return ErrSnapshotRange
		}
		if _, err := tx.Exec(ctx, CaptureListingChecksSQL, workspace, run, profiles.Commerce); err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx,
		`UPDATE analysis_runs a SET inputs=a.inputs || jsonb_build_object(
					'evidence_count',$3::bigint,
					'commerce_count',$4::bigint,
					'voice_version','id-phrase-rules-v1',
					'intelligence_version','id-needs-v1',
					'opportunity_catalog_version','catalog-review-v1',
					'discovery_store_count',(SELECT count(*) FROM store_connections WHERE workspace_id=a.workspace_id AND status='active'),
					'sales_revision',(SELECT max(revision) FROM sales_dataset_revisions WHERE workspace_id=a.workspace_id AND dataset_mode=a.dataset_mode),
					'monitor_sync',coalesce((SELECT jsonb_object_agg(c.profile,c.synced_at) FROM source_connections c
						WHERE c.workspace_id=a.workspace_id AND c.status='ready' AND c.synced_at IS NOT NULL AND EXISTS (
							SELECT 1 FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id
							AND e.kind='mention' AND e.source_stream IS NOT NULL AND e.source_key=c.profile AND e.source_generation=c.generation)), '{}'),
					'rules',coalesce((SELECT jsonb_object_agg(id,revision) FROM monitoring_rules WHERE workspace_id=a.workspace_id),'{}'),
					'catalog',coalesce((SELECT jsonb_object_agg(id,revision) FROM catalog_products WHERE workspace_id=a.workspace_id),'{}'))
					WHERE workspace_id=$1 AND id=$2`, workspace, run, captured.RowsAffected(), commerceCount)
	return err
}
