// Krok 5-0, C (decyzje właściciela K5 6–10, 2026-12-12; makieta etapu 4c, plansze K5-5 i K5-6): wcześniejszy, zakończony
// kurs leczenia (np. leczenie w innym ośrodku, potem przerwa) — Włączenie i Zakończenie dopisane naraz w oknie „Dodaj
// wcześniejszy kurs leczenia”, otwieranym odnośnikiem z „Dodaj punkt wsteczny”. Funkcje czyste VildaGhPunktyKarta.model na
// prawdziwych plikach. Dane wyłącznie FIKCYJNE. Okno, zapis i ponowne otwarcie sprawdza
// tests/e2e/home-gabinet-gh-punkty-kurs-wczesniejszy.spec.mjs.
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
const zamroz = (L) => Object.freeze(L.map((p) => Object.freeze({ ...p })));
const punkt = (id, type, ageYears, ageMonths, weight, height, mgDobe, extra = {}) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgDobe / weight, doseUnit: 'mg/kg/d', drug: 'Genotropin 12 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mgDobe, ...extra });
const pomiar = (lata, miesiace, wzrost, masa) => ({ lata, miesiace, wzrost, masa });
const WYBOR = { program: 'SNP', preparat: 'Genotropin 12 mg', podawanaW: '0,45', podawanaZ: '0,65' };

// Makieta K5-5: pacjent przeniesiony z innego ośrodka — obecny kurs: Włączenie 10 l. 0 mies., Kontynuacja 11 l. 0 mies.;
// wcześniejszy kurs 6 l. 0 mies. (108,0 cm, 17,5 kg, 0,45 mg/d) – 8 l. 0 mies. (121,0 cm, 23,0 kg, 0,65 mg/d).
const OBECNY = zamroz([punkt('fikc-w10', 'start', 10, 0, 28, 131, 0.8), punkt('fikc-k11', 'continue', 11, 0, 31, 137, 0.9)]);
const W6 = pomiar('6', '0', '108,0', '17,5');
const Z8 = pomiar('8', '0', '121,0', '23,0');

describe('krok 5-0, C — teksty makiety K5-5 i K5-6 dosłownie', () => {
  it('odnośnik w „Dodaj punkt wsteczny”, tytuł, opis, sekcje, zasada, przycisk i linia stanu', () => {
    // KC6 3 (2026-12-13): pytanie tylko o osobny kurs z przerwą.
    expect(T.kursWczPytanie).toBe('Przed obecnym leczeniem był osobny kurs, zakończony przerwą?');
    expect(T.kursWczOdnosnik).toBe('Dodaj wcześniejszy kurs leczenia');
    expect(T.kursWczTytul).toBe('Dodaj wcześniejszy kurs leczenia');
    expect(T.kursWczOpis).toBe('Kurs zakończony przed obecnym leczeniem — np. leczenie w innym ośrodku, potem przerwa. Wpisz '
      + 'jego Włączenie i Zakończenie; Kontynuacje między nimi dopiszesz potem przez „Dodaj punkt wsteczny”.');
    expect(T.kursWczOpisKrotko).toBe('Kontynuacje dopiszesz potem przez „Dodaj punkt wsteczny”.');
    expect([T.kursWczSekcjaW, T.kursWczSekcjaZ]).toEqual(['Włączenie leczenia', 'Zakończenie leczenia']);
    expect([T.kursWczLataKrotko, T.kursWczMiesiaceKrotko, T.kursWczWzrostKrotko, T.kursWczMasaKrotko])
      .toEqual(['Lata', 'Mies.', 'Wzrost', 'Masa']);
    expect(M.tekstZasadyKursu(OBECNY)).toBe('Wcześniejszy kurs musi się zakończyć przed pierwszym punktem obecnego leczenia '
      + '(10 l. 0 mies.); Zakończenie co najmniej miesiąc po Włączeniu.');
    expect(T.kursWczZapisz).toBe('Zapisz kurs');
    expect(T.kursWczZapisano('6 l. 0 mies.', '8 l. 0 mies.')).toBe('Zapisano wcześniejszy kurs leczenia: Włączenie 6 l. 0 mies., '
      + 'Zakończenie 8 l. 0 mies. Kontynuacje między nimi dopiszesz przez „Dodaj punkt wsteczny”.');
  });
  it('zasada przy dwóch kursach (dopisek wykonawcy) i bez obecnego leczenia', () => {
    const DWA = zamroz([punkt('fikc-w4', 'start', 4, 0, 16, 100, 0.4), punkt('fikc-z6', 'end', 6, 0, 19, 112, 0.5), ...OBECNY]);
    expect(M.tekstZasadyKursu(DWA)).toBe('Wcześniejszy kurs musi się zakończyć przed pierwszym punktem obecnego leczenia '
      + '(10 l. 0 mies.) i nie może zachodzić na inne kursy; Zakończenie co najmniej miesiąc po Włączeniu.');
    expect(M.tekstZasadyKursu([])).toBe('Zakończenie co najmniej miesiąc po Włączeniu.');
  });
  it('obecneLeczenie: Włączenie ostatniego kursu, bez Włączenia — pierwszy punkt', () => {
    expect(M.obecneLeczenie(OBECNY)).toEqual({ wiekMies: 120, kursy: 1, wlaczenie: true });
    const BEZ = zamroz([punkt('fikc-k10', 'continue', 10, 0, 28, 131, 0.8), punkt('fikc-k11', 'continue', 11, 0, 31, 137, 0.9)]);
    expect(M.obecneLeczenie(BEZ)).toEqual({ wiekMies: 120, kursy: 1, wlaczenie: false });
    expect(M.obecneLeczenie([])).toBe(null);
  });
});

describe('krok 5-0, C — ocenWczesniejszegoKursu', () => {
  it('makieta K5-5: Włączenie i Zakończenie dopisane na końcu listy, obecny kurs bez zmian, dwa kursy', () => {
    const r = M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, WYBOR, null);
    expect(r.ok).toBe(true);
    expect(r.lista.slice(0, 2)).toEqual(OBECNY);
    expect(r.lista.slice(2)).toEqual([r.wlaczenie, r.zakonczenie]);
    expect([r.wlaczenie.type, r.wlaczenie.ageYears, r.wlaczenie.ageMonths, r.wlaczenie.height, r.wlaczenie.weight, r.wlaczenie.doseAbs,
      r.wlaczenie.drug, r.wlaczenie.program]).toEqual(['start', 6, 0, 108, 17.5, 0.45, 'Genotropin 12 mg', 'SNP']);
    expect([r.zakonczenie.type, r.zakonczenie.ageYears, r.zakonczenie.ageMonths, r.zakonczenie.height, r.zakonczenie.weight,
      r.zakonczenie.doseAbs]).toEqual(['end', 8, 0, 121, 23, 0.65]);
    expect(r.wlaczenie.id).not.toBe(r.zakonczenie.id);
    expect(A.sprawdzZmiane(OBECNY, r.lista)).toEqual({ ok: true });
    const kursy = w.VildaTrajectoryAnalysis.ghKursy(r.lista);
    expect(kursy.map((k) => [k.a, k.b, k.punkty.length])).toEqual([[72, 96, 2], [120, null, 2]]);
    expect(M.tekstPoKursieWczesniejszym(r)).toBe(T.kursWczZapisano('6 l. 0 mies.', '8 l. 0 mies.'));
  });
  it('kurs w przerwie między kursami i kurs jednomiesięczny', () => {
    const DWA = zamroz([punkt('fikc-w4', 'start', 4, 0, 16, 100, 0.4), punkt('fikc-z6', 'end', 6, 0, 19, 112, 0.5), ...OBECNY]);
    expect(M.ocenWczesniejszegoKursu(DWA, pomiar('7', '0', '116', '20'), Z8, WYBOR, null).ok).toBe(true);
    expect(M.ocenWczesniejszegoKursu(OBECNY, W6, pomiar('6', '1', '108,5', '17,6'), WYBOR, null).ok).toBe(true);
  });
  it('Zakończenie nie później niż Włączenie — zasada, pola wieku Zakończenia', () => {
    for (const z of [pomiar('6', '0', '108,0', '17,5'), pomiar('5', '6', '105', '17')]) {
      expect(M.ocenWczesniejszegoKursu(OBECNY, W6, z, WYBOR, null)).toEqual({ ok: false, kod: 'kurs-kolejnosc',
        komunikat: M.tekstZasadyKursu(OBECNY), pola: ['z-lata', 'z-miesiace'] });
    }
  });
  it('wiek zajęty przez inny punkt — tekst WK6, pola wieku tej sekcji', () => {
    const r = M.ocenWczesniejszegoKursu(OBECNY, W6, pomiar('10', '0', '131', '28'), WYBOR, null);
    expect(r).toEqual({ ok: false, kod: 'zajety-miesiac', komunikat: 'W wieku 10 l. 0 mies. pacjent ma już punkt leczenia GH.',
      pola: ['z-lata', 'z-miesiace'] });
  });
  it('kurs zachodzi na obecne leczenie albo na inny kurs — zasada, pola wieku obu sekcji', () => {
    const zachodzi = M.ocenWczesniejszegoKursu(OBECNY, W6, pomiar('10', '6', '134', '29'), WYBOR, null);
    expect(zachodzi).toEqual({ ok: false, kod: 'kurs-zachodzi', komunikat: M.tekstZasadyKursu(OBECNY),
      pola: ['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace'] });
    const DWA = zamroz([punkt('fikc-w4', 'start', 4, 0, 16, 100, 0.4), punkt('fikc-z6', 'end', 6, 0, 19, 112, 0.5), ...OBECNY]);
    // Kurs w środku innego kursu (bez jego punktów między Włączeniem a Zakończeniem) — reguła kursów, ta sama zasada.
    const wSrodku = M.ocenWczesniejszegoKursu(DWA, pomiar('4', '6', '103', '17'), pomiar('5', '0', '105', '17,5'), WYBOR, null);
    expect([wSrodku.ok, wSrodku.kod, wSrodku.komunikat]).toEqual([false, 'kursy-sprzeczne', M.tekstZasadyKursu(DWA)]);
    // Kurs po początku obecnego (otwartego) leczenia — to nie jest wcześniejszy kurs.
    const W12 = pomiar('12', '0', '140', '33'), Z13 = pomiar('13', '0', '145', '36');
    expect(M.ocenWczesniejszegoKursu(OBECNY, W12, Z13, WYBOR, null)).toEqual({ ok: false, kod: 'kurs-po-obecnym',
      komunikat: M.tekstZasadyKursu(OBECNY), pola: ['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace'] });
  });
  it('obecne leczenie zakończone (W 10;0, Z 11;0) — kurs po nim nie jest wcześniejszym kursem (uwaga przeglądu PR)', () => {
    const ZAMKNIETY = zamroz([punkt('fikc-w10', 'start', 10, 0, 28, 131, 0.8), punkt('fikc-z11', 'end', 11, 0, 31, 137, 0.9)]);
    const W12 = pomiar('12', '0', '140', '33'), Z13 = pomiar('13', '0', '145', '36');
    // Reguła kursów sama przyjęłaby taką listę (nowy kurs po Zakończeniu) — odmowa musi przyjść wcześniej.
    expect(M.ocenWczesniejszegoKursu(ZAMKNIETY, W12, Z13, WYBOR, null)).toEqual({ ok: false, kod: 'kurs-po-obecnym',
      komunikat: M.tekstZasadyKursu(ZAMKNIETY), pola: ['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace'] });
    // Zakończenie dokładnie w wieku pierwszego punktu obecnego leczenia — wiek zajęty (jeden punkt na wiek).
    expect(M.ocenWczesniejszegoKursu(ZAMKNIETY, W6, pomiar('10', '0', '131', '28'), WYBOR, null).kod).toBe('zajety-miesiac');
    // Kurs przed obecnym leczeniem — przyjęty także przy zakończonym obecnym leczeniu.
    const r = M.ocenWczesniejszegoKursu(ZAMKNIETY, W6, Z8, WYBOR, null);
    expect(r.ok).toBe(true);
    expect(M.obecneLeczenie(r.lista)).toEqual({ wiekMies: 120, kursy: 2, wlaczenie: true });
  });
  it('obecne leczenie bez Włączenia (pierwszy punkt — Kontynuacja, L 1–12) — najpierw Włączenie', () => {
    const BEZ = zamroz([punkt('fikc-k10', 'continue', 10, 0, 28, 131, 0.8), punkt('fikc-k11', 'continue', 11, 0, 31, 137, 0.9)]);
    expect(M.ocenWczesniejszegoKursu(BEZ, W6, Z8, WYBOR, null)).toEqual({ ok: false, kod: 'kurs-bez-wlaczenia',
      komunikat: 'Nie zapisano: obecne leczenie nie ma „Włączenia leczenia”, więc nie wiadomo, gdzie zaczyna się po przerwie. '
        + 'Najpierw dopisz je przez „Dodaj punkt wsteczny”, potem dodaj wcześniejszy kurs.', pola: [] });
    // Po dopisaniu Włączenia obecnego leczenia (10 l. 0 mies. jako Kontynuacja zostaje — Włączenie wcześniej) kurs przechodzi.
    const ZW = zamroz([...BEZ, punkt('fikc-w9', 'start', 9, 0, 26, 128, 0.75)]);
    expect(M.ocenWczesniejszegoKursu(ZW, W6, Z8, WYBOR, null).ok).toBe(true);
  });
  it('złe pola obu sekcji naraz, dawka > 0, program i preparat', () => {
    const r = M.ocenWczesniejszegoKursu(OBECNY, pomiar('', '0', '108', ''), pomiar('8', 'x', '121', '23'),
      { ...WYBOR, podawanaW: '0', podawanaZ: '' }, null);
    expect(r).toEqual({ ok: false, kod: 'wartosci', komunikat: A.KOMUNIKATY.wartosci,
      pola: ['w-lata', 'w-masa', 'w-podawana', 'z-miesiace', 'z-podawana'] });
    expect(M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, { ...WYBOR, program: '' }, null)).toEqual({ ok: false, kod: 'program',
      komunikat: T.programPusty, pola: ['program', 'preparat'] });
  });
  it('kolizja pomiaru (12 A): inny pomiar w wieku Włączenia na liście historii — pola sekcji Włączenia', () => {
    const dane = { historia: [{ zrodlo: 'wizyta', visitId: 'fikc-v1', wiekMies: 72, wzrost: 110, masa: 18 }], wiersze: [],
      pominWizyte: null, pomiarOtwartej: null };
    const r = M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, WYBOR, dane);
    expect([r.ok, r.kod, r.pola]).toEqual([false, 'kolizja-pomiaru', ['w-lata', 'w-miesiace', 'w-wzrost', 'w-masa']]);
    expect(r.komunikat).toContain('W wieku 6 l. 0 mies. pacjent ma już pomiar 110,0 cm, 18,0 kg.');
    // Ten sam pomiar (±0,05) — bez odmowy.
    const ten = { ...dane, historia: [{ ...dane.historia[0], wzrost: 108, masa: 17.5 }] };
    expect(M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, WYBOR, ten).ok).toBe(true);
  });
  it('kolizja pomiaru (12 A, decyzja 5A13 12): wiersz karty zaawansowanej tej wizyty poprawiony na Starcie — liczy się bieżąca karta', () => {
    // Zapisany wiersz karty wizyty fikc-v1 w 6 l. 0 mies. (110,0 cm, 18,0 kg) lekarz poprawił na Starcie na 108,0 cm, 17,5 kg.
    const dane = { historia: [{ zrodlo: 'karta', visitId: 'fikc-v1', wiekMies: 72, wzrost: 110, masa: 18 }], wiersze: [],
      pominWizyte: 'fikc-v1', pomiarOtwartej: null, kartaWizyt: ['fikc-v1'],
      kartaBiezaca: [{ ageMonths: 72, height: 108, weight: 17.5, ghId: '', zablokowany: false }] };
    expect(M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, WYBOR, dane).ok).toBe(true);
    // Bez bieżącej karty (formularz niegotowy) zapisany wiersz karty zostaje innym pomiarem — odmowa jak dotąd.
    const r = M.ocenWczesniejszegoKursu(OBECNY, W6, Z8, WYBOR, { ...dane, kartaBiezaca: null });
    expect([r.ok, r.kod, r.pola]).toEqual([false, 'kolizja-pomiaru', ['w-lata', 'w-miesiace', 'w-wzrost', 'w-masa']]);
    expect(r.komunikat).toContain('W wieku 6 l. 0 mies. pacjent ma już pomiar 110,0 cm, 18,0 kg.');
  });
  it('uszkodzony wpis albo powtórzony identyfikator na liście — odmowa jak przy innych zmianach', () => {
    expect(M.ocenWczesniejszegoKursu(Object.freeze([...OBECNY, null]), W6, Z8, WYBOR, null).kod).toBe('uszkodzone');
    const POW = zamroz([OBECNY[0], { ...OBECNY[1], id: 'fikc-w10' }]);
    expect(M.ocenWczesniejszegoKursu(POW, W6, Z8, WYBOR, null).kod).toBe('powtorzone-id');
  });
});
