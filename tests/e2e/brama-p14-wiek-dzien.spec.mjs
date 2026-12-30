import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame, useSavedFixturePlan,
} from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { oknoPomiarow, wiersz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { wybierzBadanie } from '../support/lab-historia-dane.mjs';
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

// Wyniki z „Jednostek lab.” zapisują najpierw szkic wizyty, której formularz jest wtedy ukryty. Pytania nie widać i nie da
// się na nie odpowiedzieć, więc zapis kończy się od razu, mówi, co zrobić, i zostawia wpisane wyniki.
const POWOD = 'pomiary lub leczenie tego pacjenta zmieniono w innym oknie, na innym urządzeniu albo przez synchronizację. ';
const ODMOWA = 'Wyników nie zapisano, bo ' + POWOD +
  'Kliknij „Wróć do wizyty”, a potem „Zapisz zmiany”. Następnie wróć tutaj i zapisz wyniki jeszcze raz.';
const panel = (page, title) => page.locator(`iframe.app-pane[title="${title}"]`);
async function doLab(page) {
  await (await visibleChromeMenu(page)).locator('a[href="przelicznik-jednostek.html"]').click();
  await expect(panel(page, 'Jednostki laboratoryjne')).toBeVisible();
  return shellFrame(page, 'Jednostki laboratoryjne');
}
async function doWizyty(page, start) {
  await (await visibleChromeMenu(page)).getByRole('button', { name: /^Wróć do wizyty/ }).click();
  await expect(panel(page, 'Start')).toBeVisible();
  await expect(start.locator('#weight')).toBeVisible();
}
const wyniki = (start, id) => start.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
  .filter(note => note.labResult).map(note => [note.labResult.testKey, note.visitContext?.visitId]).sort(), id);

test('pakiet w „Jednostkach lab.”: zmieniony gdzie indziej dzień nie zatrzymuje zapisu bez słowa, a wyniki czekają na decyzję w wizycie', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }), { shell: true });
  await page.bringToFront();
  const lab = await doLab(page);
  await useSavedFixturePlan(lab);
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgValue-tsh').fill('4,1');
  await lab.locator('#labPkgValue-ft4').fill('1,1');
  await lab.locator('#labPkgDate').fill('2026-11-17');
  const odmowa = async () => {
    await lab.locator('#labPkgSave').click();
    await expect(lab.getByText(ODMOWA, { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(lab.locator('#labPkgSave')).toBeEnabled();
    await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('4,1');
    await expect(okno).toHaveCount(0);
    expect([await wizyta(start, id, visitId), await wyniki(start, id)]).toEqual([undefined, []]);
  };
  await odmowa();

  // „Zapisz zmiany” z menu na ekranie „Rozpocznij pracę”, bez formularza wizyty, nie zapisuje jej i nie pyta (jak dotąd).
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  await expect(start.getByRole('heading', { name: 'Rozpocznij pracę', exact: true })).toBeVisible();
  await zapisz(page);
  await expect(page.getByText('Nie udało się potwierdzić zapisu. Sprawdź otwartą wizytę.', { exact: true }).first()).toBeVisible();
  await expect(okno).toHaveCount(0);
  expect(await wizyta(start, id, visitId)).toBeUndefined();

  // „Anuluj zapis” niczego nie zmienia: wyniki dalej czekają, a następna próba mówi to samo.
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(start.locator('#weight')).toHaveValue('47.6');
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await wybierz(okno, 'Anuluj zapis');
  await expect.poll(async () => (await stan(start, id)).busy).toBe(false);
  await doLab(page);
  await odmowa();

  await doWizyty(page, start);
  await zapisz(page);
  await expect(okno).toBeVisible({ timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const nowy = [150, 155, 43, '2025-12-20'];
  const oczekiwane = { wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await doLab(page);
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('4,1');
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgDone')).toBeVisible({ timeout: 60_000 });
  expect(await wyniki(start, id)).toEqual([['ft4', visitId], ['tsh', visitId]]);

  await doWizyty(page, start);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

test('przypięty wynik w nietkniętej nowej wizycie: po odmowie wizytę można zapisać i przypiąć ten sam wynik', async ({ page, context }) => {
  const { start, id, visitId, okno } = await otworz(page, context, POMIAR, popraw(OSTATNI, { weight: 45.2 }, true), { shell: true, przed: async () => {} });
  await page.bringToFront();
  const lab = await doLab(page);
  await useSavedFixturePlan(lab);
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labUnit').selectOption('mIU/L');
  await lab.locator('#labValue').fill('3,7');
  await lab.locator('#labPinResultBtn').click();
  await lab.locator('#labPinSave').click();
  await expect(lab.locator('#labPinErr')).toHaveText(ODMOWA, { timeout: 60_000 });
  await expect(okno).toHaveCount(0);
  expect([await wizyta(start, id, visitId), await wyniki(start, id)]).toEqual([undefined, []]);

  await doWizyty(page, start);
  await zapisz(page);
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const oczekiwane = [[150, 155, 43, null], [156, 158, 45.2, '2026-06-17']];
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual(oczekiwane);
  await doLab(page);
  await lab.locator('#labPinSave').click();
  await expect(lab.locator('#labPinOverlay')).toHaveCount(0, { timeout: 60_000 });
  expect(await wyniki(start, id)).toEqual([['tsh', visitId]]);
  await doWizyty(page, start);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect((await zapisana(start, id, visitId, 1)).wzrastanie).toEqual(oczekiwane);
});

// Notatka zapisuje najpierw szkic wizyty. Jej formularz jest na tej samej stronie pod edytorem, więc pytanie staje nad
// edytorem, da się na nie odpowiedzieć myszą i klawiaturą, a notatka zostaje w edytorze do końca zapisu.
test('notatka z Karty: pytanie jest nad edytorem, Escape niczego nie zapisuje, a po przyjęciu notatka trafia do wizyty', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }), { shell: true });
  await page.bringToFront();
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await start.getByRole('tab', { name: 'Notatki', exact: true }).click();
  await start.getByRole('button', { name: /Dodaj notatkę/ }).first().click();
  const edytor = start.locator('.vilda-patient-note-editor-overlay');
  await edytor.locator('textarea').first().fill('Fikcyjna notatka.');
  const dodaj = edytor.getByRole('button', { name: 'Dodaj notatkę', exact: true });
  const notatki = () => start.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .map(note => [note.body, note.visitContext?.visitId]), id);
  await dodaj.click();
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  const przyciski = okno.getByRole('button');
  await expect(przyciski.nth(0)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(przyciski.nth(1)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(okno).toHaveCount(0);
  await expect(dodaj).toBeEnabled();
  await expect(edytor.locator('textarea').first()).toHaveValue('Fikcyjna notatka.');
  expect([await wizyta(start, id, visitId), await notatki()]).toEqual([undefined, []]);

  await dodaj.click();
  await wybierz(okno, 'Przyjmij dane z bazy');
  await expect(edytor).toHaveCount(0, { timeout: 60_000 });
  const nowy = [150, 155, 43, '2025-12-20'];
  const oczekiwane = { wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  expect(await notatki()).toEqual([['Fikcyjna notatka.', visitId]]);
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

const zlecenie = (karta, patientId, title) => karta.evaluate(item => window.VildaVault.savePatientNoteOnce({ id: crypto.randomUUID(), ...item,
  body: 'Fikcyjne.', category: 'wynik-badania', dueDateISO: '2026-11-18', reminderContext: { version: 1, kind: 'reminder' } }), { patientId, title });
const ODMOWA_WPISU = 'Wpisu nie zapisano, bo ' + POWOD + 'Zapisz najpierw wizytę w jej formularzu, a potem dodaj wpis jeszcze raz.';

// Okno przypomnień należy do powłoki i zasłania cały panel z wizytą. Pytania pod nim nie widać, więc zapis podaje powód.
test('wynik przypomnienia: zapis nie czeka na niewidoczne pytanie, a opis zostaje w oknie', async ({ page, context }) => {
  const tytul = 'Fikcyjne zlecenie wyniku', row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, async (karta, patientId) => {
    await popraw(row, { dateISO: '2025-12-20' })(karta, patientId);
    await zlecenie(karta, patientId, tytul);
  }, { shell: true });
  await page.bringToFront();
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await start.getByRole('tab', { name: 'Przypomnienia', exact: true }).click();
  await start.locator('#vhomePatientRemindersSlot').getByRole('button', { name: new RegExp(tytul) }).click();
  await page.getByRole('button', { name: 'Dodaj wynik do kartoteki', exact: true }).click();
  const wynik = page.getByRole('dialog', { name: 'Dodaj wynik do kartoteki', exact: true });
  await wynik.getByLabel('Opis otrzymanego wyniku', { exact: true }).fill('Fikcyjny wynik.');
  await wynik.getByRole('button', { name: 'Zapisz wynik', exact: true }).click();
  await expect(wynik.getByRole('alert')).toHaveText(ODMOWA_WPISU, { timeout: 60_000 });
  await expect(wynik.getByLabel('Opis otrzymanego wyniku', { exact: true })).toHaveValue('Fikcyjny wynik.');
  await expect(okno).toHaveCount(0);
  expect(await wizyta(start, id, visitId)).toBeUndefined();
});

// Karta otwarta lupą w nagłówku należy do powłoki i zasłania cały panel z wizytą, tak jak okno przypomnień.
test('notatka i opis wyniku z Karty otwartej lupą: zapis podaje powód, treść zostaje, a po decyzji w wizycie notatka się zapisuje', async ({ page, context }) => {
  const tytul = 'Fikcyjne zlecenie wyniku', row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, async (karta, patientId) => {
    await popraw(row, { dateISO: '2025-12-20' })(karta, patientId);
    await zlecenie(karta, patientId, tytul);
  }, { shell: true });
  await page.bringToFront();
  const szukaj = page.locator('dialog.vb22-modal'), kartaPowloki = page.locator('.vilda-auth-patient-card');
  const otworzKarte = async () => {
    await page.locator('#vildaHeaderSearchBtn').click();
    await szukaj.getByRole('searchbox', { name: 'Szukaj we wszystkich pacjentach i sprawach', exact: true }).fill(tytul);
    await szukaj.locator('.vgs-row').filter({ hasText: tytul }).first().click();
    await szukaj.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true }).click();
    await expect(kartaPowloki).toBeVisible();
  };
  const edytor = page.locator('.vilda-patient-note-editor-overlay'), dodaj = edytor.getByRole('button', { name: 'Dodaj notatkę', exact: true });
  const nowaNotatka = async () => {
    await kartaPowloki.locator('.vilda-patient-tab[data-tab="notes"]').click();
    await kartaPowloki.getByRole('button', { name: '+ Dodaj notatkę', exact: true }).click();
    await edytor.locator('textarea').first().fill('Fikcyjna notatka z Karty.');
    await dodaj.click();
  };
  const notatki = () => start.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .filter(note => note.body.includes('Fikcyjna notatka')).map(note => [note.body, note.visitContext?.visitId]), id);

  await otworzKarte();
  await nowaNotatka();
  await expect(edytor.getByText(ODMOWA_WPISU, { exact: false })).toBeVisible({ timeout: 60_000 });
  await expect(dodaj).toBeEnabled();
  await expect(edytor.locator('textarea').first()).toHaveValue('Fikcyjna notatka z Karty.');
  await expect(okno).toHaveCount(0);
  page.on('dialog', dialog => dialog.accept());
  await edytor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(edytor).toHaveCount(0);

  await kartaPowloki.locator('.vilda-patient-tab[data-tab="lab"]').click();
  await kartaPowloki.getByRole('button', { name: 'Opisz wynik', exact: true }).click();
  const opis = page.getByRole('dialog', { name: 'Opisz wynik', exact: true }), pole = opis.getByLabel('Opis otrzymanego wyniku', { exact: true });
  await pole.fill('Fikcyjny opis.');
  await opis.getByRole('button', { name: 'Zapisz opis', exact: true }).click();
  await expect(opis.getByRole('alert')).toHaveText(ODMOWA_WPISU, { timeout: 60_000 });
  await expect(pole).toHaveValue('Fikcyjny opis.');
  await expect(okno).toHaveCount(0);
  await opis.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect([await wizyta(start, id, visitId), await notatki()]).toEqual([undefined, []]);

  await kartaPowloki.getByRole('button', { name: /Wróć do Szukaj/ }).click();
  await szukaj.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(szukaj).toHaveCount(0);
  await zapisz(page);
  await wybierz(okno, 'Przyjmij dane z bazy');
  const nowy = [150, 155, 43, '2025-12-20'];
  const oczekiwane = { wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await otworzKarte();
  await nowaNotatka();
  await expect(edytor).toHaveCount(0, { timeout: 60_000 });
  expect(await notatki()).toEqual([['Fikcyjna notatka z Karty.', visitId]]);
  expect(historie(await wizyta(start, id, visitId))).toEqual(oczekiwane);
});

// Okno niezapisanych zmian czeka na zapis najwyżej 8 s. Pytanie staje nad nim, a czas lekarza nie liczy się do tego limitu.
const DLUZEJ_NIZ_LIMIT = 9_000;
async function innyPacjent(page, start, id) {
  const drugi = await start.evaluate(async patientId => (await window.VildaVault.listPatients()).find(item => item.patientId !== patientId).patientId, id);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await start.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  await start.locator(`.vilda-patient-database .pt-row[data-patient-id="${drugi}"] .pt-row-open`).click();
  return drugi;
}

test('„Zapisz, zakończ wizytę i przejdź”: pytanie jest nad oknem zmiany pacjenta, a po odpowiedzi otwiera się wybrany pacjent', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }), { shell: true });
  await page.bringToFront();
  const drugi = await innyPacjent(page, start, id);
  const przejscie = start.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
  const zapiszIPrzejdz = przejscie.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true });
  const wybrany = () => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  await zapiszIPrzejdz.click();
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await page.waitForTimeout(DLUZEJ_NIZ_LIMIT);
  await expect(przejscie.getByRole('alert')).toBeHidden();
  await wybierz(okno, 'Anuluj zapis');
  await expect(przejscie.getByRole('alert')).toHaveText('Zapis anulowany — nic nie zmieniono.');
  await expect(zapiszIPrzejdz).toBeEnabled();
  await expect(zapiszIPrzejdz).toBeFocused();
  expect([await wizyta(start, id, visitId), await wybrany()]).toEqual([undefined, id]);

  await zapiszIPrzejdz.click();
  await expect(okno).toBeVisible({ timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  await expect.poll(wybrany, { timeout: 60_000 }).toBe(drugi);
  await expect(przejscie).toHaveCount(0);
  await expect(start.locator('#vhomeGabinetHeader').getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 60_000 });
  const nowy = [150, 155, 43, '2025-12-20'];
  expect(historie(await wizyta(start, id, visitId))).toEqual({ wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] });
  expect(await start.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId)).map(item => item.payload.user.height), drugi)).toEqual([150]);
});

test('„Zapisz i zamknij”: pytanie jest nad oknem zamykania karty, a po odpowiedzi karta się zamyka', async ({ page, context }) => {
  const row = { ...POMIAR, uid: UID, dateISO: '2025-12-17' };
  const { start, id, visitId, okno } = await otworz(page, context, row, popraw(row, { dateISO: '2025-12-20' }), { shell: true });
  await page.bringToFront();
  await start.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zamknij kartę pacjenta', exact: true }).click();
  const zamykanie = start.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?', exact: true });
  await zamykanie.getByRole('button', { name: 'Zapisz i zamknij', exact: true }).click();
  await expect(okno.locator('li')).toHaveCount(1, { timeout: 60_000 });
  await page.waitForTimeout(DLUZEJ_NIZ_LIMIT);
  await expect(zamykanie.getByRole('alert')).toBeHidden();
  await wybierz(okno, 'Przyjmij dane z bazy');
  await expect(zamykanie).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 60_000 }).toBeNull();
  const nowy = [150, 155, 43, '2025-12-20'];
  expect(historie(await wizyta(start, id, visitId))).toEqual({ wzrastanie: [nowy, Object.values(OSTATNI)], spozycie: [nowy] });
});

// Jak lekarz: „Edytuj wizytę” w drugim oknie, puste pola wzrostu i masy, zapis. Taka wizyta nie ma już pomiaru.
test('wzrost i masa usunięte z ostatniej wizyty w drugim oknie: zapis nie tworzy pustego pomiaru i następny zapis działa', async ({ page, context }) => {
  const praca = await otworz(page, context, POMIAR, async (karta, id) => {
    await openPatientOverview(karta, id);
    await openVisitAnalysis(karta, 'restore');
    await expect(karta.locator('#height')).toHaveValue('158');
    for (const pole of ['#height', '#weight']) { await karta.locator(pole).fill(''); await karta.locator(pole).blur(); }
    await karta.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    await zapisz(karta);
    await expect.poll(() => karta.evaluate(async patientId => {
      const { user } = (await window.VildaVault.getLatestSnapshot(patientId)).payload;
      return [user.height ?? null, user.weight ?? null];
    }, id), { timeout: 60_000 }).toEqual([null, null]);
  });
  const { start, id, visitId, okno } = praca;
  await zapisz(page);
  const oczekiwane = [[150, 155, 43, null], Object.values(OSTATNI)];
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
  const wiersze = (await wizyta(start, id, visitId)).advanced.data.measurements;
  expect(wiersze.filter(row => row.height == null && row.weight == null)).toEqual([]);
  expect((await nastepnyZapis(page, praca)).wzrastanie).toEqual(oczekiwane);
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

// Dawny pomiar bez identyfikatora dostał je w obu oknach, w każdym inne. Po połączeniu bez pytania pomiar i jego kopia
// w „Spożyciu” mają jeden identyfikator, więc następna poprawka wzrostu obejmuje obie historie.
test('dawny pomiar z dniem dopisanym tam i masą poprawioną tutaj: następna poprawka obejmuje też „Spożycie”', async ({ page, context }) => {
  const praca = await otworz(page, context, POMIAR, popraw(POMIAR, { dateISO: '2025-12-17' }));
  const { start, id, visitId, okno } = praca;
  const zmien = async (pole, wartosc) => {
    const dialog = await oknoPomiarow(start);
    await (await wiersz(dialog, 12, 6)).pole(pole).fill(wartosc);
    await zastosuj(start, dialog);
  };
  const identyfikatory = payload => [payload.advanced.data.measurements, payload.intake.history]
    .map(rows => rows.filter(row => (row.ageMonths ?? Math.round(row.ageYears * 12)) === 150).map(row => row.uid));
  await zmien(3, '44');
  await zapisz(page);
  const razem = [150, 155, 44, '2025-12-17'];
  expect(await zapisana(start, id, visitId, 0)).toEqual({ wzrastanie: [razem, Object.values(OSTATNI)], spozycie: [razem] });
  await expect(okno).toHaveCount(0);
  const [wzrastanie, spozycie] = identyfikatory(await wizyta(start, id, visitId));
  expect(wzrastanie).toEqual([expect.stringMatching(/^m-/)]);
  expect(spozycie).toEqual(wzrastanie);
  await zmien(2, '157');
  await zapisz(page);
  await zapisana(start, id, visitId, 1);
  await expect(okno).toHaveCount(0);
  const po = await wizyta(start, id, visitId), wymiary = rows => rows.filter(row => (row.ageMonths ?? Math.round(row.ageYears * 12)) === 150)
    .map(row => [row.height, row.weight, row.dateISO]);
  expect([po.advanced.data.measurements, po.intake.history].map(wymiary)).toEqual([[[157, 44, '2025-12-17']], [[157, 44, '2025-12-17']]]);
  expect(identyfikatory(po)).toEqual([wzrastanie, wzrastanie]);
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
