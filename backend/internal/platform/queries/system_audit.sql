-- name: RecordSystemJobEvent :exec
INSERT INTO system_audit_events (event_type, job_id)
VALUES ($1, $2)
ON CONFLICT (event_type, job_id) DO NOTHING;
