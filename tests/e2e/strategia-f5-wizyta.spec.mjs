import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient,
} from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-STRATEGIA-ZAPIS i P-STRATEGIA-F5-WIZYTA (docs/clinical/ALGORITHMS.md). Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000, chwila: '2026-12-17T13:00:00Z' });
test.setTimeout(240_000);

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
const CHLOPIEC = { height: '168', weight: '76' };
const zapisz = async page => przycisk(await visibleChromeMenu(page), 'Zapisz zmiany');
const stanZapisu = page => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);
const wizyta = (page, id) => page.evaluate(patientId => {
  const { mode, visitId, busy } = window.VildaHomeEncounter.state(patientId);
  return { mode, visitId, busy };
}, id);
const analiza = page => page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
/** Karta diety na „Analizie”: nazwa strategii i limit kcal na dobę. */
async function plan(page, strategia, kcal) {
  const karta = page.locator('#vhomeDietCard');
  await expect(karta).toContainText(strategia);
  await expect(karta).toContainText(new RegExp(`≤\\s${kcal.replace(' ', '\\s')}\\skcal`));
}
const zapisanyPlan = (page, id) => page.evaluate(async patientId =>
  (await window.VildaVault.getPatient(patientId)).snapshots[0].payload.plan, id);
/** Strategia w formularzu, także gdy nie ma karty diety. */
const pole = page => page.evaluate(() => document.getElementById('reduceToggle').checked ? 'reduction'
  : document.getElementById('stabilizationToggle').checked ? 'stabilization' : null);
async function wybierz(page, strategia) {
  await przycisk(page, 'Otwórz plan żywieniowy').click();
  const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await okno.locator('[data-home-diet-field="strategy"]').selectOption(strategia);
  const zastosuj = okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ });
  await zastosuj.click();
  await expect(zastosuj).toBeDisabled();
  await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
  await expect(okno).toBeHidden();
}
async function odswiez(page, id) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  if (!id) return;
  await expect.poll(async () => (await wizyta(page, id)).busy, { timeout: 30_000 }).toBe(false);
  await analiza(page);
}
async function nowaWizyta(page, id) {
  await openPatientOverview(page, id);
  await openVisitAnalysis(page, 'new');
  await fillMeasurement(page, CHLOPIEC);
  await plan(page, 'Stabilizacja masy', '2 450');
}

test('nowa wizyta zapisanego pacjenta: „Redukcja masy” wraca po F5 i po ponownym otwarciu zapisanej wizyty, a następna wizyta ma domyślną', async ({ page }) => {
  const { ids } = await createFictionalVault(page, undefined, { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Bartosz' }) });
  await nowaWizyta(page, ids.a);
  await wybierz(page, 'reduction');
  const { visitId } = await wizyta(page, ids.a);
  for (const _ of [1, 2]) {
    await plan(page, 'Redukcja masy', '2 350');
    await odswiez(page, ids.a);
    expect(await wizyta(page, ids.a)).toMatchObject({ mode: 'new', visitId });
  }
  await plan(page, 'Redukcja masy', '2 350');

  await (await zapisz(page)).click();
  await expect.poll(() => stanZapisu(page), { timeout: 60_000 }).toBe('saved');
  await odswiez(page, ids.a);
  await plan(page, 'Redukcja masy', '2 350');
  await expect.poll(() => stanZapisu(page)).toBe('saved');

  await runCardAction(page, 'finish');
  await expect.poll(async () => (await wizyta(page, ids.a)).mode, { timeout: 60_000 }).toBe('browse');
  await odswiez(page);
  await expect.poll(() => pole(page)).toBe('reduction');
  expect((await wizyta(page, ids.a)).mode).toBe('browse');
  expect(await zapisanyPlan(page, ids.a)).toMatchObject({ strategia: 'reduction' });

  // Ponowne otwarcie zapisanej wizyty.
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await plan(page, 'Redukcja masy', '2 350');
  await expect.poll(() => stanZapisu(page)).toBe('saved');

  // Następna wizyta tej samej osoby i wizyta innej osoby zaczynają od domyślnej, także po F5.
  await nowaWizyta(page, ids.a);
  await odswiez(page, ids.a);
  await plan(page, 'Stabilizacja masy', '2 450');
  await wybierz(page, 'reduction');
  await nowaWizyta(page, ids.b);
  await odswiez(page, ids.b);
  await plan(page, 'Stabilizacja masy', '2 450');
});

test('otwarta zapisana wizyta: zmiana strategii jest niezapisaną zmianą, a po zapisie wraca przy ponownym otwarciu', async ({ page }) => {
  const dane = fictionalPatient({ firstName: 'Anna', sex: 'F', age: 8, height: 130, weight: 48 });
  Object.assign(dane.advanced, { motherHeight: 160, fatherHeight: 172 });
  Object.assign(dane.advanced.data, { motherHeight: 160, fatherHeight: 172,
    measurements: [{ ageMonths: 84, ageYears: 7, height: 123, weight: 42, uid: 'm-fikc-84', dateISO: '2025-06-17' }] });
  const { ids } = await createFictionalVault(page, undefined, { a: dane, b: fictionalPatient() });
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await plan(page, 'Redukcja masy', '1 650');
  await wybierz(page, 'stabilization');
  await plan(page, 'Stabilizacja masy', '1 900');
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  await odswiez(page, ids.a);
  await plan(page, 'Stabilizacja masy', '1 900');
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  await (await zapisz(page)).click();
  await expect.poll(() => stanZapisu(page), { timeout: 60_000 }).toBe('saved');

  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await plan(page, 'Stabilizacja masy', '1 900');
  await expect.poll(() => stanZapisu(page)).toBe('saved');
  await odswiez(page, ids.a);
  await plan(page, 'Stabilizacja masy', '1 900');
  await expect.poll(() => stanZapisu(page)).toBe('saved');
});

test('wizyta zmieniona w drugim oknie: po F5 formularz tylko do odczytu pokazuje komplet niezapisanych danych, także strategię', async ({ page, context }) => {
  const { ids } = await createFictionalVault(page, undefined, { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Bartosz' }) });
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await fillMeasurement(page, CHLOPIEC);
  await plan(page, 'Stabilizacja masy', '2 500');
  await wybierz(page, 'reduction');
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.user?.weight)).toBe(76);

  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now()) + 60_000));
  const okno = await context.newPage();
  await okno.goto('/index.html', { waitUntil: 'load' });
  await okno.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  await okno.locator('#vilda-auth-ui-root input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await okno.locator('#vilda-auth-ui-root input[type=password]').press('Enter');
  await expect(okno.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(okno);
  await okno.waitForFunction(() => window.VildaGrowthMode?.pro());
  await openPatientOverview(okno, ids.a);
  await openVisitAnalysis(okno, 'restore');
  await fillMeasurement(okno, { height: '158', weight: '46.5' });
  await (await zapisz(okno)).click();
  await expect.poll(() => stanZapisu(okno), { timeout: 60_000 }).toBe('saved');
  await okno.close();
  await page.bringToFront();

  await odswiez(page, ids.a);
  await expect(page.locator('#weight')).toHaveValue('76');
  expect((await wizyta(page, ids.a)).mode).toBe('browse');
  await expect.poll(() => pole(page)).toBe('reduction');
});

test('„Wzrost zakończony” i strategia zapisują się z wizytą; wizyta bez wyboru nie dostaje nowych pól', async ({ page }) => {
  const { ids } = await createFictionalVault(page, undefined, { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Bartosz' }) });
  await nowaWizyta(page, ids.a);
  await (await zapisz(page)).click();
  await expect.poll(() => stanZapisu(page), { timeout: 60_000 }).toBe('saved');
  const domyslna = await zapisanyPlan(page, ids.a);
  expect(domyslna).not.toHaveProperty('strategia');
  expect(domyslna).not.toHaveProperty('wzrostZakonczony');

  await przycisk(page, 'Otwórz plan żywieniowy').click();
  const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  const wzrost = okno.locator('[data-home-diet-field="growthEndedFlag"]');
  if (!await wzrost.isVisible()) await okno.locator('details:has([data-home-diet-field="growthEndedFlag"]) > summary').click();
  await wzrost.check();
  const zastosuj = okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ });
  await zastosuj.click();
  await expect(zastosuj).toBeDisabled();
  await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  await (await zapisz(page)).click();
  await expect.poll(() => stanZapisu(page), { timeout: 60_000 }).toBe('saved');
  expect(await zapisanyPlan(page, ids.a)).toMatchObject({ wzrostZakonczony: true });

  const wzrostZakonczony = () => page.evaluate(() => document.getElementById('growthEndedFlag').checked);
  await openPatientOverview(page, ids.b);
  await openVisitAnalysis(page, 'restore');
  expect(await wzrostZakonczony()).toBe(false);
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await expect.poll(wzrostZakonczony).toBe(true);
  await plan(page, 'Redukcja masy', '2 350');
  await expect.poll(() => stanZapisu(page)).toBe('saved');
  await nowaWizyta(page, ids.a);
  expect(await wzrostZakonczony()).toBe(false);
});

test('„Stabilizacja masy” z zapisanej wizyty: po pacjencie z zablokowaną stabilizacją i po powrocie z Klirensu oraz DocPro', async ({ page }) => {
  const anna = fictionalPatient({ firstName: 'Anna', sex: 'F', age: 8, height: 130, weight: 48 });
  Object.assign(anna.advanced, { motherHeight: 160, fatherHeight: 172 });
  Object.assign(anna.advanced.data, { motherHeight: 160, fatherHeight: 172,
    measurements: [{ ageMonths: 84, ageYears: 7, height: 123, weight: 42, uid: 'm-fikc-84', dateISO: '2025-06-17' }] });
  anna.plan = { ...anna.plan, strategia: 'stabilization' };
  const blokada = fictionalPatient({ firstName: 'Bartosz', sex: 'M', age: 14, height: 160, weight: 95 });
  Object.assign(blokada.advanced, { motherHeight: 150, fatherHeight: 158 });
  Object.assign(blokada.advanced.data, { motherHeight: 150, fatherHeight: 158 });
  const { ids } = await createFictionalVault(page, undefined, { a: anna, b: blokada });

  await openPatientOverview(page, ids.b);
  await openVisitAnalysis(page, 'restore');
  await expect.poll(() => page.evaluate(() => document.getElementById('stabilizationToggle').disabled)).toBe(true);
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'restore');
  await plan(page, 'Stabilizacja masy', '1 900');
  await expect.poll(() => stanZapisu(page)).toBe('saved');

  for (const strona of ['/kalkulator-klirens.html', '/docpro.html']) {
    await page.goto(strona, { waitUntil: 'load' });
    await readyForPatient(page);
    await page.waitForTimeout(1500);
    await page.goto('/index.html', { waitUntil: 'load' });
    await readyForPatient(page);
    await expect.poll(async () => (await wizyta(page, ids.a)).busy, { timeout: 30_000 }).toBe(false);
    await expect.poll(() => pole(page)).toBe('stabilization');
    expect(await page.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly().plan.strategia)).toBe('stabilization');
  }

  // Niedopisany wzrost rodzica na chwilę blokuje stabilizację. Wybór lekarza wraca, gdy blokada mija.
  const stabilizacja = () => page.evaluate(() => ({ zablokowana: document.getElementById('stabilizationToggle').disabled,
    zapis: window.VildaDataImportExport.captureCurrentUserDataReadOnly().plan.strategia }));
  const ojciec = wartosc => page.evaluate(v => {
    const pole = document.getElementById('advFatherHeight');
    pole.value = v;
    for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
  }, wartosc);
  await ojciec('17');
  await expect.poll(stabilizacja).toEqual({ zablokowana: true, zapis: 'stabilization' });
  await expect.poll(() => pole(page)).toBe('reduction');
  await ojciec('172');
  await expect.poll(stabilizacja).toEqual({ zablokowana: false, zapis: 'stabilization' });
  await expect.poll(() => pole(page)).toBe('stabilization');
});

test('nowa wizyta rozpoczęta w samodzielnym Klirensie i DocPro nie dostaje strategii z poprzedniej', async ({ page }) => {
  const dane = fictionalPatient({ firstName: 'Bartosz' }), wybor = { strategia: 'reduction', wzrostZakonczony: true };
  dane.plan = { ...dane.plan, ...wybor };
  const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: fictionalPatient(), b: dane });
  const wizyty = () => page.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(w => w.payload), ids.b);
  const sesja = () => page.evaluate(() => {
    const { visit, plan = {} } = window.VildaPersistence.readMainSession() || {};
    return { patientId: visit?.patientId, visitId: visit?.visitId, wybor: Object.keys(plan).filter(k => ['strategia', 'wzrostZakonczony'].includes(k)) };
  });
  const [poprzednia] = await wizyty();
  expect(poprzednia.plan).toMatchObject(wybor);
  const otworz = async (strona, przycisk) => {
    await page.goto(strona, { waitUntil: 'load' });
    await readyForPatient(page);
    if (przycisk) await prepareDocProUserFlow(page);
    await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
    await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
    await page.locator(`.pt-row[data-patient-id="${ids.b}"] .pt-row-open`).click();
    await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
    if (przycisk) {
      // Pusta nowa wizyta z Klirensu nie jest tu potrzebna.
      await page.getByRole('button', { name: 'Odrzuć dane i wczytaj', exact: true }).click();
      await page.locator(przycisk).click();
    }
    await expect.poll(async () => (await sesja()).patientId, { timeout: 20_000 }).toBe(ids.b);
    await expect.poll(async () => (await sesja()).visitId).not.toBe(poprzednia.visit.visitId);
  };

  await otworz('/kalkulator-klirens.html');
  expect((await sesja()).wybor).toEqual([]);

  await otworz('/docpro.html?standalone=1', '#vildaLcmNew');
  await page.locator('#height').fill('169');
  await page.locator('#weight').fill('77');
  await page.locator('#weight').blur();
  await expect.poll(() => stanZapisu(page), { timeout: 20_000 }).toBe('dirty');
  await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await wizyty()).length, { timeout: 30_000 }).toBe(2);
  const zapisane = await wizyty(), nowa = zapisane.find(w => w.visit.visitId !== poprzednia.visit.visitId);
  expect(nowa.user.weight).toBe(77);
  expect(nowa.plan).not.toHaveProperty('strategia');
  expect(nowa.plan).not.toHaveProperty('wzrostZakonczony');
  expect(zapisane.find(w => w.visit.visitId === poprzednia.visit.visitId).plan).toMatchObject(wybor);
});
