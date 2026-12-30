// Licznik odsyłania (E3-PR0b, tests/support/licznik-odsylania.mjs): przypadki na syntetycznych trójkach (przed, po,
// ładunek) — warstwy echa, reguły pola (T domyślna, A i B diagnostyczne), klasy, przydział, usunięcia, żądania jak
// Bob_wez, strony, bajty realne, budżet minuty slotu, echo na klonach na kluczach E, strażnik pól zawsze obecnych
// i odcisk zgodny z sejfem; od E3-PR0e2a kanon wersji warstwy po2a bez rev i bez pól POLA_POMIJANE (chwila przypisania
// wersji do karty, jak Bev_ECHO_POMIJANE sejfu). Dane wyłącznie fikcyjne („Ala”, masy umowne).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as LO from '../support/licznik-odsylania.mjs';
import { repo, wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

const T0 = '2026-03-02T08:00:00.000Z', T1 = '2026-03-02T09:00:00.000Z', T2 = '2026-03-02T10:00:00.000Z';
const tresc = (sid, o = {}) => ({ user: { weight: 20 }, visit: { version: 1, visitId: 'w-' + sid }, ...o });
const wersja = (sid, o = {}) => ({ snapshotId: sid, savedAtISO: T0, rev: 1, updatedAtISO: T0, ...o, payload: tresc(sid, o.payload || {}) });
const karta = (pid, wersje, o = {}) => ({ patientId: pid, header: { firstName: 'Ala' }, createdAtISO: T0, lastSavedAtISO: T0, snapshots: wersje, ...o });
const lad = (o = {}) => ({ patients: [], snapshotTombstones: [], tombstones: [], ...o });
const wpis = (pid, sid, o = {}) => ({ patientId: pid, snapshotId: sid, deletedAtISO: T1, savedAtISO: T0, rev: 1, updatedAtISO: T0, visitIdentity: { version: 1, visitId: 'w-' + sid }, payload: tresc(sid), ...o });
const bezVisit = (w) => { const { visit: _v, ...p } = w.payload; return { ...w, payload: p }; };
const echo = (przed, po, P, o = {}) => LO.echoScalenia(przed, po, P, o);
const warstwy = (l) => Object.fromEntries(['surowe', 'po2a', 'wykA', 'wykB', 'wykT'].map((w) => [w, LO.wierszeEcha(w === 'surowe' ? l : l.filter((r) => r[w])).length]));

describe('licznik odsyłania: warstwy echa, reguły pola, klasy i przydział', () => {
});

describe('licznik odsyłania: echo na klonach, pola zawsze obecne i odcisk', () => {
  it('odcisk modułu równy Bgw_odcisk sejfu (kod wycięty z vilda_vault.js)', () => {
    const src = readFileSync(path.join(repo, 'vilda_vault.js'), 'utf8');
    const sejf = new Function(`${wytnijFunkcje(src, 'Bgw_kanon')}\n${wytnijFunkcje(src, 'Bgw_odcisk')}\nreturn Bgw_odcisk;`)();
    const korekta = { version: 1, ancestors: ['1'.repeat(64)], alternatives: [], history: [] };
    const konflikt = { ...korekta, alternatives: [{ atISO: T1, ancestors: korekta.ancestors, payload: tresc('v', { user: { weight: 31 } }) }] };
    const probki = [
      tresc('v', { _visitCorrection: korekta }), tresc('v', { _visitCorrection: konflikt }),
      tresc('v'), bezVisit(wersja('v')).payload, { b: [3, { z: 'ż', a: null }], a: 'Ala', _pinned: true, _pinnedState: { pin: true, at: T0, h: 'x.1' }, _contentAtISO: T1 },
      { user: { weight: 20.5, height: 120, dobISO: '2016-03-12' }, visit: { version: 1, visitId: 'ąę' }, lista: [] },
    ];
    for (const t of probki) expect(LO.odcisk(t)).toBe(sejf(t));
    expect(LO.odcisk({ a: 1, b: 2 })).toBe(LO.odcisk({ b: 2, a: 1 }));
    expect(LO.odcisk(tresc('v'))).not.toBe(LO.odcisk(bezVisit(wersja('v')).payload));
    expect(LO.odcisk(tresc('v', { _visitCorrection: konflikt }))).toBe(LO.odcisk(tresc('v')));
    const stan = (data, weight) => lad({ patients: [karta('P', [wersja('v', { payload: { user: { weight }, _visitCorrection: data } })])] });
    // Po scaleniu dochodzi tylko zachowana alternatywa wobec ładunku. Wymaga odesłania mimo równości odcisków.
    const wynik = echo(stan(korekta, 31), stan(konflikt, 20), stan(korekta, 20));
    expect(wynik.map(r => r.klasa)).toEqual(['równoległe korekty']);
    expect(warstwy(wynik)).toEqual({ surowe: 1, po2a: 1, wykA: 1, wykB: 1, wykT: 1 });
    const kosz = data => lad({ patients: [karta('P', [wersja('w')])],
      snapshotTombstones: [wpis('P', 'v', { payload: tresc('v', { _visitCorrection: data }) })] });
    const wpisy = echo(lad({ patients: [karta('P', [wersja('w')])] }), kosz(konflikt), kosz(korekta));
    expect(wpisy.map(r => [r.klasa, r.wykT])).toEqual([['R4a′', true]]);
  });
});

describe('licznik odsyłania: żądania, strony, bajty realne i budżet minuty slotu', () => {
});

// E3-PR0c: model odsyłania (wyrocznia sejfu z włączonym przełącznikiem odsyłania) i warstwa „odesłane”.
describe('licznik odsyłania: model odsyłania poprawionych wizyt (E3-PR0c) i warstwa „odesłane”', () => {
  const zdarzenie = (o) => ({ event: { kind: 'snap', key: 'P/v', atISO: T1, dev: null }, ...lad(o) });
  const zlozony = () => {
    const przed = lad({ patients: [karta('P', [wersja('v', { payload: { _pinned: true, _pinnedState: { pin: true, at: T1 } } })])] });
    const P = { patients: [karta('P', [wersja('v', { rev: 2, updatedAtISO: T1, payload: { user: { weight: 17.2 } } })])] };
    const po = lad({ patients: [karta('P', [wersja('v', { rev: 3, updatedAtISO: T1, payload: { user: { weight: 17.2 }, _pinned: true, _pinnedState: { pin: true, at: T1 } } })])] });
    return { przed, P, po };
  };
});

// E3-PR0d: model odsyłania wpisów Kosza (stomb, klucz = snapshotId) — warstwa wykonalna reguły pola bez samego
// wygaśnięcia treści (względem stanu przed scaleniem i względem ładunku po regule pola).
describe('licznik odsyłania: model odsyłania wpisów Kosza (E3-PR0d)', () => {
  const zd = (kind, key, o) => ({ event: { kind, key, atISO: T1, dev: null }, ...lad(o) });
  const gw = { pin: true, at: T1 };
  const karty = () => [karta('P', [wersja('w')])];
  const modelK = (przed, po, P) => LO.modelEcha(przed, po, P).wiersze.filter((r) => r.kind === 'stomb').map((r) => [r.k, r.wLadunku, r.klasa]);
  const bezTresci = (e) => { const { payload: _p, ...r } = e; return r; };
});

// E3-PR0d2: model odsyłania ukrytego wpisu Kosza karty usuniętej — wpis Kosza wersji, którą ładunek zdarzenia niósł pod
// kartą P, zostaje po scaleniu, choć wersji nie ma pod żadną kartą; wersja wygrywa z każdym elementem wpisu (z żadnym
// nie przegrywa w rozstrzygnięciu „nagrobek wygrywa z wersją” z kodu wyciętego z sejfu, LO.wygrywaZKodu); karty żadnego
// elementu wpisu nie ma; karta P przegrała
// z nagrobkiem pacjenta. Granica liczona z kopert i ładunków partii, przypisanie kopert klucza najpierw do odsyłania
// wpisów E3-PR0d.
describe('licznik odsyłania: model odsyłania ukrytego wpisu Kosza karty usuniętej (E3-PR0d2)', () => {
  const nagrobekWygrywa = LO.wygrywaZKodu(readFileSync(path.join(repo, 'vilda_vault.js'), 'utf8'), wytnijFunkcje);
  const T_PO = '2026-03-02T11:00:00.000Z'; // później niż T2
  const zd = (kind, key, o) => ({ event: { kind, key, atISO: T2, dev: null }, ...lad(o) });
  const nagrobek = (pid, at = T2) => ({ patientId: pid, deletedAtISO: at });
  // Stan po „Usuń pacjenta” na tym urządzeniu: wpis Kosza v pod P (Kosz o T1), nagrobek P (T2), bez karty P.
  const ukryty = (o = {}) => lad({ snapshotTombstones: [wpis('P', 'v')], tombstones: [nagrobek('P')], ...o });
  // Koperta snap P/v z wersją zmienioną po Koszu (T2) pod kartą P zapisaną o T1.
  const snapV = (w = {}, k = {}) => zd('snap', 'P/v', { patients: [karta('P', [wersja('v', { updatedAtISO: T2, ...w })], k)] });
  const model = (przed, po, P) => LO.modelStanu(przed, po, P, { nagrobekWygrywa }).map((r) => [r.k, r.retencja]);
});

// E3-PR0d2: model ze stanu bierze z sejfu wyłącznie rozstrzygnięcie „nagrobek wygrywa z wersją” (Bkz_wygrywa z chwilą
// zmiany i stanem gwiazdki wersji) — kod wycięty z vilda_vault.js (LO.wygrywaZKodu), wzór „odcisk z kodu wyciętego”
// wyżej. Strażnik „wycięte = sejf”: domknięcie wywołań w bieżącym sejfie = lista licznika, jedyna zmienna modułu,
// bez zegara, licznik bez własnych kopii tych funkcji, tekst wycinka = tekst deklaracji, wywołanie w bloku
// P-DZIENNIK-ZDARZEN (część odsyłania) z tymi samymi argumentami co w modelu, próbki.
describe('licznik odsyłania: rozstrzygnięcie „nagrobek wygrywa z wersją” z kodu sejfu (wycięte = sejf)', () => {
  const src = readFileSync(path.join(repo, 'vilda_vault.js'), 'utf8');
  const drzewo = async () => {
    const { parse } = await import('acorn');
    const { analyze } = await import('eslint-scope');
    const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'script', ranges: true });
    const sm = analyze(ast, { ecmaVersion: 2022, sourceType: 'script' });
    // Inspect the body scope, not the recursive name binding of the vault initializer.
    const zI = sm.acquire(ast.body[0].expression.callee, true);
    expect(zI.type).toBe('function');
    const dekl = new Map();
    const ile = new Map();
    const zmienneModulu = new Map();
    for (const z of zI.variables) for (const d of z.defs) {
      if (d.type === 'Variable') { if (!zmienneModulu.has(z.name)) zmienneModulu.set(z.name, []); zmienneModulu.get(z.name).push(d.parent); }
      if (d.type !== 'FunctionName') continue;
      ile.set(z.name, (ile.get(z.name) || 0) + 1);
      if (!dekl.has(z.name)) dekl.set(z.name, d.node);
    }
    const refs = (node) => { const out = new Set(); const odw = (z) => { for (const r of z.references) if (r.resolved && r.resolved.scope === zI) out.add(r.resolved.name); for (const c of z.childScopes) odw(c); }; odw(sm.acquire(node)); return out; };
    const q = ['Bkz_wygrywa', 'Bkz_zmiana', 'Bgw_stan'];
    const funkcje = new Set();
    const zmienne = new Set();
    while (q.length) { const n = q.shift(); if (funkcje.has(n) || !dekl.has(n)) continue; funkcje.add(n); for (const w of refs(dekl.get(n))) { if (dekl.has(w)) q.push(w); else zmienne.add(w); } }
    return { ast, dekl, ile, funkcje, zmienne, zmienneModulu };
  };
  // Zegar w ciele funkcji (jak B7 w tests/unit/sync-zdarzenia-buildery.test.mjs).
  const zegar = (node) => {
    const z = [];
    const idz = (n) => {
      if (!n || typeof n.type !== 'string') return;
      if (n.type === 'NewExpression' && n.callee.type === 'Identifier' && n.callee.name === 'Date' && n.arguments.length === 0) z.push('new Date()');
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'Date') z.push('Date()');
      // Date.parse(x) — czysta funkcja argumentu, nie zegar (Bnp_iso, wołana przy części Kosza E3-PR0e2b)
      if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && ['Date', 'performance'].includes(n.object.name) && !(n.object.name === 'Date' && !n.computed && n.property.name === 'parse')) z.push(n.object.name + '.…');
      for (const k of Object.keys(n)) { const x = n[k]; if (Array.isArray(x)) x.forEach(idz); else if (x && typeof x.type === 'string') idz(x); }
    };
    idz(node.body);
    return z;
  };
  it('domknięcie wywołań Bkz_wygrywa, Bkz_zmiana i Bgw_stan w sejfie = lista licznika; jedyna zmienna modułu w nim — Bgw_czPam; bez zegara; licznik bez własnych deklaracji tych funkcji', async () => {
    const { dekl, funkcje, zmienne } = await drzewo();
    expect([...funkcje].sort(), 'domknięcie = WYGRYWA_Z_SEJFU').toEqual([...LO.WYGRYWA_Z_SEJFU].sort());
    expect([...zmienne].sort(), 'zmienne modułu w domknięciu = STALE_WYGRYWA').toEqual([...LO.STALE_WYGRYWA].sort());
    expect([...funkcje].filter((n) => zegar(dekl.get(n)).length), 'funkcje z zegarem w domknięciu').toEqual([]);
    expect(zegar({ body: (await import('acorn')).parse('function f() { return Date.now(); }', { ecmaVersion: 'latest' }).body[0].body }), 'samokontrola wykrywacza zegara').toEqual(['Date.…']);
    expect(zegar({ body: (await import('acorn')).parse('function f(x) { return Date.parse(x); }', { ecmaVersion: 'latest' }).body[0].body }), 'samokontrola: Date.parse(x) nie jest zegarem').toEqual([]);
    const tekstLO = readFileSync(path.join(repo, 'tests/support/licznik-odsylania.mjs'), 'utf8');
    expect([...LO.WYGRYWA_Z_SEJFU, ...LO.STALE_WYGRYWA].filter((n) => new RegExp(`(?:function\\s+${n}\\s*\\(|(?:const|let|var)\\s+${n}\\s*=)`).test(tekstLO)), 'deklaracje w liczniku').toEqual([]);
  });
  it('tekst wycinka = tekst deklaracji: dla każdej funkcji domknięcia jedna deklaracja, a wytnijFunkcje daje dokładnie jej tekst; stała Bgw_czPam zadeklarowana raz, a LO.stalaZKodu daje dokładnie tekst jej deklaracji z drzewa składni', async () => {
    const { dekl, ile, funkcje, zmienneModulu } = await drzewo();
    const zle = [...funkcje].filter((n) => ile.get(n) !== 1 || wytnijFunkcje(src, n) !== src.slice(dekl.get(n).start, dekl.get(n).end));
    expect(zle, 'funkcje z wieloma deklaracjami albo wycinkiem innym niż deklaracja').toEqual([]);
    expect(funkcje.size, 'kontrola: domknięcie niepuste').toBe(LO.WYGRYWA_Z_SEJFU.length);
    for (const n of LO.STALE_WYGRYWA) {
      expect((src.match(new RegExp(`\\nconst ${n} = `, 'g')) || []).length, `deklaracje stałej ${n} (tekst)`).toBe(1);
      const d = zmienneModulu.get(n) || [];
      expect(d.map((x) => [x.kind, x.declarations.length]), `deklaracje stałej ${n} w zasięgu modułu`).toEqual([['const', 1]]);
      expect(LO.stalaZKodu(src, n), `wycinek stałej ${n} = deklaracja`).toBe(src.slice(d[0].start, d[0].end));
    }
  });
  it('w bloku P-DZIENNIK-ZDARZEN dokładnie jedno wywołanie Bkz_wygrywa — w Bev_wstepUkrytych, z drugim argumentem Bkz_zmiana(X) i trzecim Bgw_stan(X, X.payload) dla tego samego X', async () => {
    const { ast } = await drzewo();
    const a = src.indexOf('/* P-DZIENNIK-ZDARZEN: poczatek bloku */');
    const b = src.indexOf('/* P-DZIENNIK-ZDARZEN: koniec bloku */');
    expect(a > 0 && b > a, 'kontrola: znaczniki bloku').toBe(true);
    const wyw = [];
    const idz = (n, f) => {
      if (!n || typeof n.type !== 'string') return;
      const g = n.type === 'FunctionDeclaration' && n.id ? n.id.name : f;
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'Bkz_wygrywa' && n.start > a && n.end < b) wyw.push({ f: g, n });
      for (const k of Object.keys(n)) { const x = n[k]; if (Array.isArray(x)) x.forEach((y) => idz(y, g)); else if (x && typeof x.type === 'string') idz(x, g); }
    };
    idz(ast, null);
    const t = (n) => src.slice(n.start, n.end);
    const forma = wyw.map(({ f, n }) => {
      const [, z, s] = n.arguments;
      const ok = n.arguments.length === 3 && z.type === 'CallExpression' && t(z.callee) === 'Bkz_zmiana' && z.arguments.length === 1
        && s.type === 'CallExpression' && t(s.callee) === 'Bgw_stan' && s.arguments.length === 2
        && t(s.arguments[0]) === t(z.arguments[0]) && t(s.arguments[1]) === `${t(z.arguments[0])}.payload`;
      return { funkcja: f, forma: ok };
    });
    expect(forma, 'wywołania Bkz_wygrywa w bloku').toEqual([{ funkcja: 'Bev_wstepUkrytych', forma: true }]);
  });
  it('próbki: Kosz przed wersją — wersja wygrywa; wersja nie późniejsza niż Kosz — Kosz; przycięcie bez gwiazdki — przycięcie; przycięcie przy gwiazdce wersji albo przypiętym rejestrze wpisu — wersja; przypięty rejestr wpisu przy wersji wcześniejszej niż Kosz — Kosz', () => {
    const rozstrzygnij = LO.wygrywaZKodu(src, wytnijFunkcje);
    const S = (o = {}) => wersja('v', o);
    const gw = { pin: true, at: T0 };
    expect(rozstrzygnij(wpis('P', 'v'), S({ updatedAtISO: T2 })), 'Kosz przed wersją').toBe(false);
    expect(rozstrzygnij(wpis('P', 'v'), S({ updatedAtISO: T1 })), 'wersja w chwili Kosza').toBe(true);
    expect(rozstrzygnij(wpis('P', 'v', { powod: 'retencja' }), S()), 'przycięcie bez gwiazdki').toBe(true);
    expect(rozstrzygnij(wpis('P', 'v', { powod: 'retencja' }), S({ payload: { _pinned: true } })), 'przycięcie przy gwiazdce wersji').toBe(false);
    expect(rozstrzygnij(wpis('P', 'v', { powod: 'retencja', gwiazdka: gw }), S()), 'przycięcie przy przypiętym rejestrze wpisu').toBe(false);
    expect(rozstrzygnij(wpis('P', 'v', { gwiazdka: gw }), S()), 'przypięty rejestr wpisu, wersja przed Koszem').toBe(true);
    expect(() => rozstrzygnij(wpis('P', 'v'), null), 'wersja null — wyjątek (sejf: jak wersja wygrywa)').toThrow();
  });
});
