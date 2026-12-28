import { expect, test } from '../support/test-czas.mjs';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

// P-SPOZYCIE-F5-DIETA (docs/clinical/ALGORITHMS.md): po F5, przed zapisem nowego pacjenta, wracają dieta i strategia wybrane
// przez lekarza oraz wpis z imieniem i nazwiskiem wpisanym albo poprawionym po pomiarach. Dane wyłącznie fikcyjne.
test.beforeEach(prepareFictionalPlan);
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
const gotowy = page => page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
const wizyta = page => page.evaluate(() => window.VildaVisitContext.capture(null, { patientId: null, readOnly: true })?.visitId ?? null);
const karta = page => page.locator('#vhomeDietCard');
const POMIAR = { age: '13', ageMonths: '0', height: '168', weight: '76' };

async function wpisz(page, pola) {
  for (const [id, value] of Object.entries(pola)) await page.locator('#' + id).fill(value);
  if ('weight' in pola) await page.locator('#sex').selectOption('M');
  await page.locator('#' + Object.keys(pola).at(-1)).blur();
}
async function odswiez(page, opcje) {
  await gotowy(page);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, opcje);
}
/** „Zalecenia dietetyczne”: wybór jednego założenia planu i „Zastosuj”. */
async function wybierz(page, pole, wartosc) {
  await przycisk(page, 'Otwórz plan żywieniowy').click();
  const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await okno.locator(`[data-home-diet-field="${pole}"]`).selectOption(wartosc);
  await okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ }).click();
  await expect(okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ })).toBeDisabled();
  await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
  await expect(okno).toBeHidden();
}
/** Zapisana wizyta pacjenta o tym imieniu: plan i nazwisko, także jego kopia w wynikach wzrastania. */
const zapisana = (page, imie) => page.evaluate(async firstName => {
  const { patientId } = (await window.VildaVault.listPatients()).find(({ header }) => header.firstName === firstName);
  return (await window.VildaVault.getPatientVisits(patientId)).map(({ visitId, payload }) => ({ visitId, name: payload.name,
    kopia: payload.advanced.data.name, dieta: payload.plan.dietLevel, wybrana: payload.plan.dietaWybrana }));
}, imie);
async function zapisz(page) {
  await gotowy(page);
  await przycisk(page.locator('#vhomeGabinetAnalysis'), 'Zapisz pacjenta').click();
  await expect(przycisk(page, 'Następny pacjent')).toBeVisible();
}

test('„Redukcja masy” i wpis z nazwiskiem dopisanym po pomiarach wracają po dwóch F5; następny pacjent zaczyna od domyślnej', async ({ page }) => {
  await createFictionalVault(page);
  await openAnonymousForm(page);
  await wpisz(page, POMIAR);
  await expect(karta(page)).toContainText(/≤\s2\s500\skcal/);
  await wybierz(page, 'strategy', 'reduction');
  await expect(karta(page)).toContainText(/≤\s2\s350\skcal/);
  await wpisz(page, { lastName: 'Fikcyjny', firstName: 'Kontrolny' });
  const przed = await wizyta(page);
  expect(przed).toBeTruthy();

  for (const _ of [1, 2]) {
    await odswiez(page);
    await expect(page.locator('#gbRapidTitle')).toBeVisible();
    await expect(karta(page)).toContainText('Redukcja masy');
    await expect(karta(page)).toContainText(/≤\s2\s350\skcal/);
    expect(await wizyta(page)).toBe(przed);
  }
  await zapisz(page);
  expect(await zapisana(page, 'Kontrolny')).toEqual([{ visitId: przed, name: 'Fikcyjny Kontrolny', kopia: 'Fikcyjny Kontrolny', dieta: 'light', wybrana: false }]);

  await przycisk(page, 'Następny pacjent').click();
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  await expect(page.locator('#weight')).toHaveValue('');
  await page.waitForFunction(() => window.VildaPubertyAssessmentState?.canEdit() && !window.VildaDataImportExport.isMainSessionAutosavePaused());
  await wpisz(page, { lastName: 'Probny', firstName: 'Drugi', ...POMIAR });
  for (const _ of [1, 2]) {
    await expect(karta(page)).toContainText('Stabilizacja masy');
    await expect(karta(page)).toContainText(/≤\s2\s500\skcal/);
    await odswiez(page);
  }
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
});

test('dieta lekka z „Zaleceń dietetycznych” i wpis z nazwiskiem poprawionym po pomiarach wracają po F5 i zapisują się bez zmian', async ({ page }) => {
  await createFictionalVault(page);
  await openAnonymousForm(page);
  await wpisz(page, { lastName: 'Fikcyjn', firstName: 'Kontrolny', ...POMIAR, height: '155', weight: '80' });
  await expect(karta(page)).toContainText(/≤\s2\s050\skcal/);
  await wybierz(page, 'dietLevel', 'light');
  await expect(karta(page)).toContainText(/≤\s2\s200\skcal/);
  await wpisz(page, { lastName: 'Fikcyjny' });
  const przed = await wizyta(page);
  expect(przed).toBeTruthy();

  await odswiez(page);
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  await expect(page.locator('#dietLevel')).toHaveValue('light');
  await expect(karta(page)).toContainText(/≤\s2\s200\skcal/);
  expect(await wizyta(page)).toBe(przed);
  await zapisz(page);
  expect(await zapisana(page, 'Kontrolny')).toEqual([{ visitId: przed, name: 'Fikcyjny Kontrolny', kopia: 'Fikcyjny Kontrolny', dieta: 'light', wybrana: true }]);
});

test('konto Free, dorosły z nadmiarem masy: dieta lekka z „Drogi do normy” i jej limit zostają po dwóch F5', async ({ page }) => {
  const { frame } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await wpisz(frame, { age: '35', ageMonths: '0', height: '180', weight: '95' });
  const droga = page.locator('#bmiJourneyMount');
  await expect(droga).toContainText(/≤\s2\s350\skcal/);
  await droga.locator('[data-journey="diet"][data-key="light"]').click();
  await expect(droga).toContainText(/≤\s2\s600\skcal/);
  const przed = await wizyta(page);
  expect(przed).toBeTruthy();

  for (const _ of [1, 2]) {
    await odswiez(page, { pro: false });
    await expect(page.locator('#weight')).toHaveValue('95');
    await expect(page.locator('#dietLevel')).toHaveValue('light');
    await expect(droga).toContainText(/≤\s2\s600\skcal/);
    expect(await wizyta(page)).toBe(przed);
  }
});
