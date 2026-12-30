import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement, saveVisit } from '../support/visit-identity-fixture.mjs';

// P-SLAD-USUNIECIA (docs/clinical/ALGORITHMS.md): zapis wizyty, w której usunięto pomiar, dopisuje jego ślad. Zapisana wizyta
// nie może przez to uchodzić za zmienioną: „Zakończ wizytę” zapisywało ją drugi raz. Fikcyjny pacjent ur. 17.06.2013.
// Testy jednostkowe: tests/unit/slad-usuniecia-zapisana-wizyta.test.mjs, tests/unit/save-status-main-ui-defaults.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });

const otworzDane = async frame => {
  await frame.locator('#vhomeGrowthExpand').click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  return dialog;
};
const zastosuj = async dialog => {
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
};

test('pomiar usunięty w otwartej wizycie: jeden zapis, stan „zapisane” także po ponownym otwarciu i odświeżeniu strony', async ({ page }) => {
  test.setTimeout(240_000);
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 });
  const { frame: start, ids: { a: id } } = await createFictionalVault(page, undefined, { a: dane,
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  const dialog = await otworzDane(start), wpisy = dialog.locator('.vhome-growth-entry');
  const nr = await wpisy.evaluateAll(lista => lista.findIndex(r => r.querySelector('[data-growth-history-field="2"]').value === '155'));
  await wpisy.nth(nr).getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
  await zastosuj(dialog);
  const zapis = await saveVisit(page, start, id);
  expect(zapis.payload.removedMeasurements).toMatchObject([{ ageMonths: 150, step: 1 }]);

  const stan = () => start.evaluate(() => { const { ready, state } = window.VildaSaveStatusIndicator.getCurrentDecision(); return { ready, state }; });
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  await expect.poll(stan, { timeout: 30_000 }).toEqual({ ready: true, state: 'saved' });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(start);
  await openPatientOverview(start, id);
  await showResumedVisitAnalysis(start);
  await expect.poll(stan, { timeout: 30_000 }).toEqual({ ready: true, state: 'saved' });
  await start.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect.poll(() => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id), { timeout: 30_000 }).toMatchObject({ mode: 'browse', busy: false });
  const wizyty = await start.evaluate(patientId => window.VildaVault.getPatientVisits(patientId), id);
  expect(wizyty.filter(row => row.visitId === zapis.payload.visit.visitId).map(row => [row.snapshotId, row.rev])).toEqual([[zapis.snapshotId, 0]]);
});
