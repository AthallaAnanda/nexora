import { expect, test } from '@playwright/test';
import { mockSharedWorkspace } from './fixtures/shared-workspace';

for (const dataset of ['actual', 'simulated'] as const) {
  for (const [path, heading] of [
    ['/overview', 'Overview'],
    ['/products', 'Products'],
    ['/products/sample', 'Product Detail'],
    ['/streams/social', 'Social Stream'],
    ['/streams/reviews', 'Review Stream'],
    ['/trends', 'Market Trends'],
  ]) {
    test(`${dataset} ${path} fits the shared workspace viewport`, async ({ page }) => {
      const { workspace } = await mockSharedWorkspace(page, dataset);
      await page.goto(`${path}?workspace=${workspace.id}`);
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { name: heading, exact: true, level: 1 })).toBeVisible();
      const overflow = await main.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }
}
