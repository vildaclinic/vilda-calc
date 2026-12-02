import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test('pierwsze otwarcie Terminarza rozgrzewa Klirens dopiero po odtworzeniu sesji i pokazaniu kalendarza', async ({ page }) => {
  await page.clock.install();
  await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const menu = await visibleChromeMenu(page);
  const link = menu.locator('a[href="terminarz.html"]').first();
  await expect(link).toBeVisible();
  await page.route(/\/vilda_auth_ui\.js(?:\?|$)/, async route => {
    if (new URL(route.request().frame().url()).pathname !== '/terminarz.html') return route.continue();
    const response = await route.fetch();
    // Hold only the new document's real session restore. The HTML, load event,
    // AuthUI boot, vault and eventual calendar read all run normally.
    const gate = `{
      const restore = VildaVault.tryRestoreSession;
      VildaVault.tryRestoreSession = async function (...args) {
        await new Promise(resolve => { window.releaseCalendarSession = resolve; });
        return restore.apply(this, args);
      };
      window.addEventListener('load', () => { window.calendarLoadObserved = true; }, { once: true });
    }\n`;
    await route.fulfill({ response, body: gate + await response.text() });
  });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.evaluate(() => {
    // Make even an expired idle slot arrive as soon as the shell asks for it.
    // This controls ordering without waiting for a particular CPU speed.
    const idle = window.requestIdleCallback;
    window.restoreIdleScheduling = () => { window.requestIdleCallback = idle; };
    window.requestIdleCallback = callback => {
      queueMicrotask(() => callback({ didTimeout: true, timeRemaining: () => 0 }));
      return 0;
    };
  });
  await link.click({ noWaitAfter: true });
  await expect.poll(() => page.evaluate(() => {
    const pane = document.querySelector('#appPanes iframe[title="Terminarz"]')?.contentWindow;
    return Boolean(pane?.calendarLoadObserved && pane.releaseCalendarSession);
  })).toBe(true);
  const calendar = await shellFrame(page, 'Terminarz');
  const clearance = page.locator('#appPanes iframe[title="Kalkulator klirensu"]');
  await expect(clearance).toHaveCount(0);
  await page.evaluate(() => window.restoreIdleScheduling());
  await calendar.evaluate(() => window.releaseCalendarSession());
  await page.clock.resume();
  await expect(calendar.locator('#tzNext')).toBeEnabled();
  await expect(calendar.locator('.tz-title')).toBeVisible();
  await expect(clearance).toBeAttached({ timeout: 15_000 });
  await expect(clearance).toBeHidden();
  await expect(page.locator('#appPanes iframe[title="Terminarz"]')).toBeVisible();
});
