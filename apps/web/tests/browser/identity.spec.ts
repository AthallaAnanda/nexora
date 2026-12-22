import { expect, test } from '@playwright/test';

const origin = process.env.NEXORA_AUTH_TEST_ORIGIN;

test('signs in through Keycloak and revokes the session on logout', async ({ page, context }, testInfo) => {
  test.skip(!origin || testInfo.project.name !== 'desktop', 'Requires the local API and Keycloak');

  const sessionURL = origin + '/api/auth/session';
  const logoutURL = origin + '/api/auth/logout';
  const workspacesURL = origin + '/api/workspaces';
  expect((await context.request.get(sessionURL)).status()).toBe(401);

  expect((await context.request.get(workspacesURL)).status()).toBe(401);

  const badCallback = await context.request.get(origin + '/api/auth/callback?state=wrong&code=wrong');
  expect(badCallback.status()).toBe(400);

  await page.goto(origin + '/api/auth/login');
  await page.locator('#username').fill('developer');
  await page.locator('#password').fill('nexora-dev-only');
  await page.locator('#kc-login').click();
  await page.waitForURL(origin + '/');

  const session = await context.request.get(sessionURL);
  expect(session.status()).toBe(200);
  expect(await session.json()).toMatchObject({ email: 'developer@example.test' });

  const workspaces = await context.request.get(workspacesURL);
  expect(workspaces.status()).toBe(200);
  expect(Array.isArray(await workspaces.json())).toBe(true);
  expect((await context.request.get(workspacesURL + '/00000000-0000-4000-8000-000000000000')).status()).toBe(404);

  const cookie = (await context.cookies()).find(({ name }) => name === 'nexora_session');
  expect(cookie).toBeDefined();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

  const crossOrigin = await context.request.post(logoutURL, { headers: { Origin: 'http://example.test' } });
  expect(crossOrigin.status()).toBe(403);
  expect((await context.request.post(logoutURL, { headers: { Origin: origin! } })).status()).toBe(204);

  const revoked = await context.request.get(sessionURL, {
    headers: { Cookie: `nexora_session=${cookie!.value}` },
  });
  expect(revoked.status()).toBe(401);
});
