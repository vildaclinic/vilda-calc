import { expect, test } from '@playwright/test';

// P-RAPORT rata T2 (decyzje właściciela 2026-09-23): fakt o przesunięciu pozycji wzrostu w górę siatki (flaga w górę
// silnika trajektorii: ΔhSDS ≥ +1,0 od pierwszego pomiaru ≥ 36 mies., niedawna) w nagłówku „Raportu po wizycie”
// (A1–A4) oraz symetria dla niskiego wzrostu (N0–N3: MPH w zdaniu, oś mph wchłonięta, podtytuł bez powtórki).
// PRAWDZIWA strona (index i docpro), wiersze historii dodawane przyciskiem karty jak przez lekarza. Dane FIKCYJNE.

const NB = ' ';

async function otworz(page, strona) {
  await page.goto(`/${strona || 'index.html'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && typeof window.patientReportBuildModel === 'function'
    && !!window.VildaRaportNaglowek && window.VildaRaportNaglowek.WERSJA >= 4 && !!window.VildaTrajectoryAnalysis);
}

// s: { age, months, sex, w, h (cm) albo hc (centyl), mo, fa, pro, historia: [{ age, months, hc|h, w }] }
async function model(page, s) {
  return page.evaluate(async (s) => {
    document.documentElement.classList.remove('vilda-auth-locked');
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
    return { h, wiersze, proLeksykalny: typeof professionalMode !== 'undefined' ? professionalMode : null, hl: m.headline, podsumowanie: (m.summaryLines || []).filter((l) => /mpSDS|MPH|hSDS/.test(String(l))) };
  }, s);
}

const SZESC = { age: 6, months: 2, sex: 'M', w: 24, hc: 98.3 };
const WYSOCY = { mo: 178, fa: 193 };

test.describe('P-RAPORT rata T2 — przesunięcie w górę siatki i niski wzrost wobec rodziców', () => {
  test('RT2-1 (A1): 6 lat 2 mies., 98 c, rodzice wysocy, historia 3 lat 2 mies. na 50. c — koniec uspokojenia, jedno zdanie o wzroście', async ({ page }) => {
    await otworz(page);
    const r = await model(page, { ...SZESC, ...WYSOCY, historia: [{ age: 3, months: 2, hc: 50, w: 14 }] });
    expect(r.proLeksykalny).toBe(true);
    expect(r.hl.badge).toBe('Wysoki wzrost — do oceny'); expect(r.hl.tone).toBe('danger');
    expect(r.hl.title).toMatch(new RegExp(`^Wzrost jest wysoki jak na wiek: ${r.h.toFixed(1).replace('.', ',')}${NB}cm, 9[89]\\. centyl — od pomiaru z wieku 3 lat 2 mies\\. przesunął się w górę siatki\\.$`));
    expect(r.hl.text).toMatch(new RegExp(`^Wzrost jest zgodny ze wzrostem rodziców \\(potencjał genetyczny wzrostu 192,0${NB}cm, 9\\d\\. centyl dorosłych\\), ale od pomiaru z wieku 3 lat 2 mies\\. pozycja wzrostu na siatce podniosła się z 50\\. na 9[89]\\. centyl \\(o \\+(\\d,\\d\\d)${NB}SDS\\)\\. Taki wynik wymaga dalszej oceny, m\\.in\\. w kierunku przedwczesnego dojrzewania`));
    const d = Number(r.hl.text.match(/o \+(\d,\d\d)/)[1].replace(',', '.'));
    expect(d).toBeGreaterThanOrEqual(1.5);
    expect(r.hl.dodatkowe).toEqual([]);
    expect((r.hl.text.match(/wzrost/gi) || []).length).toBeGreaterThan(0);
    expect(r.hl.text).not.toMatch(/Dodatkowo/);
  });

});
