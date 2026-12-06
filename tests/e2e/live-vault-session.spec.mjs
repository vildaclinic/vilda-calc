import { expect, test } from '@playwright/test';

const password = 'Fikcyjny-Sejf-2026';
const hint = 'vilda-vault-session-v2';
const ready = page => page.waitForFunction(() => window.VildaAuthUI?.isBootReady());

test('po odświeżeniu i zmianie konta lokalny sejf wymaga uwierzytelnienia również offline', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('/index.html');
  await ready(page);
  await page.evaluate(key => sessionStorage.setItem(key, JSON.stringify({v:2,userId:'fikcyjne',keyB64:'stary-wpis'})), hint);
  await page.reload(); await ready(page);
  expect(await page.evaluate(key => sessionStorage.getItem(key), hint)).toBeNull();
  const first = await page.evaluate(password => VildaVault.createUser(password,{label:'Fikcyjna A', iterations:1000}), password);
  expect(await page.evaluate(key => Object.keys(JSON.parse(sessionStorage.getItem(key))).sort(), hint))
    .toEqual(['expiresAtISO','label','savedAtISO','userId','v']);
  await page.reload(); await ready(page);
  expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
  await context.setOffline(true);
  await page.evaluate(([id,password]) => VildaVault.unlockUser(id,password), [first.userId,password]);
  expect(await page.evaluate(() => VildaVault.getCurrentUser().userId)).toBe(first.userId);
  await page.evaluate(() => VildaVault.lock());
  const second = await page.evaluate(password => VildaVault.createUser(password,{label:'Fikcyjna B',iterations:1000}), password);
  expect(second.userId).not.toBe(first.userId);
  expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)).userId,hint)).toBe(second.userId);
  await page.evaluate(() => VildaVault.lock());
  expect(await page.evaluate(() => VildaVault.tryRestoreSession())).toBe(false);
  expect(await page.evaluate(key => sessionStorage.getItem(key), hint)).toBeNull();
});
