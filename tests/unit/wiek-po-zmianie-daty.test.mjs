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

  it.each([
    // wiek pomiaru z 15.12.2024 (z dnia i daty wynika 114), czy aplikacja prosi o sprawdzenie
    [114, false], [113, false], [115, false], [116, true], [100, true],
  ])('ta sama data nie zmienia niczego; wiek %i mies. niezgodny z dniem jest zgłoszony: %s', (ageMonths, prosba) => {
    const p = zapis({ bisphosTherapyPoints: [{ id: 'b', type: 'start', ageYears: Math.floor(ageMonths / 12), ageMonths: ageMonths % 12, weight: 35, dateISO: '2024-12-15' }] });
    p.advanced.data.measurements[0].ageMonths = ageMonths;
    p.intake = { history: [pomiar(ageMonths, 134, 35, null, uid(1))] };
    const { draft, wynik, win } = szkic(p, '2015-06-15');
    expect(miesiace(draft)).toEqual([ageMonths]);
    expect(draft.bisphosTherapyPoints).toEqual(p.bisphosTherapyPoints);
    if (!prosba) return expect(wynik).toBeNull();
    // Masa w punkcie i w pomiarze to dwa zapisy: punkt bez wzrostu nie jest kopią pomiaru.
    expect(wynik).toMatchObject({ niezgodne: 1, niezgodnePunkty: 1, przeliczone: 0, bezDnia: 0 });
    expect(win.VildaDobAge.measurementNotice(wynik)).toEqual({ info: '',
      check: 'Wiek przy pomiarach z podanym dniem nie zgadza się z datą urodzenia (liczba: 1). Aplikacja go nie zmieniła. Aby policzyć go od nowa, wybierz ponownie dzień pomiaru w „Dane i pomiary”. '
        + 'Wiek w punktach leczenia nie zgadza się z ich dniem i datą urodzenia (liczba: 1). Aplikacja go nie zmieniła. Sprawdź go.' });
    // Prośba nie może uruchomić przeliczenia punktów otyłości.
    const otylosc = [{ id: 'o', type: 'start', ageYears: 5, ageMonths: 0, weight: 35, height: 134, dateISO: '2024-12-15' }];
    expect(win.VildaDobAge.recalculateObesityPoints(otylosc, wynik, { stan: { maDziennik: false } })).toEqual({ points: otylosc, summary: wynik });
  });

  it('dwa punkty GH, które weszłyby w jeden miesiąc wieku, zostają razem', () => {
    // 114 i 115 mies. od 15.06.2015; od 20.06.2014 oba dni dają 126.
    const gh = [['g1', 9, 6, '2024-12-20'], ['g2', 9, 7, '2025-01-19']].map(([id, ageYears, ageMonths, dateISO]) => ({ id, type: 'continue', ageYears, ageMonths, height: 134, weight: 35, dateISO }));
    const { draft, wynik } = szkic(zapis({ ghTherapyPoints: gh }), '2014-06-20');
    expect(draft.ghTherapyPoints).toEqual(gh);
    expect(wynik).toMatchObject({ punktyGh: 2 });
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

  it.each([null, 114])('kontekst wieku kostnego zapisanej wizyty zostaje bez zmian (badanie w wieku %s)', atAgeMonths => {
    const p = zapis(), wskazanie = () => ({ uid: uid(1), atAgeMonths: 114 });
    p.advanced.boneAgeContext = { version: 1, current: null, last: null,
      undated: [{ years: 9, atAgeMonths, copies: [wskazanie()], first: [wskazanie()], named: [wskazanie()] }] };
    const przed = structuredClone(p), { draft } = szkic(p, '2014-06-15');
    expect(p).toEqual(przed);
    const [po] = draft.advanced.boneAgeContext.undated;
    expect([po.copies, po.first, po.named].map(lista => lista[0].atAgeMonths)).toEqual([126, 126, 126]);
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

  // Każde leczenie osobno: wszystkie jego punkty albo żaden (decyzja właściciela 2026-12-29).
  const otylosc = (dzien2 = '2025-06-15') => [
    { id: 'o1', type: 'start', ageYears: 9, ageMonths: 6, weight: 50, height: 134, dateISO: '2024-12-15', drug: 'Saxenda', dose: '0,6 mg' },
    { id: 'o2', type: 'continue', ageYears: 10, ageMonths: 0, weight: 48, height: 137, dateISO: dzien2 }];
  const bisfosfoniany = (dzien2 = '2025-07-10') => [
    { id: 'b1', type: 'start', ageYears: 10, ageMonths: 0, weight: 37, dateISO: '2025-06-20', dosePerKg: 1, cycleDays: 3 },
    { id: 'b2', type: 'continue', ageYears: 10, ageMonths: 0, weight: 37, dateISO: dzien2, dosePerKg: 1, cycleDays: 3 }];
  const wieki = punkty => punkty.map(p => p.ageYears + ';' + p.ageMonths);
  const bezDziennika = { lustro: null, stan: { maDziennik: false } };

  it('punkty bisfosfonianów z dniem dostają nowy wiek; dwa mogą wejść w jeden miesiąc', () => {
    const p = zapis({ bisphosTherapyPoints: bisfosfoniany() });
    const { draft, wynik } = szkic(p, '2014-06-15');
    expect(draft.bisphosTherapyPoints).toEqual(p.bisphosTherapyPoints.map(b => ({ ...b, ageYears: 11 })));
    expect(wynik).toMatchObject({ przeliczone: 4, punktyBisfosfonianow: 0 });
    expect(wieki(szkic(p, '2014-06-25').draft.bisphosTherapyPoints)).toEqual(['10;11', '11;0']);
    p.bisphosTherapyPoints[0].ageYears = 9; p.bisphosTherapyPoints[0].ageMonths = 11;
    expect(wieki(szkic(p, '2014-06-15').draft.bisphosTherapyPoints)).toEqual(['11;0', '11;0']);
  });

  it.each(['', '2014-01-01'])('punkt bisfosfonianów z dniem „%s” zatrzymuje swoje leczenie, ale nie GH', dzien => {
    const p = zapis({ bisphosTherapyPoints: bisfosfoniany(dzien),
      ghTherapyPoints: [{ id: 'g1', type: 'start', ageYears: 8, ageMonths: 6, height: 128, weight: 30, dateISO: '2023-12-15' }] });
    const { draft, wynik, win } = szkic(p, '2014-06-15');
    expect(draft.bisphosTherapyPoints).toEqual(p.bisphosTherapyPoints);
    expect(wieki(draft.ghTherapyPoints)).toEqual(['9;6']);
    expect(win.VildaDobAge.measurementNotice(wynik).check).toBe('Nie przeliczono wieku w punktach leczenia bisfosfonianami (liczba: 2). Sprawdź go.');
  });

  it('punkty otyłości z dniem dostają nowy wiek, gdy pacjent nie ma dziennika', () => {
    const p = zapis({ obesityTherapyPoints: otylosc() });
    const { draft, wynik, win } = szkic(p, '2014-06-15');
    const po = win.VildaDobAge.recalculateObesityPoints(draft.obesityTherapyPoints, wynik, bezDziennika);
    expect(po.points).toEqual([{ ...p.obesityTherapyPoints[0], ageYears: 10 }, { ...p.obesityTherapyPoints[1], ageYears: 11 }]);
    // Dzień 15.12.2024 ma już wiersz pomiaru, więc liczy się raz.
    expect(po.summary).toMatchObject({ przeliczone: 3, punktyOtylosci: 0 });
    expect(draft.obesityTherapyPoints).toEqual(p.obesityTherapyPoints);
  });

  it.each([
    ['punkt bez dnia', otylosc(''), bezDziennika],
    ['wpis dziennika na liście', otylosc().map(o => ({ ...o, dziennik: { versionId: 'w' } })), bezDziennika],
    ['pacjent z dziennikiem', otylosc(), { lustro: otylosc(), stan: { maDziennik: true } }],
    ['nieodczytany dziennik', otylosc(), null],
  ])('%s: punkty otyłości zostają wszystkie', (_nazwa, punkty, odczyt) => {
    const { draft, wynik, win } = szkic(zapis({ obesityTherapyPoints: punkty, bisphosTherapyPoints: bisfosfoniany() }), '2014-06-15');
    const po = win.VildaDobAge.recalculateObesityPoints(draft.obesityTherapyPoints, wynik, odczyt);
    expect(po.points).toEqual(punkty);
    expect(wieki(draft.bisphosTherapyPoints)).toEqual(['11;0', '11;0']);
    expect(win.VildaDobAge.measurementNotice(po.summary).check).toBe('Nie przeliczono wieku w punktach leczenia otyłości (liczba: 2). Sprawdź go.');
  });

  it('dziennik z wiekiem zgodnym z nową datą nie daje ostrzeżenia', () => {
    const { wynik, win } = szkic(zapis({ obesityTherapyPoints: otylosc() }), '2014-06-15');
    const zgodne = otylosc().map(o => ({ ...o, ageYears: o.ageYears + 1, dziennik: { versionId: 'w' } }));
    expect(win.VildaDobAge.recalculateObesityPoints(zgodne, wynik, { lustro: zgodne, stan: { maDziennik: true } }).summary.punktyOtylosci).toBe(0);
  });

  it.each([
    // dzień wizyty potwierdzony, zapisana data i wiek → wiek w nowej wizycie, liczba pomiarów bez dnia
    ['explicit', '2015-06-15', [10, 6], [11, 6], 0],
    ['explicit', undefined, [11, 0], [11, 6], 0],
    ['explicit', '2015-06-15', [10, 2], [10, 2], 1],
    ['legacy-inferred', '2015-06-15', [10, 6], [10, 6], 1],
  ])('wizyta bez dnia pomiaru, dzień wizyty %s, data %s, wiek %j → %j', (origin, dobISO, wiek, oczekiwany, bezDnia) => {
    const p = zapis({ visit: { origin, clinicalDateISO: '2025-12-15' } });
    delete p.user.measuredAtISO;
    Object.assign(p.user, { dobISO, age: wiek[0], ageMonths: wiek[1] });
    const { draft, wynik } = szkic(p, '2014-06-15');
    expect([draft.user.age, draft.user.ageMonths]).toEqual(oczekiwany);
    expect(draft.user.measuredAtISO).toBeUndefined();
    expect(wynik).toMatchObject({ bezDnia });
  });

  it('kopia bez identyfikatora i dnia zmienia wiek tylko przy jednoznacznym dopasowaniu', () => {
    const dwa = (dzienA, dzienB) => {
      const p = zapis();
      p.advanced.data.measurements = [pomiar(114, 134, 35, dzienA, uid(1)), pomiar(114, 134, 35, dzienB, uid(2))];
      p.intake = { history: [pomiar(114, 134, 35)] };
      return szkic(p, '2014-06-20');
    };
    // 1.01 i 20.12: od nowej daty to 126 i 126 mies.; 16.12 i 20.12: 125 i 126 mies.
    expect(dwa('2025-01-01', '2024-12-20').draft.intake.history[0].ageMonths).toBe(126);
    const rozne = dwa('2024-12-16', '2024-12-20');
    expect(miesiace(rozne.draft)).toEqual([125, 126]);
    expect(rozne.draft.intake.history[0].ageMonths).toBe(114);
    expect(rozne.wynik).toMatchObject({ bezDnia: 1 });
    // Dwie takie same kopie jednego pomiaru: nie wiadomo, która nią jest.
    const p = zapis({ intake: { history: [pomiar(114, 134, 35), pomiar(114, 134, 35)] } });
    const { draft, wynik } = szkic(p, '2014-06-15');
    expect(draft.intake.history.map(m => m.ageMonths)).toEqual([114, 114]);
    expect(wynik).toMatchObject({ bezDnia: 2 });
  });

  it('strona bez modułu daty urodzenia tworzy szkic jak dotąd', () => {
    const win = {}; loadBrowserScript('vilda_visit_context.js', win);
    const { draft, wynik } = szkic(zapis(), '2014-06-15', win);
    expect(miesiace(draft)).toEqual([114]);
    expect(wynik).toBeNull();
  });
});

describe('monitor bisfosfonianów', () => {
  it('ogłasza zmianę listy punktów, żeby prośba o ich wiek mogła zgasnąć', () => {
    const document = new EventTarget(), zdarzenia = [];
    document.readyState = 'complete';
    document.getElementById = () => null;
    document.addEventListener('vilda:therapy-points-changed', e => zdarzenia.push([e.detail.source, win.bisphosTherapyPoints.length]));
    const win = { document, addEventListener() {}, sessionStorage: { getItem: () => null } };
    const bylo = globalThis.document;
    globalThis.document = document;
    try {
      loadBrowserScript('bisphos_therapy_monitor.js', win);
      win.bisphosTherapyMonitorSetPoints([{ id: 'b1' }]);
      win.bisphosTherapyMonitorSetPoints([]);
    } finally { globalThis.document = bylo; }
    expect(zdarzenia).toEqual([['bisphos', 1], ['bisphos', 0]]);
  });
});
