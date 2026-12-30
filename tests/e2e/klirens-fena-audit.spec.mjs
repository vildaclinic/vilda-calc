import { withKlirensPatient } from '../support/klirens-synthetic-patient.mjs';
import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, kliknij } from '../support/uklad-czekanie.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

// Wyłącznie fikcyjne stężenia. Prawdziwy sejf pozostaje zamknięty. Zapis
// przechodzi przez produkcyjny kolektor i sanitizery, z adapterem w pamięci.
const card = page => page.locator('#clcrResultReport .clcr-result-card[data-clcr-series="FENa_spot"]');
const details = page => page.locator('#clcr-fena-details');
const snapshot = async page => JSON.parse(await card(page).getAttribute('data-clcr-fena-snapshot'));
const base = {
  currentVersion: 'spot', formulaPicker: 'FENa_spot', age: '45', ageMonths: '', ageDays: '', sex: '',
  weight: '', height: '', Scr: '', U_Na_spot: '20', S_Na_spot: '140', Ucr_spot: '100', Ucr_spot_unit: 'mg/dl',
  Scr_spot: '1', Scr_spot_unit: 'mg/dl', FENa_sample_status: '',
  spotSameSpecimen: false, ui_spotSameSpecimen_answer: '', spotPairedChemistry: false, ui_spotPairedChemistry_answer: '',
  spotSampleKind: '', spotDiureticUse: false, spotKnownCKD: false,
};

async function openCalculator(page, width = 1440) {
  await page.setViewportSize({ width, height: 1000 });
  await page.route(/^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.sheetjs\.com|cdn\.jsdelivr\.net)\//, route => route.abort());
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'domcontentloaded' });
  const guest = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  await guest.waitFor({ state: 'visible' }); await guest.evaluate(button => button.click());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked') &&
    document.documentElement.classList.contains('clcr-workflow-ready') && typeof window.applyClcrSessionSnapshot === 'function' &&
    Boolean(window.VildaClcrFena && window.ClcrFenaUi && window.ClcrVisitSave) && window.clcrIsResetting !== true);
  if (await page.locator('#consent-decline').isVisible()) await page.locator('#consent-decline').click();
}

async function applySession(page, session) {
  expect(await page.evaluate(value => window.applyClcrSessionSnapshot(value, {
    source: 'e2e-fena-fictional', update: true, dispatchEvents: false, preserveAcrossVersions: true,
  }), session)).toBe(true);
  await page.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'FENa_spot' &&
    document.getElementById('formulaPicker').value === 'FENa_spot' && window.clcrIsResetting !== true);
  await expect(page.locator('#fenaInputCard')).toBeVisible();
}

async function restore(page, fields = {}) {
  await applySession(page, { version: 2, currentVersion: 'spot', selectedFormula: 'FENa_spot', inputs: { ...base, ...fields } });
}

async function expectResult(page, { raw, context = 'adult', band = 'low' } = {}) {
  await expect(card(page)).toBeVisible();
  await expect(page.locator('#clcrResultReport .clcr-result-card:visible')).toHaveCount(1);
  await expect(card(page)).toHaveAttribute('data-clcr-tone', 'neutral');
  await expect(card(page).locator('.clcr-result-value')).toHaveCount(1);
  await expect(card(page)).toHaveAttribute('data-clcr-display-value', (await card(page).locator('.clcr-result-value').textContent()).trim());
  await expect(card(page).locator('.clcr-result-unit')).toHaveText('%');
  if (raw !== undefined) await expect.poll(async () => Number(await card(page).getAttribute('data-clcr-value'))).toBeCloseTo(raw, 12);
  const result = await snapshot(page);
  expect(result).toMatchObject({ valid: true, status: 'unassessed', tone: 'neutral', category: null, context, helperBand: band });
  expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
  await expect(page.locator('#clcrVisitSaveBtn')).toBeDisabled();
  return result;
}

async function openDetails(page) {
  if (await details(page).getAttribute('open') === null) await kliknij(details(page).locator(':scope > summary'));
  return details(page);
}

async function openSampleDetails(page) {
  if (await page.locator('#fenaSampleInfo').getAttribute('open') === null) await kliknij(page.locator('#fenaSampleInfo > summary'));
}

async function captureSave(page, date = '2026-10-25') {
  return withKlirensPatient(page, 'fictional-fena-e2e-only', () => page.evaluate(async clinicalDateISO => {
    const api = window.ClcrVisitSave, originalVault = window.VildaVault, rawNotes = [], notes = [];
    const points = api.collectActiveDatapoints(document, { formulaId: 'FENa_spot' });
    window.VildaVault = { isUnlocked: () => true,
      getPatient: async patientId => patientId === 'fictional-fena-e2e-only' ? { patientId, header: { name: 'Fikcyjny pacjent testu Klirensu' } } : null, savePatientNote: async note => {
      rawNotes.push(JSON.parse(JSON.stringify(note)));
      notes.push({ ...note, body: originalVault.sanitizeNoteText(note.body), labResult: originalVault.sanitizeLabResult(note.labResult) });
    } };
    try {
      const outcome = await api.saveActiveResultToCard({ patientId: 'fictional-fena-e2e-only', clinicalDateISO, root: document, formulaId: 'FENa_spot' });
      window.__fenaSyntheticNotes = [...(window.__fenaSyntheticNotes || []), ...notes];
      return { outcome, points, rawNotes, notes, vaultLocked: !originalVault.isUnlocked() };
    } finally { window.VildaVault = originalVault; }
  }, date));
}

async function geometry(page, width) {
  await czekajNaUstabilizowanyUklad(page);
  const result = await page.evaluate(() => {
    const box = selector => {
      const node = document.querySelector(selector); if (!node?.checkVisibility()) return null;
      const r = node.getBoundingClientRect(); return { x: r.x, right: r.right, width: r.width, top: r.top + scrollY, bottom: r.bottom + scrollY };
    };
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      form: box('#clcrForm'), activePanel: box('#clcrActivePanel'), inputCard: box('#fenaInputCard'),
      clear: box('#clearBtn'), report: box('#clcrResultReport'), saveDate: box('#clcrVisitDate'), saveButton: box('#clcrVisitSaveBtn'),
      fields: [...document.querySelectorAll('#fenaInputCard input,#fenaInputCard select')].filter(node => node.checkVisibility()).map(node => {
        const r = node.getBoundingClientRect(); return { id: node.id, height: r.height, font: parseFloat(getComputedStyle(node).fontSize), x: r.x, right: r.right };
      }),
      rows: [...document.querySelectorAll('#fenaInputCard .fena-value-row')].map(node => {
        const r = node.getBoundingClientRect(); const unit = node.lastElementChild.getBoundingClientRect();
        return { x: r.x, width: r.width, unitWidth: unit.width, unitRight: unit.right };
      }),
    };
  });
  expect(result.overflow).toBeLessThanOrEqual(1);
  expect(result.inputCard).not.toBeNull();
  expect(Math.abs(result.form.width - result.inputCard.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(result.clear.width - result.inputCard.width)).toBeLessThanOrEqual(1);
  expect(result.rows).toHaveLength(4);
  for (const row of result.rows) {
    expect(Math.abs(row.x - result.rows[0].x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(row.width - result.rows[0].width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(row.unitWidth - result.rows[0].unitWidth)).toBeLessThanOrEqual(0.5);
    expect(row.unitRight).toBeLessThanOrEqual(width + 1);
  }
  for (const field of result.fields) {
    expect(field.height, field.id).toBeGreaterThanOrEqual(48); expect(field.font, field.id).toBeGreaterThanOrEqual(16);
    expect(field.x, field.id).toBeGreaterThanOrEqual(0); expect(field.right, field.id).toBeLessThanOrEqual(width + 1);
  }
  if (width < 980) expect(result.report.top - result.clear.bottom).toBeGreaterThanOrEqual(20);
  else expect(Math.abs(result.report.top - result.activePanel.top)).toBeLessThanOrEqual(1);
  expect(Boolean(result.saveDate)).toBe(Boolean(result.saveButton));
  if (result.saveDate) {
    expect(Math.abs(result.saveDate.x - result.saveButton.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(result.saveDate.width - result.saveButton.width)).toBeLessThanOrEqual(1);
  }
  return result;
}

function sameWidths(before, after) {
  for (const key of ['form', 'inputCard', 'clear', 'report']) {
    expect(Math.abs(before[key].width - after[key].width), `${key}: stała szerokość`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(before[key].x - after[key].x), `${key}: wspólna krawędź`).toBeLessThanOrEqual(0.5);
  }
}

for (const width of [1440, 390, 320]) {
  test(`FENa ${width}px: cztery stężenia, stałe kolumny i neutralny wynik w jednym miejscu`, async ({ page }, testInfo) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await openCalculator(page, width); await restore(page, { U_Na_spot: '', S_Na_spot: '', Ucr_spot: '', Scr_spot: '' });
    await expect(page.locator('#fenaRequiredCount')).toHaveText('0/4'); await expect(card(page)).toHaveCount(0);
    await expect(page.locator('#U_Na_spot')).toHaveAccessibleName(/Sód w moczu/);
    await expect(page.locator('#S_Na_spot')).toHaveAccessibleName(/Sód w surowicy/);
    await expect(page.locator('#Ucr_spot')).toHaveAccessibleName(/Kreatynina w moczu/);
    await expect(page.locator('#Scr_spot')).toHaveAccessibleName(/Kreatynina w surowicy/);
    expect(await page.locator('#fenaInputCard input:visible').count()).toBe(4);
    await expect(page.locator('#fenaInputCard')).toContainText(/Zakładamy.*próbkę moczu.*krew/);
    const initial = await geometry(page, width);
    for (const id of ['U_Na_spot', 'Ucr_spot', 'S_Na_spot', 'Scr_spot']) await page.locator('#' + id).fill(base[id]);
    const low = await expectResult(page, { raw: 1 / 7 });
    expect(low.sample).toMatchObject({ sameUrineSpecimen: 'assumed', pairedSameTime: 'assumed' });
    await expect(page.locator('#fenaRequiredCount')).toHaveText('4/4');
    await expect(card(page)).toContainText('Progi pomocnicze w AKI');
    await expect(card(page)).toContainText(/AKI z oligurią/);
    await expect(page.locator('#clcrResultReport')).not.toContainText(/Pełna interpretacja jest ograniczona|Do pełnej interpretacji|Norma dla wieku/);
    sameWidths(initial, await geometry(page, width));
    for (const [unit, urine, serum] of [['umol', '8840', '88.4'], ['mmol/L', '8.84', '0.0884'], ['mg/dl', '100', '1']]) {
      await page.locator('#Ucr_spot_unit').selectOption(unit); await page.locator('#Scr_spot_unit').selectOption(unit);
      await page.locator('#Ucr_spot').fill(urine); await page.locator('#Scr_spot').fill(serum);
      await expectResult(page, { raw: 1 / 7 }); sameWidths(initial, await geometry(page, width));
    }
    await page.locator('#U_Na_spot').fill('100'); await page.locator('#Ucr_spot').fill('20'); await page.locator('#Scr_spot').fill('2');
    await expectResult(page, { raw: 50 / 7, band: 'high' });
    await openDetails(page); await expect(details(page)).toContainText(/KDIGO.*2012/);
    await expect(details(page)).toContainText(/Schreuder/); sameWidths(initial, await geometry(page, width));
    await expect(details(page).locator('[data-fena-band="high"]')).toHaveAttribute('aria-current', 'true');
    await page.locator('#S_Na_spot').fill('0'); await expect(card(page)).toHaveCount(0);
    sameWidths(initial, await geometry(page, width));
    await page.locator('#S_Na_spot').fill('140'); await expectResult(page, { raw: 50 / 7, band: 'high' });
    await openSampleDetails(page);
    await page.locator('#ui_fena_sample_issue').selectOption('different-time'); await expect(card(page)).toHaveCount(0);
    await expect(page.locator('#clcrResultReport')).toContainText(/inn.*czas|równocz/);
    sameWidths(initial, await geometry(page, width));
    await kliknij(page.locator('#fenaCorrectSampleIssue')); await expectResult(page, { raw: 50 / 7, band: 'high' });
    await testInfo.attach(`fena-${width}-production`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    await kliknij(page.locator('#clearBtn')); await page.waitForFunction(() => window.clcrIsResetting !== true);
    await expect(card(page)).toHaveCount(0); await expect(page.locator('#fenaRequiredCount')).toHaveText('0/4');
    sameWidths(initial, await geometry(page, width));
    expect(errors).toEqual([]);
  });
}

test('FENa: dziecko i nieznany wiek mają liczbę bez normy dorosłych lub dodatkowej ankiety', async ({ page }) => {
  await openCalculator(page);
  for (const [age, context, label] of [['0', 'child', 'Brak uniwersalnej normy dla wieku'], ['17', 'child', 'Brak uniwersalnej normy dla wieku'], ['', 'unknown', 'Brak uniwersalnej normy']]) {
    await restore(page, { age }); const result = await expectResult(page, { raw: 1 / 7, context, band: null });
    expect(result.referenceAvailable).toBe(false);
    await expect(card(page)).toContainText(label); await expect(card(page)).not.toContainText('Progi pomocnicze w AKI (dorośli)');
    await expect(page.locator('#fenaRequiredCount')).toHaveText('4/4');
    await expect(page.locator('#clcrResultReport')).not.toContainText(/Uzupełnij.*wiek|Do pełnej interpretacji|Pełna interpretacja jest ograniczona/);
    await openDetails(page); await expect(details(page).locator('[aria-current="true"]')).toHaveCount(0);
  }
  await restore(page, { age: '5', spotDiureticUse: true, spotKnownCKD: true });
  const childWithFacts = await expectResult(page, { raw: 1 / 7, context: 'child', band: null });
  expect(childWithFacts.knownFacts).toMatchObject({ diureticUse: true, knownCKD: true });
  expect(childWithFacts.referenceAvailable).toBe(false);
  await expect(card(page)).not.toContainText('Progi pomocnicze w AKI (dorośli)');
  await expect(card(page)).toContainText('Brak uniwersalnej normy');
  await restore(page, { age: '18' }); await expectResult(page, { raw: 1 / 7 });
});

test('FENa: surowy zapis 0,99 / 1,99 / 0,01% i historia zachowują ocenę z dnia badania', async ({ page }) => {
  await openCalculator(page);
  const expected = [];
  for (const [index, [sodium, raw, band]] of [['138.6', 0.99, 'low'], ['278.6', 1.99, 'middle'], ['1.4', 0.01, 'low']].entries()) {
    await restore(page, { U_Na_spot: sodium }); const result = await expectResult(page, { raw, band });
    const saved = await captureSave(page, `2026-10-${25 + index}`);
    expect(saved.outcome).toMatchObject({ ok: true, saved: 1 }); expect(saved.vaultLocked).toBe(true);
    expect(saved.notes).toEqual(saved.rawNotes); expect(saved.points).toHaveLength(1);
    expect(saved.points[0]).toMatchObject({ valueNum: raw, unit: '%', outOfRange: null, norm: '' });
    expect(saved.notes[0].labResult).toMatchObject({ valueNum: raw, unit: '%' });
    expected.push(result);
  }
  await restore(page, { age: '5', U_Na_spot: '100', spotDiureticUse: true, spotKnownCKD: true });
  const series = await page.evaluate(() => {
    const engine = window.VildaClcrFena;
    window.VildaClcrFena = { evaluate: () => { throw new Error('Nie wolno przeliczać zapisanej oceny'); } };
    try { return window.ClcrVisitSave.buildSeriesFromNotes(window.__fenaSyntheticNotes, { formulaId: 'FENa_spot' }); }
    finally { window.VildaClcrFena = engine; }
  });
  const points = series.flatMap(item => item.points).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  expect(points).toHaveLength(3); expect(points.map(point => point.valueNum)).toEqual([0.99, 1.99, 0.01]);
  expect(points.map(point => point.outOfRange)).toEqual([null, null, null]);
  for (const [index, point] of points.entries()) expect(point.fenaAssessment).toMatchObject(expected[index]);
  const historical = await page.evaluate(() => {
    const original = window.__fenaSyntheticNotes[0];
    const legacy = { ...original, clinicalDateISO: '2026-10-01', body: 'Kalkulator klirensu · clcr:FENa_spot',
      labResult: { ...original.labResult, value: '2,2', valueNum: 2.2, norm: 'dawny opis bez kontekstu' } };
    const edited = { ...original, clinicalDateISO: '2026-10-02',
      labResult: { ...original.labResult, value: '0,5', valueNum: 0.5 } };
    const engine = window.VildaClcrFena;
    window.VildaClcrFena = { evaluate: () => { throw new Error('Nie wolno odtwarzać brakującego kontekstu z dzisiejszych danych'); } };
    try { return window.ClcrVisitSave.buildSeriesFromNotes([legacy, edited], { formulaId: 'FENa_spot' }).flatMap(item => item.points); }
    finally { window.VildaClcrFena = engine; }
  });
  expect(historical.map(point => point.valueNum)).toEqual([2.2, 0.5]);
  for (const point of historical) {
    expect(point.norm).toBe(''); expect(point.outOfRange).toBeNull(); expect(point.fenaAssessment).toBeUndefined();
  }
});

test('FENa: niepełna i preserved-only sesja nie miesza starych stężeń ani znanych faktów', async ({ page }) => {
  await openCalculator(page); await restore(page, { spotDiureticUse: true, spotKnownCKD: true, spotPairedChemistry: true, ui_spotPairedChemistry_answer: 'yes' });
  const selected = { currentVersion: 'spot', formulaPicker: 'FENa_spot', age: '45' };
  await applySession(page, { version: 2, currentVersion: 'spot', selectedFormula: 'FENa_spot', inputs: { ...selected, U_Na_spot: '20' } });
  await expect(page.locator('#U_Na_spot')).toHaveValue('20');
  for (const id of ['S_Na_spot', 'Ucr_spot', 'Scr_spot']) await expect(page.locator('#' + id)).toHaveValue('');
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => [document.getElementById('spotDiureticUse').checked, document.getElementById('spotKnownCKD').checked,
    document.getElementById('spotPairedChemistry').checked])).toEqual([false, false, false]);
  await applySession(page, { version: 2, currentVersion: 'spot', selectedFormula: 'FENa_spot', inputs: selected,
    preservedInputs: { U_Na_spot: '20', S_Na_spot: '140', Ucr_spot: '100', Ucr_spot_unit: 'mg/dl', Scr_spot: '1', Scr_spot_unit: 'mg/dl' } });
  const restored = await expectResult(page, { raw: 1 / 7 });
  expect(restored.sample).toMatchObject({ sameUrineSpecimen: 'assumed', pairedSameTime: 'assumed' });
  await applySession(page, { version: 2, currentVersion: 'spot', selectedFormula: 'FENa_spot', inputs: { ...selected, Scr_spot: '' },
    preservedInputs: { U_Na_spot: '20', S_Na_spot: '140', Ucr_spot: '100', Scr_spot: '1' } });
  await expect(page.locator('#Scr_spot')).toHaveValue(''); await expect(card(page)).toHaveCount(0);
});

for (const issue of ['different-time', 'different-urine']) {
  test(`FENa: znany problem ${issue} unieważnia wspólne potwierdzenie FEK i zachowuje właściwy kontekst UAG`, async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await openCalculator(page);
    await restore(page, { U_K_spot: '25', S_K_spot: '4', U_Cl_spot: '30', FENa_sample_status: issue });
    await expect(card(page)).toHaveCount(0);
    await openSampleDetails(page); await kliknij(page.locator('#fenaCorrectSampleIssue'));
    expect((await expectResult(page, { raw: 1 / 7 })).sample)
      .toMatchObject({ sameUrineSpecimen: 'confirmed', pairedSameTime: 'confirmed' });
    await page.locator('#ui_fena_sample_issue').selectOption(issue);
    await expect(card(page)).toHaveCount(0);
    const shared = await page.evaluate(() => ({
      paired: document.getElementById('spotPairedChemistry').checked,
      same: document.getElementById('spotSameSpecimen').checked,
      vault: { ...window.__vildaClcrVersionValueVault },
    }));
    expect(shared.paired).toBe(false);
    expect(shared.vault).toMatchObject({ spotPairedChemistry: false, ui_spotPairedChemistry_answer: 'no' });
    expect(shared.same).toBe(issue === 'different-time');
    expect(shared.vault.ui_spotSameSpecimen_answer).toBe(issue === 'different-time' ? 'yes' : 'no');
    const choose = async formulaId => {
      expect(await page.evaluate(id => window.ClcrUiWorkflow.selectFormula(id), formulaId)).toBe(true);
      await page.waitForFunction(id => window.ClcrUiWorkflow.state.activeFormulaId === id && window.clcrIsResetting !== true, formulaId);
    };
    await choose('FEK_spot');
    await expect(page.locator('#clcrResultReport [data-clcr-series="FEK_spot"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.canComputeFormula('FEK_spot'))).toBe(false);
    expect(await page.evaluate(() => window.ClcrUiWorkflow.getFormulaReadiness('FEK_spot').valueReady)).toBe(false);
    expect(await page.evaluate(() => window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'FEK_spot' }))).toEqual([]);
    await choose('FENa_spot'); await expect(card(page)).toHaveCount(0);
    await choose('AGu_spot');
    const uag = page.locator('#clcrResultReport [data-clcr-series="AGu_spot"]');
    if (issue === 'different-time') {
      await expect(uag).toBeVisible();
      expect(Number(await uag.getAttribute('data-clcr-value'))).toBe(15);
      expect(await page.evaluate(() => window.canComputeFormula('AGu_spot'))).toBe(true);
    } else {
      await expect(uag).toHaveCount(0);
      expect(await page.evaluate(() => window.canComputeFormula('AGu_spot'))).toBe(false);
    }
    await choose('FENa_spot'); await expect(card(page)).toHaveCount(0);
    await openSampleDetails(page); await kliknij(page.locator('#fenaCorrectSampleIssue'));
    await expectResult(page, { raw: 1 / 7 });
    await choose('FEK_spot');
    const corrected = page.locator('#clcrResultReport [data-clcr-series="FEK_spot"]');
    await expect(corrected).toBeVisible();
    expect(Number(await corrected.getAttribute('data-clcr-value'))).toBe(6.25);
    expect(errors).toEqual([]);
  });
}

for (const issue of ['different-time', 'different-urine']) {
  test(`FENa: problem ${issue} unieważnia dawne potwierdzenie protokołu TmP/GFR`, async ({ page }) => {
    await openCalculator(page);
    expect(await page.evaluate(inputs => window.applyClcrSessionSnapshot({
      version: 2, currentVersion: 'spot', selectedFormula: 'TMP_GFR', inputs: {
        ...inputs, formulaPicker: 'TMP_GFR', spotSampleKind: 'secondMorning',
        tmpOvernightFasting: true, ui_tmpOvernightFasting_answer: 'yes',
        tmpPairedSameTime: true, ui_tmpPairedSameTime_answer: 'yes',
        U_PO4_spot: '10', U_PO4_spot_unit: 'mmol/L', S_PO4_spot: '1', S_PO4_spot_unit: 'mmol/L',
      },
    }, { source: 'e2e-fena-tmp-shared-sample-fictional-only', update: true, dispatchEvents: false, preserveAcrossVersions: true }), base)).toBe(true);
    await page.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'TMP_GFR' && window.clcrIsResetting !== true);
    const tmpCard = page.locator('#clcrResultReport [data-clcr-series="TMP_GFR"]');
    await expect(tmpCard).toBeVisible();
    expect(await page.evaluate(() => window.canComputeFormula('TMP_GFR'))).toBe(true);
    const choose = async formulaId => {
      expect(await page.evaluate(id => window.ClcrUiWorkflow.selectFormula(id), formulaId)).toBe(true);
      await page.waitForFunction(id => window.ClcrUiWorkflow.state.activeFormulaId === id && window.clcrIsResetting !== true, formulaId);
    };
    await choose('FENa_spot'); await expectResult(page, { raw: 1 / 7 });
    await openSampleDetails(page); await page.locator('#ui_fena_sample_issue').selectOption(issue);
    await expect(card(page)).toHaveCount(0);
    const knownTmp = await page.evaluate(() => ({
      paired: document.getElementById('tmpPairedSameTime').checked,
      vaultAnswer: window.__vildaClcrVersionValueVault?.ui_tmpPairedSameTime_answer,
      effectivePairing: window.VildaClcrTmpGfr.readInputFromDocument(document).pairedSameTime,
    }));
    // The routine tri-state control is retired; its previously recorded fact
    // remains authoritative in the value vault and the production engine.
    expect(knownTmp).toEqual({ paired: false, vaultAnswer: issue === 'different-time' ? 'no' : 'unknown', effectivePairing: 'different' });
    await choose('TMP_GFR'); await expect(tmpCard).toHaveCount(0);
    expect(await page.evaluate(() => window.canComputeFormula('TMP_GFR'))).toBe(false);
    expect(await page.evaluate(() => window.ClcrUiWorkflow.getFormulaReadiness('TMP_GFR').valueReady)).toBe(false);
    expect(await page.evaluate(() => window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'TMP_GFR' }))).toEqual([]);
    await choose('FENa_spot'); await openSampleDetails(page);
    await kliknij(page.locator('#fenaCorrectSampleIssue')); await expectResult(page, { raw: 1 / 7 });
    await choose('TMP_GFR');
    await expect(page.locator('#tmpPairedSameTime')).not.toBeChecked();
    await expect(page.locator('#ui_tmpPairedSameTime_answer')).toBeHidden();
    if (issue === 'different-time') {
      // An explicit negative TmP/GFR timing fact still wins over the shared
      // FE correction. The retired routine questionnaire is not a way out.
      await expect(tmpCard).toHaveCount(0);
      expect(await page.evaluate(() => window.VildaClcrTmpGfr.readInputFromDocument(document).pairedSameTime)).toBe('different');
      await expect(page.locator('.tmp-gfr-known-sample-fact')).toContainText('Wyczyść dane Klirensu');
      for (const [id, value] of Object.entries({ U_PO4_spot: '10', S_PO4_spot: '1', Ucr_spot: '100', Scr_spot: '1' })) {
        await expect(page.locator('#' + id)).toHaveValue(value);
      }
      // Clearing starts a NEW measurement: it must remove the concentrations
      // as well as the old sample facts, rather than certify the old sample.
      await kliknij(page.locator('#clearBtn'));
      await page.waitForFunction(() => window.clcrIsResetting !== true);
      for (const id of ['U_PO4_spot', 'S_PO4_spot', 'Ucr_spot', 'Scr_spot']) await expect(page.locator('#' + id)).toHaveValue('');
      await expect(tmpCard).toHaveCount(0);
      expect(await page.evaluate(() => window.VildaClcrTmpGfr.readInputFromDocument(document))).toMatchObject({ pairedSameTime: 'assumed', sameUrineSpecimen: 'assumed' });
      await page.locator('#U_PO4_spot_unit').selectOption('mmol/L');
      await page.locator('#S_PO4_spot_unit').selectOption('mmol/L');
      await page.locator('#Ucr_spot_unit').selectOption('mg/dl');
      await page.locator('#Scr_spot_unit').selectOption('mg/dl');
      for (const [id, value] of Object.entries({ U_PO4_spot: '10', S_PO4_spot: '1', Ucr_spot: '100', Scr_spot: '1' })) {
        await page.locator('#' + id).fill(value);
      }
    } else {
      // Correcting the shared urine mismatch removes that known problem.
      // An unanswered independent TMP checkbox is no longer a numeric gate;
      // the simplified form discloses the remaining sampling assumptions.
      expect(await page.evaluate(() => window.__vildaClcrVersionValueVault.ui_tmpPairedSameTime_answer)).toBe('unknown');
      expect(await page.evaluate(() => window.VildaClcrTmpGfr.readInputFromDocument(document))).toMatchObject({ pairedSameTime: 'confirmed', sameUrineSpecimen: 'confirmed' });
    }
    await expect(tmpCard).toBeVisible();
    expect(await page.evaluate(() => window.canComputeFormula('TMP_GFR'))).toBe(true);
    expect(Number(await tmpCard.getAttribute('data-clcr-value'))).toBeCloseTo(0.27 / 0.28, 12);
  });
}
