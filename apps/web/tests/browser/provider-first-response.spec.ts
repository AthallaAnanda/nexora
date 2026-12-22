import { expect, test } from '@playwright/test';

test('shows the synchronized reply as the first response and keeps manual evidence visible', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const taskId = '00000000-0000-4000-8000-000000000003';
  const storeId = '00000000-0000-4000-8000-000000000004';
  const owner = { ...workspace, role: 'owner' };
  const summary = { id: taskId, store_id: storeId, store_name: 'Toko A', status: 'closed', revision: 1,
    updated_at: '2026-01-10T02:00:00Z', platform: 'youtube', happened_on: '2026-01-10', product_name: 'Serum' };
  const proof = {
    origin: 'provider_verified', reference: 'reply-17', provider_account: 'brand-channel',
    source_url: 'https://www.youtube.com/watch?v=example&lc=reply-17',
    question_at: '2026-01-10T02:00:00Z', answered_at: '2026-01-10T02:12:00Z', recorded_at: '2026-01-10T02:40:00Z',
    verified_at: '2026-01-10T02:40:00Z', actor_id: null, verified_by: null, minutes: 12, answered_within_24h: true,
  };
  const manual = {
    ...proof, origin: 'manual_unverified', reference: 'manual-proof',
    actor_id: 'sales-admin', verified_at: null, answered_within_24h: null, source_url: undefined, provider_account: undefined,
  };
  let actor = 'sales';
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: actor, display_name: actor } });
    if (url.pathname === '/api/workspaces/sales-inbox') return route.fulfill({ json: [workspace] });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [owner] });
    if (url.pathname === root) return route.fulfill({ json: owner });
    if (url.pathname.endsWith('/assigned-tasks')) return route.fulfill({ json: { total: 1, items: [summary] } });
    if (url.pathname.endsWith(`/assigned-tasks/${taskId}`)) return route.fulfill({ json: {
      ...summary, body: 'Ada stok ukuran mini?', published_at: proof.question_at, candidates: [], first_response: proof,
    } });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { unread: 0, items: [] } });
    if (url.pathname.endsWith('/sales-reminders')) return route.fulfill({ json: { items: [], next: null } });
    if (url.pathname.endsWith('/response-metrics')) return route.fulfill({ json: {
      linked_tasks: 1, verified_responses: 1, provider_verified_responses: 1, manual_verified_responses: 0,
      unverified_responses: 0, unknown_question_time: 0, median_verified_minutes: 12, due_24h: 1, unanswered_24h: 0,
    } });
    if (url.pathname.endsWith('/discovery')) return route.fulfill({ json: {
      workspace_id: workspace.id, filters: { terms: '', exclude: '', from: '', through: '', platform: '', intent: '',
        matching: 'alias', assignment_status: '' }, method: 'fixture', semantic_status: 'not_requested', page: 1,
      result: { run, total: 1, records: [{
        id: 1, platform: 'youtube', happened_on: '2026-01-10', body: 'Ada stok ukuran mini?', quote_match: true,
        intent: 'purchase', cue: 'ada stok', intent_revision: 0, candidates: [], first_response: proof, manual_response: manual,
        assignment: { ...summary, assignee_id: 'sales-admin', assignee_name: 'Rina' },
      }] },
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto(`/sales-inbox?workspace=${workspace.id}&task=${taskId}`);
  const first = page.getByRole('region', { name: 'Respons manusia pertama' });
  await expect(first.getByText('Terverifikasi dari provider', { exact: true })).toBeVisible();
  await expect(first.getByText('12 menit', { exact: true })).toBeVisible();
  await expect(first.getByRole('link', { name: 'Buka bukti jawaban' })).toHaveAttribute('href', proof.source_url);
  await expect(page.getByRole('button', { name: 'Simpan respons' })).toHaveCount(0);

  actor = 'owner';
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  await expect(page.getByRole('region', { name: 'Respons manusia pertama' }).getByText('brand-channel')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Catatan respons manual' }).getByText('manual-proof')).toBeVisible();
  await page.getByRole('button', { name: 'Lihat metrik respons' }).click();
  await expect(page.getByText('1 respons terverifikasi dari provider', { exact: true })).toBeVisible();
});
