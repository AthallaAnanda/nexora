import { expect, test } from '@playwright/test';
import { NAV_GROUPS, PRODUCT_DETAIL_TABS } from '../../src/lib/navigation';

const views = [
  ...NAV_GROUPS.flatMap((group) => group.items.map(({ path, label }) => ({ path, label }))),
  { path: '/monitoring/stores', label: 'Monitored Assets' },
  { path: '/products?view=stores', label: 'Products' },
  ...['brands', 'members', 'notifications', 'billing'].map((tab) => ({ path: `/settings?tab=${tab}`, label: 'Settings' })),
  ...['results', 'decisions'].map((tab) => ({ path: `/insights?tab=${tab}`, label: 'AI Insights' })),
  ...PRODUCT_DETAIL_TABS.map(({ id }) => ({ path: `/products/serum-a-30ml?tab=${id}`, label: 'Serum A 30 ml' })),
];

test.describe('simulation layout', () => {
  test.skip(process.env.VITE_NEXORA_AUTH === 'true', 'Exercises the simulation routes');

  for (const { path, label } of views) {
    test(`${path} fits the workspace viewport`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: label, level: 1, exact: true })).toBeVisible();
      const overflow = await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
      await expect(page.getByRole('combobox', { name: 'Reporting period' })).toBeInViewport();
    });
  }

  test('changes scope with the keyboard', async ({ page }) => {
    await page.goto('/overview?mode=market');
    const market = page.getByRole('tab', { name: 'Market Data', exact: true });
    await market.focus();
    await market.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'My Business Data', exact: true })).toBeFocused();
    await expect(page).toHaveURL(/mode=business/);
  });
});
