import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WIEK-PO-ZMIANIE-DATY (decyzja właściciela 2026-12-29). Dane fikcyjne.
const uid = n => `m-0000000${n}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const pomiar = (ageMonths, height, weight, dateISO, id) => ({ ageMonths, ageYears: ageMonths / 12, height, weight,
  ...(dateISO ? { dateISO } : {}), ...(id ? { uid: id } : {}) });

function moduly() {
  const win = {};
  loadBrowserScript('vilda_dob_age.js', win);
  loadBrowserScript('vilda_visit_context.js', win);
  return win;
}
function zapis(zmiany = {}) {
  return { name: 'Fikcyjny Kontrolny',
    user: { firstName: 'Kontrolny', lastName: 'Fikcyjny', sex: 'M', dobISO: '2015-06-15', age: 10, ageMonths: 6, height: 140, weight: 40, measuredAtISO: '2025-12-15' },
    advanced: { data: { currentAgeMonths: 126, measurements: [pomiar(114, 134, 35, '2024-12-15', uid(1))] } }, ...zmiany };
}
// Funkcja produkcyjna, którą nowa wizyta bierze dane z poprzedniej wizyty i z kartoteki.
function szkic(payload, dobISO, win = moduly()) {
  const przed = JSON.stringify(payload);
  const draft = win.VildaVisitContext.profileDraft(payload, { user: { ...payload.user, dobISO } });
  expect(JSON.stringify(payload)).toBe(przed); // zapisana wizyta bez zmian
  return { draft, wynik: win.VildaVisitContext.ageRecalculation?.(draft) ?? null, win };
}
const miesiace = draft => draft.advanced.data.measurements.map(m => m.ageMonths);

describe('P-WIEK-PO-ZMIANIE-DATY — nowa wizyta po zmianie daty w kartotece', () => {
  it.each([
    // stara data, nowa data, wiek wizyty z 15.12.2025, wiek wiersza z 15.12.2024
    ['2015-06-15', '2014-06-15', [11, 6], 126],
    ['2014-06-15', '2015-06-15', [10, 6], 114],
    [undefined, '2014-06-15', [11, 6], 126],
    ['2015-06-15', '2015-06-16', [10, 5], 113],
  ])('%s → %s: wiek z dnia pomiaru', (stara, nowa, wizyta, wiersz) => {
    const p = zapis();
    if (stara === '2014-06-15') { p.user.age = 11; p.advanced.data.measurements[0].ageMonths = 126; p.advanced.data.measurements[0].ageYears = 10.5; }
    if (stara) p.user.dobISO = stara; else delete p.user.dobISO;
    const { draft, wynik } = szkic(p, nowa);
    expect([draft.user.age, draft.user.ageMonths]).toEqual(wizyta);
    expect(draft.advanced.data.measurements[0]).toEqual({ ...p.advanced.data.measurements[0], ageMonths: wiersz, ageYears: wiersz / 12 });
    expect(wynik).toMatchObject({ przeliczone: 2, bezDnia: 0, przedUrodzeniem: 0, punktyGh: 0 });
  });

  it('ta sama data nie zmienia niczego, także wieku niezgodnego z dniem', () => {
    const p = zapis(); p.advanced.data.measurements[0].ageMonths = 100;
    const { draft, wynik } = szkic(p, '2015-06-15');
    expect(miesiace(draft)).toEqual([100]);
    expect(wynik).toBeNull();
  });

  it('pomiar bez dnia zostaje i jest zgłoszony do sprawdzenia', () => {
    const p = zapis(); p.advanced.data.measurements.unshift(pomiar(102, 128, 30));
    const { draft, wynik, win } = szkic(p, '2014-06-15');
    expect(miesiace(draft)).toEqual([102, 126]);
    expect(wynik).toMatchObject({ przeliczone: 2, bezDnia: 1 });
    expect(win.VildaDobAge.measurementNotice(wynik)).toEqual({
      info: 'Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia 15-06-2014. Liczba pomiarów: 2. Sprawdź wyniki.',
      check: 'Sprawdź wiek przy pomiarach bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.' });
  });

  it('pomiar sprzed urodzenia nie dostaje wieku', () => {
    const p = zapis();
    const { draft, wynik, win } = szkic(p, '2025-01-10');
    expect(miesiace(draft)).toEqual([114]);
    expect([draft.user.age, draft.user.ageMonths]).toEqual([0, 11]);
    expect(wynik).toMatchObject({ przeliczone: 1, przedUrodzeniem: 1 });
    expect(win.VildaDobAge.measurementNotice(wynik).check).toBe(
      'Dzień pomiaru jest wcześniejszy niż data urodzenia (liczba pomiarów: 1). Wieku nie przeliczono. Sprawdź obie daty.');
  });

  it('kopia w spożyciu idzie za pomiarem, także bez własnego dnia, i nie liczy się drugi raz', () => {
    const p = zapis({ intake: { estKcalPerDay: 1500, history: [pomiar(114, 134, 35), pomiar(126, 140, 40), pomiar(90, 121, 25, '2022-12-15')] } });
    const { draft, wynik } = szkic(p, '2014-06-15');
    expect(draft.intake.history.map(m => m.ageMonths)).toEqual([126, 138, 102]);
    expect(wynik).toMatchObject({ przeliczone: 3, bezDnia: 0 });
  });

  it('dwa pomiary z jednego miesiąca wieku zostają osobne', () => {
    const p = zapis(); p.advanced.data.measurements = [pomiar(114, 134, 35, '2024-12-20', uid(1)), pomiar(114, 134, 35, '2025-01-10', uid(2))];
    const { draft } = szkic(p, '2014-06-25');
    expect(draft.advanced.data.measurements.map(m => [m.uid, m.ageMonths])).toEqual([[uid(1), 125], [uid(2), 126]]);
  });

  it('przejście przez 24 i 216 miesięcy: wiek po właściwej stronie granicy siatki', () => {
    const p = zapis(); p.advanced.data.measurements = [pomiar(23, 86, 12, '2017-06-14', uid(1)), pomiar(215, 178, 70, '2033-06-14', uid(2))];
    expect(miesiace(szkic(p, '2015-06-14').draft)).toEqual([24, 216]);
  });

  it('wiek kostny zostaje; kontekst wskazuje to samo badanie w nowym wieku metrykalnym', () => {
    const p = zapis(); p.advanced.data.measurements[0].boneAgeYears = 9;
    p.advanced.boneAgeContext = { version: 1, current: { years: 10, atAgeMonths: 126, source: 'measured', id: 'b' },
      last: { years: 9, atAgeMonths: 114, dateISO: '2024-12-15', source: 'history' },
      undated: [{ years: 9, atAgeMonths: 114, copies: [{ uid: uid(1), atAgeMonths: 114 }], first: [], named: [] }] };
    const { draft } = szkic(p, '2014-06-15');
    expect(draft.advanced.data.measurements[0].boneAgeYears).toBe(9);
    expect(draft.advanced.boneAgeContext).toEqual({ version: 1, current: { years: 10, atAgeMonths: 138, source: 'measured', id: 'b' },
      last: { years: 9, atAgeMonths: 126, dateISO: '2024-12-15', source: 'history' },
      undated: [{ years: 9, atAgeMonths: 126, copies: [{ uid: uid(1), atAgeMonths: 126 }], first: [], named: [] }] });
  });

  it('punkty GH z dniem zmieniają wiek razem ze swoim wierszem', () => {
    const p = zapis({ ghTherapyPoints: [
      { id: 'g1', type: 'start', ageYears: 8, ageMonths: 6, height: 128, weight: 30, dateISO: '2023-12-15' },
      { id: 'g2', type: 'continue', ageYears: 9, ageMonths: 6, height: 134, weight: 35, dateISO: '2024-12-15', measurementUid: uid(1) }] });
    const { draft, wynik } = szkic(p, '2014-06-15');
    expect(draft.ghTherapyPoints.map(g => [g.id, g.ageYears, g.ageMonths])).toEqual([['g1', 9, 6], ['g2', 10, 6]]);
    expect(miesiace(draft)).toEqual([126]);
    expect(wynik).toMatchObject({ przeliczone: 3, punktyGh: 0 });
  });

  it('punkt GH bez dnia wstrzymuje wszystkie punkty i ich wiersze', () => {
    const p = zapis({ ghTherapyPoints: [
      { id: 'g1', type: 'start', ageYears: 8, ageMonths: 6, height: 128, weight: 30 },
      { id: 'g2', type: 'continue', ageYears: 9, ageMonths: 6, height: 134, weight: 35, dateISO: '2024-12-15', measurementUid: uid(1) }] });
    const { draft, wynik, win } = szkic(p, '2014-06-15');
    expect(draft.ghTherapyPoints).toEqual(p.ghTherapyPoints);
    expect(miesiace(draft)).toEqual([114]);
    expect(wynik).toMatchObject({ przeliczone: 1, bezDnia: 0, punktyGh: 2 });
    expect(win.VildaDobAge.measurementNotice(wynik).check).toBe('Nie przeliczono wieku w punktach leczenia GH (liczba: 2). Sprawdź go.');
  });

  it('strona bez modułu daty urodzenia tworzy szkic jak dotąd', () => {
    const win = {}; loadBrowserScript('vilda_visit_context.js', win);
    const { draft, wynik } = szkic(zapis(), '2014-06-15', win);
    expect(miesiace(draft)).toEqual([114]);
    expect(wynik).toBeNull();
  });
});
