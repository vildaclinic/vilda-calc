// Decyzje WK 4 i L 8 (właściciel, 2026-12-12; makieta etapu 4c, plansze WK7–WK13): punkty leczenia GH w jednym wieku
// (ostrzeżenie, dopisek „ten sam wiek”, „Połącz punkty z {wiek}”) oraz „Edytuj” Włączenia na Kontynuację w kursie z innymi
// punktami. Funkcje czyste VildaGhPunktyKarta.model i reguła VildaGhPunkty.sprawdzZmiane na prawdziwych plikach. Dane
// wyłącznie FIKCYJNE. Okno, zapis i ponowne otwarcie sprawdza tests/e2e/gh-punkty-jeden-wiek.spec.mjs.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const PLIKI = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js'];
function okno() {
  const w = {
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener: () => {} },
    addEventListener: () => {},
  };
  for (const plik of PLIKI) loadBrowserScript(plik, w);
  loadBrowserScript('vilda_gh_punkty_karta.js', w);
  return w;
}
const w = okno();
const M = w.VildaGhPunktyKarta.model, A = w.VildaGhPunkty, T = M.TEKSTY;
function modelZDecyzja(klucz, wartosc) {
  const zrodlo = fs.readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8');
  const linia = new RegExp(`(\\n {4}${klucz}: )(true|false)`);
  if (!linia.test(zrodlo)) throw new Error('brak przełącznika ' + klucz);
  const x = okno();
  delete x.VildaGhPunktyKarta;
  new Function('window', 'globalThis', zrodlo.replace(linia, `$1${wartosc}`))(x, x);
  return x.VildaGhPunktyKarta.model;
}
const zamroz = (L) => Object.freeze(L.map((p) => Object.freeze({ ...p })));
const punkt = (id, type, ageYears, ageMonths, weight, height, mgDobe, extra = {}) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgDobe / weight, doseUnit: 'mg/kg/d', drug: 'Genotropin 12 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mgDobe, ...extra });
const pomiar = (lata, miesiace, wzrost = 133, masa = 28.5) => M.pomiarZSnapshotu({ user: { age: lata, ageMonths: miesiace, height: wzrost, weight: masa } });
const wiazanie = Object.freeze({ visitContext: { version: 1, visitId: 'fikc-wizyta', clinicalDateISO: '2026-12-12' } });

// Makieta WK7–WK9: para zapisana w DocPro przed #1261 — Kontynuacja i Włączenie w 10 l. 0 mies. (inny preparat i dawka).
const PARA = zamroz([punkt('fikc-k8', 'continue', 8, 6, 23, 121, 0.6), punkt('fikc-wk4-k', 'continue', 10, 0, 27.0, 130.0, 0.9),
  punkt('fikc-wk4-w', 'start', 10, 0, 26.8, 129.6, 0.6, { drug: 'Omnitrope 10 mg' })]);
// Makieta WK10–WK11 (L 8): pacjent przeniesiony — Karta zapisała Włączenie w 10 l. 0 mies., wcześniej dwie Kontynuacje.
const L8 = zamroz([punkt('fikc-l8-1', 'continue', 8, 5, 22.0, 120.5, 0.65), punkt('fikc-l8-2', 'continue', 9, 5, 24.5, 126.0, 0.75),
  punkt('fikc-l8-w', 'start', 10, 0, 27.0, 130.0, 0.9)]);
const we = (zmiany = {}) => ({ gotowe: true, lista: PARA, zrodlo: 'wizyta', niespojna: false, prezentacja: 'gabinet', wiazanie,
  tryb: 'new', snapshotId: null, najnowsza: undefined, pomiar: pomiar(10, 5), zapisywanie: false, akcje: null,
  pokazanaNajnowsza: false, ...zmiany });
function edycja(L, id, zmianyWyboru = {}, zmianyPomiaru = {}) {
  const p = L.find((x) => String(x.id) === String(id));
  const d = M.domyslneEdycji(p, L);
  return M.ocenEdycji(L, id, M.odciskPunktu(p), M.pomiarZPol({ ...d, ...zmianyPomiaru }), { ...d, ...zmianyWyboru });
}

describe('WK 4 — punkty leczenia w jednym wieku', () => {
  it('teksty makiety WK8, WK9 i WK11 dosłownie', () => {
    expect(M.tekstGrupy(M.grupyWieku(PARA)[0], true)).toBe('W wieku 10 l. 0 mies. pacjent ma dwa punkty leczenia GH: '
      + 'Włączenie leczenia i Kontynuację leczenia. Karta pokazuje dawkę i preparat tylko z jednego z nich — połącz je w jeden punkt.');
    expect(M.tekstGrupy(M.grupyWieku(PARA)[0], false)).toBe('W wieku 10 l. 0 mies. pacjent ma dwa punkty leczenia GH: '
      + 'Włączenie leczenia i Kontynuację leczenia. Karta pokazuje dawkę i preparat tylko z jednego z nich — połącz je w jeden punkt. '
      + 'Połączysz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect([T.tenSamWiek, T.polaczPrzycisk('10 l. 0 mies.'), T.polaczTytul, T.polaczLegenda, T.polaczZapisz]).toEqual([
      'ten sam wiek', 'Połącz punkty z 10 l. 0 mies.', 'Połącz punkty leczenia', 'Którego punktu dane zostają? (wymagane)', 'Połącz punkty']);
    expect(T.polaczPodpowiedz('10 l. 0 mies.', 'dwa punkty', 'Włączenie leczenia')).toBe('W wieku 10 l. 0 mies. są dwa punkty '
      + 'leczenia GH. Zostanie jeden — „Włączenie leczenia” z danymi punktu, który wybierzesz.');
    expect(T.polaczWybierz).toBe('Nie połączono: wybierz punkt, którego dane zostają.');
    expect(T.polaczZostanie('Włączenie leczenia', '10 l. 0 mies.', 'Genotropin 12 mg, 0,9 mg/d, 130 cm, 27 kg'))
      .toBe('Zostanie: Włączenie leczenia, 10 l. 0 mies. — Genotropin 12 mg, 0,9 mg/d, 130 cm, 27 kg.');
    expect(T.polaczInny(true, 'Omnitrope 10 mg, 0,6 mg/d', true, '129,6 cm, 26,8 kg')).toBe('Drugi punkt (Omnitrope 10 mg, 0,6 mg/d) '
      + 'zostanie unieważniony jako zdublowany: przekreślony na liście, jego dane w Notatkach, a pomiar 129,6 cm, 26,8 kg zniknie z historii pomiarów.');
    expect(T.polaczInny(true, 'Omnitrope 10 mg, 0,6 mg/d', false, '')).toBe('Drugi punkt (Omnitrope 10 mg, 0,6 mg/d) zostanie usunięty — dodano go w tej wizycie.');
    expect(T.bladWizytyLaczenie).toBe('Połączenie punktów jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.');
    expect(T.wlaczenieNaKontynuacje).toBe('To Włączenie stanie się Kontynuacją, a kurs zostanie bez „Włączenia leczenia”. '
      + 'Prawdziwy początek leczenia dopisz potem przez „Dodaj punkt wsteczny”.');
    expect(T.zapisanoNaKontynuacje('10 l. 0 mies.')).toBe('Zapisano zmianę punktu z 10 l. 0 mies.: to teraz Kontynuacja leczenia. '
      + 'Dopisz Włączenie przez „Dodaj punkt wsteczny”.');
  });

  it('grupyWieku: tylko punkty W/K/Z z wiekiem > 0, grupy z co najmniej dwoma punktami, od najmłodszego wieku', () => {
    expect(M.grupyWieku(PARA)).toEqual([{ wiekMies: 120, punkty: [PARA[2], PARA[1]] }]);
    const trzy = zamroz([...PARA, punkt('x', 'continue', 10, 0, 27.1, 130.2, 0.9), punkt('y', 'continue', 8, 6, 23, 121, 0.6)]);
    expect(M.grupyWieku(trzy).map((g) => [g.wiekMies, g.punkty.map((p) => p.id)])).toEqual([
      [102, ['fikc-k8', 'y']], [120, ['fikc-wk4-w', 'fikc-wk4-k', 'x']]]);
    expect(M.grupyWieku(L8)).toEqual([]);
    expect(M.grupyWieku([null, 7, { type: 'inny', ageYears: 10, ageMonths: 0 }, { type: 'start', ageYears: 10, ageMonths: 0 }])).toEqual([]);
    expect(M.grupyWieku(undefined)).toEqual([]);
  });

  it('rodzajLaczenia (WK 4 p. 4) i rodzajeGrupy: Włączenie > Zakończenie > Kontynuacja; Zakończenie z Włączeniem — bez łączenia', () => {
    const t = (...r) => r.map((type) => ({ type }));
    expect(M.rodzajLaczenia(t('continue', 'start'))).toBe('start');
    expect(M.rodzajLaczenia(t('continue', 'continue'))).toBe('continue');
    expect(M.rodzajLaczenia(t('end', 'continue'))).toBe('end');
    expect(M.rodzajLaczenia(t('end', 'start'))).toBe(null);
    expect(M.rodzajeGrupy(t('continue', 'continue'))).toBe('dwie Kontynuacje leczenia');
    expect(M.rodzajeGrupy(t('start', 'continue', 'continue'))).toBe('Włączenie leczenia i dwie Kontynuacje leczenia');
    expect(M.rodzajeGrupy(t('continue', 'continue', 'continue'))).toBe('trzy Kontynuacje leczenia');
    expect(M.rodzajeGrupy(t('end', 'start'))).toBe('Zakończenie leczenia i Włączenie leczenia');
    const zw = { wiekMies: 120, punkty: [punkt('a', 'end', 10, 0, 27, 130, 0.9), punkt('b', 'start', 10, 0, 27, 130, 0.6)] };
    expect(M.tekstGrupy(zw, true)).toBe('W wieku 10 l. 0 mies. pacjent ma dwa punkty leczenia GH: Zakończenie leczenia i Włączenie '
      + 'leczenia. To dwa kursy w jednym wieku — zmień wiek jednego z punktów przez „Edytuj”.');
    expect(M.tekstGrupy(zw, false)).toMatch(/„Edytuj”\. Poprawisz go w Karcie pacjenta w Gabinecie, w otwartej wizycie\.$/);
  });

  it('planLaczenia: zostaje wybrany punkt (to samo id i miejsce) z rodzajem grupy; reszta — unieważniona z wcześniejszej wizyty, usunięta z tej', () => {
    // Lekarz wybiera dane Kontynuacji (Genotropin 0,9 mg/d) — zostaje Włączenie z tymi danymi.
    const r = M.planLaczenia(PARA, 120, 'fikc-wk4-k', ['fikc-k8', 'fikc-wk4-k', 'fikc-wk4-w']);
    expect(r.ok).toBe(true);
    expect(r.rodzaj).toBe('start');
    expect(r.zostaje).toEqual({ ...PARA[1], type: 'start' });
    expect(r.lista).toEqual([PARA[0], { ...PARA[1], type: 'start' }]);
    expect(r.lista[0]).toBe(PARA[0]);
    expect(r.uniewaznione).toEqual([PARA[2]]);
    expect(r.usuniete).toEqual([]);
    expect(M.tekstPoLaczeniu(r)).toBe('Połączono punkty z 10 l. 0 mies.: zostało Włączenie leczenia (Genotropin 12 mg, 0,90 mg/d). '
      + 'Drugi punkt unieważniony — przyczyna w Notatkach.');
    expect(M.komunikatPoZmianie([{ rodzaj: 'polaczono', punkt: r.zostaje, tekst: M.tekstPoLaczeniu(r) }], 'new', true)).toEqual({
      stan: 'ok', tekst: 'Połączono punkty z 10 l. 0 mies.: zostało Włączenie leczenia (Genotropin 12 mg, 0,90 mg/d). '
        + 'Drugi punkt unieważniony — przyczyna w Notatkach. Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'polaczono', punkt: r.zostaje, tekst: 'x' }], 'new', false)).toMatchObject({ stan: 'blad',
      tekst: T.bladWizytyLaczenie });
    // Punkt dodany w tej wizycie (spoza listy wcześniejszych) — usunięty.
    const u = M.planLaczenia(PARA, 120, 'fikc-wk4-w', ['fikc-k8', 'fikc-wk4-k']);
    expect(u.zostaje).toEqual(PARA[2]);
    expect(u.lista.map((p) => p.id)).toEqual(['fikc-k8', 'fikc-wk4-w']);
    expect([u.uniewaznione, u.usuniete]).toEqual([[PARA[1]], []]);
    const v = M.planLaczenia(PARA, 120, 'fikc-wk4-k', ['fikc-k8']);
    expect([v.uniewaznione, v.usuniete]).toEqual([[], [PARA[2]]]);
    expect(M.tekstPoLaczeniu(v)).toMatch(/Drugi punkt usunięty\.$/);
    // Wcześniejsze wizyty nieznane — każdy pozostały punkt unieważniony (ślad zamiast cichego usunięcia).
    expect(M.planLaczenia(PARA, 120, 'fikc-wk4-k', null).uniewaznione).toEqual([PARA[2]]);
    // Dwie Kontynuacje — zostaje Kontynuacja; trzy punkty — mieszany tekst.
    const kk = zamroz([punkt('a', 'start', 8, 0, 22, 120, 0.6), punkt('b', 'continue', 9, 0, 24, 125, 0.7),
      punkt('c', 'continue', 9, 0, 24.1, 125.2, 0.7), punkt('d', 'continue', 9, 0, 24, 125, 0.8)]);
    const k3 = M.planLaczenia(kk, 108, 'c', ['a', 'b']);
    expect(k3.rodzaj).toBe('continue');
    expect(k3.lista.map((p) => [p.id, p.type])).toEqual([['a', 'start'], ['c', 'continue']]);
    expect(M.tekstPoLaczeniu(k3)).toBe('Połączono punkty z 9 l. 0 mies.: została Kontynuacja leczenia (Genotropin 12 mg, 0,70 mg/d). '
      + 'Pozostałe punkty unieważnione (przyczyna w Notatkach) albo usunięte, gdy dodano je w tej wizycie.');
  });

  it('planLaczenia: odmowy — bez wyboru, dwa kursy, brak grupy, uszkodzone wpisy, powtórzony identyfikator, reguła kursów', () => {
    expect(M.planLaczenia(PARA, 120, null, [])).toEqual({ ok: false, kod: 'wybor', komunikat: T.polaczWybierz, pola: ['wybor'] });
    expect(M.planLaczenia(PARA, 120, 'fikc-k8', [])).toMatchObject({ ok: false, kod: 'wybor' });
    expect(M.planLaczenia(PARA, 102, 'fikc-k8', [])).toMatchObject({ ok: false, kod: 'brak-grupy', komunikat: T.polaczNieaktualne });
    const zw = zamroz([punkt('a', 'start', 8, 0, 22, 120, 0.6), punkt('b', 'end', 10, 0, 27, 130, 0.9), punkt('c', 'start', 10, 0, 27, 130, 0.6)]);
    expect(M.planLaczenia(zw, 120, 'b', [])).toMatchObject({ ok: false, kod: 'dwa-kursy' });
    expect(M.planLaczenia([...PARA, null], 120, 'fikc-wk4-k', [])).toMatchObject({ ok: false, kod: 'uszkodzone' });
    expect(M.planLaczenia([...PARA, { ...PARA[0] }], 120, 'fikc-wk4-k', [])).toMatchObject({ ok: false, kod: 'powtorzone-id' });
    // Kontynuacja i Włączenie w jednym wieku po Zakończeniu kursu: zostaje Włączenie nowego kursu — reguła kursów przyjmuje.
    const po = zamroz([punkt('a', 'start', 7, 0, 21, 117, 0.5), punkt('b', 'end', 9, 0, 25, 125, 0.7),
      punkt('c', 'continue', 10, 0, 27, 130, 0.9), punkt('d', 'start', 10, 0, 27, 130, 0.6)]);
    expect(M.planLaczenia(po, 120, 'c', ['a', 'b', 'c', 'd'])).toMatchObject({ ok: true, rodzaj: 'start' });
  });

  it('stanDzialan.laczenie: grupy tylko na liście bez uszkodzonych wpisów i powtórzeń; przycisk tam, gdzie naprawa (WK 4 p. 6)', () => {
    expect(M.stanDzialan(we()).laczenie).toEqual({ grupy: M.grupyWieku(PARA), widoczna: true, aktywna: true, oczekiwanie: false, powod: null });
    expect(M.stanDzialan(we({ prezentacja: 'okno' })).laczenie).toMatchObject({ grupy: M.grupyWieku(PARA), widoczna: false, aktywna: false });
    expect(M.stanDzialan(we({ wiazanie: null, tryb: 'browse', zrodlo: 'pokazana' })).laczenie).toMatchObject({ widoczna: false });
    expect(M.stanDzialan(we({ lista: [...PARA, null] })).laczenie.grupy).toEqual([]);
    expect(M.stanDzialan(we({ lista: [...PARA, { ...PARA[0] }] })).laczenie.grupy).toEqual([]);
    expect(M.stanDzialan(we({ lista: L8 })).laczenie.grupy).toEqual([]);
    expect(M.stanDzialan(we({ gotowe: false })).laczenie).toMatchObject({ grupy: [] });
    expect(M.stanDzialan(we({ lista: [] })).laczenie.grupy).toEqual([]);
    expect(modelZDecyzja('laczeniePunktowJednegoWieku', false).stanDzialan(we()).laczenie.grupy).toEqual([]);
  });
});

describe('L 8 — „Edytuj” Włączenia na Kontynuację w kursie z innymi punktami', () => {
  it('sprawdzZmiane z opcją: przyjmuje kurs bez Włączenia tylko dla wskazanego punktu zmienionego na Kontynuację', () => {
    const naK = (L, id, zmiany = {}) => L.map((p) => (p.id === id ? { ...p, type: 'continue', ...zmiany } : p));
    const po = naK(L8, 'fikc-l8-w');
    expect(A.sprawdzZmiane(L8, po)).toMatchObject({ ok: false, kod: 'kurs-bez-wlaczenia' });
    expect(A.sprawdzZmiane(L8, po, { wlaczenieNaKontynuacje: 'fikc-l8-w' })).toMatchObject({ ok: true });
    expect(A.sprawdzZmiane(L8, po, { wlaczenieNaKontynuacje: 'fikc-l8-1' })).toMatchObject({ ok: false, kod: 'kurs-bez-wlaczenia' });
    // Włączenie zmienione na Zakończenie — opcja nie pomaga.
    const naZ = L8.map((p) => (p.id === 'fikc-l8-w' ? { ...p, type: 'end' } : p));
    expect(A.sprawdzZmiane(L8, naZ, { wlaczenieNaKontynuacje: 'fikc-l8-w' }).ok).toBe(false);
    // Reguła surowa kursów zostaje: Kontynuacja po Zakończeniu wcześniejszego kursu — odmowa.
    const wz = zamroz([punkt('a', 'start', 5, 0, 18, 108, 0.4), punkt('b', 'end', 6, 0, 20, 113, 0.5), punkt('c', 'start', 7, 0, 21, 117, 0.5),
      punkt('d', 'continue', 8, 0, 23, 120, 0.6)]);
    expect(A.sprawdzZmiane(wz, naK(wz, 'c'), { wlaczenieNaKontynuacje: 'c' }).ok).toBe(false);
  });

  it('wlaczenieNaKontynuacje: Włączenie kursu z innymi punktami zmieniane na Kontynuację', () => {
    expect(M.wlaczenieNaKontynuacje(L8, 'fikc-l8-w', 'continue')).toBe(true);
    expect(M.wlaczenieNaKontynuacje(L8, 'fikc-l8-w', 'start')).toBe(false);
    expect(M.wlaczenieNaKontynuacje(L8, 'fikc-l8-w', 'end')).toBe(false);
    expect(M.wlaczenieNaKontynuacje(L8, 'fikc-l8-1', 'continue')).toBe(false);
    expect(M.wlaczenieNaKontynuacje([L8[2]], 'fikc-l8-w', 'continue')).toBe(false);
    expect(M.wlaczenieNaKontynuacje([...L8, { ...L8[2] }], 'fikc-l8-w', 'continue')).toBe(false);
    expect(modelZDecyzja('wlaczenieNaKontynuacje', false).wlaczenieNaKontynuacje(L8, 'fikc-l8-w', 'continue')).toBe(false);
  });

  it('ocenEdycji: zmiana rodzaju przyjęta (naKontynuacje), dane punktu bez zmian; komunikat po zapisie z planszy WK11', () => {
    const r = edycja(L8, 'fikc-l8-w', { typ: 'continue' });
    expect(r).toMatchObject({ ok: true, naKontynuacje: true });
    expect(r.punkt).toEqual({ ...L8[2], type: 'continue' });
    expect(r.lista.map((p) => [p.id, p.type])).toEqual([['fikc-l8-1', 'continue'], ['fikc-l8-2', 'continue'], ['fikc-l8-w', 'continue']]);
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: r.punkt, naKontynuacje: true }], 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano zmianę punktu z 10 l. 0 mies.: to teraz Kontynuacja leczenia. Dopisz Włączenie przez „Dodaj punkt wsteczny”. Wskaźniki przeliczone.' });
    // Po zmianie kurs jest bez Włączenia — linia L (kursBezWlaczenia) i Włączenie wsteczne w 7 l. 5 mies. przechodzą.
    expect(M.kursBezWlaczenia(r.lista)).toBe(true);
    const wst = M.ocenWstecznego(r.lista, M.pomiarZPol({ lata: '7', miesiace: '5', wzrost: '117,0', masa: '20,0' }),
      { ...M.domyslneWstecznego(r.lista), typ: 'start', podawana: '0,5' });
    expect(wst).toMatchObject({ ok: true });
    expect(wst.punkt.type).toBe('start');
    // Bez decyzji L 8 — odmowa jak dotąd (L 6); inna zmiana Włączenia (np. dawka) bez flagi.
    expect(modelZDecyzja('wlaczenieNaKontynuacje', false).ocenEdycji(L8, 'fikc-l8-w', M.odciskPunktu(L8[2]),
      M.pomiarZPol(M.domyslneEdycji(L8[2], L8)), { ...M.domyslneEdycji(L8[2], L8), typ: 'continue' })).toMatchObject({ ok: false, kod: 'kurs-bez-wlaczenia' });
    expect(edycja(L8, 'fikc-l8-w', { podawana: '1,0' })).toMatchObject({ ok: true, naKontynuacje: false });
  });

  it('„Usuń” jedynego Włączenia kursu z innymi punktami zostaje zablokowane (WK4/L8 p. 11)', () => {
    expect(A.sprawdzUsuniecie(L8, 'fikc-l8-w')).toMatchObject({ ok: false });
  });
});
