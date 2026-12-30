import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad } from '../support/uklad-czekanie.mjs';
import { enterGuest, installMemoryVault, memory, saveVisible } from '../support/klirens-patient-record.mjs';
import { showClcrResults, expectClcrOutsideNotes } from '../support/badania-klirens.mjs';
import { applySession, card, choose, chooseNativeUnit, details, expectBlocked, expectResult, openCalculator, restore } from '../support/klirens-cit-dzm-browser.mjs';

async function geometry(page, width) {
  await czekajNaUstabilizowanyUklad(page);
  const result = await page.evaluate(() => {
    const box = selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return { x: r.x, width: r.width, top: r.top + scrollY, bottom: r.bottom + scrollY };
    };
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      form: box('#clcrForm'), active: box('#clcrActivePanel'), input: box('#citDzmInputCard'), clear: box('#clearBtn'), report: box('#clcrResultReport'),
      controls: [...document.querySelectorAll('#citDzmInputCard input,#citDzmInputCard select,#citDzmInputCard button')].filter(node => node.checkVisibility()).map(node => ({
        id: node.id || node.textContent.trim(), font: parseFloat(getComputedStyle(node).fontSize),
        height: node.getBoundingClientRect().height, left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right,
      })),
    };
  });
  expect(result.overflow).toBeLessThanOrEqual(1);
  expect(Math.abs(result.form.width - result.input.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(result.clear.width - result.input.width)).toBeLessThanOrEqual(1);
  expect(result.clear.top - result.input.bottom).toBeGreaterThanOrEqual(15);
  if (width < 980) expect(result.report.top - result.clear.bottom).toBeGreaterThanOrEqual(20);
  else {
    expect(Math.abs(result.active.top - result.report.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(result.active.width - result.report.width)).toBeLessThanOrEqual(1);
  }
  for (const control of result.controls) {
    expect(control.font, control.id).toBeGreaterThanOrEqual(16);
    expect(control.height, control.id).toBeGreaterThanOrEqual(48);
    expect(control.left, control.id).toBeGreaterThanOrEqual(0);
    expect(control.right, control.id).toBeLessThanOrEqual(width + 1);
  }
  return result;
}

function sameWidths(before, after) {
  for (const key of ['form', 'input', 'clear', 'report']) {
    expect(Math.abs(before[key].width - after[key].width), key).toBeLessThanOrEqual(0.5);
    expect(Math.abs(before[key].x - after[key].x), key).toBeLessThanOrEqual(0.5);
  }
}

for (const width of [1440, 390, 320]) {
  test(`Cit DZM: dwa pomiary, jeden wynik i stały układ ${width}px`, async ({ page }, testInfo) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await openCalculator(page, width);
    await restore(page, { CITDZM_concentration: '', CITDZM_volume: '' });
    await expectBlocked(page);
    for (const id of ['U_Cit', 'V24', 'weight', 'height', 'age', 'stoneTwoCollectionsConfirmed']) await expect(page.locator('#' + id)).toBeHidden();
    await expect(page.locator('#CITDZM_collectionHours')).toHaveValue('24');
    const initial = await geometry(page, width);
    await page.locator('#CITDZM_concentration').fill('1.5');
    await page.locator('#CITDZM_volume').fill('1000');
    await expectResult(page, { raw: 1.5, outOfRange: false });
    await expect(page.locator('#citDzmInputCard')).toContainText('2/2');
    await expect(page.locator('#clcrDataCompletion')).toBeHidden();
    sameWidths(initial, await geometry(page, width));
    await page.locator('[data-cit-dzm-mode="reported"]').click();
    await page.locator('#CITDZM_reportedValue').fill('0.6');
    await expectResult(page, { raw: 0.6 });
    await expect(page.locator('#citDzmInputCard')).toContainText('1/1');
    const colors = await card(page).evaluate(node => ({
      value: getComputedStyle(node.querySelector('.clcr-result-value')).color,
      reference: getComputedStyle(node.querySelector('.cit-dzm-reference-value')).color,
      unit: getComputedStyle(node.querySelector('.cit-dzm-reference-unit')).color,
    }));
    expect(colors.value).not.toBe(colors.reference);
    expect(colors.reference).toBe(colors.unit);
    sameWidths(initial, await geometry(page, width));
    await details(page).locator('summary').click();
    sameWidths(initial, await geometry(page, width));
    const shot = testInfo.outputPath(`cit-dzm-${width}.png`);
    await page.locator('#clcrWorkspace').screenshot({ path: shot });
    await testInfo.attach(`cit-dzm-${width}`, { path: shot, contentType: 'image/png' });
    await page.locator('#clearBtn').click();
    await page.waitForFunction(() => window.clcrIsResetting !== true);
    await expect(page.locator('#formulaPicker')).toHaveValue('Cit_mgkg');
    await expect(page.locator('#CITDZM_concentration')).toHaveValue('');
    await expect(page.locator('#CITDZM_reportedValue')).toHaveValue('');
    await expect(page.locator('#CITDZM_collectionHours')).toHaveValue('24');
    await expect(page.locator('#age')).toHaveValue('10');
    await expectBlocked(page);
    sameWidths(initial, await geometry(page, width));
    expect(errors).toEqual([]);
  });
}

test('Cit DZM: czas inny niż 24h i znana niepełna zbiórka zachowują swoje znaczenie', async ({ page }) => {
  await openCalculator(page);
  await restore(page, { CITDZM_collectionHours: '12', CITDZM_collectionSource: 'hours' });
  await expectResult(page, { raw: 1.6, reference: false, outOfRange: null });
  await page.locator('[data-cit-dzm-mode="reported"]').click();
  await page.locator('#CITDZM_reportedValue').fill('0.8');
  await expectResult(page, { raw: 0.8, reference: false, outOfRange: null });
  for (const CITDZM_collectionHours of ['0', '-1', 'abc']) {
    await restore(page, { CITDZM_collectionHours }); await expectBlocked(page);
  }
  for (const CITDZM_inputMode of ['concentration', 'reported']) {
    await restore(page, { CITDZM_inputMode, CITDZM_reportedValue: '0.8', Cl24CollectionProblem: true });
    await expectBlocked(page);
    await expect(page.locator('#clcrResultReport')).toContainText(/niepełn/i);
  }
  await page.locator('#clearBtn').click();
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await expect(page.locator('#Cl24CollectionProblem')).not.toBeChecked();
  await page.locator('[data-cit-dzm-mode="concentration"]').click();
  await page.locator('#CITDZM_concentration').fill('0.8'); await page.locator('#CITDZM_volume').fill('1000');
  await expectResult(page);
});

test('Cit DZM: stan sesji i przełączanie formuł zachowują ilość, nowy pacjent nie dziedziczy wyniku', async ({ page }) => {
  await openCalculator(page); await page.waitForFunction(() => !window.VildaPersistence?.isAutosaveSuppressed?.());
  await restore(page); await chooseNativeUnit(page, '#CITDZM_volumeUnit', 'L');
  const conversions = await page.locator('#CITDZM_unitConversions').inputValue();
  await choose(page, 'Ox_mgkg'); await choose(page, 'Cit_mgkg');
  await expectResult(page);
  await expect(page.locator('#CITDZM_unitConversions')).toHaveValue(conversions);
  await expect.poll(() => page.evaluate(() => {
    const saved = window.VildaPersistence?.readClcrSession?.() || JSON.parse(sessionStorage.getItem('vildaClcrSessionV1') || 'null');
    return saved?.inputs?.CITDZM_volumeUnit;
  })).toBe('L');
  await page.reload({ waitUntil: 'domcontentloaded' }); await enterGuest(page, { calculator: true });
  await expect(page.locator('#CITDZM_volumeUnit')).toHaveValue('L'); await expectResult(page);
  await applySession(page, { version: 2, currentVersion: 'pro', selectedFormula: 'Cit_mgkg', inputs: { age: '12', sex: 'M' } });
  await expectBlocked(page);
  await expect(page.locator('#CITDZM_concentration')).toHaveValue('');
  await expect(page.locator('#CITDZM_unitConversions')).toHaveValue('');
});

test('Cit DZM: edycja i usunięcie dotyczą jednego pomiaru, Notatki pozostają czytelne', async ({ page }) => {
  await openCalculator(page); await installMemoryVault(page); await restore(page);
  const [first] = await saveVisible(page, '2026-10-24');
  await restore(page, { CITDZM_inputMode: 'reported', CITDZM_reportedValue: '1.5' });
  const [sibling] = await saveVisible(page, '2026-10-25');
  await page.locator('#clcrOpenBadaniaBtn').click(); await showClcrResults(page, 'table');
  // P-KLIRENS-NOTATKI: wynik Klirensu nie ma karty w Notatkach; zostaje linia z liczbą wyników i brak zapisu technicznego.
  await expectClcrOutsideNotes(page, 2);
  await page.evaluate(note => window.ClcrResultDetails.open({ patientId: note.patientId, noteId: note.id }), first);
  await page.locator('#editMeasurement').click(); await page.locator('#editField-CITDZM_concentration').fill('1.4');
  await page.locator('#saveEditedMeasurement').click(); await expect(page.locator('#editDialog')).toBeHidden();
  let stored = await memory(page);
  expect(stored.notes.find(note => note.id === first.id).labResult.valueNum).toBe(1.4);
  expect(stored.notes.find(note => note.id === sibling.id)).toEqual(sibling);
  await page.locator('#deleteMeasurement').click(); await page.locator('#confirmDeleteMeasurement').click();
  await expect(page.locator('#detailsDialog')).toBeHidden(); stored = await memory(page);
  expect(stored.notes).toEqual([sibling]); expect(stored.originalsLocked).toBe(true);
});

test('Cit DZM: dorosła granica zależy od płci, równość jest nieobniżona, a wysoki wynik nie dostaje sztucznego alarmu', async ({ page }) => {
  await openCalculator(page);
  for (const sample of [
    { sex: 'M', value: '1.7', outside: false },
    { sex: 'F', value: '1.7', outside: true },
    { sex: 'F', value: '1.9', outside: false },
    { sex: 'M', value: '5', outside: false },
  ]) {
    await restore(page, { age: '40', sex: sample.sex, weight: '', height: '', CITDZM_inputMode: 'reported', CITDZM_reportedValue: sample.value });
    const result = await expectResult(page, { raw: Number(sample.value), outOfRange: sample.outside });
    expect(result.reference.operator).toBe('≥');
    expect(result.reference.lower).toBe(sample.sex === 'M' ? 1.7 : 1.9);
    expect(result.tone).toBe(sample.outside ? 'warning' : 'normal');
  }
});

test('Cit DZM: edytor pozwala zmienić tryb, jednostki i postać bez podmiany danych pacjenta z dnia zapisu', async ({ page }) => {
  await openCalculator(page); await installMemoryVault(page); await restore(page);
  const [original] = await saveVisible(page, '2026-10-24');
  await restore(page, { age: '40', sex: 'M', weight: '90', height: '180' });
  await page.evaluate(pid => window.VildaAuthUI.showPatientCard(pid, null, null, { activeTab: 'lab' }), original.patientId); await showClcrResults(page, 'table');
  await page.evaluate(note => window.ClcrResultDetails.open({ patientId: note.patientId, noteId: note.id }), original);
  await page.locator('#editMeasurement').click();
  for (const id of ['inputMode', 'concentrationUnit', 'volumeUnit', 'reportingEntity']) await expect(page.locator('#editField-CITDZM_' + id)).toBeVisible();
  await expect(page.locator('#editField-CITDZM_concentrationUnit')).toHaveValue('mmol/L');
  await page.locator('#editField-CITDZM_inputMode').selectOption('reported');
  await expect(page.locator('#editField-CITDZM_concentration')).toHaveCount(0);
  await expect(page.locator('#editField-CITDZM_reportedUnit')).toBeVisible();
  await page.locator('#editField-CITDZM_reportedValue').fill('400');
  await page.locator('#editField-CITDZM_reportedUnit').selectOption('mg/24h');
  await page.locator('#editField-CITDZM_reportingEntity').selectOption('citric_acid');
  await page.locator('#editDate').fill('2026-11-01');
  await page.locator('#saveEditedMeasurement').click();
  await expect(page.locator('#editDialog')).toBeHidden();
  const edited = (await memory(page)).notes.find(note => note.id === original.id);
  expect(edited.labResult).toMatchObject({ valueNum: 400, unit: 'mg/24 h' });
  expect(edited.clinicalDateISO).toBe('2026-11-01');
  const snapshot = await page.evaluate(note => window.ClcrCitDzmPersistence.savedAssessment(note), edited);
  expect(snapshot).toMatchObject({ outOfRange: false, reportingBasis: 'citric-acid', input: { mode: 'reported', sex: 'F' } });
  expect(Number(snapshot.input.ageYears)).toBe(10); expect(Number(snapshot.input.weightKg)).toBe(30); expect(Number(snapshot.input.heightCm)).toBe(140);
  expect(snapshot.reference.lower).toBeCloseTo(191.92332725557807, 10);
  expect((await memory(page)).originalsLocked).toBe(true);
});

