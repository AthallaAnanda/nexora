import { expect, test } from '@playwright/test';

test.describe('workspace components', () => {
  test.skip(process.env.VITE_NEXORA_AUTH === 'true', 'Exercises the simulation routes');

  test('switches the trend from chart to count table and back', async ({ page }) => {
    await page.goto('/overview');
    await expect(page.getByRole('img', { name: /Line chart comparing/ }).locator('canvas')).toBeVisible();
    await page.getByRole('tab', { name: 'Table', exact: true }).click();
    await page.getByRole('tab', { name: 'Count', exact: true }).click();
    await expect(page.getByRole('columnheader', { name: 'Current (count)' })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Exclude Video V' }).check();
    await expect(page.getByText('Video dominan V dikeluarkan.', { exact: false })).toBeVisible();
    await page.getByRole('tab', { name: 'Chart', exact: true }).click();
    await expect(page.getByRole('img', { name: /Line chart comparing.* count/ }).locator('canvas')).toBeVisible();
  });

  test('sorts and filters Social Stream and shows the Review Stream empty state', async ({ page }) => {
    await page.goto('/streams/social');
    await expect(page.getByRole('img', { name: 'Filtered records by day' }).locator('canvas')).toBeVisible();
    const views = page.getByRole('columnheader', { name: 'Views' });
    await views.getByRole('button').click();
    await expect(views).toHaveAttribute('aria-sort', /ascending|descending/);
    await page.getByRole('combobox', { name: 'Filter by platform' }).selectOption('Instagram');
    await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(1);
    await page.goto('/streams/reviews');
    await page.getByRole('combobox', { name: 'Filter by rating' }).selectOption('1');
    await expect(page.getByText('Tidak ada review pada filter ini.')).toBeVisible();
  });
});
