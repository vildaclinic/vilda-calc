import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-SPOZYCIE-F5 (docs/clinical/ALGORITHMS.md): zmiana masy lub wzrostu zeruje window.intakeHistory do końca
// opóźnionego obliczenia. Dane zebrane w tym czasie mają wiersze z tabeli „Szacowane spożycie energii”.
// Prawdziwy kolektor i prawdziwe moduły spożycia; dane wyłącznie fikcyjne.

const FIELDS = ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'];
const row = (values, { locked = false, uid } = {}) => ({
  dataset: { ...(locked ? { locked: 'true' } : {}), ...(uid ? { measurementUid: uid } : {}) },
  querySelector: selector => ({ value: String(values[FIELDS.indexOf(selector)] ?? '') }),
});
const OLDER = row([8, 0, 125, 25]);
const LATER = row([10, 6, 139.5, 33.4], { uid: 'fikcyjny-pomiar' });
// Tabela pokazuje jeszcze poprzednią masę; w formularzu jest już nowa.
const STALE_CURRENT = row([12, 3, 150, 40], { locked: true });
const point = (ageMonths, height, weight, extra) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...extra });
const HISTORY = [point(96, 125, 25), point(126, 139.5, 33.4, { uid: 'fikcyjny-pomiar' })];
const CURRENT = point(147, 150, 41);

function collectIntake(rows, { history = null, kcal = null, outdated = false, form = {}, pro = true, page = {} } = {}) {
  const values = { name: 'Fikcyjny Zenon', sex: 'M', age: '12', ageMonths: '3', height: '150', weight: '41', intakePal: '1.4', ...form };
  const element = id => ({ id, value: values[id] ?? '', style: {}, dataset: {}, tagName: 'INPUT', addEventListener() {},
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null, classList: { add() {}, remove() {}, contains: () => false } });
  const fields = new Map([...Object.keys(values), 'intakeMeasurements'].map(id => [id, element(id)]));
  const document = {
    readyState: 'loading', getElementById: id => fields.get(id) || null, querySelector: () => null,
    querySelectorAll: selector => selector === '#intakeMeasurements .measure-row-intake' ? rows : [],
    addEventListener() {}, dispatchEvent: () => true,
  };
  const win = {
    document, location: { pathname: '/index.html' }, addEventListener() {}, dispatchEvent: () => true,
    setTimeout: () => 0, clearTimeout() {}, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    VildaGrowthMode: { pro: () => pro, free: () => !pro },
    // Ten sam wynik daje app.js: tożsamość tylko w PRO i nigdy w wierszu bieżącego pomiaru.
    vildaIntakeObservationMetadata: item => pro && item.dataset.locked !== 'true' && item.dataset.measurementUid
      ? { uid: item.dataset.measurementUid } : {},
    intakeHistory: history, intakeEstimatedKcalPerDay: kcal,
    // Tak app.js oznacza wynik sprzed zmiany wiersza (debouncedIntakeCalc).
    ...(outdated ? { vildaOutdatedIntakeHistories: new WeakSet([history]) } : {}),
  };
  for (const file of ['vilda_estimated_intake.js', 'vilda_estimated_intake_runtime.js', 'vilda_data_import_export.js']) loadBrowserScript(file, win);
  Object.assign(win, page);
  const intake = win.collectUserData().intake;
  // Odczyt porównawczy (stan zapisu, zgodność sesji) widzi to samo co zapis.
  expect(win.VildaDataImportExport.captureCurrentUserDataReadOnly({}).intake).toEqual(intake);
  return JSON.parse(JSON.stringify({ history: intake.history, kcal: intake.estKcalPerDay }));
}
const collect = (rows, options) => {
  const { history, kcal } = collectIntake(rows, options);
  expect(kcal).toBeNull();
  return history;
};

describe('P-SPOZYCIE-F5: historia spożycia zebrana przed końcem obliczenia', () => {
  it('ma wszystkie wiersze tabeli z ich tożsamością i bieżący pomiar z formularza, nie z nieaktualnego wiersza', () => {
    expect(collect([STALE_CURRENT, LATER, OLDER])).toEqual([...HISTORY, CURRENT]);
  });

  it('w wersji Free nie dodaje tożsamości pomiarów', () => {
    expect(collect([STALE_CURRENT, LATER, OLDER], { pro: false })).toEqual([HISTORY[0], point(126, 139.5, 33.4), CURRENT]);
  });

  it('nie dopisuje bieżącego pomiaru bez masy, wzrostu lub wieku i pomija niepełne wiersze', () => {
    const incomplete = row([9, 0, 131, '']);
    for (const form of [{ weight: '' }, { height: '' }, { age: '', ageMonths: '' }]) {
      expect(collect([STALE_CURRENT, incomplete, OLDER, LATER], { form })).toEqual(HISTORY);
    }
  });

  it('usunięty wiersz nie wraca, a pusta tabela pozostaje bez historii', () => {
    expect(collect([STALE_CURRENT, OLDER])).toEqual([HISTORY[0], CURRENT]);
    expect(collect([], { form: { height: '', weight: '' } })).toBeNull();
  });

  it('przy zwiniętej, pustej karcie ma sam bieżący pomiar, bez wyniku kcal', () => {
    const empty = [row(['', '', '', '']), row(['', '', '', ''], { locked: true })];
    for (const rows of [[], empty]) for (const pro of [true, false]) expect(collect(rows, { pro })).toEqual([CURRENT]);
    expect(collect(empty, { form: { weight: '' } })).toBeNull();
  });

  it('zatwierdzony wynik obliczenia ma pierwszeństwo przed tabelą, także pusty', () => {
    expect(collect([STALE_CURRENT, OLDER, LATER], { history: [] })).toEqual([]);
    expect(collect([STALE_CURRENT, OLDER, LATER], { history: [HISTORY[0]] })).toEqual([HISTORY[0]]);
  });

  it('bez modułów kalkulatora zostawia brak historii i nie przerywa zapisu', () => {
    expect(collect([OLDER], { page: { VildaEstimatedIntake: undefined } })).toBeNull();
    expect(collect([OLDER], { page: { VildaEstimatedIntakeRuntime: undefined } })).toBeNull();
    expect(collect([OLDER], { page: { VildaEstimatedIntake: { readIntakeRows() { throw new Error('test'); } } } })).toBeNull();
  });
});

describe('P-SPOZYCIE-F5-WIERSZ: wynik sprzed usunięcia lub poprawienia wiersza', () => {
  const before = { history: [...HISTORY, CURRENT], kcal: 2100, outdated: true };

  it('ustępuje wierszom tabeli, a kcal/d policzone z innych wierszy znika', () => {
    expect(collectIntake([STALE_CURRENT, OLDER], before)).toEqual({ history: [HISTORY[0], CURRENT], kcal: null });
    const corrected = row([10, 6, 139.5, 34], { uid: 'fikcyjny-pomiar' });
    expect(collectIntake([STALE_CURRENT, corrected, OLDER], before))
      .toEqual({ history: [HISTORY[0], point(126, 139.5, 34, { uid: 'fikcyjny-pomiar' }), CURRENT], kcal: null });
    expect(collectIntake([], { ...before, form: { height: '', weight: '' } })).toEqual({ history: null, kcal: null });
  });

  it('pozostaje w całości, gdy tabela ma te same wiersze (np. ponowne „change” bez zmiany)', () => {
    expect(collectIntake([STALE_CURRENT, LATER, OLDER], before)).toEqual({ history: before.history, kcal: 2100 });
    expect(collectIntake([], { history: [], outdated: true, form: { height: '', weight: '' } })).toEqual({ history: [], kcal: null });
  });

  it('po usunięciu wszystkich wcześniejszych pomiarów zostaje bieżący, tak samo jak przy zwiniętej karcie bez wyniku', () => {
    expect(collectIntake([STALE_CURRENT], before)).toEqual({ history: [CURRENT], kcal: null });
    // Kalkulator nie liczył: wizyta zachowuje własny pomiar (P-SPOZYCIE-F5, uzupełnienie z 2026-12-23).
    expect(collectIntake([])).toEqual({ history: [CURRENT], kcal: null });
  });

  it('nie ginie, gdy tabeli nie da się odczytać', () => {
    for (const page of [{ VildaEstimatedIntake: undefined }, { VildaEstimatedIntakeRuntime: undefined },
      { VildaEstimatedIntake: { readIntakeRows() { throw new Error('test'); } } }]) {
      expect(collectIntake([OLDER], { ...before, page })).toEqual({ history: before.history, kcal: 2100 });
    }
  });

  it('nowa tablica (wynik, wczytany zapis, „Wyczyść”) ma pierwszeństwo także po oznaczeniu poprzedniej', () => {
    const page = { vildaOutdatedIntakeHistories: new WeakSet([[...HISTORY]]) };
    expect(collectIntake([STALE_CURRENT, OLDER], { history: before.history, kcal: 2100, page })).toEqual({ history: before.history, kcal: 2100 });
    expect(collectIntake([STALE_CURRENT, OLDER], { history: [], page })).toEqual({ history: [], kcal: null });
  });
});
