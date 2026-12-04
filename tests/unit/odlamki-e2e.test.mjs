import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PLIK_CZASOW,
  WORKERY_NA_ODLAMEK,
  czasyZRaportow,
  korzen,
  liczbaOdlamkowPR,
  plikiZRaportu,
  podziel,
  porownajZPlaywrightem,
  symulujOdlamek,
  szacujCzasy,
  trescListy,
  uwagiDoRaportow,
  wczytajCzasy,
  wybierzPlikiPR,
  SIATKA_KALKULATORA_GH
} from '../support/odlamki-e2e.mjs';

// E2E-ODŁAMKI (zlecenie właściciela 2026-10-08): CI dzieli e2e na odłamki po zmierzonym czasie
// plików, a nie po liczbie testów (`--shard`). Ten plik pilnuje, że podział jest PODZIAŁEM — każdy
// plik w dokładnie jednym odłamku, nic nie ginie — że jest deterministyczny (runnery liczą go
// osobno i muszą dostać to samo) i że CI naprawdę z niego korzysta.

const plik = (nazwa, sekundy, poz, testy = 1) => ({ plik: nazwa, sekundy, poz, testy, zmierzony: true });
const nazwy = (odlamki) => odlamki.map((o) => o.pliki.map((p) => p.plik));

function sprawdzPodzial(wejscie, odlamki) {
  const wszystkie = odlamki.flatMap((o) => o.pliki.map((p) => p.plik));
  expect(new Set(wszystkie).size, 'żaden plik nie trafia do dwóch odłamków').toBe(wszystkie.length);
  expect([...wszystkie].sort(), 'każdy plik trafia do jakiegoś odłamka').toEqual(wejscie.map((p) => p.plik).sort());
  for (const o of odlamki) {
    const poz = o.pliki.map((p) => p.poz);
    expect(poz, 'pliki odłamka w kolejności Playwrighta').toEqual([...poz].sort((a, b) => a - b));
    // Czas liczony przyrostowo w poprawie (bez/z jednym plikiem) = pełna symulacja odłamka.
    expect(o.czas).toBeCloseTo(symulujOdlamek(o.pliki), 1);
  }
}

// Podział Playwrighta `--shard`: kolejne grupy plików, po liczbie testów (filterForShard).
function podzialPlaywrighta(pliki, n) {
  const razem = pliki.reduce((s, p) => s + p.testy, 0);
  const rozmiary = Array.from({ length: n }, () => Math.floor(razem / n));
  const reszta = razem - rozmiary.reduce((a, b) => a + b, 0);
  for (let i = 0; i < reszta; i += 1) rozmiary[i % n] += 1;
  const grupy = Array.from({ length: n }, () => []);
  let od = 0;
  let biezacy = 0;
  const granice = rozmiary.map((r) => { const g = [od, od + r]; od += r; return g; });
  for (const p of pliki) {
    const k = granice.findIndex(([a, b]) => biezacy >= a && biezacy < b);
    grupy[k === -1 ? n - 1 : k].push(p);
    biezacy += p.testy;
  }
  return grupy;
}

describe('symulujOdlamek — model kolejki workerów Playwrighta', () => {
  it('wolny worker bierze następny plik z kolejki', () => {
    expect(symulujOdlamek([plik('a', 10, 0), plik('b', 1, 1), plik('c', 1, 2), plik('d', 1, 3), plik('e', 1, 4)], 4)).toBe(10);
  });

  it('długi plik na końcu kolejki wydłuża ogon, choć suma jest ta sama', () => {
    expect(symulujOdlamek([plik('a', 1, 0), plik('b', 1, 1), plik('c', 1, 2), plik('d', 1, 3), plik('e', 10, 4)], 4)).toBe(11);
  });

  it('liczy w kolejności Playwrighta (pole poz), a nie w kolejności tablicy', () => {
    const odwrotnie = [plik('e', 10, 4), plik('d', 1, 3), plik('c', 1, 2), plik('b', 1, 1), plik('a', 1, 0)];
    expect(symulujOdlamek(odwrotnie, 4)).toBe(11);
  });

  it('na CI odłamek ma tyle workerów, ile liczbaWorkerow() w konfiguracji', () => {
    expect(WORKERY_NA_ODLAMEK).toBe(4);
    const konfig = fs.readFileSync(path.join(korzen, 'playwright.config.mjs'), 'utf8');
    expect(konfig).toMatch(/return process\.env\.CI \? 4 : undefined;/);
  });
});

describe('podziel — każdy plik w dokładnie jednym odłamku', () => {
  // Proste, powtarzalne liczby pseudolosowe (bez Math.random — wynik testu ma być stały).
  const generator = (ziarno) => () => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return ziarno / 2147483648; };

  it.each([1, 2, 3, 4, 5, 8])('%i odłamki: podział pełny i rozłączny dla 60 plików o różnych czasach', (n) => {
    const los = generator(n * 7919);
    const wejscie = Array.from({ length: 60 }, (_, i) => plik(`p${String(i).padStart(2, '0')}.spec.mjs`, Math.round(los() * 300 * 10) / 10, i, 1 + Math.floor(los() * 10)));
    const odlamki = podziel(wejscie, { odlamki: n });
    expect(odlamki).toHaveLength(n);
    sprawdzPodzial(wejscie, odlamki);
    expect(odlamki.reduce((s, o) => s + o.testy, 0)).toBe(wejscie.reduce((s, p) => s + p.testy, 0));
  });

  it('więcej odłamków niż plików: nadmiarowe odłamki są puste, nic nie ginie', () => {
    const wejscie = [plik('a.spec.mjs', 5, 0), plik('b.spec.mjs', 3, 1)];
    const odlamki = podziel(wejscie, { odlamki: 3 });
    sprawdzPodzial(wejscie, odlamki);
    expect(odlamki.filter((o) => !o.pliki.length)).toHaveLength(1);
  });

  it('gdy plików jest co najmniej tyle co odłamków, żaden odłamek nie zostaje pusty', () => {
    // Bez tej reguły poprawa wolałaby [5, 0, 0] od [5, 3, 0] — a pusta lista dla --test-list
    // to zero testów w odłamku.
    for (const czasy of [[5, 3, 1], [50, 1, 1, 1], [9, 9, 9, 1, 1, 1, 1], [7, 0, 0, 0], [0, 0, 0]]) {
      const wejscie = czasy.map((s, i) => plik(`h${i}.spec.mjs`, s, i));
      const odlamki = podziel(wejscie, { odlamki: 3 });
      sprawdzPodzial(wejscie, odlamki);
      expect(odlamki.every((o) => o.pliki.length > 0), JSON.stringify(nazwy(odlamki))).toBe(true);
    }
  });

  it('deterministyczny: te same wejście daje ten sam podział (trzy runnery liczą go osobno)', () => {
    const los = generator(42);
    const wejscie = Array.from({ length: 80 }, (_, i) => plik(`f${i}.spec.mjs`, Math.round(los() * 200), i, 3));
    expect(nazwy(podziel(wejscie, { odlamki: 3 }))).toEqual(nazwy(podziel(wejscie, { odlamki: 3 })));
    expect(nazwy(podziel(structuredClone(wejscie), { odlamki: 3 }))).toEqual(nazwy(podziel(wejscie, { odlamki: 3 })));
  });

  it('remisy czasów rozstrzyga nazwa pliku, nie kolejność tablicy', () => {
    const wejscie = ['c', 'a', 'd', 'b', 'e', 'f'].map((n, i) => plik(`${n}.spec.mjs`, 10, i));
    const odwrocone = [...wejscie].reverse();
    expect(nazwy(podziel(odwrocone, { odlamki: 3 }))).toEqual(nazwy(podziel(wejscie, { odlamki: 3 })));
  });

  it('odrzuca zdublowany plik i nieprawidłowy czas, zamiast liczyć po cichu', () => {
    expect(() => podziel([plik('a', 1, 0), plik('a', 2, 1)], { odlamki: 2 })).toThrow(/dwa razy/);
    expect(() => podziel([plik('a', Number.NaN, 0)], { odlamki: 2 })).toThrow(/nieprawidłowy czas/);
    expect(() => podziel([plik('a', 1, 0)], { odlamki: 0 })).toThrow(/dodatnią/);
    expect(() => podziel([{ plik: 'a', sekundy: 1, testy: 1 }], { odlamki: 1 })).toThrow(/pozycji/);
  });
});

describe('podziel — równowaga czasu', () => {
  const remisy = [5, 8, 11, 15, 2, 8, 16, 12, 1, 13, 6, 9]
    .map((sekundy, i) => plik(`r${i}.spec.mjs`, sekundy, i));

  it('przy niezmiennym maksimum nadal skraca kolejne odłamki', () => {
    const przed = podziel(remisy, { odlamki: 3, maksKrokow: 0 }).map((o) => o.czas).sort((a, b) => b - a);
    const odlamki = podziel(remisy, { odlamki: 3 });
    sprawdzPodzial(remisy, odlamki);
    expect(przed).toEqual([16, 15, 13]);
    expect(odlamki.map((o) => o.czas).sort((a, b) => b - a)).toEqual([16, 11, 8]);
  });

  it.each([1, 3, 4, 5])('%i workerów: poprawiony podział zgadza się z niezależną symulacją kolejki', (workery) => {
    const odlamki = podziel(remisy, { odlamki: 3, workery });
    expect(odlamki.flatMap((o) => o.pliki.map((p) => p.plik)).sort()).toEqual(remisy.map((p) => p.plik).sort());
    for (const o of odlamki) expect(o.czas).toBeCloseTo(symulujOdlamek(o.pliki, workery), 1);
  });

  it('układ jak w CI przed zmianą: drogie pliki na końcu alfabetu — podział po czasie wyrównuje odłamki', () => {
    // 90 plików po 4 testy; ostatnia trzecia alfabetu (jak koniec desktopu + projekt mobilny)
    // jest dwa razy droższa. --shard daje trzeciemu odłamkowi całą drogą część: 30 plików po
    // 40 s na 4 workerach = 320 s, gdy dwa pierwsze kończą po 160 s.
    const wejscie = Array.from({ length: 90 }, (_, i) => plik(`p${String(i).padStart(2, '0')}.spec.mjs`, i < 60 ? 20 : 40, i, 4));
    const poLiczbie = podzialPlaywrighta(wejscie, 3).map((g) => symulujOdlamek(g));
    const poCzasie = podziel(wejscie, { odlamki: 3 }).map((o) => o.czas);
    expect(poLiczbie).toEqual([160, 160, 320]);
    expect(Math.max(...poCzasie)).toBeLessThanOrEqual(240);
    expect(Math.max(...poCzasie) - Math.min(...poCzasie)).toBeLessThanOrEqual(20);
  });

  // 250 plików o skośnym rozkładzie czasu (dużo krótkich, kilka długich) — kształt jak w zestawie.
  const los = (() => { let z = 2024; return () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }; })();
  const skosne = Array.from({ length: 250 }, (_, i) => plik(`f${String(i).padStart(3, '0')}.spec.mjs`, Math.round((5 + los() * los() * 200) * 10) / 10, i, 4));

  it('nie schodzi poniżej dolnej granicy i trzyma się blisko niej', () => {
    const odlamki = podziel(skosne, { odlamki: 3 });
    sprawdzPodzial(skosne, odlamki);
    const suma = skosne.reduce((s, p) => s + p.sekundy, 0);
    const granica = Math.max(suma / (3 * WORKERY_NA_ODLAMEK), ...skosne.map((p) => p.sekundy));
    const najdluzszy = Math.max(...odlamki.map((o) => o.czas));
    expect(najdluzszy).toBeGreaterThanOrEqual(granica - 0.1);
    expect(najdluzszy).toBeLessThanOrEqual(granica * 1.05);
  });

  it('poprawa wg symulacji skraca ogon, który zostawia samo LPT po sumach, i nigdy go nie wydłuża', () => {
    // maksKrokow: 0 = sam LPT. LPT wyrównuje sumy, ale jest ślepy na kolejność w odłamku: długi
    // plik na końcu kolejki startuje, gdy pozostałe workery już kończą.
    const samoLpt = Math.max(...podziel(skosne, { odlamki: 3, maksKrokow: 0 }).map((o) => o.czas));
    const zPoprawa = Math.max(...podziel(skosne, { odlamki: 3 }).map((o) => o.czas));
    expect(zPoprawa).toBeLessThan(samoLpt - 30);
    for (let ziarno = 1; ziarno <= 5; ziarno += 1) {
      let z = ziarno * 104729;
      const l = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; };
      const wejscie = Array.from({ length: 40 }, (_, i) => plik(`g${i}.spec.mjs`, Math.round((2 + l() * l() * 120) * 10) / 10, i, 2));
      const przed = podziel(wejscie, { odlamki: 3, maksKrokow: 0 }).map((o) => o.czas);
      const po = podziel(wejscie, { odlamki: 3 }).map((o) => o.czas);
      expect(Math.max(...po)).toBeLessThanOrEqual(Math.max(...przed));
    }
  });
});

describe('szacujCzasy — pliki bez pomiaru', () => {
  it('nowy plik dostaje liczbę testów × medianę sekund na test zmierzonych plików', () => {
    const pliki = [{ plik: 'a', testy: 2 }, { plik: 'b', testy: 4 }, { plik: 'c', testy: 10 }, { plik: 'nowy', testy: 3 }];
    const wynik = szacujCzasy(pliki, { a: 20, b: 20, c: 300 });
    // sekundy na test: 10, 5, 30 → mediana 10
    expect(wynik.find((p) => p.plik === 'nowy')).toMatchObject({ sekundy: 30, zmierzony: false, poz: 3 });
    expect(wynik.find((p) => p.plik === 'c')).toMatchObject({ sekundy: 300, zmierzony: true, poz: 2 });
  });

  it('pusta tabela: szacunek 5 s na test, nadal wszystkie pliki', () => {
    expect(szacujCzasy([{ plik: 'a', testy: 3 }], {}).map((p) => p.sekundy)).toEqual([15]);
  });
});

describe('raporty JSON Playwrighta', () => {
  const raport = (wyniki) => ({
    suites: [
      {
        file: 'b.spec.mjs',
        specs: [{ title: 'b1', file: 'b.spec.mjs', tests: [{ projectName: 'desktop-chromium', results: wyniki.b1 }] }],
        // Test zadeklarowany w funkcji pomocniczej: spec.file wskazuje pomocnika, ale Playwright
        // ładuje i kolejkuje b.spec.mjs — i tę ścieżkę musi dostać --test-list.
        suites: [{ title: 'opis', file: 'b.spec.mjs', specs: [{ title: 'b2', file: 'wspolne/pomocnik.mjs', tests: [{ projectName: 'desktop-chromium', results: wyniki.b2 }] }] }]
      },
      { file: 'a-mobile.spec.mjs', specs: [{ file: 'a-mobile.spec.mjs', tests: [{ projectName: 'mobile-chromium', results: wyniki.a }] }] }
    ]
  });

  it('plikiZRaportu: kolejność zestawów z raportu (kolejność Playwrighta), testy z zagnieżdżonych opisów, plik ładowany przez Playwrighta', () => {
    expect(plikiZRaportu(raport({ b1: [], b2: [], a: [] }))).toEqual([
      { plik: 'b.spec.mjs', testy: 2 },
      { plik: 'a-mobile.spec.mjs', testy: 1 }
    ]);
  });

  it('czasyZRaportow: pierwsza próba testu (bez powtórki), średnia z kilku raportów, sekundy', () => {
    const r1 = raport({ b1: [{ duration: 10000 }, { duration: 9000 }], b2: [{ duration: 2000 }], a: [{ duration: 4000 }] });
    const r2 = raport({ b1: [{ duration: 14000 }], b2: [{ duration: 2000 }], a: [] });
    expect(czasyZRaportow([r1])).toEqual({ 'a-mobile.spec.mjs': 4, 'b.spec.mjs': 12 });
    expect(czasyZRaportow([r1, r2])).toEqual({ 'a-mobile.spec.mjs': 4, 'b.spec.mjs': 14 });
  });

  it('uwagiDoRaportow: test bez wyniku albo przerwany = przebieg niepełny; nieudana pierwsza próba = ostrzeżenie', () => {
    const pelny = raport({ b1: [{ status: 'passed', duration: 1000 }], b2: [{ status: 'skipped', duration: 0 }], a: [{ status: 'passed', duration: 2000 }] });
    expect(uwagiDoRaportow([pelny])).toEqual({ niepelne: [], nieudane: [] });

    const przerwany = raport({ b1: [{ status: 'interrupted', duration: 3000 }], b2: [], a: [{ status: 'passed', duration: 2000 }] });
    expect(uwagiDoRaportow([przerwany]).niepelne.map((t) => [t.plik, t.status])).toEqual([['b.spec.mjs', 'interrupted'], ['b.spec.mjs', 'brak wyniku']]);

    const limit = raport({ b1: [{ status: 'timedOut', duration: 60000 }, { status: 'passed', duration: 9000 }], b2: [{ status: 'passed', duration: 1000 }], a: [{ status: 'failed', duration: 2000 }] });
    const { niepelne, nieudane } = uwagiDoRaportow([limit]);
    expect(niepelne).toEqual([]);
    expect(nieudane.map((t) => [t.plik, t.tytul, t.status, t.sekundy])).toEqual([['b.spec.mjs', 'b1', 'timedOut', 60], ['a-mobile.spec.mjs', undefined, 'failed', 2]]);
  });
});

describe('porownajZPlaywrightem — kontrola listy odłamka', () => {
  const odlamek = { pliki: [{ plik: 'a.spec.mjs' }, { plik: 'b.spec.mjs' }], testy: 5 };

  it('zgodne, gdy Playwright widzi dokładnie te pliki i tyle testów', () => {
    expect(porownajZPlaywrightem(odlamek, [{ plik: 'a.spec.mjs', testy: 2 }, { plik: 'b.spec.mjs', testy: 3 }]).zgodne).toBe(true);
  });

  it('niezgodne, gdy Playwright nie rozpoznał ścieżek (lista daje zero testów)', () => {
    expect(porownajZPlaywrightem(odlamek, [])).toMatchObject({ zgodne: false, brak: ['a.spec.mjs', 'b.spec.mjs'], testy: 0 });
  });

  it('niezgodne przy brakującym albo nadmiarowym pliku i przy innej liczbie testów', () => {
    expect(porownajZPlaywrightem(odlamek, [{ plik: 'a.spec.mjs', testy: 5 }])).toMatchObject({ zgodne: false, brak: ['b.spec.mjs'] });
    expect(porownajZPlaywrightem(odlamek, [{ plik: 'a.spec.mjs', testy: 2 }, { plik: 'b.spec.mjs', testy: 3 }, { plik: 'c.spec.mjs', testy: 1 }]))
      .toMatchObject({ zgodne: false, nadmiar: ['c.spec.mjs'] });
    expect(porownajZPlaywrightem(odlamek, [{ plik: 'a.spec.mjs', testy: 2 }, { plik: 'b.spec.mjs', testy: 2 }])).toMatchObject({ zgodne: false, testy: 4 });
  });
});

describe('lista dla --test-list', () => {
  it('nagłówek jako komentarze (#), potem jedna ścieżka względem testDir na linię', () => {
    const tresc = trescListy({ pliki: [{ plik: 'a.spec.mjs' }, { plik: 'b-mobile.spec.mjs' }], testy: 7, suma: 100, czas: 60 }, { numer: 2, liczba: 3 });
    const linie = tresc.trimEnd().split('\n');
    expect(linie.filter((l) => !l.startsWith('#'))).toEqual(['a.spec.mjs', 'b-mobile.spec.mjs']);
    expect(linie[0]).toMatch(/odłamek 2\/3/);
  });
});

describe('tabela czasów i ten zestaw e2e', () => {
  const czasy = wczytajCzasy();
  const naDysku = fs.readdirSync(path.join(korzen, 'tests/e2e')).filter((n) => n.endsWith('.spec.mjs')).sort();

  it('tabela ma źródło pomiaru i dodatnie sekundy', () => {
    expect(czasy.zrodlo).toBeTruthy();
    const wartosci = Object.values(czasy.pliki);
    expect(wartosci.length).toBeGreaterThan(0);
    for (const s of wartosci) expect(Number.isFinite(s) && s >= 0).toBe(true);
  });

  // Test sprawdza pełność i rozłączność podziału, nie jego szybkość. Poprawianie podziału to
  // przeszukiwanie lokalne, którego czas rośnie z liczbą plików: przy 713 plikach podział na 3 odłamki
  // trwał ok. 2 s, przy 747 (nowa strona główna) ok. 8 s — tuż pod domyślnym limitem 10 s, który
  // wolniejszy runner CI przekraczał (przebieg PR #1100). Stąd jawny limit z zapasem.
  it.each([3, 4, 8, 12])('podział wszystkich plików e2e z dysku na %i odłamki jest pełny i rozłączny', (n) => {
    const odlamki = podziel(szacujCzasy(naDysku.map((n) => ({ plik: n, testy: 1 })), czasy.pliki), { odlamki: n });
    expect(odlamki.flatMap((o) => o.pliki.map((p) => p.plik)).sort()).toEqual(naDysku);
  }, 60_000);

  it('plik tabeli leży tam, gdzie go szuka skrypt', () => {
    expect(fs.existsSync(PLIK_CZASOW)).toBe(true);
  });

  it('zestaw PR obejmuje podstawę i zmienione testy z Git, także po przeniesieniu pliku', () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-pr-'));
    const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    const katalog = path.join(repo, 'tests/e2e');
    const zapisz = (nazwa, tresc) => fs.writeFileSync(path.join(katalog, nazwa), tresc);
    try {
      git('init', '-q');
      git('config', 'user.name', 'Test');
      git('config', 'user.email', 'test@example.invalid');
      fs.mkdirSync(katalog, { recursive: true });
      zapisz('zmiana.spec.mjs', 'przed');
      zapisz('przed.spec.mjs', 'test');
      zapisz('pomin.spec.mjs', 'test');
      git('add', '.');
      git('commit', '-qm', 'Baza');
      zapisz('zmiana.spec.mjs', 'po');
      zapisz('nowy.spec.mjs', 'test');
      zapisz('pomoc.mjs', 'test');
      git('mv', 'tests/e2e/przed.spec.mjs', 'tests/e2e/po.spec.mjs');
      git('add', '.');
      git('commit', '-qm', 'Zmiana');

      const nowe = ['nowy.spec.mjs', 'po.spec.mjs', 'zmiana.spec.mjs'];
      const widziane = [...naDysku, 'pomin.spec.mjs', ...nowe].map((nazwa) => ({ plik: nazwa }));
      const baza = wybierzPlikiPR(widziane, 'HEAD', repo).map((p) => p.plik);
      expect(baza).toContain('application.spec.mjs');
      expect(baza).toContain('pwa.spec.mjs');
      expect(baza).toContain('home-gabinet-rapid.spec.mjs');
      expect(baza).toContain('home-gabinet-overview.spec.mjs');
      expect(baza).toContain('home-gabinet-visit-trash.spec.mjs');
      expect(baza).not.toContain('pomin.spec.mjs');
      expect(wybierzPlikiPR(widziane, 'HEAD^', repo).map((p) => p.plik)).toEqual([...baza, ...nowe]);
      expect(() => wybierzPlikiPR(widziane.slice(0, -1), 'HEAD^', repo)).toThrow(/zmiana\.spec\.mjs/);
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe('scenariusze E2E zależne od plików zmienionych w PR', () => {
  function repoZeZmiana(...pliki) {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-pr-'));
    const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    git('init', '-q');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    fs.writeFileSync(path.join(repo, 'start.txt'), 'baza');
    git('add', '.');
    git('commit', '-qm', 'Baza');
    for (const plik of pliki) {
      fs.mkdirSync(path.dirname(path.join(repo, plik)), { recursive: true });
      fs.writeFileSync(path.join(repo, plik), 'zmiana');
    }
    git('add', '.');
    git('commit', '-qm', 'Zmiana');
    return repo;
  }
  const naDysku = fs.readdirSync(path.join(korzen, 'tests/e2e')).filter((n) => n.endsWith('.spec.mjs')).sort();
  const plikiChromium = naDysku.map((plik) => ({ plik }));

  it('źródła siatki to pliki karty z jej strony testowej, docpro.html, wzorzec i pomocnik', () => {
    expect(SIATKA_KALKULATORA_GH.plik).toBe('gh-kalkulator-siatka.spec.mjs');
    expect(naDysku).toContain(SIATKA_KALKULATORA_GH.plik);
    for (const plik of ['gh_igf_therapy.js', 'vilda_gh_dawka.js', 'vilda_gh_dawka_dane.js', 'docpro.html',
      'tests/fixtures/gh-kalkulator-wzorzec.json']) expect(SIATKA_KALKULATORA_GH.zrodla).toContain(plik);
  });

  it.each([['gh_igf_therapy.js', true], ['vilda_gh_dawka_dane.js', true], ['docpro.html', true],
    ['tests/fixtures/gh-kalkulator-wzorzec.json', true], ['index.html', false], ['vilda_auth_ui.js', false]])(
    'zmiana %s → siatka w zestawie: %s', (plik, oczekiwane) => {
      const repo = repoZeZmiana(plik);
      try {
        const wybrane = wybierzPlikiPR(plikiChromium, 'HEAD^', repo).map((p) => p.plik);
        expect(wybrane.includes(SIATKA_KALKULATORA_GH.plik)).toBe(oczekiwane);
        // Zestaw bez pliku siatki (WebKit Gabinetu) nie wybiera jej i nie zgłasza braku.
        const bezSiatki = plikiChromium.filter((p) => p.plik !== SIATKA_KALKULATORA_GH.plik);
        expect(wybierzPlikiPR(bezSiatki, 'HEAD^', repo).map((p) => p.plik)).not.toContain(SIATKA_KALKULATORA_GH.plik);
      } finally {
        fs.rmSync(repo, { recursive: true, force: true });
      }
    });

  const migracje = ['docpro-prognoza-offline.spec.mjs', 'header-patient-status-offline.spec.mjs', 'navigation-performance-offline.spec.mjs'];
  it.each([
    [['vilda_patient_record_history.js'], migracje],
    [['tests/support/cold-upgrade-record-proof.mjs'], migracje],
    [['tests/support/inny-pomocnik.mjs'], []],
    [['docpro.html', 'vilda_patient_record_history.js'], [...migracje, SIATKA_KALKULATORA_GH.plik]],
  ])('wybiera dokładne dodatkowe scenariusze dla %j', (zmiany, oczekiwane) => {
    const repo = repoZeZmiana(...zmiany);
    try {
      const stale = new Set(wybierzPlikiPR(plikiChromium, 'HEAD', repo).map(({ plik }) => plik));
      const wybrane = wybierzPlikiPR(plikiChromium, 'HEAD^', repo).map(({ plik }) => plik);
      expect(wybrane.filter((plik) => !stale.has(plik)).sort()).toEqual([...oczekiwane].sort());
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe('CI dzieli e2e tym podziałem', () => {
  const ci = fs.readFileSync(path.join(korzen, '.github/workflows/ci.yml'), 'utf8');
  const browser = ci.split('\n  browser:\n')[1]?.split('\n  lab_chart_webkit:\n')[0];
  const webkit = ci.split('\n  lab_chart_webkit:\n')[1]?.split('\n  browser-summary:\n')[0];

  it('obejmuje obie gałęzie docelowe i porównuje PR z jego rzeczywistym pierwszym rodzicem', () => {
    expect(ci).toContain('pull_request:\n    branches: [audyt, agent/nowa-strona-glowna]');
    expect(ci).toContain('          - audyt\n          - agent/nowa-strona-glowna');
    expect(ci).toContain("BAZA: ${{ github.event_name == 'pull_request' && 'HEAD^1' || format('origin/{0}', inputs.baza_pr || 'audyt') }}");
    expect(ci).toContain('run: node tests/scripts/prepare-published-precache-history.mjs');
  });

  it('zachowuje osobny WebKit Gabinetu i jego udział w wymaganym statusie przeglądarek', () => {
    expect(webkit).toContain("BAZA_E2E: ${{ github.event_name == 'pull_request' && 'HEAD^1' || format('origin/{0}', inputs.baza_pr || 'audyt') }}");
    expect(webkit).toContain('export BAZA_WEBKIT_PR="$BAZA_E2E"');
    expect(webkit).toContain('shard: [1, 2]');
    expect(webkit).toContain('node tests/scripts/odlamki-e2e.mjs --webkit --odlamek=${{ matrix.shard }}/${{ strategy.job-total }}');
    expect(webkit).toContain('npm run test:e2e -- --config playwright.lab-chart-webkit.config.mjs --test-list="$RUNNER_TEMP/odlamek-webkit.txt"');
    expect(webkit).toContain('name: playwright-report-lab-chart-webkit-${{ matrix.shard }}');
    expect(ci).toContain('needs: [browser, lab_chart_webkit]');
    expect(ci).toContain('test "${{ needs.lab_chart_webkit.result }}" = "success"');
    const config = fs.readFileSync(path.join(korzen, 'playwright.lab-chart-webkit.config.mjs'), 'utf8');
    expect(config).toContain("name: 'home-gabinet-webkit'");
    expect(config).toContain('grep: /@gabinet-webkit\\b/');
  });

  it('odłamki biorą listę plików z odlamki-e2e.mjs przez --test-list, nie z --shard', () => {
    expect(browser).not.toMatch(/--shard=/);
    expect(browser).toContain('node tests/scripts/odlamki-e2e.mjs --odlamek=${{ matrix.shard }}/${{ strategy.job-total }} --zapisz=');
    expect(browser).toMatch(/npm run test:e2e -- --test-list=/);
  });

  it('wyznacza macierz w jobie z zainstalowanymi zależnościami i przekazuje tę samą bazę do odłamków', () => {
    expect(ci).toContain('node tests/scripts/odlamki-e2e.mjs --macierz "${opcje[@]}"');
    expect(ci).toContain('chromium_matrix: ${{ steps.przydzial.outputs.macierz }}');
    expect(browser).toContain('needs: unit');
    expect(browser).toContain('matrix: ${{ fromJSON(needs.unit.outputs.chromium_matrix) }}');
    expect(browser).toContain('name: E2E odłamek ${{ matrix.shard }}/${{ strategy.job-total }}');
    expect(browser).toContain("BAZA_E2E: ${{ github.event_name == 'pull_request' && 'HEAD^1' || format('origin/{0}', inputs.baza_pr || 'audyt') }}");
    expect(browser).toContain('if [ "$PELNY_E2E" = false ]; then\n            opcje+=(--baza="$BAZA_E2E")');
  });
});

describe('rozmiar macierzy Chromium', () => {
  it('utrzymuje trzy odłamki dla małego PR i zwiększa przydział przy dłuższych kolejkach', () => {
    const pr = liczba => Array.from({ length: liczba }, (_, i) => plik(`p${i}.spec.mjs`, 600, i));
    expect(liczbaOdlamkowPR(pr(18))).toBe(3);
    expect(liczbaOdlamkowPR(pr(36))).toBe(6);
    expect(liczbaOdlamkowPR(pr(72))).toBe(12);
    expect(liczbaOdlamkowPR([plik('dlugi.spec.mjs', 1500, 0)])).toBe(3);
  });

  it('na pełny przebieg planuje dwanaście odłamków bez selekcji PR', () => {
    const wynik = execFileSync(process.execPath, ['tests/scripts/odlamki-e2e.mjs', '--macierz'], { cwd: korzen, encoding: 'utf8' });
    expect(JSON.parse(wynik)).toEqual({ shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], pelny: [true] });
  });
});

describe('skrypt z prawdziwym Playwrightem', () => {
  // Pierwszy odłamek dla konfiguracji PR, pełnej i dodatkowego podziału przez CLI: liczy podział z `playwright test --list`, zapisuje listę i sam
  // sprawdza, że Playwright z `--test-list` widzi dokładnie te pliki. Łapie np. aktualizację
  // Playwrighta, która zmieni rozumienie ścieżek w liście — wtedy odłamek dostałby 0 testów.
  it.each([[3, false], [4, false], [8, false], [12, false], [2, true]])('Playwright rozpoznaje całą listę 1/%i (WebKit=%s)', (n, webkit) => {
    const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'odlamki-test-'));
    try {
      const lista = path.join(katalog, 'odlamek.txt');
      const wynik = spawnSync(process.execPath, ['tests/scripts/odlamki-e2e.mjs', ...(webkit ? ['--webkit'] : []), `--odlamek=1/${n}`, `--zapisz=${lista}`], {
        cwd: korzen,
        encoding: 'utf8'
      });
      expect(wynik.status, wynik.stderr).toBe(0);
      const pliki = fs.readFileSync(lista, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
      expect(pliki.length).toBeGreaterThan(webkit ? 0 : 10);
      const pomiary = webkit ? wczytajCzasy(path.join(korzen, 'tests/fixtures/czasy-e2e-webkit.json')) : wczytajCzasy();
      expect(pliki.some(plik => Object.hasOwn(pomiary.pliki, plik))).toBe(true);
      expect(wynik.stdout).toMatch(new RegExp(`Odłamek 1/${n}: \\d+ plików, \\d+ z \\d+ testów`));
    } finally {
      fs.rmSync(katalog, { recursive: true, force: true });
    }
  }, 120_000);
});
