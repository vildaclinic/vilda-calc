import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient, renewFictionalPlan, shellFrame, useSavedFixturePlan }
  from '../support/centile-live-fixture.mjs';
import { activeShellFrame } from '../support/accepted-patient-load.mjs';
import { finishDocProVisit, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

// Bez daty urodzenia lekarz wpisuje wiek w każdej wizycie. Wcześniejsze pomiary w „Szacowanym spożyciu
// energii” należą do otwartej wizyty i zostają, także zapisane dawniej, bez identyfikatora.
// Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const EARLIER = [[120, 141, 33], [144, 153, 40]];
const values = rows => (rows || []).map(row => [row.ageMonths, row.height, row.weight]);

// Wiersze „Szacowanego spożycia” na ekranie, bez pustych: [wiek w miesiącach, wzrost, masa].
const intake = frame => frame.evaluate(() => {
  const fields = ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'];
  return [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
    .map(row => fields.map(name => Number(row.querySelector(name).value || 0)))
    .filter(([, , height]) => height)
    .map(([years, months, height, weight]) => [12 * years + months, height, weight]);
});

async function openPatient(page) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: source } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Bogumił' });
  delete patient.user.dobISO;
  const history = () => EARLIER.map(([ageMonths, height, weight]) => ({ ageMonths, height, weight }));
  patient.advanced.data.measurements = history();
  patient.intake = { history: history() };
  const patientId = await source.evaluate(async payload =>
    (await window.VildaVault.savePatient(payload, { dedup: false })).patientId, patient);
  await page.reload({ waitUntil: 'load' });
  const frame = await shellFrame(page);
  await readyForPatient(frame);
  await choosePatient(frame, 'Bogumił');
  return { frame, visits: () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), patientId) };
}

test('nowa wizyta bez daty urodzenia: po wpisaniu wieku zostają wcześniejsze pomiary i wynik', async ({ page }) => {
  const { frame, visits } = await openPatient(page);
  const [original] = await visits();
  await openVisitAnalysis(frame, 'new');
  await expect.poll(() => intake(frame)).toEqual(EARLIER);

  await frame.locator('#age').fill('13');
  await frame.locator('#ageMonths').fill('6');
  await frame.locator('#ageMonths').blur();
  await expect.poll(() => intake(frame)).toEqual(EARLIER);
  await frame.locator('#height').fill('159');
  await frame.locator('#weight').fill('47');
  await frame.locator('#weight').blur();
  await expect.poll(() => intake(frame)).toEqual([[162, 159, 47], ...EARLIER]);

  await runCardAction(frame, 'finish');
  await expect.poll(async () => (await visits()).length, { timeout: 15_000 }).toBe(2);
  const saved = await visits(), current = saved.find(row => row.visitId !== original.visitId);
  expect(saved.find(row => row.visitId === original.visitId)).toEqual(original);
  expect(current.payload.user).toMatchObject({ age: 13, ageMonths: 6, height: 159, weight: 47 });
  expect(values(current.payload.intake.history)).toEqual([...EARLIER, [162, 159, 47]]);
  // Tyle samo co u pacjenta z tą samą historią i datą urodzenia, któremu wiek liczy aplikacja.
  expect(current.payload.intake.estKcalPerDay).toBe(2349);
});

// DocPro bierze historię spożycia z formularza Startu w tle. Dotąd wpisany w DocPro wiek opróżniał tam tabelę,
// a DocPro odmawiało zapisu, jeżeli karta spożycia nie rozwinęła się sama (dziecko bez ostrzeżenia i bez nadwagi).
test('nowa wizyta bez daty urodzenia w DocPro: po wpisaniu wieku wizyta zapisuje się z wcześniejszymi pomiarami', async ({ page }) => {
  const { frame, visits } = await openPatient(page);
  const [original] = await visits();
  await openVisitAnalysis(frame, 'new');
  await expect.poll(() => intake(frame)).toEqual(EARLIER);

  // Fikcyjny plan PRO musi być ważny w obu dokumentach powłoki.
  await renewFictionalPlan(page);
  await useSavedFixturePlan(frame);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await activeShellFrame(page, 'DocPro');
  await useSavedFixturePlan(docpro);
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 30_000 });
  for (const [id, value] of [['age', '13'], ['ageMonths', '6'], ['height', '159'], ['weight', '47']]) {
    await docpro.locator(`#${id}`).fill(value);
    await docpro.locator(`#${id}`).blur();
  }
  await expect.poll(() => intake(frame), { timeout: 15_000 }).toEqual([[162, 159, 47], ...EARLIER]);
  await finishDocProVisit(docpro);

  await expect.poll(async () => (await visits()).length, { timeout: 15_000 }).toBe(2);
  const current = (await visits()).find(row => row.visitId !== original.visitId);
  expect(current.payload.user).toMatchObject({ age: 13, ageMonths: 6, height: 159, weight: 47 });
  expect(values(current.payload.intake.history)).toEqual([...EARLIER, [162, 159, 47]]);
  expect(current.payload.intake.estKcalPerDay).toBe(2349);
});

test('korekta wieku w zapisanej wizycie zostawia w niej wcześniejsze pomiary', async ({ page }) => {
  const { frame, visits } = await openPatient(page);
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(() => intake(frame)).toEqual(expect.arrayContaining(EARLIER));

  await frame.locator('#ageMonths').fill('6');
  await frame.locator('#ageMonths').blur();
  await expect.poll(() => intake(frame)).toEqual([[162, 158, 46], ...EARLIER]);
  await runCardAction(frame, 'finish');
  await expect.poll(async () => (await visits())[0].rev, { timeout: 15_000 }).toBe(1);
  const [corrected, ...others] = await visits();
  expect(others).toEqual([]);
  expect(corrected.payload.user).toMatchObject({ age: 13, ageMonths: 6, height: 158, weight: 46 });
  expect(values(corrected.payload.intake.history)).toEqual([...EARLIER, [162, 158, 46]]);
  expect(values(corrected.payload.advanced.data.measurements)).toEqual(EARLIER);
});
