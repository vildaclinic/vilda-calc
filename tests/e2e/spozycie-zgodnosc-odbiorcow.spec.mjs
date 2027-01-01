import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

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

// P-RYZYKO-SZCZUPLE-DZIECKO: przy PAL karty 1,4 łagodna niska masa jest jedynym powodem, ale przy PAL planu 2,0 dochodzi
// „Spożycie < 60% TEE”. Plan musi dostać liczbę przeliczoną dla swojego PAL, także przy zwiniętej karcie i po F5.
test('szczupłe dziecko: zmiana PAL planu od razu daje planowi powód ze spożycia, także przy zwiniętej karcie i po F5', async ({ page }) => {
  const record = fictionalPatient({ firstName: 'Próbna', sex: 'F', age: 11, height: 135.6, weight: 27 });
  Object.assign(record.user, { ageMonths: 3, dobISO: '2015-03-17' });
  record.advanced.data = null;
  const wiersz = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight });
  record.intake = { pal: '1.4', history: [wiersz(121, 127.8, 26.9), wiersz(135, 135.6, 27)] };
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, { a: record, b: osoba([]) });
  await loadPatient(page, ids.a, 'restore', { clear: true });
  await wybierz(page, 'intakePal', '1.4');
  const kcal = () => page.evaluate(() => window.intakeEstimatedKcalPerDay);
  // Zmiana PAL i odczyt planu w jednym kroku: plan nie może zdążyć policzyć się z dawnej liczby.
  const planPoZmianie = pal => page.evaluate(next => {
    const select = document.getElementById('palFactor');
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const energia = window.buildDietEnergyRecommendationResult().dane.energia;
    return [document.getElementById('intakePal').value, window.intakeEstimatedKcalPerDay, Math.round(energia.utrzymanieKcal)];
  }, pal);
  const naPoczatku = await planPoZmianie('1.4');
  expect(naPoczatku.slice(0, 2)).toEqual(['1.4', 1477]);
  expect(await planPoZmianie('2.0')).toEqual(['1.4', 1256, 1809]);
  await expect.poll(() => wynik(page)).toContain('Szacowane spożycie (kcal/d): 1256');
  await expect(page.locator('#intakeResults #an-risk-banner')).toContainText('zastosowano korektę zapotrzebowania (−15%)');

  await planPoZmianie('1.4');
  await page.evaluate(() => { const karta = document.getElementById('intakeCard'); if (karta.style.display !== 'none') document.getElementById('toggleIntakeCard').click(); });
  await expect(page.locator('#intakeCard')).toBeHidden();
  expect(await planPoZmianie('2.0')).toEqual(['1.4', 1256, 1809]);

  await page.waitForTimeout(1500);
  await page.reload();
  await readyForPatient(page, { pro: false });
  await expect(page.locator('#palFactor')).toHaveValue('2.0');
  await expect.poll(kcal).toBe(1256);
  expect(await page.evaluate(() => Math.round(window.buildDietEnergyRecommendationResult().dane.energia.utrzymanieKcal))).toBe(1809);
});
