import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';
import { oknoZSilnikiem, wczytajDoOkna } from '../support/silnik-bmi.mjs';

// P-RYZYKO-DOROSLY-BMI25 (decyzja właściciela 2026-12-22): u dorosłego do 65. roku życia z BMI ≥ 25 samo tempo spadku
// masy (i spożycie wyliczone z tego tempa) nie jest powodem ryzyka: nie ma ostrzeżenia ani korekty −15% zapotrzebowania.
// Prawdziwy moduł ryzyka i prawdziwy silnik planu. Dane fikcyjne.

const zapisane = {};
function ustawGlobal(k, v) { if (!(k in zapisane)) zapisane[k] = globalThis[k]; globalThis[k] = v; }
afterAll(() => { for (const k of Object.keys(zapisane)) { if (zapisane[k] === undefined) delete globalThis[k]; else globalThis[k] = zapisane[k]; } });
ustawGlobal('KCAL_PER_KG', 7700);
ustawGlobal('CHILD_AGE_MIN', 0.25);
ustawGlobal('bmiSource', 'OLAF');
ustawGlobal('energyIsNumeric', (v) => typeof v === 'number' && Number.isFinite(v));
ustawGlobal('vildaAppSetTrustedHtml', (el, html) => { el.innerHTML = html; });
ustawGlobal('vildaAppClearHtml', (el) => { el.innerHTML = ''; });
const okno = oknoZSilnikiem();
wczytajDoOkna(okno, 'vilda_anorexia_risk.js');
const win = wczytajDoOkna(okno, 'vilda_diet_plan_ui.js');

/** Dwa pomiary w odstępie `mies` pełnych miesięcy wieku (tak zapisuje je tabela spożycia). */
const historia = (wiekMies, przed, teraz, mies = 2) => [{ ageMonths: wiekMies - mies, weight: przed }, { ageMonths: wiekMies, weight: teraz }];
const osoba = (wiekMies, sex, heightCm, weightKg) => ({ ageYears: Math.floor(wiekMies / 12), ageMonthsOpt: wiekMies % 12, sex, heightCm, weightKg });
const ryzyko = (o, przed, dane = {}, mies = 2) => win.detectAnRisk(o, { history: historia(o.ageYears * 12 + o.ageMonthsOpt, przed, o.weightKg, mies), ...dane });
const plan = (o, przed, mies = 2, intakeKcalPerDay = null) => win.energyBuildPlanReductionState({
  ...o, ageYears: o.ageYears + o.ageMonthsOpt / 12, palInput: 1.4,
  history: przed ? historia(o.ageYears * 12 + o.ageMonthsOpt, przed, o.weightKg, mies) : null, intakeKcalPerDay,
});
const diety = (z) => Object.fromEntries((z.diets || []).map((d) => [d.key, d.gornaKcal]));

describe('dorosły do 65. roku życia: tempo spadku masy a BMI', () => {
  // [opis, wiek w mies., płeć, wzrost, masa przed 2 mies., masa teraz, poziom]
  it.each([
    ['BMI 24,9', 482, 'M', 175, 81.2, 76.26, 'high'],
    ['BMI 25,0', 482, 'M', 175, 81.53, 76.5625, 'none'],
    // W zapisie dwójkowym 24,999…: opis BMI, plan diety i „Cel własny” liczą tę masę poniżej 25, więc ocena ryzyka też.
    ['64 kg i 160 cm', 482, 'F', 160, 68, 64, 'high'],
    ['BMI równo 25 (100 kg, 200 cm)', 482, 'M', 200, 106.5, 100, 'none'],
    ['BMI 24,96 (na ekranie 25,0)', 482, 'F', 160, 68, 63.9, 'high'],
    ['BMI 32', 482, 'M', 175, 104.35, 98, 'none'],
    ['BMI 40', 482, 'M', 175, 136.77, 122.5, 'none'],
    ['18 lat 0 mies., BMI 29,4', 216, 'F', 165, 88, 80, 'none'],
    ['17 lat 11 mies., BMI 29,4', 215, 'F', 165, 88, 80, 'high'],
    ['64 lata 11 mies., BMI 29,4', 779, 'F', 165, 88, 80, 'none'],
    ['65 lat 0 mies., BMI 29,4', 780, 'F', 165, 88, 80, 'high'],
  ])('%s', (_, wiek, sex, wzrost, przed, teraz, poziom) => {
    // Spożycie 900 kcal/d jest poniżej 60% TEE i poniżej BMR w każdym z tych przypadków.
    const wynik = ryzyko(osoba(wiek, sex, wzrost, teraz), przed, { intakeKcalPerDay: 900, bmr: 1700, pal: 1.4 });
    expect(wynik.level).toBe(poziom);
    expect(wynik.any).toBe(poziom !== 'none');
    if (poziom === 'none') expect(wynik.reasons).toEqual([]);
    else expect(wynik.reasons).toEqual(expect.arrayContaining([expect.stringMatching(/^(Szybki|Gwałtowny) spadek masy/), 'Spożycie < BMR (bardzo niskie).']));
  });

  it('bez wzrostu nie ma BMI, więc ocena się nie zmienia', () => {
    expect(ryzyko({ ...osoba(482, 'M', 175, 104), heightCm: '' }, 110))
      .toMatchObject({ any: true, bmi: null, reasons: [expect.stringMatching(/^Szybki spadek masy/)] });
  });

  it('BMI poniżej progów niedowagi ostrzega jak dotąd, także bez spadku masy', () => {
    expect(ryzyko(osoba(482, 'M', 175, 52.06), 52.06)).toMatchObject({ level: 'warn', reasons: ['BMI < 17.5 u dorosłego (17,0).'] });
  });

  it('dziecko z tym samym tempem: ocena się nie zmienia', () => {
    expect(ryzyko(osoba(170, 'M', 165, 85), 90.5).reasons).toEqual([expect.stringMatching(/^Szybki spadek masy/)]);
  });
});

describe('plan diety dorosłego', () => {
  it('175 cm, 110 → 104 kg w 2 mies.: pełne zapotrzebowanie i diety jak bez historii', () => {
    for (const [sex, utrzymanie, oczekiwane, spozycie] of [
      ['M', 2793, { light: 2350, moderate: 2150, intense: 1950 }, 2082],
      ['F', 2405, { light: 2000, moderate: 1850, intense: 1650 }, 1680],
    ]) {
      const o = osoba(482, sex, 175, 104), z = plan(o, 110, 2, spozycie);
      expect(z.risk.any).toBe(false);
      expect(z.riskAdjusted).toBe(false);
      expect(Math.round(z.teeBaselineKcal)).toBe(utrzymanie);
      expect(diety(z)).toEqual(oczekiwane);
      expect(diety(z)).toEqual(diety(plan(o, null)));
    }
  });

  it('przy progu ocena ryzyka i „Cel własny” stoją po tej samej stronie BMI 25', () => {
    const cel = (o, przed, kg) => { const z = win.energyBuildPlanReductionState({ ...o, ageYears: o.ageYears + o.ageMonthsOpt / 12, palInput: 1.4,
      history: historia(o.ageYears * 12 + o.ageMonthsOpt, przed, o.weightKg), intakeKcalPerDay: null, customGoalKg: kg }); return [z.risk.any, z.customGoal.reason]; };
    expect(cel(osoba(482, 'F', 160, 64), 68, 60)).toEqual([true, 'ryzyko']);
    expect(cel(osoba(482, 'M', 200, 100), 106.5, 94)).toEqual([false, 'nadmiar']);
  });

  it('BMI 24,9 z tym samym tempem: korekta × 0,85 zostaje', () => {
    const o = osoba(482, 'M', 175, 76.26), bez = plan(o, null), z = plan(o, 81.2);
    expect(z.riskAdjusted).toBe(true);
    expect(z.teeBaselineKcal).toBeCloseTo(bez.teeRawKcal * 0.85, 6);
  });
});

// Liczby z tabeli przykładów w docs/clinical/ALGORITHMS.md, na wejściu takie, jakie lekarz wpisuje w formularzu.
// kcal/d policzono ręcznie: zapotrzebowanie 30–60 lat (Henry 2005) M (11,4 · masa + 541 · wzrost − 137) · PAL 1,4,
// K (8,18 · masa + 502 · wzrost − 11,6) · PAL 1,4; spożycie = średnia z obu pomiarów (× 0,85 przy ostrzeżeniu)
// + zmiana masy · 7700 / 60,875 dnia.
describe('karta „Szacowane spożycie energii” i plan diety razem', () => {
  const konta = {};
  beforeAll(() => { konta.PRO = kartaSpozycia({ pro: true }); konta.Free = kartaSpozycia({ pro: false }); });
  afterAll(przywrocGlobalne);

  it.each([
    ['M 110 → 104 kg, BMI 34,0', 'M', 110, 104, false, 2082, 2793],
    ['K 110 → 104 kg, BMI 34,0', 'F', 110, 104, false, 1680, 2405],
    ['M 81,5 → 76,6 kg, BMI 25,01', 'M', 81.5, 76.6, false, 1775, 2356],
    ['M 81,53 → 76,56 kg, BMI 24,999', 'M', 81.53, 76.56, true, 1407, 2002],
    ['M 81,2 → 76,26 kg, BMI 24,9', 'M', 81.2, 76.26, true, 1407, 1998],
  ])('%s, 175 cm, 2 mies.', (_, plec, przed, teraz, ostrzezenie, spozycie, utrzymanie) => {
    const historiaWizyt = [{ m: 480, h: 175, w: przed }];
    for (const karta of Object.values(konta)) {
      const r = karta.policz({ teraz: { m: 482, h: 175, w: teraz }, historia: historiaWizyt, wzrastanie: historiaWizyt, plec, pal: 1.4 });
      expect({ spozycie: r.kcal, korekta: r.korekta, utrzymanie: Math.round(r.plan.utrzymanie) })
        .toEqual({ spozycie, korekta: ostrzezenie ? 0.85 : 1, utrzymanie });
      expect(r.powody).toEqual(ostrzezenie ? [expect.stringMatching(/^Szybki spadek masy/), 'Spożycie < 60% TEE (bardzo niskie).', 'Spożycie < BMR (bardzo niskie).'] : []);
      expect(r.plan.powody).toEqual(r.powody);
    }
  });
});
