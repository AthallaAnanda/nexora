import { expect, test } from '@playwright/test';

const origin = process.env.NEXORA_WORKSPACE_TEST_ORIGIN;
const alpha = process.env.NEXORA_WORKSPACE_TEST_ALPHA;
const beta = process.env.NEXORA_WORKSPACE_TEST_BETA;

test('signs in, switches workspaces, rejects an unknown workspace, and signs out', async ({ page }, testInfo) => {
  test.skip(!origin || !alpha || !beta || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and two fixture memberships');

  await page.goto(origin!);
  await expect(page.getByRole('heading', { name: 'Sign in to NEXORA' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  const picker = page.getByRole('combobox', { name: 'Workspace', exact: true });
  await picker.selectOption(alpha!);
  await expect(page.getByRole('heading', { name: 'Workspace Test Alpha' })).toBeVisible();
  await picker.selectOption(beta!);
  await expect(page.getByRole('heading', { name: 'Workspace Test Beta' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Workspace Test Beta' })).toBeVisible();
  await expect(picker).toHaveValue(beta!);

  await page.goto(origin + '/?workspace=00000000-0000-4000-8000-000000000000');
  await expect(page.getByRole('alert')).toHaveText('This workspace is unavailable.');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to NEXORA' })).toBeVisible();
});

const newWorkspaceName = process.env.NEXORA_WORKSPACE_TEST_CREATE_NAME;

test('creates a workspace and opens it with the Owner role', async ({ page }, testInfo) => {
  test.skip(!origin || !newWorkspaceName || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and a disposable workspace name');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();

  await expect(page.getByRole('button', { name: 'Create workspace' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(newWorkspaceName!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: newWorkspaceName })).toBeVisible();
  await expect(page.getByText('owner', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: newWorkspaceName })).toBeVisible();
  await expect(page.getByText('owner', { exact: true })).toBeVisible();
});

const invitationWorkspace = process.env.NEXORA_WORKSPACE_TEST_INVITE_NAME;

test('an Owner can invite, change role, and revoke another account', async ({ page, browser }, testInfo) => {
  test.skip(!origin || !invitationWorkspace || testInfo.project.name !== 'desktop', 'Requires two local Keycloak accounts and a disposable workspace name');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(invitationWorkspace!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: invitationWorkspace })).toBeVisible();
  await page.getByRole('textbox', { name: 'Invitee email' }).fill('invitee@example.test');
  await page.getByRole('combobox', { name: 'Member role' }).selectOption('editor');
  await page.getByRole('button', { name: 'Create invitation' }).click();
  const code = page.getByRole('textbox', { name: 'Code to share' });
  await expect(code).toHaveValue(/^[A-Za-z0-9_-]{43}$/);
  const revokedCode = await code.inputValue();
  const invitations = page.getByRole('list', { name: 'Workspace invitations' });
  await expect(invitations.getByText('editor · pending')).toBeVisible();
  await invitations.getByRole('button', { name: 'Cancel invitation for invitee@example.test' }).click();
  await invitations.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(invitations.getByText('editor · revoked')).toBeVisible();
  await expect(code).toHaveCount(0);
  await page.getByRole('button', { name: 'Create invitation' }).click();
  await expect(code).toHaveValue(/^[A-Za-z0-9_-]{43}$/);

  const recipient = await browser.newContext();
  try {
    const otherPage = await recipient.newPage();
    await otherPage.goto(page.url());
    await otherPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await otherPage.locator('#username').fill('invitee');
    await otherPage.locator('#password').fill('nexora-dev-only');
    await otherPage.locator('#kc-login').click();
    await otherPage.goto(page.url());
    await expect(otherPage.getByRole('alert')).toHaveText('This workspace is unavailable.');
    await otherPage.getByRole('textbox', { name: 'Invitation code' }).fill(revokedCode);
    await otherPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(otherPage.getByText('This invitation is unavailable for your account.')).toBeVisible();
    await otherPage.getByRole('textbox', { name: 'Invitation code' }).fill(await code.inputValue());
    await otherPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(otherPage.getByRole('heading', { name: invitationWorkspace })).toBeVisible();
    await expect(otherPage.getByText('editor', { exact: true })).toBeVisible();
    await expect(otherPage.getByRole('heading', { name: 'Invite a member' })).toHaveCount(0);

    await page.reload();
    await expect(invitations.getByText('editor · accepted')).toBeVisible();
    const memberRole = page.getByRole('combobox', { name: 'Role for Local Invitee' });
    await expect(memberRole).toHaveValue('editor');
    const roleUpdate = page.waitForResponse((response) =>
      response.request().method() === 'PATCH' && response.url().includes('/members/'),
    );
    await memberRole.selectOption('viewer');
    expect((await roleUpdate).status()).toBe(204);
    await otherPage.reload();
    await expect(otherPage.getByText('viewer', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Remove Local Invitee' }).click();
    await page.getByRole('button', { name: 'Confirm removal' }).click();
    await expect(memberRole).toHaveCount(0);
    await otherPage.reload();
    await expect(otherPage.getByRole('alert')).toHaveText('This workspace is unavailable.');

  } finally {
    await recipient.close();
  }
});

const storeWorkspace = process.env.NEXORA_WORKSPACE_TEST_STORE_NAME;

test('adds, edits, pauses, resumes, and archives a catalog store', async ({ page }, testInfo) => {
  test.skip(!origin || !storeWorkspace || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and a disposable workspace');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(storeWorkspace!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Stores', exact: true }).click();
  await expect(page).toHaveURL(/\/monitoring\/stores\?workspace=/);

  await page.getByRole('textbox', { name: 'Store name' }).fill('Flagship Store');
  await page.getByRole('combobox', { name: 'Platform' }).selectOption('shopee');
  await page.getByRole('button', { name: 'Add store' }).click();
  const stores = page.getByRole('list', { name: 'Stores', exact: true });
  await expect(stores.getByText('Shopee · active')).toBeVisible();

  await stores.getByRole('button', { name: 'Edit Flagship Store' }).click();
  await page.getByRole('textbox', { name: 'Store name' }).fill('City Store');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await stores.getByRole('button', { name: 'Pause City Store' }).click();
  await expect(stores.getByText('Shopee · paused')).toBeVisible();
  await page.reload();
  await expect(stores.getByText('Shopee · paused')).toBeVisible();

  await stores.getByRole('button', { name: 'Resume City Store' }).click();
  await expect(stores.getByText('Shopee · active')).toBeVisible();
  await stores.getByRole('button', { name: 'Edit City Store' }).click();
  await stores.getByRole('button', { name: 'Archive City Store' }).click();
  await stores.getByRole('button', { name: 'Confirm archive' }).click();
  await expect(page.getByText('No stores yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add store' })).toBeVisible();
});

const productWorkspace = process.env.NEXORA_WORKSPACE_TEST_PRODUCT_NAME;

test('adds a brand, product, and variant and keeps the variant after renaming', async ({ page }, testInfo) => {
  test.skip(!origin || !productWorkspace || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and a disposable workspace');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(productWorkspace!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Stores', exact: true }).click();
  for (const name of ['Store A', 'Store B']) {
    await page.getByRole('textbox', { name: 'Store name' }).fill(name);
    await page.getByRole('button', { name: 'Add store' }).click();
    await expect(page.getByRole('list', { name: 'Stores', exact: true }).getByText(name, { exact: true })).toBeVisible();
  }
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Workspace', exact: true }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Products', exact: true }).click();
  await expect(page).toHaveURL(/\/products\?workspace=/);

  await page.getByRole('textbox', { name: 'Brand name' }).fill('Luma');
  await page.getByRole('button', { name: 'Add brand' }).click();
  await page.getByRole('textbox', { name: 'Product name' }).fill('Serum A');
  await page.getByRole('textbox', { name: 'Category' }).fill('Skincare');
  await page.getByRole('textbox', { name: 'Aliases, separated by commas' }).fill('Mini, Travel');
  await page.getByRole('button', { name: 'Add product' }).click();
  await expect(page.getByRole('heading', { name: 'Variants for Serum A' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Variant name' }).fill('15 ml');
  await page.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.getByRole('list', { name: 'Product variants' }).getByText('15 ml')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Serum A' }).click();
  await page.getByRole('textbox', { name: 'Product name' }).fill('Serum Mini');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('heading', { name: 'Variants for Serum Mini' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Variants for Serum Mini' }).click();
  await expect(page.getByRole('list', { name: 'Product variants' }).getByText('15 ml')).toBeVisible();
  const listings = page.getByRole('list', { name: 'Product listings' });
  for (const store of ['Store A', 'Store B']) {
    await page.getByRole('combobox', { name: 'Listing store' }).selectOption({ label: store });
    await page.getByRole('combobox', { name: 'Listing variant' }).selectOption({ label: '15 ml' });
    await page.getByRole('textbox', { name: 'Store SKU' }).fill('MINI-15');
    await page.getByRole('button', { name: 'Add listing' }).click();
    await expect(listings.getByText(store + ' · 15 ml')).toBeVisible();
  }
  await page.getByRole('combobox', { name: 'Listing store' }).selectOption({ label: 'Store A' });
  await page.getByRole('combobox', { name: 'Listing variant' }).selectOption({ label: '15 ml' });
  await page.getByRole('textbox', { name: 'Store SKU' }).fill('MINI-15');
  await page.getByRole('button', { name: 'Add listing' }).click();
  await expect(page.getByRole('alert')).toHaveText('This SKU is already mapped in the selected store.');
  await page.getByRole('button', { name: 'Edit listing MINI-15 at Store A' }).click();
  await page.getByRole('textbox', { name: 'Store SKU' }).fill('MINI-15-A');
  await page.getByRole('button', { name: 'Save listing' }).click();
  await expect(listings.getByText('MINI-15-A', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Archive listing MINI-15-A at Store A' }).click();
  await page.getByRole('button', { name: 'Keep listing' }).click();
  await expect(listings.getByText('MINI-15-A', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Archive listing MINI-15-A at Store A' }).click();
  await page.getByRole('button', { name: 'Confirm listing archive' }).click();
  await expect(listings.getByText('MINI-15-A', { exact: true })).toHaveCount(0);
  await expect(listings.getByText('Store B · 15 ml')).toBeVisible();

  await page.getByRole('textbox', { name: 'Variant name', exact: true }).fill('Bundle 2 × 10 ml');
  await page.getByRole('button', { name: 'Add variant' }).click();
  await page.getByRole('combobox', { name: 'First variant' }).selectOption({ label: '15 ml' });
  await page.getByRole('combobox', { name: 'Second variant' }).selectOption({ label: 'Bundle 2 × 10 ml' });
  await expect(page.getByText('Insufficient packaging data')).toBeVisible();

  await page.getByRole('button', { name: 'Edit packaging for 15 ml' }).click();
  await page.getByRole('textbox', { name: 'Variant name', exact: true }).last().fill('Single 10 ml');
  await page.getByRole('checkbox', { name: 'Packaging details are known' }).check();
  await page.getByRole('textbox', { name: 'Amount per unit' }).fill('10.0');
  await page.getByRole('textbox', { name: 'Concentration' }).fill('Not applicable');
  await page.getByRole('button', { name: 'Save packaging' }).click();
  await expect(page.getByRole('list', { name: 'Product variants' }).getByText('Single 10 ml')).toBeVisible();

  await page.getByRole('button', { name: 'Edit packaging for Bundle 2 × 10 ml' }).click();
  await page.getByRole('checkbox', { name: 'Packaging details are known' }).check();
  await page.getByRole('textbox', { name: 'Amount per unit' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Units per pack' }).fill('2');
  await page.getByRole('textbox', { name: 'Concentration' }).fill('Not applicable');
  await page.getByRole('button', { name: 'Save packaging' }).click();
  await expect(page.getByText('Different packaging · Units per pack')).toBeVisible();
  await expect(listings.getByText('Store B · Single 10 ml')).toBeVisible();


});

const monitoringWorkspace = process.env.NEXORA_WORKSPACE_TEST_MONITORING_NAME;

test('saves and manages keyword, hashtag, and account rules', async ({ page }, testInfo) => {
  test.skip(!origin || !monitoringWorkspace || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and a disposable workspace');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(monitoringWorkspace!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByRole('textbox', { name: 'Brand name' }).fill('Luma');
  await page.getByRole('button', { name: 'Add brand' }).click();
  await page.getByRole('textbox', { name: 'Product name' }).fill('Mini');
  await page.getByRole('textbox', { name: 'Category' }).fill('Skincare');
  await page.getByRole('button', { name: 'Add product' }).click();
  await expect(page.getByRole('button', { name: 'Variants for Mini' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Workspace', exact: true }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Monitoring', exact: true }).click();

  const rules = page.getByRole('list', { name: 'Monitoring rules' });
  await page.getByRole('combobox', { name: 'Target brand' }).selectOption({ label: 'Luma' });
  await page.getByRole('combobox', { name: 'Target product' }).selectOption({ label: 'Mini' });
  await page.getByRole('textbox', { name: 'Monitoring term' }).fill('  Mini   SERUM ');
  await page.getByRole('button', { name: 'Add monitoring rule' }).click();
  await expect(rules.getByText('mini serum', { exact: true })).toBeVisible();
  await expect(rules.getByText('Luma · Mini')).toBeVisible();

  await page.getByRole('combobox', { name: 'Rule type', exact: true }).selectOption('hashtag');
  await page.getByRole('combobox', { name: 'Target brand' }).selectOption({ label: 'Luma' });
  await page.getByRole('textbox', { name: 'Monitoring term' }).fill('Mini');
  await page.getByRole('button', { name: 'Add monitoring rule' }).click();
  await expect(rules.getByText('#mini', { exact: true })).toBeVisible();

  await page.getByRole('combobox', { name: 'Rule type', exact: true }).selectOption('account');
  await page.getByRole('combobox', { name: 'Social platform' }).selectOption('tiktok');
  await page.getByRole('combobox', { name: 'Target brand' }).selectOption({ label: 'Luma' });
  await page.getByRole('textbox', { name: 'Account handle' }).fill('Luma.Official');
  await page.getByRole('button', { name: 'Add monitoring rule' }).click();
  await expect(rules.getByText('@luma.official', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Pause rule #mini' }).click();
  await expect(rules.getByText('Hashtag · Instagram · Paused')).toBeVisible();
  await page.reload();
  await expect(rules.getByText('Hashtag · Instagram · Paused')).toBeVisible();
  await page.getByRole('combobox', { name: 'Show rule type' }).selectOption('account');
  await expect(rules.getByText('#mini', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archive rule @luma.official' }).click();
  await page.getByRole('button', { name: 'Confirm rule archive' }).click();
  await expect(rules.getByText('@luma.official')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Show rule type' }).selectOption('all');
  await expect(rules.getByText('#mini', { exact: true })).toBeVisible();
});

const competitorWorkspace = process.env.NEXORA_WORKSPACE_TEST_COMPETITOR_NAME;

test('saves a default comparator, previews another, and handles archive', async ({ page }, testInfo) => {
  test.skip(!origin || !competitorWorkspace || testInfo.project.name !== 'desktop', 'Requires the authenticated web stack and a disposable workspace');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('textbox', { name: 'Workspace name' }).fill(competitorWorkspace!);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByRole('textbox', { name: 'Brand name' }).fill('Luma');
  await page.getByRole('button', { name: 'Add brand' }).click();
  await page.getByRole('textbox', { name: 'Product name' }).fill('Serum A');
  await page.getByRole('textbox', { name: 'Category' }).fill('Skincare');
  await page.getByRole('button', { name: 'Add product' }).click();
  await expect(page.getByRole('button', { name: 'Variants for Serum A' })).toBeVisible();

  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Workspace', exact: true }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Competitors', exact: true }).click();
  await page.getByRole('textbox', { name: 'Competitor name', exact: true }).fill('Nara');
  await page.getByRole('button', { name: 'Add competitor', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nara · brand' })).toBeVisible();
  for (const name of ['Nara Serum', 'Nara Mini']) {
    await page.getByRole('textbox', { name: 'Competitor product name' }).fill(name);
    await page.getByRole('textbox', { name: 'Competitor category' }).fill('Skincare');
    await page.getByRole('button', { name: 'Add competitor product' }).click();
    await expect(page.getByRole('button', { name: 'Archive comparator ' + name })).toBeVisible();
  }
  await page.getByRole('combobox', { name: 'Your product' }).selectOption({ label: 'Serum A' });
  const choice = page.getByRole('combobox', { name: 'Comparator', exact: true });
  await choice.selectOption({ label: 'Nara Serum · Skincare' });
  await page.getByRole('button', { name: 'Save as default' }).click();
  await expect(page.getByText('Default comparator · Nara Serum', { exact: true })).toBeVisible();

  await choice.selectOption({ label: 'Nara Mini · Skincare' });
  await expect(page.getByText('Temporary comparator · Nara Mini', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('combobox', { name: 'Your product' }).selectOption({ label: 'Serum A' });
  await expect(page.getByText('Default comparator · Nara Serum', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Archive comparator Nara Serum' }).click();
  await page.getByRole('button', { name: 'Confirm comparator archive' }).click();
  await expect(page.getByText('The saved comparator is archived. Choose a replacement.')).toBeVisible();
  await choice.selectOption({ label: 'Nara Mini · Skincare' });
  await page.getByRole('button', { name: 'Save as default' }).click();
  await expect(page.getByText('Default comparator · Nara Mini', { exact: true })).toBeVisible();

  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Workspace', exact: true }).click();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Monitoring', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target brand' }).selectOption({ label: 'Luma' });
  await page.getByRole('textbox', { name: 'Monitoring term' }).fill('Mini');
  await page.getByRole('button', { name: 'Add monitoring rule' }).click();
  const rule = page.getByRole('list', { name: 'Monitoring rules' });
  await rule.getByRole('button', { name: 'Competitor targets for mini' }).click();
  await page.getByRole('combobox', { name: 'Competitor target', exact: true }).selectOption({ label: 'Nara · brand' });
  await page.getByRole('button', { name: 'Add target' }).click();
  await page.getByRole('combobox', { name: 'Competitor product target' }).selectOption({ label: 'Nara Mini' });
  await page.getByRole('button', { name: 'Add target' }).click();
  await page.getByRole('button', { name: 'Save competitor targets' }).click();
  await expect(rule.getByText('Nara, Nara · Nara Mini', { exact: true })).toBeVisible();
  await page.reload();
  await expect(rule.getByText('Nara, Nara · Nara Mini', { exact: true })).toBeVisible();
  await rule.getByRole('button', { name: 'Competitor targets for mini' }).click();
  const selectedTargets = page.getByRole('list', { name: 'Selected competitor targets' });
  await selectedTargets.getByRole('listitem').filter({ hasText: 'Nara · Entire profile' }).getByRole('button', { name: 'Remove target' }).click();
  await page.getByRole('button', { name: 'Save competitor targets' }).click();
  await expect(rule.getByText('Nara · Nara Mini', { exact: true })).toBeVisible();

});

const quotaWorkspace = process.env.NEXORA_WORKSPACE_TEST_QUOTA_ID;

test('shows catalog usage and enforces the store limit', async ({ page }, testInfo) => {
  test.skip(!origin || !quotaWorkspace || testInfo.project.name !== 'desktop', 'Requires a workspace with one configured store slot');

  await page.goto(origin!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption(quotaWorkspace!);
  const usage = page.getByRole('region', { name: 'Catalog usage' });
  await expect(usage.getByText('0 / 1', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Stores', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Store name' });
  await name.fill('First store');
  await page.getByRole('button', { name: 'Add store' }).click();
  await expect(page.getByText('First store', { exact: true })).toBeVisible();
  await name.fill('Second store');
  await page.getByRole('button', { name: 'Add store' }).click();
  await expect(page.getByRole('alert')).toHaveText('Stores quota reached (1/1 used).');
  await page.getByRole('button', { name: 'Pause First store' }).click();
  await expect(page.getByText('Shopee · paused')).toBeVisible();
  await page.getByRole('button', { name: 'Add store' }).click();
  await expect(page.getByText('Second store', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Workspace', exact: true }).click();
  await expect(usage.getByText('1 / 1', { exact: true })).toBeVisible();
});
