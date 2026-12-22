ALTER TABLE workspace_monitor_checks
    ADD COLUMN generated_run_id uuid,
    ADD COLUMN generated_job_id bigint,
    ADD CONSTRAINT monitor_generated_job_pair CHECK ((generated_run_id IS NULL)=(generated_job_id IS NULL)),
    DROP CONSTRAINT workspace_monitor_checks_reason_check,
    ADD CONSTRAINT workspace_monitor_checks_reason_check
        CHECK (reason IN ('snapshot_missing','snapshot_unavailable','source_delayed','sample_missing','condition_met','data_valid',
            'permission_changed','cancelled','quota_exceeded','snapshot_range_too_large'));
CREATE UNIQUE INDEX workspace_monitor_generated_runs ON workspace_monitor_checks (workspace_id,generated_run_id)
    WHERE generated_run_id IS NOT NULL;
GRANT UPDATE (generated_run_id,generated_job_id) ON workspace_monitor_checks TO nexora_analysis;
