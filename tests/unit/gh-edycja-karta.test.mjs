import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';

// P-GH-EDYCJA-KARTA (2026-12-01; zasada właściciela z P-GH-PROGRAM-EDYCJA, 2026-11-23: „edycja nie zmienia danych, których
// lekarz nie dotknął”; docs/clinical/ALGORITHMS.md). „Edytuj” punktu w monitorze DocPro wpisuje do karty terapii
// („Leczenie hormonem wzrostu / IGF-1”) tylko program punktu: #therProg, zablokowany, bo zapis edycji bierze program z pola.
// Lek (#therDrug), dawka na kg (#therDailyDose) i dawka podawana (#therDailyDoseAbs z kotwicą data-vilda-dawka) zostają
// takie, jakie karta miała przed edycją — w trakcie edycji i po każdym jej końcu: zapis, odmowa zapisu (punktu nie ma już
// na liście), usunięcie edytowanego punktu, zmiana pacjenta sesji karty w innej ramce, wczytanie listy bez punktu i reset
// modułu. Dotąd O() wpisywało do karty lek i dawkę punktu (dawkę podawaną z kotwicą „podawana”, jak wpis lekarza), a nic
// ich po końcu edycji nie przywracało: następna „Kontynuacja leczenia” z karty (i obliczenie w wizycie) brała lek i dawkę
// edytowanego punktu — np. Genotropin 5,3 mg 0,75 mg/d zamiast leku i dawki karty — a dawka wpisana przez lekarza znikała.
// Testy wołają PRAWDZIWY monitor w atrapie DOM (tests/support/gh-monitor-atrapa.mjs). Pola karty są tam bez skryptu karty
// (nie przeliczają się same); wynik karty (window.ghTherapyCalc, w aplikacji z gh_igf_therapy.js) test składa z jej pól
// silnikiem wstrzykiwaczy (VildaGhDawka.zaokraglij) — liczb klinicznych nie przepisuje. Dane wyłącznie FIKCYJNE.

const GEN = 'Genotropin 5,3 mg';
const OMN = 'Omnitrope 10 mg';
const INC = 'Increlex 40 mg';
const NIE_ZAPISANO = 'Nie zapisano zmian: edytowany punkt nie należy do bieżącej listy punktów. Otwórz edycję ponownie.';
const PRZYCISK = { start: 'btnGhStart', continue: 'btnGhContinue', end: 'btnGhEnd' };

const punkt = (id, type, lata, masa, drug, program, doseAbs) => ({
  id, type, ageYears: lata, ageMonths: 0, weight: masa, height: 110 + 6 * (lata - 6), boneAge: null, dose: doseAbs / masa,
  doseUnit: 'mg/kg/d', drug, program, igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs,
});
// Kurs SGA: Włączenie Genotropin 5,3 mg 8;0 (26 kg, 0,75 mg/d) → Kontynuacja Genotropin 5,3 mg 9;0 (31 kg, 0,9 mg/d).
const KURS_SGA = [punkt('fikc-sga-w', 'start', 8, 26, GEN, 'SGA', 0.75), punkt('fikc-sga-k', 'continue', 9, 31, GEN, 'SGA', 0.9)];
// Karta wizyty 10;3, 41 kg: SGA, Omnitrope 10 mg, 0,035 mg/kg/d, dawka podawana pusta (karta liczy ją z dawki na kg).
const KARTA_SGA = { age: '10', ageMonths: '3', weight: '41', height: '141', therProg: 'SGA', therDrug: OMN,
  therDailyDose: '0.035', therDailyDoseAbs: '' };
// I→G (inny rodzaj leku niż karta): Włączenie Increlex 40 mg IGF-1 7;0 (22 kg, 1,76 mg/d, czyli 2 × 0,88 mg) →
// Kontynuacja Genotropin 5,3 mg SNP 8;6 (27 kg, 0,8 mg/d). Karta: pola domyślne atrapy (10;3, 32 kg, SNP,
// Omnitrope 10 mg, 0,025 mg/kg/d).
const KURS_I_G = [punkt('fikc-ig-w', 'start', 7, 22, INC, 'IGF-1', 1.76),
  { ...punkt('fikc-ig-k', 'continue', 8, 27, GEN, 'SNP', 0.8), ageMonths: 6 }];

const api = (a) => a.win.vildaGhTherapyMonitorPersistApi;
// Pola karty terapii, których edycja punktu nie dotyka (program — osobno).
const kartaTerapii = (a) => ({
  lek: a.pole('therDrug').value, naKg: a.pole('therDailyDose').value, podawana: a.pole('therDailyDoseAbs').value,
  kotwica: a.pole('therDailyDoseAbs').dataset.vildaDawka ?? null,
});
// Wynik karty dla jej pól: lek, masa i dawka dobowa zaokrąglona do kroku wstrzykiwacza (jak propozycja karty).
function wynikKarty(a) {
  const masa = Number(a.pole('weight').value);
  const lek = a.pole('therDrug').value;
  const mg = a.win.VildaGhDawka.zaokraglij(lek, Number(a.pole('therDailyDose').value) * masa).mg;
  return { drug: lek, weight: masa, perDayMg: mg, perWeekMg: mg * 7 };
}
// Monitor z listą punktów i kartą; pacjent sesji karty znany (zmiana pacjenta kończy edycję); dziennik zdarzeń change
// programu i leku karty.
function monitor(punkty, pola = {}, { zWynikiemKarty = true } = {}) {
  const a = utworzAtrapeMonitoraGh({ punkty: structuredClone(punkty), pola });
  if (zWynikiemKarty) a.win.ghTherapyCalc = wynikKarty(a);
  a.win.sessionStorage.setItem('vildaCurrentPatientId', 'fikc-pacjent-A');
  a.zdarzeniaKarty = [];
  for (const id of ['therProg', 'therDrug']) a.pole(id).addEventListener('change', () => a.zdarzeniaKarty.push([id, a.pole(id).value]));
  return a;
}
const bezPunktu = (a, id) => a.ustawModul(a.stan().modul.filter((q) => String(q.id) !== String(id)));

// Każdy koniec edycji punktu `pk` (ten sam monitor, ta sama karta).
const KONCE = {
  'zapis edycji bez zmian (przycisk rodzaju punktu)': (a, pk) => {
    a.kliknij(PRZYCISK[pk.type]);
    expect(a.stan().komunikat).toBeNull();
    // Edycja zapisuje punkt z jego własnym lekiem i programem (formularz edycji), nie z lekiem karty.
    const zapisany = a.stan().okno.find((q) => q.id === pk.id);
    expect(zapisany).toMatchObject({ type: pk.type, drug: pk.drug, program: pk.program });
    expect(zapisany.doseAbs).toBeCloseTo(pk.doseAbs, 12);
  },
  'odmowa zapisu: punktu nie ma już na liście (inna ramka)': (a, pk) => {
    bezPunktu(a, pk.id);
    a.kliknij(PRZYCISK[pk.type]);
    expect(a.stan().komunikat).toBe(NIE_ZAPISANO);
    a.zamknijKomunikat();
  },
  'usunięcie edytowanego punktu': (a, pk) => {
    a.usun(pk.id);
    expect(a.stan().okno.map((q) => q.id)).not.toContain(pk.id);
  },
  'zmiana pacjenta sesji karty w innej ramce': (a) => {
    a.win.sessionStorage.setItem('vildaCurrentPatientId', 'fikc-pacjent-B');
    a.zdarzenieOkna('storage', { key: 'vildaCurrentPatientId' });
  },
  'wczytanie listy bez edytowanego punktu (inna ramka)': (a, pk) => {
    bezPunktu(a, pk.id);
    a.zdarzenieOkna('storage', { key: 'ghTherapyPoints' });
  },
  // Reset monitora (Q). W aplikacji ten sam sygnał resetuje też kartę (gh_igf_therapy.js); atrapa nie ma skryptu karty,
  // więc test widzi część monitora: reset nie wpisuje do karty niczego z edytowanego punktu.
  'reset modułu GH (vilda:module-state-cleared)': (a) => {
    a.zdarzenieOkna('vilda:module-state-cleared', { detail: { scope: 'gh' } });
    expect(a.stan().okno).toEqual([]);
  },
};

// Edycja `pk` od otwarcia do końca `koniec`, potem „Kontynuacja leczenia” z karty (bez zmiany pól karty). Zwraca kartę
// sprzed edycji, w trakcie (z programem pola) i po końcu, lek i dawkę podawaną formularza edycji oraz nowy punkt.
function edycjaIKontynuacja(a, pk, koniec) {
  const przed = kartaTerapii(a);
  a.edytuj(pk.id);
  expect(api(a).captureState()).toMatchObject({ currentEditingId: pk.id });
  // Lek i dawka podawana punktu idą do formularza edycji (jak dotąd), nie do karty.
  const formularz = [a.pole('ghEditDrug').value, a.pole('ghEditDose').value];
  const podczas = { ...kartaTerapii(a), program: a.pole('therProg').value, zablokowany: a.pole('therProg').disabled };
  KONCE[koniec](a, pk);
  expect(api(a).captureState()).toBeNull();
  const po = kartaTerapii(a);
  const programPo = a.pole('therProg').value;
  a.dodajZKarty('continue');
  expect(a.stan().komunikat).toBeNull();
  const nowy = a.stan().okno.at(-1);
  expect(nowy.id).not.toBe(pk.id);
  return { przed, podczas, po, programPo, formularz, nowy };
}

describe('P-GH-EDYCJA-KARTA — edycja punktu nie zmienia leku ani dawki w karcie terapii', () => {
  it.each(Object.keys(KONCE))('kurs SGA, edycja Włączenia Genotropin 5,3 mg 0,75 mg/d przy karcie Omnitrope 10 mg 0,035 mg/kg/d (41 kg) — %s: w trakcie i po edycji karta bez zmian (program punktu w polu, zablokowany); następna Kontynuacja z karty — Omnitrope 10 mg z dawką karty, nie lek i dawka edytowanego punktu', (koniec) => {
    const a = monitor(KURS_SGA, KARTA_SGA);
    const wynik = a.win.ghTherapyCalc;
    const pk = KURS_SGA[0];
    const w = edycjaIKontynuacja(a, pk, koniec);
    expect(w.przed).toEqual({ lek: OMN, naKg: '0.035', podawana: '', kotwica: null });
    expect(w.formularz).toEqual([GEN, '0.75']);
    // Otwarcie edycji: program punktu w polu (zablokowany); lek, dawki i kotwica karty bez zmian (dotąd lek i dawki punktu:
    // Genotropin 5,3 mg, 0,75/26 mg/kg/d i 0,75 mg/d z kotwicą „podawana”, także po końcu edycji).
    expect(w.podczas).toEqual({ ...w.przed, program: 'SGA', zablokowany: true });
    expect(w.po).toEqual(w.przed);
    expect(w.programPo).toBe('SGA');
    expect(a.zdarzeniaKarty).toEqual([]);
    // Kontynuacja z karty: lek, program i dawka karty (wynik karty dla 41 kg), dotąd Genotropin 5,3 mg 0,75 mg/d.
    expect(w.nowy).toMatchObject({ type: 'continue', ageYears: 10, ageMonths: 3, weight: 41, drug: OMN, program: 'SGA',
      doseUnit: 'mg/kg/d', dose: wynik.perDayMg / 41, doseAbs: wynik.perDayMg });
  });

  it.each(Object.keys(KONCE))('dawka podawana wpisana przez lekarza w karcie przed edycją (1,3 mg/d, kotwica „podawana”) — %s: wpis zostaje w trakcie i po edycji; następna Kontynuacja z karty — 1,3 mg/d Omnitrope 10 mg', (koniec) => {
    // Bez wyniku karty (window.ghTherapyCalc) monitor bierze dawkę podawaną nowego punktu z pola karty — test widzi więc
    // także, co zostało w polu.
    const a = monitor(KURS_SGA, KARTA_SGA, { zWynikiemKarty: false });
    a.ustaw('therDailyDoseAbs', '1.3');
    a.pole('therDailyDoseAbs').dataset.vildaDawka = 'podawana'; // tak karta oznacza wpis lekarza w tym polu
    const pk = KURS_SGA[0];
    const w = edycjaIKontynuacja(a, pk, koniec);
    expect(w.przed).toEqual({ lek: OMN, naKg: '0.035', podawana: '1.3', kotwica: 'podawana' });
    // Dotąd O() nadpisywało wpis lekarza dawką punktu (0,75) z tą samą kotwicą — po edycji nie do odróżnienia od wpisu.
    expect(w.podczas).toEqual({ ...w.przed, program: 'SGA', zablokowany: true });
    expect(w.po).toEqual(w.przed);
    expect(w.nowy).toMatchObject({ type: 'continue', drug: OMN, program: 'SGA', doseAbs: 1.3 });
  });

  // Bez resetu: po resecie lista jest pusta, więc F() nie liczy pola programu od nowa i w atrapie zostaje w nim program
  // punktu z chwili edycji (IGF-1, już odblokowany). W aplikacji program karty ustawia wtedy reset karty (ten sam sygnał).
  it.each(Object.keys(KONCE).filter((k) => !k.startsWith('reset')))('inny rodzaj leku niż karta: edycja Włączenia Increlex 40 mg (IGF-1) przy karcie Omnitrope 10 mg (SNP) — %s: w trakcie pole IGF-1 (zablokowane), lek i dawki karty bez zmian; po końcu karta SNP, Omnitrope 10 mg, bez zdarzeń; Kontynuacja z karty — Omnitrope 10 mg, SNP, dawka karty', (koniec) => {
    const a = monitor(KURS_I_G);
    const wynik = a.win.ghTherapyCalc;
    const pk = KURS_I_G[0];
    const w = edycjaIKontynuacja(a, pk, koniec);
    expect(w.przed).toEqual({ lek: OMN, naKg: '0.025', podawana: '', kotwica: null });
    expect(w.formularz).toEqual([INC, '0.88']);
    // Dotąd w trakcie: Increlex 40 mg, 0,08 mg/kg/d i 0,88 mg (dawka na podanie) z kotwicą „podawana”; po końcu karta
    // zostawała przy Increlexie z programem SNP albo, gdy F() liczył pole od nowa, przechodziła na lek bieżący kursu
    // (Genotropin 5,3 mg) z dawkami Increlexu — Kontynuacja z karty: Genotropin 5,3 mg 0,08 mg/kg/d, 0,88 mg/d.
    expect(w.podczas).toEqual({ ...w.przed, program: 'IGF-1', zablokowany: true });
    expect(w.po).toEqual(w.przed);
    expect(w.programPo).toBe('SNP');
    expect(a.zdarzeniaKarty).toEqual([]);
    expect(w.nowy).toMatchObject({ type: 'continue', ageYears: 10, ageMonths: 3, weight: 32, drug: OMN, program: 'SNP',
      doseUnit: 'mg/kg/d', dose: wynik.perDayMg / 32, doseAbs: wynik.perDayMg });
  });
});
