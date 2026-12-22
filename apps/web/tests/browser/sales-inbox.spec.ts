import { expect, test } from '@playwright/test';

const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated' };
const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
  dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
const taskId = '00000000-0000-4000-8000-000000000003';
const storeId = '00000000-0000-4000-8000-000000000004';
const assigneeId = '00000000-0000-4000-8000-000000000005';

test('assigns a conversation to an eligible Sales Admin', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const ownerWorkspace = { ...workspace, role: 'owner' };
  let assigned = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { items: [], unread: 0 } });
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [ownerWorkspace] });
    if (url.pathname === root) return route.fulfill({ json: ownerWorkspace });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/assignment-options')) return route.fulfill({ json: [
      { store_id: storeId, store_name: 'Toko A', assignee_id: assigneeId, assignee_name: 'Rina' },
    ] });
    if (url.pathname.endsWith('/assignment')) {
      expect(route.request().method()).toBe('PUT');
      expect(route.request().postDataJSON()).toEqual({ revision: 0, store_id: storeId, assignee_id: assigneeId });
      assigned = true;
      return route.fulfill({ json: { id: taskId, revision: 1 } });
    }
    if (url.pathname.endsWith('/discovery')) {
      const assignment = !assigned ? null : {
        id: taskId, store_id: storeId, store_name: 'Toko A', assignee_id: assigneeId, assignee_name: 'Rina', revision: 1, status: 'assigned',
      };
      return route.fulfill({ json: {
        filters: { terms: '', exclude: '', from: '', through: '', platform: '', intent: '', matching: 'alias', assignment_status: '' },
        method: 'fixture', page: 1,
        result: { run, total: 1, records: [{
          id: 1, platform: 'x', happened_on: '2026-01-13', body: 'Spill link ukuran kecil', quote_match: true,
          intent: 'purchase', cue: 'spill link', intent_revision: 0, candidates: [], assignment,
        }] },
      } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  const assignment = page.getByRole('region', { name: 'Assignment Status' });
  await expect(assignment.getByText('Belum ditugaskan')).toBeVisible();
  await assignment.getByLabel('Petugas dan toko').selectOption(`${storeId}/${assigneeId}`);
  await assignment.getByRole('button', { name: 'Tugaskan' }).click();
  await expect(assignment.getByText('Ditugaskan', { exact: true })).toBeVisible();
  await expect(assignment.getByRole('paragraph').filter({ hasText: 'Rina · Toko A' })).toBeVisible();
});

test('shows assigned conversation and removes it when its source or grant is withdrawn', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const summary = { id: taskId, store_id: storeId, store_name: 'Toko A', status: 'assigned', revision: 1,
    updated_at: '2026-01-14T07:00:00Z', platform: 'x', happened_on: '2026-01-13', product_name: 'Tabir Surya' };
  let revoked = false;
  const reminder = '00000000-0000-4000-8000-000000000031';
  let readAt: string | null = null;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { items: [], unread: 0 } });
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: assigneeId, display_name: 'Rina' } });
    if (url.pathname === '/api/workspaces/sales-inbox') return route.fulfill({ json: [workspace] });
    if (url.pathname === `${root}/sales-reminders`) return route.fulfill({ json: { next: null, items: revoked ? [] : [{
      id: reminder, kind: 'sales_task', subject_id: taskId, due_at: '2026-01-14T07:00:00Z',
      created_at: '2026-01-14T07:00:00Z', read_at: readAt, details: { product: 'Tabir Surya', store: 'Toko A' },
    }] } });
    if (url.pathname === `${root}/sales-reminders/${reminder}/read`) {
      expect(route.request().method()).toBe('PUT');
      readAt = '2026-01-14T07:05:00Z';
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === `${root}/assigned-tasks`) return route.fulfill({ json: { total: revoked ? 0 : 1, items: revoked ? [] : [summary] } });
    if (url.pathname === `${root}/assigned-tasks/${taskId}`) {
      if (revoked) return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: { ...summary, body: 'Spill link ukuran kecil', source_url: 'https://example.test/mention',
        candidates: [{ sku: 'MINI-A', variant_name: 'Mini' }] } });
    }
    throw new Error(`Unexpected workspace access from Sales Admin Inbox: ${url.pathname}`);
  });
  const path = `/sales-inbox?workspace=${workspace.id}&task=${taskId}`;
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Sales Admin Inbox' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pengingat tugas' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buka tugas' })).toHaveAttribute('href', path);
  await page.getByRole('button', { name: /Tandai dibaca/ }).click();
  await expect(page.getByRole('button', { name: /Tandai dibaca/ })).toHaveCount(0);
  await expect(page.getByText('Spill link ukuran kecil')).toBeVisible();
  await expect(page.getByText('MINI-A')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buka sumber asli' })).toHaveAttribute('href', 'https://example.test/mention');
  revoked = true;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Tugas sudah dialihkan atau izin sumber tidak tersedia.');
  await expect(page.getByText('Spill link ukuran kecil')).toHaveCount(0);
  await expect(page.getByText('MINI-A')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Pengingat tugas' })).toHaveCount(0);
});

test('lets an owner grant and revoke store access for a Viewer', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const owned = { ...workspace, role: 'owner' };
  let grantActive = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: { items: [], unread: 0 } });
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: { id: 'owner', display_name: 'Owner' } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [owned] });
    if (url.pathname === root) return route.fulfill({ json: owned });
    if (url.pathname === `${root}/members`) return route.fulfill({ json: [
      { user_id: assigneeId, role: 'viewer', display_name: 'Rina', email: '' },
    ] });
    if (url.pathname === `${root}/stores`) return route.fulfill({ json: [{ id: storeId, name: 'Toko A', status: 'active' }] });
    if (url.pathname === `${root}/members/store-grants`) return route.fulfill({ json: grantActive ? [
      { user_id: assigneeId, store_id: storeId, store_name: 'Toko A' },
    ] : [] });
    if (url.pathname === `${root}/members/${assigneeId}/store-grants/${storeId}`) {
      const method = route.request().method();
      expect(method).toBe(grantActive ? 'DELETE' : 'PUT');
      grantActive = method === 'PUT';
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/?workspace=${workspace.id}`);
  await page.getByRole('combobox', { name: 'Anggota', exact: true }).selectOption(assigneeId);
  await page.getByRole('combobox', { name: 'Toko', exact: true }).selectOption(storeId);
  await page.getByRole('button', { name: 'Beri akses toko' }).click();
  const revoke = page.getByRole('button', { name: 'Cabut akses Toko A untuk Rina' });
  await expect(revoke).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beri akses toko' })).toBeDisabled();
  await revoke.click();
  await expect(revoke).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Beri akses toko' })).toBeEnabled();
});
