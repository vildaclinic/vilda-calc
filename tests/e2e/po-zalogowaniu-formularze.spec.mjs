import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Formularze wypełniane z danych pacjenta po zimnym dokumencie (#1217) — PRAWDZIWE strony, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja (F5, przejście
// na stronę) zaczyna nowy dokument ZABLOKOWANY i bez pacjenta: skrypty startują na pustym formularzu,
// a wspólna sesja karty (VildaPersistence.readShared) jest wtedy pusta. Dopiero po zalogowaniu lekarza
// aplikacja odtwarza pracę karty: vilda:tab-work-restored ustawia pacjenta karty i wspólną sesję,
// a formularze Startu, DocPro i Klirensu wypełnia później odroczone odtworzenie sesji głównej.
// Nie ma przy tym vilda:patient-loaded ani vilda:state-restored, a vilda:persist-restored przychodzi
// jeszcze w zablokowanym dokumencie, bez pacjenta. Na audyt pacjent i wspólna sesja były w dokumencie
// od początku, więc moduły czytające je raz przy starcie widziały pacjenta.
//
// Ten plik przypina zachowanie z audyt po zimnym zalogowaniu:
//
//   1. userData.js na steroidy.html — pola „Masa ciała” i „Wzrost” dostają wartości pacjenta ze wspólnej
//      sesji (jak na audyt przy starcie strony). Bez poprawki zostawały puste: userData.js wypełnia pola
//      tylko raz, przy starcie zablokowanego dokumentu.
//   2. userData.js na Starcie, w DocPro i w Klirensie — te strony mają własne odtworzenie formularza
//      (sesja główna), więc po zalogowaniu mają dokładnie odtworzone wartości i stan „zapisane”, bez
//      „Niezapisane zmiany”. Ten test przechodzi także bez poprawki; pilnuje, żeby poprawka z punktu 1
//      nie wpisywała niczego przed odtworzeniem sesji głównej.
//   3. custom-fixes.js na samodzielnej homa-ir.html — sekcja dziecięca jest włączona, a wiek, płeć
//      i etap dojrzewania pochodzą od pacjentki (9 l., dziewczynka, Tanner 2 → „Pokwitanie”), więc
//      interpretacja HOMA-IR używa norm dziecięcych. Bez poprawki sekcja zostawała wyłączona, pola puste,
//      a wynik interpretowany normą dorosłych.
//   4. vilda_adv_history_collapse.js — zwinięta przez lekarza lista „Poprzednie pomiary” zostaje zwinięta
//      po zimnym zalogowaniu, a przełączenie jej w świeżym dokumencie zapisuje się pod pacjentem. Bez
//      poprawki lista otwierała się rozwinięta, a przełączenie ginęło przy następnej nawigacji.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część błędów
// kolejności zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie.
// Poprawki tylko uzupełniają PUSTE pola i widok po vilda:tab-work-restored: nie zapisują wizyty, nie oznaczają
// danych jako zmienionych, nie wczytują innego pacjenta i nie otwierają okien.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 4000;
// Dziewczynka 9 l., 131 cm, 27 kg, Tanner 2 (pokwitanie).
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Hania Formularzowa',
  user: { firstName: 'Hania Formularzowa', lastName: 'Fikcyjna', sex: 'F', age: 9, ageMonths: 0, height: 131, weight: 27, tannerStage: 2 },
};
const pomiary = wiersze => wiersze.map(([lata, wzrost, masa]) => ({ ageYears: lata, ageMonths: lata * 12, height: wzrost, weight: masa }));
// Ta sama pacjentka z trzema wcześniejszymi pomiarami w karcie zaawansowanej.
const PACJENTKA_Z_HISTORIA = {
  version: 1, name: 'Fikcyjna Ala Historyczna',
  user: { firstName: 'Ala Historyczna', lastName: 'Fikcyjna', sex: 'F', age: 9, ageMonths: 0, height: 131, weight: 27 },
  advanced: { data: { measurements: pomiary([[6, 113.8, 19.9], [7, 119.4, 22.1], [8, 124.6, 24.6], [9, 131, 27]]) } },
};

async function zalozIWczytaj(owner, rekord) {
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);
  await loadPatient(owner, patientId, 'restore');
  return patientId;
}

const pacjentKarty = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));

// Pełna nawigacja, kilka sekund na zablokowanym dokumencie, potem logowanie tego samego fikcyjnego konta.
async function wejdzIZaloguj(page, sciezka) {
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto(sciezka, { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    // Zablokowany dokument nie zna pacjenta.
    expect(await pacjentKarty(page)).toBeNull();
  });
}

const wartosci = (page, ids) => page.evaluate(lista => Object.fromEntries(lista.map(id => {
  const el = document.getElementById(id);
  return [id, el ? (el.type === 'checkbox' ? el.checked : el.value) : null];
})), ids);

test('Steroidy po zimnym zalogowaniu wpisują masę i wzrost pacjentki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await wejdzIZaloguj(page, '/steroidy.html');
  await expect.poll(() => pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => wartosci(page, ['weight', 'height']), { timeout: 15_000 }).toEqual({ weight: '27', height: '131' });
  // Uzupełnienie nie oznacza danych jako zmienionych i nie zmienia wspólnej sesji karty.
  await page.waitForTimeout(1500);
  await expect(page.locator('body')).not.toContainText('Niezapisane zmiany');
  expect(await page.evaluate(() => {
    const s = window.VildaPersistence.readShared({ ensurePersist: false }) || {};
    return { weight: String(s.weight), height: String(s.height) };
  })).toEqual({ weight: '27', height: '131' });
  expect(await wartosci(page, ['weight', 'height'])).toEqual({ weight: '27', height: '131' });

  // Uzupełnienie dotyczy tylko pustych pól: wartość wpisana przez lekarza zostaje przy ponownym zdarzeniu.
  await page.locator('#weight').fill('30');
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: {} }));
    document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: {} }));
  });
  await page.waitForTimeout(500);
  expect(await wartosci(page, ['weight', 'height'])).toEqual({ weight: '30', height: '131' });
});

test('Start, DocPro i Klirens po zimnym zalogowaniu mają odtworzone wartości i stan „zapisane”', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  for (const sciezka of ['/index.html', '/docpro.html', '/kalkulator-klirens.html']) {
    await wejdzIZaloguj(page, sciezka);
    await readyClearPage(page);
    await expect.poll(() => pacjentKarty(page), { message: sciezka }).toBe(patientId);
    await expect.poll(() => wartosci(page, ['age', 'sex', 'weight', 'height']), { message: sciezka, timeout: 15_000 })
      .toEqual({ age: '9', sex: 'F', weight: '27', height: '131' });
    // Chwila na ewentualne późne wpisy i zdarzenia po odtworzeniu: wartości i stan zapisu się nie zmieniają.
    await page.waitForTimeout(2000);
    expect(await wartosci(page, ['age', 'sex', 'weight', 'height']), sciezka)
      .toEqual({ age: '9', sex: 'F', weight: '27', height: '131' });
    expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getState()), sciezka).toBe('saved');
    await expect(page.locator('body'), sciezka).not.toContainText('Niezapisane zmiany');
  }
});

test('HOMA-IR po zimnym zalogowaniu wypełnia sekcję dziecięcą danymi pacjentki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await wejdzIZaloguj(page, '/homa-ir.html');
  await expect.poll(() => pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => wartosci(page, ['groupToggle', 'age', 'sex', 'stage']), { timeout: 15_000 })
    .toEqual({ groupToggle: true, age: '9', sex: 'girl', stage: 'pub' });
  // Lekarz wpisuje wyniki: interpretacja korzysta z norm dziecięcych (dziewczynki w okresie pokwitania).
  await page.locator('#glucose').fill('90');
  await page.locator('#insulin').fill('15');
  await expect(page.locator('#interp')).toContainText('Podwyższony (2.60 – 3.81)');
  // Ponowne zdarzenie odtworzenia pracy karty niczego nie czyści ani nie nadpisuje.
  await page.evaluate(userId => document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: { userId } })),
    await page.evaluate(() => window.VildaVault.getCurrentUser().userId));
  expect(await wartosci(page, ['groupToggle', 'age', 'sex', 'stage', 'glucose', 'insulin']))
    .toEqual({ groupToggle: true, age: '9', sex: 'girl', stage: 'pub', glucose: '90', insulin: '15' });
});

test.describe('„Poprzednie pomiary” w dotychczasowym widoku Startu', () => {
  // Natywna karta „Zaawansowane obliczenia wzrostowe” jest widoczna w dotychczasowym widoku (przełączniki
  // nowej strony głównej wyłączone, jak w próbie wycofania). W Gabinecie karta jest ukryta.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__VILDA_HOME_WORKSPACE_PREVIEW__', { value: false });
      Object.defineProperty(window, '__VILDA_HOME_GABINET_PREVIEW__', { value: false });
    });
  });

  async function pokazKarte(page) {
    await page.evaluate(() => {
      const tryb = document.getElementById('resultsModeToggle');
      if (tryb && !tryb.checked) {
        tryb.checked = true;
        tryb.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const karta = document.getElementById('advancedGrowthForm');
      const przycisk = document.getElementById('toggleAdvancedGrowth');
      if (karta && getComputedStyle(karta).display === 'none' && przycisk) przycisk.click();
    });
    await expect(page.locator('#advHistoryToggle')).toBeVisible();
  }

  const widok = page => page.evaluate(() => {
    const wiersze = [...document.querySelectorAll('#advMeasurements > .measure-row')];
    const ukryte = wiersze.filter(w => w.getAttribute('data-adv-history') === 'ukryty');
    return {
      stan: window.VildaAdvHistoryCollapse.stan(),
      rozwinieta: document.getElementById('advHistoryToggle').getAttribute('aria-expanded'),
      ukryte: ukryte.length,
      ukryteWidoczne: ukryte.filter(w => getComputedStyle(w).display !== 'none').length,
    };
  });
  const zapisanaZwinieta = (page, patientId) => page.evaluate(id => window.VildaAdvHistoryCollapse.__internals.czyZwiniety(
    window.VildaPersistence.readPreferenceJSON(window.VildaAdvHistoryCollapse.PREF_KEY, {}), id), patientId);

  test('zwinięta lista zostaje zwinięta po zimnym zalogowaniu, a przełączenie zapisuje się pod pacjentką', async ({ page, context }) => {
    page.on('dialog', dialog => dialog.accept());
    await openFictionalClearAccount(page, context, { pro: true });
    const patientId = await zalozIWczytaj(page, PACJENTKA_Z_HISTORIA);
    await pokazKarte(page);
    await page.locator('#advHistoryToggle').click();
    await expect.poll(() => widok(page)).toMatchObject({ stan: { zapisany: true, zwiniete: true }, rozwinieta: 'false', ukryteWidoczne: 0 });
    expect(await zapisanaZwinieta(page, patientId)).toBe(true);

    await wejdzIZaloguj(page, '/index.html');
    await readyClearPage(page);
    await expect.poll(() => pacjentKarty(page)).toBe(patientId);
    await pokazKarte(page);
    await expect.poll(() => widok(page), { timeout: 15_000 })
      .toEqual({ stan: { zapisany: true, zwiniete: true }, rozwinieta: 'false', ukryte: 3, ukryteWidoczne: 0 });

    // Rozwinięcie w świeżym dokumencie trafia do preferencji pacjentki i przetrwa kolejną nawigację.
    await page.locator('#advHistoryToggle').click();
    await expect.poll(() => widok(page)).toMatchObject({ stan: { zapisany: true, zwiniete: false }, rozwinieta: 'true' });
    expect(await zapisanaZwinieta(page, patientId)).toBe(false);
    expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');

    await wejdzIZaloguj(page, '/index.html');
    await readyClearPage(page);
    await pokazKarte(page);
    await expect.poll(() => widok(page), { timeout: 15_000 })
      .toMatchObject({ stan: { zapisany: true, zwiniete: false }, rozwinieta: 'true', ukryteWidoczne: 0 });
  });
});
