import { expect, test } from '@playwright/test';

test('shows purchase coverage to owners and opens paged order evidence for one store', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Purchase segments', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'viewer' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'combined', status: 'completed',
    from_date: '2026-01-08', through_date: '2026-01-14', timezone: workspace.timezone, dataset_mode: workspace.dataset_mode };
  const shopA = { store_id: '00000000-0000-4000-8000-000000000003', store_name: 'Toko A', platform: 'shopee',
    order_profile: 'orders-a', eligible_orders: 4, linked_orders: 3, customers: 2, single_order_customers: 1, repeat_customers: 1, repeat_orders: 2 };
  const shopB = { ...shopA, store_id: '00000000-0000-4000-8000-000000000004', store_name: 'Toko B', order_profile: 'orders-b',
    eligible_orders: 2, linked_orders: 0, customers: 0, single_order_customers: 0, repeat_customers: 0, repeat_orders: 0 };
  let called = 0;
  let withdrawn = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'actor', email: 'actor@example.test', display_name: 'Actor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { combined: run.id } } });
    if (url.pathname.endsWith('/purchase-cohorts')) {
      called++;
      if (withdrawn) return route.fulfill({ status: 404, json: {} });
      const segment = url.searchParams.get('segment');
      const after = url.searchParams.get('after');
      if (segment) {
        expect(segment).toBe('repeat');
        expect(url.searchParams.get('store')).toBe(shopA.store_id);
        expect(url.searchParams.get('source')).toBe(shopA.order_profile);
      }
      return route.fulfill({ json: { ready: true, run, cohorts: [shopA, shopB], next: segment && !after ? '50' : null,
        orders: segment ? [{
          id: after ? 51 : 50, order_reference: after ? 'ORDER-2' : 'ORDER-1',
          order_revision: 1, customer_group: 1, ordered_at: '2026-01-10T12:00:00Z',
        }] : [],
      } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`/audiences?workspace=${workspace.id}&view=customers`);
  await expect(page.getByText(/Akses Owner diperlukan/)).toBeVisible();
  expect(called).toBe(0);
  workspace.role = 'owner';
  await page.reload();
  const first = page.getByRole('row').filter({ hasText: 'Toko A' });
  await expect(first.getByText('Cakupan parsial')).toBeVisible();
  await expect(page.getByText('ID stabil belum tersedia')).toBeVisible();
  await first.getByRole('button', { name: '1 / 2 · 50%' }).click();
  await expect(page.getByText(/ORDER-1/)).toBeVisible();
  await page.getByRole('button', { name: 'Berikutnya' }).click();
  await expect(page.getByText(/ORDER-2/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Berikutnya' })).toBeDisabled();
  withdrawn = true;
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText('Run atau bukti transaksi sudah tidak tersedia.');
  await expect(page.getByText(/ORDER-2/)).toHaveCount(0);
});
