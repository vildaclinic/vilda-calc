import { observeOwnerTimers, waitForOwnerTimers, expectNewCopy } from '../support/home-session-writes.mjs';
import { createWorkspacePatient, showRestoredAnalysis, startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { orientacja, pdfZKafla } from '../support/siatka-poziomo.mjs';
import { openPatientDocuments } from '../support/patient-documents-ui.mjs';
import { BLOCK, DIALOG, fieldValues, ghTab, invalidFields, openTreatment, rowIds } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(240_000);
async function setup(page, { shell = false, secondPatient = false, gh = false, payload = fictionalPatient() } = {}) {
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  payload.advanced.testicularVolume = '4to6';
  payload.puberty = { onsetAgeYears: 11.2, gnrhaStatus: 'zakonczone', gnrhaStartAgeYears: 8.5, gnrhaStopAgeYears: 10.5, cdgp: 'tak' };
  if (gh) payload.ghTherapyPoints = [{ ...ghStart }];
  const fixture = await createWorkspacePatient(page, payload, { shell, secondPatient });
  const { id } = fixture;
  await observeOwnerTimers(fixture.frame);
  await loadPatient(fixture.frame, id, 'restore');
  await fixture.frame.waitForFunction(() => !window.__vildaPersistRestoring && !window.__vildaLustroWpis
    && !VildaDataImportExport.isMainSessionRestorePending() && !VildaDobAge.restorePending());
  await expect(fixture.frame.locator('#vhomeGrowthCard')).toBeVisible();
  await expect(fixture.frame.locator('#advTesticularVolume')).toHaveValue('4to6');
  await fixture.frame.evaluate(() => { calculateGrowthAdvanced(); vildaPersistFlushNow({ force: true }); });
  await fixture.frame.waitForFunction(() => VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  await waitForOwnerTimers(fixture.frame);
  return fixture;
}
async function show(frame, tab = 'data') {
  await frame.locator(`[data-growth-open="${tab}"]`).click();
  const dialog = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await expect(dialog).toBeVisible();
  if (tab === 'data') {
    await expect(dialog.locator('.vhome-growth-fold[open]')).toHaveCount(0);
    expect(await dialog.locator('.vhome-growth-family').evaluate(node => node.compareDocumentPosition(document.querySelector('.vhome-growth-history')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  }
  return dialog;
}
async function showClinical(dialog) {
  await dialog.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  const editor = dialog.locator('[data-growth-forecast-editor]');
  const summary = editor.getByText('Dojrzewanie i wywiad', { exact: true });
  if (!(await editor.locator('details').evaluate(details => details.open))) await summary.click();
  await expect(editor.locator('details[open]')).toBeVisible();
  return editor;
}
const field = (dialog, id) => dialog.locator(`[data-growth-field="${id}"]`);
const apply = dialog => dialog.getByRole('button', { name: 'Zastosuj dane', exact: true });
async function snapshot(frame) {
  // Loading is only the first source of writes. Importing GH emits input on
  // #advName, and changing the reference chart also queues a status check
  // that persists the form. Compare after both queues drain, including after
  // a preview, so a delayed write from the editor cannot escape this check.
  await waitForOwnerTimers(frame);
  return frame.evaluate(() => {
    const payload = VildaDataImportExport.captureCurrentUserDataReadOnly(); delete payload.timestampISO;
    const session = VildaPersistence.readMainSession(); if (session) delete session.timestampISO;
    return { payload, session, activity: VildaPubertyAssessmentState.getActivityRevision() };
  });
}

test('home growth: volume belongs only to advanced data; drafts and tabs cancel without changing clinical data', async ({ page }) => {
  const { frame } = await setup(page);
  // Native startup can release its last guard without another UI event.
  await frame.evaluate(() => { window.__vildaPersistRestoring = true; VildaHomeGrowth.refresh(); });
  await expect(frame.locator('[data-growth-open="data"]')).toBeDisabled();
  await frame.evaluate(() => { window.__vildaPersistRestoring = false; });
  await expect(frame.locator('[data-growth-open="data"]')).toBeEnabled();
  const forecast = frame.locator('#vhomeGrowth-forecast');
  const nativeForecast = await frame.locator('#advResults').evaluate(node => ({
    height: node.querySelector('.vgcc-hero-big')?.textContent.trim() || '—',
    method: node.querySelector('.vgcc-hero-cap')?.textContent.trim() || 'Brak aktualnej prognozy',
  }));
  await expect(forecast).toHaveText(nativeForecast.height);
  await expect(frame.locator('#vhomeGrowth-forecast + small')).toHaveText(nativeForecast.method);
  const before = await snapshot(frame), card = await frame.locator('#vhomeGrowthCard').boundingBox();
  await frame.locator('#tannerToggleBtn').click();
  const puberty = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  await expect(puberty.locator('[data-puberty-draft-field]')).toHaveCount(0);
  await puberty.getByRole('button', { name: 'Anuluj', exact: true }).click();
  const dialog = await show(frame);
  await expect(field(dialog.locator('#vhomeGrowthPanel-data'), 'advTesticularVolume')).toHaveCount(0);
  const editor = await showClinical(dialog);
  await expect(field(editor, 'advTesticularVolume')).toHaveValue('4to6');
  await expect(dialog.locator('#vhomeGrowthNote-advTesticularVolume')).toContainText('KOWD/CDGP');
  await expect(dialog.locator('#vhomeGrowthNote-advTesticularVolume')).toContainText('Nie zastępuje oceny G');
  await expect(dialog.getByRole('tab')).toHaveCount(3);
  await field(dialog, 'advTesticularVolume').selectOption('gt6');
  await dialog.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await dialog.getByRole('button', { name: 'Wróć do wywiadu w Prognozach', exact: true }).click();
  await expect(field(editor, 'advTesticularVolume')).toBeVisible();
  await expect(field(editor, 'advTesticularVolume')).toHaveValue('gt6');
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  await field(dialog, 'advMotherHeight').fill('170');
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  await dialog.locator('[data-growth-row^="new-"]').first().locator('[data-growth-history-field="2"]').fill('-1');
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  await apply(dialog).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true })).toHaveAttribute('aria-selected', 'true');
  await dialog.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  await expect(dialog.locator('#vhomeGrowthPanel-methods')).toContainText('niezastosowane dane');
  await expect(dialog.locator('#vhomeGrowthPanel-methods .vgcc')).toHaveCount(0);
  await expect(dialog.locator('[data-growth-document="report"]')).toBeDisabled();
  expect(await snapshot(frame)).toEqual(before);
  page.once('dialog', confirmation => confirmation.accept());
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await snapshot(frame)).toEqual(before);
  await expect(frame.locator('#vhomeGrowthExpand')).toBeFocused();
  const afterCard = await frame.locator('#vhomeGrowthCard').boundingBox();
  expect(afterCard.height).toBe(card.height);
});

test('home growth: explicit volume-only apply preserves Tanner and history, survives F5 and reaches the saved patient', async ({ page }) => {
  const payload = fictionalPatient();
  const observedG = { stage: 2, ageMonths: 156, observedAtISO: payload.user.measuredAtISO, source: 'clinician-entry' };
  payload.user.pubertyAssessment = { version: 1, sex: 'M', observations: { G: observedG, Th: null, P: null } };
  const { frame, id } = await setup(page, { shell: true, payload });
  const before = await snapshot(frame);
  expect(before.payload.user.pubertyAssessment.observations.G).toEqual(observedG);
  const visit = await frame.evaluate(patient => VildaHomeEncounter.state(patient), id);
  expect(visit).toMatchObject({ mode: 'edit', visitId: expect.any(String), snapshotId: expect.any(String), revision: expect.any(Number) });
  const count = await frame.evaluate(patient => VildaVault.getPatient(patient).then(row => row.snapshotCount), id);
  await frame.evaluate(() => { window.__growthVolumeNode = document.getElementById('advTesticularVolume'); });
  const dialog = await show(frame);
  const editor = await showClinical(dialog);
  const age = field(editor, 'pubertyOnsetAge'), initialAge = await age.inputValue();
  await age.fill('21');
  await editor.getByText('Dojrzewanie i wywiad', { exact: true }).click();
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  await apply(dialog).click();
  await expect(dialog.getByRole('tab', { name: 'Prognozy', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(age).toBeFocused();
  await age.fill(initialAge);
  await field(editor, 'advTesticularVolume').selectOption('gt6'); await apply(dialog).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame.evaluate(() => VildaPersistence.readMainSession()?.advanced?.testicularVolume)).toBe('gt6');
  const after = await snapshot(frame);
  expect(after.payload.user.pubertyAssessment).toEqual(before.payload.user.pubertyAssessment);
  expect(after.payload.puberty).toEqual(before.payload.puberty);
  expect(after.payload.advanced.data.measurements).toEqual(before.payload.advanced.data.measurements);
  expect(after.payload.advanced.data.predictionProfile.testicularVolumeKey).toBe('gt6');
  expect(await frame.evaluate(() => document.getElementById('advTesticularVolume') === window.__growthVolumeNode
    && window.__growthVolumeNode.form === document.getElementById('calcForm'))).toBe(true);
  expect(await frame.evaluate(patient => VildaVault.getPatient(patient).then(row => row.snapshotCount), id)).toBe(count);
  await page.reload({ waitUntil: 'load' }); const restored = await shellFrame(page); await readyForPatient(restored);
  await showRestoredAnalysis(restored);
  await expect(restored.locator('#advTesticularVolume')).toHaveValue('gt6');
  const reopened = await show(restored);
  await expect(field(await showClinical(reopened), 'advTesticularVolume')).toHaveValue('gt6');
  await restored.getByRole('button', { name: 'Anuluj', exact: true }).click();
  const restoredForm = await restored.evaluate(() => VildaDataImportExport.captureCurrentUserDataReadOnly());
  expect(restoredForm.user.pubertyAssessment).toEqual(before.payload.user.pubertyAssessment);
  expect(restoredForm.advanced.testicularVolume).toBe('gt6');
  const header = restored.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  // The native save reopens the committed visit in browse mode. A vault read
  // racing that transition can still see the preceding revision.
  await expect(header.getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeEnabled({ timeout: 30_000 });
  const saved = await restored.evaluate(patient => VildaVault.getPatient(patient), id);
  expect(saved.snapshotCount).toBe(count);
  const latest = saved.snapshots[0];
  expect(latest).toMatchObject({ snapshotId: visit.snapshotId, rev: visit.revision + 1 });
  expect(latest.payload.visit.visitId).toBe(visit.visitId);
  expect(latest.payload.advanced.testicularVolume).toBe('gt6');
  expect(latest.payload.advanced.data.predictionProfile.testicularVolumeKey).toBe('gt6');
  expect(latest.payload.user.pubertyAssessment).toEqual(before.payload.user.pubertyAssessment);
  expect(latest.payload.puberty).toEqual(before.payload.puberty);
  expect(latest.payload.advanced.data.measurements).toEqual(before.payload.advanced.data.measurements);
});

test('home growth: history edits keep original nodes, metadata, annotations and GH locks; native results remain authoritative', async ({ page }) => {
  const { frame } = await setup(page);
  await frame.evaluate(() => {
    const rows = document.querySelectorAll('#advMeasurements .measure-row');
    window.__growthRow = rows[0]; rows[0].setAttribute('data-fictional-retained', 'keep');
    rows[0].querySelector('.adv-arrow-comment').value = 'Fikcyjna adnotacja';
    rows[1].setAttribute('data-gh-id', 'fictional-protected'); rows[1].setAttribute('data-gh-sync', 'true');
  });
  await expect(frame.locator('#advMeasurements .measure-row').nth(1).locator('.adv-height')).toBeDisabled();
  // The native GH observer decorates the synthetic protected row on its next
  // frame. Capture its fully rendered baseline, rather than racing that label.
  await expect(frame.locator('#advMeasurements .measure-row').nth(1).locator('.gh-z-wiersza-etykieta')).toContainText('Punkt leczenia GH');
  const protectedValues = await frame.locator('#advMeasurements .measure-row').nth(1).evaluate(row => {
    window.__growthProtectedRow = row;
    return Array.from(row.querySelectorAll('input, select, textarea'), input => ({ value: input.value, disabled: input.disabled }));
  });
  const protectedBefore = await frame.locator('#advMeasurements .measure-row').nth(1).evaluate(row => row.outerHTML);
  const dialog = await show(frame), locked = dialog.locator('[data-growth-source-index="1"]');
  await expect(locked.locator('input')).toHaveCount(5);
  for (const control of await locked.locator('input').all()) await expect(control).toBeDisabled();
  await expect(locked.getByRole('button', { name: 'Usuń pomiar', exact: true })).toBeDisabled();
  await dialog.locator('[data-growth-source-index="0"]').locator('[data-growth-history-field="2"]').fill('124');
  await field(dialog, 'advFatherHeight').fill('183');
  await field(dialog, 'advBoneAge').fill('11.5');
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const added = dialog.locator('[data-growth-row^="new-"]').first();
  for (const [index, value] of [[0, '10'], [1, '6'], [2, '145'], [3, '35']]) await added.locator(`[data-growth-history-field="${index}"]`).fill(value);
  const invalid = await dialog.locator('input:enabled, select:enabled').evaluateAll(controls => controls.filter(c => !c.checkValidity()).map(c => ({ field: c.getAttribute('aria-label'), value: c.value, step: c.step, message: c.validationMessage })));
  expect(invalid).toEqual([]);
  await apply(dialog).click(); await expect(dialog).toBeHidden();
  expect(await frame.evaluate(() => window.__growthRow === document.querySelector('#advMeasurements .measure-row'))).toBe(true);
  await expect(frame.locator('#advMeasurements .measure-row').first()).toHaveAttribute('data-fictional-retained', 'keep');
  await expect(frame.locator('#advMeasurements .measure-row').first().locator('.adv-arrow-comment')).toHaveValue('Fikcyjna adnotacja');
  expect(await frame.locator('#advMeasurements .measure-row').nth(1).evaluate(row => row.outerHTML)).toBe(protectedBefore);
  expect(await frame.locator('#advMeasurements .measure-row').nth(1).evaluate(row => row === window.__growthProtectedRow)).toBe(true);
  expect(await frame.locator('#advMeasurements .measure-row').nth(1).evaluate(row =>
    Array.from(row.querySelectorAll('input, select, textarea'), input => ({ value: input.value, disabled: input.disabled })))).toEqual(protectedValues);
  await expect.poll(() => frame.evaluate(() => advancedGrowthData.measurements.some(row => row.ageMonths === 126 && row.height === 145 && row.weight === 35))).toBe(true);
  await expect(frame.locator('#advFatherHeight')).toHaveValue('183');
  await expect(frame.locator('#advBoneAge')).toHaveValue('11.5');
  await show(frame, 'analysis');
  await expect(dialog.locator('.vhome-a2-chart svg')).toBeVisible();
  for (const metric of ['height', 'weight', 'bmi']) {
    await dialog.locator('[data-growth-metric="' + metric + '"]').click();
    const nativeSeries = await frame.evaluate(name => JSON.parse(document.querySelector('#advResults [data-vhome-trajectory]').getAttribute('data-vhome-trajectory')).points.filter(p => Number.isFinite(p[name])), metric);
    await expect(dialog.locator('.vhome-a2-chart circle')).toHaveCount(nativeSeries.length);
  }
  expect(await dialog.locator('.vhome-a2-intervals .vtap-tb').textContent()).toBe(await frame.locator('#advResults .adv-growth-result-block--trajectory .vtap-tb').textContent());
  await dialog.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  for (const selector of ['.vgcc-hero', '.vgcc-target', '.vgcc-det-body', '.vgcc-hint']) {
    expect(await dialog.locator('.vgcc ' + selector).allTextContents()).toEqual(await frame.locator('#advResults .vgcc ' + selector).allTextContents());
  }
  const context = dialog.locator('.vhome-a2-forecast-context');
  await expect(context).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(context.locator('dl dd strong').first()).toHaveText(await frame.locator('#advResults .vgcc-mph b').innerText());
  const axes = await context.locator('dl dd strong').evaluateAll(values => values.map(value => value.getBoundingClientRect().left));
  expect(axes.length).toBe(2); expect(axes[0]).toBe(axes[1]);
  const values = '.vgcc-row .vgcc-nm, .vgcc-row .vgcc-val';
  expect(await dialog.locator('.vgcc ' + values.split(', ').join(', .vgcc ')).allTextContents()).toEqual(await frame.locator('#advResults .vgcc ' + values.split(', ').join(', #advResults .vgcc ')).allTextContents());
});

test('home growth: historical point details use native applied data and close when a measurement changes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { frame } = await setup(page);
  const dialog = await show(frame);
  const row = dialog.locator('[data-growth-source-index="0"]');
  const entry = row.locator('..');
  const action = entry.getByRole('button', { name: 'Analiza punktu', exact: true });
  const result = entry.locator('.vhome-growth-point-analysis');
  const nativeText = await frame.evaluate(() => {
    const source = document.querySelector('#advMeasurements .measure-row');
    const analysis = buildHistoricalPointAnalysis(source);
    const template = document.createElement('template');
    template.innerHTML = analysis.html;
    return template.content.textContent;
  });
  await action.click();
  await expect(result).toBeVisible();
  await expect(result).toHaveText(nativeText);
  await expect(entry.getByRole('button', { name: 'Ukryj analizę', exact: true })).toHaveAttribute('aria-expanded', 'true');
  const height = row.locator('[data-growth-history-field="2"]');
  const original = await height.inputValue();
  await height.fill(String(Number(original) + 1));
  await expect(result).toBeHidden();
  await expect(result).toBeEmpty();
  await expect(action).toBeDisabled();
  await expect(frame.locator('#advMeasurements .adv-height').first()).toHaveValue(original);
  await height.fill(original);
  await expect(action).toBeEnabled();
  await action.click();
  await expect(result).toHaveText(nativeText);
});

test('home growth: reported patient measurements remain native read-only copies outside the editable history and patient save', async ({ page }) => {
  const { frame, id, otherId } = await setup(page, { gh: true, secondPatient: true });
  await withGh(frame);
  await frame.evaluate(async patientId => {
    const journal = window.VildaDziennikOtylosci;
    for (const [dateISO, ageYears, ageMonths, weight] of [
      ['2025-06-17', 12, 0, 39.9], ['2025-12-17', 12, 6, 42.5],
      ['2026-03-17', 12, 9, 44.4], ['2026-06-17', 13, 0, 45.9],
    ]) {
      const plan = journal.planNowego(await journal.wczytaj(patientId, []), patientId, {
        type: 'continue', dateISO, ageYears, ageMonths, weight, weightSource: 'pacjent',
        height: null, drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: '', dose: '2,4 mg / tydz.',
      });
      if (!plan.ok) throw new Error('Fictional journal fixture rejected: ' + JSON.stringify(plan.bledy));
      await journal.zapisz(patientId, plan.wersje);
    }
  }, id);
  await expect.poll(() => frame.evaluate(() => window.VildaDziennikOtylosci.punktyWczytanego()?.length)).toBe(4);
  await frame.evaluate(() => window.VildaAdvDziennik.odswiez());
  const native = frame.locator('#advMeasurements > .adv-dz-row');
  await expect(native).toHaveCount(2);
  await expect(frame.locator('#advHistoryPatient')).toHaveText('2 od pacjenta');
  await frame.waitForFunction(() => VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  const describeRows = rows => rows.map(row => ({
    age: row.getAttribute('data-age-months'), origin: row.getAttribute('data-origin'),
    date: row.getAttribute('data-date'), label: row.getAttribute('aria-label'), text: row.textContent,
    values: [...row.querySelectorAll('.adv-dz-value')].map(value => value.textContent),
  }));
  const reported = await native.evaluateAll(describeRows);
  // Both the archived 12-year visit and the current 13-year visit take priority
  // over a diary entry from the same month. The other two entries stay visible.
  expect(reported.map(row => [row.age, row.origin, row.values])).toEqual([
    ['150', 'pacjent', ['12', '6', '—', '42,5', '']],
    ['153', 'pacjent', ['12', '9', '—', '44,4', '']],
  ]);
  const canonical = await frame.evaluateHandle(() => [...document.querySelectorAll('#advMeasurements .measure-row')]);
  const canonicalBefore = await canonical.evaluate(rows => rows.map(row => row.outerHTML));
  expect(canonicalBefore).toHaveLength(5);
  const stored = () => frame.evaluate(async patientId => ({
    patient: await VildaVault.getPatient(patientId), notes: await VildaVault.listPatientNotesForPatient(patientId),
  }), id);
  const before = await snapshot(frame), storedBefore = await stored();
  const dialog = await show(frame);
  const copies = dialog.locator('[data-growth-reported-history]');
  await expect(copies).toBeVisible();
  await expect(copies.getByRole('heading', { name: 'Pomiary z dokumentacji leczenia', exact: true })).toBeVisible();
  expect(await copies.locator('.adv-dz-row').evaluateAll(describeRows)).toEqual(reported);
  await expect(copies.locator('input, select, textarea, button, [contenteditable="true"]')).toHaveCount(0);
  await expect(dialog.locator('#vhomeGrowthHistoryCount')).toHaveText('Wcześniejsze pomiary: 7 · 2 od pacjenta');
  await expect(dialog.locator('[data-growth-source-index]')).toHaveCount(5);
  await expect(apply(dialog)).toBeDisabled();
  expect(await canonical.evaluate(rows => rows.every(row => row.isConnected)
    && rows.every((row, index) => row === document.querySelectorAll('#advMeasurements .measure-row')[index]))).toBe(true);
  expect(await canonical.evaluate(rows => rows.map(row => row.outerHTML))).toEqual(canonicalBefore);
  expect(await snapshot(frame)).toEqual(before);
  expect(await stored()).toEqual(storedBefore);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await canonical.evaluate(rows => rows.map(row => row.outerHTML))).toEqual(canonicalBefore);
  expect(await snapshot(frame)).toEqual(before);
  expect(await stored()).toEqual(storedBefore);
  await canonical.dispose();

  await show(frame);
  // Use the same incoming navigation as a selection from another pane while
  // the previous patient's native modal is still open. Since P-WIZYTA-ZMIANA-PACJENTA (#1222, decyzja właściciela
  // 2026-12-07) that pane first ends the visit open in Start with its own single question and hands the answer to
  // Start (vilda_shell.js Sn_homePatient: after „Zakończ wizytę i przejdź” request.visitEnd = the visit described by
  // Start), so Start loads the next person without asking again. Ending a saved visit writes nothing (stored() below).
  const switched = await frame.evaluate(async next => {
    const visit = await VildaHomeEncounter.describeVisitSwitch(next, { intent: 'restore' });
    const asked = visit && { current: visit.current.name, target: visit.target.name, draft: visit.draft };
    return { asked, opened: visit ? await VildaHomeGabinet.openPatient(next, { visitEnd: visit }) : null };
  }, otherId);
  expect(switched).toEqual({ asked: { current: 'Antoni Fikcyjny', target: 'Beata Fikcyjny', draft: false }, opened: true });
  await expect(frame.locator('.vug-backdrop')).toHaveCount(0);
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('[data-growth-reported-history]')).toHaveCount(0);
  await openVisitAnalysis(frame, 'restore');
  await expect(frame.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await expect.poll(() => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(otherId);
  await expect(frame.locator('#firstName')).toHaveValue('Beata');
  await frame.locator('[data-growth-open="data"]').click();
  const replacement = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await expect(replacement).toBeVisible();
  await expect(replacement.getByRole('tab', { name: 'Dane i pomiary', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(replacement.locator('[data-growth-reported-history]')).toBeHidden();
  await expect(replacement.locator('.adv-dz-row')).toHaveCount(0);
  await replacement.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await stored()).toEqual(storedBefore);
});

test('home growth: stale load, changed patient and locked vault cannot apply an old draft', async ({ page }) => {
  const { frame, id, otherId } = await setup(page, { secondPatient: true });
  const dialog = await show(frame);
  await field(await showClinical(dialog), 'advTesticularVolume').selectOption('gt6');
  // Simulate an in-flight same-patient restore with the real importer. A user
  // cannot click the patient picker underneath an open modal dialog.
  await frame.evaluate(() => VildaDataImportExport.applyLoadedData(VildaPersistence.readMainSession(), { isSessionRestore: true }));
  await expect(dialog).toBeHidden();
  await frame.waitForFunction(() => !VildaDataImportExport.isMainSessionRestorePending() && !VildaDobAge.restorePending());
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('4to6');
  await show(frame); await field(dialog, 'advMotherHeight').fill('170');
  await frame.evaluate(next => sessionStorage.setItem('vildaCurrentPatientId', next), otherId);
  await expect(dialog).toBeHidden(); await expect(frame.locator('#advMotherHeight')).toHaveValue('165');
  await loadPatient(frame, id, 'restore');
  await show(frame);
  await field(await showClinical(dialog), 'advTesticularVolume').selectOption('gt6');
  await frame.evaluate(() => VildaVault.lock()); await expect(dialog).toBeHidden();
  // Native Lock clears clinical controls. The discarded draft must not put
  // its value back into the now-locked document.
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('');
  expect(await frame.evaluate(() => VildaVault.isUnlocked())).toBe(false);
});

test('home growth: mobile uses shared geometry, readable fields, compact card and a reachable footer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { frame } = await setup(page, { shell: true });
  const geometry = await frame.locator('#vhomeGrowthCard').evaluate(node => {
    // Ukryty komunikat przeglądu historii (#vhomeGrowthReview, P-PRO-HISTORY, #1362)
    // ma display: none, więc nie jest elementem układu i nie dostaje odstępu.
    const children = Array.from(node.children).filter(child => getComputedStyle(child).display !== 'none');
    const sum = children.reduce((height, child) => {
      const css = getComputedStyle(child); return height + child.getBoundingClientRect().height + parseFloat(css.marginTop) + parseFloat(css.marginBottom);
    }, 0);
    const css = getComputedStyle(node);
    const spacing = (children.length - 1) * parseFloat(css.rowGap)
      + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)
      + parseFloat(css.borderTopWidth) + parseFloat(css.borderBottomWidth);
    return { height: node.getBoundingClientRect().height, contentHeight: sum + spacing };
  });
  // A narrow title may wrap more than on desktop; compact means no reserved
  // empty vertical area, rather than an arbitrary cap on natural text height.
  expect(Math.abs(geometry.height - geometry.contentHeight)).toBeLessThan(2);
  const dialog = await show(frame);
  await expect(page.locator('#mobileBottomDock')).toHaveCSS('visibility', 'hidden');
  const volume = field(await showClinical(dialog), 'advTesticularVolume');
  await expect(volume).toBeVisible();
  await expect(volume).toHaveCSS('font-size', '16px');
  for (const name of ['Analiza', 'Prognozy', 'Dane i pomiary']) {
    await dialog.getByRole('tab', { name, exact: true }).click();
    const geometry = await dialog.evaluate(node => {
      const r = node.getBoundingClientRect(), apply = node.querySelector('.vhome-dialog-apply').getBoundingClientRect();
      return { width: r.width, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        footerInside: apply.bottom <= r.bottom, hit: document.elementFromPoint(apply.x + apply.width / 2, apply.y + apply.height / 2)?.closest('button')?.classList.contains('vhome-dialog-apply') };
    });
    expect(Math.round(geometry.width)).toBe(370); expect(geometry.overflow).toBe(false); expect(geometry.footerInside).toBe(true); expect(geometry.hit).toBe(true);
  }
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(page.locator('#mobileBottomDock')).toHaveCSS('visibility', 'visible');
  await expect(frame.locator('#vhomeGrowthExpand')).toBeFocused();
});

test('home growth: a synchronous owner change during fact authorization cannot write the old draft', async ({ page }) => {
  const { frame, otherId } = await setup(page, { secondPatient: true });
  const dialog = await show(frame);
  await field(await showClinical(dialog), 'advTesticularVolume').selectOption('gt6');
  await frame.evaluate(next => {
    const unsubscribe = VildaPubertyAssessmentState.subscribe(reason => {
      if (reason !== 'edit') return;
      unsubscribe(); sessionStorage.setItem('vildaCurrentPatientId', next);
    });
  }, otherId);
  await apply(dialog).click(); await expect(dialog).toBeHidden();
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('4to6');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(otherId);
  expect(await frame.evaluate(patient => VildaVault.getPatient(patient).then(row => row.snapshots[0].payload.advanced.testicularVolume), otherId)).toBeUndefined();
});

test('home growth: new anonymous measurement retains explicit advanced values after F5', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  await startAnonymousMeasurement(frame);
  await frame.locator('#sex').selectOption('M');
  for (const [id, value] of Object.entries({ age: '13', height: '158', weight: '46' })) await frame.locator('#' + id).fill(value);
  await frame.locator('#weight').blur();
  await expect(frame.locator('#vhomeGrowthExpand')).toBeVisible();
  const dialog = await show(frame);
  await field(await showClinical(dialog), 'advTesticularVolume').selectOption('lt4');
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  await field(dialog, 'advMotherHeight').fill('167'); await apply(dialog).click();
  await expect.poll(() => frame.evaluate(() => VildaPersistence.readMainSession()?.advanced?.testicularVolume)).toBe('lt4');
  await page.reload({ waitUntil: 'load' });
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('lt4'); await expect(frame.locator('#advMotherHeight')).toHaveValue('167');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
});

const ghStart = { id: 'fictional-a2-gh-start', type: 'start', ageYears: 6, ageMonths: 0, weight: 20, height: 115, boneAge: null,
  dose: .03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: .6 };
// 5a (P-GH-DO-KARTY-5A: decyzje E5 7–8, odbiór 5A 5, 6 i 11): panel „Zapisz jako punkt leczenia GH” w oknie pomiarów się
// nie otwiera. Przy wierszu ręcznym „Dodaj punkt GH w Karcie pacjenta” (otwarta wizyta, pacjent z punktami) otwiera
// w Karcie pacjenta okno „Dodaj punkt wsteczny” z pomiarem wiersza i punkt zapisuje Karta; przy wierszu punktu —
// „Zobacz w Karcie pacjenta” zamiast „Zobacz w DocPro”.
const GH_ONLY_IN_CARD = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
const GH_ADD = 'Dodaj punkt GH w Karcie pacjenta';
const GH_SHOW = 'Zobacz w Karcie pacjenta';
const ghTip = button => button.evaluate(node => document.getElementById(node.getAttribute('aria-describedby'))?.textContent ?? null);
const ghModule = frame => frame.evaluate(() => VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []));
async function ghRetroWindow(frame) {
  const retro = frame.locator(DIALOG);
  await expect(retro).toBeVisible({ timeout: 30_000 });
  await expect(retro).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  return retro;
}
// „Zamknij” okna z wpisaną dawką pyta o odrzucenie zmian (potwierdzenie przeglądarki) — lekarz potwierdza.
async function closeGhRetroWindow(page, retro) {
  const asked = [];
  page.once('dialog', async question => { asked.push(question.message()); await question.accept(); });
  await retro.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
  await expect(retro).toBeHidden();
  expect(asked).toEqual(['Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?']);
}
// Po oknie punktu Gabinet stoi na Karcie pacjenta — okno pomiarów otwiera się z „Analizy”, jak u lekarza.
async function showFromAnalysis(frame) {
  const tab = frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  if (await tab.getAttribute('aria-selected') !== 'true') { await tab.click(); await expect(tab).toHaveAttribute('aria-selected', 'true'); }
  await frame.locator('[data-growth-open="data"]').scrollIntoViewIfNeeded();
  return show(frame);
}
async function withGh(frame) {
  // The accepted patient payload owns this initial list. Injecting module state
  // after load can invalidate the native carrier before its first write.
  await frame.waitForFunction(() => VildaDataImportExport.getSaveReadiness().ready);
  await expect.poll(() => frame.evaluate(() => VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []))).toEqual([ghStart]);
  await expect.poll(() => frame.evaluate(() => VildaDataImportExport.captureCurrentUserDataReadOnly().ghTherapyPoints)).toEqual([ghStart]);
  await expect.poll(() => frame.evaluate(() => VildaPersistence.readMainSession()?.ghTherapyPoints)).toEqual([ghStart]);
  await frame.evaluate(() => {
    importTherapyPointsToAdvancedGrowth(); calculateGrowthAdvanced(); vildaPersistFlushNow({ force: true });
  });
  await expect(frame.locator('#advMeasurements [data-gh-id]')).toHaveCount(1);
  // 5a (odbiór 5A 11): natywny przycisk wiersza ręcznego jest zawsze nieaktywny (punkt dodaje Karta pacjenta); gotowość
  // pomiaru wiersza niesie data-gh-stan — czyta ją „Dodaj punkt GH w Karcie pacjenta” w oknie pomiarów.
  const nativeGh = frame.locator('#advMeasurements .gh-z-wiersza-btn').first();
  await expect(nativeGh).toBeDisabled();
  await expect(nativeGh).toHaveAttribute('title', GH_ONLY_IN_CARD);
  await expect(nativeGh).toHaveAttribute('data-gh-stan', 'gotowy');
  // The real bridge also imports this fixture into the intake history on its
  // queued update. Settle that actor before taking the pure-cancel baseline.
  await expect.poll(() => frame.evaluate(() => VildaDataImportExport.captureCurrentUserDataReadOnly().intake.history
    .some(row => row.ageMonths === 72 && row.height === 115 && row.weight === 20))).toBe(true);
  await expect.poll(() => frame.evaluate(() => VildaPersistence.readMainSession()?.ghTherapyPoints)).toEqual([ghStart]);
}
// Ręczne wiersze karty Startu (bez data-gh-id) w danym wieku w miesiącach: [wzrost, masa].
const manualAt = (frame, months) => frame.evaluate(m => [...document.querySelectorAll('#advMeasurements .measure-row:not([data-gh-id])')]
  .filter(row => (+row.querySelector('.adv-age-years').value || 0) * 12 + (+row.querySelector('.adv-age-months').value || 0) === m
    && row.querySelector('.adv-age-years').value !== '')
  .map(row => [row.querySelector('.adv-height').value, row.querySelector('.adv-weight').value]), months);
// Ile razy pomiar 7 l. 0 mies., 123,6 cm, 23,9 kg jest w danych wizyty: w historii obliczeń wzrostowych (bez punktów GH)
// i w historii tabeli spożycia (z kopią punktu GH).
const measurementCopies = frame => frame.evaluate(() => {
  const data = VildaDataImportExport.captureCurrentUserDataReadOnly();
  const same = row => row.ageMonths === 84 && row.height === 123.6 && row.weight === 23.9;
  return { advanced: data.advanced.data.measurements.filter(same).length, intake: data.intake.history.filter(same).length };
});
async function ghAction(dialog) {
  const key = await dialog.locator('[data-growth-source-index="0"]').getAttribute('data-growth-row');
  return dialog.locator('[data-growth-gh="' + key + '"]');
}
// 5a (E5 8, odbiór 5A 6 i 11): dawny panel „Zapisz jako punkt leczenia GH” zastępuje okno „Dodaj punkt wsteczny” Karty
// pacjenta. „Zamknij” niczego nie zmienia (lekarz zostaje w Karcie na „Punktach leczenia”), odmowa bez dawki to odmowa
// reguł Karty, a zapis Karty dodaje pierwotny punkt, który ma sesja, zapis pacjenta i stan po F5.
for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  test('home A2 (5a): „Dodaj punkt GH w Karcie pacjenta” cancels purely and the Karta saves/imports the original therapy point · ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { frame, id } = await setup(page, { shell: true, gh: true }); await withGh(frame);
    const before = await snapshot(frame), dialog = await show(frame);
    const add = await ghAction(dialog);
    await expect(add).toHaveText(GH_ADD);
    await expect(add).toBeEnabled();
    await expect(add).not.toHaveAttribute('aria-disabled', 'true');
    await expect.poll(() => ghTip(add)).toBe('Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (7 l. 0 mies., 123,6 cm, 23,9 kg).');
    await expect(dialog.getByRole('button', { name: GH_SHOW, exact: true })).toBeEnabled();
    await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(0);
    await add.click();
    await expect(dialog).toBeHidden();
    let retro = await ghRetroWindow(frame);
    await expect(frame.locator('#ghZWierszaPanel')).toHaveCount(0);
    expect(await fieldValues(retro)).toEqual({ lata: '7', miesiace: '0', wzrost: '123,6', masa: '23,9', wiekKostny: '',
      typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
    await retro.locator('[data-gh-field="podawana"]').fill('0.8');
    await closeGhRetroWindow(page, retro);
    await expect(ghTab(frame, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => rowIds(frame)).toEqual([ghStart.id]);
    expect(await snapshot(frame)).toEqual(before);

    // Bez dawki: odmowa reguł Karty, lista punktów bez zmian.
    await (await ghAction(await showFromAnalysis(frame))).click();
    retro = await ghRetroWindow(frame);
    await retro.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(retro.locator('.vpt-ghp-alert')).toHaveText('Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.');
    expect(await invalidFields(retro)).toEqual(['podawana']);
    expect(await ghModule(frame)).toEqual([ghStart]);
    await retro.locator('[data-gh-field="podawana"]').fill('0.8');
    // Capture the session at the exact moment the Karta reports the saved point.
    // Later Playwright round trips must not hide an early-success race.
    await frame.evaluate(() => {
      window.__ghSessionAtSaved = null;
      const observer = new MutationObserver(() => {
        const status = document.querySelector('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp .vpt-ghp-status');
        if (!status || !status.textContent.startsWith('Zapisano punkt')) return;
        observer.disconnect();
        window.__ghSessionAtSaved = JSON.stringify(VildaPersistence.readMainSession()?.ghTherapyPoints);
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await retro.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(retro).toBeHidden();
    await expect(frame.locator(`${BLOCK} .vpt-ghp-status`))
      .toHaveText('Zapisano punkt „Kontynuacja leczenia” (7 l. 0 mies., 0,8 mg/d). Wskaźniki przeliczone.', { timeout: 30_000 });
    const points = await ghModule(frame);
    expect(points).toHaveLength(2); expect(points[0]).toEqual(ghStart);
    await expect.poll(() => frame.evaluate(() => window.__ghSessionAtSaved)).toBe(JSON.stringify(points));
    expect(await frame.evaluate(() => JSON.stringify(VildaPersistence.readMainSession()?.ghTherapyPoints))).toBe(JSON.stringify(points));
    const added = points.find(p => p.id !== ghStart.id);
    expect(added).toMatchObject({ type: 'continue', ageYears: 7, ageMonths: 0, height: 123.6, weight: 23.9, doseAbs: .8, doseUnit: 'mg/kg/d' });
    expect(added.dose).toBeCloseTo(.8 / 23.9, 10);
    // Karta zostaje na „Punktach leczenia”, nowy punkt na górze listy.
    await expect(ghTab(frame, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => rowIds(frame)).toEqual([String(added.id), ghStart.id]);
    // Start — poprawka D (5A13 4): wiersz ręczny 7 l. 0 mies., z którego otwarto okno, zniknął z karty i z tabeli spożycia;
    // w jego miejscu jest wiersz punktu z „Zobacz w Karcie pacjenta”, a pomiar 7 l. 0 mies. jest w danych wizyty raz.
    await expect(frame.locator(`#advMeasurements [data-gh-id="${added.id}"]`)).toHaveCount(1);
    await expect.poll(() => manualAt(frame, 84)).toEqual([]);
    await expect.poll(() => measurementCopies(frame)).toEqual({ advanced: 0, intake: 1 });
    const after = await showFromAnalysis(frame);
    await expect(after.getByRole('button', { name: GH_SHOW, exact: true })).toHaveCount(2);
    // Pierwszy wiersz karty to teraz ręczny 9 l. 0 mies. — jego „Dodaj punkt GH w Karcie pacjenta” działa jak przedtem.
    const next = await ghAction(after);
    await expect(next).toHaveText(GH_ADD);
    await expect(next).not.toHaveAttribute('aria-disabled', 'true');
    await expect.poll(() => ghTip(next)).toBe('Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (9 l. 0 mies., 135 cm, 29,9 kg).');
    // Okno pomiarów otwarte przed chwilą (dawniej mierzone po powrocie z panelu): geometria po końcu animacji otwarcia
    // vhome-window-open (180 ms, scale(.99)), nie w jej trakcie: getBoundingClientRect() liczy szerokość po transformacji,
    // a scrollWidth bez niej. Animacja biegnie, bo `reducedMotion` w test.use (l. 9) nie jest opcją Playwright Test
    // (1.61 pomija ją bez błędu; działa `contextOptions: { reducedMotion }`) — poprawka l. 9 osobno, zmienia warunki
    // wszystkich testów pliku.
    await after.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
    const geometry = await after.evaluate(node => { const r = node.getBoundingClientRect(); return { overflow: node.scrollWidth > r.width, footer: node.querySelector('.vhome-dialog-footer').getBoundingClientRect().bottom <= r.bottom }; });
    expect(geometry).toEqual({ overflow: false, footer: true });
    await after.getByRole('button', { name: 'Anuluj', exact: true }).click();
    // A queued native session import and an explicit patient save are separate
    // acknowledgements. Reload only after both writers confirm this point.
    await expect.poll(() => frame.evaluate(() => VildaPersistence.readMainSession()?.ghTherapyPoints)).toEqual(points);
    await expect.poll(() => frame.evaluate(() => VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
    const receipt = await frame.evaluate(() => VildaDataImportExport.saveUserDataWithReceipt({}));
    expect(receipt).toMatchObject({ saved: true });
    await expect.poll(() => frame.evaluate(patient => VildaVault.getPatient(patient).then(row => row.snapshots[0].payload.ghTherapyPoints), id)).toEqual(points);
    // Zapis pacjenta: pomiar 7 l. 0 mies. raz — tylko kopia punktu w historii tabeli spożycia (poprawka D, 5A13 4).
    expect(await frame.evaluate(patient => VildaVault.getPatient(patient).then(row => {
      const payload = row.snapshots[0].payload, same = r => r.ageMonths === 84 && r.height === 123.6 && r.weight === 23.9;
      return { advanced: payload.advanced.data.measurements.filter(same).length, intake: payload.intake.history.filter(same).length };
    }), id)).toEqual({ advanced: 0, intake: 1 });
    await page.reload({ waitUntil: 'load' }); const restored = await shellFrame(page); await readyForPatient(restored);
    expect(await restored.evaluate(() => VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []))).toEqual(points);
    await expect(restored.locator(`#advMeasurements [data-gh-id="${added.id}"]`)).toHaveCount(1);
    await expect.poll(() => manualAt(restored, 84)).toEqual([]);
    await expect.poll(() => measurementCopies(restored)).toEqual({ advanced: 0, intake: 1 });
  });
}

// 5a (E5 8): „Dodaj punkt GH w Karcie pacjenta” niesie pomiar wiersza z okna pomiarów. Pomiar zmieniony w tle (bez
// zdarzenia) albo zmiana pacjenta unieważnia okno: przycisk nie otwiera Karty z tym pomiarem, okno się zamyka, a lista
// punktów zostaje bez zmian.
test('home A2 (5a): „Dodaj punkt GH w Karcie pacjenta” refuses an unseen measurement and invalidates an old owner before saving', async ({ page }) => {
  const { frame, otherId } = await setup(page, { gh: true, secondPatient: true }); await withGh(frame);
  const analysisTab = frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await expect(analysisTab).toHaveAttribute('aria-selected', 'true');
  let dialog = await show(frame);
  let add = await ghAction(dialog);
  await expect(add).toHaveText(GH_ADD);
  await expect(add).not.toHaveAttribute('aria-disabled', 'true');
  await frame.evaluate(key => {
    // Deliberately omit an event: the native actor must notice this itself.
    document.querySelector('#advMeasurements .measure-row .adv-height').value = '124';
    document.querySelector(`#vhomeGrowthDialog [data-growth-gh="${key}"]`).click();
  }, await add.getAttribute('data-growth-gh'));
  await expect(dialog).toBeHidden();
  // Odmowa: Gabinet zostaje w „Analizie” (Karta się nie otwiera), lista punktów bez zmian. Odczekujemy 1,5 s, żeby
  // wyszło także spóźnione (asynchroniczne) otwarcie Karty albo zapis punktu.
  await page.waitForTimeout(1500);
  await expect(analysisTab).toHaveAttribute('aria-selected', 'true');
  expect(await frame.evaluate(() => VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).length)).toBe(1);
  // Bez oczekującego skoku: Karta pacjenta pokazuje „Punkty leczenia” bez okna punktu z tym pomiarem.
  await openTreatment(frame);
  await expect.poll(() => rowIds(frame)).toEqual([ghStart.id]);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  dialog = await showFromAnalysis(frame);
  add = await ghAction(dialog);
  await expect(add).not.toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => ghTip(add)).toBe('Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (7 l. 0 mies., 124 cm, 23,9 kg).');
  await frame.evaluate(([next, key]) => {
    sessionStorage.setItem('vildaCurrentPatientId', next);
    document.querySelector(`#vhomeGrowthDialog [data-growth-gh="${key}"]`).click();
  }, [otherId, await add.getAttribute('data-growth-gh')]);
  await expect(dialog).toBeHidden();
  await page.waitForTimeout(1500);
  await expect(analysisTab).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  expect(await frame.evaluate(() => VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).length)).toBe(1);
});

test('home A2: Generuj siatki shares native generators and keeps annotation/layout drafts pure until Apply', async ({ page }) => {
  const { frame } = await setup(page, { shell: true });
  await frame.getByRole('combobox', { name: 'Siatki referencyjne', exact: true }).selectOption('PALCZEWSKA');
  await frame.waitForFunction(() => VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  await frame.evaluate(() => { calculateGrowthAdvanced(); vildaPersistFlushNow({ force: true }); VildaDataImportExport.saveMainSessionNow(); });
  const before = await snapshot(frame); await show(frame);
  await frame.locator('[data-growth-document="charts"]').click();
  const charts = frame.getByRole('dialog', { name: 'Generuj siatki', exact: true }); await expect(charts).toBeVisible();
  await expect(charts.locator('[data-chart-preset]')).toHaveCount(3);
  const settings = charts.getByRole('button', { name: 'Ustawienia publikacji i komentarze', exact: true });
  await settings.click();
  await charts.getByLabel('Układ PDF', { exact: true }).selectOption('landscape');
  await charts.getByLabel('Siatki do publikacji', { exact: true }).check();
  await charts.getByLabel('Komentarz ze strzałką · Bieżący pomiar', { exact: true }).check();
  await charts.getByLabel('Komentarz · Bieżący pomiar', { exact: true }).fill('E2E-A2: fikcyjny komentarz');
  expect(await snapshot(frame)).toEqual(before);
  await expect(charts.locator('[data-chart-native="generatePalCentileChart"]')).toBeDisabled();
  page.once('dialog', confirmation => confirmation.accept()); await charts.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await snapshot(frame)).toEqual(before);
  await frame.evaluate(() => VildaHomeGrowth.openCharts()); await expect(charts).toBeVisible();
  await settings.click();
  await charts.getByLabel('Układ PDF', { exact: true }).selectOption('landscape');
  await charts.getByLabel('Siatki do publikacji', { exact: true }).check();
  await charts.getByLabel('Komentarz ze strzałką · Bieżący pomiar', { exact: true }).check();
  await charts.getByLabel('Komentarz · Bieżący pomiar', { exact: true }).fill('E2E-A2: fikcyjny komentarz');
  await charts.getByRole('button', { name: 'Zastosuj ustawienia', exact: true }).click(); await expect(charts).toBeHidden();
  await expect(frame.locator('#advCurrentArrowEnable')).toBeChecked(); await expect(frame.locator('#advCurrentArrowComment')).toHaveValue('E2E-A2: fikcyjny komentarz');
  await expect(frame.locator('#palPdfLayoutLandscape')).toBeChecked();
  await frame.evaluate(() => VildaHomeGrowth.openCharts());
  // Selecting a creator invokes the original button handler exactly once.
  await frame.evaluate(() => { window.__a2NativeCreator = []; VildaPublicationCreator.open = options => window.__a2NativeCreator.push(options); });
  await charts.locator('[data-chart-native="openChartCreatorBtn"]').click();
  await expect(charts).toBeHidden(); expect(await frame.evaluate(() => window.__a2NativeCreator.length)).toBe(1);
  // The sidebar's existing documents modal routes to this exact same editor.
  await frame.evaluate(() => VildaPatientDocuments.open());
  const docs = page.locator('#patientDocumentsDialog'); await expect(docs).toBeVisible();
  await docs.locator('[data-patient-documents-charts]').click(); await expect(charts).toBeVisible();
  await frame.evaluate(() => VildaVault.lock());
  await expect(page.getByRole('heading', { name: 'Kto się loguje?', exact: true })).toBeVisible();
  for (const remaining of page.frames()) await expect(remaining.locator('#vhomeGrowthChartsDialog:visible')).toHaveCount(0);
});

test('home charts: all three presets create native PDFs without changing the main reference or layout preference', async ({ page }) => {
  const { frame, id } = await setup(page);
  const saved = () => frame.evaluate(id => VildaVault.getPatient(id).then(patient => patient.snapshots), id);
  const storedBefore = await saved();
  const source = frame.getByRole('combobox', { name: 'Siatki referencyjne', exact: true });
  await source.selectOption('OLAF');
  await frame.waitForFunction(() => VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  const preferences = () => frame.evaluate(() => ({
    layout: VildaCentileLandscape.readLayout(), source: getCentileChartState().source,
  }));
  const before = await preferences();
  for (const [layout, expectedPages] of [['landscape', ['poziom']], ['portrait', ['pion', 'pion']]]) {
    await frame.evaluate(() => VildaHomeGrowth.openCharts());
    const chooser = frame.locator('#vhomeGrowthChartsDialog');
    const tile = chooser.locator(`[data-chart-preset="pal-${layout}"]`);
    await expect(tile).toHaveAccessibleName(layout === 'landscape' ? /Generuj PDF.*poziom.*1 strona A4/i : /Generuj PDF.*pion.*2 strony A4/i);
    expect(await preferences()).toEqual(before);
    const pages = await pdfZKafla(frame, tile);
    await expect(chooser).toBeHidden();
    expect(pages.map(orientacja)).toEqual(expectedPages);
    expect(await preferences()).toEqual(before);
  }
  await source.selectOption('PALCZEWSKA');
  await frame.waitForFunction(() => VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  const beforeOlaf = await preferences();
  await frame.evaluate(() => {
    const render = window.buildCentilePageCanvas;
    window.__renderedChartSources = [];
    window.buildCentilePageCanvas = function (options) {
      window.__renderedChartSources.push(options.chartSource);
      return render(options);
    };
    VildaHomeGrowth.openCharts();
  });
  const chooser = frame.locator('#vhomeGrowthChartsDialog');
  const pages = await pdfZKafla(frame, chooser.getByRole('button', { name: /Generuj PDF.*OLAF/i }));
  await expect(chooser).toBeHidden();
  expect(pages.map(orientacja)).toEqual(['pion']);
  expect(await frame.evaluate(() => window.__renderedChartSources)).toEqual(['OLAF']);
  expect(await preferences()).toEqual(beforeOlaf);
  expect(await saved()).toEqual(storedBefore);
});

test('home charts: Zemel opens its PDF in one click for a patient with Down syndrome', async ({ page }) => {
  const payload = fictionalPatient();
  payload.clinical = { downSyndrome: true };
  const { frame, id } = await setup(page, { payload });
  await frame.waitForFunction(id => {
    const state = VildaDsSource.getState();
    return state.patientId === id && state.population === 'DS' && state.status === 'ready';
  }, id);
  await frame.locator('#vhomeGenerateCharts').click();
  const chooser = frame.getByRole('dialog', { name: 'Generuj siatki', exact: true });
  await expect(chooser.locator('[data-chart-preset]')).toHaveCount(1);
  const zemel = chooser.getByRole('button', { name: /Generuj PDF.*Zemel 2015/i });
  expect((await pdfZKafla(frame, zemel)).map(orientacja)).toEqual(['pion']);
  await expect(chooser).toBeHidden();
});

test('home A2: forecast graphics preserve native published values, clamps, exclusions and complete qualifications', async ({ page }) => {
  const { frame } = await setup(page);
  const results = await frame.evaluate(() => {
    const base = { sex: 'M', ageYears: 13, ageMonths: 156, boneAgeYears: 12.5, currentHeightCm: 155, currentWeightKg: 44,
      motherHeightCm: 165, fatherHeightCm: 179, bp: { available: true, predictedAdultHeightCm: 179.2, errorBoundHalfWidthCm: 5.2 },
      rwt: { available: true, predictedAdultHeightCm: 177.8, errorBoundHalfWidthCm: 4.6 }, reinehr: { available: true, predictedAdultHeightCm: 176.5 },
      mphCm: 178.5, growthVelocityCmPerYear: 5.1 };
    const variants = [base, { ...base, currentHeightCm: 178, boneAgeYears: 10.5 }, { ...base, currentHeightCm: 190 }, { ...base, sex: 'F', ageYears: 14, ageMonths: 168, boneAgeYears: 15,
      postmenarcheal: true, menarcheAgeYears: 12, heightAtMenarcheCm: 145 }, { ...base, ageYears: 6, ageMonths: 72, boneAgeYears: 5 }];
    return variants.map(input => {
      const prediction = VildaGrowthCardC.computeFinalHeightPrediction(input), native = document.createElement('div');
      native.innerHTML = VildaGrowthCardC.render(input); const before = native.innerHTML, host = document.createElement('div');
      const view = VildaHomeGrowthViews.render({ tab: 'methods', native, panel: host, copy: node => node.cloneNode(true), data: { finalHeightPrediction: prediction, currentAgeMonths: input.ageMonths, boneAgeMonths: input.boneAgeYears * 12 } });
      const rows = Array.from(host.querySelectorAll('.vgcc-row'));
      const plotted = rows.filter(row => row.querySelector('.vhome-a2-range')).map(row => {
        const name = row.querySelector('.vgcc-nm').textContent.replace(/[–—−]/g, '-').toLowerCase();
        const method = prediction.methods.find(m => name.includes(m.label.replace(/[–—−]/g, '-').toLowerCase()));
        return { clamped: method.clamped, nativeSymmetric: !!row.querySelector('.vgcc-pm')?.textContent.includes('±'), hasBar: !!row.querySelector('.vhome-a2-error'), aria: row.querySelector('.vhome-a2-range').getAttribute('aria-label'),
          publication: method.publikacjaCm ?? method.cm, dot: parseFloat(row.querySelector('.vhome-a2-range-dot').getAttribute('cx')),
          barWidth: row.querySelector('.vhome-a2-error') ? parseFloat(row.querySelector('.vhome-a2-error').getAttribute('x2')) - parseFloat(row.querySelector('.vhome-a2-error').getAttribute('x1')) : null };
      });
      const selectors = ['.vgcc-hero', '.vgcc-nm', '.vgcc-val', '.vgcc-det-body', '.vgcc-hint'];
      const parity = selectors.every(selector => JSON.stringify(Array.from(native.querySelectorAll(selector), n => n.textContent)) === JSON.stringify(Array.from(host.querySelectorAll(selector), n => n.textContent)));
      view.dispose(); return { plotted, parity, unchanged: before === native.innerHTML, clamped: prediction.methods.some(m => m.clamped), excluded: prediction.methods.some(m => m.excluded) };
    });
  });
  expect(results.some(result => result.clamped)).toBe(true);
  expect(results.every(result => result.parity && result.unchanged)).toBe(true);
  expect(results.some(result => result.plotted.some(range => range.clamped && range.nativeSymmetric))).toBe(true);
  for (const result of results) for (const range of result.plotted) {
    expect(range.aria).toContain(range.publication.toLocaleString('pl-PL', { maximumFractionDigits: 1 }));
    expect(range.hasBar).toBe(range.nativeSymmetric);
    expect(range.dot).toBeGreaterThanOrEqual(0); expect(range.dot).toBeLessThanOrEqual(100);
    if (range.barWidth != null) { expect(range.barWidth).toBeGreaterThan(0); expect(range.barWidth).toBeLessThanOrEqual(100); }
  }
});

test('home A2: long native trajectory stays compact and every historical measurement keeps visible field labels', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { frame } = await setup(page);
  const dialog = await show(frame);
  const rows = dialog.locator('.vhome-growth-history-row');
  await expect(rows).toHaveCount(4);
  const labels = dialog.getByLabel('Etykiety pól');
  await expect(labels).toHaveValue('inline');
  async function expectLabeledMeasurements() {
    await Promise.all((await rows.all()).map(row => {
      const titles = ['Wiek', 'Wzrost', 'Masa', 'Wiek kostny'].map(title =>
        expect(row.locator('.vhome-growth-history-title').filter({ hasText: new RegExp('^' + title + '$') })).toBeVisible());
      const fields = ['lata', 'miesiące', 'cm', 'kg', 'lata'].flatMap((unit, index) => {
        const control = row.locator(`[data-growth-history-field="${index}"]`);
        const label = control.locator('..');
        return [expect(control).toHaveAccessibleName(/\S/), expect(label.locator('.vhome-growth-history-unit')).toHaveText(unit),
          expect(label.locator('.vhome-growth-history-caption')).toBeVisible()];
      });
      return Promise.all([...titles, ...fields]);
    }));
    await expect(dialog.locator('#vhomeGrowthRowsEmpty')).toBeHidden();
  }
  await expectLabeledMeasurements();
  const firstMeasurement = rows.first(), removeBox = await firstMeasurement.getByRole('button', { name: 'Usuń pomiar', exact: true }).boundingBox();
  const inputBoxes = await firstMeasurement.locator('input').evaluateAll(inputs => inputs.map(input => ({ top: input.getBoundingClientRect().top, width: input.getBoundingClientRect().width })));
  expect(Math.max(...inputBoxes.map(box => box.top)) - Math.min(...inputBoxes.map(box => box.top))).toBeLessThan(2);
  expect(removeBox.width).toBeLessThan(inputBoxes[2].width);
  await expect(dialog.locator('.vhome-growth-history')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const native = frame.locator('#advResults .adv-growth-result-block--trajectory');
  // Phase and segment prose remains in the interval details, with compact
  // native results shown on each chart control.
  expect(await native.locator('.vtap-seg').count()).toBeGreaterThan(0);
  const parts = await native.locator('.vtap-cards > .vtap-card:not(.vtap-hvc)').evaluateAll(cards => cards.map(card => {
    const value = card.querySelector('.big').cloneNode(true); value.querySelector('.d')?.remove();
    return { title: card.querySelector('.nm').textContent, value: value.textContent,
      raw: card.querySelector('.sub').textContent.split(' · SDS ')[0],
      delta: card.querySelector('.big .d')?.textContent ?? null, verdict: card.querySelector('.vdt')?.textContent ?? null };
  }));
  await dialog.getByRole('tab', { name: 'Analiza', exact: true }).click();
  const summaries = dialog.locator('.vhome-a2-metrics > .vhome-a2-metric-card');
  await expect(summaries).toHaveCount(3);
  await expect(summaries.locator('.vtap-seg')).toHaveCount(0);
  for (const [index, expected] of parts.entries()) {
    const card = summaries.nth(index);
    await expect(card.locator('.nm')).toHaveText(expected.title);
    await expect(card.locator('.big')).toHaveText(expected.value);
    await expect(card.locator('.sub')).toHaveText(expected.raw);
    if (expected.delta != null) await expect(card.locator('.vhome-a2-metric-delta')).toHaveText(expected.delta);
    if (expected.verdict != null) await expect(card.locator('.vdt')).toHaveText(expected.verdict);
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }
  await expect(dialog.locator('.vhome-a2-plot')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const intervals = dialog.locator('.vhome-a2-details');
  await intervals.locator('summary').click();
  await expect(intervals.locator('.vtap-tb')).toBeVisible();
  expect(await intervals.locator('.vtap-tb').textContent()).toBe(await native.locator('.vtap-tb').textContent());
  expect(await intervals.locator('.vtap-seg').allTextContents()).toEqual(await native.locator('.vtap-seg').allTextContents());
  await intervals.locator('summary').click();
  const plot = dialog.locator('.vhome-a2-plot'), stack = dialog.locator('.vhome-a2-metrics');
  await expect(dialog.locator('.vhome-a2-chart svg')).toBeVisible();
  const plotBox = await plot.boundingBox(), stackBox = await stack.boundingBox();
  expect(stackBox.y + stackBox.height).toBeLessThan(plotBox.y);
  expect(Math.abs(plotBox.x - stackBox.x)).toBeLessThan(2);
  const meta = dialog.locator('.vhome-a2-analysis > .vtap-meta');
  await expect(meta).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(meta.locator('.vtap-mchip').first()).toHaveCSS('border-top-left-radius', '4px');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
    await labels.selectOption('stack');
    await expectLabeledMeasurements();
    const measurement = rows.first();
    const tops = await measurement.locator('input').evaluateAll(inputs => inputs.map(input => Math.round(input.getBoundingClientRect().top)));
    expect(tops[0]).toBe(tops[1]);
    expect(new Set(tops.slice(2)).size).toBe(1);
    expect(tops[2]).toBeGreaterThan(tops[0]);
    await labels.selectOption('inline');
    await expect(measurement.locator('[data-growth-history-field="2"]').locator('..').locator('.vhome-growth-history-caption')).toHaveCSS('flex-direction', 'row');
    await expect(apply(dialog)).toBeDisabled();
    for (const tab of ['Dane i pomiary', 'Analiza']) {
      await dialog.getByRole('tab', { name: tab, exact: true }).click();
      expect(await dialog.locator('.vhome-dialog-body').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    }
    await expect(meta).toBeHidden();
    const heights = await summaries.evaluateAll(cards => cards.map(card => card.offsetHeight));
    const stripe = await summaries.nth(1).evaluate(card => getComputedStyle(card).borderInlineStartColor);
    const mass = summaries.nth(1).locator('[data-growth-metric="weight"]');
    await mass.click();
    await expect(mass).toHaveAttribute('aria-pressed', 'true');
    await expect(summaries.nth(1).locator('.nm')).toHaveCSS('text-decoration-line', 'underline');
    await expect(summaries.nth(1)).toHaveCSS('border-inline-start-color', stripe);
    await expect(summaries.nth(1)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(dialog.locator('.vhome-a2-plot-heading')).toHaveText('Przebieg pomiarów · Waga');
    await expect(dialog.locator('.vhome-a2-reading')).toHaveText(/Bieżąca wizyta.*kg/);
    expect(await summaries.evaluateAll(cards => cards.map(card => card.offsetHeight))).toEqual(heights);
  }
});

test('home A2: shows the distinct earlier BMI warning beside the summary', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const payload = fictionalPatient({ weight: 52.5 });
  payload.advanced.data.measurements.find(row => row.ageMonths === 120).weight = 46;
  payload.advanced.data.measurements.find(row => row.ageMonths === 144).weight = 49.5;
  const { frame } = await setup(page, { payload });
  const dialog = await show(frame, 'analysis');
  const isBmi = frame.locator('.nm', { hasText: /^BMI$/ });
  const native = frame.locator('#advResults .vtap-card').filter({ has: isBmi });
  const summary = dialog.locator('.vhome-a2-metric-card').filter({ has: isBmi });
  const warning = native.locator('.vtap-seg').filter({ hasText: /najpoważniejszy odcinek: 9 lat → 10 lat/ });
  await expect(warning).toHaveCount(1);
  await expect(summary.locator('.vtap-seg')).toHaveCount(1);
  await expect(summary.locator('.vtap-seg')).toBeVisible();
  await expect(summary.locator('.vtap-seg')).toHaveText(await warning.textContent());
  expect(await dialog.locator('.vhome-dialog-body').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
});

test('home growth: the saved patient trajectory plots its own points without current-form context', async ({ page }) => {
  const payload = fictionalPatient({age: 12, height: 149, weight: 42});
  payload.advanced.data.measurements = [{ageMonths: 132, height: 144, weight: 39}];
  const { frame, id } = await setup(page, {payload});
  const savedPatient = () => frame.evaluate(id => window.VildaVault.getPatient(id), id);
  const original = await savedPatient();
  // Keep the working measurement distinct from the two saved measurements.
  await frame.locator('#weight').fill('46');
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => VildaPersistence.readMainSession()?.user?.weight === 46);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', {name: 'Przegląd', exact: true}).click();
  const card = frame.locator('#vhomePatientOverview');
  const mobile = card.locator('select.vhome-b1-mobile-select');
  if (await mobile.isVisible()) await mobile.selectOption('traj');
  else await card.getByRole('tab', {name: 'Siatki centylowe', exact: true}).click();
  const charts = card.locator('[role="tabpanel"][data-tab="traj"]');
  const open = charts.getByRole('button', {name: 'Otwórz analizę trajektorii', exact: true});
  await expect(open).toBeVisible();
  // The preceding 42 → 46 kg edit also recalculates intake asynchronously.
  // Compare both full snapshots after the working session has that result.
  await expect.poll(() => frame.evaluate(() => {
    const intake = window.VildaPersistence.readMainSession()?.intake;
    return { weights: intake?.history?.map(point => point.weight), energy: intake?.estKcalPerDay };
  })).toEqual({ weights: [39, 46], energy: 2332 });
  const before = await snapshot(frame);
  const savedWeights = await charts.locator('.vtap[data-vhome-trajectory]').evaluate(panel =>
    JSON.parse(panel.dataset.vhomeTrajectory).points.map(point => point.weight));
  expect(savedWeights).toEqual([39, 42]);
  await open.click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await expect(dialog).toBeVisible();
  const analysis = dialog.locator('#vhomeGrowthPanel-analysis');
  await expect(analysis.getByText('Trajektoria z zapisanych pomiarów w Karcie pacjenta', { exact: true })).toBeVisible();
  await analysis.locator('[data-growth-metric="weight"]').click();
  await expect(analysis.locator('.vhome-a2-chart circle')).toHaveCount(2);
  await expect(analysis.locator('.vhome-a2-reading')).toContainText('Ostatni zapisany pomiar');
  await expect(analysis.locator('.vhome-a2-reading')).toContainText('42 kg');
  await expect(analysis.locator('.vhome-a2-growth-family, .vhome-a2-link')).toHaveCount(0);
  await expect(dialog.locator('[data-growth-document="report"]')).toBeDisabled();
  await dialog.getByRole('button', { name: /^(Anuluj|Zamknij)$/ }).click();
  expect(await snapshot(frame)).toEqual(before);
  expect(await savedPatient()).toEqual(original);
  await page.reload();
  await readyForPatient(page, { pro: true });
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.intake)).toEqual(before.session.intake);
  expect(await savedPatient()).toEqual(original);
});

// Exercise the component's first-allocation boundary directly after the
// native Clear. Rapid intake explicitly starts a visit before its first edit.
async function anonymousGrowthBase(frame) {
  await frame.evaluate(() => clearAllData());
  await expect(frame.locator('#vhomeGabinetStart')).toBeVisible();
  await expect(frame.locator('#vhomeGrowthExpand')).toBeEnabled();
  await frame.waitForFunction(() => VildaDataImportExport.getSaveReadiness().ready
    && !VildaDataImportExport.isMainSessionAutosavePaused()
    && VildaSaveStatusIndicator.getCurrentDecision().ready);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
}

test('home growth regression: first anonymous native allocation retains the draft and a second visit invalidates it', async ({ page }) => {
  const frame = await createFictionalAccount(page); await anonymousGrowthBase(frame);
  const dialog = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  // Keep original OPEN, the native producer and the first validation in one
  // task. No native queued writer can allocate the visit before this actor.
  const allocation = await frame.evaluate(() => {
    for (const [id, value] of Object.entries({ age: '13', height: '158', weight: '46' })) document.getElementById(id).value = value;
    const read = () => {
      const payload = VildaDataImportExport.captureCurrentUserDataReadOnly(); delete payload.timestampISO;
      const session = VildaPersistence.readMainSession(); if (session) delete session.timestampISO;
      return { payload, session, activity: VildaPubertyAssessmentState.getActivityRevision() };
    };
    const before = read(), nativeMother = document.getElementById('advMotherHeight').value;
    const opened = VildaHomeGrowth.open('data'), host = document.getElementById('vhomeGrowthDialog');
    const afterOpen = read();
    const visit = VildaVisitContext.capture(VildaDataImportExport.captureCurrentUserDataReadOnly(), { patientId: null });
    if (opened) document.getElementById('vhomeGrowthTab-data').click();
    return { opened, before, afterOpen, after: read(), nativeMother, visit,
      nativeVisit: VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true }), open: !!host?.open };
  });
  expect(allocation.opened).toBe(true); expect(allocation.before.payload).not.toHaveProperty('visit');
  expect(allocation.afterOpen).toEqual(allocation.before);
  expect(allocation.visit).toMatchObject({ version: 1, patientId: null, origin: 'explicit' });
  expect(allocation.visit.visitId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(allocation.open).toBe(true); await expect(dialog).toBeVisible();
  expect(allocation.nativeVisit).toEqual(allocation.visit);
  expect(allocation.after.payload.visit).toEqual(allocation.visit);
  // Compare the complete snapshots from the one controlled actor. Ordinary
  // autosave may legitimately settle after this evaluate returns.
  const after = structuredClone(allocation.after);
  delete after.payload.visit; expect(after).toEqual(allocation.before);
  await field(dialog, 'advMotherHeight').fill('169');
  const replacement = await frame.evaluate(() => {
    const visit = VildaVisitContext.beginNew({ patientId: null });
    document.querySelector('#vhomeGrowthDialog .vhome-dialog-apply').click();
    return visit;
  });
  expect(replacement.visitId).not.toBe(allocation.visit.visitId);
  await expect(dialog).toBeHidden(); await expect(frame.locator('#advMotherHeight')).toHaveValue(allocation.nativeMother);
  expect(await frame.evaluate(() => VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true }))).toEqual(replacement);
});

test('home growth regression: blank family and history cancel purely; immediate anonymous Apply persists the complete draft', async ({ page }) => {
  const frame = await createFictionalAccount(page); await anonymousGrowthBase(frame);
  page.once('dialog', confirmation => confirmation.accept());
  // Isolate the pure UI actor from unrelated queued native derivation/autosave.
  // Use the same complete snapshot projection as snapshot(frame), without
  // dropping clinical fields, calculation fingerprints, session or activity.
  const cancelled = await frame.evaluate(() => {
    const read = () => {
      const payload = VildaDataImportExport.captureCurrentUserDataReadOnly(); delete payload.timestampISO;
      const session = VildaPersistence.readMainSession(); if (session) delete session.timestampISO;
      return { payload, session, activity: VildaPubertyAssessmentState.getActivityRevision() };
    };
    const before = read();
    document.querySelector('[data-growth-open="data"]').click();
    const host = document.getElementById('vhomeGrowthDialog'), opened = !!host?.open;
    if (!opened) return { opened };
    const closedFolds = host.querySelectorAll('.vhome-growth-fold[open]').length;
    host.querySelector('#vhomeGrowthTab-methods').click();
    host.querySelector('[data-growth-forecast-editor] .vhome-growth-fold > summary').click();
    host.querySelector('#vhomeGrowthTab-data').click();
    const familyBeforeHistory = !!(host.querySelector('.vhome-growth-family')
      .compareDocumentPosition(host.querySelector('.vhome-growth-history')) & Node.DOCUMENT_POSITION_FOLLOWING);
    const afterOpen = read();
    const edit = (node, value) => { node.value = value; node.dispatchEvent(new Event('input', { bubbles: true })); };
    edit(host.querySelector('[data-growth-field="advMotherHeight"]'), '167');
    host.querySelector('[data-growth-add]').click();
    const row = host.querySelector('[data-growth-row^="new-"]');
    for (const [index, value] of [[0, '12'], [1, '0'], [2, '153'], [3, '40']]) edit(row.querySelector(`[data-growth-history-field="${index}"]`), value);
    const draft = { mother: host.querySelector('[data-growth-field="advMotherHeight"]').value,
      history: [0, 1, 2, 3].map(index => row.querySelector(`[data-growth-history-field="${index}"]`).value),
      applyEnabled: !host.querySelector('.vhome-dialog-apply').disabled };
    const duringDraft = read();
    host.querySelector('.vhome-dialog-cancel').click();
    return { opened, closedFolds, familyBeforeHistory, before, afterOpen, draft, duringDraft,
      openAfterCancel: host.open, afterCancel: read() };
  });
  expect(cancelled.opened).toBe(true); expect(cancelled.closedFolds).toBe(0); expect(cancelled.familyBeforeHistory).toBe(true);
  expect(cancelled.before.payload).not.toHaveProperty('visit'); expect(cancelled.before.payload.user.age).toBeNull();
  expect(cancelled.draft).toEqual({ mother: '167', history: ['12', '0', '153', '40'], applyEnabled: true });
  expect(cancelled.afterOpen).toEqual(cancelled.before);
  expect(cancelled.duringDraft).toEqual(cancelled.before);
  expect(cancelled.openAfterCancel).toBe(false); expect(cancelled.afterCancel).toEqual(cancelled.before);
  const measurements = { age: '13', height: '158', weight: '46' };
  const fast = await frame.evaluate(measurements => {
    // Notify the native shared-form writer exactly as a field edit does.
    // Keep these events, opening and Apply in one turn so a queued autosave
    // cannot allocate the anonymous visit before Apply is exercised.
    for (const [id, value] of Object.entries(measurements)) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    // The controlled seed uses the same native constraint updater as the UI.
    // It only projects the current main age onto native historical inputs.
    updateAdvAgeMax();
    const opened = VildaHomeGrowth.open('data'), host = document.getElementById('vhomeGrowthDialog');
    const edit = (node, value) => { node.value = value; node.dispatchEvent(new Event('input', { bubbles: true })); };
    if (!opened) return { opened };
    edit(host.querySelector('[data-growth-field="advMotherHeight"]'), '167');
    host.querySelector('[data-growth-add]').click();
    const row = host.querySelector('[data-growth-row^="new-"]');
    for (const [index, value] of [[0, '12'], [1, '0'], [2, '153'], [3, '40']]) edit(row.querySelector(`[data-growth-history-field="${index}"]`), value);
    const copiedHistoryAgeMax = row.querySelector('[data-growth-history-field="0"]').max;
    const invalidBeforeApply = Array.from(host.querySelectorAll('input:enabled, select:enabled'))
      .filter(control => !control.checkValidity()).map(control => ({ field: control.getAttribute('aria-label'),
        value: control.value, min: control.min, max: control.max, step: control.step, message: control.validationMessage }));
    const beforeApplyVisit = VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true });
    let notifications = 0, firstNotificationVisit = null;
    const observe = event => {
      if (!document.getElementById('advancedGrowthSection').contains(event.target)) return;
      notifications += 1;
      if (notifications === 1) firstNotificationVisit = VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true });
    };
    window.addEventListener('input', observe, true); window.addEventListener('change', observe, true);
    try { host.querySelector('.vhome-dialog-apply').click(); }
    finally { window.removeEventListener('input', observe, true); window.removeEventListener('change', observe, true); }
    return { opened, open: host.open, copiedHistoryAgeMax, invalidBeforeApply, beforeApplyVisit, firstNotificationVisit, notifications,
      visit: VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true }) };
  }, measurements);
  expect(fast.copiedHistoryAgeMax).toBe('13'); expect(fast.invalidBeforeApply).toEqual([]);
  expect(fast).toMatchObject({ opened: true, open: false, beforeApplyVisit: null });
  expect(fast.notifications).toBeGreaterThan(0); expect(fast.firstNotificationVisit).toEqual(fast.visit);
  expect(fast.visit).toMatchObject({ patientId: null, origin: 'explicit' });
  await expect(frame.locator('#advMotherHeight')).toHaveValue('167');
  await expect.poll(() => frame.evaluate(() => {
    const session = VildaPersistence.readMainSession();
    const shared = VildaPersistence.readShared();
    return { shared: { age: shared?.age, height: shared?.height, weight: shared?.weight },
      mother: session?.advanced?.motherHeight, visit: session?.visit,
      history: session?.advanced?.data?.measurements?.some(row => row.ageMonths === 144 && row.height === 153 && row.weight === 40) };
  })).toEqual({ shared: measurements, mother: 167, visit: fast.visit, history: true });
  await page.reload({ waitUntil: 'load' }); await expect(frame.locator('#advMotherHeight')).toHaveValue('167');
  // Shared controls can be restored before the native main-session producer.
  const startup = await frame.evaluate(() => VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(startup.ready).toBe(true);
  const restored = await frame.evaluate(() => VildaDataImportExport.captureCurrentUserDataReadOnly());
  expect(restored.visit).toEqual(fast.visit);
  expect(restored.user).toMatchObject({ age: 13, height: 158, weight: 46 });
  expect(restored.advanced.data.measurements).toContainEqual(expect.objectContaining({ ageMonths: 144, height: 153, weight: 40 }));
});

test('home growth regression: clinical changes and native restore, choice or account boundaries reject the original draft', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  for (const boundary of ['clinical-diff', 'vilda:state-restored', 'vilda:load-choice-applied', 'account-session-loss']) {
    await test.step(boundary, async () => {
      await anonymousGrowthBase(frame);
      const result = await frame.evaluate(reason => {
        for (const [id, value] of Object.entries({ age: '13', height: '158', weight: '46' })) document.getElementById(id).value = value;
        const nativeMother = document.getElementById('advMotherHeight').value;
        const opened = VildaHomeGrowth.open('data'), host = document.getElementById('vhomeGrowthDialog');
        const beforeVisit = VildaVisitContext.capture({ user: {} }, { patientId: null, readOnly: true });
        if (!opened) return { opened };
        const draftMother = host.querySelector('[data-growth-field="advMotherHeight"]');
        draftMother.value = '169'; draftMother.dispatchEvent(new Event('input', { bubbles: true }));
        if (reason === 'clinical-diff') {
          // Deliberately omit an event. Full clinical data must still be checked,
          // including fields outside the short owner/basics comparison.
          document.getElementById('advFatherHeight').value = '181';
          VildaVisitContext.capture(VildaDataImportExport.captureCurrentUserDataReadOnly(), { patientId: null });
          document.getElementById('vhomeGrowthTab-data').click();
        } else if (reason === 'account-session-loss') VildaVault.lock();
        else document.dispatchEvent(new CustomEvent(reason, { detail: { source: 'fictional-growth-component-boundary' } }));
        return { opened, beforeVisit, nativeMother, open: host.open, mother: document.getElementById('advMotherHeight').value,
          father: document.getElementById('advFatherHeight').value, unlocked: VildaVault.isUnlocked() };
      }, boundary);
      expect(result).toMatchObject({ opened: true, beforeVisit: null, open: false });
      const dialog = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true }); await expect(dialog).toBeHidden();
      expect(result.mother).toBe(boundary === 'account-session-loss' ? '' : result.nativeMother);
      if (boundary === 'clinical-diff') expect(result.father).toBe('181');
      if (boundary === 'account-session-loss') expect(result.unlocked).toBe(false);
    });
  }
});

async function checkExplicitCopy(frame, before) {
  expect(await frame.evaluate(() => {
    vildaPersistFlushNow({ force: true });
    return VildaDataImportExport.saveMainSessionNow();
  })).toBe(true);
  const written = await snapshot(frame);
  expectNewCopy(before, written);
  return written;
}

// The native #advReportAnon preference emits a bubbling change. It schedules a
// real session write even though anonymisation is a device-only setting.
// Separate that write from the test's own flush and check both generations.
async function checkReportPreference(frame, before) {
  const automatic = await snapshot(frame);
  expectNewCopy(before, automatic);
  return checkExplicitCopy(frame, automatic);
}

test('home growth: Epikryza and report anonymisation reuse the native report actors', async ({ page }) => {
  const { frame } = await setup(page, { shell: true });
  await frame.evaluate(() => { vildaPersistFlushNow({ force: true }); VildaDataImportExport.saveMainSessionNow(); });
  const before = await snapshot(frame), dialog = await show(frame);
  const documents = dialog.getByRole('region', { name: 'Siatki i raport', exact: true });
  await expect(documents.locator('[data-growth-document]')).toHaveText(['Generuj siatki', 'Raport wzrastania', 'Epikryza']);
  const epicrisis = documents.locator('[data-growth-document="epicrisis"]');
  const anon = documents.getByLabel('Anonimizuj raport wzrastania — tylko inicjały (np. „N.F.”)', { exact: true });
  await expect(epicrisis).toBeEnabled();
  await expect(anon).not.toBeChecked();
  // The preference is the native device setting shared with the hidden report control.
  expect(await snapshot(frame)).toEqual(before);
  await anon.check();
  await expect(frame.locator('#advReportAnon')).toBeChecked();
  expect(await frame.evaluate(() => localStorage.getItem('vilda-adv-report-anon-v1'))).toBe('1');
  expect(await frame.evaluate(() => VildaAdvancedGrowth.advGrowthResolveReportPatientName())).toBe('F.A.');
  await expect(documents.locator('[data-growth-document="report"]')).toBeEnabled();
  const written = await checkReportPreference(frame, before);
  // An unapplied draft blocks the generator exactly like the report.
  const mother = field(dialog, 'advMotherHeight'), original = await mother.inputValue();
  await mother.fill('171');
  await expect(epicrisis).toBeDisabled();
  expect(await frame.evaluate(() => VildaHomeGrowth.canOpenEpicrisis())).toBe(false);
  await mother.fill(original);
  await expect(epicrisis).toBeEnabled();
  await epicrisis.click();
  await expect(dialog).toBeHidden();
  const overlay = frame.getByRole('dialog', { name: 'Generator epikryzy', exact: true });
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Zamknij', exact: true }).click();
  await expect(overlay).toBeHidden();
  expect(await snapshot(frame)).toEqual(written);
  await checkExplicitCopy(frame, written);
  const reopened = await show(frame);
  const anonAgain = reopened.getByLabel('Anonimizuj raport wzrastania — tylko inicjały (np. „N.F.”)', { exact: true });
  await expect(anonAgain).toBeChecked();
  await anonAgain.uncheck();
  await expect(frame.locator('#advReportAnon')).not.toBeChecked();
  expect(await frame.evaluate(() => localStorage.getItem('vilda-adv-report-anon-v1'))).toBeNull();
});

test('home documents: Epikryza and report anonymisation sit beside the native growth report', async ({ page }) => {
  const { frame } = await setup(page, { shell: true });
  await frame.evaluate(() => { vildaPersistFlushNow({ force: true }); VildaDataImportExport.saveMainSessionNow(); });
  const before = await snapshot(frame), docs = await openPatientDocuments(page);
  await expect(docs).toHaveAttribute('data-patient-documents-home', '');
  await expect(docs.locator('.vilda-patient-documents-home-extras > button strong'))
    .toHaveText(['Raporty PDF i pakiet', 'Kopiuj opis pacjenta', 'Epikryza']);
  const label = 'Anonimizuj raport wzrastania — tylko inicjały (np. „N.F.”)';
  const centerAnon = docs.locator('.vilda-patient-documents-home-center').getByLabel(label, { exact: true });
  await expect(centerAnon).toBeVisible();
  await expect(centerAnon).not.toBeChecked();
  expect(await snapshot(frame)).toEqual(before);
  await centerAnon.check();
  await expect(frame.locator('#advReportAnon')).toBeChecked();
  expect(await frame.evaluate(() => localStorage.getItem('vilda-adv-report-anon-v1'))).toBe('1');
  // The PDF package generates the same growth report and shows the same preference.
  await docs.locator('[data-patient-documents-package]').click();
  const packageAnon = docs.locator('.vilda-patient-documents-pdf').getByLabel(label, { exact: true });
  await expect(packageAnon).toBeChecked();
  await packageAnon.uncheck();
  await expect(frame.locator('#advReportAnon')).not.toBeChecked();
  expect(await frame.evaluate(() => localStorage.getItem('vilda-adv-report-anon-v1'))).toBeNull();
  await docs.locator('[data-patient-documents-package-back]').click();
  await expect(centerAnon).not.toBeChecked();
  await centerAnon.check();
  expect(await frame.evaluate(() => VildaAdvancedGrowth.advGrowthResolveReportPatientName())).toBe('F.A.');
  await checkReportPreference(frame, before);
  // Epikryza closes the top-layer documents dialog before the native generator opens.
  await docs.locator('[data-patient-documents-epicrisis]').click();
  await expect(docs).toBeHidden();
  const overlay = frame.getByRole('dialog', { name: 'Generator epikryzy', exact: true });
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Zamknij', exact: true }).click();
  await expect(overlay).toBeHidden();
  // The entry follows the native report actions: hidden there, unavailable here.
  await frame.evaluate(() => VildaAdvancedGrowth.updateAdvancedGrowthReportButtonVisibility(true));
  expect(await frame.evaluate(() => VildaHomeGrowth.canOpenEpicrisis())).toBe(false);
  expect(await frame.evaluate(() => VildaHomeGrowth.openEpicrisis())).toBe(false);
  await expect(overlay).toBeHidden();
});
