import { expect, test } from '@playwright/test';

test('opens benchmark evidence and keeps the snapshot default when a viewer changes comparators', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Benchmark', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'viewer' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'combined', status: 'completed',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const own = { product_id: '00000000-0000-4000-8000-000000000003', name: 'Serum sendiri', brand_name: 'Luma', category: 'Beauty', revision: 1, default_status: 'active' };
  const peer = { product_id: '00000000-0000-4000-8000-000000000004', name: 'Serum rival', brand_name: 'Rival', category: 'Beauty', revision: 3 };
  const alternate = { ...peer, product_id: '00000000-0000-4000-8000-000000000005', name: 'Rival Plus' };
  const listing = {
    marketplace: 'shopee', variant: 'Mini 10 ml', observed_at: '2026-01-10T10:00:00+07:00', observed_date: '2026-01-10',
    normal_price: '40000', promo_price: '30000',
    packaging: { amount_per_unit: '10', unit: 'ml', units_per_pack: 1, concentration: 'EdP', tester: false },
  };
  const ownListing = { ...listing, id: 'listing-own', source_reference: 'SH-101', source_url: 'https://example.test/sh-101' };
  const peerListing = { ...listing, id: 'listing-peer', source_reference: 'SH-102', normal_price: '50000' };
  const bundle = { ...peerListing, id: 'listing-bundle', variant: 'Paket 2 × 10 ml',
    packaging: { ...listing.packaging, units_per_pack: 2 } };
  const unknown = { ...peerListing, id: 'listing-unknown', variant: 'Promo tanpa ukuran', normal_price: undefined, packaging: null };
  let observation: Record<string, unknown> | undefined;
  const metrics = (aspect: string, positive: number) => ({
    mentions: 1, positive, negative: 1 - positive, mixed: 0, unclassified: 0,
    themes: [{ aspect, mentions: 1 }], coverage: [{ platform: 'x', mentions: 1, sources: 1 }],
  });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'viewer', email: 'viewer@example.test', display_name: 'Viewer' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/benchmark-listings')) {
      expect(route.request().method()).toBe('POST');
      observation = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { id: 'new-observation' } });
    }
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { combined: run.id } } });
    if (url.pathname.endsWith('/benchmark')) {
      expect(url.searchParams.get('product')).toBe(own.product_id);
      const temporary = url.searchParams.get('competitor_product') === alternate.product_id;
      return route.fulfill({ json: {
        run, own, peer: temporary ? alternate : peer, peer_options: [peer, alternate].map((product) => ({ ...product, id: product.product_id })),
        own_metrics: metrics('texture-praise', 1), peer_metrics: metrics('packaging-leak', 0),
        own_listings: [ownListing], peer_listings: temporary ? [bundle, unknown] : [peerListing, bundle, unknown],
        own_sources: 1, peer_sources: 1, shared_sources: temporary ? 0 : 1, category_match: true, comparable: !temporary,
      } });
    }
    if (url.pathname.endsWith('/evidence')) {
      expect(url.searchParams.get('competitor_product')).toBe(peer.product_id);
      expect(url.searchParams.get('aspect')).toBe('packaging-leak');
      return route.fulfill({ json: { run, total: 1, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'mention', platform: 'x', reference: 'rival-mention', happened_on: '2026-01-10',
        body: 'Serum Rival tutupnya bocor.', source_revision: 1,
      }] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/products/${own.product_id}/benchmark?workspace=${workspace.id}`);
  await expect(page.getByRole('heading', { name: 'Serum rival', exact: true })).toBeVisible();
  await expect(page.getByText('Cakupan setara · 1 sumber bersama.')).toBeVisible();
  await expect(page.getByText('Hipotesis uji', { exact: false })).toBeVisible();
  await expect(page.getByText('Normal per ml', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Promo per ml', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'SH-101' })).toHaveAttribute('href', ownListing.source_url);
  await expect(page.getByRole('button', { name: 'Catat observasi listing' })).toHaveCount(0);
  const peerListingSelect = page.getByRole('combobox', { name: 'Listing Serum rival' });
  await peerListingSelect.selectOption(bundle.id);
  await expect(page.getByText('Normal per ml', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Harga per satuan ditahan. Ukuran/)).toBeVisible();
  await peerListingSelect.selectOption(unknown.id);
  await expect(page.getByText(/Harga per satuan ditahan. Detail kemasan/)).toBeVisible();
  await expect(page.getByText('Promo per ml', { exact: true })).toHaveCount(0);
  const theme = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Kemasan bocor' }) });
  await theme.getByRole('button', { name: '1 / 1 · Bukti' }).click();
  await expect(page.getByRole('dialog').getByText('Serum Rival tutupnya bocor.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  const comparator = page.getByRole('combobox', { name: 'Pembanding', exact: true });
  await comparator.selectOption(alternate.product_id);
  await expect(page.getByRole('heading', { name: 'Rival Plus' })).toBeVisible();
  await expect(page.getByText(/Cakupan belum setara.*0 sumber bersama/)).toBeVisible();
  await expect(page.getByText('Hipotesis uji', { exact: false })).toHaveCount(0);
  await comparator.selectOption('');
  await expect(page.getByRole('heading', { name: 'Serum rival', exact: true })).toBeVisible();

  workspace.role = 'editor';
  await page.reload();
  await page.getByRole('button', { name: 'Catat observasi listing' }).click();
  await page.getByRole('combobox', { name: 'Produk', exact: true }).selectOption('peer');
  await page.getByLabel('Varian pada listing').fill('Mini 10 ml');
  await page.getByLabel('Waktu pengamatan (waktu lokal perangkat)').fill('2026-01-10T10:00');
  await page.getByLabel('ID listing atau bukti').fill('SH-103');
  await page.getByLabel('Harga promo (IDR)').fill('28000');
  await page.getByRole('button', { name: 'Simpan observasi' }).click();
  await expect(page.getByText(/Observasi tersimpan/)).toBeVisible();
  expect(observation).toMatchObject({ kind: 'peer', product_id: peer.product_id, source_reference: 'SH-103', promo_price: '28000', packaging: null });
});
