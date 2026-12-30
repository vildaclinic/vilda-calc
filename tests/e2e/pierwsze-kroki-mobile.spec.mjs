import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(150_000);

test('telefon podczas wizyty otwiera Pomoc z menu i wraca do niezapisanych pomiarów', async ({ page }) => {
  const { frame, ids, patients } = await prepareGabinet(page);
  await choosePatient(frame, patients.a.user.firstName);
  await openVisitAnalysis(frame, 'new');
  const masa = frame.locator('#weight');
  await masa.fill('47');
  await masa.blur();
  const stan = page.locator('#vildaHeaderSaveStatus [data-header-save-label]');
  await expect(stan).toHaveText('Niezapisane zmiany');
  const wizyta = () => frame.evaluate(async id => {
    const { visitId, mode } = window.VildaHomeEncounter.state(id);
    const zapisy = (await window.VildaVault.getPatientVisits(id)).map(row => [row.visitId, row.snapshotId, row.rev]);
    return { visitId, mode, zapisy };
  }, ids.a);
  const przed = await wizyta();
  expect(przed.mode).toBe('new');
  expect(przed.visitId).toBeTruthy();

  await visibleChromeMenu(page);
  const menu = page.locator('[data-vilda-chrome-drawer]');
  const pomoc = menu.locator('[data-ww-help-open]');
  await expect(pomoc).toHaveAccessibleName('Pomoc');
  await pomoc.click();
  const okno = page.locator('#ww-guide');
  await expect(okno).toBeVisible();
  await expect(okno).toContainText('Zacznij od pacjenta');
  await okno.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(okno).toContainText('dotknij nazwiska u góry');
  await expect(okno).toContainText('Zapisz zmiany');
  await expect(okno).toContainText('Zakończ wizytę');
  await expect(okno).not.toContainText(patients.a.user.firstName);
  expect(await okno.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await okno.getByRole('button', { name: 'Zamknij pomoc', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect(menu).toBeHidden();
  await expect(stan).toHaveText('Niezapisane zmiany');
  await expect(masa).toBeEditable();
  await expect(masa).toHaveValue('47');
  expect(await wizyta()).toEqual(przed);
});

test.describe('szeroki telefon w poziomie', () => {
  const rozmiar = { width: 1024, height: 480 };
  test.use({ viewport: rozmiar, screen: rozmiar });

  test('wskazówka zapisu odsyła do widocznego menu', async ({ page }) => {
    await page.route('https://**/*', route => route.abort());
    await createFictionalAccount(page, { shell: true, pro: false, waitForAccountReadyBeforeReload: true });
    await expect(page.locator('html')).toHaveClass(/\bvilda-phone-landscape\b/);
    await expect(page.locator('[data-vilda-chrome-menu-btn]')).toBeVisible();
    await expect(page.locator('.sidebar-nav')).toBeHidden();
    await page.locator('[data-ww-help-open]:visible').click();
    const okno = page.locator('#ww-guide');
    await okno.getByRole('button', { name: 'Dalej', exact: true }).click();
    await expect(okno).toContainText('Otwórz menu w lewym górnym rogu i wybierz Zapisz dane');
    await expect(okno).not.toContainText('W menu po lewej');
  });
});
