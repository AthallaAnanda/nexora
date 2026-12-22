ALTER TABLE analysis_commerce_evidence
    ADD COLUMN store_id uuid,
    ADD COLUMN store_name text,
    ADD COLUMN order_items jsonb
        CHECK (order_items IS NULL OR (stream='orders' AND jsonb_typeof(order_items)='array'));
