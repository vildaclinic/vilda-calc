import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { wrocNaStart } from '../support/start-otwarta-karta.mjs';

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
