import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, kliknij } from '../support/uklad-czekanie.mjs';
import { installMemoryVault, memory, saveVisible } from '../support/klirens-patient-record.mjs';
import { applySession, base, card, choose, collect, details, ELECTROLYTES, expectBlocked, expectResult, inputCard, openCalculator, restore } from '../support/klirens-serum-anion-gap-browser.mjs';

async function geometry(page, width) {
  await czekajNaUstabilizowanyUklad(page);
  const measured = await page.evaluate(() => {
    const box = selector => {
      const node = document.querySelector(selector);
      if (!node?.checkVisibility()) return null;
      const r = node.getBoundingClientRect();
      return { x: r.x, right: r.right, width: r.width, top: r.top + scrollY, bottom: r.bottom + scrollY };
    };
    const card = document.querySelector('.ags-result-card');
    const valueUnit = card?.querySelector('.clcr-result-unit');
    const referenceUnit = card?.querySelector('.ags-reference-unit');
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      form: box('#clcrForm'), input: box('#agsInputCard'), active: box('#clcrActivePanel'),
      clear: box('#clearBtn'), report: box('#clcrResultReport'),
      controls: [...document.querySelectorAll('#agsInputCard input,#agsInputCard select')].filter(node => node.checkVisibility()).map(node => ({
        id: node.id, font: parseFloat(getComputedStyle(node).fontSize), height: node.getBoundingClientRect().height,
      })),
      units: valueUnit && referenceUnit ? {
        valueTop: valueUnit.getBoundingClientRect().top, referenceTop: referenceUnit.getBoundingClientRect().top,
        valueColor: getComputedStyle(valueUnit).color, referenceColor: getComputedStyle(referenceUnit).color,
      } : null,
    };
  });
  expect(measured.overflow).toBeLessThanOrEqual(1);
  for (const control of measured.controls) {
    expect(control.font, control.id).toBeGreaterThanOrEqual(16);
    expect(control.height, control.id).toBeGreaterThanOrEqual(48);
  }
  expect(Math.abs(measured.form.width - measured.input.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(measured.clear.width - measured.input.width)).toBeLessThanOrEqual(1);
  if (width < 980) expect(measured.report.top - measured.clear.bottom).toBeGreaterThanOrEqual(20);
  else {
    expect(Math.abs(measured.report.top - measured.active.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(measured.report.width - measured.active.width)).toBeLessThanOrEqual(1);
  }
  if (measured.units) expect(Math.abs(measured.units.valueTop - measured.units.referenceTop)).toBeLessThanOrEqual(1);
  return measured;
}

function sameWidths(before, after) {
  for (const key of ['form', 'input', 'clear', 'report']) {
    expect(Math.abs(before[key].width - after[key].width), key).toBeLessThanOrEqual(.5);
    expect(Math.abs(before[key].x - after[key].x), key).toBeLessThanOrEqual(.5);
  }
}

for (const width of [1440, 390, 320]) {
  test(`AG surowicy ${width}px: trzy pola, jeden wynik i stały układ także z albuminą`, async ({ page }, testInfo) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await openCalculator(page, width);
    await restore(page, { S_Na: '', S_Cl: '', S_HCO3: '' });
    await expect(page.locator('#agsRequiredCount')).toHaveText('0/3');
    await expect(inputCard(page).locator('input:visible')).toHaveCount(3);
    await expect(inputCard(page).locator('select:visible')).toHaveCount(0);
    for (const id of ['age', 'sex', 'weight', 'height', 'S_K', 'S_Albumin']) await expect(page.locator('#' + id)).toBeHidden();
    const initial = await geometry(page, width);
    for (const id of ELECTROLYTES) await page.locator('#' + id).fill(base[id]);
    await expectResult(page);
    await expect(page.locator('#agsRequiredCount')).toHaveText('3/3');
    await expect(card(page)).toContainText('Norma dla wieku');
    await expect(card(page)).toContainText('7–15');
    await expect(card(page)).not.toContainText(/Pełna interpretacja jest ograniczona|Do pełnej interpretacji/);
    const high = await geometry(page, width);
    expect(high.units).not.toBeNull();
    expect(high.units.referenceColor).not.toBe(high.units.valueColor);
    sameWidths(initial, high);
    for (const [chloride, raw, assessment, tone] of [['110', 12, 'normal', 'normal'], ['118', 4, 'low', 'warn'], ['122', 0, 'low', 'warn'], ['122.04', -.04, 'low', 'warn']]) {
      await page.locator('#S_Cl').fill(chloride);
      await expectResult(page, { raw, assessment, tone });
      sameWidths(initial, await geometry(page, width));
    }
    await kliknij(details(page).locator(':scope > summary'));
    await expect(details(page)).toContainText(/Mayo|Figge/);
    sameWidths(initial, await geometry(page, width));
    await page.locator('#S_Na').fill('1234567890123456789012345');
    await page.locator('#S_Cl').fill('0'); await page.locator('#S_HCO3').fill('0');
    await expect(card(page)).toBeVisible();
    await expect(card(page)).toHaveAttribute('data-clcr-display-value', /^≈/);
    sameWidths(initial, await geometry(page, width));
    await restore(page, { AGS_albuminEnabled: true, S_Albumin: '20' });
    await expectResult(page);
    await expect(page.locator('#S_Albumin')).toBeVisible();
    sameWidths(initial, await geometry(page, width));
    await page.locator('#S_Albumin').fill('-1');
    await expectResult(page, { saveable: false });
    await expect(page.locator('#agsAlbuminError')).toBeVisible();
    sameWidths(initial, await geometry(page, width));
    await restore(page);
    await expectResult(page);
    const screenshot = testInfo.outputPath(`ags-${width}-production.png`);
    await page.screenshot({ path: screenshot, fullPage: true });
    await testInfo.attach(`ags-${width}-production`, { path: screenshot, contentType: 'image/png' });
    const workspace = testInfo.outputPath(`ags-${width}-workspace.png`);
    await page.locator('#clcrWorkspace').screenshot({ path: workspace });
    await testInfo.attach(`ags-${width}-workspace`, { path: workspace, contentType: 'image/png' });
    await kliknij(page.locator('#clearBtn'));
    await page.waitForFunction(() => window.clcrIsResetting !== true);
    await expectBlocked(page);
    await expect(page.locator('#agsRequiredCount')).toHaveText('0/3');
    await expect(page.locator('#AGS_albuminEnabled')).not.toBeChecked();
    await expect(page.locator('#S_Albumin')).toHaveValue('');
    sameWidths(initial, await geometry(page, width));
    expect(errors).toEqual([]);
  });
}

test('AG surowicy: norma zaczyna się od 7 lat, brak wieku i młodszy wiek zachowują neutralną liczbę', async ({ page }) => {
  await openCalculator(page);
  // The shared age model accepts a month component from 0 to 11; 6y12m is
  // invalid evidence, not an alternative encoding of the seventh birthday.
  for (const [age, ageMonths] of [['', ''], ['0', ''], ['3', ''], ['6.999999', ''], ['6', '11'], ['6', '12']]) {
    await restore(page, { age, ageMonths });
    const result = await expectResult(page, { assessment: 'unassessed', tone: 'neutral' });
    expect(result.outOfRange).toBe(null);
    const points = await collect(page); expect(points[0].norm).toBe('');
    await expect(card(page)).not.toContainText('7–15');
    await expect(card(page)).not.toContainText(/Podwyższona luka|AG w przyjętej normie/);
  }
  for (const [age, months] of [['7', ''], ['7', '1'], ['17', ''], ['80', '']]) {
    await restore(page, { age, ageMonths: months });
    const result = await expectResult(page);
    expect(result.outOfRange).toBe(true);
    await expect(card(page)).toContainText('7–15');
  }
});

test('AG surowicy: albumina jest opcjonalna, jednostki i korekcja mają znak, błąd nie ukrywa podstawowego AG', async ({ page }) => {
  await openCalculator(page);
  await restore(page, { S_Cl: '104', S_HCO3: '24' });
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal' });
  await page.locator('#agsAlbuminToggle').click();
  await expect(page.locator('#agsAlbuminToggle')).toHaveAttribute('aria-expanded', 'true');
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal' });
  await expect(page.locator('#agsRequiredCount')).toHaveText('3/3');
  for (const [unit, value, corrected] of [['g/L', '20', '17'], ['g/dL', '2', '17'], ['g/L', '50', '9,5']]) {
    await page.locator('#S_Albumin_unit').selectOption(unit); await page.locator('#S_Albumin').fill(value);
    await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal' });
    await expect(card(page).locator('.ags-correction-row')).toContainText(corrected);
    expect(await collect(page)).toHaveLength(1);
  }
  await page.locator('#S_Albumin').fill('20'); await page.locator('#S_Albumin_unit').selectOption('g/dL');
  await expect(page.locator('#S_Albumin')).toHaveValue('20');
  await expect(card(page).locator('.ags-correction-row')).toContainText(/[-−]28/);
  await page.locator('#S_Albumin').fill('-1');
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal', saveable: false });
  await page.locator('#agsAlbuminToggle').click();
  await expect(page.locator('#S_Albumin')).toHaveValue('-1');
  await expect(page.locator('#S_Albumin')).toBeHidden();
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal' });
  await expect(card(page).locator('.ags-correction-row')).toHaveCount(0);
  await page.locator('#agsAlbuminToggle').click();
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal', saveable: false });
  await page.locator('#S_Albumin').fill('');
  await expectResult(page, { raw: 12, assessment: 'normal', tone: 'normal' });
  await restore(page, { age: '3', AGS_albuminEnabled: true, S_Albumin: '20' });
  await expectResult(page, { assessment: 'unassessed', tone: 'neutral' });
  await expect(card(page).locator('.ags-correction-row')).toContainText('27');
  await expect(card(page)).not.toContainText('Norma powyżej');
});

test('AG surowicy: edytor odrzuca nieprawidłowe stężenia i albuminę bez utraty ID lub zamrożonego wieku', async ({ page }) => {
  await openCalculator(page); await installMemoryVault(page);
  await restore(page, { AGS_albuminEnabled: true, S_Albumin: '20' });
  await expectResult(page, { guest: false });
  const [original] = await saveVisible(page, '2026-11-03');
  await restore(page, { age: '3' });
  await page.evaluate(note => window.ClcrResultDetails.open({ patientId: note.patientId, noteId: note.id }), original);
  await page.locator('#editMeasurement').click();
  for (const id of ELECTROLYTES) await expect(page.locator('#editField-' + id)).toHaveValue(base[id]);
  for (const invalid of ['-1', '0x10', '<1', '1e309']) {
    await page.locator('#editField-S_Na').fill(invalid);
    await page.locator('#saveEditedMeasurement').click();
    await expect(page.locator('#editError')).toBeVisible();
    expect((await memory(page)).updates).toHaveLength(0);
  }
  await page.locator('#editField-S_Na').fill('140');
  await page.locator('#editField-S_Albumin').fill('-1');
  await page.locator('#saveEditedMeasurement').click();
  await expect(page.locator('#editError')).toBeVisible();
  expect((await memory(page)).updates).toHaveLength(0);
  await page.locator('#editField-S_Albumin').fill('');
  await page.locator('#editField-S_Cl').fill('122');
  await page.locator('#saveEditedMeasurement').click();
  await expect(page.locator('#editDialog')).toBeHidden();
  const stored = await memory(page), edited = stored.notes.find(note => note.id === original.id);
  expect(stored.notes).toHaveLength(1); expect(stored.updates).toHaveLength(1);
  expect(edited.labResult.valueNum).toBe(0);
  expect(edited.labResult.norm).toContain('7');
  expect(edited.labResult.norm).toContain('15');
  expect(stored.originalsLocked).toBe(true);
});

test('AG surowicy: odtworzenie nie pożycza brakujących pól, przełączanie zachowuje przecinek i przywraca typy', async ({ page }) => {
  await openCalculator(page); await restore(page, { S_Na: '140,04', S_Cl: '116', S_HCO3: '24', AGS_albuminEnabled: true, S_Albumin: '20' });
  await expectResult(page, { raw: .04, assessment: 'low', tone: 'warn' });
  await choose(page, 'ACR'); await choose(page, 'AGs');
  await expect(page.locator('#S_Na')).toHaveValue('140,04');
  await expectResult(page, { raw: .04, assessment: 'low', tone: 'warn' });
  await restore(page); await choose(page, 'ACR');
  for (const id of ELECTROLYTES) await expect(page.locator('#' + id)).toHaveAttribute('type', 'number');
  await choose(page, 'AGs');
  for (const id of ELECTROLYTES) await expect(page.locator('#' + id)).toHaveAttribute('type', 'text');
  await applySession(page, { version: 2, currentVersion: 'advanced', selectedFormula: 'AGs', inputs: { currentVersion: 'advanced', formulaPicker: 'AGs', S_Na: '140' } });
  await expect(page.locator('#S_Cl')).toHaveValue(''); await expect(page.locator('#S_HCO3')).toHaveValue('');
  await expect(page.locator('#AGS_albuminEnabled')).not.toBeChecked();
  await expectBlocked(page);
  await applySession(page, { version: 2, currentVersion: 'advanced', selectedFormula: 'AGs', preservedInputs: { ...base, S_Na: '140,1', S_Cl: '116', S_HCO3: '24,1' } });
  await expectResult(page, { raw: 0, assessment: 'low', tone: 'warn' });
});

