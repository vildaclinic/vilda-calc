import { expect, test } from '@playwright/test';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { wrocNaStart } from '../support/start-otwarta-karta.mjs';

test('przejścia Notatnik → Terminarz → Notatnik zachowują status szkicu wizyty', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  await runCardAction(start, 'start');
  const wizyta = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  await expect.poll(wizyta, { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false, snapshotId: null });
  const szkic = await wizyta();
  await wrocNaStart(start, ids.a, szkic);
  const menu = await visibleChromeMenu(page);
  const status = menu.locator('[data-menu-save-status]');
  const potwierdzone = new Set();
  for (const [plik, tytul] of [['notatki', 'Notatnik'], ['terminarz', 'Terminarz'], ['notatki', 'Notatnik']]) {
    await menu.locator(`a[href="${plik}.html"]`).click();
    await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
    const widok = await shellFrame(page, tytul);
    // Nowy dokument panelu potwierdza zapisany fikcyjny plan PRO raz, przy pierwszym wejściu
    // (jak Lab w #1365 i #1367). Od #1362 bez planu szkic wizyty czeka na VildaGrowthMode.
    // Powrót do tego samego dokumentu sprawdzamy bez pomocy testu.
    if (!potwierdzone.has(tytul)) {
      await useSavedFixturePlan(widok);
      potwierdzone.add(tytul);
    }
    await widok.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked()
      && window.VildaSaveStatusIndicator?.isReadyForSharedReference?.());
    await expect(menu.locator('[data-menu-patient-name]')).toContainText('Antoni');
    await expect(status).toHaveText('Szkic wizyty');
    await expect(page.locator('#vildaHeaderSaveStatus')).toHaveAttribute('data-save-state', 'draft');
    await status.click();
    await expect(page.locator('[data-visit-hero] .vsp-hero-sub')).toContainText('pierwszy zapis');
    await page.keyboard.press('Escape');
  }
  await wrocNaStart(start, ids.a, szkic);
  await expect.poll(wizyta).toEqual(szkic);
});

test('Start pokazuje kartę do odczytu po powrocie z DocPro i Klirensu i pozwala ją zamknąć', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const odczyt = await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  expect(odczyt.mode).toBe('browse');
  expect(odczyt.visitId).toBeTruthy();
  const panel = await wrocNaStart(start, ids.a, odczyt);
  const menu = await visibleChromeMenu(page);
  for (const [plik, tytul] of [['docpro.html', 'DocPro'], ['kalkulator-klirens.html', 'Kalkulator klirensu']]) {
    const link = menu.locator(`a[href="${plik}"]`).first();
    if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
    await link.click();
    await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
    const narzedzie = await shellFrame(page, tytul);
    const potwierdzenie = narzedzie.locator('#professionalConfirmBtn');
    if (await potwierdzenie.isVisible()) await potwierdzenie.click();
    await narzedzie.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    await wrocNaStart(start, ids.a, odczyt);
    await expect(menu.locator('[data-menu-patient-name]')).toContainText('Antoni');
    await expect(panel.locator('.vgs-open-pill')).toHaveText('Tylko odczyt');
  }

  await panel.getByRole('button', { name: 'Zamknij kartę', exact: true }).click();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'office');
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expect(menu.locator('[data-menu-patient-name]')).toHaveText('Wybierz pacjenta');
  await start.locator('#gbEntryHeader').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(start.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  await expect(panel).toBeHidden();
});
