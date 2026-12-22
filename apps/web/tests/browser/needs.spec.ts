import { expect, test } from '@playwright/test';
import type { components } from '../../src/api/schema';

test('keeps conversation overlap unique and preserves demand when aspect reviews are insufficient', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Nexora Parfum', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'editor' };
  const product = '00000000-0000-4000-8000-000000000003';
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'combined', status: 'completed',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const quote = 'Mau coba dulu buat dibawa traveling.';
  const negative = 'Ukurannya terlalu kecil.';
  type Opportunity = components['schemas']['AnalysisOpportunity'];
  const events: (Opportunity['events'][number] & { amount: string; platform: string })[] = [];
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', email: 'editor@example.test', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { combined: run.id } } });
    if (url.pathname.endsWith('/opportunity-priorities')) {
      const candidates = events.filter((entry) => ['save_candidate', 'monitor', 'resume_review'].includes(entry.action));
      const items = candidates.filter((entry, index) => candidates.findIndex((other) =>
        other.amount === entry.amount && other.platform === entry.platform) === index).map((entry) => {
        const scope = events.filter((event) => event.amount === entry.amount && event.platform === entry.platform);
        const estimate = scope.find((event) => event.action === 'save_candidate');
        const priority = scope.find((event) => event.action === 'prioritize' || event.action === 'restore_priority');
        const monitored = scope.find((event) => event.action === 'monitor' || event.action === 'resume_review')?.action === 'monitor';
        return {
          id: entry.id, product_id: product, product_name: 'Parfum Mini', amount_ml: entry.amount,
          filters: { review_platform: entry.platform }, effort: estimate?.effort ?? null, effort_reason: estimate?.reason ?? null,
          monitored, monitor_reason: monitored ? scope.find((event) => event.action === 'monitor')?.reason : null,
          override_reason: priority?.action === 'prioritize' ? priority.reason : null,
          sample_count: 300, demand_count: 36, independent_sources: entry.amount === '10' ? 2 : 1,
          latest_evidence_at: '2026-01-11T12:00:00Z', concentrated: false,
          status: entry.amount === '10' ? 'sku-matched' : 'complete-no-match', bucket: monitored ? 'monitor' : 'ready',
        };
      }).sort((a, b) => Number(!!b.override_reason) - Number(!!a.override_reason) || b.independent_sources - a.independent_sources);
      return route.fulfill({ json: { items } });
    }
    if (url.pathname.endsWith('/opportunity')) {
      const amount = url.searchParams.get('amount_ml') ?? '';
      const platform = url.searchParams.get('review_platform') ?? '';
      if (route.request().method() === 'POST') {
        const { id, action, reason, effort } = route.request().postDataJSON();
        expect(url.searchParams.get('product')).toBe(product);
        events.unshift({ id, action, reason, effort, amount, platform, created_at: '2026-01-11T12:00:00Z' });
      }
      const scoped = events.filter((event) => event.amount === amount && (event.action === 'confirm_catalog' || event.platform === platform));
      const status = amount === '10' ? 'sku-matched' : amount === '15' ? 'ambiguous-pair' :
        amount === '25' ? 'partial-import' : amount === '20' ?
          (scoped.some((event) => event.action === 'confirm_catalog') ? 'complete-no-match' : 'partial-import') : null;
      const listing = { listing_id: 'listing', sku: amount === '15' ? 'B15' : 'M10', listing_revision: 1,
        variant_name: 'Parfum', variant_revision: 1, listing_reference: 'listing-123', source_revision: 1,
        store_name: 'Toko B', platform: 'shopee', match: amount === '15' ? 'check' : 'exact',
        packaging: { amount_per_unit: amount, unit: 'ml', units_per_pack: amount === '15' ? 2 : 1, concentration: 'EdP', tester: false },
      };
      const monitoring = events.find((event) => event.action !== 'confirm_catalog');
      return route.fulfill({ json: {
        version: 'catalog-review-v1', status, can_confirm: amount === '20', unverified_listings: false,
        stores: amount ? [{ store_id: 'store-b', store_name: 'Toko B', platform: 'shopee',
          status: amount === '25' ? 'failed' : 'ready', synced_at: null }] : [],
        listings: amount === '10' || amount === '15' ? [listing] : [],
        events: scoped,
        monitor_list: monitoring?.action === 'monitor' ? [{ ...monitoring, product_id: product, product_name: 'Parfum Mini',
          amount_ml: monitoring.amount, filters: { review_platform: monitoring.platform } }] : [],
      } });
    }
    if (url.pathname.endsWith('/needs')) {
      const noReviews = url.searchParams.get('review_platform') === 'tokopedia';
      const filtered = url.searchParams.get('product') === product;
      return route.fulfill({ json: {
        run, rule_version: 'id-needs-v1', catalog_connected: false, rules: [],
        product_options: [{ product_id: product, name: 'Parfum Mini', category: 'Parfum' }],
        mentions: { total: 300, mini: 36, labeled: 1, overlap: 1 },
        segments: [{ id: 'need-travel', count: 1, quote }, { id: 'need-trial', count: 1, quote }],
        reviews: filtered ? { total: noReviews ? 0 : 100, classified: noReviews ? 0 : 60,
          positive: noReviews ? 0 : 48, negative: noReviews ? 0 : 8, neutral: noReviews ? 0 : 4, conflicting: 0 } : null,
        coverage: [{ kind: 'mention', platform: 'x', total: 300 },
          ...(!noReviews && filtered ? [{ kind: 'review', platform: 'shopee', total: 100 }] : [])],
      } });
    }
    if (url.pathname.endsWith('/evidence')) {
      const review = url.searchParams.get('kind') === 'review';
      expect(url.searchParams.get('aspect')).toBe(review ? 'size-negative' : 'need-overlap');
      if (review) expect(url.searchParams.get('product')).toBe(product);
      return route.fulfill({ json: { run, total: review ? 8 : 1, next: null, rating_distribution: {}, records: [{
        id: 1, kind: review ? 'review' : 'mention', platform: review ? 'shopee' : 'x', reference: 'sample',
        happened_on: '2026-01-10', body: review ? negative : quote, source_revision: 1,
      }] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto(`/audiences?workspace=${workspace.id}`);
  await expect(page.getByText('1 dari 300 percakapan unik berlabel kebutuhan.')).toBeVisible();
  await expect(page.getByText(quote, { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: /1 percakapan masuk ke beberapa kelompok/ }).click();
  await expect(page.getByRole('dialog').getByText('1 bukti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('link', { name: 'Buka Opportunity Discovery' }).click();
  await expect(page.getByRole('heading', { name: 'Opportunity Matrix' })).toBeVisible();
  await expect(page.getByText('Katalog belum terhubung pada run ini.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Produk sampel' }).selectOption(product);
  await expect(page.getByText('36 / 300 percakapan')).toBeVisible();
  await expect(page.getByText('48 / 60 ulasan aspek')).toBeVisible();
  await page.getByRole('button', { name: 'Bukti penyanggah (8)' }).click();
  await expect(page.getByRole('dialog').getByText(negative, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('combobox', { name: 'Marketplace ulasan' }).selectOption('tokopedia');
  await expect(page.getByText('36 / 300 percakapan')).toBeVisible();
  await expect(page.getByText(/Insufficient Data.*Belum ada ulasan aspek ukuran/)).toBeVisible();
  await expect(page.getByText('80%', { exact: true })).toHaveCount(0);

  const checkSize = async (amount: string) => {
    await page.getByLabel('Ukuran target satuan (ml)').fill(amount);
    await page.getByRole('button', { name: 'Periksa SKU' }).click();
  };
  await checkSize('10');
  await expect(page.getByRole('heading', { name: 'Ready to test', exact: true })).toBeVisible();
  await expect(page.getByText(/SKU M10/)).toBeVisible();
  await page.getByRole('button', { name: 'Simpan untuk prioritas' }).click();
  await page.getByRole('combobox', { name: 'Estimasi upaya uji' }).selectOption('low');
  await page.getByLabel('Alasan estimasi upaya').fill('Cukup ubah judul.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(page.getByRole('button', { name: 'Parfum Mini · 10 ml' })).toBeVisible();
  await checkSize('15');
  await expect(page.getByText('Pasangan varian ambigu', { exact: true })).toBeVisible();
  await expect(page.getByText(/2 × 15 ml/)).toBeVisible();
  await checkSize('25');
  await expect(page.getByText('Toko B · Impor gagal', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Konfirmasi kelengkapan katalog' })).toHaveCount(0);
  await checkSize('20');
  await expect(page.getByText(/Uji minat pada varian ukuran ini/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Konfirmasi kelengkapan katalog' }).click();
  await page.getByLabel('Dasar konfirmasi seluruh toko aktif').fill('Semua listing diperiksa.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(page.getByText(/Uji minat pada varian ukuran ini/)).toBeVisible();
  await page.getByRole('button', { name: 'Simpan untuk dipantau' }).click();
  await page.getByLabel('Alasan keputusan').fill('Tunggu sampel baru.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(page.getByRole('button', { name: 'Parfum Mini · 20 ml' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Marketplace ulasan' }).selectOption('');
  await page.getByRole('button', { name: 'Parfum Mini · 20 ml' }).click();
  await expect(page.getByRole('combobox', { name: 'Marketplace ulasan' })).toHaveValue('tokopedia');
  await page.getByRole('button', { name: 'Kembalikan ke review' }).click();
  await page.getByLabel('Alasan keputusan').fill('Sampel baru sudah diperiksa.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to test', exact: true })).toBeVisible();
  await expect(page.getByText('Belum ada peluang tersimpan yang perlu dipantau.')).toBeVisible();
  const ranked = page.getByRole('listitem').getByRole('button', { name: /^Parfum Mini ·/ });
  await expect(ranked).toHaveText(['Parfum Mini · 10 ml', 'Parfum Mini · 20 ml']);
  await page.getByRole('button', { name: 'Pindahkan ke urutan teratas' }).click();
  await page.getByLabel('Alasan keputusan').fill('Uji dengan jadwal terdekat.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(ranked).toHaveText(['Parfum Mini · 20 ml', 'Parfum Mini · 10 ml']);
  await expect(page.getByText(/Alasan prioritas manual.*jadwal terdekat/)).toBeVisible();
  await page.getByRole('button', { name: 'Gunakan urutan otomatis' }).click();
  await page.getByLabel('Alasan keputusan').fill('Jadwal sudah selesai.');
  await page.getByRole('button', { name: 'Simpan keputusan' }).click();
  await expect(ranked).toHaveText(['Parfum Mini · 10 ml', 'Parfum Mini · 20 ml']);
});
