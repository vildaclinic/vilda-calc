import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// P-GH-TOZSAMOSC rata 2 (decyzja właściciela 2026-09-28, opcja (a) w dwóch ratach).
//
// Parowanie tabel „Zaawansowane obliczenia wzrostowe" ↔ „Szacowane spożycie energii" łączyło wiersze
// WYŁĄCZNIE po kolejności. Wiersz spożycia będący lustrem punktu terapii GH nie niósł żadnej tożsamości,
// więc gdy wiersza GH chwilowo nie było (import punktów jeszcze trwa, punkt usunięty w monitorze,
// punkt przykryty identycznym wierszem ręcznym), parowanie dorabiało z lustra wiersz „ręczny"
// w tabeli zaawansowanej, a import punktów (ghReczny) uznawał punkt za przykryty — znacznik ginął,
// a po usunięciu punktu zostawał wiersz-duch.
//
// Reguły po poprawce (vilda_advanced_growth.js, Ggh0–Ggh3 i parowanie on()):
//   1. lustro punktu GH w tabeli spożycia niesie data-gh-id / data-gh-sync;
//   2. parowanie łączy wiersz GH z jego lustrem po identyfikatorze, niezależnie od kolejności;
//   3. z wiersza-lustra nigdy nie dorabia się wiersza ręcznego (backfill i sync spożycie→zaawansowane
//      odmawiają kopiowania do wiersza o innej tożsamości);
//   4. lustro bez wiersza GH (sierota) jest usuwane, nie awansowane na pomiar ręczny;
//   5. znacznik dostaje tylko wiersz spożycia, który był pusty i został wypełniony z wiersza GH, albo
//      ma te same wartości (miesiąc wieku, wzrost i masa ±0,05) — wiersz ręczny o innych wartościach
//      sparowany po kolejności z wierszem GH znacznika NIE dostaje (inaczej reguła 4 mogłaby go skasować).
//
// Test woła PRAWDZIWE funkcje modułu (pairAdvancedIntakeRowsByOrder, backfill*, sync*) na atrapie DOM.
// Dane wyłącznie FIKCYJNE. Kontrola negatywna wyłącza odczyt tożsamości i pokazuje stary przebieg.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (plik) => readFileSync(path.join(korzen, plik), 'utf8');
const ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- minimalna atrapa DOM ---------- */
function wiersz(klasa, selektory, wartosci, atrybuty) {
  const attrs = Object.assign({}, atrybuty || {});
  const inputs = {};
  selektory.forEach((s, i) => { inputs[s] = { value: wartosci && wartosci[i] != null ? String(wartosci[i]) : '', disabled: false }; });
  const r = {
    nodeType: 1, className: klasa, dataset: {}, isConnected: false, parentElement: null,
    getAttribute: (n) => (ma(attrs, n) ? attrs[n] : null),
    setAttribute: (n, v) => { attrs[n] = String(v); },
    removeAttribute: (n) => { delete attrs[n]; },
    hasAttribute: (n) => ma(attrs, n),
    querySelector: (sel) => inputs[sel] || null,
    querySelectorAll: () => [],
    remove() { if (r.parentElement) r.parentElement.removeChild(r); },
    matches: (sel) => sel === `.${klasa}`,
    _inputs: inputs, _attrs: attrs,
  };
  return r;
}
const ADV = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age'];
const INT = ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'];
const adv = (y, m, h, w, atr) => wiersz('measure-row', ADV, [y, m, h, w, ''], atr);
const intake = (y, m, h, w, atr) => wiersz('measure-row-intake', INT, [y, m, h, w], atr);
const pustyAdv = () => wiersz('measure-row', ADV, null);
const pustyIntake = () => wiersz('measure-row-intake', INT, null);

function kontener(id) {
  const c = {
    id, children: [],
    appendChild(n) { if (n.parentElement && n.parentElement !== c) n.parentElement.removeChild(n); n.parentElement = c; n.isConnected = true; c.children.push(n); return n; },
    removeChild(n) { const i = c.children.indexOf(n); if (i >= 0) c.children.splice(i, 1); n.parentElement = null; n.isConnected = false; return n; },
    querySelectorAll() { return c.children.slice(); },
    querySelector() { return c.children[0] || null; },
  };
  return c;
}

function srodowisko() {
  const advC = kontener('advMeasurements');
  const intC = kontener('intakeMeasurements');
  const doc = {
    readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    getElementById: (id) => (id === 'advMeasurements' ? advC : id === 'intakeMeasurements' ? intC : null),
    querySelectorAll: (sel) => (sel.startsWith('#advMeasurements') ? advC.children.slice() : sel.startsWith('#intakeMeasurements') ? intC.children.slice() : []),
    querySelector: (sel) => doc.querySelectorAll(sel)[0] || null,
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
  return { win, doc, advC, intC };
}
const zaladuj = (env, src) => { if (src) new Function('window', 'globalThis', src)(env.win, env.win); else loadBrowserScript('vilda_advanced_growth.js', env.win); return env; };

const opcje = (env) => ({
  document: env.doc,
  addAdvancedRow: () => { env.advC.appendChild(pustyAdv()); },
  addIntakeRow: () => { env.intC.appendChild(pustyIntake()); },
});
const paruj = (env) => env.win.pairAdvancedIntakeRowsByOrder(opcje(env));
const odtworzNiezalezne = (env, { state = { loading: false }, options = {} } = {}) => new Function(
  'vildaShouldPreserveRestoredGrowthSync', 'vildaCurrentGrowthHistoryRestore', '_callAdvIntakeHelper',
  '_getAdvIntakePairingOptions', '_refreshAdvIntakeRowUi', '_pairAdvancedAndIntakeRowsByOrderUntracked',
  '_intkRows', 'vildaNoteEmptyGrowthHistoryRows',
  `return (${funkcjaZ(czytaj('app.js'), '_pairAdvancedAndIntakeRowsByOrder')})();`,
)(() => true, () => state, (name, args, fallback) => {
  const fn = env.win.VildaAdvancedGrowth[name];
  return typeof fn === 'function' ? fn(...args) : fallback();
}, () => ({ ...opcje(env), ...options }), () => {}, () => {
  throw new Error('Niezależnych historii nie wolno parować po kolejności');
}, () => env.intC.children, () => {});

const opisAdv = (r) => ({ y: r._inputs['.adv-age-years'].value, m: r._inputs['.adv-age-months'].value, h: r._inputs['.adv-height'].value, w: r._inputs['.adv-weight'].value, gh: r.getAttribute('data-gh-sync') === 'true', id: r.getAttribute('data-gh-id') || '' });
const opisInt = (r) => ({ y: r._inputs['.intake-ageY'].value, m: r._inputs['.intake-ageM'].value, h: r._inputs['.intake-ht'].value, w: r._inputs['.intake-wt'].value, gh: r.getAttribute('data-gh-sync') === 'true', id: r.getAttribute('data-gh-id') || '' });
const tabelaAdv = (env) => env.advC.children.map(opisAdv);
const tabelaInt = (env) => env.intC.children.map(opisInt);
const sync = (r) => r.dataset.advIntakeSyncId || '';

// Dziewczynka 14 lat: wiersz ręczny 11 l. / 123,9 cm / 35 kg; punkt terapii GH gh-1: 13 l. 1 mies. / 139,9 cm / 45 kg.
const RECZNY = () => adv(11, 0, 123.9, 35);
const PUNKT = () => adv(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-1' });
const O_RECZNY_INT = { y: '11', m: '0', h: '123.9', w: '35', gh: false, id: '' };
const O_LUSTRO_INT = { y: '13', m: '1', h: '139.9', w: '45', gh: true, id: 'gh-1' };

describe('P-GH-TOZSAMOSC rata 2 — parowanie zaawansowane↔spożycie zna tożsamość punktu terapii GH', () => {
  it('reguła 1: lustro dorobione z wiersza GH w tabeli spożycia dostaje data-gh-id i data-gh-sync, lustro wiersza ręcznego nie', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(RECZNY()); env.advC.appendChild(PUNKT());
    const wynik = paruj(env);
    expect(wynik.paired).toBe(true);
    expect(tabelaInt(env)).toEqual([O_RECZNY_INT, O_LUSTRO_INT]);
    expect(tabelaAdv(env), 'tabela zaawansowana bez zmian').toEqual([
      { y: '11', m: '0', h: '123.9', w: '35', gh: false, id: '' },
      { y: '13', m: '1', h: '139.9', w: '45', gh: true, id: 'gh-1' },
    ]);
    expect(sync(env.advC.children[1])).toBe(sync(env.intC.children[1]));
    expect(sync(env.advC.children[0])).toBe(sync(env.intC.children[0]));
    expect(sync(env.advC.children[0])).not.toBe(sync(env.advC.children[1]));
  });

  it('częściowy import zachowuje przypisany pomiar ręczny, gdy pusty wiersz spożycia poprzedza jego lustro', () => {
    const env = zaladuj(srodowisko());
    const manual = env.advC.appendChild(RECZNY());
    const point = env.advC.appendChild(PUNKT());
    const empty = env.intC.appendChild(pustyIntake());
    const twin = env.intC.appendChild(intake(11, 0, 123.9, 35));
    manual.dataset.advIntakeSyncId = twin.dataset.advIntakeSyncId = 'istniejaca-para';
    empty.dataset.advIntakeSyncId = 'usuniety-pusty-wiersz';
    paruj(env);
    paruj(env);
    expect(tabelaInt(env)).toEqual([O_LUSTRO_INT, O_RECZNY_INT]);
    expect(sync(twin)).toBe('istniejaca-para');
    expect(sync(empty)).toBe(sync(point));
    point.remove();
    paruj(env);
    expect(tabelaInt(env)).toEqual([O_RECZNY_INT]);
    expect(tabelaAdv(env)).toEqual([O_RECZNY_INT]);
  });

  it('reguła 2: wiersz GH i jego lustro łączą się po identyfikatorze także przy odwróconej kolejności; nic nie jest dorabiane', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(RECZNY()); env.advC.appendChild(PUNKT());
    env.intC.appendChild(intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-1' }));
    env.intC.appendChild(intake(11, 0, 123.9, 35));
    paruj(env);
    expect(env.advC.children).toHaveLength(2);
    expect(env.intC.children).toHaveLength(2);
    expect(tabelaInt(env)).toEqual([O_LUSTRO_INT, O_RECZNY_INT]);
    expect(sync(env.advC.children[1]), 'GH ↔ lustro (po id, nie po indeksie)').toBe(sync(env.intC.children[0]));
    expect(sync(env.advC.children[0]), 'ręczny ↔ ręczny').toBe(sync(env.intC.children[1]));
  });

  it('reguła 5: lustro odtworzone BEZ znacznika (rekord pacjenta go nie niesie) odzyskuje go po wartościach, także przy odwróconej kolejności', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(RECZNY()); env.advC.appendChild(PUNKT());
    env.intC.appendChild(intake(13, 1, 139.9, 45)); // lustro bez tożsamości, na pierwszym miejscu
    env.intC.appendChild(intake(11, 0, 123.9, 35));
    paruj(env);
    expect(tabelaInt(env)).toEqual([O_LUSTRO_INT, O_RECZNY_INT]);
    expect(sync(env.advC.children[1])).toBe(sync(env.intC.children[0]));
    expect(env.intC.children).toHaveLength(2);
  });

  it('reguła 5 (strażnik): wiersz spożycia o INNYCH wartościach sparowany po kolejności z wierszem GH znacznika nie dostaje', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(PUNKT());
    env.intC.appendChild(intake(12, 0, 130, 38)); // ręczny wpis w tabeli spożycia, inny pomiar
    paruj(env);
    expect(tabelaInt(env)).toEqual([{ y: '12', m: '0', h: '130', w: '38', gh: false, id: '' }]);
    expect(env.intC.children).toHaveLength(1);
    expect(env.advC.children).toHaveLength(1);
  });

  it('reguła 4: lustro bez wiersza GH (sierota) jest usuwane, a NIE dorabiane jako wiersz ręczny w tabeli zaawansowanej', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(RECZNY());
    env.intC.appendChild(intake(11, 0, 123.9, 35));
    env.intC.appendChild(intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-9' }));
    const wynik = paruj(env);
    expect(wynik.mutated).toBe(true);
    expect(tabelaAdv(env), 'bez wiersza-ducha 139,9').toEqual([{ y: '11', m: '0', h: '123.9', w: '35', gh: false, id: '' }]);
    expect(tabelaInt(env)).toEqual([O_RECZNY_INT]);
  });

  it('reguła 3: backfill i sync spożycie→zaawansowane odmawiają kopiowania z lustra do wiersza o innej tożsamości', () => {
    const env = zaladuj(srodowisko());
    const lustro = intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-1' });
    const pusty = pustyAdv();
    const wlasny = adv('', '', '', '', { 'data-gh-sync': 'true', 'data-gh-id': 'gh-1' });
    expect(env.win.VildaAdvancedGrowth.backfillAdvancedIntakeAdvancedRowFromHistoryRow(lustro, pusty)).toBe(false);
    expect(opisAdv(pusty)).toEqual({ y: '', m: '', h: '', w: '', gh: false, id: '' });
    expect(env.win.VildaAdvancedGrowth.syncAdvancedIntakeHistoryRowToAdvancedRow(lustro, { document: env.doc, targetRow: pusty, skipPairing: true })).toBe(false);
    expect(opisAdv(pusty).h).toBe('');
    // do WŁASNEGO wiersza GH kopiowanie działa jak dotąd
    expect(env.win.VildaAdvancedGrowth.backfillAdvancedIntakeAdvancedRowFromHistoryRow(lustro, wlasny)).toBe(true);
    expect(opisAdv(wlasny)).toEqual({ y: '13', m: '1', h: '139.9', w: '45', gh: true, id: 'gh-1' });
  });

  it('sync zaawansowane→spożycie z wiersza GH oznacza lustro (ścieżka „na żywo", bez parowania)', () => {
    const env = zaladuj(srodowisko());
    const punkt = PUNKT();
    const cel = pustyIntake();
    expect(env.win.VildaAdvancedGrowth.syncAdvancedIntakeAdvancedRowToHistoryRow(punkt, { document: env.doc, targetRow: cel, skipPairing: true })).toBe(true);
    expect(opisInt(cel)).toEqual(O_LUSTRO_INT);
  });

  it('kontrola negatywna: bez odczytu tożsamości (Ggh0 → "") sierota staje się wierszem ręcznym 139,9 — to jest zgłoszony przebieg', () => {
    const src = czytaj('vilda_advanced_growth.js');
    const zepsute = src.replace('function Ggh0(e){try{', 'function Ggh0(e){return"";try{');
    expect(zepsute, 'kontrola musi wyłączyć odczyt tożsamości').not.toBe(src);
    const env = zaladuj(srodowisko(), zepsute);
    env.advC.appendChild(RECZNY());
    env.intC.appendChild(intake(11, 0, 123.9, 35));
    env.intC.appendChild(intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-9' }));
    paruj(env);
    expect(tabelaAdv(env)).toEqual([
      { y: '11', m: '0', h: '123.9', w: '35', gh: false, id: '' },
      { y: '13', m: '1', h: '139.9', w: '45', gh: false, id: '' },
    ]);
    // ...i lustro dorobione z wiersza GH nie niesie znacznika
    const env2 = zaladuj(srodowisko(), zepsute);
    env2.advC.appendChild(PUNKT());
    paruj(env2);
    expect(tabelaInt(env2)).toEqual([{ y: '13', m: '1', h: '139.9', w: '45', gh: false, id: '' }]);
  });

  it('źródło niesie kotwice poprawki: komentarz rejestru, parowanie po imporcie i usuwanie sierot', () => {
    const src = czytaj('vilda_advanced_growth.js');
    expect(src).toContain('P-GH-TOZSAMOSC rata 2 (decyzja wlasciciela 2026-09-28');
    expect(src).toContain('vilda_advanced_growth:advanced-intake-pairing:remove-orphan-gh-twin');
    expect(src).toContain('vilda_advanced_growth:gh-import-pairing');
    expect(src).toContain('typeof i.vildaEnsureAdvancedIntakePairing=="function"&&i.vildaEnsureAdvancedIntakePairing()');
    // lustro wraca ze swoją tożsamością po F5 / „Odtwórz zapis"
    const persist = czytaj('vilda_persist_runtime.js');
    expect(persist).toContain('ghId:String(typeof s.getAttribute=="function"&&s.getAttribute("data-gh-id")||"").trim()');
    expect(persist).toContain('ghId:typeof d.ghId=="string"?d.ghId.trim():""');
    expect(persist).toContain('g.setAttribute("data-gh-id",c.ghId.trim()),g.setAttribute("data-gh-sync","true")');
  });
});

describe('niezależne odtworzone historie zachowują istniejący kontrakt tożsamości GH', () => {
  it('rzeczywista bramka app odtwarza znacznik GH bez kopiowania lub łączenia pozostałych pomiarów', () => {
    const env = zaladuj(srodowisko());
    const manualAdvanced = RECZNY(), point = PUNKT();
    const legacyMirror = intake(13, 1, 139.9, 45), independent = intake(9, 6, 121, 29);
    env.advC.appendChild(manualAdvanced); env.advC.appendChild(point);
    env.intC.appendChild(legacyMirror); env.intC.appendChild(independent);
    const advancedBefore = tabelaAdv(env), independentBefore = opisInt(independent);
    expect(odtworzNiezalezne(env)).toMatchObject({ paired: false, skipped: true });
    expect(opisInt(legacyMirror)).toEqual(O_LUSTRO_INT);
    expect(tabelaAdv(env)).toEqual(advancedBefore);
    expect(opisInt(independent)).toEqual(independentBefore);
    expect(env.advC.children).toEqual([manualAdvanced, point]);
    expect(env.intC.children).toEqual([legacyMirror, independent]);
    expect([...env.advC.children, ...env.intC.children].map(sync)).toEqual(['', '', '', '']);
  });

  it('nie nadaje zwykłym równym pomiarom tożsamości, nie wyrównuje liczby wierszy ani nie dopisuje pomiarów', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(RECZNY()); env.advC.appendChild(PUNKT());
    env.advC.appendChild(adv(8, 0, 120, 25));
    env.intC.appendChild(intake(11, 0, 123.9, 35));
    const before = { advanced: tabelaAdv(env), intake: tabelaInt(env) };
    odtworzNiezalezne(env);
    expect({ advanced: tabelaAdv(env), intake: tabelaInt(env) }).toEqual(before);
    expect([...env.advC.children, ...env.intC.children].map(sync)).toEqual(['', '', '', '']);
  });

  it('usuwa wyłącznie już oznaczone osierocone lustro GH, nie tworząc pomiaru ręcznego', () => {
    const env = zaladuj(srodowisko());
    const manual = intake(11, 0, 123.9, 35);
    env.advC.appendChild(RECZNY()); env.intC.appendChild(manual);
    env.intC.appendChild(intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'removed-point' }));
    const advancedBefore = tabelaAdv(env);
    expect(odtworzNiezalezne(env)).toMatchObject({ mutated: true });
    expect(tabelaAdv(env)).toEqual(advancedBefore); expect(env.intC.children).toEqual([manual]);
  });

  it.each([
    ['odtwarzanie w toku', { state: { loading: true } }],
    ['nieaktualny właściciel', { state: null }],
    ['zawieszone parowanie', { options: { isSuspended: () => true } }],
    ['brak kontenerów', { options: { document: { getElementById: () => null } } }],
  ])('%s nie oznacza lustra ani nie usuwa osieroconych danych', (_name, settings) => {
    const env = zaladuj(srodowisko()); env.advC.appendChild(PUNKT());
    env.intC.appendChild(intake(13, 1, 139.9, 45));
    env.intC.appendChild(intake(12, 0, 132, 38, { 'data-gh-sync': 'true', 'data-gh-id': 'orphan' }));
    const before = { advanced: tabelaAdv(env), intake: tabelaInt(env) };
    odtworzNiezalezne(env, settings);
    expect({ advanced: tabelaAdv(env), intake: tabelaInt(env) }).toEqual(before);
  });

  it('odrębna tożsamość GH pozostaje chroniona: zgodny pomiar o innym id nie jest przejmowany', () => {
    const env = zaladuj(srodowisko());
    env.advC.appendChild(PUNKT());
    env.advC.appendChild(adv(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-2' }));
    env.intC.appendChild(intake(13, 1, 139.9, 45, { 'data-gh-sync': 'true', 'data-gh-id': 'gh-2' }));
    odtworzNiezalezne(env);
    expect(env.intC.children).toHaveLength(1);
    expect(env.intC.children[0].getAttribute('data-gh-id')).toBe('gh-2');
  });
});

// P-TEMPO-GH-KOPIA: punkt, który jest kopią wiersza ręcznego, nie ma własnego wiersza we „Wzrastaniu”. Jego lustro bywa
// jedyną kopią tego pomiaru w „Spożyciu”, a wizyta z dwiema zapisanymi historiami nie dorabia drugiej.
describe('lustro punktu GH, który jest kopią wiersza ręcznego', () => {
  const UID = 'obs-8-0', ZNACZNIK = { 'data-gh-sync': 'true', 'data-gh-id': 'gh-1' };
  const punkt = (zmiany = {}) => ({ id: 'gh-1', type: 'start', ageYears: 8, ageMonths: 0, height: 130, weight: 26, ...zmiany });
  const reczny = (h = 130, w = 26, uid = UID, m = 0) => adv(8, m, h, w, uid ? { 'data-measurement-uid': uid } : {});
  const lustro = (h = 130, w = 26, id = 'gh-1', m = 0) => intake(8, m, h, w, { ...ZNACZNIK, 'data-gh-id': id });
  const kopia = (h = 130, w = 26, uid = '') => intake(8, 0, h, w, uid ? { 'data-measurement-uid': uid } : {});
  const scena = (punkty, wiersze, spozycie) => {
    const env = zaladuj(srodowisko());
    env.win.ghTherapyPoints = punkty;
    wiersze.forEach(r => env.advC.appendChild(r)); spozycie.forEach(r => env.intC.appendChild(r));
    return env;
  };
  const wiersze = env => env.intC.children.map(r => [Number(r._inputs['.intake-ht'].value), Number(r._inputs['.intake-wt'].value), r.getAttribute('data-gh-id') || '']);

  it.each([
    ['dawny punkt i wiersz z identyfikatorem', punkt(), reczny()],
    ['bliska kopia (0,1 cm)', punkt({ height: 130.1 }), reczny()],
    ['punkt z identyfikatorem wiersza', punkt({ measurementUid: UID }), reczny()],
    ['punkt bez własnego id', punkt({ id: undefined }), reczny(), 'legacy:96:130:26:start'],
  ])('%s: jedyna kopia zostaje w „Spożyciu” i traci tylko znacznik', (_opis, p, wiersz, id = 'gh-1') => {
    const jedyna = lustro(130, 26, id), env = scena([p], [wiersz], [jedyna]);
    expect(odtworzNiezalezne(env)).toMatchObject({ mutated: true });
    expect(env.intC.children).toEqual([jedyna]);
    expect(wiersze(env)).toEqual([[130, 26, '']]);
    expect(jedyna.getAttribute('data-gh-sync')).toBeNull();
    // Kolejne parowanie niczego już nie zmienia.
    expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
    expect(env.intC.children).toEqual([jedyna]);
  });

  it.each([
    ['ma ten sam identyfikator', kopia(130, 26, UID)],
    ['nie ma identyfikatora', kopia()],
  ])('wiersz ma własną kopię, która %s: lustro znika, pomiar zostaje raz', (_opis, wlasna) => {
    for (const kolejnosc of [[wlasna, lustro()], [lustro(), wlasna]]) {
      const env = scena([punkt()], [reczny()], kolejnosc);
      odtworzNiezalezne(env);
      expect(env.intC.children).toEqual([wlasna]);
    }
  });

  it('wiersz poprawiony po zapisie punktu z jego identyfikatorem', () => {
    const p = punkt({ measurementUid: UID });
    const sama = scena([p], [reczny(130, 27)], [lustro()]);
    odtworzNiezalezne(sama);
    expect(wiersze(sama), 'jedyna kopia zostaje bez zmiany wartości').toEqual([[130, 26, '']]);
    for (const wlasna of [kopia(130, 27, UID), kopia(130, 27), kopia(130, 26)]) {
      const env = scena([p], [reczny(130, 27)], [wlasna, lustro()]);
      odtworzNiezalezne(env);
      expect(env.intC.children).toEqual([wlasna]);
    }
  });

  it('równy pomiar o innym identyfikatorze nie jest kopią tego wiersza', () => {
    const inny = kopia(130, 26, 'obs-inny'), jedyna = lustro();
    const env = scena([punkt({ measurementUid: UID })], [reczny(), reczny(130, 26, 'obs-inny')], [inny, jedyna]);
    odtworzNiezalezne(env);
    expect(env.intC.children).toEqual([inny, jedyna]);
    expect(wiersze(env)).toEqual([[130, 26, ''], [130, 26, '']]);
  });

  it('lustro usuniętego punktu znika jak dotąd, a dwa punkty jednego wiersza zostawiają jedną kopię', () => {
    const usuniety = scena([], [reczny()], [lustro()]);
    odtworzNiezalezne(usuniety);
    expect(usuniety.intC.children).toEqual([]);
    const dwa = scena([punkt({ measurementUid: UID }), punkt({ id: 'gh-2', measurementUid: UID, weight: 25 })], [reczny()], [lustro(), lustro(130, 25, 'gh-2')]);
    odtworzNiezalezne(dwa);
    expect(wiersze(dwa)).toEqual([[130, 26, '']]);
  });

  // Poprawka albo usunięcie wiersza kończy dopasowanie. Własny wiersz punktu wraca dopiero z importem, a wizyta z dwiema
  // zapisanymi historiami nie odtworzyłaby usuniętego lustra: „Spożycie” straciłoby pomiar punktu na stałe.
  it.each([
    ['z własnym id', punkt()],
    ['z identyfikatorem usuniętego wiersza', punkt({ measurementUid: UID })],
    ['bez własnego id', punkt({ id: undefined }), 'legacy:96:130:26:start'],
  ])('punkt %s bez kopii i jeszcze bez wiersza: lustro czeka na jego powrót', (_opis, p, id = 'gh-1') => {
    const inna = kopia(123, 22), jedyna = lustro(130, 26, id), env = scena([p], [reczny(123, 22, 'obs-inny')], [inna, jedyna]);
    expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
    expect(wiersze(env)).toEqual([[123, 22, ''], [130, 26, id]]);
    env.advC.appendChild(adv(8, 0, 130, 26, { ...ZNACZNIK, 'data-gh-id': id }));
    expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
    expect(env.intC.children).toEqual([inna, jedyna]);
  });

  it('punkt równy bieżącemu pomiarowi nie dostaje wiersza, więc jego lustro znika jak dotąd', () => {
    const env = scena([punkt()], [], [lustro()]);
    env.win._getUserBasics = () => ({ ageMonths: 96, height: 130, weight: 26 });
    odtworzNiezalezne(env);
    expect(env.intC.children).toEqual([]);
  });

  it('pierwsza wizyta: kopia łączy się ze swoim wierszem, niezależnie od kolejności, bez dorabiania wierszy', () => {
    for (const odwrotnie of [false, true]) {
      const wiersz = reczny(), drugi = RECZNY(), jedyna = lustro(), kopiaDrugiego = intake(11, 0, 123.9, 35);
      const env = scena([punkt()], odwrotnie ? [drugi, wiersz] : [wiersz, drugi], [kopiaDrugiego, jedyna]);
      paruj(env);
      expect(env.advC.children).toHaveLength(2);
      expect(env.intC.children).toEqual([kopiaDrugiego, jedyna]);
      expect(jedyna.getAttribute('data-gh-id')).toBeNull();
      expect(sync(jedyna)).toBe(sync(wiersz));
      expect(sync(kopiaDrugiego)).toBe(sync(drugi));
      expect(sync(jedyna)).not.toBe(sync(kopiaDrugiego));
    }
  });
});
