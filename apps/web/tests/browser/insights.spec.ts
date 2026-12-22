import { expect, test } from '@playwright/test';

test('previews a scoped insight, saves it across reloads, and blocks withdrawn evidence', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Insights', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'editor' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'combined', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14', model_version: 'deterministic-sql-v1',
    voice_version: 'id-phrase-rules-v1', intelligence_version: 'id-needs-v1' };
  const product = { product_id: '00000000-0000-4000-8000-000000000003', name: 'Parfum Mini', category: 'Parfum', revision: 1 };
  const store = { store_id: '00000000-0000-4000-8000-000000000004', name: 'Toko A', platform: 'shopee' };
  const alternate = { store_id: '00000000-0000-4000-8000-000000000005', name: 'Toko B', platform: 'shopee' };
  const configuration = { template: 'product-complaints', product: product.product_id, kind: 'review', platform: 'shopee', store: store.store_id };
  const sample = { kind: 'review', product: product.product_id, platform: 'shopee', store: store.store_id };
  const report = { run, configuration, product, store, competitor: null, version: 'sql-insights-v1', status: 'ready',
    observation: 'Keluhan eksplisit dalam ulasan.', hypothesis: 'Ukuran mungkin memengaruhi ekspektasi.',
    suggested_test: 'Periksa informasi ukuran.', indicator: 'Pantau proporsi keluhan ukuran.',
    metrics: [{ label: 'Keluhan ukuran', numerator: 1, denominator: 2,
      evidence: { ...sample, aspect: 'size-negative' }, sample_evidence: sample }],
  };
  const created = '2026-01-14T12:00:00Z';
  let savedId = '';
  let withdrawn = false;
  let askCalls = 0;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', email: 'editor@example.test', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { combined: run.id } } });
    if (url.pathname.endsWith('/ask')) {
      if (withdrawn) return route.fulfill({ status: 404, json: {} });
      askCalls++;
      const body = route.request().postDataJSON();
      expect(body.configuration).toEqual({ ...configuration, store: alternate.store_id });
      if (askCalls === 2) expect(body.previous).toEqual({ section: 'hypothesis', topic: 'size' });
      return route.fulfill({ json: {
        provider_status: 'unavailable',
        focus: { section: askCalls === 1 ? 'hypothesis' : 'evidence', topic: 'size' },
        report: { ...report, store: alternate, configuration: body.configuration,
          metrics: [{ ...report.metrics[0], denominator: 1, evidence: { ...report.metrics[0].evidence, store: alternate.store_id },
            sample_evidence: { ...sample, store: alternate.store_id } }] },
      } });
    }
    if (url.pathname.endsWith('/classification')) return route.fulfill({ json: { enabled: false, job: null, counts: [] } });
    if (url.pathname.endsWith('/insights')) {
      if (!url.searchParams.has('template')) return route.fulfill({ json: { run, products: [product], stores: [store, alternate], competitors: [] } });
      expect(Object.fromEntries(url.searchParams)).toEqual(configuration);
      if (route.request().method() === 'POST') {
        savedId = route.request().postDataJSON().id;
        expect(savedId).toBeTruthy();
        return route.fulfill({ json: { id: savedId, created_at: created, report } });
      }
      return route.fulfill({ json: report });
    }
    if (url.pathname.endsWith('/saved-insights')) return route.fulfill({ json: { next: null,
      items: savedId ? [{ id: savedId, run_id: run.id, product: withdrawn ? null : product.name, version: report.version,
        template: configuration.template, from_date: run.from_date, through_date: run.through_date,
        dataset_mode: run.dataset_mode, accessible: !withdrawn, created_at: created }] : [],
    } });
    if (url.pathname.endsWith(`/saved-insights/${savedId}`)) {
      return withdrawn ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ json: { id: savedId, created_at: created, report } });
    }
    if (url.pathname.endsWith('/evidence')) {
      expect(url.searchParams.get('product')).toBe(product.product_id);
      const selectedStore = url.searchParams.get('store');
      expect([store.store_id, alternate.store_id]).toContain(selectedStore);
      const aspect = url.searchParams.get('aspect');
      if (aspect) expect(aspect).toBe('size-negative');
      return route.fulfill({ json: { run, total: aspect || selectedStore === alternate.store_id ? 1 : 2, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'review', platform: 'shopee', reference: 'review-1', happened_on: '2026-01-10',
        body: 'Ukurannya terlalu kecil.', source_revision: 1,
      }] } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/insights?workspace=${workspace.id}&product=${product.product_id}`);
  await expect(page.getByRole('heading', { name: 'AI Insights', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Marketplace' }).selectOption('shopee');
  await page.getByRole('combobox', { name: 'Toko', exact: true }).selectOption(store.store_id);
  await page.getByRole('button', { name: 'Hitung pratinjau' }).click();
  await expect(page.getByRole('cell', { name: '1 / 2 50%' })).toBeVisible();
  await page.getByRole('button', { name: 'Bukti temuan' }).click();
  await expect(page.getByRole('dialog').getByText('1 bukti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('button', { name: 'Bukti sampel' }).click();
  await expect(page.getByRole('dialog').getByText('2 bukti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  const parentURL = page.url();
  await page.getByRole('button', { name: 'Ask AI', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Ask AI', exact: true });
  await ask.getByRole('button', { name: '@ Konteks' }).click();
  await ask.getByRole('combobox', { name: 'Toko di panel' }).selectOption(alternate.store_id);
  const question = ask.getByLabel('Pertanyaan tentang hasil ini');
  await question.fill('Kenapa ukuran dikeluhkan?');
  await ask.getByRole('button', { name: 'Kirim pertanyaan' }).click();
  await expect(ask.getByText('Keluhan ukuran · 1 / 1', { exact: true })).toBeVisible();
  await expect(ask.getByText('Provider belum merespons. Metrik snapshot tetap tersedia.')).toBeVisible();
  await question.fill('Buka bukti yang tadi.');
  await ask.getByRole('button', { name: 'Kirim pertanyaan' }).click();
  const second = ask.getByRole('listitem').filter({ hasText: 'Buka bukti yang tadi.' });
  await second.getByRole('button', { name: 'Bukti temuan' }).click();
  await expect(page.getByRole('dialog', { name: /Evidence · Keluhan ukuran/ }).getByText('1 bukti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await ask.getByRole('button', { name: 'Tutup Ask AI' }).click();
  expect(page.url()).toBe(parentURL);
  await expect(page.getByRole('combobox', { name: 'Toko', exact: true })).toHaveValue(store.store_id);
  await expect(page.getByRole('cell', { name: '1 / 2 50%' })).toBeVisible();
  await page.getByRole('button', { name: 'Simpan hasil' }).click();
  await page.waitForURL((url) => url.searchParams.get('result') === savedId);
  await page.reload();
  await expect(page.getByRole('cell', { name: '1 / 2 50%' })).toBeVisible();
  await expect(page.getByText('2026-01-08 – 2026-01-14 · sql-insights-v1 · simulated', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ask AI', exact: true }).click();
  await expect(ask.getByText(/Parfum Mini · Toko A · Shopee/)).toBeVisible();
  withdrawn = true;
  await ask.getByLabel('Pertanyaan tentang hasil ini').fill('Buka bukti ukuran.');
  await ask.getByRole('button', { name: 'Kirim pertanyaan' }).click();
  await expect(ask.getByRole('alert')).toHaveText('Run atau bukti sumber sudah tidak tersedia.');
  await expect(ask.getByText('Keluhan ukuran · 1 / 2', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText('Hasil atau bukti sumber sudah tidak tersedia.');
  await page.getByRole('button', { name: 'Kembali ke hasil tersimpan' }).click();
  await expect(page.getByText('Product Complaints · Bukti sumber sudah tidak tersedia')).toBeVisible();
});

test('requires owner consent, preserves preview on failure, and opens model evidence after retry', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Insights', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14', model_version: 'deterministic-sql-v1' };
  const product = { product_id: '00000000-0000-4000-8000-000000000003', name: 'Parfum Mini', category: 'Parfum', revision: 1 };
  let execution = 0;
  const path = `/api/workspaces/${workspace.id}`;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', email: 'owner@example.test', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === path) return route.fulfill({ json: workspace });
    if (url.pathname === `${path}/analysis-runs`) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/insights')) {
      return route.fulfill({ json: { run, products: [product], stores: [], competitors: [] } });
    }
    if (url.pathname.endsWith('/classification')) {
      if (route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toEqual({ acknowledge: true, execution });
        execution++;
        return route.fulfill({ status: 202, json: { execution } });
      }
      const job = execution ? {
        execution, model: 'fixture-model', prompt_version: 'indonesian-voice-v1', taxonomy_version: 'voice-v1',
        status: execution === 1 ? 'failed' : 'completed', eligible: 1, candidates: 2, processed: execution === 1 ? 0 : 1,
        failure_code: execution === 1 ? 'provider_unavailable' : null,
      } : null;
      return route.fulfill({ json: {
        enabled: true, job, counts: execution === 2 ? [{ dimension: 'sentiment', label: 'positive', records: 1 }] : [],
      } });
    }
    if (url.pathname.endsWith('/evidence')) {
      expect(url.searchParams.get('aspect')).toBe('model-sentiment-positive');
      return route.fulfill({ json: { run, total: 1, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'mention', platform: 'x', reference: 'mention-1', happened_on: '2026-01-10',
        body: 'Nggak bocor kok.', source_revision: 1,
        model_labels: { sentiment: 'positive', topics: ['packaging'], aspects: ['leak'], needs: [] },
      }] } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/insights?workspace=${workspace.id}&run=${run.id}&mode=market`);
  const consent = page.getByRole('checkbox', { name: /Saya berwenang/ });
  const start = page.getByRole('button', { name: 'Mulai klasifikasi' });
  await expect(start).toBeDisabled();
  await consent.check();
  await start.click();
  await expect(page.getByText(/Provider gagal memproses sampel/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hitung pratinjau' })).toBeEnabled();
  const retry = page.getByRole('button', { name: 'Ulangi klasifikasi' });
  await expect(retry).toBeDisabled();
  await consent.check();
  await retry.click();
  await expect(page.getByText(/1 dari 2 percakapan dan ulasan diproses/)).toBeVisible();
  await page.getByRole('button', { name: 'Positif · 1' }).click();
  const proof = page.getByRole('dialog', { name: /Evidence · Sentimen · Positif/ });
  await expect(proof.getByText('1 bukti', { exact: true })).toBeVisible();
  await expect(proof.getByText('Nggak bocor kok.')).toBeVisible();
  await expect(proof.getByText('Label model · Positif · Kemasan · Kebocoran')).toBeVisible();
});
