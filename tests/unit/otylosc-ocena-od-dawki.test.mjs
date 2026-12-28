import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OCENA-OD-DAWKI (Z32, przyjęte przez właściciela 2026-12-23). ChPL liczy 12 tygodni od dawki podtrzymującej, a aplikacja
// zakładała dojście do niej wg schematu (Saxenda 4 tyg., Wegovy 12–17 l. 16 tyg.). U pacjenta, który zwiększał dawkę wolniej,
// „odstawić” padało za wcześnie. Okno liczy się teraz z pola „Dawka” wpisów: oknoOceny() w obesity_response_criteria.js.
//
// Testy wołają PRODUKCYJNE funkcje modułu tak, jak robi to Karta: punktOceny → evaluate. „Przed” to moduł z gałęzi audyt
// (9aa16e7bb), zapisany w tests/fixtures/otylosc-kryteria-przed-z32.js.txt. Dane wyłącznie FIKCYJNE.
// Zielony wynik nie jest dowodem poprawności medycznej; tabelę przypadków akceptuje właściciel.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const N = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
const D = (() => {
  const okno = {};
  new Function('window', 'globalThis', fs.readFileSync(path.join(korzen, 'tests/fixtures/otylosc-kryteria-przed-z32.js.txt'), 'utf8'))(okno, okno);
  return okno.ObesityResponseCriteria;
})();
const LEKI = loadBrowserScript('vilda_otylosc_leki_dane.js', {}).VildaOtyloscLekiDane.leki;

const DZIEN = 864e5, T = 7;
const plus = (iso, dni) => new Date(Date.parse(`${iso}T12:00:00Z`) + dni * DZIEN).toISOString().slice(0, 10);
const POCZATEK = '2026-01-05';

/** Wpisy cyklu: [dzień leczenia, dawka, zmiana masy %, { h, typ, bezDaty, sds }]. Bez `h` wzrost stały, więc BMI % = masa %. */
function cykl(lat, wpisy, start = POCZATEK) {
  return wpisy.map(([dzien, dose, zmiana = 0, o = {}], i) => {
    const mies = Math.floor(dzien / 30.4375);
    return {
      id: `p${i}`, type: o.typ || (i ? 'continue' : 'start'), dateISO: o.bezDaty ? '' : plus(start, dzien),
      ageYears: lat + Math.floor(mies / 12), ageMonths: mies % 12,
      weight: 100 * (1 + zmiana / 100), height: 'h' in o ? o.h : 165, dose, sds: o.sds ?? null,
    };
  });
}
const bmi = (p) => (p.height > 0 ? p.weight / (p.height / 100) ** 2 : null);
const zmiana = (a, b) => (a != null && b != null ? ((b - a) / a) * 100 : null);

/** Ocena jak w Karcie: punkt wskazuje punktOceny, a status evaluate. `nowy` — z oknem z wpisów. */
function ocen(K, lek, lat, wpisy, nowy) {
  const kryterium = K.getCriterion(lek, '', lat), r = K.punktOceny(kryterium, wpisy), s = wpisy[0], P = r.punkt;
  if (!P) return { status: r.tryb, r, okno: r.okno };
  const e = K.evaluate(kryterium, {
    weeks: r.tygodnie, massPct: P === s ? null : zmiana(s.weight, P.weight), bmiPct: P === s ? null : zmiana(bmi(s), bmi(P)),
    bmiSdsDelta: P.sds, ...(nowy ? { okno: r.okno, pelneTygodnie: K.oknoOdWlaczenia(kryterium, s, P)?.pelneTygodnie } : {}),
  });
  return { status: e.status, e, r, okno: r.okno };
}
const przed = (lek, lat, wpisy) => ocen(D, lek, lat, wpisy, false);
const po = (lek, lat, wpisy) => ocen(N, lek, lat, wpisy, true);

const ODSTAWIC = 'fail-stop', KONTYNUOWAC = 'pass', ZA_WCZESNIE = 'before-window', BRAK = 'insufficient-data', NIZSZA = 'lower-dose';

const ZERA = ['odstawiono', 'Odstawiono', 'ODSTAWIONO.', ' odstawiony ', 'odstawiona', 'odstawione', '0 tabl.', '0 tabl', '0 TABL.', '0tabl.', '0,0 tabl.', '0 tab.', '0 tabletek',
  '0 tabl./dobę', '0 tabl. / dobę', '0 tabl. dziennie', '0 tabl. 1x/dobę', '0 tabl./d'];
const NIE_ZERA = ['0 mg (przerwa)', '0 tabl. (przerwa)', 'nie odstawiono', 'odstawiono 4 tabl., teraz 2', 'odstawiono?', 'odstawiono 22.06', 'odstawić', 'do odstawienia', 'przerwa', '4 tabl.', '10 tabl.',
  '0,5 tabl.', '4 tabl. → 0 tabl.', '0 tablica', '-0 tabl.'];
describe('czytnik dawki: cały tekst to jedna liczba z „1 x”, „mg” i częstością', () => {
  const grupa = { saxenda: N.getCriterion('Saxenda', '', 40).group, wegovy: N.getCriterion('Wegovy', '', 14).group };
  it.each([
    ['saxenda', 'podtrzymujaca', ['3,0 mg / dobę', '3', '3.0', 3, '3,0 mg', '3 mg', '1 x 3,0 mg', '1×3,0 mg', '3,0 mg raz na dobę', '3,0mg/d', '3,0 mg/d.',
      '3,0 mg 1x/dobę', '3,0 mg 1 x dziennie', '3,0 mg raz dziennie', '3,0 mg dziennie', '3,0 mg/24h', '3,0 mg co dzień', '  3,0 mg / dobe ', '3,0\u00a0mg']],
    // Zwykłe skróty po „mg” (poprawka po kontroli Z32, 2026-12-24).
    ['saxenda', 'podtrzymujaca', ['3,0 mg 1x dz.', '3,0 mg/dz.', '3,0 mg dz.', '3,0 mg dz', '3,0 mg.', '3,0 mg 1x dziennie.', '3,0 mg s.c.', '3,0 mg s.c. 1x/d', '1 x 3,0 mg dz.']],
    ['saxenda', 'inna', ['0,6 mg / dobę', '1,8 mg', '2.4', 2.4, '0 mg', '0', '0,3 mg']],
    // Przerwa zapisana inaczej niż „0 mg” (P-OTYLOSC-PRZERWA, decyzja właściciela 2026-12-28); liczba 0 — w teście niżej.
    ['saxenda', 'inna', ZERA],
    ['wegovy', 'inna', ZERA],
    ['saxenda', 'nieczytelna', NIE_ZERA],
    ['wegovy', 'nieczytelna', NIE_ZERA],
    ['saxenda', 'nieczytelna', ['bez zmian', 'jw.', '3,0 mg (6 mg/ml)', '3,0 mg (dawka docelowa)', 'docelowo 3,0 mg', '1,8 → 3,0 mg', '0,6–3,0 mg / dobę', 'za 4 tyg. 3,0 mg',
      '1,8 (3,0 mg nie toleruje)', 'zwiększać do 3,0 mg', '3,0 mg nietolerowane, 2,4', 'odstawiono 3,0 mg', '2 x 1,5 mg', '3000 µg', '3,0 ml', '3,0 mg co drugi dzień', '3,0 mg co 2 dni', '-3,0 mg', '—']],
    // Zgubiony przecinek to pomyłka w zapisie, a nie dawka zmniejszona.
    ['saxenda', 'nieczytelna', ['30 mg', '18 mg', '3,6 mg']],
    ['wegovy', 'podtrzymujaca', ['2,4 mg / tydz.', '7,2 mg / tydz.', '2.4', '2,40 mg', '2,4 mg / tydzień', '2,4 mg co tydzień', '2,4 mg raz w tygodniu', '2,4 mg 1x/tydz.', '2,4 mg co 7 dni', '2,4 mg/tyg.', '2.4 MG', '2,4 mg tygodniowo']],
    ['wegovy', 'podtrzymujaca', ['2,4 mg tydz.', '2,4 mg tyg.', '2,4mg tydz', '2,4 mg tygodniowo.', '2,4 mg s.c.', '2,4 mg s.c. 1x/tydz.', '2,4 mg sc / tydz.', '7,2 mg tydz.']],
    ['wegovy', 'inna', ['0,25 mg', '1,7 mg / tydz.', '1', '1,7 mg tydz.', '1,7 mg s.c.']],
    ['wegovy', 'nieczytelna', ['1,7 mg → 2,4 mg', 'docelowo 2,4 mg', '2400 µg', '24 mg', '17', '2,4 mg co 10 dni', '2,4 mg co 2 tyg.', '1x/tydz.']],
    // Bez „mg” te skróty to czas, a nie dawka: „3 tyg.” odczytane jako 3,0 mg dałoby fałszywe „odstawić”.
    ['saxenda', 'nieczytelna', ['3 tyg.', '3 tydz.', '3 dz.', '3 dni', '3 x dz.', '3 s.c.', '3.', '3,0 mg 2x dz.', '3 mg tyg. 4', '3,0 mg dz. 2', '3,0 mg rano', '3,0 mg s.c. rano', '3 x 1,0 mg']],
    ['wegovy', 'nieczytelna', ['2,4 mg co 2 tyg.', '2,4 mg 2 tyg.', '3 x 2,4 mg', '1,7 mg (maks. tolerowana)', '2,4 mg tydz. 1x/dobę']],
    ['saxenda', 'pusta', ['', '   ', null, undefined]],
  ])('%s: „%s”', (lek, rodzaj, teksty) => {
    for (const t of teksty) expect(N.czytajDawke(grupa[lek], t).rodzaj, JSON.stringify(t)).toBe(rodzaj);
  });

  it('przerwa zapisana jako „odstawiono” albo „0 tabl.” to zero, z tekstem z wpisu; bez grupy (Mysimba) tak samo', () => {
    for (const g of [grupa.saxenda, grupa.wegovy, null]) {
      for (const t of ZERA) expect(N.czytajDawke(g, t), t).toEqual({ rodzaj: 'inna', mg: 0, tekst: t.trim() });
      for (const t of NIE_ZERA) expect(N.czytajDawke(g, t), t).toEqual({ rodzaj: 'nieczytelna', mg: null, tekst: t });
    }
  });

  it('liczba i tekst dawki do zdań', () => {
    expect(N.czytajDawke(grupa.wegovy, ' 1,7 mg / tydz. ')).toEqual({ rodzaj: 'inna', mg: 1.7, tekst: '1,7 mg / tydz.' });
    expect(N.czytajDawke(grupa.wegovy, 'bez zmian')).toEqual({ rodzaj: 'nieczytelna', mg: null, tekst: 'bez zmian' });
    expect(N.czytajDawke(grupa.wegovy, '1,7 mg tyg.')).toEqual({ rodzaj: 'inna', mg: 1.7, tekst: '1,7 mg tyg.' });
  });
});

describe('dawki podtrzymujące w danych grup', () => {
  it('są takie same jak w tabeli leków, a każda dawka z tabeli jest czytelna', () => {
    let grup = 0;
    for (const lek of N.CRITERIA) for (const g of lek.groups) {
      if (g.windowAnchor !== 'dawka-podtrzymujaca') {
        expect(g.dawkiPodtrzymujaceMg, `${g.id}: bez okna od dawki podtrzymującej lista dawek jest niepotrzebna`).toBeUndefined();
        continue;
      }
      grup += 1;
      const wiersze = LEKI.find((l) => l.klucz === lek.drugKey).dawki;
      const od = wiersze.findIndex((w) => w.uwaga === 'dawka podtrzymująca');
      expect(od, g.id).toBeGreaterThan(0);
      const odczyt = wiersze.map((w) => N.czytajDawke(g, w.dawka));
      expect(odczyt.map((x) => x.rodzaj), g.id).toEqual(wiersze.map((_w, i) => (i < od ? 'inna' : 'podtrzymujaca')));
      expect(odczyt.slice(od).map((x) => x.mg), g.id).toEqual(g.dawkiPodtrzymujaceMg);
    }
    expect(grup).toBe(4);
  });

  it('dzieci i młodzież: zdanie o maksymalnej dawce tolerowanej z progiem grupy; dorośli na Saxendzie: zdanie o złej tolerancji', () => {
    for (const [lek, lat, prog] of [['Wegovy', 14, '5%'], ['Saxenda', 8, '4%'], ['Saxenda', 14, '4%']]) {
      const g = N.getCriterion(lek, '', lat).group;
      expect(g.maksDawkaTolerowana, g.id).toBe(true);
      expect(g.zdanieNizszaDawka, g.id).toContain(`o co najmniej ${prog}`);
      expect(g.zdanieNizszaDawka, g.id).toContain('ChPL każe przerwać leczenie i poddać je ocenie');
      expect(g.zdanieNizszaDawka.includes('Z-score BMI'), g.id).toBe(lek === 'Saxenda');
      expect(g.zdanieBezDawki, g.id).toContain('decyduje lekarz');
    }
    const dorosly = N.getCriterion('Saxenda', '', 40).group;
    expect(dorosly.maksDawkaTolerowana).toBe(false);
    expect(dorosly.zdanieNizszaDawka).toBeUndefined();
    expect(dorosly.zdanieBezDawki).toContain('źle tolerowany przez kolejne 2 tygodnie');
  });

  // Do 2026-12-24 zasada mówiła, że Z-score BMI jest „bez progu bezwzględnego”, a ChPL 4.1 podaje próg 4% także dla niego.
  it('Saxenda 6–17 l.: zasada w Karcie mówi to samo co ChPL 4.1 — 4% BMI lub Z-score BMI', () => {
    for (const lat of [8, 14]) {
      const g = N.getCriterion('Saxenda', '', lat).group;
      expect(g.rule).toBe('redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić');
      expect(g.zdanie).toContain('zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę');
    }
  });

  it('dawka większa niż 2,4 mg: zdanie z ChPL Wegovy 4.2 ma tylko grupa 12–17 lat', () => {
    const maja = N.CRITERIA.flatMap((l) => l.groups).filter((g) => g.zdanieWiekszaDawka);
    expect(maja.map((g) => [g.id, g.zdanieWiekszaDawka])).toEqual([['wegovy-12-17', 'ChPL nie zaleca u młodzieży dawek większych niż 2,4 mg na tydzień.']]);
  });
});

// Tabela przypadków z projektu Z32 i z jego recenzji. Kolumny: opis, lek, wiek, wpisy, status przed, status po, powód, „oceń od”.
const Z32 = [[0, '0,25 mg'], [18 * T, '1,7 mg', -1.5], [24 * T, '2,4 mg', -2.4]];
const X = [[0, '0,6 mg / dobę'], [4 * T, '3,0 mg / dobę', -1]];
const PRZYPADKI = [
  ['1 (Z32): Wegovy 14 l., 2,4 mg od 24. tyg., ocena w 28. tyg.', 'Wegovy', 14, [...Z32, [28 * T, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-09-14'],
  ['2: ten sam pacjent, 83 dni na 2,4 mg', 'Wegovy', 14, [...Z32, [251, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-09-14'],
  ['3: ten sam pacjent, 84 dni na 2,4 mg', 'Wegovy', 14, [...Z32, [252, '2,4 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-09-14'],
  ['4 (Z32): Saxenda 40 l., do 16. tyg. najwyżej 2,4 mg', 'Saxenda', 40, [[0, '0,6 mg / dobę'], [4 * T, '1,2 mg / dobę', -1], [10 * T, '1,8 mg / dobę', -2], [16 * T, '2,4 mg / dobę', -4]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['5: Saxenda 40 l. wg schematu, 84 dni na 3,0 mg', 'Saxenda', 40, [...X, [112, '3,0 mg / dobę', -4]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ['6: jak 5, dzień wcześniej', 'Saxenda', 40, [...X, [111, '3,0 mg / dobę', -4]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-04-27'],
  ['7: Wegovy 14 l. wg schematu, 28. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [28 * T, '2,4 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-07-20'],
  ['8: próg osiągnięty przed 12 tyg. pełnej dawki', 'Saxenda', 40, [[0, '0,6 mg'], [12 * T, '3,0 mg', -4], [16 * T, '3,0 mg', -6]], KONTYNUOWAC, KONTYNUOWAC, 'niepelne-tygodnie', '2026-06-22'],
  ['9: 3,0 mg już przy Włączeniu, 12. tyg.', 'Saxenda', 40, [[0, '3,0 mg'], [12 * T, '3,0 mg', -3]], ZA_WCZESNIE, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-04-27'],
  ['9b: jak 9, 16. tyg.', 'Saxenda', 40, [[0, '3,0 mg'], [12 * T, '3,0 mg', -3], [16 * T, '3,0 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ['10: Saxenda 40 l., puste dawki', 'Saxenda', 40, [[0, ''], [8 * T, '', -2], [16 * T, '', -4]], ODSTAWIC, BRAK, 'bez-dawek', null],
  ['10b: puste dawki, prośba już przy pierwszej kontroli', 'Saxenda', 40, [[0, ''], [4 * T, '', -1]], ZA_WCZESNIE, BRAK, 'bez-dawek', null],
  ['10c: dawka tylko przy Włączeniu, 40. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [20 * T, '', -2], [40 * T, '', -3]], ODSTAWIC, BRAK, 'bez-dawek', null],
  ['11: Wegovy 14 l., 1,7 mg na stałe od 12. tyg., 40. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-nieosiagnieta', null],
  ['12: Wegovy 14 l., 2,4 mg od 16. tyg., 1,7 mg od 20. tyg., 30. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [20 * T, '1,7 mg', -2], [30 * T, '1,7 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['12b: jak 12, 60. tyg. — 40 tyg. na 1,7 mg', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [20 * T, '1,7 mg', -2], [60 * T, '1,7 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', null],
  ['13: jak 12, powrót do 2,4 mg w 24. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [20 * T, '1,7 mg', -2], [24 * T, '2,4 mg', -2], [30 * T, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-09-14'],
  ['14: pusta dawka w ocenianym wpisie', 'Saxenda', 40, [...X, [20 * T, '', -4]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ['14b: pusta dawka w środku okresu', 'Saxenda', 40, [...X, [10 * T, '', -2], [16 * T, '3,0 mg', -4]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ['15: nowy cykl po zmianie leku liczy się od zera', 'Wegovy', 14, [[0, '0,25 mg'], [30 * T, '1,7 mg', -1]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['16a: Saxenda 8 l., 3,0 mg od 10. tyg., BMI +2%', 'Saxenda', 8, [[0, '0,6 mg'], [10 * T, '3,0 mg', 1], [16 * T, '3,0 mg', 2]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-06-08'],
  ['16b: jak 16a, BMI −3%, bmiSDS spada', 'Saxenda', 8, [[0, '0,6 mg'], [10 * T, '3,0 mg', -2], [16 * T, '3,0 mg', -3, { sds: -0.2 }]], 'clinical-zscore', ZA_WCZESNIE, 'niepelne-tygodnie', '2026-06-08'],
  ['16c: jak 16b po 12 tyg. na 3,0 mg', 'Saxenda', 8, [[0, '0,6 mg'], [10 * T, '3,0 mg', -2], [22 * T, '3,0 mg', -3, { sds: -0.2 }]], 'clinical-zscore', 'clinical-zscore', null, '2026-06-08'],
  ['16d: Saxenda 8 l. na 2,4 mg, bmiSDS spada, 40. tyg.', 'Saxenda', 8, [[0, '0,6 mg'], [4 * T, '2,4 mg', -1], [40 * T, '2,4 mg', -3, { sds: -0.2 }]], 'clinical-zscore', NIZSZA, 'dawka-nieosiagnieta', null],
  ['17a: sama masa od rodzica przed oknem', 'Wegovy', 14, [[0, '0,25 mg'], [24 * T, '2,4 mg', -2.4], [28 * T, '2,4 mg', -3, { h: null }]], 'potrzebny-wzrost', ZA_WCZESNIE, 'niepelne-tygodnie', '2026-09-14'],
  ['17b: sama masa od rodzica w oknie', 'Wegovy', 14, [[0, '0,25 mg'], [24 * T, '2,4 mg', -2.4], [36 * T, '2,4 mg', -3, { h: null }]], 'potrzebny-wzrost', 'potrzebny-wzrost', null, '2026-09-14'],
  ['A1: 12 tyg. na 2,4 mg, na wizycie nowa dawka 1,7 mg', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [28 * T, '1,7 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-07-20'],
  ['A2: 20 tyg. na 3,0 mg, na wizycie nowa dawka 2,4 mg', 'Saxenda', 40, [...X, [24 * T, '2,4 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  // A3 i A4: do kontroli z 2026-12-24 „za wcześnie”, a to nieprawda — pełne 12 tygodni 2,4 mg minęło 20.07.2026. Od poprawki ocenia lekarz.
  ['A3: kolejna wizyta po zmniejszeniu dawki', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [30 * T, '1,7 mg', -3], [34 * T, '1,7 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-07-20'],
  ['A4: jak A3, ostatni wpis bez wzrostu — ta sama odpowiedź', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [30 * T, '1,7 mg', -3], [34 * T, '1,7 mg', -3, { h: null }]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-07-20'],
  ['P1: ocena w 28. tyg., dzień później masa od rodzica z pustą dawką', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [28 * T, '1,7 mg', -3], [28 * T + 1, '', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-07-20'],
  ['P2: dorosły, 40 tyg. na 3,0 mg, potem 2,4 mg', 'Saxenda', 40, [...X, [44 * T, '2,4 mg', -2], [48 * T, '2,4 mg', -2]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P2b: jak P2, pół roku później', 'Saxenda', 40, [...X, [44 * T, '2,4 mg', -2], [72 * T, '2,4 mg', -2]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P3: jak P2, Zakończenie na następnej wizycie', 'Saxenda', 40, [...X, [44 * T, '2,4 mg', -2], [48 * T, '', -3, { typ: 'end' }]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P4: po pełnych 12 tyg. przerwa „0 mg”', 'Saxenda', 40, [...X, [20 * T, '0 mg', -3], [24 * T, '0 mg', -2]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P5: po zmniejszeniu same puste pola przez 30 tyg. — nie prosimy o dawkę', 'Saxenda', 40, [...X, [20 * T, '2,4 mg', -3], [50 * T, '', -2]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P6: powrót do pełnej dawki — 12 tyg. od nowa', 'Saxenda', 40, [...X, [20 * T, '2,4 mg', -3], [24 * T, '3,0 mg', -2], [28 * T, '3,0 mg', -2]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-09-14'],
  ['P7: powrót na 4 tyg. i znów niżej: liczy się ostatni pełny okres', 'Saxenda', 40, [...X, [20 * T, '2,4 mg', -3], [24 * T, '3,0 mg', -2], [28 * T, '2,4 mg', -2], [30 * T, '2,4 mg', -2]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P8: 83 dni pełnej dawki to nie pełny okres', 'Saxenda', 40, [[0, '0,6 mg'], [40, '3,0 mg', -1], [123, '2,4 mg', -3], [140, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['P8b: 84 dni — tak', 'Saxenda', 40, [[0, '0,6 mg'], [40, '3,0 mg', -1], [124, '2,4 mg', -3], [140, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-05-09'],
  // P9: do trzeciej rundy poprawek (2026-12-24) „za wcześnie”, bo dawkę zmniejszono przed terminem wg schematu. To nieprawda: pełnych
  // 12 tygodni 3,0 mg minęło 30.03.2026, a na dzień oceny minął też termin ze schematu, więc ocenia lekarz — z tą datą.
  ['P9: 3,0 mg od Włączenia zmniejszone w 13. tyg., przed schematem', 'Saxenda', 40, [[0, '3,0 mg'], [13 * T, '2,4 mg', -3], [18 * T, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-03-30'],
  ['P9a: jak P9, dzień przed terminem wg schematu', 'Saxenda', 40, [[0, '3,0 mg'], [13 * T, '2,4 mg', -3], [111, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['P9c: jak P9, w dniu tego terminu', 'Saxenda', 40, [[0, '3,0 mg'], [13 * T, '2,4 mg', -3], [112, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-03-30'],
  ['P9d: 83 dni pełnej dawki przed terminem to nie pełny okres', 'Saxenda', 40, [[0, '0,6 mg'], [14, '3,0 mg', -1], [97, '2,4 mg', -3], [126, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['P9e: 84 dni — tak', 'Saxenda', 40, [[0, '0,6 mg'], [14, '3,0 mg', -1], [98, '2,4 mg', -3], [126, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-13'],
  ['P9f: nastolatek, 2,4 mg od 8. do 22. tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [8 * T, '2,4 mg', -1], [22 * T, '1,7 mg', -3], [28 * T, '1,7 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-05-25'],
  ['P9b: zmniejszone w 16. tyg. — termin wyznacza schemat', 'Saxenda', 40, [[0, '3,0 mg'], [16 * T, '2,4 mg', -3], [18 * T, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P10: Saxenda 8 l., pełny okres i zmniejszenie', 'Saxenda', 8, [[0, '0,6 mg'], [4 * T, '3,0 mg', -1], [18 * T, '2,4 mg', -3], [20 * T, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['P11: próg osiągnięty teraz — „kontynuować” jak dotąd', 'Saxenda', 40, [...X, [20 * T, '2,4 mg', -4], [24 * T, '2,4 mg', -6]], KONTYNUOWAC, KONTYNUOWAC, 'dawka-zmniejszona', '2026-04-27'],
  // Dawkę zmniejszono, a jeden zapis nie pozwala wykluczyć pełnych 12 tygodni przed tym: prośba o poprawienie, nie „za wcześnie”.
  ['N1: „bez zmian” między 3,0 mg a zmniejszeniem po 20 tyg. — już na wizycie zmniejszenia', 'Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [24 * T, '2,4 mg', -3]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null],
  ['N1b: jak N1, następna wizyta', 'Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [24 * T, '2,4 mg', -3], [28 * T, '2,4 mg', -3]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null],
  ['N1c: sama nieczytelna dawka przez 20 tyg.', 'Saxenda', 40, [[0, '0,6 mg'], [4 * T, '30 mg', -1], [24 * T, '2,4 mg', -3]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null],
  ['N2: od 3,0 mg do zmniejszenia 83 dni — na pewno nie pełny okres', 'Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [111, '2,4 mg', -3], [126, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['N2b: 84 dni — mógł być', 'Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [112, '2,4 mg', -3], [126, '2,4 mg', -3]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null],
  ['N3: pełnych 12 tyg. było i przed nieczytelną dawką — wynik zostaje', 'Saxenda', 40, [...X, [20 * T, 'jw.', -2], [24 * T, '2,4 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', '2026-04-27'],
  ['N4: dziecko od 12 tyg. na 1,7 mg — ocenia lekarz, choć wcześniejsza dawka jest nieczytelna', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [22 * T, 'jw.', -2], [30 * T, '1,7 mg', -3], [42 * T, '1,7 mg', -3]], ODSTAWIC, NIZSZA, 'dawka-zmniejszona', null],
  ['N5: wpis z 3,0 mg bez daty, z wieku od 60 do 121 dni przed zmniejszeniem', 'Saxenda', 40, [[0, '0,6 mg'], [100, '3,0 mg', -1, { bezDaty: true }], [190, '2,4 mg', -3], [200, '2,4 mg', -3]], ODSTAWIC, BRAK, 'bez-daty', null],
  ['N5b: jak N5, zmniejszenie w dniu oceny', 'Saxenda', 40, [[0, '0,6 mg'], [100, '3,0 mg', -1, { bezDaty: true }], [190, '2,4 mg', -3]], ODSTAWIC, BRAK, 'bez-daty', null],
  ['N5d: jak N5, dwa miesiące różnicy wieku to od 30 do 91 dni', 'Saxenda', 40, [[0, '0,6 mg'], [125, '3,0 mg', -1, { bezDaty: true }], [190, '2,4 mg', -3], [200, '2,4 mg', -3]], ODSTAWIC, BRAK, 'bez-daty', null],
  ['N5c: jak N5, z wieku najwyżej 60 dni', 'Saxenda', 40, [[0, '0,6 mg'], [160, '3,0 mg', -1, { bezDaty: true }], [190, '2,4 mg', -3], [200, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['N7: Włączenie bez daty, 85 dni pełnej dawki z datami — termin ze schematu mógł minąć', 'Saxenda', 40, [[0, '0,6 mg', 0, { bezDaty: true }], [28, '3,0 mg', -1], [113, '2,4 mg', -3], [141, '2,4 mg', -3]], ODSTAWIC, BRAK, 'bez-daty', null],
  ['N7b: jak N7, 83 dni pełnej dawki — na pewno nie pełny okres', 'Saxenda', 40, [[0, '0,6 mg', 0, { bezDaty: true }], [28, '3,0 mg', -1], [111, '2,4 mg', -3], [141, '2,4 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['N8: dziecko na 1,7 mg, w środku „jw.”, od pierwszego wpisu z tą dawką 84 dni', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '1,7 mg', -1], [24 * T, 'jw.', -2], [28 * T, '1,7 mg', -3]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null],
  ['N8b: jak N8, 83 dni', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T + 1, '1,7 mg', -1], [24 * T, 'jw.', -2], [28 * T, '1,7 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['N8c: jak N8, dorosły — niższej dawki ChPL u niego nie ocenia', 'Saxenda', 40, [[0, '0,6 mg'], [16 * T, '1,8 mg', -1], [20 * T, 'jw.', -2], [28 * T, '1,8 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['N9: dziecko na 1,7 mg od 16 tyg., Włączenie bez daty', 'Wegovy', 14, [[0, '0,25 mg', 0, { bezDaty: true }], [12 * T, '1,7 mg', -1], [28 * T, '1,7 mg', -3]], ZA_WCZESNIE, BRAK, 'bez-daty', null],
  ['N6: przed terminem wg schematu nie prosimy', 'Saxenda', 40, [[0, '0,6 mg'], [T, 'jw.', -1], [14 * T, '2,4 mg', -3]], ZA_WCZESNIE, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  // B: dawka wpisana dawno, a potem same puste pola.
  ['R1: nastolatek, 0,5 mg w 4. tyg., potem puste pola', 'Wegovy', 14, [[0, '0,25 mg'], [4 * T, '0,5 mg', -1], [16 * T, '', -2], [30 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R2: nastolatek na Saxendzie, 1,2 mg w 1. tyg.', 'Saxenda', 14, [[0, '0,6 mg'], [T, '1,2 mg', -1], [20 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R3: dorosły, te same wpisy', 'Saxenda', 40, [[0, '0,6 mg'], [T, '1,2 mg', -1], [20 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R4: dorosły, 2,4 mg w 14. tyg., puste w 16.: 12 tyg. pełnej dawki na pewno nie było', 'Saxenda', 40, [[0, '0,6 mg'], [14 * T, '2,4 mg', -2], [16 * T, '', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['R4b: jak R4, 83 dni od ostatniej dawki', 'Saxenda', 40, [[0, '0,6 mg'], [14 * T, '2,4 mg', -2], [98 + 83, '', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['R4c: jak R4, 84 dni', 'Saxenda', 40, [[0, '0,6 mg'], [14 * T, '2,4 mg', -2], [98 + 84, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R5: dziecko, 1,7 mg w dwóch wpisach co 8 tyg., potem puste — 84 dni od pierwszego', 'Wegovy', 14, [[0, '0,25 mg'], [20 * T, '1,7 mg', -2], [28 * T, '1,7 mg', -3], [32 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R5b: dorosły w tej sytuacji: od ostatniej dawki dopiero 4 tyg.', 'Saxenda', 40, [[0, '0,6 mg'], [20 * T, '1,8 mg', -2], [28 * T, '1,8 mg', -3], [32 * T, '', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['R6: dziecko, 1,7 mg potwierdzone po 28 tyg., potem puste — nadal ocenia lekarz', 'Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3], [44 * T, '', -3]], ODSTAWIC, NIZSZA, 'dawka-nieosiagnieta', null],
  ['R7: przed terminem wg schematu nie prosimy', 'Wegovy', 14, [[0, '0,25 mg'], [4 * T, '0,5 mg', -1], [27 * T, '', -2]], ZA_WCZESNIE, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['R8: dziecko, zmniejszenie z niepełnego okresu, potem puste', 'Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [20 * T, '1,7 mg', -2], [40 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['R9: Zakończenie z pustą dawką nie prosi o dawkę', 'Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [60 * T, '', -2, { typ: 'end' }]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ['R10: „0 mg”, potem puste pola', 'Saxenda', 40, [[0, '0,6 mg'], [4 * T, '3,0 mg', -1], [8 * T, '0 mg', -2], [24 * T, '', -3]], ODSTAWIC, BRAK, 'dawka-nieaktualna', null],
  ['A5: dawka zmniejszona na wizycie przed upływem 12 tyg.', 'Wegovy', 14, [[0, '0,25 mg'], [20 * T, '2,4 mg', -2], [28 * T, '1,7 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'dawka-zmniejszona', null],
  ['A7: dwa wpisy z jednego dnia, w drugim znów 3,0 mg', 'Saxenda', 40, [...X, [10 * T, '1,8 mg', -2], [10 * T, '3,0 mg', -2], [16 * T, '3,0 mg', -4]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ['A6: tego samego dnia zmniejszenie dawki i Zakończenie', 'Saxenda', 40, [...X, [24 * T, '2,4 mg', -3], [24 * T, '', -3, { typ: 'end' }]], ODSTAWIC, ODSTAWIC, null, '2026-04-27'],
  ...['', '0 mg', '0', 'odstawiono', '3,0 mg'].map((d) => [`B: Zakończenie po 20 tyg. na 3,0 mg, dawka „${d}”`, 'Saxenda', 40, [...X, [24 * T, d, -3, { typ: 'end' }]], ODSTAWIC, ODSTAWIC, null, '2026-04-27']),
  ...['', '0 mg', 'odstawiono'].map((d) => [`B5: Zakończenie po 13 tyg. na 3,0 mg, dawka „${d}”`, 'Saxenda', 40, [[0, '0,6 mg'], [4 * T, '1,8 mg', -1], [10 * T, '3,0 mg', -2], [16 * T, d, -3, { typ: 'end' }]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-06-08']),
  ['B6: Zakończenie, puste dawki', 'Saxenda', 40, [[0, ''], [40 * T, '', -3, { typ: 'end' }]], ODSTAWIC, BRAK, 'bez-dawek', null],
  ['B7: Zakończenie dziecka na 1,7 mg', 'Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [60 * T, '1,7 mg', -2, { typ: 'end' }]], ODSTAWIC, NIZSZA, 'dawka-nieosiagnieta', null],
  ['B8: Zakończenie dorosłego na 1,8 mg, „odstawiono”', 'Saxenda', 40, [[0, '0,6 mg'], [10 * T, '1,8 mg', -1], [30 * T, 'odstawiono', -2, { typ: 'end' }]], ODSTAWIC, ZA_WCZESNIE, 'dawka-nieosiagnieta', null],
  ...['bez zmian', 'jw.', '3,0 mg (6 mg/ml)', '3,0 mg nietolerowane, 2,4'].map((d) => [`C: 3,0 mg od 4. tyg., w ocenianym wpisie „${d}”`, 'Saxenda', 40, [...X, [20 * T, d, -4]], ODSTAWIC, ODSTAWIC, null, '2026-04-27']),
  ...['bez zmian', '1,8 → 3,0 mg', '0,6–3,0 mg / dobę', 'za 4 tyg. 3,0 mg', '1,8 (3,0 mg nie toleruje)', '3,0 mg nietolerowane, 2,4', 'docelowo 3,0 mg', '30 mg'].map((d) => [`C′: „${d}” od 4. do 16. tyg.`, 'Saxenda', 40, [[0, '0,6 mg'], [4 * T, d, -1], [16 * T, d, -4]], ODSTAWIC, BRAK, 'dawka-nieczytelna', null]),
  ['C2: nieczytelna dawka w środku okresu', 'Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [18 * T, '3,0 mg', -4]], ODSTAWIC, BRAK, 'dawka-nieczytelna', '2026-08-03'],
  ['C3: nieczytelna dawka, ale 12 tyg. minęło i bez niej', 'Saxenda', 40, [...X, [6 * T, 'bez zmian', -2], [8 * T, '3,0 mg', -2], [20 * T, '3,0 mg', -4]], ODSTAWIC, ODSTAWIC, null, '2026-05-25'],
  ['C4: nieczytelna dawka w czasie zwiększania wg schematu nie zmienia daty', 'Saxenda', 40, [[0, '0,6 mg'], [2 * T, 'wg schematu', -1], [4 * T, '3,0 mg', -1], [10 * T, '3,0 mg', -2]], ZA_WCZESNIE, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-04-27'],
  ['D: 7,2 mg u nastolatka', 'Wegovy', 14, [[0, '0,25 mg'], [20 * T, '7,2 mg', -2], [28 * T, '7,2 mg', -3]], ODSTAWIC, ZA_WCZESNIE, 'niepelne-tygodnie', '2026-08-17'],
  ['H1: Wegovy 2,4 mg od Włączenia, 30. tyg.', 'Wegovy', 14, [[0, '2,4 mg'], [30 * T, '2,4 mg', -3]], ODSTAWIC, ODSTAWIC, null, '2026-07-20'],
  ['I1: wpis z 3,0 mg bez daty', 'Saxenda', 40, [[0, '0,6 mg'], [9 * T, '3,0 mg', -1, { bezDaty: true }], [26 * T, '3,0 mg', -4]], ODSTAWIC, BRAK, 'bez-daty', null],
  ['I2: wpis z 3,0 mg bez daty w tym samym miesiącu życia co oceniany', 'Saxenda', 40, [[0, '0,6 mg'], [24 * T, '3,0 mg', -1, { bezDaty: true }], [25 * T, '3,0 mg', -4]], ODSTAWIC, BRAK, 'bez-daty', null],
  // Bez daty 112 dni to 3 pełne miesiące życia, czyli przed Z32 13 tygodni leczenia.
  ['I3: oceniany wpis bez daty', 'Saxenda', 40, [...X, [16 * T, '3,0 mg', -4, { bezDaty: true }]], ZA_WCZESNIE, BRAK, 'bez-daty', '2026-04-27'],
  ['samo Włączenie', 'Saxenda', 40, [[0, '0,6 mg']], BRAK, BRAK, 'samo-wlaczenie', null],
];
describe('tabela przypadków Z32 (prawdziwe punktOceny i evaluate)', () => {
  it.each(PRZYPADKI)('%s', (_opis, lek, lat, wpisy, dawniej, teraz, powod, oceniacOd) => {
    const lista = cykl(lat, wpisy), wynik = po(lek, lat, lista);
    expect(przed(lek, lat, lista).status, 'przed Z32').toBe(dawniej);
    expect(wynik.status, 'po Z32').toBe(teraz);
    expect(wynik.okno.powod).toBe(powod);
    expect(wynik.okno.oknoOdISO).toBe(oceniacOd);
  });

  it('grupy bez okna od dawki: Mysimba (poza 109–111. dniem, niżej), Wegovy i Mounjaro u dorosłych — bez okna z wpisów i bez zmian', () => {
    for (const [lek, dni, zm] of [['Mysimba', 112, -4], ['Mysimba', 108, -4], ['Mysimba', 105, -4], ['Mysimba', 109, -6], ['Mysimba', 112, -6], ['Wegovy', 196, -3], ['Mounjaro', 196, -3]]) {
      const lista = cykl(40, [[0, 'x'], [dni, 'y', zm]]), a = przed(lek, 40, lista), b = po(lek, 40, lista);
      expect(b.status, `${lek} ${dni}`).toBe(a.status);
      expect(b.okno, lek).toBeNull();
      expect(N.oknoOceny(N.getCriterion(lek, '', 40), lista), lek).toBeNull();
    }
    expect(po('Mysimba', 40, cykl(40, [[0, 'x'], [112, 'y', -4]])).status).toBe(ODSTAWIC);
  });
});

// Decyzja właściciela 2026-12-24: „odstawić” dopiero po pełnych 16 tygodniach. Dotąd tygodnie były zaokrąglane, więc już 109. dnia.
describe('Mysimba: pełne 112 dni od Włączenia', () => {
  it.each(['2026-01-05', '2026-03-02', '2026-07-06', '2026-12-28'])('Włączenie %s: 109., 110. i 111. dzień to jeszcze „przed oknem”, 112. — ocena', (start) => {
    for (const dni of [105, 108, 109, 110, 111]) {
      const lista = cykl(40, [[0, '1 tabl.'], [dni, '4 tabl.', -4]], start), w = po('Mysimba', 40, lista);
      expect(w.e, `dzień ${dni}`).toMatchObject({ status: ZA_WCZESNIE, weeks: 15, weeksLeft: 1 });
      expect(przed('Mysimba', 40, lista).status, `dzień ${dni}, dotąd`).toBe(dni < 109 ? ZA_WCZESNIE : ODSTAWIC);
      expect(N.oknoOdWlaczenia(N.getCriterion('Mysimba', '', 40), lista[0], lista[1])).toEqual({ pelneTygodnie: 15, oknoOdISO: plus(start, 112) });
    }
    for (const dni of [112, 113, 140]) expect(po('Mysimba', 40, cykl(40, [[0, '1 tabl.'], [dni, '4 tabl.', -4]], start)).status, `dzień ${dni}`).toBe(ODSTAWIC);
  });

  it('próg osiągnięty: „kontynuować” w tych samych dniach co dotąd', () => {
    for (let dni = 100; dni <= 120; dni++) {
      const lista = cykl(40, [[0, '1 tabl.'], [dni, '4 tabl.', -5]]);
      expect(po('Mysimba', 40, lista).status, `dzień ${dni}`).toBe(przed('Mysimba', 40, lista).status);
    }
  });

  it('bez dat liczy się pewny czas z wieku: 4 miesiące różnicy to za mało, 5 — ocena', () => {
    const p = (type, ageMonths, weight) => ({ type, dateISO: '', ageYears: 40, ageMonths, weight, height: 170, dose: '' });
    expect(po('Mysimba', 40, [p('start', 0, 100), p('continue', 4, 96)]).e).toMatchObject({ status: ZA_WCZESNIE, weeks: 13 });
    expect(po('Mysimba', 40, [p('start', 0, 100), p('continue', 5, 96)]).status).toBe(ODSTAWIC);
    // Miesiąc ma średnio 30,4375 dnia: 6 miesięcy różnicy to na pewno 5 pełnych, czyli 152 dni — 21 tygodni, nie 22.
    expect(N.oknoOdWlaczenia(N.getCriterion('Mysimba', '', 40), p('start', 0, 100), p('continue', 6, 96))).toEqual({ pelneTygodnie: 21, oknoOdISO: null });
  });

  it('inne grupy nie mają okna od Włączenia', () => {
    const lista = cykl(40, [[0, 'x'], [109, 'y', -4]]);
    for (const [lek, lat] of [['Wegovy', 40], ['Wegovy', 14], ['Saxenda', 40], ['Saxenda', 8], ['Mounjaro', 40]]) expect(N.oknoOdWlaczenia(N.getCriterion(lek, '', lat), lista[0], lista[1]), `${lek} ${lat}`).toBeNull();
    expect(N.oknoOdWlaczenia(N.getCriterion('Mysimba', '', 40), lista[0], lista[0]), 'samo Włączenie').toBeNull();
  });
});

describe('brzeg 83/84 dni i schemat ChPL', () => {
  const okno = (lek, lat, dniDawki, dniOceny, start) => N.oknoOceny(N.getCriterion(lek, '', lat), cykl(lat, [[0, '0,25 mg'], [dniDawki, lek === 'Wegovy' ? '2,4 mg' : '3,0 mg', -1], [dniOceny, '', -3]], start));
  it.each([['Saxenda', 40, 28, 112], ['Saxenda', 14, 28, 112], ['Saxenda', 8, 28, 112], ['Wegovy', 14, 112, 196]])('%s, %i l.', (lek, lat, schemat, otwarcie) => {
    for (const start of ['2026-01-05', '2026-03-02', '2026-07-06', '2026-12-28']) { // także przez zmianę czasu i rok
      for (const dawka of [schemat - 14, schemat, schemat + 1, schemat + 3, schemat + 40]) {
        const dzien = Math.max(dawka, schemat) + 84;
        expect(okno(lek, lat, dawka, dzien - 1, start).otwarte, `${start}, dawka od ${dawka}. dnia, dzień przed`).toBe(false);
        const o = okno(lek, lat, dawka, dzien, start);
        expect(o.otwarte, `${start}, dawka od ${dawka}. dnia`).toBe(true);
        expect(o.oknoOdISO).toBe(plus(start, dzien));
        expect(o.oknoOdDnia).toBe(dzien);
        expect(o.schematOdISO).toBe(plus(start, otwarcie));
        expect(o.czekaNaSchemat).toBe(dawka < schemat);
      }
    }
  });

  it('bez dat liczy się pewny czas z wieku: 3 miesiące różnicy to za mało, 4 — już 12 tygodni', () => {
    const p = (type, ageMonths, dose, weight) => ({ type, dateISO: '', ageYears: 40, ageMonths, weight, height: 170, dose });
    const lista = (m) => [p('start', 0, '0,6 mg', 100), p('continue', 1, '3,0 mg', 99), p('continue', m, '3,0 mg', 96)];
    expect(po('Saxenda', 40, lista(4)).okno).toMatchObject({ stan: 'za-malo-danych', powod: 'bez-daty', otwarte: false, oknoOdISO: null });
    const o = po('Saxenda', 40, lista(5));
    expect(o.status).toBe(ODSTAWIC);
    expect(o.okno).toMatchObject({ otwarte: true, tygodnieNaDawce: 17, naDawceZWieku: true, zWieku: true });
    expect(przed('Saxenda', 40, lista(5)).status).toBe(ODSTAWIC);
  });
});

describe('oknoOceny: gotowe dane do zdań', () => {
  const okno = (lek, lat, wpisy, i) => {
    const lista = cykl(lat, wpisy);
    return N.oknoOceny(N.getCriterion(lek, '', lat), lista, i == null ? undefined : lista[i]);
  };
  it('dawka we wpisach od…, tygodnie na niej i tygodnie leczenia', () => {
    const o = okno('Wegovy', 14, [...Z32, [28 * T, '2,4 mg / tydz.', -3]]);
    expect(o.dawka).toMatchObject({ mg: 2.4, mgTekst: '2,4 mg', tekst: '2,4 mg', dateISO: '2026-06-22' });
    expect(o.dawka.punkt.id).toBe('p2');
    expect(o).toMatchObject({
      stan: 'za-wczesnie', tygodnieNaDawce: 4, tygodnieLeczenia: 28, oknoOdTygodnia: 36, schematOtwarty: true,
      schematOdISO: '2026-07-20', schematOdTygodnia: 28, czekaNaSchemat: false, zwiekszanieWgSchematu: false, wpisDoPoprawy: null,
    });
    expect(o.wymaganaDawka).toEqual({ mg: 2.4, mgTekst: '2,4 mg' });
    expect(o.ostatniaDawka).toMatchObject({ rodzaj: 'podtrzymujaca', tekst: '2,4 mg / tydz.', dateISO: '2026-07-20', odISO: '2026-06-22' });
  });

  it('dawka z wpisu, a nie z listy grupy: 7,2 mg', () => {
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [20 * T, '7,2 mg', -2], [26 * T, '7,2 mg', -3]]).dawka.mgTekst).toBe('7,2 mg');
  });

  it('pełna dawka od Włączenia: rzeczywiste tygodnie na dawce, okno czeka na schemat', () => {
    expect(okno('Wegovy', 14, [[0, '2,4 mg'], [30 * T, '2,4 mg', -3]])).toMatchObject({ tygodnieNaDawce: 30, czekaNaSchemat: true, oknoOdTygodnia: 28 });
    // Okno na wykresie „Postępów” stoi w dniu, nie w zaokrąglonym tygodniu: 3,0 mg od 31. dnia → 115. dzień.
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [31, '3,0 mg', -1], [60, '3,0 mg', -2]])).toMatchObject({ oknoOdDnia: 115, oknoOdISO: '2026-04-30' });
  });

  it('data dawki z oceny jest datą kafelka „Aktualna dawka”: pusta dawka i inny zapis nie przerywają', () => {
    for (const wpisy of [[[0, '0,6 mg'], [42, '3,0 mg / dobę', -1], [63, '', -2], [84, '3,0 mg / dobę', -3]], [[0, '0,6 mg'], [42, '3,0 mg', -1], [84, '3 mg / dobę', -3]]]) {
      const o = okno('Saxenda', 40, wpisy);
      expect(o.dawka.dateISO).toBe('2026-02-16');
      expect(o.ostatniaDawka.odISO).toBe(o.dawka.dateISO);
    }
    // Po zmianie 2,4 na 7,2 mg kafelek mówi o 7,2 mg, a ocena liczy obie dawki razem.
    const o = okno('Wegovy', 14, [[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [22 * T, '7,2 mg', -2]]);
    expect([o.dawka.dateISO, o.ostatniaDawka.odISO]).toEqual([plus(POCZATEK, 16 * T), plus(POCZATEK, 22 * T)]);
  });

  it('niższa dawka: od kiedy, ile tygodni; „ostatnia dawka” do zdania', () => {
    const o = okno('Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3]]);
    expect(o.nizszaDawka).toMatchObject({ mg: 1.7, mgTekst: '1,7 mg', dateISO: '2026-03-30', tygodnie: 28 });
    expect(o.dawka).toBeNull();
    expect(o.tygodnieNaDawce).toBeNull();
    // Dawka zmieniona dopiero na tej wizycie: ocenia się poprzednią.
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,0 mg', -3]]).nizszaDawka).toMatchObject({ mg: 1.7, tygodnie: 28 });
    // Dawka zwiększona na tej wizycie nie była maksymalną tolerowaną.
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,0 mg', -1], [40 * T, '1,7 mg', -3]])).toMatchObject({ stan: 'za-wczesnie', powod: 'dawka-nieosiagnieta', nizszaDawka: null });
    // Zwiększenie do dawki podtrzymującej na tej wizycie: czekamy na jej 12 tygodni.
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '2,4 mg', -3]])).toMatchObject({ stan: 'za-wczesnie', nizszaDawka: null, tygodnieNaDawce: 0, oknoOdISO: plus(POCZATEK, 52 * T) });
    // 83 dni albo „0 mg” (przerwa w leczeniu) to jeszcze nie dawka tolerowana.
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [120, '1,7 mg', -1], [203, '1,7 mg', -3]]).stan).toBe('za-wczesnie');
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [120, '1,7 mg', -1], [204, '1,7 mg', -3]]).stan).toBe('nizsza-dawka');
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [100, '0 mg', -1], [204, '0 mg', -3]]).stan).toBe('za-wczesnie');
    // Przed oknem wg schematu — nigdy (12 tyg. na dawce początkowej to jeszcze nie „maksymalna tolerowana”).
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [195, '0,25 mg', -1]]).stan).toBe('za-wczesnie');
    // Dorosły: ChPL Saxendy nie dopuszcza maksymalnej dawki tolerowanej.
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [28, '2,4 mg', -1], [300, '2,4 mg', -3]]).stan).toBe('za-wczesnie');
  });

  it('ostatni pełny okres: wpis początkowy, wpis ze zmianą dawki, pomiar do wyniku i dzień upływu 12 tygodni', () => {
    const PELNY = [[0, '0,25 mg'], [16 * T, '2,4 mg', -2], [28 * T, '2,4 mg', -3], [30 * T, '1,7 mg', -3.5]];
    const o = okno('Wegovy', 14, [...PELNY, [31 * T, '', -3]]);
    expect(o).toMatchObject({ stan: 'nizsza-dawka', powod: 'dawka-zmniejszona', otwarte: false, dawka: null, nizszaDawka: null, tygodnieNaDawce: null, oknoOdISO: '2026-07-20', oknoOdDnia: 196, czekaNaSchemat: false });
    expect(o.pelnyOkres.dawka).toMatchObject({ mg: 2.4, dateISO: plus(POCZATEK, 16 * T), okresTekst: '2,4 mg', punkt: { id: 'p1' } });
    expect([o.pelnyOkres.zmiana.id, o.pelnyOkres.pomiar.id]).toEqual(['p3', 'p3']);
    // Na wpisie ze zmianą dawki nie ma wzrostu: wynik z ostatniego wpisu ze wzrostem po upływie 12 tygodni, a wcześniejszy się nie nadaje.
    const bez = { h: null }, pomiar = (wpisy, lek = 'Wegovy', lat = 14) => okno(lek, lat, wpisy).pelnyOkres.pomiar?.id ?? null;
    expect(pomiar([...PELNY.slice(0, 3), [30 * T, '1,7 mg', -3.5, bez], [31 * T, '', -3]])).toBe('p2');
    expect(pomiar([PELNY[0], PELNY[1], [27 * T, '2,4 mg', -3], [30 * T, '1,7 mg', -3.5, bez], [31 * T, '1,7 mg', -3]])).toBeNull();
    // Dorosły: wynik z masy, więc wzrost nie jest potrzebny.
    expect(pomiar([...X, [20 * T, '2,4 mg', -3, bez], [24 * T, '2,4 mg', -3]], 'Saxenda', 40)).toBe('p2');
    // Dziecko, u którego 12 tygodni niższej dawki też już minęło: oba okresy w wyniku.
    expect(okno('Wegovy', 14, [...PELNY, [44 * T, '1,7 mg', -4]])).toMatchObject({ nizszaDawka: { mg: 1.7, tygodnie: 14 }, pelnyOkres: { dawka: { mg: 2.4 } } });
    // Bez dat: okres z wieku pacjenta, dnia nie znamy.
    const zWieku = [[0, '0,6 mg', 0, { bezDaty: true }], [61, '3,0 mg', -1, { bezDaty: true }], [220, '2,4 mg', -3, { bezDaty: true }], [260, '2,4 mg', -3, { bezDaty: true }]];
    expect(okno('Saxenda', 40, zWieku)).toMatchObject({ stan: 'nizsza-dawka', oknoOdISO: null, pelnyOkres: { zmiana: { id: 'p2' } } });
    // Pełny okres jest w wyniku tylko wtedy, gdy dawka jest nadal niższa.
    for (const wpisy of [PELNY.slice(0, 3), PELNY, [...PELNY, [34 * T, '2,4 mg', -3]], [...PELNY, [34 * T, 'bez zmian', -3]], [[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3]]]) {
      expect(okno('Wegovy', 14, wpisy).pelnyOkres, JSON.stringify(wpisy)).toBeNull();
    }
  });

  it('dwie dawki podtrzymujące w jednym okresie: „co najmniej”, bez nazywania 7,2 mg dawką podtrzymującą', () => {
    const tekst = (...d) => okno('Wegovy', 14, [[0, '0,25 mg'], ...d.map((x, i) => [(16 + 4 * i) * T, x, -1])]).dawka.okresTekst;
    expect([tekst('2,4 mg', '2,4 mg'), tekst('7,2 mg'), tekst('2,4 mg', '7,2 mg'), tekst('2,4 mg', '7,2 mg', '2,4 mg'), tekst('7,2 mg', '2,4 mg')])
      .toEqual(['2,4 mg', '7,2 mg', 'co najmniej 2,4 mg', 'co najmniej 2,4 mg', 'co najmniej 2,4 mg']);
  });

  it('niższą dawkę potwierdza następny wpis z jakąkolwiek dawką: 84 dni liczą się do ostatniego wpisu z dawką', () => {
    const stan = (dni, dawka) => okno('Wegovy', 14, [[0, '0,25 mg'], [120, '1,7 mg', -1], [120 + dni, dawka, -2], [280, '', -3]]);
    expect(stan(84, '1,7 mg')).toMatchObject({ stan: 'nizsza-dawka', nizszaDawka: { mg: 1.7, tygodnie: 22 } });
    expect(stan(83, '1,7 mg')).toMatchObject({ stan: 'za-malo-danych', powod: 'dawka-nieaktualna', nizszaDawka: null, ostatniaDawka: { mgTekst: '1,7 mg', dateISO: plus(POCZATEK, 203), odISO: plus(POCZATEK, 120) } });
    // „0 mg” na wizycie potwierdza poprzednią dawkę tak samo jak każda inna.
    expect(okno('Wegovy', 14, [[0, '0,25 mg'], [120, '1,7 mg', -1], [280, '0 mg', -3]])).toMatchObject({ stan: 'nizsza-dawka', nizszaDawka: { mg: 1.7 } });
    // Zakończenie: z pustą dawką nie potwierdza, z dawką — tak.
    const koniec = (dawka) => okno('Wegovy', 14, [[0, '0,25 mg'], [120, '1,7 mg', -1], [280, dawka, -3, { typ: 'end' }]]);
    expect(koniec('')).toMatchObject({ stan: 'za-wczesnie', powod: 'dawka-nieosiagnieta', nizszaDawka: null });
    expect(koniec('1,7 mg').stan).toBe('nizsza-dawka');
    // „0 mg” przy Zakończeniu to koniec leczenia, a nie dawka: ostatnia jest ta sprzed niego.
    expect(koniec('0 mg')).toMatchObject({ stan: 'za-wczesnie', powod: 'dawka-nieosiagnieta', nizszaDawka: null, ostatniaDawka: { mgTekst: '1,7 mg' } });
  });

  it('zero to „0 mg”, a nie „0,0 mg”', () => {
    expect(okno('Saxenda', 40, [...X, [8 * T, '0,0 mg', -1], [9 * T, '0', -1]]).ostatniaDawka.mgTekst).toBe('0 mg');
    expect(okno('Saxenda', 40, [...X, [8 * T, '3', -1]]).ostatniaDawka.mgTekst).toBe('3,0 mg');
  });

  it('dzień, od którego dziecko na niższej dawce ocenia lekarz: 84 dni od pierwszego wpisu z tą dawką, nie wcześniej niż schemat', () => {
    const od = (lek, lat, wpisy) => okno(lek, lat, wpisy).nizszaOdISO;
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [140, '1,7 mg', -1], [210, '1,7 mg', -2]])).toBe(plus(POCZATEK, 224));
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [28, '1,7 mg', -1], [60, '', -2]])).toBe(plus(POCZATEK, 196));
    expect(od('Saxenda', 40, [[0, '0,6 mg'], [28, '2,4 mg', -1]]), 'dorosły').toBeNull();
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [28, '0 mg', -1]]), 'przerwa w leczeniu').toBeNull();
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [112, '2,4 mg', -1]]), 'pełna dawka').toBeNull();
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [28, '1,7 mg', -1, { bezDaty: true }]]), 'wpis bez daty').toBeNull();
    expect(od('Wegovy', 14, [[0, '0,25 mg'], [140, '1,7 mg', -1], [210, '1,7 mg', -2, { bezDaty: true }]]), 'ostatni wpis bez daty: Karta nie ma z czego podać „ostatni wpis jest z …”').toBeNull();
  });

  it('wpis do poprawy: nieczytelna dawka albo brak daty', () => {
    expect(okno('Saxenda', 40, [...X, [10 * T, 'bez zmian', -2], [18 * T, '3,0 mg', -4]]).wpisDoPoprawy.id).toBe('p2');
    expect(okno('Saxenda', 40, [...X, [10 * T, 'bez zmian', -2]])).toMatchObject({ powod: 'dawka-nieczytelna', wpisDoPoprawy: { id: 'p2' }, ostatniaDawka: { rodzaj: 'nieczytelna', tekst: 'bez zmian', mgTekst: '', odISO: null } });
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [9 * T, '3,0 mg', -1, { bezDaty: true }], [26 * T, '3,0 mg', -4]]).wpisDoPoprawy.id).toBe('p1');
    expect(okno('Saxenda', 40, [[0, '0,6 mg', 0, { bezDaty: true }], [9 * T, '3,0 mg', -1], [12 * T, '3,0 mg', -4]]).wpisDoPoprawy.id).toBe('p0');
    // Daty nie po kolei: wpis z dawką jest późniejszy niż oceniany, więc nie wiadomo, od kiedy liczyć (Karta: „sprawdź daty”).
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [60, '3,0 mg', -1], [40, '3,0 mg', -2]])).toMatchObject({ stan: 'za-malo-danych', powod: 'bez-daty', wpisDoPoprawy: { id: 'p1' }, oknoOdISO: '2026-05-29' });
  });

  it('zwiększanie dawki mieści się w schemacie: znacznik „najwcześniej” w „Postępach”', () => {
    expect(okno('Saxenda', 40, [[0, '0,6 mg']])).toMatchObject({ zwiekszanieWgSchematu: true, schematOdISO: '2026-04-27' });
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [28, '1,8 mg', -1]]).zwiekszanieWgSchematu).toBe(true);
    expect(okno('Saxenda', 40, [[0, '0,6 mg'], [29, '1,8 mg', -1]]).zwiekszanieWgSchematu).toBe(false);
  });

  it('dowolny wpis cyklu, dane brzegowe', () => {
    const wpisy = [...Z32, [28 * T, '2,4 mg', -3], [40 * T, '2,4 mg', -3]];
    expect(okno('Wegovy', 14, wpisy, 3).stan).toBe('za-wczesnie');
    expect(okno('Wegovy', 14, wpisy, 4).stan).toBe('otwarte');
    expect(okno('Wegovy', 14, wpisy).stan).toBe('otwarte');
    const k = N.getCriterion('Saxenda', '', 40);
    for (const x of [null, undefined, [], [null], 'x']) expect(N.oknoOceny(k, x)).toBeNull();
    expect(N.oknoOceny(null, cykl(40, X))).toBeNull();
    expect(N.oknoOceny(k, [{}, {}])).toMatchObject({ stan: 'za-malo-danych', powod: 'bez-dawek', oknoOdISO: null, schematOdISO: null });
  });
});

describe('evaluate z oknem z wpisów', () => {
  const k = N.getCriterion('Saxenda', '', 40);
  it('niesie okno, powód i oba czasy: tygodnie na dawce i tygodnie leczenia', () => {
    const w = po('Saxenda', 40, cykl(40, [[0, '0,6 mg'], [12 * T, '3,0 mg', -4], [16 * T, '3,0 mg', -6]]));
    expect(w.e).toMatchObject({ status: 'pass', weeks: 4, weeksFromStart: 16, anchorMode: 'rzeczywista', metVia: 'massPct', powod: 'niepelne-tygodnie' });
    expect(w.e.achievedPct).toBeCloseTo(-6, 9);
    expect(w.e.okno).toBe(w.r.okno);
    const f = po('Saxenda', 40, cykl(40, [...X, [24 * T, '3,0 mg', -3]])).e;
    expect(f).toMatchObject({ status: 'fail-stop', weeks: 20, weeksFromStart: 24, powod: null });
  });

  it('przed oknem i przy niższej dawce zmiana masy, BMI i bmiSDS zostaje w wyniku', () => {
    const w = po('Saxenda', 8, cykl(8, [[0, '0,6 mg'], [4 * T, '2,4 mg', -1], [40 * T, '2,4 mg', -3, { sds: -0.2 }]])).e;
    expect(w.status).toBe('lower-dose');
    expect(w.achievedPct).toBeCloseTo(-3, 9);
    expect(w.achievedSdsDelta).toBe(-0.2);
    expect(w.okno.nizszaDawka.mgTekst).toBe('2,4 mg');
  });

  it('bez okna i bez tygodni na dawce: próg osiągnięty jak dotąd, ale nigdy „odstawić” ani ocena z bmiSDS', () => {
    expect(N.evaluate(k, { weeks: 40, massPct: -6 }).status).toBe('pass');
    expect(N.evaluate(k, { weeks: 40, massPct: -3 })).toMatchObject({ status: 'insufficient-data', powod: 'brak-okna' });
    expect(N.evaluate(k, { weeks: 40, massPct: -3, okno: null }).status).toBe('insufficient-data');
    expect(N.evaluate(k, { weeks: 12, massPct: -3 }).status).toBe('before-window');
    expect(N.evaluate(N.getCriterion('Saxenda', '', 8), { weeks: 40, bmiPct: -3, bmiSdsDelta: -0.2 }).status).toBe('insufficient-data');
  });

  it('każdy powód braku danych ma zdanie', () => {
    const wpisy = { 'dawka-nieaktualna': [[0, '0,6 mg'], [7, '1,2 mg'], [140, '']], 'samo-wlaczenie': [[0, '3,0 mg']], 'bez-dawek': [[0, ''], [30, '']], 'dawka-nieczytelna': [[0, ''], [30, 'jw.']], 'bez-daty': [[0, '0,6 mg'], [30, '3,0 mg', 0, { bezDaty: true }], [40, '3,0 mg']] };
    for (const [powod, w] of Object.entries(wpisy)) {
      const e = po('Saxenda', 40, cykl(40, w)).e;
      expect(e).toMatchObject({ status: 'insufficient-data', powod });
      expect(e.reason, powod).toMatch(/\p{Ll}/u);
    }
  });
});

describe('punktOceny: wzrost', () => {
  const r = (wpisy, lek = 'Wegovy', lat = 14) => {
    const lista = cykl(lat, wpisy);
    return { r: N.punktOceny(N.getCriterion(lek, '', lat), lista), lista };
  };
  it('prosi o wzrost dopiero w oknie; data okna z wpisów i osobno wg schematu', () => {
    const przedOknem = r([[0, '0,25 mg'], [24 * T, '2,4 mg', -2.4], [28 * T, '2,4 mg', -3, { h: null }]]).r;
    expect(przedOknem).toMatchObject({ tryb: 'ostatni', prosOWzrost: false, oknoOdISO: '2026-09-14', schematOdISO: '2026-07-20' });
    const wOknie = r([[0, '0,25 mg'], [24 * T, '2,4 mg', -2.4], [36 * T, '2,4 mg', -3, { h: null }]]).r;
    expect(wOknie).toMatchObject({ tryb: 'potrzebny-wzrost', punkt: null, prosOWzrost: true, oknoOdISO: '2026-09-14' });
    expect(wOknie.okno.otwarte).toBe(true);
  });

  it('ostatni wpis bez wzrostu, wcześniejszy w oknie: ocena i okno z wcześniejszego', () => {
    const { r: w, lista } = r([...Z32, [36 * T, '2,4 mg', -3], [40 * T, '2,4 mg', -3, { h: null }]]);
    expect(w.tryb).toBe('ostatni-ze-wzrostem');
    expect(w.punkt).toBe(lista[3]);
    expect(w.okno.tygodnieNaDawce).toBe(12);
    expect(w.tygodnie).toBe(36);
  });

  it('pomiar z wcześniejszego okresu na dawce nie zastępuje wzrostu w bieżącym', () => {
    const w = r([[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [30 * T, '2,4 mg', -3], [32 * T, '1,7 mg', -3, { h: null }], [34 * T, '2,4 mg', -3, { h: null }], [48 * T, '2,4 mg', -3, { h: null }]]).r;
    expect(w).toMatchObject({ tryb: 'potrzebny-wzrost', punkt: null });
  });

  it('próg osiągnięty w starszym wpisie ze wzrostem: jak przed Z32', () => {
    const wpisy = [[0, '0,25 mg'], [28 * T, '1,7 mg', -8], [32 * T, '1,7 mg', -8, { h: null }]], lista = cykl(14, wpisy);
    expect(przed('Wegovy', 14, lista).status).toBe('pass');
    expect(po('Wegovy', 14, lista).status).toBe('pass');
  });

  it('niższa dawka: BMI z ostatniego wpisu ze wzrostem na tej samej dawce, a bez niego prośba o wzrost', () => {
    const a = r([[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3], [44 * T, '1,7 mg', -3, { h: null }]]);
    expect(a.r).toMatchObject({ tryb: 'ostatni-ze-wzrostem', prosOWzrost: false });
    expect(a.r.punkt).toBe(a.lista[2]);
    expect(a.r.okno.stan).toBe('nizsza-dawka');
    const b = r([[0, '0,25 mg'], [12 * T, '1,7 mg', -1], [40 * T, '1,7 mg', -3, { h: null }]]);
    expect(b.r).toMatchObject({ tryb: 'ostatni', prosOWzrost: true });
    expect(b.r.punkt).toBe(b.lista[2]);
    expect(po('Wegovy', 14, b.lista).e).toMatchObject({ status: 'lower-dose', achievedPct: null });
  });

  it('wynik pełnego okresu ma swój pomiar: kolejny wpis bez wzrostu już o niego nie prosi', () => {
    const { r: w, lista } = r([[0, '0,25 mg'], [16 * T, '2,4 mg', -1], [32 * T, '1,7 mg', -3], [36 * T, '1,7 mg', -3, { h: null }]]);
    expect(w).toMatchObject({ tryb: 'ostatni', prosOWzrost: false });
    expect(w.okno).toMatchObject({ stan: 'nizsza-dawka', nizszaDawka: null });
    expect(w.okno.pelnyOkres.pomiar).toBe(lista[2]);
  });

  it('Włączenie bez wzrostu: prośba dopiero w oknie', () => {
    const bez = { h: null };
    expect(r([[0, '0,25 mg', 0, bez], [24 * T, '2,4 mg', -2], [28 * T, '2,4 mg', -3]]).r.tryb).toBe('ostatni');
    expect(r([[0, '0,25 mg', 0, bez], [24 * T, '2,4 mg', -2], [36 * T, '2,4 mg', -3]]).r).toMatchObject({ tryb: 'brak-wzrostu-wlaczenia', punkt: null, prosOWzrost: false });
  });

  it('dorośli: okno z wpisów jest w wyniku, a daty dla konfliktu wersji zostają puste jak dotąd', () => {
    const w = r([...X, [112, '3,0 mg', -4]], 'Saxenda', 40).r;
    expect(w).toMatchObject({ metrykaBmi: false, tryb: 'ostatni', oknoOdISO: null, schematOdISO: null });
    expect(w.okno.oknoOdISO).toBe('2026-04-27');
  });
});

describe('czasNaOcene: termin minął, a wpisu z tego czasu nie ma', () => {
  const okno = po('Wegovy', 14, cykl(14, [...Z32, [28 * T, '2,4 mg', -3]])).okno; // oceń od 14.09.2026
  it('od daty okna włącznie; data jako tekst, Date albo bieżąca', () => {
    expect(['2026-07-20', '2026-09-13', '2026-09-14', '2026-12-23'].map((d) => N.czasNaOcene(okno, d))).toEqual([false, false, true, true]);
    expect(N.czasNaOcene(okno, new Date(2026, 8, 13, 23, 59))).toBe(false);
    expect(N.czasNaOcene(okno, new Date(2026, 8, 14, 0, 1))).toBe(true);
    expect(N.czasNaOcene(okno)).toBe(Date.now() >= new Date(2026, 8, 14).getTime());
  });
  it('dziecko na niższej dawce: 83. i 84. dzień od pierwszego wpisu z tą dawką', () => {
    const wpisy = [[0, '0,25 mg'], [140, '1,7 mg', -1], [210, '1,7 mg', -2]]; // 1,7 mg od 25.05.2026, ostatni wpis 03.08.2026
    const o = po('Wegovy', 14, cykl(14, wpisy)).okno;
    expect(o).toMatchObject({ stan: 'za-wczesnie', powod: 'dawka-nieosiagnieta', oknoOdISO: null });
    expect(['2026-08-16', '2026-08-17', '2026-12-01'].map((d) => N.czasNaOcene(o, d))).toEqual([false, true, true]);
    // Dawka wpisana wcześnie: nie przed terminem wg schematu ChPL (20.07.2026).
    const wczesna = po('Wegovy', 14, cykl(14, [[0, '0,25 mg'], [28, '1,7 mg', -1], [60, '', -2]])).okno;
    expect(['2026-07-19', '2026-07-20'].map((d) => N.czasNaOcene(wczesna, d))).toEqual([false, true]);
  });
  it('termin niższej dawki dziecka ma pierwszeństwo przed prośbą o poprawienie starszego wpisu', () => {
    // 2,4 mg od 27.04.2026, „jw.” 08.06, 1,7 mg od 20.07.2026: 84. dzień 1,7 mg to 12.10.2026.
    const o = po('Wegovy', 14, cykl(14, [[0, '0,25 mg'], [112, '2,4 mg', -1], [154, 'jw.', -2], [196, '1,7 mg', -3], [224, '1,7 mg', -3]])).okno;
    expect(o).toMatchObject({ stan: 'za-malo-danych', powod: 'dawka-nieczytelna', wpisDoPoprawy: { id: 'p2' }, nizszaOdISO: '2026-10-12' });
    expect(['2026-10-11', '2026-10-12'].map((d) => N.czasNaOcene(o, d))).toEqual([false, true]);
    // Prośba o samą dawkę (puste pola) terminu nie ma: nie wiadomo, co dziecko bierze.
    const puste = po('Wegovy', 14, cykl(14, [[0, '0,25 mg'], [28, '0,5 mg', -1], [210, '', -3]])).okno;
    expect(puste).toMatchObject({ powod: 'dawka-nieaktualna', wpisDoPoprawy: null });
    expect(N.czasNaOcene(puste, '2030-01-01')).toBe(false);
    // Nieczytelna jest obecna dawka: od czego liczyć, dopiero się okaże.
    expect(N.czasNaOcene(po('Wegovy', 14, cykl(14, [[0, '0,25 mg'], [112, '1,7 mg', -1], [224, 'jw.', -3]])).okno, '2030-01-01')).toBe(false);
  });
  it('tylko dla „za wcześnie” ze znaną datą', () => {
    expect(N.czasNaOcene(null, '2030-01-01')).toBe(false);
    expect(N.czasNaOcene(okno, 'jutro')).toBe(false);
    for (const wpisy of [[...X, [112, '3,0 mg', -4]], [[0, '0,6 mg'], [112, '2,4 mg', -4]], [[0, ''], [112, '', -4]]]) {
      expect(N.czasNaOcene(po('Saxenda', 40, cykl(40, wpisy)).okno, '2030-01-01')).toBe(false);
    }
  });
});

// Losowe cykle (ustalone ziarno), także z nietypowym zapisem dawki, bez dat i bez wzrostu. Czas na dawce liczy tu test sam,
// z prawdziwych dni i prawdziwego rodzaju dawki, a nie czytnikiem modułu.
describe('losowe cykle: „odstawić” nigdy częściej niż przed Z32 i nigdy przed 84. dniem pełnej dawki', () => {
  const ZAPISY = {
    Saxenda: { pelna: ['3,0 mg / dobę', '3', '3.0 mg', '1 x 3,0 mg', '3,0 mg raz na dobę'], niska: ['0,6 mg', '1,8 mg / dobę', '2,4 mg', '0 mg'] },
    Wegovy: { pelna: ['2,4 mg / tydz.', '2.4', '7,2 mg', '2,4 mg co tydzień'], niska: ['0,25 mg', '1,0 mg', '1,7 mg / tydz.', '0 mg'] },
  };
  const DZIWNE = ['bez zmian', 'jw.', '1,7 → 2,4 mg', '1,8 → 3,0 mg', 'docelowo 3,0 mg', 'docelowo 2,4 mg', '3,0 mg nietolerowane, 2,4', '24 mg', '30 mg', '3,0 mg (6 mg/ml)', '0,6–3,0 mg', 'za 4 tyg. 3,0 mg', '2,4 mg za miesiąc', '—'];
  let ziarno = 20261223;
  const los = () => (ziarno = (ziarno * 16807) % 2147483647) / 2147483647;
  const jeden = (a) => a[Math.floor(los() * a.length)];

  function losowyCykl(lek, lat, bezBrakow) {
    const wpisy = [], n = 2 + Math.floor(los() * 7), wiek0 = Math.floor(los() * 30), pewnaDawka = los() * 0.6 + 0.3;
    let d = 0;
    for (let i = 0; i < n; i++) {
      const x = los(), rodzaj = x < 0.1 ? 'pusta' : x < 0.18 ? 'dziwna' : los() < pewnaDawka ? 'pelna' : 'niska';
      const dose = rodzaj === 'pusta' ? '' : rodzaj === 'dziwna' ? jeden(DZIWNE) : lek in ZAPISY ? jeden(ZAPISY[lek][rodzaj]) : '1 tabl. rano';
      const mies = Math.floor((d + wiek0) / 30.4375), zm = i ? 1 - los() * 8 : 0;
      wpisy.push({
        id: `l${i}`, type: i === n - 1 && los() < 0.15 ? 'end' : i ? 'continue' : 'start', dose, rodzaj, dzien: d,
        dateISO: !bezBrakow && los() < 0.05 ? '' : plus(POCZATEK, d), ageYears: lat + Math.floor(mies / 12), ageMonths: mies % 12,
        weight: 100 * (1 + zm / 100), height: !bezBrakow && lat < 18 && los() < (i ? 0.25 : 0.03) ? null : 165, sds: i ? jeden([null, -0.1, 0.1]) : null,
      });
      d += los() < 0.05 ? 0 : Math.floor(1 + los() * 90);
    }
    return wpisy;
  }
  /** Ile dni pełnej dawki naprawdę poprzedza oceniany wpis: przerywa ją każda inna i nieczytelna dawka sprzed tego dnia,
      chyba że tego samego dnia wpisano po niej następną. */
  function dniPelnejDawki(wpisy, P) {
    let od = null;
    const znane = wpisy.slice(0, wpisy.indexOf(P) + 1);
    for (const p of znane.filter((x, i) => !znane.some((y, j) => j > i && y.dzien === x.dzien && y.rodzaj !== 'pusta'))) {
      if (p.rodzaj === 'pelna') od ??= p.dzien;
      else if (p.rodzaj !== 'pusta' && p.dzien < P.dzien) od = null;
    }
    return od == null ? -1 : P.dzien - od;
  }

  /** Ostatni okres pełnej dawki sprzed wpisu P, który trwał co najmniej 84 dni. Do trzeciej rundy poprawek (2026-12-24) warunkiem było
      też, żeby skończył się po terminie wg schematu (`otwarcie`); teraz ten termin musi minąć do dnia oceny, a nie do zmniejszenia
      dawki — bo „za wcześnie” po pełnych 12 tygodniach było nieprawdą (przypadek P9). Dniem jest 84. dzień dawki, a gdy okres
      sięga terminu ze schematu — nie wcześniejszy niż on. */
  function pelnyOkres(wpisy, P, otwarcie) {
    if (P.dzien < otwarcie) return null;
    let od = null, wynik = null;
    const znane = wpisy.slice(0, wpisy.indexOf(P) + 1);
    for (const p of znane.filter((x, i) => x.rodzaj !== 'pusta' && x.dzien < P.dzien && !znane.some((y, j) => j > i && y.dzien === x.dzien && y.rodzaj !== 'pusta'))) {
      if (p.rodzaj === 'pelna') { od ??= p.dzien; continue; }
      if (od != null && p.dzien - od >= 84) wynik = { dzien: p.dzien >= otwarcie ? Math.max(od + 84, otwarcie) : od + 84, doDnia: p.dzien };
      od = null;
    }
    return wynik;
  }
  /** Dziecko: czy ostatnia niższa dawka mogła trwać 84 dni, gdyby nieczytelne wpisy tuż przed nią albo między nią były tą samą
      dawką. Od czwartej rundy poprawek Karta prosi wtedy o ich poprawienie, tak samo jak przy pełnej dawce — do tej pory
      pisała „za wcześnie”, dopóki nie minęło 84 dni od pierwszego czytelnego wpisu po nieczytelnym. */
  function mozeNizsza(wpisy, P) {
    const znane = wpisy.slice(0, wpisy.indexOf(P) + 1);
    const zDawka = znane.filter((x, i) => x.rodzaj !== 'pusta' && !znane.some((y, j) => j > i && y.dzien === x.dzien && y.rodzaj !== 'pusta')).reverse();
    const mg = (p) => parseFloat(p.dose.replace(',', '.')), ostatni = zDawka[0];
    if (ostatni?.rodzaj !== 'niska' || !(mg(ostatni) > 0)) return false;
    const inna = zDawka.findIndex((p) => p.rodzaj !== 'dziwna' && (p.rodzaj !== 'niska' || mg(p) !== mg(ostatni)));
    return ostatni.dzien - zDawka.slice(0, inna < 0 ? undefined : inna).pop().dzien >= 84;
  }
  /** Czy nieczytelna dawka mogła być pełną i dać 84 dni przed zmniejszeniem (także w dniu oceny). */
  function mozePelny(wpisy, P) {
    let od = null, moze = false;
    const znane = wpisy.slice(0, wpisy.indexOf(P) + 1);
    for (const p of znane.filter((x, i) => x.rodzaj !== 'pusta' && !znane.some((y, j) => j > i && y.dzien === x.dzien && y.rodzaj !== 'pusta'))) {
      if (p.rodzaj === 'niska') { moze ||= od != null && p.dzien - od >= 84; od = null; } else od ??= p.dzien;
    }
    return moze;
  }

  it('40 000 cykli', { timeout: 60000 }, () => {
    const licz = {}, zle = [];
    let mysimba = 0, pelne = 0, przedSchematem = 0, niepewne = 0, nieaktualne = 0;
    for (let i = 0; i < 40000; i++) {
      const lek = jeden(['Saxenda', 'Saxenda', 'Wegovy', 'Wegovy', 'Mysimba', 'Mounjaro']);
      const lat = lek === 'Saxenda' ? jeden([8, 14, 40]) : lek === 'Wegovy' ? jeden([13, 14, 15, 40]) : 40;
      const wpisy = losowyCykl(lek, lat, i % 2 === 0), a = przed(lek, lat, wpisy), b = po(lek, lat, wpisy), g = N.getCriterion(lek, '', lat).group;
      licz[`${a.status} → ${b.status}`] = (licz[`${a.status} → ${b.status}`] || 0) + 1;
      const blad = (co) => zle.length < 3 && zle.push(`${co}: ${lek} ${lat} l., ${a.status} → ${b.status}, ${JSON.stringify(wpisy.map((p) => [p.dzien, p.dose, p.dateISO ? '' : 'bez daty', p.height]))}`);
      if (g.windowAnchor !== 'dawka-podtrzymujaca') {
        // Mysimba, wpis z 109.–111. dnia: „odstawić” czeka na pełne 112 dni. Bez daty liczy się pewny czas z wieku, więc granica jest późniejsza.
        const czeka = lek === 'Mysimba' && a.status === ODSTAWIC && b.status === ZA_WCZESNIE;
        const P = b.r.punkt, bezDaty = !P.dateISO || !wpisy[0].dateISO;
        if (b.okno || (czeka ? !bezDaty && (P.dzien < 109 || P.dzien > 111) : a.status !== b.status)) blad('zmiana poza czterema grupami');
        if (lek === 'Mysimba' && b.status === ODSTAWIC && P.dzien < 112) blad('Mysimba przed 112. dniem');
        if (czeka) mysimba++;
        continue;
      }
      if (b.status === ODSTAWIC && a.status !== ODSTAWIC) blad('nowe „odstawić”');
      if (b.status === 'clinical-zscore' && a.status !== 'clinical-zscore') blad('nowa ocena z bmiSDS');
      if (b.status === 'potrzebny-wzrost' && a.status !== 'potrzebny-wzrost' && a.status !== ODSTAWIC && a.status !== 'clinical-zscore') blad('nowa prośba o wzrost');
      if ((a.status === KONTYNUOWAC) !== (b.status === KONTYNUOWAC)) blad('inne „kontynuować”');
      if (b.status === ODSTAWIC || b.status === 'clinical-zscore') {
        if (dniPelnejDawki(wpisy, b.r.punkt) < 84) blad('przed 84. dniem pełnej dawki');
        if (b.r.punkt.dzien < 7 * (g.titrationWeeksNominal + 12)) blad('przed oknem wg schematu');
      }
      const o = b.okno;
      if (o.powod === 'niepelne-tygodnie') {
        // Data „oceń od” jest znana i prawdziwa: wpis z tego dnia otwiera okno, a z dnia wcześniej jeszcze nie.
        if (!(o.oknoOdISO > b.r.okno.dawka.dateISO)) { blad('„za wcześnie” bez daty'); continue; }
        const P = wpisy[wpisy.length - 1], nastepny = (iso) => N.oknoOceny(N.getCriterion(lek, '', lat), [...wpisy, { ...P, type: 'continue', dose: '', dateISO: iso }]).otwarte;
        if (P === b.r.punkt && P.type !== 'end' && (nastepny(plus(o.oknoOdISO, -1)) || !nastepny(o.oknoOdISO))) blad('zła data „oceń od”');
      }
      if ((o.powod === 'dawka-nieczytelna' || o.powod === 'bez-daty') !== !!o.wpisDoPoprawy) blad('brak wpisu do poprawy');
      // Pełny okres sprzed zmniejszenia dawki nie ginie i nie jest zmyślony (tylko cykle bez braków: dni liczą się tu wprost).
      if (o.powod === 'dawka-zmniejszona' && i % 2 === 0) {
        const pelny = pelnyOkres(wpisy, o === b.r.okno && b.r.punkt ? b.r.punkt : wpisy[wpisy.length - 1], 7 * (g.titrationWeeksNominal + 12));
        if (!pelny !== !o.pelnyOkres) blad(`pełny okres: test ${JSON.stringify(pelny)}, moduł ${!!o.pelnyOkres}`);
        else if (pelny) {
          pelne++;
          if (pelny.doDnia < 7 * (g.titrationWeeksNominal + 12)) przedSchematem++;
          if (o.stan !== 'nizsza-dawka' || o.oknoOdISO !== plus(POCZATEK, pelny.dzien) || o.pelnyOkres.zmiana.dzien !== pelny.doDnia) blad('pełny okres: zły dzień albo stan');
        } else if (b.status === ZA_WCZESNIE && o.stan !== 'za-wczesnie') blad('zły stan bez pełnego okresu');
      }
      // „Za wcześnie” po zmniejszeniu dawki tylko wtedy, gdy przy żadnym odczycie nie było przed nim 84 dni pełnej dawki.
      if (i % 2 === 0 && wpisy[wpisy.length - 1].type !== 'end' && /^dawka-(zmniejszona|nieosiagnieta|nieczytelna)$/.test(o.powod) && o.ostatniaDawka?.rodzaj === 'inna') {
        const P = b.r.punkt || wpisy[wpisy.length - 1], moze = P.dzien >= 7 * (g.titrationWeeksNominal + 12) && (mozePelny(wpisy, P) || (lat < 18 && mozeNizsza(wpisy, P)));
        if (o.powod === 'dawka-nieczytelna') niepewne++;
        if (o.stan === 'za-wczesnie' ? moze : o.stan === 'za-malo-danych' && !moze) blad(`możliwy pełny okres: test ${moze}`);
      }
      if (o.powod !== 'dawka-zmniejszona' && o.pelnyOkres) blad('pełny okres przy innym powodzie');
      if (o.powod === 'dawka-nieaktualna') {
        nieaktualne++;
        if (o.ostatniaDawka.punkt === wpisy[wpisy.length - 1] || wpisy[wpisy.length - 1].type === 'end' || o.pelnyOkres || b.status === ODSTAWIC) blad('prośba o dawkę nie w porę');
      }
    }
    expect(zle).toEqual([]);
    // Samokontrola: generator naprawdę daje te sytuacje, o których mówią warunki wyżej.
    expect(mysimba, 'Mysimba 109.–111. dnia').toBeGreaterThan(20);
    const ile = { pelne, przedSchematem, niepewne, nieaktualne };
    // Próg „nieaktualnych” był 50, a jest 40: część tych cykli ma od trzeciej rundy poprawek pełny okres sprzed terminu wg schematu
    // albo prośbę o poprawienie nieczytelnej dawki, więc przy tym samym ziarnie zostaje ich 47.
    for (const [co, n] of Object.entries(ile)) expect(n, `${co}: ${JSON.stringify(ile)}`).toBeGreaterThan(co === 'nieaktualne' ? 40 : 50);
    for (const para of ['fail-stop → fail-stop', 'fail-stop → before-window', 'fail-stop → insufficient-data', 'fail-stop → lower-dose', 'pass → pass', 'clinical-zscore → clinical-zscore', 'potrzebny-wzrost → potrzebny-wzrost']) {
      expect(licz[para] || 0, `${para}: ${JSON.stringify(licz)}`).toBeGreaterThan(100);
    }
  });
});
