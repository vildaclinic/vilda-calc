import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-BANER-BEZ-KOREKTY: plan diety od 65 lat i u dziecka z nadmiarem masy (od 2 lat) nie obniża zapotrzebowania przy
// szybkim spadku masy (P-DIETA-AUDYT2, R2-1). Baner ryzyka mówi to samo, co plan. Prawdziwe moduły, dane fikcyjne.
const karta = kartaSpozycia({ pro: true });

afterAll(przywrocGlobalne);

const tekst = (html) => html.replace(/<\/?[a-z][^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** Baner i stan tego samego pacjenta z karty „Szacowane spożycie” (podgląd) i z planu diety. */
function ocen([sex, wiekMies, heightCm, przed, teraz, mies = 2], win) {
  const wejscie = { ageYears: wiekMies / 12, ageMonthsOpt: wiekMies % 12, sex, heightCm, weightKg: teraz, palInput: 1.4,
    history: [{ ageMonths: wiekMies - mies, weight: przed }, { ageMonths: wiekMies, weight: teraz }], renderRisk: false };
  const plan = win.energyBuildPlanReductionState(wejscie), spozycie = win.energyBuildIntakeObservedState({ ...wejscie, applyRiskAdjust: true });
  return { plan, spozycie, baner: tekst(spozycie.riskHtml) };
}

describe('baner ryzyka mówi to, co robi plan', () => {
  // [opis, dane, utrzymanie w planie, para pomiarów, z której jest powód]
  // P-SPOZYCIE-OKRES (2026-12-30): baner kończy się zdaniem „Porównano…”. Zdania z P-BANER-BEZ-KOREKTY bez zmian.
  it.each([
    ['K 65 l. 0 mies., 84 → 80 kg w miesiąc', ['F', 780, 165, 84, 80, 1], 1942, ' Porównano: 84,0 kg (64 l. 11 mies.) i 80,0 kg (65 l. 0 mies.).'],
    ['M 70 l., 175 cm, 85 → 80 kg', ['M', 840, 175, 85, 80], null, ' Porównano: 85,0 kg (69 l. 10 mies.) i 80,0 kg (70 l. 0 mies.).'],
    ['M 70 l., BMI 17,0 (sama niedowaga)', ['M', 840, 175, 52.06, 52.06], null, ''],
    ['M 10 l., 140 cm, 62 → 55 kg', ['M', 120, 140, 62, 55], null, ' Porównano: 62,0 kg (9 l. 10 mies.) i 55,0 kg (10 l. 0 mies.).'],
  ])('%s: ostrzeżenie zostaje, baner bez korekty i bez liczby „po”', (_, dane, utrzymanie, porownano) => {
    const { plan, spozycie, baner } = ocen(dane, karta.win);
    expect(plan.risk.any).toBe(true);
    expect([plan.riskBezKorekty, spozycie.riskBezKorekty]).toEqual([true, true]);
    expect(plan.teeBaselineKcal).toBe(plan.teeRawKcal);
    if (utrzymanie) expect(Math.round(plan.teeBaselineKcal)).toBe(utrzymanie);
    expect(baner).toBe(`Wykryto ryzyko zaburzeń odżywiania – oceń przyczynę. ${tekst(plan.risk.reasons.join(' '))} Zapotrzebowania energetycznego nie obniżono.${porownano}`);
  });

  it.each([
    ['M 64 l. 11 mies., BMI 24,9', ['M', 779, 175, 81.2, 76.26]],
    ['M 40 l., BMI 24,9', ['M', 482, 175, 81.2, 76.26]],
    ['M 10 l. bez nadmiaru masy, 140 cm, 36 → 32 kg', ['M', 120, 140, 36, 32]],
  ])('%s: plan obniża zapotrzebowanie, baner bez zmian', (_, dane) => {
    const { plan, spozycie, baner } = ocen(dane, karta.win);
    expect([plan.riskAdjusted, plan.riskBezKorekty]).toEqual([true, false]);
    expect(plan.teeBaselineKcal).toBeCloseTo(plan.teeRawKcal * 0.85, 6);
    expect(baner).toContain('Wykryto ryzyko zaburzeń odżywiania – zastosowano korektę zapotrzebowania (−15%).');
    expect(baner).toContain(`TEE przed: ${Math.round(spozycie.teeRawKcal)} kcal/d ➔ po: ${Math.round(spozycie.teeBaselineKcal)} kcal/d (×0.85).`);
  });

  it('granica 65 lat i klasa BMI dziecka: ten sam warunek w planie i w banerze', () => {
    for (const sex of ['M', 'F']) for (const wiek of [18, 24, 72, 120, 180, 215, 216, 228, 779, 780, 960]) for (const bmi of [16, 18, 22, 24, 27, 35]) {
      const wzrost = wiek < 216 ? 80 + wiek * 0.4 : 172, masa = bmi * (wzrost / 100) ** 2;
      const { plan, spozycie, baner } = ocen([sex, wiek, wzrost, masa * 1.12, masa], karta.win);
      expect(spozycie.riskBezKorekty).toBe(plan.riskBezKorekty);
      expect(/−15%|po: /.test(baner), `${sex} ${wiek} mies., BMI ${bmi}`).toBe(plan.riskAdjusted && plan.teeBaselineKcal < plan.teeRawKcal);
    }
  });

  it('baner wpisany do karty „Szacowane spożycie”', () => {
    const historia = [{ m: 838, h: 175, w: 85 }];
    karta.policz({ teraz: { m: 840, h: 175, w: 80 }, historia, wzrastanie: historia, plec: 'M', pal: 1.4 });
    const baner = tekst(document.getElementById('an-risk-banner').innerHTML);
    expect(baner).toContain('Zapotrzebowania energetycznego nie obniżono.');
    expect(baner).not.toContain('15%');
  });
});
