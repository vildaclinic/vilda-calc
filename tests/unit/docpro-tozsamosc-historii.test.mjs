import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-GH-USUNIECIE-SPOZYCIE i K13-5 4 w zapisie wizyty z DocPro. Prawdziwe funkcje
// z vilda_data_import_export.js, odsłonięte jak w gh-usuniecie-spozycie.test.mjs.
// Wszystkie pomiary, punkty GH i wizyty są fikcyjne.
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
  const names = ['retainIntakeObservations', 'archivedIntakeObservations', 'removedGhPointMeasurements',
    'applyDocProVisitIntake', 'growthPairConflict'];
  let source = fs.readFileSync('vilda_data_import_export.js', 'utf8');
  for (const name of names) source = source.replace(`function ${name}(`, `window.${name}=${name};function ${name}(`);
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source)(win, win, win.setTimeout, win.clearTimeout);
  return win;
}
const clone = value => JSON.parse(JSON.stringify(value));
const row = (ageMonths, height, weight, more = {}) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...more });
const point = (id, ageMonths, height, weight, more = {}) =>
  ({ id, type: 'continue', ageYears: Math.floor(ageMonths / 12), ageMonths: ageMonths % 12, height, weight, ...more });

const USER = { sex: 'M', age: 13, ageMonths: 0, height: 158, weight: 46 };
const NOW = row(156, 158, 46), OLD = row(100, 131, 27, { uid: 'fikc-dawny', dateISO: '2021-10-18' });
const applied = (history, points) => ({ user: USER, ghTherapyPoints: points, intake: { history } });

describe('PRO: lustro punktu GH usuniętego w otwartej wizycie', () => {
  const { retainIntakeObservations: retain, removedGhPointMeasurements } = load(true);
  const P1 = point('fikc-p1', 111, 130, 26), P2 = point('fikc-p2', 123, 136, 29);
  const M1 = row(111, 130, 26, { ghId: P1.id }), M2 = row(123, 136, 29, { ghId: P2.id });
  // Lista punktów po usunięciu jest taka sama w DocPro i w kalkulatorze Startu.
  const save = (calculated, history, points, left) => {
    const source = applied(history, points);
    return retain(clone(calculated), source, removedGhPointMeasurements(source, [left, left]));
  };

  it('znika z historii, a pozostałe wiersze zostają bez zmian', () => {
    expect(save([NOW, M1, OLD], [M1, M2, OLD, NOW], [P1, P2], [P1])).toEqual([NOW, M1, OLD]);
    expect(save([NOW, OLD], [M1, M2, OLD], [P1, P2], [])).toEqual([NOW, OLD]);
  });

  it('lustro punktu, który nadal jest na liście, nie może zniknąć', () => {
    expect(save([NOW, M1, OLD], [M1, M2, OLD, NOW], [P1, P2], [P1, P2])).toBeNull();
    expect(save([NOW, M2, OLD], [M1, M2, OLD, NOW], [P1, P2], [P1])).toBeNull();
  });

  it('równy ręczny pomiar zostaje bez identyfikatora punktu, a jego brak zatrzymuje zapis', () => {
    const plain = row(123, 136, 29), dated = { ...plain, uid: 'fikc-reczny', dateISO: '2023-10-01' };
    for (const manual of [plain, dated]) for (const history of [[M2, manual, NOW], [manual, M2, NOW]]) {
      expect(save([NOW, manual], history, [P1, P2], [P1])).toEqual([NOW, manual]);
      expect(save([NOW], history, [P1, P2], [P1])).toBeNull();
    }
  });

  it('UID i dzień lustra muszą należeć do usuniętego punktu', () => {
    const own = { measurementUid: 'fikc-pomiar', dateISO: '2023-10-01' }, P3 = point('fikc-p3', 123, 136, 29, own);
    const mirror = row(123, 136, 29, { uid: 'fikc-pomiar', ghId: P3.id, dateISO: '2023-10-01' });
    expect(save([NOW], [mirror, NOW], [P3], [])).toEqual([NOW]);
    expect(save([NOW], [{ ...mirror, uid: 'fikc-inny' }, NOW], [P3], [])).toBeNull();
    expect(save([NOW], [{ ...mirror, dateISO: '2023-10-02' }, NOW], [P3], [])).toBeNull();
  });
});

describe('PRO: punkt GH i dzień pomiaru pochodzą z kalkulatora', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived } = load(true);
  const manual = row(123, 136, 29, { uid: 'fikc-pomiar', dateISO: '2023-10-01' }), mirror = { ...manual, ghId: 'fikc-p2' };
  const undated = row(123, 136, 29, { uid: 'fikc-pomiar' }), moved = { ...manual, dateISO: '2023-10-03' };
  it.each([
    ['pomiar odłączony od usuniętego punktu', manual, mirror],
    ['pomiar, który stał się punktem GH', mirror, manual],
    ['usunięty dzień pomiaru', undated, manual],
    ['poprawiony dzień pomiaru', moved, manual],
  ])('%s: wcześniejszy zapis go nie zmienia', (_name, live, saved) => {
    for (const draft of [live, saved]) {
      expect(retain(clone([NOW, live]), applied([draft, NOW], []))).toEqual([NOW, live]);
      expect(archived(clone([NOW, live]), clone([NOW, saved]), clone([NOW, draft]))).toEqual([NOW, live]);
    }
  });
  it('punkt GH i dzień, które zna już tylko szkic, nie wracają do pomiaru z kalkulatora', () => {
    expect(archived(clone([NOW, undated]), clone([NOW, manual]), clone([NOW, mirror]))).toEqual([NOW, undated]);
  });
});

// Kalkulator ukrytego Startu jest udawany. Przejęcie historii do zapisu, lista kalkulatora
// i kontrola wspólnych pomiarów są prawdziwe.
describe('PRO: cały zapis wizyty z DocPro', () => {
  const VISIT = { patientId: 'fikc-pacjent', visitId: 'fikc-wizyta-2' };
  const runtime = fs.readFileSync('vilda_estimated_intake_runtime.js', 'utf8');
  // rows: kalkulator Startu, draft: historia odtworzona w DocPro, archive: zapisana wersja tej wizyty.
  function save({ rows, draft = rows, archive = null, mode = 'new', points = [], left = points, measurements = [] }) {
    const docpro = load(true), state = { mode, visitId: VISIT.visitId, snapshotId: archive && 'fikc-zapis', revision: archive ? 0 : null };
    const fields = { ...USER, intakePal: '1.6', intakeMeasurements: '', intakeResults: '' };
    const home = {
      document: { getElementById: id => id in fields ? { value: String(fields[id]) } : null },
      VildaGrowthMode: docpro.VildaGrowthMode, VildaVisitContext: { capture: () => VISIT },
      VildaDataImportExport: { isMainSessionRestorePending: () => false }, VildaDobAge: { restorePending: () => false },
      ghTherapyPoints: clone(left), readIntakeRows: () => clone(rows), intakeEstimatedKcalPerDay: 2100,
    };
    new Function('window', 'globalThis', runtime)(home, home);
    home.intakeHistory = home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(clone(rows));
    const encounter = { state: () => state, archivedIntakeForVisit: () => archive && clone(archive) };
    Object.assign(docpro, {
      __VILDA_HOME_GABINET_PREVIEW__: true, VildaDocproStatePersistence: {},
      parent: { VildaShell: { captureHomeVisitWriter: () => ({ home, encounter, isCurrent: () => true }) } },
      lastLoadedData: { visit: VISIT, ...applied(clone(draft), clone(points)) },
    });
    const payload = { visit: VISIT, user: USER, intake: { history: clone(draft) }, ghTherapyPoints: clone(left),
      advanced: { data: { measurements: clone(measurements) } } };
    return docpro.applyDocProVisitIntake(payload) ? { history: payload.intake.history, conflict: docpro.growthPairConflict(payload) } : null;
  }

  it.each([['bieżący pomiar pierwszy', 0], ['bieżący pomiar ostatni', 1]])(
    'wcześniejszy pomiar równy bieżącemu (%s): „Zapisz zmiany”, a potem „Zakończ wizytę”', (_name, last) => {
      const earlier = { ...NOW, uid: 'fikc-poprzedni', dateISO: '2026-06-17' };
      const rows = last ? [OLD, earlier, NOW] : [NOW, OLD, earlier], expected = { history: rows, conflict: false };
      expect(save({ rows, draft: [OLD, earlier], measurements: [OLD, earlier] })).toEqual(expected);
      expect(save({ rows, draft: [OLD, NOW, earlier], archive: rows, measurements: [OLD, earlier] })).toEqual(expected);
    });

  it('punkt GH usunięty w DocPro: nowa i edytowana wizyta zapisują historię bez jego lustra', () => {
    const points = [point('fikc-p1', 111, 130, 26), point('fikc-p2', 123, 136, 29)];
    const m1 = row(111, 130, 26, { ghId: 'fikc-p1' }), draft = [m1, OLD, row(123, 136, 29, { ghId: 'fikc-p2' }), NOW];
    const rows = [m1, OLD, NOW], left = [points[0]];
    expect(save({ rows, draft, points, left })).toEqual({ history: rows, conflict: false });
    expect(save({ rows, draft, points, left, archive: draft, mode: 'edit' })).toEqual({ history: rows, conflict: false });
    // Ten sam brak bez usuniętego punktu to zgubiony pomiar.
    expect(save({ rows, draft, points })).toBeNull();
  });

  // Nowa wizyta: archive to zapis poprzedniej wizyty. Edycja: wcześniejsza wersja tej samej wizyty.
  describe.each([['nowa wizyta', 'new'], ['edytowana wizyta', 'edit']])('%s', (_name, mode) => {
    const undated = row(123, 136, 29, { uid: 'fikc-pomiar' }), dated = { ...undated, dateISO: '2023-10-01' };
    it('dzień pomiaru usunięty w Gabinecie: nie wraca z poprzedniego zapisu i nie zatrzymuje wizyty', () => {
      const rows = [undated, NOW];
      expect(save({ rows, archive: [dated, NOW], mode, measurements: [undated] })).toEqual({ history: rows, conflict: false });
    });

    it('punkt GH usunięty w Karcie: pomiar zostaje w historii i nie jest już lustrem tego punktu', () => {
      const rows = [dated, NOW], archive = [{ ...dated, ghId: 'fikc-p2' }, NOW];
      expect(save({ rows, archive, mode, measurements: [dated] })).toEqual({ history: rows, conflict: false });
    });
  });
});

describe('Free: kalkulator zwraca same liczby, więc reguła jest dawna', () => {
  const { retainIntakeObservations: retain, archivedIntakeObservations: archived, removedGhPointMeasurements } = load(false);
  const saved = { ...NOW, uid: 'fikc-poprzedni', dateISO: '2026-06-17', ghId: 'fikc-p4' };
  it('adnotacje pojedynczego pomiaru wracają z zapisu', () => {
    expect(retain([clone(NOW)], applied([saved], []))).toEqual([saved]);
    expect(archived([clone(NOW)], [saved], [NOW])).toEqual([saved]);
  });
  it('powtórzony pomiar z adnotacją nadal zatrzymuje zapis', () => {
    expect(archived(clone([NOW]), [NOW, saved], [NOW, saved])).toBeNull();
  });
  it('brak lustra usuniętego punktu z identyfikatorem nadal zatrzymuje zapis', () => {
    const mirror = row(123, 136, 29, { ghId: 'fikc-p2' }), source = applied([mirror, NOW], [point('fikc-p2', 123, 136, 29)]);
    expect(retain([clone(NOW)], source, removedGhPointMeasurements(source, [[], []]))).toBeNull();
  });
});
