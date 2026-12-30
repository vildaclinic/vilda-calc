import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const NATIVE_IDS = ['firstName', 'lastName', 'name', 'dobInput', 'age', 'ageMonths', 'sex', 'height', 'weight',
  'currentSummaryCard', 'currentSummaryContent', 'metabolicSummaryBtn', 'clearAllDataBtn',
  'resultsModeToggle', 'dataToggleContainer', 'sourcePalczewska', 'sourceOlaf', 'sourceWho'];

function withoutCaptureTime(payload) {
  // Capture time changes on collection; measurement date, visit identity,
  // clinical values, history and every other persisted field still count.
  const result = structuredClone(payload);
  delete result.timestampISO;
  return result;
}

function withoutPresentationMode(payload) {
  const result = withoutCaptureTime(payload);
  delete result.zscore.resultsMode;
  return result;
}

async function installWorkspace(page, { enabled = true } = {}) {
  await page.addInitScript(({ enabled, ids }) => {
    if (!enabled && sessionStorage.getItem('__homeE2eEnableWorkspace') !== 'true') {
      // The migration case starts from a saved form made by the former release.
      Object.defineProperty(window, '__VILDA_HOME_WORKSPACE_PREVIEW__', {value: false});
      Object.defineProperty(window, '__VILDA_HOME_GABINET_PREVIEW__', {value: false});
    }
    window.__homeCopiedSummaries = [];
    window.__homeModeChanges = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText(text) { window.__homeCopiedSummaries.push(text); return Promise.resolve(); }
    } });
    // Retain references to the native controls at document readiness, then
    // check that refreshes keep their identities and never duplicate their IDs.
    document.addEventListener('DOMContentLoaded', () => {
      window.__homeNativeNodes = ids.map(id => document.getElementById(id));
    }, { once: true });
    document.addEventListener('change', event => {
      if (event.target.id !== 'resultsModeToggle') return;
      window.__homeModeChanges.push({
        checked: event.target.checked,
        access: window.VildaProAccess?.hasAccess() === true,
        unlocked: window.VildaVault?.isUnlocked() === true,
        authReady: window.VildaAuthUI?.isBootReady() === true,
        restoring: !!(window.__vildaPersistRestoring || window.__vildaSuspendIntakeUserReset
          || window.VildaDataImportExport?.isMainSessionRestorePending() || window.VildaDobAge?.restorePending()),
      });
    }, true);
  }, { enabled, ids: NATIVE_IDS });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
}

async function settledRestore(page) {
  // Read-only: readyForPatient() also enables the native toggle, which would
  // conceal a missing workspace doctor-mode policy after Restore or reload.
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaPersistRuntime?.getSnapshot().initialized && window.VildaSummaryTabs
    && typeof window.collectUserData === 'function' && !window.__vildaPersistRestoring
    && !window.__vildaLustroWpis && !window.__vildaSuspendIntakeUserReset
    && !window.VildaDataImportExport?.isMainSessionRestorePending()
    && !window.VildaDobAge?.restorePending());
  await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));
}

async function openWorkspace(page) {
  await installWorkspace(page);
  const fixture = await createFictionalVault(page);
  await loadPatient(page, fixture.ids.a, 'restore');
  await settledRestore(page);
  await expect(page.locator('html')).toHaveClass(/vilda-home-workspace/);
  await expect(page.locator('#currentSummaryCard')).toBeVisible();
  return fixture;
}

async function collect(page) {
  return withoutCaptureTime(await page.evaluate(() => window.collectUserData()));
}

async function referenceMirror(page) {
  await expect.poll(() => page.evaluate(() => {
    const select = document.querySelector('.vhome-reference-select');
    const radios = [...document.querySelectorAll('#dataToggleContainer input[name=dataSource]')];
    const checked = radios.find(radio => radio.checked);
    return !!(select && select.value === (checked ? checked.value : '')
      && select.options.length === radios.length
      && radios.every(radio => {
        const option = [...select.options].find(item => item.value === radio.value);
        return option && option.disabled === radio.disabled;
      }));
  })).toBe(true);
}

test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus || page.isClosed()) return;
  const state = await page.evaluate(() => ({
    classes: document.documentElement.className,
    checked: document.getElementById('resultsModeToggle')?.checked,
    professionalMode: window.professionalMode,
    access: window.VildaProAccess?.hasAccess(), unlocked: window.VildaVault?.isUnlocked(),
    authReady: window.VildaAuthUI?.isBootReady(),
    restoring: window.__vildaPersistRestoring, mirror: window.__vildaLustroWpis,
    intakeReset: window.__vildaSuspendIntakeUserReset,
    mainPending: window.VildaDataImportExport?.isMainSessionRestorePending(),
    dobPending: window.VildaDobAge?.restorePending(), modeChanges: window.__homeModeChanges,
    tabs: window.VildaSummaryTabs?.getState(), chart: window.VildaCentileLivePanel?.getState(),
  })).catch(() => null);
  await info.attach('workspace-state.json', { body: JSON.stringify(state, null, 2), contentType: 'application/json' });
});

test('preview workspace: native nodes, calculations, history, clipboard and guarded clear retain their owners', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = await openWorkspace(page);
  await expect(page.locator('.vhome-visit-date')).toHaveText('17.06.2026');
  await expect(page.locator('#firstName')).toHaveValue('Antoni');
  await expect(page.locator('#lastName')).toHaveValue('Fikcyjny');
  expect(await page.evaluate(() => window.__homeNativeNodes.every(node => node
    && document.getElementById(node.id) === node && document.querySelectorAll('#' + node.id).length === 1))).toBe(true);
  expect(await page.evaluate(() => document.getElementById('height').ownerDocument === document
    && document.getElementById('height').form === document.getElementById('calcForm'))).toBe(true);
  const reference = page.locator('.vhome-reference-select');
  const clinicalBeforeSource = await collect(page);
  await reference.selectOption('PALCZEWSKA');
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await referenceMirror(page);
  await reference.selectOption('OLAF');
  await expect(page.locator('#sourceOlaf')).toBeChecked();
  await referenceMirror(page);
  const clinicalAfterSource = await collect(page);
  expect(clinicalAfterSource.user).toEqual(clinicalBeforeSource.user);
  expect(clinicalAfterSource.advanced.data.measurements).toEqual(clinicalBeforeSource.advanced.data.measurements);
  const before = await collect(page);
  await page.evaluate(() => { window.VildaHomeWorkspace.start(); window.VildaHomeWorkspace.refresh(); });
  expect(await collect(page)).toEqual(before);
  const saved = await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a);
  const header = page.locator('#vhomeGabinetHeader');
  await header.getByRole('tab', {name: 'Historia wizyt', exact: true}).click();
  const history = page.getByRole('tabpanel', {name: 'Historia wizyt', exact: true});
  await history.getByRole('button', {name: 'Lista', exact: true}).click();
  await expect(history.locator('.vhs-list button[data-visit-id]')).toHaveCount(1);
  await header.getByRole('tab', {name: 'Analiza', exact: true}).click();
  await expect(history).toBeHidden();
  expect(await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a)).toEqual(saved);
  expect(await collect(page)).toEqual(before);
  // At 390px the WebKit driver can keep scrolling between pointerdown
  // and pointerup after History. Bring the button into view before each
  // real click. Verify that one click produces exactly one clipboard write.
  const copySummary = page.locator('#metabolicSummaryBtn');
  await copySummary.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await copySummary.click();
  await expect.poll(() => page.evaluate(() => window.__homeCopiedSummaries.length)).toBe(1);
  const copied = await page.evaluate(() => window.__homeCopiedSummaries[0]);
  expect(copied).toContain('BMI:');
  await page.getByRole('tab', { name: 'Siatka centylowa', exact: true }).click();
  await expect(page.locator('#vildaSummaryChartPanel svg.vilda-centile-live-preview')).toBeVisible();
  await copySummary.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await copySummary.click();
  await expect.poll(() => page.evaluate(() => window.__homeCopiedSummaries.length)).toBe(2);
  expect(await page.evaluate(() => window.__homeCopiedSummaries[1])).toBe(copied);
  expect(await collect(page)).toEqual(before);
  await page.locator('#height').fill('160');
  await page.locator('#height').blur();
  await expect.poll(() => page.evaluate(() => Number(window.collectUserData().user.height))).toBe(160);
  await page.locator('#clearAllDataBtn').click();
  const clear = page.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
  await expect(clear).toBeVisible();
  await clear.getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij' }).click();
  await expect(page.locator('#height')).toHaveValue('');
  await expect(page.locator('#weight')).toHaveValue('');
  await expect(page.locator('#vhomeGabinetStart')).toBeVisible();
  await expect(header.getByRole('tab', { name: 'Historia wizyt', exact: true })).toBeHidden();
  await expect(page.locator('#metabolicSummaryBtn')).toBeDisabled();
  await expect(page.locator('.vhome-reference')).toBeHidden();
  await referenceMirror(page);
  expect(await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a)).toEqual(saved);
});

test('preview workspace: reference select mirrors native radios, restore, fallback and comparison without extra persisted state', async ({ page }) => {
  await installWorkspace(page);
  const fixture = await createFictionalVault(page);
  await settledRestore(page);
  // Begin with the real empty form. Its native update hides the source group;
  // no fixture edits either this control's styles or the workspace parent.
  await expect(page.locator('#height')).toHaveValue('');
  await expect(page.locator('#weight')).toHaveValue('');
  await expect.poll(() => page.locator('#dataToggleContainer').evaluate(toggle =>
    toggle.hidden || toggle.style.display === 'none')).toBe(true);
  await expect(page.locator('.vhome-reference')).toBeHidden();
  await loadPatient(page, fixture.ids.a, 'restore');
  await settledRestore(page);
  await expect(page.locator('#height')).toHaveValue('158');
  await expect(page.locator('#weight')).toHaveValue('46');
  await expect.poll(() => page.locator('#dataToggleContainer').evaluate(toggle => toggle.style.display)).toBe('flex');
  // Safari used to read computed display:none from this hidden parent and
  // leave it hidden forever, despite the native child returning to inline flex.
  await expect(page.locator('.vhome-reference')).toBeVisible();
  const reference = page.locator('.vhome-reference-select');
  await expect(reference).toBeVisible();
  await expect(reference).toHaveAccessibleName(/Siatki referencyjne/);
  expect(await reference.evaluate(select => ({ id: select.hasAttribute('id'), name: select.hasAttribute('name'),
    labeled: select.parentElement.tagName === 'LABEL' && select.parentElement.classList.contains('vhome-reference-label') })))
    .toEqual({ id: false, name: false, labeled: true });
  await expect(page.locator('.vhome-reference-native #dataToggleContainer')).toHaveCount(1);
  await expect(page.locator('.vhome-reference-native')).toBeHidden();
  await expect(page.locator('#dataToggleContainer')).toBeHidden();
  await expect(page.locator('.vhome-reference input[name=dataSource]')).toHaveCount(3);
  expect(await page.evaluate(() => window.__homeNativeNodes.filter(node => /^(dataToggleContainer|source)/.test(node.id))
    .every(node => document.getElementById(node.id) === node))).toBe(true);
  await referenceMirror(page);
  await page.evaluate(() => {
    window.__homeReferenceClicks = [];
    window.__homeReferenceEvents = { proxyInput: 0, proxyChange: 0, nativeChanges: [] };
    document.addEventListener('click', event => {
      if (event.target.matches('#dataToggleContainer input[name=dataSource]')) window.__homeReferenceClicks.push(event.target.id);
    }, true);
    document.addEventListener('input', event => {
      if (event.target.matches('.vhome-reference-select')) window.__homeReferenceEvents.proxyInput++;
    }, true);
    document.addEventListener('change', event => {
      if (event.target.matches('.vhome-reference-select')) window.__homeReferenceEvents.proxyChange++;
      if (event.target.matches('#dataToggleContainer input[name=dataSource]')) window.__homeReferenceEvents.nativeChanges.push(event.target.value);
    }, true);
  });
  await reference.selectOption('PALCZEWSKA');
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await referenceMirror(page);
  expect(await page.evaluate(() => window.__homeReferenceClicks.at(-1))).toBe('sourcePalczewska');
  expect(await page.evaluate(() => window.__homeReferenceEvents))
    .toEqual({ proxyInput: 0, proxyChange: 0, nativeChanges: ['PALCZEWSKA'] });
  await expect.poll(() => page.evaluate(() => window.collectUserData().zscore.dataSource)).toBe('PALCZEWSKA');
  await expect(page.locator('#dataToggleContainer')).toHaveAttribute('data-manual', '1');
  await expect(page.locator('#dataToggleContainer')).toHaveAttribute('data-preferred-source', 'PALCZEWSKA');
  const payload = await collect(page);
  expect(Object.keys(payload.zscore).sort()).toEqual(['dataSource', 'resultsMode']);
  expect(await page.evaluate(() => [...new FormData(document.getElementById('calcForm'))]
    .filter(([name]) => name === 'dataSource'))).toEqual([['dataSource', 'PALCZEWSKA']]);
  await page.evaluate(() => window.VildaHomeWorkspace.refresh());
  expect(await collect(page)).toEqual(payload);
  const manualId = await page.evaluate(async ({record, patientId}) =>
    (await window.VildaVault.savePatient(record, {patientId, dedup: false})).patientId,
    {record: payload, patientId: fixture.ids.a});
  expect(manualId).toBe(fixture.ids.a);
  await loadPatient(page, fixture.ids.b, 'restore');
  await settledRestore(page);
  await loadPatient(page, manualId, 'restore');
  await settledRestore(page);
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await expect(reference).toHaveValue('PALCZEWSKA');
  await referenceMirror(page);
  expect((await collect(page)).zscore.dataSource).toBe(payload.zscore.dataSource);
  const beforeReload = await collect(page);
  await page.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  await page.reload({ waitUntil: 'load' });
  await settledRestore(page);
  await showRestoredAnalysis(page);
  await expect(reference).toHaveValue('PALCZEWSKA');
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await referenceMirror(page);
  expect(await collect(page)).toEqual(beforeReload);
  await page.getByRole('tab', { name: 'Siatka centylowa', exact: true }).click();
  await expect(page.locator('#vildaSummaryChartPanel svg.vilda-centile-live-preview')).toBeVisible();
  expect(await page.evaluate(async () => {
    const snapshot = await window.VildaCentileLiveData.getSnapshot({ mode: 'summary' });
    return { requested: snapshot.requestedSource, source: snapshot.source, population: snapshot.population };
  })).toEqual({ requested: 'PALCZEWSKA', source: 'PALCZEWSKA', population: 'OGOLNA' });

  // A saved OLAF preference cannot bypass its native minimum age. The select
  // mirrors the real fallback and disabled states after applying a younger patient.
  const young = fictionalPatient({ firstName: 'Celina', sex: 'F', age: 2, height: 86, weight: 12,
    note: 'E2E-LIVE-REFERENCE-FALLBACK' });
  young.advanced.data.measurements = [];
  young.chartCreator.growth.free = { height: [], weight: [] };
  const youngId = await page.evaluate(async record => (await window.VildaVault.savePatient(record, { dedup: false })).patientId, young);
  await loadPatient(page, youngId, 'restore');
  await settledRestore(page);
  await expect(page.locator('#sourceOlaf')).toBeDisabled();
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await expect(reference).toHaveValue('PALCZEWSKA');
  await expect(reference.locator('option[value=OLAF]')).toHaveJSProperty('disabled', true);
  await referenceMirror(page);
  await reference.selectOption('WHO');
  await expect(page.locator('#sourceWho')).toBeChecked();
  await referenceMirror(page);
  expect((await collect(page)).zscore.dataSource).toBe('WHO');
  // Give the comparison a distinct clinical date even when the clock is fixed.
  const previous = fictionalPatient({ firstName: 'Filip', age: 12, height: 158, weight: 46,
    note: 'E2E-LIVE-REFERENCE-COMPARISON' });
  previous.user.measuredAtISO = '2025-12-17';
  const comparisonId = await page.evaluate(async record =>
    (await window.VildaVault.savePatient(record, { dedup: false })).patientId, previous);
  await loadPatient(page, comparisonId, 'new');
  await settledRestore(page);
  await page.locator('#height').fill('159');
  await page.locator('#weight').fill('47');
  await page.locator('#weight').blur();
  const comparison = page.locator('#vhomeVisitComparison');
  await expect(comparison.getByRole('heading', { name: 'Zmiana od poprzedniej wizyty' })).toBeVisible();
  const weight = comparison.locator('[data-comparison-metric="weight"]');
  await expect(weight).toContainText('46');
  await expect(weight).toContainText('47');
  // P-GABINET-PODSUMOWANIE: the summary stays beside the Analysis comparison
  // and the chart waits in its tab. The former comparison card stays hidden.
  await expect(page.locator('#currentSummaryWrap')).toBeVisible();
  await expect(page.locator('#currentSummaryContent')).toContainText('159 cm');
  expect(await page.evaluate(() => window.VildaSummaryTabs.getState().mode)).toBe('summary');
  await expect(page.locator('#prevSummaryWrap')).toBeHidden();
  await expect(page.locator('#vildaCentileLiveMount')).toHaveCount(1);
  await expect(page.locator('#vildaSummaryChartPanel #vildaCentileLiveMount')).toHaveCount(1);
});

test('preview doctor policy: standard restore changes only presentation mode after readiness and respects lost access', async ({ page }) => {
  await installWorkspace(page, { enabled: false });
  await createFictionalVault(page);
  const standard = fictionalPatient({ firstName: 'Standardowy', note: 'E2E-LIVE-STANDARD-WORKSPACE' });
  standard.zscore = { resultsMode: false, dataSource: 'OLAF' };
  const id = await page.evaluate(async payload => (await window.VildaVault.savePatient(payload, { dedup: false })).patientId, standard);
  await loadPatient(page, id, 'restore');
  await settledRestore(page);
  await expect(page.locator('#resultsModeToggle')).not.toBeChecked();
  const before = await collect(page);
  expect(before.zscore.resultsMode).toBe(false);
  await page.evaluate(() => {
    window.vildaPersistFlushNow({ force: true });
    sessionStorage.setItem('__homeE2eEnableWorkspace', 'true');
  });
  await page.reload({ waitUntil: 'load' });
  await settledRestore(page);
  await expect(page.locator('#resultsModeToggle')).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/vhome-doctor-results/);
  await expect(page.locator('#resultsModeToggleContainer')).toBeHidden();
  const after = await collect(page);
  expect(after.zscore.resultsMode).toBe(true);
  expect(withoutPresentationMode(after)).toEqual(withoutPresentationMode(before));
  const changes = await page.evaluate(() => window.__homeModeChanges.filter(event => event.checked));
  expect(changes.length).toBeGreaterThan(0);
  expect(changes.every(event => event.access && event.unlocked && event.authReady && !event.restoring)).toBe(true);
  // No readiness helper re-enables PRO: use the actual access module and gate.
  await page.evaluate(() => window.VildaProAccess.setPlan('free'));
  await expect.poll(() => page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
  await expect(page.locator('#resultsModeToggle')).not.toBeChecked();
  await expect(page.locator('#resultsModeToggleContainer')).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/vhome-doctor-results/);
  await page.evaluate(() => { window.VildaHomeWorkspace.refresh(); window.VildaHomeWorkspace.refresh(); });
  await expect(page.locator('#resultsModeToggle')).not.toBeChecked();
  expect(await page.evaluate(() => window.professionalMode)).toBe(false);
  await expect(page.locator('#height')).toHaveValue('158');
  await expect(page.locator('#weight')).toHaveValue('46');
});

