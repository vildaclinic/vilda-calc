import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-DOCPRO-PIERWSZY-POMIAR (docs/clinical/ALGORITHMS.md). Prawdziwe funkcje z vilda_data_import_export.js
// i vilda_estimated_intake_runtime.js; formularz, tabele i otwarta wizyta Startu są udawane.
// Porównanie z zapisem na Starcie w przeglądarce: tests/e2e/docpro-pierwszy-pomiar.spec.mjs. Dane są fikcyjne.
const SOURCE = fs.readFileSync('vilda_data_import_export.js', 'utf8')
  .replace('function applyDocProVisitIntake(', 'window.applyDocProVisitIntake=applyDocProVisitIntake;function applyDocProVisitIntake(')
  .replace('function prepareWorkingVisitIntake(', 'window.prepareWorkingVisitIntake=prepareWorkingVisitIntake;function prepareWorkingVisitIntake(');
const RUNTIME = fs.readFileSync('vilda_estimated_intake_runtime.js', 'utf8');
const VISIT = { patientId: 'fikc-pacjent', visitId: 'fikc-wizyta-1' };
const USER = { sex: 'M', age: 13, ageMonths: 5, height: 160.4, weight: 47.6 };
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const row = (ageMonths, height, weight, more = {}) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...more });
const NOW = row(161, 160.4, 47.6), OLD = row(120, 141, 33);
// Pomiar poprawianej wizyty zapisany w sejfie; lekarz zmienił potem masę na 47,6 kg.
const REPLACED = row(161, 160.4, 47);
const EMPTY = { history: null, estKcalPerDay: null, pal: '1.6' };

function panel(fields) {
  return {
    document: { readyState: 'loading', getElementById: id => id in fields ? { value: String(fields[id] ?? '') } : null,
      querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, dispatchEvent() { return true; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, dispatchEvent() { return true; }, setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/docpro.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false },
  };
}

// rows: tabela „Szacowanego spożycia” na Starcie, growth: tabela „Wzrastania” na Starcie,
// intake: spożycie w karcie lub szkicu, z którego korzysta DocPro, archive: spożycie zapisane w sejfie,
// inherited: pomiary „Wzrastania” z karty bez własnego spożycia (nowa wizyta), chart: „Wzrastanie” poprawianej wizyty,
// supplied: karta podała Startowi spożycie (także puste),
// history: historia policzona przez Start, gdy inna niż tabela, uncalculated: historia, którą Start zapisałby bez obliczenia.
function open({ user = USER, startUser = user, rows = [], growth = [], intake, archive = null, inherited = null, chart, supplied = false,
  mode = 'new', kcal = null, history, uncalculated = null, readiness = null, flush = true, writer = true, otherVisit = null, restoring = false, encounter = {}, shell = true, visit = VISIT } = {}) {
  const docpro = panel(user), home = panel({ ...startUser, intakePal: '1.6', intakeMeasurements: '', intakeResults: '' });
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', SOURCE)(docpro, docpro, docpro.setTimeout, docpro.clearTimeout);
  new Function('window', 'globalThis', RUNTIME)(home, home);
  const saved = mode === 'edit', state = { mode, visitId: VISIT.visitId, snapshotId: saved ? 'fikc-zapis' : null, revision: saved ? 0 : null };
  Object.assign(home, {
    VildaVisitContext: { capture: () => otherVisit || VISIT }, VildaDobAge: { restorePending: () => false },
    VildaDataImportExport: { isMainSessionRestorePending: () => restoring, uncalculatedIntakeHistory: () => clone(uncalculated) },
    ghTherapyPoints: [], intakeEstimatedKcalPerDay: kcal, readIntakeRows: () => clone(rows),
    // Kalkulator bez pomiarów ustawia historię na null, nie na pustą listę.
    intakeHistory: history !== undefined ? history : rows.length ? home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(clone(rows)) : null,
    vildaGetIntakeRestoreReadiness: () => readiness, vildaFlushPendingIntakeForVisit: () => flush,
    vildaCurrentGrowthHistoryRestore: () => ({ presence: { advanced: true, intake: supplied }, loading: false }),
    collectAdvancedMeasurements: () => clone(growth),
  });
  Object.assign(docpro, {
    __VILDA_HOME_GABINET_PREVIEW__: true, VildaDocproStatePersistence: {}, ghTherapyPoints: [],
    parent: shell && { VildaShell: { captureHomeVisitWriter: () => ({ home, isCurrent: () => writer,
      encounter: { state: () => state, archivedIntakeForVisit: () => clone(archive), inheritedIntakeForVisit: () => clone(inherited), ...encounter } }) } },
    lastLoadedData: { visit: VISIT, user: saved ? { ...USER, weight: 47 } : {}, ghTherapyPoints: [], ...(intake === undefined ? {} : { intake: clone(intake) }),
      ...(chart ? { advanced: { data: { measurements: clone(chart) } } } : {}) },
  });
  return {
    // Wynik zapisu: spożycie w zapisywanej wizycie albo null, gdy DocPro odmawia.
    save() {
      const payload = { visit, user: clone(user), intake: clone(intake), ghTherapyPoints: [], advanced: { data: { measurements: clone(growth) } } };
      return docpro.applyDocProVisitIntake(payload) ? payload.intake : null;
    },
    ready: () => docpro.prepareWorkingVisitIntake(visit?.patientId, visit?.visitId),
  };
}
const outcome = options => { const visit = open(options); return [visit.ready(), visit.save()]; };

describe('DocPro: pomiar pacjenta bez pomiarów w „Szacowanym spożyciu energii”', () => {
  it.each([
    ['nowy pacjent: karta bez spożycia', {}],
    ['karta z pustym spożyciem', { intake: { pal: '1.6', history: null }, supplied: true }],
    ['karta z pustą listą spożycia', { intake: { pal: '1.6', history: [] }, archive: [], supplied: true }],
    ['pomiary tylko we „Wzrastaniu”, spożycie w karcie puste', { intake: { pal: '1.6', history: null }, supplied: true, growth: [OLD] }],
    ['„Wzrastanie” z samym wzrostem', { growth: [row(120, 141, null)], inherited: [row(120, 141, null)] }],
    ['dorosły', { user: { sex: 'F', age: 32, ageMonths: 0, height: 168, weight: 61 } }],
    ['wiek 0 mies.', { user: { sex: 'F', age: 0, ageMonths: 0, height: 54, weight: 3.9 } }],
    ['poprawka zapisanej wizyty', { mode: 'edit', intake: { pal: '1.6', history: null }, supplied: true }],
    ['poprawka jedynego pomiaru zapisanego też w spożyciu', { mode: 'edit', intake: { history: [REPLACED] }, archive: [REPLACED], supplied: true }],
    ['poprawka wizyty dorosłego bez spożycia w karcie, z pomiarami z dzieciństwa', { mode: 'edit', chart: [OLD],
      user: { sex: 'F', age: 32, ageMonths: 0, height: 168, weight: 61 } }],
    ['bieżący pomiar w tabeli Startu, bez przeliczenia (punkt GH)', { rows: [NOW], history: null }],
  ])('%s: zapis bez historii spożycia, jak na Starcie', (_name, options) => {
    expect(outcome(options)).toEqual([true, EMPTY]);
  });

  it('gdy Start zapisałby sam bieżący pomiar, DocPro zapisuje to samo', () => {
    for (const options of [{}, { rows: [NOW], history: null }, { mode: 'edit', intake: { history: [REPLACED] }, archive: [REPLACED], supplied: true }])
      expect(outcome({ ...options, uncalculated: [NOW] })).toEqual([true, { history: [NOW], estKcalPerDay: null, pal: '1.6' }]);
    // Pusta lista policzona przez Start ma pierwszeństwo, tak jak w jego własnym zapisie.
    expect(outcome({ history: [], uncalculated: [NOW] })).toEqual([true, { history: [], estKcalPerDay: null, pal: '1.6' }]);
    // Niewczytany pomiar z karty nadal zatrzymuje zapis.
    expect(outcome({ archive: [OLD], uncalculated: [NOW] })).toEqual([false, null]);
  });

  it('gdy Start pokazuje bieżący pomiar, zapis go zawiera', () => {
    expect(outcome({ rows: [NOW], kcal: 2100 })).toEqual([true, { history: [NOW], estKcalPerDay: 2100, pal: '1.6' }]);
  });

  it.each([
    ['samodzielna strona docpro.html, bez Startu obok', { shell: false }],
    ['osoba bez karty, bez otwartej wizyty', { visit: null }],
  ])('%s: DocPro nie pyta Startu o historię', (_name, options) => {
    const intake = { pal: '1.4', history: null, estKcalPerDay: null };
    expect(outcome({ intake, archive: [OLD], ...options })).toEqual([true, intake]);
  });
});

describe('DocPro: historia spożycia, której Start jeszcze nie ma, nadal zatrzymuje zapis', () => {
  it.each([
    ['pomiar w zapisanej karcie', { archive: [OLD] }],
    ['pomiar w szkicu tej wizyty', { intake: { history: [OLD] } }],
    ['pomiar tej wizyty w szkicu', { intake: { history: [NOW] } }],
    ['pomiar „Wzrastania” z karty bez spożycia', { inherited: [OLD] }],
    ['pomiar „Wzrastania” na Starcie bez kopii w spożyciu', { growth: [OLD] }],
    ['poprawka wizyty z innym pomiarem w zapisanym spożyciu', { mode: 'edit', archive: [OLD, REPLACED] }],
    ['poprawka wizyty bez spożycia w karcie, z pomiarem „Wzrastania”', { mode: 'edit', chart: [OLD] }],
    ['bieżący pomiar w tabeli Startu, wcześniejszy tylko w karcie', { rows: [NOW], history: null, archive: [OLD] }],
    ['tabela Startu z wcześniejszym pomiarem, bez przeliczenia', { rows: [NOW, OLD], history: null }],
    ['historia policzona z innych pomiarów niż w tabeli', { rows: [NOW], history: [OLD, NOW] }],
  ])('%s', (_name, options) => {
    expect(outcome(options)).toEqual([false, null]);
  });

  it('tabela Startu z pomiarami, ale bez bieżącego', () => {
    expect(outcome({ rows: [OLD], intake: { history: [OLD] }, archive: [OLD] })).toEqual([false, null]);
    expect(outcome({ rows: [row(161, 160.4, 47.5)] })).toEqual([false, null]);
  });
});

describe('DocPro: pusta historia spożycia nie omija pozostałych kontroli', () => {
  it.each([
    ['inna osoba', { otherVisit: { patientId: 'fikc-inny', visitId: VISIT.visitId } }],
    ['inna wizyta', { otherVisit: { patientId: VISIT.patientId, visitId: 'fikc-wizyta-2' } }],
    ['zmiana planu lub konta', { writer: false }],
    ['Start odtwarza sesję', { restoring: true }],
    ['Start wczytuje spożycie', { readiness: { pending: true } }],
    ['Start nie wczytał spożycia', { readiness: { failed: true } }],
    ['inna masa na Starcie', { startUser: { ...USER, weight: 46.7 } }],
    ['inny wiek na Starcie', { startUser: { ...USER, ageMonths: 4 } }],
  ])('%s', (_name, options) => {
    expect(outcome(options)).toEqual([false, null]);
  });

  it('niezakończone przeliczenie na Starcie', () => {
    expect(open({ flush: false }).ready()).toBe(false);
  });
});
