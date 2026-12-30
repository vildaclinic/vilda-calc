import { expect, test } from '../support/test-czas.mjs';
import {
  selectAnalysisChart,
  createFictionalVault,
  loadPatient,
  readyForPatient,
  clinicalFingerprint
} from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { performance } from 'node:perf_hooks';
export { fictionalPatient, fixturePreferences, createFictionalVault, loadPatient, readyForPatient, shellFrame, clinicalFingerprint } from '../support/centile-live-fixture.mjs';

// Wyłącznie fikcyjny, zaszyfrowany sejf w efemerycznym profilu Playwrighta.
// Renderer, kolektor, wczytywanie pacjenta i obliczenia pozostają produkcyjne.
test.use({ serviceWorkers: 'block' });

const CARD = '.vilda-centile-live-card';
const TAB = '.vilda-centile-live-tab';
const PANE = '.vilda-centile-live-pane';

async function readyPanel(frame, patientId, source = 'OLAF') {
  await selectAnalysisChart(frame);
  try {
    await expect.poll(() => frame.evaluate(() => window.VildaCentileLivePanel?.getState()), { timeout: 30_000 })
      .toMatchObject({ eligible: true, status: 'ready', patientId, source });
  } catch (error) {
    const diagnostics = await frame.evaluate(async () => {
      const snapshot = await window.VildaCentileLiveData?.getSnapshot();
      const panel = window.VildaPanelPacjent;
      return {
        state: window.VildaCentileLivePanel?.getState(), lifecycle: window.__siatkaE2eLifecycle,
        mode: sessionStorage.getItem('vildaLoadChoiceV1'), patientId: sessionStorage.getItem('vildaCurrentPatientId'),
        fields: ['age', 'ageMonths', 'dobInput', 'height', 'weight'].map(id => ({ id, value: document.getElementById(id)?.value })),
        locked: !window.VildaVault?.isUnlocked(), owner: panel?.wlasciciel?.(), stale: panel?.nieaktualny?.(),
        applying: window.__vildaPersistRestoring, mirroring: window.__vildaLustroWpis,
        clearUntil: window.__vildaPersistClearUntil, now: Date.now(), dobPending: window.VildaDobAge?.restorePending?.(),
        sequence: window.VildaDataImportExport?.getApplyLoadedDataSequence?.(),
        grid: getComputedStyle(document.getElementById('calcForm')).gridTemplateColumns,
        dependencies: { readyState: document.readyState, view: !!window.VildaCentileLiveView, render: !!window.VildaCentileLiveRender, mount: !!document.getElementById('vildaCentileLiveMount') },
        fieldset: document.querySelector('#userSection fieldset.user-card')?.getBoundingClientRect().toJSON(),
        rects: ['userSection', 'doctorSection', 'vildaCentileLiveMount'].map(id => ({ id, rect: document.getElementById(id)?.getBoundingClientRect().toJSON() })),
        snapshot: snapshot && { patientId: snapshot.patientId, ageMonths: snapshot.ageMonths, source: snapshot.source, count: snapshot.measurements.length },
      };
    });
    await test.info().attach('live-centile-state.json', { body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json' });
    throw error;
  }
}

async function settledClinicalFingerprint(frame, patientId) {
  await readyPanel(frame, patientId);
  let lastFingerprint, lastSerialized, stableSince;
  const transitions = [];
  try {
    await expect.poll(async () => {
      const startup = await frame.evaluate(() => ({
        patientId: sessionStorage.getItem('vildaCurrentPatientId'),
        mode: sessionStorage.getItem('vildaLoadChoiceV1'),
        owner: window.VildaPanelPacjent?.wlasciciel?.(),
        stale: window.VildaPanelPacjent?.nieaktualny?.(),
        restoring: !!window.__vildaPersistRestoring,
        mirroring: !!window.__vildaLustroWpis,
        suspendIntake: !!window.__vildaSuspendIntakeUserReset,
        pending: window.VildaDataImportExport.isMainSessionRestorePending(),
        paused: window.VildaDataImportExport.isMainSessionAutosavePaused(),
        suppressed: window.VildaPersistence.isAutosaveSuppressed(),
        dobPending: window.VildaDobAge.restorePending(),
        panel: window.VildaCentileLivePanel.getState(),
        intakeHistory: window.intakeHistory,
        intakeEstimatedKcalPerDay: window.intakeEstimatedKcalPerDay,
      }));
      const ready = startup.patientId === patientId && startup.mode === 'new'
        && startup.owner === patientId && !startup.stale
        && !startup.restoring && !startup.mirroring && !startup.suspendIntake
        && !startup.pending && !startup.paused && !startup.suppressed && !startup.dobPending
        && startup.panel.eligible && startup.panel.status === 'ready' && startup.panel.patientId === patientId;
      const fingerprint = await clinicalFingerprint(frame, patientId);
      const serialized = JSON.stringify(fingerprint);
      const now = performance.now();
      if (!ready || serialized !== lastSerialized || stableSince === undefined) {
        stableSince = ready ? now : undefined;
        transitions.push({ at: now, ready, startup, fingerprint });
        if (transitions.length > 20) transitions.shift();
      }
      lastFingerprint = fingerprint;
      lastSerialized = serialized;
      // custom-fixes dispatches delayed change events after 3200 ms. A ready
      // chart can precede them; the intake globals can be initialized or cleared.
      // Wait for the entire clinical state to settle beyond that event horizon,
      // rather than requiring a particular representation of another card.
      return ready && stableSince !== undefined && now - stableSince >= 3500;
    }, {
      timeout: 30_000,
      intervals: [100, 250],
      message: 'Dane i właściciel pacjenta są stabilne po odroczonej synchronizacji przed kontrolą braku mutacji',
    }).toBe(true);
  } catch (error) {
    await test.info().attach('live-centile-startup-transitions.json', {
      body: JSON.stringify({ patientId, transitions }, null, 2), contentType: 'application/json',
    });
    throw error;
  }
  return lastFingerprint;
}

async function productionPoint(frame, metric, ageMonths) {
  return frame.evaluate(async ({ metric, ageMonths }) => {
    const snapshot = await window.VildaCentileLiveData.getSnapshot(window.VildaSummaryTabs.getState());
    const fullscreen = window.VildaCentileLivePanel.getState().fullscreen;
    const rendered = window.VildaCentileLiveRender[fullscreen ? 'render' : 'preview'](snapshot);
    const rangeId = window.VildaCentileLivePanel.getState().rangeId;
    const range = rendered.ranges.find(item => item.id === rangeId) || rendered;
    const data = range[metric];
    const point = data.probe(ageMonths);
    return { ...point, width: data.width, height: data.height };
  }, { metric, ageMonths });
}

async function hoverPoint(page, frame, ui, metric, ageMonths = 120) {
  const point = await productionPoint(frame, metric, ageMonths);
  const panes = ui.locator(`${PANE}:visible`);
  const pane = metric === 'weight' && await panes.count() === 2 ? panes.nth(1) : panes.first();
  const preview = pane.locator('svg.vilda-centile-live-preview');
  let target;
  if (await preview.count()) {
    target = await preview.evaluate((svg, point) => {
      const r = svg.getBoundingClientRect(), d = svg.dataset;
      return {
        x: r.x + Number(d.plotX) + (point.ageMonths - Number(d.ageMin)) / (Number(d.ageMax) - Number(d.ageMin)) * Number(d.plotWidth),
        y: r.y + Number(d.plotY) + (Number(d.maxY) - point.value) / (Number(d.maxY) - Number(d.minY)) * Number(d.plotHeight),
      };
    }, point);
  } else {
    const canvas = await pane.locator('canvas.vilda-centile-live-full-background').boundingBox();
    expect(canvas).toBeTruthy();
    target = { x: canvas.x + point.x / point.width * canvas.width, y: canvas.y + point.y / point.height * canvas.height };
  }
  await page.mouse.move(target.x, target.y);
  await expect.poll(() => frame.evaluate(() => window.VildaCentileLivePanel.getState().ageMonths)).toBe(ageMonths);
  await expect(pane.locator('.vilda-centile-live-tooltip')).toBeVisible();
  const dot = await pane.locator('.vilda-centile-live-probe-dot').boundingBox();
  expect(dot.x + dot.width / 2).toBeCloseTo(target.x, 0);
  expect(dot.y + dot.height / 2).toBeCloseTo(target.y, 0);
  return { point, target, pane };
}

test('Start: zapisany pacjent i Nowy pomiar pokazują prawdziwą historię i adnotacje bez zmiany danych przez odczyt', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1536, height: 1120 });
  const { frame, ids, patients } = await createFictionalVault(page);
  await expect(page.locator('#vildaCentileLiveMount')).toBeHidden();
  await loadPatient(frame, ids.a);
  await readyPanel(frame, ids.a);
  const card = page.locator(CARD);
  await expect(card).toBeVisible();
  await expect(card.locator('svg.vilda-centile-live-preview')).toHaveCount(1);
  await expect(card.locator('canvas.vilda-centile-live-full-background')).toHaveCount(0);
  await expect(card.locator(`${TAB}[data-centile-live-metric="both"]`)).toBeHidden();
  expect(await frame.evaluate(() => window.__siatkaE2eTexts.includes('E2E-LIVE-A')), 'adnotacje powstają dopiero po powiększeniu').toBe(false);
  expect(await frame.evaluate(() => window.chartCreatorData)).toEqual(patients.a.chartCreator);

  const before = await settledClinicalFingerprint(frame, ids.a);
  const { point, target, pane } = await hoverPoint(page, frame, card, 'height');
  expect(point.value).toBe(141);
  await expect(pane.locator('.vilda-centile-live-tooltip-reading')).toContainText('141 cm');
  const style = await pane.locator('.vilda-centile-live-tooltip').evaluate(el => ({
    color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor,
    opacity: getComputedStyle(el).opacity, filter: getComputedStyle(el).backdropFilter,
  }));
  expect(style).toEqual({ color: 'rgb(17, 17, 17)', background: 'rgba(255, 255, 255, 0.85)', opacity: '1', filter: 'none' });
  await page.mouse.click(target.x, target.y);
  await expect.poll(() => frame.evaluate(() => window.VildaCentileLivePanel.getState().pinned)).toBe(true);
  await page.mouse.move(target.x + 35, target.y + 30);
  expect((await frame.evaluate(() => window.VildaCentileLivePanel.getState())).ageMonths).toBe(120);
  await page.mouse.click(target.x, target.y);
  const plane = pane.locator('.vilda-centile-live-interaction');
  await plane.focus();
  await page.keyboard.press('Home');
  await expect.poll(() => frame.evaluate(() => window.VildaCentileLivePanel.getState().pinned)).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => frame.evaluate(() => window.VildaCentileLivePanel.getState().pinned)).toBe(false);
  expect((await frame.evaluate(() => window.VildaCentileLivePanel.getState())).fullscreen).toBe(false);
  expect(await clinicalFingerprint(frame, ids.a)).toEqual(before);

  await card.locator('.vilda-centile-live-expand').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toBeVisible();
  await expect.poll(() => frame.evaluate(() => window.__siatkaE2eTexts.includes('E2E-LIVE-A'))).toBe(true);
  await page.locator('.vilda-centile-live-close').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toHaveCount(0);
  await expect(card.locator('svg.vilda-centile-live-preview')).toBeVisible();
  expect(await clinicalFingerprint(frame, ids.a)).toEqual(before);

  const collapsed = await card.boundingBox();
  await page.locator('#tannerToggleBtn').click();
  const puberty = page.getByRole('dialog', {name:'Dane pokwitaniowe', exact:true});
  await expect(puberty).toBeVisible();
  expect(Math.abs((await card.boundingBox()).height - collapsed.height)).toBeLessThanOrEqual(1);
  await page.setViewportSize({width:1000, height:1120});
  // Układ po zmianie szerokości ustala się w kilku klatkach: po resize Gabinet włącza
  // vhome-device-compact (≤1024 px), a ResizeObserver panelu dopasowuje wysokość siatki.
  // Odczyt tuż po setViewportSize mógł trafić w starą wysokość. Czekamy na tryb kompaktowy
  // i niezmienną wysokość siatki (oraz niezmienny stan zakładek) w dwóch kolejnych klatkach.
  // Warunek nie zakłada położenia dołu siatki względem formularza: w zakładce obok
  // Podsumowania dół siatki leży nad dołem formularza (odstęp karty Podsumowania).
  await expect.poll(() => page.evaluate(async () => {
    const measure = () => ({
      compact: document.documentElement.classList.contains('vhome-device-compact'),
      height: document.querySelector('.vilda-centile-live-card').getBoundingClientRect().height,
      tabs: JSON.stringify(window.VildaSummaryTabs?.getState?.() ?? null),
    });
    const first = measure();
    await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
    const second = measure();
    return first.compact && second.compact && first.height > 0
      && first.height === second.height && first.tabs === second.tabs;
  }), { message: 'Siatka ma ustaloną wysokość układu kompaktowego przed zamknięciem danych pokwitaniowych' }).toBe(true);
  const narrow = await card.boundingBox();
  await puberty.getByRole('button', {name:'Zamknij dane pokwitaniowe', exact:true}).click();
  await expect(puberty).toBeHidden();
  await expect.poll(async () => Math.abs((await card.boundingBox()).height - narrow.height)).toBeLessThanOrEqual(1);
});

const previousFormTest = test.extend({baseURL:withPreviousHomeRelease});

test('DocPro: Nowy pomiar dziedziczy wybraną na Start siatkę Palczewskiej, historię i adnotacje', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1536, height: 1120 });
  const { ids } = await createFictionalVault(page);
  await loadPatient(page, ids.a, 'new', { clear: true });
  await readyPanel(page, ids.a);
  await hoverPoint(page, page, page.locator(CARD), 'height');
  const vaultBefore = (await clinicalFingerprint(page, ids.a)).vaultSnapshots;
  const creatorBefore = await page.evaluate(() => JSON.parse(JSON.stringify(window.chartCreatorData)));
  await page.locator('#height').fill('158');
  await page.locator('#weight').fill('46');
  const selector = page.getByRole('combobox', {name:'Siatki referencyjne', exact:true});
  await selector.focus(); // Opuszczenie pola masy zatwierdza pomiar przed zmianą siatki.
  await selector.selectOption('PALCZEWSKA');
  await expect(selector).toHaveValue('PALCZEWSKA');
  await expect(page.locator('#sourcePalczewska')).toBeChecked();
  await readyPanel(page, ids.a, 'PALCZEWSKA');
  await expect(page.locator(CARD).locator('.vilda-centile-live-source')).toContainText('Palczewska');
  expect(await page.evaluate(() => window.chartCreatorData)).toEqual(creatorBefore);
  expect((await clinicalFingerprint(page, ids.a)).vaultSnapshots).toEqual(vaultBefore);

  // DocPro celowo ukrywa ogólną kartę BMI i jej przełącznik źródła.
  // Przechodzimy prawdziwą drogą lekarza: wybór na Start → odtworzenie sesji w DocPro.
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  const confirmation = page.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await readyPanel(page, ids.a, 'PALCZEWSKA');
  const card = page.locator(CARD);
  await expect(card).toBeVisible();
  await expect(card.locator('.vilda-centile-live-source')).toContainText('Palczewska');
  expect(await page.evaluate(() => window.__siatkaE2eTexts.includes('E2E-LIVE-A'))).toBe(false);
  expect(await page.evaluate(() => window.chartCreatorData)).toEqual(creatorBefore);
  expect((await clinicalFingerprint(page, ids.a)).vaultSnapshots).toEqual(vaultBefore);
  const before = await clinicalFingerprint(page, ids.a);
  await card.locator(`${TAB}[data-centile-live-metric="weight"]`).click();
  const { point, pane } = await hoverPoint(page, page, card, 'weight');
  expect(point.value).toBe(33);
  await expect(pane.locator('.vilda-centile-live-tooltip-reading')).toContainText('33');
  await card.locator(`${TAB}[data-centile-live-metric="height"]`).click();
  await hoverPoint(page, page, card, 'height');
  expect(await clinicalFingerprint(page, ids.a)).toEqual(before);
  await card.locator('.vilda-centile-live-expand').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__siatkaE2eTexts.includes('E2E-LIVE-A'))).toBe(true);
  await page.locator('.vilda-centile-live-close').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toHaveCount(0);
  await expect(card.locator('svg.vilda-centile-live-preview')).toBeVisible();
  expect(await clinicalFingerprint(page, ids.a)).toEqual(before);
});

for (const [release, verify] of [['Gabinet', test], ['Poprzedni formularz', previousFormTest]]) {
  verify(release + ': pending pacjent i blokada odrzucają spóźniony odczyt prawdziwego rekordu sejfu', async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1536, height: 1120 });
    const { frame, ids } = await createFictionalVault(page);
    await loadPatient(frame, ids.a);
    await readyPanel(frame, ids.a);
    await frame.evaluate(patientId => {
      const getPatient = window.VildaVault.getPatient;
      window.__siatkaReadHeld = false;
      window.__siatkaReleaseRead = null;
      window.__siatkaE2eTexts = [];
      window.VildaVault.getPatient = async function (...args) {
        const record = await getPatient.apply(this, args);
        if (args[0] === patientId && sessionStorage.getItem('vildaCurrentPatientId') === patientId
          && sessionStorage.getItem('vildaLoadChoiceV1') === 'new') {
          window.__siatkaReadHeld = true;
          await new Promise(resolve => { window.__siatkaReleaseRead = resolve; });
        }
        return record;
      };
      window.__siatkaRestoreVaultMethod = () => { window.VildaVault.getPatient = getPatient; };
    }, ids.b);
    if (release === 'Gabinet') {
      await openPatientOverview(frame, ids.b);
      await expect(page.locator(CARD)).toHaveCount(0);
      expect((await frame.evaluate(() => window.VildaCentileLivePanel.getState())).eligible).toBe(false);
      await frame.locator('#vhomeGabinetHeader').getByRole('button', {name:'Nowa wizyta', exact:true}).click();
    } else {
      await frame.evaluate(patientId => window.VildaAuthUI.showPatientCard(patientId, record => {
        if (record) window.applyLoadedData(record);
      }, null), ids.b);
      await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
      await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
      const choices = page.locator('#vildaLoadChoiceModal');
      const guard = page.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem\?$/ });
      await expect(choices.or(guard)).toBeVisible();
      if (await guard.isVisible()) await guard.getByRole('button', { name: /^Odrzuć (dane|zmiany) i wczytaj$/ }).click();
      await expect(choices).toBeVisible();
      await expect(page.locator(CARD)).toHaveCount(0);
      expect((await frame.evaluate(() => window.VildaCentileLivePanel.getState())).eligible).toBe(false);
      await page.locator('#vildaLcmNew').click();
    }
    await frame.waitForFunction(() => window.__siatkaReadHeld && typeof window.__siatkaReleaseRead === 'function');
    await frame.evaluate(() => window.VildaVault.lock());
    await frame.evaluate(() => {
      window.__siatkaRestoreVaultMethod();
      window.__siatkaReleaseRead();
    });
    await frame.evaluate(() => window.VildaCentileLivePanel.refresh());
    await expect(page.locator(CARD)).toHaveCount(0);
    expect(await frame.evaluate(() => window.VildaCentileLiveData.getSnapshot())).toBeNull();
    expect(await frame.evaluate(() => window.VildaCentileLiveData.getSnapshot({ mode: 'summary' }))).toBeNull();
    expect(await frame.evaluate(() => window.__siatkaE2eTexts.includes('E2E-LIVE-B'))).toBe(false);
  });
}
