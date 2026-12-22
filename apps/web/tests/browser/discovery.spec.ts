import { expect, test } from '@playwright/test';

test('searches the authorized snapshot, edits interpreted filters, and refreshes a stale intent review', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'editor' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const product = '00000000-0000-4000-8000-000000000003';
  let revision = 0;
  let reason: string | null = null;
  let intent = 'purchase';
  let reviewCount = 0;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { items: [], unread: 0 } });
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/discovery/1/intent')) {
      const body = route.request().postDataJSON();
      reviewCount++;
      if (reviewCount === 1) {
        expect(body).toEqual({ intent: 'service', reason: 'Tanya pengiriman.', revision: 0 });
        revision = 1;
        intent = 'consideration';
        reason = 'Perlu konteks produk.';
        return route.fulfill({ status: 409, json: {} });
      }
      expect(body).toEqual({ intent: 'service', reason: 'Tanya pengiriman.', revision: 1 });
      revision++;
      intent = 'service';
      reason = 'Tanya pengiriman.';
      return route.fulfill({ json: { revision } });
    }
    if (url.pathname.endsWith('/discovery')) {
      const filters = {
        terms: '', exclude: '', from: '', through: '', platform: '', intent: '', include_inactive: false, matching: 'alias',
      };
      if (url.searchParams.has('q')) {
        expect(url.searchParams.get('q')).toBe('sunscreen mini minggu ini kecuali giveaway');
        Object.assign(filters, { terms: 'sunscreen mini', exclude: 'giveaway', from: '2026-01-12', through: '2026-01-14' });
      }
      if (url.searchParams.has('terms')) {
        expect(url.searchParams.get('terms')).toBe('sunscreen mini');
        expect(url.searchParams.get('exclude')).toBe('giveaway');
        expect(url.searchParams.get('from')).toBe('2026-01-11');
        expect(url.searchParams.get('matching')).toBe('keyword');
        Object.assign(filters, { terms: 'sunscreen mini', exclude: 'giveaway', from: '2026-01-11', through: '2026-01-14', matching: 'keyword' });
      }
      return route.fulfill({ json: {
        filters, method: 'discovery-keyword-alias-v1', page: 1,
        result: { total: 1, run, records: [{
          id: 1, platform: 'x', reference: 'mention-1', happened_on: '2026-01-13', published_at: null,
          source_url: 'https://example.test/mention-1', content_type: 'reply', thread_reference: 'thread-1',
          product_id: product, product_name: 'Tabir Surya', body: 'Spill link ukuran kecil dong', quote_match: false,
          intent, cue: 'spill link', review_reason: reason, intent_revision: revision,
          candidates: [{ sku: 'SUN-MINI', store_name: 'Toko A', variant_name: 'Mini 15 ml' }],
        }] },
      } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  await expect(page.getByRole('heading', { name: 'Customer Discovery' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Cari pertanyaan pelanggan' }).fill('sunscreen mini minggu ini kecuali giveaway');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.getByLabel('Dari tanggal')).toHaveValue('2026-01-12');
  await expect(page.getByLabel('Kecualikan frasa')).toHaveValue('giveaway');
  await expect(page.getByText('SUN-MINI', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buka sumber asli' })).toHaveAttribute('href', 'https://example.test/mention-1');
  await page.getByLabel('Dari tanggal').fill('2026-01-11');
  await page.getByLabel('Pencocokan').selectOption('keyword');
  await page.getByRole('button', { name: 'Terapkan filter' }).click();
  await expect(page.getByLabel('Pencocokan')).toHaveValue('keyword');
  await page.getByLabel('Koreksi Buying Intent').selectOption('service');
  await page.getByRole('textbox', { name: 'Alasan koreksi' }).fill('Tanya pengiriman.');
  await page.getByRole('button', { name: 'Simpan koreksi' }).click();
  await expect(page.getByRole('alert')).toContainText('Petugas lain sudah memperbarui klasifikasi');
  await expect(page.getByText('Alasan koreksi · Perlu konteks produk.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Simpan koreksi' })).toBeDisabled();
  await page.getByRole('button', { name: 'Gunakan revisi terbaru' }).click();
  await page.getByLabel('Koreksi Buying Intent').selectOption('service');
  await page.getByRole('textbox', { name: 'Alasan koreksi' }).fill('Tanya pengiriman.');
  await page.getByRole('button', { name: 'Simpan koreksi' }).click();
  await expect(page.getByText('Alasan koreksi · Tanya pengiriman.')).toBeVisible();
});
