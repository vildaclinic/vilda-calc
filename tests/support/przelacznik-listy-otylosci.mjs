// Przełącznik LISTA_WIZYTY_Z_DZIENNIKA (P-OTYLOSC-DO-KARTY, etap 4, PR B) w położeniu „wyłączony”. API dziennika jest
// zamrożone i tylko pokazuje wartość, więc test podmienia jedną linię w treści PRAWDZIWEGO pliku i wykonuje cały moduł.
// Ta sama treść służy w e2e: context.route('**/vilda_cykle_leczenia.js*', …) z body = trescZWylaczonaLista().
// Moduł importuje wyłącznie node:*. Dane wyłącznie fikcyjne.
import { readFileSync } from 'node:fs';

const PLIK = new URL('../../vilda_cykle_leczenia.js', import.meta.url);
export const LINIA_PRZELACZNIKA = 'var LISTA_WIZYTY_Z_DZIENNIKA = true;';

/** Treść vilda_cykle_leczenia.js z wyłączonym przełącznikiem; błąd, gdy linia nie występuje dokładnie raz. */
export function trescZWylaczonaLista(zrodlo = readFileSync(PLIK, 'utf8')) {
  const ile = zrodlo.split(LINIA_PRZELACZNIKA).length - 1;
  if (ile !== 1) throw new Error(`Linia „${LINIA_PRZELACZNIKA}” występuje ${ile} razy, a ma być dokładnie raz.`);
  return zrodlo.replace(LINIA_PRZELACZNIKA, LINIA_PRZELACZNIKA.replace('true', 'false'));
}

/** Moduł dziennika z wyłączonym przełącznikiem: sejf i kryteria bierze z `okno`, a modułów tego okna nie zmienia. */
export function dziennikZWylaczonaLista(okno) {
  const win = Object.create(okno);
  new Function('window', trescZWylaczonaLista())(win);
  return win.VildaDziennikOtylosci;
}

const UNIEWAZNIANIE = 'var UNIEWAZNIANIE_W_KARCIE = false;';
/** Moduł dziennika z WŁĄCZONYM unieważnianiem w Karcie (etap 6; włączy je dopiero osobny PR). Modułów okna nie zmienia. */
export function dziennikZUniewaznianiem(okno, zrodlo = readFileSync(PLIK, 'utf8')) {
  const ile = zrodlo.split(UNIEWAZNIANIE).length - 1;
  if (ile !== 1) throw new Error(`Linia „${UNIEWAZNIANIE}” występuje ${ile} razy, a ma być dokładnie raz.`);
  const win = Object.create(okno);
  new Function('window', zrodlo.replace(UNIEWAZNIANIE, UNIEWAZNIANIE.replace('false', 'true')))(win);
  return win.VildaDziennikOtylosci;
}
