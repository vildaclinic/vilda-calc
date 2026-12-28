import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY etap 4a, rata 1 (VildaGhPunkty wersja 5) — reguła zmiany listy punktów GH: sprawdzZmiane,
// sprawdzUsuniecie, usun. Decyzja właściciela z makiety 4a: „reguły kursu (VildaGhPunkty) sprawdzają także edycję
// i usuwanie”. Zmiana nie może uczynić kursów sprzecznymi: punkt oceniony „surowo” (jak nowy punkt na liście bez siebie,
// sprawdzRodzaj bez pomin, w swoim wieku) nie może dostać odmowy, której przed zmianą nie miał, ani innej (para id + kod —
// recenzja raty 1, B1). Niezmiennik „kurs nie traci Włączenia” (decyzja właściciela 2026-12-02): punkt obecny przed
// i po zmianie, inny niż samo Włączenie swojego kursu, nie przechodzi z kursu z Włączeniem do kursu bez Włączenia —
// odmowa 'kurs-bez-wlaczenia' przed oceną surową, gdy Włączenie zniknęło albo zmieniło rodzaj lub wiek; inaczej
// kursy-sprzeczne z regułą 'punkt-bez-wlaczenia'. Testy wołają PRAWDZIWE vilda_gh_punkty.js i vilda_trajectory_analysis.js (ghKursy).
// Przypadki: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-ZMIANA (mapa punktów §5.2, mapa ryzyk §12, krytyk 4a B1, W5, W6)
// i siatka list osiągalnych przez kolejne dodania przepuszczone przez sprawdzRodzaj.
// To nie jest test kliniczny: wieki są fikcyjne. Dane wyłącznie FIKCYJNE.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const w = loadBrowserScript('vilda_gh_punkty.js', {});
loadBrowserScript('vilda_trajectory_analysis.js', w);
const A = w.VildaGhPunkty;

const DRUGIE_WLACZENIE = 'Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”.';
const ZAKONCZENIE_NIE_OSTATNIE = '„Zakończenie leczenia” musi być ostatnim punktem kursu.';
const ZAKONCZENIE_BEZ_KURSU = '„Zakończenie leczenia” zamyka kurs leczenia — musi je poprzedzać co najmniej jeden punkt tego kursu.';
const ZAKONCZENIE_TEN_SAM_MIESIAC = '„Zakończenie leczenia” nie może być w tym samym miesiącu co „Włączenie leczenia” tego kursu.';
const KONTYNUACJA_PO_ZAKONCZENIU = 'Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).';
const DANE = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';
const ODSWIEZ = 'Nie zapisano: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.';
const SPRZECZNE = 'Nie zapisano: kursy leczenia stałyby się sprzeczne.';
const BRAK_PUNKTU = 'Nie zapisano: tego punktu nie ma już na liście punktów leczenia.';
const POWTORZONE_ID = 'Nie zapisano: dwa punkty na liście punktów leczenia mają ten sam identyfikator, więc nie da się bezpiecznie sprawdzić zmiany.';
const BEZ_WLACZENIA = 'Nie zapisano: kurs leczenia zostałby bez „Włączenia leczenia”, a ma inne punkty. Włączenie można poprawić, ale musi pozostać „Włączeniem leczenia” tego kursu.';
const BEZ_WLACZENIA_USUNIECIE = 'Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw usuń pozostałe punkty kursu.';
const PUNKT_BEZ_WLACZENIA = 'Ten punkt należy do kursu z „Włączeniem leczenia” i nie może przejść do kursu bez Włączenia.';
// P-GH-DO-KARTY etap 4a, rata 3 (decyzje właściciela 2026-12-03, P-7 i P-8): każda odmowa usunięcia zaczyna się od
// „Nie usunięto:”; odmowa reguły kursów dla punktu kursu zamkniętego przed późniejszym kursem kończy się zdaniem POZNIEJSZE.
const SPRZECZNE_US = 'Nie usunięto: kursy leczenia stałyby się sprzeczne.';
const BRAK_PUNKTU_US = 'Nie usunięto: tego punktu nie ma już na liście punktów leczenia.';
const POWTORZONE_ID_US = 'Nie usunięto: dwa punkty na liście punktów leczenia mają ten sam identyfikator, więc nie da się bezpiecznie sprawdzić zmiany.';
const ODSWIEZ_US = 'Nie usunięto: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.';
const POZNIEJSZE = 'Ten kurs usuniesz po usunięciu późniejszych kursów.'; // od 5C 4 (2026-12-23)

const TYP = { W: 'start', K: 'continue', Z: 'end' };
// Fikcyjny punkt w kształcie zapisu (15 kluczy). Wiek w miesiącach.
const punkt = (id, typ, wiekM, nadpisania = {}) => ({
  id, type: TYP[typ] || typ, ageYears: Math.floor(wiekM / 12), ageMonths: wiekM % 12, weight: 30, height: 130,
  boneAge: null, dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.9, ...nadpisania,
});
// Lista z zapisu „W7 K8 Z9” (lata, pełne lata = 12 mies.); id = zapis, np. 'W7', 'Z9'.
const lista = (zapis) => zapis.split(/\s+/).map((t) => punkt(t, t[0], Number(t.slice(1)) * 12));
const zmien = (L, id, zmiany) => L.map((p) => (String(p.id) === String(id) ? { ...p, ...zmiany } : p));
const wiek = (lata, mies = 0) => ({ ageYears: lata, ageMonths: mies });
// Wynik bez referencji punktu (punkt porównujemy osobno po id).
const bezPunktu = ({ punkt: p, ...reszta }) => ({ ...reszta, ...(p ? { punktId: p.id } : {}) });
const sprzeczne = (nazwa, wiekTekst, tekst) => `${SPRZECZNE} Punkt „${nazwa}” (${wiekTekst}): ${tekst}`;
// Ta sama odmowa przy usunięciu (P-7); docpro — punkt kursu zamkniętego przed późniejszym kursem (P-8).
const sprzeczneUs = (nazwa, wiekTekst, tekst, docpro = false) => `${SPRZECZNE_US} Punkt „${nazwa}” (${wiekTekst}): ${tekst}`
  + (docpro ? ` ${POZNIEJSZE}` : '');
// Odmowa niezmiennika „kurs nie traci Włączenia” (bez referencji punktu): punktId — Włączenie z listy „przed”.
const bezWl = (punktId, kurs, komunikat = BEZ_WLACZENIA) => ({ ok: false, kod: 'kurs-bez-wlaczenia', komunikat, punktId, kurs });
const bezWlUs = (punktId, kurs, docpro = false) => bezWl(punktId, kurs, BEZ_WLACZENIA_USUNIECIE + (docpro ? ` ${POZNIEJSZE}` : ''));

describe('API wersji 5: nowe funkcje i teksty', () => {
  it('wersja 5, funkcje sprawdzZmiane, sprawdzUsuniecie, usun, podawanaZPunktu; nowe teksty dosłownie', () => {
    expect(A.wersja).toBe(5);
    for (const f of ['sprawdzZmiane', 'sprawdzUsuniecie', 'usun', 'podawanaZPunktu']) expect(typeof A[f], f).toBe('function');
    expect(A.KOMUNIKATY.kursySprzeczne).toBe(SPRZECZNE);
    expect(A.KOMUNIKATY.brakPunktu).toBe(BRAK_PUNKTU);
    expect(A.KOMUNIKATY.powtorzoneId).toBe(POWTORZONE_ID);
    expect(A.KOMUNIKATY.kursBezWlaczenia).toBe(BEZ_WLACZENIA);
    expect(A.KOMUNIKATY.kursBezWlaczeniaUsuniecie).toBe(BEZ_WLACZENIA_USUNIECIE);
    expect(A.KOMUNIKATY.punktBezWlaczenia).toBe(PUNKT_BEZ_WLACZENIA);
    expect(A.KOMUNIKATY.kursZamknietyUsuniecie).toBe(POZNIEJSZE);
  });
});

describe('Usuwanie — przypadki z mapy punktów §5.2 (wejście → wynik)', () => {
  const WZNOWIENIE = lista('W7 K8 Z9 W10 K11');
  const PRZYPADKI = [
    // [lista, usuwany, oczekiwany wynik]
    // W7: K8 i Z9 zostałyby w kursie bez Włączenia (dawniej: Z9 „musi być ostatnim punktem kursu”).
    // Kurs 1 zamknięty Z9, potem kurs 2 (W10) — odmowa kończy się zdaniem o późniejszych kursach (P-8).
    [WZNOWIENIE, 'W7', bezWlUs('W7', 1, true)],
    [WZNOWIENIE, 'K8', null],
    [WZNOWIENIE, 'Z9', { kod: 'kursy-sprzeczne', regula: 'drugie-wlaczenie', punktId: 'W7',
      komunikat: sprzeczneUs('Włączenie leczenia', '7 l. 0 mies.', DRUGIE_WLACZENIE, true) }],
    // W10: K11 zostałaby w kursie bez Włączenia (dawniej: Z9 „nie ostatnie”, K11 — Kontynuacja po Zakończeniu).
    [WZNOWIENIE, 'W10', bezWlUs('W10', 2)],
    [WZNOWIENIE, 'K11', null],
    // W7 K8 Z9 − W7: K8 i Z9 bez Włączenia (dawniej zgoda — krytyk W5, rozstrzygnięty decyzją właściciela 2026-12-02).
    [lista('W7 K8 Z9'), 'W7', bezWlUs('W7', 1)],
    ...['K8', 'Z9'].map((id) => [lista('W7 K8 Z9'), id, null]),
    // Stary zapis W2 (Z9 i K10 z odmową surową przed): usunięcie W7 zostawia Z9 w kursie bez Włączenia (K10 była już
    // w kursie bez Włączenia — jej reguła nie dotyczy). Usunięcie K10 zdejmuje odmowę Z9 — zgoda.
    // K10 po Z9 otwiera kurs 2 (bez Włączenia), więc kurs 1 jest zamknięty przed późniejszym kursem (P-8).
    [lista('W7 Z9 K10'), 'W7', bezWlUs('W7', 1, true)],
    [lista('W7 Z9 K10'), 'K10', null],
    // Wizyta przed leczeniem K7: usunięcie W8 zostawia K7 i K9 w kursie bez Włączenia (dawniej zgoda).
    [lista('K7 W8 K9'), 'W8', bezWlUs('W8', 1)],
    ...['K7', 'K9'].map((id) => [lista('K7 W8 K9'), id, null]),
  ];
  for (const [L, id, oczekiwany] of PRZYPADKI) {
    it(`${L.map((p) => p.id).join(' ')} − ${id} → ${oczekiwany ? oczekiwany.regula || oczekiwany.kod : 'zgoda'}`, () => {
      const r = A.sprawdzUsuniecie(L, id);
      if (!oczekiwany) {
        expect(r).toEqual({ ok: true });
        return;
      }
      expect(bezPunktu(r)).toEqual({ ok: false, ...oczekiwany });
      // Punkt z listy „przed” (przy usunięciu Włączenia — usunięty obiekt).
      expect(r.punkt).toBe(L.find((p) => p.id === oczekiwany.punktId));
    });
  }

  it('W7 Z9 K10: Z9 ma odmowę przed („nie ostatnie”), po usunięciu W7 — inną („bez kursu”); niezmiennik Włączenia idzie pierwszy', () => {
    const L = lista('W7 Z9 K10');
    const z9 = L[1];
    const przed = A.sprawdzRodzaj(L.filter((p) => p !== z9), 'end', { wiekM: 108 });
    const po = A.sprawdzRodzaj([L[2]], 'end', { wiekM: 108 });
    expect([przed.kod, po.kod]).toEqual(['zakonczenie-nie-ostatnie', 'zakonczenie-bez-kursu']);
    expect(A.sprawdzUsuniecie(L, 'W7').kod).toBe('kurs-bez-wlaczenia');
  });
});

describe('Edycja i usuwanie — mapa ryzyk §12 (W 84, K 90, Z 100, W 110, K 115; wiek w miesiącach)', () => {
  const L = [punkt('w1', 'W', 84), punkt('k1', 'K', 90), punkt('z1', 'Z', 100), punkt('w2', 'W', 110), punkt('k2', 'K', 115)];
  const m = (mies) => wiek(Math.floor(mies / 12), mies % 12);
  const PRZYPADKI = [
    ['edycja K 115 → 105 (przerwa po Z)', zmien(L, 'k2', m(105)), 'k2', 'kontynuacja-po-zakonczeniu'],
    ['edycja K 90 → 102', zmien(L, 'k1', m(102)), 'k1', 'kontynuacja-po-zakonczeniu'],
    // W 110 przechodzi do kursu 1 (dawniej „drugie Włączenie”): K 115 zostaje w kursie bez Włączenia.
    ['edycja W 110 → 95 (przed Z)', zmien(L, 'w2', m(95)), 'w2', 'kurs-bez-wlaczenia'],
    ['edycja Z 100 → 112', zmien(L, 'z1', m(112)), 'z1', 'zakonczenie-nie-ostatnie'],
    ['edycja Z 100 → 85', zmien(L, 'z1', m(85)), 'z1', 'zakonczenie-nie-ostatnie'],
    ['edycja W 84 → 92 (za K 90)', zmien(L, 'w1', m(92)), null, null],
    ['edycja rodzaju K 115 → Z', zmien(L, 'k2', { type: 'end' }), null, null],
    ['usunięcie Z 100', L.filter((p) => p.id !== 'z1'), 'w1', 'drugie-wlaczenie'],
    // Usunięcia Włączeń (dawniej Z 100 „musi być ostatnim”): sprawdzZmiane z tekstem edycji, sprawdzUsuniecie — usunięcia.
    ['usunięcie W 110', L.filter((p) => p.id !== 'w2'), 'w2', 'kurs-bez-wlaczenia'],
    ['usunięcie W 84', L.filter((p) => p.id !== 'w1'), 'w1', 'kurs-bez-wlaczenia'],
  ];
  for (const [nazwa, po, punktId, regula] of PRZYPADKI) {
    it(`${nazwa} → ${regula || 'zgoda'}`, () => {
      const r = A.sprawdzZmiane(L, po);
      if (!regula) expect(r).toEqual({ ok: true });
      else if (regula === 'kurs-bez-wlaczenia') {
        expect(bezPunktu(r)).toEqual(bezWl(punktId, punktId === 'w1' ? 1 : 2));
        expect(r.punkt).toBe(L.find((p) => p.id === punktId));
      } else {
        expect([r.ok, r.kod, r.regula, r.punkt && r.punkt.id]).toEqual([false, 'kursy-sprzeczne', regula, punktId]);
        expect(r.komunikat.startsWith(SPRZECZNE + ' Punkt „')).toBe(true);
      }
    });
  }
});

describe('Krytyk 4a B1: edycja przechodzi sprawdzRodzaj(pomin), a psuje inne punkty — sprawdzZmiane odmawia', () => {
  const L = lista('W7 K8 Z9 W10 K11');
  const PRZYPADKI = [
    ['Z9 → Kontynuacja', 'Z9', { type: 'continue' }, 'continue', 108, 'W7', 'Włączenie leczenia', '7 l. 0 mies.', DRUGIE_WLACZENIE],
    ['Z9 → wiek 12;0', 'Z9', wiek(12), 'end', 144, 'W7', 'Włączenie leczenia', '7 l. 0 mies.', DRUGIE_WLACZENIE],
  ];
  for (const [nazwa, id, zmiany, typ, wiekM, punktId, rodzaj, wiekTekst, tekst] of PRZYPADKI) {
    it(nazwa, () => {
      // Dzisiejsza reguła edycji (monitor DocPro) przepuszcza.
      expect(A.sprawdzRodzaj(L, typ, { pomin: id, wiekM })).toEqual({ ok: true });
      const r = A.sprawdzZmiane(L, zmien(L, id, zmiany));
      expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', komunikat: sprzeczne(rodzaj, wiekTekst, tekst),
        punktId, regula: tekst === DRUGIE_WLACZENIE ? 'drugie-wlaczenie' : 'zakonczenie-nie-ostatnie' });
    });
  }
  it('W7 → Kontynuacja: przechodzi sprawdzRodzaj(pomin), a kurs 1 traci Włączenie → „kurs-bez-wlaczenia” (dawniej Z9 „nie ostatnie”)', () => {
    expect(A.sprawdzRodzaj(L, 'continue', { pomin: 'W7', wiekM: 84 })).toEqual({ ok: true });
    const r = A.sprawdzZmiane(L, zmien(L, 'W7', { type: 'continue' }));
    expect(bezPunktu(r)).toEqual(bezWl('W7', 1));
    expect(r.punkt).toBe(L[0]);
  });
  it('edycje bez nowych odmów przechodzą: poprawka wzrostu i dawki, Z9 → 9;6, K11 → Z, K8 → 7;6', () => {
    for (const po of [zmien(L, 'Z9', { height: 140, doseAbs: 1.1 }), zmien(L, 'Z9', wiek(9, 6)), zmien(L, 'K11', { type: 'end' }),
      zmien(L, 'K8', wiek(7, 6))]) {
      expect(A.sprawdzZmiane(L, po)).toEqual({ ok: true });
    }
  });
  it('W7 K8 Z9 − Z9 → zgoda; nowy punkt K10 po Z9 → nowa odmowa samego punktu (Kontynuacja po Zakończeniu)', () => {
    const L3 = lista('W7 K8 Z9');
    expect(A.sprawdzUsuniecie(L3, 'Z9')).toEqual({ ok: true });
    const r = A.sprawdzZmiane(L3, [...L3, punkt('K10', 'K', 120)]);
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', regula: 'kontynuacja-po-zakonczeniu', punktId: 'K10',
      komunikat: sprzeczne('Kontynuacja leczenia', '10 l. 0 mies.', KONTYNUACJA_PO_ZAKONCZENIU) });
  });
});

describe('Niezmiennik „kurs nie traci Włączenia” (decyzja właściciela 2026-12-02) — wejście → wynik', () => {
  it('W7 K8 K9 − W7 → odmowa z tekstem usunięcia (Włączenie z listy „przed”, kurs 1)', () => {
    const L = lista('W7 K8 K9');
    const r = A.sprawdzUsuniecie(L, 'W7');
    expect(bezPunktu(r)).toEqual(bezWlUs('W7', 1));
    expect(r.punkt).toBe(L[0]);
    // sprawdzZmiane na tej samej zmianie: ten sam wynik z tekstem edycji.
    expect(bezPunktu(A.sprawdzZmiane(L, A.usun(L, 'W7')))).toEqual(bezWl('W7', 1));
  });
  it('W7 − W7 → zgoda (kurs z samym Włączeniem); W7 → Kontynuacja → zgoda (samo Włączenie się nie liczy)', () => {
    expect(A.sprawdzUsuniecie(lista('W7'), 'W7')).toEqual({ ok: true });
    expect(A.sprawdzZmiane(lista('W7'), zmien(lista('W7'), 'W7', { type: 'continue' }))).toEqual({ ok: true });
  });
  it('W7 K8: edycja W7 → Kontynuacja → odmowa z tekstem edycji', () => {
    const L = lista('W7 K8');
    expect(A.sprawdzRodzaj(L, 'continue', { pomin: 'W7', wiekM: 84 })).toEqual({ ok: true });
    expect(bezPunktu(A.sprawdzZmiane(L, zmien(L, 'W7', { type: 'continue' })))).toEqual(bezWl('W7', 1));
  });
  it('W7 W8 K9 − W7 → zgoda (drugie Włączenie W8 zostaje Włączeniem kursu, jego odmowa „drugie Włączenie” znika)', () => {
    expect(A.sprawdzUsuniecie(lista('W7 W8 K9'), 'W7')).toEqual({ ok: true });
  });
  it('W 84, K 90, Z 96, W 102, K 108 − W 84 → odmowa z tekstem usunięcia przed oceną surową (recenzja raty 1, W1)', () => {
    const L = [punkt('w1', 'W', 84), punkt('k1', 'K', 90), punkt('z1', 'Z', 96), punkt('w2', 'W', 102), punkt('k2', 'K', 108)];
    const r = A.sprawdzUsuniecie(L, 'w1');
    expect(bezPunktu(r)).toEqual(bezWlUs('w1', 1, true));
    expect(r.punkt).toBe(L[0]);
    // W 84 → K 84 (przechodzi sprawdzRodzaj(pomin)) — ten sam niezmiennik, tekst edycji.
    expect(A.sprawdzRodzaj(L, 'continue', { pomin: 'w1', wiekM: 84 })).toEqual({ ok: true });
    expect(bezPunktu(A.sprawdzZmiane(L, zmien(L, 'w1', { type: 'continue' })))).toEqual(bezWl('w1', 1));
    // Bez niezmiennika ocena surowa dałaby Z 96 „musi być ostatnim punktem kursu” (tekst, który nie opisuje przyczyny).
    const bezW = L.slice(1);
    expect(A.sprawdzRodzaj(bezW.filter((p) => p.id !== 'z1'), 'end', { wiekM: 96 }).kod).toBe('zakonczenie-nie-ostatnie');
  });
  it('K8 K9 (bez Włączenia — P-GH-BEZ-STARTU) − K8 → zgoda (kursu bez Włączenia przed zmianą reguła nie dotyczy)', () => {
    expect(A.sprawdzUsuniecie(lista('K8 K9'), 'K8')).toEqual({ ok: true });
    expect(A.sprawdzUsuniecie(lista('K8 K9'), 'K9')).toEqual({ ok: true });
  });
  it('W7 K8 Z9 W10 K11 − W10 → odmowa (K11 traci Włączenie; kurs 2)', () => {
    const L = lista('W7 K8 Z9 W10 K11');
    const r = A.sprawdzUsuniecie(L, 'W10');
    expect(bezPunktu(r)).toEqual(bezWlUs('W10', 2));
    expect(r.punkt).toBe(L[3]);
  });
  it('K7 W8 − W8 → odmowa: wizyta przed leczeniem K7 zostałaby w kursie bez Włączenia (tekst mówi „inne punkty”, nie „dalsze”)', () => {
    expect(bezPunktu(A.sprawdzUsuniecie(lista('K7 W8'), 'W8'))).toEqual(bezWlUs('W8', 1));
  });
  it('edycja wieku Włączenia za dalsze punkty — faktyczny wynik', () => {
    // Kurs 1: Włączenie może stać po Kontynuacjach (wizyty przed leczeniem — P-GH-WZNOWIENIE, część 2), więc
    // W7 → 9;6 w W7 K8 K9 zostawia Włączenie w tym samym kursie (K8, K9, W 9;6) — zgoda.
    const L = lista('W7 K8 K9');
    expect(A.sprawdzZmiane(L, zmien(L, 'W7', wiek(9, 6)))).toEqual({ ok: true });
    // Za Zakończenie: W7 → 9;6 w W7 K8 Z9 — W trafia do nowego kursu, K8 i Z9 zostają bez Włączenia.
    const L2 = lista('W7 K8 Z9');
    expect(bezPunktu(A.sprawdzZmiane(L2, zmien(L2, 'W7', wiek(9, 6))))).toEqual(bezWl('W7', 1));
    // Do miesiąca Zakończenia: Włączenie z miesiąca Zakończenia otwiera nowy kurs (ghKursy) — odmowa.
    expect(bezPunktu(A.sprawdzZmiane(L2, zmien(L2, 'W7', wiek(9))))).toEqual(bezWl('W7', 1));
    // Przed Zakończeniem (W7 → 8;6) — zgoda.
    expect(A.sprawdzZmiane(L2, zmien(L2, 'W7', wiek(8, 6)))).toEqual({ ok: true });
    // Kurs po Zakończeniu: Włączenie musi być pierwszym punktem kursu — reguła kursów (ocena surowa), nie niezmiennik:
    // W10 → 11;6 w W7 K8 Z9 W10 K11 K12 → „Włączenie leczenia” nie może być późniejsze niż pierwszy punkt…
    const L3 = lista('W7 K8 Z9 W10 K11 K12');
    const r = A.sprawdzZmiane(L3, zmien(L3, 'W10', wiek(11, 6)));
    expect([r.kod, r.regula, r.punkt.id]).toEqual(['kursy-sprzeczne', 'wlaczenie-pozniej', 'W10']);
    // W10 → 8;6 (przed Z9, do kursu 1): K11 i K12 zostają bez Włączenia — niezmiennik.
    expect(bezPunktu(A.sprawdzZmiane(L3, zmien(L3, 'W10', wiek(8, 6))))).toEqual(bezWl('W10', 2));
  });
  it('edycja samych wartości Włączenia (dawka, masa, wzrost, IGF-1, preparat) → zgoda', () => {
    const L = lista('W7 K8 Z9 W10 K11');
    for (const id of ['W7', 'W10']) {
      expect(A.sprawdzZmiane(L, zmien(L, id, { dose: 0.035, doseAbs: 1.05, weight: 31.2 }))).toEqual({ ok: true });
      expect(A.sprawdzZmiane(L, zmien(L, id, { height: 128.4, igf1: 210, drug: 'Genotropin 12 mg' }))).toEqual({ ok: true });
    }
  });
  it('Włączenie, które traci wiek (rodzaj „start”), zostawia odmowę „wartosci” ocenie surowej', () => {
    const L = lista('W7 K8 Z9 W10 K11');
    const r = A.sprawdzZmiane(L, zmien(L, 'W7', wiek(0, 0)));
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'wartosci', komunikat: DANE, punktId: 'W7' });
    // Ten sam punkt jako inny rodzaj spoza start/continue/end (bez oceny surowej) — niezmiennik odmawia.
    expect(A.sprawdzZmiane(L, zmien(L, 'W7', { type: 'stop', ...wiek(0, 0) })).kod).toBe('kurs-bez-wlaczenia');
  });
  it('Włączenie bez zmian, a punkt przechodzi do kursu bez Włączenia → kursy-sprzeczne, reguła „punkt-bez-wlaczenia”', () => {
    // K 84, K 84, Z 84, W 96, K 96 (osiągalna dodaniami; kurs 1 bez Włączenia). Z 84 → 96: K 96 (przy równym wieku
    // Kontynuacja przed Zakończeniem) przechodzi do kursu 1 — ocena surowa nie odmawia, niezmiennik tak.
    const L = [punkt('k1', 'K', 84), punkt('k2', 'K', 84), punkt('z1', 'Z', 84), punkt('w', 'W', 96), punkt('k3', 'K', 96)];
    let M = [];
    for (const p of L) {
      expect(A.sprawdzRodzaj(M, p.type, { wiekM: p.ageYears * 12 + p.ageMonths }), p.id).toEqual({ ok: true });
      M = [...M, p];
    }
    const po = zmien(L, 'z1', wiek(8));
    const r = A.sprawdzZmiane(L, po);
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', regula: 'punkt-bez-wlaczenia', punktId: 'k3',
      komunikat: sprzeczne('Kontynuacja leczenia', '8 l. 0 mies.', PUNKT_BEZ_WLACZENIA) });
    expect(r.punkt).toBe(po[4]);
    // Ta sama reguła, gdy przesuwany jest sam punkt (K 96 → 7;0) — punkt zmieniony zgłaszany.
    const r2 = A.sprawdzZmiane(L, zmien(L, 'k3', wiek(7)));
    expect([r2.kod, r2.regula, r2.punkt.id, r2.komunikat]).toEqual(['kursy-sprzeczne', 'punkt-bez-wlaczenia', 'k3',
      sprzeczne('Kontynuacja leczenia', '7 l. 0 mies.', PUNKT_BEZ_WLACZENIA)]);
  });
});

describe('Dodawanie: Karta stosuje sprawdzRodzaj, nie sprawdzZmiane (decyzja właściciela 2026-12-02) — dlaczego', () => {
  it('K 65, Z 83 + W 96: sprawdzRodzaj przepuszcza, ocena surowa sprawdzZmiane dałaby fałszywą odmowę Z 83', () => {
    const L = [punkt('k', 'K', 65), punkt('z', 'Z', 83)];
    expect(A.sprawdzRodzaj(L, 'start', { wiekM: 96 })).toEqual({ ok: true });
    const r = A.sprawdzZmiane(L, [...L, punkt('w', 'W', 96)]);
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', regula: 'zakonczenie-nie-ostatnie', punktId: 'z',
      komunikat: sprzeczne('Zakończenie leczenia', '6 l. 11 mies.', ZAKONCZENIE_NIE_OSTATNIE) });
    // Lista po takim dodaniu ma odmowę „przed”: zmiany, które zostawiają tę samą odmowę, przechodzą; usunięcie K 65
    // zostawia Z 83 bez kursu — inna odmowa, więc nowa (recenzja raty 1, B1; kurs 1 nie miał Włączenia).
    const L2 = [...L, punkt('w', 'W', 96)];
    expect(A.sprawdzZmiane(L2, zmien(L2, 'w', { height: 141 }))).toEqual({ ok: true });
    expect(A.sprawdzZmiane(L2, zmien(L2, 'z', { height: 141, doseAbs: 1.2 }))).toEqual({ ok: true });
    const r2 = A.sprawdzUsuniecie(L2, 'k');
    expect([r2.kod, r2.regula, r2.punkt.id]).toEqual(['kursy-sprzeczne', 'zakonczenie-bez-kursu', 'z']);
  });
  it('K 90, Z 96 + W 102 (dalej K 108): dodania w kolejności wieku przechodzą sprawdzRodzaj, sprawdzZmiane przy dodaniu odmawia', () => {
    let M = [];
    for (const [id, t, m] of [['k1', 'K', 90], ['z1', 'Z', 96], ['w2', 'W', 102], ['k2', 'K', 108]]) {
      expect(A.sprawdzRodzaj(M, TYP[t], { wiekM: m }), id).toEqual({ ok: true });
      M = [...M, punkt(id, t, m)];
    }
    expect(A.sprawdzZmiane(M.slice(0, 2), M.slice(0, 3)).regula).toBe('zakonczenie-nie-ostatnie');
  });
});

describe('Recenzja raty 1, B1 — para id + kod; znane ograniczenia', () => {
  it('zmiana kodu istniejącej odmowy JEST nową odmową (K 84, Z 84, W 84 − K 84: Z 84 „nie ostatnie” → „ten sam miesiąc”)', () => {
    // Lista osiągalna kolejnymi dodaniami; kurs 1 (K 84, Z 84) nie ma Włączenia, więc niezmiennik Włączenia nie działa.
    let L = [];
    for (const [id, t, m] of [['k', 'K', 84], ['z', 'Z', 84], ['w', 'W', 84]]) {
      expect(A.sprawdzRodzaj(L, TYP[t], { wiekM: m }), id).toEqual({ ok: true });
      L = [...L, punkt(id, t, m)];
    }
    const z = L[1];
    expect(A.sprawdzRodzaj(L.filter((p) => p !== z), 'end', { wiekM: 84 }).kod).toBe('zakonczenie-nie-ostatnie');
    const r = A.sprawdzUsuniecie(L, 'k');
    // K 84 i Z 84 to kurs 1 (zamknięty), W 84 — kurs 2: odmowa usunięcia z przedrostkiem i zdaniem o późniejszych kursach (P-7, P-8).
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', regula: 'zakonczenie-ten-sam-miesiac', punktId: 'z',
      komunikat: sprzeczneUs('Zakończenie leczenia', '7 l. 0 mies.', ZAKONCZENIE_TEN_SAM_MIESIAC, true) });
    // sprawdzZmiane na tej samej zmianie — tekst zapisu bez zdania o późniejszych kursach.
    expect(A.sprawdzZmiane(L, A.usun(L, 'k')).komunikat).toBe(sprzeczne('Zakończenie leczenia', '7 l. 0 mies.', ZAKONCZENIE_TEN_SAM_MIESIAC));
  });
  it('W 84, Z 90, W 96, K 96: W 84 → K 96 (przechodzi sprawdzRodzaj(pomin)) i usunięcie W 84 — Z 90 traci Włączenie', () => {
    let L = [];
    for (const [id, t, m] of [['w1', 'W', 84], ['z1', 'Z', 90], ['w2', 'W', 96], ['k2', 'K', 96]]) {
      expect(A.sprawdzRodzaj(L, TYP[t], { wiekM: m }), id).toEqual({ ok: true });
      L = [...L, punkt(id, t, m)];
    }
    expect(A.sprawdzRodzaj(L, 'continue', { pomin: 'w1', wiekM: 96 })).toEqual({ ok: true });
    expect(bezPunktu(A.sprawdzZmiane(L, zmien(L, 'w1', { type: 'continue', ...wiek(8, 0) })))).toEqual(bezWl('w1', 1));
    expect(bezPunktu(A.sprawdzUsuniecie(L, 'w1'))).toEqual(bezWlUs('w1', 1, true));
    // Wynik nie zależy od przypadkowej K w miesiącu W 96.
    expect(bezPunktu(A.sprawdzUsuniecie(L.filter((p) => p.id !== 'k2'), 'w1'))).toEqual(bezWlUs('w1', 1, true));
  });
  it('znane ograniczenie: kurs zamknięty Zakończeniem, po którym jest dalszy kurs (np. błędnie wpisany W 84, Z 90 przed W 96), da się usunąć punkt po punkcie tylko po usunięciu późniejszych kursów', () => {
    const L = [punkt('w1', 'W', 84), punkt('z1', 'Z', 90), punkt('w2', 'W', 96)];
    expect(A.sprawdzUsuniecie(L, 'w1').kod).toBe('kurs-bez-wlaczenia');
    expect(A.sprawdzUsuniecie(L, 'z1').regula).toBe('drugie-wlaczenie');
    // Rata 3 (P-8): obie odmowy kończą się zdaniem, że ten kurs usuniesz po usunięciu późniejszych kursów; przedrostek „Nie usunięto:” (P-7).
    expect(A.sprawdzUsuniecie(L, 'w1').komunikat).toBe(`${BEZ_WLACZENIA_USUNIECIE} ${POZNIEJSZE}`);
    expect(A.sprawdzUsuniecie(L, 'z1').komunikat).toBe(sprzeczneUs('Włączenie leczenia', '7 l. 0 mies.', DRUGIE_WLACZENIE, true));
    // Późniejszy kurs (W 96) — ostatni: jego usunięcie przechodzi, więc bez tego zdania.
    expect(A.sprawdzUsuniecie(L, 'w2')).toEqual({ ok: true });
    // Rada z tekstu usunięcia („najpierw usuń pozostałe punkty kursu”) jest tu nieosiągalna: Kontynuację da się usunąć,
    // ale usunięcie Zakończenia scala kursy (drugie Włączenie).
    const L2 = [punkt('w1', 'W', 84), punkt('k1', 'K', 90), punkt('z1', 'Z', 96), punkt('w2', 'W', 102), punkt('k2', 'K', 108)];
    expect(A.sprawdzUsuniecie(L2, 'w1').komunikat).toBe(`${BEZ_WLACZENIA_USUNIECIE} ${POZNIEJSZE}`);
    expect(A.sprawdzUsuniecie(L2, 'k1')).toEqual({ ok: true });
    expect(A.sprawdzUsuniecie(A.usun(L2, 'k1'), 'z1').regula).toBe('drugie-wlaczenie');
    // Jedyna droga punkt po punkcie: najpierw późniejszy kurs (od końca), potem ten kurs.
    let M = L2;
    for (const id of ['k2', 'w2', 'z1', 'k1', 'w1']) {
      expect(A.sprawdzUsuniecie(M, id), id).toEqual({ ok: true });
      M = A.usun(M, id);
    }
    expect(M).toEqual([]);
  });
  it('rozstrzygnięcia wykonawcy w ramach (b): K 84, W 84 − W 84 → odmowa (Kontynuacja z miesiąca Włączenia stoi przed nim w kursie)', () => {
    const L = [punkt('k1', 'K', 84), punkt('w1', 'W', 84)];
    expect(bezPunktu(A.sprawdzUsuniecie(L, 'w1'))).toEqual(bezWlUs('w1', 1));
    const L2 = [punkt('w1', 'W', 84), punkt('z1', 'Z', 96), punkt('k2', 'K', 108), punkt('w2', 'W', 108)];
    expect(bezPunktu(A.sprawdzUsuniecie(L2, 'w2'))).toEqual(bezWlUs('w2', 2));
  });
  it('kurs z dwoma Włączeniami: niezmiennik dopuszcza usunięcie jednego, ale reguła kursów może mimo to odmówić (dane dawne)', () => {
    // W 84, Z 90, W 96, K 102, W 108, K 114 − W 96: kurs 2 zaczynałby się od Kontynuacji K 102 (Włączeniem zostaje W 108).
    const L = [punkt('w1', 'W', 84), punkt('z1', 'Z', 90), punkt('w2', 'W', 96), punkt('k2', 'K', 102), punkt('w3', 'W', 108), punkt('k3', 'K', 114)];
    const r = A.sprawdzUsuniecie(L, 'w2');
    // W 96 należy do ostatniego kursu — tylko przedrostek usunięcia, bez zdania o późniejszych kursach.
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'kursy-sprzeczne', regula: 'zakonczenie-nie-ostatnie', punktId: 'z1',
      komunikat: sprzeczneUs('Zakończenie leczenia', '7 l. 6 mies.', ZAKONCZENIE_NIE_OSTATNIE) });
  });
  it('Włączenie, które traci wiek: nowy rodzaj W/K/Z → „wartosci” (ocena surowa); inny rodzaj → kurs-bez-wlaczenia', () => {
    const L = [punkt('w1', 'W', 84), punkt('k1', 'K', 90)];
    for (const typ of ['start', 'continue', 'end']) {
      expect(A.sprawdzZmiane(L, zmien(L, 'w1', { type: typ, ...wiek(0, 0) })).kod, typ).toBe('wartosci');
    }
    expect(bezPunktu(A.sprawdzZmiane(L, zmien(L, 'w1', { type: 'stop', ...wiek(0, 0) })))).toEqual(bezWl('w1', 1));
  });
});

describe('Punkt bez poprawnego wieku', () => {
  const L = lista('W7 K8 Z9 W10 K11');
  it('punkt, który przez zmianę traci wiek > 0, albo nowy punkt bez wieku → odmowa „wartosci” (tekst sprawdzenia wartości)', () => {
    const r = A.sprawdzZmiane(L, zmien(L, 'K8', wiek(0, 0)));
    expect(bezPunktu(r)).toEqual({ ok: false, kod: 'wartosci', komunikat: DANE, punktId: 'K8' });
    // Wiek ułamkowy zaokrąglany do 0 pełnych miesięcy (jak ghKursy) — też bez wieku.
    expect(A.sprawdzZmiane(L, zmien(L, 'K8', wiek(0, 0.4))).kod).toBe('wartosci');
    expect(A.sprawdzZmiane(L, [...L, punkt('x', 'K', 0)]).kod).toBe('wartosci');
  });
  it('Zakończenie, które traci wiek, wypada z kursów — reguła widzi scalone kursy (odmowa „wartosci” idzie pierwsza)', () => {
    const r = A.sprawdzZmiane(L, zmien(L, 'Z9', wiek(0, 0)));
    expect([r.kod, r.punkt.id]).toEqual(['wartosci', 'Z9']);
  });
  it('dawny punkt bez wieku nie blokuje zmian innych punktów ani swojej poprawki; jego usunięcie — zgoda', () => {
    const Lb = [...L, punkt('bez', 'K', 0)];
    expect(A.sprawdzZmiane(Lb, zmien(Lb, 'K11', { height: 150 }))).toEqual({ ok: true });
    expect(A.sprawdzZmiane(Lb, zmien(Lb, 'bez', { height: 150 }))).toEqual({ ok: true });
    expect(A.sprawdzUsuniecie(Lb, 'bez')).toEqual({ ok: true });
    // …ale sprzeczność łatwa do wykrycia dalej odmawia (usunięcie Z9 przy dawnym punkcie bez wieku).
    expect(A.sprawdzUsuniecie(Lb, 'Z9').regula).toBe('drugie-wlaczenie');
  });
  it('inne rodzaje niż start/continue/end i wpisy niebędące obiektem nie są oceniane', () => {
    const Lx = [...L, punkt('inny', 'stop', 130), null, 5];
    expect(A.sprawdzZmiane(Lx, zmien(Lx.filter(Boolean), 'inny', { ageYears: 0 }))).toEqual({ ok: true });
    expect(A.sprawdzUsuniecie(Lx, 'K11')).toEqual({ ok: true });
  });
});

describe('Powtórzone id, brak punktu, brak modułu kursów', () => {
  const L = lista('W7 K8 Z9');
  it('powtórzone id (także 5 i "5") w liście przed albo po → odmowa „powtorzone-id” z id', () => {
    const dup = [...L, { ...L[1], height: 140 }];
    expect(A.sprawdzZmiane(dup, L)).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: POWTORZONE_ID, id: 'K8' });
    expect(A.sprawdzZmiane(L, dup)).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: POWTORZONE_ID, id: 'K8' });
    const liczbowe = [punkt(5, 'W', 84), punkt('5', 'K', 96)];
    expect(A.sprawdzZmiane([], liczbowe)).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: POWTORZONE_ID, id: '5' });
    // Usuwany punkt powtórzony (monitor zdjąłby oba) i powtórzone inne id.
    expect(A.sprawdzUsuniecie(dup, 'K8')).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: POWTORZONE_ID_US, id: 'K8' });
    expect(A.sprawdzUsuniecie(dup, 'W7')).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: POWTORZONE_ID_US, id: 'K8' });
    expect(A.usun(dup, 'K8')).toBeNull();
  });
  it('brak punktu (także nie-tablica) → „brak-punktu”; id liczbowe dopasowane po String', () => {
    expect(A.sprawdzUsuniecie(L, 'X')).toEqual({ ok: false, kod: 'brak-punktu', komunikat: BRAK_PUNKTU_US });
    expect(A.sprawdzUsuniecie(null, 'W7')).toEqual({ ok: false, kod: 'brak-punktu', komunikat: BRAK_PUNKTU_US });
    expect(A.usun(L, 'X')).toBeNull();
    expect(A.usun('W7', 'W7')).toBeNull();
    const liczbowe = [punkt(5, 'W', 84), punkt(6, 'K', 96)];
    expect(A.usun(liczbowe, '5')).toEqual([liczbowe[1]]);
    expect(A.sprawdzUsuniecie(liczbowe, '6')).toEqual({ ok: true });
  });
  it('bez modułu kursów (VildaTrajectoryAnalysis) → odmowa „brak-modulu” z prośbą o odświeżenie; brak punktu sprawdzany wcześniej', () => {
    const o = {};
    new Function('window', 'globalThis', fs.readFileSync(path.join(korzen, 'vilda_gh_punkty.js'), 'utf8'))(o, o);
    const B = o.VildaGhPunkty;
    expect(B.sprawdzZmiane(L, L)).toEqual({ ok: false, kod: 'brak-modulu', komunikat: ODSWIEZ });
    expect(B.sprawdzUsuniecie(L, 'K8')).toEqual({ ok: false, kod: 'brak-modulu', komunikat: ODSWIEZ_US });
    expect(B.sprawdzUsuniecie(L, 'X')).toEqual({ ok: false, kod: 'brak-punktu', komunikat: BRAK_PUNKTU_US });
    expect(B.usun(L, 'K8')).toEqual([L[0], L[2]]);
  });
});

describe('usun i funkcje reguły nie mutują wejścia', () => {
  it('usun: nowa tablica, te same obiekty, ta sama kolejność, wpisy niebędące obiektem zostają', () => {
    const L = [punkt('a', 'W', 84), null, punkt('b', 'K', 96), 7, punkt('c', 'K', 108)];
    const kopia = structuredClone(L);
    const po = A.usun(L, 'b');
    expect(po).not.toBe(L);
    expect(po).toEqual([L[0], null, 7, L[4]]);
    expect(po[0]).toBe(L[0]);
    expect(L).toEqual(kopia);
  });
  it('sprawdzZmiane i sprawdzUsuniecie nie zmieniają list ani punktów', () => {
    const L = lista('W7 K8 Z9 W10 K11');
    const po = zmien(L, 'Z9', { type: 'continue' });
    const [kL, kPo] = [structuredClone(L), structuredClone(po)];
    A.sprawdzZmiane(L, po);
    A.sprawdzUsuniecie(L, 'Z9');
    expect(L).toEqual(kL);
    expect(po).toEqual(kPo);
  });
});

// Siatka: wszystkie listy osiągalne przez kolejne dodania przepuszczone przez sprawdzRodzaj (wieki 7;0, 7;6, 8;0, 8;6,
// rodzaje W/K/Z), do 4 punktów w całości, listy 5-punktowe — co dziesiąta (deterministycznie). Dla każdej listy:
// każde usunięcie i każda edycja jednego punktu (rodzaj × wiek z tej samej przestrzeni). Niezmiennik w obie strony:
// sprawdzZmiane(przed, po).ok ⟺ żaden punkt obecny w obu listach (poza samym Włączeniem swojego kursu) nie przechodzi
// z kursu z Włączeniem do kursu bez Włączenia i żaden punkt „po” nie ma odmowy surowej, której nie miał „przed”, ani
// innej niż „przed” (para id + kod). Przy odmowie: najpierw „kurs-bez-wlaczenia” (kurs, którego Włączenie zniknęło albo
// zmieniło rodzaj lub wiek; punkt = to Włączenie), potem pierwsza nowa odmowa surowa (najpierw punktu zmienionego, potem
// pozostałych; kolejność ghKursy), potem „punkt-bez-wlaczenia”. Kursy i ocena surowa liczone tu niezależnie — ghKursy
// i publiczne sprawdzRodzaj (bez pomin). Usunięcie: sprawdzUsuniecie = sprawdzZmiane(lista, usun(lista, id)), przy
// „kurs-bez-wlaczenia” z tekstem usunięcia.
describe('Siatka list osiągalnych — niezmiennik reguły zmiany', () => {
  const WIEKI = [84, 90, 96, 102];
  const TYPY = ['start', 'continue', 'end'];
  const nowy = (id, type, m) => ({ id, type, ageYears: Math.floor(m / 12), ageMonths: m % 12 });
  const listy = [];
  const byly = new Set();
  const zapis = (L) => L.map((p) => `${p.type[0]}${p.ageYears * 12 + p.ageMonths}`).join(' ');
  (function generuj(L) {
    const k = zapis(L);
    if (byly.has(k)) return;
    byly.add(k);
    listy.push(L);
    if (L.length >= 5) return;
    for (const m of WIEKI) for (const t of TYPY) if (A.sprawdzRodzaj(L, t, { wiekM: m }).ok) generuj([...L, nowy(`p${L.length}`, t, m)]);
  })([]);
  const wybrane = listy.filter((L, i) => L.length < 5 || i % 10 === 0);
  const G = w.VildaTrajectoryAnalysis;
  // Odmowy surowe niezależnie: [{ id, kod }] w kolejności ghKursy (punkty siatki mają wiek > 0).
  const odmowy = (L) => G.ghKursy(L).flatMap((k) => k.punkty).flatMap((p) => {
    const r = A.sprawdzRodzaj(L.filter((c) => c !== p), p.type, { wiekM: p.ageYears * 12 + p.ageMonths });
    return r.ok ? [] : [{ id: p.id, kod: r.kod }];
  });
  // Pierwsza nowa odmowa (para id + kod): najpierw punktu zmienionego (rodzaj albo wiek inny niż przed), potem pozostałych.
  const oczekiwane = (przed, po) => {
    const stare = new Map(odmowy(przed).map((o) => [o.id, o.kod]));
    const nowe = odmowy(po).filter((o) => stare.get(o.id) !== o.kod);
    const opis = (p) => (p ? `${p.type}|${p.ageYears * 12 + p.ageMonths}` : null);
    const zmieniony = (o) => opis(przed.find((p) => p.id === o.id)) !== opis(po.find((p) => p.id === o.id));
    return nowe.find(zmieniony) || nowe[0] || null;
  };
  // Punkty, które przechodzą z kursu z Włączeniem do kursu bez Włączenia: [{ W, kurs, id, wZmienione }] (siatka: wiek > 0).
  const wiekM = (p) => p.ageYears * 12 + p.ageMonths;
  const utraty = (przed, po) => {
    const kursPo = new Map();
    for (const k of G.ghKursy(po)) for (const p of k.punkty) kursPo.set(p.id, k);
    const wynik = [];
    for (const k of G.ghKursy(przed)) {
      const W = k.wlaczenie;
      if (!W) continue;
      const Wpo = po.find((c) => c.id === W.id);
      const wZmienione = !Wpo || Wpo.type !== 'start' || wiekM(Wpo) !== wiekM(W);
      for (const p of k.punkty) {
        if (p === W || !po.some((c) => c.id === p.id)) continue;
        const kp = kursPo.get(p.id);
        if (kp && !kp.wlaczenie) wynik.push({ W, kurs: k.numer, id: p.id, wZmienione });
      }
    }
    return wynik;
  };
  // Oczekiwany wynik: { kod, punktId, kurs?, regula? } albo null (zgoda).
  const wynikOczekiwany = (przed, po) => {
    const u = utraty(przed, po);
    const z = u.find((x) => x.wZmienione);
    if (z) return { kod: 'kurs-bez-wlaczenia', punktId: z.W.id, kurs: z.kurs };
    const o = oczekiwane(przed, po);
    if (o) return { kod: 'kursy-sprzeczne', regula: o.kod, punktId: o.id };
    if (!u.length) return null;
    const opis = (p) => (p ? `${p.type}|${wiekM(p)}` : null);
    const zm = u.find((x) => opis(przed.find((p) => p.id === x.id)) !== opis(po.find((p) => p.id === x.id))) || u[0];
    return { kod: 'kursy-sprzeczne', regula: 'punkt-bez-wlaczenia', punktId: zm.id };
  };

  it('siatka ma listy z odmowami surowymi „przed” (krytyk W6) i listy 5-punktowe', () => {
    expect(listy.length).toBeGreaterThan(15000);
    expect(wybrane.some((L) => L.length === 5)).toBe(true);
    expect(wybrane.filter((L) => odmowy(L).length > 0).length).toBeGreaterThan(100);
  });

  // Limit czasu jak w gh-punkty-siatka: test trwa kilka sekund sam, a przy równoległych plikach przekraczał domyślne 10 s.
  it('każde usunięcie i każda edycja jednego punktu: wynik = niezmiennik Włączenia, potem pierwsza nowa odmowa surowa (albo zgoda)', () => {
    let zgody = 0;
    let odmow = 0;
    const kody = { 'kurs-bez-wlaczenia': 0, 'punkt-bez-wlaczenia': 0, usuniecieBezWlaczenia: 0, usuniecieDocPro: 0 };
    const bledy = [];
    for (const L of wybrane) {
      for (const p of L) {
        const usuniecie = A.sprawdzUsuniecie(L, p.id);
        const poUsunieciu = A.usun(L, p.id);
        const zmianaUs = A.sprawdzZmiane(L, poUsunieciu);
        // Rata 3 (P-8): punkt kursu, po którym jest późniejszy kurs (ghKursy liczone tu niezależnie) — zdanie o późniejszych kursach.
        const kursyL = G.ghKursy(L);
        const przedKolejnym = kursyL.slice(0, -1).some((k) => k.punkty.includes(p));
        const docpro = przedKolejnym ? ` ${POZNIEJSZE}` : '';
        if (zmianaUs.kod === 'kurs-bez-wlaczenia') {
          kody.usuniecieBezWlaczenia += 1;
          if (przedKolejnym) kody.usuniecieDocPro += 1;
          expect(usuniecie).toEqual({ ...zmianaUs, komunikat: BEZ_WLACZENIA_USUNIECIE + docpro });
          // Usunięcie zabiera kursowi Włączenie tylko wtedy, gdy usuwany punkt jest tym Włączeniem.
          expect(zmianaUs.punkt).toBe(p);
        } else if (zmianaUs.ok) expect(usuniecie).toEqual(zmianaUs);
        else {
          // P-7: przedrostek „Nie usunięto:” zamiast „Nie zapisano:” (kursy-sprzeczne), reszta tekstu, kod i punkt bez zmian.
          expect(zmianaUs.komunikat.startsWith(SPRZECZNE + ' ')).toBe(true);
          if (przedKolejnym) kody.usuniecieDocPro += 1;
          expect(usuniecie).toEqual({ ...zmianaUs, komunikat: SPRZECZNE_US + zmianaUs.komunikat.slice(SPRZECZNE.length) + docpro });
        }
        const warianty = [poUsunieciu];
        for (const m of WIEKI) for (const t of TYPY) {
          warianty.push(L.map((c) => (c === p ? { ...c, type: t, ageYears: Math.floor(m / 12), ageMonths: m % 12 } : c)));
        }
        for (const po of warianty) {
          const r = A.sprawdzZmiane(L, po);
          const o = wynikOczekiwany(L, po);
          let zgodne;
          if (o === null) zgodne = r.ok === true;
          else if (o.kod === 'kurs-bez-wlaczenia') {
            zgodne = r.ok === false && r.kod === o.kod && r.punkt.id === o.punktId && r.kurs === o.kurs && r.komunikat === BEZ_WLACZENIA;
          } else zgodne = r.ok === false && r.kod === o.kod && r.regula === o.regula && r.punkt.id === o.punktId;
          if (r.ok) zgody += 1; else odmow += 1;
          if (r.kod === 'kurs-bez-wlaczenia') kody['kurs-bez-wlaczenia'] += 1;
          if (r.regula === 'punkt-bez-wlaczenia') kody['punkt-bez-wlaczenia'] += 1;
          if (!zgodne && bledy.length < 5) bledy.push({ przed: zapis(L), po: zapis(po), wynik: r.ok ? 'zgoda' : r.regula || r.kod, oczekiwane: o });
        }
      }
    }
    expect(bledy).toEqual([]);
    expect(zgody).toBeGreaterThan(10000);
    expect(odmow).toBeGreaterThan(10000);
    // Każda gałąź niezmiennika występuje w siatce (sonda: 29 407, 187 i 3380).
    expect(kody['kurs-bez-wlaczenia']).toBeGreaterThan(1000);
    expect(kody['punkt-bez-wlaczenia']).toBeGreaterThan(50);
    expect(kody.usuniecieBezWlaczenia).toBeGreaterThan(1000);
    // Rata 3 (P-8): odmowy usunięcia ze zdaniem o późniejszych kursach występują w siatce (sonda: 391 odmów jedynego Włączenia).
    expect(kody.usuniecieDocPro).toBeGreaterThan(100);
  }, 120_000);

  it('niezmiennik: jeśli sprawdzZmiane.ok, to żaden punkt obecny w obu listach nie przeszedł z kursu z Włączeniem do kursu bez Włączenia (poza samym Włączeniem kursu)', () => {
    let zgody = 0;
    let wylacznieWlaczenie = 0;
    const bledy = [];
    for (const L of wybrane) {
      for (const p of L) {
        const warianty = [A.usun(L, p.id)];
        for (const m of WIEKI) for (const t of TYPY) {
          warianty.push(L.map((c) => (c === p ? { ...c, type: t, ageYears: Math.floor(m / 12), ageMonths: m % 12 } : c)));
        }
        for (const po of warianty) {
          if (!A.sprawdzZmiane(L, po).ok) continue;
          zgody += 1;
          // Sformułowanie wprost (bez wyjątku): kurs „przed” z Włączeniem → kurs „po” (po id) bez Włączenia.
          const kursPo = new Map();
          for (const k of G.ghKursy(po)) for (const c of k.punkty) kursPo.set(c.id, k);
          for (const k of G.ghKursy(L)) {
            if (!k.wlaczenie) continue;
            for (const c of k.punkty) {
              const kp = kursPo.get(c.id);
              if (!kp || kp.wlaczenie) continue;
              if (c === k.wlaczenie && k.punkty.length === 1) wylacznieWlaczenie += 1;
              else if (bledy.length < 5) bledy.push({ przed: zapis(L), po: zapis(po), punkt: c.id });
            }
          }
        }
      }
    }
    expect(bledy).toEqual([]);
    expect(zgody).toBeGreaterThan(10000);
    // Jedyny wyjątek w siatce: kurs z samym Włączeniem, które zmienia rodzaj (np. W → K) — dozwolone.
    expect(wylacznieWlaczenie).toBeGreaterThan(0);
  }, 120_000);

  it('niezmiennik: poprawka samych wartości (masa, wzrost, dawka, IGF-1, preparat) nigdy nie jest odrzucana — także na listach z odmowami „przed”', () => {
    const POPRAWKI = [{ weight: 31.5 }, { height: 133.2 }, { doseAbs: 1.15, dose: 0.037 }, { igf1: 245, igf1DaysSinceDose: 3 },
      { drug: 'Genotropin 12 mg', boneAge: 8.5 }];
    let n = 0;
    let zOdmowamiPrzed = 0;
    const bledy = [];
    for (const L of wybrane) {
      const pelne = L.map((p) => ({ ...p, weight: 30, height: 130, dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg',
        program: 'SNP', igf1: null, doseAbs: 0.9 }));
      if (odmowy(pelne).length) zOdmowamiPrzed += 1;
      for (const p of pelne) for (const z of POPRAWKI) {
        const r = A.sprawdzZmiane(pelne, pelne.map((c) => (c === p ? { ...c, ...z } : c)));
        n += 1;
        if (!r.ok && bledy.length < 5) bledy.push({ przed: zapis(pelne), id: p.id, z, r: r.regula });
      }
    }
    expect(bledy).toEqual([]);
    expect(n).toBeGreaterThan(50000);
    expect(zOdmowamiPrzed).toBeGreaterThan(100);
  }, 120_000);
});
