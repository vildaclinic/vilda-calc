import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { BLOCK, DIALOG, HEADER, NATIVE, TREATMENT } from '../support/gh-punkty-karta-r3.mjs';

// P-DOCPRO-PIERWSZY-POMIAR (docs/clinical/ALGORITHMS.md). Karta „Szacowane spożycie energii” bez pomiarów zostaje
// na Starcie zamknięta i pusta. DocPro zapisuje wtedy pomiar tak samo jak Start.
// Fikcyjny pacjent fikstury ma 13 lat 5 mies. Testy jednostkowe: tests/unit/docpro-pierwszy-pomiar.test.mjs.
test.use({ serviceWorkers: 'block', chwila: '2026-11-18T13:00:00.000Z' });
test.setTimeout(300_000);

const REFUSED = 'Nie udało się potwierdzić historii pomiarów';

// Karta bez wzrostu i masy, także w historii pomiarów.
function withoutMeasurements(intake) {
  const patient = fictionalPatient();
  Object.assign(patient.user, { height: null, weight: null });
  delete patient.user.measuredAtISO;
  Object.assign(patient.advanced.data, { currentHeight: null, currentWeight: null, measurements: [] });
  if (intake) patient.intake = intake;
  return patient;
}

async function account(page, patients) {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, patients);
  await useSavedFixturePlan(page, start);
  const state = id => start.evaluate(id => window.VildaHomeEncounter.state(id), id);
  return {
    start, ids, state,
    async open(id, mode = 'new') {
      await openPatientOverview(start, id);
      await openVisitAnalysis(start, mode);
      return (await state(id)).visitId;
    },
    async docpro() {
      await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
      const docpro = await shellFrame(page, 'DocPro');
      await readyForPatient(docpro);
      const confirmation = docpro.locator('#professionalConfirmBtn');
      if (await confirmation.isVisible()) await confirmation.click();
      await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
      return docpro;
    },
    async measure(frame, height, weight) {
      await frame.locator('#height').fill(height);
      await frame.locator('#weight').fill(weight);
      await frame.locator('#weight').blur();
      await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    },
    clickSave: async () => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click(),
    async save(id, revision) {
      await this.clickSave();
      await expect.poll(() => state(id), { timeout: 60_000 }).toMatchObject({ revision, busy: false });
      await closeChromeMenu(page);
    },
    visit: (id, visitId) => start.evaluate(async ({ id, visitId }) =>
      (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId) || null, { id, visitId }),
  };
}
// Wszystko, co zapisuje pomiar: osoba, dzień wizyty, spożycie i „Wzrastanie”.
const measured = ({ clinicalDateISO, payload: { user, intake, advanced: { data } } }) => ({ clinicalDateISO, user, intake,
  measurements: data.measurements, height: data.currentHeight, weight: data.currentWeight, age: data.currentAgeMonths });

test('pierwszy pomiar zapisany w DocPro jest taki sam jak zapisany na Starcie', async ({ page }) => {
  const app = await account(page, { a: withoutMeasurements(), b: withoutMeasurements() });

  const startVisit = await app.open(app.ids.a);
  await app.measure(app.start, '160.4', '47.6');
  await app.save(app.ids.a, 0);
  const expected = measured(await app.visit(app.ids.a, startVisit));
  expect(expected).toMatchObject({ clinicalDateISO: '2026-11-18', measurements: [], intake: { estKcalPerDay: null },
    user: { height: 160.4, weight: 47.6, measuredAtISO: '2026-11-18' } });
  // Ten sam zapis z poprawioną masą. O tym, czy historia spożycia jest pusta, decyduje Start, nie DocPro.
  const withWeight = weight => ({ ...expected, user: { ...expected.user, weight }, weight: expected.weight === null ? null : weight,
    intake: { ...expected.intake, history: expected.intake.history?.map(row => ({ ...row, weight })) ?? null } });
  await runCardAction(app.start, 'finish');
  await expect.poll(async () => (await app.state(app.ids.a)).mode, { timeout: 60_000 }).toBe('browse');

  const visitId = await app.open(app.ids.b);
  const docpro = await app.docpro();
  await app.measure(docpro, '160.4', '47.6');
  await app.save(app.ids.b, 0);
  expect(measured(await app.visit(app.ids.b, visitId))).toEqual(expected);

  // Drugi zapis tej samej wizyty i jej zakończenie.
  await app.measure(docpro, '160.4', '48.1');
  await app.save(app.ids.b, 1);
  await finishDocProVisit(docpro);
  await expect.poll(async () => (await app.state(app.ids.b)).mode, { timeout: 60_000 }).toBe('browse');
  expect(measured(await app.visit(app.ids.b, visitId))).toEqual(withWeight(48.1));

  // „Edytuj wizytę”: po wyczyszczeniu masy Start usuwa wiersz bieżącego pomiaru, a poprawka i tak się zapisuje.
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  await readyForPatient(app.start);
  expect(await app.open(app.ids.b, 'restore')).toBe(visitId);
  await app.docpro();
  const current = () => app.start.evaluate(() => window.readIntakeRows().length);
  await expect.poll(current).toBe(1);
  await docpro.locator('#weight').fill('');
  await expect.poll(current).toBe(0);
  await app.measure(docpro, '160.4', '47.9');
  await app.save(app.ids.b, 2);
  const corrected = await app.visit(app.ids.b, visitId);
  expect(corrected.payload.user).toMatchObject({ height: 160.4, weight: 47.9, measuredAtISO: '2026-11-18' });
  expect(corrected.payload.intake).toEqual(withWeight(47.9).intake);
});

// Karta → Leczenie → „Włącz leczenie z tej wizyty”. Okno punktu od razu zapisuje wizytę ze Startu.
async function startGhTreatment(start) {
  await start.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await start.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await start.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).click();
  await start.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  await start.locator(BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty' }).click();
  const dialog = start.locator(DIALOG);
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill('0,7');
  await dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test('pierwszy pomiar i punkt GH z tej wizyty: zapis z DocPro jest taki sam jak ze Startu', async ({ page }) => {
  const app = await account(page, { a: withoutMeasurements(), b: withoutMeasurements() });
  // Wizyta zapisana ze Startu albo potem jeszcze raz z DocPro. Punkty mają własne identyfikatory i identyfikator swojej wizyty.
  const saved = async (id, docpro) => {
    const visitId = await app.open(id);
    await app.measure(app.start, '160.4', '47.6');
    await startGhTreatment(app.start);
    await expect.poll(() => app.state(id), { timeout: 60_000 }).toMatchObject({ revision: 0, busy: false });
    if (docpro) {
      await app.docpro();
      // Po oknie punktu GH Start czasem zdąży przeliczyć tabelę. Test sprawdza zapis przed przeliczeniem:
      // w tabeli jest bieżący pomiar, a historii jeszcze nie ma.
      expect(await app.start.evaluate(() => {
        window.vildaFlushPendingIntakeForVisit();
        window.intakeHistory = null;
        window.intakeEstimatedKcalPerDay = null;
        return window.readIntakeRows().length;
      })).toBe(1);
      await app.save(id, 1);
    }
    const visit = await app.visit(id, visitId);
    return { ...measured(visit), points: visit.payload.ghTherapyPoints.map(({ id: pointId, measurementUid, ...point }) =>
      ({ ...point, named: !!pointId, ofVisit: measurementUid === `m-visit-${visitId}` })) };
  };
  const expected = await saved(app.ids.a, false);
  expect(expected.intake).toMatchObject({ history: [{ ageMonths: 161, height: 160.4, weight: 47.6 }], estKcalPerDay: null });
  expect(expected.points).toMatchObject([{ type: 'start', ageYears: 13, ageMonths: 5, height: 160.4, weight: 47.6, doseAbs: 0.7,
    dateISO: '2026-11-18', named: true, ofVisit: true }]);
  await runCardAction(app.start, 'finish');
  await expect.poll(async () => (await app.state(app.ids.a)).mode, { timeout: 60_000 }).toBe('browse');

  expect(await saved(app.ids.b, true)).toEqual(expected);
});

test('DocPro nie zapisuje wizyty, gdy Start nie ma pomiarów „Spożycia” z karty', async ({ page }) => {
  const earlier = [{ ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 }];
  const app = await account(page, { a: withoutMeasurements({ pal: '1.6', history: earlier }), b: fictionalPatient({ firstName: 'Beata' }) });
  const visitId = await app.open(app.ids.a);
  const docpro = await app.docpro();
  // Ukryty Start traci wczytaną tabelę, jakby historia jeszcze do niego nie dotarła.
  await app.start.evaluate(() => {
    document.querySelectorAll('#intakeMeasurements .measure-row-intake').forEach(row => row.remove());
    window.debouncedIntakeCalc();
    window.vildaFlushPendingIntakeForVisit();
  });
  await app.measure(docpro, '160.4', '47.6');
  await app.clickSave();
  const messages = () => Promise.all([page, docpro].map(frame => frame.getByText(REFUSED).count()));
  await expect.poll(async () => (await messages()).some(Boolean), { timeout: 30_000 }).toBe(true);
  expect(await app.visit(app.ids.a, visitId)).toBeNull();
});

test('po powrocie z DocPro na Start zostaje PAL dobrany do wpisanego wzrostu i masy', async ({ page }) => {
  const app = await account(page, { a: withoutMeasurements(), b: withoutMeasurements() });
  const pal = () => app.start.evaluate(() => [document.getElementById('intakePal').value, window.__vildaIntakePalTouched === true]);
  await app.open(app.ids.a);
  await app.measure(app.start, '160.4', '47.6');
  const expected = await pal();
  await app.save(app.ids.a, 0);
  await runCardAction(app.start, 'finish');
  await expect.poll(async () => (await app.state(app.ids.a)).mode, { timeout: 60_000 }).toBe('browse');

  const visitId = await app.open(app.ids.b);
  // Przed pomiarem lista ma inną wartość, więc test sprawdza przeliczenie, nie wartość domyślną.
  expect(await pal()).not.toEqual(expected);
  await app.measure(await app.docpro(), '160.4', '47.6');
  await expect.poll(pal).toEqual(expected);
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  await readyForPatient(app.start);
  await expect.poll(() => app.start.evaluate(() => window.intakeHistory?.length)).toBe(1);
  expect(await pal()).toEqual(expected);
  await app.save(app.ids.b, 0);
  expect((await app.visit(app.ids.b, visitId)).payload.intake.pal).toBe(expected[0]);
});
