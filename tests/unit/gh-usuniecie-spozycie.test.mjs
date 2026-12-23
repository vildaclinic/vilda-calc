import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-GH-USUNIECIE-SPOZYCIE. Prawdziwe retainIntakeObservations i removedGhPointMeasurements
// z vilda_data_import_export.js (funkcje prywatne odsłonięte jak w main-session-intake-history.test.mjs).
// Wszystkie pomiary i punkty leczenia są fikcyjne.
function load() {
  const elements = new Map();
  const win = {
    document: {
      readyState: 'loading', getElementById: id => elements.get(id) || null,
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, dispatchEvent() { return true; },
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, dispatchEvent() { return true; },
    setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/docpro.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
  };
  const source = fs.readFileSync('vilda_data_import_export.js', 'utf8')
    .replace('function retainIntakeObservations(',
      'window.retainIntakeObservations = retainIntakeObservations; function retainIntakeObservations(')
    .replace('function removedGhPointMeasurements(',
      'window.removedGhPointMeasurements = removedGhPointMeasurements; function removedGhPointMeasurements(');
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source)(win, win, win.setTimeout, win.clearTimeout);
  return win;
}

const row = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight });
const gh = (id, ageYears, ageMonths, height, weight) => ({ id, type: 'continue', ageYears, ageMonths, height, weight });
// Nowa wizyta 13 l. 5 mies. (161 mies.); punkt GH 10 l. 3 mies. = 123 mies., 136 cm, 29 kg.
const USER = { sex: 'M', age: 13, ageMonths: 5, height: 160.4, weight: 47.6 };
const MANUAL = row(84, 123.6, 23.9), MIRROR = row(123, 136, 29), OTHER = row(135, 142, 33), CURRENT = row(161, 160.4, 47.6);
const POINTS = [gh('fikc-1', 10, 3, 136, 29), gh('fikc-2', 11, 3, 142, 33)];
const applied = history => ({ user: USER, ghTherapyPoints: POINTS, intake: { history } });

describe('removedGhPointMeasurements: punkty wizyty odtworzonej, których nie ma na żadnej bieżącej liście', () => {
  const { removedGhPointMeasurements: removed } = load();
  it('punkt usunięty z obu list → jego pomiar [miesiące, wzrost, masa] i identyfikator', () => {
    expect(removed(applied([]), [[POINTS[1]], [POINTS[1]]]))
      .toEqual([{ id: 'fikc-1', uid: null, dateISO: null, key: JSON.stringify([123, 136, 29]) }]);
  });
  it('punkt obecny choć na jednej liście (DocPro albo Start) nie jest usunięty', () => {
    expect(removed(applied([]), [[POINTS[1]], POINTS])).toEqual([]);
    expect(removed(applied([]), [POINTS, [POINTS[1]]])).toEqual([]);
  });
  it('nieznana lista albo odtworzona wizyta bez listy punktów → brak usuniętych', () => {
    expect(removed(applied([]), [undefined, [POINTS[1]]])).toEqual([]);
    expect(removed({ user: USER, intake: { history: [] } }, [[], []])).toEqual([]);
  });
});

describe('retainIntakeObservations po usunięciu punktu GH w otwartej wizycie', () => {
  const { retainIntakeObservations: retain, removedGhPointMeasurements: removed } = load();
  const deleted = removed(applied([]), [[POINTS[1]], [POINTS[1]]]);

  it('K13-5 4: w PRO adnotacje trafiają tylko do wiersza z tym samym identyfikatorem', () => {
    const win = load(); win.VildaGrowthMode = { pro: () => true };
    const zachowaj = win.retainIntakeObservations, earlier = { ...CURRENT, uid: 'fikc-poprzedni', dateISO: '2026-12-03' };
    for (const history of [[earlier], [CURRENT, earlier]]) {
      expect(zachowaj([MANUAL, CURRENT, earlier], applied([MANUAL, ...history]))).toEqual([MANUAL, CURRENT, earlier]);
      expect(zachowaj([MANUAL, earlier, CURRENT], applied([MANUAL, ...history]))).toEqual([MANUAL, earlier, CURRENT]);
    }
    // Równe liczby bez tego identyfikatora nadal potwierdzają pomiar, ale go nie podpisują.
    expect(zachowaj([MANUAL, CURRENT], applied([MANUAL, earlier]))).toEqual([MANUAL, CURRENT]);
    expect(zachowaj([MANUAL], applied([MANUAL, earlier]))).toBeNull();
    // Poza PRO kalkulator nie zna identyfikatorów, więc adnotacje wracają z zapisu jak dotąd.
    expect(retain([MANUAL, CURRENT], applied([MANUAL, earlier]))).toEqual([MANUAL, earlier]);
  });

  it('bez usuniętego punktu brakujący wiersz nadal blokuje (dotychczasowa ochrona)', () => {
    expect(retain([MANUAL, OTHER, CURRENT], applied([MANUAL, MIRROR, OTHER, CURRENT]))).toBeNull();
    expect(retain([MANUAL, OTHER, CURRENT], applied([MANUAL, MIRROR, OTHER, CURRENT]), [])).toBeNull();
  });

  it('lustro usuniętego punktu może zniknąć; pozostałe wiersze bez zmian', () => {
    expect(retain([MANUAL, OTHER, CURRENT], applied([MANUAL, MIRROR, OTHER, CURRENT]), deleted))
      .toEqual([MANUAL, OTHER, CURRENT]);
  });

  it('wiersz z własną datą lub identyfikatorem o wartościach usuniętego punktu nie znika', () => {
    const dated = { ...MIRROR, uid: 'fikc-reczny', dateISO: '2026-03-25' };
    expect(retain([MANUAL, OTHER, CURRENT], applied([MANUAL, dated, OTHER, CURRENT]), deleted)).toBeNull();
  });

  it('ręczny pomiar o tych samych wartościach co usunięty punkt zachowuje swój wiersz i adnotacje', () => {
    const dated = { ...MIRROR, uid: 'fikc-reczny', dateISO: '2026-03-25' };
    // Lustro przed pomiarem ręcznym w zapisie: pomiar ręczny i tak dostaje jedyny pozostały wiersz kalkulatora.
    expect(retain([MANUAL, MIRROR, OTHER, CURRENT], applied([MANUAL, MIRROR, dated, OTHER, CURRENT]), deleted))
      .toEqual([MANUAL, dated, OTHER, CURRENT]);
  });

  it('jeden usunięty punkt tłumaczy najwyżej jeden brakujący wiersz', () => {
    expect(retain([MANUAL, OTHER, CURRENT], applied([MANUAL, MIRROR, MIRROR, OTHER, CURRENT]), deleted)).toBeNull();
  });

  it('lustro, które kalkulator nadal liczy, zostaje w wyniku', () => {
    expect(retain([MANUAL, MIRROR, OTHER, CURRENT], applied([MANUAL, MIRROR, OTHER, CURRENT]), deleted))
      .toEqual([MANUAL, MIRROR, OTHER, CURRENT]);
  });
});
