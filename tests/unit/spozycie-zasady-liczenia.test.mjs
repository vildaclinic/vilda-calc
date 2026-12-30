import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-SPOZYCIE-OKRES (decyzja właściciela 2026-12-30): kcal/d liczy się z okresu co najmniej 3 miesięcy (wyjątkowo 2),
// a ostrzeżenia sprawdza się dla całej listy i dla każdej pary „wcześniejszy pomiar i dziś”. Prawdziwe moduły karty,
// planu i ryzyka. Osoby w całości fikcyjne. Rejestr: docs/clinical/ALGORITHMS.md.
const { win, policz } = kartaSpozycia({ pro: true });
const free = kartaSpozycia({ pro: false });
afterAll(przywrocGlobalne);

const p = (m, h, w, x = {}) => ({ m, h, w, ...x });
const NALEZNA = 'Masa < 85% należnej dla wieku/wzrostu (EBW).', MEDIANA = 'Łagodne niedożywienie: 75–84% median BMI.';
const szybki = (tydzien, miesiac) => `Szybki spadek masy: ${tydzien}%/tydz. lub ${miesiac}%/mies.`;
const licz = (c, konto = policz) => konto({ wzrastanie: c.historia, pal: 1.6, plec: 'F', ...c });
const tekst = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const banerHtml = () => globalThis.document.getElementById('intakeResults').children.find((x) => x.id === 'an-risk-banner')?.innerHTML ?? '';
const historia = [p(132, 147, 36), p(156, 158, 46)];

describe('kcal/d: wybór okresu (tabela z rejestru)', () => {
  // [opis, dane, kcal/d, okres, liczba powodów w karcie, utrzymanie w planie]
  it.each([
    ['X1: ubytek dwa miesiące temu, potem stabilnie', { teraz: p(168, 162, 47.5), historia: [p(156, 160, 52), p(166, 162, 52)] }, 1733, '156-168', 2, 1802],
    ['X1c: kobieta 40 l., podobnie', { teraz: p(480, 165, 57), historia: [p(468, 165, 62), p(478, 165, 62)] }, 1667, '468-480', 1, 1745],
    ['X1d: dziewczyna 16;0, podobnie', { teraz: p(192, 165, 48), historia: [p(180, 164, 54), p(190, 165, 54.5)] }, 1729, '180-192', 2, 1819],
    ['X2: tylko okres 2 miesięcy', { teraz: p(540, 178, 104), historia: [p(538, 178, 110)], plec: 'M', pal: 1.4 }, 2105, '538-540', 0, 2816],
    ['X2b: tylko okres 2 miesięcy', { teraz: p(168, 162, 79), historia: [p(166, 162, 83)], pal: 1.4 }, 1789, '166-168', 1, 2255],
    ['X2d: tylko pomiar sprzed miesiąca', { teraz: p(540, 178, 107), historia: [p(539, 178, 110)], plec: 'M', pal: 1.4 }, null, null, 0, 2864],
    ['X2c: przed 1. urodzinami bez zmian', { teraz: p(9, 72, 8.9), historia: [p(7, 69, 8.3)], plec: 'M', pal: 1.4 }, 722, '7-9', 0, 674],
    ['X9: jedyny pomiar sprzed 30 miesięcy', { teraz: p(180, 162, 43), historia: [p(150, 155, 43)] }, null, null, 3, 1744],
    ['A2: bez zmian', { teraz: p(48, 102, 15.4), historia: [p(36, 95, 14)], pal: 1.4 }, 1146, '36-48', 0, 1143],
    ['F1: 74 lata, bez zmian', { teraz: p(888, 160, 65), historia: [p(876, 160, 80)], pal: 1.4 }, 1507, '876-888', 0, 1733],
  ])('%s', (_, dane, kcal, okres, powodow, utrzymanie) => {
    for (const konto of [policz, free.policz]) {
      const r = licz(dane, konto), ostatni = r.okresy.at(-1);
      expect({ kcal: r.kcal, okres: ostatni ? `${ostatni.od}-${ostatni.do}` : null, powodow: r.powody.length, plan: Math.round(r.plan.utrzymanie) })
        .toEqual({ kcal, okres, powodow, plan: utrzymanie });
      expect(r.zapis.map((x) => x.ageMonths)).toEqual([dane.teraz, ...dane.historia].map((x) => x.m).sort((a, b) => a - b));
    }
  });

  it('granice: 3 miesiące, 2 miesiące, 24 miesiące i pierwsze urodziny', () => {
    const okres = (m, ...odstepy) => { const o = licz({ teraz: p(m, 100, 15), historia: odstepy.map((x) => p(m - x, 99, 15)), plec: 'M' }).okresy.at(-1); return o ? o.do - o.od : null; };
    expect([okres(300, 3), okres(300, 2), okres(300, 1), okres(300, 24), okres(300, 25)]).toEqual([3, 2, null, 24, null]);
    expect([okres(300, 1, 2, 3), okres(300, 2, 24), okres(300, 2, 25), okres(300, 1, 4, 5)]).toEqual([3, 24, 2, 4]);
    expect([okres(11, 1), okres(12, 1), okres(12, 2)]).toEqual([1, null, 2]);
  });
});

// Przed 6. miesiącem życia nie ma normy energii, więc taki pomiar nie może być początkiem okresu.
describe('kcal/d: pomiar sprzed 6. miesiąca życia', () => {
  const chlopiec = (teraz, historia) => { const r = licz({ teraz, historia, plec: 'M', pal: 1.4 }); return { ...r, tekst: tekst(r.strona), opisy: tekst(r.pomiary) }; };
  const BRAK_NORMY = 'Przed 6. miesiącem życia nie ma normy energii, więc spożycia nie obliczono.';

  it.each([
    ['4, 11 i 13 mies.', p(13, 78, 9.5), [p(4, 64, 6.5), p(11, 75, 9.2)]],
    ['5, 12 i 14 mies.', p(14, 78, 9.5), [p(5, 66, 7), p(12, 76, 9.2)]],
    ['5, 10, 11 i 12 mies.', p(12, 76, 9.5), [p(5, 66, 7), p(10, 74, 9.1), p(11, 75, 9.3)]],
  ])('%s: liczy się okres 2 miesięcy, tak samo jak bez tego pomiaru', (_, teraz, dawne) => {
    const r = chlopiec(teraz, dawne), bez = chlopiec(teraz, dawne.slice(1));
    expect(r.kcal).toBeGreaterThan(0);
    expect([r.kcal, r.okresy]).toEqual([bez.kcal, bez.okresy]);
    expect(r.okresy.at(-1).od).toBe(teraz.m - 2);
    expect(r.tekst).toContain('Okres 2 miesięcy: wynik orientacyjny.');
    expect(r.opisy).toContain('Nie liczony do spożycia: przed 6. miesiącem życia nie ma normy energii');
    expect(r.zapis.map((x) => x.ageMonths)).toEqual([...dawne.map((x) => x.m), teraz.m]);
  });

  it('sprawdzenie, czy rozwinąć kartę, liczy ten sam okres co karta', () => {
    const okresy = [], modul = win.VildaEstimatedIntake, dawna = modul.rowsForIntakePeriods;
    modul.rowsForIntakePeriods = (...a) => { const w = dawna(...a); okresy.push(w.rows.map((x) => x.ageMonths)); return w; };
    try { chlopiec(p(13, 78, 9.8), [p(5, 66, 7.4), p(11, 75, 9.4)]); } finally { modul.rowsForIntakePeriods = dawna; }
    expect(okresy.length).toBeGreaterThan(0);
    for (const x of okresy) expect(x).toEqual([11, 13]);
  });

  it('gdy jest tylko taki pomiar, karta podaje powód braku wyniku', () => {
    for (const m of [9, 13]) {
      const r = chlopiec(p(m, 72, 9.5), [p(4, 64, 6.5)]);
      expect([r.kcal, r.okresy]).toEqual([null, []]);
      expect(r.tekst).toContain(BRAK_NORMY);
      expect(r.tekst).not.toContain('Nie ma pomiaru sprzed');
      expect(r.opisy).not.toContain('Początek okresu');
    }
  });

  it('każdy brak wyniku po 6. miesiącu życia ma wyjaśnienie', () => {
    for (let m = 7; m <= 30; m++) for (let a = 1; a <= 5; a++) for (let d = 1; d <= 3; d++) {
      if (m - d <= a) continue;
      const r = chlopiec(p(m, 70 + m * 0.5, 9 + m * 0.1), [p(a, 58 + a * 1.6, 4.5 + a * 0.6), p(m - d, 69 + m * 0.5, 8.8 + m * 0.1)]);
      expect(r.kcal != null || r.tekst.includes('więc spożycia nie obliczono.'), `${m} ${a} ${d}`).toBe(true);
    }
  });
});

describe('ostrzeżenia: każda para „wcześniejszy pomiar i dziś”', () => {
  it('nr 20 z P-SPOZYCIE-MIESIAC: 60 kg pół roku temu i 51,5 kg dziś', () => {
    const r = licz({ teraz: p(216, 165, 51.5), historia: [p(210, 165, 60), p(215, 165, 60), p(215, 165, 52)] });
    expect([r.kcal, r.powody, Math.round(r.plan.utrzymanie)]).toEqual([1500, [szybki('0,5', '2,4')], 1742]);
    expect(r.plan.powody).toEqual(r.powody);
    expect(tekst(banerHtml())).toContain('Porównano: 60,0 kg (17 l. 6 mies.) i 51,5 kg (18 l. 0 mies.).');
  });

  it('porównanie masy nie ma granicy 24 miesięcy', () => {
    // 43 kg sprzed 30 miesięcy i 43 kg dziś. Nowszy pomiar 40 kg pokazuje przyrost, więc sama ostatnia para nie ostrzega.
    const dzis = p(180, 162, 43), nowszy = p(170, 160, 40), brak = (x) => x.powody.filter((t) => t.startsWith('Brak spodziewanego'));
    const bez = licz({ teraz: dzis, historia: [nowszy] }), z = licz({ teraz: dzis, historia: [p(150, 155, 43), nowszy] });
    expect([brak(bez).length, brak(z).length, brak(z.plan).length]).toEqual([0, 1, 1]);
    expect(tekst(banerHtml()).replace(/\xa0/g, ' ')).toContain('43,0 kg (12 l. 6 mies.) i 43,0 kg (15 l. 0 mies.).');
    expect([z.kcal, z.okresy]).toEqual([bez.kcal, bez.okresy]);
  });

  it('przy równej wadze zostaje porównanie z całej listy, choć inna para daje większy procent', () => {
    const r = licz({ teraz: p(480, 165, 52), historia: [p(477, 165, 57), p(478, 165, 54.6)] });
    // 54,6 → 52 kg i 57 → 52 kg mają tę samą wagę (1 punkt); powód i „Porównano” podają pierwszą parę.
    expect(r.powody).toEqual([szybki('0,5', '2,4')]);
    expect(tekst(banerHtml()).replace(/\xa0/g, ' ')).toContain('Porównano: 54,6 kg (39 l. 10 mies.) i 52,0 kg (40 l. 0 mies.).');
  });

  it('nr 9: karta liczy pary od 46 kg (późniejszy dzień), a plan od 38 kg z formularza', () => {
    const r = licz({ teraz: p(162, 158, 38), historia: [...historia, p(162, 158, 46, { d: '2026-12-20' })], dzien: '2026-12-03' });
    expect([r.kcal, r.oceniana, r.powody]).toEqual([2081, 46, []]);
    expect(r.plan.powody).toEqual([NALEZNA, MEDIANA, szybki('0,7', '2,9')]);
    expect(tekst(r.pomiary)).toContain('Koniec okresu: najpóźniejszy pomiar z tego miesiąca');
  });

  it('ubytek 10% w miesiąc zostaje ostrzeżeniem, choć kcal/d liczy się z roku', () => {
    const r = licz({ teraz: p(180, 164, 47), historia: [p(168, 162, 48), p(179, 164, 52)] }), strona = tekst(r.strona);
    expect([r.kcal, r.okresy.at(-1).od, r.powody.at(-1)]).toEqual([1784, 168, 'Gwałtowny spadek masy: 2,2%/tydz. lub 9,6%/mies.']);
    expect(strona).toContain('W okresie 14 l. 0 mies. → 15 l. 0 mies.');
    expect(strona).toContain('Dziś: utrzymanie masy ciała: ok. 2120 kcal/d (PAL 1,6)');
    expect(strona).toContain('Przed korektą −15%. W planie diety przyjęto 1802 kcal/d.');
    expect(strona).toContain('To średnia z 12 miesięcy. Nie pokazuje spadku z ostatniego miesiąca.');
    expect(tekst(banerHtml())).toMatch(/Porównano: 52,0 kg \(14 l\. 11 mies\.\) i 47,0 kg \(15 l\. 0 mies\.\)\.$/);
  });

  it('powody z różnych par: każdy podaje swoją parę', () => {
    // 38,5 kg miesiąc temu daje „Gwałtowny spadek”, a 37 kg sprzed roku brak przyrostu.
    licz({ teraz: p(156, 158, 36), historia: [p(144, 150, 37), p(155, 158, 38.5)] });
    const pozycje = [...banerHtml().matchAll(/<li>(.*?)<\/li>/g)].map((x) => tekst(x[1]).replace(/\xa0/g, ' '));
    expect(pozycje.find((x) => x.startsWith('Brak spodziewanego'))).toContain('Porównano: 37,0 kg (12 l. 0 mies.) i 36,0 kg (13 l. 0 mies.).');
    expect(pozycje.find((x) => x.startsWith('Gwałtowny'))).toContain('Porównano: 38,5 kg (12 l. 11 mies.) i 36,0 kg (13 l. 0 mies.).');
    expect(banerHtml().match(/Porównano/g)).toHaveLength(pozycje.filter((x) => x.includes('Porównano')).length);
  });
});

describe('pomiary po otwartej wizycie', () => {
  it('nie wchodzą do kcal/d, ostrzeżeń, planu ani „ponad 8 kg w roku”, ale zostają w tabeli i zapisie', () => {
    const wizyta = { teraz: p(480, 175, 85), historia: [p(468, 175, 86)], plec: 'M' };
    const bez = licz(wizyta), z = licz({ ...wizyta, historia: [...wizyta.historia, p(482, 175, 80), p(484, 175, 74)] });
    expect([z.kcal, z.powody, z.rok, z.plan]).toEqual([bez.kcal, bez.powody, bez.rok, bez.plan]);
    expect(z.rozwinieta).toBe(false);
    expect(z.zapis.map((x) => x.weight)).toEqual([86, 85, 80, 74]);
    expect(tekst(z.pomiary)).toContain('Nie liczony: późniejszy niż ta wizyta');
  });

  it('nr 8 z P-SPOZYCIE-MIESIAC: punkt GH z miesiąca po wizycie nie zmienia wyniku nr 2', () => {
    const r = licz({ teraz: p(162, 158, 38), historia: [...historia, p(162, 158, 46), p(163, 158, 37.5, { gh: 'g' })] });
    expect([r.kcal, r.powody]).toEqual([1380, [NALEZNA, MEDIANA, szybki('0,7', '2,9')]]);
  });
});

describe('teksty wyniku', () => {
  it('okres 2 miesięcy, brak okresu i brak dzisiejszej masy', () => {
    expect(tekst(licz({ teraz: p(540, 178, 104), historia: [p(538, 178, 110)], plec: 'M', pal: 1.4 }).strona)).toContain('Okres 2 miesięcy: wynik orientacyjny.');
    const r = licz({ teraz: p(540, 178, 107), historia: [p(539, 178, 110)], plec: 'M', pal: 1.4 }), brak = tekst(r.strona);
    expect(brak).toContain('Nie ma pomiaru sprzed 2–24 miesięcy, więc spożycia nie obliczono.');
    expect(brak).toContain('Dziś: utrzymanie masy ciała: ok. 2864 kcal/d (PAL 1,4)');
    expect(tekst(r.pomiary)).toContain('Tylko sprawdzenie spadku masy: za krótki odstęp');
    const bezMasy = licz({ teraz: p(540, 178, ''), historia: [p(528, 178, 110), p(516, 178, 108)], plec: 'M', bezBiezacego: true });
    expect([bezMasy.kcal, tekst(bezMasy.strona)]).toEqual([null, 'Wpisz dzisiejszą masę i wzrost, aby zobaczyć wynik.']);
    expect(bezMasy.zapis).toHaveLength(2);
  });

  it('opis przy każdym pomiarze', () => {
    const strona = tekst(licz({ teraz: p(624, 168, 70), historia: [p(588, 168, 66), p(612, 168, 72.5), p(618, 168, 71), p(623, 168, 70.4)] }).pomiary);
    for (const opis of ['52 l. 0 mies. 168 cm 70,0 kg Dzisiejsza wizyta', '51 l. 11 mies. 168 cm 70,4 kg Tylko sprawdzenie spadku masy: za krótki odstęp',
      '51 l. 6 mies. 168 cm 71,0 kg Początek okresu', '51 l. 0 mies. 168 cm 72,5 kg Wcześniejszy okres',
      '49 l. 0 mies. 168 cm 66,0 kg Tylko sprawdzenie spadku masy: starszy niż 24 miesiące']) expect(strona).toContain(opis);
  });

  it('dwie masy z jednego dawnego miesiąca bez znanej kolejności: opis nie mówi o za krótkim odstępie', () => {
    const r = licz({ teraz: p(480, 165, 58), historia: [p(474, 165, 60), p(474, 165, 70)], wzrastanie: [] }), opisy = tekst(r.pomiary);
    expect(r.okresy.at(-1).od).toBe(474);
    expect(opisy).toContain('Początek okresu');
    expect(opisy).toContain('Tylko sprawdzenie spadku masy: do okresu liczy się inny pomiar z tego miesiąca');
    expect(opisy).not.toContain('za krótki odstęp');
  });

  it('bez dzisiejszej masy inny pomiar z tego miesiąca nie jest podpisany jako dzisiejsza wizyta', () => {
    const r = licz({ teraz: p(162, 158, ''), historia: [p(150, 156, 40), p(162, 158, 41)], bezBiezacego: true });
    expect(r.kcal).toBeGreaterThan(0);
    expect(tekst(r.pomiary)).toContain('41,0 kg Koniec okresu: najpóźniejszy pomiar z tego miesiąca');
    expect(tekst(r.pomiary)).not.toContain('Dzisiejsza wizyta');
  });

  it('bez korekty nie ma zdania o −15%', () => {
    for (const c of [{ teraz: p(888, 160, 65), historia: [p(885, 160, 80)], pal: 1.4 }, { teraz: p(480, 175, 85), historia: [p(468, 175, 86)], plec: 'M' }]) {
      expect(licz(c).strona).not.toContain('−15%');
    }
  });
});

// Losowe osoby (stałe ziarno). „Dziś” liczy ten sam moduł ryzyka z listą zawężoną do dawnych porównań: ostatnie ważenie
// i najbliższe wcześniejsze co najmniej 14 dni przed nim.
describe('losowe osoby', () => {
  let ziarno = 20261230;
  const r = () => { ziarno = (ziarno + 0x6D2B79F5) | 0; let t = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const u = (a, b) => a + (b - a) * r(), i = (a, b) => Math.floor(u(a, b + 1)), o1 = (x) => Math.round(x * 10) / 10;
  const rodzaj = (x) => x.split(':')[0].replace(/Gwałtowny|Szybki(?= spadek)/, 'Tempo');
  const osoba = () => {
    const dorosly = r() < 0.4, m = dorosly ? i(228, 900) : i(13, 215), h = dorosly ? u(155, 185) : 70 + Math.min(m, 190) * 0.5;
    const w0 = (dorosly ? u(17, 32) : u(13, 24) * (m > 120 ? 1.15 : 1)) * h * h / 1e4;
    const odstepy = [...new Set(Array.from({ length: i(1, 5) }, () => i(1, r() < 0.6 ? 12 : 40)))].filter((x) => m - x >= 12).sort((a, b) => b - a);
    return { plec: r() < 0.5 ? 'M' : 'F', pal: [1.2, 1.4, 1.6, 1.8][i(0, 3)], teraz: p(m, o1(h), o1(w0)), historia: odstepy.map((x) => p(m - x, o1(h - (dorosly ? 0 : x * 0.45)), o1(w0 * (1 + u(-0.12, 0.12))))) };
  };

  it('żaden powód z masy nie znika, a karta, plan i podgląd mówią to samo', () => {
    let zOstrzezeniem = 0, zPlanem = 0;
    for (let n = 0; n < 1500; n++) {
      const c = osoba(); if (!c.historia.length) continue;
      const { teraz: t } = c, wynik = licz(c), bmr = 1;
      const kto = { ageYears: t.m / 12, ageMonthsOpt: t.m % 12, sex: c.plec, heightCm: t.h, weightKg: t.w };
      const lista = [...c.historia.map((x) => ({ ageMonths: x.m, weight: x.w })), { ageMonths: t.m, weight: t.w }];
      const dawniej = win.detectAnRisk(kto, { history: lista.slice(-2), bmr });
      const teraz = win.detectAnRisk(kto, { history: lista, bmr });
      for (const x of dawniej.reasons) expect(teraz.reasons.map(rodzaj), JSON.stringify(c)).toContain(rodzaj(x));
      const ranga = { none: 0, info: 1, warn: 2, high: 3 };
      expect(ranga[teraz.level]).toBeGreaterThanOrEqual(ranga[dawniej.level]);
      expect(wynik.powody, JSON.stringify(c)).toEqual(wynik.plan.powody);
      if (wynik.powody.length) { zOstrzezeniem++; expect(wynik.rozwinieta).toBe(true); }
      const plan = tekst(wynik.strona).match(/W planie diety przyjęto (\d+) kcal/);
      if (plan) { zPlanem++; expect(Number(plan[1]), JSON.stringify(c)).toBe(Math.round(wynik.plan.utrzymanie)); }
    }
    expect(zOstrzezeniem).toBeGreaterThan(100);
    expect(zPlanem).toBeGreaterThan(100);
  });
});
