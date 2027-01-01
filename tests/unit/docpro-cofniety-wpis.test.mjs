import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-DOCPRO-COFNIETY-WPIS (docs/clinical/ALGORITHMS.md). Prawdziwe funkcje z vilda_data_import_export.js
// i vilda_estimated_intake_runtime.js. Udawane są pola formularzy, tabela Startu i sesja główna: każdy
// zapis roboczy DocPro oddaje jej swoje spożycie, a następny je z niej dostaje. Dane są fikcyjne.
// Prawdziwy zapis do sejfu: tests/e2e/docpro-cofniety-wpis.spec.mjs.
// P-DOCPRO-SZYBKI-POWROT: szkic z nową masą nie zostawia dawnej jako osobnego pomiaru.
const SOURCE = fs.readFileSync('vilda_data_import_export.js', 'utf8')
  .replace('function applyDocProVisitIntake(', 'window.applyDocProVisitIntake=applyDocProVisitIntake;function applyDocProVisitIntake(')
  .replace('function prepareWorkingVisitIntake(', 'window.prepareWorkingVisitIntake=prepareWorkingVisitIntake;function prepareWorkingVisitIntake(')
  .replace('function invalidateSaveScope(', 'window.invalidateSaveScope=invalidateSaveScope;function invalidateSaveScope(')
  .replace('function mergeMainSessionOwnedFields(', `window.mergeMainSessionOwnedFields=mergeMainSessionOwnedFields;
    window.setCorrected=value=>{correctedHistory=value};
    window.setOpened=payload=>{restoredVisitReference={scope:captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence),
      visitId:payload.visit.visitId,json:JSON.stringify(payload),applied:JSON.stringify(payload)}};function mergeMainSessionOwnedFields(`);
const RUNTIME = fs.readFileSync('vilda_estimated_intake_runtime.js', 'utf8');
const CHILD = { sex: 'M', age: 13, ageMonths: 0, height: 158, weight: 46 };
const ADULT = { sex: 'F', age: 32, ageMonths: 0, height: 168, weight: 61 };
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const row = (ageMonths, height, weight, more = {}) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...more });
const own = user => row(user.age * 12 + user.ageMonths, user.height, user.weight);
const OLD = row(144, 153, 40);
// Dzisiejszy wiersz szkicu ma pomiar z formularza, a energia czeka na obliczenie. Pozostałe wiersze bez zmian.
const moved = (intake, former, today) => ({ ...intake, estKcalPerDay: null,
  history: intake.history.map(item => JSON.stringify(item) === JSON.stringify(former) ? today : item).sort((a, b) => a.ageMonths - b.ageMonths) });

function panel(fields, pro = true) {
  return {
    document: { readyState: 'loading', getElementById: id => id in fields ? { value: String(fields[id] ?? '') } : null,
      querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, dispatchEvent() { return true; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, dispatchEvent() { return true; }, setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/docpro.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaGrowthMode: { pro: () => pro, free: () => !pro, pending: () => false },
  };
}

// history: wcześniejsze pomiary, saved: pomiary w sejfie. Wynik kcal/d jest umowny, inny dla każdej masy i wzrostu.
function open(user, { history = [OLD], mode = 'edit', archive, points = [], pro = true } = {}) {
  const visit = { patientId: 'fikc-pacjent', visitId: 'fikc-wizyta-1' };
  const form = { ...user }, start = { ...user, intakePal: '1.6', intakeMeasurements: '', intakeResults: '' };
  const docpro = panel(form, pro), home = panel(start, pro);
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', SOURCE)(docpro, docpro, docpro.setTimeout, docpro.clearTimeout);
  new Function('window', 'globalThis', RUNTIME)(home, home);
  const rows = () => [...history, own(start)].filter(item => item.height !== null && item.weight !== null);
  const kcal = values => values.weight === null ? null : Math.round(values.weight * 34 + values.height * 2);
  const calculate = () => {
    home.intakeHistory = home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(clone(rows()));
    home.intakeEstimatedKcalPerDay = kcal(start);
  };
  const state = { mode, visitId: visit.visitId, snapshotId: mode === 'edit' ? 'fikc-zapis' : null, revision: mode === 'edit' ? 0 : null };
  Object.assign(home, {
    VildaVisitContext: { capture: () => visit }, VildaDobAge: { restorePending: () => false },
    VildaDataImportExport: { isMainSessionRestorePending: () => false, uncalculatedIntakeHistory: () => null },
    ghTherapyPoints: [], readIntakeRows: () => clone(rows()), vildaGetIntakeRestoreReadiness: () => null,
    vildaFlushPendingIntakeForVisit: () => { calculate(); return true; },
    vildaCurrentGrowthHistoryRestore: () => ({ presence: { intake: true }, loading: false }), collectAdvancedMeasurements: () => [],
  });
  calculate();
  const initial = { history: clone(home.intakeHistory), estKcalPerDay: home.intakeEstimatedKcalPerDay, pal: '1.6' };
  Object.assign(docpro, {
    __VILDA_HOME_GABINET_PREVIEW__: true, VildaDocproStatePersistence: {}, ghTherapyPoints: [],
    parent: { VildaShell: { captureHomeVisitWriter: () => ({ home, isCurrent: () => true,
      encounter: { state: () => state, archivedIntakeForVisit: () => clone(archive ?? (mode === 'edit' ? initial.history : null)), inheritedIntakeForVisit: () => null } }) } },
    lastLoadedData: { visit, user: clone(user), ghTherapyPoints: [], intake: clone(initial) },
  });
  // Zapis roboczy przy odświeżeniu strony porównuje formularz z wizytą, z którą otworzył się DocPro.
  Object.assign(docpro, {
    ghTherapyPoints: clone(points), VildaGrowthHistory: { project: value => value, clean: () => true }, VildaVisitContext: { capture: () => visit },
    VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikc-konto' }), captureSyncOperationSession: () => 'fikc-sesja', assertSyncOperationSession() {} },
    // Pamięć modułu GH: pusta lista po usunięciu ostatniego punktu.
    VildaPersistence: { readModuleJSON: (key, fallback) => key === 'GH_THERAPY_POINTS' ? clone(docpro.ghTherapyPoints) : fallback },
    sessionStorage: { getItem: key => key === 'vildaCurrentPatientId' ? visit.patientId : null, setItem() {}, removeItem() {} },
  });
  home.ghTherapyPoints = clone(points);
  const opened = () => docpro.setOpened({ visit, user: clone(user), ghTherapyPoints: clone(points), intake: clone(initial) });
  let session = clone(initial);
  const capture = () => {
    const payload = { visit, user: { ...form }, intake: clone(session), ghTherapyPoints: [], advanced: { data: { measurements: [] } } };
    return docpro.applyDocProVisitIntake(payload) ? payload.intake : null;
  };
  return {
    initial, docpro, home, start, calculate,
    // Wpis w DocPro. Start dostaje go zaraz potem, liczy i dopiero wtedy idzie zapis roboczy (settle).
    type(values, { settle = true } = {}) {
      Object.assign(form, values);
      if (!settle) { const early = capture(); if (early) session = early; return; }
      Object.assign(start, values); calculate(); session = capture() ?? session;
    },
    session: () => session,
    opened,
    // Odświeżenie, zanim Start dostanie ostatni wpis. Wynik: spożycie w szkicu, który odtworzy DocPro.
    reload(values) {
      Object.assign(form, values);
      const target = { visit, user: { ...form }, ghTherapyPoints: clone(docpro.ghTherapyPoints), advanced: { data: { measurements: [] } } };
      docpro.mergeMainSessionOwnedFields(target, { visit, user: { ...start }, intake: clone(session), ghTherapyPoints: clone(points) }, null);
      return target.intake;
    },
    otherVisit() { visit.visitId = state.visitId = 'fikc-wizyta-2'; },
    save() { return docpro.prepareWorkingVisitIntake(visit.patientId, visit.visitId) ? capture() : null; },
  };
}

describe('P-DOCPRO-COFNIETY-WPIS: wpis cofnięty w DocPro do wartości wyjściowej', () => {
  it.each([
    ['masa', CHILD, [{ weight: 47 }, { weight: 46 }]],
    ['wzrost', CHILD, [{ height: 159 }, { height: 158 }]],
    ['masa i wzrost', CHILD, [{ weight: 47 }, { height: 159 }, { weight: 46 }, { height: 158 }]],
    ['kilka zmian z rzędu', CHILD, [{ weight: 47 }, { weight: 48.5 }, { weight: 45 }, { weight: 46 }]],
    ['wartości dziesiętne', { ...CHILD, height: 160.4, weight: 47.6 }, [{ weight: 48 }, { weight: 47.6 }]],
    ['pole na chwilę puste', CHILD, [{ weight: null }, { weight: 46 }]],
    ['dorosły', ADULT, [{ weight: 62 }, { weight: 61 }]],
  ])('%s: historia i energia jak bez zmiany', (_name, user, entries) => {
    const visit = open(user);
    for (const entry of entries) visit.type(entry);
    expect(visit.save()).toEqual(visit.initial);
    expect(visit.session()).toEqual(visit.initial);
  });

  it('wartość pośrednia była w sesji głównej, więc test sprawdza właściwą drogę', () => {
    const visit = open(CHILD);
    visit.type({ weight: 47 });
    expect(visit.session().history).toEqual([OLD, row(156, 158, 47)]);
    expect(visit.session().estKcalPerDay).not.toBe(visit.initial.estKcalPerDay);
  });

  it('inna wartość ostateczna: zapisuje się tylko ona', () => {
    const visit = open(CHILD);
    for (const weight of [47, 46, 48, 46.5]) visit.type({ weight });
    const saved = visit.save();
    expect(saved.history).toEqual([OLD, row(156, 158, 46.5)]);
    expect(saved.estKcalPerDay).toBe(visit.home.intakeEstimatedKcalPerDay);
  });

  it('prawdziwe pomiary z tego samego wieku zostają, także równy wartości pośredniej i wyjściowej', () => {
    const history = [OLD, row(156, 158, 47, { uid: 'fikc-tydzien', dateISO: '2026-06-24' }), row(156, 158, 46, { uid: 'fikc-drugi', dateISO: '2026-06-25' })];
    const visit = open(CHILD, { history });
    visit.type({ weight: 47 }); visit.type({ weight: 46 });
    const saved = visit.save();
    expect(saved).toEqual(visit.initial);
    expect(saved.history).toHaveLength(4);
    expect(saved.history.filter(item => item.uid).map(item => [item.uid, item.dateISO, item.weight]).sort())
      .toEqual([['fikc-drugi', '2026-06-25', 46], ['fikc-tydzien', '2026-06-24', 47]]);
  });

  it('zapis zaraz po cofnięciu, zanim Start dostanie wpis, czeka na jego obliczenie', () => {
    const visit = open(CHILD);
    visit.type({ weight: 47 });
    visit.type({ weight: 46 }, { settle: false });
    expect(visit.save()).toBeNull();
    visit.start.weight = 46;
    expect(visit.save()).toEqual(visit.initial);
  });

  it('nowa wizyta: oba pola wpisane i wyczyszczone nie zostawiają pomiaru', () => {
    const visit = open({ ...CHILD, height: null, weight: null }, { mode: 'new', archive: [] });
    visit.type({ height: 158, weight: 46 });
    expect(visit.session().history).toHaveLength(2);
    visit.type({ height: null, weight: null });
    expect(visit.save()).toEqual(visit.initial);
  });
});

describe('P-DOCPRO-COFNIETY-WPIS: granice', () => {
  it('bez wpisu w DocPro spożycie pochodzi z sesji głównej, a nie z kalkulatora', () => {
    const visit = open(CHILD);
    visit.home.intakeHistory = null; visit.home.readIntakeRows = () => null;
    expect(visit.save()).toEqual(visit.initial);
  });

  it('wczytanie danych do DocPro kończy regułę', () => {
    const visit = open(CHILD);
    visit.type({ weight: 47 }); visit.type({ weight: 46 });
    visit.home.readIntakeRows = () => null;
    expect(visit.save()).toBeNull();
    visit.docpro.invalidateSaveScope();
    expect(visit.save()).toEqual(visit.initial);
  });

  it('inna wizyta tej osoby nie dziedziczy reguły', () => {
    const visit = open(CHILD);
    visit.type({ weight: 47 }); visit.type({ weight: 46 });
    visit.home.readIntakeRows = () => null;
    visit.otherVisit();
    expect(visit.save()).toEqual(visit.initial);
  });
});

describe('P-DOCPRO-COFNIETY-WPIS: odświeżenie strony, zanim Start dostanie wpis', () => {
  const POINT = { id: 'fikc-gh', type: 'start', ageYears: 11, ageMonths: 3, height: 142, weight: 33 };
  const MIRROR = row(135, 142, 33, { ghId: POINT.id });
  const SECOND = { ...POINT, id: 'fikc-gh-2', ageYears: 12, height: 149, weight: 38 };
  const SECOND_MIRROR = row(147, 149, 38, { ghId: SECOND.id });
  function interim(options) {
    const visit = open(CHILD, options);
    visit.opened();
    visit.type({ weight: 47 });
    expect(visit.session().history.at(-1)).toEqual(row(156, 158, 47));
    return visit;
  }

  it('powrót do pomiaru z otwarcia wizyty: szkic dostaje spożycie z otwarcia', () => {
    const visit = interim();
    expect(visit.reload({ weight: 46 })).toEqual(visit.initial);
  });

  it('niezmienione punkty GH nie przeszkadzają', () => {
    const visit = interim({ history: [MIRROR, OLD], points: [POINT] });
    expect(visit.reload({ weight: 46 })).toEqual(visit.initial);
  });

  it.each([
    ['usunięty (jedyny)', [POINT], [], [MIRROR, OLD]],
    ['usunięty (jeden z dwóch)', [POINT, SECOND], [SECOND], [MIRROR, SECOND_MIRROR, OLD]],
    ['zmieniony', [POINT], [{ ...POINT, weight: 34 }], [MIRROR, OLD]],
  ])('punkt GH %s po otwarciu: spożycie z otwarcia nie wraca', (_name, points, live, history) => {
    const visit = interim({ history, points });
    visit.docpro.ghTherapyPoints = live;
    const before = clone(visit.session());
    expect(visit.reload({ weight: 46 })).toEqual(moved(before, row(156, 158, 47), row(156, 158, 46)));
  });

  it('inny pomiar niż przy otwarciu: szkic nie dostaje spożycia z otwarcia', () => {
    const visit = interim();
    const before = clone(visit.session());
    expect(visit.reload({ weight: 46.5 })).toEqual(moved(before, row(156, 158, 47), row(156, 158, 46.5)));
  });

  it('korekta pomiaru z Historii ma pierwszeństwo przed spożyciem z otwarcia', () => {
    const visit = interim();
    visit.docpro.setCorrected({ dates: new Map() });
    const before = clone(visit.session());
    expect(visit.reload({ weight: 46 })).toEqual(moved(before, row(156, 158, 47), row(156, 158, 46)));
  });
});

// Szkic DocPro zapisany, zanim Start dostanie wpis, łączył nową masę z historią poprzedniego szkicu. Start odtwarzał z niego
// dawną masę jako osobny pomiar, bo pomija tylko wiersz równy pomiarowi z formularza.
describe('P-DOCPRO-SZYBKI-POWROT: powrót na Start albo F5, zanim Start dostanie wpis', () => {
  const PEOPLE = [['dziecko', CHILD, [OLD]], ['dorosły z pomiarami z dzieciństwa', ADULT, [row(120, 140, 33), row(192, 165, 58), row(372, 168, 60)]]];
  const withToday = (user, history, values) => [...history, own({ ...user, ...values })];
  const quick = (user, options, values) => {
    const visit = open(user, options);
    visit.opened();
    return { visit, intake: visit.reload(values) };
  };

  it.each(PEOPLE)('%s, pierwsza zmiana masy: jeden dzisiejszy pomiar, energia czeka na obliczenie', (_name, user, history) => {
    const { intake } = quick(user, { history }, { weight: user.weight + 1 });
    expect(intake).toEqual({ history: withToday(user, history, { weight: user.weight + 1 }), estKcalPerDay: null, pal: '1.6' });
  });

  it.each(PEOPLE)('%s, kolejna zmiana masy, wzrost i wiek: dawna wartość nie zostaje', (_name, user, history) => {
    for (const values of [{ weight: user.weight + 2 }, { height: user.height + 1 }, { ageMonths: 1 }]) {
      const visit = open(user, { history });
      visit.opened();
      visit.type({ weight: user.weight + 1 });
      expect(visit.reload(values).history).toEqual(withToday(user, history, { weight: user.weight + 1, ...values }));
    }
  });

  it('nowa wizyta: tak samo', () => {
    const { intake } = quick(CHILD, { mode: 'new', archive: [] }, { weight: 47 });
    expect(intake.history).toEqual(withToday(CHILD, [OLD], { weight: 47 }));
  });

  it('równy pomiar z identyfikatorem, dniem albo z punktu GH nie jest dzisiejszym wierszem', () => {
    for (const more of [{ uid: 'fikc-a' }, { dateISO: '2026-06-24' }, { ghId: 'fikc-gh' }]) {
      const equal = row(156, 158, 46, more), { visit, intake } = quick(CHILD, { history: [OLD, equal] }, { weight: 47 });
      expect(visit.initial.history).toContainEqual(expect.objectContaining(more));
      expect(intake.history.filter(item => Object.keys(more).every(key => item[key] === more[key]))).toHaveLength(1);
      expect(intake.history.filter(item => item.weight === 47)).toEqual([row(156, 158, 47)]);
      expect(intake.history).toHaveLength(3);
    }
  });

  it('dawna masa we wcześniejszym miesiącu zostaje', () => {
    const history = [OLD, row(155, 158, 46)];
    expect(quick(CHILD, { history }, { weight: 47 }).intake.history).toEqual(withToday(CHILD, history, { weight: 47 }));
  });

  it('wyczyszczona masa: dzisiejszego pomiaru nie ma, wcześniejsze zostają', () => {
    expect(quick(CHILD, {}, { weight: null }).intake.history).toEqual([OLD]);
  });

  it('bez zmiany pomiaru historia i energia zostają', () => {
    const { visit, intake } = quick(CHILD, {}, {});
    expect(intake).toEqual(visit.initial);
  });
});

// Klirens nie ma kalkulatora i nie bierze wyniku ze Startu, więc każdy szkic powstaje tylko z poprzedniego. Wcześniejsza
// wizyta z tego samego miesiąca zostawia w historii zwykły wiersz, bez identyfikatora i dnia, taki sam jak dzisiejszy.
describe('P-DOCPRO-SZYBKI-POWROT: kolejne szkice na stronie bez kalkulatora (Klirens)', () => {
  const EARLIER = [
    ['dziecko', CHILD, [OLD, row(156, 158, 46)]],
    ['dorosły z pomiarem z dzieciństwa', ADULT, [row(120, 140, 33), row(384, 168, 61)]],
  ];
  const CASES = [true, false].flatMap(pro => EARLIER.map(([name, user, history]) => [`${name}, ${pro ? 'PRO' : 'Free'}`, pro, user, history]));
  function drafts(user, history, pro, first) {
    const visit = open({ ...user, ...first }, { mode: 'new', archive: [], history, pro });
    visit.docpro.parent = visit.docpro;
    let draft = { user: { ...user, ...first }, intake: clone(visit.initial) };
    return values => {
      const target = { visit: clone(visit.docpro.lastLoadedData.visit), user: { ...draft.user, ...values }, ghTherapyPoints: [], advanced: { data: { measurements: [] } } };
      visit.docpro.mergeMainSessionOwnedFields(target, { ...clone(draft), visit: clone(target.visit) }, null);
      draft = { user: target.user, intake: target.intake };
      return target.intake;
    };
  }

  it.each(CASES)('%s: pusta masa, potem równa wcześniejszej i inna – wcześniejszy pomiar zostaje', (_name, pro, user, history) => {
    const type = drafts(user, history, pro, { weight: null });
    expect(type({ weight: user.weight }).history).toEqual([...history, own(user)]);
    for (const weight of [user.weight + 1, user.weight + 0.5, user.weight]) expect(type({ weight }).history.map(clone).sort((a, b) => a.ageMonths - b.ageMonths || a.weight - b.weight))
      .toEqual([...history, own({ ...user, weight })]);
  });

  it.each(CASES)('%s: masa wyczyszczona i wpisana od nowa – wcześniejszy pomiar zostaje', (_name, pro, user, history) => {
    const type = drafts(user, history, pro, {});
    expect(type({ weight: null }).history).toEqual(history);
    expect(type({ weight: user.weight }).history).toEqual([...history, own(user)]);
    expect(type({ weight: null }).history).toEqual(history);
  });

  it.each(CASES)('%s: po drodze wpisana masa bez równego pomiaru – wcześniejszy pomiar zostaje', (_name, pro, user, history) => {
    const type = drafts(user, history, pro, { weight: null });
    for (const weight of [user.weight - 1, user.weight, user.weight + 1]) type({ weight });
    expect(type({ weight: user.weight + 2 }).history).toEqual(expect.arrayContaining([...history, own({ ...user, weight: user.weight + 2 })]));
    expect(type({}).history).toHaveLength(history.length + 1);
  });

  it('dopisany dzisiejszy pomiar: energia czeka na obliczenie, a powtórny szkic niczego nie dodaje', () => {
    const type = drafts(CHILD, [OLD, row(156, 158, 46)], true, { height: null, weight: null });
    expect(type({ height: 158 }).history).toEqual([OLD, row(156, 158, 46)]);
    const complete = type({ weight: 46 });
    expect(complete).toEqual({ history: [OLD, own(CHILD), own(CHILD)], estKcalPerDay: null, pal: '1.6' });
    expect(type({})).toEqual(complete);
  });

  it('bez równego wcześniejszego pomiaru historia czeka na obliczenie na Starcie', () => {
    const type = drafts(CHILD, [OLD], true, { weight: null });
    expect(type({ weight: 46 }).history).toEqual([OLD]);
    expect(type({ weight: 47 }).history).toEqual([OLD]);
  });

  it('bez historii spożycia szkic jej nie tworzy', () => {
    const type = drafts(CHILD, [], true, { weight: null });
    expect(type({ weight: 46 }).history ?? []).toEqual([]);
    expect(type({ weight: 47 }).history ?? []).toEqual([]);
  });
});
