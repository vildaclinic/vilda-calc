// Rysunek karty leczenia otyłości jako tekst (P-OTYLOSC-DO-KARTY, etap 5): elementy, klasy, atrybuty, teksty i rodzaje słuchaczy
// w atrapie DOM. Porównuje się z nim rysunek przy wyłączonym przełączniku ZDARZENIA_W_KARCIE, zapisany przed PR 5c
// (tests/fixtures/otylosc-zdarzenia-wylaczone.json). Dane wyłącznie fikcyjne.
import { urzadzenie } from './flota-dziennika.mjs';
import { START, dopisz, karta, nowaWizyta, punkt } from './karta-wpisow-otylosci.mjs';

/** Losowe identyfikatory wpisów i wizyt dostają numery w kolejności wystąpienia. */
function numeruj(tekst) {
  const nr = new Map();
  return tekst.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|otylm-[0-9a-z]+(?=-)|otyl-[0-9a-z]+-[0-9a-z]+|(?<=vdo-tytul-)[0-9a-z]+/g, (x) => { if (!nr.has(x)) nr.set(x, `#${nr.size + 1}`); return nr.get(x); });
}
function rysuj(x, wciecie = '') {
  const cechy = [...x.atrybuty].map(([k, v]) => `${k}="${v}"`).concat(x.id ? `id="${x.id}"` : [], x.hidden ? 'ukryty' : [], x.disabled ? 'nieaktywny' : [],
    typeof x.value === 'string' && x.value ? `wartość="${x.value}"` : [], [...x.sluchacze].map(([typ, fn]) => `on:${typ}×${fn.length}`)).sort();
  return [`${wciecie}${x.tagName}.${x.className}${cechy.length ? ` [${cechy.join(' ')}]` : ''}${x.wlasnyTekst ? ` ${x.wlasnyTekst}` : ''}`, ...x.children.map((d) => rysuj(d, `${wciecie} `))].join('\n');
}
export const rysunek = (x) => numeruj(rysuj(x));

const KONIEC = punkt('fikcyjny-2', '2026-08-10', { type: 'end' });
const LISTY = { 'leczenie w toku': [START, punkt('fikcyjny-2', '2026-08-10')], 'bez Włączenia': [punkt('fikcyjny-2', '2026-08-10')], 'zakończone': [START, KONIEC],
  'dwa leczenia': [START, KONIEC, punkt('fikcyjny-3', '2026-09-10', { type: 'start' })] };

/** Karta w każdym miejscu i stanie leczenia oraz okna „+ Kontynuacja” i „Popraw”: { opis: tekst rysunku }. */
export async function rysunki() {
  const wynik = {};
  for (const [stan, lista0] of Object.entries(LISTY)) {
    for (const gdzie of ['wizyta', 'nowa', 'zajeta', 'bez', 'okno', null]) {
      const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista0);
      if (gdzie === 'wizyta') await dopisz(U, w.pid, {}, { ...w.wizyta, pomiar: true }, lista0);
      if (gdzie === 'nowa') await dopisz(U, w.pid, { dateISO: '2026-10-05', weightSource: 'pacjent', heightSource: 'pacjent' }, w.wizyta, lista0);
      const k = await karta(U, w.pid, gdzie, w.wizyta, { lista0, pomiar: { weight: 74.6, height: 163 } }), opis = `${stan}, ${gdzie}`;
      wynik[opis] = rysunek(k.sekcja());
      const dodaj = k.przycisk('+\u00a0Kontynuacja');
      if (!dodaj || dodaj.getAttribute('aria-disabled') === 'true') continue;
      dodaj.click();
      if (k.dialog()) { wynik[`${opis}: + Kontynuacja`] = rysunek(k.dialog()); k.wDialogu('Anuluj').click(); }
      const daty = k.sekcja().querySelectorAll('.vdo-item').map((x) => x.getAttribute('data-date'));
      const popraw = daty.map((d) => k.przycisk('Popraw', d)).find(Boolean);
      if (!popraw) continue;
      popraw.click();
      if (k.dialog()) wynik[`${opis}: Popraw`] = rysunek(k.dialog());
    }
  }
  return wynik;
}
