ALTER TABLE analysis_commerce_evidence
    ADD COLUMN case_items jsonb
        CHECK (case_items IS NULL OR (stream='returns' AND jsonb_typeof(case_items)='array'));
