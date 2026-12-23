// Krok 5-0, A i B (decyzje właściciela K5 1–13, 2026-12-12; makieta etapu 4c, plansze K5-3, K5-4, K5-6): punkt kursu
// zamkniętego Zakończeniem, po którym jest kolejny kurs, którego nie da się unieważnić osobno — „Unieważnij cały kurs” (A)
// albo, na Zakończeniu, „Połącz kursy” (B); podpowiedź w odmowie „Edytuj” Włączenia kolejnego kursu na Kontynuację.
// Funkcje czyste VildaGhPunktyKarta.model na prawdziwych plikach. Dane wyłącznie FIKCYJNE. Pasek, notatki, zapis i ponowne
// otwarcie sprawdza tests/e2e/home-gabinet-gh-punkty-kursy.spec.mjs.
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
  boneAge: null, dose: mgDobe / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mgDobe, ...extra });
const ids = (ps) => ps.map((p) => p.id);

// Makieta K5-3 i K5-4: kurs 1 — Włączenie 7 l. 0 mies., Kontynuacja 8 l. 0 mies., Zakończenie 9 l. 0 mies.; kurs 2 —
// Włączenie 10 l. 0 mies., Kontynuacja 11 l. 0 mies. (lista w porządku zapisu, najnowsze na końcu).
const DWA = zamroz([punkt('fikc-w7', 'start', 7, 0, 21, 115, 0.6), punkt('fikc-k8', 'continue', 8, 0, 23, 121, 0.7),
  punkt('fikc-z9', 'end', 9, 0, 25, 126, 0.7), punkt('fikc-w10', 'start', 10, 0, 28, 131, 0.8),
  punkt('fikc-k11', 'continue', 11, 0, 31, 137, 0.9)]);
const WSZYSTKIE = ids(DWA);

describe('krok 5-0 — teksty makiety K5-3, K5-4 i K5-6 dosłownie', () => {
  it('A: pytanie, skutek, przycisk i linia stanu', () => {
    expect(T.kursPytanie('7 l. 0 mies. – 9 l. 0 mies.')).toBe('Unieważnić cały kurs leczenia 7 l. 0 mies. – 9 l. 0 mies.?');
    expect(T.kursSkutek(true, '10 l. 0 mies.', 0, true)).toBe('Tego punktu nie da się unieważnić osobno — kurs zostałby bez '
      + '„Włączenia leczenia”. Można unieważnić cały kurs: jego punkty zostaną na liście przekreślone i przestaną liczyć się do '
      + 'wskaźników — zostaną przeliczone. Kurs od 10 l. 0 mies. zostaje bez zmian. Przyczyna zapisze się w Notatkach przy każdym '
      + 'punkcie. Pomiary tych punktów znikną z historii pomiarów.');
    expect(T.kursUniewaznijPrzycisk(3)).toBe('Unieważnij cały kurs (3 punkty)');
    expect(T.kursUniewazniono('7 l. 0 mies. – 9 l. 0 mies.', 3))
      .toBe('Unieważniono kurs leczenia 7 l. 0 mies. – 9 l. 0 mies. (3 punkty). Przyczyna zapisana w Notatkach.');
  });
  it('B: pytanie, skutek, opcje, przycisk, linia stanu i podpowiedź w „Edytuj”', () => {
    expect(T.kursZakonczeniePytanie).toBe('Tego „Zakończenia leczenia” nie da się unieważnić osobno');
    expect(T.kursZakonczenieSkutek('10 l. 0 mies.')).toBe('Po nim jest „Włączenie leczenia” (10 l. 0 mies.) kolejnego kursu — bez '
      + 'Zakończenia oba Włączenia trafiłyby do jednego kursu.');
    expect(T.kursWybor).toBe('Wybierz, co się stało:');
    expect([T.kursPolaczOpcja, T.kursPolaczOpcjaKrotko]).toEqual(['Przerwy w leczeniu nie było — połącz kursy',
      'Przerwy nie było — połącz kursy']);
    expect(T.kursPolaczOpis('9 l. 0 mies.', '10 l. 0 mies.', '7 l. 0 mies.', null)).toBe('Zakończenie 9 l. 0 mies. zostanie '
      + 'unieważnione, a Włączenie 10 l. 0 mies. zmieni się na Kontynuację. Leczenie liczy się od 7 l. 0 mies.');
    expect(T.kursUniewaznijOpcja('7 l. 0 mies. – 9 l. 0 mies.')).toBe('Cały kurs 7 l. 0 mies. – 9 l. 0 mies. wpisano omyłkowo — unieważnij kurs');
    expect(T.kursUniewaznijOpcjaKrotko('7 l. 0 mies. – 9 l. 0 mies.')).toBe('Kurs 7 l. 0 mies. – 9 l. 0 mies. omyłkowy — unieważnij kurs');
    expect(T.kursUniewaznijOpis(3, M.punktyKursuKrotko([DWA[2], DWA[0], DWA[1]]), 0)).toBe('Unieważnione zostaną 3 punkty: '
      + 'Włączenie 7 l. 0 mies., Kontynuacja 8 l. 0 mies., Zakończenie 9 l. 0 mies.');
    expect(T.kursPolaczPrzycisk).toBe('Połącz kursy');
    expect(T.kursyPolaczono('9 l. 0 mies.', '10 l. 0 mies.')).toBe('Połączono kursy: unieważniono „Zakończenie leczenia” '
      + '(9 l. 0 mies.), punkt z 10 l. 0 mies. jest teraz Kontynuacją. Przyczyna zapisana w Notatkach.');
    expect(T.podpowiedzPolaczenia('9 l. 0 mies.')).toBe('Jeśli przerwy w leczeniu nie było, otwórz „Zakończenie leczenia” '
      + '(9 l. 0 mies.) i wybierz „Unieważnij punkt” › „Połącz kursy”.');
  });
  it('punktyCyfra: odmiana liczebnika z cyfrą', () => {
    expect([1, 2, 3, 4, 5, 11, 12, 14, 21, 22, 25, 112, 122].map(M.punktyCyfra)).toEqual(['1 punkt', '2 punkty', '3 punkty',
      '4 punkty', '5 punktów', '11 punktów', '12 punktów', '14 punktów', '21 punktów', '22 punkty', '25 punktów', '112 punktów',
      '122 punkty']);
  });
});

describe('krok 5-0 — kurs zamknięty z punktem', () => {
  it('punkt kursu przed kolejnym kursem — kurs i następny; punkt ostatniego kursu — null', () => {
    const k = M.kursZamknietyPunktu(DWA, 'fikc-k8');
    expect([k.kurs.a, k.kurs.b, ids(k.kurs.punkty), k.nastepny.a, k.nastepny.wlaczenie.id])
      .toEqual([84, 108, ['fikc-w7', 'fikc-k8', 'fikc-z9'], 120, 'fikc-w10']);
    expect(M.zakresKursu(k.kurs)).toBe('7 l. 0 mies. – 9 l. 0 mies.');
    expect(M.kursZamknietyPunktu(DWA, 'fikc-w10')).toBeNull();
    expect(M.kursZamknietyPunktu(DWA, 'fikc-k11')).toBeNull();
    expect(M.kursZamknietyPunktu(DWA, 'brak')).toBeNull();
  });
  it('dziś: Włączenie i Zakończenie kursu 1 nie unieważniają się osobno, Kontynuacja tak', () => {
    const odcisk = (id) => M.odciskPunktu(DWA.find((p) => p.id === id));
    expect(M.ocenUniewaznienia(DWA, 'fikc-w7', odcisk('fikc-w7')).kod).toBe('kurs-bez-wlaczenia');
    expect(M.ocenUniewaznienia(DWA, 'fikc-z9', odcisk('fikc-z9')).kod).toBe('kursy-sprzeczne');
    expect(M.ocenUniewaznienia(DWA, 'fikc-k8', odcisk('fikc-k8')).ok).toBe(true);
  });
});

describe('krok 5-0 A — „Unieważnij cały kurs” (K5 1–2)', () => {
  it('lista „po” bez punktów kursu; wcześniejsze unieważnione, dodane w tej wizycie usunięte; lista wejścia nietknięta', () => {
    const r = M.planUniewaznieniaKursu(DWA, 'fikc-w7', WSZYSTKIE);
    expect([r.ok, r.tryb, ids(r.punkty), ids(r.uniewaznione), ids(r.usuniete), ids(r.lista), r.zmienione])
      .toEqual([true, 'kurs', ['fikc-w7', 'fikc-k8', 'fikc-z9'], ['fikc-w7', 'fikc-k8', 'fikc-z9'], [], ['fikc-w10', 'fikc-k11'], []]);
    expect(A.sprawdzZmiane(DWA, r.lista).ok).toBe(true);
    expect(ids(DWA)).toEqual(WSZYSTKIE);
    const r2 = M.planUniewaznieniaKursu(DWA, 'fikc-z9', ['fikc-w7', 'fikc-z9', 'fikc-w10', 'fikc-k11']);
    expect([ids(r2.uniewaznione), ids(r2.usuniete)]).toEqual([['fikc-w7', 'fikc-z9'], ['fikc-k8']]);
    // Bez listy wcześniejszych — każdy punkt unieważniony (ślad w Notatkach zamiast cichego usunięcia).
    expect(ids(M.planUniewaznieniaKursu(DWA, 'fikc-w7', null).uniewaznione)).toEqual(['fikc-w7', 'fikc-k8', 'fikc-z9']);
    expect(M.tekstPoKursie(r)).toBe('Unieważniono kurs leczenia 7 l. 0 mies. – 9 l. 0 mies. (3 punkty). Przyczyna zapisana w Notatkach.');
  });
  it('kurs środkowy z trzech: zostają kursy przed nim i po nim', () => {
    const TRZY = zamroz([punkt('a1', 'start', 5, 0, 18, 105, 0.4), punkt('a2', 'end', 6, 0, 19, 110, 0.4), ...DWA]);
    const r = M.planUniewaznieniaKursu(TRZY, 'fikc-z9', null);
    expect([r.ok, ids(r.lista)]).toEqual([true, ['a1', 'a2', 'fikc-w10', 'fikc-k11']]);
  });
  it('odmowy: punkt ostatniego kursu, uszkodzony wpis, powtórzone id — „Nie unieważniono:”', () => {
    expect(M.planUniewaznieniaKursu(DWA, 'fikc-w10', WSZYSTKIE)).toMatchObject({ ok: false, kod: 'brak-kursu', komunikat: T.kursZmieniony });
    const uszk = M.planUniewaznieniaKursu([...DWA, 'zly'], 'fikc-w7', WSZYSTKIE);
    expect([uszk.ok, uszk.kod, uszk.komunikat.startsWith('Nie unieważniono:')]).toEqual([false, 'uszkodzone', true]);
    const pow = M.planUniewaznieniaKursu([...DWA, { ...DWA[1] }], 'fikc-w7', WSZYSTKIE);
    expect([pow.ok, pow.kod, pow.komunikat.startsWith('Nie unieważniono:')]).toEqual([false, 'powtorzone-id', true]);
  });
});

describe('krok 5-0 B — „Połącz kursy” (K5 3–4)', () => {
  it('Zakończenie znika, Włączenie kolejnego kursu zostaje na miejscu jako Kontynuacja (te same id i dane)', () => {
    const r = M.planPolaczeniaKursow(DWA, 'fikc-z9', WSZYSTKIE);
    expect([r.ok, r.tryb, ids(r.punkty), ids(r.uniewaznione), ids(r.usuniete), ids(r.lista)])
      .toEqual([true, 'polacz', ['fikc-z9'], ['fikc-z9'], [], ['fikc-w7', 'fikc-k8', 'fikc-w10', 'fikc-k11']]);
    expect(r.lista[2]).toEqual({ ...DWA[3], type: 'continue' });
    expect(r.zmienione).toEqual([{ przed: DWA[3], po: r.lista[2] }]);
    expect(DWA[3].type).toBe('start');
    expect(w.VildaTrajectoryAnalysis.ghKursy(r.lista).map((k) => [k.a, k.b, k.wlaczenie && k.wlaczenie.id])).toEqual([[84, null, 'fikc-w7']]);
    expect(M.tekstPoKursie(r)).toBe('Połączono kursy: unieważniono „Zakończenie leczenia” (9 l. 0 mies.), punkt z 10 l. 0 mies. '
      + 'jest teraz Kontynuacją. Przyczyna zapisana w Notatkach.');
    // Zakończenie dodane w tej wizycie — usunięte, bez notatki.
    expect(ids(M.planPolaczeniaKursow(DWA, 'fikc-z9', ['fikc-w7']).usuniete)).toEqual(['fikc-z9']);
  });
  it('tylko na Zakończeniu i tylko gdy kolejny kurs ma Włączenie', () => {
    expect(M.planPolaczeniaKursow(DWA, 'fikc-w7', WSZYSTKIE)).toMatchObject({ ok: false, kod: 'brak-kursu' });
    const bezW = zamroz([...DWA.slice(0, 3), punkt('k10', 'continue', 10, 0, 28, 131, 0.8)]);
    expect(M.planPolaczeniaKursow(bezW, 'fikc-z9', null)).toMatchObject({ ok: false, kod: 'brak-kursu' });
  });
  it('planyKursu: Zakończenie — oba plany; Włączenie — tylko A; inna odmowa albo przełącznik wyłączony — żaden', () => {
    const z = M.planyKursu(DWA, 'fikc-z9', WSZYSTKIE, 'kursy-sprzeczne');
    expect([!!z.kurs, !!z.polacz]).toEqual([true, true]);
    const wl = M.planyKursu(DWA, 'fikc-w7', WSZYSTKIE, 'kurs-bez-wlaczenia');
    expect([!!wl.kurs, wl.polacz]).toEqual([true, null]);
    expect(M.planyKursu(DWA, 'fikc-w7', WSZYSTKIE, 'punkt-zmieniony')).toEqual({ kurs: null, polacz: null });
    expect(modelZDecyzja('operacjeNaKursach', false).planyKursu(DWA, 'fikc-w7', WSZYSTKIE, 'kurs-bez-wlaczenia'))
      .toEqual({ kurs: null, polacz: null });
  });
});

// 5D 4 (decyzja właściciela 2026-12-23; plansza 5D-3): wcześniejszy kurs dodany pomyłkowo w tej wizycie da się usunąć w całości —
// bez przyczyny i notatek. Kurs z choć jednym punktem z wcześniejszej wizyty — odmowa jak dotąd.
describe('5D 4 — „Usuń cały kurs” dodany w tej wizycie', () => {
  const WCZESNIEJSZE = ['fikc-w10', 'fikc-k11'];
  it('teksty planszy 5D-3 dosłownie: Włączenie, Zakończenie, przycisk, linia stanu', () => {
    expect(T.kursUsunPytanie('6 l. 0 mies. – 8 l. 0 mies.')).toBe('Usunąć cały kurs leczenia 6 l. 0 mies. – 8 l. 0 mies.?');
    expect(T.kursUsunSkutek(true, '10 l. 0 mies.', 0)).toBe('Tego punktu nie da się usunąć osobno — kurs zostałby bez „Włączenia '
      + 'leczenia”. Wszystkie jego punkty dodano w tej wizycie, więc znikną z listy. Kurs od 10 l. 0 mies. zostaje bez zmian.');
    expect(T.kursUsunSkutek(false, '10 l. 0 mies.', 2)).toBe('Tego punktu nie da się usunąć osobno — kursy leczenia stałyby się '
      + 'sprzeczne. Wszystkie punkty tego kursu dodano w tej wizycie, więc znikną z listy. Kurs od 10 l. 0 mies. zostaje bez zmian. '
      + 'Pomiary tych punktów znikną z historii pomiarów.');
    expect([2, 5].map(T.kursUsunPrzycisk)).toEqual(['Usuń cały kurs (2\u00a0punkty)', 'Usuń cały kurs (5\u00a0punktów)']);
    expect(T.kursUsunieto('6 l. 0 mies. – 8 l. 0 mies.', 2)).toBe('Usunięto kurs leczenia 6 l. 0 mies. – 8 l. 0 mies. (2 punkty).');
  });
  it('Włączenie i Zakończenie: cały kurs do usunięcia, nic do unieważnienia; lista wejścia nietknięta', () => {
    for (const [id, kod] of [['fikc-w7', 'kurs-bez-wlaczenia'], ['fikc-z9', 'kursy-sprzeczne']]) {
      const r = M.planUsunieciaKursu(DWA, id, WCZESNIEJSZE, kod);
      expect([r.ok, r.tryb, ids(r.punkty), r.uniewaznione, ids(r.lista)])
        .toEqual([true, 'usun', ['fikc-w7', 'fikc-k8', 'fikc-z9'], [], ['fikc-w10', 'fikc-k11']]);
      expect(A.sprawdzZmiane(DWA, r.lista).ok).toBe(true);
      expect(M.tekstPoKursie(r)).toBe('Usunięto kurs leczenia 7 l. 0 mies. – 9 l. 0 mies. (3 punkty).');
    }
    expect(ids(DWA)).toEqual(WSZYSTKIE);
  });
  it('linia stanu po usunięciu kursu: zapisana wizyta i nieudany zapis wizyty', () => {
    const r = M.planUsunieciaKursu(DWA, 'fikc-w7', WCZESNIEJSZE, 'kurs-bez-wlaczenia');
    const zmiana = [{ rodzaj: 'kurs', tryb: r.tryb, punkt: r.punkty[0], tekst: M.tekstPoKursie(r) }];
    expect(M.komunikatPoZmianie(zmiana, 'edit', true).tekst)
      .toBe('Usunięto kurs leczenia 7 l. 0 mies. – 9 l. 0 mies. (3 punkty). Wskaźniki przeliczone.');
    expect(M.komunikatPoZmianie(zmiana, 'edit', false).tekst)
      .toBe('Usunięcie kursu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.');
    expect(M.komunikatPoZmianie([{ ...zmiana[0], tryb: 'kurs' }], 'edit', false).tekst)
      .toBe('Unieważnienie kursu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.');
  });
  it('null: punkt kursu z wcześniejszej wizyty, wcześniejsze nieznane, punkt obecnego kursu, inna odmowa, przełącznik wyłączony', () => {
    expect(M.planUsunieciaKursu(DWA, 'fikc-w7', [...WCZESNIEJSZE, 'fikc-k8'], 'kurs-bez-wlaczenia')).toBeNull();
    expect(M.planUsunieciaKursu(DWA, 'fikc-w7', null, 'kurs-bez-wlaczenia')).toBeNull();
    expect(M.planUsunieciaKursu(DWA, 'fikc-w10', [], 'kurs-bez-wlaczenia')).toBeNull();
    expect(M.planUsunieciaKursu(DWA, 'fikc-w7', WCZESNIEJSZE, 'uszkodzone')).toBeNull();
    expect(modelZDecyzja('operacjeNaKursach', 'false').planUsunieciaKursu(DWA, 'fikc-w7', WCZESNIEJSZE, 'kurs-bez-wlaczenia')).toBeNull();
  });
});

describe('krok 5-0 — K5 5: podpowiedź w odmowie „Edytuj” Włączenia kolejnego kursu', () => {
  const edycjaOp = (L, id, zmianyWyboru) => {
    const p = L.find((x) => String(x.id) === String(id));
    const d = M.domyslneEdycji(p, L);
    return { rodzaj: 'edycja', id, odcisk: M.odciskPunktu(p), pomiar: M.pomiarZPol(d), wybor: { ...d, ...zmianyWyboru } };
  };
  it('otwarta wizyta (kanał „wizyta”) — odmowa z podpowiedzią; „Tylko odczyt” i przełącznik wyłączony — bez niej', () => {
    const op = edycjaOp(DWA, 'fikc-w10', { typ: 'continue' });
    const r = M.ocenOperacji(DWA, op, 'wizyta');
    expect(r.ok).toBe(false);
    expect(r.komunikat).toBe('Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia). '
      + 'Jeśli przerwy w leczeniu nie było, otwórz „Zakończenie leczenia” (9 l. 0 mies.) i wybierz „Unieważnij punkt” › „Połącz kursy”.');
    expect(M.ocenOperacji(DWA, op, 'poprawka').komunikat).not.toContain('Połącz kursy');
    expect(modelZDecyzja('operacjeNaKursach', false).ocenOperacji(DWA, op, 'wizyta').komunikat).not.toContain('Połącz kursy');
  });
  it('linia L 8 „stanie się Kontynuacją” tylko, gdy zmiana przejdzie regułę (makieta K5-4: bez linii przy Włączeniu kolejnego kursu)', () => {
    expect(M.wlaczenieNaKontynuacje(DWA, 'fikc-w10', 'continue')).toBe(false);
    expect(modelZDecyzja('operacjeNaKursach', false).wlaczenieNaKontynuacje(DWA, 'fikc-w10', 'continue')).toBe(false);
    const jedenKurs = zamroz([punkt('fikc-j-w', 'start', 9, 0, 25, 126, 0.7), punkt('fikc-j-k', 'continue', 10, 0, 28, 131, 0.8)]);
    expect(M.wlaczenieNaKontynuacje(jedenKurs, 'fikc-j-w', 'continue')).toBe(true);
  });
  it('Włączenie pierwszego kursu (L 8) — bez podpowiedzi', () => {
    const r = M.ocenOperacji(DWA, edycjaOp(DWA, 'fikc-w7', { typ: 'continue' }), 'wizyta');
    expect(r.komunikat || '').not.toContain('Połącz kursy');
  });
});
