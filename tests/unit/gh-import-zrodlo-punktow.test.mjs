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
  POLA.forEach((s) => {
    inputs[s] = { value: '', disabled: false, setAttribute() {} };
  });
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

  // P-TEMPO-GH-KOPIA (2026-12-21). Dawny punkt GH (bez measurementUid i dnia) obok ręcznej kopii
  // tego samego badania z UID lub dniem. Od #1363 oba wiersze trafiały do obliczeń, a reguła
  // remisu silnika tempa zerowała tempo w Analizie. Fikcyjna pacjentka: 10 l. 6 mies., 131,5 cm, 26,5 kg.
  const DAWNY = { id: 'fikc-dawny-2', type: 'continue', ageYears: 10, ageMonths: 6, height: 131.5, weight: 26.5, dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP' };
  function kopiaReczna(env, wartosci, atrybuty) {
    const r = wiersz();
    wartosci.forEach((value, i) => { r._inputs[POLA[i]].value = value; });
    for (const [k, v] of Object.entries(atrybuty)) r.setAttribute(k, v);
    env.advC.appendChild(r);
    return r;
  }

  for (const [opis, atrybuty] of [
    ['UID z przeglądu „Sprawdź pomiary”', { 'data-measurement-uid': 'm-review-fikc' }],
    ['UID kopii archiwalnej wizyty', { 'data-measurement-uid': 'm-visit-fikc' }],
    ['dzień badania', { 'data-measurement-date': '2025-06-16' }],
  ]) {
    it(`dawny punkt GH ustępuje ręcznej kopii z tymi samymi wymiarami (${opis})`, async () => {
      const env = srodowisko();
      const reczny = kopiaReczna(env, ['10', '6', '131.5', '26.5'], atrybuty);
      const { o } = opcje(env, [DAWNY], []);
      await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
      expect(wierszeGh(env)).toEqual([]);
      expect(env.advC.children).toEqual([reczny]);
      for (const [k, v] of Object.entries(atrybuty)) expect(reczny.getAttribute(k)).toBe(v);
      expect(env.win.ghTherapyPoints.map((p) => p.id)).toEqual(['fikc-dawny-2']);
    });
  }

  it('dawny punkt GH z innym wzrostem (różnica > 0,11 cm) pozostaje odrębnym wierszem', async () => {
    const env = srodowisko();
    kopiaReczna(env, ['10', '6', '131.7', '26.5'], { 'data-measurement-uid': 'm-review-fikc' });
    const { o } = opcje(env, [DAWNY], []);
    await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
    expect(wierszeGh(env)).toEqual([{ id: 'fikc-dawny-2', h: '131.5', y: '10', m: '6' }]);
    expect(env.advC.children).toHaveLength(2);
  });

  it('punkt GH z własnym UID pomiaru nie ustępuje wierszowi o innym UID mimo tych samych wymiarów', async () => {
    const env = srodowisko();
    kopiaReczna(env, ['10', '6', '131.5', '26.5'], { 'data-measurement-uid': 'm-pierwszy' });
    const { o } = opcje(env, [{ ...DAWNY, measurementUid: 'm-drugi' }], []);
    await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
    expect(wierszeGh(env)).toEqual([{ id: 'fikc-dawny-2', h: '131.5', y: '10', m: '6' }]);
  });

  // Dwa pomiary z jednym UID i różnym wzrostem odbierały Analizie całe tempo (silnik nie wybiera między nimi).
  it.each([['wzrost', ['10', '6', '132.4', '26.5']], ['miesiąc', ['10', '3', '131.5', '26.5']]])(
    'punkt GH z UID wiersza to jeden pomiar także po poprawce wiersza (%s)', async (_, wartosci) => {
      const env = srodowisko();
      const reczny = kopiaReczna(env, wartosci, { 'data-measurement-uid': 'm-pierwszy' });
      const { o } = opcje(env, [{ ...DAWNY, measurementUid: 'm-pierwszy' }], []);
      await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
      expect(env.advC.children).toEqual([reczny]);
      expect(POLA.slice(0, 4).map((s) => reczny._inputs[s].value)).toEqual(wartosci);
    });

  // Masa zapisana tylko w punkcie GH: punkt zachowuje własny wiersz, bo inaczej masa zniknęłaby z „Danych i pomiarów”,
  // wykresów i raportów. Gdy wiersz historii dostanie masę, wiersz punktu znika. Obliczenia: wiek-kostny-punktu-gh-odczyt.test.mjs.
  it.each([
    ['dawny punkt', {}], ['punkt z UID wiersza', { measurementUid: 'm-review-fikc' }],
  ])('masa tylko w punkcie GH (%s): punkt ma własny wiersz, dopóki wiersz historii jej nie ma', async (_, extra) => {
    const env = srodowisko(), punkt = { ...DAWNY, boneAge: 9.5, ...extra };
    loadBrowserScript('vilda_bone_age.js', env.win);
    const reczny = kopiaReczna(env, ['10', '6', '131.5', '', ''], { 'data-measurement-uid': 'm-review-fikc' });
    const importuj = (lista) => env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(opcje(env, lista, []).o);
    await importuj([punkt]);
    await importuj([punkt]);
    expect(wierszeGh(env)).toEqual([{ id: 'fikc-dawny-2', h: '131.5', y: '10', m: '6' }]);
    const zPunktu = env.advC.children.find((r) => r !== reczny);
    expect(zPunktu._inputs['.adv-weight'].value).toBe('26.5');
    // Wiersz historii zostaje, jak wpisano; masę i wiek kostny punktu ma tylko do odczytu, a wiersz punktu obliczenia pomijają.
    expect(POLA.map((s) => reczny._inputs[s].value)).toEqual(['10', '6', '131.5', '', '']);
    const odczyt = env.win.VildaBoneAge.therapyReadings(env.advC.children);
    expect(odczyt.get(reczny)).toEqual({ boneAgeYears: 9.5, weight: 26.5 });
    expect(odczyt.get(zPunktu).mirror).toBe(reczny);
    await importuj([{ ...punkt, weight: null }]);
    expect(wierszeGh(env)).toEqual([]);
    await importuj([punkt]);
    expect(wierszeGh(env)).toHaveLength(1);
    reczny._inputs['.adv-weight'].value = '26.5';
    await importuj([punkt]);
    expect(env.advC.children).toEqual([reczny]);
  });

  // Kolejność punktów GH nie może zmieniać wyniku: wiersz z UID należy do punktu z tym UID, a dawny
  // punkt ustępuje tylko jednoznacznie dopasowanemu wierszowi (jeden punkt ↔ jeden wiersz).
  const Z_UID = { ...DAWNY, id: 'fikc-uid-2', measurementUid: 'm-review-fikc' };
  const DAWNY_B = { ...DAWNY, id: 'fikc-dawny-2b' };
  for (const [opis, punkty, reczne, oczekiwane] of [
    ['punkt z UID wiersza i dawny punkt', [Z_UID, DAWNY], [{ 'data-measurement-uid': 'm-review-fikc' }], ['fikc-dawny-2']],
    ['dwa dawne punkty i jeden wiersz', [DAWNY, DAWNY_B], [{ 'data-measurement-uid': 'm-review-fikc' }], ['fikc-dawny-2', 'fikc-dawny-2b']],
    ['dawny punkt i dwa identyczne wiersze', [DAWNY], [{ 'data-measurement-uid': 'm-a' }, { 'data-measurement-uid': 'm-b' }], ['fikc-dawny-2']],
    ['dwa punkty z UID tego samego wiersza', [Z_UID, { ...Z_UID, id: 'fikc-uid-2b' }], [{ 'data-measurement-uid': 'm-review-fikc' }], []],
  ]) {
    it(`kolejność punktów GH nie zmienia wierszy Analizy (${opis})`, async () => {
      const wynik = [];
      for (const lista of [punkty, [...punkty].reverse()]) {
        const env = srodowisko();
        for (const atrybuty of reczne) kopiaReczna(env, ['10', '6', '131.5', '26.5'], atrybuty);
        const { o } = opcje(env, lista, []);
        await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(o);
        wynik.push(wierszeGh(env).map((r) => r.id).sort());
        expect(env.advC.children).toHaveLength(reczne.length + oczekiwane.length);
      }
      expect(wynik).toEqual([oczekiwane, oczekiwane]);
    });
  }

  // Jeden pomiar, jeden wiek kostny (decyzja właściciela 22.12.2026): wiek kostny ukrytego punktu należy do
  // wiersza, który go reprezentuje. Pole wiersza zostaje puste, więc zapis się nie zmienia. Reguły odczytu:
  // tests/unit/wiek-kostny-punktu-gh-odczyt.test.mjs.
  const REV = { 'data-measurement-uid': 'm-review-fikc' };
  it.each([
    ['dawny punkt', { ...DAWNY, boneAge: 9.5 }],
    ['punkt z UID wiersza', { ...Z_UID, boneAge: 9.5 }],
  ])('ukryty %s oddaje wierszowi wiek kostny do odczytu; zmiana i usunięcie punktu działają bez śladu', async (_, punkt) => {
    const env = srodowisko();
    loadBrowserScript('vilda_bone_age.js', env.win);
    const reczny = kopiaReczna(env, ['10', '6', '131.5', '26.5', ''], REV);
    for (const [lista, oczekiwany] of [[[punkt], 9.5], [[{ ...punkt, boneAge: 10 }], 10], [[{ ...punkt, boneAge: null }], null], [[punkt], 9.5], [[], null]]) {
      await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(opcje(env, lista, []).o);
      expect(env.win.VildaBoneAge.therapyReadings(env.advC.children).get(reczny)?.boneAgeYears ?? null).toBe(oczekiwany);
      expect(env.advC.children).toEqual([reczny]);
      expect(reczny._inputs['.adv-bone-age'].value).toBe('');
    }
  });

  it('usunięcie jedynego punktu będącego kopią przelicza wynik, który używał jego wieku kostnego', async () => {
    const env = srodowisko();
    kopiaReczna(env, ['10', '6', '131.5', '26.5', ''], REV);
    const przelicz = async (lista, measurements) => {
      let razy = 0;
      env.win.advancedGrowthData = { measurements };
      const { o } = opcje(env, lista, []);
      await env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth({ ...o, calculateGrowthAdvanced: () => { razy += 1; } });
      return razy;
    };
    const m = { ageMonths: 126, height: 131.5, weight: 26.5 };
    expect(await przelicz([{ ...DAWNY, boneAge: 9.5 }], [m])).toBe(1);
    // Kopia nie ma własnego wiersza: bez przeliczenia Analiza trzymałaby normę z usuniętego wieku kostnego.
    expect(await przelicz([], [Object.defineProperty({ ...m }, 'ghReading', { value: { boneAgeYears: 9.5, weight: null } })])).toBe(1);
    // Pacjent bez punktów GH: import nadal niczego nie przelicza.
    expect(await przelicz([], [m])).toBe(0);
    expect(await przelicz([], undefined)).toBe(0);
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
