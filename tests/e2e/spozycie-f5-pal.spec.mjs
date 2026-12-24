import { expect, test } from '../support/test-czas.mjs';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

// P-SPOZYCIE-F5-PAL (docs/clinical/ALGORITHMS.md): po F5 „Szybka ścieżka” nowego pacjenta wraca z PAL wybranym przez
// lekarza, a PAL domyślny dalej idzie za masą. Na koncie Free wraca też PAL z „Drogi do normy”. Dane wyłącznie fikcyjne.
test.beforeEach(prepareFictionalPlan);
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
const gotowy = page => page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
const wizyta = page => page.evaluate(() => window.VildaVisitContext.capture(null, { patientId: null, readOnly: true })?.visitId ?? null);
const szkic = page => page.evaluate(() => {
  const s = window.VildaPersistence.readMainSession();
  return { karta: s?.intake?.pal ?? null, plan: s?.plan?.palFactor ?? null, masa: s?.user?.weight ?? null, wizyta: s?.visit?.visitId ?? null };
});

async function szybkaSciezka(page, { height, weight }) {
  await createFictionalVault(page);
  await openAnonymousForm(page);
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  for (const [id, value] of Object.entries({ lastName: 'Fikcyjny', firstName: 'Kontrolny', age: '13', ageMonths: '0', height, weight })) {
    await page.locator('#' + id).fill(value);
  }
  await page.locator('#sex').selectOption('M');
  await page.locator('#weight').blur();
}

async function odswiez(page) {
  await gotowy(page);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
}

test('PAL 1,8 z „Szacowanego spożycia” i wpis „Szybkiej ścieżki” wracają po dwóch F5 i zapisują się bez zmian', async ({ page }) => {
  await szybkaSciezka(page, { height: '158', weight: '46' });
  const pomiary = await otworzPomiaryWzrostu(page);
  for (const [i, wartosci] of [['10', '0', '141', '33'], ['12', '0', '153', '40']].entries()) {
    await przycisk(pomiary, '+ Dodaj pomiar').click();
    const puste = pomiary.locator('[data-growth-row^="new-"]');
    await expect(puste).toHaveCount(i + 1);
    const klucz = await puste.evaluateAll(rows => rows.find(row => !row.querySelector('[data-growth-history-field="2"]').value).dataset.growthRow);
    for (const [pole, value] of wartosci.entries()) {
      await pomiary.locator(`[data-growth-row="${klucz}"] [data-growth-history-field="${pole}"]`).fill(value);
    }
  }
  await przycisk(pomiary, 'Zastosuj dane').click();
  await expect(pomiary).toBeHidden();

  const wiecej = page.locator('#vhomeOtherToolsToggle');
  if (await wiecej.getAttribute('aria-expanded') === 'false') await wiecej.click();
  await page.locator('[data-home-tool="intake"]').click();
  const okno = page.locator('#vhomeToolDialog'), narzedzie = okno.frameLocator('iframe[data-home-tool-draft]');
  await expect(narzedzie.locator('#intakePal')).toHaveValue('1.6');
  await expect(narzedzie.locator('.vhome-tool-intake-result')).toContainText('2362');
  await narzedzie.locator('#intakePal').selectOption('1.8');
  await expect(narzedzie.locator('.vhome-tool-intake-result')).toContainText('2642');
  await przycisk(okno, 'Zastosuj dane').click();
  await expect(okno).toBeHidden();
  await expect.poll(async () => (await szkic(page)).karta).toBe('1.8');
  const przed = await wizyta(page);
  expect(przed).toBeTruthy();

  for (const _ of [1, 2]) {
    await odswiez(page);
    await expect(page.locator('#gbRapidTitle')).toBeVisible();
    await expect(page.locator('#intakePal')).toHaveValue('1.8');
    await expect(page.locator('#palFactor')).toHaveValue('1.6');
    await expect.poll(() => page.evaluate(() => Math.round(window.intakeEstimatedKcalPerDay))).toBe(2642);
    expect(await wizyta(page)).toBe(przed);
  }

  await gotowy(page);
  await przycisk(page.locator('#vhomeGabinetAnalysis'), 'Zapisz pacjenta').click();
  await expect(przycisk(page, 'Następny pacjent')).toBeVisible();
  const zapis = await page.evaluate(async () => {
    const { patientId } = (await window.VildaVault.listPatients()).find(({ header }) => header.firstName === 'Kontrolny');
    return (await window.VildaVault.getPatientVisits(patientId)).map(({ visitId, payload }) => ({ visitId,
      pal: payload.intake.pal, kcal: Math.round(payload.intake.estKcalPerDay), plan: payload.plan.palFactor, wybrany: payload.plan.palWybrany }));
  });
  expect(zapis).toEqual([{ visitId: przed, pal: '1.8', kcal: 2642, plan: 1.6, wybrany: false }]);
});

test('nadmiar masy: wpis wraca po F5, PAL domyślny idzie za masą, a PAL 1,8 z „Zaleceń dietetycznych” zostaje', async ({ page }) => {
  await szybkaSciezka(page, { height: '168', weight: '76' });
  await expect(page.locator('#palFactor')).toHaveValue('1.4');
  await expect.poll(async () => (await szkic(page)).masa).toBe(76);
  const przed = await wizyta(page);

  await odswiez(page);
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  expect(await wizyta(page)).toBe(przed);
  for (const [masa, pal] of [['52', '1.6'], ['76', '1.4']]) {
    await page.locator('#weight').fill(masa);
    await page.locator('#weight').blur();
    await expect(page.locator('#palFactor')).toHaveValue(pal);
    await expect(page.locator('#intakePal')).toHaveValue(pal);
  }

  await przycisk(page, 'Otwórz plan żywieniowy').click();
  const zalecenia = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await zalecenia.locator('[data-home-diet-field="palFactor"]').selectOption('1.8');
  await zalecenia.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ }).click();
  await expect(page.locator('#palFactor')).toHaveValue('1.8');
  await przycisk(zalecenia, 'Zamknij zalecenia dietetyczne').click();
  await expect(zalecenia).toBeHidden();
  await expect.poll(async () => (await szkic(page)).plan).toBe(1.8);

  await odswiez(page);
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  expect(await wizyta(page)).toBe(przed);
  await expect(page.locator('#palFactor')).toHaveValue('1.8');
  await expect(page.locator('#intakePal')).toHaveValue('1.8');
});

test('konto Free, dorosły z nadmiarem masy: PAL 2,0 z „Drogi do normy” i zalecane kcal/d zostają po dwóch F5', async ({ page }) => {
  const { frame } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await frame.locator('#sex').selectOption('M');
  for (const [id, value] of Object.entries({ age: '40', ageMonths: '0', height: '180', weight: '95' })) await frame.locator('#' + id).fill(value);
  await frame.locator('#weight').blur();
  const droga = page.locator('#bmiJourneyMount');
  await expect(page.locator('#palFactor')).toHaveValue('1.6');
  await expect(droga).toContainText(/≤\s2\s350\skcal/);
  await droga.locator('[data-journey="pal"][data-key="2.0"]').click();
  await expect(droga).toContainText(/≤\s3\s050\skcal/);
  const przed = await wizyta(page);
  expect(przed).toBeTruthy();

  for (const _ of [1, 2]) {
    await gotowy(page);
    await page.reload({ waitUntil: 'load' });
    await readyForPatient(page, { pro: false });
    await expect(page.locator('#weight')).toHaveValue('95');
    await expect(droga).toContainText(/≤\s3\s050\skcal/);
    await expect(page.locator('#palFactor')).toHaveValue('2.0');
    await expect(page.locator('#intakePal')).toHaveValue('2.0');
    expect(await wizyta(page)).toBe(przed);
  }
});
