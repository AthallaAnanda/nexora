-- Local-only fixture. Pass the exact development issuer and the email of a user who has signed in.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL TIME ZONE 'Asia/Jakarta';

SELECT id AS owner_id FROM identity_users
WHERE issuer = :'issuer' AND email = :'email'
\gset

SELECT pg_advisory_xact_lock(hashtextextended(:'owner_id' || ':nexora-demo-fixture', 0));
SELECT EXISTS (
    SELECT 1 FROM workspaces
    WHERE name = 'Nexora Demo' AND dataset_mode = 'simulated' AND created_by = :'owner_id'
) AS seeded
\gset

\if :seeded
SELECT id AS demo_id FROM workspaces
WHERE name = 'Nexora Demo' AND dataset_mode = 'simulated' AND created_by = :'owner_id'
ORDER BY id LIMIT 1
\gset
\else
INSERT INTO workspaces (name, dataset_mode, created_by)
VALUES ('Nexora Demo', 'simulated', :'owner_id') RETURNING id AS demo_id
\gset

INSERT INTO workspace_memberships (workspace_id, user_id, role)
VALUES (:'demo_id', :'owner_id', 'owner');

INSERT INTO catalog_brands (workspace_id, id, name)
VALUES (:'demo_id', gen_random_uuid(), 'Teras') RETURNING id AS brand_id
\gset
INSERT INTO catalog_products (workspace_id, brand_id, id, name, category)
VALUES (:'demo_id', :'brand_id', gen_random_uuid(), 'Botol Minum Teras', 'Perlengkapan rumah')
RETURNING id AS product_id
\gset
INSERT INTO catalog_variants (workspace_id, product_id, id, name)
VALUES (:'demo_id', :'product_id', gen_random_uuid(), '500 mL') RETURNING id AS variant_id
\gset
INSERT INTO store_connections (workspace_id, id, name, platform)
VALUES (:'demo_id', gen_random_uuid(), 'Teras Official', 'shopee') RETURNING id AS store_id
\gset
INSERT INTO catalog_listings (workspace_id, id, product_id, store_id, variant_id, sku, external_listing_id)
VALUES (:'demo_id', gen_random_uuid(), :'product_id', :'store_id', :'variant_id', 'TERAS-500', 'demo-listing-1')
RETURNING id AS listing_id, revision AS listing_revision
\gset

INSERT INTO sales_csv_sources (workspace_id, store_id, authorized_by, active)
VALUES (:'demo_id', :'store_id', :'owner_id', true);
INSERT INTO sales_imports
    (workspace_id, store_id, source_revision, platform, timezone, from_date, through_date, sha256, byte_size, status, created_by)
VALUES (:'demo_id', :'store_id', 1, 'shopee', 'Asia/Jakarta', current_date - 7, current_date - 1, repeat('1', 64), 100, 'confirmed', :'owner_id')
RETURNING id AS sale_import_id
\gset
WITH dataset AS (
    INSERT INTO sales_dataset_revisions
        (workspace_id, store_id, source_revision, import_id, dataset_mode, confirmed_by, added_rows, updated_rows, duplicate_rows, rejected_rows, unmapped_rows)
    VALUES (:'demo_id', :'store_id', 1, :'sale_import_id', 'simulated', :'owner_id', 3, 0, 0, 0, 0)
    RETURNING revision
)
INSERT INTO sales_row_revisions
    (workspace_id, store_id, source_revision, source_row_id, dataset_revision, source_line, business_date, sku, units_sold, listing_id, listing_revision)
SELECT :'demo_id', :'store_id', 1, 'sample-sale-' || sample.day, dataset.revision, sample.day + 1,
       current_date - sample.day, 'TERAS-500', sample.units, :'listing_id', :'listing_revision'
FROM dataset CROSS JOIN (VALUES (2, 12), (4, 9), (6, 5)) AS sample(day, units);

INSERT INTO source_connections (workspace_id, profile, platform, binding, authorized_by)
VALUES (:'demo_id', 'demo-reviews', 'shopee', 'demo-fixture', :'owner_id');
INSERT INTO source_records (workspace_id, profile, generation, stream, source_id, source_updated_at, payload)
SELECT :'demo_id', 'demo-reviews', 1, 'reviews', 'sample-review-' || n, now(),
    jsonb_build_object('hidden', false, 'published_at', (current_date - n) + time '12:00' AT TIME ZONE 'Asia/Jakarta',
                       'source_listing_id', 'demo-listing-1', 'rating', sample.rating, 'text', sample.body)
FROM (VALUES (1, 5, 'Ringan dan mudah dicuci.'), (3, 4, 'Harga promo pas dengan kualitasnya.'), (5, 3, 'Mau varian ukuran lebih besar.')) AS sample(n, rating, body);

INSERT INTO monitoring_rules (workspace_id, id, brand_id, product_id, kind, platform, term)
VALUES (:'demo_id', gen_random_uuid(), :'brand_id', :'product_id', 'keyword', 'x', 'teras');
INSERT INTO social_csv_sources (workspace_id, platform, account, active, authorized_by)
VALUES (:'demo_id', 'x', 'teras-demo', true, :'owner_id');
INSERT INTO social_csv_imports (workspace_id, platform, account, generation, digest, report, mode, confirmed_at)
VALUES (:'demo_id', 'x', 'teras-demo', 1, 'demo-fixture', '{}', 'simulated', now()) RETURNING id AS social_import_id
\gset
INSERT INTO social_csv_records (workspace_id, platform, account, generation, source_id, import_id, record)
SELECT :'demo_id', 'x', 'teras-demo', 1, 'sample-mention-' || n, :'social_import_id',
    jsonb_build_object('published_at', (current_date - n) + time '11:00' AT TIME ZONE 'Asia/Jakarta',
                       'content_type', 'post', 'text', sample.body)
FROM (VALUES (2, 'Botol Teras ukuran 500 mL enak dibawa.'), (4, 'Mau varian mini dari Teras untuk traveling.'), (7, 'Ada promo botol Teras minggu ini?')) AS sample(n, body);
\endif

\echo Demo workspace :demo_id
COMMIT;
