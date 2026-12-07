import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

test.use({ serviceWorkers: 'block' });

const envelopeKey = 'vilda-cold-tab-work-v1';
const workingName = 'FikcyjnaRoboczaKartoteka';
const password = 'Fikcyjne!Konto-294';
const ready = page => page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaPersistence);

test.beforeEach(prepareFictionalPlan);
test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    localStorage.setItem('pwzNumber', '0000000');
  });
  await page.goto('/docpro.html');
  await ready(page);
});

async function profile(page, label) {
  const { userId } = await page.evaluate(([pw, label]) => VildaVault.createUser(pw, { label, iterations: 10000 }), [password, label]);
  await unlockFictionalAccount(page, password, userId);
  return userId;
}

const envelope = page => page.evaluate(key => sessionStorage.getItem(key), envelopeKey);
const workingUser = page => page.evaluate(() => {
  const user = window.VildaPersistence.readMainSession()?.user;
  return user && { firstName: user.firstName, height: Number(user.height), weight: Number(user.weight) };
});

async function enterWork(page) {
  await page.waitForFunction(() => window.VildaProAccess && window.VildaDataImportExport?.saveMainSessionNow);
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    const toggle = document.querySelector('#resultsModeToggle');
    if (toggle && !toggle.checked) { toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.locator('#lastName').fill('Testowa');
  await page.locator('#firstName').fill(workingName);
  await page.locator('#height').fill('151');
  await page.locator('#weight').fill('42');
  await page.locator('#weight').blur();
  await page.evaluate(() => window.VildaDataImportExport.saveMainSessionNow());
  await expect.poll(() => workingUser(page)).toMatchObject({ firstName: workingName, height: 151, weight: 42 });
  await expect.poll(() => page.evaluate(async key => {
    const box = JSON.parse(sessionStorage.getItem(key));
    if (!box) return null;
    const copy = await VildaVault.decryptPayloadForCurrentUser(box.iv, box.data);
    return JSON.parse(copy.session[VildaPersistence.KEYS.MAIN_SESSION])?.user?.firstName || null;
  }, envelopeKey)).toBe(workingName);
}

async function coldReload(page) {
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(sessionStorage), Object.entries(localStorage)]));
  expect(stored).not.toContain(workingName);
}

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
  await page.evaluate(() => VildaVault.lock('manual'));
  await expect.poll(() => envelope(page)).toBeNull();
  await coldReload(page);
  await unlockFictionalAccount(page, password, owner);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
});

test('unlocking another local profile never restores the previous profile’s working measurements', async ({ page }) => {
  const other = await profile(page, 'Fikcyjne konto B');
  await page.evaluate(() => VildaVault.lock('manual'));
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
