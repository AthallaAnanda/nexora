import { expect, test } from '@playwright/test';

const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Marketplace evidence', timezone: 'Asia/Jakarta', dataset_mode: 'actual', role: 'owner' };
const updated = '2026-10-21T08:00:00Z';

test('shows verified cancellation and keeps a refund amount separate from net units', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/api/auth/session') {
      return route.fulfill({ json: { id: 'owner', email: 'owner@example.test', display_name: 'Owner' } });
    }
    if (path === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (path === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (path.endsWith('/source-connections')) {
      return route.fulfill({ json: { platforms: ['tokopedia'], sources: [{
        profile: 'orders', platform: 'tokopedia', status: 'ready', active: true, configured: true,
        streams: ['orders'], order_evidence: true, interval_minutes: 60, synced_at: updated, error_code: null,
      }] } });
    }
    if (path.endsWith('/order-evidence')) {
      if (url.searchParams.get('order_id') !== '101') return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: {
        order_id: '101', status: 'DELIVERED', order_updated_at: updated, order_revision: 1,
        returns_synced_at: updated, returns_truncated: false,
        items: [
          { line_id: 'line-1', product_id: 'p', sku: 'SERUM', status: 'CANCELLED', ordered_quantity: 1, net_quantity: 0 },
          { line_id: 'line-2', product_id: 'p', sku: 'SERUM', status: 'DELIVERED', ordered_quantity: 1, net_quantity: null },
        ],
        returns: [{
          id: 'return-1', status: 'RETURN_OR_REFUND_REQUEST_COMPLETE', type: 'REFUND',
          refund_amount: '5000.50', currency: 'IDR', items: [{ order_line_id: 'line-2' }],
        }],
      } });
    }
    if (path.endsWith('/social-references')) return route.fulfill({ json: [] });
    return route.fulfill({ json: [] });
  });

  await page.goto(`/integrations?workspace=${workspace.id}`);
  await expect(page.getByRole('heading', { name: 'API connections' })).toBeVisible();
  await page.getByText('Look up a synced order', { exact: true }).click({ timeout: 5000 });
  const id = page.getByLabel('Marketplace order ID');
  await id.fill('101');
  await page.getByRole('button', { name: 'Find order' }).click();
  const evidence = page.getByRole('region', { name: 'Order evidence' });
  await expect(evidence.getByText('0 net units', { exact: true })).toBeVisible();
  await expect(evidence.getByText('Net units unavailable', { exact: true })).toBeVisible();
  await expect(evidence.getByText('Case refund amount 5000.50 IDR')).toBeVisible();
  await id.fill('missing');
  await page.getByRole('button', { name: 'Find order' }).click();
  await expect(page.getByText('No accessible synced order matches that ID.')).toBeVisible();
  await expect(evidence).toHaveCount(0);
});

test('shows reconciled net units and opens delivered return evidence', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const run = {
    id: '00000000-0000-4000-8000-000000000002', scope: 'business', status: 'completed',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode, from_date: '2026-10-01', through_date: '2026-10-31',
  };
  const common = { platform: 'shopee', profile: 'seller', revision: 1, created_at: updated, updated_at: updated };
  const returned = {
    ...common, stream: 'returns', reference: 'delivered-return', order_reference: 'order-1',
    status: 'ACCEPTED', return_delivered_at: updated,
  };
  const refund = { ...returned, reference: 'refund-only', return_delivered_at: null, status: 'REFUND_PAID' };
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', email: 'owner@example.test', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { business: run.id } } });
    if (url.pathname.endsWith(`/analysis-runs/${run.id}`)) {
      return route.fulfill({ json: { ...run, result: {
        totals: { units: 0, reviews: 0, mentions: 0, sales_rows: 0, rated_reviews: 0, previous_mentions: 0, previous_cap_leak_mentions: 0 },
        products: [], stores: [], coverage: [], daily: [],
      } } });
    }
    if (url.pathname.endsWith('/commerce')) {
      const view = url.searchParams.get('view');
      return route.fulfill({ json: {
        state: 'available', orders: 1, orders_with_status: 1, cancelled: 1, cases: 2, delivered_return_cases: 1, next: null,
        net_units: {
          units: null, covered_units: '1', lines: 3, covered_lines: 2, orders_without_lines: 0,
          earliest_cutoff: updated, latest_cutoff: updated,
        },
        records: view === 'delivered' ? [returned] : view === 'cases' ? [returned, refund] : [{
          ...common, stream: 'orders', status: 'COMPLETED', reference: 'order-1', order_reference: 'order-1',
          order_items: [
            { line_id: 'line-1', sku: 'SERUM', status: 'CANCELLED', ordered_quantity: 1, net_quantity: 0 },
            { line_id: 'line-2', sku: 'MINI', ordered_quantity: 2, net_quantity: 1, reconciliation: {
              fulfilled_quantity: 2, physical_returned_quantity: 1, evidence_reference: 'receipt-1', as_of: updated,
              source_profile: 'seller-ledger', source_revision: 2,
            } },
            { line_id: 'line-3', sku: 'CLEANSER', ordered_quantity: 1, net_quantity: null },
          ],
        }],
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/overview?workspace=${workspace.id}&mode=business`);
  await expect(page.getByText('Total belum tersedia.', { exact: false })).toBeVisible();
  await expect(page.getByText('1 unit dari item dengan bukti.', { exact: false })).toBeVisible();
  await expect(page.getByText('2 dari 3 item memiliki bukti unit neto.', { exact: true })).toBeVisible();
  await page.getByText('3 item · 0 terpetakan', { exact: true }).click();
  await expect(page.getByText('0 unit neto · pembatalan terkonfirmasi')).toBeVisible();
  await expect(page.getByText('1 unit neto · 2 terpenuhi · 1 diterima kembali')).toBeVisible();
  await expect(page.getByText('Bukti receipt-1 · seller-ledger v2', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Kasus retur / refund · 2' }).click();
  await expect(page.getByText('Kasus · refund-only')).toBeVisible();
  await page.getByRole('button', { name: 'Paket retur sampai · 1' }).click();
  await expect(page.getByText('1 dari 2 kasus tercatat memiliki bukti paket sampai ke seller.')).toBeVisible();
  await expect(page.getByText('Paket retur sampai ke seller', { exact: false })).toBeVisible();
  await expect(page.getByText('Kasus · refund-only')).toHaveCount(0);
});
