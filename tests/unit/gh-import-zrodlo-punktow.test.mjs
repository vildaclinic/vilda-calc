import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-ZRODLO (2026-09-30). Mostek importTherapyPointsToAdvancedGrowth (vilda_advanced_growth.js)
// bierze punkty terapii GH WYŁĄCZNIE z pamięci modułu GH_THERAPY_POINTS bieżącego pacjenta —
// tej samej, którą czyta monitor GH i którą ustawia wczytanie pacjenta (applyLoadedData).
// Pomocnicza kopia w IndexedDB (getTherapyPointsFromDB) nie jest już źródłem punktów,
// niezależnie od rodzaju pamięci zwracanego przez adapter.
//
// Test woła PRAWDZIWY mostek modułu na atrapie DOM (kontener #advMeasurements, wiersze .adv-*).
// Dane wyłącznie FIKCYJNE.

const ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const POLA = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age'];

function wiersz() {
  const attrs = {};
  const inputs = {};
  POLA.forEach((s) => { inputs[s] = { value: '', disabled: false, setAttribute() {} }; });
  const r = {
    nodeType: 1, className: 'measure-row', dataset: {}, isConnected: false, parentElement: null,
    getAttribute: (n) => (ma(attrs, n) ? attrs[n] : null),
    setAttribute: (n, v) => { attrs[n] = String(v); },
    removeAttribute: (n) => { delete attrs[n]; },
    hasAttribute: (n) => ma(attrs, n),
    querySelector: (sel) => inputs[sel] || null,
    querySelectorAll: () => [],
    remove() { if (r.parentElement) r.parentElement.removeChild(r); },
    matches: (sel) => sel === '.measure-row',
    _inputs: inputs,
  };
  return r;
}

function kontener(id) {
  const c = {
    id, children: [],
    appendChild(n) { if (n.parentElement && n.parentElement !== c) n.parentElement.removeChild(n); n.parentElement = c; n.isConnected = true; c.children.push(n); return n; },
    removeChild(n) { const i = c.children.indexOf(n); if (i >= 0) c.children.splice(i, 1); n.parentElement = null; n.isConnected = false; return n; },
    // Selektory z data-gh wskazują wiersze punktów terapii, pozostałe — wszystkie wiersze.
    querySelectorAll: (sel) => c.children.filter((r) => !/data-gh/.test(sel) || r.hasAttribute('data-gh-id') || r.getAttribute('data-gh-sync') === 'true'),
    querySelector() { return c.children[0] || null; },
  };
  return c;
}

function srodowisko(adapter) {
  const advC = kontener('advMeasurements');
  const doc = {
    readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    getElementById: (id) => (id === 'advMeasurements' ? advC : null),
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  const win = {
    document: doc, setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { pathname: '/index.html' },
    Event: class Event { constructor(type) { this.type = type; } },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = (init || {}).detail; } },
  };
  win.window = win; win.self = win; win.globalThis = win;
  if (adapter) win.VildaPersistence = adapter;
  loadBrowserScript('vilda_advanced_growth.js', win);
  return { win, advC };
}

// Pamięć modułu bieżącego pacjenta: jeden punkt 13 l. 1 mies. / 139,9 cm.
const PUNKT_MODULU = { id: 'gh-modul-1', type: 'continue', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45, dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP' };
// Inna lista w pomocniczej kopii IndexedDB: punkt 11 l. 2 mies. / 141,7 cm.
const PUNKT_KOPII = { id: 'gh-kopia-1', type: 'start', ageYears: 11, ageMonths: 2, height: 141.7, weight: 36.3, dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP' };

function opcje(env, pamiecModulu, kopiaDb) {
  const slad = { db: 0, zapisy: [] };
  const o = {
    isGhAdvancedImportSuppressed: () => false,
    getTherapyPointsFromDB: async () => { slad.db += 1; return JSON.parse(JSON.stringify(kopiaDb)); },
    readGhTherapyPointsFromModuleStorage: () => JSON.parse(JSON.stringify(pamiecModulu)),
    writeGhTherapyPointsToModuleStorage: (lista) => { slad.zapisy.push(lista.map((p) => p.id)); return true; },
    addAdvMeasurementRow: () => { env.advC.appendChild(wiersz()); },
    updateRemoveButtons: () => {},
    calculateGrowthAdvanced: () => {},
    getUserBasics: () => ({ ageMonths: 168, height: 148.5, weight: 50.5 }),
  };
  return { o, slad };
}

const wierszeGh = (env) => env.advC.children
  .filter((r) => r.getAttribute('data-gh-id'))
  .map((r) => ({ id: r.getAttribute('data-gh-id'), h: r._inputs['.adv-height'].value, y: r._inputs['.adv-age-years'].value, m: r._inputs['.adv-age-months'].value }));

const RODZAJE_PAMIECI = [
  ['bez adaptera pamięci', null],
  ['adapter: pamięć sesji', { patientScopedStorageType: () => 'session' }],
  ['adapter: pamięć lokalna', { patientScopedStorageType: () => 'local' }],
];

describe('P-GH-ZRODLO — mostek punktów GH czyta wyłącznie pamięć modułu bieżącego pacjenta', () => {
  for (const [opis, adapter] of RODZAJE_PAMIECI) {
    it(`${opis}: wiersze GH, window.ghTherapyPoints i zapis modułu pochodzą z pamięci modułu, kopia IndexedDB nie jest pytana`, async () => {
      const env = srodowisko(adapter);
      const { o, slad } = opcje(env, [PUNKT_MODULU], [PUNKT_KOPII]);
      await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
      expect(slad.db, 'kopia w IndexedDB nie jest źródłem punktów').toBe(0);
      expect(env.win.ghTherapyPoints.map((p) => p.id)).toEqual(['gh-modul-1']);
      expect(slad.zapisy).toEqual([['gh-modul-1']]);
      expect(wierszeGh(env)).toEqual([{ id: 'gh-modul-1', h: '139.9', y: '13', m: '1' }]);
    });
  }

  it('odrębny pomiar GH z tego samego miesiąca zachowuje datę i tożsamość przy aktualizacji', async () => {
    const env = srodowisko();
    const reczny = wiersz();
    for (const [i, value] of ['13','1','139.9','45'].entries()) reczny._inputs[POLA[i]].value = value;
    reczny.setAttribute('data-measurement-uid', 'm-reczny');
    reczny.setAttribute('data-measurement-date', '2025-03-16');
    env.advC.appendChild(reczny);
    const punkt = { ...PUNKT_MODULU, measurementUid: 'm-gh', dateISO: '2025-03-22' };
    const { o } = opcje(env, [punkt], []);
    const importuj = () => env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
    await importuj();
    expect(env.advC.children).toHaveLength(2);
    const gh = env.advC.children.find(row => row.getAttribute('data-gh-id') === punkt.id);
    expect(gh.getAttribute('data-measurement-uid')).toBe('m-gh');
    expect(gh.getAttribute('data-measurement-date')).toBe('2025-03-22');
    punkt.dateISO = '2025-03-24';
    await importuj();
    expect(gh.getAttribute('data-measurement-date')).toBe('2025-03-24');
    expect(reczny.getAttribute('data-measurement-date')).toBe('2025-03-16');
  });

  // P-TEMPO-GH-KOPIA (2026-12-21). Dawny punkt GH (bez measurementUid i dnia) obok ręcznej kopii tego samego badania
  // z UID lub dniem. Od #1363 oba wiersze trafiały do obliczeń, a reguła remisu silnika tempa zerowała tempo w Analizie.
  // Wiersz punktu zostaje w tabeli, a regułę stosuje odczyt. Fikcyjna pacjentka: 10 l. 6 mies., 131,5 cm, 26,5 kg.
  const DAWNY = { id: 'fikc-dawny-2', type: 'continue', ageYears: 10, ageMonths: 6, height: 131.5, weight: 26.5, boneAge: 9.5, dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP' };
  const POMIAR = ['10', '6', '131.5', '26.5'], REV = { 'data-measurement-uid': 'm-review-fikc' };
  function kopiaReczna(env, wartosci, atrybuty) {
    const r = wiersz();
    wartosci.forEach((value, i) => { r._inputs[POLA[i]].value = value; });
    for (const [k, v] of Object.entries(atrybuty)) r.setAttribute(k, v);
    env.advC.appendChild(r);
    return r;
  }
  const importuj = (env, lista, opcjonalne = {}) => env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth({ ...opcje(env, lista, []).o, ...opcjonalne });
  function zKostnym() {
    const env = srodowisko();
    loadBrowserScript('vilda_bone_age.js', env.win);
    return env;
  }
  // Pomiary, z których liczy Analiza: wiersze tabeli przez measurementsForReading.
  function pomiary(env) {
    const odczyty = env.win.VildaBoneAge.therapyReadings(env.advC.children);
    return env.win.VildaBoneAge.measurementsForReading(env.advC.children.map((r) => {
      const [lata, mies, height, weight, boneAgeYears] = POLA.map((s) => (r._inputs[s].value === '' ? null : Number(r._inputs[s].value)));
      return env.win.VildaBoneAge.noteTherapyReading({ ageMonths: lata * 12 + mies, height, weight, boneAgeYears }, odczyty.get(r));
    })).map((r) => [r.ageMonths, r.height, r.weight, r.boneAgeYears]);
  }

  it.each([
    ['UID z przeglądu „Sprawdź pomiary”', REV, {}, POMIAR], ['UID kopii archiwalnej wizyty', { 'data-measurement-uid': 'm-visit-fikc' }, {}, POMIAR],
    ['dzień badania', { 'data-measurement-date': '2025-06-16' }, {}, POMIAR],
    ['punkt z UID wiersza, wzrost poprawiony w wierszu', REV, { measurementUid: 'm-review-fikc' }, ['10', '6', '132.4', '26.5']],
    ['punkt z UID wiersza, miesiąc poprawiony w wierszu', REV, { measurementUid: 'm-review-fikc' }, ['10', '3', '131.5', '26.5']],
    ['masa tylko w punkcie', REV, {}, ['10', '6', '131.5', '']],
  ])('kopia ręcznego wiersza zostaje w tabeli, a obliczenia mają jeden pomiar z wiekiem kostnym punktu (%s)', async (_, atrybuty, extra, wartosci) => {
    const env = zKostnym(), reczny = kopiaReczna(env, wartosci, atrybuty), punkt = { ...DAWNY, ...extra };
    for (const boneAge of [9.5, 10, null]) {
      await importuj(env, [{ ...punkt, boneAge }]);
      // Wiersz punktu paruje się ze „Spożyciem” i zapisuje jak przed regułą.
      expect(wierszeGh(env)).toEqual([{ id: 'fikc-dawny-2', h: '131.5', y: '10', m: '6' }]);
      expect(env.advC.children).toHaveLength(2);
      expect(pomiary(env)).toEqual([[Number(wartosci[0]) * 12 + Number(wartosci[1]), Number(wartosci[2]), 26.5, boneAge]]);
      expect(POLA.map((s) => reczny._inputs[s].value)).toEqual([...wartosci, '']);
    }
    await importuj(env, []);
    expect(env.advC.children).toEqual([reczny]);
  });

  it('odrębne pomiary zostają osobne: inny wzrost (różnica > 0,11 cm) i własny UID punktu', async () => {
    for (const [wartosci, extra] of [[['10', '6', '131.7', '26.5'], {}], [POMIAR, { measurementUid: 'm-drugi' }]]) {
      const env = zKostnym();
      kopiaReczna(env, wartosci, REV);
      await importuj(env, [{ ...DAWNY, ...extra }]);
      expect(pomiary(env)).toEqual([[126, Number(wartosci[2]), 26.5, null], [126, 131.5, 26.5, 9.5]]);
    }
  });

  // Oba bez identyfikatora i dnia: wiersz punktu nie powstaje także przed regułą. Punkt oddaje wierszowi wiek kostny.
  it('usunięcie jedynego punktu bez własnego wiersza przelicza wynik, który używał jego wieku kostnego', async () => {
    const env = zKostnym(), reczny = kopiaReczna(env, POMIAR, {}), m = { ageMonths: 126, height: 131.5, weight: 26.5 };
    const przelicz = async (lista, measurements) => {
      let razy = 0;
      env.win.advancedGrowthData = { measurements };
      await importuj(env, lista, { calculateGrowthAdvanced: () => { razy += 1; } });
      expect(env.advC.children).toEqual([reczny]);
      return razy;
    };
    expect(await przelicz([DAWNY], [m])).toBe(1);
    expect(pomiary(env)).toEqual([[126, 131.5, 26.5, 9.5]]);
    // Bez przeliczenia Analiza trzymałaby normę z usuniętego wieku kostnego.
    expect(await przelicz([], [Object.defineProperty({ ...m }, 'ghReading', { value: { boneAgeYears: 9.5, weight: null } })])).toBe(1);
    expect(pomiary(env)).toEqual([[126, 131.5, 26.5, null]]);
    // Pacjent bez punktów GH: import nadal niczego nie przelicza.
    expect(await przelicz([], [m])).toBe(0);
    expect(await przelicz([], undefined)).toBe(0);
  });

  // „Scal pacjentów” potrafi zostawić dwie wersje punktu z jednym identyfikatorem (P-GH-NAPRAWA), a tabela ma jeden wiersz
  // na identyfikator. Zajmowała go wersja, która jest kopią, więc drugi pomiar znikał z Analizy (3,7 zamiast 6,5 cm/rok).
  it('dwie wersje punktu z jednym identyfikatorem: wiersz dostaje wersja, która nie jest kopią, w każdej kolejności', async () => {
    const inna = { ...DAWNY, ageYears: 9, ageMonths: 9, boneAge: 8 };
    for (const [atrybuty, extra] of [[REV, {}], [REV, { measurementUid: 'm-review-fikc' }], [{}, {}]]) for (const lista of [[{ ...DAWNY, ...extra }, inna], [inna, { ...DAWNY, ...extra }]]) {
      const env = zKostnym();
      kopiaReczna(env, POMIAR, atrybuty);
      for (let raz = 0; raz < 2; raz += 1) {
        await importuj(env, lista);
        expect(wierszeGh(env)).toEqual([{ id: 'fikc-dawny-2', h: '131.5', y: '9', m: '9' }]);
        expect(pomiary(env)).toEqual([[126, 131.5, 26.5, 9.5], [117, 131.5, 26.5, 8]]);
      }
    }
  });

  it('pusta pamięć modułu: brak wierszy GH i pusta lista, nawet gdy kopia w IndexedDB zawiera punkty', async () => {
    const env = srodowisko({ patientScopedStorageType: () => 'local' });
    const { o, slad } = opcje(env, [], [PUNKT_KOPII]);
    await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
    expect(slad.db).toBe(0);
    expect(env.win.ghTherapyPoints).toEqual([]);
    expect(slad.zapisy).toEqual([[]]);
    expect(wierszeGh(env)).toEqual([]);
  });
});
