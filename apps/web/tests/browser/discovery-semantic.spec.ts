import { expect, test } from '@playwright/test';

test('indexes a run with owner consent and compares hybrid results with the same keyword filters', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  let indexed = false;
  let hybridSearched = false;
  let baselineCompared = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === root) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/discovery/index')) {
      if (route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toEqual({ acknowledge: true, execution: 0 });
        indexed = true;
        return route.fulfill({ status: 202, json: { execution: 1 } });
      }
      return route.fulfill({ json: { configured: true, pgvector: true, compatible: indexed, job: indexed ? {
        model: 'fixture', version: 'discovery-openai-v1', dimensions: 512, status: 'completed', candidates: 3, eligible: 2, processed: 2, execution: 1,
      } : null } });
    }
    if (url.pathname.endsWith('/discovery')) {
      const matching = url.searchParams.get('matching') ?? 'alias';
      const filters = { terms: '', exclude: '', from: '', through: '', platform: '', intent: '', matching, assignment_status: '', include_inactive: false };
      const hasQuery = url.searchParams.has('q') || url.searchParams.has('terms');
      if (hasQuery) Object.assign(filters, {
        terms: 'sunscreen mini', exclude: 'giveaway', from: '2026-01-12', through: '2026-01-14',
      });
      if (matching === 'hybrid') {
        expect(indexed).toBe(true);
        hybridSearched = true;
      }
      if (matching === 'keyword') {
        expect(url.searchParams.get('terms')).toBe('sunscreen mini');
        expect(url.searchParams.get('exclude')).toBe('giveaway');
        expect(url.searchParams.get('from')).toBe('2026-01-12');
        expect(url.searchParams.get('through')).toBe('2026-01-14');
        baselineCompared = true;
      }
      const records = matching === 'hybrid' ? [{
        id: 1, platform: 'x', happened_on: '2026-01-13', body: 'Link dong, pengin produk yang gampang masuk pouch',
        matched_by: 'semantic', quote_match: false, similarity: 0.65, intent: 'purchase', cue: 'link dong', intent_revision: 0, candidates: [],
      }] : [];
      return route.fulfill({ json: {
        workspace_id: workspace.id, filters, method: matching === 'hybrid' ? 'discovery-hybrid-v1' : 'discovery-keyword-alias-v1',
        semantic_status: matching === 'hybrid' ? 'available' : 'not_requested', page: 1, result: { run, records, total: records.length },
      } });
    }
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { unread: 0, items: [] } });
    return route.fulfill({ json: [] });
  });
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  await page.getByRole('button', { name: 'Indeks semantik', exact: true }).click();
  const start = page.getByRole('button', { name: 'Mulai pengindeksan' });
  await expect(start).toBeDisabled();
  await page.getByRole('checkbox', { name: /Saya berwenang mengirim teks/ }).check();
  await start.click();
  await expect(page.getByText(/2 dari 3 percakapan terindeks/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Cari pertanyaan pelanggan' }).fill('sunscreen mini minggu ini kecuali giveaway');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.getByLabel('Kecualikan frasa')).toHaveValue('giveaway');
  await page.getByLabel('Pencocokan').selectOption('hybrid');
  await expect(page.getByText('Istilah pencarian dikirim ke OpenAI saat indeks siap.')).toBeVisible();
  await page.getByRole('button', { name: 'Terapkan filter' }).click();
  await expect(page.getByText('Cocok berdasarkan makna teks.')).toBeVisible();
  expect(hybridSearched).toBe(true);
  await page.getByRole('button', { name: 'Bandingkan dengan kata kunci' }).click();
  await expect(page.getByLabel('Pencocokan')).toHaveValue('keyword');
  expect(baselineCompared).toBe(true);
});
