import { expect, test } from '@playwright/test';

test('previews and pauses a monitor, then reads evidence from an in-app alert', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Monitor test', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'owner' };
  const product = { id: '00000000-0000-4000-8000-000000000002', name: 'Parfum Mini' };
  const recipient = { id: '00000000-0000-4000-8000-000000000003', name: 'Rina' };
  const alert = '00000000-0000-4000-8000-000000000004';
  const waiting = '00000000-0000-4000-8000-000000000006';
  const run = { id: '00000000-0000-4000-8000-000000000005', from_date: '2026-01-14', through_date: '2026-01-20',
    timezone: workspace.timezone, dataset_mode: workspace.dataset_mode };
  const occurrence = '2026-01-21T02:00:00Z';
  const root = `/api/workspaces/${workspace.id}`;
  let monitor: { id: string; status: string; revision: number; next_at: string | null; email_enabled: boolean } | undefined;
  let readAt: string | null = null;
  let cancelled = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: recipient.id, display_name: recipient.name } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === root) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/monitors/preview')) {
      expect(route.request().postDataJSON()).toMatchObject({ name: 'Pantau varian mini', product_id: product.id, threshold_bps: 2500,
        local_time: '09:00', weekday: 3, email_enabled: true, recipients: [recipient.id] });
      return route.fulfill({ json: { next: [occurrence] } });
    }
    if (url.pathname.endsWith('/monitors')) {
      if (route.request().method() === 'POST') {
        monitor = { ...route.request().postDataJSON(), status: 'active', revision: 1, next_at: occurrence, product_name: product.name };
        return route.fulfill({ json: { id: monitor?.id } });
      }
      return route.fulfill({ json: { items: monitor ? [monitor] : [], products: [product], recipients: [recipient], timezone: workspace.timezone, email_available: true } });
    }
    if (monitor && url.pathname.endsWith(`/monitors/${monitor.id}/email`)) {
      expect(route.request().postDataJSON()).toEqual({ enabled: false });
      monitor = { ...monitor, email_enabled: false };
      return route.fulfill({ status: 204 });
    }
    if (monitor && url.pathname.endsWith(`/monitors/${monitor.id}/state`)) {
      expect(route.request().postDataJSON()).toEqual({ action: 'pause', revision: 1 });
      monitor = { ...monitor, status: 'paused', revision: 2, next_at: null };
      return route.fulfill({ status: 204 });
    }
    if (monitor && url.pathname.endsWith(`/monitors/${monitor.id}/checks`)) {
      return route.fulfill({ json: { items: [
        { id: waiting, scheduled_at: occurrence, finished_at: cancelled ? occurrence : null,
          status: cancelled ? 'cancelled' : 'queued', reason: cancelled ? 'cancelled' : null, snapshot_pending: !cancelled, delivered_count: 0 },
        { id: alert, scheduled_at: occurrence, finished_at: occurrence, status: 'alert', reason: 'condition_met', delivered_count: 1, email_delivery: { sent: 1 } },
      ], next: null } });
    }
    if (url.pathname.endsWith(`/monitor-checks/${waiting}/cancel`)) {
      expect(route.request().method()).toBe('PUT');
      cancelled = true;
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith('/monitor-notifications')) {
      return route.fulfill({ json: { items: [{ id: alert, status: 'alert', name: 'Pantau varian mini', created_at: occurrence, read_at: readAt,
        run_id: run.id, timezone: run.timezone, metric: 'mini_demand_share', product_id: product.id, platform: 'x',
        numerator: 1, denominator: 2, threshold_bps: 2500 }], next: null } });
    }
    if (url.pathname.endsWith(`/monitor-notifications/${alert}/read`)) {
      readAt = occurrence;
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith('/evidence')) {
      expect(url.pathname).toContain(run.id);
      expect(url.searchParams.get('aspect')).toBe('demand-mini');
      expect(url.searchParams.get('product')).toBe(product.id);
      return route.fulfill({ json: { run, total: 1, next: null, rating_distribution: {}, records: [{
        id: 1, kind: 'mention', platform: 'x', reference: 'mini', happened_on: run.through_date, source_revision: 1, body: 'Ada ukuran mini?',
      }] } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(`/reports?workspace=${workspace.id}&tab=monitoring`);
  await page.getByRole('button', { name: 'Buat jadwal' }).click();
  await page.getByLabel('Nama jadwal').fill('Pantau varian mini');
  await page.getByLabel('Produk pemantauan').selectOption(product.id);
  await page.getByLabel('Ambang minimum (%)', { exact: true }).fill('25');
  await page.getByLabel('Frekuensi').selectOption('3');
  await page.getByLabel('Kirim juga ke email terverifikasi').check();
  await page.getByRole('button', { name: 'Pratinjau jadwal' }).click();
  await expect(page.getByRole('list', { name: 'Waktu pemeriksaan berikutnya' })).toContainText('09.00');
  await page.getByRole('button', { name: 'Simpan jadwal' }).click();
  await expect(page.getByText('Pantau varian mini', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Matikan email' }).click();
  await expect(page.getByRole('button', { name: 'Aktifkan email' })).toBeVisible();
  await page.getByRole('button', { name: 'Riwayat pemeriksaan' }).click();
  await expect(page.getByText(/Menyiapkan snapshot/)).toBeVisible();
  await page.getByRole('button', { name: 'Batalkan pemeriksaan' }).click();
  await expect(page.getByText(/· Dibatalkan/)).toBeVisible();
  await expect(page.getByText('Notifikasi terkirim ke 1 penerima.')).toBeVisible();
  await expect(page.getByText('Email · 1 diterima server email')).toBeVisible();
  await page.getByRole('button', { name: 'Jeda', exact: true }).click();
  await expect(page.getByText('Dijeda', { exact: true })).toBeVisible();
  await page.goto(`/reports?workspace=${workspace.id}&tab=notifications&notification=${alert}`);
  await expect(page.getByRole('button', { name: 'Semua notifikasi' })).toBeVisible();
  await page.getByRole('button', { name: 'Buka bukti' }).click();
  await expect(page.getByRole('dialog').getByText('Ada ukuran mini?')).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('button', { name: 'Tandai dibaca' }).click();
  await expect(page.getByText('Belum dibaca')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Pantau varian mini', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tandai dibaca' })).toHaveCount(0);
});
