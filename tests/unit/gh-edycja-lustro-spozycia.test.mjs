import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-GH-EDYCJA-LUSTRO. Prawdziwe ghPointMeasurementsChanged z vilda_data_import_export.js (funkcja prywatna
// odsłonięta jak w gh-usuniecie-spozycie.test.mjs). Rozstrzyga, czy edytowana wizyta w DocPro bierze historię
// spożycia z kalkulatora Startu. Wszystkie punkty leczenia są fikcyjne.
function load() {
  const win = {
    document: {
      readyState: 'loading', getElementById: () => null,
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
    .replace('function ghPointMeasurementsChanged(',
      'window.ghPointMeasurementsChanged = ghPointMeasurementsChanged; function ghPointMeasurementsChanged(');
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source)(win, win, win.setTimeout, win.clearTimeout);
  return win;
}

const gh = (id, ageYears, ageMonths, height, weight, extra = {}) =>
  ({ id, type: 'continue', ageYears, ageMonths, height, weight, dose: 0.03, drug: 'Omnitrope 10 mg', ...extra });
const POINTS = [gh('fikc-1', 10, 3, 136, 29), gh('fikc-2', 11, 3, 142, 33), gh('fikc-3', 12, 3, 149, 38)];
const visit = points => ({ user: { age: 13, ageMonths: 2, height: 159, weight: 47 }, ghTherapyPoints: points });

describe('ghPointMeasurementsChanged: czy lista punktów do zapisu zmienia lustra w historii spożycia', () => {
  const { ghPointMeasurementsChanged: changed } = load();

  it('ta sama lista, także w innej kolejności i z liczbami jako tekstem → bez zmiany', () => {
    expect(changed(POINTS.map(p => ({ ...p })), visit(POINTS))).toBe(false);
    expect(changed([...POINTS].reverse(), visit(POINTS))).toBe(false);
    expect(changed([gh('fikc-1', '10', '3', '136', '29'), POINTS[1], POINTS[2]], visit(POINTS))).toBe(false);
  });

  it('usunięty albo dodany punkt → zmiana', () => {
    expect(changed([POINTS[0], POINTS[2]], visit(POINTS))).toBe(true);
    expect(changed([...POINTS, gh('fikc-4', 11, 9, 145.2, 35.5)], visit(POINTS))).toBe(true);
  });

  it('nowy wiek, wzrost albo masa punktu → zmiana', () => {
    expect(changed([POINTS[0], { ...POINTS[1], ageMonths: 4 }, POINTS[2]], visit(POINTS))).toBe(true);
    expect(changed([POINTS[0], { ...POINTS[1], height: 143 }, POINTS[2]], visit(POINTS))).toBe(true);
    expect(changed([POINTS[0], { ...POINTS[1], weight: 34.5 }, POINTS[2]], visit(POINTS))).toBe(true);
  });

  it('zmiana dawki, preparatu, IGF-1 albo rodzaju punktu nie zmienia luster → bez zmiany', () => {
    const edited = { ...POINTS[1], dose: 0.035, drug: 'Genotropin 12 mg', igf1: 310, type: 'end' };
    expect(changed([POINTS[0], edited, POINTS[2]], visit(POINTS))).toBe(false);
  });

  it('nieznana lista do zapisu → bez zmiany (dotychczasowa ścieżka)', () => {
    expect(changed(undefined, visit(POINTS))).toBe(false);
    expect(changed(null, visit(POINTS))).toBe(false);
  });

  it('odtworzona wizyta bez listy punktów: pusta lista → bez zmiany, punkt → zmiana', () => {
    expect(changed([], { user: {} })).toBe(false);
    expect(changed([POINTS[0]], { user: {} })).toBe(true);
  });

  it('uszkodzone wpisy listy (nie obiekty) nie liczą się jako punkty', () => {
    expect(changed([null, ...POINTS, 7], visit(POINTS))).toBe(false);
    expect(changed(POINTS, visit([...POINTS, 'uszkodzony']))).toBe(false);
  });
});
