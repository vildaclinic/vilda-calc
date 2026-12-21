import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Próg odpowiedzi na leczenie hormonem wzrostu wg programu B.64.
//
// Jedna twarda liczba z kryteriów WYŁĄCZENIA załącznika: „niezadowalający efekt leczenia
// definiowany jako przyrost wysokości ciała […] poniżej 2 cm/rok". Testy pilnują samej
// liczby, granicy „poniżej" (2,0 nie jest poniżej 2) i tonu — bo to kryterium programu,
// a nie ocena kliniczna, i zdanie nie może udawać tej drugiej.

let B;
beforeAll(() => {
  const src = fs.readFileSync(path.join(korzen, 'vilda_gh_response_b64.js'), 'utf8');
  const okno = {};
  new Function('window', src)(okno);
  B = okno.VildaGhResponseB64;
});

describe('Próg przepisany z załącznika', () => {
  it('to dokładnie 2 cm/rok, a okno monitorowania to pół roku', () => {
    expect(B.PROG_CM_ROK).toBe(2);
    expect(B.OKNO_PROGRAMU_LAT).toBe(0.5);
  });
});

describe('Ocena względem progu', () => {
  it('poniżej progu mówi wprost, że program uznaje efekt za niezadowalający', () => {
    const w = B.ocen({ tempoCmRok: 1.6, oknoLat: 1 });
    expect(w.ponizejProgu).toBe(true);
    expect(w.tekst).toMatch(/1,6 cm\/rok/);
    expect(w.tekst).toMatch(/poniżej progu 2 cm\/rok/);
    expect(w.tekst).toMatch(/niezadowalający/);
  });

  it('powyżej progu też daje zdanie — brak ostrzeżenia to informacja, nie cisza', () => {
    const w = B.ocen({ tempoCmRok: 5.2, oknoLat: 1 });
    expect(w.ponizejProgu).toBe(false);
    expect(w.tekst).toMatch(/powyżej progu 2 cm\/rok/);
  });

  it('granica: 2,0 cm/rok NIE jest „poniżej 2 cm/rok"', () => {
    expect(B.ocen({ tempoCmRok: 2, oknoLat: 1 }).ponizejProgu).toBe(false);
    expect(B.ocen({ tempoCmRok: 1.94, oknoLat: 1 }).ponizejProgu).toBe(true);
  });

  it('decyzja 12a (P-GH-WSKAZNIKI, 2026-12-09): próg na liczbie widocznej — 1,95–1,99 to „2,0”, nie poniżej progu', () => {
    // Do wersji 2 tempo 1,97 dawało zdanie „2,0 cm/rok — poniżej progu 2 cm/rok”.
    for (const v of [1.951, 1.97, 1.99, 2, 2.01, 2.049]) { // 1.95 w zapisie binarnym to 1,9499… — toFixed(1) daje „1,9” (poniżej)
      const w = B.ocen({ tempoCmRok: v, oknoLat: 1 });
      expect(w.ponizejProgu).toBe(false);
      expect(w.tekst).toMatch(/wynosi 2,0 cm\/rok \(z 12 mies\.\) — na poziomie progu 2 cm\/rok/);
    }
    const w = B.ocen({ tempoCmRok: 1.949, oknoLat: 1 });
    expect(w.ponizejProgu).toBe(true);
    expect(w.tekst).toMatch(/wynosi 1,9 cm\/rok \(z 12 mies\.\) — poniżej progu 2 cm\/rok/);
    expect(B.ocen({ tempoCmRok: 2.051, oknoLat: 1 }).tekst).toContain('2,1 cm/rok (z 12 mies.) — powyżej progu');
    expect(B.VERSION).toBe('5');
  });

  it('tempo ujemne (utrata wzrostu z błędu pomiaru) też jest poniżej progu', () => {
    expect(B.ocen({ tempoCmRok: -0.4, oknoLat: 1 }).ponizejProgu).toBe(true);
  });
});

describe('Okno obserwacji', () => {
  it('krótsze niż 180 dni programu to ODMOWA werdyktu, nazwana wprost (P-TEMPO etap 4)', () => {
    // Decyzja właściciela 2026-09-15: kryterium formalne programu nie jest stosowane do tempa
    // przeliczonego z okresu krótszego, niż program przewiduje. Do SW 1.0.946 moduł tylko
    // dopisywał uwagę o krótkim oknie, a werdykt „poniżej progu" i tak padał.
    const w = B.ocen({ tempoCmRok: 1.5, oknoLat: 4 / 12 });
    expect(w.oknoKrotkie).toBe(true);
    expect(w.oknoMies).toBe(4);
    expect(w.odmowa).toBe(true);
    expect(w.ponizejProgu, 'bez werdyktu').toBeNull();
    expect(w.tekst).toMatch(/policzono z 4 mies\., czyli krócej niż 180 dni/);
    expect(w.tekst).toMatch(/kryterium 2 cm\/rok nie zostało zastosowane/);
    expect(w.tekst).not.toMatch(/niezadowalający/);
    expect(w.tekst).toMatch(/To kryterium programu, nie ocena kliniczna\.$/);
    expect(w.tekst).not.toContain('Zespół Koordynacyjny');
  });

  it('kontrola pozytywna: równo pół roku i dłużej to już nie jest krótkie okno — werdykt pada, z odstępem w zdaniu', () => {
    expect(B.ocen({ tempoCmRok: 1.5, oknoLat: 0.5 }).oknoKrotkie).toBe(false);
    expect(B.ocen({ tempoCmRok: 1.5, oknoLat: 0.5 }).ponizejProgu).toBe(true);
    expect(B.ocen({ tempoCmRok: 1.5, oknoLat: 1 }).oknoKrotkie).toBe(false);
    expect(B.ocen({ tempoCmRok: 1.5, oknoLat: 1 }).tekst).not.toMatch(/180 dni/);
    expect(B.ocen({ tempoCmRok: 1.5, oknoLat: 1 }).tekst).toMatch(/1,5 cm\/rok \(z 12 mies\.\) — poniżej progu/);
  });

  it('nieznane okno nie produkuje ostrzeżenia o krótkim oknie', () => {
    const w = B.ocen({ tempoCmRok: 1.5 });
    expect(w.oknoKrotkie).toBe(false);
    expect(w.tekst).not.toMatch(/180 dni/);
  });
});

describe('Ton: kryterium programu, nie ocena kliniczna', () => {
  it('każde zdanie kończy się krótkim zastrzeżeniem o kryterium programu', () => {
    [1.6, 5.2, 2].forEach((v) => {
      const t = B.ocen({ tempoCmRok: v, oknoLat: 1 }).tekst;
      expect(t).toMatch(/To kryterium programu, nie ocena kliniczna\.$/);
      expect(t).not.toContain('Zespół Koordynacyjny');
    });
  });

  it('nigdzie nie pada, że pacjent ma zostać wyłączony z programu', () => {
    const t = B.ocen({ tempoCmRok: 1.2, oknoLat: 1 }).tekst;
    expect(t).not.toMatch(/należy wyłączyć|wyłącz pacjenta|kwalifikuje się do wyłączenia/i);
  });
});

describe('Brak danych', () => {
  it('brak tempa to brak zdania, a nie zdanie o zerowym tempie', () => {
    expect(B.ocen({ tempoCmRok: null, oknoLat: 1 })).toBeNull();
    expect(B.ocen({})).toBeNull();
    expect(B.ocen(null)).toBeNull();
  });

  it('zgodność dawnego API bez pomiarów źródłowych — z punktów monitora bierze ostatni, który ma tempo z okna programu (≥ 180 dni)', () => {
    const punkty = [
      { ageMonths: 60, gv_abs: null, gvOknoLat: null },
      { ageMonths: 72, gv_abs: 8.1, gvOknoLat: 1 },
      { ageMonths: 84, gv_abs: 1.4, gvOknoLat: 1 },
    ];
    expect(B.ocenOstatni(punkty).tempoCmRok).toBe(1.4);
    // Punkt włączenia nie ma tempa — schodzimy do wcześniejszego, który ma.
    expect(B.ocenOstatni([punkty[0], punkty[1], { ageMonths: 96, gv_abs: null }]).tempoCmRok)
      .toBe(8.1);
    // Kontrola po 2 mies. (krótkie okno) nie zastępuje werdyktu z pełnego okna sprzed niej.
    const zKontrola = B.ocenOstatni([...punkty, { ageMonths: 86, gv_abs: 3.6, gvOknoLat: 2 / 12 }]);
    expect(zKontrola.tempoCmRok).toBe(1.4);
    expect(zKontrola.odmowa).toBe(false);
    // Same krótkie okna — odmowa na ostatnim, nazwana.
    const tylkoKrotkie = B.ocenOstatni([punkty[0], { ageMonths: 63, gv_abs: 6, gvOknoLat: 3 / 12 }]);
    expect(tylkoKrotkie.odmowa).toBe(true);
    expect(tylkoKrotkie.tempoCmRok).toBe(6);
    expect(B.ocenOstatni([punkty[0]])).toBeNull();
    expect(B.ocenOstatni([])).toBeNull();
    expect(B.ocenOstatni(null)).toBeNull();
  });
});
