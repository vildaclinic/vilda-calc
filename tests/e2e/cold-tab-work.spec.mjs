import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { coldReload, enterWork, envelope, openDocPro, password, profile, ready, signOut, workingName, workingUser } from '../support/cold-tab-work.mjs';

test.use({ serviceWorkers: 'block' });
test.describe.configure({ timeout: 120_000 });
test.beforeEach(prepareFictionalPlan);
test.beforeEach(openDocPro);

test('same-tab work stays encrypted while locked, returns to its owner and is discarded at logout', async ({ page, context }) => {
  const owner = await profile(page, 'Fikcyjne konto A');
  await enterWork(page);
  await coldReload(page);
  const box = JSON.parse(await envelope(page));
  expect(Object.keys(box).sort()).toEqual(['data', 'expiresAtISO', 'iv', 'tabId', 'userId', 'v']);
  expect(box).toMatchObject({ userId: owner, data: expect.any(String), iv: expect.any(String) });
  expect(box.data.length).toBeGreaterThan(0);
  expect(box.iv.length).toBeGreaterThan(0);

  const separate = await context.newPage();
  await separate.goto('/index.html');
  await ready(separate);
  expect(await envelope(separate)).toBeNull();
  await separate.close();

  await unlockFictionalAccount(page, password, owner);
  await expect.poll(() => workingUser(page)).toMatchObject({ firstName: workingName, height: 151, weight: 42 });
  await expect(page.locator('#firstName')).toHaveValue(workingName);
  await expect(page.locator('#weight')).toHaveValue('42');
  await signOut(page);
  expect(await envelope(page)).toBeNull();
  await coldReload(page);
  await unlockFictionalAccount(page, password, owner);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
});

test('unlocking another local profile never restores the previous profile’s working measurements', async ({ page }) => {
  const other = await profile(page, 'Fikcyjne konto B');
  await signOut(page);
  await page.goto('/docpro.html');
  await ready(page);
  const owner = await profile(page, 'Fikcyjne konto A');
  expect(owner).not.toBe(other);
  await enterWork(page);
  await coldReload(page);
  expect(await envelope(page)).toBeTruthy();
  await unlockFictionalAccount(page, password, other);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(sessionStorage), Object.entries(localStorage)]));
  expect(stored).not.toContain(workingName);
});

test('an expired cold-tab copy cannot reappear after authentication', async ({ page }) => {
  const owner = await profile(page, 'Fikcyjne konto A');
  await enterWork(page);
  await coldReload(page);
  const now = await page.evaluate(() => Date.now());
  await page.clock.setFixedTime(now + 8 * 24 * 60 * 60 * 1000);
  await coldReload(page);
  expect(await envelope(page)).toBeNull();
  await unlockFictionalAccount(page, password, owner);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
});

test('a cloud-only profile can resume the same tab with local authentication, and a different profile cannot', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.context().route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  const other = await profile(page, 'Fikcyjne konto B');
  await signOut(page);
  await page.goto('/docpro.html');
  await ready(page);
  const owner = await profile(page, 'Fikcyjne chmurowe A');
  await page.evaluate(async id => {
    window.useFictionalPlan(window.VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z');
    await VildaVault.setStorageMode(id, 'cloud-only');
  }, owner);
  await signOut(page);
  await page.goto('/docpro.html');
  await ready(page);
  await unlockFictionalAccount(page, password, owner);
  expect(await page.evaluate(() => VildaVault.isCloudOnlyMode())).toBe(true);
  await enterWork(page);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(workingName);
  await coldReload(page);
  await unlockFictionalAccount(page, password, owner);
  expect(await page.evaluate(() => VildaVault.isCloudOnlyMode())).toBe(true);
  await expect(page.locator('#firstName')).toHaveValue(workingName);
  await expect(page.locator('#weight')).toHaveValue('42');

  const nextName = 'FikcyjnyDrugiPomiar';
  await enterWork(page, nextName);
  await coldReload(page, nextName);
  await unlockFictionalAccount(page, password, other);
  expect((await workingUser(page))?.firstName).not.toBe(nextName);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(sessionStorage), Object.entries(localStorage)]));
  expect(stored).not.toContain(nextName);
  expect(stored).not.toContain(workingName);
});
