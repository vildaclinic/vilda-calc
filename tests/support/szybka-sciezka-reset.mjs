import { expect } from '@playwright/test';
import { shellFrame } from './centile-live-fixture.mjs';
import { closeChromeMenu, visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from './clear-current-state-fixture.mjs';
import { choosePatient, startAnonymousMeasurement } from './gabinet-patient-fixture.mjs';

export async function przejdz(page, tytul) {
  const dock = page.locator(`#mobileBottomDock a[href$="#/${tytul.toLowerCase()}"]`);
  if (await dock.isVisible()) await dock.click();
  else {
    const menu = await visibleChromeMenu(page);
    const adres = tytul === 'DocPro' ? 'docpro.html' : 'index.html';
    await menu.locator(`a[href="${adres}"]`).first().click();
  }
  await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
}

function kartoteka(ramka) {
  return ramka.evaluate(async () => {
    const baza = window.VildaVault;
    const ids = (await baza.listPatients({ strict: true })).map(p => p.patientId).sort();
    return Promise.all(ids.map(id => baza.getPatient(id)));
  });
}

async function sprawdzPustyDocPro(page) {
  const docpro = await shellFrame(page, 'DocPro');
  await prepareDocProUserFlow(docpro);
  await expect.poll(() => docpro.evaluate(() => {
    const pola = ['firstName', 'lastName', 'name', 'dobInput', 'height', 'weight'];
    return Object.fromEntries(pola.map(id => [id, document.getElementById(id).value]));
  })).toEqual({ firstName: '', lastName: '', name: '', dobInput: '', height: '', weight: '' });
  await expect(docpro.locator('#firstName')).toBeEditable();
  const menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-patient-name]')).toHaveText('Wybierz pacjenta');
  await expect(menu.locator('[data-menu-save-label]')).toHaveText('Brak danych');
  await closeChromeMenu(page);
  expect(await docpro.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  return docpro;
}

export async function sprawdzResetPoSzybkiejSciezce(start) {
  const page = start.page();
  const przed = await kartoteka(start);
  const kafle = start.locator('#vhomeGabinetStart');

  await choosePatient(start, 'Antoni');
  await przejdz(page, 'Start');
  await expect(kafle.locator('.vgs-open-card')).toBeVisible();
  const ukryty = page.locator('iframe.app-pane[title="DocPro"]');
  await expect(ukryty).toBeHidden();
  await expect(ukryty.contentFrame().locator('#firstName')).toHaveValue('Antoni', { timeout: 15_000 });
  await expect(ukryty.contentFrame().locator('#weight')).toHaveValue('46');

  await startAnonymousMeasurement(start);
  await przejdz(page, 'Start');
  await expect(kafle.locator('[data-entry="office"]')).toBeVisible();
  await expect(kafle.locator('.vgs-open-card')).toBeHidden();
  await przejdz(page, 'DocPro');
  await sprawdzPustyDocPro(page);

  // Opuszczenie narzędzia mogłoby ponownie zapisać poprzednie dane w sesji.
  await przejdz(page, 'Start');
  await expect(kafle.locator('[data-entry="office"]')).toBeVisible();
  await expect(start.locator('#firstName')).toHaveValue('');
  await przejdz(page, 'DocPro');
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible({ timeout: 20_000 });
  const po = await sprawdzPustyDocPro(page);
  expect(await kartoteka(po)).toEqual(przed);
}
