import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-POSTEPY-DZIENNIK (decyzje właściciela 2026-11-19: „zacznij kolejny etap — Postępy i lista pacjentów z dziennika”;
// listy: „Bez zmiany sejfu”). Etap po P-OTYLOSC-DZIENNIK:
//   1. Zakładka „Postępy” dorosłego liczy z projekcji dziennika leczenia (wpisy poza wizytą + dawne punkty migawki),
//      a wpis bieżącego cyklu z dwiema wersjami wstrzymuje punkt oceny wg ChPL — jak werdykt w Karcie pacjenta.
//   2. Listy pacjentów „Leczenie otyłości: trwa / kiedykolwiek / lek X” liczy sejf z zapisu ostatniej wizyty i sejf
//      się nie zmienia. Zgodność z dziennikiem daje reguła Karty: poprawić, usunąć i przywrócić wolno tylko
//      Kontynuację bez zmiany leku (VildaDziennikOtylosci.zmianaPrzebiegu). Część „listy” sprawdza to na PRAWDZIWYM
//      sejfie: po każdym działaniu, na które Karta pozwala, sejf liczy listy z zapisu wizyty tak samo, jakby zapisem
//      wizyty była projekcja dziennika. Kontrole ujemne pokazują, po co jest reguła.
//
// Testy wołają PRODUKCYJNE moduły: VildaDziennikOtylosci (vilda_cykle_leczenia.js), silnik Postępów
// (scalSerie → analizuj, tak jak Karta pacjenta w vilda_auth_ui.js) i sejf (vilda_crypto.js + vilda_vault.js na
// adapterze pamięciowym). Dane pacjentów wyłącznie FIKCYJNE.

const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };

/* Dorosły 170 cm, urodzony 12.01.1979 — wiek w konwencji monitora (pełne lata + reszta miesięcy). */
const pkt = (id, type, dateISO, weight, lek, mies, dose = '2,4 mg / tydz.') => ({
  id, type, dateISO, ageYears: 47, ageMonths: mies, weight, height: 170, bmi: +(weight / 2.89).toFixed(1), dose, ...lek,
});
const MIGAWKA = [
  pkt('w-start', 'start', '2026-01-12', 112, WEGOVY, 0, '0,25 mg / tydz.'),
  pkt('w-kwi', 'continue', '2026-04-14', 104, WEGOVY, 3),
];
const WIEK_MIES = 47 * 12 + 10;
const PID = 'fikcyjny-dorosly-1';

function moduly() {
  const g = loadBrowserScript('vilda_postepy_doroslego_wydruk.js', {});
  return { P: g.VildaPostepyDoroslego, D: g.VildaDziennikOtylosci };
}
const notatka = (ladunek, chwila) => ({ ...ladunek, createdAtISO: chwila, updatedAtISO: chwila, rev: 1 });
const zapisane = (D, plan, chwila = '2026-11-10T19:00:00.000Z') => plan.wersje.map((v) => notatka(D.zakoduj(PID, v), chwila));
const kontynuacja = (nad = {}) => ({
  type: 'continue', dateISO: '2026-11-10', ageYears: 47, ageMonths: 10, weight: 99.1, weightSource: 'pacjent',
  height: null, drug: WEGOVY.drug, substance: WEGOVY.substance, dose: '2,4 mg / tydz.', ...nad,
});

/** To samo wywołanie co Karta pacjenta (vilda_auth_ui.js, panel „Postępy”): scalona seria + te same punkty. */
function zKarty(P, punkty) {
  const ser = P.scalSerie({ pomiary: [], punktyLeczenia: punkty });
  return P.analizuj({
    wiekMies: WIEK_MIES,
    pomiary: ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO })),
    punktyLeczenia: punkty,
  });
}

describe('„Postępy”: kilka pomiarów z jednego dnia w kolejności listy leczenia (P-OTYLOSC-JEDEN-DZIEN)', () => {
  const { P } = moduly();
  const p = (type, dateISO, mies, weight) => pkt(`${type}-${dateISO}-${weight}`, type, dateISO, weight, SAXENDA, mies, '3 mg / dobę');
  const PRZED = [p('start', '2026-04-06', 2, 100), p('continue', '2026-06-08', 4, 97)];
  // `zWizyty` — pomiary, które sejf zna też z zapisanej wizyty (oś czasu pacjenta).
  const seria = (punkty, zWizyty) => {
    const ser = P.scalSerie({ pomiary: zWizyty.map((x) => ({ ageMonthsTotal: x.ageYears * 12 + x.ageMonths, weight: x.weight, height: x.height, dateISO: x.dateISO })), punktyLeczenia: punkty });
    return ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO }));
  };
  const zDnia = (s) => s.filter((x) => x.dateISO === '2026-08-10').map((x) => x.weight);

  it.each([
    ['K-5: pomiar od pacjenta i pomiar z gabinetu', [...PRZED, p('continue', '2026-08-10', 6, 95.4), p('continue', '2026-08-10', 6, 94.8)]],
    ['K-6: dwa pomiary z gabinetu', [PRZED[0], p('continue', '2026-08-10', 6, 98.4), p('continue', '2026-08-10', 6, 94.8)]],
    ['K-3: Kontynuacja i Zakończenie', [...PRZED, p('continue', '2026-08-10', 6, 95.4), p('end', '2026-08-10', 6, 95)]],
  ])('%s: zapisana wizyta nie zmienia wyniku', (_nazwa, punkty) => {
    const ostatni = punkty[punkty.length - 1], analiza = (s) => JSON.parse(JSON.stringify(P.analizuj({ wiekMies: WIEK_MIES, pomiary: s, punktyLeczenia: punkty })));
    const zWizyta = seria(punkty, [ostatni]);
    expect(zDnia(zWizyta)).toEqual(punkty.slice(-2).map((x) => x.weight));
    expect(analiza(zWizyta)).toEqual(analiza(seria(punkty, [])));
  });

  const wyniki = (punkty, zWizyty = []) => {
    const a = P.analizuj({ wiekMies: WIEK_MIES, pomiary: seria(punkty, zWizyty), punktyLeczenia: punkty });
    return { ostatni: a.seria[a.seria.length - 1].masa, seria: a.seria.map((x) => x.masa), nadir: a.nadir.masa, pasma: a.przekroczenia.filter((x) => x.osiagniety).map((x) => x.prog), zdarzenia: a.zdarzenia.map((x) => x.typ) };
  };

  it('waga domowa niższa niż w gabinecie tego samego dnia: bez alarmu odzysku masy i bez „utraconego pasma”; na wykresie oba pomiary', () => {
    const punkty = [PRZED[0], p('continue', '2026-08-10', 6, 94.6), p('continue', '2026-08-10', 6, 96)];
    [[], [punkty[2]]].forEach((zWizyty) => expect(wyniki(punkty, zWizyty)).toEqual({ ostatni: 96, seria: [100, 94.6, 96], nadir: 96, pasma: [], zdarzenia: [] }));
    // prawdziwy odzysk — inny dzień — dalej jest zdarzeniem
    expect(wyniki([PRZED[0], p('continue', '2026-08-10', 6, 90), p('continue', '2026-11-10', 9, 96)])).toMatchObject({ ostatni: 96, nadir: 90, zdarzenia: ['pasmo-utracone', 'pasmo-utracone', 'istotny-odzysk'] });
  });

  it('dwa pomiary z jednego dnia i wynik dnia dokładnie na progu 5 % (P-OTYLOSC-PROG-DOKLADNY)', () => {
    const start = p('start', '2026-04-06', 2, 112), dzien = (...masy) => [start, ...masy.map((m) => p('continue', '2026-08-10', 6, m))];
    expect(wyniki(dzien(107, 106.4))).toMatchObject({ ostatni: 106.4, nadir: 106.4, pasma: [5], zdarzenia: [] });
    expect(wyniki(dzien(106.4, 106.5))).toMatchObject({ ostatni: 106.5, nadir: 106.5, pasma: [], zdarzenia: [] });
    // późniejszy dzień z powrotem dokładnie na progu: pasmo zostaje; 0,1 kg więcej — utracone
    const potem = (m) => wyniki([...dzien(107, 105), p('continue', '2026-11-10', 9, 104), p('continue', '2026-11-10', 9, m)]);
    expect(potem(106.4)).toMatchObject({ nadir: 105, pasma: [5], zdarzenia: [] });
    expect(potem(106.5).zdarzenia).toContain('pasmo-utracone');
  });

  it('jeden dawny pomiar bez daty nie odwraca dwóch wizyt z tego samego miesiąca', () => {
    const punkty = [PRZED[0], p('continue', '2026-08-03', 6, 98.4), p('continue', '2026-08-24', 6, 94.8)], dawny = { ...PRZED[0], dateISO: undefined, ageMonths: 0, weight: 103 };
    expect(wyniki(punkty, [punkty[2], PRZED[0], dawny])).toMatchObject({ ostatni: 94.8, seria: [103, 100, 98.4, 94.8], zdarzenia: [] });
  });

  it('pomiar bez daty między dwiema wizytami z jednego miesiąca zostaje na swoim miejscu, a wizyty stoją według dat', () => {
    const punkty = [PRZED[0], p('continue', '2026-08-03', 6, 98.4), p('continue', '2026-08-24', 6, 94.8)], bezDaty = { ...punkty[1], dateISO: undefined, weight: 97.5 };
    const w = wyniki(punkty, [punkty[2], bezDaty]);
    expect([w.ostatni, w.seria.filter((x) => x !== 97.5), w.zdarzenia]).toEqual([94.8, [100, 98.4, 94.8], []]);
  });

  it('kilka pomiarów z jednego dnia liczy się raz także wtedy, gdy między nimi stoi pomiar bez daty', () => {
    const punkty = [PRZED[0], p('continue', '2026-08-10', 6, 94.6), p('continue', '2026-08-10', 6, 96)], bezDaty = { ...punkty[1], dateISO: undefined, weight: 97 };
    const s = seria(punkty, []); s.splice(2, 0, { ageMonthsTotal: s[1].ageMonthsTotal, weight: 97, height: bezDaty.height });
    const a = P.analizuj({ wiekMies: WIEK_MIES, pomiary: s, punktyLeczenia: punkty });
    expect([a.nadir.masa, a.przekroczenia.filter((x) => x.osiagniety), a.zdarzenia]).toEqual([96, [], []]);
  });

  it('dzień Włączenia: wynikiem dnia jest masa odniesienia, a nie pomiar domowy z tego dnia', () => {
    const w = wyniki([PRZED[0], p('continue', '2026-04-06', 2, 104), p('continue', '2026-06-08', 4, 101)]);
    expect([w.nadir, w.pasma, w.zdarzenia]).toEqual([100, [], []]);
    expect(wyniki([PRZED[0], p('continue', '2026-04-06', 2, 94), p('continue', '2026-06-08', 4, 97)])).toMatchObject({ ostatni: 97, nadir: 97, pasma: [], zdarzenia: [] });
    expect(wyniki([PRZED[0], p('continue', '2026-04-06', 2, 98)])).toMatchObject({ ostatni: 98, seria: [100, 98], zdarzenia: [] });
  });

  it('klasa BMI z wyniku dnia: waga domowa tuż poniżej 30 kg/m² tego samego dnia nie jest „wyjściem z otyłości”', () => {
    const wzrost = PRZED[0].height, masa = (bmi) => Math.round(bmi * (wzrost / 100) ** 2 * 10) / 10, dnia = '2026-08-10';
    const klasy = (bmi) => P.analizuj({ wiekMies: WIEK_MIES, pomiary: seria([p('start', '2026-04-06', 2, masa(32)), ...bmi.map((b) => p('continue', dnia, 6, masa(b)))], []), punktyLeczenia: [p('start', '2026-04-06', 2, masa(32)), ...bmi.map((b) => p('continue', dnia, 6, masa(b)))] });
    expect([klasy([29.7, 30.4]).klasy, klasy([29.7, 30.4]).zdarzenia]).toEqual([[], []]);
    expect(klasy([30.4, 29.7]).zdarzenia.map((x) => x.typ)).toEqual(['wyjscie-z-otylosci']);
  });

  it('klasa BMI, gdy wpis z Karty nie ma wzrostu, a ta sama wizyta na osi czasu go ma', () => {
    const wzrost = PRZED[0].height, masa = (bmi) => Math.round(bmi * (wzrost / 100) ** 2 * 10) / 10, start = p('start', '2026-04-06', 2, masa(32));
    const analiza = (bmiWizyty, wpisy, dalej = []) => { const lista = [start, ...wpisy.map((b) => ({ ...p('continue', '2026-08-10', 6, masa(b)), height: null })), ...dalej]; return P.analizuj({ wiekMies: WIEK_MIES, pomiary: seria(lista, [p('continue', '2026-08-10', 6, masa(bmiWizyty))]), punktyLeczenia: lista }); };
    const wyjscia = (a) => a.zdarzenia.filter((x) => x.typ === 'wyjscie-z-otylosci').map((x) => x.dateISO);
    [analiza(29.7, [29.7]), analiza(29.7, [29.7], [p('continue', '2026-11-10', 9, masa(29.5))]), analiza(30.4, [29.7])].forEach((a) => expect(wyjscia(a)).toEqual(['2026-08-10']));
    // Wynik dnia to masa z ostatniego wpisu (BMI 30,4): wcześniejszy, niższy pomiar z tego dnia nie jest wyjściem z otyłości.
    [analiza(29.7, [30.4]), analiza(29.7, [30.4], [p('continue', '2026-11-10', 9, masa(30.3))])].forEach((a) => { expect(wyjscia(a)).toEqual([]); expect(a.klasy).toEqual([]); });
  });

  it('wpis leczenia bez daty, który ma datowaną wizytę na osi czasu, nie odwraca wizyt z jednego miesiąca', () => {
    const lista = [PRZED[0], p('continue', '2026-08-05', 6, 98.4), { ...p('continue', '2026-08-26', 6, 94.8), dateISO: undefined }];
    const dawny = { ...PRZED[0], dateISO: undefined, ageYears: PRZED[0].ageYears - 2, weight: 104 };
    expect(wyniki(lista, [p('continue', '2026-08-26', 6, 94.8), dawny])).toMatchObject({ ostatni: 94.8, seria: [104, 100, 98.4, 94.8], pasma: [5], zdarzenia: [] });
    // Bez daty także na osi: cały miesiąc stoi w kolejności listy leczenia, jak w Karcie.
    expect(wyniki(lista, [lista[2], dawny])).toMatchObject({ ostatni: 94.8, seria: [104, 100, 98.4, 94.8] });
    // Wizyta spoza listy leczenia zostaje na swoim miejscu, a nie na początku miesiąca.
    const bez = { ...p('continue', '2026-08-26', 6, 98.4), dateISO: undefined }, poza = p('measurement', '2026-08-26', 6, 94.8);
    expect(wyniki([PRZED[0], bez], [bez, poza])).toMatchObject({ ostatni: 94.8, seria: [100, 98.4, 94.8], zdarzenia: [] });
    expect(wyniki([PRZED[0], { ...bez, weight: 99 }, p('continue', '2026-08-05', 6, 98.4)], [{ ...bez, weight: 99 }, p('continue', '2026-08-05', 6, 98.4), poza])).toMatchObject({ ostatni: 94.8, seria: [100, 99, 98.4, 94.8], zdarzenia: [] });
  });

  it('opis najniższej masy mówi prawdę, gdy na wykresie jest niższy pomiar domowy z tego samego dnia', () => {
    const opis = (punkty) => P.analizuj({ wiekMies: WIEK_MIES, pomiary: seria(punkty, []), punktyLeczenia: punkty }).kamienie.filter((x) => x.typ === 'nadir').map((x) => x.opis);
    const dalej = p('continue', '2026-11-10', 9, 97);
    expect(opis([PRZED[0], p('continue', '2026-08-10', 6, 94.6), p('continue', '2026-08-10', 6, 96), dalej])).toEqual(['Najniższy wynik dnia (na wykresie jest też niższy pomiar z jednego dnia).']);
    expect(opis([PRZED[0], p('continue', '2026-08-10', 6, 96), dalej])).toEqual(['Najniższa masa w serii.']);
  });

  it('pomiar z wizyty, którego nie ma na liście leczenia, stoi przed pomiarami leczenia z tego dnia', () => {
    const punkty = [...PRZED, p('continue', '2026-08-10', 6, 94.8)];
    expect(zDnia(seria(punkty, [{ ...punkty[2], weight: 96 }]))).toEqual([96, 94.8]);
  });
});

describe('Karta: co wolno poprawić w „Wpisy leczenia” (zmianaPrzebiegu)', () => {
  const { D } = moduly();
  const wpisPunktu = (stan, id) => stan.wpisy.find((x) => x.punkt && x.punkt.id === id);

  it('Włączenie i Zakończenie — w DocPro; Kontynuacja tego samego leku — w Karcie', () => {
    const z = [...MIGAWKA, pkt('w-koniec', 'end', '2026-10-06', 96, WEGOVY, 9)];
    const s = D.zloz([], z);
    expect(D.zmianaPrzebiegu(s, wpisPunktu(s, 'w-start'))).toBe('wlaczenie');
    expect(D.zmianaPrzebiegu(s, wpisPunktu(s, 'w-kwi'))).toBeNull();
    expect(D.zmianaPrzebiegu(s, wpisPunktu(s, 'w-koniec'))).toBe('zakonczenie');
  });

  it('wpis z Karty (lek z poprzedniego wpisu) — w Karcie; po przeniesieniu dawnych punktów też', () => {
    const plan = D.planNowego(D.zloz([], MIGAWKA), PID, kontynuacja());
    expect(plan.ok).toBe(true);
    const s = D.zloz(zapisane(D, plan), MIGAWKA);
    const nowy = s.wpisy.find((x) => x.entryId === plan.entryId);
    expect(D.zmianaPrzebiegu(s, nowy)).toBeNull();
    expect(D.zmianaPrzebiegu(s, s.wpisy.find((x) => x.punkt && x.punkt.type === 'start'))).toBe('wlaczenie');
  });

  it('Kontynuacja, która zmienia lek, i Kontynuacja bez poprzedniego wpisu — w DocPro', () => {
    const zmiana = [pkt('s-start', 'start', '2026-01-12', 112, SAXENDA, 0, '0,6 mg / dobę'), pkt('w-kont', 'continue', '2026-04-14', 104, WEGOVY, 3)];
    const s1 = D.zloz([], zmiana);
    expect(D.zmianaPrzebiegu(s1, wpisPunktu(s1, 'w-kont'))).toBe('zmiana-leku');
    const przejety = [pkt('w-kont1', 'continue', '2026-04-14', 104, WEGOVY, 3), pkt('w-kont2', 'continue', '2026-07-14', 100, WEGOVY, 6)];
    const s2 = D.zloz([], przejety);
    expect(D.zmianaPrzebiegu(s2, wpisPunktu(s2, 'w-kont1'))).toBe('pierwszy-wpis');
    expect(D.zmianaPrzebiegu(s2, wpisPunktu(s2, 'w-kont2'))).toBeNull();
  });

  it('P-OTYLOSC-LEK: ten sam lek zapisany innym tekstem — w Karcie; inny lek albo inny lek spoza ChPL — w DocPro', () => {
    // Lek rozpoznany jak listy pacjentów „Leczenie otyłości” (drugKey) i ocena wg ChPL: resolveDrug(drug, substance).
    const para = (lekA, lekB) => {
      const s = D.zloz([], [pkt('a', 'start', '2026-01-12', 112, lekA, 0, '0,25 mg / tydz.'), pkt('b', 'continue', '2026-04-14', 104, lekB, 3)]);
      return D.zmianaPrzebiegu(s, wpisPunktu(s, 'b'));
    };
    expect(para({ drug: WEGOVY.drug, substance: '' }, WEGOVY), 'starszy punkt bez substancji').toBeNull();
    expect(para({ drug: 'Wegovy', substance: '' }, WEGOVY), 'krótka nazwa (import)').toBeNull();
    expect(para({ drug: '', substance: 'semaglutyd' }, WEGOVY), 'tylko substancja').toBeNull();
    expect(para(SAXENDA, { drug: SAXENDA.drug, substance: '' })).toBeNull();
    expect(para({ drug: WEGOVY.drug, substance: '' }, SAXENDA), 'semaglutyd → liraglutyd').toBe('zmiana-leku');
    expect(para({ drug: 'Orlistat', substance: '' }, { drug: 'orlistat ', substance: 'inhibitor lipazy' }), 'spoza ChPL — po nazwie').toBeNull();
    expect(para({ drug: 'Orlistat', substance: '' }, { drug: 'Metformina', substance: '' })).toBe('zmiana-leku');
    expect(para({ drug: 'Inny lek', substance: '' }, WEGOVY), 'spoza ChPL → Wegovy').toBe('zmiana-leku');
  });

  it('P-OTYLOSC-LEK, test negatywny: bez kryteriów ChPL — ostrożnie, każda różnica tekstu to zmiana leku (DocPro)', () => {
    const g = loadBrowserScript('vilda_cykle_leczenia.js', {});
    delete g.ObesityResponseCriteria;
    const s = g.VildaDziennikOtylosci.zloz([], [
      pkt('a', 'start', '2026-01-12', 112, { drug: WEGOVY.drug, substance: '' }, 0, '0,25 mg / tydz.'),
      pkt('b', 'continue', '2026-04-14', 104, WEGOVY, 3),
      pkt('c', 'continue', '2026-07-14', 100, WEGOVY, 6),
    ]);
    expect(g.VildaDziennikOtylosci.zmianaPrzebiegu(s, wpisPunktu(s, 'b'))).toBe('zmiana-leku');
    expect(g.VildaDziennikOtylosci.zmianaPrzebiegu(s, wpisPunktu(s, 'c')), 'ten sam tekst — w Karcie').toBeNull();
  });

  it('usunięty wpis: przywrócić w Karcie wolno tylko Kontynuację bez zmiany leku', () => {
    const z = [...MIGAWKA, pkt('w-koniec', 'end', '2026-10-06', 96, WEGOVY, 9)];
    let s = D.zloz([], z);
    const usunK = D.planDzialania(s, PID, { rodzaj: 'usun', id: 'w-kwi' });
    let notatki = zapisane(D, usunK, '2026-11-10T19:00:00.000Z');
    s = D.zloz(notatki, z);
    const usunE = D.planDzialania(s, PID, { rodzaj: 'usun', id: s.wpisy.find((x) => x.punkt && x.punkt.type === 'end').entryId });
    notatki = notatki.concat(zapisane(D, usunE, '2026-11-10T19:01:00.000Z'));
    s = D.zloz(notatki, z);
    const usuniete = s.wpisy.filter((x) => x.stan === 'usuniety');
    expect(usuniete.map((x) => x.biezaca.dane.type).sort()).toEqual(['continue', 'end']);
    expect(D.zmianaPrzebiegu(s, usuniete.find((x) => x.biezaca.dane.type === 'continue'))).toBeNull();
    expect(D.zmianaPrzebiegu(s, usuniete.find((x) => x.biezaca.dane.type === 'end'))).toBe('zakonczenie');
  });

  it('każdy powód ma zdanie dla lekarza z miejscem poprawki', () => {
    for (const powod of ['wlaczenie', 'zakonczenie', 'pierwszy-wpis', 'zmiana-leku']) {
      expect(D.POWODY_DOCPRO[powod], powod).toMatch(/w DocPro przy wizycie/);
    }
    expect(Object.isFrozen(D.POWODY_DOCPRO)).toBe(true);
  });
});

describe('Postępy dorosłego z dziennika leczenia', () => {
  const { P, D } = moduly();

  it('wpis od pacjenta z Karty jest ostatnim pomiarem serii, z datą z dziennika', () => {
    const plan = D.planNowego(D.zloz([], MIGAWKA), PID, kontynuacja());
    const s = D.zloz(zapisane(D, plan), MIGAWKA);
    const m = zKarty(P, s.punkty);
    const ost = m.seria[m.seria.length - 1];
    expect([ost.masa, ost.dateISO]).toEqual([99.1, '2026-11-10']);
    expect(m.punktOdniesienia).toMatchObject({ zrodlo: 'start-leczenia', masa: 112, dateISO: '2026-01-12' });
    // Z samej migawki ostatniej wizyty tego wpisu nie było — to jest różnica etapu.
    const zMigawki = zKarty(P, MIGAWKA);
    expect(zMigawki.seria[zMigawki.seria.length - 1].masa).toBe(104);
  });

  it('wpis bieżącego cyklu z dwiema wersjami wstrzymuje punkt oceny wg ChPL; po wyborze wersji punkt wraca', () => {
    // Saxenda: u dorosłego ChPL ocenia odpowiedź po 12 tygodniach na dawce 3,0 mg (Wegovy u dorosłego punktu oceny nie ma).
    const sax = [
      pkt('s-start', 'start', '2026-06-01', 112, SAXENDA, 5, '0,6 mg / dobę'),
      pkt('s-lip', 'continue', '2026-07-06', 108, SAXENDA, 6, '3,0 mg / dobę'),
    ];
    const kontS = (nad = {}) => kontynuacja({ drug: SAXENDA.drug, substance: SAXENDA.substance, dose: '3,0 mg / dobę', ...nad });
    const p0 = D.planNowego(D.zloz([], sax), PID, kontS());
    let notatki = zapisane(D, p0, '2026-11-10T19:00:00.000Z');
    const baza = D.zloz(notatki, sax);
    // Dwie równoległe poprawki tego samego wpisu (dwa urządzenia) — obie zastępują tę samą wersję.
    notatki = notatki
      .concat(zapisane(D, D.planPoprawki(baza, PID, p0.entryId, kontS({ weight: 98.6 })), '2026-11-11T08:00:00.000Z'))
      .concat(zapisane(D, D.planPoprawki(baza, PID, p0.entryId, kontS({ weight: 99.4 })), '2026-11-11T08:05:00.000Z'));
    const sK = D.zloz(notatki, sax);
    expect(sK.konflikty).toHaveLength(1);
    const bez = zKarty(P, D.zloz(zapisane(D, p0, '2026-11-10T19:00:00.000Z'), sax).punkty);
    expect(bez.punktDecyzyjny.jest, 'Saxenda ma punkt oceny wg ChPL').toBe(true);
    expect(bez.punktDecyzyjny.tydzienOdOdniesienia, 'bez konfliktu punkt stoi na osi').not.toBeNull();
    const mK = zKarty(P, sK.punkty);
    expect(mK.punktDecyzyjny.jest).toBe(true);
    expect(mK.punktDecyzyjny.bezOsi).toBe('konflikt-wersji-wpisu');
    expect(mK.punktDecyzyjny.tydzienOdOdniesienia).toBeNull();
    expect(mK.ostrzezenia.join(' ')).toContain('Wpis z 10.11.2026 ma dwie wersje');
    expect(mK.ostrzezenia.join(' ')).toContain('„Wpisy leczenia”');

    const wybrana = sK.konflikty[0].liscie.find((v) => v.dane.weight === 98.6);
    notatki = notatki.concat(zapisane(D, D.planRozstrzygniecia(sK, PID, p0.entryId, wybrana.id), '2026-11-11T09:00:00.000Z'));
    const sR = D.zloz(notatki, sax);
    expect(sR.konflikty).toHaveLength(0);
    const mR = zKarty(P, sR.punkty);
    expect(mR.punktDecyzyjny.bezOsi == null).toBe(true);
    expect(mR.punktDecyzyjny.tydzienOdOdniesienia).not.toBeNull();
    expect(mR.ostrzezenia.join(' ')).not.toContain('dwie wersje');
    expect(mR.seria[mR.seria.length - 1].masa).toBe(98.6);

    // P-OTYLOSC-PORZADEK, DO14 (e): zapis wizyty zna poprawkę, której notatki na tym urządzeniu nie ma.
    const wizyta = D.zloz(zapisane(D, p0, '2026-11-10T19:00:00.000Z').concat(zapisane(D, D.planPoprawki(baza, PID, p0.entryId, kontS({ weight: 98.6 })), '2026-11-11T08:00:00.000Z')), sax).punkty;
    const mB = zKarty(P, D.zloz(zapisane(D, p0, '2026-11-10T19:00:00.000Z'), wizyta).punkty);
    expect([mB.punktDecyzyjny.bezOsi, mB.punktDecyzyjny.tydzienOdOdniesienia]).toEqual(['konflikt-wersji-wpisu', null]);
    expect(mB.ostrzezenia).toContain('Na tym urządzeniu brakuje wersji wpisu z 10.11.2026 — punktu oceny wg ChPL nie postawiono; '
      + 'wykres pokazuje wersję, która na nim jest. Brakująca zwykle dociera z synchronizacją. Jeżeli się nie pojawi, otwórz ten wpis '
      + 'w zakładce „Leczenie”, „Wpisy leczenia”, sprawdź go i zapisz.');
    expect(mB.ostrzezenia.join(' ')).not.toContain('dwie wersje');
    expect(mB.seria).toEqual(bez.seria);

    // Dwie wersje na urządzeniu, a zapis wizyty zna jeszcze trzecią — jedno zdanie, o wyborze wersji.
    const trzecia = zapisane(D, D.planPoprawki(baza, PID, p0.entryId, kontS({ weight: 97.9 }), { teraz: new Date('2100-01-01T08:00:00.000Z') }), '2026-11-11T08:10:00.000Z');
    const dwie = notatki.slice(0, -1); // bez zapisanego wyboru wersji
    const mT = zKarty(P, D.zloz(dwie, D.zloz(dwie.concat(trzecia), sax).punkty).punkty);
    expect(mT.ostrzezenia.filter((o) => /dwie wersje|brakuje wersji/.test(o))).toHaveLength(1);
    expect(mT.ostrzezenia.join(' ')).toContain('Wpis z 10.11.2026 ma dwie wersje');
  });

  describe('dziennik dorosłego (Saxenda) z kilkoma wpisami', () => {
    const wpis = (dateISO, weight, mies, nad = {}) => kontynuacja({ type: 'continue', dateISO, weight, ageMonths: mies, height: 170, drug: SAXENDA.drug, substance: SAXENDA.substance, dose: '3,0 mg / dobę', ...nad });
    const LECZENIE = [wpis('2026-06-01', 112, 5, { type: 'start', dose: '0,6 mg / dobę' }), wpis('2026-07-06', 108, 6), wpis('2026-10-05', 101, 9), wpis('2026-11-02', 99, 10)];
    let chwila;
    beforeEach(() => { chwila = Date.parse('2026-11-10T19:00:00.000Z'); });
    const teraz = () => ({ teraz: new Date(chwila += 60e3) });
    const zapis = (plan) => zapisane(D, plan, new Date(chwila).toISOString());
    const dziennik = (leczenie) => leczenie.reduce((n, d) => n.concat(zapis(D.planNowego(D.zloz(n, []), PID, d, teraz()))), []);
    /** Równoległe poprawki tej samej wersji wpisu nr `ktory`. */
    const poprawki = (n, leczenie, ktory, ...zmiany) => {
      const s = D.zloz(n, []);
      return zmiany.flatMap((z) => zapis(D.planPoprawki(s, PID, s.wpisy[ktory].entryId, { ...leczenie[ktory], ...z }, teraz())));
    };

    it('nowsza wersja jest Zakończeniem i reszta leczenia zostaje bez Włączenia — powodem są dwie wersje, jak w Karcie', () => {
      const notatki = dziennik(LECZENIE);
      const m = zKarty(P, D.zloz(notatki.concat(poprawki(notatki, LECZENIE, 1, { weight: 107.6 }, { type: 'end' })), []).punkty);
      expect(m.cykl).toMatchObject({ numer: 2, bezWlaczenia: true });
      expect(m.punktDecyzyjny.bezOsi).toBe('konflikt-wersji-wpisu');
      expect(m.ostrzezenia.join(' ')).toContain('Wpis z 06.07.2026 ma dwie wersje');
    });

    // Dwie wersje w środku dawnego cyklu nie mają nic wspólnego z tym, że bieżący nie ma Włączenia: po wyborze wersji
    // punktu oceny nadal by nie było, a lekarz nie wiedziałby dlaczego.
    it('bieżący cykl bez Włączenia i dwie wersje w dawnym cyklu — powodem jest brak Włączenia, jak w Karcie', () => {
      const leczenie = [
        wpis('2025-01-13', 126, 0, { type: 'start', ageYears: 46 }), wpis('2025-04-14', 121, 3, { ageYears: 46 }), wpis('2025-10-13', 118, 9, { type: 'end', ageYears: 46 }),
        ...LECZENIE.slice(1),
      ];
      const notatki = dziennik(leczenie);
      const dwie = poprawki(notatki, leczenie, 1, { weight: 120.4 }, { weight: 121.6 });
      const wizyta = D.zloz(notatki.concat(poprawki(notatki, leczenie, 1, { weight: 119 })), []).punkty;
      for (const s of [D.zloz(notatki.concat(dwie), []), D.zloz(notatki, wizyta)]) {
        expect(s.punkty.filter((p) => p.dziennik.konflikt || p.dziennik.brakuje).map((p) => p.dateISO)).toEqual(['2025-04-14']);
        const m = zKarty(P, s.punkty);
        expect(m.cykl).toMatchObject({ numer: 2, bezWlaczenia: true });
        expect(m.punktDecyzyjny.bezOsi).toBe('brak-punktu-wlaczenia');
        expect(m.ostrzezenia.join(' ')).toContain('bez punktu „Włączenie”');
        expect(m.ostrzezenia.join(' ')).not.toMatch(/dwie wersje|brakuje wersji/);
      }
    });

    // Dawny punkt bez daty (przeniesiony z wizyty); poprawkę z dopisaną datą zna na razie tylko zapis wizyty.
    it('wpis bez daty: „bez daty”, a nie „z bez daty”', () => {
      const dawne = [pkt('d-start', 'start', '', 112, SAXENDA, 0), pkt('d-kont', 'continue', '', 104, SAXENDA, 5), pkt('d-kont2', 'continue', '', 101, SAXENDA, 8)];
      const n = zapis({ ok: true, wersje: D.planMigracji(D.zloz([], dawne), PID) });
      const s = D.zloz(n, dawne);
      const poprawka = (k, dateISO, weight) => zapis(D.planPoprawki(s, PID, s.wpisy[k].entryId, { ...s.wpisy[k].biezaca.dane, dateISO, weight }, teraz()));
      const zdanie = (...nn) => zKarty(P, D.zloz(n, D.zloz(n.concat(...nn), dawne).punkty).punkty).ostrzezenia.join(' ');
      expect(zdanie(poprawka(1, '2026-06-01', 103))).toContain('Na tym urządzeniu brakuje wersji wpisu bez daty — punktu');
      expect(zdanie(poprawka(1, '2026-06-01', 103), poprawka(2, '2026-09-01', 100))).toMatch(/brakuje wersji wpisów bez daty( i bez daty)? — punktu/);
      // „Usuń” i „Przywróć” na jednym urządzeniu (wpis dalej bez daty), poprawka na drugim — dwie wersje.
      const B = poprawka(1, '2026-06-01', 103);
      const u = zapis(D.planUsuniecia(s, PID, s.wpisy[1].entryId, teraz()));
      const p = zapis(D.planPrzywrocenia(D.zloz(n.concat(u), dawne), PID, s.wpisy[1].entryId, teraz()));
      expect(zKarty(P, D.zloz(n.concat(B, u, p), dawne).punkty).ostrzezenia.join(' ')).toContain('Wpis bez daty ma dwie wersje');
    });

    it('kilka takich wpisów — jedno poprawne zdanie', () => {
      const notatki = dziennik(LECZENIE);
      const lista = (...ktore) => D.zloz(notatki.concat(ktore.flatMap((k) => poprawki(notatki, LECZENIE, k, { weight: 104 }))), []).punkty;
      const dwa = zKarty(P, D.zloz(notatki, lista(1, 2)).punkty).ostrzezenia;
      expect(dwa).toContain('Na tym urządzeniu brakuje wersji wpisów z 06.07.2026 i 05.10.2026 — punktu oceny wg ChPL nie postawiono; '
        + 'wykres pokazuje wersje, które na nim są. Brakujące zwykle docierają z synchronizacją. Jeżeli się nie pojawią, otwórz te wpisy '
        + 'w zakładce „Leczenie”, „Wpisy leczenia”, sprawdź je i zapisz.');
      expect(zKarty(P, D.zloz(notatki, lista(1, 2, 3)).punkty).ostrzezenia.join(' ')).toContain('wersji wpisów z 06.07.2026, 05.10.2026 i 02.11.2026 —');
      const dwie = [1, 2].flatMap((k) => poprawki(notatki, LECZENIE, k, { weight: 104 }, { weight: 105 }));
      expect(zKarty(P, D.zloz(notatki.concat(dwie), []).punkty).ostrzezenia.join(' ')).toContain('Wpisy z 06.07.2026 i 05.10.2026 mają dwie wersje');
    });
  });

  it('konflikt w zakończonym, wcześniejszym cyklu nie wstrzymuje oceny bieżącego', () => {
    const cykl1 = [
      pkt('s1', 'start', '2024-01-12', 120, SAXENDA, 0, '0,6 mg / dobę'),
      pkt('s2', 'continue', '2024-04-12', 115, SAXENDA, 3, '3,0 mg / dobę'),
      pkt('s3', 'end', '2024-10-15', 113, SAXENDA, 9, '3,0 mg / dobę'),
    ];
    const z = [...cykl1, ...MIGAWKA];
    const s0 = D.zloz([], z);
    const kontS = s0.wpisy.find((x) => x.punkt && x.punkt.id === 's2');
    const mig = D.planDzialania(s0, PID, { rodzaj: 'popraw', id: kontS.punkt.id, dane: { ...kontS.punkt, weightSource: 'gabinet' } });
    let notatki = zapisane(D, mig, '2026-11-10T19:00:00.000Z');
    const baza = D.zloz(notatki, z);
    const eid = baza.wpisy.find((x) => x.punkt && x.punkt.dateISO === '2024-04-12').entryId;
    const d = baza.wpisy.find((x) => x.entryId === eid).biezaca.dane;
    notatki = notatki
      .concat(zapisane(D, D.planPoprawki(baza, PID, eid, { ...d, weight: 114.5 }), '2026-11-11T08:00:00.000Z'))
      .concat(zapisane(D, D.planPoprawki(baza, PID, eid, { ...d, weight: 115.5 }), '2026-11-11T08:05:00.000Z'));
    const s = D.zloz(notatki, z);
    expect(s.konflikty).toHaveLength(1);
    const m = zKarty(P, s.punkty);
    expect(m.cykl).toMatchObject({ numer: 2 });
    expect(m.punktDecyzyjny.bezOsi == null).toBe(true);
    expect(m.ostrzezenia.join(' ')).not.toContain('dwie wersje');
  });
});

// ── Listy pacjentów: prawdziwy sejf, który się nie zmienia ──────────────────────────────────────────────

function magazyn() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null, get length() { return Object.keys(m).length; },
  };
}
function okno() {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  loadBrowserScript('vilda_cykle_leczenia.js', win);
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  return { win, vault, D: win.VildaDziennikOtylosci };
}

let teraz = Date.parse('2026-11-19T08:00:00.000Z');
const krok = (ms = 60e3) => { teraz += ms; vi.setSystemTime(teraz); };
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(teraz); });
afterEach(() => { vi.useRealTimers(); });

const DOROSLY = { name: 'Fikcyjny Adam', user: { sex: 'M', age: 47, height: 170, weight: 112 } };
const REGULY = [
  { type: 'obesity', drugKey: 'wegovy', scope: 'active' },
  { type: 'obesity', drugKey: 'wegovy', scope: 'ever' },
  { type: 'obesity', drugKey: '', scope: 'active' },
  { type: 'obesity', drugKey: 'saxenda', scope: 'active' },
  { type: 'obesity', drugKey: 'saxenda', scope: 'ever' },
  { type: 'medication', value: 'wegovy', scope: 'active' },
  { type: 'medication', value: 'saxenda', scope: 'ever' },
];

async function zbiory(vault, reguly = REGULY) {
  krok(10e3); // pamięć podręczna leczenia w sejfie żyje 5 s
  const out = [];
  for (const r of reguly) out.push(new Set((await vault.previewPatientListRule(r)).patientIds));
  return out;
}

/**
 * Pacjent-lustro: jego zapis wizyty to projekcja dziennika pacjenta `pid`. Zwraca reguły, w których
 * pacjent i jego lustro różnią się przynależnością (pusta lista = listy zgodne z dziennikiem).
 */
async function rozjazdy(U, pid, migawka, lustroId, reguly = REGULY) {
  const s = U.D.zloz(await U.vault.listPatientNotesForPatient(pid), migawka);
  krok();
  await U.vault.savePatient({ ...DOROSLY, name: 'Fikcyjne Lustro', obesityTherapyPoints: s.punkty }, { patientId: lustroId, dedup: false });
  const z = await zbiory(U.vault, reguly);
  return reguly.filter((r, i) => z[i].has(pid) !== z[i].has(lustroId)).map((r) => `${r.type}:${r.drugKey ?? r.value}:${r.scope}`);
}

async function zapisz(U, pid, plan) {
  expect(plan.ok, JSON.stringify(plan.bledy || [])).toBe(true);
  krok();
  await U.D.zapisz(pid, plan.wersje, { vault: U.vault });
}

describe('listy pacjentów zgodne z dziennikiem bez zmiany sejfu', () => {
  it('każde działanie, na które Karta pozwala, zostawia listy zgodne z dziennikiem', async () => {
    const U = okno();
    await U.vault.createUser('Fikcyjne#Listy!1', { label: 'Fikcyjny lekarz', iterations: 10000 });
    krok();
    const pid = (await U.vault.savePatient({ ...DOROSLY, obesityTherapyPoints: MIGAWKA }, { dedup: false })).patientId;
    krok();
    const lustro = (await U.vault.savePatient({ ...DOROSLY, name: 'Fikcyjne Lustro', obesityTherapyPoints: [] }, { dedup: false })).patientId;
    const stan = async () => U.D.zloz(await U.vault.listPatientNotesForPatient(pid), MIGAWKA);
    const wolno = (s, wpis) => U.D.zmianaPrzebiegu(s, wpis) === null;

    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);
    const z0 = await zbiory(U.vault);
    expect([z0[0].has(pid), z0[1].has(pid), z0[3].has(pid)], 'Wegovy trwa; Saxenda nie').toEqual([true, true, false]);

    // 1. „+ Kontynuacja” z masą od pacjenta (lek z ostatniego wpisu).
    const nowy = U.D.planNowego(await stan(), pid, kontynuacja());
    await zapisz(U, pid, nowy);
    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);

    // 2. „Popraw” tego wpisu.
    let s = await stan();
    expect(wolno(s, s.wpisy.find((x) => x.entryId === nowy.entryId))).toBe(true);
    await zapisz(U, pid, U.D.planDzialania(s, pid, { rodzaj: 'popraw', id: nowy.entryId, dane: kontynuacja({ weight: 98.8 }) }));
    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);

    // 3. „Usuń” dawnej Kontynuacji z wizyty (przeniesienie + usunięcie) i 4. „Cofnij”.
    s = await stan();
    const kwi = s.wpisy.find((x) => x.punkt && x.punkt.dateISO === '2026-04-14');
    expect(wolno(s, kwi)).toBe(true);
    await zapisz(U, pid, U.D.planDzialania(s, pid, { rodzaj: 'usun', id: kwi.punkt.id }));
    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);
    s = await stan();
    const usuniety = s.wpisy.find((x) => x.stan === 'usuniety');
    expect(wolno(s, usuniety)).toBe(true);
    await zapisz(U, pid, U.D.planPrzywrocenia(s, pid, usuniety.entryId));
    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);

    // 5. Usunięcie OSTATNIEGO wpisu (wpisu z Karty) — ostatnim punktem znów jest Kontynuacja tego samego leku.
    s = await stan();
    await zapisz(U, pid, U.D.planUsuniecia(s, pid, nowy.entryId));
    expect(await rozjazdy(U, pid, MIGAWKA, lustro)).toEqual([]);
  });

  it('P-OTYLOSC-LEK: starsze punkty bez substancji — Popraw, Usuń i Cofnij nowszej Kontynuacji zostawiają listy zgodne', async () => {
    const U = okno();
    await U.vault.createUser('Fikcyjne#Listy!3', { label: 'Fikcyjny lekarz', iterations: 10000 });
    const BEZ = { drug: WEGOVY.drug, substance: '' };
    const mieszana = [
      pkt('w-start', 'start', '2026-01-12', 112, BEZ, 0, '0,25 mg / tydz.'),
      pkt('w-kwi', 'continue', '2026-04-14', 104, BEZ, 3),
      pkt('w-lip', 'continue', '2026-07-14', 100, WEGOVY, 6),
    ];
    krok();
    const pid = (await U.vault.savePatient({ ...DOROSLY, obesityTherapyPoints: mieszana }, { dedup: false })).patientId;
    krok();
    const lustro = (await U.vault.savePatient({ ...DOROSLY, name: 'Fikcyjne Lustro', obesityTherapyPoints: [] }, { dedup: false })).patientId;
    const stan = async () => U.D.zloz(await U.vault.listPatientNotesForPatient(pid), mieszana);
    expect(await rozjazdy(U, pid, mieszana, lustro)).toEqual([]);

    let s = await stan();
    const lip = s.wpisy.find((x) => x.punkt && x.punkt.id === 'w-lip');
    expect(U.D.zmianaPrzebiegu(s, lip), 'dotąd: „zmiana-leku” (tekst substancji)').toBeNull();
    await zapisz(U, pid, U.D.planDzialania(s, pid, { rodzaj: 'popraw', id: 'w-lip', dane: { ...lip.punkt, weight: 99.6 } }));
    expect(await rozjazdy(U, pid, mieszana, lustro)).toEqual([]);

    s = await stan();
    const poprawiony = s.wpisy.find((x) => x.entryId && x.biezaca && x.biezaca.dane.dateISO === '2026-07-14');
    await zapisz(U, pid, U.D.planUsuniecia(s, pid, poprawiony.entryId));
    expect(await rozjazdy(U, pid, mieszana, lustro)).toEqual([]);
    // Znane ograniczenie (do wiadomości właściciela): lista wpisana tekstem szuka słowa w nazwie leku albo w substancji.
    // Słowo tylko z etykiety substancji („agonista”, „GLP‑1”) zgodzi się z dziennikiem dopiero po „Zapisz dane” — tak
    // jak dziś przy każdym punkcie zapisanym bez substancji. Nazwa substancji jest też w nazwie leku, więc „semaglutyd” — zgodne.
    expect(await rozjazdy(U, pid, mieszana, lustro, [
      { type: 'medication', value: 'agonista', scope: 'active' },
      { type: 'medication', value: 'semaglutyd', scope: 'active' },
      { type: 'medication', value: 'semaglutyd', scope: 'ever' },
    ])).toEqual(['medication:agonista:active']);

    s = await stan();
    await zapisz(U, pid, U.D.planPrzywrocenia(s, pid, s.wpisy.find((x) => x.stan === 'usuniety').entryId));
    expect(await rozjazdy(U, pid, mieszana, lustro)).toEqual([]);
  });

  it('kontrola ujemna: usunięcie Zakończenia albo Kontynuacji ze zmianą leku rozjechałoby listy — dlatego tylko w DocPro', async () => {
    const U = okno();
    await U.vault.createUser('Fikcyjne#Listy!2', { label: 'Fikcyjny lekarz', iterations: 10000 });
    // Zakończony cykl: na liście „trwa” pacjenta nie ma.
    const zakonczony = [...MIGAWKA, pkt('w-koniec', 'end', '2026-10-06', 96, WEGOVY, 9)];
    krok();
    const pidE = (await U.vault.savePatient({ ...DOROSLY, obesityTherapyPoints: zakonczony }, { dedup: false })).patientId;
    krok();
    const lustroE = (await U.vault.savePatient({ ...DOROSLY, name: 'Fikcyjne Lustro', obesityTherapyPoints: [] }, { dedup: false })).patientId;
    let s = U.D.zloz([], zakonczony);
    const koniec = s.wpisy.find((x) => x.punkt && x.punkt.type === 'end');
    expect(U.D.zmianaPrzebiegu(s, koniec)).toBe('zakonczenie');
    await zapisz(U, pidE, U.D.planDzialania(s, pidE, { rodzaj: 'usun', id: koniec.punkt.id }));
    expect(await rozjazdy(U, pidE, zakonczony, lustroE)).toEqual(expect.arrayContaining(['obesity:wegovy:active', 'obesity::active', 'medication:wegovy:active']));

    // Kontynuacja, która zmieniła lek z Saxendy na Wegovy.
    const zmiana = [pkt('s-start', 'start', '2026-01-12', 112, SAXENDA, 0, '0,6 mg / dobę'), pkt('w-kont', 'continue', '2026-04-14', 104, WEGOVY, 3)];
    krok();
    const pidL = (await U.vault.savePatient({ ...DOROSLY, obesityTherapyPoints: zmiana }, { dedup: false })).patientId;
    krok();
    const lustroL = (await U.vault.savePatient({ ...DOROSLY, name: 'Fikcyjne Lustro', obesityTherapyPoints: [] }, { dedup: false })).patientId;
    s = U.D.zloz([], zmiana);
    const kont = s.wpisy.find((x) => x.punkt && x.punkt.id === 'w-kont');
    expect(U.D.zmianaPrzebiegu(s, kont)).toBe('zmiana-leku');
    await zapisz(U, pidL, U.D.planDzialania(s, pidL, { rodzaj: 'usun', id: 'w-kont' }));
    expect(await rozjazdy(U, pidL, zmiana, lustroL)).toEqual(expect.arrayContaining(['obesity:wegovy:active', 'obesity:wegovy:ever']));
  });
});
