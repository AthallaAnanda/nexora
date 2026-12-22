import { expect, test } from '@playwright/test';

test('opens Products from Overview while retaining global scope', async ({ page, isMobile }) => {
  await page.goto('/overview?workspace=ws-demo&brand=aurora-beauty&mode=business&period=7d');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();

  if (isMobile) {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await page.getByRole('link', { name: 'Products', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  const url = new URL(page.url());
  expect(url.pathname).toBe('/products');
  expect(url.searchParams.get('workspace')).toBe('ws-demo');
  expect(url.searchParams.get('mode')).toBe('business');
  expect(url.searchParams.get('period')).toBe('7d');
});
