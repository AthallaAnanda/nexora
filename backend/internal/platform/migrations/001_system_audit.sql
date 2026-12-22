CREATE TABLE system_audit_events (
    event_type text NOT NULL,
    job_id bigint NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_type, job_id)
);
