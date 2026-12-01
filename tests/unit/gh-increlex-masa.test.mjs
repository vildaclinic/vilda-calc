import { describe, expect, it } from 'vitest';
import { karta, strona } from '../support/gh-karta-atrapa.mjs';

// P-GH-INCRELEX-MASA (2026-12-01). Karta „Leczenie hormonem wzrostu / IGF-1”, Increlex 40 mg (program IGF-1): dawka na
// podanie 2× na dobę, krok 0,1 mg, nie więcej niż 0,12 mg/kg na podanie — nadmiar zaokrąglony w dół do kroku
// (P-GH-INCRELEX-PODANIE). Reguła: wpis lekarza ustala dawkę na podanie (mg na podanie z pola na podanie albo
// mg/kg na podanie × masa przy wpisie); zmiana masy jej nie zmienia, ale limit 0,12 mg/kg obowiązuje przy bieżącej
// masie. Wpis zostaje, limit liczy się z wpisu przy każdej masie.
// Defekt sprzed poprawki: po zmianie masy limit liczył się z pola dawki, do którego karta sama wpisuje wynik limitu,
// więc masa wpisywana cyfra po cyfrze (33 kg → „4” → „40”) zostawiała 0,4 mg na podanie (limit dla 4 kg) zamiast
// wpisanych 2,6 mg.
// Test wykonuje PRAWDZIWE pliki: vilda_gh_dawka_dane.js, vilda_gh_dawka.js i gh_igf_therapy.js w atrapie DOM
// (tests/support/gh-karta-atrapa.mjs). Oczekiwaną dawkę na podanie liczy silnik karty (VildaGhDawka.dawkaNaPodanie:
// krok i limit z danych wstrzykiwaczy); liczby w nazwach testów to przykłady. Dane wyłącznie FIKCYJNE.

const LEK = 'Increlex 40 mg';
const silnik = strona().okno;
const E = silnik.VildaGhDawka;
const P = silnik.VildaGhDawkaDane.PREPARATY[LEK];
const PODANIA = P.podaniaNaDobe;
// Dawka na podanie dla wpisu (mg na podanie) przy masie: zaokrąglenie do kroku, potem limit na kg w dół do kroku.
const naPodanie = (wpis, masa) => E.dawkaNaPodanie(LEK, wpis, Number(masa)).mg;
const rowne = (a, b) => a != null && b != null && Math.abs(Number(a) - Number(b)) < 1e-9;
const increlex = (o = {}) => karta({ program: 'IGF-1', lek: LEK, ...o });
// Dawka programu na dobę na kg — z karty (placeholder pola mg/kg ustawiany przy wyborze programu).
const dawkaProgramu = (h) => Number(h.$('therDailyDose').placeholder);
const propozycja = (h, masa) => naPodanie(dawkaProgramu(h) * Number(masa) / PODANIA, masa);
const dawka = (h) => Number(h.stan().podawana);

// Masa wpisana cyfra po cyfrze; wynik: dawka na podanie w polu po każdym znaku.
function wpiszMase(h, masa) {
  const po = [];
  h.wpisz('weight', masa, () => po.push(dawka(h)));
  return po;
}
// Dawki oczekiwane po każdym znaku masy (masy pośrednie: „4”, „40”; „1”, „13”; „8”, „8.”, „8.5”).
const poZnakach = (wpis, masa) => [...masa].map((_, i) => naPodanie(wpis, masa.slice(0, i + 1)));

// Komunikat pod polem dawki (#therPenNote): bez vilda_html.js karta wpisuje znacznik panelu do textContent.
const komunikat = (h) => (h.$('therPenNote').hidden ? '' : h.$('therPenNote').textContent);
const komunikatLimitu = (wpis, masa, zrodlo = null) =>
  E.komunikatObnizenia(LEK, E.dawkaNaPodanie(LEK, wpis, Number(masa)), Number(masa), zrodlo);

// Stan karty po wpisie przy masie: dawka na podanie, mg/d (2 podania), kotwica wpisu i pole mg/kg na podanie.
function sprawdzDawke(h, wpis, masa) {
  const mg = naPodanie(wpis, masa);
  const s = h.stan();
  expect(s.kotwica).toBe('podawana');
  expect(Number(s.podawana)).toBe(mg);
  expect(rowne(s.mgNaDobe, mg * PODANIA)).toBe(true);
  expect(s.naPodanieKg).toBe((mg / Number(masa)).toFixed(3));
}

describe('Dane i silnik: liczby, na których stoją scenariusze', () => {
  it('Increlex: krok 0,1 mg, limit 0,12 mg/kg na podanie, 2 podania na dobę; masa pośrednia „4” obniża 2,6 mg do 0,4 mg', () => {
    expect(P).toMatchObject({ schemat: 'naPodanie', krokMg: 0.1, maksMgKgNaPodanie: 0.12, podaniaNaDobe: 2 });
    // Masa pośrednia musi obniżać dawkę, inaczej scenariusze nie sprawdzałyby niczego.
    expect([naPodanie(2.6, 33), naPodanie(2.6, 4), naPodanie(2.6, 40), naPodanie(2.6, 13), naPodanie(2.6, 1)]).toEqual([2.6, 0.4, 2.6, 1.5, 0.1]);
    expect([naPodanie(5, 33), naPodanie(5, 40), naPodanie(5, 45)]).toEqual([3.9, 4.8, 5]);
    expect(naPodanie(0.08 * 33, 40)).toBe(2.6);
  });
});

describe('Wpis w mg na podanie zostaje przy zmianie masy; limit 0,12 mg/kg liczy się przy bieżącej masie', () => {
  it('A: 33 kg, wpis 2,6 mg na podanie, masa „40” cyfra po cyfrze → po „4” limit dla 4 kg, po „40” znów 2,6 mg (5,2 mg/d)', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    sprawdzDawke(h, 2.6, 33);
    expect(wpiszMase(h, '40')).toEqual(poZnakach(2.6, '40'));
    sprawdzDawke(h, 2.6, 40);
    expect(dawka(h)).toBe(2.6);
    expect(komunikat(h)).toBe('');
    h.przelicz();
    h.przelicz();
    sprawdzDawke(h, 2.6, 40);
  });

  it('B: 33 kg, wpis 0,08 mg/kg na podanie (2,64 mg), masa „40” → 2,6 mg na podanie, nie 0,08 × 40', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDoseKgPod', '0.08');
    sprawdzDawke(h, 0.08 * 33, 33);
    expect(wpiszMase(h, '40')).toEqual(poZnakach(0.08 * 33, '40'));
    sprawdzDawke(h, 0.08 * 33, 40);
    expect(dawka(h)).not.toBe(naPodanie(0.08 * 40, 40));
    h.przelicz();
    sprawdzDawke(h, 0.08 * 33, 40);
  });

  it('C: po A masa w dół „13” (1,5 mg — limit 0,12 × 13 = 1,56 w dół do kroku, z komunikatem) i z powrotem „33” → 2,6 mg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.wpisz('weight', '40');
    expect(wpiszMase(h, '13')).toEqual(poZnakach(2.6, '13'));
    sprawdzDawke(h, 2.6, 13);
    expect(dawka(h)).toBe(1.5);
    // Po zmianie masy komunikat mówi o wpisie lekarza („Wpisano 2,6 mg”), nie o „najbliższym kroku”.
    const k = komunikatLimitu(2.6, 13, { pole: 'podawana', wartosc: 2.6 });
    expect(k.tytul).toBe('Zaokrąglono w dół');
    expect(komunikat(h)).toContain(k.tytul);
    expect(komunikat(h)).toContain(k.tekst);
    expect(wpiszMase(h, '33')).toEqual(poZnakach(2.6, '33'));
    sprawdzDawke(h, 2.6, 33);
    expect(komunikat(h)).toBe('');
  });

  const MASY = ['8.5', '13', '20', '27.5', '40', '53.5', '119.5'];
  it.each([[0.5], [1.5], [2.6], [4.2]])('wpis %s mg na podanie przy 33 kg: każda masa cyfra po cyfrze daje limit z wpisu przy tej masie', (wpis) => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', String(wpis));
    const rozne = [];
    for (const masa of MASY) {
      const po = wpiszMase(h, masa);
      h.przelicz();
      if (JSON.stringify(po) !== JSON.stringify(poZnakach(wpis, masa)) || dawka(h) !== naPodanie(wpis, masa)
        || h.stan().kotwica !== 'podawana' || !rowne(h.stan().mgNaDobe, naPodanie(wpis, masa) * PODANIA)) {
        rozne.push({ masa, po, oczekiwane: poZnakach(wpis, masa), pole: dawka(h), kotwica: h.stan().kotwica });
      }
    }
    expect(rozne).toEqual([]);
  });

  it('nowy wpis zastępuje poprzedni: 2,6 mg, potem 1,2 mg przy 33 kg → przy „40” 1,2 mg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.wpisz('therDailyDoseAbs', '1.2');
    expect(wpiszMase(h, '40')).toEqual(poZnakach(1.2, '40'));
    sprawdzDawke(h, 1.2, 40);
  });

  it('wpis w polu mg/kg na podanie po wpisie mg: obowiązuje ostatni (0,06 mg/kg × 33 kg), także przy „40”', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.wpisz('therDoseKgPod', '0.06');
    sprawdzDawke(h, 0.06 * 33, 33);
    expect(wpiszMase(h, '40')).toEqual(poZnakach(0.06 * 33, '40'));
    sprawdzDawke(h, 0.06 * 33, 40);
  });
});

describe('E: wpis powyżej limitu — wpis zostaje, limit przy bieżącej masie', () => {
  it('33 kg, wpis 5 mg → 3,9 mg (komunikat „Wpisano 5 mg”); „40” → 4,8 mg; „45” → 5 mg bez komunikatu; „33” → znów 3,9 mg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '5');
    sprawdzDawke(h, 5, 33);
    expect(dawka(h)).toBe(3.9);
    expect(komunikat(h)).toContain(komunikatLimitu(5, 33, { pole: 'podawana', wartosc: 5 }).tekst);
    expect(wpiszMase(h, '40')).toEqual(poZnakach(5, '40'));
    sprawdzDawke(h, 5, 40);
    expect(dawka(h)).toBe(4.8);
    expect(komunikat(h)).toContain(komunikatLimitu(5, 40, { pole: 'podawana', wartosc: 5 }).tekst);
    expect(wpiszMase(h, '45')).toEqual(poZnakach(5, '45'));
    sprawdzDawke(h, 5, 45);
    expect(komunikat(h)).toBe('');
    expect(wpiszMase(h, '33')).toEqual(poZnakach(5, '33'));
    sprawdzDawke(h, 5, 33);
    expect(komunikat(h)).toContain(komunikatLimitu(5, 33, { pole: 'podawana', wartosc: 5 }).tekst);
  });
});

describe('Komunikat limitu po zmianie masy a źródło wpisu', () => {
  it('wpis w mg/kg na podanie (0,15 × 33 kg → krok 5 mg, limit 3,9 mg); „40” → 4,8 mg z komunikatem o najbliższym kroku, nie „Wpisano 5 mg”', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDoseKgPod', '0.15');
    expect(dawka(h)).toBe(naPodanie(0.15 * 33, 33));
    expect(wpiszMase(h, '40')).toEqual(poZnakach(E.dawkaNaPodanie(LEK, 0.15 * 33, 33).zaokraglone, '40'));
    expect(dawka(h)).toBe(4.8);
    // Lekarz wpisał mg/kg, nie mg: komunikat nie przypisuje mu wpisu „5 mg” (jak przed P-GH-INCRELEX-MASA — „Najbliższy krok”).
    expect(komunikat(h)).toContain(komunikatLimitu(E.dawkaNaPodanie(LEK, 0.15 * 33, 33).zaokraglone, 40).tekst);
    expect(komunikat(h)).not.toContain('Wpisano 5');
  });
});

describe('Masa nieznana przy wpisie', () => {
  it('wpis 2,6 mg na podanie bez masy, potem „40” cyfra po cyfrze → 2,6 mg; „13” → 1,5 mg', () => {
    const h = increlex();
    h.wpisz('therDailyDoseAbs', '2.6');
    expect(h.stan()).toMatchObject({ podawana: '2.6', kotwica: 'podawana' });
    expect(wpiszMase(h, '40')).toEqual(poZnakach(2.6, '40'));
    sprawdzDawke(h, 2.6, 40);
    expect(wpiszMase(h, '13')).toEqual(poZnakach(2.6, '13'));
    sprawdzDawke(h, 2.6, 13);
  });

  it('kontrola: mg/kg na podanie bez masy dalej idzie za masą (0,08 × bieżąca masa, z limitem)', () => {
    const h = increlex();
    h.wpisz('therDoseKgPod', '0.08');
    h.wpisz('weight', '40');
    expect(dawka(h)).toBe(naPodanie(0.08 * 40, 40));
    h.wpisz('weight', '13');
    expect(dawka(h)).toBe(naPodanie(0.08 * 13, 13));
  });
});

describe('D: zapis i odtworzenie stanu karty (F5, DocPro) przy masie pośredniej', () => {
  it('2,6 mg przy 33 kg, masa ustawiona na „4” i przeliczenie: zapis niesie wpis 2,6 mg; odtworzenie przy 40 kg → 2,6; „45” → 2,6', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.$('weight').value = '4';
    h.przelicz();
    expect(dawka(h)).toBe(naPodanie(2.6, 4));
    const zapis = h.api().captureState();
    expect(zapis).toMatchObject({ program: 'IGF-1', drug: LEK });
    expect(Number(zapis.dailyDoseAbs)).toBe(2.6);
    const r = increlex({ masa: '40' });
    r.api().restoreState(zapis);
    sprawdzDawke(r, 2.6, 40);
    expect(wpiszMase(r, '45')).toEqual(poZnakach(2.6, '45'));
    sprawdzDawke(r, 2.6, 45);
  });

  it('zapis w trakcie wpisywania masy („4” z klawiatury) niesie wpis, nie wynik limitu dla 4 kg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.wpisz('weight', '4');
    expect(dawka(h)).toBe(naPodanie(2.6, 4));
    expect(Number(h.api().captureState().dailyDoseAbs)).toBe(2.6);
  });

  it('zapis wpisu 0,08 mg/kg na podanie przy 33 kg niesie mg na podanie z masy przy wpisie, po zaokrągleniu do kroku (2,6 mg)', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDoseKgPod', '0.08');
    h.wpisz('weight', '4');
    const zapis = h.api().captureState();
    expect(Number(zapis.dailyDoseAbs)).toBe(E.dawkaNaPodanie(LEK, 0.08 * 33, 33).zaokraglone);
    const r = increlex({ masa: '40' });
    r.api().restoreState(zapis);
    sprawdzDawke(r, 0.08 * 33, 40);
  });

  it('stan z dawką 2,6 mg odtworzony przy 4 kg → limit dla 4 kg; masa „40” cyfra po cyfrze → 2,6 mg; zapis dalej niesie 2,6', () => {
    const r = increlex({ masa: '4' });
    r.api().restoreState({ program: 'IGF-1', drug: LEK, dailyDose: '0.2', dailyDoseAbs: '2.6', customDays: '', manualControlDate: '' });
    sprawdzDawke(r, 2.6, 4);
    expect(dawka(r)).toBe(0.4);
    expect(Number(r.api().captureState().dailyDoseAbs)).toBe(2.6);
    expect(wpiszMase(r, '40')).toEqual(poZnakach(2.6, '40'));
    sprawdzDawke(r, 2.6, 40);
    expect(Number(r.api().captureState().dailyDoseAbs)).toBe(2.6);
  });

  it('kontrola: nietknięta propozycja programu — zapis bez dawki podawanej', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('weight', '4');
    expect(h.api().captureState()).toMatchObject({ program: 'IGF-1', drug: LEK, dailyDoseAbs: '' });
  });
});

describe('F: wyczyszczenie pola dawki cofa wpis — powrót do propozycji programu', () => {
  it('pole na podanie: 2,6 mg przy 33 kg, „40” → 2,6; wyczyszczenie → karta jak świeża przy 40 kg; „13” → propozycja dla 13 kg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '2.6');
    h.wpisz('weight', '40');
    sprawdzDawke(h, 2.6, 40);
    h.wyczysc('therDailyDoseAbs');
    expect(h.stan()).toEqual(increlex({ masa: '40' }).stan());
    expect(h.stan().kotwica).toBe('kg');
    expect(h.api().captureState().dailyDoseAbs).toBe('');
    h.wpisz('weight', '13');
    expect(h.stan().kotwica).toBe('kg');
    expect(dawka(h)).toBe(propozycja(h, 13));
  });

  it('pole mg/kg na podanie: 0,08 przy 33 kg, „40” → 2,6; wyczyszczenie → propozycja dla 40 kg, potem dla 13 kg', () => {
    const h = increlex({ masa: '33' });
    h.wpisz('therDoseKgPod', '0.08');
    h.wpisz('weight', '40');
    sprawdzDawke(h, 0.08 * 33, 40);
    h.wyczysc('therDoseKgPod');
    expect(h.stan().kotwica).toBe('kg');
    expect(dawka(h)).toBe(propozycja(h, 40));
    h.wpisz('weight', '13');
    expect(h.stan().kotwica).toBe('kg');
    expect(dawka(h)).toBe(propozycja(h, 13));
  });

  it('kontrola: propozycja programu (bez wpisu) idzie za masą przy każdym znaku: „40”, „13”, „33”', () => {
    const h = increlex();
    for (const masa of ['40', '13', '33']) {
      const po = wpiszMase(h, masa);
      expect(po).toEqual([...masa].map((_, i) => propozycja(h, masa.slice(0, i + 1))));
      expect(h.stan().kotwica).toBe('kg');
    }
  });
});

describe('Kontrola: wstrzykiwacze dobowe i tygodniowe bez zmian (wpis zostaje, bez limitu na kg)', () => {
  it.each([
    ['Omnitrope 10 mg', 'SNP', '1.2'], ['Omnitrope 5 mg', 'SGA', '0.85'], ['Genotropin 12 mg', 'PWS', '2.1'],
    ['Genotropin 5,3 mg', 'ZT', '0.6'], ['Ngenla 24 mg', 'SNP', '22'],
  ])('%s (%s), 33 kg: wpis %s, masa „40”, „4”, „13” cyfra po cyfrze — dawka bez zmian; zapis i odtworzenie niosą wpis', (lek, program, wpis) => {
    const h = karta({ masa: '33', program, lek });
    h.wpisz('therDailyDoseAbs', wpis);
    // Pole pokazuje dawkę z dokładnością preparatu (Genotropin: „2.10”), więc porównanie liczbowe.
    for (const masa of ['40', '4', '13']) {
      expect(wpiszMase(h, masa)).toEqual([...masa].map(() => Number(wpis)));
      expect(h.stan().kotwica).toBe('podawana');
      expect(dawka(h)).toBe(Number(wpis));
    }
    const zapis = h.api().captureState();
    expect(Number(zapis.dailyDoseAbs)).toBe(Number(wpis));
    const r = karta({ masa: '40', program, lek });
    r.api().restoreState(zapis);
    expect(r.stan().kotwica).toBe('podawana');
    expect(dawka(r)).toBe(Number(wpis));
  });

  it('Omnitrope 10 mg: mg/kg przy 33 kg ustala mg/d, zmiana masy go nie zmienia', () => {
    const h = karta({ masa: '33' });
    h.wpisz('therDailyDose', '0.03');
    const mg = E.zaokraglij('Omnitrope 10 mg', 0.03 * 33).mg;
    expect(wpiszMase(h, '40')).toEqual([mg, mg]);
    expect(rowne(h.stan().mgNaDobe, mg)).toBe(true);
  });
});
