import { expect, test } from '@playwright/test';

// P-RAPORT rata I (2026-09-22) — jednostronicowy plan pacjenta: droga do celu własnego, oś przez środki
// znaczników, skala w obie strony (do SKALA_MAX, nagłówek do SKALA_MAX_GORA).
//
// Zasada bez zmian: raport NICZEGO NIE LICZY. Każda liczba na kartce jest liczbą generatora (`dane`)
// albo silnika planu; asercje budują oczekiwany napis z danych i szukają go w HTML.
// Dane FIKCYJNE.

async function otworz(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function'
    && !!window.VildaRaportPlan
    && typeof window.energyBuildPlanReductionState === 'function'
    && typeof window.ensureDietRecommendationsElements === 'function'
    && !!(window.VildaDietRecommendations && window.VildaDietRecommendations.buildEnergyRecommendationResult));
}

const norm = (v) => String(v == null ? '' : v).replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
const tekstZHtml = (h) => norm(String(h).replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' '));
const przec = (v, n) => Number(v).toFixed(n).replace('.', ',');

/** Ustawia pacjenta (opcjonalnie cel własny i flagę wzrostu), buduje HTML planu i oddaje dane generatora. */
function zbuduj(page, s) {
  return page.evaluate(async (s) => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v == null ? '' : String(v); };
    const flag = (id, on) => { const el = document.getElementById(id); if (el) el.checked = !!on; };
    const tgl = document.getElementById('resultsModeToggle');
    if (tgl && !tgl.checked) { tgl.checked = true; tgl.dispatchEvent(new Event('change', { bubbles: true })); }
    window.professionalMode = true;
    window.__vildaPlanPalTouched = false; window.__vildaDietStrategyTouched = false; window.__vildaDietGoalChoice = null;
    window.intakeHistory = null;
    set('name', 'Jan Testowy');
    set('age', s.age); set('ageMonths', s.months || 0); set('sex', s.sex); set('weight', s.w); set('height', s.h);
    set('customGoalKg', s.cel == null ? '' : s.cel);
    window.ensureDietRecommendationsElements();
    ['reduceToggle', 'stabilizationToggle'].forEach((id) => flag(id, false));
    flag('growthEndedFlag', !!s.ge);
    ['nutritionNormsFlag', 'journeyFlag', 'vitDSuppFlag', 'hydrationFlag'].forEach((id) => flag(id, s.opcje !== false));
    window.update();
    await new Promise((r) => { setTimeout(r, 180); });
    const baseResult = window.VildaDietRecommendations.buildEnergyRecommendationResult();
    const ctx = { patient: { name: 'Jan Testowy', ageLabel: s.age + ' lat', sexLabel: s.sex === 'F' ? 'żeńska' : 'męska',
                             weightLabel: s.w + ',0 kg', heightLabel: s.h + ',0 cm' }, baseResult: baseResult };
    const dane = baseResult && baseResult.dane;
    const st = window.energyBuildPlanReductionState({ ageYears: s.age, ageMonthsOpt: s.months || 0, sex: s.sex, weightKg: s.w, heightCm: s.h,
      palInput: null, history: null, growthEnded: !!s.ge });
    const czas = dane && dane.czasDoNormy && window.VildaDietRecommendations.formatujCzasDojscia
      ? window.VildaDietRecommendations.formatujCzasDojscia(dane.czasDoNormy.tygodnie, dane.czasDoNormy.miesiaceLabel) : '';
    return { html: window.VildaRaportPlan.html(ctx), dane: dane, cg: st.customGoal || null, czas: czas };
  }, s);
}

test('cel własny dorosłego: sekcja „Twoja droga” z liczbami generatora, dwa punkty osi', async ({ page }) => {
  test.setTimeout(120_000);
  await otworz(page);
  const w = await zbuduj(page, { age: 34, sex: 'F', w: 68, h: 169, cel: 63 });
  const d = w.dane;
  expect(d.strategia).toBe('cel-wlasny');
  expect(w.cg && w.cg.active).toBe(true);
  // BMI celu w `dane.masa` pochodzi z silnika planu (customGoal.targetBmi), nie z raportu
  expect(d.masa.docelowaBmi).toBeCloseTo(w.cg.targetBmi, 6);
  expect(d.masa.docelowaKg).toBe(63);
  expect(d.masa.doRedukcjiKg).toBe(5);

  const t = tekstZHtml(w.html);
  expect(t).toContain('TWOJA DROGA');
  expect(t).toContain('CEL WŁASNY');
  expect(t).toContain('−' + przec(d.masa.doRedukcjiKg, 1) + ' kg');
  expect(t).toContain('do ' + przec(d.masa.docelowaKg, 1) + ' kg cel własny (BMI ' + przec(d.masa.docelowaBmi, 1) + ')'); // rata O: bez kreski, opis w osobnej linii
  expect(t).toContain('Masa docelowa: ' + przec(d.masa.docelowaKg, 1) + ' kg (BMI ' + przec(d.masa.docelowaBmi, 1) + ') – cel uzgodniony z pacjentem, nie wskazanie medyczne.');
  expect(w.czas).toBeTruthy();
  expect(t).toContain('Orientacyjny czas: ' + norm(w.czas));
  // oś: dziś → cel własny; bez szczebli drabinki i bez „normy BMI”
  expect((w.html.match(/class="vrp-zn vrp-t-/g) || []).length).toBe(2);
  expect(w.html).toContain('vrp-t-start');
  expect(w.html).toContain('vrp-t-cel');
  expect(t).toContain(przec(68, 1) + ' kg dziś');
  expect(t).toContain(przec(63, 1) + ' kg cel własny');
  expect(t).not.toContain('norma BMI');
  expect(t).not.toContain('PIERWSZY CEL');
});

test('cel własny nastolatka po zakończeniu wzrastania: droga jak u dorosłego, BMI celu z silnika', async ({ page }) => {
  test.setTimeout(120_000);
  await otworz(page);
  const w = await zbuduj(page, { age: 17, months: 2, sex: 'M', w: 76, h: 176, cel: 68, ge: true });
  const d = w.dane;
  expect(w.cg && w.cg.teen && w.cg.active).toBe(true);
  expect(d.strategia).toBe('cel-wlasny');
  expect(d.masa.docelowaBmi).toBeCloseTo(w.cg.targetBmi, 6);
  const t = tekstZHtml(w.html);
  expect(t).toContain('TWOJA DROGA');
  expect(t).toContain('−' + przec(d.masa.doRedukcjiKg, 1) + ' kg');
  expect(t).toContain('cel własny (BMI ' + przec(d.masa.docelowaBmi, 1) + ')');
  expect(t).toContain('cel uzgodniony z pacjentem, nie wskazanie medyczne');
  expect(t).toContain('Orientacyjny czas: ' + norm(w.czas));
  // bez flagi wzrostu celu nie ma → nie ma też drogi
  const bez = await zbuduj(page, { age: 17, months: 2, sex: 'M', w: 76, h: 176, cel: 68, ge: false });
  expect(bez.dane.strategia).not.toBe('cel-wlasny');
  expect(bez.dane.masa.docelowaBmi).toBeNull();
  expect(tekstZHtml(bez.html)).not.toContain('TWOJA DROGA');
});

