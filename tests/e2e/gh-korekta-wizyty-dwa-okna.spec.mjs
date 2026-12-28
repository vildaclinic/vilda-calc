import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-GH-KOREKTA-WIZYTY (docs/clinical/ALGORITHMS.md): w drugim oknie poprawiono wzrost ostatniej wizyty, gdy następna była
// już otwarta. Pomiar tej wizyty w formularzu pokazuje tylko punkt leczenia GH. Fikcyjny pacjent ur. 17.06.2013, wizyta
// 17.06.2026 (158 cm, 46 kg). Testy jednostkowe: tests/unit/gh-korekta-dwa-urzadzenia.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const UID = 'm-fikc-156', DZIEN = '2026-06-17';
const PUNKT = { id: 'gh-fikc-1', type: 'start', ageYears: 13, ageMonths: 0, height: 158, weight: 46, boneAge: null, dose: '1.2',
  doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP', measurementUid: UID, dateISO: DZIEN };
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const pomiary = payload => (payload?.advanced?.data?.measurements || []).filter(row => row.ageMonths === 156 && !row.ghSync)
  .map(({ height, weight, uid, dateISO }) => [height, weight, uid, dateISO]);
const wizyta = (start, id, visitId) => start.evaluate(async ({ id, visitId }) =>
  (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId)?.payload, { id, visitId });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const zapisana = (start, id, revision) => expect.poll(async () => { const s = await stan(start, id); return [s.revision, s.busy]; },
  { timeout: 60_000 }).toEqual([revision, false]);

async function otworzIPopraw(page, context, { usuwany } = {}) {
  const dane = fictionalPatient();
  dane.user.measurementUid = UID;
  dane.ghTherapyPoints = [PUNKT];
  if (usuwany) dane.advanced.data.measurements.push({ ...usuwany });
  const { frame: start, ids } = await createFictionalVault(page, undefined, { a: dane,
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const { visitId } = await stan(start, ids.a);
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const drugie = await context.newPage();
  await drugie.goto('/index.html', { waitUntil: 'load' });
  await drugie.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  const haslo = drugie.locator('#vilda-auth-ui-root input[type=password]');
  await haslo.fill(FICTIONAL_VAULT_PASSWORD);
  await haslo.press('Enter');
  await expect(drugie.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(drugie);
  await drugie.waitForFunction(() => window.VildaGrowthMode?.pro());
  // Ta sama funkcja sejfu, której używa „Edytuj” w Karcie pacjenta.
  await drugie.evaluate(async ({ id, uid }) => {
    const refs = async () => (await window.VildaVault.listPatientTimelineEvents(id)).map(event => event.rowRef);
    // I „Usuń pomiar”.
    if (uid) await window.VildaVault.deleteMeasurementRow(id, (await refs()).find(row => row?.uid === uid));
    const ref = (await refs()).find(row => row?.current);
    await window.VildaVault.updateMeasurementRow(id, ref, { ageMonths: 156, height: 156.5, weight: 46 });
  }, { id: ids.a, uid: usuwany?.uid });
  await drugie.close();
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id: ids.a, visitId, okno: start.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' }) };
}

test('poprawka wzrostu wizyty z punktem GH: okno pyta, przyjęty pomiar jest raz, także po następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworzIPopraw(page, context);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    'poprawiony gdzie indziej: wiek 13 lat, wzrost 156.5 cm, masa 46 kg, dzień pomiaru 17.06.2026 (wzrastanie, tryb zaawansowany)' +
    ' — w formularzu, w punkcie leczenia GH: wiek 13 lat, wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026',
  ], { timeout: 60_000 });
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  const przyjety = [[156.5, 46, UID, DZIEN]];
  expect(pomiary(await wizyta(start, id, visitId))).toEqual(przyjety);
  await expect.poll(async () => pomiary(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(przyjety);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  const po = await wizyta(start, id, visitId);
  expect(pomiary(po)).toEqual(przyjety);
  expect(po.ghTherapyPoints.map(({ id, height }) => [id, height])).toEqual([[PUNKT.id, 158]]);
  // Historia w Karcie: jeden pomiar z 13 lat, z poprawionym wzrostem.
  const os = await start.evaluate(async id => (await window.VildaVault.listPatientTimelineEvents(id))
    .filter(event => event.type === 'measurement' && event.ageMonths === 156).map(event => event.height), id);
  expect(os).toEqual([156.5]);
});

test('„Zapisz to, co w formularzu” zostawia pomiar z punktu GH i nie pyta drugi raz', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworzIPopraw(page, context);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await okno.getByRole('button', { name: /formularz/ }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(pomiary(await wizyta(start, id, visitId))).toEqual([]);
});

// Styk z P-BRAMA-USUNIETY: punkt GH nie jest ani dopisanym, ani usuniętym pomiarem.
test('w drugim oknie poprawiono wizytę z punktem GH i usunięto dawny pomiar: jedno okno, dwie różne pozycje', async ({ page, context }) => {
  const usuwany = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43, uid: 'm-fikc-150', dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworzIPopraw(page, context, { usuwany });
  const dawne = payload => payload.advanced.data.measurements.filter(row => row.uid === usuwany.uid).length;
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(2, { timeout: 60_000 });
  await expect(okno.locator('li').filter({ hasText: 'poprawiony gdzie indziej: wiek 13 lat, wzrost 156.5 cm' })).toContainText('w formularzu, w punkcie leczenia GH: wiek 13 lat, wzrost 158 cm');
  await expect(okno.locator('li').filter({ hasText: 'usunięty gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm' })).toContainText('Po „Przyjmij dane z bazy” ten pomiar zniknie.');
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  const po = await wizyta(start, id, visitId);
  expect([pomiary(po), dawne(po)]).toEqual([[[156.5, 46, UID, DZIEN]], 0]);
  expect(po.ghTherapyPoints.map(({ id: punkt, height }) => [punkt, height])).toEqual([[PUNKT.id, 158]]);
});
