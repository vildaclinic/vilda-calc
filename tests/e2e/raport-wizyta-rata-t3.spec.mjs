import { expect, test } from '@playwright/test';

// P-RAPORT rata T3 (decyzje właściciela 2026-09-24): obniżenie pozycji wzrostu na siatce (flaga w dół silnika trajektorii:
// ΔhSDS ≤ −1,0 od pierwszego pomiaru ≥ 36 mies. na tej samej siatce) w nagłówku „Raportu po wizycie” (D0–D3) oraz baza
// flagi lekarza od 36 mies. PRAWDZIWA strona (index i docpro), wiersze historii dodawane przyciskiem karty. Dane FIKCYJNE.

async function otworz(page, strona) {
  await page.addInitScript(() => localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })));
  await page.goto(`/${strona || 'index.html'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && typeof window.patientReportBuildModel === 'function'
    && !!window.VildaRaportNaglowek && window.VildaRaportNaglowek.WERSJA >= 5 && !!window.VildaTrajectoryAnalysis);
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.());
  const guest = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await guest.isVisible()) await guest.click();
  await page.waitForFunction(() => !window.__vildaPersistRestoring
    && !window.VildaPersistence?.isClearInProgress?.()
    && !window.VildaPanelPacjent?.nieaktualny?.());
}

// s: { age, months, sex, w, h (cm) albo hc (centyl), mo, fa, pro, historia: [{ age, months, hc|h, w }] }
async function model(page, s) {
  return page.evaluate(async (s) => {
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; el.value = v == null ? '' : String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const tgl = document.getElementById('resultsModeToggle');
    const ustawTryb = (pro) => { if (tgl && tgl.checked !== pro) { tgl.checked = pro; tgl.dispatchEvent(new Event('change', { bubbles: true })); } };
    ustawTryb(true); // wiersze historii wpisujemy w trybie profesjonalnym (karta zaawansowana)
    window.intakeHistory = null; window.lastLoadedData = null; window.hasUserModifiedAfterLoad = false;
    ['bpSystolic', 'bpDiastolic', 'heartRate', 'respRate', 'waistCm', 'hipCm', 'headCircumference', 'chestCircumference', 'customGoalKg'].forEach((id) => set(id, ''));
    document.querySelectorAll('#advMeasurements .measure-row .remove-measure').forEach((b) => b.click());
    set('name', 'Testowy Fikcyjny'); set('sex', s.sex); set('age', s.age); set('ageMonths', s.months || 0);
    set('weight', ''); set('height', ''); window.update();
    const wiek = s.age + (s.months || 0) / 12;
    const przyCentylu = (ageY, pc) => Math.round(window.patientReportGetMetricValueAtPercentile('HT', s.sex, ageY, pc) * 10) / 10;
    const h = s.h != null ? s.h : przyCentylu(wiek, s.hc);
    set('weight', s.w); set('height', h);
    set('advMotherHeight', s.mo == null ? '' : s.mo); set('advFatherHeight', s.fa == null ? '' : s.fa);
    const wiersze = [];
    for (const r of s.historia || []) {
      const btn = document.getElementById('advAddMeasurementBtn'); if (btn) btn.click();
      const rows = document.querySelectorAll('#advMeasurements .measure-row');
      const w = rows[rows.length - 1];
      const ageY = r.age + (r.months || 0) / 12;
      const hh = r.h != null ? r.h : przyCentylu(ageY, r.hc);
      const wpisz = (sel, v) => { const el = w.querySelector(sel); if (!el) return; el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      wpisz('.adv-age-years', r.age); wpisz('.adv-age-months', r.months || 0); wpisz('.adv-height', hh); wpisz('.adv-weight', r.w);
      wiersze.push({ age: r.age, months: r.months || 0, h: hh });
    }
    if (typeof window.calculateGrowthAdvanced === 'function') window.calculateGrowthAdvanced();
    if (s.pro === false) ustawTryb(false);
    window.update();
    await new Promise((r) => { setTimeout(r, 500); });
    const m = window.patientReportBuildModel();
    const TA = window.VildaTrajectoryAnalysis;
    const rf = TA && typeof TA.heightRedFlagOf === 'function' ? TA.heightRedFlagOf(window.advancedGrowthTrajectory || null) : 'brak';
    return { rf, h, wiersze, proLeksykalny: typeof professionalMode !== 'undefined' ? professionalMode : null, hl: m.headline, podsumowanie: (m.summaryLines || []).filter((l) => /mpSDS|MPH|hSDS/.test(String(l))) };
  }, s);
}

const D8 = { age: 8, months: 0, sex: 'F', w: 24, hc: 12, historia: [{ age: 4, months: 0, hc: 50, w: 16 }, { age: 6, months: 0, hc: 42, w: 20 }] };

test.describe('P-RAPORT rata T3 — obniżenie pozycji wzrostu na siatce', () => {

  test('RT3-8: docpro — ten sam nagłówek D1 co index', async ({ page }) => {
    await otworz(page, 'docpro.html');
    const r = await model(page, D8);
    expect(r.hl.badge).toBe('Obniżenie pozycji na siatce');
    expect(r.hl.title).toMatch(/^Od pomiaru z wieku 4 lat pozycja wzrostu na siatce obniżyła się z 50\. na 1[12]\. centyl/);
  });
});

for (const [kierunek, dane, odznaka] of [
  ['w dół', D8, 'Obniżenie pozycji na siatce'],
  ['w górę', { age: 7, months: 0, sex: 'F', w: 24, hc: 90, historia: [{ age: 3, months: 6, hc: 50, w: 15 }] }, 'Przesunięcie w górę siatki'],
]) {
  test(`Raport bez wyliczonego tempa nadal ocenia przesunięcie ${kierunek} z pomiarów wizyty`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await otworz(page);
    const wynik = await model(page, dane);
    const bezTempa = await page.evaluate(() => {
      // Brak wyniku tempa nie oznacza braku historii wzrostu.
      const daneWzrostu = window.advancedGrowthData;
      try {
        window.advancedGrowthData = { ...daneWzrostu, tempo: null };
        return window.patientReportBuildModel().headline;
      } finally {
        window.advancedGrowthData = daneWzrostu;
      }
    });
    expect(bezTempa).toMatchObject({ badge: odznaka, tone: 'warn' });
    expect(wynik.hl.badge).toBe(odznaka);
    expect(bezTempa.title).toBe(wynik.hl.title);
  });
}

test('Kolejny raport bez historii nie przejmuje informacji o spadku', async ({ page }) => {
  await otworz(page);
  expect((await model(page, D8)).hl.badge).toBe('Obniżenie pozycji na siatce');
  const kolejny = await model(page, { age: 7, months: 0, sex: 'M', w: 23, hc: 50 });
  expect(kolejny.rf).toBeNull();
  expect(kolejny.hl.badge).toBe('Prawidłowe');
  expect(kolejny.hl.title).not.toContain('obniżyła się');
});
