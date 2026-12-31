import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-SPOZYCIE-MIESIAC. Z kilku pomiarów z jednego miesiąca wieku do „Szacowanego spożycia energii”, ostrzeżeń i planu diety
// wchodzi jeden, najpóźniejszy, o ile kolejność jest znana. Wcześniej liczył się ostatni wiersz tabeli, czyli masa
// z poprzedniej wizyty: po 46 i 38 kg karta oceniała 46 kg, a następna wizyta dostawała −436 kcal/d.
//
// Oczekiwane kcal/d policzono ręcznie, bez kodu aplikacji (rachunek w docs/clinical/ALGORITHMS.md, P-SPOZYCIE-MIESIAC):
//   zapotrzebowanie dziewczynki 10–18 lat = (9,40 · masa + 249 · wzrost + 462) · PAL 1,6 · 1,01  (Henry 2005),
//   zapotrzebowanie kobiety 30–60 lat = (8,18 · masa + 502 · wzrost − 11,6) · PAL 1,6,
//   spożycie = średnia z zapotrzebowania przy obu pomiarach (× 0,85 przy ostrzeżeniu) + zmiana masy · 7700 / liczba dni,
//   miesiąc = 30,4375 dnia. Dane w całości fikcyjne.
//
// P-SPOZYCIE-OKRES (decyzja właściciela 2026-12-30) zmienił część wyników przyjętych w P-SPOZYCIE-MIESIAC: kcal/d liczy się
// z okresu co najmniej 3 miesięcy, a ostrzeżenia także z każdej pary „wcześniejszy pomiar i dziś”. Nr 4: 46 → 37,5 kg
// w 7 miesięcy zamiast 38 → 37,5 kg w miesiąc. Nr 5, 7, 10, 13, 19 i 20: tak samo okres od pomiaru sprzed 6–7 miesięcy.
// Nr 8: punkt z miesiąca po wizycie już się nie liczy. Nr 1–3, 6, 11, 12, 14, 16–18 bez zmian. Wybór pomiaru z miesiąca
// (oceniana masa) nie zmienił się w żadnym przykładzie.

afterAll(przywrocGlobalne);
const PRO = kartaSpozycia({ pro: true }), FREE = kartaSpozycia({ pro: false });
/** Ta sama karta z wyłączoną regułą: wynik „jak dotąd”. Budowana przy pierwszym użyciu. */
const bezReguly = {};
const dotad = (pro) => (bezReguly[pro] ||= kartaSpozycia({ pro, bezReguly: true }));

const dz = (m, w, x = {}) => ({ m, h: 158, w, ...x }); // dziewczynka, 158 cm; m = wiek w miesiącach (162 = 13;6)
const kob = (m, w, x = {}) => ({ m, h: 165, w, ...x }); // kobieta, 165 cm (510 = 42;6)
const D = [{ m: 132, h: 147, w: 36 }, dz(156, 46)];
const K = [kob(480, 60), kob(504, 64)];

const NALEZNA = 'Masa < 85% należnej dla wieku/wzrostu (EBW).';
const MEDIANA = 'Łagodne niedożywienie: 75–84% median BMI.';
const szybki = (tydz, mies) => `Szybki spadek masy: ${tydz}%/tydz. lub ${mies}%/mies.`;
const masy = (r) => r.zapis.map((x) => `${x.ageMonths}|${x.weight}`);

describe('Karta „Szacowane spożycie energii”: liczy się najpóźniejszy pomiar z miesiąca', () => {
  const czwarty = (tabela, dni) => ({ teraz: dz(163, 37.5), dzien: dni ? '2026-12-22' : null, historia: [...D, ...tabela.map((w) => dz(162, w))],
    wzrastanie: [...D, dz(162, 46, dni && { d: '2026-11-12' }), dz(162, 38, dni && { d: '2026-11-28' })] });
  it.each([
    ['nr 1: jedna wizyta 38 kg', { teraz: dz(162, 38), historia: D, wzrastanie: D }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
    ['nr 2: 46, potem 38 kg', { teraz: dz(162, 38), historia: [...D, dz(162, 46)], wzrastanie: [...D, dz(162, 46)] }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
    ['nr 3: 38, potem 46 kg', { teraz: dz(162, 46), historia: [...D, dz(162, 38)], wzrastanie: [...D, dz(162, 38)] }, 2081, 46, []],
    ['nr 4: 46 i 38 kg, miesiąc później 37,5 kg; dni znane, w tabeli 38 przed 46', czwarty([38, 46], true), 1407, 37.5, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['nr 4: to samo, w tabeli 46 przed 38', czwarty([46, 38], true), 1407, 37.5, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['nr 4: to samo bez dni, w tabeli 38 przed 46', czwarty([38, 46], false), 1407, 37.5, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['nr 4: to samo bez dni, w tabeli 46 przed 38', czwarty([46, 38], false), 1407, 37.5, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['nr 5: potem tego samego dnia druga wizyta, 40 kg', { teraz: dz(163, 40), dzien: '2026-12-22', historia: [...D, dz(162, 38), dz(162, 46), dz(163, 37.5)],
      wzrastanie: [...D, dz(162, 46, { d: '2026-11-12' }), dz(162, 38, { d: '2026-11-28' }), dz(163, 37.5, { d: '2026-12-22' })] }, 1513, 40, [NALEZNA, MEDIANA]],
    ['nr 6: 38 i 46 kg, miesiąc później 46 kg', { teraz: dz(163, 46), historia: [...D, dz(162, 46), dz(162, 38)], wzrastanie: [...D, dz(162, 38), dz(162, 46)] }, 2081, 46, []],
    ['nr 8: 46, potem 38 kg i punkt GH z następnego miesiąca', { teraz: dz(162, 38), dzien: '2026-11-20', historia: [...D, dz(162, 46), dz(163, 37.5)],
      wzrastanie: [...D, dz(162, 46, { d: '2026-11-03' }), dz(163, 37.5, { d: '2026-12-22', gh: 'gh-1' })] }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
    ['nr 10: co tydzień 44, 43, 42, 41 kg, potem 40,5 i 40 kg', { teraz: dz(163, 40), dzien: '2026-12-22', historia: [...D, dz(162, 41), dz(162, 42), dz(162, 43), dz(162, 44), dz(163, 40.5)],
      wzrastanie: [...D, dz(162, 44, { d: '2026-11-11' }), dz(162, 43, { d: '2026-11-18' }), dz(162, 42, { d: '2026-11-25' }), dz(162, 41, { d: '2026-12-02' }), dz(163, 40.5, { d: '2026-12-14' })] },
    1513, 40, [NALEZNA, MEDIANA, szybki('0,6', '2,4')]],
    ['trzy pomiary w miesiącu: 46, 42, 38 kg', { teraz: dz(162, 38), historia: [...D, dz(162, 42), dz(162, 46)], wzrastanie: [...D, dz(162, 46), dz(162, 42)] }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
    ['trzecia wizyta w miesiącu, masa jeszcze niewpisana', { teraz: dz(162, null), historia: [...D, dz(162, 38), dz(162, 46)], wzrastanie: [...D, dz(162, 46), dz(162, 38)] }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
    ['dwie wizyty tego samego dnia: 46, potem 38 kg', { teraz: dz(162, 38), dzien: '2026-11-20', historia: [...D, dz(162, 46)], wzrastanie: [...D, dz(162, 46, { d: '2026-11-20' })] }, 1380, 38, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]],
  ])('%s', (_nazwa, przypadek, kcal, oceniana, powody) => {
    const r = PRO.policz(przypadek);
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody }).toEqual({ kcal, oceniana, powody });
    expect(r.korekta).toBe(powody.length ? 0.85 : 1);
    // Karta z ostrzeżeniem rozwija się sama. Przy pustej masie w formularzu nie rozwija się nigdy (tak było i przed zmianą).
    if (powody.length) expect(r.rozwinieta).toBe(przypadek.teraz.w != null);
    expect(r.kopia).toEqual({ oceniana: r.oceniana, korekta: r.korekta }); // kopia modelu wejścia w app.js liczy tak samo
  });

  it('nr 9: pomiar wstecz. W wizycie 38 kg z 3 XII, w historii 46 kg z 20 XII: karta ocenia 46 kg, plan diety masę z formularza', () => {
    const r = PRO.policz({ teraz: dz(162, 38), dzien: '2026-12-03', historia: [...D, dz(162, 46)], wzrastanie: [...D, dz(162, 46, { d: '2026-12-20' })] });
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody }).toEqual({ kcal: 2081, oceniana: 46, powody: [] });
    // Plan tworzy pary od masy z formularza: 46 kg pół roku temu i 38 kg (P-SPOZYCIE-OKRES, O4).
    expect(r.plan.powody).toEqual([NALEZNA, MEDIANA, szybki('0,7', '2,9')]);
  });

  it('dziecko, wszystkie pomiary z jednego miesiąca (46, potem 38 kg): zostaje też powód „% mediany BMI”', () => {
    const r = PRO.policz({ teraz: dz(162, 38), historia: [dz(162, 46)] });
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody, plan: r.plan.powody }).toEqual({ kcal: null, oceniana: 38, powody: [NALEZNA, MEDIANA], plan: [NALEZNA, MEDIANA] });
  });

  it('nr 17: niemowlę, dwa ważenia w jednym miesiącu życia (8,4 i 8,1 kg): oceniana jest ostatnia masa', () => {
    const r = PRO.policz({ plec: 'M', pal: 1.4, teraz: { m: 8, h: 70, w: 8.1 }, historia: [{ m: 6, h: 67, w: 7.8 }, { m: 8, h: 70, w: 8.4 }] });
    expect({ kcal: r.kcal, oceniana: r.oceniana }).toEqual({ kcal: 624, oceniana: 8.1 });
  });
});

describe('Dorośli', () => {
  const pro = (x) => PRO.policz(x);
  it('nr 11: 64, potem 52 kg: 1250 kcal/d i ostrzeżenie o szybkim spadku', () => {
    const r = pro({ teraz: kob(510, 52), historia: [...K, kob(510, 64)], wzrastanie: [kob(510, 64)] });
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody, korekta: r.korekta }).toEqual({ kcal: 1250, oceniana: 52, powody: [szybki('0,7', '3,1')], korekta: 0.85 });
  });

  it('nr 12: 52, potem 64 kg: 2144 kcal/d bez ostrzeżenia, a cel własny jest dostępny', () => {
    const r = pro({ teraz: kob(510, 64), historia: [...K, kob(510, 52)], wzrastanie: [kob(510, 52)], cel: 60 });
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody, korekta: r.korekta }).toEqual({ kcal: 2144, oceniana: 64, powody: [], korekta: 1 });
    expect(r.plan.cel).toMatchObject({ available: true });
    // odwrotna kolejność (spadek do 52 kg) nadal blokuje cel własny
    expect(pro({ teraz: kob(510, 52), historia: [...K, kob(510, 64)], cel: 50 }).plan.cel).toMatchObject({ available: false });
  });

  // Nowa wizyta dorosłego zna z historii „Wzrastania” tylko pomiar z poprzedniej wizyty (identyfikator m-visit-…).
  const trzynasty = (tabela, ...wzrastanie) => ({ teraz: kob(511, 57.3), dzien: '2026-12-22', historia: [kob(480, 62), kob(504, 61), ...tabela.map((w) => kob(510, w))], wzrastanie });
  const ostatnia = (w, x) => kob(510, w, { uid: 'm-visit-2', ...x });
  it.each([
    ['ostatnia wizyta z dniem', trzynasty([57.5, 60], ostatnia(57.5, { d: '2026-11-28' }))],
    ['ostatnia wizyta bez dnia', trzynasty([57.5, 60], ostatnia(57.5))],
    ['trzy wizyty w miesiącu: 60, 58 i 57,5 kg', trzynasty([57.5, 58, 60], ostatnia(57.5, { d: '2026-11-28' }))],
    ['wszystkie pomiary w historii, z dniami', trzynasty([57.5, 60], kob(504, 61, { d: '2026-05-20' }), kob(510, 60, { d: '2026-11-12' }), kob(510, 57.5, { d: '2026-11-28' }))],
  ])('nr 13: 60, potem 57,5 kg w jednym miesiącu, następna wizyta 57,3 kg: 1947 kcal/d bez ostrzeżenia (%s)', (_nazwa, x) => {
    const r = pro(x);
    expect({ kcal: r.kcal, powody: r.powody, plan: r.plan.powody }).toEqual({ kcal: 1947, powody: [], plan: [] });
  });

  it('nr 13 bez historii wzrastania albo z pomiarem spoza zapisanej wizyty: kolejność nieznana, wynik jak dotąd', () => {
    for (const x of [trzynasty([57.5, 60]), trzynasty([57.5, 60], kob(510, 57.5, { uid: 'm-reczny' })), trzynasty([57.5, 60], kob(510, 57.5))]) {
      expect(pro(x).kcal).toBe(1635); // okres 504 → 511; 60 → 57,3 kg w miesiąc nadal ostrzega
      expect(pro(x)).toEqual(dotad(true).policz(x));
    }
    // Konto Free ma u dorosłego historię „Wzrastania”, ale nie ustala z niej kolejności pomiarów.
    const x = trzynasty([57.5, 60], ostatnia(57.5));
    expect(FREE.policz(x).kcal).toBe(1635);
  });

  // P-FREE-DOROSLY-HISTORIA: przy pustym wieku (0 mies.) i po pierwszej cyfrze („4” z „41”) o dorosłym świadczy sama historia.
  it('Free: wiek pusty albo niedopisany nie zmienia wyniku przez historię „Wzrastania”', () => {
    for (const [masy40, kcal] of [[[57.5, 63], 1757], [[63, 57.5], 2024]]) for (const m of [0, 48, 492]) {
      const historia = [kob(474, 66), ...masy40.map((w) => kob(480, w))];
      const x = { teraz: kob(m, m === 492 ? 63 : null), historia };
      const wzrastanie = [kob(474, 66, { uid: 'm-visit-1' }), kob(480, masy40[1] === 63 ? 57.5 : 63, { uid: 'm-visit-2' })];
      const bez = FREE.policz(x);
      expect(FREE.policz({ ...x, wzrastanie }), `${masy40} ${m}`).toEqual(bez);
      if (!m) expect(bez.kcal).toBe(kcal);
    }
  });

  it('historia zna z wcześniejszego miesiąca jedną wizytę, ale nie jest to ostatnia wizyta: kolejność nieznana, wynik jak dotąd', () => {
    // 42;6 60 i 57,5 kg, 42;7 57,3 kg, teraz druga wizyta 57,1 kg. W historii brakuje 57,5 kg, więc 60 kg nie jest dowodem.
    // (2059,3 + 2054,0) / 2 − 0,4 · 7700 / 30,4 = 1955. Od 60 kg wyszłoby 1028 i trzy fałszywe powody.
    // P-SPOZYCIE-OKRES: okres liczy się od 61 kg (7 miesięcy), a przy nieznanej kolejności ostrzeżenie sprawdza się dla obu mas,
    // więc także od 60 kg. Sam wynik nie zależy już od kolejności wierszy w tabeli.
    const x = { teraz: kob(511, 57.1), dzien: '2026-12-22', historia: [kob(480, 62), kob(504, 61), kob(510, 60), kob(510, 57.5), kob(511, 57.3)],
      wzrastanie: [kob(510, 60, { uid: 'm-visit-1', d: '2026-11-12' }), kob(511, 57.3, { uid: 'm-visit-3', d: '2026-12-10' })] };
    const r = pro(x);
    expect({ kcal: r.kcal, powody: r.powody, oceniana: r.oceniana }).toEqual({ kcal: 1627, powody: ['Gwałtowny spadek masy: 1,1%/tydz. lub 4,8%/mies.'], oceniana: 57.1 });
    // Tabela jak w zapisie poprzedniej wizyty (57,5 przed 60 kg) daje to samo, z regułą i bez niej.
    const [a, b, c60, c57, d] = x.historia, zapisana = { ...x, historia: [a, b, c57, c60, d] };
    for (const wynik of [pro(zapisana), dotad(true).policz(zapisana)]) expect({ kcal: wynik.kcal, powody: wynik.powody.length }).toEqual({ kcal: 1627, powody: 1 });
  });

  it('nr 20: pierwsza wizyta po 18. urodzinach (17;6: 60, 17;11: 60, potem 52 kg, 18;0: 51,5 kg): 1500 kcal/d i ostrzeżenie', () => {
    // Pomiary z dzieciństwa są jeszcze w historii „Wzrastania”. (9,40 · 52 + 249 · 1,65 + 462) · 1,6 · 1,01 = 2200,4,
    // (10,4 · 51,5 + 615 · 1,65 − 282) · 1,6 · 1,01 = 2049,7.
    // P-SPOZYCIE-OKRES: okres od 60 kg sprzed pół roku i para 60 → 51,5 kg (2,4% na miesiąc), dotąd 1999 kcal/d bez ostrzeżenia.
    const x = { teraz: kob(216, 51.5), dzien: '2026-12-22', historia: [kob(210, 60), kob(215, 52), kob(215, 60)], wzrastanie: [kob(210, 60), kob(215, 60), kob(215, 52)] };
    const r = pro(x), przed = dotad(true).policz(x);
    expect({ kcal: r.kcal, powody: r.powody, plan: r.plan.powody }).toEqual({ kcal: 1500, powody: [szybki('0,5', '2,4')], plan: [szybki('0,5', '2,4')] });
    expect({ kcal: przed.kcal, powody: przed.powody.length }).toEqual({ kcal: 1500, powody: 1 });
  });

  it('świadome ograniczenie: nowszy pomiar dopisany do tabeli po ostatniej wizycie liczy się dopiero, gdy jest też we „Wzrastaniu”', () => {
    // Wizyta 60 kg, potem przy jej poprawianiu dopisane 57,5 kg. Następna wizyta zna z historii tylko 60 kg, więc ostrzeżenie porównuje
    // z 60 kg (od 57,5 kg by go nie było). Okres sięga 42;0, więc bez korekty byłoby 1947 zamiast 1635 kcal/d. Tak samo liczy podgląd w narzędziu przed „Zastosuj dane”.
    const wizyta = ostatnia(60, { d: '2026-11-12' }), r = pro(trzynasty([60, 57.5], wizyta));
    expect({ kcal: r.kcal, powody: r.powody.length }).toEqual({ kcal: 1635, powody: 1 });
    // „Zastosuj dane” dopisuje pomiar także do „Wzrastania”.
    const po = pro(trzynasty([60, 57.5], wizyta, kob(510, 57.5, { uid: 'm-r1' })));
    expect({ kcal: po.kcal, powody: po.powody }).toEqual({ kcal: 1947, powody: [] });
  });

  it('nr 14: wszystkie pomiary z jednego miesiąca (60, potem 60,5 kg): bez fałszywego „Gwałtownego spadku masy”', () => {
    for (const karta of [PRO, FREE]) {
      const r = karta.policz({ teraz: kob(504, 60.5), historia: [kob(504, 60)] });
      expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody, plan: r.plan.powody }).toEqual({ kcal: null, oceniana: 60.5, powody: [], plan: [] });
    }
  });

  it('karta bez ostrzeżenia nie rozwija się sama: podstawowa przemiana też liczy się z najpóźniejszej masy', () => {
    // 170 kg pół roku temu, dziś 170, potem 150 kg, PAL 1,4: 1,4 · (2207,3 + 2043,7) / 2 − 20 · 7700 / 182,6 = 2132 kcal/d.
    // To więcej niż przemiana przy 150 kg (2044), ale mniej niż przy 170 kg (2207), więc od starszej masy byłby to alarm.
    const r = pro({ pal: 1.4, teraz: kob(510, 150), historia: [kob(504, 170), kob(510, 170)] });
    expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody, rozwinieta: r.rozwinieta }).toEqual({ kcal: 2132, oceniana: 150, powody: [], rozwinieta: false });
  });
});

describe('Plan diety i reguła 12 miesięcy biorą ten sam pomiar', () => {
  it('nr 2, 3 i 8: powody ostrzeżenia w planie są takie same jak w karcie', () => {
    for (const [x, ile] of [
      [{ teraz: dz(162, 38), historia: [...D, dz(162, 46)] }, 3],
      [{ teraz: dz(162, 46), historia: [...D, dz(162, 38)] }, 0],
      [{ teraz: dz(162, 38), dzien: '2026-11-20', historia: [...D, dz(162, 46), dz(163, 37.5)], wzrastanie: [...D, dz(162, 46, { d: '2026-11-03' }), dz(163, 37.5, { d: '2026-12-22', gh: 'gh-1' })] }, 3], // punkt z następnego miesiąca się nie liczy: jak nr 2
    ]) {
      const r = PRO.policz(x);
      expect(r.plan.powody).toHaveLength(ile);
      expect(r.plan.powody).toEqual(r.powody);
    }
  });

  it('nr 15: dziewczynka 8 lat z nadmiarem masy, 62,5 kg miesiąc temu, dziś 62, potem 59 kg: tempo 3,5 kg/mies. i alarm', () => {
    const w = (m, masa) => ({ m, h: 130, w: masa });
    const r = PRO.policz({ pal: 1.4, teraz: w(96, 59), historia: [w(95, 62.5), w(96, 62)] });
    expect(r.plan.tempo).toBe(3.5);
    expect(r.plan.alarm).toEqual({ kgMies: 3.5, limitKgMies: 2, dni: 30 });
    expect(r.powody.length).toBeGreaterThan(0);
    expect(r.plan.powody).toEqual(r.powody);
  });

  it('nr 16: 80 kg rok temu, dziś 79, potem 71,5 kg: ostrzeżenie o spadku ponad 8 kg w karcie i w planie, karta rozwinięta', () => {
    const r = PRO.policz({ teraz: kob(516, 71.5), historia: [kob(504, 80), kob(516, 79)] });
    expect({ karta: r.rok, plan: r.plan.rok, rozwinieta: r.rozwinieta }).toEqual({ karta: true, plan: true, rozwinieta: true });
    // odwrotnie: najpierw 71,5, potem 79 kg to spadek o 1 kg
    const odwrotnie = PRO.policz({ teraz: kob(516, 79), historia: [kob(504, 80), kob(516, 71.5)] });
    expect({ karta: odwrotnie.rok, plan: odwrotnie.plan.rok }).toEqual({ karta: false, plan: false });
  });
});

describe('Kolejność we wcześniejszym miesiącu', () => {
  const potem = (w, wzrastanie, tabela = [38, 46]) => ({ teraz: dz(163, w), dzien: '2026-12-22', historia: [...D, ...tabela.map((x) => dz(162, x))], wzrastanie: [...D, ...wzrastanie] });
  it.each([
    ['nr 7: wizyta 46 kg z dniem, dopisane później 44 kg bez dnia', potem(43.5, [dz(162, 46, { d: '2026-11-03' }), dz(162, 44)], [46, 44]), 1972, []],
    ['nr 7: to samo z identyfikatorami wizyty i wpisu ręcznego', potem(43.5, [dz(162, 46, { d: '2026-11-03', uid: 'm-visit-1' }), dz(162, 44, { uid: 'm-r1' })], [46, 44]), 1972, []],
    ['46 kg bez dnia, potem 38 kg z dniem', potem(37.5, [dz(162, 46), dz(162, 38, { d: '2026-11-20' })]), 1407, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['38 kg z dniem, potem 46 kg bez dnia', potem(46, [dz(162, 38, { d: '2026-11-03' }), dz(162, 46)]), 2081, []],
    ['dwa punkty GH z dniem', potem(37.5, [dz(162, 38, { d: '2026-11-20', gh: 'gh-2' }), dz(162, 46, { d: '2026-11-03', gh: 'gh-1' })]), 1407, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['odpis starszej wizyty bez dnia, dopisany na końcu', potem(37.5, [dz(162, 46, { d: '2026-11-03' }), dz(162, 38, { d: '2026-11-20' }), dz(162, 46)]), 1407, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
    ['wizyta z samą masą 38 kg i ręczny wiersz 158 cm, 38 kg', potem(37.5, [dz(162, 46, { d: '2026-11-03' }), { m: 162, h: null, w: 38, d: '2026-11-20' }]), 1407, [NALEZNA, MEDIANA, szybki('0,6', '2,6')]],
  ])('%s', (_nazwa, przypadek, kcal, powody) => {
    const r = PRO.policz(przypadek);
    expect({ kcal: r.kcal, powody: r.powody }).toEqual({ kcal, powody });
  });

  it.each([
    ['nr 18: brak historii wzrastania', { teraz: { m: 162, h: 160, w: 45 }, historia: [{ m: 144, h: 152, w: 40 }, dz(156, 46), dz(156, 44)] }, 2105],
    ['punkt GH bez dnia, dopisany na końcu przez import', potem(37.5, [dz(162, 38, { d: '2026-11-20' }), dz(162, 46, { gh: 'gh-1' })]), 1407],
    ['dni i kolejność dopisania przeczą sobie (44 kg z 20 XI, 42 kg bez dnia, 40 kg z 3 XI)', potem(40, [dz(162, 44, { d: '2026-11-20' }), dz(162, 42), dz(162, 40, { d: '2026-11-03' })], [44, 40, 42]), 1513],
    ['w historii wzrastania jest tylko jedna z dwóch wizyt', potem(37.5, [dz(162, 38, { d: '2026-11-28', uid: 'm-visit-2' })]), 1407],
  ])('kolejność nieznana, wynik jak dotąd: %s', (_nazwa, przypadek, kcal) => {
    const r = PRO.policz(przypadek);
    expect(r.kcal).toBe(kcal);
    expect(r).toEqual(dotad(true).policz(przypadek));
  });
});

describe('Identyczne wiersze', () => {
  it('pomiary powtórzone w tabeli „Spożycia” nie zmieniają kcal/d, ostrzeżenia ani planu', () => {
    const wizyta = (m, h, w, nr, d) => ({ m, h, w, d, uid: `m-visit-${nr}` });
    const przypadki = [
      { teraz: dz(163, 37.5), dzien: '2026-12-22', historia: [...D, dz(162, 38), dz(162, 46)], wzrastanie: [...D, wizyta(162, 158, 46, 1, '2026-11-12'), wizyta(162, 158, 38, 2, '2026-11-28')] },
      { teraz: dz(163, 37.5), dzien: '2026-12-22', historia: [...D, dz(162, 38)], wzrastanie: [...D, wizyta(162, 158, 38, 2, '2026-11-28')] },
      { teraz: dz(162, 38), dzien: '2026-11-28', historia: [...D, dz(162, 38), dz(162, 46)], wzrastanie: [...D, wizyta(162, 158, 46, 1, '2026-11-12')] },
      { teraz: kob(511, 57.3), dzien: '2026-12-22', historia: [kob(480, 62), kob(504, 61), kob(510, 57.5), kob(510, 60)], wzrastanie: [wizyta(510, 165, 57.5, 2, '2026-11-28')] },
      { teraz: dz(163, 37.5), historia: [...D, dz(162, 38), dz(162, 46)], wzrastanie: [] },
    ];
    const wynik = (x) => { const { kcal, korekta, oceniana, powody, plan } = PRO.policz(x); return { kcal, korekta, oceniana, powody, plan }; };
    expect(przypadki.map((x) => wynik(x).kcal)).toEqual([1407, 1407, 1380, 1947, 1407]);
    for (const x of przypadki) {
      expect(wynik({ ...x, historia: x.historia.flatMap((w) => [w, { ...w }]) })).toEqual(wynik(x)); // każdy wiersz dwa razy
      expect(wynik({ ...x, historia: [...x.historia, ...x.historia] })).toEqual(wynik(x)); // cała tabela dopisana drugi raz
    }
  });
});

describe('Wpis ręczny dodany po wizycie bywa od niej nowszy albo starszy: rozstrzyga miejsce w tabeli', () => {
  // Nowa wizyta dopisuje do historii „Wzrastania” pomiar z poprzedniej, a wpisy ręczne trafiają na koniec. Kto przepisuje pomiary po kolei, dostaje
  // tabelę „Spożycia” 60, 57,5 kg i historię 57,5 (wizyta), 60, 57,5 kg. Sama kolejność dopisania wskazałaby starsze 60 kg: 1080 kcal/d i trzy
  // fałszywe powody.
  const wizyta = kob(510, 57.5, { d: '2026-11-28', uid: 'm-visit-2' }), wpis = (w) => kob(510, w, { uid: `m-r${w}` }), przed = [kob(480, 62), kob(504, 61)];
  const dorosla = (tabela, ...wzrastanie) => ({ teraz: kob(511, 57.3), dzien: '2026-12-22', historia: [...przed, ...tabela.map((w) => kob(510, w))], wzrastanie });
  it.each([
    ['nr 19: dorosła, historia przepisana po kolei', dorosla([60, 57.5], wizyta, kob(504, 61, { uid: 'm-r61' }), wpis(60), wpis(57.5)), [...przed, kob(510, 57.5)], 1947, 0],
    ['to samo, wizyta bez dnia', dorosla([60, 57.5], { ...wizyta, d: undefined }, kob(504, 61, { uid: 'm-r61' }), wpis(60), wpis(57.5)), [...przed, kob(510, 57.5)], 1947, 0],
    ['dorosła, dopisane tylko starsze 60 kg, w tabeli przed 57,5 kg', dorosla([60, 57.5], wizyta, wpis(60)), [...przed, kob(510, 57.5)], 1947, 0],
    ['dziewczynka, dopisane starsze 46 kg, w tabeli przed wizytą 38 kg', { teraz: dz(163, 37.5), dzien: '2026-12-22', historia: [...D, dz(162, 46), dz(162, 38)],
      wzrastanie: [...D, dz(162, 38, { d: '2026-11-28', uid: 'm-visit-2' }), dz(162, 46, { uid: 'm-r46' })] }, [...D, dz(162, 38)], 1407, 3],
  ])('%s', (_nazwa, przypadek, najpozniejsze, kcal, powody) => {
    const r = PRO.policz(przypadek), wzorzec = dotad(true).policz({ ...przypadek, historia: najpozniejsze });
    expect({ kcal: r.kcal, powody: r.powody.length }).toEqual({ kcal, powody });
    expect({ ...r, zapis: null, pomiary: null }).toEqual({ ...wzorzec, zapis: null, pomiary: null }); // także okresy, plan i przemiana jak dla samego ostatniego pomiaru
  });

  it('tabela bez bieżącej wizyty: ostatni okres kończy się na 57,5 kg, tak samo w podglądzie narzędzia przed zastosowaniem danych', () => {
    // 61 → 57,5 kg: (2105,1 + 2059,3) / 2 − 3,5 · 7700 / 182,6 = 1935 kcal/d. Podgląd zna z historii tylko poprzednią wizytę.
    for (const wzrastanie of [[wizyta, kob(504, 61, { uid: 'm-r61' }), wpis(60), wpis(57.5)], [wizyta]]) {
      const r = PRO.policz({ ...dorosla([60, 57.5], ...wzrastanie), bezBiezacego: true });
      expect({ kcal: r.kcal, oceniana: r.oceniana, powody: r.powody }).toEqual({ kcal: 1935, oceniana: 57.5, powody: [] });
    }
  });

  it('przepisane od najnowszego (57,5, potem 60 kg): wynik jak dotąd', () => {
    const x = dorosla([57.5, 60], wizyta, kob(504, 61, { uid: 'm-r61' }), wpis(57.5), wpis(60));
    expect({ po: PRO.policz(x).kcal, dotad: dotad(true).policz(x).kcal }).toEqual({ po: 1635, dotad: 1635 });
  });

  it('świadome ograniczenie: nowszy pomiar dopisany przy korekcie zapisanej wizyty jest uznawany za starszy od niej', () => {
    // Wizyta 46 kg, przy jej późniejszej korekcie dopisane 44 kg bez dnia. Dane są takie same jak przy starszym pomiarze dopisanym w trakcie wizyty,
    // więc ostrzeżenie porównuje z 46 kg: 1662 zamiast 1972 kcal/d. W tym drugim, częstszym układzie reguła wybiera poprawnie 38 kg.
    const korekta = PRO.policz({ teraz: dz(163, 43.5), dzien: '2026-12-22', historia: [...D, dz(162, 46), dz(162, 44)], wzrastanie: [...D, dz(162, 44, { uid: 'm-r44' }), dz(162, 46, { d: '2026-11-03', uid: 'm-visit-1' })] });
    expect({ kcal: korekta.kcal, powody: korekta.powody.length }).toEqual({ kcal: 1662, powody: 2 });
    const wTrakcie = PRO.policz({ teraz: dz(163, 37.5), dzien: '2026-12-22', historia: [...D, dz(162, 38), dz(162, 46)], wzrastanie: [...D, dz(162, 46, { uid: 'm-r46' }), dz(162, 38, { d: '2026-11-28', uid: 'm-visit-2' })] });
    expect({ kcal: wTrakcie.kcal, powody: wTrakcie.powody }).toEqual({ kcal: 1407, powody: [NALEZNA, MEDIANA, szybki('0,6', '2,6')] });
  });
});

describe('Konto Free: historia trzyma z miesiąca ostatnią zapisaną wizytę', () => {
  const wizyty = [{ m: 132, h: 147, w: 36, uid: 'm-archive-1' }, dz(156, 46, { uid: 'm-archive-2' })];
  const free = (w, tabela, ...ostatnia) => ({ teraz: dz(163, w), historia: [...D, ...tabela.map((x) => dz(162, x))], wzrastanie: [...wizyty, ...ostatnia] });
  it('druga wizyta w miesiącu: 46, potem 38 kg', () => {
    const r = FREE.policz({ teraz: dz(162, 38), historia: [...D, dz(162, 46)], wzrastanie: [...wizyty, dz(162, 46, { uid: 'm-archive-3' })] });
    expect({ kcal: r.kcal, powody: r.powody }).toEqual({ kcal: 1380, powody: [NALEZNA, MEDIANA, szybki('0,7', '2,9')] });
  });

  it.each([[[38, 46]], [[46, 38]]])('następny miesiąc po wizytach 46 i 38 kg (w tabeli %j): 1407 kcal/d', (tabela) => {
    const r = FREE.policz(free(37.5, tabela, dz(162, 38, { uid: 'm-archive-3' })));
    expect({ kcal: r.kcal, powody: r.powody }).toEqual({ kcal: 1407, powody: [NALEZNA, MEDIANA, szybki('0,6', '2,6')] });
  });

  it('starszy zapis bez identyfikatora i tabele wpisane ręcznie: wynik jak dotąd', () => {
    for (const [x, kcal] of [[free(37.5, [38, 46], dz(162, 38)), 1407], [free(43.5, [46, 44], dz(162, 46)), 1662]]) {
      expect(FREE.policz(x).kcal).toBe(kcal);
      expect(FREE.policz(x)).toEqual(dotad(false).policz(x));
    }
  });

  it('świadome ograniczenie: nowszy pomiar dopisany ręcznie po wizycie nie wchodzi do obliczeń', () => {
    // Wizyta 46 kg, potem w „Spożyciu” dopisane 44 kg. Historia Free zna tylko wizytę, więc ostrzeżenie porównuje z 46 kg
    // (1662 kcal/d z korektą), choć od 44 kg nie byłoby go i wyszłoby 1972. Opis i pytanie do właściciela: ALGORITHMS.md, P-SPOZYCIE-MIESIAC.
    const r = FREE.policz(free(43.5, [46, 44], dz(162, 46, { uid: 'm-archive-3' })));
    expect({ kcal: r.kcal, powody: r.powody.length }).toEqual({ kcal: 1662, powody: 2 });
  });
});

describe('Tabela i zapis wizyty zostają bez zmian', () => {
  it('do zapisu trafiają wszystkie pomiary w dotychczasowej kolejności; zmienia się tylko liczba kcal/d', () => {
    const x = { teraz: dz(163, 37.5), dzien: '2026-12-22', historia: [...D, dz(162, 38, { d: '2026-11-28', uid: 'm-visit-2' }), dz(162, 46, { d: '2026-11-12', uid: 'm-visit-1' })],
      wzrastanie: [...D, dz(162, 46, { d: '2026-11-12', uid: 'm-visit-1' }), dz(162, 38, { d: '2026-11-28', uid: 'm-visit-2' })] };
    const r = PRO.policz(x), przed = dotad(true).policz(x);
    expect(masy(r)).toEqual(['132|36', '156|46', '162|38', '162|46', '163|37.5']);
    expect(r.zapis).toEqual(przed.zapis);
    expect(r.zapis[2]).toMatchObject({ uid: 'm-visit-2', dateISO: '2026-11-28' });
    expect([przed.kcal, r.kcal]).toEqual([1407, 1407]); // okres sięga 13;0, więc wybór pomiaru z 13;6 nie zmienia już kcal/d
  });

  it('pusty wpis w historii wzrastania (uszkodzony zapis) nie zatrzymuje obliczeń', () => {
    const x = { teraz: dz(163, 37.5), historia: [...D, dz(162, 38), dz(162, 46)] };
    for (const [karta, stan] of [[PRO, 'advancedGrowthData'], [FREE, 'basicGrowthData']]) {
      karta.policz(x); // ustawia bieżącą wizytę
      const wiersze = [{ ageMonths: 162, weight: 38 }, { ageMonths: 162, weight: 46 }, { ageMonths: 163, weight: 37.5 }];
      karta.win[stan] = { measurements: [null, undefined, { ageMonths: 162, weight: 46 }] };
      expect(karta.win.VildaEstimatedIntake.rowsForCalculation(wiersze)).toBe(wiersze);
    }
  });

  it('reguła nie zmienia przekazanych danych, a bez dwóch pomiarów w miesiącu oddaje tę samą tablicę', () => {
    const regula = PRO.win.VildaEstimatedIntake.rowsForCalculation;
    const pojedyncze = Object.freeze([{ ageMonths: 156, weight: 46 }, { ageMonths: 162, weight: 38 }].map(Object.freeze));
    expect(regula(pojedyncze)).toBe(pojedyncze);
    for (const x of [null, undefined, []]) expect(regula(x)).toBe(x);
    const bezWieku = Object.freeze([{ t: 1, weight: 46 }, { t: 2, weight: 38 }].map(Object.freeze)); // historia z samym czasem
    expect(regula(bezWieku)).toBe(bezWieku);
    PRO.policz({ teraz: dz(162, 38), historia: [...D, dz(162, 46)] });
    const dwa = Object.freeze([{ ageMonths: 156, weight: 46 }, { ageMonths: 162, weight: 38 }, { ageMonths: 162, weight: 46 }].map(Object.freeze));
    expect(regula(dwa)).toEqual([dwa[0], dwa[1]]);
    expect(regula(dwa)[1]).toBe(dwa[1]);
  });
});

/** Powtarzalny generator liczb 0–1 (mulberry32). */
const los = (z) => () => { z = z + 0x6D2B79F5 | 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const dzienWieku = (m, d) => new Date(Date.UTC(1956, 0, 1) + Math.round(m * 30.4375 + d) * 864e5).toISOString().slice(0, 10);

/**
 * Losowa historia i niezależny wzorzec. Pomiary powstają jako zdarzenia: wizyta, wpis ręczny albo punkt GH, każde z kolejnością
 * dopisania i dniem znanym albo nie. Z nich składa się tabela „Spożycia” i historia „Wzrastania”. Wzorzec nie patrzy na te listy:
 * rozstrzyga pary zdarzeń według tabeli z ALGORITHMS.md i oddaje historię z ręcznie wybranym pomiarem dla karty bez reguły.
 */
function losowaHistoria(rnd, { pro, dorosly, wielePomiarow }) {
  const calk = (n) => Math.floor(rnd() * n), T = dorosly ? 230 + calk(400) : 34 + calk(180), wzrost = (m) => Math.round(500 + 1180 * (1 - Math.exp(-Math.min(m, 216) / 95))) / 10;
  const bmi = 14 + rnd() * 15, zuzyte = new Set(), dniZWizyty = rnd() < 0.7, zUid = rnd() < 0.8;
  const masa = (m) => { let w; do { w = Math.round(bmi * (wzrost(m) / 100) ** 2 * (0.88 + rnd() * 0.24) * 10) / 10; } while (zuzyte.has(w)); zuzyte.add(w); return w; };
  // Dorosły w PRO: nowa wizyta zna z historii „Wzrastania” zwykle tylko pomiar z poprzedniej wizyty, często sprzed miesiąca lub dalej.
  const tylkoPoprzednia = pro && dorosly && rnd() < 0.6, wszystkie = [];
  for (const m of [T - 20 - calk(8), T - 6 - calk(8), T - 1 - calk(4), T]) {
    const ile = !wielePomiarow || (tylkoPoprzednia && m === T && rnd() < 0.6) ? 1 : 1 + calk(3), kolejneDni = rnd() < 0.8;
    for (let i = 0; i < ile; i += 1) {
      const biezacy = m === T && i === ile - 1, r = rnd(), rodzaj = biezacy ? 'wizyta' : pro && r < 0.2 ? 'gh' : i && r > 0.65 ? 'reczny' : 'wizyta';
      const znany = rodzaj === 'gh' ? rnd() < 0.75 : rodzaj === 'wizyta' && dniZWizyty && rnd() < 0.8;
      wszystkie.push({ m, h: wzrost(m), w: masa(m), rodzaj, biezacy, nr: wszystkie.length, d: znany ? dzienWieku(m, kolejneDni ? 1 + i * 9 : 1 + calk(28)) : null });
    }
  }
  const bylo = wszystkie.filter((x) => !x.biezacy), wizyty = bylo.filter((x) => x.rodzaj === 'wizyta');
  // Free: jedna, ostatnia wizyta z miesiąca, a od 18 lat historia nie ustala kolejności. PRO: wszystko w kolejności dopisywania, punkty GH na końcu; czasem brakuje
  // jednego pomiaru.
  let znane = pro ? [...bylo.filter((x) => x.rodzaj !== 'gh'), ...bylo.filter((x) => x.rodzaj === 'gh')] : dorosly ? [] : wizyty.filter((x) => !wizyty.some((y) => y.m === x.m && y.nr > x.nr));
  if (pro && rnd() < 0.12) znane = znane.filter((_x, i, a) => i !== Math.floor(a.length / 2));
  if (tylkoPoprzednia) znane = wizyty.slice(-1); else if (pro && dorosly && rnd() < 0.6) znane = znane.filter((x) => x === wizyty.at(-1) || rnd() < 0.55); // historia niepełna
  const uid = (x) => zUid && x.rodzaj !== 'gh' && { uid: x.rodzaj === 'wizyta' ? `m-${pro ? 'visit' : 'archive'}-${x.nr}` : `m-${x.nr}` };
  const wzrastanie = znane.map((x) => ({ m: x.m, h: x.h, w: x.w, ...(x.d && { d: x.d }), ...(x.rodzaj === 'gh' && { gh: `gh-${x.nr}` }), ...uid(x) }));
  if (pro) for (const x of znane) if (x.d && x.rodzaj !== 'gh' && rnd() < 0.15) wzrastanie.splice(calk(wzrastanie.length + 1), 0, { m: x.m, h: x.h, w: x.w }); // ręczny odpis bez dnia
  const najnowszyPierwszy = rnd() < 0.5, tabela = [...bylo].sort((a, b) => a.m - b.m || (najnowszyPierwszy ? b.nr - a.nr : a.nr - b.nr));

  const wpisPoWizycie = (a, b) => zUid && a.rodzaj === 'reczny' && b.rodzaj === 'wizyta' && a.nr > b.nr; // nowszy albo starszy: rozstrzyga tabela
  const pozniejszy = (a, b) => {
    if (a.d && b.d && a.d !== b.d) return a.d > b.d;
    if (a.biezacy || b.biezacy) return a.biezacy;
    if (a.rodzaj === 'gh' || b.rodzaj === 'gh') return false;
    return wpisPoWizycie(a, b) || wpisPoWizycie(b, a) ? tabela.indexOf(a) > tabela.indexOf(b) : a.nr > b.nr;
  };
  const usuniete = new Set(), ile = { rozstrzygniete: 0, nieznane: 0, zOstatniejWizyty: 0, zInnejWizyty: 0 }, poprzednia = wizyty.filter((x) => znane.includes(x)).at(-1);
  for (const m of new Set(wszystkie.map((x) => x.m))) {
    const grupa = wszystkie.filter((x) => x.m === m), wHistorii = grupa.filter((x) => x.biezacy || znane.includes(x));
    if (grupa.length < 2) continue;
    // Pomiar spoza historii „Wzrastania” nie ma znanego dnia ani miejsca. W miesiącu wizyty nie konkuruje z jej pomiarem, wcześniej wstrzymuje wybór.
    let ostatni = m === T || wHistorii.length === grupa.length ? wHistorii.find((x) => wHistorii.every((y) => x === y || pozniejszy(x, y))) : null;
    // Jedyny znany pomiar z wcześniejszego miesiąca wystarcza, gdy na pewno jest z ostatniej wizyty: we Free każda wizyta w historii jest ostatnia
    // w swoim miesiącu, a historia dorosłego w PRO bywa niepełna i pewna jest tylko poprzednia wizyta. Potrzebny jest identyfikator wizyty.
    const [jedyna] = wHistorii;
    if (!ostatni && (!pro || dorosly) && m !== T && zUid && wHistorii.length === 1 && jedyna.rodzaj === 'wizyta') {
      if (!pro || jedyna === poprzednia) { ostatni = jedyna; ile.zOstatniejWizyty += 1; } else ile.zInnejWizyty += 1;
    }
    if (ostatni) { ile.rozstrzygniete += 1; grupa.filter((x) => x !== ostatni).forEach((x) => usuniete.add(x)); } else ile.nieznane += 1;
  }
  const teraz = wszystkie.find((x) => x.biezacy), pokaz = ({ m, h, w }) => ({ m, h, w }), wspolne = { plec: rnd() < 0.5 ? 'F' : 'M', pal: rnd() < 0.5 ? 1.4 : 1.6, teraz: pokaz(teraz) };
  return { ile, bezBiezacego: usuniete.has(teraz), przypadek: { ...wspolne, dzien: teraz.d, historia: tabela.map(pokaz), wzrastanie },
    wzorzec: { ...wspolne, historia: tabela.filter((x) => !usuniete.has(x)).map(pokaz), bezBiezacego: usuniete.has(teraz) } };
}

describe.each([['PRO, dziecko', { pro: true, dorosly: false }], ['PRO, dorosły', { pro: true, dorosly: true }], ['Free, dziecko', { pro: false, dorosly: false }], ['Free, dorosły', { pro: false, dorosly: true }]])('Losowe, powtarzalne historie: %s', (_nazwa, konto) => {
  const nowa = konto.pro ? PRO : FREE;
  it('jeden pomiar w miesiącu: wszystkie wyniki takie jak bez reguły', () => {
    const rnd = los(1101); let zOstrzezeniem = 0;
    for (let i = 0; i < 100; i += 1) {
      const { przypadek } = losowaHistoria(rnd, { ...konto, wielePomiarow: false }), r = nowa.policz(przypadek);
      expect(r).toEqual(dotad(konto.pro).policz(przypadek));
      if (r.powody.length) zOstrzezeniem += 1;
    }
    expect(zOstrzezeniem).toBeGreaterThan(10);
  }, 60_000);

  it('kilka pomiarów w miesiącu: wynik jak dla ręcznie wybranego pomiaru, a przy nieznanej kolejności jak dotąd', () => {
    const rnd = los(2202), ile = { rozstrzygniete: 0, nieznane: 0, zOstatniejWizyty: 0, zInnejWizyty: 0, inneNizDotad: 0 };
    for (let i = 0; i < 200; i += 1) {
      const x = losowaHistoria(rnd, { ...konto, wielePomiarow: true }), r = nowa.policz(x.przypadek), wzorzec = dotad(konto.pro).policz(x.wzorzec), przed = dotad(konto.pro).policz(x.przypadek);
      const wynik = ({ zapis: _z, pomiary: _p, rozwinieta, kopia, ...reszta }) => (x.bezBiezacego ? reszta : { ...reszta, rozwinieta, kopia });
      expect(wynik(r), JSON.stringify(x)).toEqual(wynik(wzorzec));
      expect(r.zapis).toEqual(przed.zapis);
      for (const k in x.ile) ile[k] += x.ile[k];
      if (r.kcal !== przed.kcal || r.powody.join() !== przed.powody.join()) ile.inneNizDotad += 1;
    }
    // Zestaw musi zawierać te sytuacje; inaczej porównanie niczego by nie sprawdzało. Wybór ostatniej wizyty dotyczy dziecka we Free i dorosłego w PRO.
    expect(ile.rozstrzygniete).toBeGreaterThan(100);
    expect(ile.nieznane).toBeGreaterThan(20);
    if (konto.pro === konto.dorosly) expect(ile.zOstatniejWizyty).toBeGreaterThan(20); else expect(ile.zOstatniejWizyty).toBe(0);
    if (konto.pro && konto.dorosly) expect(ile.zInnejWizyty).toBeGreaterThan(10);
    expect(ile.inneNizDotad).toBeGreaterThan(50);
  }, 60_000);
});
