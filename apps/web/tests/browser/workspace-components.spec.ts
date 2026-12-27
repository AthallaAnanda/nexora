import { expect, test } from '@playwright/test';
import { mockSharedWorkspace } from './fixtures/shared-workspace';

test('simulated and actual workspaces open the same analysis evidence dialog', async ({ page }) => {
  for (const dataset of ['actual', 'simulated'] as const) {
    const { workspace } = await mockSharedWorkspace(page, dataset);
    await page.goto(`/overview?workspace=${workspace.id}`);
    await page.getByRole('button', { name: /Mention/ }).click();
    const evidence = page.getByRole('dialog', { name: /^Evidence/ });
    await expect(evidence).toBeVisible();
    await evidence.getByRole('button', { name: 'Tutup bukti' }).click();
    await expect(evidence).toBeHidden();
    await page.unrouteAll({ behavior: 'wait' });
  }
});
