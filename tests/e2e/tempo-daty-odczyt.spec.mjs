import { expect, test } from '@playwright/test';
import { createFictionalAccount, loadPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(150_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

// Ustalony rok i rzeczywiste funkcje aplikacji. Oddzielne fikcyjne kartoteki w Free i PRO.
async function seed(page, pro) {
  const frame = await createFictionalAccount(page, { pro, waitForAccountReadyBeforeReload: true });
  const id = await frame.evaluate(async pro => {
    const patientId = crypto.randomUUID(), name = 'Testowa Fikcyjna';
    const first = { uid: 'm-march', height: 141, weight: 36, dateISO: '2025-03-16', ageMonths: 127 };
    const history = [first, { uid: 'm-sep', height: 147, weight: 38.5, dateISO: '2025-09-24', ageMonths: 133 }];
    async function save(day, measuredAtISO, measurementUid, age, ageMonths, height, weight, measurements) {
      return window.VildaVault.savePatient({
        version: 1, name,
        user: { firstName: 'Testowa', lastName: 'Fikcyjna', sex: 'F', dobISO: '2014-08-07',
          age, ageMonths, height, weight, measurementUid, measuredAtISO },
        visit: window.VildaVisitContext.create({ patientId, clinicalDateISO: day }),
        zscore: { resultsMode: pro, dataSource: 'OLAF' },
        [pro ? 'advanced' : 'growthBasic']: { name, data: { name, sex: 'F', currentAgeMonths: age * 12 + ageMonths,
          currentHeight: height, currentWeight: weight, measurements } }
      }, { patientId, dedup: false });
    }
    if (pro) await save('2025-03-16', first.dateISO, first.uid, 10, 7, 141, 36, []);
    await save('2025-12-18', '2025-12-18', 'm-dec', 11, 4, 149, 40, history);
    return patientId;
  }, pro);
  return { frame, id };
}

test('PRO. Porównanie, Historia, trajektoria i obliczenie zaawansowane dla wspólnej pary. Zmiana widoku bez zapisu', async ({ page }) => {
  const { frame, id } = await seed(page, true);
  const snapshot = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, id);
  const original = await snapshot();
  await openPatientOverview(frame, id);
  const timeline = await frame.evaluate(id => window.VildaVault.listPatientTimelineEvents(id), id);
  expect(timeline.find(row => row.type === 'measurement' && row.height === 149)?.growthVelocity).toBe(10.5);
  await openVisitAnalysis(frame, 'restore');
  const card = frame.locator('#vhomeVisitComparison');
  await expect(card).toContainText('10,5 cm/rok');
  const sources = () => frame.evaluate(() => {
    const current = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    return { calculated: window.advancedGrowthData?.tempo, trajectory: window.advancedGrowthTrajectory?.velocity,
      basic: 'growthBasic' in current, visits: current.advanced?.data?.measurements };
  });
  await expect.poll(sources).toMatchObject({
    calculated: { gapDays: 277, metoda: 'dni' }, trajectory: { gapDays: 277, metoda: 'dni' }, basic: false
  });
  const before = await sources();
  expect(before.calculated.cmPerYear).toBe(before.trajectory.cmPerYear);
  expect(before.calculated.cmPerYear).toBeCloseTo(10.54873646, 7);
  await card.getByRole('button', { name: 'Ostatni pomiar', exact: true }).click();
  await expect(card).toContainText('85 dni');
  await expect(card).not.toContainText('cm/rok');
  expect(await sources()).toEqual(before);
  await card.getByRole('button', { name: 'Poprzednia wizyta', exact: true }).click();
  await expect(card).toContainText('10,5 cm/rok');
  expect(await snapshot()).toEqual(original);

  // Edycja wyłącznie dnia w tym samym miesiącu zmienia tempo od razu.
  const dialog = await otworzPomiaryWzrostu(frame);
  const march = dialog.locator('[data-growth-row]').filter({ hasText: '16.03.2025' });
  await march.locator('[data-growth-calendar]').click();
  await dialog.locator('[data-growth-day="2025-03-23"]').click();
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(sources).toMatchObject({
    calculated: { gapDays: 270, metoda: 'dni' }, trajectory: { gapDays: 270, metoda: 'dni' }
  });
  await expect(card).toContainText('10,5 cm/rok');
});

test('Free. Niezależny formularz wylicza tempo z tych samych 277 dni', async ({ page }) => {
  const { frame, id } = await seed(page, false);
  await loadPatient(frame, id, 'restore');
  if (!await frame.locator('#growthCalculationsForm').isVisible()) await frame.locator('#toggleGrowthCalculations').click();
  await expect(frame.locator('#basicGrowthResults')).toContainText('10,5 cm/rok');
  expect(await frame.evaluate(() => window.basicGrowthData.tempo)).toMatchObject({ gapDays: 277, metoda: 'dni' });
  await expect(frame.locator('#vhomeVisitComparison')).toBeHidden();
});
