import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame, useSavedFixturePlan,
} from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-BRAMA-WIEK-DZIEN (docs/clinical/ALGORITHMS.md): w drugim oknie poprawiono sam wiek albo dzień pomiaru po otwarciu
// nowej wizyty. Zapis wizyty pyta i pokazuje dzień, a przyjęta poprawka zostaje w obu historiach i w szkicu. Fikcyjny
// pacjent ur. 17.06.2013: ostatnia wizyta 17.06.2026 (158 cm, 46 kg), dawny pomiar 12 lat 6 mies. (155 cm, 43 kg).
// Testy jednostkowe: tests/unit/brama-wiek-dzien.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const UID = 'm-fikc-150';
const POMIAR = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 };
const OSTATNI = { ageMonths: 156, height: 158, weight: 46, dateISO: '2026-06-17' };

const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const wizyta = (start, id, visitId) => start.evaluate(async ({ id, visitId }) =>
  (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId)?.payload, { id, visitId });
const wartosci = rows => (rows || []).filter(row => [155, 158].includes(row.height))
  .map(({ ageMonths, ageYears, height, weight, dateISO }) => [ageMonths ?? Math.round(ageYears * 12), height, weight, dateISO ?? null]);
const historie = payload => ({ wzrastanie: wartosci(payload?.advanced?.data?.measurements), spozycie: wartosci(payload?.intake?.history) });
const szkic = start => start.evaluate(() => window.VildaPersistence.readMainSession());

// Nowa wizyta otwarta w pierwszym oknie, potem praca `drugie(karta, id)` w drugim oknie tego samego konta.
async function otworz(page, context, row, drugie, { shell = false, przed } = {}) {
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...row });
  dane.intake = { pal: '1.6', history: [{ ...row }], estKcalPerDay: null };
  const { frame: start, ids } = await createFictionalVault(page, shell ? { shell, waitForAccountReadyBeforeReload: true } : undefined, {
    a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
  });
  if (shell) await useSavedFixturePlan(page, start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const { visitId } = await stan(start, ids.a);
  const zWizyty = await przed?.(start);
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  await karta.locator('#vilda-auth-ui-root input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await karta.locator('#vilda-auth-ui-root input[type=password]').press('Enter');
  await expect(karta.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(karta);
  await karta.waitForFunction(() => window.VildaGrowthMode?.pro());
  await drugie(karta, ids.a);
  await karta.close();
  if (!przed) await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, zWizyty, id: ids.a, visitId, okno: start.getByRole('alertdialog', { name: TYTUL }) };
}
// Ta sama funkcja sejfu, której używa „Edytuj” w Karcie pacjenta.
const popraw = (row, zmiany, current = false) => (karta, id) => karta.evaluate(async ({ id, months, current, edit }) => {
  const refs = (await window.VildaVault.listPatientTimelineEvents(id)).map(event => event.rowRef).filter(Boolean);
  await window.VildaVault.updateMeasurementRow(id, refs.find(ref => current ? ref.current : ref.key.startsWith(months + '|')), edit);
}, { id, months: row.ageMonths, current, edit: { ageMonths: row.ageMonths, height: row.height, weight: row.weight, ...zmiany } });

// Jak lekarz: Historia w Karcie, „Edytuj” przy dawnym pomiarze, dzień, z którego wynika 12 lat 5 mies.
async function dzienWKarcie(karta, id) {
  await openPatientOverview(karta, id);
  await wybierzZakladkeKarty(karta, 'timeline');
  await czekajNaHistorie(karta);
  const akcje = karta.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await akcje.locator('..').filter({ hasText: '155' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await karta.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const korekta = karta.locator('.vilda-quick-measure-overlay');
  await korekta.locator('input[type=date]').fill('2025-11-20');
  await korekta.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(korekta).toBeHidden();
}

const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const wybierz = async (okno, przycisk) => {
  await okno.getByRole('button', { name: przycisk, exact: true }).click();
  await expect(okno).toHaveCount(0);
};
async function zapisana(start, id, visitId, revision) {
  await expect.poll(async () => { const s = await stan(start, id); return { visitId: s.visitId, revision: s.revision, busy: s.busy }; },
    { timeout: 60_000 }).toEqual({ visitId, revision, busy: false });
  return historie(await wizyta(start, id, visitId));
}
async function nastepnyZapis(page, { start, id, visitId, okno }) {
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  const wynik = await zapisana(start, id, visitId, 1);
  await expect(okno).toHaveCount(0);
  return wynik;
}

test('sam dzień: okno pokazuje dzień po obu stronach, a przyjęty dzień jest w obu historiach, w szkicu i po następnym zapisie', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const praca = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }));
  const { start, id, visitId, okno } = praca;
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    'poprawiony gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg, dzień pomiaru 20.12.2025 (wzrastanie, tryb zaawansowany)' +
    ' — w formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg, dzień pomiaru 17.12.2025',
  ], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const nowy = [150, 155, 43, '2025-12-20'];
  const oczekiwane = { wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect.poll(async () => historie(await szkic(start))).toEqual(oczekiwane);
  expect(await nastepnyZapis(page, praca)).toEqual(oczekiwane);
});

test('„Edytuj” w Karcie zmienia wiek dawnego pomiaru bez identyfikatora: jedno pytanie i jeden pomiar po przyjęciu', async ({ page, context }) => {
  const praca = await otworz(page, context, POMIAR, dzienWKarcie);
  const { start, id, visitId, okno } = praca;
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    'poprawiony gdzie indziej: wiek 12 lat 5 mies., wzrost 155 cm, masa 43 kg, dzień pomiaru 20.11.2025 (wzrastanie, tryb zaawansowany)' +
    ' — w formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg, bez dnia pomiaru',
  ], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  // Kopia w „Szacowanym spożyciu energii” ma tylko cztery liczby. Pasuje do niej jeden pomiar, więc idzie za nim
  // i zachowuje swój kształt, bez dnia (P-PARA-POMIARU, K13).
  const oczekiwane = { wzrastanie: [[149, 155, 43, '2025-11-20'], Object.values(OSTATNI)], spozycie: [[149, 155, 43, null]] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect.poll(async () => historie(await szkic(start))).toEqual(oczekiwane);
  expect(await nastepnyZapis(page, praca)).toEqual(oczekiwane);
});

// DocPro zapisuje historię „Spożycia” z ukrytego Startu. Poprawka nadała pomiarowi identyfikator i inny wiek, więc oba
// okna muszą podmienić dawny wiersz, a nie dopisać drugi.
test('zapis z DocPro: poprawiony dawny pomiar jest raz, także po następnym zapisie z DocPro i ze Startu', async ({ page, context }) => {
  const doDocPro = async start => {
    await fillMeasurement(start, { height: '160.4', weight: '47.6' });
    await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
    const docpro = await shellFrame(page, 'DocPro');
    await readyForPatient(docpro);
    if (await docpro.locator('#professionalConfirmBtn').isVisible()) await docpro.locator('#professionalConfirmBtn').click();
    await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
    return docpro;
  };
  const { start, zWizyty: docpro, id, visitId, okno } = await otworz(page, context, POMIAR, dzienWKarcie, { shell: true, przed: doDocPro });
  await page.bringToFront();
  const zapiszStrone = page.locator('#saveDataBtnSidebar'), oknoDocPro = docpro.getByRole('alertdialog', { name: TYTUL });
  const oczekiwane = { wzrastanie: [[149, 155, 43, '2025-11-20'], Object.values(OSTATNI)], spozycie: [[149, 155, 43, null]] };
  await zapiszStrone.click();
  await expect(oknoDocPro.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await wybierz(oknoDocPro, 'Przyjmij dane z bazy');
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);

  await docpro.locator('#weight').fill('47.8');
  await docpro.locator('#weight').blur();
  await zapiszStrone.click();
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(oknoDocPro).toHaveCount(0);

  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await readyForPatient(start);
  await expect(start.locator('#weight')).toHaveValue('47.8');
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await fillMeasurement(start, { height: '160.4', weight: '47.9' });
  await zapiszStrone.click();
  expect(await zapisana(start, id, visitId, 2)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

test('dzień pomiaru z ostatniej wizyty: „Anuluj zapis” niczego nie zapisuje, „Zapisz to, co w formularzu” zostawia dzień z formularza', async ({ page, context }) => {
  const praca = await otworz(page, context, POMIAR, popraw(OSTATNI, { dateISO: '2026-06-20' }, true));
  const { start, id, visitId, okno } = praca;
  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([
    'poprawiony gdzie indziej: wiek 13 lat, wzrost 158 cm, masa 46 kg, dzień pomiaru 20.06.2026 (wzrastanie, tryb zaawansowany)' +
    ' — w formularzu: wiek 13 lat, wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026',
  ], { timeout: 60_000 });
  await wybierz(okno, 'Anuluj zapis');
  await expect.poll(async () => (await stan(start, id)).busy).toBe(false);
  expect(await wizyta(start, id, visitId)).toBeUndefined();
  await zapisz(page);
  await expect(okno).toBeVisible({ timeout: 60_000 });
  await wybierz(okno, 'Zapisz to, co w formularzu');
  const oczekiwane = [[150, 155, 43, null], Object.values(OSTATNI)];
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual(oczekiwane);
  expect((await nastepnyZapis(page, praca)).wzrastanie).toEqual(oczekiwane);
});

test('dzień dopisany do pomiaru bez dnia zostaje w wizycie bez pytania', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID };
  const praca = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }));
  const { start, id, visitId, okno } = praca;
  await zapisz(page);
  const nowy = [150, 155, 43, '2025-12-20'];
  const oczekiwane = { wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
  await expect.poll(async () => historie(await szkic(start))).toEqual(oczekiwane);
  expect(await nastepnyZapis(page, praca)).toEqual(oczekiwane);
});

// Najnowszym zapisem jest wcześniejsza wizyta, bo lekarz dopisał do niej badanie. Jej kopia pomiaru ma dzień sprzed
// poprawki w Karcie. Nikt niczego nie zmienił po otwarciu formularza, więc zapis nie pyta, także po odświeżeniu strony.
test('jeden lekarz i jedno okno: badanie dopisane do wcześniejszej wizyty nie cofa poprawionego dnia i nie daje pytania', async ({ page }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...row });
  dane.intake = { pal: '1.6', history: [{ ...row }], estKcalPerDay: null };
  const { frame: start, ids } = await createFictionalVault(page, undefined, {
    a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
  });
  const minuta = async () => page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const { visitId: jesien } = await stan(start, ids.a);
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  await zapisz(page);
  await zapisana(start, ids.a, jesien, 0);
  await runCardAction(start, 'finish');
  await expect.poll(async () => (await stan(start, ids.a)).mode).toBe('browse');
  await minuta();
  await popraw(row, { dateISO: '2025-12-20' })(start, ids.a);
  await minuta();
  await start.evaluate(async ({ id, jesien }) => {
    const wczesniejsza = (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId !== jesien);
    const payload = structuredClone(wczesniejsza.payload);
    payload.lab = { TSH: [1.5, 2.1] };
    await window.VildaVault.updateSnapshotPayload(id, wczesniejsza.snapshotId, payload);
  }, { id: ids.a, jesien });
  expect(await start.evaluate(async id => (await window.VildaVault.getLatestSnapshot(id)).payload.visit?.visitId, ids.a)).not.toBe(jesien);
  await minuta();
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const { visitId } = await stan(start, ids.a);
  await fillMeasurement(start, { height: '160.9', weight: '48.1' });
  await expect.poll(async () => (await szkic(start))?.user?.weight).toBe(48.1);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(start);
  await showRestoredAnalysis(start);
  await expect(start.locator('#weight')).toHaveValue('48.1');
  const okno = start.getByRole('alertdialog', { name: TYTUL });
  await zapisz(page);
  const nowy = [150, 155, 43, '2025-12-20'];
  const wynik = await zapisana(start, ids.a, visitId, 0);
  await expect(okno).toHaveCount(0);
  expect(wynik.wzrastanie).toEqual([nowy, Object.values(OSTATNI)]);
  expect(wynik.spozycie).toContainEqual(nowy);
});
