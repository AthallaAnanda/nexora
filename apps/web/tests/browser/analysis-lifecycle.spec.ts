import { expect, test } from '@playwright/test';

test('previews effective dates and manages quota, cancellation, and retries in the library', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Analysis jobs', timezone: 'Asia/Jakarta', dataset_mode: 'simulated', role: 'editor' };
  const dates = { from_date: '2026-01-08', through_date: '2026-01-14', timezone: workspace.timezone };
  const runs: { id: string; status: 'queued' | 'failed' | 'cancelled' | 'completed'; execution: number; failure_code: string | null }[] = [];
  let completes = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'editor', email: 'editor@example.test', display_name: 'Editor' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (url.pathname === `/api/workspaces/${workspace.id}`) return route.fulfill({ json: workspace });
    if (url.pathname.endsWith('/analysis-runs/period')) {
      return route.fulfill({ json: { ...dates, period: url.searchParams.get('period') } });
    }
    if (url.pathname.endsWith('/analysis-runs')) {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        expect(body).toMatchObject({ scope: 'combined', period: '7d', from_date: dates.from_date, through_date: dates.through_date });
        const run = { id: body.id, status: runs.length === 0 ? 'queued' as const : 'failed' as const, execution: 1,
          failure_code: runs.length === 0 ? null : 'aggregation_failed' };
        runs.unshift(run);
        return route.fulfill({ status: 202, json: { id: run.id, ...dates, period: '7d' } });
      }
      if (completes && runs[0]?.execution === 2) runs[0].status = 'completed';
      const base = { ...dates, scope: 'combined', relative_period: '7d', dataset_mode: workspace.dataset_mode,
        model_version: 'deterministic-sql-v1', created_at: '2026-01-14T12:00:00Z', completed_at: null };
      const finished = runs.find((run) => run.status === 'completed');
      return route.fulfill({ json: {
        runs: runs.map((run) => ({ ...base, ...run })), active: finished ? { combined: finished.id } : {},
        quota: { month: '2026-01-01', capacity: 1, used: finished ? 1 : 0, reserved: runs.filter((run) => run.status === 'queued').length },
      } });
    }
    if (url.pathname.endsWith('/cancel')) {
      const run = runs[0];
      expect(url.pathname).toContain(run.id);
      expect(url.searchParams.get('execution')).toBe('1');
      run.status = 'cancelled';
      return route.fulfill({ json: { status: 'cancelled' } });
    }
    if (url.pathname.endsWith('/retry')) {
      const run = runs[0];
      expect(url.pathname).toContain(run.id);
      expect(route.request().postDataJSON()).toEqual({ execution: 1 });
      run.execution = 2;
      run.status = 'queued';
      run.failure_code = null;
      return route.fulfill({ status: 202, json: { id: run.id, execution: 2 } });
    }
    if (url.pathname.endsWith('/insights')) {
      expect(url.pathname).toContain(runs[0].id);
      return route.fulfill({ json: { run: { ...dates, scope: 'combined' }, products: [], competitors: [], stores: [] } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/insights?workspace=${workspace.id}`);
  await page.getByRole('button', { name: 'Buat run baru' }).click();
  const period = page.getByRole('combobox', { name: 'Periode run baru' });
  await period.selectOption('custom');
  await expect(page.getByRole('button', { name: 'Ajukan run' })).toBeDisabled();
  expect(runs).toHaveLength(0);
  await period.selectOption('7d');
  await expect(page.getByText('Tanggal efektif 2026-01-08 – 2026-01-14 · Asia/Jakarta')).toBeVisible();
  await page.getByRole('button', { name: 'Ajukan run' }).click();
  await expect(page.getByText(/0 selesai dari 1 · 1 dicadangkan/)).toBeVisible();
  await page.getByRole('button', { name: 'Batalkan run' }).click();
  await expect(page.getByText(/0 selesai dari 1 · 0 dicadangkan/)).toBeVisible();
  await page.getByRole('button', { name: 'Buat run baru' }).click();
  await page.getByRole('button', { name: 'Ajukan run' }).click();
  await expect(page.getByText('Perhitungan gagal. Ulangi dengan snapshot yang sama.')).toBeVisible();
  const failedId = runs[0].id;
  await page.getByRole('button', { name: 'Ulangi run' }).click();
  await expect(page.getByText('Percobaan 2')).toBeVisible();
  expect(runs[0].id).toBe(failedId);
  completes = true;
  await expect(page.getByText(/1 selesai dari 1 · 0 dicadangkan/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pilih template dan cakupan' })).toBeVisible();
});
