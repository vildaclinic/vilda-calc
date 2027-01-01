import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-RYZYKO-SZCZUPLE-DZIECKO (decyzje właściciela 2026-12-31 i 2027-01-01): gdy jedynym powodem ostrzeżenia u dziecka jest
// „Łagodne niedożywienie: 75–84% median BMI”, ostrzeżenie zostaje, a zapotrzebowanie nie jest obniżane o 15%. Korektę zostawia
// każdy inny powód, także dodatkowy, każdy spadek masy do dzisiejszej i ta sama masa co najmniej 12 miesięcy temu. Prawdziwe moduły ryzyka, planu i karty „Szacowane spożycie”. Dane fikcyjne.
const { win, policz } = kartaSpozycia({ pro: true });
afterAll(przywrocGlobalne);

const LAGODNE = 'Łagodne niedożywienie: 75–84% median BMI.';
const p = (m, h, w) => ({ m, h, w });
const mediana = (m, plec) => globalThis.getBmiP50ForAgeSex(m, plec);
const masa = (czesc, m, h, plec) => czesc * mediana(m, plec) * (h / 100) ** 2;
const tekst = (html) => html.replace(/<\/?[a-z][^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** Ta sama osoba w karcie, w planie i w podglądzie banera (z niego korzysta okno w Gabinecie). */
function ocen({ plec = 'M', teraz, historia = [], pal = 1.6 }) {
  const karta = policz({ plec, teraz, historia, wzrastanie: historia, pal });
  const podglad = win.energyBuildIntakeObservedState({ ageYears: teraz.m / 12, ageMonthsOpt: teraz.m % 12, sex: plec, weightKg: teraz.w, heightCm: teraz.h,
    palInput: pal, history: win.intakeHistory, intakeKcalPerDay: win.intakeEstimatedKcalPerDay, applyRiskAdjust: true, renderRisk: false });
  return { kcal: karta.kcal, plan: Math.round(karta.plan.utrzymanie), przed: Math.round(podglad.teeRawKcal), po: Math.round(podglad.teeBaselineKcal),
    powody: karta.plan.powody, powodyKarty: karta.powody, obnizone: podglad.riskAdjusted, strona: tekst(karta.strona), baner: tekst(podglad.riskHtml),
    banerKarty: karta.powody.length ? tekst(document.getElementById('an-risk-banner').innerHTML) : '' };
}
const X3 = { teraz: p(120, 140, 27), historia: [p(108, 134, 24.2), p(114, 137, 25.6)] };
const X3B = { plec: 'F', teraz: p(96, 128, 21.8), historia: [p(84, 122, 20), p(90, 125, 20.9)] };

describe('łagodne niedożywienie jako jedyny powód: ostrzeżenie bez −15%', () => {
  // [osoba, plan, kcal/d]; dotąd plan 1501 i 1325, kcal/d 1580 i 1349
  it.each([['chłopiec 10;0, 140 cm, 27 kg', X3, 1766, 1848], ['dziewczynka 8;0, 128 cm, 21,8 kg', X3B, 1559, 1580]])('%s', (_, osoba, plan, kcal) => {
    const w = ocen(osoba);
    expect(w).toMatchObject({ plan, kcal, przed: plan, po: plan, obnizone: false, powody: [LAGODNE], powodyKarty: [LAGODNE] });
    expect(w.baner).toBe(`Wykryto ryzyko zaburzeń odżywiania – oceń przyczynę. ${LAGODNE} Zapotrzebowania energetycznego nie obniżono.`);
    expect(w.banerKarty).toBe(w.baner);
    expect(w.strona).toContain(`${plan} kcal/d`);
    expect(w.strona).not.toMatch(/15%|Po korekcie|W planie diety przyjęto/);
  });

  it('rachunek ręczny X3: Henry 10–18 lat × PAL × dodatek na wzrastanie', () => {
    expect(Math.round((15.6 * 27 + 266 * 1.4 + 299) * 1.6 * 1.01)).toBe(1766);
  });
});

describe('każdy inny powód: korekta −15% bez zmian', () => {
  it.each([
    ['spadek masy', { ...X3, historia: [p(108, 134, 24.2), p(118, 139, 28.5)] }, /^Szybki spadek masy/, 1501],
    ['brak przyrostu przez dwa lata', { ...X3, historia: [p(96, 128, 27)] }, /^Brak spodziewanego przyrostu/, 1501],
    ['BMI poniżej 2. centyla', { teraz: p(120, 140, masa(0.7501, 120, 140, 'M')), historia: [p(108, 134, 22.5)] }, /^BMI < 2\. centyla/, 1461],
    ['od 13 lat także masa poniżej 85% należnej', { teraz: p(156, 155, masa(0.82, 156, 155, 'M')), historia: [p(144, 149, 33)] }, /^Masa < 85% należnej/, 1762],
  ])('%s', (_, osoba, powod, plan) => {
    const w = ocen(osoba);
    expect(w.powody).toEqual(expect.arrayContaining([LAGODNE, expect.stringMatching(powod)]));
    expect(w).toMatchObject({ plan, po: plan, obnizone: true });
    expect(w.plan).toBe(Math.round(w.przed * 0.85));
    expect(w.baner).toContain('zastosowano korektę zapotrzebowania (−15%)');
    expect(w.banerKarty).toBe(w.baner);
    expect(w.strona).toContain('Przed korektą −15%.');
  });

  it('niska podaż: liczba kcal/d, oba powody i plan takie jak dotąd', () => {
    // 41 → 30,5 kg w rok to 2,1% na miesiąc, poniżej progu tempa. Powód „Spożycie < BMR” daje dopiero spożycie policzone
    // z korektą, dlatego sprawdza się je przed jej pominięciem. Bez tego zniknęłyby i powód, i korekta.
    const w = ocen({ plec: 'F', teraz: p(153, 140, 30.5), historia: [p(141, 135, 41)], pal: 1.4 });
    expect(w.powody).toEqual([LAGODNE, 'Spożycie < BMR (bardzo niskie).']);
    expect(w).toMatchObject({ kcal: 1092, plan: 1319, obnizone: true });
    expect(w.banerKarty).toBe(w.baner);
  });
});

// Decyzja dotyczy dziecka, które nie traci masy. Spadek poniżej progów tempa nie jest osobnym powodem, ale zostawia
// korektę. Liczą się te same porównania co przy powodach: każdy wcześniejszy pomiar i dziś, bez granicy wieku.
describe('łagodna niska masa jako jedyny powód i spadek masy: korekta −15% zostaje', () => {
  it.each([
    ['dziewczynka 12;9, 41 → 30,5 kg w rok, PAL 1,6', { plec: 'F', teraz: p(153, 140, 30.5), historia: [p(141, 135, 41)] }, 1507, 1280, '41,0 kg (11 l. 9 mies.) i 30,5 kg (12 l. 9 mies.)'],
    ['dziewczynka 11;3, 28,7 → 27 kg w 14 miesięcy, PAL 1,4', { plec: 'F', teraz: p(135, 135.6, 27), historia: [p(121, 127.8, 28.7)], pal: 1.4 }, 1266, 1233, '28,7 kg (10 l. 1 mies.) i 27,0 kg (11 l. 3 mies.)'],
    ['spadek o 0,1 kg', { ...X3, historia: [p(108, 134, 27.1)] }, 1501, 1528, '27,1 kg (9 l. 0 mies.) i 27,0 kg (10 l. 0 mies.)'],
    ['ostatnio przybrał, ale dawniej ważył więcej', { ...X3, historia: [p(108, 134, 28), p(114, 137, 26)] }, 1501, 1567, '28,0 kg (9 l. 0 mies.) i 27,0 kg (10 l. 0 mies.)'],
    ['wyższa masa sprzed 36 miesięcy, bez liczby kcal/d', { ...X3B, historia: [p(60, 110, 22)] }, 1325, null, '22,0 kg (5 l. 0 mies.) i 21,8 kg (8 l. 0 mies.)'],
  ])('%s', (_, osoba, plan, kcal, para) => {
    const w = ocen(osoba);
    // Spadek nie jest nowym powodem: lista ostrzeżeń się nie zmienia.
    expect(w).toMatchObject({ plan, kcal, po: plan, obnizone: true, powody: [LAGODNE], powodyKarty: [LAGODNE] });
    expect(Math.abs(w.plan - w.przed * 0.85)).toBeLessThan(1);
    expect(w.baner).toContain('zastosowano korektę zapotrzebowania (−15%)');
    expect(w.baner).toContain(`Obniżono, bo masa ciała jest mniejsza niż wcześniej. Porównano: ${para}.`);
    expect(w.banerKarty).toBe(w.baner);
    expect(w.strona).toContain('Przed korektą −15%.');
  });

  it('masa mniejsza tylko w historii, a dziś największa: korekty nie ma', () => {
    const w = ocen({ ...X3, historia: [p(102, 131, 26), p(108, 134, 25), p(114, 137, 25.6)] });
    expect(w).toMatchObject({ plan: 1766, powody: [LAGODNE], obnizone: false });
    expect(w.baner).not.toContain('Obniżono, bo');
  });

  it('dwie masy z miesiąca wizyty: spadek od masy z formularza zostawia korektę także w karcie, która ocenia późniejszą', () => {
    const historia = [p(108, 134, 27.2), { ...p(120, 140, 27.6), d: '2026-05-20', uid: 'p-pozniejszy' }];
    const w = policz({ plec: 'M', teraz: X3.teraz, historia, wzrastanie: historia, dzien: '2026-05-04' });
    expect([w.oceniana, w.powody, w.plan.powody]).toEqual([27.6, [LAGODNE], [LAGODNE]]);
    expect(Math.round(w.plan.utrzymanie)).toBe(1501);
    expect(tekst(baner())).toContain('zastosowano korektę zapotrzebowania (−15%)');
  });

  it('dwie masy z miesiąca wizyty: spadek widoczny tylko od późniejszej zostawia korektę także w planie', () => {
    // 21,1 kg w wieku 6;4, dziś 21,2 kg w formularzu i 21,0 kg z późniejszego dnia. Ostatni dawny pomiar (18,3 kg) spadku nie pokazuje.
    const historia = [p(76, 115.9, 21.1), p(77, 116.4, 18.3), { ...p(96, 125.9, 21), d: '2026-05-20', uid: 'p-pozniejszy' }];
    const w = policz({ plec: 'F', teraz: p(96, 125.9, 21.2), historia, wzrastanie: historia, dzien: '2026-05-04' });
    expect([w.oceniana, w.powody, w.plan.powody]).toEqual([21, [LAGODNE], [LAGODNE]]);
    expect(Math.round(w.plan.utrzymanie)).toBe(1306);
    expect(tekst(baner())).toContain('Porównano: 21,1 kg (6 l. 4 mies.) i 21,0 kg (8 l. 0 mies.).');
  });
});

// Decyzja z 2027-01-01: dziecko, które nie przybrało przez co najmniej 12 miesięcy, nie rośnie prawidłowo. Przyrost nie ma progu.
describe('łagodna niska masa jako jedyny powód i brak przyrostu masy: korekta −15% zostaje od 12 miesięcy', () => {
  it.each([
    ['27 kg od 12 miesięcy', { ...X3, historia: [p(108, 134, 27)] }, 1501, 1529, '27,0 kg (9 l. 0 mies.) i 27,0 kg (10 l. 0 mies.)'],
    ['27 kg od 13 miesięcy', { ...X3, historia: [p(107, 133.5, 27)] }, 1501, 1528, '27,0 kg (8 l. 11 mies.) i 27,0 kg (10 l. 0 mies.)'],
    ['27 kg 14 miesięcy temu, po drodze 26,5 kg', { ...X3, historia: [p(106, 133, 27), p(114, 137, 26.5)] }, 1501, 1551, '27,0 kg (8 l. 10 mies.) i 27,0 kg (10 l. 0 mies.)'],
    ['dziewczynka 12;9, 30,5 kg od roku', { plec: 'F', teraz: p(153, 140, 30.5), historia: [p(141, 135, 30.5)] }, 1507, 1499, '30,5 kg (11 l. 9 mies.) i 30,5 kg (12 l. 9 mies.)'],
  ])('%s', (_, osoba, plan, kcal, para) => {
    const w = ocen(osoba);
    // Brak przyrostu nie jest nowym powodem: lista ostrzeżeń się nie zmienia.
    expect(w).toMatchObject({ plan, kcal, po: plan, obnizone: true, powody: [LAGODNE], powodyKarty: [LAGODNE] });
    expect(w.baner).toContain('zastosowano korektę zapotrzebowania (−15%)');
    expect(w.baner).toContain(`Obniżono, bo masa ciała nie wzrosła przez co najmniej 12 miesięcy. Porównano: ${para}.`);
    expect(w.banerKarty).toBe(w.baner);
    expect(w.strona).toContain('Przed korektą −15%.');
  });

  it.each([
    ['27 kg od 11 miesięcy', [p(109, 134.5, 27)], 1800],
    ['przyrost o 0,1 kg w 12 miesięcy', [p(108, 134, 26.9)], 1799],
    ['26 kg rok temu, 27 kg od pół roku', [p(108, 134, 26), p(114, 137, 27)], 1806],
  ])('%s: korekty nie ma', (_, historia, kcal) => {
    const w = ocen({ ...X3, historia });
    expect(w).toMatchObject({ plan: 1766, po: 1766, kcal, powody: [LAGODNE], powodyKarty: [LAGODNE], obnizone: false });
    expect(w.baner).toContain('Zapotrzebowania energetycznego nie obniżono.');
    expect(w.baner).not.toContain('Obniżono, bo');
    expect(w.banerKarty).toBe(w.baner);
  });

  it('spadek i brak przyrostu naraz: baner podaje spadek', () => {
    const w = ocen({ ...X3, historia: [p(108, 134, 27), p(114, 137, 28)] });
    expect(w).toMatchObject({ plan: 1501, powody: [LAGODNE], obnizone: true });
    expect(w.baner).toContain('Obniżono, bo masa ciała jest mniejsza niż wcześniej. Porównano: 28,0 kg (9 l. 6 mies.) i 27,0 kg (10 l. 0 mies.).');
    expect(w.baner).not.toContain('nie wzrosła');
  });

  it.each([
    ['z formularza', 27, 27.6, 1501],
    ['z późniejszego dnia', 27.6, 27, 1514],
  ])('dwie masy z miesiąca wizyty: wystarcza brak przyrostu do masy %s', (_, zFormularza, pozniejsza, plan) => {
    const historia = [p(108, 134, 27), { ...p(120, 140, pozniejsza), d: '2026-05-20', uid: 'p-pozniejszy' }];
    const w = policz({ plec: 'M', teraz: p(120, 140, zFormularza), historia, wzrastanie: historia, dzien: '2026-05-04' });
    expect([w.oceniana, w.powody, w.plan.powody]).toEqual([pozniejsza, [LAGODNE], [LAGODNE]]);
    expect(Math.round(w.plan.utrzymanie)).toBe(plan);
    expect(tekst(baner())).toContain('zastosowano korektę zapotrzebowania (−15%)');
  });

  // Bez pomiaru sprzed 2–24 miesięcy nie ma liczby kcal/d, ale karta nadal musi sprawdzić, co liczy plan.
  // 22,1 kg z późniejszego dnia ocenia karta, 21,8 kg z formularza liczy plan. Razem z kcal/d ginęło dotąd także to sprawdzenie.
  it.each([
    ['brak przyrostu do masy z formularza', 21.8, [LAGODNE], true],
    ['spadek do masy z formularza', 21.9, [LAGODNE], true],
    ['drugi powód tylko w planie', 20, [LAGODNE, 'BMI < 2. centyla dla wieku/płci.'], true, { plec: 'M', teraz: p(120, 140, masa(0.7501, 120, 140, 'M')), pozniejsza: 27 }],
    ['przyrost od obu mas', 21.7, [LAGODNE], false],
  ])('dwie masy z miesiąca wizyty bez liczby kcal/d, %s: karta pisze to samo co plan', (_, dawna, powodyPlanu, obnizone, inna) => {
    const { plec, teraz, pozniejsza } = inna ?? { plec: 'F', teraz: X3B.teraz, pozniejsza: 22.1 };
    const historia = [p(60, 110, dawna), { ...p(teraz.m, teraz.h, pozniejsza), d: '2026-05-20', uid: 'p-pozniejszy' }];
    const w = policz({ plec, teraz, historia, wzrastanie: historia, dzien: '2026-05-04' });
    expect([w.oceniana, w.kcal, w.powody, w.plan.powody]).toEqual([pozniejsza, null, [LAGODNE], powodyPlanu]);
    if (!inna) expect(Math.round(w.plan.utrzymanie)).toBe(obnizone ? 1325 : 1559);
    expect(tekst(baner())).toContain(obnizone ? 'zastosowano korektę zapotrzebowania (−15%)' : 'Zapotrzebowania energetycznego nie obniżono.');
  });

  it('okres 12 miesięcy jest daną modułu, także w tekście banera', () => {
    const progi = win.VildaAnorexiaRisk.thresholds.correction;
    expect(progi.noGainMonths).toBe(12);
    progi.noGainMonths = 11;
    try {
      expect(ocen({ ...X3, historia: [p(109, 134.5, 27)] }).baner).toContain('nie wzrosła przez co najmniej 11 miesięcy');
    } finally { progi.noGainMonths = 12; }
  });
});

// Lekarz może wybrać w planie inny PAL niż w karcie. Powody ze spożycia plan liczy od własnego PAL, a przy późniejszym
// pomiarze z miesiąca wizyty (P-SPOZYCIE-MIESIAC) także od masy z formularza.
const baner = () => document.getElementById('an-risk-banner')?.innerHTML ?? '';
describe('plan z innym PAL niż karta: powód ze spożycia i korekta zostają', () => {
  const osoba = { plec: 'F', teraz: p(135, 135.6, 27), historia: [p(121, 127.8, 26.9)] };
  const licz = (palPlanu, o = osoba) => policz({ ...o, wzrastanie: o.historia, pal: 1.4, palPlanu });

  it('dziewczynka 11;3, PAL karty 1,4: przy PAL planu 2,0 wynik jak dotąd, przy 1,4 bez obniżki', () => {
    const inny = licz(2);
    expect(inny.plan.powody).toEqual([LAGODNE, 'Spożycie < 60% TEE (bardzo niskie).']);
    expect([inny.kcal, Math.round(inny.plan.utrzymanie)]).toEqual([1256, 1809]);
    // Plan obniża zapotrzebowanie, więc karta nie może pisać „nie obniżono”. Wygląda tak jak dotąd.
    expect(tekst(baner())).toContain('zastosowano korektę zapotrzebowania (−15%)');
    expect(tekst(inny.strona)).toContain('Przed korektą −15%. Po korekcie: 1266 kcal/d.');
    const ten = licz(1.4);
    expect(ten.plan.powody).toEqual([LAGODNE]);
    expect([ten.kcal, Math.round(ten.plan.utrzymanie)]).toEqual([1477, 1490]);
    expect(tekst(baner())).toContain('nie obniżono');
  });

  it('inny PAL planu bez drugiego powodu: korekty nie ma ani w karcie, ani w planie', () => {
    const w = policz({ plec: 'M', ...X3, wzrastanie: X3.historia, pal: 1.4, palPlanu: 1.6 });
    expect(w.plan.powody).toEqual([LAGODNE]);
    expect([w.korekta, Math.round(w.plan.utrzymanie)]).toEqual([1, 1766]);
  });
});

describe('granice 75% i 85% mediany BMI', () => {
  it.each([[0.7401, true], [0.7499, true], [0.7501, true], [0.8, false], [0.8499, false], [0.8501, null]])('%s mediany', (czesc, korekta) => {
    const w = ocen({ teraz: p(120, 140, masa(czesc, 120, 140, 'M')), historia: [p(108, 134, masa(czesc, 108, 134, 'M'))] });
    if (korekta === null) expect(w).toMatchObject({ powody: [], baner: '', plan: w.przed });
    else expect([w.powody.length > 0, w.plan]).toEqual([true, Math.round(w.przed * (korekta ? 0.85 : 1))]);
  });

  it('bez wcześniejszego pomiaru nie ma powodu ani korekty, jak dotąd', () => {
    expect(ocen({ teraz: X3.teraz })).toMatchObject({ powody: [], plan: 1766 });
  });
});

/** Dziecko nie przybiera: dawna masa była większa albo ta sama co najmniej 12 miesięcy temu. */
const niePrzybiera = (dawny, dzis) => dawny.w > dzis.w || (dawny.w === dzis.w && dzis.m - dawny.m >= 12);

/** Generator o długim okresie (mulberry32), żeby żadna osoba się nie powtarzała. */
const losowe = (ziarno) => () => {
  ziarno = (ziarno + 0x6D2B79F5) | 0;
  let t = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Trzy tysiące osób na prawdziwych modułach trwa kilka sekund, a na wolnej maszynie CI dłużej niż domyślne 10 s.
it('losowe osoby: korekta nie działa wyłącznie wtedy, gdy łagodna niska masa jest jedynym powodem, a dziecko przybiera', () => {
  const los = losowe(31122026);
  let szczuple = 0, zeSpadkiem = 0, bezPrzyrostu = 0, zKorekta = 0;
  for (let i = 0; i < 3000; i++) {
    const plec = los() < 0.5 ? 'M' : 'F', m = los() < 0.15 ? 216 + Math.floor(los() * 560) : 72 + Math.floor(los() * 144);
    const wzrost = m < 216 ? 75 + m * 0.53 : 170, bmi = m < 216 ? mediana(m, plec) : 22;
    const teraz = p(m, wzrost, (0.68 + los() * 0.24) * bmi * (wzrost / 100) ** 2), odstep = 1 + Math.floor(los() * 24);
    const historia = [p(m - odstep, wzrost - (m < 216 ? odstep * 0.5 : 0), teraz.w * (i % 3 ? 0.85 + los() * 0.2 : 1))];
    const w = ocen({ plec, teraz, historia, pal: [1.2, 1.4, 1.6, 1.8][i % 4] });
    const samaMasa = w.powody.length === 1 && w.powody[0] === LAGODNE, spadek = historia[0].w > teraz.w;
    const jedyny = samaMasa && !niePrzybiera(historia[0], teraz), opis = JSON.stringify({ plec, teraz, historia });
    const korekta = w.powody.length > 0 && !jedyny;
    expect(w.plan, opis).toBe(w.po);
    expect(Math.abs(w.plan - w.przed * (korekta ? 0.85 : 1)), opis).toBeLessThan(1);
    expect([/15%/.test(w.baner), /15%/.test(w.banerKarty), /15%/.test(w.strona)], opis).toEqual([korekta, korekta, korekta]);
    if (jedyny) szczuple++; else if (samaMasa && spadek) zeSpadkiem++; else if (samaMasa) bezPrzyrostu++; else if (korekta) zKorekta++;
  }
  expect(Math.min(szczuple, zKorekta)).toBeGreaterThan(200);
  expect(zeSpadkiem).toBeGreaterThan(20);
  expect(bezPrzyrostu).toBeGreaterThan(20);
}, 30_000);

it('losowe osoby z różnym PAL karty i planu: względem dotychczasowych zasad powody zostają, a plan zmienia się tylko w tym układzie', () => {
  const los = losowe(20261231), z = (lista) => lista[Math.floor(los() * lista.length)];
  const wspolczynniki = win.VildaAnorexiaRisk.thresholds.correction, nowy = wspolczynniki.mildThinnessOnlyTeeFactor;
  const dotad = (dane) => {
    wspolczynniki.mildThinnessOnlyTeeFactor = wspolczynniki.teeFactor;
    try { return { ...policz(dane), baner: baner() }; } finally { wspolczynniki.mildThinnessOnlyTeeFactor = nowy; }
  };
  let bezObnizki = 0, zeSpadkiem = 0, bezPrzyrostu = 0, tylkoSpozycie = 0;
  for (let i = 0; i < 3000; i++) {
    const plec = z(['M', 'F']), m = 72 + Math.floor(los() * 84), wzrost = 75 + m * 0.53, odstep = 3 + Math.floor(los() * 21);
    const teraz = p(m, wzrost, (0.76 + los() * 0.09) * mediana(m, plec) * (wzrost / 100) ** 2);
    const historia = [p(m - odstep, wzrost - odstep * 0.5, teraz.w * (i % 4 ? 0.85 + los() * 0.5 : 1))];
    // Co piąta osoba ma późniejszy pomiar z miesiąca wizyty: karta ocenia jego, a plan masę z formularza.
    if (i % 5 === 0) historia.push({ ...p(m, wzrost, teraz.w * (0.94 + los() * 0.12)), d: '2026-05-20', uid: 'p-pozniejszy' });
    const dane = { plec, teraz, historia, wzrastanie: historia, dzien: '2026-05-04', pal: z([1.2, 1.4, 1.6, 1.8]), palPlanu: z([1.2, 1.4, 1.6, 1.8, 2, 2.4]) };
    const przed = dotad(dane), po = { ...policz(dane), baner: baner() }, opis = JSON.stringify(dane);
    expect([po.powody, po.plan.powody], opis).toEqual([przed.powody, przed.plan.powody]);
    // Plan porównuje z dawną masą zarówno masę z formularza, jak i późniejszy pomiar z miesiąca wizyty.
    const dzisiejsze = [teraz, ...historia.slice(1)], spadek = dzisiejsze.some((x) => x.w < historia[0].w);
    const samaMasa = po.plan.powody.length === 1 && po.plan.powody[0] === LAGODNE, jedyny = samaMasa && !dzisiejsze.some((x) => niePrzybiera(historia[0], x));
    expect(Math.abs(po.plan.utrzymanie - przed.plan.utrzymanie / (jedyny ? 0.85 : 1)), opis).toBeLessThan(1.5);
    // Drugi powód w planie: wszystko, co widać w karcie i w planie, zostaje. Pominięte są tylko współczynniki wstępne,
    // sprzed policzenia spożycia; aplikacja ich nie pokazuje.
    const widoczne = ({ korekta: _korekta, kopia: _kopia, ...reszta }) => reszta;
    if (po.plan.powody.length > 1) expect(widoczne(po), opis).toEqual(widoczne(przed));
    if (jedyny) bezObnizki++; else if (samaMasa && spadek) zeSpadkiem++; else if (samaMasa) bezPrzyrostu++;
    if (po.plan.powody.length === 2 && po.plan.powody[0] === LAGODNE && /^Spożycie/.test(po.plan.powody[1]) && po.powody.length === 1) tylkoSpozycie++;
  }
  expect(bezObnizki).toBeGreaterThan(500);
  expect(zeSpadkiem).toBeGreaterThan(200);
  expect(bezPrzyrostu).toBeGreaterThan(100);
  expect(tylkoSpozycie).toBeGreaterThan(10);
}, 30_000);
