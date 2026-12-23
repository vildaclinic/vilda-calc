import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-PRO-HISTORY, „Odświeżenie strony poza Startem” (docs/clinical/ALGORITHMS.md). Po odświeżeniu w DocPro
// ukryty Start odtwarza szkic wizyty. Obie historie pomiarów i wynik spożycia zostają takie, jak przed nim.
// Fikcyjny pacjent fikstury ma 13 lat 5 mies. Testy jednostkowe: tests/unit/historie-start-w-tle.test.mjs.
test.use({ serviceWorkers: 'block', chwila: '2026-11-18T13:00:00.000Z' });

const GROWTH = [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40], [150, 155, 43]];
const values = rows => rows.map(row => [row.ageMonths, row.height, row.weight]);

async function docProReady(page) {
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return docpro;
}

// „Wzrastanie” ma pięć pomiarów, „Szacowane spożycie energii” tylko ostatni z nich.
// Nowa wizyta zapisana w DocPro (160,4 cm i 47,6 kg), potem odświeżenie strony.
async function savedVisitAfterReload(page, { uid }) {
  const measurement = ([ageMonths, height, weight]) => ({ ageMonths, height, weight, ...(uid ? { uid: `m-fikc-${ageMonths}` } : {}) });
  const patient = fictionalPatient();
  patient.advanced.data.measurements = GROWTH.map(measurement);
  patient.intake = { pal: '1.6', history: [measurement(GROWTH.at(-1))] };
  let { frame: start, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: patient, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12 }) });
  await useSavedFixturePlan(page, start);
  const state = () => start.evaluate(id => window.VildaHomeEncounter.state(id), id);
  // Pomiary, z których Start liczy spożycie, razem z bieżącym, i wynik.
  const estimate = () => start.evaluate(() => [window.intakeHistory, window.intakeEstimatedKcalPerDay]).then(([rows, kcal]) => [values(rows || []), kcal]);
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  const { visitId } = await state();
  const save = async number => {
    await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
    await expect.poll(state, { timeout: 60_000 }).toMatchObject({ revision: number, busy: false });
    await closeChromeMenu(page);
  };
  const saved = () => start.evaluate(async ({ id, visitId }) =>
    (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId).payload, { id, visitId });

  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  let docpro = await docProReady(page);
  await docpro.locator('#height').fill('160.4');
  await docpro.locator('#weight').fill('47.6');
  await docpro.locator('#weight').blur();
  await save(0);
  const before = await saved();
  expect([values(before.intake.history), before.intake.estKcalPerDay]).toEqual([[[150, 155, 43], [161, 160.4, 47.6]], 2409]);

  await page.reload({ waitUntil: 'load' });
  start = await shellFrame(page);
  await readyForPatient(start);
  docpro = await docProReady(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  await expect.poll(estimate).toEqual([[[150, 155, 43], [161, 160.4, 47.6]], 2409]);
  return { docpro, before, estimate, save, saved, mode: async () => (await state()).mode };
}

test('DocPro po odświeżeniu: poprawiona masa zapisuje się bez dodatkowych pomiarów w „Spożyciu”', async ({ page }) => {
  test.setTimeout(300_000);
  const { docpro, before, estimate, save, saved, mode } = await savedVisitAfterReload(page, { uid: false });
  const corrected = [[[150, 155, 43], [161, 160.4, 47.7]], 2412];
  await docpro.locator('#weight').fill('47.7');
  await docpro.locator('#weight').blur();
  await expect.poll(estimate).toEqual(corrected);
  await save(1);
  const after = await saved();
  expect([values(after.intake.history), after.intake.estKcalPerDay]).toEqual(corrected);
  expect(after.advanced.data.measurements).toEqual(before.advanced.data.measurements);
  await finishDocProVisit(docpro);
  await expect.poll(mode, { timeout: 60_000 }).toBe('browse');
});

test('DocPro po odświeżeniu: „Zakończ wizytę” zamyka zapisaną wizytę i nie zmienia jej pomiarów', async ({ page }) => {
  test.setTimeout(300_000);
  const { docpro, before, saved, mode } = await savedVisitAfterReload(page, { uid: true });
  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await expect.poll(mode, { timeout: 60_000 }).toBe('browse');
  const after = await saved();
  expect(after.intake).toEqual(before.intake);
  expect(after.advanced.data.measurements).toEqual(before.advanced.data.measurements);
});
