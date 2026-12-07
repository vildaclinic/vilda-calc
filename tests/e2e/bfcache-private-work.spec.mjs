import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { enterWork, openDocPro, password, profile, ready, signOut, workingName, workingUser } from '../support/cold-tab-work.mjs';

test.use({
  channel: 'chromium',
  serviceWorkers: 'block',
  launchOptions: async ({ launchOptions }, use) => {
    await use({ ...launchOptions, ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  },
});

test.beforeEach(prepareFictionalPlan);
test.beforeEach(openDocPro);

test('Back from a cached private document keeps the old view concealed until a fresh login', async ({ page }) => {
  test.setTimeout(180_000);
  page.on('dialog', dialog => dialog.accept());
  const second = await profile(page, 'Fikcyjne konto B');
  await signOut(page);
  const observationKey = 'fixture-bfcache-private-return';
  await page.addInitScript(key => {
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      const root = document.documentElement;
      sessionStorage.setItem(key, JSON.stringify({
        hidden: root.hidden || getComputedStyle(root).visibility === 'hidden' || getComputedStyle(root).display === 'none',
        unlocked: Boolean(window.VildaVault?.isUnlocked()),
      }));
    });
  }, observationKey);
  await page.goto('/docpro.html');
  await ready(page);
  await profile(page, 'Fikcyjne konto A');
  await enterWork(page);
  const previousDocument = await page.evaluate(() => performance.timeOrigin);
  // Another document signing in sends a BroadcastChannel message, which can evict the history entry.
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForFunction(key => sessionStorage.getItem(key), observationKey, { timeout: 30_000 });
  await page.waitForFunction(previous => performance.timeOrigin !== previous, previousDocument, { timeout: 30_000 });
  await ready(page);
  expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), observationKey)).toEqual({ hidden: true, unlocked: false });
  expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
  await unlockFictionalAccount(page, password, second);
  expect((await workingUser(page))?.firstName).not.toBe(workingName);
  await expect(page.locator('#firstName')).not.toHaveValue(workingName);
});
