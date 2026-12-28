import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBrowserScript } from './load-browser-script.mjs';

// Produkcyjny obesity_therapy.js („Zalecenia” leczenia otyłości) dla testów jednostkowych: katalog leków i budowa zaleceń.
//
// Plik jest IIFE bez eksportów, więc wycinamy jego treść między dwiema stałymi kotwicami i zwracamy funkcje modułu —
// bez kopii tekstów ani logiki. Gdy kotwice się zmienią, test pada głośno, a nie przechodzi po cichu na starej kopii.
// Funkcja startowa `init` (zdarzenia strony) tu nie rusza; jej zachowanie zamraża siatka
// tests/e2e/otylosc-zalecenia-siatka.spec.mjs.
//
// Nazwy, wiek, częstość i dawki moduł czyta przy ładowaniu z window.VildaOtyloscLekiDane, więc przed nim idzie prawdziwy
// vilda_otylosc_leki_dane.js — jak w docpro.html.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const POCZATEK = "\n(function () {\n  'use strict';\n";
const KONIEC = "\n  if (typeof window !== 'undefined' && typeof window.vildaOnReady === 'function') {\n    window.vildaOnReady('obesity-therapy:init', init);\n";

export const zrodloZalecen = () => fs.readFileSync(path.join(ROOT, 'obesity_therapy.js'), 'utf8');

/**
 * `{ OBESITY_THERAPIES, buildPlan }` z pliku produkcyjnego. `okno` — window z modułem kryteriów albo bez niego; `dane` —
 * tabela leków: prawdziwa, gdy jej nie podano, inna albo `null` (okno bez tabeli).
 */
export function zaladujZalecenia(okno = {}, { dane } = {}) {
  const src = zrodloZalecen();
  // Przed IIFE stoi tylko komentarz nagłówkowy — kodu stamtąd testy by nie wykonały.
  const przed = src.slice(0, src.indexOf(POCZATEK)).replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (przed || src.split(POCZATEK).length !== 2 || src.split(KONIEC).length !== 2) {
    throw new Error('obesity_therapy.js: zmieniły się kotwice IIFE — zaktualizuj tests/support/zalecenia-otylosci.mjs');
  }
  const cialo = src.slice(src.indexOf(POCZATEK) + POCZATEK.length, src.indexOf(KONIEC));
  if (dane === undefined) loadBrowserScript('vilda_otylosc_leki_dane.js', okno);
  else if (dane) okno.VildaOtyloscLekiDane = dane;
  return new Function('window', 'document', 'navigator', `"use strict";${cialo}\nreturn { OBESITY_THERAPIES, buildPlan };`)(okno, {}, {});
}

/** Preparaty katalogu w kolejności z pliku: `[{ key, label, frequency, dosing, … }]`. */
export function preparatyZalecen(okno) {
  return Object.values(zaladujZalecenia(okno).OBESITY_THERAPIES).flatMap((s) => Object.values(s.products));
}
