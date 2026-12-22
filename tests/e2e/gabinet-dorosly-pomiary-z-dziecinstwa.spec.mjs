import { expect, test } from '@playwright/test';
import { fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, createWorkspacePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';

// P-PRO-HISTORY „Pomiary z dzieciństwa w zapisanej wizycie osoby dorosłej”: u osoby od 18 lat tabela „Zaawansowanych
// obliczeń wzrostowych” jest pusta, a jej pomiary z dzieciństwa są w zapisanej wizycie. Kolejny zapis i korekta tej
// wizyty zachowują je razem z wiekiem kostnym i komentarzem. Usunięcie i poprawka pomiaru przez lekarza działają.
// Osoby wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 60_000 });
test.setTimeout(240_000);

const uid = n => `m-${String(n).padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const ROWS = [[84, 123.6, 23.9, '2015-06-18'], [108, 135, 29.9, '2017-06-18'], [120, 141, 33, '2018-06-18'], [144, 153, 40, '2020-06-18']]
  .map(([ageMonths, height, weight, dateISO], i) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, uid: uid(i + 1), dateISO,
    ...(ageMonths === 120 ? { boneAgeYears: 9.5, arrowEnabled: true, arrowComment: 'Uwaga fikcyjna' } : {}) }));
const CHILDHOOD = ROWS.map(row => [row.ageMonths, row.height, row.weight, row.uid, row.boneAgeYears ?? null, row.arrowComment ?? null]);

// Urodzona 17.06.2008. Ostatnia wizyta w wieku 17 lat 11 mies. albo 18 lat 6 mies.; wzrostu rodziców nie zapisano.
function patient({ age, ageMonths, day }) {
  const payload = fictionalPatient({ firstName: 'Joanna', age, sex: 'F', height: 165, weight: 58 });
  delete payload.chartCreator;
  Object.assign(payload.user, { ageMonths, dobISO: '2008-06-17', measuredAtISO: day });
  Object.assign(payload.advanced.data, { currentAgeMonths: 12 * age + ageMonths, measurements: structuredClone(ROWS) });
  for (const owner of [payload.advanced, payload.advanced.data]) { delete owner.motherHeight; delete owner.fatherHeight; }
  payload.intake = { estKcalPerDay: 1900, pal: '1.6', history: [
    ...ROWS.map(({ ageMonths: months, ageYears, height, weight, uid: id, dateISO }) => ({ ageMonths: months, ageYears, height, weight, uid: id, dateISO })),
    { ageMonths: 12 * age + ageMonths, ageYears: age + ageMonths / 12, height: 165, weight: 58 }] };
  return payload;
}
const teenager = () => patient({ age: 17, ageMonths: 11, day: '2026-05-17' });
const adult = () => patient({ age: 18, ageMonths: 6, day: '2026-12-17' });

async function open(page, payload) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { id } = await createWorkspacePatient(page, payload, { shell: true, secondPatient: true });
  await page.reload({ waitUntil: 'load' });
  const frame = await shellFrame(page);
  await readyForPatient(frame);
  return { frame, id };
}

const settled = frame => frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready
  && window.VildaSaveStatusIndicator.getCurrentDecision().ready && !window.VildaDataImportExport.isMainSessionRestorePending()
  && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending() && !window.__vildaPersistRestoring);

// Zapisane wizyty od najnowszej: masa i pomiary z dzieciństwa w obu historiach.
const saved = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatient(patientId)).snapshots
  .map(({ payload }) => {
    const rows = list => (list || []).filter(row => row.ageMonths < 200);
    return { weight: payload.user.weight,
      growth: rows(payload.advanced?.data?.measurements).map(row => [row.ageMonths, row.height, row.weight, row.uid, row.boneAgeYears ?? null, row.arrowComment ?? null]),
      intake: rows(payload.intake?.history).map(row => [row.ageMonths, row.height, row.weight]) };
  }), id);

const enter = async (frame, values) => {
  for (const [field, value] of Object.entries(values)) {
    await frame.locator(`#${field}`).fill(String(value));
    await frame.locator(`#${field}`).press('Tab');
  }
  await settled(frame);
};
const startVisit = async (frame, choice, values = {}) => {
  await openVisitAnalysis(frame, choice);
  await settled(frame);
  await enter(frame, values);
};
async function finish(frame, id) {
  await runCardAction(frame, 'finish');
  await frame.waitForFunction(patientId => {
    const visit = window.VildaHomeEncounter.state(patientId);
    return visit.mode === 'browse' && !visit.busy;
  }, id, { timeout: 40_000 });
  await settled(frame);
}

// Tabela „Szacowanego spożycia energii” jest w zwiniętej karcie Analizy; wiersz wybiera wiek w latach.
const intakeRow = (frame, years, action, value) => frame.evaluate(([age, name, number]) => {
  const row = [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
    .find(node => node.dataset.locked !== 'true' && node.querySelector('.intake-ageY').value === age);
  if (name === 'remove') return row.querySelector('.remove-intake-row').click();
  const field = row.querySelector(name === 'weight' ? '.intake-wt' : '.intake-ht');
  field.value = number;
  for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
}, [String(years), action, String(value ?? '')]);
const intakeHeights = frame => frame.evaluate(() => [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
  .filter(node => node.dataset.locked !== 'true' && Number(node.querySelector('.intake-ageY').value) < 17)
  .map(node => node.querySelector('.intake-ht').value).filter(Boolean));

test('Szybka ścieżka, a potem korekta tej wizyty zachowują pomiary z dzieciństwa', async ({ page }) => {
  const { frame, id } = await open(page, teenager());
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('#gbRapidTitle')).toBeVisible();
  await settled(frame);
  await frame.locator('#firstName').fill('Joanna');
  await frame.locator('#lastName').fill('Fikcyjny');
  await enter(frame, { dobInput: '17-06-2008', weight: 60, height: 165 });
  await frame.locator('#sex').selectOption('F');
  await settled(frame);
  await frame.getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
  await frame.locator('#gbRapidMatches .gb-match-list button').first().click();
  await expect(frame.getByRole('button', { name: 'Następny pacjent', exact: true })).toBeVisible({ timeout: 40_000 });
  await frame.getByRole('button', { name: 'Otwórz kartę pacjenta', exact: true }).click();
  await expect(frame.locator('#vhomePatientOverview > .vilda-auth-card')).toBeVisible({ timeout: 40_000 });

  await startVisit(frame, 'restore', { weight: 61 });
  await finish(frame, id);
  const visits = await saved(frame, id);
  expect(visits).toHaveLength(2);
  expect(visits[0]).toMatchObject({ weight: 61, growth: CHILDHOOD });
  expect(visits[1]).toMatchObject({ weight: 58, growth: CHILDHOOD });
});

test('nowa wizyta bez wzrostu rodziców i jej korekta zachowują pomiary w obu historiach', async ({ page }) => {
  const { frame, id } = await open(page, teenager());
  await choosePatient(frame, 'Joanna');
  const intake = CHILDHOOD.map(row => row.slice(0, 3));
  await startVisit(frame, 'new', { height: 165, weight: 60 });
  await finish(frame, id);
  expect((await saved(frame, id))[0]).toEqual({ weight: 60, growth: CHILDHOOD, intake });

  await startVisit(frame, 'restore', { weight: 61 });
  await finish(frame, id);
  const visits = await saved(frame, id);
  expect(visits).toHaveLength(2);
  expect(visits[0]).toEqual({ weight: 61, growth: CHILDHOOD, intake });
});

test('„Zapisz” w trakcie wizyty, a potem „Zakończ wizytę” zachowują pomiary z dzieciństwa', async ({ page }) => {
  const { frame, id } = await open(page, teenager());
  await choosePatient(frame, 'Joanna');
  await startVisit(frame, 'new', { height: 165, weight: 60 });
  await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
  await frame.waitForFunction(patientId => {
    const visit = window.VildaHomeEncounter.state(patientId);
    return Boolean(visit.snapshotId) && !visit.busy;
  }, id, { timeout: 60_000 });
  await settled(frame);
  expect((await saved(frame, id))[0]).toMatchObject({ weight: 60, growth: CHILDHOOD });

  await enter(frame, { weight: 61 });
  await finish(frame, id);
  const visits = await saved(frame, id);
  expect(visits).toHaveLength(2);
  expect(visits[0]).toMatchObject({ weight: 61, growth: CHILDHOOD });
});

test('usunięcie i poprawka pomiaru w „Spożyciu” obejmują zapisany pomiar także po odświeżeniu strony', async ({ page }) => {
  let { frame, id } = await open(page, adult());
  await choosePatient(frame, 'Joanna');
  await startVisit(frame, 'restore');
  await intakeRow(frame, 10, 'height', 142);
  await settled(frame);
  await intakeRow(frame, 7, 'remove');
  await settled(frame);
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readMainSession()?.intake?.history?.map(row => row.height)))
    .toEqual([135, 142, 153, 165]);

  page.on('dialog', dialog => dialog.accept());
  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showRestoredAnalysis(frame);
  await settled(frame);
  expect(await intakeHeights(frame)).toEqual(['135', '142', '153']);

  await finish(frame, id);
  const [visit] = await saved(frame, id);
  const corrected = CHILDHOOD.slice(1).map(row => row[0] === 120 ? [120, 142, ...row.slice(2)] : row);
  expect(visit).toEqual({ weight: 58, growth: corrected, intake: corrected.map(row => row.slice(0, 3)) });
});

// Historia „Spożycia” pomija wiersz bez masy, więc jego usunięcie widać tylko w zachowanych pomiarach wizyty.
test('usunięcie pomiaru, z którego zapisano już pustą masę, jest niezapisaną zmianą także po odświeżeniu', async ({ page }) => {
  let { frame, id } = await open(page, adult());
  const state = () => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);
  await choosePatient(frame, 'Joanna');
  await startVisit(frame, 'restore');
  const before = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).revision, id);
  await intakeRow(frame, 9, 'weight', '');
  await settled(frame);
  await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
  await frame.waitForFunction(([patientId, revision]) => {
    const visit = window.VildaHomeEncounter.state(patientId);
    return visit.revision > revision && !visit.busy;
  }, [id, before], { timeout: 60_000 });
  await settled(frame);
  const cleared = CHILDHOOD.map(row => row[0] === 108 ? [108, 135, null, ...row.slice(3)] : row);
  expect((await saved(frame, id))[0].growth).toEqual(cleared);
  await expect.poll(state).toBe('saved');

  await intakeRow(frame, 9, 'remove');
  await settled(frame);
  await expect.poll(state).toBe('dirty');
  page.on('dialog', dialog => dialog.accept());
  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showRestoredAnalysis(frame);
  await settled(frame);
  await expect.poll(state).toBe('dirty');

  await finish(frame, id);
  expect((await saved(frame, id))[0].growth).toEqual(CHILDHOOD.filter(row => row[0] !== 108));
});

test('pierwszy zapis w DocPro i poprawka na Start zachowują pozostałe pomiary', async ({ page }) => {
  let { frame, id } = await open(page, teenager());
  await choosePatient(frame, 'Joanna');
  await startVisit(frame, 'new', { height: 165, weight: 60 });
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const consent = docpro.locator('#professionalConfirmBtn');
  if (await consent.isVisible()) await consent.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 90_000 });
  await settled(docpro);
  await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await saved(frame, id)).length, { timeout: 60_000 }).toBe(2);
  expect((await saved(frame, id))[0]).toMatchObject({ weight: 60, growth: CHILDHOOD });

  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  frame = await shellFrame(page);
  await readyForPatient(frame);
  // Po powrocie z DocPro jest ekran „Start”; „Wróć do wizyty” otwiera wizytę w toku.
  await frame.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await showRestoredAnalysis(frame);
  await settled(frame);
  await intakeRow(frame, 10, 'height', 142);
  await settled(frame);
  await finish(frame, id);
  const visits = await saved(frame, id);
  const corrected = CHILDHOOD.map(row => row[0] === 120 ? [120, 142, ...row.slice(2)] : row);
  expect(visits).toHaveLength(2);
  expect(visits[0]).toEqual({ weight: 60, growth: corrected, intake: corrected.map(row => row.slice(0, 3)) });
  expect(visits[1].growth).toEqual(CHILDHOOD);
});

test('poprawka dawnego pomiaru przed pierwszym zapisem nowej wizyty: zapis wstrzymany, po cofnięciu przechodzi', async ({ page }) => {
  const { frame, id } = await open(page, teenager());
  await choosePatient(frame, 'Joanna');
  await startVisit(frame, 'new', { height: 165, weight: 60 });
  await intakeRow(frame, 10, 'height', 142);
  await settled(frame);
  await runCardAction(frame, 'finish');
  await expect(page.getByText('Dane tego samego pomiaru różnią się.').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  expect(await saved(frame, id)).toHaveLength(1);

  await intakeRow(frame, 10, 'height', 141);
  await settled(frame);
  await finish(frame, id);
  const visits = await saved(frame, id);
  expect(visits).toHaveLength(2);
  expect(visits[0]).toMatchObject({ weight: 60, growth: CHILDHOOD });
});
