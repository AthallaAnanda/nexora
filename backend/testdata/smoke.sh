#!/usr/bin/env bash
set -euo pipefail

binary=${1:?Provide the path to the nexora binary}
export HTTP_ADDR=127.0.0.1:18080
temporary_dir=$(mktemp -d)
"$binary" api > "$temporary_dir/api.log" 2>&1 &
api_pid=$!
"$binary" worker > "$temporary_dir/worker.log" 2>&1 &
worker_pid=$!

cleanup() {
  local status=$?
  if (( status != 0 )); then
    cat "$temporary_dir/api.log" "$temporary_dir/worker.log" >&2
  fi
  kill "$api_pid" "$worker_pid" 2>/dev/null || true
  wait "$api_pid" "$worker_pid" 2>/dev/null || true
  rm -f "$temporary_dir/api.log" "$temporary_dir/worker.log"
  rmdir "$temporary_dir"
}
trap cleanup EXIT

test "$(curl -fsS --retry 5 --retry-connrefused "http://$HTTP_ADDR/healthz")" = '{"status":"ok"}'
test "$(curl -fsS "http://$HTTP_ADDR/readyz")" = '{"status":"ok"}'
job_id=$("$binary" probe)
[[ "$job_id" =~ ^[0-9]+$ ]]

wait_for_completion() {
  local expected_attempt=$1
  local attempt state
  for attempt in {1..15}; do
    state=$(psql "$DATABASE_URL" -XAtc "SELECT state::text || ':' || attempt FROM river_job WHERE id = $job_id")
    if [[ "$state" == "completed:$expected_attempt" ]]; then
      return 0
    fi
    sleep 1
  done
  printf 'River probe %s did not finish attempt %s\n' "$job_id" "$expected_attempt" >&2
  return 1
}

wait_for_completion 1
# Simulate redelivery of the same job after its application write was committed.
psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -c "UPDATE river_job SET state = 'available', finalized_at = NULL, scheduled_at = now() WHERE id = $job_id"
wait_for_completion 2

queued=$(psql "$DATABASE_URL" -XAtc "SELECT count(*) FROM system_audit_events WHERE event_type = 'platform_probe_queued' AND job_id = $job_id")
completed=$(psql "$DATABASE_URL" -XAtc "SELECT count(*) FROM system_audit_events WHERE event_type = 'platform_probe' AND job_id = $job_id")
test "$queued" = 1
test "$completed" = 1
printf 'River probe %s completed twice with one persisted completion event\n' "$job_id"
