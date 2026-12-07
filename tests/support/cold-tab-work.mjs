import { expect } from '@playwright/test';
import { czekajNaOdtworzenieSesji } from './sesja-czekanie.mjs';
import { unlockFictionalAccount } from './unlock-fictional-account.mjs';

const envelopeKey = 'vilda-cold-tab-work-v1';
export const workingName = 'FikcyjnaRoboczaKartoteka';
export const password = 'Fikcyjne!Konto-294';
export async function ready(page) {
  await page.waitForFunction(() => window.VildaVault || window.VildaSession?.ensureAuthLoaded);
  await page.evaluate(() => window.VildaVault ? undefined : window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady() && window.VildaPersistence);
}

export async function openDocPro({ page }) {
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    localStorage.setItem('pwzNumber', '0000000');
  });
  await page.goto('/docpro.html');
  await ready(page);
}

export async function profile(page, label) {
  const { userId } = await page.evaluate(([pw, label]) =>
    VildaVault.createUser(pw, { label, iterations: 10000 }), [password, label]);
  await unlockFictionalAccount(page, password, userId);
  return userId;
}

export const envelope = page => page.evaluate(key => sessionStorage.getItem(key), envelopeKey);
export const workingUser = page => page.evaluate(() => {
  const user = window.VildaPersistence.readMainSession()?.user;
  return user && { firstName: user.firstName, height: Number(user.height), weight: Number(user.weight) };
});

export async function enterWork(page, firstName = workingName) {
  await page.waitForFunction(() => window.VildaProAccess && window.VildaDataImportExport?.saveMainSessionNow);
  await czekajNaOdtworzenieSesji(page);
  await page.waitForFunction(() => !window.__vildaPersistRestoring && !VildaPersistence.isClearInProgress()
    && Date.now() >= Number(window.__vildaPersistClearUntil || 0));
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    const toggle = document.querySelector('#resultsModeToggle');
    if (toggle && !toggle.checked) { toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.locator('#lastName').fill('Testowa');
  await page.locator('#firstName').fill(firstName);
  await page.locator('#height').fill('151');
  await page.locator('#weight').fill('42');
  await page.locator('#weight').blur();
  await expect(page.locator('#firstName')).toHaveValue(firstName);
  await expect.poll(() => page.evaluate(() => window.VildaDataImportExport.saveMainSessionNow())).toBe(true);
  await expect.poll(() => workingUser(page)).toMatchObject({ firstName, height: 151, weight: 42 });
  await expect.poll(() => page.evaluate(async key => {
    const box = JSON.parse(sessionStorage.getItem(key));
    if (!box) return null;
    const copy = await VildaVault.decryptPayloadForCurrentUser(box.iv, box.data);
    return JSON.parse(copy.session[VildaPersistence.KEYS.MAIN_SESSION])?.user?.firstName || null;
  }, envelopeKey)).toBe(firstName);
}

export async function coldReload(page, firstName = workingName) {
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
  expect((await workingUser(page))?.firstName).not.toBe(firstName);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(sessionStorage), Object.entries(localStorage)]));
  expect(stored).not.toContain(firstName);
}

export async function signOut(page) {
  await Promise.all([
    page.waitForEvent('framenavigated', frame => frame === page.mainFrame()),
    page.evaluate(() => VildaVault.lock('manual')),
  ]);
  await ready(page);
  expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
}
