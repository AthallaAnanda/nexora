import { expect, test } from '@playwright/test';

test('compares size, usage and composition questions with listing evidence', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Listing checks', timezone: 'Asia/Jakarta', dataset_mode: 'actual', role: 'editor' };
  const product = '00000000-0000-4000-8000-000000000003';
  const run = {
    id: '00000000-0000-4000-8000-000000000002', scope: 'business', status: 'completed',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode, from_date: '2026-01-01', through_date: '2026-01-31',
  };
  const observed = '2026-01-10T08:00:00Z';
  const samples = [
    { reference: '101', body: 'Isinya berapa ml?', published_at: observed },
    { reference: '102', body: 'Ukuran berapa?', published_at: observed },
  ];
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', email: 'editor@example.test', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { business: run.id } } });
    if (url.pathname.endsWith(`/analysis-runs/${run.id}`)) {
      return route.fulfill({ json: { ...run, result: { products: [{ id: product, name: 'Parfum Mini' }], voice: { version: 'id-phrase-rules-v1', themes: [], samples: [] } } } });
    }
    if (url.pathname.endsWith('/listing-checks')) {
      expect(url.searchParams.get('product')).toBe(product);
      return route.fulfill({ json: { next: null, records: [{
        id: '1', store_id: 'store-a', store_name: 'Toko A', product_id: product, product_name: 'Parfum Mini',
        platform: 'shopee', listing_reference: '12', topic: 'size', question_count: 2, recommendation: 'test_title', size_label: '10 ml',
        content_profile: 'catalog-a', content_revision: 1, observed_at: observed,
        title: 'Parfum Mini EdP', description: 'Isi botol 10 ml.', attributes: [{ name: 'Volume', value: '10 ml' }], samples,
      }, {
        id: '2', store_id: 'store-b', store_name: 'Toko B', product_id: product, product_name: 'Parfum Mini',
        platform: 'shopee', listing_reference: '13', topic: 'size', question_count: 2, recommendation: 'manual_review',
        observed_at: null, title: null, description: null, attributes: null,
        samples: [
          { reference: '201', body: 'Kemasan ukuran berapa?', published_at: observed },
          { reference: '202', body: 'Ini berapa ml, Kak?', published_at: observed },
        ],
      }, {
        id: '3', store_id: 'store-a', store_name: 'Toko A', product_id: product, product_name: 'Parfum Mini',
        platform: 'tiktok_shop', listing_reference: '12', topic: 'usage', question_count: 2, recommendation: 'attribute_in_description',
        content_profile: 'catalog-a', content_revision: 1, observed_at: observed, title: 'Parfum Mini EdP',
        description: 'Semprot pada pakaian.', attributes: [{ name: 'Cara Pakai', value: 'Semprot pada pakaian' }],
        samples: [{ reference: '301', body: 'Gimana cara pakainya?', published_at: observed }],
      }, {
        id: '4', store_id: 'store-a', store_name: 'Toko A', product_id: product, product_name: 'Parfum Mini',
        platform: 'tokopedia', listing_reference: '12', topic: 'composition', question_count: 2, recommendation: 'review_description',
        content_profile: 'catalog-a', content_revision: 1, observed_at: observed,
        title: 'Parfum Mini EdP', description: 'Aroma floral.', attributes: [{ name: 'Komposisi', value: 'Minyak mawar' }],
        samples: [{ reference: '401', body: 'Komposisinya apa?', published_at: observed }],
      }] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/voice?workspace=${workspace.id}&mode=business&product=${product}#listing-checks`);
  const checks = page.getByRole('region', { name: 'Pemeriksaan informasi listing' });
  await expect(checks.getByText('Uji pencantuman ukuran 10 ml pada judul.', { exact: true })).toBeVisible();
  await expect(checks.getByText('Snapshot listing belum tersedia. Periksa listing secara manual.', { exact: true })).toBeVisible();
  await expect(checks.getByText('Deskripsi memuat teks cara pakai dari atribut listing.', { exact: true })).toBeVisible();
  await expect(checks.getByText('Periksa apakah deskripsi sudah menjelaskan komposisi dari atribut listing.', { exact: true })).toBeVisible();
  await expect(checks.getByText('TikTok Shop · Listing 12', { exact: false })).toBeVisible();
  await expect(checks.getByText('Tokopedia · Listing 12', { exact: false })).toBeVisible();
  await checks.getByText('Lihat bukti ukuran · Listing 12', { exact: true }).click();
  await expect(checks.getByRole('definition').filter({ hasText: 'Parfum Mini EdP' })).toBeVisible();
  await expect(checks.getByText('Isi botol 10 ml.', { exact: true })).toBeVisible();
  await expect(checks.getByText('Isinya berapa ml?', { exact: true })).toBeVisible();
  await checks.getByText('Lihat bukti komposisi · Listing 12', { exact: true }).click();
  await expect(checks.getByText('Minyak mawar', { exact: true })).toBeVisible();
  await expect(checks.getByText('Komposisinya apa?', { exact: true })).toBeVisible();
});
