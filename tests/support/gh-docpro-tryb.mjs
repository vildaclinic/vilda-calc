import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// P-GH-DO-KARTY etap 5a (decyzje właściciela E5 3–4 i 5A 1–12): GH w DocPro jest tylko do odczytu — punkty leczenia
// dodaje się i poprawia w Karcie pacjenta. Logika zmian punktów w monitorze DocPro (gh_therapy_monitor.js) i wpis
// kontrolny do Terminarza w karcie GH (gh_igf_therapy.js) zostają do etapu 5b jako droga cofnięcia 5a: jedna kotwica
// w każdym pliku przełącza tryb. Testy tej logiki (jednostkowe w atrapie, E2E z opcją ghDocProTrybEdycji) dostają pliki
// z przełącznikiem w trybie edycji; tryb produkcyjny sprawdzają tests/unit/gh-docpro-tylko-odczyt.test.mjs
// i tests/e2e/gh-docpro-tylko-odczyt.spec.mjs. Każda kotwica musi wystąpić dokładnie raz — inaczej zamiana po cichu by
// nie zadziałała i testy edycji sprawdzałyby tryb tylko do odczytu.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const KOTWICA_TYLKO_ODCZYT = 'function ghTylkoOdczyt() {\n    return true;\n  }';
const KOTWICA_TRYB_EDYCJI = 'function ghTylkoOdczyt() {\n    return false;\n  }';
export const KOTWICA_KARTY_ODCZYT = 'var GH_TYLKO_ODCZYT = true;';
const KOTWICA_KARTY_EDYCJA = 'var GH_TYLKO_ODCZYT = false;';

function zamienRaz(tekst, kotwica, zamiana, plik) {
  const ile = tekst.split(kotwica).length - 1;
  if (ile !== 1) throw new Error(`${plik}: kotwica trybu tylko do odczytu wystąpiła ${ile} razy (oczekiwano 1)`);
  return tekst.replace(kotwica, zamiana);
}

export function monitorWTrybieEdycji(tekst) {
  return zamienRaz(tekst, KOTWICA_TYLKO_ODCZYT, KOTWICA_TRYB_EDYCJI, 'gh_therapy_monitor.js');
}

export function kartaGhWTrybieEdycji(tekst) {
  return zamienRaz(tekst, KOTWICA_KARTY_ODCZYT, KOTWICA_KARTY_EDYCJA, 'gh_igf_therapy.js');
}

const PLIKI = [
  ['gh_therapy_monitor.js', monitorWTrybieEdycji],
  ['gh_igf_therapy.js', kartaGhWTrybieEdycji],
];

function wzorzecPliku(plik) {
  return new RegExp('/' + plik.replace(/\./g, '\\.') + '(?:\\?[^/]*)?$');
}

// E2E: kontekst przeglądarki (wszystkie strony i ramki, także app.html z DocPro w ramce) albo jedna strona dostaje oba
// pliki w trybie edycji; adres z ?v= i bez. Wywołać przed nawigacją, której ma dotyczyć (zwykle przed pierwszą).
// Service worker musi być zablokowany (domyślnie w playwright.config.mjs) — inaczej pliki mogłyby przyjść z precache.
export async function trybEdycjiGhDocPro(kontekst) {
  for (const [plik, zamien] of PLIKI) {
    const tresc = zamien(fs.readFileSync(path.join(korzen, plik), 'utf8'));
    await kontekst.route(wzorzecPliku(plik), (trasa) => trasa.fulfill({
      status: 200, contentType: 'text/javascript; charset=utf-8', body: tresc,
      headers: { 'cache-control': 'no-store' },
    }));
  }
}

// Koniec trybu edycji na stronie albo w kontekście: kolejne wczytania dostają pliki produkcyjne (tylko do odczytu).
export async function koniecTrybuEdycjiGhDocPro(kontekst) {
  for (const [plik] of PLIKI) await kontekst.unroute(wzorzecPliku(plik));
}

// Po teście z ghDocProTrybEdycji: żadna ramka nie może mieć DocPro w trybie tylko do odczytu (monitor z klasą gh-odczyt
// albo widoczna belka #ghTylkoOdczyt karty GH). Trasa strony (page.route) ma pierwszeństwo przed trasą kontekstu, więc
// route.continue() albo route.fulfill() z pliku z dysku po cichu omija przełącznik — taka trasa oddaje plik przez
// route.fallback() albo nakłada monitorWTrybieEdycji / kartaGhWTrybieEdycji na swoją treść.
export async function sprawdzTrybEdycjiGhDocPro(kontekst) {
  for (const strona of kontekst.pages()) {
    if (strona.isClosed()) continue;
    for (const ramka of strona.frames()) {
      let odczyt;
      try {
        odczyt = await ramka.evaluate(() => !!document.querySelector('#ghTherapyMonitorCard.gh-odczyt, #ghTylkoOdczyt:not([hidden])'));
      } catch {
        continue;
      }
      if (odczyt) {
        throw new Error(`ghDocProTrybEdycji: DocPro w ramce ${ramka.url()} jest w trybie tylko do odczytu — trasa strony `
          + '(page.route) ominęła przełącznik; oddaj plik przez route.fallback() albo nałóż monitorWTrybieEdycji / '
          + 'kartaGhWTrybieEdycji.');
      }
    }
  }
}
