// P-OTYLOSC-WPISY-FUNKCJE (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, krok 3): czyste funkcje wpisów leczenia otyłości
// (vilda_otylosc_wpisy.js) wobec PRAWDZIWEGO monitora DocPro.
//   1. zrzuty z przeglądarki zamrożone w siatkach monitora — tabela, przydział, skutek dodania i poprawki;
//   2. losowe przypadki ze stałym ziarnem wobec uruchomionego obesity_therapy_monitor.js;
//   3. brzegi wpisane wprost, bo los trafia w nie rzadko albo wcale;
//   4. pola, których monitor nie rysuje (wartości nieprzybliżone, siatka, populacja, dni przerwy) i których nie ma
//      w jego formularzu (źródło pomiaru, komentarz, numer wpisu) — wprost, bo porównanie z monitorem ich nie widzi;
//   5. NAZWANE różnice wobec Karty pacjenta, „Postępów”, dziennika i samego monitora — z wynikiem obu stron. To stan
//      zastany, nie cel: gdy któraś strona się zmieni, przypadek pokaże to i trzeba go opisać na nowo (ALGORITHMS.md);
//   6. próba kontrolna: zepsuty moduł musi zostać wykryty;
//   7. pliku nie ładuje jeszcze żadna strona ani service worker.
// Dane wyłącznie FIKCYJNE.
import { readFileSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import * as W from '../support/otylosc-wpisy.mjs';
import * as Siatka from '../support/otylosc-monitor-siatka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const MONITOR = W.monitor();
const Wpisy = W.modul(MONITOR.okno);
const Karta = W.karta(MONITOR.okno);
const { VildaCykleLeczenia: Cykle, VildaDziennikOtylosci: Dziennik, VildaBmi: Bmi } = MONITOR.okno;
const DZIS = '2026-11-18';

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(DZIS + 'T12:00:00') }); });
afterAll(() => { vi.useRealTimers(); });

const RODZAJ = { W: 'start', K: 'continue', Z: 'end' };
/** Wpis: rodzaj (W, K, Z), data, wiek w miesiącach, masa, wzrost i pozostałe pola (domyślnie Wegovy bez dawki). */
const p = (rodzaj, dateISO, mies, weight, height = 170, inne = {}) => ({ type: RODZAJ[rodzaj], dateISO, ageYears: Math.floor(mies / 12), ageMonths: mies % 12,
  weight, height, ...W.lek('wegovy'), dose: '', ...inne });
const lista = (...wpisy) => wpisy.map((x, i) => ({ id: 'p' + (i + 1), ...x }));
/** Tabela modułu po sprawdzeniu, że monitor rysuje to samo. */
function tabela(wpisy, kto = { plec: 'F', siatka: 'OLAF' }) {
  expect(W.porownajTabele(MONITOR, Wpisy, wpisy, kto)).toBe('');
  return Wpisy.tabela(MONITOR.punkty(), kto);
}
const kolumna = (cykl, nazwa) => cykl.wiersze.map((w) => w[nazwa].tekst ?? w[nazwa]);

describe('zrzuty z przeglądarki (siatki monitora)', () => {
  const strefa = process.env.TZ;
  beforeAll(() => { process.env.TZ = 'Europe/Warsaw'; }); // zrzuty powstały w tej strefie, część tuż po północy
  afterAll(() => {
    process.env.TZ = strefa;
    vi.setSystemTime(new Date(DZIS + 'T12:00:00'));
  });

  test.each([
    // Lista podstawiona obok dziennika: po zapisie monitor pokazuje dziennik, a nie tę listę z nowym wpisem.
    ['dziennik', Siatka.PLIK_WZORCA_DZIENNIKA, Siatka.przypadkiDziennika,
      ['G | baner „Zmień … na Kontynuację” zapisuje się w dzienniku; lista z obesityTherapyMonitorSetPoints; potem Kontynuacja'],
      { tabela: 61, przydział: 80, dodanie: 17, poprawka: 2 }],
    ['formularz', Siatka.PLIK_WZORCA, Siatka.przypadkiFormularza, [], { tabela: 438, przydział: 610, dodanie: 116, poprawka: 55 }],
  ])('%s: tabela, przydział, dodanie i poprawka jak w zrzucie', (_nazwa, plik, przypadki, wyjatki, liczby) => {
    const wzorzec = Siatka.wczytajWzorzec(plik).przypadki, rozne = {}, ile = {};
    for (const x of przypadki()) {
      vi.setSystemTime(new Date(x.dzis || Siatka.DZIS));
      const r = W.porownajZrzuty(Wpisy, x, wzorzec[x.id].kroki, (rodzaj) => { ile[rodzaj] = (ile[rodzaj] || 0) + 1; });
      if (r.length) rozne[x.id] = r;
    }
    expect(Object.keys(rozne).filter((id) => !wyjatki.includes(id)).map((id) => rozne[id])).toEqual([]);
    expect(Object.keys(rozne)).toEqual(wyjatki);
    for (const [rodzaj, n] of Object.entries(liczby)) expect(ile[rodzaj], rodzaj).toBeGreaterThanOrEqual(n);
  });
});

describe('losowe przypadki wobec uruchomionego monitora', () => {
  const N = 3000;
  /** N losowań: opisy różnic (do trzech, z przypadkiem do powtórzenia), liczba różnych przypadków i zebrane noty. */
  function porownaj(ziarno, losuj, sprawdz) {
    const r = W.losownik(ziarno), rozne = [], unikalne = new Set(), noty = {};
    for (let i = 0; i < N; i += 1) {
      const x = losuj(r, i), roznica = sprawdz(x, (k) => { noty[k] = (noty[k] || 0) + 1; });
      unikalne.add(JSON.stringify(x));
      if (roznica && rozne.length < 3) rozne.push(roznica + ': ' + JSON.stringify(x));
    }
    return { rozne, unikalne: unikalne.size, noty };
  }

  test('tabela', { timeout: 60_000 }, () => {
    const w = porownaj(20261224, W.losowaTabela, (x) => W.porownajTabele(MONITOR, Wpisy, x.punkty, x.kto));
    expect(w.rozne).toEqual([]);
    expect(w.unikalne).toBeGreaterThan(N * 0.95);
  });

  test('dodanie i poprawka: odmowa, przyciski wyboru, fokus, pytania, zapisany wpis, kolejność listy', { timeout: 60_000 }, () => {
    const w = porownaj(31051, (r) => W.losowyWpis(r, Cykle), (x, nota) => W.porownajWpis(MONITOR, Wpisy, x, nota));
    expect(w.rozne).toEqual([]);
    expect(w.unikalne).toBeGreaterThan(N * 0.95);
    // Bez tego zgodność mogłaby znaczyć, że los nie dochodzi do reguł.
    const trafione = Object.keys(w.noty);
    for (const tryb of ['dodanie', 'poprawka']) {
      for (const kod of ['ok', 'braki', 'zly-wzrost', 'dawka-bez-leku', 'brak-daty', 'brak-wzrostu', 'dwa-wlaczenia', 'zakonczenie-bez-wizyt', 'zmiana-substancji']) {
        expect(trafione).toContain(`${tryb} ${kod}`);
      }
    }
    expect(trafione).toEqual(expect.arrayContaining(['dodanie nowy-cykl-bez-wlaczenia', 'wybór start zapis', 'wybór start odmowa', 'wybór continue zapis',
      'pytanie cykl', 'pytanie odniesienie', 'pytanie przyszlosc', 'pytanie usuniecie data', 'pytanie usuniecie wzrost', 'pytanie usuniecie dawka']));
  });

  test('przydział do cyklu', { timeout: 60_000 }, () => {
    const w = porownaj(777, (r) => W.losowyPrzydzial(r, Cykle), (x) => W.porownajPrzydzial(MONITOR, Wpisy, x));
    expect(w.rozne).toEqual([]);
    expect(w.unikalne).toBeGreaterThan(N * 0.95);
  });
});

describe('tabela — brzegi', () => {
  const WL = p('W', '2024-02-06', 480, 125);
  test.each([
    ['dzień Włączenia nie jest „po Włączeniu”', [WL, p('K', '2024-02-06', 480, 124)], '—'],
    ['bez dat wystarczy ten sam miesiąc życia', [p('W', '', 480, 100), p('K', '', 480, 98)], '−2,0%'],
    ['bez jednej z dat rozstrzyga wiek', [WL, p('K', '', 482, 120)], '−4,0%'],
    ['dokładnie −0,05%', [WL, p('K', '2024-05-07', 483, 124.9375)], '0,0%'],
    ['dokładnie +0,05%', [WL, p('K', '2024-05-07', 483, 125.0625)], '+0,1%'],
    ['tuż powyżej −0,05% (200 → 199,9 kg)', [p('W', '2024-02-06', 480, 200), p('K', '2024-05-07', 483, 199.9)], '0,0%'],
    ['połówka −6,25% w dół od zera, nie do −6,2', [p('W', '2024-02-06', 480, 64), p('K', '2024-05-07', 483, 60)], '−6,3%'],
    ['połówka +6,25%', [p('W', '2024-02-06', 480, 64), p('K', '2024-05-07', 483, 68)], '+6,3%'],
    ['data D.M.RRRR', [WL, p('K', '7.5.2024', 483, 120)], '−4,0%'],
    ['data, której nie ma, to brak daty', [p('W', '2024-02-30', 480, 100), p('K', '2024-05-07', 483, 95)], '−5,0%'],
    ['brak masy', [WL, p('K', '2024-05-07', 483, null)], '—'],
  ])('redukcja masy: %s', (_opis, wpisy, oczekiwana) => {
    expect(kolumna(tabela(lista(...wpisy))[0], 'zmianaMasy').at(-1)).toBe(oczekiwana);
  });

  test('zmiana zero po zaokrągleniu jest „bez zmian”, a nieprzybliżona wartość zostaje', () => {
    const [c] = tabela(lista(WL, p('K', '2024-05-07', 483, 124.9375)));
    expect(c.wiersze[1].zmianaMasy).toEqual({ pct: -0.05, tekst: '0,0%', ocena: 'bez-zmian' });
    expect(c.wynik).toEqual({ podpis: 'od Włączenia', zmiana: c.wiersze[1].zmianaMasy });
  });

  test('wiek dziesiętny z dawnego wpisu zaokrągla się do pełnych miesięcy, także do siatki BMI-SDS', () => {
    const [w] = tabela(lista({ ...p('W', '2026-03-10', 0, 64, 160), ageYears: 13.4 }))[0].wiersze; // 160,8 mies.
    expect([w.wiek, w.wiekMies]).toEqual(['13 l. 5 mies.', 161]);
    expect(w.sds.wartosc).toBe(Bmi.policz({ bmi: 64 / 1.6 ** 2, plec: 'F', wiekMies: 161, zrodlo: 'OLAF' }).sds);
  });

  test('BMI-SDS do ukończenia 18 lat, tylko z płcią; „0,00” bez znaku', () => {
    const sds = (mies, weight, plec, height = 160) => tabela(lista(p('W', '2026-03-10', mies, weight, height)), { plec, siatka: 'OLAF' })[0].wiersze[0].sds.tekst;
    expect([sds(170, 80, 'F'), sds(170, 80, 'M'), sds(170, 80, '')]).toEqual(['+2,39', '+2,27', '—']);
    expect([sds(215, 80, 'M'), sds(216, 80, 'M')]).toEqual(['+2,15', '—']);
    expect([sds(168, 49.05, 'M'), sds(168, 49.14, 'M'), sds(168, 49.17, 'M'), sds(168, 49.25, 'M')]).toEqual(['−0,01', '0,00', '0,00', '+0,01']);
  });

  test('BMI zapisane w dawnym wpisie bez wzrostu widać w kolumnie BMI i nigdzie więcej', () => {
    const [c] = tabela(lista(p('W', '2024-02-06', 168, 81, 162), p('K', '2024-05-07', 171, 78.4, null, { bmi: 29.5 })));
    expect(c.wiersze[1]).toMatchObject({ wzrost: '—', bmi: { wartosc: null, tekst: '29,5' }, sds: { wartosc: null, tekst: '—' }, zmianaBmi: { pct: null, tekst: '—' } });
  });

  test('przerwa, czas, liczba punktów, zwinięcie i cykl bez Włączenia', () => {
    const przerwa = (z, w) => tabela(lista(p('W', '2026-01-06', 480, 100), z, w))[0].przerwa.tekst;
    const Z = p('Z', '2026-03-10', 482, 95), bezDaty = p('Z', '', 482, 95);
    expect(przerwa(Z, p('W', '2026-03-10', 482, 95))).toBe('bez przerwy · nowy cykl tego samego dnia (10.03.2026)');
    expect(przerwa(Z, p('W', '2026-03-11', 482, 95))).toBe('przerwa 1 dzień · 10.03.2026 → 11.03.2026');
    expect(przerwa(Z, p('W', '2026-04-14', 483, 95))).toBe('przerwa 35 dni · 10.03.2026 → 14.04.2026'); // zmiana czasu w środku
    expect(przerwa(bezDaty, p('W', '', 485, 95))).toBe('przerwa ok. 3 mies.');
    expect(przerwa(bezDaty, p('W', '', 482, 95))).toBe('bez przerwy');

    const [, c1] = tabela(lista(p('K', '2026-01-06', 480, 100), Z, p('W', '2026-09-08', 488, 97)));
    expect(c1).toMatchObject({ znaczniki: ['zakończony', 'bez Włączenia'], zwiniety: true, daty: '06.01.2026 – 10.03.2026', liczba: '2 punkty', dopisekZmiany: ' (od 1. punktu)',
      czas: { tygodnie: 9, tekst: '9 tyg.' }, wynik: { podpis: 'wynik od 1. punktu', zmiana: { tekst: '−5,0%' } } });

    const n = (ile) => tabela(lista(...Array.from({ length: ile }, () => p('K', '2026-01-06', 480, 100))))[0].liczba;
    expect([1, 2, 5, 12, 21, 22].map(n)).toEqual(['1 punkt', '2 punkty', '5 punktów', '12 punktów', '21 punktów', '22 punkty']);
    expect(tabela(lista(p('W', '', 0, 100), p('K', '2026-01-06', 480, 95)))[0]).toMatchObject({ daty: 'od w wieku —', czas: { tygodnie: null, tekst: '480 mies.' } });
  });
});

// Monitor nie rysuje tych pól, więc porównanie z nim ich nie pilnuje. Wartości liczbowe z VildaBmi i ze wzoru, nie z modułu.
describe('tabela — cały wynik, także pola, których monitor nie rysuje', () => {
  test('trzy cykle: bez Włączenia, z przerwą między datami, z przerwą bez daty i z niezgodnością', () => {
    const l = lista(
      p('K', '2026-01-06', 168, 64, 160), p('Z', '2026-03-08', 170, 60, 160, { dose: '0.25 mg' }),
      p('W', '2026-04-14', 171, 61, 161, { weightSource: 'pacjent' }), p('Z', '', 174, 58, null),
      p('W', '', 177, 59, 162, W.lek('saxenda')), p('W', '', 177, 59, 162, W.lek('saxenda')));
    const wzor = (kg, cm) => kg / (cm / 100) ** 2;
    const sds = (kg, cm, wiekMies, tekst) => ({ wartosc: Bmi.policz({ bmi: wzor(kg, cm), plec: 'F', wiekMies, zrodlo: 'OLAF', populacja: 'OGOLNA' }).sds, tekst, siatka: 'OLAF', populacja: 'OGOLNA' });
    const BRAK = { pct: null, tekst: '—', ocena: null }, spadek = (pct, tekst) => ({ pct, tekst, ocena: 'spadek' });
    const wiersz = (nr, inne) => ({ punkt: l[nr], odniesienie: false, dawka: '—', zmianaMasy: BRAK, zmianaBmi: BRAK, ...inne });
    const redukcja = spadek(-6.25, '−6,3%'), bezWzrostu = spadek((58 - 61) / 61 * 100, '−4,9%');
    expect(tabela(l)).toEqual([
      { numer: 3, zakonczony: false, bezWlaczenia: false, niezgodnosci: [{ kod: 'dwa-wlaczenia', cykl: 3, punkty: [l[4], l[5]] }],
        znaczniki: ['aktywny', 'do uporządkowania'], zwiniety: false, lek: 'Saxenda (liraglutyd)', daty: 'od w wieku 14 l. 9 mies.',
        czas: { tygodnie: null, miesiace: 0, tekst: '0 mies.' }, liczba: '2 punkty', wynik: { podpis: 'od Włączenia', zmiana: { pct: 0, tekst: '0,0%', ocena: 'bez-zmian' } }, dopisekZmiany: '',
        przerwa: { dni: null, miesiace: 3, tekst: 'przerwa ok. 3 mies.' },
        wiersze: [
          wiersz(4, { odniesienie: true, rodzaj: 'Włączenie', data: '', wiekMies: 177, wiek: '14 l. 9 mies.', masa: '59', wzrost: '162', bmi: { wartosc: wzor(59, 162), tekst: '22,5' }, sds: sds(59, 162, 177, '+0,84') }),
          wiersz(5, { rodzaj: 'Włączenie', data: '', wiekMies: 177, wiek: '14 l. 9 mies.', masa: '59', wzrost: '162', bmi: { wartosc: wzor(59, 162), tekst: '22,5' }, sds: sds(59, 162, 177, '+0,84'),
            zmianaMasy: { pct: 0, tekst: '0,0%', ocena: 'bez-zmian' }, zmianaBmi: { pct: 0, tekst: '0,0%', ocena: 'bez-zmian' } }),
        ] },
      { numer: 2, zakonczony: true, bezWlaczenia: false, niezgodnosci: [],
        znaczniki: ['zakończony'], zwiniety: true, lek: 'Wegovy (semaglutyd)', daty: '14.04.2026 – w wieku 14 l. 6 mies.',
        czas: { tygodnie: null, miesiace: 3, tekst: '3 mies.' }, liczba: '2 punkty', wynik: { podpis: 'wynik', zmiana: bezWzrostu }, dopisekZmiany: '',
        przerwa: { dni: 37, miesiace: null, tekst: 'przerwa 37 dni · 08.03.2026 → 14.04.2026' },
        wiersze: [
          wiersz(2, { odniesienie: true, rodzaj: 'Włączenie', data: '14.04.2026', wiekMies: 171, wiek: '14 l. 3 mies.', masa: '61 (pacjent)', wzrost: '161', bmi: { wartosc: wzor(61, 161), tekst: '23,5' }, sds: sds(61, 161, 171, '+1,16') }),
          wiersz(3, { rodzaj: 'Zakończenie', data: '', wiekMies: 174, wiek: '14 l. 6 mies.', masa: '58', wzrost: '—', bmi: { wartosc: null, tekst: '—' }, sds: { wartosc: null, tekst: '—', siatka: null, populacja: null }, zmianaMasy: bezWzrostu }),
        ] },
      { numer: 1, zakonczony: true, bezWlaczenia: true, niezgodnosci: [],
        znaczniki: ['zakończony', 'bez Włączenia'], zwiniety: true, lek: 'Wegovy (semaglutyd)', daty: '06.01.2026 – 08.03.2026',
        czas: { tygodnie: 61 / 7, miesiace: null, tekst: '8,7 tyg.' }, liczba: '2 punkty', wynik: { podpis: 'wynik od 1. punktu', zmiana: redukcja }, dopisekZmiany: ' (od 1. punktu)',
        przerwa: null,
        wiersze: [
          wiersz(0, { odniesienie: true, rodzaj: 'Kontynuacja', data: '06.01.2026', wiekMies: 168, wiek: '14 l. 0 mies.', masa: '64', wzrost: '160', bmi: { wartosc: wzor(64, 160), tekst: '25' }, sds: sds(64, 160, 168, '+1,48') }),
          wiersz(1, { rodzaj: 'Zakończenie', data: '08.03.2026', wiekMies: 170, wiek: '14 l. 2 mies.', masa: '60', wzrost: '160', bmi: { wartosc: wzor(60, 160), tekst: '23,4' }, sds: sds(60, 160, 170, '+1,13'), dawka: '0,25 mg',
            zmianaMasy: redukcja, zmianaBmi: spadek((wzor(60, 160) - wzor(64, 160)) / wzor(64, 160) * 100, '−6,3%') }),
        ] },
    ]);
  });

  test('populacja: podana dotyczy pokazywanego pacjenta, bez niej — pacjenta wczytanego na stronie; siatka zapasowa', () => {
    const l = lista(p('W', '2026-03-10', 170, 80, 160)), kto = { plec: 'M', siatka: 'OLAF' };
    const sds = (opcje) => { const { wartosc, ...reszta } = Wpisy.tabela(l, { ...kto, ...opcje })[0].wiersze[0].sds; return [wartosc.toFixed(3), reszta]; };
    const OGOLNA = ['2.267', { tekst: '+2,27', siatka: 'OLAF', populacja: 'OGOLNA' }], DS = ['1.452', { tekst: '+1,45', siatka: 'DS', populacja: 'DS' }];
    expect([sds({}), sds({ populacja: 'DS' })]).toEqual([OGOLNA, DS]);
    Bmi.ustawDane({ populacjaDomyslna: () => 'DS' }); // na stronie wczytano dziecko z zespołem Downa
    try {
      expect(tabela(l, kto)[0].wiersze[0].sds.tekst).toBe('+1,45'); // tak samo monitor
      expect([sds({}), sds({ populacja: 'OGOLNA' })]).toEqual([DS, OGOLNA]);
    } finally { Bmi.ustawDane({ populacjaDomyslna: () => 'OGOLNA' }); }
    expect(tabela(lista(p('W', '2026-03-10', 30, 14, 92)), kto)[0].wiersze[0].sds).toMatchObject({ siatka: 'PALCZEWSKA', populacja: 'OGOLNA' }); // OLAF jest od 3 lat
  });
});

describe('sprawdzenie wpisu — każda odmowa i każde pytanie wpisane wprost', () => {
  const D = { styczen: '2026-01-06', marzec: '2026-03-10', kwiecien: '2026-04-14', czerwiec: '2026-06-09', wrzesien: '2026-09-08' };
  const k = (rodzaj, data, l = 'wegovy') => p(rodzaj, data, data ? 480 + Number(data.slice(5, 7)) : 480, 90, 170, { ...W.lek(l), dose: '1 mg' });
  const AKTYWNY = lista(k('W', D.marzec), k('K', D.czerwiec));
  const ZAKONCZONY = lista(k('W', D.styczen), k('K', D.marzec), k('Z', D.czerwiec));
  const pola = (data, inne = {}) => ({ wiek: '40', mies: '6', masa: '90', wzrost: '170', data, dawka: '1 mg', lek: 'wegovy', ...inne });

  // [opis, lista, edytowany, rodzaj, pola, kod odmowy, pola do poprawy]
  test.each([
    ['brak wieku i masy', [], null, 'W', pola(D.marzec, { wiek: '', mies: '', masa: '' }), 'braki', ['wiek', 'masa']],
    ['przy dodaniu brak masy jest przed złym wzrostem', [], null, 'W', pola(D.marzec, { masa: '', wzrost: 'abc' }), 'braki', ['masa']],
    ['przy poprawce zły wzrost jest przed brakiem masy', AKTYWNY, 'p2', 'K', { masa: '', wzrost: 'abc' }, 'zly-wzrost', ['wzrost']],
    ['zły wzrost przy dodaniu', AKTYWNY, null, 'K', pola(D.wrzesien, { wzrost: '0' }), 'zly-wzrost', ['wzrost']],
    ['dawka bez leku', AKTYWNY, null, 'K', pola(D.wrzesien, { lek: '' }), 'dawka-bez-leku', ['lek']],
    ['Kontynuacja bez daty', AKTYWNY, null, 'K', pola(''), 'brak-daty', ['data']],
    ['Włączenie bez wzrostu', [], null, 'W', pola(D.marzec, { wzrost: '' }), 'brak-wzrostu', ['wzrost']],
    ['drugie Włączenie', AKTYWNY, null, 'W', pola(D.wrzesien), 'dwa-wlaczenia', []],
    ['Kontynuacja przed Włączeniem', AKTYWNY, null, 'K', pola(D.styczen), 'przed-wlaczeniem', []],
    ['Włączenie w trakcie cyklu bez Włączenia', lista(k('K', D.styczen)), null, 'W', pola(D.czerwiec), 'wlaczenie-w-trakcie', []],
    ['poprawka odsłania Włączenie w środku', lista(k('K', D.styczen), k('K', D.styczen), k('W', D.kwiecien)), 'p1', 'K', { data: D.wrzesien }, 'wlaczenie-nie-pierwsze', []],
    ['drugie Zakończenie', ZAKONCZONY, null, 'Z', pola(D.wrzesien), 'drugie-zakonczenie', []],
    ['Zakończenie bez wizyt', [], null, 'Z', pola(D.marzec), 'zakonczenie-bez-wizyt', []],
    ['Zakończenie przed ostatnią wizytą', AKTYWNY, null, 'Z', pola(D.kwiecien), 'zakonczenie-nie-ostatnie', []],
    ['inna substancja w cyklu', AKTYWNY, null, 'K', pola(D.wrzesien, { lek: 'saxenda' }), 'zmiana-substancji', []],
    ['Zakończenie zmienione w Kontynuację łączy cykle', lista(...ZAKONCZONY, k('W', D.wrzesien)), 'p3', 'K', {}, 'polaczenie-cykli', []],
    ['data w przerwie między cyklami', lista(...ZAKONCZONY, k('W', D.wrzesien)), null, 'K', pola('2026-07-07'), 'przerwa', []],
  ])('odmowa: %s', (_opis, wpisy, edytowany, rodzaj, wpisane, kod, doPoprawy) => {
    const noty = [];
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: wpisy, edytowany, pola: wpisane, typ: RODZAJ[rodzaj] }, (n) => noty.push(n))).toBe('');
    expect(noty).toEqual([`${edytowany ? 'poprawka' : 'dodanie'} ${kod}`]);
    const x = wpisy.find((q) => q.id === edytowany);
    const wpis = x ? { wiek: x.ageYears, mies: x.ageMonths, masa: x.weight, wzrost: x.height, data: x.dateISO, dawka: x.dose, lek: 'wegovy' } : {};
    expect(Wpisy.sprawdzWpis(wpisy, W.wpisZPol({ ...wpis, ...wpisane }, RODZAJ[rodzaj]), { edytowany })).toMatchObject({ ok: false, kod, pola: doPoprawy, wybor: null });
  });

  test('Kontynuacja otwierająca cykl: wybór, a „Zapisz jako Włączenie” sprawdza reguły jeszcze raz', () => {
    const noty = [], nota = (n) => noty.push(n);
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: ZAKONCZONY, pola: pola(D.wrzesien, { wzrost: '' }), typ: 'continue' }, nota)).toBe('');
    expect(noty).toEqual(['dodanie nowy-cykl-bez-wlaczenia', 'wybór start odmowa', 'wybór continue zapis']);
    const r = Wpisy.sprawdzWpis(ZAKONCZONY, W.wpisZPol(pola(D.wrzesien), 'continue'));
    expect(r.wybor).toEqual([
      { etykieta: 'Zapisz jako Włączenie nowego cyklu', type: 'start', bezWlaczenia: false },
      { etykieta: 'Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem', type: 'continue', bezWlaczenia: true },
    ]);
  });

  test('dawny wpis z lekiem „– wybierz –”: odmowa i powód pod przyciskiem nazywają substancję, jak w monitorze', () => {
    const dawna = lista(k('W', D.styczen, 'wybierz')), wpis = pola(D.kwiecien);
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: dawna, pola: wpis, typ: 'continue' })).toBe('');
    expect(Wpisy.sprawdzWpis(dawna, W.wpisZPol(wpis, 'continue')).tekst).toContain('niż wcześniejsze wizyty cyklu 1 (Liraglutyd)');
    expect(W.porownajPrzydzial(MONITOR, Wpisy, { lista: dawna, pola: wpis })).toBe('');
    expect(Wpisy.przydzial(dawna, W.wpisZPol(wpis)).rodzaje.continue.powod).toBe('Inna substancja niż w cyklu 1 (Liraglutyd)');
  });

  test('wpis z tego samego dnia z komputera, którego zegar się spieszy: moduł zna numer nowego wpisu, jak monitor', () => {
    const pozniej = (Date.now() + 5 * 60000).toString(36), dzisiaj = [{ ...k('W', DZIS), id: `otyl-${pozniej}-aaaaaaaa` }], noty = [];
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: dzisiaj, pola: pola(DZIS), typ: 'end' }, (n) => noty.push(n))).toBe('');
    expect(noty).toEqual(['dodanie zakonczenie-bez-wizyt']);
    const wpis = W.wpisZPol(pola(DZIS), 'end'), idNowego = Dziennik.nowyId();
    expect(Wpisy.sprawdzWpis(dzisiaj, wpis, { idNowego })).toMatchObject({ ok: false, kod: 'zakonczenie-bez-wizyt' });
    expect(Wpisy.przydzial(dzisiaj, wpis, { idNowego }).rodzaje.end).toMatchObject({ ok: false, powod: 'W cyklu nie ma jeszcze wizyt' });
    // Bez numeru wpis liczy się jako zapisany ostatni — tak samo podgląd monitora przed zapisem.
    expect(Wpisy.sprawdzWpis(dzisiaj, wpis).punkty.map((x) => x.type)).toEqual(['start', 'end']);
    expect(W.porownajPrzydzial(MONITOR, Wpisy, { lista: dzisiaj, pola: pola(DZIS) })).toBe('');
  });

  test('przyszłość liczy się od `dzis`, gdy okno je poda', () => {
    const pytania = (data, dzis) => Wpisy.sprawdzWpis(AKTYWNY, W.wpisZPol(pola(data), 'continue'), { dzis }).pytania.map((q) => q.kod);
    expect([pytania('2026-12-01'), pytania('2026-12-01', '2026-12-01'), pytania('2026-12-01', '2026-11-30')]).toEqual([['przyszlosc'], [], ['przyszlosc']]);
    expect(pytania(D.wrzesien, '2026-09-07')).toEqual(['przyszlosc']);
  });

  // [opis, lista, edytowany, rodzaj, pola, pytania]
  test.each([
    ['dzisiejsza data — bez pytania', AKTYWNY, null, 'K', pola(DZIS), []],
    ['data z przyszłości', AKTYWNY, null, 'K', pola('2026-11-19'), ['przyszlosc']],
    ['wpis za Zakończeniem, usunięta dawka i wzrost', ZAKONCZONY, 'p2', 'K', { data: '2026-11-19', dawka: '', wzrost: '' }, ['cykl', 'usuniecie dawka+wzrost', 'przyszlosc']],
    ['poprawka Włączenia', AKTYWNY, 'p1', 'W', { masa: '91' }, ['odniesienie']],
    ['usunięcie daty (dozwolone, gdy cykl nie ma daty Włączenia)', lista(k('W', ''), k('K', D.czerwiec)), 'p2', 'K', { data: '' }, ['usuniecie data']],
  ])('pytania: %s', (_opis, wpisy, edytowany, rodzaj, wpisane, pytania) => {
    const noty = [];
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: wpisy, edytowany, pola: wpisane, typ: RODZAJ[rodzaj] }, (n) => noty.push(n))).toBe('');
    expect(noty).toEqual([(edytowany ? 'poprawka' : 'dodanie') + ' ok', ...pytania.map((x) => 'pytanie ' + x)]);
  });

  test('zły rodzaj, nieznany wpis i brak danych — odmowa, nie wyjątek', () => {
    const wpis = W.wpisZPol(pola(D.wrzesien), 'continue');
    expect(Wpisy.sprawdzWpis(AKTYWNY, wpis, { edytowany: 'nie-ma' })).toMatchObject({ ok: false, kod: 'brak-punktu' });
    expect(Wpisy.sprawdzWpis(AKTYWNY, { ...wpis, type: 'inny' })).toMatchObject({ ok: false, kod: 'zly-rodzaj' });
    expect(Wpisy.sprawdzWpis(null, null)).toMatchObject({ ok: false, kod: 'zly-rodzaj' });
    const liczbowe = AKTYWNY.map((x, i) => ({ ...x, id: i + 1 })); // numer zapisany jako liczba, z okna przychodzi tekst
    expect(Wpisy.sprawdzWpis(liczbowe, wpis, { edytowany: '2' })).toMatchObject({ ok: true, punkt: { id: 2 } });
  });
});

describe('pola, których nie ma w formularzu monitora: źródło pomiaru, komentarz, numer wpisu', () => {
  const G = { weightSource: 'gabinet', heightSource: 'gabinet' };
  const l = lista(p('W', '2026-01-06', 480, 100, 170, G), p('K', '2026-06-09', 485, 96, 170, { ...G, comment: 'dawny' }));
  const wpis = (inne) => ({ ...W.wpisZPol({ wiek: '40', mies: '5', masa: '95', wzrost: '', data: '2026-06-09', dawka: '', lek: 'wegovy' }, 'continue'), ...inne });
  /** Lista, którą po zapisie tego wpisu odczyta dziennik. */
  function poZapisie(punkt) {
    const plan = Dziennik.planNowego(Dziennik.zloz([], l), 'fikcyjna', punkt, { id: punkt.id });
    return Dziennik.zloz(plan.wersje.map((v) => ({ ...Dziennik.zakoduj('fikcyjna', v), createdAtISO: new Date().toISOString() })), l).punkty;
  }
  const wynik = (punkty) => [punkty.map((x) => x.weight), tabela(punkty)[0].wynik.zmiana.tekst];

  test.each([
    ['pacjent', [[100, 95, 96], '−4,0%']],
    ['gabinet', [[100, 96, 95], '−5,0%']],
  ])('drugi wpis tego dnia, źródło „%s”: kolejność i wynik cyklu takie, jak po zapisie w dzienniku', (weightSource, oczekiwany) => {
    const r = Wpisy.sprawdzWpis(l, wpis({ weightSource }), { idNowego: Dziennik.nowyId() });
    expect(r.punkt.weightSource).toBe(weightSource);
    expect([wynik(r.punkty), wynik(poZapisie(r.punkt))]).toEqual([oczekiwany, oczekiwany]);
  });

  test('poprawka: podane przechodzą do wpisu, niepodane zostają', () => {
    const popraw = (inne) => Wpisy.sprawdzWpis(l, { ...wpis(), height: '170', ...inne }, { edytowany: 'p2', idNowego: 'inny' }).punkt;
    expect(popraw({})).toMatchObject({ id: 'p2', ...G, comment: 'dawny' });
    expect(popraw({ weightSource: 'pacjent', heightSource: 'pacjent', comment: '' })).toMatchObject({ id: 'p2', weightSource: 'pacjent', heightSource: 'pacjent', comment: '' });
    expect(popraw({ drug: '', substance: 'Semaglutyd' })).toMatchObject({ drug: '', substance: 'Semaglutyd' }); // sama substancja to też wybór leku
  });

  test('zmiana leku jednego dnia: z `idNowego` dwa kolejne sprawdzenia dają wpisy o różnych numerach', () => {
    const ids = (nr1, nr2) => {
      const koniec = Wpisy.sprawdzWpis(l, wpis({ type: 'end', height: '170', dateISO: '2026-08-04' }), { idNowego: nr1 });
      const start = Wpisy.sprawdzWpis(koniec.punkty, wpis({ type: 'start', height: '170', dateISO: '2026-08-04', ...W.lek('saxenda') }), { idNowego: nr2 });
      expect(tabela(start.punkty).map((c) => [c.lek, c.przerwa && c.przerwa.dni])).toEqual([['Saxenda (liraglutyd)', 0], ['Wegovy (semaglutyd)', null]]);
      return start.punkty.slice(2).map((x) => x.id);
    };
    expect(ids('n1', 'n2')).toEqual(['n1', 'n2']);
    expect(ids()).toEqual(['nowy-wpis', 'nowy-wpis']);
  });
});

describe('przydział', () => {
  const l = lista(p('W', '2026-03-10', 480, 100), p('K', '2026-06-09', 483, 96), p('Z', '2026-08-04', 485, 95));
  test('bez daty i bez wieku nie ma o czym mówić', () => {
    expect(Wpisy.przydzial(l, { ...W.lek('wegovy') })).toBe(null);
    expect(W.porownajPrzydzial(MONITOR, Wpisy, { lista: l, pola: { wiek: '', mies: '', masa: '90', wzrost: '170', data: '', lek: 'wegovy' } })).toBe('');
  });
  test('Kontynuacja otwierająca cykl: `wybor` zamiast powodu', () => {
    const r = Wpisy.przydzial(l, { ageYears: 40, ageMonths: 6, height: '170', dateISO: '2026-09-08', ...W.lek('wegovy') });
    expect(r.rodzaje.continue).toEqual({ ok: false, wybor: true, powod: '', cykl: null, tekst: 'Ta wizyta rozpocznie nowy cykl — przy zapisie wybierzesz, czy to Włączenie.' });
    expect([r.rodzaje.start.wybor, r.rodzaje.end.wybor]).toEqual([false, false]);
  });
  test('gdy Kontynuacja odpada, zdanie bierze Włączenie przed Zakończeniem', () => {
    const dawne = lista(p('K', '2026-01-06', 480, 100), p('W', '2026-02-03', 481, 98), p('W', '2026-09-08', 488, 97)); // dwa Włączenia w cyklu
    expect(W.porownajPrzydzial(MONITOR, Wpisy, { lista: dawne, edytowany: 'p2', pola: {} })).toBe('');
    const r = Wpisy.przydzial(dawne, dawne[1], { edytowany: 'p2' });
    expect([r.rodzaje.continue.ok, r.rodzaje.start.ok, r.rodzaje.end.ok]).toEqual([false, true, true]);
    expect(r.tekst).toBe('Ta wizyta trafi do cyklu 1 (aktywny, od 06.01.2026).');
  });
  test('odmowa niesie powód pod przyciskiem, zgoda — numer cyklu', () => {
    const r = Wpisy.przydzial(l.slice(0, 2), { ageYears: 40, ageMonths: 6, height: '170', dateISO: '2026-09-08', ...W.lek('wegovy') });
    expect(r.rodzaje.start).toMatchObject({ ok: false, powod: 'Cykl 1 ma już Włączenie (10.03.2026)', tekst: '' });
    expect(r.rodzaje.continue).toMatchObject({ ok: true, powod: '', cykl: { numer: 1, stan: 'aktywny' }, tekst: 'Ta wizyta trafi do cyklu 1 (aktywny, od 10.03.2026).' });
  });
});

// ── Nazwane różnice ─────────────────────────────────────────────────────────────────────────────────────────────────
// Po obu stronach są prawdziwe funkcje aplikacji. Litery jak w ALGORITHMS.md, wpis P-OTYLOSC-WPISY-FUNKCJE.

describe('nazwane różnice: tabela a nagłówek cyklu i „Analiza” w Karcie', () => {
  /** Co pokazuje tabela (ostatni wiersz bieżącego cyklu) i co Karta dla tej samej listy. */
  function obie(wpisy, plec = 'F', siatkaTabeli = 'OLAF') {
    const [c] = tabela(wpisy, { plec, siatka: siatkaTabeli }), w = c.wiersze.at(-1), punkty = MONITOR.punkty();
    const a = Karta.analiza(punkty, plec, 'OLAF'), procent = (kafel) => (/^[−+]?[\d,]+%/.exec(a[kafel].opis) || ['—'])[0];
    return {
      tabela: { masa: w.zmianaMasy.tekst, bmi: w.zmianaBmi.tekst, sds: w.sds.tekst, czas: c.czas && c.czas.tekst, wynik: c.wynik && c.wynik.zmiana.tekst, lek: c.lek },
      analiza: { masa: procent('Redukcja masy'), bmi: procent('Redukcja BMI'), sds: (/bmiSDS (\S+)/.exec(a['Masa ostatnia'].opis) || [])[1] || '—', czas: (a['Czas leczenia'] || a['Czas od 1. punktu']).wartosc,
        delta: (a['Odpowiedź (ΔBMI-SDS)'] || {}).wartosc },
      naglowek: Karta.naglowki(punkty).at(-1),
    };
  }

  test('T1. pomiar w dniu Włączenia: tabela „—”, Karta liczy zmianę', () => {
    const r = obie(lista(p('W', '2026-03-10', 480, 100), p('K', '2026-03-10', 480, 99)));
    expect(r.tabela).toMatchObject({ masa: '—', bmi: '—', wynik: null });
    expect(r.analiza).toMatchObject({ masa: '−1,0%', bmi: '−1,0%' });
    expect(r.naglowek).toBe('Cykl 1 · Wegovy · od 10.03.2026 · 0 tyg. · −1,0% masy');
  });

  test('T2. część wpisów bez daty: tabela pomija wpis z datą sprzed Włączenia, Karta bierze ostatni na liście', () => {
    const r = obie(lista(p('W', '2024-05-01', 480, 100), p('K', '', 482, 98), p('K', '2024-03-01', 484, 96)));
    expect(r.tabela).toMatchObject({ masa: '—', wynik: null });
    expect(r.analiza.masa).toBe('−4,0%');
    expect(r.naglowek).toBe('Cykl 1 · Wegovy · od 01.05.2024 · 4 mies. · −4,0% masy');
  });

  test('T2b. wpis bez daty we wcześniejszym cyklu zostawia kolejność z listy: czas ujemny a „—”', () => {
    const r = obie(lista(p('Z', '', 480, 100), p('K', '2024-03-19', 481, 98), p('K', '2024-03-05', 481, 97)));
    expect([r.tabela.czas, r.analiza.czas]).toEqual(['-2 tyg.', '—']);
    expect(r.naglowek).toContain(' · -2 tyg. · ');
  });

  test('T3. dawny wpis z zapisanym BMI bez wzrostu: „Analiza” liczy z niego SDS i redukcję BMI', () => {
    const r = obie(lista(p('W', '2024-02-06', 168, 81, 162), p('K', '2024-05-07', 171, 78.4, null, { bmi: 29.5 })));
    expect(r.tabela).toMatchObject({ bmi: '—', sds: '—' });
    expect(r.analiza).toMatchObject({ bmi: '−4,4%', sds: '+2,20', delta: '−0,16' });
  });

  test('T4. czas: tabela i nagłówek od pierwszego wpisu cyklu, „Analiza” od Włączenia', () => {
    const r = obie(lista(p('K', '2024-01-09', 480, 101), p('W', '2024-02-06', 481, 100), p('K', '2024-05-07', 484, 96)));
    expect([r.tabela.czas, r.analiza.czas]).toEqual(['17 tyg.', '13 tyg.']);
    expect(r.naglowek).toContain(' · 17 tyg. · ');
  });

  test('T4b. wpis bez daty w środku cyklu: tabela i nagłówek w miesiącach, „Analiza” z dwóch dat', () => {
    const r = obie(lista(p('W', '2024-02-06', 480, 100), p('K', '', 481, 98), p('K', '2024-05-07', 483, 96)));
    expect([r.tabela.czas, r.analiza.czas]).toEqual(['3 mies.', '13 tyg.']);
    expect(r.naglowek).toContain(' · 3 mies. · ');
  });

  test('T5. tygodnie: „Analiza” zaokrągla do pełnych', () => {
    const r = obie(lista(p('W', '2024-02-06', 480, 100), p('K', '2024-03-08', 481, 98)));
    expect([r.tabela.czas, r.analiza.czas]).toEqual(['4,4 tyg.', '4 tyg.']);
    expect(r.naglowek).toContain(' · 4,4 tyg. · ');
  });

  test('T6. bez dat w tym samym miesiącu: „0 mies.” a „—”', () => {
    const r = obie(lista(p('W', '', 480, 100), p('K', '', 480, 98)));
    expect([r.tabela.czas, r.analiza.czas]).toEqual(['0 mies.', '—']);
  });

  test('T7. dokładnie −0,05%: „0,0%” a „−0,1%”', () => {
    const r = obie(lista(p('W', '2024-02-06', 480, 125), p('K', '2024-05-07', 483, 124.9375)));
    expect([r.tabela.masa, r.analiza.masa]).toEqual(['0,0%', '−0,1%']);
    expect(r.naglowek).toContain('−0,1% masy');
  });

  // Bez płci „Analiza” liczyła jak dziewczynkę; od P-OTYLOSC-OCENIA-LEKARZ nie liczy, tak jak tabela. „K” Karta zamienia na „F” przed tabelą.
  test.each([['', '—'], ['K', '+2,39']])('T8. płeć „%s”: tabela bez SDS, „Analiza” %s', (plec, analiza) => {
    const r = obie(lista(p('W', '2024-02-06', 170, 80, 160)), plec);
    expect([r.tabela.sds, r.analiza.sds]).toEqual(['—', analiza]);
  });

  test('T9. siatka: monitor bierze ją ze strony, Karta z ustawienia pacjenta', () => {
    const r = obie(lista(p('W', '2024-02-06', 170, 80, 160)), 'F', 'PALCZEWSKA');
    expect([r.tabela.sds, r.analiza.sds]).toEqual(['+3,39', '+2,39']);
    expect(obie(lista(p('W', '2024-02-06', 170, 80, 160)), 'M', 'PALCZEWSKA')).toMatchObject({ tabela: { sds: '+2,98' }, analiza: { sds: '+2,27' } });
  });

  test('T10. sama substancja bez nazwy leku: nagłówek Karty jej nie pokazuje', () => {
    const r = obie(lista(p('W', '2024-02-06', 480, 100, 170, { drug: '', substance: 'Orlistat (inhibitor lipaz)' })));
    expect(r.tabela.lek).toBe('Orlistat (inhibitor lipaz)');
    expect(r.naglowek).toBe('Cykl 1 · lek nie podany · od 06.02.2024');
  });

  test('T11. nazwa leku: z substancją a bez niej', () => {
    const r = obie(lista(p('W', '2024-02-06', 480, 100)));
    expect(r.tabela.lek).toBe('Wegovy (semaglutyd)');
    expect(r.naglowek).toBe('Cykl 1 · Wegovy · od 06.02.2024');
  });

  test('T12. różne leki w jednym leczeniu: tabela nazywa lek Włączenia, Karta aktualny (etap 6)', () => {
    const S = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };
    const r = obie(lista(p('W', '2024-02-06', 480, 100), p('K', '2024-05-07', 483, 96, 170, S), p('K', '2024-08-06', 486, 95, 170, { drug: '', substance: '' })));
    expect(r.tabela.lek).toBe('Wegovy (semaglutyd)');
    expect(r.naglowek).toContain('Cykl 1 · Saxenda · ');
  });

  // Spis T1–T12 ma być pełny: na losowych listach każda różnica musi pasować do którejś z nazw.
  test('losowe listy: nie ma różnicy bez nazwy', { timeout: 60_000 }, () => {
    const r = W.losownik(1123), spis = {}, bezNazwy = [];
    const nazwij = (co, tab, karta, nazwa) => {
      if (tab === karta) return;
      if (nazwa) spis[nazwa] = (spis[nazwa] || 0) + 1; else bezNazwy.push(`${co}: tabela ${tab}, Karta ${karta}: ${JSON.stringify(MONITOR.punkty())}`);
    };
    for (let i = 0; i < 2000; i += 1) {
      const { punkty, kto } = W.losowaTabela(r, i);
      const cykle = tabela(punkty, kto).reverse(), naglowki = Karta.naglowki(MONITOR.punkty());
      if (!cykle.length) continue;
      cykle.forEach((c, nr) => {
        const [, lekKarty, ...reszta] = naglowki[nr].split(' · '), ost = c.wiersze.at(-1);
        const aktualny = c.wiersze.map((w) => bezWyboru(w.punkt.drug).split(' (')[0].split(' –')[0].trim()).filter(Boolean).at(-1);
        const masy = (reszta.find((x) => / masy/.test(x)) || '').split(' masy')[0];
        nazwij('wynik', c.wynik ? c.wynik.zmiana.tekst : '', masy, nazwaZmiany(c, c.wynik && c.wynik.zmiana.pct));
        nazwij('czas nagłówka', c.czas ? c.czas.tekst : '', reszta.find((x) => /^-?[\d,]+ (tyg|mies)\.$/.test(x)) || '', null);
        nazwij('daty', c.daty, reszta[0], null);
        nazwij('lek', c.lek, lekKarty, c.lek.startsWith(lekKarty + ' (') ? 'T11' : c.wiersze.some((w) => !bezWyboru(w.punkt.drug) && w.punkt.substance === c.lek) ? 'T10' : lekKarty === aktualny ? 'T12' : null);
        if (nr < cykle.length - 1) return;
        const a = Karta.analiza(MONITOR.punkty(), kto.plec, kto.siatka), procent = (kafel) => (/^[−+]?[\d,]+%/.exec(a[kafel].opis) || ['—'])[0];
        const odniesienie = c.wiersze.find((w) => w.odniesienie), samoBmi = [ost, odniesienie].some((w) => w.bmi.wartosc === null && w.punkt.bmi > 0);
        nazwij('redukcja masy', ost.zmianaMasy.tekst, procent('Redukcja masy'), nazwaZmiany(c, ost.zmianaMasy.pct));
        nazwij('redukcja BMI', ost.zmianaBmi.tekst, procent('Redukcja BMI'), nazwaZmiany(c, ost.zmianaBmi.pct) || (samoBmi && 'T3'));
        nazwij('BMI-SDS', ost.sds.tekst, (/bmiSDS (\S+)/.exec(a['Masa ostatnia'].opis) || [])[1] || '—', ost.bmi.wartosc === null && ost.punkt.bmi > 0 ? 'T3' : false);
        const czas = (a['Czas leczenia'] || a['Czas od 1. punktu']).wartosc;
        nazwij('czas', c.czas ? c.czas.tekst : '—', czas, c.czas && (c.czas.tygodnie < 0 ? 'T2b' : czas === '—' && c.czas.miesiace === 0 ? 'T6' : c.wiersze[0] !== odniesienie ? 'T4'
          : c.czas.tygodnie === null ? 'T4b' : czas === Math.round(c.czas.tygodnie) + ' tyg.' && 'T5'));
      });
    }
    expect(bezNazwy.slice(0, 3)).toEqual([]);
    expect(Object.keys(spis).sort()).toEqual(['T1', 'T10', 'T11', 'T12', 'T2', 'T2b', 'T3', 'T4', 'T4b', 'T5', 'T6', 'T7']); // T8 i T9 — inne wejście

    function nazwaZmiany(c, pct) {
      if (pct !== null) return Math.abs(Math.abs(pct) - 0.05) < 1e-9 && 'T7';
      const o = c.wiersze.find((w) => w.odniesienie), z = c.wiersze.at(-1);
      if (z === o) return null;
      return o.data && z.data ? (o.data === z.data ? 'T1' : 'T2') : z.wiekMies < o.wiekMies && 'T2';
    }
  });
  const bezWyboru = (v) => (v && v !== '– wybierz –' ? v : '');
});

describe('nazwane różnice: tabela a „Postępy”', () => {
  const WL = p('W', '2024-02-06', 480, 100), K1 = p('K', '2024-05-07', 483, 96), K2 = p('K', '2024-08-07', 486, 92);
  const obie = (wpisy, opcje) => ({ tab: tabela(wpisy)[0], P: W.postepy(W.kopia(MONITOR.punkty()), opcje) });
  const seria = (P, pole) => P.analiza.seria.map((x) => (x[pole] === null ? null : Number(x[pole].toFixed(3))));

  test('P1. pomiar w dniu Włączenia', () => {
    const { tab, P } = obie(lista(p('W', '2026-03-10', 480, 100), p('K', '2026-03-10', 480, 99)));
    expect(kolumna(tab, 'zmianaMasy')).toEqual(['—', '—']);
    expect(P.tekst).toContain('−1,0 %');
  });

  test('P2. wpis sprzed Włączenia: „—” a punkt wykresu w −4. tygodniu', () => {
    const { tab, P } = obie(lista(p('K', '2024-01-09', 479, 101), WL, K1));
    expect(kolumna(tab, 'zmianaMasy')).toEqual(['—', '—', '−4,0%']);
    expect(seria(P, 'tydzien')).toEqual([-4, 0, 13]);
    expect(seria(P, 'zmianaMasyPct')).toEqual([1, 0, -4]);
  });

  test('P3. Włączenie bez wzrostu: „Postępy” liczą BMI od pierwszego pomiaru ze wzrostem', () => {
    const { tab, P } = obie(lista({ ...WL, height: null }, K1, K2));
    expect(kolumna(tab, 'zmianaBmi')).toEqual(['—', '—', '—']);
    expect(seria(P, 'zmianaBmiPct')).toEqual([null, 0, -4.167]);
  });

  test('P4. Włączenie bez masy: „Postępy” liczą od pierwszego zapisanego pomiaru', () => {
    const { tab, P } = obie(lista({ ...WL, weight: null }, K1, K2));
    expect(kolumna(tab, 'zmianaMasy')).toEqual(['—', '—', '—']);
    expect(seria(P, 'zmianaMasyPct')).toEqual([0, -4.167]);
    expect(P.tekst).toContain('liczone od pierwszego zapisanego pomiaru (96,0 kg, 07.05.2024)');
  });

  test('P5 i P6. zmiana bliska zera: „0,0%” a „−0,0 %” i „−0,1 %”', () => {
    const para = (a, b) => { const { tab, P } = obie(lista({ ...WL, weight: a }, { ...K1, weight: b })); return [kolumna(tab, 'zmianaMasy')[1], /Zmiana masy ciała \S+ kg (\S+ %)/.exec(P.tekst)[1]]; };
    expect(para(200, 199.9)).toEqual(['0,0%', '−0,0 %']); // −0,04999…%
    expect(para(125, 124.9375)).toEqual(['0,0%', '−0,1 %']); // dokładnie −0,05%
  });

  test('P7. pomiar z wizyty, którego nie ma w dzienniku leczenia', () => {
    const { tab, P } = obie(lista(WL, K1), { wizyty: [{ dateISO: '2024-06-20', ageMonths: 484, ageYears: 484 / 12, weight: 94, height: 170 }] });
    expect(tab.wynik.zmiana.tekst).toBe('−4,0%');
    expect(P.tekst).toContain('−6,0 %');
  });

  test('P8. dziecko: tabela jest, „Postępów” (dorośli) nie ma', () => {
    const { tab, P } = obie(lista(p('W', '2024-02-06', 168, 100, 165), p('K', '2024-05-07', 171, 96, 166)), { wiekMies: 171 });
    expect([kolumna(tab, 'zmianaMasy')[1], kolumna(tab, 'zmianaBmi')[1]]).toEqual(['−4,0%', '−5,2%']);
    expect([P.analiza.seria, P.tekst]).toEqual([[], '']);
  });
});

describe('nazwane różnice: sprawdzenie wpisu a okno „+ Kontynuacja” / „Popraw” w Karcie', () => {
  const inne = (dose) => ({ dose, bmi: null, weightSource: 'gabinet' });
  const A = lista(p('W', '2026-03-10', 480, 100, 170, inne('0.25 mg')), p('K', '2026-06-09', 483, 96, 170, inne('1 mg')));
  const Z = lista(...A, p('Z', '2026-08-04', 485, 95, 170, inne('1 mg')));
  const DATA = '2026-09-08';
  /**
   * Ten sam wpis w module (sprawdzonym z monitorem) i w prawdziwym oknie Karty. `popraw`: indeks wpisu na liście. Karta
   * ma „Popraw” tylko przy Kontynuacjach, od najnowszej.
   */
  async function obie(wpisy, pola, popraw = null, opcje = {}) {
    const x = popraw === null ? null : wpisy[popraw], lekListy = wpisy[0].drug ? 'wegovy' : '';
    const baza = x ? { wiek: x.ageYears, mies: x.ageMonths, masa: x.weight, wzrost: x.height, data: x.dateISO, dawka: x.dose, lek: lekListy } : { wiek: '40', mies: '6', masa: '', wzrost: '', data: '', dawka: '', lek: lekListy };
    const typ = x ? x.type : 'continue', wpisane = { ...baza, ...pola };
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: wpisy, edytowany: x && x.id, pola: x ? pola : wpisane, typ })).toBe('');
    const m = Wpisy.sprawdzWpis(wpisy, W.wpisZPol(wpisane, typ), { edytowany: x && x.id });
    const okno = await W.oknoKarty(wpisy, { popraw: x && wpisy.filter((q) => q.type === 'continue').reverse().indexOf(x), ...opcje });
    okno.wpisz(pola);
    return { m, k: await okno.zapisz() };
  }
  const MASA = 'Podaj masę ciała w kg, np. 74,3.', WZROST = 'Wzrost: wpisz liczbę w cm (np. 163,5) albo zostaw pole puste.';

  // [opis, pola, co z nich bierze moduł, błąd Karty]
  test.each([
    ['F1. „75,2 kg”', { masa: '75,2 kg' }, { weight: 75.2 }, { masa: MASA }],
    ['F2. „1 234” — monitor zapisuje 1 kg', { masa: '1 234' }, { weight: 1 }, { masa: MASA }],
    ['F4. masa 501 kg', { masa: '501' }, { weight: 501 }, { masa: MASA }],
    ['F4. wzrost 261 cm', { masa: '95', wzrost: '261' }, { height: 261 }, { wzrost: WZROST }],
    ['F5. „163 cm”', { masa: '95', wzrost: '163 cm' }, { height: 163 }, { wzrost: WZROST }],
  ])('%s: moduł przyjmuje, Karta odmawia przy polu', async (_opis, pola, punkt, bledy) => {
    const { m, k } = await obie(A, { data: DATA, ...pola });
    expect(m).toMatchObject({ ok: true, punkt });
    expect(k).toMatchObject({ bledy });
  });

  test('F3. „0x50”: moduł i Karta odmawiają (do etapu 4 Karta zapisywała 80 kg)', async () => {
    for (const masa of ['0x50', '0X50', '0b1010000', '0o120']) {
      const { m, k } = await obie(A, { data: DATA, masa });
      expect(m, masa).toMatchObject({ ok: false, kod: 'braki', pola: ['masa'] });
      expect(k, masa).toEqual({ bledy: { masa: MASA }, komunikat: null, przyciski: [] });
    }
    // Wzrost: moduł czyta zero, czyli brak wzrostu; Karta odmawia przy polu.
    expect((await obie(A, { data: DATA, masa: '95', wzrost: '0xA3' })).k).toMatchObject({ bledy: { wzrost: WZROST } });
    // Zwykły zapis liczby bez zmian.
    expect((await obie(A, { data: DATA, masa: '80,5', wzrost: '' })).k.zapis).toMatchObject({ weight: 80.5, height: null });
  });

  test('F6. brak masy albo daty: inne zdania', async () => {
    const masa = await obie(A, { data: DATA, wzrost: '170' });
    expect([masa.m.tekst, masa.k.bledy.masa]).toEqual(['Uzupełnij co najmniej wiek i masę, aby dodać punkt leczenia.', MASA]);
    const data = await obie(A, { masa: '95', wzrost: '170' });
    expect(data.m).toMatchObject({ kod: 'brak-daty', tekst: 'Punkt „Kontynuacja” wymaga daty wizyty — od niej liczą się tygodnie leczenia i okno oceny wg ChPL.' });
    expect(data.k.bledy.data).toBe('Podaj datę pomiaru, np. 18.11.2026.');
  });

  test('F7. dawka bez leku: moduł odmawia, Karta zapisuje', async () => {
    const bezLeku = A.map((x) => ({ ...x, drug: '', substance: '', dose: '' }));
    const { m, k } = await obie(bezLeku, { data: DATA, masa: '95', wzrost: '170', dawka: '1 mg' });
    expect(m).toMatchObject({ ok: false, kod: 'dawka-bez-leku' });
    expect(k.zapis).toMatchObject({ drug: '', dose: '1 mg' });
  });

  test('F8. drugi wpis tego dnia z tą samą masą: moduł przyjmuje, Karta pyta', async () => {
    const { m, k } = await obie(A, { data: '2026-06-09', masa: '96', wzrost: '170' });
    expect(m).toMatchObject({ ok: true, pytania: [] });
    expect(k).toMatchObject({ komunikat: 'Możliwy duplikat — 09.06.2026 jest już wpis 96 kg (gabinet). Zapisać drugi?', przyciski: ['Nie zapisuj', 'Zapisz mimo to'] });
  });

  test('F9. poprawka usuwa dawkę albo wzrost: oba pytają, innymi słowami', async () => {
    const dawka = await obie(A, { dawka: '' }, 1), wzrost = await obie(A, { wzrost: '' }, 1);
    expect([dawka.m.pytania[0].czego, wzrost.m.pytania[0].czego]).toEqual([['dawka'], ['wzrost']]);
    const przyciski = ['Wróć', 'Zapisz mimo to'];
    expect(dawka.k).toEqual({ bledy: {}, przyciski, komunikat: 'Bez dawki wpis zniknie z osi czasu, a ocena może się przesunąć albo wstrzymać.' });
    expect(wzrost.k).toEqual({ bledy: {}, przyciski, komunikat: 'Bez wzrostu wpis nie będzie miał BMI.' });
  });

  test('F10. poprawka przenosi wpis do innego cyklu: oba pytają, innymi słowami', async () => {
    const dwa = lista(...Z, p('W', '2026-09-08', 486, 97, 170, inne('0.25 mg')), p('K', '2026-10-06', 487, 96, 170, inne('0.25 mg')));
    const { m, k } = await obie(dwa, { data: '2026-07-07' }, 4);
    expect(m.pytania.map((q) => q.tekst)).toEqual(['Nowa data przenosi punkt z cyklu 2 do cyklu 1. Zapisać zmiany?']);
    expect(k.komunikat).toBe('Wpis przejdzie z cyklu 2 do cyklu 1.');
  });

  test('F11. poprawka wyprowadza Kontynuację za Zakończenie: oba pytają, innymi słowami', async () => {
    const { m, k } = await obie(Z, { data: DATA }, 1);
    expect(m).toMatchObject({ ok: true, pytania: [{ kod: 'cykl' }] });
    expect(m.pytania[0].tekst).toContain('powstanie osobny cykl 2 bez Włączenia');
    expect(k).toEqual({ bledy: {}, przyciski: ['Wróć', 'Zapisz mimo to'], komunikat: 'Powstanie cykl 2 bez Włączenia. Jego ocena się wstrzyma.' });
  });

  test('F12. data z przyszłości: oba pytają, innymi słowami', async () => {
    const { m, k } = await obie(A, { data: '2026-12-01', masa: '95', wzrost: '170' });
    expect(m.pytania.map((q) => q.tekst)).toEqual(['Data wizyty (01.12.2026) jest z przyszłości. Dodać mimo to?']);
    expect(k.komunikat).toBe('Data pomiaru (01.12.2026) jest z przyszłości. Zapisać mimo to?');
  });

  test('F13. wiek: moduł bierze go z pól, Karta liczy z daty urodzenia albo z innych wpisów', async () => {
    const pola = { data: DATA, masa: '95', wzrost: '170' };
    const { m, k } = await obie(A, pola), zData = await obie(A, pola, null, { urodzenieISO: '1986-01-20' });
    expect([m.punkt, k.zapis, zData.k.zapis].map((x) => [x.ageYears, x.ageMonths])).toEqual([[40, 6], [40, 5], [40, 7]]);
  });
});

describe('nazwane różnice: przyjęty wpis a zapis w dzienniku', () => {
  /** Wpis przyjęty przez moduł i monitor (lista bez zapisanego pacjenta) oraz to, co zrobi z nim dziennik. */
  function obie(pola) {
    const wpisane = { wiek: '13', mies: '1', masa: '60', wzrost: '160', data: '2026-06-09', dawka: '', lek: 'wegovy', ...pola };
    expect(W.porownajWpis(MONITOR, Wpisy, { lista: [], pola: wpisane, typ: 'start' })).toBe('');
    const r = Wpisy.sprawdzWpis([], W.wpisZPol(wpisane, 'start')), { ok, bledy, dane } = Dziennik.normalizuj(r.punkt);
    return { tabela: Wpisy.tabela(r.punkty, {})[0].wiersze[0].wiek, dziennik: ok ? [dane.ageYears, dane.ageMonths] : bledy };
  }
  test('Dz1. masa 501 kg i wzrost 261 cm: lista przyjmuje, dziennik odmawia', () => {
    expect([obie({ masa: '501' }).dziennik, obie({ wzrost: '261' }).dziennik]).toEqual([['masa'], ['wzrost']]);
    expect([obie({ masa: '500' }).dziennik, obie({ wzrost: '260' }).dziennik]).toEqual([[13, 1], [13, 1]]);
  });
  test('Dz2. ułamek lat i ujemne miesiące przy dodaniu: tabela pokazuje inny wiek, niż zapisze dziennik', () => {
    expect(obie({ wiek: '13,5', mies: '' })).toEqual({ tabela: '13 l. 6 mies.', dziennik: [13, 0] });
    expect(obie({ wiek: '13', mies: '-1' })).toEqual({ tabela: '12 l. 11 mies.', dziennik: [13, 0] });
  });
});

describe('nazwane różnice: moduł a sam monitor', () => {
  const l = lista(p('W', '2026-03-10', 480, 100), p('K', '2026-06-09', 483, 96), p('Z', '2026-08-04', 485, 95));
  const wpis = { type: 'continue', ageYears: '40', ageMonths: '6', weight: '95', height: '170', dateISO: '2026-09-08', dose: '', ...W.lek('wegovy') };

  const odmowaBezModulu = { ok: false, kod: 'brak-modulu', tekst: 'Nie wczytano reguł cykli leczenia. Odśwież stronę.', pola: [], wybor: null };

  test('Ma. bez reguł cykli albo VildaBmi: jawny brak wyniku zamiast wyniku bez reguł', () => {
    const { VildaBmi, VildaCykleLeczenia, VildaDziennikOtylosci, ObesityResponseCriteria } = MONITOR.okno;
    const wyniki = (okno) => { const M = W.modul(okno); return [M.tabela(l, { plec: 'F' }), M.przydzial(l, wpis), M.sprawdzWpis(l, wpis)]; };
    expect(wyniki({ VildaBmi, ObesityResponseCriteria })).toEqual([null, null, odmowaBezModulu]);
    expect(wyniki({ VildaBmi, ObesityResponseCriteria, VildaCykleLeczenia })).toEqual([null, null, odmowaBezModulu]);
    const [t, przydzial, sprawdzenie] = wyniki({ VildaCykleLeczenia, VildaDziennikOtylosci, ObesityResponseCriteria });
    expect(t).toBe(null);
    expect([przydzial.tekst, sprawdzenie.kod]).toEqual(['Ta wizyta rozpocznie cykl 2.', 'nowy-cykl-bez-wlaczenia']);
  });

  test.each([
    ['reguł cykli', 'VildaCykleLeczenia', null],
    ['rozpoznania substancji (obesity_response_criteria.js)', 'ObesityResponseCriteria', '−4,0%'], // tabela nie zapisuje, więc zostaje
  ])('Ma. bez %s monitor przyjmuje inny lek w tym samym cyklu, moduł odmawia', (_opis, nazwaModulu, wynikTabeli) => {
    const { okno } = MONITOR, usuniety = okno[nazwaModulu], aktywny = l.slice(0, 2);
    const pola = { wiek: '40', mies: '6', masa: '95', wzrost: '170', data: '2026-09-08', dawka: '', lek: 'saxenda' }, inny = W.wpisZPol(pola, 'continue');
    const wMonitorze = () => { MONITOR.ustaw(aktywny); MONITOR.wpisz(pola); MONITOR.zapisz('continue'); return MONITOR.punkty().length; };
    expect([Wpisy.sprawdzWpis(aktywny, inny).kod, wMonitorze()]).toEqual(['zmiana-substancji', 2]);
    delete okno[nazwaModulu];
    try {
      expect(wMonitorze()).toBe(3);
      expect([Wpisy.sprawdzWpis(aktywny, inny), Wpisy.przydzial(aktywny, inny)]).toEqual([odmowaBezModulu, null]);
      const t = Wpisy.tabela(aktywny, { plec: 'F' });
      expect(t && t[0].wynik.zmiana.tekst).toBe(wynikTabeli);
    } finally { okno[nazwaModulu] = usuniety; }
  });

  test('Mb. dawka bez wybranego leku przy leku spoza listy: ten sam kod, moduł nie odsyła do Karty', () => {
    const orlistat = l.slice(0, 2).map((x) => ({ ...x, drug: 'Orlistat', substance: '', dose: '120 mg' }));
    const pola = { wiek: '40', mies: '6', masa: '95', wzrost: '170', data: '2026-09-08', dawka: '120 mg', lek: '' };
    const zPacjentem = (id) => {
      MONITOR.okno._vildaCurrentPatientId = id;
      try {
        MONITOR.ustaw(orlistat);
        MONITOR.wpisz(pola);
        MONITOR.zapisz('continue');
        return MONITOR.komunikat().tekst;
      } finally { MONITOR.okno._vildaCurrentPatientId = null; }
    };
    const m = Wpisy.sprawdzWpis(orlistat, W.wpisZPol(pola, 'continue'));
    expect(m).toMatchObject({ kod: 'dawka-bez-leku', tekst: 'Wpisano dawkę, ale nie wybrano leku. Wybierz lek z listy albo usuń dawkę.' });
    expect(zPacjentem(null)).toBe(m.tekst);
    expect(zPacjentem('fikcyjna')).toContain('w Karcie pacjenta');
  });

  test('Mc. jedno zdanie o przydziale dla wszystkich rodzajów a zdanie dla wybranego rodzaju', () => {
    const wZakonczeniu = { ...wpis, dateISO: '2026-08-04' }, r = Wpisy.przydzial(l, wZakonczeniu);
    expect(W.porownajPrzydzial(MONITOR, Wpisy, { lista: l, pola: { wiek: '40', mies: '6', masa: '95', wzrost: '170', data: '2026-08-04', dawka: '', lek: 'wegovy' } })).toBe('');
    expect(r.tekst).toBe('Ta wizyta trafi do cyklu 1 (zakończony 04.08.2026).');
    expect(r.rodzaje.start.tekst).toBe('Ta wizyta rozpocznie cykl 2.');
    // Zdanie Zakończenia opisuje cykl po zapisie; monitor w trwającym cyklu bierze zawsze zdanie Kontynuacji.
    const trwa = Wpisy.przydzial(l.slice(0, 2), wpis);
    expect([trwa.tekst, trwa.rodzaje.end.tekst]).toEqual(['Ta wizyta trafi do cyklu 1 (aktywny, od 10.03.2026).', 'Ta wizyta trafi do cyklu 1 (zakończony 08.09.2026).']);
  });

  test('Md. zapisany punkt bez pola bmi — monitor je dopisuje, w dzienniku liczy je projekcja', () => {
    const aktywny = l.slice(0, 2), r = Wpisy.sprawdzWpis(aktywny, wpis);
    expect(r.punkt).not.toHaveProperty('bmi');
    MONITOR.ustaw(aktywny);
    MONITOR.wpisz({ wiek: '40', mies: '6', masa: '95', wzrost: '170', data: '2026-09-08', dawka: '', lek: 'wegovy' });
    MONITOR.zapisz('continue');
    expect(MONITOR.punkty().at(-1).bmi).toBe(32.9);
    // Poprawka masy nie zostawia BMI z poprzedniej masy.
    const zBmi = aktywny.map((x) => ({ ...x, bmi: 33.2 }));
    expect(Wpisy.sprawdzWpis(zBmi, { ...wpis, dateISO: '2026-06-09', weight: '80' }, { edytowany: 'p2' }).punkt).not.toHaveProperty('bmi');
  });

  test('Me. „– wybierz –” zapisane w dzienniku: monitor zapisanego pacjenta pisze „cyklu 1 (– wybierz)”, moduł nazywa substancję', () => {
    const zDziennika = l.slice(0, 1).map((x) => ({ ...x, ...W.lek('wybierz') }));
    expect(Dziennik.zloz([], zDziennika).punkty[0].drug).toBe('– wybierz –'); // projekcja niczego tu nie czyści
    MONITOR.ustaw([]);
    MONITOR.okno.obesityTherapyPoints = W.kopia(zDziennika); // listę z dziennika monitor bierze wprost (Dzrysuj)
    MONITOR.wpisz({ wiek: '40', mies: '6', masa: '95', wzrost: '170', data: '2026-09-08', dawka: '', lek: 'wegovy' });
    MONITOR.zapisz('continue');
    expect([MONITOR.komunikat().tekst, Wpisy.sprawdzWpis(zDziennika, wpis).tekst].map((x) => /wizyty cyklu 1 \(([^)]+)\)/.exec(x)[1])).toEqual(['– wybierz', 'Liraglutyd']);
  });

  test('Mf. poprawka dawnego wpisu z datą D.M.RRRR: pole daty monitora jest puste i pyta o usunięcie daty, moduł datę czyta', () => {
    const dawna = l.slice(0, 2).map((x) => ({ ...x, dateISO: x.dateISO.split('-').reverse().map(Number).join('.') }));
    MONITOR.ustaw(dawna);
    MONITOR.popraw('p2');
    expect(MONITOR.pola().data).toBe('');
    MONITOR.wpisz({ masa: '95' });
    MONITOR.zapisz('continue', true);
    expect(MONITOR.pytania).toEqual([expect.stringContaining('Usunięcie daty przestawi sortowanie')]);
    expect(Wpisy.sprawdzWpis(dawna, { ...dawna[1], weight: '95' }, { edytowany: 'p2' })).toMatchObject({ ok: true, punkt: { dateISO: '2026-06-09' }, pytania: [] });
  });
});

describe('moduł', () => {
  test('nie zmienia argumentów i oddaje te same obiekty wpisów', () => {
    const zamroz = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(zamroz); Object.freeze(x); } return x; };
    const l = zamroz(lista(p('W', '2026-03-10', 480, 100), p('K', '2026-06-09', 483, 96)));
    const wpis = zamroz({ type: 'continue', ageYears: '40', ageMonths: '6', weight: '95', height: '170', dateISO: '2026-09-08', dose: '1 mg', ...W.lek('wegovy') });
    const opcje = zamroz({ edytowany: 'p2' });
    expect(Wpisy.tabela(l, zamroz({ plec: 'F', siatka: 'OLAF' }))[0].wiersze.map((w) => w.punkt)).toEqual(l);
    expect(Wpisy.tabela(l, {})[0].wiersze[1].punkt).toBe(l[1]);
    expect(Wpisy.sprawdzWpis(l, wpis, opcje).ok).toBe(true);
    expect(Wpisy.przydzial(l, wpis, opcje).tekst).toBe('Ta wizyta trafi do cyklu 1 (aktywny, od 10.03.2026).');
  });

  test('działa bez strony: tylko moduły reguł, bez document i localStorage', () => {
    const okno = loadBrowserScript(W.PLIK, {});
    expect(Object.keys(okno.VildaOtyloscWpisy).sort()).toEqual(['VERSION', 'przydzial', 'sprawdzWpis', 'tabela']);
    expect(okno.VildaOtyloscWpisy.tabela(lista(p('W', '2026-03-10', 480, 100)), {})[0].wiersze[0]).toMatchObject({ rodzaj: 'Włączenie', masa: '100', bmi: { tekst: '34,6' } });
    const kod = readFileSync(new URL('../../' + W.PLIK, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
    expect(kod).not.toMatch(/document|localStorage|sessionStorage|indexedDB|VildaVault|dispatchEvent/);
  });

  // Od etapu 7 z `tabela` korzysta widok „Wpisy” Karty (P-OTYLOSC-WPISY-WIDOK), więc moduł ładuje każda strona, która ładuje widok.
  test('ładują go te strony, które ładują widok „Wpisy”, zaraz po nim, i ma go service worker; w kodzie używa go tylko ten widok', () => {
    const korzen = new URL('../../', import.meta.url);
    const pliki = readdirSync(korzen).filter((n) => /\.(html|js|mjs|json|webmanifest)$/.test(n) && n !== W.PLIK), tresc = (n) => readFileSync(new URL(n, korzen), 'utf8');
    const strony = pliki.filter((n) => n.endsWith('.html'));
    const zWidokiem = strony.filter((n) => tresc(n).includes('src="vilda_cykle_leczenia.js'));
    expect(zWidokiem).toEqual(['app.html', 'docpro.html', 'index.html', 'kalkulator-klirens.html', 'notatki.html', 'subskrypcja.html', 'terminarz.html', 'ustawienia.html']);
    expect(strony.filter((n) => tresc(n).includes('vilda_otylosc_wpisy.js'))).toEqual(zWidokiem);
    for (const n of zWidokiem) expect(tresc(n), n).toMatch(/<script (?:defer )?src="vilda_cykle_leczenia\.js\?v=\d+"(?: defer)?><\/script>\s*<script (?:defer )?src="vilda_otylosc_wpisy\.js\?v=\d+"(?: defer)?><\/script>/);
    expect(pliki.filter((n) => n.endsWith('.js') && tresc(n).includes('VildaOtyloscWpisy'))).toEqual(['vilda_cykle_leczenia.js']);
    expect(tresc('service-worker-kalorii.js')).toMatch(/\/vilda_otylosc_wpisy\.js\?v=\d+/);
  });
});

describe('próba kontrolna: zepsuty moduł daje różnice', () => {
  /** Pierwsza różnica zepsutego modułu wobec monitora na liście wprost podanej albo w 1500 losowaniach. */
  function pierwszaRoznica(kod, rodzaj, wprost) {
    const M = W.modul({ ...MONITOR.okno }, kod), r = W.losownik(99);
    if (wprost) return W.porownajTabele(MONITOR, M, wprost, { plec: 'F', siatka: 'OLAF' });
    for (let i = 0; i < 1500; i += 1) {
      const roznica = rodzaj === 'tabela' ? (({ punkty, kto }) => W.porownajTabele(MONITOR, M, punkty, kto))(W.losowaTabela(r, i))
        : rodzaj === 'wpis' ? W.porownajWpis(MONITOR, M, W.losowyWpis(r, Cykle)) : W.porownajPrzydzial(MONITOR, M, W.losowyPrzydzial(r, Cykle));
      if (roznica) return roznica;
    }
    return '';
  }
  const PARA = (a, b, m1 = 480, m2 = 480) => lista(p('W', a, m1, 125), p('K', b, m2, 124));

  test.each([
    ['dzień Włączenia liczony jako „po Włączeniu”', 'tabela', 'dni > 0 :', 'dni >= 0 :', PARA('2026-03-10', '2026-03-10')],
    ['ten sam miesiąc bez dat pominięty', 'tabela', 'wiekMies(p) >= wiekMies(odniesienie)', 'wiekMies(p) > wiekMies(odniesienie)', PARA('', '')],
    ['zero sprzed zaokrąglenia', 'tabela', 'widoczna === 0', 'pct === 0', lista(p('W', '2026-03-10', 480, 125), p('K', '2026-06-09', 483, 124.9375))],
    ['procent z wartości już zaokrąglonej', 'tabela', 'tekst: zeZnakiem(pct, 1)', 'tekst: zeZnakiem(widoczna, 1)'],
    ['wiek zaokrąglony w dół', 'tabela', 'return Math.round((p.ageYears', 'return Math.floor((p.ageYears'],
    ['BMI-SDS także w miesiącu 18. urodzin', 'tabela', 'mies >= DOROSLY_OD_MIES', 'mies > DOROSLY_OD_MIES', lista(p('W', '2026-03-10', 216, 80, 160))],
    ['wzrost z miejscem po przecinku', 'tabela', 'liczbaPL(p.height, 0)', 'liczbaPL(p.height, 1)'],
    ['data dzisiejsza jako przyszła', 'wpis', 'o.data > dzis', 'o.data >= dzis'],
    ['poprawka bez pierwszeństwa złego wzrostu', 'wpis', 'if (poprawka && zlyWzrost) return odmowaWzrostu();', ''],
    ['poprawka bez wyboru leku kasuje lek wpisu', 'wpis', 'if (zapisany && !o.drug && !o.substance)', 'if (false)'],
    ['wybór „Cykl bez Włączenia” bez skutku', 'wpis', 'bezWlaczenia: !!opc.bezWlaczenia', 'bezWlaczenia: false'],
    ['lek „– wybierz –” z dawnego wpisu brany za nazwę', 'wpis', 'drug === p.drug && substance === p.substance ? p', 'true ? p'],
    ['numer nowego wpisu pominięty', 'wpis', 'id: maId(idNowego) ? idNowego :', 'id: false ? idNowego :'],
    ['nowy cykl nazwany istniejącym', 'przydzial', 'numer > ileCykli', 'numer >= ileCykli'],
    ['zdanie monitora od Włączenia zamiast od Kontynuacji', 'przydzial', "var RODZAJE = ['continue', 'start', 'end']", "var RODZAJE = ['start', 'continue', 'end']"],
  ])('%s', { timeout: 60_000 }, (_opis, rodzaj, z, na, wprost) => {
    if (wprost) expect(pierwszaRoznica(W.zepsuty(z, z), rodzaj, wprost)).toBe('');
    expect(pierwszaRoznica(W.zepsuty(z, na), rodzaj, wprost)).not.toBe('');
  });
});
