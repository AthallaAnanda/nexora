import { expect, test } from '@playwright/test';

test('sorts Social Stream by followers and distinguishes zero from unavailable', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Social research', timezone: 'Asia/Jakarta', dataset_mode: 'actual', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', from_date: '2026-01-01', through_date: '2026-01-10', timezone: workspace.timezone, dataset_mode: workspace.dataset_mode };
  const common = { kind: 'mention', platform: 'youtube', happened_on: '2026-01-07', source_revision: 1, content_type: 'comment' };
  const zero = {
    ...common, id: 1, reference: 'comment-1', body: 'Ada metrik pengikut', social_metrics: { followers: 0 },
    source_account: 'UCabcdefghijklmnopqrstuv',
    public_profile: { display_name: 'Profil kreator', username: null, observed_at: '2026-01-08T10:00:00Z', source_revision: 1 },
  };
  const missing = { ...common, id: 2, reference: 'comment-2', body: 'Metrik pengikut kosong', social_metrics: null };
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', email: 'owner@example.test', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/evidence')) {
      return route.fulfill({ json: {
        run, total: 2, next: null, rating_distribution: {},
        records: url.searchParams.get('sort') === 'followers' ? [zero, missing] : [missing, zero],
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/streams/social?workspace=${workspace.id}&mode=market`);
  const records = page.getByRole('table').locator('tbody tr');
  await expect(records.first()).toContainText(missing.body);
  const sorted = page.waitForResponse((response) =>
    response.url().includes('/evidence?') && new URL(response.url()).searchParams.get('sort') === 'followers');
  await page.getByLabel('Urutan').selectOption('followers');
  await sorted;
  await expect(page.getByRole('columnheader', { name: 'Pengikut akun' })).toHaveAttribute('aria-sort', 'descending');
  await expect(records.first()).toContainText(zero.body);
  await expect(records.first().getByText('Profil kreator', { exact: true })).toBeVisible();
  await expect(records.first().getByText('Profil diperbarui 8/1/2026', { exact: false })).toBeVisible();
  await expect(records.first().getByRole('cell').last()).toHaveText('0');
  await expect(records.last().getByRole('cell').last().getByLabel('Data tidak tersedia')).toBeVisible();
});

test('separates creator and campaign contributions and opens their source mentions', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Social research', timezone: 'Asia/Jakarta', dataset_mode: 'actual', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', from_date: '2026-01-01', through_date: '2026-01-10', timezone: workspace.timezone, dataset_mode: workspace.dataset_mode };
  const common = { kind: 'mention', platform: 'youtube', happened_on: '2026-01-07', source_revision: 1, content_type: 'comment' };
  const attributed = { ...common, id: 1, reference: 'comment-1', body: 'Mention dari feed berlisensi',
    creator_reference: 'creator-1', campaign_reference: 'launch', attribution_source: 'licensed' };
  const missing = { ...common, id: 2, reference: 'comment-2', body: 'Mention tanpa atribusi' };
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', email: 'owner@example.test', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/evidence')) {
      const kind = url.searchParams.get('contribution_kind');
      const reference = kind === 'creator' ? 'creator-1' : 'launch';
      const selected = url.searchParams.has('contribution_ref');
      if (selected) {
        expect(url.searchParams.get('contribution_ref')).toBe(reference);
        expect(url.searchParams.get('contribution_platform')).toBe('youtube');
        expect(url.searchParams.get('contribution_source')).toBe('licensed');
      }
      return route.fulfill({ json: {
        run, total: selected ? 1 : 2, next: null, rating_distribution: {},
        records: selected ? [attributed] : [attributed, missing],
        contributions: kind ? { mentions: 2, linked: 1, total: 1, page_size: 5,
          items: [{ platform: 'youtube', source: 'licensed', reference, mentions: 1 }] } : null,
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/streams/social?workspace=${workspace.id}&mode=market`);
  await page.getByRole('button', { name: 'Kreator', exact: true }).click();
  const creators = page.getByRole('region', { name: 'Kontribusi kreator' });
  await expect(creators.getByText('Cakupan · 1 dari 2 mention terhubung.')).toBeVisible();
  await creators.getByRole('button', { name: /youtube · creator-1 · licensed.*50/ }).click();
  await expect(page.getByText(attributed.body, { exact: true })).toBeVisible();
  await expect(page.getByText(missing.body, { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Kampanye', exact: true }).click();
  const campaigns = page.getByRole('region', { name: 'Kontribusi kampanye' });
  await expect(page.getByText(missing.body, { exact: true })).toBeVisible();
  await campaigns.getByRole('button', { name: /youtube · launch · licensed.*50/ }).click();
  await expect(page.getByText(attributed.body, { exact: true })).toBeVisible();
  await expect(page.getByText(missing.body, { exact: true })).toHaveCount(0);
});
