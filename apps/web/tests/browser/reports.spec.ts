import { expect, test } from '@playwright/test';

test('reopens a filtered snapshot view and downloads its queued CSV', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Report test', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'business', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-06', through_date: '2026-01-12', model_version: 'fixture' };
  const otherRun = { ...run, id: '00000000-0000-4000-8000-000000000003', from_date: '2026-01-13', through_date: '2026-01-19' };
  const product = { id: '00000000-0000-4000-8000-000000000004', name: 'Serum A' };
  const store = { id: '00000000-0000-4000-8000-000000000005', name: 'Toko A', platform: 'shopee' };
  const otherStore = { id: '00000000-0000-4000-8000-000000000006', name: 'Toko B', platform: 'tiktok_shop' };
  const tableRows = [
    { ...store, units: 62, average_rating: 4.1, reviews: 10, rated_reviews: 9, positive: 7, neutral: 1, negative: 1 },
    { ...otherStore, units: 45, average_rating: null, reviews: 0, rated_reviews: 0, positive: 0, neutral: 0, negative: 0 },
  ];
  const root = `/api/workspaces/${workspace.id}`;
  let saved: Record<string, unknown> | undefined;
  let queued: string | undefined;
  let polls = 0;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Rina' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === root) return route.fulfill({ json: workspace });
    if (url.pathname === root + '/analysis-runs') {
      return route.fulfill({ json: { runs: [otherRun, run], active: { business: run.id } } });
    }
    if (url.pathname.endsWith('/reports/export-permissions')) return route.fulfill({ json: { allowed: true, editors: [] } });
    if (url.pathname.endsWith('/reports/store-comparison')) {
      const matched = url.searchParams.get('store_id');
      return route.fulfill({ json: { run: url.searchParams.get('run_id') === run.id ? run : otherRun,
        products: [product], stores: [store, otherStore], rows: matched ? tableRows.filter(({ id }) => id === matched) : tableRows } });
    }
    if (url.pathname.endsWith('/reports/views')) {
      if (method === 'POST') {
        const body = route.request().postDataJSON();
        expect(body).toEqual({ id: expect.any(String), name: 'Serum di Toko A', run_id: run.id, product_id: product.id, store_id: store.id });
        saved = { ...body, accessible: true, scope: 'business' };
        return route.fulfill({ json: { id: body.id } });
      }
      return route.fulfill({ json: saved ? [saved] : [] });
    }
    if (url.pathname.endsWith('/exports')) {
      const body = route.request().postDataJSON();
      expect(body).toEqual({ id: expect.any(String), run_id: run.id, product_id: product.id, store_id: store.id });
      queued = body.id;
      return route.fulfill({ status: 202, json: { id: queued, job_id: 123 } });
    }
    if (queued && url.pathname.endsWith(`/exports/${queued}`)) {
      return route.fulfill({ json: { id: queued, status: ++polls > 1 ? 'completed' : 'queued',
        run_id: run.id, product_id: product.id, store_id: store.id } });
    }
    if (queued && url.pathname.endsWith(`/exports/${queued}/csv`)) {
      return route.fulfill({ contentType: 'text/csv', body: 'store,units_sold_csv\nToko A,62\n' });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(`/reports?workspace=${workspace.id}`);
  await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible();
  await page.getByLabel('Produk laporan').selectOption(product.id);
  await expect(page).toHaveURL(new RegExp(`report_product=${product.id}`));
  await expect(page.getByLabel('Produk laporan')).toHaveValue(product.id);
  await page.getByLabel('Toko laporan').selectOption(store.id);
  await expect(page.getByRole('rowheader', { name: 'Toko A' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Toko B' })).toHaveCount(0);
  await page.getByLabel('Nama tampilan').fill('Serum di Toko A');
  await page.getByRole('button', { name: 'Simpan tampilan' }).click();
  await expect(page.getByRole('button', { name: 'Serum di Toko A', exact: true })).toBeVisible();
  await page.getByLabel('Analysis run').selectOption(otherRun.id);
  await expect(page.getByRole('rowheader', { name: 'Toko B' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Serum di Toko A', exact: true }).click();
  await expect(page.getByLabel('Analysis run')).toHaveValue(run.id);
  await expect(page.getByLabel('Produk laporan')).toHaveValue(product.id);
  await expect(page.getByLabel('Toko laporan')).toHaveValue(store.id);
  await page.getByRole('button', { name: 'Buat ekspor CSV' }).click();
  await expect(page.getByText('CSV sedang disiapkan…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unduh CSV' })).toBeVisible();
  await page.reload();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Unduh CSV' }).click();
  expect((await download).suggestedFilename()).toBe('nexora-store-comparison.csv');
});

test('opens review and quota reminders and persists their read status', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000021', name: 'Reminders test', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const decisionId = '00000000-0000-4000-8000-000000000022';
  const reviewId = '00000000-0000-4000-8000-000000000023';
  const quotaId = '00000000-0000-4000-8000-000000000024';
  const date = '2026-01-22T02:00:00Z';
  let marked: string | null = null;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Rina' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/monitor-notifications')) return route.fulfill({ json: { items: [], next: null } });
    if (url.pathname.endsWith('/reminders')) {
      return route.fulfill({ json: { next: null, items: [
        { id: reviewId, kind: 'decision_review', subject_id: decisionId, read_at: marked, due_at: date, created_at: date,
          details: { title: 'Tinjau kemasan', review_on: '2026-01-22' } },
        { id: quotaId, kind: 'analysis_quota', subject_id: workspace.id, read_at: null, due_at: date, created_at: date,
          details: { capacity: 10, used: 7, reserved: 1, exhausted: false, month: '2026-01-01' } },
      ] } });
    }
    if (url.pathname.endsWith(`/reminders/${reviewId}/read`)) {
      expect(route.request().method()).toBe('PUT');
      marked = date;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(`/reports?workspace=${workspace.id}&tab=notifications`);
  await expect(page.getByRole('heading', { name: 'Pengingat', exact: true })).toBeVisible();
  await expect(page.getByText('Tinjau kemasan · Review Date 2026-01-22')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buka keputusan' }))
    .toHaveAttribute('href', `/insights?workspace=${workspace.id}&tab=decisions&decision=${decisionId}`);
  await expect(page.getByRole('link', { name: 'Lihat kuota' })).toHaveAttribute('href', `/insights?workspace=${workspace.id}`);
  await page.getByRole('button', { name: /Tandai dibaca · Evaluasi keputusan/ }).click();
  await expect(page.getByText('Evaluasi keputusan jatuh tempo', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Tandai dibaca · Evaluasi keputusan/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tandai dibaca · Kuota analisis hampir habis/ })).toBeVisible();
});
