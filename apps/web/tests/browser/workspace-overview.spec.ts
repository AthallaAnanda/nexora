import { expect, test, type Page } from '@playwright/test';

const workspaceId = '00000000-0000-4000-8000-000000000001';
const dates = {
  from_date: '2026-01-01', through_date: '2026-01-28', timezone: 'Asia/Jakarta',
  created_at: '2026-01-28T08:00:00Z', completed_at: '2026-01-28T08:01:00Z',
};
const run = {
  id: 'run-1', status: 'completed', scope: 'market', ...dates,
  dataset_mode: 'actual', model_version: 'test', failure_code: null, execution: 1,
  access_revoked: false, stale: false, relative_period: '28d',
};

function mockWorkspace(page: Page, role: 'owner' | 'editor' | 'viewer', scope?: 'market' | 'business' | 'combined') {
  const workspace = { id: workspaceId, name: 'Test workspace', timezone: dates.timezone, role, dataset_mode: 'actual' };
  const market = scope === 'market';
  const mixed = scope === 'combined';
  return page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/session') return route.fulfill({ json: { id: role, email: 'member@example.test' } });
    if (path === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (path === `/api/workspaces/${workspaceId}`) return route.fulfill({ json: workspace });
    if (path.endsWith('/analysis-runs')) return route.fulfill({ json: {
      active: scope ? { [scope]: run.id } : {},
      runs: scope ? [{ ...run, scope }] : [],
    } });
    if (path.endsWith('/analysis-runs/run-1')) return route.fulfill({ json: {
      ...run, scope,
      result: {
        totals: {
          sales_rows: mixed ? 1 : 0, units: 0, unmapped_rows: 0, mentions: market || mixed ? 12 : 0,
          previous_mentions: 8, cap_leak_mentions: 2, previous_cap_leak_mentions: 2,
          comparison_available: market, reviews: market ? 0 : 3, average_rating: market ? null : 4.5, rated_reviews: market ? 0 : 2,
        },
        coverage: [{ platform: market ? 'TikTok' : 'Shopee', records: market ? 12 : 3 }],
        daily: [{ day: dates.through_date, units: 0, mentions: market ? 12 : 0, reviews: market ? 0 : 3 }],
        stores: [],
        products: [],
        voice: market ? { version: 'test', themes: [{ aspect: 'price-motivation', product_id: null, product_name: null, mentions: 6, reviews: 0 }] } : null,
      },
    } });
    return route.fulfill({ json: [] });
  });
}

test.describe('production Overview', () => {

  test('starts a viewer on their existing Market Data result', async ({ page }) => {
    await mockWorkspace(page, 'viewer', 'market');
    await page.goto(`/overview?workspace=${workspaceId}`);
    await expect(page.getByLabel('Data scope')).toHaveValue('market');
    await expect(page.getByRole('button', { name: /Mention 12/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Ulasan|Unit CSV|tutup bocor/i })).toHaveCount(0);
    await expect(page.getByText('Harga atau promosi')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Lihat Customer Voice' })).toHaveAttribute('href', /mode=market&run=run-1/);
    await expect(page.getByRole('button', { name: 'Run analysis' })).toHaveCount(0);

    await page.goto(`/overview?workspace=${workspaceId}&mode=business&run=run-1`);
    await expect(page.getByLabel('Data scope')).toHaveValue('market');
    await expect(page.getByRole('button', { name: /Mention 12/ })).toBeVisible();
    await page.getByLabel('Data scope').selectOption('business');
    await expect(page.getByRole('heading', { name: 'Belum ada hasil untuk My Business Data' })).toBeVisible();
    await expect(page.getByText(/minta Owner atau Editor/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Periksa sumber bisnis' })).toHaveCount(0);
  });

  test('shows ratings for review-only business results without sales cards', async ({ page }) => {
    await mockWorkspace(page, 'editor', 'business');
    await page.goto(`/overview?workspace=${workspaceId}`);
    await expect(page.getByLabel('Data scope')).toHaveValue('business');
    await expect(page.getByRole('button', { name: /Ulasan 3 Rating 4,5 dari 2 ulasan/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Unit CSV|Mention|tutup bocor/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Run analysis' })).toBeHidden();
    await page.getByText('Jalankan analisis baru', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Run analysis' })).toBeVisible();
  });

  test('gives a new owner setup actions before any data exists', async ({ page }) => {
    await mockWorkspace(page, 'owner');
    await page.goto(`/overview?workspace=${workspaceId}`);
    await expect(page.getByRole('heading', { name: 'Belum ada hasil untuk Both' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Periksa sumber pemantauan' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Periksa sumber bisnis' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run analysis' })).toBeEnabled();
    await expect(page.getByRole('region', { name: 'Ringkasan data' })).toHaveCount(0);
  });

  test('preserves an observed zero when sales records exist', async ({ page }) => {
    await mockWorkspace(page, 'editor', 'combined');
    await page.goto(`/overview?workspace=${workspaceId}`);
    await expect(page.getByLabel('Data scope')).toHaveValue('combined');
    await expect(page.getByRole('region', { name: 'Ringkasan data' }).getByRole('button')).toHaveCount(3);
    await expect(page.getByRole('button', { name: /Unit CSV 0 1 baris/ })).toBeVisible();
  });
});
