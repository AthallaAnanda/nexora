import { expect, test } from '@playwright/test';

test('opens baseline evidence, records execution, and reopens a comparable evaluation', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Decision test', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14', model_version: 'fixture' };
  const insight = '00000000-0000-4000-8000-000000000003';
  const product = { product_id: '00000000-0000-4000-8000-000000000004', name: 'Parfum Mini', category: 'Parfum', revision: 1 };
  const listing = { id: '00000000-0000-4000-8000-000000000005', sku: 'MINI-A', store: 'Toko A', revision: 2 };
  const proof = { kind: 'mention', product: product.product_id, platform: 'x', aspect: 'demand-mini' };
  const metric = { label: 'Permintaan eksplisit ukuran mini', numerator: 1, denominator: 2, evidence: proof, sample_evidence: { ...proof, aspect: undefined } };
  const source = { kind: 'insight', id: insight, run, product, version: 'fixture-insight-v1',
    observation: 'Permintaan ukuran terlihat pada sampel.', suggestion: 'Uji judul listing', metrics: [metric] };
  const report = { ...source, status: 'ready', competitor: null, store: null, suggested_test: source.suggestion,
    configuration: { template: 'variant-opportunities', product: product.product_id } };
  const effective = '2026-01-22T03:30:00.000Z';
  const followUp = { ...run, id: '00000000-0000-4000-8000-000000000006', from_date: '2026-01-23', through_date: '2026-01-29' };
  const changedScope = { ...followUp, id: '00000000-0000-4000-8000-000000000007', scope: 'combined' };
  const followUpMetric = { ...metric, numerator: 0, evidence: null };
  let evaluation: { status: string; run: typeof followUp; metric: typeof followUpMetric; created_at: string } | null = null;
  let decision: {
    id: string; title: string; status: string; revision: number; execution: unknown; history: Array<Record<string, unknown>>;
  } | undefined;
  const root = `/api/workspaces/${workspace.id}`;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Rina' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === root) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith(`/saved-insights/${insight}`)) return route.fulfill({ json: { id: insight, report } });
    if (url.pathname.endsWith('/decisions/source')) {
      expect(url.searchParams.get('source_id')).toBe(insight);
      return route.fulfill({ json: source });
    }
    if (url.pathname.endsWith('/decisions/assignees')) return route.fulfill({ json: [{ id: 'owner', name: 'Rina' }] });
    if (url.pathname.endsWith('/evidence')) {
      expect(url.searchParams.get('aspect')).toBe('demand-mini');
      expect(url.searchParams.get('product')).toBe(product.product_id);
      return route.fulfill({ json: { run, total: 1, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'mention', platform: 'x', reference: 'question', happened_on: '2026-01-10', source_revision: 1, body: 'Butuh mini untuk coba.',
      }] } });
    }
    const current = () => ({ ...decision, assignee_id: 'owner', assignee_name: 'Rina', assignee_active: true,
      review_on: '2026-01-27', source_kind: 'insight', source_id: insight, listings: [listing], baseline: { ...source, metric } });
    if (decision && url.pathname.endsWith(`/decisions/${decision.id}/evaluations`)) {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        expect(body).toMatchObject({ id: expect.any(String), revision: 3 });
        if (body.run_id === changedScope.id) return route.fulfill({ json: { status: 'blocked', issues: ['scope'] } });
        expect(body.run_id).toBe(followUp.id);
        evaluation = { status: 'ready', run: followUp, metric: followUpMetric, created_at: '2026-01-30T01:00:00Z' };
        return route.fulfill({ json: { status: 'ready', metric: followUpMetric } });
      }
      return route.fulfill({ json: { runs: [followUp, changedScope], latest: evaluation } });
    }
    if (url.pathname.endsWith('/decisions')) {
      const proposed = route.request().postDataJSON();
      expect(proposed).toEqual({ id: expect.any(String), source_kind: 'insight', source_id: insight, metric_index: 0,
        title: 'Uji judul listing', assignee_id: 'owner', review_on: '2026-01-27' });
      decision = { id: proposed.id, title: proposed.title, status: 'proposed', revision: 1, execution: null,
        history: [{ revision: 1, action: 'propose', actor: 'Rina', details: {} }] };
      return route.fulfill({ json: current() });
    }
    if (decision && url.pathname.endsWith(`/decisions/${decision.id}`)) {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON();
        if (body.action === 'approve') {
          expect(body).toEqual({ action: 'approve', revision: 1 });
          decision.status = 'planned';
        } else {
          expect(body).toEqual({ action: 'implement', revision: 2, listing_id: listing.id, effective_at: effective, reference: 'publikasi-1' });
          decision.status = 'implemented';
          decision.execution = { listing, reference: 'publikasi-1', effective_at: effective, first_full_date: '2026-01-23' };
        }
        decision.revision++;
        decision.history.unshift({ revision: decision.revision, action: body.action, actor: 'Rina', details: {} });
      }
      return route.fulfill({ json: current() });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/insights?workspace=${workspace.id}&tab=results&result=${insight}`);
  await page.getByRole('link', { name: 'Buat usulan keputusan' }).click();
  await page.getByLabel('Review Date').fill('2026-01-27');
  await page.getByRole('button', { name: 'Simpan usulan' }).click();
  await expect(page.getByRole('heading', { name: 'Uji judul listing' })).toBeVisible();
  await expect(page.getByText('Diusulkan', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bukti baseline' }).click();
  await expect(page.getByRole('dialog').getByText('Butuh mini untuk coba.')).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('button', { name: 'Setujui usulan' }).click();
  await expect(page.getByText('Direncanakan', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Catat pelaksanaan' }).click();
  await page.getByRole('combobox', { name: 'Listing pelaksanaan' }).selectOption(listing.id);
  const local = await page.evaluate((timestamp) => {
    const date = new Date(timestamp);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }, effective);
  await page.getByLabel(/Waktu efektif/).fill(local);
  await page.getByLabel('Rujukan pelaksanaan').fill('publikasi-1');
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Dilaksanakan', { exact: true })).toBeVisible();
  await page.getByLabel('Snapshot tindak lanjut').selectOption(changedScope.id);
  await page.getByRole('button', { name: 'Evaluasi snapshot' }).click();
  await expect(page.getByText('Jenis analisis berbeda dari baseline.')).toBeVisible();
  await page.getByLabel('Snapshot tindak lanjut').selectOption(followUp.id);
  await page.getByRole('button', { name: 'Evaluasi snapshot' }).click();
  await expect(page.getByRole('button', { name: 'Sampel tindak lanjut' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Hari penuh pertama · 2026-01-23')).toBeVisible();
  await expect(page.getByText('Permintaan eksplisit ukuran mini · 1 / 2')).toBeVisible();
  await expect(page.getByText('Pelaksanaan dicatat · Rina · v3')).toBeVisible();
  await expect(page.getByText('0 / 2 (0%)')).toBeVisible();
});
