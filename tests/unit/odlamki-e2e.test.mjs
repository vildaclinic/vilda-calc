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
  zmianaPozaWersjami,
  PLIKI_CIEZKIE,
  POZA_ZRODLAMI_OTYLOSCI,
  SCENARIUSZE_OTYLOSCI,
  SCENARIUSZE_OKNA_SPOZYCIA,
  SIATKA_KALKULATORA_GH,
  SIATKA_ZALECEN_OTYLOSCI,
  SIATKI_MONITORA_OTYLOSCI
} from '../support/odlamki-e2e.mjs';
import { PLIKI as PLIKI_MONITORA_OTYLOSCI } from '../support/otylosc-monitor-siatka.mjs';
import { PLIKI as PLIKI_ZALECEN_OTYLOSCI } from '../support/otylosc-zalecenia-siatka.mjs';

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

describe('podziel — siatki (PLIKI_CIEZKIE) w osobnych odłamkach', () => {
  const ilePlikowCiezkich = (odlamek) => odlamek.pliki.filter((p) => PLIKI_CIEZKIE.includes(p.plik)).length;
  const gdzie = (odlamki, nazwa) => odlamki.findIndex((o) => o.pliki.some((p) => p.plik === nazwa));
  const [GH, MONITOR, DZIENNIK, ZALECENIA] = PLIKI_CIEZKIE;

  it('pliki ciężkie to cztery siatki zamrażające, każda otwiera 4 konteksty przeglądarki naraz', () => {
    expect(PLIKI_CIEZKIE).toEqual([SIATKA_KALKULATORA_GH.plik, ...SIATKI_MONITORA_OTYLOSCI.pliki, SIATKA_ZALECEN_OTYLOSCI.plik]);
    for (const nazwa of PLIKI_CIEZKIE) expect(fs.existsSync(path.join(korzen, 'tests/e2e', nazwa)), nazwa).toBe(true);
    const zrodlo = (wzgledna) => fs.readFileSync(path.join(korzen, wzgledna), 'utf8');
    expect(zrodlo('tests/e2e/gh-kalkulator-siatka.spec.mjs')).toMatch(/const ROWNOLEGLE = 4;/);
    expect(zrodlo('tests/support/otylosc-monitor-siatka.mjs')).toMatch(/wykonajWszystkie\(browser, przypadki, \{ rownolegle = 4\b/);
    expect(zrodlo('tests/support/otylosc-zalecenia-siatka.mjs')).toMatch(/wykonajWszystkie\(browser, przypadki, \{ rownolegle = 4\b/);
  });

  it('każdy spec z równoległymi pracownikami siatki jest w PLIKI_CIEZKIE, i odwrotnie', () => {
    // Siatka to spec, który sam uruchamia pracowników (Promise.all(Array.from({ length: … }, …))) albo bierze
    // wykonajWszystkie z pomocnika siatki. Planer musi o niej wiedzieć, inaczej traktuje ją jak zwykły plik.
    const katalog = path.join(korzen, 'tests/e2e');
    const siatki = fs.readdirSync(katalog).filter((n) => n.endsWith('.spec.mjs')).sort().filter((n) => {
      const kod = fs.readFileSync(path.join(katalog, n), 'utf8');
      return /Promise\.all\(\s*Array\.from\(\s*\{\s*length:/.test(kod)
        || /\bwykonajWszystkie\b[^;]*?from\s*['"]\.\.\/support\/[^'"]*-siatka\.mjs['"]/s.test(kod);
    });
    expect(siatki, 'dopisz siatkę do PLIKI_CIEZKIE w tests/support/odlamki-e2e.mjs (albo usuń stamtąd plik, który nią nie jest)')
      .toEqual([...PLIKI_CIEZKIE].sort());
  });

  it('symulujOdlamek: plik ciężki czeka na wszystkie workery i zajmuje je wszystkie', () => {
    const wejscie = [plik('a.spec.mjs', 10, 0), plik(MONITOR, 100, 1), plik('b.spec.mjs', 10, 2)];
    // a na workerze 0 (10 s); siatka startuje po 10 s i zajmuje wszystkie do 110 s; b kończy po 120 s.
    expect(symulujOdlamek(wejscie, 4)).toBe(120);
    // Bez reguły siatka biegnie obok a i b na osobnym workerze: 100 s.
    expect(symulujOdlamek(wejscie, 4, [])).toBe(100);
  });

  // Zestaw PR #1295 z przebiegu 49673376148 (1e68424b): 22 pliki, czasy z tabeli, kolejka Playwrighta (desktop
  // alfabetycznie, potem projekt mobilny). Bez reguły planer dał 1/3 = trzy siatki, home-gabinet-overview, dwa testy
  // PWA i save-commit-reference (szacunek 8 min 40 s, na CI 19,2 min), a dwa pozostałe odłamki: szacunek 1 min 05 s
  // i 1 min 30 s (na CI 1,9 i 3,9 min).
  const PRZEBIEG_49673376148 = Object.entries({
    'application.spec.mjs': 9.1, 'care-plans-sync.spec.mjs': 61.7, 'care-templates-vault-indexeddb.spec.mjs': 4.8,
    'home-gabinet-overview.spec.mjs': 405, 'home-gabinet-rapid.spec.mjs': 90.4, 'home-gabinet-visit-trash.spec.mjs': 43.4,
    'karta-pacjenta-zapis.spec.mjs': 38.7, 'klirens-stage1-egfr.spec.mjs': 27.4, 'kopia-konta-dane-konta.spec.mjs': 51.7,
    'lab-puberty-clinical-context.spec.mjs': 45.7, 'otylosc-monitor-dziennik-siatka.spec.mjs': 166.2,
    'otylosc-monitor-siatka.spec.mjs': 520.2, 'otylosc-zalecenia-siatka.spec.mjs': 441.2,
    'patient-clinical-checkpoint-store.spec.mjs': 3.9, 'pwa-pierwsza-wizyta.spec.mjs': 66.1,
    'pwa-precache-migracja.spec.mjs': 52.5, 'pwa-strony-offline.spec.mjs': 233.2, 'pwa.spec.mjs': 11.6,
    'save-commit-reference.spec.mjs': 68.6, 'sds-wzrostu-rdzen.spec.mjs': 13, 'synchronizacja-straznik.spec.mjs': 43.2,
    'mobile.spec.mjs': 4
  }).map(([nazwa, sekundy], poz) => plik(nazwa, sekundy, poz));
  const SIATKI_OTYLOSCI = [MONITOR, DZIENNIK, ZALECENIA];

  it('przypadek z CI: bez reguły trzy siatki w jednym odłamku, z regułą każda w innym', () => {
    // Kontrola dodatnia: wejście naprawdę odtwarza podział z CI (inaczej test nie sprawdzałby reguły).
    const bezReguly = podziel(PRZEBIEG_49673376148, { odlamki: 3, ciezkie: [] });
    expect(new Set(SIATKI_OTYLOSCI.map((n) => gdzie(bezReguly, n))).size).toBe(1);
    expect(bezReguly.map((o) => Math.round(o.czas))).toEqual([520, 65, 90]);

    const odlamki = podziel(PRZEBIEG_49673376148, { odlamki: 3 });
    sprawdzPodzial(PRZEBIEG_49673376148, odlamki);
    expect(odlamki.map(ilePlikowCiezkich)).toEqual([1, 1, 1]);
    // home-gabinet-overview (na CI ok. 12 min sam) idzie do odłamka z najkrótszą siatką, nie do monitora.
    expect(gdzie(odlamki, 'home-gabinet-overview.spec.mjs')).toBe(gdzie(odlamki, DZIENNIK));
    // Czasy przypięte jak w „przy niezmiennym maksimum…”: osłabiona poprawa przydziału je zmienia.
    expect(odlamki.map((o) => o.czas).sort((a, b) => b - a)).toEqual([674.4, 623.7, 615.1]);
    for (const o of odlamki) expect(o.czas).toBeCloseTo(symulujOdlamek(o.pliki), 1);
  });

  it('przypadek z CI: poprawa przydziału przy siatkach nie dokłada pracy do odłamka z siatką „za darmo”', () => {
    // Bez kosztu siatki w modelu poprawa przenosiła home-gabinet-overview, home-gabinet-rapid i inne do odłamka
    // z siatką monitora (szacunek dalej 520,2 s, bo siatka zajmowała w nim jednego workera).
    const samoLpt = podziel(PRZEBIEG_49673376148, { odlamki: 3, maksKrokow: 0 });
    const zPoprawa = podziel(PRZEBIEG_49673376148, { odlamki: 3 });
    const zMonitorem = zPoprawa[gdzie(zPoprawa, MONITOR)];
    const innaPraca = zMonitorem.pliki.filter((p) => p.plik !== MONITOR).reduce((s, p) => s + p.sekundy, 0);
    expect(innaPraca).toBeLessThanOrEqual(250);
    expect(Math.max(...zPoprawa.map((o) => o.czas))).toBeLessThan(Math.max(...samoLpt.map((o) => o.czas)));
  });

  it('cztery siatki na trzy odłamki: najwyżej dwie razem i są to dwie najkrótsze', () => {
    const wejscie = [...PRZEBIEG_49673376148, plik(GH, 300, PRZEBIEG_49673376148.length)];
    const odlamki = podziel(wejscie, { odlamki: 3 });
    sprawdzPodzial(wejscie, odlamki);
    expect(odlamki.map(ilePlikowCiezkich).sort()).toEqual([1, 1, 2]);
    expect(gdzie(odlamki, GH)).toBe(gdzie(odlamki, DZIENNIK));
    expect(new Set([MONITOR, ZALECENIA, GH].map((n) => gdzie(odlamki, n))).size).toBe(3);
  });

  it.each([1, 2, 3, 6, 12, 16])('%i odłamków: każdy ma najwyżej ceil(siatki / odłamki) siatek', (n) => {
    const wejscie = [...PRZEBIEG_49673376148, plik(GH, 300, PRZEBIEG_49673376148.length)];
    const odlamki = podziel(wejscie, { odlamki: n });
    sprawdzPodzial(wejscie, odlamki);
    const limit = Math.ceil(PLIKI_CIEZKIE.length / n);
    expect(Math.max(...odlamki.map(ilePlikowCiezkich))).toBeLessThanOrEqual(limit);
    expect(odlamki.map(ilePlikowCiezkich).reduce((s, x) => s + x, 0)).toBe(PLIKI_CIEZKIE.length);
  });

  it('bardzo nierówne czasy siatek: liczba siatek na odłamek i tak jest wyrównana', () => {
    // Samo LPT po sumach dałoby [GH] i [monitor, dziennik, „Zalecenia”]: trzy siatki w jednym odłamku.
    const wejscie = [plik(GH, 1000, 0), plik(MONITOR, 10, 1), plik(DZIENNIK, 10, 2), plik(ZALECENIA, 10, 3),
      plik('lekki-a.spec.mjs', 5, 4), plik('lekki-b.spec.mjs', 5, 5)];
    const odlamki = podziel(wejscie, { odlamki: 2 });
    sprawdzPodzial(wejscie, odlamki);
    expect(odlamki.map(ilePlikowCiezkich)).toEqual([2, 2]);
  });

  it('poprawa przydziału nie przenosi siatek: zostają tam, gdzie postawiło je LPT', () => {
    const wejscie = [...PRZEBIEG_49673376148, plik(GH, 300, PRZEBIEG_49673376148.length)];
    const samoLpt = podziel(wejscie, { odlamki: 3, maksKrokow: 0 });
    const zPoprawa = podziel(wejscie, { odlamki: 3 });
    for (const nazwa of PLIKI_CIEZKIE) expect(gdzie(zPoprawa, nazwa), nazwa).toBe(gdzie(samoLpt, nazwa));
    // Poprawa nadal działa na pozostałych plikach: skraca najdłuższy odłamek (857,8 → 846,2 s).
    expect(Math.max(...zPoprawa.map((o) => o.czas))).toBeLessThan(Math.max(...samoLpt.map((o) => o.czas)));
  });

  it('z siatkami podział jest deterministyczny i nie zależy od kolejności wejścia', () => {
    const wejscie = [...PRZEBIEG_49673376148, plik(GH, 300, PRZEBIEG_49673376148.length)];
    expect(nazwy(podziel([...wejscie].reverse(), { odlamki: 3 }))).toEqual(nazwy(podziel(wejscie, { odlamki: 3 })));
  });

  it.each([3, 4, 6, 8, 12])('pełny zestaw z dysku na %i odłamków: z regułą najdłuższy odłamek nie jest dłuższy niż bez niej', (n) => {
    // Ocena w modelu z kosztem siatek (symulujOdlamek). Przed dodaniem kosztu do kroku poprawy przy 12 odłamkach
    // odłamki z siatkami lądowały na szczycie szacunków, a najdłuższy wypadał gorzej niż bez reguły.
    const czasy = wczytajCzasy().pliki;
    const naDysku = fs.readdirSync(path.join(korzen, 'tests/e2e')).filter((x) => x.endsWith('.spec.mjs')).sort();
    const wejscie = szacujCzasy(naDysku.map((x) => ({ plik: x, testy: 1 })), czasy);
    const najdluzszy = (plan) => Math.max(...plan.map((o) => symulujOdlamek(o.pliki)));
    const zRegula = podziel(wejscie, { odlamki: n });
    expect(najdluzszy(zRegula)).toBeLessThanOrEqual(najdluzszy(podziel(wejscie, { odlamki: n, ciezkie: [] })));
    for (const o of zRegula) expect(o.czas).toBeCloseTo(symulujOdlamek(o.pliki), 1);
  }, 60_000);

  it('bez siatek w zestawie podział jest taki sam jak bez reguły', () => {
    const bezSiatek = PRZEBIEG_49673376148.filter((p) => !PLIKI_CIEZKIE.includes(p.plik));
    expect(nazwy(podziel(bezSiatek, { odlamki: 3 }))).toEqual(nazwy(podziel(bezSiatek, { odlamki: 3, ciezkie: [] })));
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
  // Repozytorium z dwoma commitami: baza (start.txt i pliki `przed`) i zmiana (pliki `po`; null usuwa plik).
  function repoZTrescia(przed, po) {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-pr-'));
    const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    const zapisz = (pliki) => {
      for (const [plik, tresc] of Object.entries(pliki)) {
        const sciezka = path.join(repo, plik);
        if (tresc === null) {
          fs.rmSync(sciezka);
          continue;
        }
        fs.mkdirSync(path.dirname(sciezka), { recursive: true });
        fs.writeFileSync(sciezka, tresc);
      }
    };
    git('init', '-q');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    zapisz({ 'start.txt': 'baza', ...przed });
    git('add', '-A');
    git('commit', '-qm', 'Baza');
    zapisz(po);
    git('add', '-A');
    git('commit', '-qm', 'Zmiana');
    return repo;
  }
  // Ostatni commit dodaje pliki o treści „zmiana”.
  const repoZeZmiana = (...pliki) => repoZTrescia({}, Object.fromEntries(pliki.map((plik) => [plik, 'zmiana'])));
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

  // Oczekiwania niżej liczą się z tej samej stałej, a brakujący plik wybór pomija po cichu.
  it('scenariusze okna „Szacowane spożycie energii”: skład grupy i istniejące pliki', () => {
    expect([...SCENARIUSZE_OKNA_SPOZYCIA.pliki].sort()).toEqual([
      'docpro-pierwszy-pomiar.spec.mjs', 'gabinet-kolejne-wizyty-doroslego.spec.mjs', 'gabinet-pierwszy-pomiar.spec.mjs',
      'gabinet-poprawka-historii.spec.mjs', 'gabinet-spozycie-male-dziecko.spec.mjs', 'gabinet-spozycie-zwinieta-karta.spec.mjs',
      'gabinet-wizyta-doroslego-zapis.spec.mjs', 'home-workspace-growth.spec.mjs', 'home-workspace-intake.spec.mjs',
      'spozycie-f5-pal.spec.mjs', 'spozycie-f5-po-pomiarze.spec.mjs', 'spozycie-okno-dodane-pomiary.spec.mjs']);
    for (const plik of SCENARIUSZE_OKNA_SPOZYCIA.pliki) expect(naDysku).toContain(plik);
    for (const plik of SCENARIUSZE_OKNA_SPOZYCIA.zrodla) expect(fs.existsSync(path.join(korzen, plik))).toBe(true);
  });

  const migracje = ['docpro-prognoza-offline.spec.mjs', 'header-patient-status-offline.spec.mjs', 'navigation-performance-offline.spec.mjs'];
  it.each([
    [['vilda_patient_record_history.js'], migracje],
    [['tests/support/cold-upgrade-record-proof.mjs'], migracje],
    [['tests/support/inny-pomocnik.mjs'], []],
    // docpro.html dodany w tym commicie to zmiana poza numerami ?v=, więc idą też scenariusze otyłości.
    [['docpro.html', 'vilda_patient_record_history.js'], [...migracje, SIATKA_KALKULATORA_GH.plik, ...SCENARIUSZE_OTYLOSCI.pliki]],
    [['vilda_cykle_leczenia.js'], SCENARIUSZE_OTYLOSCI.pliki],
    [['vilda_schowek.js'], [SIATKA_KALKULATORA_GH.plik, SIATKA_ZALECEN_OTYLOSCI.plik]],
    // Sejf i odtworzenie zapisu ładuje strona siatek monitora; nie ma ich w źródłach siatki GH ani pozostałych scenariuszy
    // otyłości.
    [['vilda_vault.js'], ['otylosc-monitor-siatka.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs']],
    [['vilda_data_import_export.js'], ['otylosc-monitor-siatka.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs']],
    [['custom-fixes.js'], ['otylosc-monitor-siatka.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs']],
    [['vilda_auth_ui.js'], []],
    [['vilda_home_tools_intake.js'], SCENARIUSZE_OKNA_SPOZYCIA.pliki],
    [['vilda_home_growth.js'], SCENARIUSZE_OKNA_SPOZYCIA.pliki],
    [['vilda_home_growth_views.js'], []],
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

  // P-OTYLOSC-DO-KARTY, etap 0 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): PR, który zmienia kod otyłości
  // albo jego otoczenie, uruchamia scenariusze otyłości (trzy reguły, opis przy SCENARIUSZE_OTYLOSCI
  // w tests/support/odlamki-e2e.mjs); docpro.html liczy się tylko przy zmianie poza numerami ?v=.
  describe('scenariusze otyłości w zestawie PR', () => {
    const REGULY = [SIATKA_ZALECEN_OTYLOSCI, SIATKI_MONITORA_OTYLOSCI, SCENARIUSZE_OTYLOSCI];
    const SIATKI_MONITORA = ['otylosc-monitor-siatka.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs'];
    const SIATKI = [...SIATKI_MONITORA, 'otylosc-zalecenia-siatka.spec.mjs'];
    const otylosciowe = new Set([...SCENARIUSZE_OTYLOSCI.pliki, ...SIATKI_MONITORA_OTYLOSCI.pliki, SIATKA_ZALECEN_OTYLOSCI.plik]);
    // Scenariusze otyłości, które zmiana z ostatniego commita dokłada do zestawu PR.
    const dodaneOtylosci = (repo) => {
      const stale = new Set(wybierzPlikiPR(plikiChromium, 'HEAD', repo).map(({ plik }) => plik));
      return wybierzPlikiPR(plikiChromium, 'HEAD^', repo).map(({ plik }) => plik)
        .filter((plik) => !stale.has(plik) && otylosciowe.has(plik)).sort();
    };
    const zRepo = (repo, sprawdz) => {
      try {
        sprawdz(repo);
      } finally {
        fs.rmSync(repo, { recursive: true, force: true });
      }
    };

    // wybierzPlikiPR po cichu pomija scenariusz zależny, którego Playwright nie widzi — literówka albo zmiana nazwy
    // pliku wyłączyłaby go na zawsze bez żadnego błędu.
    it('każdy scenariusz reguł otyłości jest plikiem tests/e2e i występuje raz; siatki zamrażające są w grupie', () => {
      for (const pliki of [SCENARIUSZE_OTYLOSCI.pliki, SIATKI_MONITORA_OTYLOSCI.pliki]) {
        expect(pliki.filter((plik) => !naDysku.includes(plik))).toEqual([]);
        expect(new Set(pliki).size).toBe(pliki.length);
      }
      expect(naDysku).toContain(SIATKA_ZALECEN_OTYLOSCI.plik);
      for (const siatka of SIATKI) expect(SCENARIUSZE_OTYLOSCI.pliki).toContain(siatka);
      expect(SIATKA_ZALECEN_OTYLOSCI.plik).toBe('otylosc-zalecenia-siatka.spec.mjs');
      expect([...SIATKI_MONITORA_OTYLOSCI.pliki]).toEqual(SIATKI_MONITORA);
    });

    // Oczekiwania niżej liczą się z tej samej stałej, więc zgubienie scenariusza (np. bez „otylo” w nazwie, którego nie
    // pilnuje test spec-ów po nazwie) przeszłoby na zielono. Każda zmiana składu grupy wymaga świadomej zmiany tej listy.
    it('skład SCENARIUSZE_OTYLOSCI.pliki jest przypięty', () => {
      expect([...SCENARIUSZE_OTYLOSCI.pliki].sort()).toEqual([
        'home-docpro-readonly.spec.mjs', 'home-otylosc-lustro-docpro.spec.mjs',
        'karta-leczenie-etap2.spec.mjs', 'karta-otylosc-bez-punktu-wlaczenia.spec.mjs',
        'karta-otylosc-cykle-rata-3.spec.mjs', 'karta-otylosc-cykle-rata-4.spec.mjs', 'karta-populacja.spec.mjs', 'kotwica-okna-chpl.spec.mjs',
        'otylosc-cykle-rata-1.spec.mjs', 'otylosc-cykle-rata-2.spec.mjs', 'otylosc-cykle-rata-4-modul.spec.mjs',
        'otylosc-cykle-rata-4.spec.mjs', 'otylosc-dawka.spec.mjs', 'otylosc-docpro-powloka.spec.mjs', 'otylosc-dziennik-karta-mobile.spec.mjs',
        'otylosc-dziennik-karta.spec.mjs', 'otylosc-dziennik-monitor.spec.mjs', 'otylosc-edycja-punktu.spec.mjs',
        'otylosc-formularz-pacjent-mobile.spec.mjs', 'otylosc-formularz-pacjent.spec.mjs',
        'otylosc-kryteria-chpl.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs', 'otylosc-monitor-lek.spec.mjs', 'otylosc-monitor-siatka.spec.mjs',
        'otylosc-ocena-od-dawki-mobile.spec.mjs', 'otylosc-ocena-od-dawki.spec.mjs',
        'otylosc-sds-populacja.spec.mjs', 'otylosc-skok-docpro.spec.mjs', 'otylosc-skok-lifetime.spec.mjs', 'otylosc-strona.spec.mjs',
        'otylosc-wzrost-etap-1-mobile.spec.mjs',
        'otylosc-wzrost-etap-1.spec.mjs', 'otylosc-zalecenia-siatka.spec.mjs', 'otylosc-zdarzenia-okna.spec.mjs', 'otylosc-zdarzenia-zapis.spec.mjs', 'otylosc-zgoda-poza-chpl.spec.mjs',
        'status-dziennik.spec.mjs', 'status-ostatni-pomiar.spec.mjs',
        'wyczysc-punkty-terapii.spec.mjs',
      ]);
    });

    it('każde źródło reguł istnieje w repozytorium, występuje raz, a dokument bez wersji jest źródłem', () => {
      for (const regula of [SIATKA_KALKULATORA_GH, ...REGULY]) {
        expect(regula.zrodla.filter((plik) => !fs.existsSync(path.join(korzen, plik)))).toEqual([]);
        expect(new Set(regula.zrodla).size).toBe(regula.zrodla.length);
      }
      for (const regula of REGULY) expect(regula.dokumentyBezWersji).toEqual(['docpro.html']);
      for (const regula of REGULY) for (const plik of regula.dokumentyBezWersji) expect(regula.zrodla).toContain(plik);
      // Siatka GH liczy docpro.html w całości, jak przed regułą otyłości.
      expect(SIATKA_KALKULATORA_GH.dokumentyBezWersji).toBeUndefined();
    });

    it('źródła: siatki — pliki stron testowych, pomocnik i wzorce; cała grupa — kod otyłości; bez POZA_ZRODLAMI_OTYLOSCI', () => {
      expect([...POZA_ZRODLAMI_OTYLOSCI].sort()).toEqual(['vilda_auth_ui.js', 'vilda_patient_treatment_ui.js']);
      for (const plik of ['obesity_therapy.js', 'vilda_otylosc_leki_dane.js', 'docpro.html', 'tests/support/otylosc-zalecenia-siatka.mjs',
        'tests/fixtures/otylosc-zalecenia-wzorzec.json', ...PLIKI_ZALECEN_OTYLOSCI]) {
        expect(SIATKA_ZALECEN_OTYLOSCI.zrodla).toContain(plik);
      }
      for (const plik of ['docpro.html', 'tests/support/otylosc-monitor-siatka.mjs',
        'tests/fixtures/otylosc-monitor-wzorzec.json', 'tests/fixtures/otylosc-monitor-dziennik-wzorzec.json',
        ...PLIKI_MONITORA_OTYLOSCI.filter((p) => !POZA_ZRODLAMI_OTYLOSCI.includes(p))]) {
        expect(SIATKI_MONITORA_OTYLOSCI.zrodla).toContain(plik);
      }
      // Strona siatek monitora ładuje sejf, więc jego zmiana uruchamia te siatki (ale nie całą grupę — niżej).
      expect(PLIKI_MONITORA_OTYLOSCI).toContain('vilda_vault.js');
      // Pełna lista źródeł siatek monitora: lista PLIKI pomocnika bez POZA_ZRODLAMI_OTYLOSCI, docpro.html, pomocnik
      // i wzorce. Zmiana PLIKI w pomocniku wymaga świadomej zmiany tej listy.
      expect([...SIATKI_MONITORA_OTYLOSCI.zrodla].sort()).toEqual(['app.js', 'custom-fixes.js', 'docpro.html',
        'obesity_response_criteria.js', 'obesity_therapy.js', 'obesity_therapy_monitor.js',
        'tests/fixtures/otylosc-monitor-dziennik-wzorzec.json', 'tests/fixtures/otylosc-monitor-wzorzec.json',
        'tests/support/otylosc-monitor-siatka.mjs', 'vilda_bmi.js', 'vilda_cykle_leczenia.js', 'vilda_data_import_export.js',
        'vilda_dob_age.js', 'vilda_otylosc_leki_dane.js', 'vilda_persistence_adapter.js', 'vilda_vault.js']);
      // Całą grupę uruchamia wyłącznie kod otyłości i docpro.html; wspólne pliki aplikacji (sejf, app.js, vilda_bmi.js…)
      // uruchamiają tylko siatki monitora.
      expect([...SCENARIUSZE_OTYLOSCI.zrodla].sort()).toEqual(['docpro.html', 'obesity_response_criteria.js',
        'obesity_therapy.js', 'obesity_therapy_monitor.js', 'vilda_cykle_leczenia.js', 'vilda_otylosc_karta_ui.js',
        'vilda_otylosc_leki_dane.js', 'vilda_otylosc_wpisy.js', 'vilda_skok_docpro.js']);
      for (const regula of REGULY) {
        expect(regula.zrodla.filter((plik) => POZA_ZRODLAMI_OTYLOSCI.includes(plik))).toEqual([]);
      }
    });

    // Nowy plik otyłości ładowany przez stronę ma wymusić świadomą decyzję, a nie zostać poza regułą po cichu.
    it('każdy plik JS otyłości z katalogu głównego, który ładuje jakaś strona, jest źródłem scenariuszy', () => {
      const WYJATKI = { 'obesity_migration_assist.js': 'nie ładuje go żaden dokument HTML' };
      const strony = fs.readdirSync(korzen).filter((n) => n.endsWith('.html'))
        .map((n) => fs.readFileSync(path.join(korzen, n), 'utf8'));
      const ladowany = (plik) => strony.some((html) =>
        new RegExp(`\\bsrc=["']${plik.replace(/\./g, '\\.')}(?:\\?|["'])`).test(html));
      const pliki = fs.readdirSync(korzen).filter((n) => n.endsWith('.js') && /^obesity_|otylo/i.test(n));
      expect(pliki).toContain('obesity_therapy_monitor.js');
      for (const plik of [...pliki, 'vilda_cykle_leczenia.js']) {
        if (Object.hasOwn(WYJATKI, plik)) {
          expect(ladowany(plik), `${plik}: ${WYJATKI[plik]}`).toBe(false);
          continue;
        }
        if (ladowany(plik)) expect(SCENARIUSZE_OTYLOSCI.zrodla, plik).toContain(plik);
      }
      expect(ladowany('obesity_therapy.js')).toBe(true);
    });

    // Nowy spec z „otylo”/„obesity” w nazwie wymaga decyzji: do reguły albo na listę wyłączeń z powodem (opis kategorii
    // przy SCENARIUSZE_OTYLOSCI). Wpis wyłączenia bez pliku na dysku też czerwieni test — po usunięciu albo zmianie
    // nazwy spec-u trzeba poprawić listę.
    it('każdy spec z „otylo”/„obesity” w nazwie jest w regule albo na liście wyłączeń z powodem', () => {
      const POZA_REGULA = {
        'otylosc-siatki.spec.mjs': 'siatki centylowe Karty z pomiarami od pacjenta (konsument dziennika); SI-2 chwiejny '
          + 'lokalnie pod obciążeniem, w nocnej regresji 2026-11-30…12-15 bez błędu',
        'kursy-otylosci-cykle.spec.mjs': 'trajektoria; „telefon (390 px)” w nocnej regresji 2026-11-30…12-15 czerwony '
          + 'także po powtórce (12-08) i dwa razy chwiejny (12-05, 12-14)',
        'home-workspace-b1-obesity-point.spec.mjs': 'czerwony w 15 z 16 nocy nocnej regresji 2026-11-30…12-15 i lokalnie',
        'dieta-dziecko-otylosc.spec.mjs': 'plan odchudzania na index.html (ENERGY-CHILD-OBESITY), bez plików reguły',
        'home-otylosc-sekcja.spec.mjs': 'lista leczeń, nagłówek i fokus w Karcie (vilda_patient_treatment_ui.js spoza źródeł); '
          + 'ponad limit czasu grupy, skrót leczenia sprawdza tests/unit/otylosc-sekcja-karty.test.mjs',
        'home-otylosc-sekcja-odczyt.spec.mjs': 'lista leczeń, nagłówek i fokus w Karcie (vilda_patient_treatment_ui.js spoza źródeł); '
          + 'ponad limit czasu grupy, skrót leczenia sprawdza tests/unit/otylosc-sekcja-karty.test.mjs',
        'home-otylosc-sekcja-przejscia.spec.mjs': 'lista leczeń, nagłówek i fokus w Karcie (vilda_patient_treatment_ui.js spoza źródeł); '
          + 'ponad limit czasu grupy, skrót leczenia sprawdza tests/unit/otylosc-sekcja-karty.test.mjs',
        'home-otylosc-sekcja-mobile.spec.mjs': 'lista leczeń, nagłówek i fokus w Karcie (vilda_patient_treatment_ui.js spoza źródeł); '
          + 'ponad limit czasu grupy, skrót leczenia sprawdza tests/unit/otylosc-sekcja-karty.test.mjs',
        'home-otylosc-lustro.spec.mjs': 'żółta linia i lista leczenia w wizycie na Start; z nim grupa przekroczyłaby 15 min, reguły '
          + 'na prawdziwym sejfie sprawdzają tests/unit/otylosc-lustro, otylosc-lista-wizyty i otylosc-linia-karty',
        'home-otylosc-lustro-mobile.spec.mjs': 'układ żółtej linii na telefonie; powód jak home-otylosc-lustro.spec.mjs',
        'otylosc-kontynuacja-wizyta.spec.mjs': '„+ Kontynuacja” z pomiarem wizyty na Start; z nim grupa przekroczyłaby 15 min, reguły, '
          + 'teksty i zapis na prawdziwym sejfie sprawdzają tests/unit/otylosc-wizyta-reguly, otylosc-karta-teksty i otylosc-karta-zapis',
        'otylosc-kontynuacja-wizyta-mobile.spec.mjs': 'układ okna na telefonie; powód jak otylosc-kontynuacja-wizyta.spec.mjs',
        'otylosc-wpisy-widok.spec.mjs': 'widok „Wpisy” na Start (klawiatura, dotyk, szerokości); z nim grupa przekroczyłaby 15 min, wiersz, '
          + 'rozwinięcie i liczby sprawdza tests/unit/otylosc-wpisy-widok.test.mjs',
        'otylosc-kontynuacja-wizyta-offline.spec.mjs': 'ta sama droga bez sieci po aktualizacji service workera; powód jak otylosc-kontynuacja-wizyta.spec.mjs',
      };
      for (const plik of Object.keys(POZA_REGULA)) {
        expect(naDysku, `${plik}: nie ma go w tests/e2e (usunięty albo przemianowany) — usuń albo popraw jego wpis `
          + 'w POZA_REGULA w tests/unit/odlamki-e2e.test.mjs').toContain(plik);
      }
      const rozjazd = naDysku.filter((n) => /otylo|obesity/i.test(n))
        .filter((n) => SCENARIUSZE_OTYLOSCI.pliki.includes(n) === Object.hasOwn(POZA_REGULA, n));
      expect(rozjazd, 'spec z „otylo”/„obesity” w nazwie: dopisz go do SCENARIUSZE_OTYLOSCI (tests/support/odlamki-e2e.mjs) '
        + 'albo do POZA_REGULA w tests/unit/odlamki-e2e.test.mjs z powodem — dokładnie w jedno z tych miejsc').toEqual([]);
    });

    // Strażnik kosztu reguły. Siatki zamrażające są poza limitami pozostałych scenariuszy: z założenia trwają minuty
    // (każda otwiera 4 konteksty naraz i ma własny test.setTimeout), więc mają osobny, luźniejszy limit w teście niżej.
    // Plik bez wpisu w tabeli (nowy scenariusz) strażnik scenariuszy pomija: planer szacuje go z liczby testów, a pomiar
    // dochodzi przy odświeżeniu tabeli (--czasy-z). Siatki muszą mieć wpis wszystkie trzy (strażnik niżej).
    it('koszt: scenariusze poza siatkami z pomiarem w tabeli — każdy ≤ 2,5 min, razem ≤ 15 min pracy workerów', () => {
      const czasy = wczytajCzasy().pliki;
      const zmierzone = SCENARIUSZE_OTYLOSCI.pliki.filter((plik) => !SIATKI.includes(plik) && Number.isFinite(czasy[plik]));
      // Strażnik nie przechodzi na pusto, np. po zmianie postaci kluczy w tabeli.
      expect(zmierzone.length).toBeGreaterThan(0);
      expect(zmierzone.filter((plik) => czasy[plik] > 150)).toEqual([]);
      expect(zmierzone.reduce((suma, plik) => suma + czasy[plik], 0)).toBeLessThanOrEqual(15 * 60);
    });

    // Czasy siatek z CI (pierwsze próby; trzy siatki naraz w jednym odłamku, 12 kontekstów na 4 vCPU): przebieg
    // 49643481296 (ee5ae416) monitor 587,4 s, dziennik 186,8 s, „Zalecenia” 502,7 s; przebieg 49660764689 (e69629f5)
    // 452,9 / 145,6 / 379,7 s. W tabeli czasów jest średnia obu (opis w jej polu zrodlo). Lokalnie po poprawkach ok. 218 s
    // i 67 s (monitor, dziennik), „Zalecenia” ok. 2 min, więc CI jest ok. 2–3× wolniejsze dla monitora i dziennika,
    // a 3–4× dla „Zaleceń”; między przebiegami różni się o ok. 1,3×. Limity mają zapas ok. 1,3× nad tabelą i leżą poniżej
    // test.setTimeout siatek (20 min formularz monitora i „Zalecenia”, 15 min dziennik). Czerwony strażnik znaczy: siatka
    // zbliża się do własnego limitu czasu — trzeba ją zmniejszyć albo podzielić, a nie podnosić limit.
    it('koszt: siatki otyłości z pomiarem w tabeli — każda ≤ 12 min, razem ≤ 25 min pracy workerów', () => {
      const czasy = wczytajCzasy().pliki;
      const zmierzone = SIATKI.filter((plik) => Number.isFinite(czasy[plik]));
      // Wszystkie trzy siatki mają wpis w tabeli: zniknięcie któregoś (np. po --czasy-z z niepełnego przebiegu)
      // czerwieni test.
      expect(zmierzone).toEqual(SIATKI);
      expect(zmierzone.filter((plik) => czasy[plik] > 12 * 60)).toEqual([]);
      expect(zmierzone.reduce((suma, plik) => suma + czasy[plik], 0)).toBeLessThanOrEqual(25 * 60);
    });

    // Moduły, które kod importuje albo reeksportuje: import … from, export … from, import 'x' i import('x').
    const importy = (kod) => [...kod.matchAll(
      /^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm)]
      .map((m) => m[1] ?? m[2] ?? m[3]);
    const spozaNode = (kod) => importy(kod).filter((m) => !m.startsWith('node:'));

    // Reguły importują PLIKI z pomocników siatek, a ten moduł ładują Vitest, skrypt odłamków i konfiguracja WebKit.
    // Konwencja z nagłówków pomocników: wyłącznie moduły node:* i nic nie czytają przy imporcie, więc import reguły nie
    // ciągnie Playwrighta ani innych pomocników.
    it('pomocnicy siatek, z których reguły biorą listę PLIKI, importują wyłącznie moduły node:*', () => {
      for (const pomocnik of ['gh-kalkulator-siatka.mjs', 'otylosc-monitor-siatka.mjs', 'otylosc-zalecenia-siatka.mjs']) {
        const kod = fs.readFileSync(path.join(korzen, 'tests/support', pomocnik), 'utf8');
        expect(importy(kod).length, pomocnik).toBeGreaterThan(0);
        expect(spozaNode(kod), pomocnik).toEqual([]);
      }
    });

    it('strażnik importów pomocników zgłasza też reeksport, import dla efektu i import(); zwykłego kodu nie bierze', () => {
      const probka = [
        "import { readFileSync } from 'node:fs';",
        "export { expect } from '@playwright/test';",
        "export * from './inny.mjs';",
        "export * as x from './x.mjs';",
        'export {',
        '  a,',
        '  b,',
        "} from './wielowierszowy.mjs';",
        "import './efekt.mjs';",
        "const m = await import('./dynamiczny.mjs');",
        "export const PLIKI = ['a.js', 'docpro.html'];",
        "export function f() { return Array.from('ab'); }",
      ].join('\n');
      expect(spozaNode(probka)).toEqual(['@playwright/test', './inny.mjs', './x.mjs', './wielowierszowy.mjs',
        './efekt.mjs', './dynamiczny.mjs']);
      expect(importy("import { createHash } from 'node:crypto';\nexport const PLIKI = ['x.js'];")).toEqual(['node:crypto']);
    });

    const GRUPY = {
      wszystkie: [...otylosciowe],
      'siatki monitora': SIATKI_MONITORA,
      'tylko siatka „Zaleceń”': [SIATKA_ZALECEN_OTYLOSCI.plik],
      'żadne': [],
    };
    it.each([
      ['obesity_therapy_monitor.js', 'wszystkie'],
      ['obesity_therapy.js', 'wszystkie'],
      ['vilda_otylosc_leki_dane.js', 'wszystkie'],
      ['obesity_response_criteria.js', 'wszystkie'],
      ['vilda_cykle_leczenia.js', 'wszystkie'],
      ['vilda_otylosc_karta_ui.js', 'wszystkie'],
      ['vilda_otylosc_wpisy.js', 'wszystkie'],
      ['vilda_bmi.js', 'siatki monitora'],
      ['vilda_vault.js', 'siatki monitora'],
      ['app.js', 'siatki monitora'],
      ['vilda_dob_age.js', 'siatki monitora'],
      ['vilda_persistence_adapter.js', 'siatki monitora'],
      ['vilda_data_import_export.js', 'siatki monitora'],
      ['custom-fixes.js', 'siatki monitora'],
      ['tests/support/otylosc-monitor-siatka.mjs', 'siatki monitora'],
      ['tests/fixtures/otylosc-monitor-wzorzec.json', 'siatki monitora'],
      ['tests/fixtures/otylosc-monitor-dziennik-wzorzec.json', 'siatki monitora'],
      ['vilda_schowek.js', 'tylko siatka „Zaleceń”'],
      ['vilda_init.js', 'tylko siatka „Zaleceń”'],
      ['tests/support/otylosc-zalecenia-siatka.mjs', 'tylko siatka „Zaleceń”'],
      ['tests/fixtures/otylosc-zalecenia-wzorzec.json', 'tylko siatka „Zaleceń”'],
      ['index.html', 'żadne'],
      ['vilda_auth_ui.js', 'żadne'],
      ['vilda_patient_treatment_ui.js', 'żadne'],
      ['gh_igf_therapy.js', 'żadne'],
      ['obesity_migration_assist.js', 'żadne'],
    ])('zmiana %s → scenariusze otyłości: %s', (plik, grupa) => {
      zRepo(repoZeZmiana(plik), (repo) => {
        expect(dodaneOtylosci(repo)).toEqual([...GRUPY[grupa]].sort());
        // Zestaw bez plików otyłości (WebKit Gabinetu) ich nie wybiera i nie zgłasza braku.
        const bezOtylosci = plikiChromium.filter((p) => !otylosciowe.has(p.plik));
        expect(wybierzPlikiPR(bezOtylosci, 'HEAD^', repo).filter((p) => otylosciowe.has(p.plik))).toEqual([]);
      });
    });

    const docpro = (wersja, karta = '<div id="obesityCard"></div>') => ['<!doctype html>', karta,
      `<script src="obesity_therapy.js?v=${wersja}" defer></script>`, `<script src="gh_igf_therapy.js?v=${wersja}" defer></script>`,
      ''].join('\n');

    it('docpro.html ze zmianą samych numerów ?v= nie uruchamia otyłości; siatka GH idzie jak dotąd', () => {
      zRepo(repoZTrescia({ 'docpro.html': docpro(13) }, { 'docpro.html': docpro(14) }), (repo) => {
        expect(zmianaPozaWersjami('docpro.html', 'HEAD^', repo)).toBe(false);
        expect(dodaneOtylosci(repo)).toEqual([]);
        expect(wybierzPlikiPR(plikiChromium, 'HEAD^', repo).map((p) => p.plik)).toContain(SIATKA_KALKULATORA_GH.plik);
      });
    });

    it.each([
      ['zmiana znaczników', { 'docpro.html': docpro(13, '<div id="obesityCard" hidden></div>') }],
      ['zmiana znaczników razem z ?v=', { 'docpro.html': docpro(14, '<div id="obesityCard" hidden></div>') }],
      ['nowy znacznik <script> bez ?v=', { 'docpro.html': `${docpro(13)}<script src="nowy.js"></script>\n` }],
      ['wersja nieliczbowa (?v=13a)', { 'docpro.html': docpro('13a') }],
      // Siatka „Zaleceń” sprawdza postać obesity_therapy.js?v=<cyfry>, więc zniknięcie ?v= ze znacznika to zmiana.
      ['usunięcie ?v= ze znacznika', { 'docpro.html': docpro(13).replace('obesity_therapy.js?v=13', 'obesity_therapy.js') }],
      ['usunięcie pliku', { 'docpro.html': null }],
    ])('docpro.html — %s → wszystkie scenariusze otyłości', (_opis, po) => {
      zRepo(repoZTrescia({ 'docpro.html': docpro(13) }, po), (repo) => {
        expect(zmianaPozaWersjami('docpro.html', 'HEAD^', repo)).toBe(true);
        expect(dodaneOtylosci(repo)).toEqual([...otylosciowe].sort());
      });
    });

    it('docpro.html dodany w PR to zmiana; plik większy niż domyślny bufor execFileSync (1 MiB) porównuje się bez błędu', () => {
      zRepo(repoZeZmiana('docpro.html'), (repo) => expect(zmianaPozaWersjami('docpro.html', 'HEAD^', repo)).toBe(true));
      const duzy = (wersja) => `${docpro(wersja)}${'<p>Fikcyjny akapit testowy.</p>\n'.repeat(80_000)}`;
      zRepo(repoZTrescia({ 'docpro.html': duzy(13) }, { 'docpro.html': duzy(14) }), (repo) => {
        expect(fs.statSync(path.join(repo, 'docpro.html')).size).toBeGreaterThan(2 * 1024 * 1024);
        expect(zmianaPozaWersjami('docpro.html', 'HEAD^', repo)).toBe(false);
        expect(dodaneOtylosci(repo)).toEqual([]);
      });
    });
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

  it.each([['Chromium', browser], ['WebKit', webkit]])('%s kończy Playwright przed limitem joba i zachowuje oba raporty także po błędzie', (_, job) => {
    const limitJoba = Number(job.match(/timeout-minutes: (\d+)/)[1]) * 60_000;
    const limitTestow = Number(job.match(/--global-timeout=(\d+)/)[1]);
    expect(limitJoba - limitTestow).toBeGreaterThanOrEqual(10 * 60_000);
    expect(job).toContain('--reporter=line,html,json');
    expect(job).toContain('PLAYWRIGHT_JSON_OUTPUT_NAME: wyniki-e2e.json');
    expect(job).toContain('test -s wyniki-e2e.json && test -s playwright-report/index.html');
    expect(job).toContain('if: always()\n        uses: actions/upload-artifact@');
    expect(job).toContain('playwright-report/\n            wyniki-e2e.json');
    expect(job).toContain('if-no-files-found: error');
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

  it('na pełny przebieg planuje szesnaście odłamków bez selekcji PR', () => {
    const wynik = execFileSync(process.execPath, ['tests/scripts/odlamki-e2e.mjs', '--macierz'], { cwd: korzen, encoding: 'utf8' });
    expect(JSON.parse(wynik)).toEqual({ shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], pelny: [true] });
  });
});

describe('skrypt z prawdziwym Playwrightem', () => {
  // Pierwszy odłamek dla konfiguracji PR, pełnej i dodatkowego podziału przez CLI: liczy podział z `playwright test --list`, zapisuje listę i sam
  // sprawdza, że Playwright z `--test-list` widzi dokładnie te pliki. Łapie np. aktualizację
  // Playwrighta, która zmieni rozumienie ścieżek w liście — wtedy odłamek dostałby 0 testów.
  it.each([[3, false], [4, false], [8, false], [12, false], [16, false], [2, true]])('Playwright rozpoznaje całą listę 1/%i (WebKit=%s)', (n, webkit) => {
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
