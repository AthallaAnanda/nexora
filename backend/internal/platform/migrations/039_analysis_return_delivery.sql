ALTER TABLE analysis_commerce_evidence ADD COLUMN return_delivered_at timestamptz
    CHECK (return_delivered_at IS NULL OR (stream='returns' AND platform='shopee'));
