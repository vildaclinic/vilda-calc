import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-LEKI-DANE (plan docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, krok 2a; decyzja właściciela DO10, 2026-12-16).
// Tabela czterech leków przeszła 1:1 z obesity_therapy.js do vilda_otylosc_leki_dane.js. Do kroku 2b oba miejsca
// istnieją obok siebie i ten test pilnuje, że są takie same. Druga część porównuje tabelę z liczbami przepisanymi
// z ChPL (EMA, pobrane 2026-12-23; wersje w ALGORITHMS.md, P-OTYLOSC-LEKI-DANE), a trzecia — z kopiami częstości,
// nazw i wieku, które są w innych plikach (kopii nie scalamy — DO10). Bez danych pacjentów.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');

const DANE = loadBrowserScript('vilda_otylosc_leki_dane.js', {}).VildaOtyloscLekiDane;
const lek = (klucz) => DANE.leki.find((l) => l.klucz === klucz);

// Katalog z produkcyjnego obesity_therapy.js (IIFE bez eksportów): treść między stałymi kotwicami, jak w
// otylosc-zalecenia.test.mjs. Zmiana kotwic kończy test błędem, a nie cichym przejściem.
function katalogZalecen() {
  const POCZATEK = '(function(){"use strict";';
  const KONIEC =
    'typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("obesity-therapy:init",Z)';
  const src = czytaj('obesity_therapy.js');
  if (!src.startsWith(POCZATEK) || src.split(KONIEC).length !== 2) {
    throw new Error('obesity_therapy.js: zmieniły się kotwice IIFE — zaktualizuj ten test');
  }
  const cialo = src.slice(POCZATEK.length, src.indexOf(KONIEC));
  return new Function('window', 'document', 'navigator', `"use strict";${cialo}\nreturn C;`)({}, {}, {});
}

describe('VildaOtyloscLekiDane — tabela 1:1 z katalogiem „Zaleceń”', () => {
  it('te same leki w tej samej kolejności, z tymi samymi nazwami, wiekiem, częstością i dawkami', () => {
    const zKatalogu = [];
    for (const [substancja, s] of Object.entries(katalogZalecen())) {
      for (const p of Object.values(s.products)) {
        zKatalogu.push({
          klucz: p.key,
          nazwa: p.label,
          substancja,
          substancjaNazwa: s.substanceLabel,
          czestosc: p.frequency,
          wiekMinLata: s.minAge,
          dawki: p.dosing.escalation.map((w) => ({ etykieta: w.label, dawka: w.dose, uwaga: w.note })),
        });
      }
    }
    const zDanych = DANE.leki.map(({ zrodlo: _zrodlo, ...reszta }) => reszta);
    expect(zKatalogu).toHaveLength(4);
    expect(zDanych).toEqual(zKatalogu);
  });

  it('podpowiedzi dawek monitora z danych są takie same jak z katalogu', () => {
    const D = loadBrowserScript('vilda_cykle_leczenia.js', {}).VildaDziennikOtylosci;
    const C = katalogZalecen();
    for (const l of DANE.leki) {
      const p = C[l.substancja].products[l.klucz];
      const wiersze = l.dawki.map((w) => ({ label: w.etykieta, dose: w.dawka, note: w.uwaga }));
      const zDanych = D.podpowiedziDawek(wiersze, l.czestosc);
      expect(zDanych.dawki.length, l.klucz).toBeGreaterThan(0);
      expect(zDanych, l.klucz).toEqual(D.podpowiedziDawek(p.dosing.escalation, p.frequency));
    }
  });

  it('dane są zamrożone, a każdy lek ma źródło z wersją dokumentu', () => {
    expect(DANE.wersja).toBe(1);
    expect(DANE.populacja).toContain('Unia Europejska');
    expect(Object.isFrozen(DANE) && Object.isFrozen(DANE.leki)).toBe(true);
    for (const l of DANE.leki) {
      expect(Object.isFrozen(l) && Object.isFrozen(l.dawki) && l.dawki.every(Object.isFrozen), l.klucz).toBe(true);
      expect(Object.isFrozen(l.zrodlo), l.klucz).toBe(true);
      expect(l.zrodlo.dataDokumentu, l.klucz).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
      expect(l.zrodlo.pobrano, l.klucz).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(l.zrodlo.punkty, l.klucz).toContain('4.2');
      expect(l.zrodlo.url, l.klucz).toContain(`/${l.klucz}-epar-product-information_pl.pdf`);
      expect(l.zrodlo.sha256, l.klucz).toMatch(/^[0-9a-f]{16}$/);
    }
  });
});

// Liczby przepisane z ChPL, a nie z kodu: [pierwszy tydzień, ostatni tydzień (null = dalej), dawka].
const CHPL_MG = {
  // Wegovy 4.2, Tabela 2: tygodnie 1–4, 5–8, 9–12, 13–16, dawka podtrzymująca 2,4 mg raz na tydzień.
  wegovy: [[1, 4, 0.25], [5, 8, 0.5], [9, 12, 1], [13, 16, 1.7], [17, null, 2.4]],
  // Saxenda 4.2, Tabela 3: po tygodniu na 0,6 / 1,2 / 1,8 / 2,4 mg, dawka podtrzymująca 3,0 mg raz na dobę.
  saxenda: [[1, 1, 0.6], [2, 2, 1.2], [3, 3, 1.8], [4, 4, 2.4], [5, null, 3]],
  // Mounjaro 4.2: 2,5 mg raz w tygodniu, po 4 tygodniach 5 mg; dalej co najmniej 4 tygodnie na każdej dawce.
  mounjaro: [[1, 4, 2.5], [5, 8, 5]],
};
// Mysimba 4.2: tabletki rano i wieczorem w I, II, III oraz IV i następnych tygodniach.
const CHPL_MYSIMBA = [[1, 1, 1, 0], [2, 2, 1, 1], [3, 3, 2, 1], [4, null, 2, 2]];

function tygodnie(etykieta) {
  const m = /^Ty(?:g|dz)\. (\d+)(?:–(\d+)|(\+))?$/.exec(etykieta);
  if (!m) return null;
  return [Number(m[1]), m[3] ? null : Number(m[2] || m[1])];
}
const mg = (dawka) => Number(/^(\d+(?:,\d+)?) mg/.exec(dawka)[1].replace(',', '.'));

describe('VildaOtyloscLekiDane — zgodność z ChPL (pkt 4.1 i 4.2)', () => {
  it.each(Object.entries(CHPL_MG))('%s: tygodnie i miligramy jak w ChPL', (klucz, oczekiwane) => {
    const wiersze = lek(klucz).dawki.filter((w) => tygodnie(w.etykieta));
    expect(wiersze.map((w) => [...tygodnie(w.etykieta), mg(w.dawka)])).toEqual(oczekiwane);
  });

  it('Wegovy: 7,2 mg to osobny, opcjonalny wiersz tylko dla dorosłych z BMI ≥30 po co najmniej 4 tygodniach 2,4 mg', () => {
    const poza = lek('wegovy').dawki.filter((w) => !tygodnie(w.etykieta));
    expect(poza).toHaveLength(1);
    expect(mg(poza[0].dawka)).toBe(7.2);
    for (const warunek of ['tylko dorośli', 'BMI ≥30 kg/m²', 'co najmniej 4 tyg.', '2,4 mg']) {
      expect(poza[0].uwaga).toContain(warunek);
    }
  });

  it('Mysimba: tabletki rano i wieczorem jak w ChPL, najwyżej 4 na dobę', () => {
    const wiersze = lek('mysimba').dawki.map((w) => {
      const rano = /(\d) tabl\. rano/.exec(w.dawka);
      const wieczorem = /(\d) tabl\. wieczorem/.exec(w.dawka);
      return [...tygodnie(w.etykieta), Number(rano[1]), wieczorem ? Number(wieczorem[1]) : 0];
    });
    expect(wiersze).toEqual(CHPL_MYSIMBA);
    expect(lek('mysimba').dawki.at(-1).uwaga).toBe('maks. 4 tabl./dobę');
  });

  it('Mounjaro: zwiększanie o 2,5 mg nie częściej niż co 4 tygodnie, podtrzymująco 5, 10 lub 15 mg, najwyżej 15 mg', () => {
    const [dalej, podtrzymujaco] = lek('mounjaro').dawki.filter((w) => !tygodnie(w.etykieta));
    expect(dalej.dawka).toBe('+2,5 mg co ≥4 tyg.');
    expect(podtrzymujaco.dawka).toBe('5, 10 lub 15 mg');
    expect(podtrzymujaco.uwaga).toContain('maks. 15 mg');
  });

  it('najniższy wiek i częstość jak we wskazaniu kontroli masy ciała', () => {
    expect(DANE.leki.map((l) => [l.klucz, l.wiekMinLata, l.czestosc])).toEqual([
      ['wegovy', 12, '1×/tydz.'],
      ['saxenda', 6, '1×/dobę'],
      ['mysimba', 18, 'wg titracji'],
      ['mounjaro', 18, '1×/tydz.'],
    ]);
  });
});

describe('VildaOtyloscLekiDane — zgodność z kopiami w innych plikach', () => {
  it('lista leków monitora w docpro.html ma te same klucze i nazwy', () => {
    const lista = /<select id="obesityMonDrug"[^>]*>([\s\S]*?)<\/select>/.exec(czytaj('docpro.html'))[1];
    const opcje = [...lista.matchAll(/<option value="([^"]+)">([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
    expect(opcje).toEqual(DANE.leki.map((l) => [l.klucz, l.nazwa]));
  });

  it('kryteria odpowiedzi: te same leki, najniższy wiek grup i czas dojścia do dawki podtrzymującej', () => {
    const K = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
    for (const l of DANE.leki) {
      const kryteria = K.resolveDrug(l.nazwa, l.substancjaNazwa);
      expect(kryteria && kryteria.drugKey, l.klucz).toBe(l.klucz);
      expect(kryteria.substanceKey, l.klucz).toBe(l.substancja);
      expect(Math.min(...kryteria.groups.map((g) => g.ageMin)), l.klucz).toBe(l.wiekMinLata);
      const podtrzymujaca = l.dawki.find((w) => w.uwaga === 'dawka podtrzymująca');
      for (const g of kryteria.groups.filter((x) => x.titrationWeeksNominal != null)) {
        expect(g.titrationWeeksNominal, g.id).toBe(tygodnie(podtrzymujaca.etykieta)[0] - 1);
      }
    }
  });

  it('częstość w Karcie i na osiach czasu jest taka sama; Mysimba bez częstości', () => {
    const doPokazania = (l) => (l.czestosc.startsWith('1×/') ? l.czestosc : '');
    const karta = czytaj('vilda_auth_ui.js');
    const zapis = /var Ko_CZESTOSC = (\{[^}]*\});/.exec(karta);
    expect(zapis, 'Ko_CZESTOSC w vilda_auth_ui.js').not.toBeNull();
    const kopia = new Function(`return ${zapis[1]};`)();
    for (const l of DANE.leki) expect(kopia[l.klucz] || '', l.klucz).toBe(doPokazania(l));

    // Ta sama reguła wzorców stoi w osi czasu Karty (vilda_auth_ui.js) i sejfu (vilda_vault.js).
    const wzor = /return ?(\/liragluty\|saxenda\/\.test\(q\) ?\? ?"[^"]*" ?: ?\/semagluty\|wegovy\|tirzepaty\|mounjaro\/\.test\(q\) ?\? ?"[^"]*" ?: ?"")/;
    for (const plik of ['vilda_auth_ui.js', 'vilda_vault.js']) {
      const regula = wzor.exec(czytaj(plik));
      expect(regula, plik).not.toBeNull();
      const czestosc = new Function('q', `return ${regula[1]};`);
      for (const l of DANE.leki) {
        expect(czestosc(`${l.nazwa} ${l.substancjaNazwa}`.toLowerCase()), `${plik}: ${l.klucz}`).toBe(doPokazania(l));
      }
    }
  });
});
