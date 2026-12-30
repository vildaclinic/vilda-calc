import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-GH-PUNKT-DWA-URZADZENIA (docs/clinical/ALGORITHMS.md): w drugim oknie zmieniono dawkę w punkcie leczenia GH i dodano
// punkt, gdy następna wizyta była już otwarta. Fikcyjny pacjent ur. 17.06.2013, ostatnia wizyta 17.06.2026 (158 cm, 46 kg).
// Testy jednostkowe: tests/unit/gh-punkt-dwa-urzadzenia.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const punkt = (id, type, ageYears, ageMonths, height, weight, doseAbs) => ({ id, type, ageYears, ageMonths, weight, height, boneAge: null,
  dose: doseAbs / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs });
const dawki = payload => (payload?.ghTherapyPoints || []).map(({ id, doseAbs }) => [id, doseAbs]);
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const wizyta = (start, id, visitId) => start.evaluate(async ({ id, visitId }) =>
  (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId)?.payload, { id, visitId });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const zapisana = (start, id, revision) => expect.poll(async () => { const s = await stan(start, id); return [s.revision, s.busy]; },
  { timeout: 60_000 }).toEqual([revision, false]);

async function otworzIZmien(page, context, { zmiana, ...opcje } = {}) {
  const dane = fictionalPatient();
  dane.ghTherapyPoints = [punkt('gh-fikc-1', 'start', 12, 0, 150, 40, 1)];
  if (zmiana) dane.ghTherapyPoints.push(punkt('gh-fikc-3', 'continue', 13, 0, 158, 46, 1.5));
  const { frame: start, ids } = await createFictionalVault(page, opcje.shell ? opcje : undefined, { a: dane,
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  if (opcje.shell) await useSavedFixturePlan(start);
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
  // Ta sama funkcja sejfu, której używa poprawka punktu w Karcie pacjenta.
  await drugie.evaluate(async ({ id, nowy, zmiana }) => {
    const vault = window.VildaVault, row = (await vault.getPatientVisits(id))[0], payload = JSON.parse(JSON.stringify(row.payload));
    if (zmiana) Object.assign(payload.ghTherapyPoints[1], zmiana);
    else {
      Object.assign(payload.ghTherapyPoints[0], { doseAbs: 1.4, dose: 0.035 });
      payload.ghTherapyPoints.push(nowy);
    }
    await vault.updateSnapshotPayload(id, row.snapshotId, payload, { expectedVisit: { patientId: id, snapshotId: row.snapshotId, visitId: row.visitId,
      revision: row.rev, contentDigest: await vault.visitContentDigest(row.payload), isCurrent: () => true } });
  }, { id: ids.a, nowy: punkt('gh-fikc-2', 'continue', 12, 6, 154, 43, 1.6), zmiana });
  await drugie.close();
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id: ids.a, visitId, okno: start.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' }) };
}

test('dawka i punkt zmienione w drugim oknie: okno pyta, przyjęte zostają także po następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworzIZmien(page, context);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    /^punkt leczenia GH zmieniony gdzie indziej:\s*W bazie: Włączenie leczenia, wiek 12 lat, dawka 1,40 mg\/d \(0,035 mg\/kg\/d\), Omnitrope 5 mg\s*W formularzu: Włączenie leczenia, wiek 12 lat, dawka 1,00 mg\/d/,
    /^punkt leczenia GH dodany gdzie indziej: Kontynuacja leczenia, wiek 12 lat 6 mies\., dawka 1,60 mg\/d/,
  ], { timeout: 60_000 });
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  const przyjete = [['gh-fikc-1', 1.4], ['gh-fikc-2', 1.6]];
  expect(dawki(await wizyta(start, id, visitId))).toEqual(przyjete);
  // Otwarty formularz i sesja mają te same dawki, więc następny zapis ich nie cofa i nie pyta drugi raz.
  expect(dawki(await start.evaluate(() => ({ ghTherapyPoints: window.ghTherapyPoints })))).toEqual(przyjete);
  await expect.poll(async () => dawki(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(przyjete);
  // Formularz sam dopisuje kopię nowego punktu do „Spożycia”. To nie jest niezapisana zmiana, także po chwili.
  await page.waitForTimeout(4_000);
  expect(await start.evaluate(() => [window.collectUserData().intake.history.some(row => row.ghId === 'gh-fikc-2'),
    window.VildaSaveStatusIndicator.getCurrentDecision().state])).toEqual([true, 'saved']);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(dawki(await wizyta(start, id, visitId))).toEqual(przyjete);
});

test('„Zapisz to, co w formularzu” zostawia dawkę z formularza i nie pyta drugi raz', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworzIZmien(page, context);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(2, { timeout: 60_000 });
  await okno.getByRole('button', { name: /formularz/ }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(dawki(await wizyta(start, id, visitId))).toEqual([['gh-fikc-1', 1]]);
});

test('zapis z DocPro: przyjęta dawka jest w DocPro, na Starcie i w następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId } = await otworzIZmien(page, context, { shell: true, waitForAccountReadyBeforeReload: true });
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await zapisz(page);
  const pytanie = doc.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
  await expect(pytanie.locator('li')).toHaveCount(2, { timeout: 60_000 });
  await pytanie.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(pytanie).toHaveCount(0);
  const przyjete = [['gh-fikc-1', 1.4], ['gh-fikc-2', 1.6]];
  await expect.poll(async () => dawki(await wizyta(doc, id, visitId)), { timeout: 60_000 }).toEqual(przyjete);
  await expect.poll(() => doc.evaluate(() => window.ghTherapyPoints.map(p => [p.id, p.doseAbs]))).toEqual(przyjete);
  await expect.poll(async () => dawki(await doc.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(przyjete);
  await expect.poll(() => start.evaluate(() => window.ghTherapyPoints.map(p => [p.id, p.doseAbs]))).toEqual(przyjete);
});

test('wiek punktu GH poprzedniej wizyty poprawiony w drugim oknie: jej pomiar zostaje w historii, w zapisie i w formularzu', async ({ page, context }) => {
  // Ostatnia wizyta: 13 lat, 158 cm, 46 kg. W otwartym formularzu jej pomiar pokazuje tylko punkt leczenia.
  const { start, id, visitId, okno } = await otworzIZmien(page, context, { zmiana: { ageYears: 12, ageMonths: 9 } });
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([/wiek 12 lat 9 mies\., dawka 1,50 mg\/d.*wiek 13 lat, dawka 1,50 mg\/d/s], { timeout: 60_000 });
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  const pomiary = dane => start.evaluate(p => window.VildaGrowthHistory.tempoMeasurements(p || window.VildaPersistence.readMainSession())
    .filter(m => m.height === 158).map(m => [m.ageMonths, m.height, m.weight]).sort((a, b) => a[0] - b[0]), dane);
  const OBA = [[153, 158, 46], [156, 158, 46]];
  expect(await pomiary(await wizyta(start, id, visitId))).toEqual(OBA);
  await expect.poll(() => pomiary(null)).toEqual(OBA);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(await pomiary(await wizyta(start, id, visitId))).toEqual(OBA);
});
