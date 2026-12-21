import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const T = loadBrowserScript('vilda_tempo_wzrastania.js', {}).VildaTempoWzrastania;
const point = (ageMonths, height, dateISO, uid) => ({ ageMonths, height, dateISO, uid });
const mar = Object.freeze(point(127, 141, '2026-03-16', 'm-mar'));
const dec = Object.freeze(point(136, 149, '2026-12-18', 'm-dec'));
const first = Object.freeze(point(133, 146, '2026-09-11', 'm-sep-11'));
const second = Object.freeze(point(133, 147, '2026-09-24', 'm-sep-24'));

describe('Wspólny odstęp pomiarów i tempo wzrastania', () => {
  it('odstęp bez wzrostu, np. przy zmianie samej masy, wymaga prawdziwego dnia albo wieku', () => {
    expect(T.odstep({ measuredAtISO: mar.dateISO }, { dateISO: dec.dateISO })).toMatchObject({ gapDays: 277 });
    expect(T.odstep({ dateISO: '2026-02-29', ageYears: 10 }, dec)).toBeNull();
    expect(T.odstep({ ageYears: 10.25 }, { ageYears: 11 })).toEqual({ metoda: 'wiek', gapM: 9, gapDays: null });
    expect(T.odstep(undefined, dec)).toBeNull();
  });

  it('tabela liczy między sąsiadami i zachowuje tożsamość obserwacji GH', () => {
    const a = { ...mar, uid: undefined, ghId: 'abc-1', measurementUid: 'm-mar' };
    const b = { ...dec, uid: undefined, ghId: 'abc-2' };
    expect(T.odcinekWiersza([a, b], 1)).toMatchObject({ gapDays: 277, para: { od: mar, do: { uid: 'gh-abc-2' } } });
    expect(T.odcinekWiersza([a, { ...first, height: null }, b], 2)).toBeNull();
    expect(T.odcinekWiersza([a, first, { ...second, dateISO: null }, b], 1)).toBeNull();
    expect(T.odcinekWiersza([a, first, second, b], 2)).toMatchObject({ gapDays: 13, krotki: true });
  });

  it('16 marca – 18 grudnia. Ta sama para na karcie, w historii i w ocenie rocznej', () => {
    const history = Object.freeze([second, mar, first]);
    const annual = T.policz(history, dec, 'F');
    const previous = T.ostatniOdcinek(history, dec, { krotki: true });
    const segment = T.odcinek(mar, dec);
    for (const result of [annual, previous, segment]) {
      expect(result).toMatchObject({ wersja: '2', metoda: 'dni', gapDays: 277, para: { od: mar, do: dec } });
      expect(result.cmPerYear).toBeCloseTo(10.5487364621, 8);
      expect(T.opisPary(result)).toBe('16.03.2026 – 18.12.2026 · 277 dni');
    }
    expect(annual.wiekSrodekMies).toBe(131.5);
    expect(T.formatuj(annual)).toMatchObject({ wartosc: '10,5 cm/rok', opisPary: T.opisPary(previous) });
    expect(T.ostatniOdcinek(history, dec, { minMies: 0 })).toMatchObject({
      para: { od: second }, gapDays: 85, krotki: true
    });
  });

  it('korekta samego dnia przy tym samym wieku wpływa na obliczenie także po odtworzeniu', () => {
    const moved = { ...mar, dateISO: '2026-03-23' };
    const annual = T.policz([moved], dec, 'F');
    expect(annual.gapDays).toBe(270);
    expect(T.formatuj(annual).wartosc).toBe('10,8 cm/rok');
    expect(T.opisPary(JSON.parse(JSON.stringify(annual)))).toContain('23.03.2026');
    expect(T.policz([mar], { ...dec, dateISO: undefined, measuredAtISO: dec.dateISO }, 'F').gapDays).toBe(277);
  });

  it('remis przy progu sześciu miesięcy pozostaje nierozstrzygnięty po sprawdzeniu okna', () => {
    const both = [point(130, 144, '2026-06-24', 'a'), point(130, 143, null, 'b')];
    expect(T.policz(both, dec, 'F')).toBeNull();
    expect(T.ostatniOdcinek(both, dec)).toBeNull();
    expect(T.ostatniOdcinek(both, dec, { minDni: 180 })).toBeNull();
  });

  it('bez obu dat liczy wyłącznie wg wieku i zachowuje identyfikatory źródeł', () => {
    const missing = { ...mar, dateISO: '', savedAtISO: mar.dateISO, clinicalDateISO: mar.dateISO, timestampISO: mar.dateISO };
    const v = T.policz([missing], dec, 'F');
    expect(v).toMatchObject({ metoda: 'wiek', gapDays: null, gapM: 9, para: { od: { uid: mar.uid } } });
    expect(T.formatuj(v)).toMatchObject({ wartosc: '10,7 cm/rok', opisPary: 'wg wieku · 10 lat 7 mies. – 11 lat 4 mies.' });
    expect(T.odcinek({ height: 141 }, dec)).toBeNull();
    expect(T.opisPary(null)).toBe('');
  });

  it('nie zakłada dat, nie zamienia dnia z godziną i nie liczy tego samego pomiaru dwa razy', () => {
    expect(T.odcinek({ ...mar, dateISO: '2026-02-29' }, dec)).toBeNull();
    expect(T.odcinek({ ...mar, dateISO: '2026-03-16T00:00:00Z' }, dec)).toBeNull();
    expect(T.odcinek(mar, { ...dec, dateISO: mar.dateISO }).cmPerYear).toBeNull();
    expect(T.odcinek(dec, mar).cmPerYear).toBeNull();
    expect(T.odcinek(mar, { ...dec, uid: mar.uid }).cmPerYear).toBeNull();
    expect(T.odcinek({ height: null, dateISO: mar.dateISO }, dec)).toBeNull();
    expect(T.policz([mar, mar], dec, 'F').gapDays).toBe(277);
    expect(T.policz([mar, { ...mar, height: 145 }], dec, 'F')).toBeNull();
    expect(T.policz([mar], { ...dec, height: 0 }, 'F')).toBeNull();
  });
});

describe('Kolejność i dobór porównania', () => {
  it('w tym samym miesiącu rozróżnia daty, także gdy wiek w miesiącach się nie zmienił', () => {
    const series = Object.freeze([second, first, mar]);
    expect(T.uporzadkuj(series)).toEqual([mar, first, second]);
    expect(T.odcinki(series).map(item => item.gapDays)).toEqual([179, 13]);
    expect(T.odcinek(first, second)).toMatchObject({ gapDays: 13, krotki: true });
    expect(T.ostatniOdcinek([first], second)).toBeNull();
    expect(T.ostatniOdcinek([first], second, { krotki: true }).gapDays).toBe(13);
    const sameAge = point(133, 146.5, null, 'm-unknown');
    expect(T.ostatniOdcinek([first, sameAge], second, { krotki: true })).toBeNull();
    expect(T.ostatniOdcinek([sameAge, first], second, { minMies: 0 })).toBeNull();
    expect(T.ostatniOdcinek([second, first], second, { krotki: true }).gapDays).toBe(13);
    expect(T.ostatniOdcinek([second, first], dec, { minMies: 0 }).para.od).toEqual(second);
  });

  it('odrębne pomiary bez ustalonej kolejności nie dają przypadkowej pary automatycznej', () => {
    const end = point(145, 153, '2027-09-12', 'm-next');
    const a = { ...first, dateISO: null }, b = { ...second, dateISO: null };
    for (const rows of [[a, b], [b, a], [first, b], [a, { ...a, uid: 'other' }], [first, { ...second, dateISO: first.dateISO }]]) {
      expect(T.policz(rows, end, 'M')).toBeNull();
      expect(T.ostatniOdcinek(rows, end)).toBeNull();
      expect(T.odcinek(rows[0], rows[1]).cmPerYear).toBeNull();
    }
    expect(T.policz([first, second], end, 'M').para.od).toEqual(first);
    expect(T.policz([second, first], end, 'M').para.od).toEqual(first);
    expect(T.ostatniOdcinek([second, first], end).para.od).toEqual(second);
  });
});

describe('Okna kalendarzowe i czas w dniach', () => {
  it.each([
    ['2026-01-10', '2026-07-10', 181, 6],
    ['2026-07-10', '2027-01-10', 184, 6],
    ['2024-02-29', '2025-03-01', 366, 12],
    ['2025-08-31', '2026-03-01', 182, 6],
    ['2023-03-26', '2024-03-26', 366, 12],
    ['2025-05-01', '2026-08-01', 457, 15]
  ])('od %s do %s próg stosuje się według kalendarza', (a, b, days, months) => {
    const start = point(96, 130, a);
    const end = point(96 + months, 135, b);
    const velocity = T.policz([start], end, 'F');
    expect(velocity).toMatchObject({ gapDays: days, gapM: months, usedLastYear: true });
    expect(T.odcinek(start, end).krotki).toBe(false);
    expect(T.odcinek(start, end).cmPerYear).toBe(velocity.cmPerYear);
  });

  it('doba przed ukończeniem 6 miesięcy i dzień po upływie 15 miesięcy', () => {
    const start = point(96, 130, '2025-08-31');
    expect(T.policz([start], point(102, 132, '2026-02-28'), 'M')).toBeNull();
    const result = T.policz([start], point(112, 132, '2026-12-02'), 'M');
    expect(result.usedLastYear).toBe(false);
    expect(result.alarm).toBe(false);
    expect(T.formatuj(result).odstep).toBe('z okresu ponad 15 mies.');
  });

  it.each([179, 180, 181, 182, 183])('dla warunku 180 dni odstęp %i dni rozstrzyga bez przeliczania na miesiące', days => {
    const a = point(120, 139, '2026-01-01');
    const b = point(126, 142, new Date(Date.UTC(2026, 0, days + 1)).toISOString().slice(0, 10));
    const v = T.ostatniOdcinek([a], b, { minDni: 180, krotki: true });
    expect(v.gapDays).toBe(days);
    expect(v.krotki).toBe(days < 180);
    expect(!!T.ostatniOdcinek([a], b, { minDni: 180 })).toBe(days >= 180);
    expect(!!T.ostatniOdcinek([a], b)).toBe(days >= 181);
  });
});
