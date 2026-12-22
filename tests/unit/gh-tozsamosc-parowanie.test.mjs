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
    insertBefore(n, przed) { n.remove(); c.appendChild(n); c.children.pop(); c.children.splice(c.children.indexOf(przed), 0, n); return n; },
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

// P-TEMPO-GH-KOPIA zmienia tylko „Wzrastanie”: punkt, który jest kopią wiersza ręcznego, nie ma tam własnego wiersza.
// „Spożycie” zostaje takie, jakby ten wiersz nadal stał. Gdy jedna kopia służyła wierszowi i punktowi naraz, poprawka
// wiersza nie docierała do „Spożycia”, a zapis wizyty był odrzucany (e2e: tempo-gh-poprawka-po-otwarciu.spec.mjs).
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
  const importuj = (env, dane = { ageMonths: null, height: null, weight: null }, options = {}) => env.win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth({
    readGhTherapyPointsFromModuleStorage: () => env.win.ghTherapyPoints, writeGhTherapyPointsToModuleStorage() {},
    addAdvMeasurementRow: () => env.advC.appendChild(pustyAdv()), getUserBasics: () => dane, ...options,
  });

  const DZIEN = '2024-06-17', zDniem = (r, dzien = DZIEN) => { r.setAttribute('data-measurement-date', dzien); return r; };
  it.each([
    ['dawny punkt i wiersz z identyfikatorem', punkt(), reczny()],
    ['dawny punkt i wiersz tylko z dniem', punkt(), zDniem(reczny(130, 26, ''))],
    ['bliska kopia (0,1 cm)', punkt({ height: 130.1 }), reczny()],
    ['wiersz poprawiony po zapisie punktu z jego identyfikatorem', punkt({ measurementUid: UID }), reczny(130, 27)],
    ['wiersz przeniesiony po zapisie punktu na inny miesiąc', punkt({ measurementUid: UID }), reczny(130, 26, UID, 1)],
    ['dzień wiersza poprawiony po zapisie punktu', punkt({ measurementUid: UID, dateISO: DZIEN }), zDniem(reczny(), '2024-06-18')],
    ['punkt bez własnego id', punkt({ id: undefined }), reczny(), 'legacy:96:130:26:start'],
  ])('dwie zapisane historie, %s: lustro zostaje z oznaczeniem, obok kopii wiersza i bez niej', async (_opis, p, wiersz, id = 'gh-1') => {
    for (const reszta of [[], [kopia(130, 26, UID)], [kopia()], [kopia(130, 27, UID)]]) for (const odwrotnie of [false, true]) {
      const jedyne = lustro(130, 26, id), spozycie = odwrotnie ? [jedyne, ...reszta] : [...reszta, jedyne];
      const env = scena([p], [wiersz], spozycie), przed = wiersze(env);
      // Przed importem (np. zaraz po odświeżeniu strony) i po nim, przy każdym kolejnym parowaniu.
      expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
      await importuj(env);
      expect(env.advC.children, 'punkt nie ma własnego wiersza we „Wzrastaniu”').toEqual([wiersz]);
      expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
      expect(env.intC.children).toEqual(spozycie);
      expect(wiersze(env)).toEqual(przed);
    }
  });

  // Punkt przykryty równym wierszem już przed P-TEMPO-GH-KOPIA: oba bez identyfikatora i dnia albo z tym samym.
  // Lustro znika wtedy jak dotąd (P-GH-TOZSAMOSC, reguła 5), bo „Spożycie” ma kopię wiersza. Jedyna kopia zostaje.
  it.each([
    ['oba bez identyfikatora i dnia', punkt(), () => reczny(130, 26, '')],
    ['oba bez identyfikatora i dnia, bliska kopia (0,1 cm)', punkt({ height: 130.1 }), () => reczny(130, 26, '')],
    ['punkt z identyfikatorem wiersza', punkt({ measurementUid: UID }), () => reczny()],
    ['punkt z identyfikatorem wiersza, dzień tylko w wierszu', punkt({ measurementUid: UID }), () => zDniem(reczny())],
    ['punkt z dniem wiersza', punkt({ dateISO: DZIEN }), () => zDniem(reczny())],
  ])('dwie zapisane historie, %s: lustro obok równej kopii wiersza znika, a jako jedyna kopia zostaje', async (_opis, p, nowy) => {
    for (const [reszta, zostaje] of [[[kopia(130, 26, UID)], false], [[kopia()], false], [[], true], [[kopia(130, 27, UID)], true], [[kopia(123, 22)], true]]) {
      const wiersz = nowy(), env = scena([p], [wiersz], [...reszta, lustro(p.height)]);
      await importuj(env);
      expect(odtworzNiezalezne(env)).toMatchObject({ mutated: !zostaje });
      expect(env.advC.children).toEqual([wiersz]);
      expect(wiersze(env)).toEqual([...reszta.map(r => [Number(r._inputs['.intake-ht'].value), Number(r._inputs['.intake-wt'].value), '']),
        ...(zostaje ? [[p.height, 26, 'gh-1']] : [])]);
      expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
    }
  });

  it('po poprawce albo usunięciu wiersza punkt wraca do „Wzrastania” i łączy się ze swoim lustrem', async () => {
    for (const wiersz of [reczny(130, 27), null]) {
      const inna = kopia(123, 22), jedyne = lustro(), env = scena([punkt()], [wiersz, reczny(123, 22, 'obs-inny')].filter(Boolean), [inna, jedyne]);
      expect(odtworzNiezalezne(env), 'przed importem').toMatchObject({ mutated: false });
      await importuj(env);
      const wlasny = env.advC.children.find(r => r.getAttribute('data-gh-id') === 'gh-1');
      expect(opisAdv(wlasny)).toMatchObject({ y: '8', m: '0', h: '130', w: '26' });
      expect(odtworzNiezalezne(env)).toMatchObject({ mutated: false });
      expect(env.intC.children).toEqual([inna, jedyne]);
      expect(env.advC.children.filter(r => r.getAttribute('data-gh-id') === 'gh-1')).toEqual([wlasny]);
    }
  });

  // „Zastosuj dane” w wizycie z dwiema zapisanymi historiami nie paruje tabel: o kopiach rozstrzyga K13, a „Spożycie”
  // dogania przy zapisie albo otwarciu. Przy jednej historii tabele parują się raz, z wierszem punktu już na miejscu.
  const okno = (env, dwie, parowanie) => Object.assign(env.win, { readGhTherapyPointsFromModuleStorage: () => env.win.ghTherapyPoints,
    writeGhTherapyPointsToModuleStorage() {}, addAdvMeasurementRow: () => env.advC.appendChild(pustyAdv()), getUserBasics: () => ({}),
    vildaShouldPreserveRestoredGrowthSync: () => dwie, vildaEnsureAdvancedIntakePairing: parowanie });
  it.each([[true, 0], [false, 1]])('po „Zastosuj dane” (dwie zapisane historie: %s) tabele parują się %i raz(y)', (dwie, ile) => {
    const env = scena([punkt()], [reczny(130, 27)], [kopia(130, 27, UID)]), parowania = [];
    okno(env, dwie, () => parowania.push(env.advC.children.length));
    env.win.VildaAdvancedGrowth.refreshTherapyRows();
    expect(env.advC.children).toHaveLength(2);
    expect(parowania, 'parowanie po dodaniu wiersza punktu').toEqual(Array(ile).fill(2));
  });

  // Kalorie biorą ostatni wiersz miesiąca. Lustro dodane po poprawce stanęłoby za poprawioną kopią i przywróciło dawną
  // masę, a przed P-TEMPO-GH-KOPIA takiego lustra w tej wizycie nie było (oba wpisy bez identyfikatora i dnia).
  it('jedna zapisana historia, oba bez identyfikatora: poprawka nie dodaje do „Spożycia” lustra z dawną masą', async () => {
    const wiersz = reczny(130, 26, ''), drugi = RECZNY(), env = scena([punkt()], [wiersz, drugi], []);
    okno(env, false, () => paruj(env));
    // Parowanie bywa pierwsze (np. po odświeżeniu strony), zanim import rozstrzygnie, który punkt zasłania wiersz.
    paruj(env);
    expect(wiersze(env)).toEqual([[130, 26, ''], [123.9, 35, '']]);
    const wzrastanie = () => env.advC.children.filter(r => r.getAttribute('data-gh-id')).map(r => Number(r._inputs['.adv-weight'].value));
    // „Dane i pomiary” zmieniają wiersz i jego kopię, a poprawiony wiersz dostaje identyfikator.
    const popraw = masa => {
      wiersz._inputs['.adv-weight'].value = env.intC.children.find(r => sync(r) === sync(wiersz))._inputs['.intake-wt'].value = String(masa);
      wiersz.setAttribute('data-measurement-uid', UID);
      env.win.VildaAdvancedGrowth.refreshTherapyRows();
    };
    await importuj(env);
    paruj(env);
    const otwarta = [[130, 26, ''], [123.9, 35, '']];
    expect(wiersze(env)).toEqual(otwarta);
    // 26 → 27 kg, z powrotem 26 kg i 28 kg: punkt wraca do „Wzrastania” albo ustępuje, a „Spożycie” ma samą kopię wiersza.
    for (const [masa, wlasny] of [[27, [26]], [26, []], [28, [26]]]) {
      popraw(masa);
      expect(wzrastanie()).toEqual(wlasny);
      expect(wiersze(env)).toEqual([[130, masa, ''], otwarta[1]]);
    }
    // Także po dopisaniu kolejnego pomiaru, które paruje tabele od nowa.
    env.advC.appendChild(adv(9, 0, 135, 30));
    paruj(env);
    expect(wiersze(env)).toEqual([[130, 28, ''], otwarta[1], [135, 30, '']]);
    // Następny import (np. po zapisaniu punktu w Karcie) daje lustro jak dotąd.
    await importuj(env);
    paruj(env);
    expect(wiersze(env)).toEqual([[130, 28, ''], otwarta[1], [135, 30, ''], [130, 26, 'gh-1']]);
  });

  it('jedna zapisana historia: lustro, które stało obok kopii wiersza, zostaje po poprawce i łączy się z wierszem punktu', async () => {
    const wiersz = reczny(), env = scena([punkt()], [wiersz], []);
    okno(env, false, () => paruj(env));
    await importuj(env);
    paruj(env);
    const lustroPunktu = env.intC.children.find(r => r.getAttribute('data-gh-id')), kolejnosc = env.intC.children.slice();
    wiersz._inputs['.adv-weight'].value = env.intC.children.find(r => sync(r) === sync(wiersz))._inputs['.intake-wt'].value = '27';
    env.win.VildaAdvancedGrowth.refreshTherapyRows();
    expect(wiersze(env).sort((a, b) => a[1] - b[1])).toEqual([[130, 26, 'gh-1'], [130, 27, '']]);
    expect(env.intC.children, 'kolejność wierszy jak przy otwarciu').toEqual(kolejnosc);
    expect(env.intC.children.map((r, i) => r === kolejnosc[i])).toEqual([true, true]);
    expect(sync(env.advC.children.find(r => r.getAttribute('data-gh-id')))).toBe(sync(lustroPunktu));
  });

  // Punkt z identyfikatorem wiersza to ten sam pomiar, więc nie ma tu osobnej kopii, choć przed regułą miał własny wiersz.
  // Gdy lekarz usunie wiersz, pomiar punktu wraca do obu tabel. W „Spożyciu” staje przed wierszem wpisanym na nowo:
  // kalorie biorą ostatni wiersz miesiąca, więc za nim zasłoniłby kolejną poprawkę.
  it.each([
    ['dawną masą', punkt({ measurementUid: UID }), () => reczny(130, 27)],
    ['innym dniem', punkt({ measurementUid: UID, dateISO: DZIEN }), () => zDniem(reczny(130, 26), '2024-06-18')],
  ])('jedna zapisana historia, punkt z identyfikatorem wiersza i %s wraca do „Spożycia” po usunięciu wiersza', async (_opis, p, nowy) => {
    for (const wpisany of [[], [28]]) {
      const wiersz = nowy(), env = scena([p], [RECZNY(), wiersz], []), inny = [123.9, 35, ''];
      okno(env, false, () => paruj(env));
      await importuj(env);
      expect(wiersze(env)).toEqual([inny, [130, Number(wiersz._inputs['.adv-weight'].value), '']]);
      wiersz.remove(); env.intC.children[1].remove();
      wpisany.forEach(masa => { env.advC.appendChild(reczny(130, masa, 'obs-nowy')); env.intC.appendChild(kopia(130, masa, 'obs-nowy')); });
      env.win.VildaAdvancedGrowth.refreshTherapyRows();
      expect(wiersze(env)).toEqual([inny, [130, 26, 'gh-1'], ...wpisany.map(masa => [130, masa, ''])]);
      expect(env.advC.children.filter(r => r.getAttribute('data-gh-id') === 'gh-1')).toHaveLength(1);
    }
  });

  // Usunięcie ostatniego wiersza zostawia pusty. Dotąd wiersz punktu stał obok, więc pusty nie powstawał, a kolejny
  // pomiar z tego miesiąca był nowym wierszem w obu tabelach.
  it('po usunięciu jedynego wiersza wiersz punktu zajmuje miejsce pustego', () => {
    for (const [wiersze, ile] of [[[null], 1], [[null, reczny(123, 22, 'obs-inny')], 3], [[reczny(130, 27)], 2]]) {
      const env = scena([punkt()], wiersze.map(r => r || pustyAdv()), [lustro()]);
      env.advC.children.forEach(r => { r._inputs['.remove-measure'] = { click: () => r.remove() }; });
      Object.assign(env.win, { readGhTherapyPointsFromModuleStorage: () => env.win.ghTherapyPoints, writeGhTherapyPointsToModuleStorage() {},
        addAdvMeasurementRow: () => env.advC.appendChild(pustyAdv()), getUserBasics: () => ({}), vildaShouldPreserveRestoredGrowthSync: () => true });
      env.win.VildaAdvancedGrowth.refreshTherapyRows();
      expect(env.advC.children).toHaveLength(ile);
      expect(env.advC.children.filter(r => r.getAttribute('data-gh-id') === 'gh-1')).toHaveLength(1);
    }
  });

  it('lustro usuniętego punktu i drugie lustro tego samego punktu znikają jak dotąd', () => {
    const usuniety = scena([], [reczny()], [lustro()]);
    expect(odtworzNiezalezne(usuniety)).toMatchObject({ mutated: true });
    expect(usuniety.intC.children).toEqual([]);
    const pierwsze = lustro(), podwojne = scena([punkt()], [reczny()], [pierwsze, lustro()]);
    odtworzNiezalezne(podwojne);
    expect(podwojne.intC.children).toEqual([pierwsze]);
  });

  // „Scal pacjentów” potrafi zostawić dwie wersje punktu z jednym identyfikatorem (P-GH-NAPRAWA). Jedna jest kopią wiersza,
  // druga ma własny wiersz i własną kopię w „Spożyciu”. Obie noszą ten sam znacznik, więc nie wolno ich mylić.
  it.each([
    ['dawny punkt i wiersz z identyfikatorem', punkt(), () => reczny()],
    ['punkt z identyfikatorem wiersza', punkt({ measurementUid: UID }), () => reczny()],
    ['oba bez identyfikatora i dnia', punkt(), () => reczny(130, 26, '')],
  ])('dwie wersje punktu z jednym identyfikatorem, %s: wiersz i kopia drugiej wersji zostają', async (_opis, p, nowy) => {
    for (const inna of [punkt({ ageMonths: 6, height: 133 }), punkt({ ageYears: 7, ageMonths: 6, height: 127 })]) for (const odwrotnie of [false, true]) {
      const lista = odwrotnie ? [inna, p] : [p, inna], miesiac = inna.ageYears * 12 + inna.ageMonths, wiersz = nowy();
      const wzrastanie = env => env.advC.children.map(r => [Number(r._inputs['.adv-height'].value), r.getAttribute('data-gh-id') || '']);
      // Dwie zapisane historie: „Spożycie” ma kopię wiersza i kopię drugiej wersji.
      const jejLustro = intake(inna.ageYears, inna.ageMonths, inna.height, 26, ZNACZNIK), spozycie = [kopia(130, 26, UID), jejLustro];
      const dwie = scena(lista, [wiersz], spozycie);
      expect(odtworzNiezalezne(dwie), 'przed importem').toMatchObject({ mutated: false });
      for (let raz = 0; raz < 3; raz += 1) {
        await importuj(dwie);
        expect(odtworzNiezalezne(dwie)).toMatchObject({ mutated: false });
        expect(wzrastanie(dwie), `miesiąc ${miesiac}, import ${raz + 1}`).toEqual([[130, ''], [inna.height, 'gh-1']]);
        expect(dwie.intC.children).toEqual(spozycie);
      }
      // Jedna historia: tabela „Spożycie” dopiero powstaje.
      const jedna = scena(lista, [nowy()], []);
      for (let raz = 0; raz < 2; raz += 1) {
        await importuj(jedna);
        paruj(jedna);
        expect(wzrastanie(jedna)).toEqual([[130, ''], [inna.height, 'gh-1']]);
        expect(wiersze(jedna).sort((a, b) => a[0] - b[0])).toEqual([[130, 26, ''], [inna.height, 26, 'gh-1']].sort((a, b) => a[0] - b[0]));
      }
    }
  });

  // Obie wersje są kopiami wierszy. Kopia ze znacznikiem jest jedna, jak dotąd, i należy do wersji, która miała dawniej własny wiersz.
  it.each([
    ['oba wiersze z identyfikatorem', UID, [130, 133]], ['pierwszy wiersz bez identyfikatora', '', [133]],
  ])('dwie wersje punktu, obie są kopiami wierszy (%s): „Spożycie” dostaje jedną kopię ze znacznikiem', async (_opis, uid, czyja) => {
    const p = punkt(), inna = punkt({ ageMonths: 6, height: 133 });
    for (const lista of [[p, inna], [inna, p]]) {
      const env = scena(lista, [reczny(130, 26, uid), adv(8, 6, 133, 26, { 'data-measurement-uid': 'obs-8-6' })], []);
      for (let raz = 0; raz < 2; raz += 1) {
        await importuj(env);
        paruj(env);
        expect(env.advC.children).toHaveLength(2);
        expect(wiersze(env).filter(w => !w[2]).sort((a, b) => a[0] - b[0])).toEqual([[130, 26, ''], [133, 26, '']]);
        const znaczone = wiersze(env).filter(w => w[2]);
        expect(znaczone).toHaveLength(1);
        expect(czyja).toContain(znaczone[0][0]);
      }
    }
  });

  it('dwie wersje punktu, druga równa bieżącemu pomiarowi: kopia pierwszej zostaje, a wiersza nie dostaje żadna', async () => {
    const biezacy = { ageMonths: 102, height: 133, weight: 26 }, inna = punkt({ ageMonths: 6, height: 133 });
    for (const lista of [[punkt(), inna], [inna, punkt()]]) {
      const jedyne = lustro(), wiersz = reczny(), env = scena(lista, [wiersz], [jedyne]);
      env.win._getUserBasics = () => biezacy;
      for (let raz = 0; raz < 2; raz += 1) {
        await importuj(env, biezacy);
        odtworzNiezalezne(env);
        expect(env.advC.children).toEqual([wiersz]);
        expect(env.intC.children).toEqual([jedyne]);
      }
    }
  });

  it('punkt równy bieżącemu pomiarowi: lustro znika z importem, jak dotąd, a nie w trakcie wpisywania liczb', async () => {
    const biezacy = { ageMonths: 96, height: 130, weight: 26 }, jedyne = lustro(), env = scena([punkt()], [], [jedyne]);
    env.win._getUserBasics = () => biezacy;
    odtworzNiezalezne(env);
    expect(env.intC.children).toEqual([jedyne]);
    await importuj(env, biezacy);
    odtworzNiezalezne(env);
    expect(env.intC.children).toEqual([]);
  });

  // Jedna zapisana historia (wizyty sprzed 28.09.2026 zwykle nie mają historii „Spożycia”): tabela dopiero powstaje.
  // Dotąd lustro powstawało z wiersza punktu, więc wizyta zapisywała kopię wiersza i kopię punktu.
  it('jedna zapisana historia: „Spożycie” dostaje kopię wiersza i kopię punktu, raz', async () => {
    for (const odwrotnie of [false, true]) {
      const wiersz = reczny(130.1, 26), drugi = RECZNY(), env = scena([punkt()], odwrotnie ? [drugi, wiersz] : [wiersz, drugi], []);
      await importuj(env);
      paruj(env);
      const oczekiwane = [[123.9, 35, ''], [130, 26, 'gh-1'], [130.1, 26, '']];
      expect(wiersze(env).sort((a, b) => a[0] - b[0])).toEqual(oczekiwane);
      expect(env.advC.children).toHaveLength(2);
      const znajdz = h => env.intC.children.find(r => Number(r._inputs['.intake-ht'].value) === h);
      expect(sync(znajdz(130.1))).toBe(sync(wiersz)); expect(sync(znajdz(123.9))).toBe(sync(drugi));
      paruj(env);
      expect(wiersze(env).sort((a, b) => a[0] - b[0])).toEqual(oczekiwane);
      expect(env.advC.children).toHaveLength(2);
      // Usunięcie wiersza zabiera tylko jego kopię. Punkt wraca do „Wzrastania” i ma tam swoje lustro.
      const lustroPunktu = znajdz(130);
      env.win.handleAdvancedIntakeAdvancedMeasurementRowRemove(wiersz, opcje(env));
      await importuj(env);
      paruj(env);
      expect(wiersze(env).sort((a, b) => a[0] - b[0])).toEqual(oczekiwane.slice(0, 2));
      const wlasny = env.advC.children.find(r => r.getAttribute('data-gh-id') === 'gh-1');
      expect(sync(wlasny)).toBe(sync(lustroPunktu));
    }
  });

  it.each([
    ['punkt z identyfikatorem wiersza', punkt({ measurementUid: UID }), reczny()],
    ['ten punkt po poprawce wiersza', punkt({ measurementUid: UID }), reczny(130, 27)],
    ['wiersz bez identyfikatora i dnia', punkt(), reczny(130, 26, '')],
  ])('jedna zapisana historia, %s: jeden pomiar i jedna kopia', async (_opis, p, wiersz) => {
    const env = scena([p], [wiersz], []);
    await importuj(env);
    paruj(env);
    expect(wiersze(env)).toEqual([[130, Number(wiersz._inputs['.adv-weight'].value), '']]);
    expect(env.advC.children).toEqual([wiersz]);
  });
});
