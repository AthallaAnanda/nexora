import { expect, test } from '@playwright/test';

test('records a human reply, verifies its reference, and reports the elapsed time', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const taskId = '00000000-0000-4000-8000-000000000003';
  const storeId = '00000000-0000-4000-8000-000000000004';
  const assigneeId = '00000000-0000-4000-8000-000000000005';
  const editorId = '00000000-0000-4000-8000-000000000006';
  const questionAt = '2026-01-10T02:00:00Z';
  const answeredAt = '2026-01-10T02:12:00.000Z';
  const reference = 'https://example.test/reply';
  let role = 'sales';
  let recorded = false;
  let verified = false;
  const first = () => recorded ? {
    question_at: questionAt, answered_at: answeredAt, recorded_at: '2026-01-10T02:40:00Z',
    reference, origin: verified ? 'manual_verified' : 'manual_unverified',
    verified_at: verified ? '2026-01-10T03:00:00Z' : null, verified_by: verified ? editorId : null,
    answered_within_24h: verified ? true : null, minutes: 12, actor_id: assigneeId,
  } : null;
  const summary = () => ({
    id: taskId, store_id: storeId, store_name: 'Toko A', status: recorded ? 'closed' : 'assigned', revision: recorded ? 2 : 1,
    updated_at: '2026-01-10T02:40:00Z', platform: 'x', happened_on: '2026-01-10', product_name: 'Tabir Surya',
  });
  await page.context().route('https://example.test/mention', (route) => route.fulfill({ body: 'Source thread' }));
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { items: [], unread: 0 } });
    if (url.pathname.endsWith('/sales-reminders')) return route.fulfill({ json: { items: [], next: null } });
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: role === 'editor' ? editorId : assigneeId, display_name: role } });
    if (url.pathname === '/api/workspaces/sales-inbox') return route.fulfill({ json: [workspace] });
    if (url.pathname === `${root}/assigned-tasks`) return route.fulfill({ json: { total: 1, items: [summary()] } });
    if (url.pathname === `${root}/assigned-tasks/${taskId}`) return route.fulfill({ json: {
      ...summary(), published_at: questionAt, body: 'Spill link ukuran kecil', source_url: 'https://example.test/mention',
      candidates: [], first_response: first(),
    } });
    if (url.pathname.endsWith('/first-response')) {
      expect(role).toBe('sales');
      expect(route.request().postDataJSON()).toEqual({ revision: 1, human: true, reference, answered_at: answeredAt });
      recorded = true;
      return route.fulfill({ json: first() });
    }
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [{ ...workspace, role: 'editor' }] });
    if (url.pathname === root) return route.fulfill({ json: { ...workspace, role: 'editor' } });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/verify-response')) {
      expect(role).toBe('editor');
      expect(route.request().postDataJSON()).toEqual({ confirm: true });
      verified = true;
      return route.fulfill({ json: first() });
    }
    if (url.pathname.endsWith('/response-metrics')) return route.fulfill({ json: {
      linked_tasks: 1, verified_responses: verified ? 1 : 0, unverified_responses: verified ? 0 : 1, unknown_question_time: 0,
      median_verified_minutes: verified ? 12 : null, due_24h: 1, unanswered_24h: verified ? 0 : 1,
    } });
    if (url.pathname.endsWith('/discovery')) return route.fulfill({ json: {
      filters: { terms: '', exclude: '', from: '', through: '', platform: '', intent: '', matching: 'alias', assignment_status: '' },
      method: 'fixture', page: 1,
      result: { run, total: 1, records: [{
        id: 1, platform: 'x', happened_on: '2026-01-10', body: 'Spill link ukuran kecil', quote_match: true,
        intent: 'purchase', cue: 'spill link', intent_revision: 0, candidates: [], first_response: first(),
        assignment: { ...summary(), assignee_id: assigneeId, assignee_name: 'Rina' },
      }] },
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto(`/sales-inbox?workspace=${workspace.id}`);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Buka sumber asli' }).click();
  await (await popup).close();
  expect(recorded).toBe(false);
  await page.getByLabel('Rujukan jawaban').fill(reference);
  const local = await page.evaluate((timestamp) => {
    const date = new Date(timestamp);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }, answeredAt);
  await page.getByLabel(/Waktu jawaban/).fill(local);
  const save = page.getByRole('button', { name: 'Simpan respons' });
  await expect(save).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Jawaban manusia sudah dikirim di sumber asli.' }).check();
  await save.click();
  await expect(page).toHaveURL(new RegExp(`[?&]task=${taskId}`));
  const inboxResponse = page.getByRole('region', { name: 'Respons manusia pertama' });
  await expect(inboxResponse.getByText('Manual belum terverifikasi', { exact: true })).toBeVisible();
  await expect(inboxResponse.getByText('12 menit', { exact: true })).toBeVisible();
  await expect(save).toHaveCount(0);

  role = 'editor';
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  await page.getByRole('button', { name: 'Lihat metrik respons' }).click();
  await expect(page.getByText('Belum terukur', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Saya sudah memeriksa rujukan dan waktu jawaban di sumber asli.' }).check();
  await page.getByRole('button', { name: 'Verifikasi respons' }).click();
  await expect(page.getByText('Manual terverifikasi', { exact: true })).toBeVisible();
  await expect(page.getByText('1 respons manual terverifikasi', { exact: true })).toBeVisible();
  await expect(page.getByText('0 / 1 · 0%', { exact: true })).toBeVisible();
});
