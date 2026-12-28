import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-DOCPRO-PACJENT — pola robocze kart modułów DocPro należą do wczytanego pacjenta.
//
// Wspólna kopia robocza karty przeglądarki (vilda_persist_runtime.js; `sharedUserData._vildaPersist`: byId, datasetById,
// radio, byName) trzyma wpisane pola kart i wpisuje je z powrotem przy starcie strony oraz przy pokazaniu panelu.
// Reset tożsamości przy wczytaniu pacjenta (vilda_data_import_export.js, applyLoadedData poza odtworzeniem sesji):
//   1. usuwa z kopii roboczej pola robocze kart (lista `na`) i nazwane grupy pól bez id (radio, byName),
//   2. zostawia ustawienia, które nie są danymi pacjenta,
//   3. woła reset pól kart w żyjącym dokumencie DocPro (`window.vildaDocproKartyApi.resetFields()`); to samo robi „Wyczyść”.
// Odtworzenie sesji tego samego pacjenta (F5) niczego z kopii roboczej nie usuwa.
//
// Test woła PRAWDZIWE `applyLoadedData` i `clearAllData` na atrapie okna (wzór: powloka-panel-obcy.test.mjs).
// Przepływ w przeglądarce: tests/e2e/gh-kalkulator-zmiana-pacjenta.spec.mjs, tests/e2e/docpro-karty-zmiana-pacjenta.spec.mjs.
// Dane wyłącznie FIKCYJNE.

// Pola robocze kart — po jednej grupie na moduł DocPro.
const POLA_KART = {
  'kalkulator GH/IGF-1': ['therProg', 'therDrug', 'therDailyDose', 'therDailyDoseAbs', 'therDoseKgPod', 'therCustomDays', 'manualControlDate'],
  'monitor GH — edycja punktu': ['ghEditAge', 'ghEditAgeMonths', 'ghEditWeight', 'ghEditHeight', 'ghEditBoneAge', 'ghEditDrug', 'ghEditDose',
    'ghEditIgf1', 'ghEditIgfDays'],
  'monitor GH — „Wsteczny punkt”': ['ghRetroType', 'ghRetroProg', 'ghRetroAge', 'ghRetroAgeMonths', 'ghRetroWeight', 'ghRetroHeight',
    'ghRetroBoneAge', 'ghRetroDrug', 'ghRetroDose', 'ghRetroIgf1', 'ghRetroIgfDays'],
  antybiotyk: ['abxIndication', 'abxDrug', 'abxForm', 'abxDoseSlider', 'abxDoseInput', 'abxDuration', 'abxToggleAntipyretic',
    'abxToggleSuspension', 'abxToggleSuppository', 'abxToggleTablet', 'abxToggleProbiotic', 'abxToggleAdditional'],
  'infekcje wirusowe': ['infectionSelect', 'fluDrug', 'fluBrand', 'fluRisk', 'fluProphylaxis', 'fluVaccination', 'varPreparation',
    'varProphylaxis', 'varVaccination', 'varExposureVaccination'],
  'otyłość': ['obesitySubstance', 'obesityBrand', 'obesityAge', 'obesityAgeMonths', 'obesityWeight', 'obesityHeight', 'obesityMonDrug',
    'obesityDose', 'obesityDate'],
  'nadciśnienie': ['htnSbp', 'htnDbp', 'htnHighRisk', 'htnMonotherapyPref', 'htnBetaIndication', 'htnPregnancy', 'htnStage', 'htnCombo'],
  tarczyca: ['thyNodTirads', 'thyNodBethesda', 'thyNodHot', 'thyNodNodes', 'thyPreBeth', 'thyPreCancerType', 'thyPreCalcitonin', 'thyPreCT',
    'thyPreCN', 'thyTnmInput', 'thyPostHistology', 'thyPostPT', 'thyPostPN', 'thyPostPM', 'thyPostSurgery', 'thyPostETE', 'thyPostResection',
    'thyPostNodeBurden', 'thyPostUptake', 'thyPostAggressive', 'thyPostVascular', 'thyPostHighTg', 'thyPostDxNoUptake', 'thyPostStimTg',
    'thyPostI131', 'thyDynResponse'],
  'monitor bisfosfonianów': ['bisphosMonDate', 'bisphosMonAge', 'bisphosMonAgeMonths', 'bisphosMonWeight', 'bisphosMonIndication',
    'bisphosMonDrug', 'bisphosMonDose', 'bisphosMonCycleDays', 'bisphosMonInfusion', 'bisphosMonLsZ', 'bisphosMonTblhZ',
    'bisphosMonFractures', 'bisphosMonHeightSds', 'bisphosMonVas'],
  'karta SGA': ['sgaBirthWeeks', 'sgaBirthDays', 'sgaBirthWeight', 'sgaBirthLength', 'sgaBirthHead'],
  dojrzewanie: ['pubertyOnsetAge', 'pubertyMenarcheAge', 'pubertyMenarcheHeight', 'pubertyMenarcheBoneAge', 'pubertyGnrhaStatus',
    'pubertyGnrhaStartAge', 'pubertyGnrhaStopAge', 'pubertyCdgp'],
  'znacznik planu diety': ['growthEndedFlag'],
};
const WSZYSTKIE_POLA_KART = Object.values(POLA_KART).flat();
// Grupy pól bez id: przyciski radio i pola wyboru z nazwą (kopia robocza trzyma je w `radio` i `byName`).
const NAZWANE_GRUPY = ['sgaBirthSex', 'sgaBirthSource', 'thyCancerMode'];
// Ustawienia lekarza i strony — nie są danymi pacjenta, reset tożsamości ich nie rusza.
const USTAWIENIA_BYID = ['isDoctor', 'pwzNumber', 'resultsModeToggle', 'circNormsSource', 'wfhNormsSource', 'pulseOnce', 'ghTherapyViewMode'];
const USTAWIENIE_RADIO = 'dataSource';

// Lista czyszczenia `na` czytana z pliku produkcyjnego (komentarze wewnątrz listy pominięte).
function listaCzyszczeniaZPliku() {
  const zrodlo = fs.readFileSync(new URL('../../vilda_data_import_export.js', import.meta.url), 'utf8');
  const poczatek = zrodlo.indexOf('const na=[');
  expect(poczatek, 'vilda_data_import_export.js ma listę `na`').toBeGreaterThan(-1);
  const koniec = zrodlo.indexOf('];', poczatek);
  const tekst = zrodlo.slice(poczatek + 'const na='.length, koniec + 1).replace(/\/\*[\s\S]*?\*\//g, '');
  return JSON.parse(tekst);
}

function magazyn() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

/* Atrapa okna dla vilda_data_import_export.js (wzór z powloka-panel-obcy.test.mjs i czyszczenie-pol-odswiezenie.test.mjs). */
function oknoFormularza(korzenStanu, { apiKart = true } = {}) {
  const pola = {};
  const pole = (id) => ({
    id, value: '', disabled: false, style: {}, dataset: {}, selectedIndex: 0, textContent: '', innerHTML: '', parentElement: null,
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    dispatchEvent() { return true; }, addEventListener() {}, removeEventListener() {},
    setAttribute() {}, removeAttribute() {}, getAttribute() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
  });
  ['name', 'age', 'ageMonths', 'weight', 'height', 'sex'].forEach((id) => { pola[id] = pole(id); });
  const win = {
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    requestAnimationFrame: (f) => setTimeout(f, 0),
    location: { pathname: '/docpro.html', href: 'http://localhost/docpro.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = (init || {}).detail; } },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    document: {
      readyState: 'complete', hidden: false, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
      getElementById: (id) => pola[id] || null, querySelector: () => null, querySelectorAll: () => [],
      body: pole('body'), documentElement: pole('html'),
    },
  };
  win.window = win; win.self = win; win.top = win; win.parent = win;
  win.VildaPersistence = {
    updateShared(fn) { fn(korzenStanu, korzenStanu._vildaPersist); return korzenStanu; },
    readShared: () => korzenStanu, writeShared: () => true, writeMainSession: () => true, readMainSession: () => null,
  };
  win.VildaPanelPacjent = { wczytanie: vi.fn(), nieaktualny: () => false, cel: (d) => d };
  // Reset pól kart wystawia w DocPro docpro_state_persist.js; na pozostałych stronach tego API nie ma.
  if (apiKart) win.vildaDocproKartyApi = { resetFields: vi.fn(), resetLayout: vi.fn() };
  loadBrowserScript('vilda_data_import_export.js', win);
  return win;
}

// Kopia robocza po pracy z pacjentem A: `pola` z wartością, grupy nazwane i ustawienia.
function korzenPoPacjencieA(pola = WSZYSTKIE_POLA_KART) {
  const wpisy = (ids) => Object.fromEntries(ids.map((id) => [id, `fikcyjna-wartosc-${id}`]));
  return {
    name: 'Fikcyjny Pierwszy',
    _vildaPersist: {
      v: 1,
      byId: { ...wpisy(pola), ...wpisy(USTAWIENIA_BYID) },
      datasetById: Object.fromEntries(pola.concat(USTAWIENIA_BYID).map((id) => [id, { fikcyjnyZnacznik: id }])),
      radio: { ...wpisy(NAZWANE_GRUPY), [USTAWIENIE_RADIO]: 'OLAF' },
      byName: { ...Object.fromEntries(NAZWANE_GRUPY.map((nazwa) => [nazwa, [`fikcyjna-${nazwa}`]])), fikcyjnaGrupaStrony: ['zostaje'] },
      globals: {},
    },
  };
}

const PACJENT_B = { name: 'Fikcyjna Druga', user: { age: 9, sex: 'F', weight: 30, height: 130 } };
const zostaly = (korzen, ids, magazynPol = 'byId') => ids.filter((id) => Object.hasOwn(korzen._vildaPersist[magazynPol], id));

describe('wczytanie innego pacjenta (applyLoadedData) — kopia robocza karty bez pól roboczych kart DocPro', () => {
  it('ślad PAL wybranego dla poprzedniej osoby znika razem z jej polami PAL (P-SPOZYCIE-F5-PAL)', () => {
    const korzen = korzenPoPacjencieA(['intakePal', 'palFactor']);
    korzen._vildaPersist.globals.wybranePal = { intakePal: '1.8', palFactor: '2.0' };
    expect(oknoFormularza(korzen).applyLoadedData(PACJENT_B)).toBe(true);
    expect(zostaly(korzen, ['intakePal', 'palFactor'])).toEqual([]);
    expect(korzen._vildaPersist.globals).not.toHaveProperty('wybranePal');
  });

  it('ślad diety i strategii wybranych dla poprzedniej osoby znika razem z jej polami (P-SPOZYCIE-F5-DIETA)', () => {
    const pola = ['dietLevel', 'reduceToggle', 'stabilizationToggle'], korzen = korzenPoPacjencieA(pola);
    korzen._vildaPersist.globals.wybranaDieta = { dietLevel: 'light', strategia: 'reduction' };
    expect(oknoFormularza(korzen).applyLoadedData(PACJENT_B)).toBe(true);
    expect(zostaly(korzen, pola)).toEqual([]);
    expect(korzen._vildaPersist.globals).not.toHaveProperty('wybranaDieta');
  });

  it.each(Object.entries(POLA_KART))('%s: pola modułu znikają z byId i datasetById', (_modul, ids) => {
    const korzen = korzenPoPacjencieA();
    const win = oknoFormularza(korzen);
    expect(zostaly(korzen, ids), 'stan wyjściowy: pola wpisane dla pacjenta A').toEqual(ids);

    expect(win.applyLoadedData(PACJENT_B)).toBe(true);

    expect(zostaly(korzen, ids), 'pola modułu w byId po wczytaniu pacjenta B').toEqual([]);
    expect(zostaly(korzen, ids, 'datasetById'), 'znaczniki pól modułu w datasetById po wczytaniu pacjenta B').toEqual([]);
  });

  it('każdy identyfikator z listy czyszczenia w pliku produkcyjnym znika z kopii roboczej, a lista obejmuje pola wszystkich kart', () => {
    const lista = listaCzyszczeniaZPliku();
    expect(new Set(lista).size, 'lista bez powtórzeń').toBe(lista.length);
    expect(WSZYSTKIE_POLA_KART.filter((id) => !lista.includes(id)), 'pola robocze kart, których nie ma na liście czyszczenia').toEqual([]);

    const korzen = korzenPoPacjencieA(lista);
    const win = oknoFormularza(korzen);
    expect(zostaly(korzen, lista)).toEqual(lista);
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(zostaly(korzen, lista), 'identyfikatory z listy, które zostały w byId').toEqual([]);
    expect(zostaly(korzen, lista, 'datasetById'), 'identyfikatory z listy, które zostały w datasetById').toEqual([]);
  });

  it('grupy pól bez id (płeć i źródło karty SGA, tryb karty tarczycy) znikają z radio i byName', () => {
    const korzen = korzenPoPacjencieA();
    const win = oknoFormularza(korzen);
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(zostaly(korzen, NAZWANE_GRUPY, 'radio'), 'grupy w radio po wczytaniu pacjenta B').toEqual([]);
    expect(zostaly(korzen, NAZWANE_GRUPY, 'byName'), 'grupy w byName po wczytaniu pacjenta B').toEqual([]);
  });

  it('ustawienia lekarza i strony zostają: byId, datasetById, radio dataSource i grupa spoza listy', () => {
    const korzen = korzenPoPacjencieA();
    const win = oknoFormularza(korzen);
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(zostaly(korzen, USTAWIENIA_BYID)).toEqual(USTAWIENIA_BYID);
    expect(zostaly(korzen, USTAWIENIA_BYID, 'datasetById')).toEqual(USTAWIENIA_BYID);
    expect(korzen._vildaPersist.byId.pwzNumber).toBe('fikcyjna-wartosc-pwzNumber');
    expect(korzen._vildaPersist.radio[USTAWIENIE_RADIO]).toBe('OLAF');
    expect(korzen._vildaPersist.byName.fikcyjnaGrupaStrony).toEqual(['zostaje']);
  });

  it('odtworzenie sesji tego samego pacjenta (F5) zostawia całą kopię roboczą i nie woła resetu pól kart', () => {
    const korzen = korzenPoPacjencieA();
    const przed = structuredClone(korzen._vildaPersist);
    const win = oknoFormularza(korzen);
    expect(win.applyLoadedData({ name: 'Fikcyjny Pierwszy', user: { age: 13, sex: 'M' } }, { isSessionRestore: true })).toBe(true);
    // Odtworzenie sesji może dopisać do kopii roboczej pola formularza głównego; nic z dotychczasowej zawartości nie znika.
    expect(korzen._vildaPersist.byId).toMatchObject(przed.byId);
    expect(korzen._vildaPersist.datasetById).toMatchObject(przed.datasetById);
    expect(korzen._vildaPersist.radio).toMatchObject(przed.radio);
    expect(korzen._vildaPersist.byName).toMatchObject(przed.byName);
    expect(win.vildaDocproKartyApi.resetFields).not.toHaveBeenCalled();
  });
});

describe('reset pól kart w żyjącym dokumencie DocPro (window.vildaDocproKartyApi.resetFields)', () => {
  it('wczytanie innego pacjenta woła reset pól kart raz; układu strony nie rusza', () => {
    const win = oknoFormularza(korzenPoPacjencieA());
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(win.vildaDocproKartyApi.resetFields).toHaveBeenCalledTimes(1);
    expect(win.vildaDocproKartyApi.resetLayout).not.toHaveBeenCalled();
  });

  it('„Wyczyść” (clearAllData) woła reset pól kart raz', () => {
    const win = oknoFormularza(korzenPoPacjencieA());
    win.clearAllData();
    expect(win.vildaDocproKartyApi.resetFields).toHaveBeenCalledTimes(1);
  });

  it('strona bez DocPro (brak API kart): wczytanie pacjenta i „Wyczyść” przebiegają bez błędu', () => {
    const korzen = korzenPoPacjencieA();
    const win = oknoFormularza(korzen, { apiKart: false });
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(korzen.name).toBe('Fikcyjna Druga');
    expect(() => win.clearAllData()).not.toThrow();
  });

  it('błąd resetu pól kart nie przerywa wczytania pacjenta', () => {
    const korzen = korzenPoPacjencieA();
    const win = oknoFormularza(korzen);
    win.vildaDocproKartyApi.resetFields.mockImplementation(() => { throw new Error('fikcyjny błąd resetu kart'); });
    expect(win.applyLoadedData(PACJENT_B)).toBe(true);
    expect(win.vildaDocproKartyApi.resetFields).toHaveBeenCalledTimes(1);
    expect(korzen.name).toBe('Fikcyjna Druga');
    expect(zostaly(korzen, WSZYSTKIE_POLA_KART)).toEqual([]);
  });
});
