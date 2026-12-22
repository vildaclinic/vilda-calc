import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-PRO-HISTORY w DocPro. Prawdziwe funkcje z vilda_data_import_export.js, odsłonięte jak
// w gh-usuniecie-spozycie.test.mjs. Wszystkie pomiary, punkty i wizyty są fikcyjne.
function load(pro) {
  const win = {
    document: { readyState: 'loading', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, dispatchEvent() { return true; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, dispatchEvent() { return true; }, setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/docpro.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaGrowthMode: { pro: () => pro, free: () => !pro, pending: () => false },
  };
  const names = ['retainIntakeObservations', 'archivedIntakeObservations', 'removedGhPointMeasurements', 'docProIntakeForVisit'];
  let source = fs.readFileSync('vilda_data_import_export.js', 'utf8');
  for (const name of names) source = source.replace(`function ${name}(`, `window.${name}=${name};function ${name}(`);
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source)(win, win, win.setTimeout, win.clearTimeout);
  return win;
}
const row = (ageMonths, height, weight, more = {}) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...more });
const OLD = row(120, 142, 34, { uid: 'fikc-dawny', dateISO: '2023-06-18' });
// Bieżąca wizyta i wcześniejszy pomiar: ten sam wiek w miesiącach, wzrost i masa.
const NOW = row(156, 158, 46), PREV = { ...NOW, uid: 'fikc-poprzedni', dateISO: '2026-06-17' };
const CURRENT = ['M', 13, 0, 158, 46], USER = { sex: 'M', age: 13, ageMonths: 0, height: 158, weight: 46 };
const applied = (history, points = []) => ({ user: USER, ghTherapyPoints: points, intake: { history } });
const clone = value => JSON.parse(JSON.stringify(value));
const uids = rows => rows && rows.map(item => item.uid || item.ghId || null);

describe('PRO: bieżący pomiar i wcześniejszy o tych samych wartościach', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived } = load(true);
  it.each([['bieżący pierwszy', [OLD, NOW, PREV]], ['wcześniejszy pierwszy', [OLD, PREV, NOW]]])(
    'pierwszy zapis (%s): identyfikator i dzień zostają tylko przy wcześniejszym', (_n, calc) => {
      const first = retain(clone(calc), applied([OLD, PREV, NOW]), [], CURRENT);
      expect(first).toEqual(calc);
      // Szkic bez kopii bieżącego wiersza.
      expect(retain(clone(calc), applied([OLD, PREV]), [], CURRENT)).toEqual(calc);
      // Kolejny zapis i „Zakończ wizytę”: archiwum = pierwszy zapis.
      expect(archived(first, clone(first), [OLD, PREV, NOW], CURRENT)).toEqual(calc);
      expect(archived(first, clone(first), [OLD, PREV], CURRENT)).toEqual(calc);
    });
  it('zapis z wersji z błędem (dwa wiersze z jednym UID) nie blokuje kolejnego zapisu ani nie znakuje bieżącego', () => {
    const calc = [NOW, PREV, PREV], saved = [PREV, PREV];
    const kept = retain(clone(calc), applied(saved), [], CURRENT);
    expect(kept).toEqual(calc);
    expect(archived(kept, saved, saved, CURRENT)).toEqual(calc);
    const kept2 = retain([clone(NOW), clone(PREV)], applied([NOW, PREV]), [], CURRENT);
    expect(archived(kept2, saved, [NOW, PREV], CURRENT)).toEqual([NOW, PREV]);
  });
  it('utracony wcześniejszy pomiar nadal blokuje zapis, bieżący go nie zastępuje', () => {
    expect(retain([clone(OLD), clone(NOW)], applied([OLD, PREV, NOW]), [], CURRENT)).toBeNull();
  });
  it('usunięty w szkicu wcześniejszy pomiar nie wraca z archiwum jako bieżący', () => {
    expect(archived([clone(NOW)], [PREV], [NOW], CURRENT)).toEqual([NOW]);
  });
  it('dwa różne wcześniejsze pomiary o tych samych wartościach zachowują własne identyfikatory i dni', () => {
    const other = { ...NOW, uid: 'fikc-drugi', dateISO: '2026-06-10' }, calc = [NOW, other, PREV];
    const kept = retain(clone(calc), applied([PREV, other]), [], CURRENT);
    expect(kept).toEqual(calc);
    expect(archived(kept, [PREV, other], [PREV, other], CURRENT)).toEqual(calc);
    // Jeden z nich usunięty w szkicu.
    expect(archived([clone(NOW), clone(other)], [PREV, other], [NOW, other], CURRENT)).toEqual([NOW, other]);
  });
  it('pochodzenie bez UID (wizyta źródłowa) trafia do wiersza historycznego, nie do bieżącego', () => {
    const origin = { ...NOW, visitId: 'fikc-wizyta', snapshotId: 'fikc-zapis' };
    const kept = retain([clone(NOW), clone(NOW)], applied([origin]), [], CURRENT);
    expect(kept.filter(item => item.visitId)).toHaveLength(1);
    expect(archived(kept, [origin], [origin], CURRENT).filter(item => item.visitId)).toHaveLength(1);
  });
  it('sprzeczny UID nie łączy wierszy', () => {
    expect(retain([{ ...PREV, uid: 'fikc-inny' }], applied([OLD, PREV]), [], CURRENT)).toBeNull();
  });
  it('wcześniejszy równy pomiar usunięty w szkicu nie blokuje zapisu', () => {
    expect(archived([clone(NOW)], [NOW, PREV], [NOW], CURRENT)).toEqual([NOW]);
  });
  it('bez wzrostu albo masy w formularzu nie ma bieżącego wiersza, a pomiar historyczny zachowuje pochodzenie', () => {
    const origin = { ...NOW, visitId: 'fikc-wizyta' }, empty = ['M', 13, 0, null, 46];
    const kept = retain([clone(NOW)], { user: { ...USER, height: '' }, intake: { history: [origin] } }, [], empty);
    expect(kept).toEqual([origin]);
    expect(archived(kept, [origin], [origin], empty)).toEqual([origin]);
  });
});

describe('PRO: te same liczby i dzień pomiaru', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived } = load(true);
  const FIRST = row(120, 142, 34, { dateISO: '2023-06-10' }), SECOND = { ...FIRST, dateISO: '2023-06-24' };
  const visit = (item, id) => ({ ...item, visitId: `fikc-w${id}`, snapshotId: `fikc-s${id}` });
  const V1 = visit(FIRST, 1), V2 = visit(SECOND, 2);
  it.each([['V1, V2', [V1, V2]], ['V2, V1', [V2, V1]]])(
    'dwa dni bez UID (%s w szkicu): wizyta źródłowa zostaje przy swoim dniu', (_n, history) => {
      const kept = retain(clone([FIRST, SECOND, NOW]), applied(history), [], CURRENT);
      expect(kept).toEqual([V1, V2, NOW]);
      expect(archived(kept, history, history, CURRENT)).toEqual([V1, V2, NOW]);
      expect(archived(kept, [...history].reverse(), history, CURRENT)).toEqual([V1, V2, NOW]);
    });
  it('zgubiony pomiar z innego dnia zatrzymuje zapis', () => {
    expect(retain(clone([FIRST, NOW]), applied([V2]), [], CURRENT)).toBeNull();
    expect(retain(clone([FIRST, NOW]), applied([V1, V2]), [], CURRENT)).toBeNull();
  });
  it('wspólny UID mimo zmienionego dnia: jeden pomiar z dniem z formularza', () => {
    const before = { ...V1, uid: 'fikc-a' }, now = { ...FIRST, uid: 'fikc-a', dateISO: '2023-06-12' };
    const kept = retain(clone([now, NOW]), applied([before]), [], CURRENT);
    expect(kept).toEqual([{ ...before, dateISO: '2023-06-12' }, NOW]);
    expect(archived(kept, [before], [before], CURRENT)).toEqual(kept);
  });
  it('wiersz bez dnia może przejąć dzień, a dzień z formularza uzupełnia starszy zapis', () => {
    const plain = row(120, 142, 34);
    expect(retain(clone([plain, NOW]), applied([V1]), [], CURRENT)).toEqual([V1, NOW]);
    expect(retain(clone([FIRST, NOW]), applied([plain]), [], CURRENT)).toEqual([FIRST, NOW]);
  });
  it('ten sam dzień i liczby z dwóch wizyt, a w szkicu jeden wiersz bez wizyty: nie wiadomo, który to pomiar', () => {
    const other = visit(FIRST, 3);
    expect(archived(clone([FIRST, NOW]), [V1, other], [FIRST, NOW], CURRENT)).toBeNull();
    expect(archived(clone([V1, NOW]), [V1, other], [V1, NOW], CURRENT)).toEqual([V1, NOW]);
  });
});

describe('PRO: lustro punktu GH z identyfikatorem', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived, removedGhPointMeasurements: removed } = load(true);
  const point = (id, y, m, height, weight, more) => ({ id, type: 'continue', ageYears: y, ageMonths: m, height, weight, ...more });
  const POINTS = [point('fikc-u-1', 9, 3, 130, 26), point('fikc-u-2', 10, 3, 136, 29)];
  const M1 = row(111, 130, 26, { ghId: 'fikc-u-1' }), M2 = row(123, 136, 29, { ghId: 'fikc-u-2' });
  const deleted = (kept, points = POINTS) => removed(applied([], points), [kept, kept]);
  it('lustro usuniętego punktu może zniknąć, pozostałe wiersze bez zmian', () => {
    expect(retain(clone([M1, OLD, NOW]), applied([M1, M2, OLD, NOW], POINTS), deleted([POINTS[0]]), CURRENT)).toEqual([M1, OLD, NOW]);
  });
  it('usunięty jedyny punkt', () => {
    expect(retain(clone([OLD, NOW]), applied([M2, OLD, NOW], [POINTS[1]]), deleted([], [POINTS[1]]), CURRENT)).toEqual([OLD, NOW]);
  });
  it('lustro punktu, który nadal istnieje, blokuje jak dotąd', () => {
    expect(retain(clone([M1, OLD, NOW]), applied([M1, M2, OLD, NOW], POINTS), [], CURRENT)).toBeNull();
    expect(retain(clone([M2, OLD, NOW]), applied([M1, M2, OLD, NOW], POINTS), deleted([POINTS[0]]), CURRENT)).toBeNull();
  });
  it('ręczny pomiar o wartościach usuniętego punktu zostaje i nie dostaje jego identyfikatora', () => {
    const manual = row(123, 136, 29), dated = { ...manual, uid: 'fikc-reczny', dateISO: '2025-03-01' };
    for (const own of [manual, dated]) for (const history of [[M2, own, NOW], [own, M2, NOW]])
      expect(retain(clone([own, NOW]), applied(history, POINTS), deleted([POINTS[0]]), CURRENT)).toEqual([own, NOW]);
    expect(retain(clone([NOW]), applied([M2, dated, NOW], POINTS), deleted([POINTS[0]]), CURRENT)).toBeNull();
  });
  it('lustro z dniem i UID punktu znika z punktem, z cudzym UID blokuje', () => {
    const p = point('fikc-u-3', 10, 3, 136, 29, { measurementUid: 'fikc-m', dateISO: '2025-03-01' });
    const m = row(123, 136, 29, { ghId: 'fikc-u-3', uid: 'fikc-m', dateISO: '2025-03-01' });
    expect(retain(clone([NOW]), applied([m, NOW], [p]), deleted([], [p]), CURRENT)).toEqual([NOW]);
    expect(retain(clone([NOW]), applied([{ ...m, uid: 'fikc-obcy' }, NOW], [p]), deleted([], [p]), CURRENT)).toBeNull();
  });
  it('równy ręczny pomiar z tego samego dnia zostaje po usunięciu punktu', () => {
    const p = point('fikc-u-3', 10, 3, 136, 29, { dateISO: '2025-03-01' });
    const m = row(123, 136, 29, { ghId: 'fikc-u-3', dateISO: '2025-03-01' });
    const manual = row(123, 136, 29, { dateISO: '2025-03-01' }), saved = { ...manual, visitId: 'fikc-wizyta' };
    for (const history of [[m, saved, NOW], [saved, m, NOW]])
      expect(retain(clone([manual, NOW]), applied(history, [p]), deleted([], [p]), CURRENT)).toEqual([saved, NOW]);
  });
  it('pomiar odpięty od usuniętego punktu zostaje bez identyfikatora punktu', () => {
    const p = point('fikc-u-3', 10, 3, 136, 29, { measurementUid: 'fikc-m', dateISO: '2025-03-01' });
    const manual = row(123, 136, 29, { uid: 'fikc-m', dateISO: '2025-03-01' }), m = { ...manual, ghId: 'fikc-u-3' };
    const kept = retain(clone([manual, NOW]), applied([m, NOW], [p]), deleted([], [p]), CURRENT);
    expect(kept).toEqual([manual, NOW]);
    expect(archived(kept, [m, NOW], [m, NOW], CURRENT)).toEqual([manual, NOW]);
  });
  it('pomiar pokazany teraz lustrem punktu zachowuje identyfikator punktu z kalkulatora', () => {
    for (const more of [{ uid: 'fikc-m', dateISO: '2025-03-01' }, { dateISO: '2025-03-01' }, {}]) {
      const manual = row(123, 136, 29, more), shown = { ...manual, ghId: 'fikc-u-2' };
      const kept = retain(clone([shown, NOW]), applied([manual, NOW], POINTS), [], CURRENT);
      expect(kept).toEqual([shown, NOW]);
      expect(archived(kept, [manual, NOW], [manual, NOW], CURRENT)).toEqual([shown, NOW]);
    }
  });
  it('naprawiony identyfikator punktu: to samo lustro pod nowym identyfikatorem', () => {
    const fixed = { ...M2, ghId: 'fikc-u-1~n1' }, twice = { ...M2, ghId: 'fikc-u-1' };
    expect(retain(clone([M1, fixed, NOW]), applied([M1, twice, NOW], POINTS), [], CURRENT)).toEqual([M1, fixed, NOW]);
  });
  it('starsze lustro bez identyfikatora punktu zachowuje znacznik i nie przekazuje go innemu pomiarowi', () => {
    const plain = row(123, 136, 29), old = { ...plain, ghSync: true };
    expect(retain(clone([plain, NOW]), applied([old, NOW], POINTS), [], CURRENT)).toEqual([old, NOW]);
    expect(retain(clone([NOW, NOW]), applied([{ ...NOW, ghSync: true }]), [], CURRENT)).toEqual([NOW, { ...NOW, ghSync: true }]);
    for (const draft of [[plain, old], [old, plain]]) for (const saved of [[plain, old], [old, plain]])
      expect(archived(clone(draft), saved, draft, CURRENT)).toEqual(draft);
    // Usunięty punkt najpierw tłumaczy własne lustro.
    const own = { ...NOW, ghId: 'fikc-u-4', uid: 'fikc-m4', dateISO: '2026-01-05' };
    const p = point('fikc-u-4', 13, 0, 158, 46, { measurementUid: 'fikc-m4', dateISO: '2026-01-05' });
    expect(retain(clone([NOW]), applied([{ ...NOW, ghSync: true }, own, NOW], [p]), deleted([], [p]), CURRENT)).toEqual([NOW]);
  });
  it('punkt o wartościach bieżącego pomiaru: Start pokazuje go bieżącym wierszem, zapis przechodzi bez znacznika punktu', () => {
    const p = point('fikc-u-4', 13, 0, 158, 46), m = { ...NOW, ghId: 'fikc-u-4' };
    const user = { ...USER, weight: 45 }, source = { user, ghTherapyPoints: [p], intake: { history: [row(156, 158, 45), m] } };
    expect(retain(clone([NOW]), source, [], CURRENT)).toEqual([NOW]);
  });
});

describe('PRO: punkt GH pokazany ręcznym wierszem (także reguła P-TEMPO-GH-KOPIA z PR #1371)', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived } = load(true);
  const manual = row(123, 136, 29, { uid: 'fikc-reczny', dateISO: '2025-03-01' }), mirror = row(123, 136, 29, { ghId: 'fikc-u-2' });
  const point = { id: 'fikc-u-2', type: 'continue', ageYears: 10, ageMonths: 3, height: 136, weight: 29 };
  it.each([['lustro pierwsze', [mirror, manual, NOW]], ['lustro ostatnie', [manual, NOW, mirror]]])(
    'brak lustra istniejącego punktu nie blokuje i nie znakuje ręcznego pomiaru (%s)', (_n, history) => {
      const kept = retain(clone([manual, NOW]), applied(history, [point]), [], CURRENT);
      expect(kept).toEqual([manual, NOW]);
      expect(archived(kept, history, history, CURRENT)).toEqual([manual, NOW]);
    });
  it('ręczny pomiar nie przejmuje wiersza lustra, a lustro nie dostaje UID', () => {
    expect(retain(clone([mirror, NOW]), applied([mirror, manual, NOW], [point]), [], CURRENT)).toBeNull();
    expect(retain(clone([mirror, manual, NOW]), applied([manual, mirror, NOW], [point]), [], CURRENT)).toEqual([mirror, manual, NOW]);
  });
});

// Kalkulator ukrytego Startu jest udawany, a docProIntakeForVisit i lista kalkulatora są prawdziwe.
describe('PRO: cały zapis wizyty z DocPro', () => {
  const VISIT = { patientId: 'fikc-pacjent', visitId: 'fikc-wizyta-2' };
  const runtime = fs.readFileSync('vilda_estimated_intake_runtime.js', 'utf8');
  function save({ rows, draft, archive = null, points = [], livePoints = points, saved = USER, uid, dateISO }) {
    const docpro = load(true), saveId = archive && 'fikc-zapis';
    const state = { mode: 'new', visitId: VISIT.visitId, snapshotId: saveId, revision: archive ? 0 : null };
    const fields = { ...USER, intakePal: '1.6', intakeMeasurements: '', intakeResults: '' };
    const home = {
      document: { getElementById: id => id in fields ? { value: String(fields[id]) } : null },
      VildaGrowthMode: docpro.VildaGrowthMode, VildaVisitContext: { capture: () => VISIT },
      VildaDataImportExport: { isMainSessionRestorePending: () => false, currentMeasurementUid: () => uid ?? null },
      VildaDobAge: { restorePending: () => false, measurementDayForVelocity: () => dateISO ?? null },
      ghTherapyPoints: clone(livePoints), readIntakeRows: () => clone(rows), intakeEstimatedKcalPerDay: 2100,
    };
    new Function('window', 'globalThis', runtime)(home, home);
    home.intakeHistory = home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(clone(rows));
    const encounter = { state: () => state, archivedIntakeForVisit: () => archive && clone(archive) };
    Object.assign(docpro, {
      __VILDA_HOME_GABINET_PREVIEW__: true, VildaDocproStatePersistence: {}, ghTherapyPoints: clone(livePoints),
      parent: { VildaShell: { captureHomeVisitWriter: () => ({ home, encounter, isCurrent: () => true }) } },
      lastLoadedData: { visit: VISIT, user: saved, ghTherapyPoints: clone(points), intake: { history: clone(draft) } },
    });
    return docpro.docProIntakeForVisit(VISIT, USER, false, undefined, docpro.ghTherapyPoints);
  }
  it('równy wcześniejszy pomiar: „Zapisz zmiany”, a potem „Zakończ wizytę”', () => {
    const rows = [NOW, OLD, PREV], first = save({ rows, draft: [OLD, PREV] });
    expect(first).toEqual({ history: rows, estKcalPerDay: 2100, pal: '1.6' });
    expect(save({ rows, draft: first.history, archive: first.history })).toEqual(first);
  });
  it('usunięty punkt GH: historia bez jego lustra, pozostałe wiersze bez zmian', () => {
    const point = (id, ageMonths, height, weight) => ({ id, type: 'continue', ageYears: 10, ageMonths, height, weight });
    const points = [point('fikc-u-1', 0, 134, 28), point('fikc-u-2', 3, 136, 29)];
    const m1 = row(120, 134, 28, { ghId: 'fikc-u-1' }), m2 = row(123, 136, 29, { ghId: 'fikc-u-2' });
    expect(save({ rows: [NOW, m1, OLD], draft: [m1, OLD, m2], points, livePoints: [points[0]] })?.history).toEqual([NOW, m1, OLD]);
    expect(save({ rows: [NOW, m1, OLD], draft: [m1, OLD, m2], points })).toBeNull();
  });
  it('punkt GH z pomiaru tej wizyty: po korekcie bieżącego pomiaru Start pokazuje go bieżącym wierszem', () => {
    const own = { uid: 'm-visit-fikc-wizyta-2', dateISO: '2026-07-01' }, before = row(156, 158, 45);
    const points = [{ id: 'fikc-u-4', type: 'continue', ageYears: 13, ageMonths: 0, height: 158, weight: 46,
      measurementUid: own.uid, dateISO: own.dateISO }];
    const draft = [before, OLD, { ...NOW, ghId: 'fikc-u-4', ...own }];
    const visit = { rows: [NOW, OLD], draft, points, saved: { ...USER, weight: 45 } };
    expect(save({ ...visit, ...own })?.history).toEqual([NOW, OLD]);
    // Lustro innego pomiaru o tych samych liczbach nie znika bez śladu.
    expect(save({ ...visit, uid: 'm-visit-fikc-inna', dateISO: '2026-07-02' })).toBeNull();
  });
});

describe('Free i starsze zapisy: kalkulator zwraca same liczby', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived } = load(false);
  it('pojedynczy wiersz bieżący nadal może przejąć adnotacje połączonej kopii', () => {
    expect(retain([clone(NOW)], applied([PREV]), [], CURRENT)).toEqual([PREV]);
    expect(archived([clone(NOW)], [PREV], [NOW], CURRENT)).toEqual([PREV]);
  });
  it('powtórzony wiersz z adnotacją nadal zatrzymuje zapis', () => {
    expect(archived(clone([NOW]), [NOW, PREV], [NOW, PREV], CURRENT)).toBeNull();
    expect(archived(clone([NOW, NOW]), [PREV], [PREV], CURRENT)).toBeNull();
  });
});
