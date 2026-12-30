import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, renewFictionalPlan, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';

// P-SPOZYCIE-DOROSLY (decyzja właściciela 2026-12-22): każda nowa wizyta osoby dorosłej zachowuje wcześniejsze pomiary
// w „Szacowanym spożyciu energii”, a jej własny pomiar zapisuje się także przy zamkniętej karcie. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-07-18T10:00:00Z' });
test.setTimeout(300_000);

const HISTORY_ROW = '#intakeMeasurements .measure-row-intake:not([data-locked="true"])';

// Zapis z 17 czerwca 2026 r. w postaci, jaką tworzy bieżąca aplikacja: bez tabeli „Wzrastania”, z własnym kluczem spożycia.
async function openAdult(page, history, change = () => {}) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: source } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  // Nowe fikcyjne konto jest przez chwilę kontem Free. Pusty szkic z tej chwili blokuje w PRO otwarcie karty.
  await source.evaluate(() => window.clearAllData());
  const patient = fictionalPatient({ firstName: 'Joanna', age: 42, sex: 'F', height: 165, weight: 64 });
  patient.advanced.data = null;
  patient.intake = { pal: '1.6', estKcalPerDay: null, history };
  change(patient);
  const { patientId } = await source.evaluate(payload => window.VildaVault.savePatient(payload, { dedup: false }), patient);
  await page.reload({ waitUntil: 'load' });
  const app = { page, patientId, frame: await shellFrame(page) };
  await readyForPatient(app.frame);
  // Dopóki stan zapisu się przygotowuje, aplikacja nie otwiera karty.
  await app.frame.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  await choosePatient(app.frame, 'Joanna');
  return app;
}
async function reload(app) {
  await app.page.reload({ waitUntil: 'load' });
  app.frame = await shellFrame(app.page);
  await readyForPatient(app.frame);
  await showRestoredAnalysis(app.frame);
}
const visits = app => app.frame.evaluate(id => window.VildaVault.getPatientVisits(id), app.patientId);
const encounter = app => app.frame.evaluate(id => window.VildaHomeEncounter.state(id), app.patientId);
const finish = app => app.frame.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true });
const decision = app => app.frame.evaluate(() => {
  const current = window.VildaSaveStatusIndicator.getCurrentDecision();
  return current.ready && current.state;
});
const isSaved = (app, state) => expect.poll(() => decision(app), { timeout: 20_000 }).toBe(state);
const history = app => app.frame.evaluate(selector => [...document.querySelectorAll(selector)]
  .map(row => Number(row.querySelector('.intake-wt').value)).filter(Boolean), HISTORY_ROW);
const setFirstWeight = (app, value) => app.frame.evaluate(([selector, weight]) => {
  const field = document.querySelector(`${selector} .intake-wt`);
  field.value = weight;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}, [HISTORY_ROW, value]);

async function emptyVisit(app, weights) {
  await isSaved(app, 'saved');
  await expect(finish(app)).toBeDisabled();
  expect(await history(app)).toEqual(weights);
}
async function fill(app, weight) {
  await app.frame.locator('#height').fill('165');
  await app.frame.locator('#weight').fill(String(weight));
  await app.frame.locator('#weight').blur();
  await isSaved(app, 'dirty');
}
// Pomiar dopisany w narzędziu „Szacowane spożycie energii”: wiek (lata, miesiące), wzrost i masa.
async function addMeasurement(app, values) {
  const more = app.frame.locator('#vhomeOtherToolsToggle');
  if (await more.getAttribute('aria-expanded') === 'false') await more.click();
  await app.frame.locator('[data-home-tool="intake"]').click();
  const dialog = app.frame.locator('#vhomeToolDialog');
  const tool = dialog.frameLocator('iframe[data-home-tool-draft]');
  await expect(tool.locator('.vhome-tool-intake-kpis')).toBeVisible({ timeout: 30_000 });
  await tool.getByRole('button', { name: 'Dodaj pomiar', exact: true }).click();
  const row = tool.getByRole('group', { name: 'Pomiar historyczny' }).last();
  for (const [index, label] of ['Wiek · lata', 'Wiek · miesiące', 'Wzrost · cm', 'Masa · kg'].entries()) await row.getByLabel(label, { exact: true }).fill(String(values[index]));
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}
async function complete(app) {
  const { visitId } = await encounter(app);
  await expect(finish(app)).toBeEnabled();
  await runCardAction(app.frame, 'finish');
  await expect.poll(() => encounter(app), { timeout: 30_000 }).toMatchObject({ mode: 'browse', visitId, busy: false });
  const { intake } = (await visits(app)).find(row => row.visitId === visitId).payload;
  return { rows: intake.history.map(row => [row.ageMonths, row.weight]), kcal: intake.estKcalPerDay };
}

test('kolejne nowe wizyty zachowują wcześniejsze pomiary, a poprawka i usunięcie wiersza pozostają zmianą', async ({ page }) => {
  const app = await openAdult(page, [
    { ageMonths: 480, ageYears: 40, height: 165, weight: 60 },
    { ageMonths: 504, ageYears: 42, height: 165, weight: 64 },
  ]);
  await page.clock.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [60, 64]);
  // P-SPOZYCIE-OKRES (2026-12-30): bez dzisiejszej masy nie ma kcal/d. Dotąd zostawało 2160 z okresu 40;0 → 42;0.
  // Przeliczenie po otwarciu wizyty jest opóźnione o ułamek sekundy, dlatego test na nie czeka.
  const noResult = () => expect.poll(() => app.frame.evaluate(() => window.intakeEstimatedKcalPerDay), { timeout: 10_000 }).toBeNull();
  await noResult();
  await fill(app, 66);
  expect(await complete(app)).toEqual({ rows: [[480, 60], [504, 64], [510, 66]], kcal: 2242 });

  await page.clock.setSystemTime(new Date('2027-01-20T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [60, 64, 66]);
  await noResult();
  await reload(app);
  await emptyVisit(app, [60, 64, 66]);
  await noResult();

  // Poprawka dawnego pomiaru i usunięcie wiersza to zmiany lekarza, także po odświeżeniu strony.
  await setFirstWeight(app, '61');
  await isSaved(app, 'dirty');
  await reload(app);
  await isSaved(app, 'dirty');
  expect(await history(app)).toEqual([61, 64, 66]);
  await setFirstWeight(app, '60');
  await isSaved(app, 'saved');
  // Usunięty jest pomiar poprzedniej wizyty (66 kg), czyli ten, który formularz ma także we „Wzrastaniu”.
  await app.frame.evaluate(selector => [...document.querySelectorAll(selector)].at(-1).querySelector('.remove-intake-row').click(), HISTORY_ROW);
  await isSaved(app, 'dirty');
  expect(await history(app)).toEqual([60, 64]);
  await fill(app, 67);
  expect((await complete(app)).rows).toEqual([[480, 60], [504, 64], [511, 67]]);
  expect(await visits(app)).toHaveLength(3);
});

test('prawidłowe BMI: pomiar wizyty zapisuje się w historii spożycia przy zamkniętej karcie', async ({ page }) => {
  const app = await openAdult(page, null);
  await isSaved(app, 'saved');
  const original = await visits(app);

  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, []);
  await fill(app, 63);
  await expect(app.frame.locator('#intakeCard')).toBeHidden();
  expect(await complete(app)).toEqual({ rows: [[505, 63]], kcal: null });

  await page.clock.setSystemTime(new Date('2026-08-20T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [63]);
  await fill(app, 62);
  await expect(app.frame.locator('#intakeCard')).toBeHidden();
  // P-SPOZYCIE-OKRES (2026-12-30): okres jednego miesiąca nie daje kcal/d.
  expect(await complete(app)).toEqual({ rows: [[505, 63], [506, 62]], kcal: null });
  await isSaved(app, 'saved');
  expect((await visits(app)).find(row => row.visitId === original[0].visitId)).toEqual(original[0]);
});

test('prawidłowe BMI: nowa wizyta zapisuje się także z DocPro', async ({ page }) => {
  const app = await openAdult(page, null);
  await openVisitAnalysis(app.frame, 'new');
  await fill(app, 63);
  const { visitId } = await encounter(app);
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await renewFictionalPlan(docpro);
  await prepareDocProUserFlow(docpro);
  await expect(docpro.locator('#weight')).toHaveValue('63');
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await visits(app)).find(row => row.visitId === visitId)?.payload.intake.history
    ?.map(row => [row.ageMonths, row.weight]), { timeout: 45_000 }).toEqual([[505, 63]]);
  // Pomiar poprzedniej wizyty zostaje we „Wzrastaniu” zapisu także po przejściu przez DocPro.
  expect((await visits(app)).find(row => row.visitId === visitId).payload.advanced.data.measurements.map(row => row.weight)).toEqual([64]);
  await isSaved(app, 'saved');
});

test('dwie wizyty w jednym miesiącu: następna liczy się z późniejszej, także po odświeżeniu strony', async ({ page }) => {
  const app = await openAdult(page, [
    { ageMonths: 480, ageYears: 40, height: 165, weight: 60 },
    { ageMonths: 504, ageYears: 42, height: 165, weight: 64 },
  ]);
  const result = () => app.frame.evaluate(() => [window.intakeEstimatedKcalPerDay, document.querySelectorAll('#intakeResults #an-risk-banner li').length]);
  for (const [day, weight] of [['2026-07-18T10:00:00Z', 63], ['2026-07-18T12:00:00Z', 62]]) {
    await page.clock.setSystemTime(new Date(day));
    await openVisitAnalysis(app.frame, 'new');
    await isSaved(app, 'saved');
    await fill(app, weight);
    await complete(app);
  }
  await page.clock.setSystemTime(new Date('2026-08-20T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [60, 64, 62, 63]);
  await fill(app, 61.8);
  // P-SPOZYCIE-OKRES (2026-12-30): okres 42;0 → 42;2, bo miesiąc jest za krótki, a 40;0 ma ponad 24 miesiące.
  await expect.poll(result, { timeout: 20_000 }).toEqual([1852, 0]);
  await reload(app);
  await isSaved(app, 'dirty');
  await expect.poll(result, { timeout: 20_000 }).toEqual([1852, 0]);
  expect((await complete(app)).kcal).toBe(1852);
  await isSaved(app, 'saved');
});

// Późniejszy pomiar z miesiąca poprzedniej wizyty. Kolejność obu pomiarów zna tylko „Wzrastanie” zapisu.
test('pomiar dopisany po odświeżeniu strony liczy się tak samo po kolejnym odświeżeniu i w zapisie', async ({ page }) => {
  const app = await openAdult(page, [
    { ageMonths: 480, ageYears: 40, height: 165, weight: 62 },
    { ageMonths: 504, ageYears: 42, height: 165, weight: 61 },
  ], patient => { patient.user.weight = 61; });
  const result = () => app.frame.evaluate(() => [window.intakeEstimatedKcalPerDay, document.querySelectorAll('#intakeResults #an-risk-banner li').length]);
  await page.clock.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await fill(app, 60);
  await complete(app);
  await page.clock.setSystemTime(new Date('2027-01-20T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [62, 61, 60]);
  await fill(app, 57.3);
  // P-SPOZYCIE-OKRES (2026-12-30): okres 42;0 → 42;7, więc bez powodów z samej liczby kcal/d.
  await expect.poll(result, { timeout: 20_000 }).toEqual([1635, 1]);
  await reload(app);
  await expect.poll(result, { timeout: 20_000 }).toEqual([1635, 1]);
  await addMeasurement(app, [42, 6, 165, 57.5]);
  await expect.poll(result, { timeout: 20_000 }).toEqual([1947, 0]);
  await reload(app);
  await isSaved(app, 'dirty');
  await expect.poll(result, { timeout: 20_000 }).toEqual([1947, 0]);
  const { visitId } = await encounter(app);
  expect(await complete(app)).toEqual({ rows: [[480, 62], [504, 61], [510, 60], [510, 57.5], [511, 57.3]], kcal: 1947 });
  expect((await visits(app)).find(item => item.visitId === visitId).payload.advanced.data.measurements.map(item => item.weight)).toEqual([61, 60, 57.5]);
  await isSaved(app, 'saved');
});

test('bez daty urodzenia: po wpisaniu wieku wcześniejsze pomiary zostają i dają wynik', async ({ page }) => {
  const app = await openAdult(page, [
    { ageMonths: 480, ageYears: 40, height: 165, weight: 60 },
    { ageMonths: 504, ageYears: 42, height: 165, weight: 64 },
  ], patient => { delete patient.user.dobISO; });
  await page.clock.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await emptyVisit(app, [60, 64]);
  await app.frame.locator('#age').fill('42');
  await app.frame.locator('#ageMonths').fill('6');
  await app.frame.locator('#ageMonths').blur();
  await fill(app, 63);
  expect(await history(app)).toEqual([60, 64]);
  expect(await complete(app)).toEqual({ rows: [[480, 60], [504, 64], [510, 63]], kcal: 2096 });
});

// Kopie jedynego pomiaru z dzieciństwa różnią się już w zapisie (141 i 142 cm). Nie wstrzymuje to nowej wizyty i nic nie zmienia.
test('dawna różnica kopii jedynego pomiaru z dzieciństwa nie wstrzymuje zapisu nowej wizyty', async ({ page }) => {
  const childhood = height => ({ uid: 'm-00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ageMonths: 120, ageYears: 10, height, weight: 33 });
  const app = await openAdult(page, [childhood(142)], patient => {
    Object.assign(patient.user, { age: 19, dobISO: '2007-06-17' });
    patient.advanced = { data: { measurements: [childhood(141)] } };
  });
  const original = await visits(app);
  await page.clock.setSystemTime(new Date('2026-08-18T10:00:00Z'));
  await openVisitAnalysis(app.frame, 'new');
  await fill(app, 63);
  const { visitId } = await encounter(app);
  // P-SPOZYCIE-OKRES (2026-12-30): pomiar sprzed ponad 24 miesięcy nie daje kcal/d.
  expect(await complete(app)).toEqual({ rows: [[120, 33], [230, 63]], kcal: null });
  const { advanced, intake } = (await visits(app)).find(row => row.visitId === visitId).payload;
  // „Wzrastanie” zapisu ma też pomiar poprzedniej wizyty (19 lat, 64 kg).
  expect([intake.history[0].height, advanced.data.measurements.map(row => [row.ageMonths, row.height, row.weight])])
    .toEqual([142, [[120, 141, 33], [228, 165, 64]]]);
  expect((await visits(app)).find(row => row.visitId === original[0].visitId)).toEqual(original[0]);
});
