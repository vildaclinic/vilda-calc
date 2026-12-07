import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela A, 2026-12-07): wiek w nagłówku telefonu.
// Od 2 lat „13 l.”, poniżej 2 lat „18 mies.”, poniżej miesiąca „3 tyg.”. Okienko i okno
// zmiany pacjenta podają pełny wiek („12 lat 8 mies.”). Wiek liczy produkcyjna funkcja
// ageFromDobISO (ukończone pełne miesiące). Daty fikcyjne.

function modul() {
  const win = {};
  loadBrowserScript('vilda_dob_age.js', win);
  return win.VildaDobAge;
}

const DZIS = new Date(2026, 11, 7);

describe('krótki wiek w nagłówku', () => {
  const D = modul();
  const krotki = iso => D.describeAgeShort(D.ageFromDobISO(iso, DZIS));
  const etykieta = iso => D.describeAgeLabel(D.ageFromDobISO(iso, DZIS));

  it('od 2 lat podaje same lata', () => {
    expect(krotki('2013-11-03')).toBe('13 l.');
    expect(krotki('2024-12-07')).toBe('2 l.');
    expect(krotki('1980-01-01')).toBe('46 l.');
  });

  it('poniżej 2 lat podaje miesiące', () => {
    expect(krotki('2024-12-08')).toBe('23 mies.');
    expect(krotki('2025-06-07')).toBe('18 mies.');
    expect(krotki('2026-05-01')).toBe('7 mies.');
    expect(krotki('2026-11-07')).toBe('1 mies.');
  });

  it('poniżej miesiąca podaje tygodnie, a w pierwszym tygodniu dni', () => {
    expect(krotki('2026-11-16')).toBe('3 tyg.');
    expect(krotki('2026-11-30')).toBe('1 tyg.');
    expect(krotki('2026-12-02')).toBe('5 dni');
    expect(krotki('2026-12-06')).toBe('1 dzień');
    expect(krotki('2026-12-07')).toBe('0 dni');
  });

  it('nie podaje wieku dla daty z przyszłości ani błędnej', () => {
    expect(D.describeAgeShort(D.ageFromDobISO('2027-01-01', DZIS))).toBe('');
    expect(D.describeAgeShort(D.ageFromDobISO('07.12.2026', DZIS))).toBe('');
    expect(D.describeAgeLabel(null)).toBe('');
  });

  it('pełny wiek w okienku i oknie zmiany pacjenta', () => {
    expect(etykieta('2014-03-12')).toBe('12 lat 8 mies.');
    expect(etykieta('2013-12-07')).toBe('13 lat');
    expect(etykieta('2025-12-01')).toBe('1 rok');
    expect(etykieta('2023-10-07')).toBe('3 lata 2 mies.');
    expect(etykieta('1980-01-01')).toBe('46 lat');
    expect(etykieta('2026-05-01')).toBe('7 mies.');
    expect(etykieta('2026-11-16')).toBe('3 tygodnie');
  });
});
