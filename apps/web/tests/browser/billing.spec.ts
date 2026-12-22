import { expect, test } from '@playwright/test';

test('shows proposed plans and previews an approved quote against live workspace limits', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000041', name: 'Pilot billing', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const pilotId = '00000000-0000-4000-8000-000000000042';
  const offerId = '00000000-0000-4000-8000-000000000043';
  const limits = { stores: 2, products: 25, members: 3, analysis_runs: 20,
    brands: 1, monitoring_terms: 10, social_accounts: 4, competitors: 3, competitor_products: 10 };
  const period = { offer_id: pilotId, reference: 'PILOT-01', plan_name: 'Starter', kind: 'pilot', starts_at: '2026-01-01T00:00:00Z',
    ends_at: '2026-03-01T00:00:00Z', granted_at: '2026-01-01T00:00:00Z', status: 'active' };
  const usage = [{ unit: 'stores', used: 2, reserved: 0, capacity: 2 },
    { unit: 'analysis_runs', used: 12, reserved: 3, capacity: 20 }];
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/pricing') return route.fulfill({ json: [
      { id: 'starter', name: 'Starter', description: 'Satu brand', proposed_limits: limits },
      { id: 'growth', name: 'Growth', description: 'Beberapa toko', proposed_limits: { ...limits, stores: 5 } },
      { id: 'scale', name: 'Scale', description: 'Beberapa brand', proposed_limits: { ...limits, brands: 5, stores: 15 } },
    ] });
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Rina' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname.endsWith(`/workspaces/${workspace.id}`)) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/billing')) return route.fulfill({ json: { current: period, periods: [period],
      month: '2026-01-01', usage, offers: [
        { id: offerId, reference: 'QUOTE-01', plan_id: 'starter', plan_name: 'Starter', kind: 'subscription',
          starts_at: period.ends_at, ends_at: '2026-04-01T00:00:00Z', approved_price_idr: 720000, limits: { ...limits, stores: 1 } },
        { id: pilotId, reference: 'PILOT-01', plan_id: 'starter', plan_name: 'Starter', kind: 'pilot',
          starts_at: period.starts_at, ends_at: period.ends_at, approved_price_idr: null, limits },
      ] } });
    return route.fulfill({ status: 404 });
  });
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: 'Paket Nexora' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Starter', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Growth', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Scale', exact: true })).toBeVisible();
  await expect(page.getByText('Kapasitas usulan untuk pilot.', { exact: false })).toBeVisible();
  await page.goto(`/settings?workspace=${workspace.id}&tab=billing`);
  await expect(page.getByRole('heading', { name: 'Billing', exact: true })).toBeVisible();
  await expect(page.getByText('Starter · Pilot').first()).toBeVisible();
  await expect(page.getByText('3 dicadangkan')).toBeVisible();
  await expect(page.getByText(/Rp\s*720\.000/)).toBeVisible();
  await expect(page.getByText('Sesuaikan pemakaian di atas batas', { exact: false })).toBeVisible();
  await page.getByRole('combobox', { name: 'Penawaran', exact: true }).selectOption(pilotId);
  await expect(page.getByText(/Rp\s*720\.000/)).toHaveCount(0);
  await expect(page.getByText('Sesuaikan pemakaian di atas batas', { exact: false })).toHaveCount(0);
});

test('opens a sandbox invoice and reads its status after checkout', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000044', name: 'Checkout sandbox',
    timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const startsAt = '2027-01-01T00:00:00Z';
  const endsAt = '2027-02-01T00:00:00Z';
  const offer = { id: '00000000-0000-4000-8000-000000000045', reference: 'QUOTE-02',
    plan_id: 'starter', plan_name: 'Starter', kind: 'subscription', starts_at: startsAt, ends_at: endsAt,
    approved_price_idr: 720000, limits: {} };
  const invoice = { id: '00000000-0000-4000-8000-000000000046', code: 'NX-SANDBOX',
    offer_id: offer.id, amount_idr: 720000, starts_at: startsAt, ends_at: endsAt, review_reason: null };
  const checkoutURL = 'https://sandbox.doku.com/checkout-link-v2/fixture';
  let opened = false;
  let checked = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Rina' } });
    if (path === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (path.endsWith(`/workspaces/${workspace.id}`)) return route.fulfill({ json: workspace });
    if (path.endsWith('/billing/checkout')) {
      expect(route.request().postDataJSON()).toEqual({ offer_id: offer.id });
      opened = true;
      return route.fulfill({ status: 202, json: { invoice_id: invoice.id } });
    }
    if (path.endsWith(`/invoices/${invoice.id}/check`)) {
      expect(route.request().method()).toBe('POST');
      checked = true;
      return route.fulfill({ status: 202, json: { invoice_id: invoice.id } });
    }
    if (path.endsWith('/billing')) {
      expect(route.request().method()).toBe('GET');
      return route.fulfill({ json: { current: null, periods: [], month: '2027-01-01', usage: [], offers: [offer],
        checkout_available: true, invoices: opened ? [{ ...invoice, status: checked ? 'paid' : 'open',
          checkout_status: checked ? 'paid' : 'ready', checkout_url: checked ? null : checkoutURL,
          verified_at: checked ? startsAt : null }] : [] } });
    }
    return route.fulfill({ status: 404 });
  });
  const settings = `/settings?workspace=${workspace.id}&tab=billing`;
  await page.goto(settings);
  await page.getByRole('button', { name: 'Siapkan DOKU Checkout' }).click();
  const checkout = page.getByRole('link', { name: 'Buka DOKU Checkout' });
  await expect(checkout).toHaveAttribute('href', checkoutURL);
  await page.goto(`${settings}&invoice=${invoice.code}`);
  await expect(page.getByText('Kembali dari checkout.', { exact: false })).toBeVisible();
  await expect(page.getByText('Siap dibayar')).toBeVisible();
  expect(checked).toBe(false);
  await page.getByRole('button', { name: 'Periksa status' }).click();
  await expect(page.getByText('Terverifikasi', { exact: true })).toBeVisible();
  await expect(checkout).toHaveCount(0);
});
