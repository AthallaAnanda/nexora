import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const origin = process.env.NEXORA_INTEGRATIONS_TEST_ORIGIN;

test('uploads, maps and confirms a sales CSV from Integrations', async ({ page }) => {
  test.skip(!origin, 'Requires the authenticated local stack and an S3 test bucket with browser access');
  const socialCopy = 'Test social copy. Teksturnya ringan, tapi tutup bocor. Mau retur.';
  const workspaceId = randomUUID();
  const storeId = randomUUID();
  const brandId = randomUUID();
  const productId = randomUUID();
  const variantId = randomUUID();
  const listingId = randomUUID();

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();

  async function create(path: string, data: object) {
    const response = await page.request.post(origin! + path, { data, headers: { Origin: origin! } });
    expect(response.ok(), await response.text()).toBeTruthy();
  }

  const workspacePath = `/api/workspaces/${workspaceId}`;
  await create('/api/workspaces', { id: workspaceId, name: 'Sales CSV Browser Test' });
  await create(workspacePath + '/stores', { id: storeId, name: 'CSV Shopee Store', platform: 'shopee' });
  await create(workspacePath + '/brands', { id: brandId, name: 'CSV Brand' });
  await create(workspacePath + '/products', { id: productId, brand_id: brandId, category: 'Beauty', name: 'CSV Serum' });
  await create(workspacePath + `/products/${productId}/variants`, { id: variantId, name: 'Regular' });
  await create(workspacePath + `/products/${productId}/listings`, { id: listingId, store_id: storeId, variant_id: variantId, sku: 'CATALOG-SKU' });

  await create(workspacePath + '/monitoring-rules', { id: randomUUID(), brand_id: brandId, product_id: productId, kind: 'keyword', platform: 'x', term: 'test social', active: true });

  await page.goto(`${origin}/?workspace=${workspaceId}`);
  await page.getByRole('link', { name: 'Integrations' }).click();
  await expect(page.getByRole('heading', { name: 'Integrations' })).toBeVisible();
  const sourceDirectory = page.getByRole('list', { name: 'API connections' });
  await expect(sourceDirectory.getByText('Setup required')).toHaveCount(7);
  await expect(sourceDirectory.getByText('YouTube', { exact: true })).toBeVisible();
  const sections = page.getByRole('navigation', { name: 'Integration sections' });
  await sections.getByRole('link', { name: 'Curated references' }).click();
  await page.getByLabel('Post link').fill('https://x.com/demo/status/101?tracking=123');
  await page.getByLabel('Research note').fill('Example qualitative observation');
  await page.getByRole('button', { name: 'Save reference' }).click();
  await expect(page.getByRole('link', { name: 'https://x.com/demo/status/101' })).toBeVisible();
  await sections.getByRole('link', { name: 'Social CSV' }).click();
  await page.getByLabel('Social platform').selectOption('x');
  await page.getByLabel('Source account').fill('demo');
  await page.getByRole('button', { name: 'Allow social CSV' }).click();
  await expect(page.getByText('Import permission saved.')).toBeVisible();
  await page.getByLabel('Social CSV file').setInputFiles({
    name: 'social.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`account,source_id,content_type,published_at,text,source_url,parent_id\ndemo,101,comment,2026-01-10T12:00:00Z,"${socialCopy}",https://x.com/demo/status/101,100\ndemo,100,post,2026-01-10T11:00:00Z,Induk tanpa kata pantauan,https://x.com/demo/status/100,\n`),
  });
  await page.getByRole('button', { name: 'Preview social CSV' }).click();
  await expect(page.getByText('2 valid rows, 0 rejected.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm social CSV' }).click();
  await expect(page.getByText('Social CSV confirmed.')).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await sections.getByRole('link', { name: 'Sales CSV' }).click();
  await page.getByRole('button', { name: 'Allow CSV access' }).click();
  await expect(page.getByText('CSV access enabled')).toBeVisible();
  await page.getByLabel('From date').fill('2026-01-01');
  await page.getByLabel('Through date').fill('2026-01-31');
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'sales.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('source_row_id,business_date,sku,units_sold\nline-1,2026-01-10,EXPORTED-SKU,2\nline-2,2026-02-01,EXPORTED-SKU,5\n'),
  });
  await page.getByRole('button', { name: 'Upload and validate' }).click();
  await expect(page.getByText('Ready to review', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('table', { name: 'Sales preview' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download issue report' }).click();
  expect((await download).suggestedFilename()).toBe('sales-import-issues.csv');
  await page.getByRole('button', { name: 'Edit mapping for EXPORTED-SKU, line 2' }).click();
  await page.getByLabel('Catalog product').selectOption(productId);
  await page.getByLabel('Store listing').selectOption(listingId);
  await page.getByRole('button', { name: 'Save mapping' }).click();
  await expect(page.getByRole('button', { name: 'Edit mapping for EXPORTED-SKU, line 2' })).toHaveText('Mapped');

  await page.getByRole('button', { name: 'Confirm import', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm valid rows' }).click();
  await expect(page.getByText(/Revision \d+ with 1 added, 0 updated, and 0 duplicate rows/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Revision \d+ with 1 added, 0 updated, and 0 duplicate rows/)).toBeVisible();
  const integrationsURL = page.url();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.getByLabel('Dari tanggal').fill('2026-01-01');
  await expect(page).toHaveURL(/(?:[?&])from=2026-01-01(?:&|$)/);
  await page.getByLabel('Sampai tanggal').fill('2026-01-31');
  await expect(page.getByLabel('Dari tanggal')).toHaveValue('2026-01-01');
  await page.getByRole('button', { name: 'Run analysis', exact: true }).click();
  await expect(page.getByText('Run terbaru · completed')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /Unit CSV 2 1 baris/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Mention 1 Rekaman/ })).toBeVisible();
  await expect(page.getByText('Data transaksi tersinkron belum tersedia untuk periode run ini.')).toBeVisible();
  await page.getByRole('button', { name: /Unit CSV 2 1 baris/ }).click();
  const evidence = page.getByRole('dialog');
  await expect(evidence.getByText('2 unit · mapping v1')).toBeVisible();
  await expect(evidence.getByText('EXPORTED-SKU')).toBeVisible();
  await page.getByRole('button', { name: 'Tutup bukti' }).click();
  await page.getByRole('button', { name: 'By store' }).click();
  await expect(page.getByRole('button', { name: 'CSV Shopee Store' })).toBeVisible();
  await page.getByRole('button', { name: 'By product' }).click();
  await page.getByRole('link', { name: 'CSV Serum', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Product Detail' })).toBeVisible();
  await expect(page.getByText('2 unit CSV terpetakan', { exact: false })).toBeVisible();
  const historicalURL = page.url();
  await page.getByRole('link', { name: 'Lihat tema produk' }).click();
  await expect(page.getByRole('heading', { name: 'Customer Voice' })).toBeVisible();
  await expect(page.getByText('Sampel berteks · 1 mention dan 0 ulasan.', { exact: false })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Pujian tekstur' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Niat retur' })).toBeVisible();
  const packaging = page.getByRole('button', { name: '1 mention · Kemasan bocor · CSV Serum' });
  await packaging.click();
  const themeEvidence = page.getByRole('dialog');
  await expect(themeEvidence.getByText('1 bukti', { exact: true })).toBeVisible();
  await expect(themeEvidence.getByText('Pujian tekstur · Positif')).toBeVisible();
  await expect(themeEvidence.getByText('Kemasan bocor · Negatif')).toBeVisible();
  await themeEvidence.getByRole('button', { name: 'Tutup bukti' }).click();
  await expect(packaging).toBeFocused();
  await page.goBack();
  await page.getByRole('link', { name: 'Lihat ulasan produk' }).click();
  await expect(page.getByRole('heading', { name: 'Review Stream' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('product')).toBe(productId);
  await expect(page.getByText('Distribusi rating · 0 ulasan dengan rating')).toBeVisible();
  await page.getByRole('link', { name: 'Social Stream' }).click();
  await expect(page.getByText(socialCopy, { exact: true })).toBeVisible();
  await expect(page.getByText('Akun sumber · demo')).toBeVisible();
  await expect(page.getByText('test social', { exact: true })).toBeVisible();
  const streamURL = page.url();
  const thread = page.getByRole('button', { name: /x · 100 1 mention/ });
  await expect(page.getByText('Cakupan · 1 dari 1 mention terhubung.')).toBeVisible();
  await thread.click();
  await expect(page.getByText('· Utas x · 100')).toBeVisible();
  await expect(page.getByText('ID konten induk · 100')).toBeVisible();
  await expect(page.getByText('Induk tanpa kata pantauan', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Kembali ke semua rekaman' }).click();
  await page.getByLabel('Urutan').selectOption('likes');
  const csvMention = page.getByRole('row').filter({ hasText: socialCopy });
  await expect(csvMention.getByLabel('Data tidak tersedia')).toHaveCount(5);
  await expect(page.getByRole('columnheader', { name: 'Suka', exact: true })).toHaveAttribute('aria-sort', 'descending');
  await page.getByLabel('Urutan').selectOption('followers');
  await expect(page.getByRole('columnheader', { name: 'Pengikut akun', exact: true })).toHaveAttribute('aria-sort', 'descending');
  await page.getByLabel('Tipe konten').selectOption('reply');
  await expect(page.getByText('Tidak ada rekaman untuk filter ini.')).toBeVisible();
  await page.getByRole('button', { name: 'Reset filter' }).click();
  await expect(page.getByText(socialCopy, { exact: true })).toBeVisible();
  await page.goto(integrationsURL);
  await page.getByRole('button', { name: 'Revoke CSV access' }).click();
  await page.getByRole('button', { name: 'Confirm revocation' }).click();
  await expect(page.getByText('This import is unavailable.')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Sales preview' })).toHaveCount(0);
  await page.goto(historicalURL);
  await expect(page.getByRole('alert')).toContainText('Izin sumber untuk run ini sudah dicabut.');
  await expect(page.getByText('2 unit CSV terpetakan', { exact: false })).toHaveCount(0);
  await page.goto(streamURL);
  await expect(page.getByRole('alert')).toContainText('Run tidak tersedia atau izin sumber telah dicabut.');
  await expect(page.getByText(socialCopy, { exact: true })).toHaveCount(0);
});
