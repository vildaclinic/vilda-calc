import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-PUNKTY-LECZENIA-DWA-URZADZENIA (docs/clinical/ALGORITHMS.md): w drugim oknie zmieniono i dodano punkt leczenia otyłości
// i bisfosfonianem, gdy następna wizyta była już otwarta. Fikcyjny pacjent ur. 17.06.2013, ostatnia wizyta 17.06.2026.
// Testy jednostkowe: tests/unit/punkty-leczenia-dwa-urzadzenia.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const OT = 'obesityTherapyPoints', BF = 'bisphosTherapyPoints';
const bisfo = (id, dateISO, dosePerKg) => ({ id, type: 'continue', dateISO, ageYears: 12, ageMonths: 11, weight: 46, indication: 'oi', drug: 'pamifos', dosePerKg,
  cycleDays: 3, infusionMin: 180, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null });
const otylosc = (id, dateISO, dose) => ({ id, type: 'start', dateISO, ageYears: 12, ageMonths: 11, weight: 80, height: 158, bmi: 32, drug: 'Wegovy (semaglutyd)', substance: 'Semaglutyd', dose });
const listy = payload => [OT, BF].map(t => (payload?.[t] || []).map(p => [p.id, p.dose ?? p.dosePerKg]));
const okna = ramka => ramka.evaluate(() => ({ obesityTherapyPoints: window.obesityTherapyPoints, bisphosTherapyPoints: window.bisphosTherapyPoints }));
const leczenie = () => ({ dane: Object.assign(fictionalPatient(), { [OT]: [otylosc('o-1', '2026-05-10', '1 mg / tydz.')], [BF]: [bisfo('b-1', '2026-05-10', 1)] }),
  zmien: [[OT, { dose: '1,7 mg / tydz.' }], [BF, { dosePerKg: 0.5 }, bisfo('b-2', '2026-06-10', 0.7)]] });
const PRZYJETE = [[['o-1', '1,7 mg / tydz.']], [['b-1', 0.5], ['b-2', 0.7]]];
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const wizyta = (start, id, visitId) => start.evaluate(async ({ id, visitId }) =>
  (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId)?.payload, { id, visitId });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const zapisana = (start, id, revision) => expect.poll(async () => { const s = await stan(start, id); return [s.revision, s.busy]; },
  { timeout: 60_000 }).toEqual([revision, false]);

async function otworzIZmien(page, context, { dane, zmien, wpisz, ...opcje }) {
  const { frame: start, ids } = await createFictionalVault(page, opcje.shell ? opcje : undefined, { a: dane,
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  if (opcje.shell) await useSavedFixturePlan(start);
  await openPatientOverview(start, ids.a);
  if (opcje.dziennik) await start.evaluate(async ({ id, dane }) => {
    const D = window.VildaDziennikOtylosci, lista = (await window.VildaVault.getPatientVisits(id))[0].payload.obesityTherapyPoints;
    await D.zapisz(id, D.planNowego(await D.wczytaj(id, lista), id, dane).wersje);
  }, { id: ids.a, dane: opcje.dziennik });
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
  await drugie.evaluate(async ({ id, zmien, spozaDziennika }) => {
    const vault = window.VildaVault, row = (await vault.getPatientVisits(id))[0], payload = JSON.parse(JSON.stringify(row.payload));
    for (const [lista, zmiana, nowy] of zmien) { Object.assign(payload[lista][0], zmiana); if (nowy) payload[lista].push(nowy); }
    // Punkt bez daty zostaje poza dziennikiem; listę układa ta sama funkcja, co zapis wizyty.
    if (spozaDziennika) {
      const lista = async formularz => (await window.VildaDziennikOtylosci.listaDoZapisu(id, { vault, isCurrent: () => true, formularz })).lustro;
      payload.obesityTherapyPoints = await lista([...await lista(), spozaDziennika]);
    }
    await vault.updateSnapshotPayload(id, row.snapshotId, payload, { expectedVisit: { patientId: id, snapshotId: row.snapshotId, visitId: row.visitId,
      revision: row.rev, contentDigest: await vault.visitContentDigest(row.payload), isCurrent: () => true } });
  }, { id: ids.a, zmien, spozaDziennika: opcje.spozaDziennika });
  await drugie.close();
  await fillMeasurement(start, wpisz || { height: '160.4', weight: '47.6' });
  return { start, id: ids.a, visitId, okno: start.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' }) };
}

test('Start: okno pyta o oba leczenia, przyjęte punkty zostają w formularzu, w sesji i po następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworzIZmien(page, context, leczenie());
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    /^punkt leczenia otyłości zmieniony gdzie indziej:\s*W bazie: Włączenie leczenia, 10\.05\.2026, wiek 12 lat 11 mies\., Wegovy \(semaglutyd\), dawka 1,7 mg \/ tydz\.\s*W formularzu: .*dawka 1 mg \/ tydz\./,
    /^punkt leczenia bisfosfonianem zmieniony gdzie indziej:\s*W bazie: .*OI, Pamifos, dawka 0,5 mg\/kg × 3 dni\s*W formularzu: .*dawka 1 mg\/kg × 3 dni/,
    /^punkt leczenia bisfosfonianem dodany gdzie indziej: Kontynuacja leczenia, 10\.06\.2026/,
  ], { timeout: 60_000 });
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  expect(listy(await wizyta(start, id, visitId))).toEqual(PRZYJETE);
  expect(listy(await okna(start))).toEqual(PRZYJETE);
  await expect.poll(async () => listy(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(PRZYJETE);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(listy(await wizyta(start, id, visitId))).toEqual(PRZYJETE);
});

test('DocPro: przyjęte punkty są w tabelach obu monitorów, w zapisie i na Starcie', async ({ page, context }) => {
  const { start, id, visitId } = await otworzIZmien(page, context, { ...leczenie(), shell: true, waitForAccountReadyBeforeReload: true });
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await zapisz(page);
  const pytanie = doc.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
  await expect(pytanie.locator('li')).toHaveCount(3, { timeout: 60_000 });
  await pytanie.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(pytanie).toHaveCount(0);
  await expect.poll(async () => listy(await wizyta(doc, id, visitId)), { timeout: 60_000 }).toEqual(PRZYJETE);
  await expect.poll(async () => listy(await okna(doc))).toEqual(PRZYJETE);
  await expect(doc.locator('#bisphosTherapyCount')).toHaveText('2');
  await expect.poll(async () => listy(await doc.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(PRZYJETE);
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  await expect.poll(async () => listy(await okna(start)), { timeout: 60_000 }).toEqual(PRZYJETE);
});

test('DocPro, pacjent z dziennikiem otyłości: po przyjęciu punktu spoza dziennika nie ma niezapisanych zmian', async ({ page, context }) => {
  const { start, id, visitId } = await otworzIZmien(page, context, { dane: leczenie().dane, zmien: [], shell: true, waitForAccountReadyBeforeReload: true,
    dziennik: { type: 'continue', dateISO: '2026-06-01', ageYears: 12, ageMonths: 11, weight: 79, weightSource: 'gabinet', height: 158, heightSource: 'gabinet',
      drug: 'Wegovy (semaglutyd)', substance: 'Semaglutyd', dose: '1 mg / tydz.' }, spozaDziennika: { ...otylosc('o-9', '', '2,4 mg / tydz.'), type: 'continue' } });
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await zapisz(page);
  const pytanie = doc.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
  await expect(pytanie.locator('li')).toHaveText([/^punkt leczenia otyłości dodany gdzie indziej: Kontynuacja leczenia, bez daty/], { timeout: 60_000 });
  await pytanie.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(pytanie).toHaveCount(0);
  await zapisana(start, id, 0);
  const zapisane = async () => (await wizyta(doc, id, visitId)).obesityTherapyPoints.map(p => p.id);
  expect(await zapisane()).toContain('o-9');
  // Monitor układa listę ponownie po zapisie; stan sprawdzany także chwilę później.
  await page.waitForTimeout(6_000);
  expect((await okna(doc)).obesityTherapyPoints.map(p => p.id)).toEqual(await zapisane());
  expect(await doc.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
});

test('dorosły bez tabeli wzrastania: pomiar poprzedniej wizyty zostaje na osi po przesunięciu punktu GH, także po drugim zapisie', async ({ page, context }) => {
  const dane = fictionalPatient();
  Object.assign(dane.user, { dobISO: '2007-06-17', age: 19, ageMonths: 0, height: 170, weight: 60 });
  Object.assign(dane, { advanced: { ...dane.advanced, data: null }, ghTherapyPoints: [{ id: 'gh-1', type: 'continue', ageYears: 19, ageMonths: 0, height: 170, weight: 60,
    boneAge: null, dose: 0.01, doseAbs: 0.6, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP' }] });
  const { start, id, visitId, okno } = await otworzIZmien(page, context, { dane, wpisz: { height: '170', weight: '61' }, zmien: [['ghTherapyPoints', { ageYears: 18, ageMonths: 9 }]] });
  const os = async () => start.evaluate(p => window.VildaGrowthHistory.tempoMeasurements(p).map(m => [m.ageMonths, m.weight]).sort((a, b) => a[0] - b[0]), await wizyta(start, id, visitId));
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await zapisana(start, id, 0);
  expect(await os()).toEqual(expect.arrayContaining([[225, 60], [228, 60]]));
  await fillMeasurement(start, { height: '170', weight: '61.5' });
  await zapisz(page);
  await zapisana(start, id, 1);
  await expect(okno).toHaveCount(0);
  expect(await os()).toEqual(expect.arrayContaining([[225, 60], [228, 60]]));
});
