import { expect, test } from '@playwright/test';
import { loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { ustawOcenePokwitania } from '../support/gabinet-ocena-pokwitania.mjs';
import { expectNoHorizontalOverflow } from '../support/visit-identity-fixture.mjs';
import { oczekujPlanuPanelu, planPaneluPrzyStarcie } from '../support/plan-panelu-przy-starcie.mjs';

test.use({
  reducedMotion: 'reduce', serviceWorkers: 'block',
  trace: { mode: 'retain-on-failure', screenshots: false, snapshots: false, sources: true },
});

async function show(page, route) {
  const title = await page.evaluate(key => {
    window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, route);
  await expect(page.locator('iframe.app-pane[title="' + title + '"]')).toBeVisible();
  const panel = await shellFrame(page, title);
  await panel.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaAuthUI?.isBootReady());
  if (route !== 'start') await oczekujPlanuPanelu(panel);
  return panel;
}

async function meal(panel) {
  await panel.locator('#doseLauncherBtn').click();
  await panel.locator('#doseMealType').selectOption('obiad');
  await panel.locator('#doseCarbs').fill('45');
  await panel.locator('#doseGlucoseBefore').fill('63');
  await panel.locator('#doseRatioValue').fill('15');
  await panel.locator('#doseSensitivityValue').fill('45');
  await panel.locator('#doseCalculateBtn').click();
}

async function measurements(panel, weight, height) {
  await expect(panel.locator('#weight')).toHaveValue(weight);
  await expect(panel.locator('#height')).toHaveValue(height);
}

test('korekta tej samej wizyty w Gabinecie odświeża trzy otwarte narzędzia i zachowuje tylko bieżący wynik po F5', async ({ page }) => {
  test.setTimeout(360_000);
  // Nowe dokumenty narzędzi (także po F5) czytają wizytę konta PRO przy potwierdzonym planie (#1362).
  await planPaneluPrzyStarcie(page, ['steroidy.html', 'homa-ir.html', 'cukrzyca.html']);
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  const records = () => frame.evaluate(async ids => Promise.all(
    Object.values(ids).map(id => window.VildaVault.getPatientVisits(id))), ids);
  const before = await records();
  const { visitId, rev } = before[0][0];
  await ustawOcenePokwitania(frame, { G: 1 });

  const steroids = await show(page, 'steroidy');
  await measurements(steroids, '46', '158');
  await steroids.locator('#targetDrug').selectOption('hydrokortyzon');
  await steroids.locator('.srcDose').fill('23');
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.500');

  const homa = await show(page, 'homa');
  await expect(homa.locator('#stage')).toHaveValue('pre');
  await homa.locator('#glucose').fill('90');
  await homa.locator('#insulin').fill('12');
  await expect(homa.locator('#wynik')).toContainText('2.66');
  await expect(homa.locator('#wynik')).toHaveClass(/warn/);
  await expect(homa.locator('#norms')).toContainText('przedpokwit.');

  const diabetes = await show(page, 'cukrzyca');
  await meal(diabetes);
  await expect(diabetes.locator('#doseHypoCarbsAlert')).toContainText('około 14 g');
  await show(page, 'start');
  await frame.locator('#weight').fill('37');
  await frame.locator('#height').fill('147');
  await frame.locator('#height').blur();
  await ustawOcenePokwitania(frame, { G: 5 });
  expect(await records()).toEqual(before);
  const save = page.locator('aside.sidebar-v2 #saveDataBtnSidebar');
  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a),
    { timeout: 30_000 }).toMatchObject({ visitId, revision: rev + 1, busy: false });
  const corrected = await records();
  expect(corrected[0][0]).toMatchObject({ visitId, rev: rev + 1, payload: { user: {
    weight: 37, height: 147, pubertyAssessment: { observations: { G: { stage: 5 } } },
  } } });
  expect(corrected[1]).toEqual(before[1]);

  await show(page, 'cukrzyca');
  await expect(diabetes.locator('#doseHypoCarbsAlert')).toContainText('około 11 g');
  await expect(diabetes.locator('#doseRatioValue')).toHaveValue('15');
  await show(page, 'homa');
  await expect(homa.locator('#stage')).toHaveValue('full');
  await expect(homa.locator('#wynik')).toContainText('2.66');
  await expect(homa.locator('#wynik')).toHaveClass(/risk/);
  await expect(homa.locator('#norms')).not.toContainText('przedpokwit.');
  await expect(homa.locator('#calculationReview')).toBeHidden();
  await show(page, 'steroidy');
  await measurements(steroids, '37', '147');
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.622');
  await expect(steroids.locator('#calculationReview')).toBeHidden();
  expect(await records()).toEqual(corrected);
  await page.reload();
  const restored = await shellFrame(page, 'Steroidy');
  await oczekujPlanuPanelu(restored);
  await measurements(restored, '37', '147');
  await expect(restored.locator('.srcDose')).toHaveValue('23');
  await expect(restored.locator('#textResult')).toContainText('mg/kg: 0.622');
});

// Standalone tools have no Start form in their document. The production
// main-session adapter carries the anonymous visit, just as on navigation.
async function anonymous(page, tool, user) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  await page.goto('/steroidy.html');
  await page.evaluate(user => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    const visit = window.VildaVisitContext.create();
    if (user.pubertyAssessmentVisit) user.pubertyAssessmentVisit.visitId = visit.visitId;
    window.VildaPersistence.writeMainSession({ version: 1, visit, user });
  }, user);
  await page.goto('/' + tool + '.html');
}

async function correct(page, updates, notify = true) {
  expect(await page.evaluate(({ updates, notify }) => {
    const adapter = window.VildaPersistence;
    const session = adapter.readMainSession();
    Object.assign(session.user, updates);
    const ok = adapter.writeMainSession(session);
    if (notify) document.dispatchEvent(new CustomEvent('vilda:session-changed'));
    return ok;
  }, { updates, notify })).toBe(true);
}

test('Steroidy zachowują własną masę, aktualizują wzrost i wymagają wyboru także po F5, zmianie dawki i resize', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await anonymous(page, 'steroidy', { weight: 46, height: 158 });
  await page.locator('.srcDose').fill('20');
  await page.locator('#weight').fill('40');
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.500');
  await correct(page, { weight: 37, height: 147 }, false);
  await page.reload();

  const review = page.locator('#calculationReview');
  await expect(review).toBeVisible();
  await expectNoHorizontalOverflow(page, review);
  await expect(review).toContainText('37 kg');
  await expect(review).toContainText('40 kg');
  await measurements(page, '40', '147');
  // Returning the visit to the original values does not confirm the override.
  await correct(page, { weight: 46, height: 158 });
  await page.reload();
  await expect(review).toBeVisible();
  await expect(page.locator('#results')).toBeHidden();
  await measurements(page, '40', '158');
  await correct(page, { weight: 37, height: 147 });
  await page.locator('.srcDose').fill('24');
  await page.setViewportSize({ width: 844, height: 390 });
  await expectNoHorizontalOverflow(page, review);
  await page.locator('#calcForm').evaluate(form => form.requestSubmit());
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readSteroidSession()?.rows[0].dose)).toBe('24');
  await expect(page.locator('#results')).toBeHidden();
  await expect(page.locator('#textResult')).toBeEmpty();
  await expect(page.locator('#warningSection')).toBeHidden();
  await page.reload();
  await expect(review).toBeVisible();
  await expect(page.locator('#results')).toBeHidden();
  await page.locator('#confirmLocalData').click();
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.600');
  await page.reload();
  await measurements(page, '40', '147');
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.600');
  await correct(page, { height: null });
  await measurements(page, '40', '');
  await expect(review).toBeVisible();
  await page.locator('#useVisitData').click();
  await measurements(page, '37', '');
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.649');
  await expect(page.locator('#textResult')).not.toContainText('BSA');
  await correct(page, { weight: null, height: 145 });
  await measurements(page, '', '145');
  await expect(page.locator('#textResult')).not.toContainText('mg/kg');
  await expect(review).toBeHidden();
});

test('Steroidy odkładają niejednoznaczny szkic v2 i nie potwierdzają kolejnej korekty w trakcie wyboru', async ({ page }) => {
  await anonymous(page, 'steroidy', { weight: 37, height: 147 });
  await page.evaluate(() => {
    const adapter = window.VildaPersistence;
    const owner = JSON.stringify([null, null, adapter.readMainSession().visit.visitId]);
    adapter.writeSteroidSession({ version: 2, owner, weight: '46', height: '147',
      rows: [{ drugId: 'hydrokortyzon', dose: '23', unit: 'mg' }] });
  });
  await page.reload();
  await expect(page.locator('#results')).toBeHidden();
  await expect(page.locator('#calculationReview')).toBeVisible();
  await measurements(page, '46', '147');
  await correct(page, { weight: 42, height: 150 }, false);
  await page.locator('#confirmLocalData').click();
  await expect(page.locator('#calculationReview')).toContainText('42 kg');
  await expect(page.locator('#results')).toBeHidden();
  await measurements(page, '46', '150');
  await page.locator('#useVisitData').click();
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.548');
  await correct(page, { weight: 45 });
  await expect(page.locator('#textResult')).toContainText('mg/kg: 0.511');
});

test('HOMA-IR zachowuje lokalną ocenę i analizy, usuwa poprzednią interpretację aż do wyboru źródła', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await anonymous(page, 'homa-ir', { age: 12, sex: 'M', tannerStage: 1 });
  await page.locator('#stage').selectOption('pub');
  await page.locator('#glucoseUnit').selectOption('mmol');
  await page.locator('#glucose').fill('6');
  await page.locator('#insulin').fill('12');
  await expect(page.locator('#wynik')).toContainText('3.20');
  await correct(page, { weight: 37 });
  await expect(page.locator('#calculationReview')).toBeHidden();
  await expect(page.locator('#stage')).toHaveValue('pub');
  await correct(page, { tannerStage: 5, age: 13 });
  await expect(page.locator('#calculationReview')).toBeVisible();
  await expectNoHorizontalOverflow(page, page.locator('#calculationReview'));
  await expect(page.locator('#calculationSource')).toContainText('13 lat, dojrzewanie pełne (Tanner 5)');
  await expect(page.locator('#calculationLocal')).toContainText('13 lat, pokwitanie');
  await expect(page.locator('#stage')).toHaveValue('pub');
  await expect(page.locator('#age')).toHaveValue('13');
  await expect(page.locator('#glucoseUnit')).toHaveValue('mmol');
  await page.locator('#insulin').fill('15');
  await page.evaluate(() => window.__vildaHomaRehydrate());
  for (const id of ['wynik', 'interp', 'visit', 'norms', 'sources']) await expect(page.locator('#' + id)).toBeEmpty();
  await page.locator('#confirmLocalData').click();
  await expect(page.locator('#wynik')).toContainText('4.00');
  await expect(page.locator('#norms')).toContainText('pokwitanie');
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession().user.tannerStage)).toBe(5);
  await correct(page, { tannerStage: 1 });
  await page.locator('#useVisitData').click();
  await expect(page.locator('#stage')).toHaveValue('pre');
  await expect(page.locator('#norms')).toContainText('przedpokwit.');
  await correct(page, { tannerStage: null });
  await expect(page.locator('#stage')).toHaveValue('');
  await expect(page.locator('#wynik')).toBeEmpty();
  await expect(page.locator('#insulin')).toHaveValue('15');
  await correct(page, { tannerStage: 2 });
  await expect(page.locator('#wynik')).toContainText('4.00');
  await correct(page, { age: null });
  await expect(page.locator('#groupToggle')).toBeChecked();
  await expect(page.locator('#wynik')).toBeEmpty();
  await expect(page.locator('#insulin')).toHaveValue('15');
});

test('Cukrzyca odświeża komunikat po zmianie i usunięciu masy w anonimowej wizycie, bez ponownego obliczania dawki', async ({ page }) => {
  await anonymous(page, 'cukrzyca', { weight: 46 });
  await meal(page);
  const message = page.locator('#doseHypoCarbsAlert');
  await expect(message).toContainText('około 14 g');
  await correct(page, { weight: 37 });
  await expect(message).toContainText('około 11 g');
  await correct(page, { weight: '' });
  await expect(message).toContainText('10–20 g');
  await expect(page.locator('#doseSensitivityValue')).toHaveValue('45');
  await expect(page.locator('#doseRatioValue')).toHaveValue('15');
  await expect(page.locator('#doseMetricsWrap')).toBeHidden();
  await page.locator('#doseGlucoseBefore').fill('110');
  await correct(page, { weight: 50 });
  await expect(page.locator('#doseResultCard')).toBeHidden();
  await expect(message).toBeEmpty();
  await page.reload();
  await meal(page);
  await expect(message).toContainText('około 15 g');
});

test('Steroidy wycofują także wykres HPTA przy ręcznej masie i nie wznawiają go po zmianie trybu', async ({ page }) => {
  await anonymous(page, 'steroidy', { weight: 75, height: 175 });
  // Only the external Chart.js renderer is replaced in the offline fixture.
  await page.evaluate(() => {
    window.__activeCharts = 0;
    window.Chart = class {
      constructor() { window.__activeCharts++; }
      destroy() { window.__activeCharts--; }
    };
  });
  await page.locator('#weight').fill('70');
  await page.locator('.srcDrug').selectOption('testosteron');
  await page.locator('.srcDose').fill('10');
  await expect(page.locator('#chartCard')).toBeVisible();
  expect(await page.evaluate(() => window.__activeCharts)).toBe(1);
  await correct(page, { weight: 65 });
  await expect(page.locator('#chartCard')).toBeHidden();
  await expect(page.locator('#hptaInfo')).toBeHidden();
  expect(await page.evaluate(() => window.__activeCharts)).toBe(0);
  await page.locator('label[for="hptaOnly"]').click();
  await page.locator('#calcForm').evaluate(form => form.requestSubmit());
  await expect(page.locator('#chartCard')).toBeHidden();
  await expect(page.locator('#calculationLocal')).toContainText('70 kg');
  await page.locator('#useVisitData').click();
  await expect(page.locator('#chartCard')).toBeVisible();
  expect(await page.evaluate(() => window.__activeCharts)).toBe(1);
  await expect(page.locator('#weight')).toHaveValue('65');
  await expect(page.locator('#results')).toBeHidden();
});

test('HOMA-IR przywraca Th5 po F5, po utracie znacznika wizyty nie podstawia dawnego numeru Tannera', async ({ page }) => {
  const assessment = stage => ({ version: 1, sex: 'F', observations: {
    G: null, P: null, Th: { stage, sex: 'F', ageMonths: 144, observedAtISO: null, source: 'clinician-entry' },
  } });
  await anonymous(page, 'homa-ir', { sex: 'F', age: 12, ageMonths: 0, tannerStage: 3,
    pubertyAssessment: assessment(1), pubertyAssessmentVisit: {
      version: 1, ownerPatientId: null, currentAxes: ['Th'],
      reference: { sex: 'F', ageMonths: 144, measuredAtISO: null },
    } });
  await expect(page.locator('#stage')).toHaveValue('pre');
  await correct(page, { pubertyAssessment: assessment(5) });
  await expect(page.locator('#stage')).toHaveValue('full');
  await page.reload();
  await expect(page.locator('#stage')).toHaveValue('full');
  await page.locator('#glucose').fill('90');
  await page.locator('#insulin').fill('12');
  await expect(page.locator('#wynik')).toContainText('2.66');
  await correct(page, { pubertyAssessmentVisit: null });
  await expect(page.locator('#stage')).toHaveValue('');
  await expect(page.locator('#wynik')).toBeEmpty();
  await expect(page.locator('#norms')).toBeEmpty();
});
