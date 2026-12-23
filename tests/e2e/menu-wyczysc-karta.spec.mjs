import { expect, test } from '@playwright/test';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

test.use({
  serviceWorkers: 'block', reducedMotion: 'reduce',
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(180_000);

async function fixture(page) {
  const { frame, ids } = await prepareGabinet(page);
  await openPatientOverview(frame, ids.a);
  const records = () => frame.evaluate(async ids => Promise.all([ids.a, ids.b].map(async id => ({
    visits: await window.VildaVault.getPatientVisits(id),
    notes: await window.VildaVault.listPatientNotesForPatient(id),
  }))), ids);
  const before = await records();
  const current = () => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const close = frame.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
  return { frame, ids, records, before, current, close };
}

async function clearChart(page) {
  const menu = await visibleChromeMenu(page);
  const clear = menu.locator('[data-menu-clear]');
  await expect(clear).toHaveAttribute('data-clear-mode', 'card', {timeout: 15_000});
  await expect(menu.locator('.chrome-menu-save')).toHaveAttribute('aria-disabled', 'true');
  await clear.click();
  await expect(page.locator('#vildaClearRecovery')).toBeHidden();
}

test('Przegląd tej samej karty wraca z narzędzi, kafli i Gabinetu bez tworzenia wizyty', async ({ page }) => {
  const { frame, ids, records, before, current, close } = await fixture(page);
  const visit = () => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const first = await visit();
  expect(first.mode).toBe('browse');
  for (const route of ['terminarz', 'ustawienia', 'edu', 'homa', 'steroidy', 'cukrzyca', 'tiles', 'office']) {
    await test.step(route, async () => {
      if (route === 'tiles' || route === 'office') {
        await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
        await expect(frame.locator('[data-vhome-screen="start"]')).toBeVisible();
        if (route === 'office') await frame.locator('#vhomeGabinetStart [data-entry="office"]').click();
      } else {
        await page.evaluate(key => window.VildaShell.navigate(key), route);
        await page.waitForFunction(key => {
          const win = document.querySelector('iframe.app-pane:not([hidden])')?.contentWindow;
          return window.VildaShell.getCurrentRoute() === key && win?.document.readyState === 'complete' &&
            win.VildaSession?.isLoggedIn() && (!win.VildaAuthUI || win.VildaAuthUI.isBootReady());
        }, route);
      }
      await clearChart(page);
      await expect(close).toBeVisible();
      await expect(close).toContainText('Antoni');
      await close.getByRole('button', { name: 'Anuluj' }).click();
      expect(await current()).toBe(ids.a);
      expect(await visit()).toMatchObject({ mode: 'browse', visitId: first.visitId, revision: first.revision });
      await expect(frame.locator('[data-vhome-screen="overview"]')).toBeVisible();
    });
  }
  expect(await records()).toEqual(before);
  expect(page.context().pages()).toHaveLength(1);
});

for (const width of [1440, 390]) {
  test(width + ' px – Wyczyść w Jednostkach lab. chroni wpisany pakiet, następnie zamyka kartę w tym samym oknie', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { frame, ids, records, before, current, close } = await fixture(page);
    await (await visibleChromeMenu(page)).locator('a[href="przelicznik-jednostek.html"]').click();
    const lab = await shellFrame(page, 'Jednostki laboratoryjne');
    // Fikcyjny plan z Gabinetu wymaga potwierdzenia także w nowym dokumencie Lab (#1365, #1367).
    // Bez niego pakiet czeka na weryfikację planu i blokuje wpis.
    await useSavedFixturePlan(lab);
    await lab.locator('#labModePackage').click();
    const tsh = lab.locator('#labPkgValue-tsh');
    await tsh.fill('4,1');
    await expect.poll(() => lab.evaluate(() => window.VildaLabClearState.read())).toBe('pending');
    await clearChart(page);
    await expect(page).toHaveURL(/#\/lab$/u);
    await closeChromeMenu(page);
    await expect(close).toBeHidden();
    await expect(tsh).toHaveValue('4,1');
    expect(await current()).toBe(ids.a);
    await lab.locator('#labPkgClear').click();
    await expect.poll(() => lab.evaluate(() => window.VildaLabClearState.read())).toBe('ready');
    await clearChart(page);
    await expect(close).toBeVisible();
    await expect(close).toContainText('Antoni');
    await close.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
    expect(await current()).toBeNull();
    expect(await records()).toEqual(before);
    expect(page.context().pages()).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
