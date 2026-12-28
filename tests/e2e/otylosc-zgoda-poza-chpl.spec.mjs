import { expect } from '@playwright/test';
import { test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-OTYLOSC-ZGODA-CHPL (docs/clinical/ALGORITHMS.md): zgoda na lek poza ChPL nie przechodzi na następnego pacjenta.
// Prawdziwe drogi, na których dokument DocPro zostaje ten sam. Przed poprawką u pacjenta B nie było pytania:
//   ZG-1 samodzielna docpro.html, B wczytany z „Bazy pacjentów”; tu też: u tego samego pacjenta zmiana masy nie pyta,
//   ZG-2 powłoka, „Wyczyść”,
//   ZG-3 powłoka, „Zamknij kartę pacjenta” na stronie Start.
// A — 10 lat, B — 9 lat, Wegovy (ChPL od 12 lat). Dane wyłącznie FIKCYJNE. Reguła bez przeglądarki:
// tests/unit/otylosc-zgoda-poza-chpl.test.mjs.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

const PYTANIE = 'jest poza wskazaniem rejestracyjnym ChPL dla wybranego leku';
const ZALECENIA = 'Zalecenia dla pacjenta – Wegovy (semaglutyd)';
const pacjent = (firstName, sex, age, height, weight) => {
  const p = fictionalPatient({ firstName, sex, age, height, weight });
  p.advanced.data.measurements = [{ ageMonths: 84, height: 125, weight: 40 }];
  return p;
};
const pacjenci = () => ({ a: pacjent('Antoni', 'M', 10, 145, 65), b: pacjent('Beata', 'F', 9, 138, 58) });

/** Zbiera pytania o lek poza ChPL. Zgadza się na każde, chyba że `odmow` jest ustawione. */
function pytaniaChpl(page) {
  const p = { teksty: [], odmow: false };
  page.on('dialog', (d) => {
    const chpl = d.message().includes(PYTANIE);
    if (chpl) p.teksty.push(d.message());
    (chpl && p.odmow ? d.dismiss() : d.accept()).catch(() => {});
  });
  return p;
}

async function wybierzWegovy(doc) {
  await expect(async () => {
    if (!await doc.locator('#obesityCard').isVisible()) await doc.locator('#toggleObesityTherapy').click({ timeout: 2000 });
    await expect(doc.locator('#obesityTabRecPanel')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  await doc.locator('#obesitySubstance').selectOption('semaglutide');
  await doc.locator('#obesityBrand').selectOption('wegovy');
}

/** Pacjent B: pytanie pada jeszcze raz, a po odmowie nie ma zaleceń ani tekstu do skopiowania. */
async function pytaPrzyB(doc, pytania) {
  expect(await doc.evaluate(() => window.__dokumentA), 'to nadal ten sam dokument DocPro').toBe(true);
  await expect(doc.locator('#age')).toHaveValue('9');
  // Na tym opiera się reguła: zmiana pacjenta czyści obie listy. Z lekiem A na liście B miałby zalecenia bez wyboru.
  await expect(doc.locator('#obesitySubstance')).toHaveValue('');
  await expect(doc.locator('#obesityBrand')).toHaveValue('');
  await expect(doc.locator('#obesityResult')).not.toContainText(ZALECENIA);
  pytania.odmow = true;
  await wybierzWegovy(doc);
  expect(pytania.teksty).toHaveLength(2);
  expect(pytania.teksty[1]).toContain('Wiek pacjenta (9 l.)');
  await expect(doc.locator('#obesityResult')).toContainText('zalecenia nie zostały wygenerowane');
  await expect(doc.locator('#obesityResult')).not.toContainText(ZALECENIA);
  expect(await doc.locator('#obesityCopyRec').evaluate((b) => b.dataset.copyText)).toBe('');
}

async function zgodaPrzyA(doc, pytania) {
  await doc.evaluate(() => { window.__dokumentA = true; });
  await wybierzWegovy(doc);
  expect(pytania.teksty).toHaveLength(1);
  await expect(doc.locator('#obesityResult')).toContainText(ZALECENIA);
}

test('ZG-1 samodzielna docpro.html: B wczytany po A dostaje pytanie, a zmiana masy u A nie', async ({ page }) => {
  const pytania = pytaniaChpl(page);
  const { ids } = await createFictionalVault(page, { pwzNumber: '6000001' }, pacjenci());
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await useSavedFixturePlan(page);
  await readyForPatient(page);
  await page.waitForFunction(() => window.VildaDocproStatePersistence.isReady());
  await expect(async () => {
    const potwierdz = page.locator('#professionalConfirmBtn');
    if (await potwierdz.isVisible()) await potwierdz.click();
    await expect(page.locator('#toggleObesityTherapy')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });

  await loadPatient(page, ids.a, 'new');
  await page.locator('#weight').fill('65');
  await page.locator('#height').fill('145');
  await zgodaPrzyA(page, pytania);
  await page.locator('#weight').fill('66');
  await expect(page.locator('#obesityResult')).toContainText(ZALECENIA);
  expect(pytania.teksty, 'zmiana masy u tego samego pacjenta nie pyta').toHaveLength(1);

  await loadPatient(page, ids.b, 'new');
  await pytaPrzyB(page, pytania);
});

async function nowaWizyta(start, id, masa, wzrost) {
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await start.locator('#weight').fill(masa);
  await start.locator('#height').fill(wzrost);
  await start.locator('#height').blur();
}

async function docproZMenu(page, id) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await doc.waitForFunction((pid) => document.readyState === 'complete' && sessionStorage.getItem('vildaCurrentPatientId') === pid
    && !window.VildaPanelPacjent?.nieaktualny() && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, id, { timeout: 60_000 });
  const potwierdz = doc.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  return doc;
}

const ZMIANY = {
  'ZG-2 powłoka: „Wyczyść”, potem B': async (page) => {
    await (await visibleChromeMenu(page)).getByRole('button', { name: 'Wyczyść', exact: true }).click();
  },
  'ZG-3 powłoka: „Zamknij kartę pacjenta” na Start, potem B': async (page, start) => {
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    await start.locator('#vhomeGabinetHeader [data-close-patient]').click();
  },
};
for (const [nazwa, zakoncz] of Object.entries(ZMIANY)) {
  test(`${nazwa} — pytanie pada przy każdym pacjencie`, async ({ page }) => {
    const pytania = pytaniaChpl(page);
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, pacjenci());
    await useSavedFixturePlan(start);
    await nowaWizyta(start, ids.a, '65', '145');
    const doc = await docproZMenu(page, ids.a);
    await zgodaPrzyA(doc, pytania);

    await zakoncz(page, start);
    await page.frameLocator('iframe.app-pane:not([hidden])').getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij', exact: true }).click();
    await doc.waitForFunction(() => !sessionStorage.getItem('vildaCurrentPatientId') && !window.VildaPersistence.isClearInProgress(), null, { timeout: 30_000 });
    await nowaWizyta(start, ids.b, '58', '138');
    await pytaPrzyB(await docproZMenu(page, ids.b), pytania);
  });
}
