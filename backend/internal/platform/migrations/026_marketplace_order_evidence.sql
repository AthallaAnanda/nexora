CREATE INDEX source_returns_by_order ON source_records (
    workspace_id, profile, generation, (coalesce(payload->>'order_sn', payload->>'order_id'))
) WHERE stream = 'returns';
