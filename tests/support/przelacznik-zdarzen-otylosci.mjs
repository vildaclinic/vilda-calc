// Przełącznik ZDARZENIA_W_KARCIE (P-OTYLOSC-DO-KARTY, etap 5) w położeniu „włączony”. W aplikacji jest wyłączony do PR 5d, a API
// dziennika tylko pokazuje jego wartość, więc test podmienia jedną linię w treści PRAWDZIWEGO pliku — jak przelacznik-listy-otylosci.mjs.
// W e2e ta sama treść idzie przez context.route. Moduł importuje wyłącznie node:*. Dane wyłącznie fikcyjne.
import { readFileSync } from 'node:fs';

const PLIK = new URL('../../vilda_cykle_leczenia.js', import.meta.url);
export const LINIA_PRZELACZNIKA = 'var ZDARZENIA_W_KARCIE = false;';

/** Treść vilda_cykle_leczenia.js z włączonym przełącznikiem; błąd, gdy linia nie występuje dokładnie raz. */
export function trescZeZdarzeniami(zrodlo = readFileSync(PLIK, 'utf8')) {
  const ile = zrodlo.split(LINIA_PRZELACZNIKA).length - 1;
  if (ile !== 1) throw new Error(`Linia „${LINIA_PRZELACZNIKA}” występuje ${ile} razy, a ma być dokładnie raz.`);
  return zrodlo.replace(LINIA_PRZELACZNIKA, LINIA_PRZELACZNIKA.replace('false', 'true'));
}

/** Wykonuje moduły z włączonym przełącznikiem w podanym oknie (reguły, dziennik i sekcja Karty); zwraca dziennik. */
export function wlaczZdarzenia(okno) {
  new Function('window', trescZeZdarzeniami())(okno);
  return okno.VildaDziennikOtylosci;
}
