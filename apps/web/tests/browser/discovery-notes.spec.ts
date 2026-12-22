import { expect, test } from '@playwright/test';

test('shares an internal note via @mention and clears only the recipient’s unread state', async ({ page }) => {
  test.skip(process.env.VITE_NEXORA_AUTH !== 'true', 'Requires the authenticated application route');
  const workspace = { id: '00000000-0000-4000-8000-000000000001', name: 'Discovery', timezone: 'Asia/Jakarta', dataset_mode: 'simulated' };
  const run = { id: '00000000-0000-4000-8000-000000000002', scope: 'market', status: 'completed', timezone: workspace.timezone,
    dataset_mode: workspace.dataset_mode, from_date: '2026-01-08', through_date: '2026-01-14' };
  const assignment = {
    id: '00000000-0000-4000-8000-000000000003', store_id: '00000000-0000-4000-8000-000000000004', store_name: 'Toko A',
    assignee_id: '00000000-0000-4000-8000-000000000005', assignee_name: 'Rina', revision: 1, status: 'assigned',
  };
  const editor = { id: '00000000-0000-4000-8000-000000000006', display_name: 'Dewi' };
  let actor = 'editor';
  let revoked = false;
  let created: { id: string; body: string } | undefined;
  let read = false;
  const createdAt = '2026-01-10T02:00:00Z';
  const body = 'Periksa ukuran Mini sebelum menindaklanjuti.';
  const fullNote = () => created ? {
    ...created, author_id: editor.id, author_name: editor.display_name, created_at: createdAt,
    mentions: [{ id: assignment.assignee_id, name: assignment.assignee_name }],
  } : null;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    const root = `/api/workspaces/${workspace.id}`;
    if (url.pathname.endsWith('/sales-reminders')) return route.fulfill({ json: { items: [], next: null } });
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: actor === 'editor'
      ? editor : { id: assignment.assignee_id, display_name: assignment.assignee_name } });
    if (url.pathname === '/api/workspaces') return route.fulfill({ json: [{ ...workspace, role: 'editor' }] });
    if (url.pathname === '/api/workspaces/sales-inbox') return route.fulfill({ json: [workspace] });
    if (url.pathname === root) return route.fulfill({ json: { ...workspace, role: 'editor' } });
    if (url.pathname.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [run], active: { market: run.id } } });
    if (url.pathname.endsWith('/discovery')) return route.fulfill({ json: {
      filters: { terms: '', exclude: '', from: '', through: '', platform: '', intent: '', matching: 'alias', assignment_status: '' },
      method: 'fixture', page: 1,
      result: { run, total: 1, records: [{
        id: 1, platform: 'x', happened_on: '2026-01-10', body: 'Spill link Mini', quote_match: true,
        intent: 'purchase', cue: 'spill link', intent_revision: 0, candidates: [], assignment,
      }] },
    } });
    if (url.pathname.endsWith('/assignment-options')) return route.fulfill({ json: [] });
    const summary = { id: assignment.id, store_id: assignment.store_id, store_name: assignment.store_name,
      status: assignment.status, revision: 1, updated_at: createdAt, platform: 'x', happened_on: '2026-01-10', product_name: 'Mini' };
    if (url.pathname.endsWith('/assigned-tasks')) return route.fulfill({ json: { total: revoked ? 0 : 1, items: revoked ? [] : [summary] } });
    if (url.pathname.endsWith(`/assigned-tasks/${assignment.id}`)) {
      return revoked ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ json: {
        ...summary, body: 'Spill link Mini', published_at: createdAt, candidates: [], first_response: null, source_url: null,
      } });
    }
    if (url.pathname.endsWith('/note-mentions')) return route.fulfill({ json: {
      unread: actor === 'sales' && created && !read && !revoked ? 1 : 0,
      items: actor === 'sales' && created && !revoked ? [{
        id: created.id, task_id: assignment.id, excerpt: body, author_name: editor.display_name, created_at: createdAt,
        store_name: assignment.store_name, read_at: read ? createdAt : null,
      }] : [],
    } });
    if (url.pathname.endsWith(`/conversation-tasks/${assignment.id}/notes`)) {
      if (revoked) return route.fulfill({ status: 404, json: {} });
      if (route.request().method() === 'POST') {
        const draft = route.request().postDataJSON();
        expect(actor).toBe('editor');
        expect(draft.body).toBe(body);
        expect(draft.mentions).toEqual([assignment.assignee_id]);
        created = { id: draft.id, body: draft.body };
        return route.fulfill({ json: fullNote() });
      }
      const focus = url.searchParams.get('focus');
      if (focus) expect(focus).toBe(created?.id);
      return route.fulfill({ json: {
        notes: created && !focus ? [fullNote()] : [], focused: focus ? fullNote() : null, next: null,
        recipients: actor === 'editor' ? [{ id: assignment.assignee_id, name: assignment.assignee_name }] : [{ id: editor.id, name: editor.display_name }],
      } });
    }
    if (url.pathname.endsWith('/read')) {
      expect(actor).toBe('sales');
      expect(url.pathname).toContain(`/notes/${created?.id}/read`);
      read = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/discovery?workspace=${workspace.id}&mode=market`);
  await page.getByRole('button', { name: 'Catatan internal', exact: true }).click();
  await page.getByLabel('Tulis catatan internal').fill(body);
  await page.getByRole('button', { name: '@ Sebut anggota' }).click();
  await page.getByRole('checkbox', { name: 'Rina' }).check();
  await page.getByRole('button', { name: 'Simpan catatan' }).click();
  await expect(page.getByRole('list', { name: 'Daftar catatan internal' }).getByText(body)).toBeVisible();
  await expect(page.getByText('@Rina', { exact: true })).toBeVisible();

  actor = 'sales';
  await page.goto(`/sales-inbox?workspace=${workspace.id}`);
  const mentions = page.getByRole('button', { name: /Mention untuk saya/ });
  await expect(mentions).toContainText('1 belum dibaca');
  await mentions.click();
  await page.getByRole('list', { name: 'Mention untuk saya' }).getByRole('button', { name: new RegExp(body) }).click();
  const dialog = page.getByRole('dialog', { name: 'Catatan internal' });
  await expect(dialog.getByText(body)).toBeVisible();
  await expect(dialog.getByText('@Rina', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Tutup catatan' }).click();
  await expect(mentions).toHaveText('Mention untuk saya');
  expect(read).toBe(true);
  revoked = true;
  await page.reload();
  await mentions.click();
  await expect(page.getByText('Belum ada mention untuk Anda.')).toBeVisible();
  await expect(page.getByText(body)).toHaveCount(0);
});
