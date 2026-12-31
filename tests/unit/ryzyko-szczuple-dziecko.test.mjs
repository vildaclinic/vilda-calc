import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-RYZYKO-SZCZUPLE-DZIECKO (decyzja właściciela 2026-12-31): gdy jedynym powodem ostrzeżenia u dziecka jest „Łagodne
// niedożywienie: 75–84% median BMI”, ostrzeżenie zostaje, a zapotrzebowanie nie jest obniżane o 15%. Każdy inny powód,
// także dodatkowy, przywraca korektę. Prawdziwe moduły ryzyka, planu i karty „Szacowane spożycie”. Dane fikcyjne.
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

it('losowe osoby: korekta nie działa wyłącznie wtedy, gdy łagodna niska masa jest jedynym powodem', () => {
  let ziarno = 31122026;
  const los = () => (ziarno = (ziarno * 1103515245 + 12345) % 2147483648) / 2147483648;
  let szczuple = 0, zKorekta = 0;
  for (let i = 0; i < 3000; i++) {
    const plec = los() < 0.5 ? 'M' : 'F', m = los() < 0.15 ? 216 + Math.floor(los() * 560) : 72 + Math.floor(los() * 144);
    const wzrost = m < 216 ? 75 + m * 0.53 : 170, bmi = m < 216 ? mediana(m, plec) : 22;
    const teraz = p(m, wzrost, (0.68 + los() * 0.24) * bmi * (wzrost / 100) ** 2), odstep = 1 + Math.floor(los() * 24);
    const historia = [p(m - odstep, wzrost - (m < 216 ? odstep * 0.5 : 0), teraz.w * (0.85 + los() * 0.2))];
    const w = ocen({ plec, teraz, historia, pal: [1.2, 1.4, 1.6, 1.8][i % 4] });
    const jedyny = w.powody.length === 1 && w.powody[0] === LAGODNE, opis = JSON.stringify({ plec, teraz, historia });
    const korekta = w.powody.length > 0 && !jedyny;
    expect(w.plan, opis).toBe(w.po);
    expect(Math.abs(w.plan - w.przed * (korekta ? 0.85 : 1)), opis).toBeLessThan(1);
    expect([/15%/.test(w.baner), /15%/.test(w.banerKarty), /15%/.test(w.strona)], opis).toEqual([korekta, korekta, korekta]);
    if (jedyny) szczuple++; else if (korekta) zKorekta++;
  }
  expect(Math.min(szczuple, zKorekta)).toBeGreaterThan(200);
});
