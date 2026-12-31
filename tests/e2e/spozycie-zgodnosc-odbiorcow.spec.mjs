import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';

// P-SPOZYCIE-OKRES (2026-12-30): karta „Szacowane spożycie energii”, plan diety, zalecenia i „Droga do normy” biorą tę samą
// liczbę i te same powody, a karta podaje liczbę z planu także po zmianie PAL planu. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const pomiar = (ageMonths, weight) => ({ ageMonths, ageYears: ageMonths / 12, height: 165, weight });
// Przykład nr 20 z P-SPOZYCIE-MIESIAC: 60 kg pół roku temu i 51,5 kg dziś. „Później” to pomiar po otwartej wizycie.
function osoba(pozniej) {
  const record = fictionalPatient({ firstName: 'Justyna', sex: 'F', age: 18, height: 165, weight: 51.5 });
  record.advanced.data = null;
  record.intake = { pal: '1.6', history: [pomiar(210, 60), pomiar(216, 51.5), ...pozniej] };
  return record;
}

async function wybierz(page, id, value) {
  await page.evaluate(([field, next]) => {
    const select = document.getElementById(field);
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, [id, value]);
  await expect(page.locator(`#${id}`)).toHaveValue(value);
}
const wynik = page => page.locator('#intakeResults').innerText().then(text => text.replace(/\s+/g, ' '));
// Wywołania silnika planu przez zalecenia i „Drogę do normy”: utrzymanie masy i powody.
const odbiorcy = page => page.evaluate(() => {
  const engine = window.energyBuildPlanReductionState, seen = [];
  const readPlan = result => ({ maintenance: Math.round(result.teeBaselineKcal), reasons: result.risk?.reasons || [] });
  window.energyBuildPlanReductionState = input => {
    const result = engine(input);
    if (input.history) seen.push({ kcal: input.intakeKcalPerDay, ...readPlan(result) });
    return result;
  };
  try {
    window.generateDietRecommendations();
    const recommendations = seen.splice(0);
    const journey = window.VildaBmiJourney.previewNormalNutrition({ goal: 'maintain' });
    return { recommendations, journey: Math.round(journey.baselineKcal), journeyCalls: seen };
  } finally { window.energyBuildPlanReductionState = engine; }
});

test('karta, plan, zalecenia i „Droga do normy” podają to samo, a zmiana PAL planu odświeża zdanie w karcie', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, { a: osoba([]), b: osoba([pomiar(218, 47)]) });
  for (const id of [ids.a, ids.b]) {
    await loadPatient(page, id, 'restore', { clear: true });
    await wybierz(page, 'palFactor', '1.6');
    await page.evaluate(() => { if (document.getElementById('intakeCard').style.display !== 'block') document.getElementById('toggleIntakeCard').click(); });
    await expect.poll(() => page.evaluate(() => window.intakeEstimatedKcalPerDay)).toBe(1500);
    await expect.poll(() => wynik(page)).toContain('W planie diety przyjęto 1742 kcal/d.');
    if (id === ids.b) expect(await wynik(page)).toContain('47,0 kg Nie liczony: późniejszy niż ta wizyta');
    const powody = await page.locator('#intakeResults #an-risk-banner li').allInnerTexts();
    const wspolne = { kcal: 1500, maintenance: 1742, reasons: powody };
    expect(powody).toEqual(['Szybki spadek masy: 0,5%/tydz. lub 2,4%/mies.']);
    const r = await odbiorcy(page);
    expect(r.recommendations.length).toBeGreaterThan(0);
    for (const item of [...r.recommendations, ...r.journeyCalls]) expect(item).toEqual(wspolne);
    expect([r.journey, r.journeyCalls.length]).toEqual([1742, 1]);
  }

  // Zmiana PAL planu zostawia PAL wybrany w karcie. Zdanie o planie nie może wtedy podawać dawnej liczby.
  const karta = async (pal, zdanie) => {
    await expect.poll(() => wynik(page)).toContain(zdanie);
    await expect(page.locator('#intakePal')).toHaveValue(pal);
  };
  await wybierz(page, 'intakePal', '1.8');
  await karta('1.8', 'Po korekcie:');
  await wybierz(page, 'palFactor', '1.4');
  await expect.poll(() => page.evaluate(() => window.__vildaIntakePalTouched)).toBe(true);
  await wybierz(page, 'intakePal', '1.6');
  await karta('1.6', 'Po korekcie: 1742 kcal/d.');
  await wybierz(page, 'palFactor', '1.6');
  await karta('1.6', 'W planie diety przyjęto 1742 kcal/d.');
  await wybierz(page, 'palFactor', '1.4');
  await karta('1.6', 'Po korekcie: 1742 kcal/d.');
  expect(await wynik(page)).not.toContain('W planie diety przyjęto');
});
