import { expect, test, type Page } from '@playwright/test';

const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';

type Membership = { id: string; name: string; dataset_mode?: 'actual' | 'simulated' };

async function openMobileMenu(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('button', { name: 'Open navigation menu' }).click();
}

function mockSignIn(page: Page, memberships: Membership[]) {
  const workspace = (entry: Membership) => ({
    ...entry, role: 'owner', dataset_mode: entry.dataset_mode ?? 'actual', timezone: 'Asia/Jakarta',
  });
  return page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/session') return route.fulfill({ json: { id: 'local', email: 'local@example.test' } });
    if (path === '/api/workspaces') {
      if (route.request().method() === 'POST') {
        const created = route.request().postDataJSON();
        memberships.push(created);
        return route.fulfill({ status: 201, json: workspace(created) });
      }
      return route.fulfill({ json: memberships.map(workspace) });
    }
    if (path.endsWith('/analysis-runs')) return route.fulfill({ json: { runs: [], active: {} } });
    const entry = memberships.find(({ id }) => path === `/api/workspaces/${id}`);
    return entry ? route.fulfill({ json: workspace(entry) }) : route.fulfill({ status: 404 });
  });
}

test.describe('workspace landing after sign-in', () => {

  test('creates an initial workspace directly from Overview', async ({ page, isMobile }) => {
    await mockSignIn(page, []);
    await page.goto('/overview');
    await expect(page.getByText('You have no active workspaces.')).toBeVisible();

    await page.getByLabel('Workspace name').fill('First workspace');
    await page.getByRole('button', { name: 'Create workspace' }).click();

    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await openMobileMenu(page, isMobile);
    await expect(page.getByRole('navigation', { name: 'Workspace navigation' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Workspace', exact: true }).locator('option:checked')).toHaveText('First workspace');
  });

  test('opens Overview automatically for a single membership', async ({ page }) => {
    await mockSignIn(page, [{ id: firstId, name: 'First workspace' }]);
    await page.goto('/');

    await expect(page).toHaveURL(new RegExp(`/overview\\?workspace=${firstId}$`));
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  });

  test('keeps workspace choice explicit when multiple memberships exist', async ({ page, isMobile }) => {
    await mockSignIn(page, [{ id: firstId, name: 'First workspace' }, { id: secondId, name: 'Second workspace' }]);
    await page.goto('/overview?mode=market');

    const picker = page.getByRole('combobox', { name: 'Workspace', exact: true });
    await expect(picker).toHaveValue('');
    await picker.selectOption(secondId);

    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByLabel('Data scope')).toHaveValue('market');
    await openMobileMenu(page, isMobile);
    await expect(picker).toHaveValue(secondId);
  });

  test('opens the actual workspace first and remembers an explicit switch to demo', async ({ page, isMobile }) => {
    await mockSignIn(page, [
      { id: firstId, name: 'Actual workspace' },
      { id: secondId, name: 'Demo workspace', dataset_mode: 'simulated' },
    ]);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await openMobileMenu(page, isMobile);
    const picker = page.getByRole('combobox', { name: 'Workspace', exact: true });
    await expect(picker).toHaveValue(firstId);

    await picker.selectOption(secondId);
    await expect(page.getByText('Simulated', { exact: true })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await openMobileMenu(page, isMobile);
    await expect(picker).toHaveValue(secondId);
  });
});
