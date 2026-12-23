import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { wczytajHistorieGh } from '../support/gabinet-gh-wzrost.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

// P-WZRASTANIE-PRZEBUDOWA — wczytanie pacjentki leczonej hormonem wzrostu nie przebudowuje
// tabeli historii w kółko (2026-10-12, zgłoszenie właściciela).
//
// Zgłoszenie: u pacjentki leczonej GH „Wczytaj tego pacjenta" → „Odtwórz zapis" trwało
// znacząco dłużej niż u innych pacjentów; „Nowy pomiar" działał prawidłowo.
//
// Przyczyna (zmierzona): moduł podstawowego wzrastania (growth-basic-module.js) przy każdym
// przeliczeniu porównuje „podpis" swojej historii z podpisem z ostatniej synchronizacji.
// Bieżącą historię podpisywał po posortowaniu wg wieku, a zapamiętaną — w kolejności wierszy.
// Punkty terapii GH mostek dopisuje na KOŃCU tabeli karty zaawansowanej, więc wystarczy jeden
// ręczny pomiar późniejszy niż pierwszy punkt terapii (albo bieżąca wizyta przeniesiona do
// historii), żeby podpisy nigdy się nie zgadzały. Wtedy każde przeliczenie karty podstawowej
// (każde zdarzenie w polach wieku, wzrostu, masy i płci, a „Odtwórz zapis" wysyła ich wiele)
// czyściło tabelę zaawansowaną i budowało ją od nowa, a każdy dodany wiersz wywoływał pełne
// przeliczenie karty zaawansowanej (z kartą spożycia i podsumowaniem). Koszt rósł z kwadratem
// liczby wierszy: 40 punktów GH i 10 pomiarów ręcznych — ok. 13 s zablokowanej strony.
//
// Strażnik liczy wywołania, nie mierzy czasu (czas zależy od maszyny). Oczekiwania:
//   * liczba pełnych przeliczeń nie zależy od liczby wierszy historii;
//   * tabela po wczytaniu jest taka sama jak przed zapisem (kolejność, wartości, znaczniki GH).
// Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });


// Pomiary ręczne (miesiące życia) — ostatni (110) leży w trakcie terapii, jak wizyta kontrolna
// wpisana ręcznie. Punkty terapii GH co 3 miesiące od 8. roku życia.
const RECZNE = [60, 66, 72, 78, 84, 90, 110];
const PUNKTY_GH = Array.from({ length: 12 }, (_, k) => {
  const m = 96 + 3 * k;
  return {
    id: `gh-e2e-przebudowa-${k}`, ageYears: Math.floor(m / 12), ageMonths: m % 12,
    height: Number((75.3 + m * 0.45).toFixed(1)), weight: Number((8 + m * 0.17).toFixed(1)), type: 'gh',
  };
});
const WIERSZY = RECZNE.length + PUNKTY_GH.length;


function pomiaryReczne() {
  return RECZNE.map(ageMonths => ({
    ageMonths, height: Number((75 + ageMonths * 0.45).toFixed(1)), weight: Number((8 + ageMonths * 0.17).toFixed(1)),
  }));
}

async function policzPacjentke(page, { pozneWlaczenieTrybuLekarza = false } = {}) {
  const id = await wczytajHistorieGh(page, {
    lastName: 'Probna', firstName: 'Celina', age: 12, ageMonths: 0, sex: 'F', height: 140.5, weight: 33.5,
  }, pomiaryReczne(), []);
  // Najpierw istnieje historia ręczna, dopiero później monitor dopisuje punkty.
  // Odtworzenie obu list naraz już porządkuje je według wieku i omija regresję.
  await page.waitForFunction(() => Number(window.__vildaSuppressGhAdvancedImportUntil || 0) <= Date.now());
  const historia = await page.evaluate(async ({ punkty, opoznijTryb }) => {
    const tryb = document.getElementById('resultsModeToggle');
    if (opoznijTryb && tryb.checked) {
      tryb.checked = false;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const zapis = window.VildaGhPunkty.zapisz(punkty);
    if (!zapis.modul) throw new Error('Monitor GH nie zapisał listy punktów');
    await window.importTherapyPointsToAdvancedGrowth();
    const stan = { lekarski: window.professionalMode, podstawowe: !!document.querySelector('#basicGrowthMeasurements'),
      reczne: document.querySelectorAll('#advMeasurements .measure-row:not([data-gh-id])').length,
      punkty: document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length };
    if (opoznijTryb) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return { przed: stan, po: document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length };
  }, { punkty: PUNKTY_GH, opoznijTryb: pozneWlaczenieTrybuLekarza });
  if (pozneWlaczenieTrybuLekarza) {
    expect(historia.przed).toEqual({ lekarski: false, podstawowe: false, reczne: RECZNE.length, punkty: PUNKTY_GH.length });
    expect(historia.po, 'Natywne włączenie wyników lekarskich zachowuje wszystkie wiersze GH').toBe(PUNKTY_GH.length);
    // To samo natywne zdarzenie wysyła Gabinet po potwierdzeniu dostępu.
    // Odczyt w tym samym wywołaniu rozróżnia utratę wierszy od późnego renderu.
    await page.waitForFunction(() => window.professionalMode === true && document.getElementById('resultsModeToggle').checked);
  }
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(PUNKTY_GH.length);
  return id;
}

// Fikcyjne dane wchodzą do poprzedniej aplikacji, która oblicza tabelę,
// zapisuje wizytę swoim przyciskiem i szyfruje ją swoim eksporterem.
async function eksportPoprzedniejWersji(browser, adres, chwila, haslo) {
  const context = await browser.newContext({ baseURL: adres, serviceWorkers: 'block' });
  try {
    const old = await context.newPage();
    const poprzedniaWizyta = new Date(chwila);
    poprzedniaWizyta.setUTCMonth(poprzedniaWizyta.getUTCMonth() - 1);
    await old.clock.install({ time: poprzedniaWizyta });
    await old.clock.resume();
    await fixturePreferences(old);
    await old.goto('/index.html');
    await old.waitForFunction(() => Boolean(window.VildaVault));
    await old.evaluate(password => window.VildaVault.createUser(password, { label: 'E2E', iterations: 10000 }), haslo);
    await old.reload();
    await readyForPatient(old);
    await old.locator('#lastName').fill('Probna');
    await old.locator('#firstName').fill('Celina');
    await old.locator('#sex').selectOption('F');
    await old.locator('#age').fill('12');
    await old.locator('#ageMonths').fill('0');
    await old.locator('#height').fill('140.5');
    await old.locator('#weight').fill('33.5');
    await old.locator('#weight').blur();
    const zaawansowane = old.locator('#advancedGrowthForm');
    if (!await zaawansowane.isVisible()) await old.locator('#toggleAdvancedGrowth').click();
    await expect(zaawansowane).toBeVisible();
    await old.evaluate(({ measurements, points }) => {
      measurements.forEach((measurement, index) => {
        if (index > 0) window.addAdvMeasurementRow();
        const row = [...document.querySelectorAll('#advMeasurements .measure-row')].at(-1);
        const values = { '.adv-age-years': Math.floor(measurement.ageMonths / 12),
          '.adv-age-months': measurement.ageMonths % 12, '.adv-height': measurement.height, '.adv-weight': measurement.weight };
        for (const [field, value] of Object.entries(values)) {
          const input = row.querySelector(field);
          input.value = String(value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      window.calculateGrowthAdvanced();
      window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', points, { force: true });
      window.ghTherapyPoints = points;
      window.importTherapyPointsToAdvancedGrowth();
    }, { measurements: pomiaryReczne(), points: PUNKTY_GH });
    await expect(old.locator('#advMeasurements [data-gh-id]')).toHaveCount(PUNKTY_GH.length);
    await old.locator('#saveDataBtnSidebar').click();
    await expect.poll(() => old.evaluate(async () => (await window.VildaVault.listPatients()).length),
      { timeout: 30_000, message: 'Starszy sejf potwierdził zapis jednej pacjentki przed eksportem' }).toBe(1);
    return await old.evaluate(async () => {
      const [{ patientId }] = await window.VildaVault.listPatients();
      return JSON.stringify(await window.VildaVault.exportPatientEnvelope(patientId));
    });
  } finally { await context.close(); }
}

// Tabela karty zaawansowanej: [miesiące, wzrost, masa, znacznik GH] w kolejności wierszy.
// Wartości jako liczby: pole wpisane „102.0” wraca z zapisu jako „102”.
const tabela = (page) => page.evaluate(() => Array.from(
  document.querySelectorAll('#advMeasurements .measure-row'),
).map((w) => {
  const v = (s) => w.querySelector(s)?.value ?? '';
  const m = (Number(v('.adv-age-years')) || 0) * 12 + (Number(v('.adv-age-months')) || 0);
  const liczba = (s) => (v(s) === '' ? null : Number(v(s)));
  return [m, liczba('.adv-height'), liczba('.adv-weight'), w.getAttribute('data-gh-id') || ''];
}));

// Licznik pełnych przeliczeń karty zaawansowanej i dodań wierszy jej historii. Wywołania
// wewnętrzne (app.js, moduły kart) idą przez globalne nazwy, więc obudowa je widzi.
async function wlaczLicznik(page, patientId = null) {
  // Po poprzednim zapisie lub otwarciu karty custom-fixes rozsyła po
  // 3,2 s „change” m.in. dla lat i miesięcy. Dokończ tamten cykl przed
  // pomiarem. Od kliknięcia do końca odtwarzania liczymy wszystkie wywołania.
  await page.clock.fastForward(3500);
  await page.evaluate(id => {
    window.__liczPrzebudowy = { przeliczenia: 0, wiersze: 0 };
    if (id) {
      // W tym samym punkcie PR 1 wyświetlał przyciski „Odtwórz zapis” i „Nowy pomiar”.
      // Gabinet sam przekazuje wybór po przygotowaniu danych tej osoby.
      window.__liczPrzygotowanie = null;
      function pacjentWczytany(event) {
        if (event.detail?.patientId !== id) return;
        document.removeEventListener('vilda:patient-loaded', pacjentWczytany, true);
        window.__liczPrzygotowanie = window.__liczPrzebudowy;
        window.__liczPrzebudowy = { przeliczenia: 0, wiersze: 0 };
      }
      document.addEventListener('vilda:patient-loaded', pacjentWczytany, true);
    }
    if (window.__liczPrzebudowyZalozony) return;
    window.__liczPrzebudowyZalozony = true;
    const dodaj = window.addAdvMeasurementRow;
    window.addAdvMeasurementRow = function () {
      window.__liczPrzebudowy.wiersze += 1;
      return dodaj.apply(this, arguments);
    };
    const przelicz = window.calculateGrowthAdvanced;
    window.calculateGrowthAdvanced = function () {
      window.__liczPrzebudowy.przeliczenia += 1;
      return przelicz.apply(this, arguments);
    };
  }, patientId);
}

async function odczytajWybor(page) {
  const [przygotowanie, wybor] = await page.evaluate(() => [window.__liczPrzygotowanie, window.__liczPrzebudowy]);
  expect(przygotowanie, 'natywny wybór dotyczył żądanej osoby').toBeTruthy();
  expect(przygotowanie.przeliczenia, 'przygotowanie historii do wyboru').toBeLessThanOrEqual(6);
  // Wczytanie danych wizyty najpierw odtwarza wiersze ręczne bez przeliczania, a po
  // wczytaniu ustawień odświeża je i dołącza każdy punkt terapii tylko raz.
  expect(przygotowanie.wiersze).toBeLessThanOrEqual(WIERSZY + RECZNE.length);
  return wybor;
}

test.describe('Pacjentka leczona GH: wczytanie nie przebudowuje historii w kółko', () => {
  test('„Odtwórz zapis" i „Nowy pomiar": przeliczeń nie przybywa z liczbą wierszy, tabela bez zmian', async ({ page }) => {
    test.setTimeout(120_000);
    await createFictionalAccount(page);
    const pid = await policzPacjentke(page, { pozneWlaczenieTrybuLekarza: true });
    const przedZapisem = await tabela(page);
    expect(przedZapisem.length).toBe(WIERSZY);
    expect(przedZapisem.map((w) => w[0]), 'punkty terapii stoją za pomiarami ręcznymi, kolejność nie jest chronologiczna')
      .toEqual([...RECZNE, ...PUNKTY_GH.map((p) => p.ageYears * 12 + p.ageMonths)]);

    const zapis = await saveVisit(page, page, pid);
    expect(zapis.payload.ghTherapyPoints.map(p => p.id)).toEqual(PUNKTY_GH.map(p => p.id));
    expect(zapis.payload.advanced.data.measurements.map(p => p.ageMonths)).toEqual(RECZNE);

    // --- „Odtwórz zapis" ---
    await openPatientOverview(page, pid);
    await wlaczLicznik(page, pid);
    await openVisitAnalysis(page, 'restore');
    await expect(page.locator('#height')).toHaveValue('140.5');
    // custom-fixes.js po „vilda:state-restored" odświeża pola po 3,2 s; to też przeliczenie
    // karty podstawowej, które dotąd przebudowywało tabelę. Czekamy, aż minie.
    await page.waitForTimeout(4500);
    const odtworz = await odczytajWybor(page);
    // Dotąd (audyt d0c1bda): 163 przeliczenia i 159 dodanych wierszy dla 19 wierszy historii.
    expect(odtworz.przeliczenia, 'pełne przeliczenia karty zaawansowanej po „Odtwórz zapis"').toBeLessThanOrEqual(6);
    expect(odtworz.wiersze, 'tabela budowana raz, nie przy każdym przeliczeniu').toBeLessThanOrEqual(WIERSZY);
    expect(await tabela(page), 'tabela po „Odtwórz zapis" jak przed zapisem').toEqual(przedZapisem);

    // --- „Nowy pomiar" ---
    await openPatientOverview(page, pid);
    await wlaczLicznik(page, pid);
    await openVisitAnalysis(page, 'new');
    await page.waitForTimeout(4500);
    const nowy = await odczytajWybor(page);
    // Dotąd: 108 przeliczeń i 108 dodanych wierszy (bieżąca wizyta trafia do historii przed
    // punktami terapii, więc kolejność też nie jest chronologiczna).
    expect(nowy.przeliczenia, 'pełne przeliczenia karty zaawansowanej po „Nowy pomiar"').toBeLessThanOrEqual(6);
    expect(nowy.wiersze).toBeLessThanOrEqual(WIERSZY + 1);
    const poNowym = await tabela(page);
    expect(poNowym.filter((w) => w[3]).length, 'punkty terapii zostają oznaczone').toBe(PUNKTY_GH.length);
    expect(poNowym.map((w) => w[0]), 'bieżąca wizyta (144 mies.) przechodzi do historii')
      .toEqual([...RECZNE, 144, ...PUNKTY_GH.map((p) => p.ageYears * 12 + p.ageMonths)]);
  });

  const zeStarszaWersja = test.extend({ poprzedniaWersja: withPreviousHomeRelease });
  zeStarszaWersja('migawka PR 1 z siedmioma pomiarami i dwunastoma punktami GH: odczyt, zapis korekty i nowy pomiar', async ({ page, browser, poprzedniaWersja, chwila }) => {
    test.setTimeout(180_000);
    const haslo = 'E2e#GhPrzeb!26a';
    const plik = await eksportPoprzedniejWersji(browser, poprzedniaWersja, chwila, haslo);
    await createFictionalAccount(page);
    await page.evaluate(() => window.VildaAuthUI.showImportPatientsFlow());
    const importer = page.locator('.vilda-auth-import');
    await importer.locator('input[type=file]').setInputFiles({ name: 'celina.wiw',
      mimeType: 'application/octet-stream', buffer: Buffer.from(plik) });
    await importer.locator('input[type=password]').fill(haslo);
    await importer.locator('input[type=checkbox]').first().check();
    // Kopia starszego wydania (PR 1) nie potwierdza spójności całej kopii: import pyta o zgodę (#1197, acceptBackupReview
    // w vilda_auth_ui.js) — lekarz rozpoznaje plik i potwierdza.
    const pytania = [];
    page.once('dialog', pytanie => { pytania.push(pytanie.message()); pytanie.accept(); });
    await importer.getByRole('button', { name: 'Importuj', exact: true }).click();
    await expect(importer).toContainText('Nowych zapisów: 1');
    expect(pytania).toHaveLength(1);
    expect(pytania[0]).toContain('Starszy format nie potwierdza, że wszystkie części kopii pochodzą z jednego eksportu.');
    const id = await page.evaluate(async () => (await window.VildaVault.listPatients())[0].patientId);
    const rekord = () => page.evaluate(id => window.VildaVault.getPatient(id), id);
    const original = (await rekord()).snapshots[0];
    expect(original.payload, 'Żaden z 19 potwierdzonych pomiarów nie wymaga pytania').not.toHaveProperty('growthHistoryReviewRequired');
    expect(original.payload.advanced.data.measurements.map(row => row.ageMonths)).toEqual(RECZNE);
    expect(original.payload.ghTherapyPoints.map(row => row.id)).toEqual(PUNKTY_GH.map(row => row.id));
    await page.reload({ waitUntil: 'load' });
    await readyForPatient(page);
    await openPatientOverview(page, id);
    await openVisitAnalysis(page, 'restore');
    const status = page.locator('#vildaHeaderSaveStatus');
    await expect(status).toHaveAttribute('data-save-state', 'saved');
    const przed = await tabela(page);
    expect(przed).toHaveLength(WIERSZY);
    const odczyt = await page.evaluate(() => {
      const dane = () => JSON.stringify([window.VildaPersistence.readMainSession(), window.advancedGrowthData,
        sessionStorage.getItem('vilda-save-ref-v1')]);
      const przed = dane();
      const decyzja = window.VildaSaveStatusIndicator.getCurrentDecision();
      return { gotowa: decyzja.ready, stan: decyzja.state, niezmienione: przed === dane() };
    });
    expect(odczyt).toEqual({ gotowa: true, stan: 'saved', niezmienione: true });
    expect(await tabela(page)).toEqual(przed);
    expect((await rekord()).snapshots).toEqual([original]);

    const wzrost = page.locator('#height');
    await expect(wzrost).toHaveValue('140.5');
    await wzrost.fill('141');
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    const korekta = await saveVisit(page, page, id);
    expect(korekta.payload.user.height).toBe(141);
    expect(korekta.payload.ghTherapyPoints).toEqual(original.payload.ghTherapyPoints);
    await openPatientOverview(page, id);
    await openVisitAnalysis(page, 'new');
    await page.locator('#age').fill('12');
    await page.locator('#ageMonths').fill('1');
    await wzrost.fill('142');
    await page.locator('#weight').fill('34');
    const nowy = await saveVisit(page, page, id);
    expect(nowy.payload.user).toMatchObject({ age: 12, ageMonths: 1, height: 142, weight: 34 });
    expect(nowy.payload.visit.clinicalDateISO).not.toBe(korekta.payload.visit.clinicalDateISO);
    expect(nowy.payload.visit.visitId).not.toBe(korekta.payload.visit.visitId);
    expect((await rekord()).snapshots.find(row => row.snapshotId === korekta.snapshotId)).toEqual(korekta);
  });

  // Dawne wywołanie nie może zastąpić ręcznych pomiarów PRO.
  test('PRO bez synchronizacji z Free zachowuje tabelę i znaczniki GH', async ({ page }) => {
    test.setTimeout(120_000);
    await createFictionalAccount(page);
    await policzPacjentke(page);
    const przed = await tabela(page);
    await wlaczLicznik(page);
    const wykonana = await page.evaluate(() => ({
      przekazano: Boolean(window.syncBasicGrowthRowsToAdvanced?.()),
      formularz: !!document.querySelector('#basicGrowthMeasurements'),
      dane: Object.hasOwn(window, 'basicGrowthData'),
    }));
    expect(wykonana).toEqual({przekazano: false, formularz: false, dane: false});
    const licznik = await page.evaluate(() => ({ ...window.__liczPrzebudowy }));
    expect(licznik.wiersze, 'brak przebudowy tabeli PRO').toBe(0);
    expect(licznik.przeliczenia, 'brak przeliczeń z Free').toBe(0);
    expect(await tabela(page), 'tabela po przebudowie jak przed nią').toEqual(przed);
  });
});
