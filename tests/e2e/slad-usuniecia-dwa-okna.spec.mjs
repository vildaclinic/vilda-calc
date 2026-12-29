import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan,
} from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-SLAD-USUNIECIA (docs/clinical/ALGORITHMS.md): pomiar usunięto w drugim oknie po otwarciu formularza. Zapis pyta tylko wtedy, gdy rekord
// ma ślad usunięcia. Fikcyjny pacjent ur. 17.06.2013: dawny pomiar 12 lat 6 mies. (155 cm, 43 kg), ostatnia wizyta 17.06.2026 (158 cm, 46 kg).
// Testy jednostkowe: tests/unit/slad-usuniecia-*.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const POMIAR = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 };
const Z_DNIEM = { ...POMIAR, uid: 'm-fikc-150', dateISO: '2025-12-17' };
const OSTATNI = [156, 158, 46, '2026-06-17'];

const wartosci = rows => (rows || []).filter(row => row.height >= 155 && row.height < 160)
  .map(({ ageMonths, ageYears, height, weight, dateISO }) => [ageMonths ?? Math.round(ageYears * 12), height, weight, dateISO ?? null]);
const historie = payload => ({ wzrastanie: wartosci(payload?.advanced?.data?.measurements), spozycie: wartosci(payload?.intake?.history) });
const glowa = async (start, id) => historie(await start.evaluate(async patientId => (await window.VildaVault.getLatestSnapshot(patientId)).payload, id));
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const pacjent = row => {
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...row });
  dane.intake = { pal: '1.6', history: [{ ...row }], estKcalPerDay: null };
  return { a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) };
};
// Drugie okno tego samego konta, po otwarciu wizyty w pierwszym.
async function wDrugimOknie(page, context, start, praca, pro = true) {
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  await karta.locator('#vilda-auth-ui-root input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await karta.locator('#vilda-auth-ui-root input[type=password]').press('Enter');
  await expect(karta.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(karta, { pro });
  await praca(karta);
  await karta.close();
  await page.bringToFront();
}
// Jak lekarz: Historia w Karcie, „Usuń pomiar” przy dawnym pomiarze i potwierdzenie.
const usunWKarcie = id => async karta => {
  await openPatientOverview(karta, id);
  await wybierzZakladkeKarty(karta, 'timeline');
  await czekajNaHistorie(karta);
  const akcje = karta.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await akcje.locator('..').filter({ hasText: '155' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  karta.once('dialog', dialog => dialog.accept());
  await karta.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
  await expect.poll(async () => (await glowa(karta, id)).wzrastanie, { timeout: 30_000 }).toEqual([]);
};
// Ta sama funkcja sejfu, której używa „Usuń pomiar”.
const usun = (id, months) => karta => karta.evaluate(async ({ id, months }) => {
  const refs = (await window.VildaVault.listPatientTimelineEvents(id)).map(event => event.rowRef).filter(Boolean);
  await window.VildaVault.deleteMeasurementRow(id, refs.find(ref => ref.key.startsWith(months + '|')));
}, { id, months });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const wybierz = async (okno, przycisk) => {
  await okno.getByRole('button', { name: przycisk, exact: true }).click();
  await expect(okno).toHaveCount(0);
};
async function zapisana(start, id, visitId, revision) {
  await expect.poll(async () => { const s = await stan(start, id); return { visitId: s.visitId, revision: s.revision, busy: s.busy }; },
    { timeout: 60_000 }).toEqual({ visitId, revision, busy: false });
  return glowa(start, id);
}
async function nowaWizyta(page, row, opcje) {
  const { frame: start, ids } = await createFictionalVault(page, opcje, pacjent(row));
  if (opcje?.shell) await useSavedFixturePlan(page, start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id: ids.a, visitId: (await stan(start, ids.a)).visitId, okno: start.getByRole('alertdialog', { name: TYTUL }) };
}

async function docProWizyta(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  if (await docpro.locator('#professionalConfirmBtn').isVisible()) await docpro.locator('#professionalConfirmBtn').click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return docpro;
}
async function naStart(page, start) {
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await readyForPatient(start);
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
}
async function kartaFree(page) {
  const { frame: start, ids: { a: id } } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjent(POMIAR));
  await loadPatient(page, id, 'new', { clear: true });
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id, okno: start.getByRole('alertdialog', { name: TYTUL }),
    zapiszKarte: async () => {
      await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
      await start.evaluate(() => { window.__zapisTestu = window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e-dwa-okna' }); });
    },
    migawka: () => start.evaluate(async patientId => (await window.VildaVault.getLatestSnapshot(patientId)).snapshotId, id) };
}

const usuniety = dzien => [`usunięty gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg${dzien} (wzrastanie, tryb zaawansowany)`,
  'Po „Przyjmij dane z bazy” ten pomiar zniknie.', 'Po „Zapisz to, co w formularzu” ten pomiar zostanie.'].join('\n');

test('Gabinet: pomiar usunięty w drugim oknie – pytanie, a po przyjęciu nie wraca także przy następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, Z_DNIEM);
  await wDrugimOknie(page, context, start, usunWKarcie(id));
  for (const przycisk of ['Anuluj zapis', 'Przyjmij dane z bazy']) {
    await zapisz(page);
    await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
    await wybierz(okno, przycisk);
    await expect.poll(async () => (await stan(start, id)).busy).toBe(false);
  }
  const oczekiwane = { wzrastanie: [OSTATNI], spozycie: [] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect.poll(async () => historie(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(oczekiwane);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

// Szkic po odświeżeniu strony też zna pomiary, z którymi otwarto wizytę.
test('Gabinet: pomiar usunięty w drugim oknie, potem odświeżenie strony – pytanie zostaje', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, Z_DNIEM);
  await wDrugimOknie(page, context, start, usun(id, 150));
  await page.reload({ waitUntil: 'load' });
  await expect.poll(async () => (await stan(start, id)).visitId, { timeout: 60_000 }).toBe(visitId);
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  expect(await zapisana(start, id, visitId, 0)).toEqual({ wzrastanie: [OSTATNI], spozycie: [] });
});

// Najnowsza wizyta powstała z ostatniej, zanim dopisano do tamtej dawny pomiar (inne urządzenie bez sieci). Brak pomiaru to nie usunięcie:
// „Przyjmij dane z bazy” skasowałoby prawdziwy pomiar.
test('Gabinet: następna wizyta z urządzenia, które nie znało dopisanego pomiaru – bez pytania, pomiar zostaje', async ({ page, context }) => {
  const dane = pacjent(Z_DNIEM);
  dane.a.advanced.data.measurements.pop();
  dane.a.intake.history = [];
  const { frame: start, ids: { a: id } } = await createFictionalVault(page, undefined, dane);
  const dawna = await start.evaluate(async ({ id, row }) => {
    const V = window.VildaVault, [wizyta] = await V.getPatientVisits(id), przed = structuredClone(wizyta.payload);
    delete przed._visitCorrection;
    const po = structuredClone(przed);
    po.advanced.data.measurements.push(row);
    await V.updateSnapshotPayload(id, wizyta.snapshotId, po, { expectedVisit: { patientId: id, snapshotId: wizyta.snapshotId, visitId: wizyta.visitId,
      revision: wizyta.rev, contentDigest: await V.visitContentDigest(wizyta.payload), isCurrent: () => true } });
    return przed;
  }, { id, row: Z_DNIEM });
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  const { visitId } = await stan(start, id), okno = start.getByRole('alertdialog', { name: TYTUL });
  await wDrugimOknie(page, context, start, karta => karta.evaluate(async ({ id, dawna }) => {
    const { user, visit } = dawna;
    dawna.advanced.data.measurements.push({ uid: 'm-visit-' + visit.visitId, ageMonths: 156, ageYears: 13, height: 158, weight: 46, dateISO: '2026-06-17' });
    dawna.visit = { version: 1, visitId: crypto.randomUUID(), clinicalDateISO: '2026-10-17', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    delete user.measurementUid;
    Object.assign(user, { age: 13, ageMonths: 4, height: 162, weight: 47, measuredAtISO: '2026-10-17' });
    await window.VildaVault.savePatient(dawna, { patientId: id });
  }, { id, dawna }));
  expect((await glowa(start, id)).wzrastanie).toEqual([OSTATNI]);
  await zapisz(page);
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual([[150, 155, 43, '2025-12-17'], OSTATNI]);
  await expect(okno).toHaveCount(0);
});

test('DocPro: pomiar usunięty w drugim oknie – po przyjęciu nie wraca także z Gabinetu', async ({ page, context }) => {
  const { start, id, visitId } = await nowaWizyta(page, Z_DNIEM, { shell: true, waitForAccountReadyBeforeReload: true });
  const docpro = await docProWizyta(page);
  await wDrugimOknie(page, context, start, usun(id, 150));
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  const zapiszStrone = page.locator('#saveDataBtnSidebar'), okno = docpro.getByRole('alertdialog', { name: TYTUL });
  await zapiszStrone.click();
  await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const oczekiwane = { wzrastanie: [OSTATNI], spozycie: [] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await naStart(page, start);
  await fillMeasurement(start, { height: '160.4', weight: '47.9' });
  await zapiszStrone.click();
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
});

test('konto Free: pomiar usunięty w drugim oknie – bez pytania, zostaje w zapisie jak dotąd', async ({ page, context }) => {
  const { start, id, okno, zapiszKarte, migawka } = await kartaFree(page);
  await wDrugimOknie(page, context, start, usun(id, 150), false);
  const przed = await migawka();
  await zapiszKarte();
  await expect.poll(migawka, { timeout: 60_000 }).not.toBe(przed);
  await start.evaluate(() => window.__zapisTestu);
  await expect(okno).toHaveCount(0);
  expect((await glowa(start, id)).wzrastanie).toEqual([[150, 155, 43, null]]);
});

// Usunięto jedyny pomiar z tabeli: po przyjęciu tabela jest pusta, a zapis i odświeżenie strony działają dalej.
for (const odswiez of [false, true]) {
  test(`jedyny pomiar usunięty w drugim oknie – po przyjęciu ${odswiez ? 'i odświeżeniu strony ' : ''}nie wraca, a następny zapis działa`, async ({ page, context }) => {
    const row = Z_DNIEM, dane = pacjent(row);
    dane.a.advanced.data.measurements = [{ ...row }];
    // Pomiar ostatniej wizyty też trafia do tabeli, więc tamta wizyta go nie ma.
    for (const [pola, klucze] of [[dane.a.user, ['height', 'weight']], [dane.a.advanced.data, ['currentHeight', 'currentWeight']]]) for (const klucz of klucze) delete pola[klucz];
    const { frame: start, ids: { a: id } } = await createFictionalVault(page, {}, dane);
    await openPatientOverview(start, id);
    await openVisitAnalysis(start, 'new');
    await fillMeasurement(start, { height: '160.4', weight: '47.6' });
    const okno = start.getByRole('alertdialog', { name: TYTUL });
    const gotowy = () => start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    const zapiszKarte = async () => {
      await gotowy();
      await start.evaluate(() => { window.__zapisTestu = window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e-dwa-okna' }); });
    };
    const rekord = () => start.evaluate(async patientId => {
      const { payload } = await window.VildaVault.getLatestSnapshot(patientId);
      return { masa: payload.user.weight, tabela: payload.advanced?.data?.measurements || [] };
    }, id);
    await wDrugimOknie(page, context, start, usun(id, 150));
    await zapiszKarte();
    await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
    await wybierz(okno, 'Przyjmij dane z bazy');
    expect(await start.evaluate(async () => (await window.__zapisTestu).referenceVerified)).toBe(true);
    expect(await rekord()).toEqual({ masa: 47.6, tabela: [] });
    if (odswiez) {
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(start);
      await expect(start.locator('#weight')).toHaveValue('47.6', { timeout: 60_000 });
      await showResumedVisitAnalysis(start);
    }
    expect(await start.evaluate(() => (window.advancedGrowthData?.measurements || []).length)).toBe(0);
    await fillMeasurement(start, { height: '160.4', weight: '47.8' });
    await zapiszKarte();
    await start.evaluate(() => window.__zapisTestu);
    await expect(okno).toHaveCount(0);
    expect(await rekord()).toEqual({ masa: 47.8, tabela: [] });
  });
}
