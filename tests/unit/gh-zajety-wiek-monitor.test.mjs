import { describe, expect, it } from 'vitest';
import { rodzaje, utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// ZM 5–7 (zmiana kliniczna, decyzje właściciela 2026-12-11, makieta etapu 4c WK3, WK5 i WK6 w. 3; docs/clinical/
// ALGORITHMS.md P-GH-JEDEN-WIEK). DocPro do etapu 5 odmawia punktu leczenia GH w wieku (lata i miesiące), w którym
// pacjent ma już punkt — jak Karta pacjenta (VildaGhPunktZWiersza.zajetyMiesiac): przyciski Włączenie / Kontynuacja /
// Zakończenie leczenia, punkt wsteczny i „Edytuj” ze zmianą wieku na wiek innego punktu. Odmowa oknem „Informacja”
// z tekstem ogólnym Karty, bez zapisu. Edycja bez zmiany wieku nie jest sprawdzana (dawne pary z jednego wieku nie
// blokują poprawki wartości). PRAWDZIWY gh_therapy_monitor.js w atrapie. Dane wyłącznie FIKCYJNE.

const P = (id, type, lata, mies, height, nadpisania = {}) => ({
  id, type, ageYears: lata, ageMonths: mies, weight: 18 + 3 * (lata - 7), height, boneAge: null, dose: 0.03,
  doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null,
  doseAbs: 0.03 * (18 + 3 * (lata - 7)), ...nadpisania,
});
const W7 = P('zw-w7', 'start', 7, 0, 110);
const K8 = P('zw-k8', 'continue', 8, 0, 117);
const K10 = P('zw-k10', 'continue', 10, 3, 132);
const LISTA = [W7, K8, K10];
const karta = (lata, mies) => ({ age: String(lata), ageMonths: String(mies), weight: String(18 + 3 * (lata - 7)), height: '132' });
const wsteczny = (typ, lata, mies) => ({
  ghRetroType: typ, ghRetroProg: 'SNP', ghRetroDrug: 'Omnitrope 10 mg', ghRetroAge: String(lata), ghRetroAgeMonths: String(mies),
  ghRetroWeight: String(18 + 3 * (lata - 7)), ghRetroHeight: '120', ghRetroDose: '0.7',
});
const TEKST = (wiek) => `W wieku ${wiek} pacjent ma już punkt leczenia GH.`;
const zapisy = (a, od) => rodzaje(a.stan().dziennik.slice(od)).filter((r) => r === 'M' || r === 'BC');

function odmowa(a, od, tekst) {
  expect(a.stan().komunikat).toBe(tekst);
  expect(zapisy(a, od)).toEqual([]);
  expect(a.stan().okno).toEqual(LISTA);
}

describe('ZM 5–7: DocPro — jeden punkt leczenia na wiek w latach i miesiącach', () => {
  it.each(['start', 'continue', 'end'])('przycisk karty „%s” w wieku 10 l. 3 mies. (Kontynuacja) — odmowa z wiekiem, bez zapisu', (typ) => {
    const a = utworzAtrapeMonitoraGh({ punkty: LISTA });
    const od = a.stan().dziennik.length;
    a.dodajZKarty(typ, karta(10, 3));
    odmowa(a, od, TEKST('10 l. 3 mies.'));
  });

  it('Kontynuacja z karty w innym wieku (10 l. 4 mies.) — zapis jak dotąd', () => {
    const a = utworzAtrapeMonitoraGh({ punkty: LISTA });
    a.dodajZKarty('continue', karta(10, 4));
    expect(a.stan().komunikat).toBeNull();
    expect(a.stan().okno.at(-1)).toMatchObject({ type: 'continue', ageYears: 10, ageMonths: 4 });
  });

  it.each([['continue', 8, 0, '8 l. 0 mies.'], ['start', 7, 0, '7 l. 0 mies.'], ['end', 10, 3, '10 l. 3 mies.'], ['continue', 7, 12, '8 l. 0 mies.']])(
    'punkt wsteczny „%s” %i;%i — odmowa „%s” przed regułą kursów, bez zapisu',
    (typ, lata, mies, wiek) => {
      const a = utworzAtrapeMonitoraGh({ punkty: LISTA });
      const od = a.stan().dziennik.length;
      a.dodajWsteczny(wsteczny(typ, lata, mies));
      odmowa(a, od, TEKST(wiek));
      // Formularz wsteczny zostaje otwarty: lekarz poprawia wiek.
      expect(a.stan().wstecznyWidoczny).toBe(true);
    },
  );

  it('punkt wsteczny w wolnym wieku (9 l. 0 mies.) — zapis jak dotąd', () => {
    const a = utworzAtrapeMonitoraGh({ punkty: LISTA });
    a.dodajWsteczny(wsteczny('continue', 9, 0));
    expect(a.stan().komunikat).toBeNull();
    expect(a.stan().okno.map((p) => [p.ageYears, p.ageMonths])).toContainEqual([9, 0]);
  });

  it('„Edytuj” ze zmianą wieku na wiek innego punktu — odmowa, formularz edycji otwarty; bez zmiany wieku i na wolny wiek — zapis', () => {
    const a = utworzAtrapeMonitoraGh({ punkty: LISTA });
    const od = a.stan().dziennik.length;
    a.edytuj('zw-k10', { ghEditAge: '8', ghEditAgeMonths: '0' }, 'continue');
    odmowa(a, od, TEKST('8 l. 0 mies.'));
    expect(a.stan().edycjaWidoczna).toBe(true);

    const b = utworzAtrapeMonitoraGh({ punkty: LISTA });
    b.edytuj('zw-k10', { ghEditHeight: '133' }, 'continue');
    expect(b.stan().komunikat).toBeNull();
    expect(b.stan().okno.find((p) => p.id === 'zw-k10')).toMatchObject({ ageYears: 10, ageMonths: 3, height: 133 });

    const c = utworzAtrapeMonitoraGh({ punkty: LISTA });
    c.edytuj('zw-k10', { ghEditAge: '10', ghEditAgeMonths: '6' }, 'continue');
    expect(c.stan().komunikat).toBeNull();
    expect(c.stan().okno.find((p) => p.id === 'zw-k10')).toMatchObject({ ageYears: 10, ageMonths: 6 });
  });

  it('dawna para z jednego wieku: „Edytuj” jednego z punktów bez zmiany wieku — zapis (para nie blokuje poprawki wartości)', () => {
    const K7 = P('zw-k7', 'continue', 7, 0, 110);
    const a = utworzAtrapeMonitoraGh({ punkty: [W7, K7, K8] });
    a.edytuj('zw-k7', { ghEditHeight: '110.4' }, 'continue');
    expect(a.stan().komunikat).toBeNull();
    expect(a.stan().okno.find((p) => p.id === 'zw-k7').height).toBe(110.4);
  });

  it('wiek punktu jak w Karcie: round(lata × 12 + miesiące) — dawny format 9,5 l. zajmuje 9 l. 6 mies.', () => {
    const DAWNY = { id: 77, type: 'continue', ageYears: 9.5, weight: 30, height: 135, dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP' };
    const a = utworzAtrapeMonitoraGh({ punkty: [W7, DAWNY] });
    a.dodajWsteczny(wsteczny('continue', 9, 6));
    expect(a.stan().komunikat).toBe(TEKST('9 l. 6 mies.'));
    expect(a.stan().okno).toEqual([W7, DAWNY]);
  });

  it('tekst odmowy DocPro = tekst ogólny Karty (VildaGhPunktZWiersza.TEKSTY.zajetyMiesiac) dla każdego wieku 0;1 … 20;11', () => {
    const w = { document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener() {} }, addEventListener() {} };
    for (const plik of ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
      'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, w);
    const Z = w.VildaGhPunktZWiersza;
    const a = utworzAtrapeMonitoraGh({ punkty: [] });
    let sprawdzone = 0;
    for (let m = 1; m <= 251; m += 1) {
      a.zamknijKomunikat();
      a.ustawModul([P('zw-x', 'continue', Math.floor(m / 12), m % 12, 120)]);
      a.zdarzenieOkna('storage', { key: 'GH_THERAPY_POINTS' });
      a.dodajWsteczny(wsteczny('continue', Math.floor(m / 12), m % 12));
      expect(a.stan().komunikat, `wiek ${m} mies.`).toBe(Z.TEKSTY.zajetyMiesiac(m));
      sprawdzone += 1;
    }
    expect(sprawdzone).toBe(251);
  });
});
