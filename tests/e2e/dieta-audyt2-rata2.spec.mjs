import { expect, test } from '@playwright/test';

// P-DIETA-AUDYT2 rata 2 (akceptacja właściciela 2026-09-30: „Bezpieczeństwo i teksty, bez obniżania kcal”) —
// PRAWDZIWA strona, dane FIKCYJNE. Liczby planu sprawdza tests/unit/dieta-audyt2-rata2.test.mjs; tu teksty w kartach.
test.use({ serviceWorkers: 'block' });

async function otworz(page) {
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && typeof window.buildDietEnergyRecommendationResult === 'function'
    && !!window.VildaRaportPlan && !!window.VildaBmi);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    document.documentElement.classList.remove('vilda-auth-locked');
    const jf = document.getElementById('journeyFlag');
    if (jf && !jf.checked) { jf.checked = true; jf.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}

async function wpisz(page, { sex, age, months = 0, weight, height }) {
  await page.selectOption('#sex', sex).catch(() => {});
  for (const [id, v] of [['age', age], ['ageMonths', months], ['height', height], ['weight', weight]]) await page.locator(`#${id}`).fill(String(v));
  await page.waitForTimeout(1500);
}

test.describe('P-DIETA-AUDYT2 rata 2 — teksty zgodne z tym, co liczy silnik', () => {

  test('R2-1: historia masy z szybkim spadkiem — karta planu pokazuje ostrzeżenie i alarm, plan bez obniżki × 0,85', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    await wpisz(page, { sex: 'F', age: 8, weight: 59.6, height: 130 });
    const bez = await page.evaluate(() => window.energyBuildPlanReductionState({ ageYears: 8, ageMonthsOpt: 0, sex: 'F', weightKg: 59.6, heightCm: 130, palInput: null }).maintenanceKcal);
    const r = await page.evaluate(() => {
      window.intakeHistory = [{ ageMonths: 96 - 42 / 30.44, weight: 63.7 }, { ageMonths: 96, weight: 59.6 }];
      window.update();
      const st = window.energyBuildPlanReductionState({ ageYears: 8, ageMonthsOpt: 0, sex: 'F', weightKg: 59.6, heightCm: 130, palInput: null, history: window.intakeHistory });
      const norm = (t) => String(t || '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
      const alarm = document.querySelector('#planResults [data-alarm-ubytku]');
      return { m: st.maintenanceKcal, tzs: st.tempoZaSzybkie, rbk: st.riskBezKorekty, alarm: alarm ? norm(alarm.textContent) : null };
    });
    expect(r.m).toBe(bez);
    expect(r.rbk).toBe(true);
    expect(r.tzs).toEqual({ kgMies: 2.97, limitKgMies: 2, dni: 42 });
    expect(r.alarm).toBe('⚠ Ubytek masy ok. 3,0 kg/mies. — szybciej niż górna granica planu (2 kg/mies.). Oceń przyczynę zbyt szybkiego ubytku; nie pogłębiaj deficytu.');
  });

});
