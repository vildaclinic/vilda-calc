import { expect, test } from '../support/test-czas.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { createFictionalAccount, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { patientRecord } from '../support/visit-identity-fixture.mjs';
import { otworzPomiaryWzrostu, przyciskPunktuGh, wczytajHistorieGh, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';
import { BLOCK, DIALOG, fieldValues, fill, ghTab, invalidFields, openEdit, openRetro } from '../support/gh-punkty-karta-r3.mjs';

// P-GH-PUNKT-Z-WIERSZA (D8) po etapie 5a (P-GH-DO-KARTY-5A: decyzje E5 7–8, odbiór 5A 5, 6 i 11). Karta „Zaawansowane
// obliczenia wzrostowe” na prawdziwym Start: przy wierszu ręcznym „Dodaj punkt GH w Karcie pacjenta” — u pacjenta, który
// ma już punkty, w otwartej wizycie (inaczej nieaktywny z dymkiem) — otwiera w Karcie pacjenta okno „Dodaj punkt wsteczny”
// z pomiarem wiersza; punkt zapisuje Karta (jej reguły, zapis z wizytą). Panel D8 „Zapisz jako punkt leczenia GH” się nie
// otwiera (kod zostaje do 5b), natywny przycisk karty jest nieaktywny. Dalej: odmowa bez dawki, „Zamknij”, błąd pamięci,
// okno blokady mostka, F5, DocPro w powłoce (tylko do odczytu), Szybka ścieżka (bez wizyty — bez punktu ze Startu), testy
// cofnięcia wydania (poprzednie wydanie Startu z panelem D8) i zgodność VildaGhProgramyDane z prawdziwą kartą leczenia
// i monitorem (tryb edycji DocPro). Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#GhPunktZWiersza!26';
const P1 = { id: 'gh-e2e-zw-1', type: 'start', ageYears: 8, ageMonths: 0, weight: 25, height: 122, boneAge: null,
  dose: 0.028, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7 };
const P2 = { id: 'gh-e2e-zw-2', type: 'continue', ageYears: 8, ageMonths: 6, weight: 27, height: 125.5, boneAge: null,
  dose: 0.8 / 27, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: 210, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.8 };
// 5a (E5 7): etykieta wiersza punktu GH bez „· poprawki w DocPro”.
const ETYKIETA = { start: 'Punkt leczenia GH · Włączenie leczenia', continue: 'Punkt leczenia GH · Kontynuacja leczenia' };
const BEZ_DAWKI = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';
// Komunikat panelu D8 — tylko w testach cofnięcia wydania (poprzednie wydanie Startu).
const ZAPISANO = '✓ Zapisano punkt leczenia GH: Kontynuacja leczenia, 9 l. 0 mies. Poprawki: DocPro → Monitorowanie leczenia GH.';
// 5a (E5 7–8, 5A 11): przyciski i dymki Startu, natywny przycisk karty i komunikat Karty po zapisie punktu.
const DODAJ = 'Dodaj punkt GH w Karcie pacjenta';
const ZOBACZ = 'Zobacz w Karcie pacjenta';
const TYLKO_KARTA = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
const BEZ_WIZYTY = 'Punkt leczenia dodasz w otwartej wizycie. Rozpocznij albo edytuj wizytę.';
const NIEKOMPLETNY = 'Uzupełnij wiek, wzrost i masę w tym wierszu.';
const zajety = (wiek) => `W wieku ${wiek} pacjent ma już punkt leczenia GH.`;
const podpowiedz = (pomiar) => `Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (${pomiar}).`;
const zapisanoKarta = (wiek) => `Zapisano punkt „Kontynuacja leczenia” (${wiek}, 0,9 mg/d). Wskaźniki przeliczone.`;

async function zaloguj(page, sciezka = '/index.html') {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      window.localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto(sciezka, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
}

async function startGotowy(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked') && Boolean(window.VildaProAccess)
    && Boolean(window.VildaGhPunktZWiersza));
  // Karta wymaga trybu profesjonalnego (jak w gh-wiersze-start-blokada.spec.mjs), bez usługi zewnętrznej.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const t = document.getElementById('resultsModeToggle');
    if (t && !t.checked) { t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}

// Pacjentka z dwoma punktami GH i wierszem ręcznym 9 l. 0 mies. w karcie zaawansowanej.
async function pacjentka(page, punkty = [P1, P2]) {
  await page.fill('#lastName', 'Fikcyjna');
  await page.fill('#firstName', 'Zofia');
  await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('age', '9'); set('ageMonths', '6'); set('sex', 'F'); set('height', '131.2'); set('weight', '30.4');
    if (typeof window.update === 'function') window.update();
  });
  await page.waitForSelector('#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]', { state: 'attached' });
  await page.evaluate(() => {
    const t = document.getElementById('toggleAdvancedGrowth');
    const f = document.getElementById('advancedGrowthForm');
    if (!(f && getComputedStyle(f).display !== 'none')) t.click();
  });
  await expect(page.locator('#advancedGrowthForm')).toBeVisible({ timeout: 10000 });
  await page.waitForSelector('#advMeasurements .measure-row', { state: 'attached', timeout: 10000 });
  await page.evaluate(() => {
    const w = document.querySelector('#advMeasurements .measure-row');
    const set = (sel, v) => { const e = w.querySelector(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('.adv-age-years', '9'); set('.adv-age-months', '0'); set('.adv-height', '128.6'); set('.adv-weight', '29.1');
    window.calculateGrowthAdvanced();
  });
  await page.evaluate((pts) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', pts, { force: true });
    window.ghTherapyPoints = pts;
  }, punkty);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(punkty.length);
}

// Dane zapisanej wizyty są takie same jak w przypadku ręcznego formularza. pomiary — wiersze karty zaawansowanej zapisanej
// wizyty (domyślnie jeden wiersz ręczny 9 l. 0 mies., 128,6 cm, 29,1 kg).
async function pomiaryWGabinecie(page, punkty = [P1, P2], pomiary = [{ ageMonths: 108, height: 128.6, weight: 29.1 }]) {
  const name = 'Fikcyjna Zofia';
  const measuredAtISO = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  await wczytajWizyteWzrostowa(page, {
    name,
    user: { lastName: 'Fikcyjna', firstName: 'Zofia', age: 9, ageMonths: 6, sex: 'F', height: 131.2, weight: 30.4, measuredAtISO },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 114, currentHeight: 131.2,
      currentWeight: 30.4, measurements: pomiary } },
    ghTherapyPoints: punkty,
  });
  await page.waitForFunction(n => document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length === n, punkty.length);
  return otworzPomiaryWzrostu(page);
}

// Zmiana wiersza źródłowego w tle symuluje aktualizację z innego modułu (5a: okno pomiarów Startu się wtedy zamyka,
// bo jego szkic jest nieaktualny).
async function zmienPomiarZrodlowy(page, pole, wartosc) {
  await reczny(page).locator(pole).evaluate((input, value) => {
    input.value = value;
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
  }, wartosc);
}

const reczny = (page) => page.locator('#advMeasurements .measure-row:not([data-gh-id])').first();
const modul = (page) => page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null));
// Wiersze karty z danymi (pusty wiersz do wpisania pomiaru pomijamy), posortowane.
const wiersze = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
  .filter((r) => r.getAttribute('data-gh-id') || ['.adv-age-years', '.adv-height', '.adv-weight'].some((s) => r.querySelector(s).value !== ''))
  .map((r) => `${r.getAttribute('data-gh-id') ? 'GH' : 'ręczny'} ${r.querySelector('.adv-age-years').value}/${r.querySelector('.adv-age-months').value}`).sort());
const lustra = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#intakeMeasurements .measure-row-intake'))
  .filter((r) => r.getAttribute('data-locked') !== 'true' && r.querySelector('.intake-ageY') && r.querySelector('.intake-ageY').value !== '')
  .map((r) => `${r.getAttribute('data-gh-id') ? 'GH' : 'ręczny'} ${r.querySelector('.intake-ageY').value}/${r.querySelector('.intake-ageM').value}`).sort());
const stanWizyty = (page, id) => page.evaluate((pid) => window.VildaHomeEncounter.state(pid), id);
// Kopie wierszy karty w historii pomiarów w miesiącu wieku m (reguła 12 A Karty czyta je wszystkie — daneStartu): masa
// z tabeli spożycia i jej kopii w pamięci, bez tabeli i danych Free.
const kopieWMiesiacu = (page, m) => page.evaluate((miesiac) => {
  const liczba = (x) => (x == null || String(x).trim() === '' ? null : Number(String(x).replace(',', '.')));
  const wiek = (r) => (liczba(r.ageMonths) != null ? Math.round(liczba(r.ageMonths)) : Math.round(liczba(r.ageYears) * 12));
  const dom = (sel, lata, mies, masa) => Array.from(document.querySelectorAll(sel)).filter((r) => {
    const l = liczba(r.querySelector(lata)?.value), ms = liczba(r.querySelector(mies)?.value);
    return (l != null || ms != null) && Math.round((l || 0) * 12 + (ms || 0)) === miesiac;
  }).map((r) => r.querySelector(masa).value);
  const tablica = (t) => (Array.isArray(t) ? t : []).filter((r) => r && wiek(r) === miesiac).map((r) => liczba(r.weight));
  return { dom: dom('#intakeMeasurements .measure-row-intake', '.intake-ageY', '.intake-ageM', '.intake-wt'),
    podstawowe: Boolean(document.querySelector('#basicGrowthMeasurements')),
    intake: tablica(window.intakeHistory), gb: Object.hasOwn(window, 'basicGrowthData') };
}, m);

// 5a (E5 8): dymek przycisku Startu — tekst elementu wskazanego przez aria-describedby (podpowiedź albo powód).
const dymek = (przycisk) => przycisk.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent ?? null);
async function aktywnyZPodpowiedzia(przycisk, tekst) {
  await expect(przycisk).not.toHaveAttribute('aria-disabled', 'true');
  await expect(przycisk).toBeEnabled();
  await expect.poll(() => dymek(przycisk)).toBe(tekst);
}
async function nieaktywnyZDymkiem(przycisk, tekst) {
  await expect(przycisk).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => dymek(przycisk)).toBe(tekst);
}
// Nieaktywny (aria-disabled) przycisk Startu uruchamiany z klawiatury, jak przez lekarza: pokazuje tylko dymek.
async function kliknijNieaktywny(page, przycisk) {
  await przycisk.focus();
  await page.keyboard.press('Enter');
}
// 5a: po oknie punktu Gabinet jest na Karcie pacjenta — pomiary wzrostu otwiera się z „Analizy” wizyty, jak lekarz.
async function wrocDoPomiarow(page) {
  const analiza = page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  if ((await analiza.getAttribute('aria-selected')) !== 'true') {
    await analiza.click();
    await expect(analiza).toHaveAttribute('aria-selected', 'true');
  }
  await page.locator('[data-growth-open="data"]').scrollIntoViewIfNeeded();
  return otworzPomiaryWzrostu(page);
}
// 5a (E5 8): okno „Dodaj punkt wsteczny” Karty pacjenta otwarte przyciskiem przy wierszu ręcznym (Karta wczytuje się
// po zamknięciu okna pomiarów — czekanie jak w gh-docpro-tylko-odczyt.spec.mjs).
async function oknoPunktuZWiersza(page) {
  const okno = page.locator(DIALOG);
  await expect(okno).toBeVisible({ timeout: 30_000 });
  await expect(okno).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  return okno;
}
// „Zamknij” okna z wpisanymi danymi pyta o odrzucenie zmian (potwierdzenie przeglądarki) — lekarz potwierdza.
async function zamknijOknoPunktu(page, okno) {
  const pytania = [];
  page.once('dialog', async (pytanie) => {
    pytania.push(pytanie.message());
    await pytanie.accept();
  });
  await okno.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
  await expect(okno).toBeHidden();
  expect(pytania).toEqual(['Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?']);
}
const rodzaje = (okno) => okno.locator('[data-gh-field="typ"] option').evaluateAll((o) => o.map((x) => [x.textContent, x.disabled, x.selected]));
const statusKarty = (page) => page.locator(`${BLOCK} .vpt-ghp-status`);
const punktyKarty = (page) => page.locator(`${BLOCK} tbody tr[data-gh-point-id]`).evaluateAll((r) => r.map((x) => x.dataset.ghPointId));

// 5a: Karta zapisuje wizytę z punktem sama („Zapisze się z wizytą…”, rewizja +1); F5 i ponowne otwarcie wizyty zachowują
// punkt. Poprawka D (decyzja właściciela 5A13 4, plansza 5A10; jak panel D8): po udanym zapisie punktu otwartego przyciskiem
// przy wierszu wiersz ręczny 9 l. 0 mies. znika razem z kopią w tabeli spożycia, a w jego miejscu jest wiersz punktu GH
// z „Zobacz w Karcie pacjenta” — w zapisie wizyty pomiar jest raz (bliźniak punktu w historii spożycia, bez wiersza karty).
async function sprawdzZapisWizyty(page, patientId, przed, lista) {
  await expect.poll(() => stanWizyty(page, patientId))
    .toMatchObject({ mode: 'edit', visitId: przed.visitId, revision: przed.revision + 1, busy: false });
  const zapisy = (await patientRecord(page, patientId)).snapshots.filter(s => s.payload.visit?.visitId === przed.visitId);
  expect(zapisy).toHaveLength(1);
  const zapis = zapisy[0];
  expect(zapis.payload.ghTherapyPoints).toEqual(lista);
  const odpowiadaPomiarowi = row => row.ageMonths === 108 && row.height === 128.6 && row.weight === 29.1;
  expect(zapis.payload.advanced.data.measurements.filter(odpowiadaPomiarowi)).toHaveLength(0);
  expect(zapis.payload.intake.history.filter(odpowiadaPomiarowi)).toHaveLength(1);
  return zapis;
}
async function sprawdzTrwaloscPunktu(page, patientId, przed, lista) {
  const stan = () => stanWizyty(page, patientId);
  const zapis = await sprawdzZapisWizyty(page, patientId, przed, lista);

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore', przed.visitId);
  expect(await stan()).toMatchObject({
    mode: 'edit', visitId: przed.visitId, snapshotId: przed.snapshotId, revision: przed.revision + 1,
  });
  const zapisPoF5 = (await patientRecord(page, patientId)).snapshots.filter(s => s.payload.visit?.visitId === przed.visitId);
  expect(zapisPoF5).toHaveLength(1);
  expect(zapisPoF5[0].payload).toEqual(zapis.payload);
  await sprawdzWierszPunktu(page, lista);
}

// Poprawka D na Starcie (5A13 4): w 9 l. 0 mies. jest tylko wiersz punktu GH (karta i tabela spożycia), bez wiersza ręcznego;
// w oknie pomiarów ten wiersz ma znaczek „Punkt leczenia GH · Kontynuacja leczenia”, „Zobacz w Karcie pacjenta” i nieaktywne „×”,
// a „Dodaj punkt GH w Karcie pacjenta” nie ma przy żadnym wierszu.
async function sprawdzWierszPunktu(page, lista) {
  const historia = ['GH 8/0', 'GH 8/6', 'GH 9/0'];
  await expect.poll(() => modul(page)).toEqual(lista);
  await expect.poll(() => wiersze(page)).toEqual(historia);
  await expect.poll(() => lustra(page)).toEqual(historia);
  const id = lista[2].id;
  await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${id}"]`)).toHaveCount(1);
  await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);
  await expect(page.locator(`#intakeMeasurements [data-gh-id="${id}"]`)).toHaveCount(1);
  expect(await reczneWMiesiacu(page, 108)).toEqual([]);
  const dialog = await wrocDoPomiarow(page);
  await expect(dialog.getByRole('button', { name: DODAJ, exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: ZOBACZ, exact: true })).toHaveCount(3);
  await expect(dialog.locator('.vhome-growth-gh-badge')).toHaveText([ETYKIETA.continue, ETYKIETA.continue, ETYKIETA.start]);
  const wpisy = dialog.locator('tbody.vhome-growth-entry');
  const w90 = await wpisy.evaluateAll((lista) => lista.map((b, i) => [b.querySelector('[data-growth-history-field="0"]')?.value,
    b.querySelector('[data-growth-history-field="1"]')?.value, i]).filter(([l, m]) => l === '9' && m === '0').map(([, , i]) => i));
  expect(w90, 'jeden wiersz 9 l. 0 mies. w oknie pomiarów').toHaveLength(1);
  const wpis = wpisy.nth(w90[0]);
  await expect(wpis.locator('.vhome-growth-gh-badge')).toHaveText(ETYKIETA.continue);
  await expect(wpis.getByRole('button', { name: ZOBACZ, exact: true })).toBeEnabled();
  await expect(wpis.getByRole('button', { name: 'Usuń pomiar', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('punkt GH z potwierdzonego pomiaru przechowuje dzień i UID źródła, Karta liczy wg dni', async ({ page }) => {
  test.setTimeout(120_000);
  await zaloguj(page);
  await startGotowy(page);
  const reczny = { ageMonths: 108, height: 128.6, weight: 29.1, dateISO: '2025-12-18', uid: 'm-test-gh-date' };
  const dialog = await pomiaryWGabinecie(page, [P1, { ...P2, dateISO: '2025-06-16' }], [reczny]);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(page);
  await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
  const lista = await modul(page);
  expect(lista[2]).toMatchObject({ dateISO: reczny.dateISO, measurementUid: reczny.uid, height: reczny.height });
  const wynik = await page.evaluate((punkty) => {
    const W = window.VildaGhWskazniki;
    return W.ostatni(W.policz({ punkty }));
  }, lista);
  expect(wynik.tempoOpisPary).toBe('16.06.2025 – 18.12.2025 · 185 dni');
  expect(wynik.tempo).toBeCloseTo((reczny.height - P2.height) * 365.25 / 185, 8);
});

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`wiersz ręczny → punkt leczenia GH w Karcie pacjenta: przycisk z dymkiem, okno „Dodaj punkt wsteczny”, odmowa bez dawki, zapis — ${opis}`, async ({ page }) => {
    test.setTimeout(opis === 'desktop' ? 360_000 : 180_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await pomiaryWGabinecie(page);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const przed = await stanWizyty(page, patientId);
    expect(przed.mode).toBe('edit');
    const dodajPunkt = dialog.getByRole('button', { name: DODAJ, exact: true });
    const natywny = reczny(page).locator('.gh-z-wiersza-btn');

    // 5a (E5 7–8): przy wierszu ręcznym „Dodaj punkt GH w Karcie pacjenta” z dymkiem (pomiar wiersza); przy wierszach GH
    // znaczek z etykietą i „Zobacz w Karcie pacjenta” zamiast „Zobacz w DocPro”.
    await expect(dodajPunkt).toHaveCount(1);
    await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 29,1 kg'));
    await expect(dialog.getByRole('button', { name: ZOBACZ, exact: true })).toHaveCount(2);
    await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(0);
    await expect(dialog.locator('.vhome-growth-gh-badge')).toHaveText([ETYKIETA.continue, ETYKIETA.start]);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P1.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.start);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P2.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);
    // 5a (5A 11): natywny przycisk karty nieaktywny (panelu D8 nie otwiera), stan wiersza w data-gh-stan.
    await expect(natywny).toBeDisabled();
    await expect(natywny).toHaveAttribute('title', TYLKO_KARTA);
    await expect(natywny).toHaveAttribute('data-gh-stan', 'gotowy');
    expect(await lustra(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);

    // Okno Karty: pomiar z wiersza, rodzaje (Włączenie niedostępne), program i preparat z ostatniego punktu, dawka pusta.
    await dodajPunkt.click();
    await expect(dialog).toBeHidden();
    const okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toEqual({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1', wiekKostny: '',
      typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    expect(await rodzaje(okno)).toEqual([['Włączenie leczenia', true, false], ['Kontynuacja leczenia', false, true],
      ['Zakończenie leczenia', false, false]]);
    // Telefon: krótka etykieta dawki Karty (TEKSTY.dawkaKrotko).
    await expect(okno).toContainText(rozmiar.width <= 390 ? 'Dawka mg/d' : 'Dawka podawana (mg/dobę)');
    await expect(okno).toContainText('Fikcyjna Zofia · uzupełnienie dokumentacji');
    await expect(okno.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Rodzaj sprawdzany według wieku punktu.');
    await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);

    // Bez dawki: odmowa reguł Karty, nic się nie zapisuje.
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno.locator('.vpt-ghp-alert')).toHaveText(BEZ_DAWKI);
    expect(await invalidFields(okno)).toEqual(['podawana']);
    expect(await modul(page)).toEqual([P1, P2]);
    expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);

    // Dawka 0,9 mg/d: podpowiedź przeliczenia na kilogram, zapis.
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await expect(okno.locator('.vpt-ghp-hint')).toHaveText('Dla 29,1 kg to 0,031 mg/kg/d. Rodzaj sprawdzany według wieku punktu.');
    if (rozmiar.width <= 390) {
      const uklad = await okno.evaluate((n) => {
        const r = n.getBoundingClientRect(), stopka = n.querySelector('.vpt-ghp-dfoot').getBoundingClientRect();
        return { lewo: r.left, prawo: r.right, stopka: stopka.bottom, okno: window.innerWidth, wysokosc: window.innerHeight,
          przewijanie: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(uklad.lewo).toBeGreaterThanOrEqual(0);
      expect(uklad.prawo).toBeLessThanOrEqual(uklad.okno);
      expect(uklad.stopka).toBeLessThanOrEqual(uklad.wysokosc);
      expect(uklad.przewijanie).toBeLessThanOrEqual(0);
    }
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();

    // Wynik zapisu (punkt i zapis wizyty z nim) — czekanie jak dotąd na wynik zapisu z wiersza (30 s).
    await expect(okno).toHaveCount(0);
    await expect(statusKarty(page)).toHaveText(zapisanoKarta('9 l. 0 mies.'), { timeout: 30_000 });
    const lista = await modul(page);
    expect(lista.slice(0, 2)).toEqual([P1, P2]);
    expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 29.1, height: 128.6, boneAge: null,
      dose: 0.9 / 29.1, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs: 0.9 });
    // Karta pacjenta zostaje na „Punktach leczenia”, nowy punkt na górze listy.
    await expect(ghTab(page, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => punktyKarty(page)).toEqual([String(lista[2].id), P2.id, P1.id]);
    // Start — poprawka D (5A13 4, zob. sprawdzWierszPunktu): wiersz ręczny 9 l. 0 mies. zniknął razem z kopią w tabeli
    // spożycia, w jego miejscu wiersz punktu GH z „Zobacz w Karcie pacjenta”; zapis wizyty ma pomiar raz; po F5 to samo.
    await sprawdzWierszPunktu(page, lista);
    if (opis === 'desktop') await sprawdzTrwaloscPunktu(page, patientId, przed, lista);
    else await sprawdzZapisWizyty(page, patientId, przed, lista);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });
}

// Poprawka D — przypadki brzegowe (decyzje właściciela 5A13 5–8 i 11, 2026-12-14; plansza 5A10). Wiersz ręczny znika tylko
// po udanym zapisie punktu otwartego jego przyciskiem „Dodaj punkt GH w Karcie pacjenta” i tylko wtedy, gdy punkt ma jego
// pomiar (mostek schowałby punkt za tym wierszem). Inaczej zostaje (dzisiejszy stan, pomiar nigdy zero razy).
// Zapis punktu z okna Karty z dawką 0,9 mg/d — komunikat „Zapisano punkt …” i lista z nowym punktem.
async function zapiszPunktOkna(page, okno, wiek) {
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await expect(statusKarty(page)).toHaveText(zapisanoKarta(wiek), { timeout: 30_000 });
  const lista = await modul(page);
  expect(lista).toHaveLength(3);
  return lista;
}
// Wiersze karty zaawansowanej w zapisie wizyty (ostatnia rewizja) w miesiącu m — pełne wiersze (ze strzałką i komentarzem).
async function kartaWZapisie(page, patientId, visitId, m) {
  const zapisy = (await patientRecord(page, patientId)).snapshots.filter((x) => x.payload.visit?.visitId === visitId);
  return zapisy.length === 1 ? (zapisy[0].payload.advanced?.data?.measurements || [])
    .filter((r) => Math.round(r.ageMonths ?? r.ageYears * 12) === m)
    .map((r) => ({ wzrost: r.height, masa: r.weight, strzalka: !!r.arrowEnabled, komentarz: r.arrowComment || '' })) : null;
}

test('poprawka D (5A13 7): wiek zmieniony w oknie Karty — wiersz ręczny zostaje, punkt w nowym wieku ma własny wiersz GH', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const przed = await stanWizyty(page, patientId);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(page);
  // Lekarz przestawia w oknie wiek pomiaru na 9 l. 3 mies. (wzrost i masa jak w wierszu).
  await fill(okno, { miesiace: '3' });
  const lista = await zapiszPunktOkna(page, okno, '9 l. 3 mies.');
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 3, height: 128.6, weight: 29.1, doseAbs: 0.9 });
  // Wiersz ręczny 9 l. 0 mies. zostaje (z lustrem w tabeli spożycia), punkt 9 l. 3 mies. ma własny wiersz GH.
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/3', 'ręczny 9/0']);
  await expect.poll(() => lustra(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/3', 'ręczny 9/0']);
  expect(await reczneWMiesiacu(page, 108)).toEqual([['128.6', '29.1']]);
  await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
  expect(await kartaWZapisie(page, patientId, przed.visitId, 108)).toEqual([{ wzrost: 128.6, masa: 29.1, strzalka: false, komentarz: '' }]);
});

test('poprawka D (5A13 8): dwa identyczne wiersze w tym samym wieku — znika kliknięty (drugi), pierwszy zostaje zapisem lekarza', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  let dialog = await pomiaryWGabinecie(page);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const przed = await stanWizyty(page, patientId);
  // Lekarz dopisuje w oknie pomiarów drugi taki sam wiersz 9 l. 0 mies., 128,6 cm, 29,1 kg („+ Dodaj pomiar”, „Zastosuj dane”).
  await dialog.locator('[data-growth-add]').click();
  const nowy = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, wartosc] of ['9', '0', '128.6', '29.1'].entries()) await nowy.locator(`[data-growth-history-field="${i}"]`).fill(wartosc);
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => reczneWMiesiacu(page, 108)).toEqual([['128.6', '29.1'], ['128.6', '29.1']]);
  // Znaczniki w pamięci elementów (bez atrybutów — okno pomiarów ich nie widzi): „pierwszy” i „drugi” w kolejności karty;
  // indeks wiersza w karcie = data-growth-source-index w oknie pomiarów.
  const indeksy = await page.evaluate(() => {
    const wiersze = Array.from(document.querySelectorAll('#advMeasurements .measure-row'));
    return wiersze.map((r, i) => [r, i]).filter(([r]) => !r.getAttribute('data-gh-id') && r.querySelector('.adv-age-years').value === '9')
      .map(([r, i], k) => { r.__e2eWiersz = k === 0 ? 'pierwszy' : 'drugi'; return i; });
  });
  expect(indeksy).toHaveLength(2);
  const drugiUid = await page.locator('#advMeasurements .measure-row').nth(indeksy[1]).getAttribute('data-measurement-uid');
  expect(drugiUid).toBeTruthy();
  // Klik przy DRUGIM wierszu (nie pierwszym pasującym).
  dialog = await otworzPomiaryWzrostu(page);
  await expect(dialog.getByRole('button', { name: DODAJ, exact: true })).toHaveCount(2);
  await (await przyciskPunktuGh(dialog, indeksy[1])).click();
  const okno = await oknoPunktuZWiersza(page);
  const lista = await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1 });
  // Tylko kliknięty wiersz zastępuje punkt GH. Jego identyfikator odróżnia go
  // od starszego pomiaru o identycznych wymiarach, także po odtworzeniu wizyty.
  expect(lista[2].measurementUid).toBe(drugiUid);
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
    .filter((r) => r.__e2eWiersz).map((r) => r.__e2eWiersz))).toEqual(['pierwszy']);
  await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
  async function sprawdzObaPomiary() {
    const historia = ['GH 8/0', 'GH 8/6', 'GH 9/0', 'ręczny 9/0'];
    await expect.poll(() => wiersze(page)).toEqual(historia);
    await expect.poll(() => lustra(page)).toEqual(historia);
    expect(await zapisWizyty(page, patientId, przed.visitId, 108)).toMatchObject({
      zapisy: 1, karta: [[128.6, 29.1]], spozycie: [[128.6, 29.1], [128.6, 29.1]],
    });
    const pomiary = await page.evaluate(async id => (await window.VildaVault.listPatientTimelineEvents(id))
      .filter(e => e.type === 'measurement' && e.ageMonths === 108 && e.height === 128.6 && e.weight === 29.1)
      .map(e => ({uid: e.uid, ghId: e.ghId})), patientId);
    expect(pomiary).toHaveLength(2);
    expect(pomiary.filter(p => p.uid === drugiUid)).toEqual([{uid: drugiUid, ghId: lista[2].id}]);
    expect(pomiary.filter(p => !p.ghId && p.uid !== drugiUid)).toHaveLength(1);
  }
  await sprawdzObaPomiary();
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore', przed.visitId);
  await sprawdzObaPomiary();
});

test('poprawka D (5A13 6): wiersz ze strzałką z komentarzem na wykresie zostaje po zapisie punktu', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const komentarz = 'Fikcyjny komentarz do pomiaru';
  const dialog = await pomiaryWGabinecie(page, [P1, P2],
    [{ ageMonths: 108, height: 128.6, weight: 29.1, arrowEnabled: true, arrowComment: komentarz }]);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const przed = await stanWizyty(page, patientId);
  await expect(reczny(page).locator('.adv-arrow-enable')).toBeChecked();
  await expect(reczny(page).locator('.adv-arrow-comment')).toHaveValue(komentarz);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(page);
  const lista = await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1 });
  // Wiersz ze strzałką i komentarzem zostaje (punkt nie ma pola na strzałkę) — także w zapisie wizyty.
  await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  await expect(reczny(page).locator('.adv-arrow-enable')).toBeChecked();
  await expect(reczny(page).locator('.adv-arrow-comment')).toHaveValue(komentarz);
  expect(await kartaWZapisie(page, patientId, przed.visitId, 108))
    .toEqual([{ wzrost: 128.6, masa: 29.1, strzalka: true, komentarz }]);
});

test('poprawka D (5A13 5): okno ze Startu zamknięte bez zapisu, potem punkt o tym samym pomiarze wpisany w Karcie — wiersz ręczny zostaje', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const przed = await stanWizyty(page, patientId);
  await page.evaluate(() => { document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz = 'źródło'; });
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  let okno = await oknoPunktuZWiersza(page);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await zamknijOknoPunktu(page, okno);
  expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  // „Dodaj punkt wsteczny” w Karcie (bez przycisku ze Startu), ten sam pomiar wpisany ręcznie: zapis jak dotąd, wiersz ręczny
  // zostaje tym samym elementem, a punkt jest schowany za nim (decyzja 5 — bez zmian w 5a).
  okno = await openRetro(page);
  await fill(okno, { lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1' });
  const lista = await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1 });
  await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  expect(await page.evaluate(() => document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz)).toBe('źródło');
  expect(await zapisWizyty(page, patientId, przed.visitId, 108)).toMatchObject({ zapisy: 1, karta: [[128.6, 29.1]] });
});

// Decyzja 5A13 11: „Usuń punkt” punktu, za który zniknął wiersz ręczny, usuwa pomiar razem z nim — pasek potwierdzenia Karty
// (10 A) uprzedza zdaniem o zniknięciu pomiaru z historii pomiarów; po usunięciu w 9 l. 0 mies. nie ma pomiaru.
test('poprawka D (5A13 11): „Usuń punkt” po zamianie wiersza — pasek uprzedza o zniknięciu pomiaru, pomiar znika z punktem', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const lista = await zapiszPunktOkna(page, await oknoPunktuZWiersza(page), '9 l. 0 mies.');
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
  const okno = await openEdit(page, String(lista[2].id));
  await okno.getByRole('button', { name: 'Usuń punkt', exact: true }).click();
  const pasek = okno.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
  await expect(pasek).toHaveAccessibleDescription('Usunąć punkt „Kontynuacja leczenia”, 9 l. 0 mies.? Wskaźniki zostaną przeliczone. '
    + 'Pomiar 128,6 cm, 29,1 kg z 9 l. 0 mies. zniknie też z historii pomiarów.');
  await pasek.getByRole('button', { name: 'Usuń punkt', exact: true }).click();
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => modul(page)).toEqual([P1, P2]);
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6']);
  await expect.poll(() => lustra(page)).toEqual(['GH 8/0', 'GH 8/6']);
});

// Poprawka D — poprawki po przeglądzie (decyzje właściciela 5A13 5 i 7, plansza 5A10). Decyzja 7: gdy lekarz przed zapisem
// zmieni w oknie wiek albo pomiar, wiersz zostaje — także wiek kostny (część pomiaru okna i wiersza) i zmiana w granicy
// reguły 12 A albo mostka; wiersz znika tylko, gdy pomiar zapisu jest pomiarem z otwarcia okna. Decyzja 5 i plansza 5A10
// („tylko punkt otwarty przyciskiem”): po „Zapisz i dodaj kolejny” kolejny punkt lekarz wpisuje sam, więc nie usuwa wiersza.
// Wiersz ręczny z wiekiem kostnym 8,5 l. (dane fikcyjne).
const POMIAR_BK = [{ ageMonths: 108, height: 128.6, weight: 29.1, boneAgeYears: 8.5 }];
const reczneZWiekiemKostnym = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row:not([data-gh-id])'))
  .filter((r) => r.querySelector('.adv-age-years').value === '9' && r.querySelector('.adv-age-months').value === '0')
  .map((r) => [r.querySelector('.adv-height').value, r.querySelector('.adv-weight').value, r.querySelector('.adv-bone-age').value]));
// Wiersze karty zaawansowanej zapisu wizyty w 9 l. 0 mies.: wzrost, masa, wiek kostny.
async function kartaZWiekiemKostnym(page, patientId, visitId) {
  const zapisy = (await patientRecord(page, patientId)).snapshots.filter((x) => x.payload.visit?.visitId === visitId);
  return zapisy.length === 1 ? (zapisy[0].payload.advanced?.data?.measurements || [])
    .filter((r) => Math.round(r.ageMonths ?? r.ageYears * 12) === 108).map((r) => [r.height, r.weight, r.boneAgeYears ?? null]) : null;
}

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`poprawka D po przeglądzie (5A13 7): wiek kostny wyczyszczony w oknie — wiersz ręczny zostaje razem z wiekiem kostnym 8,5 — ${opis}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(rozmiar);
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await pomiaryWGabinecie(page, [P1, P2], POMIAR_BK);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const przed = await stanWizyty(page, patientId);
    expect(await reczneZWiekiemKostnym(page)).toEqual([['128.6', '29.1', '8.5']]);
    await page.evaluate(() => { document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz = 'źródło'; });
    await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
    const okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1', wiekKostny: '8,5' });
    // Lekarz czyści w oknie wiek kostny (pomiar okna zmieniony) i zapisuje punkt.
    await fill(okno, { wiekKostny: '' });
    const lista = await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
    expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1, boneAge: null });
    // Wiersz ręczny zostaje tym samym elementem, z wiekiem kostnym 8,5 — na Starcie i w zapisie wizyty (rewizja +1).
    await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
    await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
    expect(await reczneZWiekiemKostnym(page)).toEqual([['128.6', '29.1', '8.5']]);
    expect(await page.evaluate(() => document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz)).toBe('źródło');
    expect(await kartaZWiekiemKostnym(page, patientId, przed.visitId)).toEqual([[128.6, 29.1, 8.5]]);
  });
}

// Kontrola (okno bez zmian, wiersz z wiekiem kostnym): wiersz znika, punkt przejmuje wiek kostny 8,5. Wiek kostny zmieniony
// w oknie albo wzrost zmieniony o 0,05 cm (w granicy reguły 12 A i mostka — zapis przechodzi): wiersz zostaje.
for (const [opis, zmiany, punkt, poZapisie] of [
  ['okno bez zmian (kontrola) — wiersz znika, punkt ma wiek kostny 8,5', {}, { height: 128.6, boneAge: 8.5 },
    { wiersze: ['GH 8/0', 'GH 8/6', 'GH 9/0'], reczne: [], karta: [] }],
  ['wiek kostny 8,5 → 9,0 w oknie — wiersz zostaje', { wiekKostny: '9,0' }, { height: 128.6, boneAge: 9 },
    { wiersze: ['GH 8/0', 'GH 8/6', 'ręczny 9/0'], reczne: [['128.6', '29.1', '8.5']], karta: [[128.6, 29.1, 8.5]] }],
  ['wzrost 128,6 → 128,65 w oknie — wiersz zostaje', { wzrost: '128,65' }, { height: 128.65, boneAge: 8.5 },
    { wiersze: ['GH 8/0', 'GH 8/6', 'ręczny 9/0'], reczne: [['128.6', '29.1', '8.5']], karta: [[128.6, 29.1, 8.5]] }],
]) {
  test(`poprawka D po przeglądzie (5A13 7): ${opis}`, async ({ page }) => {
    test.setTimeout(180_000);
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await pomiaryWGabinecie(page, [P1, P2], POMIAR_BK);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const przed = await stanWizyty(page, patientId);
    await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
    const okno = await oknoPunktuZWiersza(page);
    if (Object.keys(zmiany).length) await fill(okno, zmiany);
    const lista = await zapiszPunktOkna(page, okno, '9 l. 0 mies.');
    expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 29.1, ...punkt });
    await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
    await expect.poll(() => wiersze(page)).toEqual(poZapisie.wiersze);
    expect(await reczneZWiekiemKostnym(page)).toEqual(poZapisie.reczne);
    expect(await kartaZWiekiemKostnym(page, patientId, przed.visitId)).toEqual(poZapisie.karta);
  });
}

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`poprawka D po przeglądzie (5A13 5): „Zapisz i dodaj kolejny” — pierwszy punkt w innym wieku, drugi wpisany ręcznie z pomiarem wiersza — wiersz ręczny zostaje — ${opis}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(rozmiar);
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await pomiaryWGabinecie(page);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const przed = await stanWizyty(page, patientId);
    await page.evaluate(() => { document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz = 'źródło'; });
    await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
    const okno = await oknoPunktuZWiersza(page);
    // Pierwszy punkt: wiek w oknie przestawiony na 9 l. 3 mies. (decyzja 7 — wiersz zostaje), „Zapisz i dodaj kolejny”.
    await fill(okno, { miesiace: '3' });
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await okno.locator('[data-gh-point-action="save-next"]').click();
    await expect.poll(() => modul(page), { timeout: 30_000 }).toHaveLength(3);
    await expect(okno).toBeVisible();
    expect(await fieldValues(okno)).toMatchObject({ lata: '', miesiace: '', wzrost: '', masa: '', wiekKostny: '' });
    await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/3', 'ręczny 9/0']);
    // Drugi punkt lekarz wpisuje sam, z wartościami wiersza 9 l. 0 mies. — punkt wpisany ręcznie (decyzja 5): wiersz zostaje.
    await fill(okno, { lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1' });
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno).toHaveCount(0, { timeout: 30_000 });
    await expect.poll(() => modul(page), { timeout: 30_000 }).toHaveLength(4);
    expect((await modul(page))[3]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1 });
    await expect.poll(() => stanWizyty(page, patientId)).toMatchObject({ revision: przed.revision + 1, busy: false });
    await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/3', 'ręczny 9/0']);
    expect(await page.evaluate(() => document.querySelector('#advMeasurements .measure-row:not([data-gh-id])').__e2eWiersz)).toBe('źródło');
    expect(await zapisWizyty(page, patientId, przed.visitId, 108)).toMatchObject({ zapisy: 1, karta: [[128.6, 29.1]] });
  });
}

// Poprawka B (decyzje właściciela 5A13 1–2, 2026-12-14; plansza 5A9). Okno „Dodaj punkt wsteczny” otwarte ze Startu
// przyciskiem „Dodaj punkt GH w Karcie pacjenta” wybiera rodzaj według wieku pomiaru wiersza — reguła kursów, ta sama co
// w oknie „Dodaj punkt z tej wizyty”: po Zakończeniu „Włączenie leczenia” (wznowienie), w trakcie kursu „Kontynuacja
// leczenia”. Lista rodzajów i sprawdzenie przy zapisie jak dotąd. Rodzaj nie zmienia się sam po zmianie wieku w oknie ani po
// wyborze pomiaru z historii (5A13 2). Zwykły „Dodaj punkt wsteczny” (bez Startu) — bez zmian. Kurs z planszy (dane
// fikcyjne): Włączenie 7 l. 6 mies., Kontynuacja 8 l. 6 mies., Zakończenie 9 l. 6 mies.; wiersze ręczne 10 l. 0 mies.
// (141 cm, 33 kg — po Zakończeniu) i 9 l. 0 mies. (130 cm, 29 kg — w trakcie kursu).
const B_W = { ...P1, id: 'gh-e2e-zw-b-w', ageYears: 7, ageMonths: 6, weight: 22, height: 119, dose: 0.6 / 22, doseAbs: 0.6 };
const B_K = { ...P2, id: 'gh-e2e-zw-b-k', ageYears: 8, ageMonths: 6, weight: 26, height: 126, dose: 0.8 / 26, igf1: null, doseAbs: 0.8 };
const B_Z = { ...P2, id: 'gh-e2e-zw-b-z', type: 'end', ageYears: 9, ageMonths: 6, weight: 30, height: 133, dose: 0.9 / 30, igf1: null, doseAbs: 0.9 };
const B_PUNKTY = [B_W, B_K, B_Z];
const KONTYNUACJA_PO_Z = 'Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).';
const RODZAJE_PO_Z = (wybrany) => [['Włączenie leczenia', false, wybrany === 'start'], ['Kontynuacja leczenia', false, wybrany === 'continue'],
  ['Zakończenie leczenia', true, false]];
async function kursZakonczonyWGabinecie(page) {
  await wczytajHistorieGh(page, { lastName: 'Fikcyjna', firstName: 'Zofia', sex: 'F', age: 10, ageMonths: 6, height: 143.2, weight: 34.1 },
    [{ ageMonths: 108, height: 130, weight: 29 }, { ageMonths: 120, height: 141, weight: 33 }], B_PUNKTY);
  await page.waitForFunction(n => document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length === n, B_PUNKTY.length);
  return otworzPomiaryWzrostu(page);
}
// „Dodaj punkt GH w Karcie pacjenta” przy wierszu ręcznym karty o tym wzroście (napis pola, jak w karcie).
async function dodajPrzyWierszu(page, dialog, wzrost) {
  const indeks = await page.locator('#advMeasurements .measure-row').evaluateAll((rows, h) =>
    rows.findIndex(row => !row.getAttribute('data-gh-id') && row.querySelector('.adv-height').value === h), wzrost);
  expect(indeks, `wiersz ręczny ${wzrost} cm`).toBeGreaterThanOrEqual(0);
  const przycisk = await przyciskPunktuGh(dialog, indeks);
  await expect(przycisk).toHaveText(DODAJ);
  return przycisk;
}

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`poprawka B (5A13 1): wiersz 10 l. 0 mies. po Zakończeniu — okno ze Startu od razu z „Włączeniem leczenia”, zapis wznowienia bez odmowy — ${opis}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await kursZakonczonyWGabinecie(page);
    const dodaj = await dodajPrzyWierszu(page, dialog, '141');
    await aktywnyZPodpowiedzia(dodaj, podpowiedz('10 l. 0 mies., 141 cm, 33 kg'));
    await dodaj.click();
    await expect(dialog).toBeHidden();
    const okno = await oknoPunktuZWiersza(page);
    // Rodzaj według wieku pomiaru (po Zakończeniu 9 l. 6 mies.): „Włączenie leczenia”; lista rodzajów jak dotąd.
    expect(await fieldValues(okno)).toEqual({ lata: '10', miesiace: '0', wzrost: '141,0', masa: '33,0', wiekKostny: '',
      typ: 'start', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_PO_Z('start'));
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno).toHaveCount(0);
    await expect(statusKarty(page))
      .toHaveText('Zapisano punkt „Włączenie leczenia” (10 l. 0 mies., 0,9 mg/d). Wskaźniki przeliczone.', { timeout: 30_000 });
    const lista = await modul(page);
    expect(lista).toHaveLength(4);
    expect(lista.slice(0, 3)).toEqual(B_PUNKTY);
    expect(lista[3]).toMatchObject({ type: 'start', ageYears: 10, ageMonths: 0, weight: 33, height: 141, boneAge: null,
      dose: 0.9 / 33, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs: 0.9 });
    await expect(ghTab(page, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
    // Lista Karty: trzy najnowsze punkty (czwarty za „pokaż wszystkie”), nowe Włączenie na górze.
    await expect.poll(() => punktyKarty(page)).toEqual([String(lista[3].id), B_Z.id, B_K.id]);
    // Poprawka D: wiersz ręczny 10 l. 0 mies. jest teraz wierszem punktu „Włączenie leczenia”; 9 l. 0 mies. zostaje.
    await expect.poll(() => wiersze(page)).toEqual(['GH 10/0', 'GH 7/6', 'GH 8/6', 'GH 9/6', 'ręczny 9/0']);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${lista[3].id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.start);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });

  test(`poprawka B (5A13 1–2): w trakcie kursu „Kontynuacja leczenia”; zmiana wieku i pomiar z historii nie zmieniają rodzaju; zwykły „Dodaj punkt wsteczny” bez zmian — ${opis}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    let dialog = await kursZakonczonyWGabinecie(page);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));

    // Wiersz 9 l. 0 mies. (w trakcie kursu 7 l. 6 mies. – 9 l. 6 mies.): „Kontynuacja leczenia”.
    await (await dodajPrzyWierszu(page, dialog, '130')).click();
    await expect(dialog).toBeHidden();
    let okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '130,0', masa: '29,0', typ: 'continue' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_PO_Z('continue'));
    // 5A13 2: wiek poprawiony w oknie na 10 l. 3 mies. (po Zakończeniu) — rodzaj zostaje; reguła kursów sprawdza go przy
    // zapisie jak dotąd (odmowa, nic nie zapisano).
    await fill(okno, { lata: '10', miesiace: '3' });
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await expect(okno.getByLabel('Rodzaj punktu')).toHaveValue('continue');
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno.locator('.vpt-ghp-alert')).toHaveText(KONTYNUACJA_PO_Z);
    expect(await invalidFields(okno)).toEqual(['typ']);
    expect(await modul(page)).toEqual(B_PUNKTY);
    // 5A13 2: inny pomiar z „Wybierz z historii pomiarów” (10 l. 0 mies., po Zakończeniu) — rodzaj też zostaje.
    const historia = okno.getByRole('button', { name: 'Wybierz z historii pomiarów' });
    await historia.click();
    const wpis = okno.locator('.vpt-ghp-history-row:not([disabled])').filter({ hasText: '10 l. 0 mies. · 141,0 cm · 33,0 kg' }).first();
    await expect(wpis).toBeVisible();
    await wpis.click();
    await expect(historia).toHaveAttribute('aria-expanded', 'false');
    expect(await fieldValues(okno)).toMatchObject({ lata: '10', miesiace: '0', wzrost: '141,0', masa: '33,0', typ: 'continue' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_PO_Z('continue'));
    await zamknijOknoPunktu(page, okno);
    expect(await modul(page)).toEqual(B_PUNKTY);

    // Wiersz 10 l. 0 mies. (po Zakończeniu): „Włączenie leczenia”; wiek poprawiony w oknie na 9 l. 3 mies. — rodzaj zostaje.
    dialog = await wrocDoPomiarow(page);
    await (await dodajPrzyWierszu(page, dialog, '141')).click();
    await expect(dialog).toBeHidden();
    okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toMatchObject({ lata: '10', miesiace: '0', typ: 'start' });
    await fill(okno, { lata: '9', miesiace: '3' });
    await expect(okno.getByLabel('Rodzaj punktu')).toHaveValue('start');
    expect(await rodzaje(okno)).toEqual(RODZAJE_PO_Z('start'));
    await zamknijOknoPunktu(page, okno);

    // Zwykły „Dodaj punkt wsteczny” w Karcie (bez pomiaru ze Startu): pola pomiaru puste, rodzaj jak dotąd — „Kontynuacja
    // leczenia” (kurs z Włączeniem), ta sama lista rodzajów.
    await expect(ghTab(page, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
    await page.locator(`${BLOCK} [data-treatment-action="gh-add-retro"]`).click();
    okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toEqual({ lata: '', miesiace: '', wzrost: '', masa: '', wiekKostny: '',
      typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_PO_Z('continue'));
    await okno.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
    await expect(okno).toBeHidden();
    expect(await modul(page)).toEqual(B_PUNKTY);
    expect((await stanWizyty(page, patientId)).revision).toBe(0);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });
}

// Poprawka B po przeglądzie (5A13 1, plansza 5A9; L 5). Rodzaj według wieku pomiaru ze Startu tylko w dwóch przypadkach
// z decyzji: w trakcie kursu „Kontynuacja leczenia”, po Zakończeniu (poza kursem) „Włączenie leczenia”. Poza nimi okno
// proponuje rodzaj jak bez pomiaru ze Startu. (1) Kurs bez Włączenia (dane dawne, L 1–12), wiersz sprzed pierwszego punktu
// kursu („Włączenie sprzed lat”): „Włączenie leczenia” jak w L 5 — zapis dopisuje Włączenie i linia „Kurs bez „Włączenia
// leczenia”…” znika; wiersz w trakcie tego kursu — „Kontynuacja leczenia” (5A13 1). (2) Kurs 2 bez Włączenia po
// Zakończeniu, wiersz za jego ostatnim punktem: reguła kursów przyjmuje tam tylko Zakończenie, którego decyzja nie wymienia —
// okno proponuje „Włączenie leczenia” jak dotąd, a zapis dostaje odmowę (nic nie zapisano, kurs nie kończy się jednym
// kliknięciem). Dane fikcyjne.
const BW_1 = { ...P1, id: 'gh-e2e-zw-bw-1', type: 'continue' };
const BW_2 = { ...P2, id: 'gh-e2e-zw-bw-2', igf1: null };
const KURS_BEZ_WLACZENIA = 'Kurs bez „Włączenia leczenia”. Gdy znasz początek leczenia, dopisz go przez „Dodaj punkt wsteczny”.';
const bezWlaczeniaLinia = (page) => page.locator(`${BLOCK} [data-gh-points-no-start]`);
const RODZAJE_WSZYSTKIE = (wybrany) => [['Włączenie leczenia', false, wybrany === 'start'],
  ['Kontynuacja leczenia', false, wybrany === 'continue'], ['Zakończenie leczenia', false, wybrany === 'end']];
const F_PUNKTY = [
  { ...P2, id: 'gh-e2e-zw-f-1', ageYears: 6, ageMonths: 0, weight: 20, height: 114, dose: 0.5 / 20, igf1: null, doseAbs: 0.5 },
  { ...P2, id: 'gh-e2e-zw-f-2', type: 'end', ageYears: 7, ageMonths: 0, weight: 22, height: 119, dose: 0.6 / 22, igf1: null, doseAbs: 0.6 },
  { ...P2, id: 'gh-e2e-zw-f-3', ageYears: 8, ageMonths: 0, weight: 24, height: 124, dose: 0.7 / 24, igf1: null, doseAbs: 0.7 },
  { ...P2, id: 'gh-e2e-zw-f-4', ageYears: 9, ageMonths: 0, weight: 27, height: 130, dose: 0.8 / 27, igf1: null, doseAbs: 0.8 },
];
const WLACZENIE_PO_PIERWSZYM = '„Włączenie leczenia” nie może być późniejsze niż pierwszy punkt tego kursu leczenia.';

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`poprawka B po przeglądzie (5A13 1, L 5): kurs bez Włączenia — wiersz w trakcie kursu „Kontynuacja”, wiersz sprzed kursu „Włączenie leczenia”, zapis i linia „Kurs bez Włączenia” znika — ${opis}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    let dialog = await pomiaryWGabinecie(page, [BW_1, BW_2],
      [{ ageMonths: 84, height: 117, weight: 22 }, { ageMonths: 108, height: 128.6, weight: 29.1 }]);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));

    // Wiersz 9 l. 0 mies. — w trakcie kursu (8 l. 0 mies. – dziś, bez Włączenia): „Kontynuacja leczenia” (5A13 1).
    await (await dodajPrzyWierszu(page, dialog, '128.6')).click();
    await expect(dialog).toBeHidden();
    let okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1', typ: 'continue' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_WSZYSTKIE('continue'));
    await expect(bezWlaczeniaLinia(page)).toHaveText(KURS_BEZ_WLACZENIA);
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await zamknijOknoPunktu(page, okno);
    expect(await modul(page)).toEqual([BW_1, BW_2]);

    // Wiersz 7 l. 0 mies. — przed pierwszym punktem kursu: „Włączenie leczenia”, jak zwykły „Dodaj punkt wsteczny” (L 5).
    dialog = await wrocDoPomiarow(page);
    const dodaj = await dodajPrzyWierszu(page, dialog, '117');
    await aktywnyZPodpowiedzia(dodaj, podpowiedz('7 l. 0 mies., 117 cm, 22 kg'));
    await dodaj.click();
    await expect(dialog).toBeHidden();
    okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toEqual({ lata: '7', miesiace: '0', wzrost: '117,0', masa: '22,0', wiekKostny: '',
      typ: 'start', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_WSZYSTKIE('start'));
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno).toHaveCount(0);
    await expect(statusKarty(page))
      .toHaveText('Zapisano punkt „Włączenie leczenia” (7 l. 0 mies., 0,9 mg/d). Wskaźniki przeliczone.', { timeout: 30_000 });
    const lista = await modul(page);
    expect(lista).toHaveLength(3);
    expect(lista.slice(0, 2)).toEqual([BW_1, BW_2]);
    expect(lista[2]).toMatchObject({ type: 'start', ageYears: 7, ageMonths: 0, weight: 22, height: 117, boneAge: null,
      dose: 0.9 / 22, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs: 0.9 });
    // Kurs ma teraz Włączenie: linia L 4 znika; wiersz ręczny 7 l. 0 mies. jest wierszem punktu (poprawka D).
    await expect(bezWlaczeniaLinia(page)).toHaveCount(0);
    await expect.poll(() => wiersze(page)).toEqual(['GH 7/0', 'GH 8/0', 'GH 8/6', 'ręczny 9/0']);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${lista[2].id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.start);
    // Karta zapisała wizytę z punktem sama (rewizja +1).
    await expect.poll(async () => (await stanWizyty(page, patientId)).revision).toBe(1);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });

  test(`poprawka B po przeglądzie (5A13 1): kurs 2 bez Włączenia po Zakończeniu, wiersz za jego ostatnim punktem — okno bez „Zakończenia leczenia” jako domyślnego, zapis dostaje odmowę — ${opis}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    await wczytajHistorieGh(page, { lastName: 'Fikcyjna', firstName: 'Zofia', sex: 'F', age: 10, ageMonths: 6, height: 139.2, weight: 31.4 },
      [{ ageMonths: 120, height: 136, weight: 30 }], F_PUNKTY);
    await page.waitForFunction(n => document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length === n, F_PUNKTY.length);
    const dialog = await otworzPomiaryWzrostu(page);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const dodaj = await dodajPrzyWierszu(page, dialog, '136');
    await aktywnyZPodpowiedzia(dodaj, podpowiedz('10 l. 0 mies., 136 cm, 30 kg'));
    await dodaj.click();
    await expect(dialog).toBeHidden();
    const okno = await oknoPunktuZWiersza(page);
    // Rodzaj jak bez pomiaru ze Startu (kurs bez Włączenia — „Włączenie leczenia”), nie „Zakończenie leczenia”.
    expect(await fieldValues(okno)).toEqual({ lata: '10', miesiace: '0', wzrost: '136,0', masa: '30,0', wiekKostny: '',
      typ: 'start', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    expect(await rodzaje(okno)).toEqual(RODZAJE_WSZYSTKIE('start'));
    await expect(bezWlaczeniaLinia(page)).toHaveText(KURS_BEZ_WLACZENIA);
    // „Zapisz punkt” z rodzajem domyślnym: odmowa reguły kursów kieruje do Włączenia na początku kursu; nic nie zapisano.
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(okno.locator('.vpt-ghp-alert')).toHaveText(WLACZENIE_PO_PIERWSZYM);
    expect(await invalidFields(okno)).toEqual(['typ']);
    expect(await modul(page)).toEqual(F_PUNKTY);
    await zamknijOknoPunktu(page, okno);
    expect(await modul(page)).toEqual(F_PUNKTY);
    expect(await wiersze(page)).toEqual(['GH 6/0', 'GH 7/0', 'GH 8/0', 'GH 9/0', 'ręczny 10/0']);
    await expect(bezWlaczeniaLinia(page)).toHaveText(KURS_BEZ_WLACZENIA);
    expect((await stanWizyty(page, patientId)).revision).toBe(0);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });
}

// 5a (5A 5): przycisk przy wierszu ręcznym jest u pacjenta, który ma już punkty — także bez punktu Włączenia (w D8 tylko
// z Włączeniem); bez punktów go nie ma. „Zamknij” okna Karty i błąd pamięci przeglądarki niczego nie zmieniają.
test('przycisk u pacjenta z punktami (także bez Włączenia), bez punktów go nie ma; „Zamknij” i błąd pamięci niczego nie zmieniają', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  let dialog = await pomiaryWGabinecie(page, [P2]);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const dodajPunkt = dialog.getByRole('button', { name: DODAJ, exact: true });
  const natywny = reczny(page).locator('.gh-z-wiersza-btn');
  await expect(dodajPunkt).toHaveCount(1);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 29,1 kg'));
  await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P2.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);

  // Okno Karty bez Włączenia na liście: wszystkie rodzaje dostępne. Poprawka B (5A13 1): rodzaj domyślny według wieku
  // pomiaru wiersza (9 l. 0 mies., za Kontynuacją 8 l. 6 mies.) — „Kontynuacja leczenia”, ta sama odpowiedź reguły kursów
  // co w oknie „Dodaj punkt z tej wizyty” (bez pomiaru ze Startu okno dalej proponuje Włączenie). „Zamknij” z wpisaną
  // dawką pyta o odrzucenie zmian; potem zostaje Karta na „Punktach leczenia” (5A 6), bez zapisu.
  await dodajPunkt.click();
  let okno = await oknoPunktuZWiersza(page);
  expect(await rodzaje(okno)).toEqual([['Włączenie leczenia', false, false], ['Kontynuacja leczenia', false, true],
    ['Zakończenie leczenia', false, false]]);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await zamknijOknoPunktu(page, okno);
  await expect(ghTab(page, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
  await expect(statusKarty(page)).toHaveText('');
  expect(await modul(page)).toEqual([P2]);
  expect(await wiersze(page)).toEqual(['GH 8/6', 'ręczny 9/0']);
  expect((await stanWizyty(page, patientId)).revision).toBe(0);

  // Przeglądarka nie zapisała listy (modul: false): okno zostaje z komunikatem, lista i wiersze jak przed zapisem.
  await wrocDoPomiarow(page);
  await dodajPunkt.click();
  okno = await oknoPunktuZWiersza(page);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  // VildaPersistence jest zamrożone — błąd pamięci przeglądarki symulujemy na Storage dla klucza listy punktów GH.
  await page.evaluate(() => {
    window.__e2eZapis = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/ghTherapyPoints$/.test(String(k))) throw new Error('e2e: pamięć pełna');
      return window.__e2eZapis.call(this, k, v);
    };
  });
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno.locator('.vpt-ghp-alert')).toHaveText('Nie zapisano punktu leczenia: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.');
  await page.evaluate(() => { Storage.prototype.setItem = window.__e2eZapis; });
  expect(await page.evaluate(() => JSON.stringify(window.ghTherapyPoints))).toBe(JSON.stringify([P2]));
  expect(await modul(page)).toEqual([P2]);
  expect(await wiersze(page)).toEqual(['GH 8/6', 'ręczny 9/0']);
  expect((await stanWizyty(page, patientId)).revision).toBe(0);
  await zamknijOknoPunktu(page, okno);

  // Lista bez punktów (np. ostatni usunięty w Karcie): przycisku nie ma, także w natywnej karcie; po dopisaniu punktów wraca.
  await page.evaluate(() => window.VildaGhPunkty.zapisz([]));
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#advMeasurements .gh-z-wiersza-btn')).toHaveCount(0);
  await expect.poll(() => wiersze(page)).toEqual(['ręczny 9/0']);
  dialog = await wrocDoPomiarow(page);
  await expect(dodajPunkt).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate((pts) => window.VildaGhPunkty.zapisz(pts), [P1, P2]);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  dialog = await otworzPomiaryWzrostu(page);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 29,1 kg'));

  // Zmiana pomiaru w oknie pomiarów (szkic): przycisk nieaktywny do „Zastosuj dane”.
  const manual = dialog.locator('[data-growth-source-index]:has([data-growth-history-field="3"]:enabled)').first();
  await manual.locator('[data-growth-history-field="3"]').fill('');
  await expect(dodajPunkt).toBeDisabled();
  await expect(dodajPunkt).toHaveAttribute('title', 'Najpierw zastosuj zmiany pomiarów.');
  // Native validation also names the missing measurement when the source
  // changes independently (as it can when the DocPro pane applies a point).
  await reczny(page).locator('.adv-weight').evaluate(input => {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // 5a (5A 11): natywny przycisk zawsze nieaktywny z „tylko w Karcie”; powód niekompletnego wiersza w data-gh-powod.
  await expect(natywny).toBeDisabled();
  await expect(natywny).toHaveAttribute('title', TYLKO_KARTA);
  await expect(natywny).toHaveAttribute('data-gh-stan', '');
  await expect(natywny).toHaveAttribute('data-gh-powod', NIEKOMPLETNY);
  await expect(dialog).toBeHidden();
  await otworzPomiaryWzrostu(page);
  await nieaktywnyZDymkiem(dodajPunkt, NIEKOMPLETNY);
});

// P-GH-PUNKT-Z-WIERSZA-ZGODNOSC (recenzja #582, P1) po 5a: przycisk „Dodaj punkt GH w Karcie pacjenta” niesie bieżący
// pomiar wiersza — dymek, okno Karty i podpowiedź mg/kg idą za wierszem, a zapisuje się dokładnie to, co pokazuje okno.
// Wiersz zmieniony w tle zamyka okno pomiarów (jego szkic jest nieaktualny), więc przycisk nie zabierze starego pomiaru.
// Zapis w 9 l. 0 mies. z poprawioną masą (21 kg; zapisana wersja wiersza ma 29,1 kg): w otwartej wizycie reguła „jeden pomiar
// w jednym wieku” bierze kartę taką, jaka jest teraz na Starcie (decyzja 5A13 12).
test('przycisk niesie bieżący pomiar wiersza: dymek, okno Karty i mg/kg idą za wierszem; zapis = to, co widać', async ({ page }) => {
  test.setTimeout(180_000);
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  await zaloguj(page);
  await startGotowy(page);
  let dialog = await pomiaryWGabinecie(page);
  const dodajPunkt = dialog.getByRole('button', { name: DODAJ, exact: true });
  const natywny = reczny(page).locator('.gh-z-wiersza-btn');
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 29,1 kg'));

  // Masa w wierszu 29,1 → 20 kg (zmiana w tle): okno pomiarów się zamyka, po ponownym otwarciu dymek ma nowy pomiar.
  await zmienPomiarZrodlowy(page, '.adv-weight', '20');
  await expect(dialog).toBeHidden();
  dialog = await otworzPomiaryWzrostu(page);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 20 kg'));

  // Niekompletny wiersz: przycisk nieaktywny z powodem (powód także w natywnej karcie).
  await zmienPomiarZrodlowy(page, '.adv-weight', '');
  await expect(dialog).toBeHidden();
  await expect(natywny).toHaveAttribute('data-gh-stan', '');
  await expect(natywny).toHaveAttribute('data-gh-powod', NIEKOMPLETNY);
  dialog = await otworzPomiaryWzrostu(page);
  await nieaktywnyZDymkiem(dodajPunkt, NIEKOMPLETNY);
  // W spoczynku okno pomiarów i karta się nie przerysowują: zero zmian przez sekundę (wcześniej panel D8 odświeżał się
  // w każdej klatce).
  expect(await page.evaluate(() => new Promise((ok) => {
    let n = 0;
    const o = new MutationObserver((ms) => { n += ms.length; });
    for (const id of ['advMeasurements', 'vhomeGrowthDialog']) {
      o.observe(document.getElementById(id), { childList: true, subtree: true, characterData: true });
    }
    setTimeout(() => { o.disconnect(); ok(n); }, 1000);
  }))).toBe(0);
  // Kliknięcie nieaktywnego przycisku pokazuje tylko dymek — okno Karty się nie otwiera.
  await kliknijNieaktywny(page, dodajPunkt);
  await expect(dodajPunkt.locator('xpath=..')).toHaveClass(/\bis-tip-open\b/);
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await zmienPomiarZrodlowy(page, '.adv-weight', '20');
  await expect(dialog).toBeHidden();
  dialog = await otworzPomiaryWzrostu(page);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 20 kg'));

  // Wiek przestawiony na miesiąc istniejącego punktu (8 l. 6 mies.): przycisk nieaktywny z powodem.
  await zmienPomiarZrodlowy(page, '.adv-age-years', '8');
  await zmienPomiarZrodlowy(page, '.adv-age-months', '6');
  await expect(dialog).toBeHidden();
  await expect(natywny).toHaveAttribute('data-gh-powod', zajety('8 l. 6 mies.'));
  dialog = await otworzPomiaryWzrostu(page);
  await nieaktywnyZDymkiem(dodajPunkt, zajety('8 l. 6 mies.'));
  // Z powrotem 9 l. 0 mies.: przycisk działa z nowym pomiarem.
  await zmienPomiarZrodlowy(page, '.adv-age-years', '9');
  await zmienPomiarZrodlowy(page, '.adv-age-months', '0');
  await expect(dialog).toBeHidden();
  dialog = await otworzPomiaryWzrostu(page);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 20 kg'));
  expect(await modul(page)).toEqual([P1, P2]);

  // Wiersz zmieniony bez zdarzenia (np. przez inny moduł) i od razu klik: okno pomiarów się zamyka (szkic nieaktualny),
  // okno Karty się nie otwiera, nic się nie zapisuje; po ponownym otwarciu dymek pokazuje nowy pomiar (21 kg).
  await page.evaluate((nazwa) => {
    document.querySelector('#advMeasurements .measure-row:not([data-gh-id]) .adv-weight').value = '21';
    Array.from(document.querySelectorAll('#vhomeGrowthDialog button')).find((b) => b.textContent.trim() === nazwa).click();
  }, DODAJ);
  await expect(dialog).toBeHidden();
  expect(await modul(page)).toEqual([P1, P2]);
  // Inny moduł kończy zmianę zdarzeniem — kopie wiersza w historii pomiarów nadążają; Karta sprawdza z nimi regułę 12 A,
  // więc czekamy, aż WSZYSTKIE cztery kopie w 9 l. 0 mies. mają 21 kg (tabela spożycia, tabela „Podstawowe wzrastanie”,
  // window.intakeHistory, window.basicGrowthData.measurements).
  await zmienPomiarZrodlowy(page, '.adv-weight', '21');
  await expect.poll(() => kopieWMiesiacu(page, 108)).toEqual({ dom: ['21'], podstawowe: false, intake: [21], gb: false });
  await otworzPomiaryWzrostu(page);
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 21 kg'));

  // Okno Karty z pomiarem z dymka; podpowiedź mg/kg z tej masy; zapis bierze dokładnie pokazane 21 kg.
  await dodajPunkt.click();
  const okno = await oknoPunktuZWiersza(page);
  expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '21,0', typ: 'continue' });
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await expect(okno.locator('.vpt-ghp-hint')).toHaveText('Dla 21,0 kg to 0,043 mg/kg/d. Rodzaj sprawdzany według wieku punktu.');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await expect(statusKarty(page)).toHaveText(zapisanoKarta('9 l. 0 mies.'), { timeout: 30_000 });
  const lista = await modul(page);
  expect(lista).toHaveLength(3);
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 21, height: 128.6, dose: 0.9 / 21, doseAbs: 0.9 });
  expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
});

// Decyzja właściciela 5A13 12 (2026-12-14, plansza 5A11 — poprawka E), prawdziwa droga lekarza: w otwartej wizycie poprawa
// masy w wierszu 9 l. 0 mies. w oknie „Zaawansowane obliczenia wzrostowe” (29,1 → 20 kg) i „Zastosuj dane” (okno się
// zamyka), ponowne otwarcie okna, „Dodaj punkt GH w Karcie pacjenta”, dawka, „Zapisz punkt”. Wcześniej Karta porównywała
// punkt z zapisaną wersją karty tej wizyty (29,1 kg) i z bieżącą kopią na Starcie (20 kg) — fałszywa odmowa „dwa różne
// pomiary … Zmień wiek.”; teraz bierze kartę taką, jaka jest na Starcie (inna masa w tym wieku — odmowa z bieżącą wartością
// 20,0 kg). Zapis wizyty ma w 9 l. 0 mies. jeden pomiar (20 kg) w karcie zaawansowanej i w historii spożycia; „Zakończ
// wizytę” bez okna „Ktoś inny zmienił ten rekord…”.
// Tryby: edycja zapisanej wizyty ('edit') i nowa wizyta ('new' — przed pierwszym zapisem karta pochodzi z wizyty źródłowej).
const KONFLIKT = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
// Pacjentka jak w pomiaryWGabinecie, otwarta w nowej wizycie (Analiza → nowa wizyta).
async function nowaWizytaWGabinecie(page, punkty = [P1, P2]) {
  const name = 'Fikcyjna Zofia';
  const measuredAtISO = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  await readyForPatient(page);
  const id = await page.evaluate(async (data) => (await window.VildaVault.savePatient(data, { dedup: false })).patientId, {
    name, ghTherapyPoints: punkty,
    user: { lastName: 'Fikcyjna', firstName: 'Zofia', age: 9, ageMonths: 6, sex: 'F', height: 131.2, weight: 30.4, measuredAtISO },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 114, currentHeight: 131.2,
      currentWeight: 30.4, measurements: [{ ageMonths: 108, height: 128.6, weight: 29.1 }] } },
  });
  await loadPatient(page, id, 'new');
  await page.waitForFunction((pid) => {
    const e = window.VildaHomeEncounter.state(pid);
    return e.mode === 'new' && !e.busy && sessionStorage.getItem('vildaCurrentPatientId') === pid
      && window.VildaSaveStatusIndicator.getCurrentDecision().ready && window.VildaDataImportExport.getSaveReadiness().ready
      && !window.VildaDataImportExport.getPatientLoadPresentation() && !window.__vildaPersistRestoring
      && !window.VildaDobAge.restorePending();
  }, id, { timeout: 60_000 });
  await page.waitForFunction(n => document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length === n, punkty.length);
  // Pomiar nowej wizyty (pacjentka bez daty urodzenia — wiek wpisany): 9 l. 10 mies., 133,0 cm, 31,2 kg.
  await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('age', '9'); set('ageMonths', '10'); set('height', '133'); set('weight', '31.2');
  });
  await page.waitForFunction((pid) => !window.VildaHomeEncounter.state(pid).busy && window.VildaDataImportExport.getSaveReadiness().ready
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready, id);
  await expect(page.locator('#vhomeGrowthCard')).toBeVisible();
  return otworzPomiaryWzrostu(page);
}
// Wiersz okna pomiarów (wiersz ręczny — pole masy aktywne) w danym wieku.
async function wierszOkna(dialog, lata, miesiace) {
  const indeksy = await dialog.locator('[data-growth-source-index]').evaluateAll((rows, [l, m]) => rows.filter((r) => {
    const pole = (i) => r.querySelector(`[data-growth-history-field="${i}"]`);
    return pole(0)?.value === l && pole(1)?.value === m && pole(3) && !pole(3).disabled;
  }).map((r) => r.dataset.growthSourceIndex), [lata, miesiace]);
  expect(indeksy, `wiersz ${lata} l. ${miesiace} mies. w oknie pomiarów`).toHaveLength(1);
  return Number(indeksy[0]);
}
// Wiersze ręczne karty zaawansowanej na Starcie w miesiącu wieku m: [wzrost, masa].
const reczneWMiesiacu = (page, m) => page.evaluate((miesiac) => Array.from(document.querySelectorAll('#advMeasurements .measure-row:not([data-gh-id])'))
  .filter((r) => Math.round((Number(r.querySelector('.adv-age-years').value || 0) * 12) + Number(r.querySelector('.adv-age-months').value || 0)) === miesiac
    && r.querySelector('.adv-age-years').value !== '')
  .map((r) => [r.querySelector('.adv-height').value, r.querySelector('.adv-weight').value]), m);
// Zapis wizyty visitId (ostatnia rewizja): wiersze karty zaawansowanej i historii spożycia w miesiącu m oraz lista punktów.
async function zapisWizyty(page, patientId, visitId, m) {
  const zapisy = (await patientRecord(page, patientId)).snapshots.filter((x) => x.payload.visit?.visitId === visitId);
  if (zapisy.length !== 1) return { zapisy: zapisy.length };
  const p = zapisy[0].payload, wMiesiacu = (t) => (Array.isArray(t) ? t : [])
    .filter((r) => Math.round(r.ageMonths ?? r.ageYears * 12) === m).map((r) => [r.height, r.weight]);
  return { zapisy: 1, karta: wMiesiacu(p.advanced?.data?.measurements), spozycie: wMiesiacu(p.intake?.history),
    punkty: (p.ghTherapyPoints || []).map((x) => [x.type, x.ageYears, x.ageMonths, x.height, x.weight, x.doseAbs]) };
}
// „Zakończ wizytę” (w nagłówku albo w menu karty na telefonie) aż do „Tylko odczyt”; każde okno „Ktoś inny zmienił ten
// rekord…” trafia do listy i kończy test porażką.
async function zakonczWizyte(page, patientId) {
  const konflikty = [];
  for (let krok = 0; krok < 3; krok += 1) {
    const s = await stanWizyty(page, patientId);
    if (s.mode === 'browse' && !s.busy) break;
    await runCardAction(page, 'finish');
    await expect.poll(async () => {
      const okno = page.getByRole('alertdialog', { name: KONFLIKT });
      if (await okno.isVisible().catch(() => false)) {
        konflikty.push((await okno.innerText()).replace(/\s+/g, ' '));
        await okno.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
        return 'konflikt';
      }
      return page.evaluate((pid) => !window.VildaHomeEncounter.state(pid).busy
        && window.VildaSaveStatusIndicator.getCurrentDecision().ready ? 'gotowe' : 'czeka', patientId);
    }, { timeout: 40_000 }).not.toBe('czeka');
    expect(konflikty, 'okno „Ktoś inny zmienił ten rekord”').toEqual([]);
  }
  await expect.poll(async () => (await stanWizyty(page, patientId)).mode, { timeout: 30_000 }).toBe('browse');
}

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  for (const tryb of ['edit', 'new']) {
    test(`5A13 12: poprawa masy wiersza 29,1 → 20 kg i „Zastosuj dane”, potem punkt GH w 9 l. 0 mies. — zapis bez odmowy, „Zakończ wizytę” bez konfliktu — ${tryb}, ${opis}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(rozmiar);
      const bledy = [];
      page.on('pageerror', (e) => bledy.push(String(e && e.message)));
      await zaloguj(page);
      await startGotowy(page);
      let dialog = tryb === 'edit' ? await pomiaryWGabinecie(page) : await nowaWizytaWGabinecie(page);
      const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
      const przed = await stanWizyty(page, patientId);
      expect(przed.mode).toBe(tryb);
      expect(await reczneWMiesiacu(page, 108)).toEqual([['128.6', '29.1']]);

      // Okno pomiarów: masa w wierszu 9 l. 0 mies. 29,1 → 20 kg; przycisk punktu nieaktywny do „Zastosuj dane”.
      let indeks = await wierszOkna(dialog, '9', '0');
      await dialog.locator(`[data-growth-source-index="${indeks}"] [data-growth-history-field="3"]`).fill('20');
      await expect(await przyciskPunktuGh(dialog, indeks)).toHaveAttribute('title', 'Najpierw zastosuj zmiany pomiarów.');
      await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect.poll(() => reczneWMiesiacu(page, 108)).toEqual([['128.6', '20']]);

      // Ponowne otwarcie okna: przycisk przy wierszu niesie poprawiony pomiar.
      dialog = await otworzPomiaryWzrostu(page);
      indeks = await wierszOkna(dialog, '9', '0');
      const dodajPunkt = await przyciskPunktuGh(dialog, indeks);
      await expect(dodajPunkt).toHaveText(DODAJ);
      await aktywnyZPodpowiedzia(dodajPunkt, podpowiedz('9 l. 0 mies., 128,6 cm, 20 kg'));
      await dodajPunkt.click();
      await expect(dialog).toBeHidden();
      const okno = await oknoPunktuZWiersza(page);
      expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '20,0', typ: 'continue' });
      await okno.locator('[data-gh-field="podawana"]').fill('0.9');
      // Inna masa w tym wieku — prawdziwa kolizja: odmowa wskazuje bieżącą wartość wiersza (20,0 kg), nie zapisaną (29,1 kg).
      await okno.locator('[data-gh-field="masa"]').fill('25');
      await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
      await expect(okno.locator('.vpt-ghp-alert'))
        .toHaveText('W wieku 9 l. 0 mies. pacjent ma już pomiar 128,6 cm, 20,0 kg. Wpisz te same wartości albo zmień wiek.');
      expect(await invalidFields(okno)).toEqual(['lata', 'miesiace', 'wzrost', 'masa']);
      expect(await modul(page)).toEqual([P1, P2]);
      await okno.locator('[data-gh-field="masa"]').fill('20,0');
      await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();

      // Zapis bez odmowy „dwa różne pomiary … Zmień wiek.”: punkt w 9 l. 0 mies. z masą 20 kg.
      await expect(okno).toHaveCount(0);
      await expect(statusKarty(page)).toHaveText(zapisanoKarta('9 l. 0 mies.'), { timeout: 30_000 });
      const lista = await modul(page);
      expect(lista.slice(0, 2)).toEqual([P1, P2]);
      expect(lista).toHaveLength(3);
      expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 20, height: 128.6, dose: 0.9 / 20, doseAbs: 0.9 });
      await expect.poll(() => punktyKarty(page)).toEqual([String(lista[2].id), P2.id, P1.id]);

      // Zapis wizyty (Karta zapisuje wizytę z punktem): w 9 l. 0 mies. jeden pomiar 128,6 cm, 20 kg — poprawka D (5A13 4):
      // wiersz ręczny zamienił się w wiersz punktu GH, więc w karcie zaawansowanej zapisu nie ma wiersza 9 l. 0 mies.,
      // a w historii spożycia jest jeden (bliźniak wiersza punktu).
      const visitId = (await stanWizyty(page, patientId)).visitId;
      const punkty = [['start', 8, 0, 122, 25, 0.7], ['continue', 8, 6, 125.5, 27, 0.8], ['continue', 9, 0, 128.6, 20, 0.9]];
      const oczekiwany = { zapisy: 1, karta: [], spozycie: [[128.6, 20]], punkty };
      await expect.poll(() => zapisWizyty(page, patientId, visitId, 108), { timeout: 30_000 }).toEqual(oczekiwany);

      // „Zakończ wizytę” bez okna konfliktu; zakończona wizyta ma ten sam pomiar i punkt.
      await zakonczWizyte(page, patientId);
      expect(await zapisWizyty(page, patientId, visitId, 108)).toEqual(oczekiwany);
      expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
    });
  }
}

// Przegląd poprawki E (5A13 12; projekt E, „Dalsze przypadki E2E”: stan Startu i listy punktów po „Anuluj zapis”). Punkt
// zapisany po poprawie wiersza 9 l. 0 mies. (29,1 → 20 kg) trafia na listę przed zapisem wizyty; gdy zapis wizyty kończy się
// oknem „Ktoś inny zmienił ten rekord…” (w drugiej karcie przeglądarki zapisano nową wersję rekordu z dopisanym pomiarem
// 7 l. 6 mies.), lekarz wybiera „Anuluj zapis”. Po anulowaniu: rekord bez zmian, punkt na liście Karty i w pamięci modułu,
// linia stanu „… wizyty nie zapisano …”; na Starcie w 9 l. 0 mies. jeden pomiar — wiersz punktu GH (bez wiersza ręcznego,
// poprawka D), wszystkie kopie w historii (tabela spożycia, „Podstawowe wzrastanie”, window.intakeHistory,
// window.basicGrowthData) z 20 kg, bez dawnego 29,1. Ponowny zapis („Zakończ wizytę”) znów pyta; „Przyjmij dane z bazy”
// zapisuje wizytę z punktem, jednym pomiarem 9 l. 0 mies. (20 kg) i pomiarem dopisanym w drugiej karcie.
const NIE_ZAPISANO_WIZYTY = 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.';
// Druga karta tej samej przeglądarki (to samo fikcyjne konto) zapisuje nową wersję rekordu z dopisanym pomiarem 7 l. 6 mies.
async function obcaWersjaRekordu(page, context, patientId) {
  // Karty dzielą zegar kontekstu; zapis drugiej karty ma być późniejszy niż wizyta źródłowa.
  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now()) + 60_000));
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.waitForFunction(() => Boolean(window.VildaVault));
  await karta.evaluate(async (haslo) => {
    const [konto] = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(konto.userId, haslo);
  }, HASLO);
  // Taki sam lokalny plan jak w pierwszej karcie. Zmiana planu konta
  // w obu kartach zamknęłaby edytor, zanim sprawdzimy konflikt danych.
  await startGotowy(karta);
  expect(await karta.evaluate(() => window.VildaGrowthMode.pro())).toBe(true);
  const obca = await karta.evaluate(async (id) => {
    const glowa = (await window.VildaVault.getPatient(id)).snapshots[0];
    const payload = structuredClone(glowa.payload);
    payload.advanced.data.measurements.push({ ageMonths: 90, height: 119, weight: 22.5 });
    return (await window.VildaVault.savePatient(payload, { patientId: id })).snapshotId;
  }, patientId);
  await karta.close();
  expect((await patientRecord(page, patientId)).snapshots[0].snapshotId, 'głową rekordu jest zapis z drugiej karty').toBe(obca);
  return obca;
}
// Głowa rekordu: punkty i wiersze karty zaawansowanej [miesiąc, wzrost, masa].
const glowaRekordu = async (page, patientId) => {
  const p = (await patientRecord(page, patientId)).snapshots[0].payload;
  return { punkty: (p.ghTherapyPoints || []).map((x) => x.id),
    karta: (p.advanced?.data?.measurements || []).map((r) => [r.ageMonths, r.height, r.weight]) };
};

for (const [opis, rozmiar, zmianaPoZapisie] of [
  ['desktop', { width: 1280, height: 900 }],
  ['telefon (390 px)', { width: 390, height: 844 }],
  ['desktop z edycją masy przed zakończeniem wizyty', { width: 1280, height: 900 }, true],
]) {
  test(`5A13 12: punkt po poprawie wiersza 29,1 → 20 kg, potem okno konfliktu zapisu i „Anuluj zapis” — Start i lista punktów bez dwóch pomiarów w 9 l. 0 mies.; ponowny zapis z „Przyjmij dane z bazy” — ${opis}`, async ({ page, context }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    let dialog = await nowaWizytaWGabinecie(page);
    const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const { visitId } = await stanWizyty(page, patientId);

    // Poprawa masy wiersza 9 l. 0 mies. i „Zastosuj dane”; „Dodaj punkt GH w Karcie pacjenta” przy poprawionym wierszu.
    let indeks = await wierszOkna(dialog, '9', '0');
    await dialog.locator(`[data-growth-source-index="${indeks}"] [data-growth-history-field="3"]`).fill('20');
    await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => reczneWMiesiacu(page, 108)).toEqual([['128.6', '20']]);
    dialog = await otworzPomiaryWzrostu(page);
    indeks = await wierszOkna(dialog, '9', '0');
    await (await przyciskPunktuGh(dialog, indeks)).click();
    await expect(dialog).toBeHidden();
    const okno = await oknoPunktuZWiersza(page);
    expect(await fieldValues(okno)).toMatchObject({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '20,0', typ: 'continue' });
    await okno.locator('[data-gh-field="podawana"]').fill('0.9');

    // Zmiana rekordu w drugiej karcie, potem „Zapisz punkt”: punkt zapisany, zapis wizyty — okno konfliktu.
    await obcaWersjaRekordu(page, context, patientId);
    await expect(okno).toBeVisible();
    const glowaPrzed = await glowaRekordu(page, patientId);
    expect(glowaPrzed).toEqual({ punkty: [P1.id, P2.id], karta: [[108, 128.6, 29.1], [90, 119, 22.5]] });
    await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    const konflikt = page.getByRole('alertdialog', { name: KONFLIKT });
    await expect(konflikt).toBeVisible({ timeout: 30_000 });
    await expect(konflikt).toContainText('dopisany gdzie indziej: wiek 7 lat 6 mies., wzrost 119 cm, masa 22.5 kg');
    await expect(okno).toHaveCount(0);
    await konflikt.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
    await expect(konflikt).toHaveCount(0);

    // Stan po „Anuluj zapis”: rekord bez zmian, wizyta niezapisana; punkt na liście Karty i w pamięci modułu.
    await expect(statusKarty(page)).toHaveText(NIE_ZAPISANO_WIZYTY, { timeout: 30_000 });
    await expect.poll(async () => (await stanWizyty(page, patientId)).busy).toBe(false);
    expect(await stanWizyty(page, patientId)).toMatchObject({ mode: 'new', visitId, snapshotId: null });
    expect(await zapisWizyty(page, patientId, visitId, 108)).toEqual({ zapisy: 0 });
    expect(await glowaRekordu(page, patientId)).toEqual(glowaPrzed);
    const lista = await modul(page);
    expect(lista).toHaveLength(3);
    expect(lista.slice(0, 2)).toEqual([P1, P2]);
    expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 20, height: 128.6, doseAbs: 0.9 });
    expect(await punktyKarty(page)).toEqual([String(lista[2].id), P2.id, P1.id]);
    // Start: w 9 l. 0 mies. tylko wiersz punktu GH (karta i tabela spożycia), wszystkie kopie w historii z 20 kg.
    expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0', 'ręczny 9/6']);
    expect(await lustra(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0', 'ręczny 9/6']);
    expect(await reczneWMiesiacu(page, 108)).toEqual([]);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${lista[2].id}"]`)).toHaveCount(1);
    expect(await kopieWMiesiacu(page, 108)).toEqual({ dom: ['20'], podstawowe: false, intake: [20], gb: false });

    // Po zatwierdzeniu konfliktu tylko dodatkowa edycja ma zatrzymać zamknięcie wizyty.
    await runCardAction(page, 'finish');
    await expect(konflikt).toBeVisible({ timeout: 30_000 });
    await expect(konflikt).toContainText('dopisany gdzie indziej: wiek 7 lat 6 mies., wzrost 119 cm, masa 22.5 kg');
    const przed = (await patientRecord(page, patientId)).snapshots;
    if (zmianaPoZapisie) {
      // Wartość zmienia się po zapisie scalonych danych, zanim Gabinet zdecyduje o zamknięciu.
      await page.evaluate(id => {
        function zmienMase(event) {
          if (event.detail?.source !== 'save' || event.detail.patientId !== id) return;
          document.removeEventListener('vilda:patient-loaded', zmienMase);
          const masa = document.getElementById('weight');
          masa.value = '32.5';
          masa.dispatchEvent(new Event('input', { bubbles: true }));
          masa.dispatchEvent(new Event('change', { bubbles: true }));
        }
        document.addEventListener('vilda:patient-loaded', zmienMase);
      }, patientId);
    }
    await konflikt.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    await expect(konflikt).toHaveCount(0);
    if (zmianaPoZapisie) {
      await expect(page.locator('#weight')).toHaveValue('32.5');
      await expect.poll(() => stanWizyty(page, patientId), { timeout: 30_000 })
        .toMatchObject({ mode: 'new', visitId, busy: false, revision: 0 });
      await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state))
        .toBe('dirty');
      await expect(page.locator('#weight')).toHaveValue('32.5');
    } else {
      await expect.poll(async () => (await stanWizyty(page, patientId)).mode, { timeout: 30_000 }).toBe('browse');
    }
    const punkty = [['start', 8, 0, 122, 25, 0.7], ['continue', 8, 6, 125.5, 27, 0.8], ['continue', 9, 0, 128.6, 20, 0.9]];
    expect(await zapisWizyty(page, patientId, visitId, 108)).toEqual({ zapisy: 1, karta: [], spozycie: [[128.6, 20]], punkty });
    expect(await zapisWizyty(page, patientId, visitId, 90)).toMatchObject({ zapisy: 1, karta: [[119, 22.5]] });
    const [zapis, ...poprzednie] = (await patientRecord(page, patientId)).snapshots;
    expect(poprzednie).toEqual(przed);
    expect(zapis).toMatchObject({
      rev: 0, snapshotId: (await stanWizyty(page, patientId)).snapshotId,
      payload: { visit: { patientId, visitId }, user: { weight: 31.2 }, ghTherapyPoints: lista },
    });
    if (!zmianaPoZapisie) {
      // Sprawdź stan odtworzony bez ponownego wybierania pacjenta z bazy.
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(page);
      expect((await patientRecord(page, patientId)).snapshots).toEqual([zapis, ...przed]);
      await expect.poll(() => page.evaluate(() => {
        const sesja = window.VildaPersistence.readMainSession();
        return {
          pacjent: sessionStorage.getItem('vildaCurrentPatientId'), wizyta: sesja?.visit?.visitId,
          pomiary: sesja?.advanced?.data?.measurements?.map(r => [r.ageMonths, r.height, r.weight]),
          punkty: sesja?.ghTherapyPoints,
        };
      })).toEqual({ pacjent: patientId, wizyta: visitId, pomiary: [[90, 119, 22.5], [114, 131.2, 30.4]], punkty: lista });
      expect(await reczneWMiesiacu(page, 90)).toEqual([['119', '22.5']]);
      expect(await reczneWMiesiacu(page, 108)).toEqual([]);
      await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${lista[2].id}"] .adv-weight`)).toHaveValue('20');
      expect(await kopieWMiesiacu(page, 108)).toEqual({ dom: ['20'], podstawowe: false, intake: [20], gb: false });
    }
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });
}

// Uwagi z przeglądu (luki w testach) po 5a: w oknie Karty zmiana masy nie kasuje komunikatu o zmianie schematu dawki
// (dawka pusta — podpowiedzi mg/kg nie ma czego liczyć), dopiero wpisana dawka go zastępuje; a gdy lista punktów się
// opróżni, przycisku przy wierszu nie ma (5A 5: tylko u pacjenta z punktami; w D8 warunkiem było Włączenie).
test('okno Karty: zmiana masy nie kasuje komunikatu o zmianie preparatu; bez punktów na liście przycisku nie ma', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  let dialog = await pomiaryWGabinecie(page);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(page);
  const dawka = okno.locator('[data-gh-field="podawana"]');
  const podpowiedzDawki = okno.locator('.vpt-ghp-hint');
  await dawka.fill('0.9');
  await okno.locator('[data-gh-field="preparat"]').selectOption('Ngenla 24 mg');
  const komunikat = await page.evaluate(() => window.VildaGhDawka.komunikatZmianySchematu('dobowy', 'tygodniowy', 0.9));
  await expect(dawka).toHaveValue('');
  await expect(podpowiedzDawki).toHaveText(komunikat);
  await expect(okno).toContainText('Dawka podawana (mg/tydzień)');
  await okno.locator('[data-gh-field="masa"]').fill('22');
  await expect(podpowiedzDawki).toHaveText(komunikat);
  await dawka.fill('4.9');
  await expect(podpowiedzDawki).not.toHaveText(komunikat);
  await expect(podpowiedzDawki).toHaveText('Dla 22,0 kg to 0,223 mg/kg/tydz. Rodzaj sprawdzany według wieku punktu.');
  expect(await modul(page)).toEqual([P1, P2]);

  // Lista bez punktów (np. ostatni usunięty w Karcie): przycisku przy wierszu nie ma (w Starcie i w natywnej karcie).
  await zamknijOknoPunktu(page, okno);
  await page.evaluate(() => window.VildaGhPunkty.zapisz([]));
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('.gh-z-wiersza-btn')).toHaveCount(0);
  dialog = await wrocDoPomiarow(page);
  await expect(dialog.getByRole('button', { name: DODAJ, exact: true })).toHaveCount(0);
  expect(await modul(page)).toEqual([]);
});

// P-GH-PUNKT-Z-WIERSZA-ZGODNOSC (recenzja #582, P2). Panel i komunikat „Zapisano…” dotyczą pacjenta, przy którym
// powstały. Przed poprawką komunikat o punkcie pacjenta A zostawał nad kartą pacjenta B. Trzy drogi, każda w osobnym
// teście i bez pozostałych (znacznik pacjenta karty sprawdzany wprost), żeby każdy mechanizm miał własnego strażnika.
const znacznik = (page) => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId') || window._vildaCurrentPatientId || null);

// Ta sama anonimowa pacjentka i ten sam wiersz co w starym formularzu. Pomiary lekarz wprowadza w Szybkiej ścieżce
// i w oknie Dane i pomiary. 5a (E5 8, R-01): bez otwartej wizyty punktu ze Startu nie dodasz — przycisk przy wierszu
// ręcznym jest nieaktywny z dymkiem, a jego uruchomienie pokazuje tylko dymek (bez okna Karty i bez panelu D8).
async function wierszWSzybkiejSciezce(page) {
  await zaloguj(page);
  await readyForPatient(page);
  await page.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await page.locator('#lastName').fill('Fikcyjna');
  await page.locator('#firstName').fill('Zofia');
  await page.locator('#sex').selectOption('F');
  for (const [id, value] of Object.entries({ age: '9', ageMonths: '6', height: '131.2', weight: '30.4' })) {
    await page.locator('#' + id).fill(value);
  }
  await page.locator('#weight').blur();
  expect(await znacznik(page)).toBeNull();
  // The blank rapid form completes an async clear. The synthetic points
  // belong to the new form and must reach its live GH import, as in DocPro.
  await page.waitForFunction(() => !window.isGhAdvancedImportSuppressed()
    && !window.VildaPersistence.isAutosaveSuppressed());
  const acknowledged = await page.evaluate(points => {
    const receipt = window.VildaGhPunkty.zapisz(points);
    window.importTherapyPointsToAdvancedGrowth();
    return receipt.modul;
  }, [P1, P2]);
  expect(acknowledged).toBe(true);
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6']);
  let dialog = await otworzPomiaryWzrostu(page);
  await dialog.locator('[data-growth-add]').click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, value] of ['9', '0', '128.6', '29.1'].entries()) {
    await row.locator(`[data-growth-history-field="${i}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  dialog = await otworzPomiaryWzrostu(page);
  const dodajPunkt = dialog.getByRole('button', { name: DODAJ, exact: true });
  await nieaktywnyZDymkiem(dodajPunkt, BEZ_WIZYTY);
  await kliknijNieaktywny(page, dodajPunkt);
  await expect(dodajPunkt.locator('xpath=..')).toHaveClass(/\bis-tip-open\b/);
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(reczny(page).locator('.gh-z-wiersza-btn')).toBeDisabled();
  await expect(reczny(page).locator('.gh-z-wiersza-btn')).toHaveAttribute('title', TYLKO_KARTA);
  return dialog;
}

// 5a: w Szybkiej ścieżce edytora GH nie ma (nie ma czego zamykać). Odtworzenie stanu nie zmienia pacjenta ani listy
// punktów i nie otwiera niczego; zmiana właściciela danych (patient-loaded, state-restored) zamyka okno pomiarów od razu,
// w chwili zdarzenia, a persist-restored tylko je odświeża. Po każdym przycisk przy wierszu ręcznym jest nieaktywny z dymkiem.
test('Szybka ścieżka: odtworzenie stanu nie zmienia pacjenta ani punktów i nie otwiera edytora GH; przycisk GH nieaktywny z dymkiem', async ({ page }) => {
  test.setTimeout(180000);
  let dialog = await wierszWSzybkiejSciezce(page);
  for (const name of ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored']) {
    const zamyka = name !== 'vilda:persist-restored';
    const otwartePo = await page.evaluate(eventName => {
      document.dispatchEvent(new CustomEvent(eventName, { detail: { source: 'e2e' } }));
      return document.getElementById('vhomeGrowthDialog').open;
    }, name);
    expect(otwartePo, name).toBe(!zamyka);
    expect(await page.evaluate(() => Boolean(document.getElementById('ghZWierszaPanel'))), name).toBe(false);
    await expect(page.locator(DIALOG), name).toHaveCount(0);
    expect(await znacznik(page), name).toBeNull();
    expect(await modul(page), name).toEqual([P1, P2]);
    expect(await wiersze(page), name).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
    if (zamyka) dialog = await otworzPomiaryWzrostu(page);
    await nieaktywnyZDymkiem(dialog.getByRole('button', { name: DODAJ, exact: true }), BEZ_WIZYTY);
  }
});

test('Szybka ścieżka: zmiana samego identyfikatora w innej ramce nie otwiera edytora GH i nie dopisuje punktu', async ({ page }) => {
  test.setTimeout(180000);
  const dialog = await wierszWSzybkiejSciezce(page);
  await page.evaluate(() => {
    sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-b');
    window._vildaCurrentPatientId = 'gh-e2e-znacznik-a';
  });
  await zmienPomiarZrodlowy(page, '.adv-bone-age', '9');
  await expect(dialog.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await expect(reczny(page).locator('.gh-z-wiersza-btn')).toBeDisabled();
  expect(await modul(page)).toEqual([P1, P2]);
  expect(await page.evaluate(() => window.VildaVault.listPatients())).toEqual([]);
});

for (const save of [false, true]) {
  test(`Szybka ścieżka: ${save ? 'zapis pacjenta zachowuje punkty GH i wiersz ręczny tej samej osoby' : 'odrzucenie danych czyści anonimowy formularz bez komunikatu GH'}`, async ({ page }) => {
    test.setTimeout(180000);
    const dialog = await wierszWSzybkiejSciezce(page);
    // 5a: bez wizyty punktu z wiersza nie ma — lista punktów bez zmian.
    const points = await modul(page);
    expect(points).toEqual([P1, P2]);
    await dialog.getByRole('button', { name: 'Zamknij zaawansowane obliczenia wzrostowe' }).click();
    expect(await znacznik(page)).toBeNull();
    if (save) {
      await page.locator('#vhomeGabinetAnalysis').getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
      const receipt = page.locator('[data-rapid-receipt]');
      await expect(receipt).toContainText('Utworzono kartotekę i zapisano pierwszą wizytę.');
      await receipt.getByRole('button', { name: 'Otwórz kartę pacjenta' }).click();
      const snapshot = await page.evaluate(async () => {
        const [patient] = await window.VildaVault.listPatients();
        return (await window.VildaVault.getPatient(patient.patientId)).snapshots;
      });
      expect(snapshot).toHaveLength(1);
      expect(snapshot[0].payload.ghTherapyPoints).toEqual(points);
      expect(snapshot[0].payload.user).toMatchObject({ lastName: 'Fikcyjna', firstName: 'Zofia' });
      // Wiersz ręczny 9 l. 0 mies. zapisany w karcie zaawansowanej jako pomiar (nie punkt GH).
      expect(snapshot[0].payload.advanced.data.measurements
        .filter((r) => r.height === 128.6 && r.weight === 29.1 && !r.ghId && !r.ghSync)).toHaveLength(1);
    } else {
      page.once('dialog', async prompt => {
        expect(prompt.message()).toContain('odrzucić niezapisane dane');
        await prompt.accept();
      });
      await page.locator('#gbEntryHeader').getByRole('button', { name: 'Start' }).click();
      await expect(page.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible();
      await expect(page.locator('#lastName')).toHaveValue('');
      await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
      expect(await znacznik(page)).toBeNull();
      expect(await page.evaluate(() => window.VildaVault.listPatients())).toEqual([]);
    }
  });
}

const przedGabinetem = test.extend({ baseURL: withPreviousHomeRelease });

przedGabinetem('Cofnięcie wydania — zmiana pacjenta (1/3): odtworzenie stanu karty zamyka otwarty panel; zapis nie powstaje', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  expect(await znacznik(page)).toBeNull();
  // vilda:patient-loaded najpierw: wcześniejsze zdarzenia uruchamiają w innych modułach opóźnioną przebudowę wierszy,
  // która zamknęłaby panel niezależnie od nasłuchu tego modułu (test przepuszczałby jego usunięcie).
  for (const zdarzenie of ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored']) {
    await expect(reczny(page).locator('.gh-z-wiersza-btn')).toBeEnabled();
    await reczny(page).locator('.gh-z-wiersza-btn').click();
    await page.fill('#ghZWierszaDawka', '0.9');
    // Bez patientId: znacznik pacjenta się nie zmienia, więc panel zamyka samo zdarzenie — od razu, w chwili
    // zdarzenia (inne moduły przebudowują wiersze dopiero po kilku sekundach i to też zamknęłoby panel).
    const otwartyPo = await page.evaluate((n) => {
      document.dispatchEvent(new CustomEvent(n, { detail: { source: 'e2e' } }));
      return Boolean(document.getElementById('ghZWierszaPanel'));
    }, zdarzenie);
    expect(otwartyPo, zdarzenie).toBe(false);
    expect(await znacznik(page), zdarzenie).toBeNull();
  }
  expect(await modul(page)).toEqual([P1, P2]);
});

// Inna ramka powłoki, wczytując pacjenta, zmienia tylko WSPÓLNY sessionStorage.vildaCurrentPatientId; pamięć tej ramki
// (_vildaCurrentPatientId) zostaje stara (vilda_panel_pacjent.js). Test zmienia więc wyłącznie wspólny znacznik
// (uwaga recenzji do #590: wcześniej zmieniał pamięć okna, a moduł czytał ją pierwszą i prawdziwej zmiany nie widział).
przedGabinetem('Cofnięcie wydania — zmiana pacjenta (2/3): inny znacznik pacjenta karty bez zdarzenia (zmiana w innej ramce) zamyka panel i komunikat', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.evaluate(() => { sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-b'); window._vildaCurrentPatientId = 'gh-e2e-znacznik-a'; });
  await reczny(page).locator('.adv-bone-age').fill('9');
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  expect(await modul(page)).toEqual([P1, P2]);

  // Zapis przy znaczniku B, komunikat; potem znacznik C i zmiana w karcie („Dodaj kolejny pomiar”) — komunikat znika.
  await reczny(page).locator('.adv-bone-age').fill('');
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  await page.waitForTimeout(500);
  await expect(page.locator('#ghZWierszaStatus'), 'ten sam pacjent: komunikat zostaje').toHaveText(ZAPISANO);
  await page.evaluate(() => { sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-c'); });
  await page.click('#advAddMeasurementBtn');
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
});

przedGabinetem('Cofnięcie wydania — zmiana pacjenta (3/3): „Wyczyść wszystkie pola” na Start usuwa komunikat „Zapisano…”', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  expect(await znacznik(page)).toBeNull();
  // W czasie przywracania sesji „Wyczyść” odmawia z komunikatem „Spróbuj ponownie za chwilę”.
  await page.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending());
  await page.click('#clearAllDataBtn');
  const straznik = page.locator('.vug-btn.vug-danger');
  if (await straznik.isVisible({ timeout: 2000 }).catch(() => false)) await straznik.click();
  await expect(page.locator('#lastName')).toHaveValue('');
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
  expect(await znacznik(page), 'pacjent bez sejfu: znacznik pusty także po „Wyczyść”').toBeNull();
});

// Uwaga z przeglądu: „Zapisz dane” wysyła vilda:patient-loaded (source: 'save') i przy pierwszym zapisie zmienia
// znacznik pacjenta z pustego na id. To ten sam pacjent — panel z wpisaną dawką i komunikat „Zapisano…” zostają.
przedGabinetem('Cofnięcie wydania — „Zapisz dane” bieżącego pacjenta nie zamyka panelu ani komunikatu (ten sam pacjent)', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  expect(await znacznik(page)).toBeNull();
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  // Panel jest aktywny także w ostatnich klatkach odtwarzania sesji.
  // Zachowanie po zapisie sprawdzamy, gdy aplikacja pozwala już zapisać.
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await page.evaluate(() => window.VildaDataImportExport.saveUserData({}));
  await expect.poll(() => znacznik(page), { message: 'pierwszy zapis nadaje pacjentowi znacznik', timeout: 15000 }).not.toBeNull();
  await page.locator('#advMeasurements .measure-row[data-gh-id] .adv-bone-age').first().dispatchEvent('input');
  await page.waitForTimeout(500);
  await expect(page.locator('#ghZWierszaPanel')).toBeVisible();
  await expect(page.locator('#ghZWierszaDawka')).toHaveValue('0.9');

  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await page.evaluate(() => window.VildaDataImportExport.saveUserData({}));
  await page.waitForTimeout(1500);
  await page.click('#advAddMeasurementBtn');
  await page.waitForTimeout(300);
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
});

// Okno blokady mostka po 5a: punkt zapisany w Karcie w czasie blokady importu mostka jest na liście od razu, a wizyta
// zapisuje się dopiero po końcu okna (Karta czeka na most). Okno 4 s — krótsze niż limit gotowości zapisu wizyty Karty
// (8 s); przy dłuższym Karta kończy komunikatem „wizyty nie zapisano” (zob. raport). Poprawka D (5A13 4): wiersz ręczny
// 9 l. 0 mies. znika w kroku zapisu punktu (punkt już na liście, mostek jeszcze zablokowany), wiersz punktu GH 9 l. 0 mies.
// dochodzi po końcu okna, a wizyta zapisuje się raz — już z wierszem punktu (pomiar raz). F5 zachowuje stan.
test('okno blokady mostka: punkt z Karty jest na liście od razu, wizyta zapisuje się po końcu okna; F5 zachowuje stan', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const przed = await stanWizyty(page, patientId);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(page);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  // Obserwator w stronie: chwile, w których punkt trafia na listę modułu, linia stanu Karty pokazuje „Zapisywanie
  // wizyty…” i wizyta się zapisuje (rewizja +1), oraz kolejne teksty tej linii. Okno blokady zaczyna się w chwili
  // kliknięcia „Zapisz punkt” (nasłuch w fazie przechwytywania, przed obsługą Karty), więc wynik nie zależy
  // od obciążenia maszyny — pod obciążeniem odczyty z testu mogłyby przypaść już po końcu okna.
  await page.evaluate(({ id, rewizja, blok, przedN }) => {
    const m = { koniec: null, punkt: null, zapisywanie: null, zapis: null, statusy: [], wierszePrzyPunkcie: null, wierszePrzyZapisie: null };
    // Wiersze karty zaawansowanej jak `wiersze` w teście (bez pustego wiersza do wpisania pomiaru).
    const wiersze = () => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
      .filter((r) => r.getAttribute('data-gh-id') || ['.adv-age-years', '.adv-height', '.adv-weight'].some((s) => r.querySelector(s).value !== ''))
      .map((r) => `${r.getAttribute('data-gh-id') ? 'GH' : 'ręczny'} ${r.querySelector('.adv-age-years').value}/${r.querySelector('.adv-age-months').value}`).sort();
    window.__e2eMostek = m;
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || m.koniec != null || b.textContent.trim() !== 'Zapisz punkt') return;
      m.koniec = Date.now() + 4000;
      window.__vildaSuppressGhAdvancedImportUntil = m.koniec;
    }, true);
    const krok = () => {
      const s = window.VildaHomeEncounter.state(id);
      const tekst = document.querySelector(`${blok} .vpt-ghp-status`)?.textContent || '';
      if (tekst && m.statusy[m.statusy.length - 1] !== tekst) m.statusy.push(tekst);
      if (tekst === 'Zapisywanie wizyty…' && m.zapisywanie == null) m.zapisywanie = Date.now();
      const lista = window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []) || [];
      if (lista.length > przedN && m.punkt == null) { m.punkt = Date.now(); m.wierszePrzyPunkcie = wiersze(); }
      if (s && s.revision > rewizja && m.zapis == null) { m.zapis = Date.now(); m.wierszePrzyZapisie = wiersze(); }
      if (m.zapis == null || Date.now() < m.zapis + 2000) setTimeout(krok, 25);
    };
    krok();
  }, { id: patientId, rewizja: przed.revision, blok: BLOCK, przedN: 2 });
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0);
  const lista = await modul(page);
  expect(lista.slice(0, 2)).toEqual([P1, P2]);
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 29.1, height: 128.6, doseAbs: 0.9 });
  await expect(statusKarty(page)).toHaveText(zapisanoKarta('9 l. 0 mies.'), { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => window.__e2eMostek.statusy))
    .toEqual(['Zapisywanie wizyty…', zapisanoKarta('9 l. 0 mies.')]);
  const mostek = await page.evaluate(() => window.__e2eMostek);
  expect(mostek.koniec, 'okno blokady zaczęło się przy „Zapisz punkt”').not.toBeNull();
  expect(mostek.punkt, 'punkt trafił na listę').not.toBeNull();
  expect(mostek.punkt, 'punkt jest na liście od razu — jeszcze w oknie blokady').toBeLessThan(mostek.koniec);
  expect(mostek.zapisywanie, '„Zapisywanie wizyty…” pojawia się jeszcze w oknie blokady').not.toBeNull();
  expect(mostek.zapisywanie).toBeLessThan(mostek.koniec);
  expect(mostek.zapis, 'wizyta się zapisała').not.toBeNull();
  expect(mostek.zapis, 'wizyta zapisuje się dopiero po końcu okna').toBeGreaterThanOrEqual(mostek.koniec);
  // Poprawka D: w chwili zapisu punktu wiersza ręcznego już nie ma, a wiersza punktu jeszcze nie (mostek zablokowany);
  // wizyta zapisuje się z wierszem punktu GH 9 l. 0 mies.
  expect(mostek.wierszePrzyPunkcie).toEqual(['GH 8/0', 'GH 8/6']);
  expect(mostek.wierszePrzyZapisie).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
  expect(await stanWizyty(page, patientId)).toMatchObject({ visitId: przed.visitId, revision: przed.revision + 1 });
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
  await sprawdzZapisWizyty(page, patientId, przed, lista);

  // F5: wizyta z punktem po ponownym otwarciu.
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore', przed.visitId);
  await expect.poll(() => modul(page), { timeout: 10000 }).toEqual(lista);
  await expect.poll(() => wiersze(page), { timeout: 10000 }).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
});

test('powłoka: punkt zapisany w Karcie z wiersza na Start jest w tabeli monitora w DocPro (tylko do odczytu)', async ({ page }) => {
  test.setTimeout(240_000);
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  let dialog = await pomiaryWGabinecie(start);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(start);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0);
  await expect(statusKarty(start)).toHaveText(zapisanoKarta('9 l. 0 mies.'), { timeout: 30_000 });
  const id = (await start.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []))).at(-1).id;
  await expect.poll(() => punktyKarty(start)).toEqual([String(id), P2.id, P1.id]);

  // 5a (E5 7): wiersz punktu GH na Start prowadzi do Karty pacjenta („Zobacz w Karcie pacjenta”, wiersz podświetlony),
  // nie do DocPro.
  dialog = await wrocDoPomiarow(start);
  await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(0);
  const wpisy = dialog.locator('tbody.vhome-growth-entry');
  const idx = await wpisy.evaluateAll(list => list.findIndex(body =>
    body.querySelector('[data-growth-history-field="0"]')?.value === '8' && body.querySelector('[data-growth-history-field="1"]')?.value === '6'));
  expect(idx).toBeGreaterThanOrEqual(0);
  await wpisy.nth(idx).getByRole('button', { name: ZOBACZ, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveAttribute('data-gh-point-id', P2.id);
  // E5 7 i 9: Karta na „Punktach leczenia”, fokus na wierszu punktu (jak skok z notatki).
  await expect(ghTab(start, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => start.evaluate(() => document.activeElement?.dataset?.ghPointId || null)).toBe(P2.id);

  // DocPro z menu powłoki: punkt w tabeli monitora, monitor tylko do odczytu (5a, E5 3–4).
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('link', { name: 'DocPro', exact: true }).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await shellFrame(page, 'DocPro');
  await expect.poll(() => docpro.evaluate(() => Array.from(document.querySelectorAll('#ghTherapyTbody .edit-gh-pt-btn'))
    .map((b) => b.getAttribute('data-id'))), { timeout: 30000 }).toEqual([P1.id, P2.id, String(id)]);
  await expect(docpro.locator('#ghTherapyMonitorCard.gh-odczyt')).toHaveCount(1);
  expect(await docpro.locator('#ghTherapyTbody .edit-gh-pt-btn').evaluateAll((l) => l.map((b) => b.getAttribute('aria-disabled'))))
    .toEqual(['true', 'true', 'true']);
});

// Prawdziwa ścieżka powłoki (uwaga recenzji do #590) po 5a: okno „Dodaj punkt wsteczny” Karty otwarte z wiersza na Start
// (z wpisaną dawką), w DocPro lekarz wczytuje innego pacjenta (zapisanego w sejfie), potem wraca na Start — okna
// z pomiarem poprzedniego pacjenta już nie ma, a lista punktów GH nowego pacjenta nie ma punktu z okna.
test('powłoka: wczytanie innego pacjenta w DocPro przy otwartym oknie punktu z wiersza na Start — po powrocie okna nie ma', async ({ page }) => {
  test.setTimeout(240_000);
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const idB = await start.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Fikcyjny Drugi', user: { lastName: 'Fikcyjny', firstName: 'Drugi', sex: 'M', age: 11, ageMonths: 0, height: 140, weight: 33 },
  }, { dedup: false })).patientId);
  const dialog = await pomiaryWGabinecie(start);
  await dialog.getByRole('button', { name: DODAJ, exact: true }).click();
  const okno = await oknoPunktuZWiersza(start);
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');

  const menu = await visibleChromeMenu(page);
  await menu.getByRole('link', { name: 'DocPro', exact: true }).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.getByRole('button', { name: 'Potwierdzam', exact: true });
  if (await confirmation.isVisible()) await confirmation.click();
  // The directory invoked from DocPro presents the new patient's chart in
  // Start. A pending GH dose from the previous visit may never follow it.
  await openPatientOverview(start, idB);
  await expect(page).toHaveURL(/#\/start$/);
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idB);
  await expect.poll(() => start.evaluate((sel) => Boolean(document.querySelector(sel)), DIALOG), { timeout: 20000 }).toBe(false);
  expect(await start.evaluate(() => Boolean(document.getElementById('ghZWierszaPanel')))).toBe(false);
  expect(await start.evaluate(() => (window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []) || []).length)).toBe(0);
});

// 5a (E5 3–4): formularz wsteczny monitora w DocPro (ghOpenRetroForm) działa tylko w trybie edycji DocPro (droga cofnięcia
// do 5b); test porównuje dane programów z kartą leczenia i z monitorem, więc biegnie w trybie edycji.
test.describe('monitor GH w DocPro w trybie edycji (droga cofnięcia 5a)', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('VildaGhProgramyDane = programy karty leczenia (kolejność, etykiety) i preparaty programu w monitorze (DocPro)', async ({ page }) => {
    test.setTimeout(150_000);
    await zaloguj(page, '/docpro.html');
    await page.waitForFunction(() => typeof window.ghOpenRetroForm === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const wynik = await page.evaluate(async () => {
      const wczytaj = (src) => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = zle; document.head.appendChild(s); });
      if (!window.VildaGhProgramyDane) await wczytaj('vilda_gh_programy_dane.js');
      window.vildaGhIgfPersistApi.ensureMounted();
      window.ghOpenRetroForm();
      const prog = document.getElementById('therProg');
      const karta = Array.from(prog.options).map((o) => ({ kod: o.value, etykieta: o.textContent }));
      const monitor = {};
      const retro = document.getElementById('ghRetroProg');
      for (const o of Array.from(retro.options)) {
        retro.value = o.value;
        window.ghRetroProgramChanged();
        monitor[o.value] = Array.from(document.getElementById('ghRetroDrug').options).map((x) => x.value).filter(Boolean);
      }
      const dane = window.VildaGhProgramyDane.programy;
      return {
        karta, monitor,
        dane: dane.map((p) => ({ kod: p.kod, etykieta: p.etykieta })),
        danePreparaty: Object.fromEntries(dane.map((p) => [p.kod, p.preparaty.slice()])),
      };
    });
    expect(wynik.dane).toEqual(wynik.karta);
    expect(wynik.danePreparaty).toEqual(wynik.monitor);
  });
});
