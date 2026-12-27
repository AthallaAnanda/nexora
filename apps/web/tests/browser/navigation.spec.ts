import { expect, test } from '@playwright/test';
import { mockSharedWorkspace } from './fixtures/shared-workspace';

for (const dataset of ['actual', 'simulated'] as const) {
  test(`${dataset} uses the shared navigation, search and scope`, async ({ page, isMobile }) => {
    const { workspace } = await mockSharedWorkspace(page, dataset);
    await page.goto(`/overview?workspace=${workspace.id}&mode=combined`);
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mention/ })).toContainText(dataset === 'actual' ? '15' : '3');

    if (isMobile) {
      const toggle = page.getByRole('button', { name: 'Open navigation menu' });
      await toggle.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await toggle.click();
    } else {
      await page.getByRole('button', { name: 'Collapse sidebar' }).click();
      const compact = page.getByRole('navigation', { name: 'Workspace navigation' });
      await expect(compact.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('aria-current', 'page');
      await page.getByRole('button', { name: 'Expand sidebar' }).click();
    }

    const search = page.getByRole('searchbox', { name: 'Search workspace navigation' });
    const navigation = page.getByRole('navigation', { name: 'Workspace navigation' });
    await search.fill('no matching page');
    await expect(navigation.getByRole('status')).toHaveText('No matching pages');
    await search.fill('social stream');
    await navigation.getByRole('link', { name: 'Social Stream', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Social Stream', exact: true })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('workspace')).toBe(workspace.id);
    expect(new URL(page.url()).searchParams.get('mode')).toBe('combined');
  });
}
