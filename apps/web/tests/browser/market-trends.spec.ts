import { expect, test } from '@playwright/test';

test('recounts the Parfum Mini topic and opens evidence without the dominant thread', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Tren parfum', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'editor' };
  const rule = '00000000-0000-4000-8000-000000000003';
  const run = {
    id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14',
  };
  const sample = (mentions: number, topic: number) => ({
    mentions, topic_mentions: topic, linked_mentions: mentions, linked_topic_mentions: topic, campaign_mentions: 0, sources: 1,
  });
  const compare = (mentions: number, topic: number) => ({
    previous: sample(200, 12), current: sample(mentions, topic), shared_sources: 1, comparable: true,
  });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', email: 'editor@example.test', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/trends')) return route.fulfill({ json: {
      run, previous_from: '2026-01-01', previous_through: '2026-01-07',
      rules: [{ id: rule, term: 'parfum', platform: 'tiktok' }],
      observed: compare(300, 36), without_dominant: compare(200, 12),
      dominant_thread: { platform: 'tiktok', thread_reference: 'video-v', mentions: 100, topic_mentions: 24 },
    } });
    if (url.pathname.endsWith('/evidence')) {
      expect(url.searchParams.get('topic')).toBe('mini');
      expect(url.searchParams.get('rule')).toBe(rule);
      expect(url.searchParams.get('exclude_thread')).toBe('video-v');
      expect(url.searchParams.get('exclude_thread_platform')).toBe('tiktok');
      return route.fulfill({ json: { run, total: 12, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'mention', platform: 'tiktok', reference: 'current-101', happened_on: '2026-01-10',
        body: 'Ada parfum mini?', source_revision: 1,
      }] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/trends?workspace=${workspace.id}`);
  await expect(page.getByRole('heading', { name: 'Market Trends', exact: true })).toBeVisible();
  await page.getByLabel('Aturan sampel').selectOption(rule);
  await page.getByLabel('Topik', { exact: true }).fill('mini');
  await page.getByRole('button', { name: 'Bandingkan topik' }).click();
  const current = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /^Run/ }) });
  await expect(current.getByText('36 / 300')).toBeVisible();
  await expect(current.getByText('12%', { exact: true })).toBeVisible();
  await expect(page.getByText(/24 dari 36 mention topik/)).toBeVisible();
  const exclude = page.getByRole('checkbox', { name: 'Keluarkan utas dominan' });
  await exclude.click();
  await expect(exclude).toBeChecked();
  await expect(current.getByText('12 / 200')).toBeVisible();
  await expect(current.getByText('6%', { exact: true })).toBeVisible();
  await current.getByRole('button', { name: 'Bukti topik' }).click();
  await expect(page.getByRole('dialog').getByText('12 bukti', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Ada parfum mini?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await expect(current.getByRole('button', { name: 'Bukti topik' })).toBeFocused();
  const opportunity = page.getByRole('link', { name: 'Buka Opportunity Discovery' });
  const destination = new URL((await opportunity.getAttribute('href')) ?? '', page.url());
  expect(destination.pathname).toBe('/opportunities');
  expect(Object.fromEntries(destination.searchParams)).toMatchObject({
    run: run.id, mode: 'market', rule, exclude_thread: 'video-v', exclude_thread_platform: 'tiktok',
  });
});
