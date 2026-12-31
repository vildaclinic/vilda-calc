import { expect, test } from '@playwright/test';

// P-BANER-BEZ-KOREKTY — PRAWDZIWA strona, dane FIKCYJNE. Baner ryzyka w karcie planu i w karcie „Szacowane spożycie”
// mówi o −15% tylko wtedy, gdy plan naprawdę obniża zapotrzebowanie.
test.use({ serviceWorkers: 'block' });

const norm = (t) => String(t || '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();

for (const [opis, { sex, age, height, przed, teraz, korekta, utrzymanie, spadek, powod = /spadek masy/, planBezBanera = korekta }] of Object.entries({
  'M 10 l., 62 → 55 kg': { sex: 'M', age: 10, height: 140, przed: 62, teraz: 55, korekta: false, spadek: 'Szybka utrata masy: 11,3% w 2 miesiące.' },
  'M 40 l., 81,2 → 76,2 kg': { sex: 'M', age: 40, height: 175, przed: 81.2, teraz: 76.2, korekta: true },
  // P-RYZYKO-SZCZUPLE-DZIECKO: jedynym powodem jest łagodna niska masa, więc ostrzeżenie zostaje, a plan ma 1766 kcal/d (dotąd 1501).
  'M 10 l., 25,6 → 27 kg, szczupły': { sex: 'M', age: 10, height: 140, przed: 25.6, teraz: 27, korekta: false, utrzymanie: 1766,
    powod: /Łagodne niedożywienie: 75–84% median BMI/, planBezBanera: true },
  // Ten sam układ, ale masa spadła o 0,5 kg: to nie jest nowy powód, a korekta zostaje.
  'M 10 l., 27,5 → 27 kg, szczupły': { sex: 'M', age: 10, height: 140, przed: 27.5, teraz: 27, korekta: true, utrzymanie: 1501,
    powod: /Łagodne niedożywienie: 75–84% median BMI\. TEE przed.*Obniżono, bo masa ciała jest mniejsza niż wcześniej/ },
})) test(`${opis}: baner zgodny z planem`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && !!window.VildaAnorexiaRisk && !!window.VildaBmi);
  await page.waitForTimeout(800);
  await page.evaluate(() => document.documentElement.classList.remove('vilda-auth-locked'));
  await page.selectOption('#sex', sex);
  for (const [id, v] of [['age', age], ['ageMonths', 0], ['height', height], ['weight', teraz]]) await page.locator(`#${id}`).fill(String(v));
  await page.waitForTimeout(1500);
  const stan = await page.evaluate(({ przed: p, teraz: t, wiek }) => {
    window.intakeHistory = [{ ageMonths: wiek * 12 - 2, weight: p }, { ageMonths: wiek * 12, weight: t }];
    window.update();
    const dane = { ageYears: wiek, ageMonthsOpt: 0, sex: document.getElementById('sex').value, weightKg: t,
      heightCm: Number(document.getElementById('height').value), palInput: null, history: window.intakeHistory };
    const plan = window.energyBuildPlanReductionState(dane);
    const wPlanie = document.querySelector('#planResults #an-risk-banner')?.textContent ?? null;
    const karta = window.energyBuildIntakeObservedState({ ...dane, applyRiskAdjust: true, renderRisk: false });
    return { wPlanie, wKarcie: karta.riskHtml.replace(/<\/?[a-z][^>]*>/g, ' '), obnizone: plan.teeBaselineKcal < plan.teeRawKcal,
      utrzymanie: Math.round(plan.teeBaselineKcal) };
  }, { przed, teraz, wiek: age });
  expect(stan.obnizone).toBe(korekta);
  if (utrzymanie) expect(stan.utrzymanie).toBe(utrzymanie);
  // Bez nadmiaru masy nie ma planu redukcji, więc karta planu nie pokazuje banera.
  if (planBezBanera) expect(stan.wPlanie).toBeNull();
  for (const baner of (planBezBanera ? [stan.wKarcie] : [stan.wPlanie, stan.wKarcie]).map(norm)) {
    expect(baner).toContain('Wykryto ryzyko zaburzeń odżywiania');
    expect(baner).toMatch(powod);
    // P-BANER-RZECZYWISTY-SPADEK: zmierzony ubytek i czas, nie „≥ 20% w 6 mies.” z przeliczenia tempa.
    if (spadek) expect(baner).toContain(spadek);
    expect(baner).not.toMatch(/w [36] mies\./);
    if (korekta) expect(baner).toMatch(/zastosowano korektę zapotrzebowania \(−15%\).*TEE przed: \d+ kcal\/d ➔ po: \d+ kcal\/d/);
    else {
      expect(baner).toContain('Zapotrzebowania energetycznego nie obniżono.');
      expect(baner).not.toMatch(/15%|po:/);
    }
  }
});
