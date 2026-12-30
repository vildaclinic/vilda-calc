import { expect, test } from '@playwright/test';
import { exposeFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { createFictionalVault, fixturePreferences, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { observeRealSave, lastCommit, reference } from '../support/save-commit-reference-fixture.mjs';
import { expectShellSignIn, shellDocument, unlockedVaults } from '../support/bezczynnosc-karta.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });
test.setTimeout(150_000);

async function installPaintProbe(page) {
  await page.addInitScript(() => {
    window.__sidebarNativeActions = [];
    const boundaries = ['vilda:guest-mode-changed', 'vilda:auth-loaded', 'vilda:auth-hidden',
      'vilda:auth-state-settled', 'vilda:auth-boot-settled', 'vilda:session-changed',
      'vilda:patient-loaded', 'vilda:json-imported', 'vilda:load-choice-applied',
      'vilda:main-session-restored', 'vilda:user-state-cleared'];
    for (const type of boundaries) document.addEventListener(type, event => {
      try { window.top.__sidebarPaintProbe?.recordBoundary(window, type, event.detail); } catch { /* closing frame */ }
    });
    window.addEventListener('storage', event => {
      if (['vilda:sharedLoadSeq', 'vildaCurrentPatientId'].includes(event.key)) {
        try { window.top.__sidebarPaintProbe?.recordBoundary(window, 'storage', { key: event.key, value: event.newValue }); } catch { /* closing frame */ }
      }
    });
    document.addEventListener('click', event => {
      const target = event.target?.closest?.('#saveDataBtnSidebar,#clearAllDataBtn,#clearBtn,#patientDocumentsBtnSidebar');
      if (target) window.__sidebarNativeActions.push({ type: 'click', target: target.id,
        trusted: event.isTrusted, at: performance.now() });
    }, true);
    for (const type of ['vilda:user-state-cleared', 'vilda:patient-loaded']) document.addEventListener(type, event => {
      window.__sidebarNativeActions.push({ type, source: event.detail?.source || null, at: performance.now() });
    });
    if (window !== window.top) return;
    const documents = new WeakMap(), vaults = new WeakMap(); let nextDocument = 1, nextVault = 1;
    const probe = window.__sidebarPaintProbe = { frames: [], mutations: [], events: [], running: false, frame: 0 };
    function scope(win) {
      try {
        const vault = win.VildaVault, unlocked = vault?.isUnlocked?.() ?? false;
        if (vault && !vaults.has(vault)) vaults.set(vault, { id: nextVault++, token: null });
        const witness = vault && vaults.get(vault);
        if (witness && !witness.token && unlocked && vault.captureSyncOperationSession) witness.token = vault.captureSyncOperationSession();
        let keyCurrent = null;
        if (witness?.token) {
          try { keyCurrent = vault.assertSyncOperationSession(witness.token) !== false; } catch { keyCurrent = false; }
        }
        return { vault: witness?.id ?? null, userId: vault?.getCurrentUser?.()?.userId ?? null,
          unlocked, keyCaptured: Boolean(witness?.token), keyCurrent,
          guest: win.VildaGuestMode === true, authReady: win.VildaAuthUI?.isBootReady?.() ?? false,
          patientId: win.sessionStorage.getItem('vildaCurrentPatientId'),
          sharedLoadSeq: win.localStorage.getItem('vilda:sharedLoadSeq') || win.sessionStorage.getItem('vilda:sharedLoadSeq'),
          applySequence: win.VildaDataImportExport?.getApplyLoadedDataSequence?.() ?? null };
      } catch { return null; }
    }
    probe.recordBoundary = (win, type, detail) => {
      if (!probe.running) return;
      const frames = [...document.querySelectorAll('iframe.app-pane')].map(frame => ({
        title: frame.title, active: !frame.hidden, scope: scope(frame.contentWindow),
      }));
      probe.events.push({ at: performance.now(), type, path: win.location.pathname,
        detail: Object.fromEntries(['source', 'patientId', 'guest', 'applySequence', 'key', 'value']
          .filter(key => detail && key in detail).map(key => [key, detail[key]])), host: scope(window), frames });
    };
    const bounds = node => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    function control(node) {
      if (!node) return null;
      const style = getComputedStyle(node), rect = bounds(node);
      const root = node.closest('.chrome-menu-actions') || node.parentElement;
      const origin = bounds(root);
      let visible = rect.width > 0 && rect.height > 0 && rect.x + rect.width > 0
        && rect.y + rect.height > 0 && rect.x < innerWidth && rect.y < innerHeight;
      let ancestorOpacity = 1;
      const ancestorPaint = [];
      for (let parent = node; parent; parent = parent.parentElement) {
        const css = getComputedStyle(parent);
        if (parent !== node) {
          ancestorOpacity *= Number(css.opacity);
          ancestorPaint.push({ tag: parent.tagName, id: parent.id, classes: parent.className,
            opacity: css.opacity, filter: css.filter });
        }
        if (parent.hidden || css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0) visible = false;
      }
      return { visible, hidden: node.hidden, text: node.textContent.trim().replace(/\s+/g, ' '),
        state: node.getAttribute('data-save-state'), disabled: node.disabled === true || node.getAttribute('aria-disabled') === 'true',
        busy: node.getAttribute('aria-busy'), preparing: node.getAttribute('data-menu-preparing'),
        color: style.color, background: style.backgroundColor, image: style.backgroundImage,
        border: style.borderColor, opacity: style.opacity, ancestorOpacity,
        effectiveOpacity: Number(style.opacity) * ancestorOpacity, ancestorPaint,
        filter: style.filter, boxShadow: style.boxShadow, textFill: style.webkitTextFillColor,
        transitionProperty: style.transitionProperty, transitionDuration: style.transitionDuration,
        transitionDelay: style.transitionDelay, transitionTimingFunction: style.transitionTimingFunction,
        pointerEvents: style.pointerEvents, nativeDisabled: node.disabled === true,
        hitTest: node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
        iconColor: node.querySelector('svg') ? getComputedStyle(node.querySelector('svg')).color : null,
        box: { x: rect.x - origin.x, y: rect.y - origin.y, width: rect.width, height: rect.height } };
    }
    function read() {
      const result = { frame: ++probe.frame, at: performance.now(), route: location.hash, controls: {}, owner: null, host: scope(window) };
      for (const [name, selector] of [['desktop', 'aside.sidebar-v2 .sidebar-inner'], ['drawer', '.chrome-drawer-body']]) {
        const menu = document.querySelector(selector);
        result.controls[name + ':identity'] = {
          name: menu?.querySelector('[data-menu-patient-name]')?.textContent,
          meta: menu?.querySelector('[data-menu-patient-meta]')?.textContent,
        };
        if (name === 'desktop') {
          result.controls['desktop:line'] = control(menu?.querySelector('.chrome-menu-save-line'));
          result.controls['desktop:toggle'] = control(menu?.querySelector('#docproVisitToggleSidebar'));
        }
        for (const [key, target] of [['save', '.chrome-menu-save'], ['documents', '.chrome-menu-documents'],
          ['clear', '[data-menu-clear]'], ['status', '[data-menu-save-status]']]) {
          result.controls[name + ':' + key] = control(menu?.querySelector(target));
        }
      }
      result.controls['header:status'] = control(document.querySelector('#vildaHeaderSaveStatus'));
      try {
        const frame = document.querySelector('iframe.app-pane:not([hidden])');
        const win = frame?.contentWindow, doc = frame?.contentDocument;
        if (win && doc) {
          if (!documents.has(doc)) documents.set(doc, nextDocument++);
          result.owner = { title: frame.title, document: documents.get(doc), href: win.location.href, scope: scope(win),
            readyState: doc.readyState, patientId: win.sessionStorage.getItem('vildaCurrentPatientId'),
            workspace: doc.querySelector('[data-vhome-screen]')?.dataset.vhomeScreen ?? null,
            nativeClearVisible: Boolean(doc.querySelector('#clearAllDataBtn')?.getClientRects().length),
            cachedStatus: win.VildaSaveStatusIndicator?.getState?.() ?? null,
            indicatorReady: win.VildaSaveStatusIndicator?.isReadyForSharedReference?.() ?? false,
            mainPending: win.VildaDataImportExport?.isMainSessionRestorePending?.() ?? true,
            restore: Boolean(win.__vildaPersistRestoring || win.__vildaLustroWpis || win.VildaDobAge?.restorePending?.()),
            saveReady: win.VildaDataImportExport?.getSaveReadiness?.().ready ?? false,
            documents: win.VildaPatientDocuments?.getState?.() ?? null };
        }
      } catch { /* The actual cold destination may not yet have a document. */ }
      return result;
    }
    probe.start = label => { probe.label = label; probe.frames = []; probe.mutations = []; probe.events = []; probe.running = true; return read(); };
    probe.stop = () => { probe.running = false; return { label: probe.label, frames: probe.frames, mutations: probe.mutations, events: probe.events }; };
    probe.current = read;
    function frame() { if (probe.running) probe.frames.push(read()); requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(records => {
        if (!probe.running) return;
        for (const mutation of records) {
          if (!mutation.target.closest?.('.chrome-menu-actions,#vildaHeaderSaveStatus')) continue;
          probe.mutations.push({ at: performance.now(), attribute: mutation.attributeName,
            node: mutation.target.id || mutation.target.className });
        }
      }).observe(document.documentElement, { subtree: true, attributes: true,
        attributeFilter: ['hidden', 'disabled', 'aria-disabled', 'aria-busy', 'data-save-state', 'class', 'style'] });
    }, { once: true });
  });
}

async function navigateMenu(page, href, openedMenu) {
  const menu = openedMenu || await visibleChromeMenu(page), link = menu.locator(`a[href="${href}"]`);
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
}

async function waitForInitialMenuPaint(menu) {
  // The baseline must describe the opened menu, not a frame from its opening
  // animation or an earlier hover transition. Never settle animations during
  // the navigation being measured, or modify their playback.
  await menu.evaluate(async node => {
    const surface = node.closest('.chrome-drawer-panel, aside.sidebar-v2') || node;
    for (;;) {
      const animations = surface.getAnimations({ subtree: true }).filter(animation =>
        animation.effect?.getComputedTiming().iterations !== Infinity
        && (animation.pending || animation.playState === 'running'));
      if (!animations.length) return;
      await Promise.allSettled(animations.map(animation => animation.finished));
    }
  });
}

async function waitForActualOwner(page, title) {
  const frame = await shellFrame(page, title);
  await frame.waitForFunction(() => window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  if (['Start', 'DocPro'].includes(title)) {
    await frame.waitForFunction(() => window.VildaDataImportExport?.getSaveReadiness().ready
      && !window.VildaDataImportExport.isMainSessionRestorePending()
      && window.VildaSaveStatusIndicator?.isReadyForSharedReference());
  }
  await frame.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  return frame;
}

async function expectStartTiles(start) {
  await expect(start.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  await expect(start.locator('#height')).toBeHidden();
}

async function resumeVisit(page, start, patientId, visitId) {
  await expectStartTiles(start);
  const button = (await visibleChromeMenu(page)).getByRole('button', { name: /^Wróć do wizyty/ });
  await button.click();
  await expect(start.locator('#height')).toBeVisible();
  expect(await start.evaluate(id => ({
    patientId: sessionStorage.getItem('vildaCurrentPatientId'), visitId: window.VildaHomeEncounter.state(id).visitId,
  }), patientId)).toEqual({ patientId, visitId });
}

// Both forms have already shown this visit once. The journey ends where the
// cold one does: at Start, in the resumed visit.
async function warmForms(page, fixture) {
  await navigateMenu(page, 'docpro.html');
  const docpro = await waitForActualOwner(page, 'DocPro');
  await expect(docpro.locator('#height')).toHaveValue('158');
  await navigateMenu(page, 'index.html');
  const start = await waitForActualOwner(page, 'Start');
  await resumeVisit(page, start, fixture.patientId, fixture.visitId);
  await expect(start.locator('#height')).toHaveValue('158');
  await expect(start.locator('#weight')).toHaveValue('46');
  for (const frame of [docpro, start]) await frame.evaluate(() => { window.__sidebarWarmForm = true; });
  return { DocPro: docpro, Start: start };
}

async function finishPaintObservation(page, title, patientId) {
  // Dereference the visible pane in the shell itself. Keep its two native frames
  // and the entire paint probe under CPU throttling, up to this exact document.
  const destination = await page.waitForFunction(title => {
    const pane = document.querySelector('iframe.app-pane:not([hidden])');
    const doc = pane?.contentDocument, owner = doc?.defaultView;
    if (pane?.title !== title || doc?.readyState !== 'complete' || !owner?.VildaVault
      || !owner.VildaAuthUI?.isBootReady() || doc.documentElement.classList.contains('vilda-auth-locked')) return false;
    if (['Start', 'DocPro'].includes(title) && !(owner.VildaDataImportExport?.getSaveReadiness().ready
      && !owner.VildaDataImportExport.isMainSessionRestorePending()
      && owner.VildaSaveStatusIndicator?.isReadyForSharedReference())) return false;
    if (title === 'Start' && doc.querySelector('.main-content')?.dataset.vhomeScreen !== 'start') return false;
    return doc;
  }, title);
  try {
    return await destination.evaluate(async (doc, patientId) => {
      const owner = doc.defaultView;
      await new Promise(resolve => {
        owner.requestAnimationFrame(() => owner.requestAnimationFrame(resolve));
      });
      const pane = owner.parent.document.querySelector('iframe.app-pane:not([hidden])');
      if (pane?.contentDocument !== doc
        || owner.sessionStorage.getItem('vildaCurrentPatientId') !== patientId) {
        throw new Error('The active patient or destination document changed during the final paint frames');
      }
      const probe = window.__sidebarPaintProbe;
      if (!probe.running) throw new Error('The shell lost its active paint observation');
      probe.stop();
      return owner.VildaSaveStatusIndicator?.getCurrentDecision?.() || null;
    }, patientId);
  } finally {
    await destination.dispose();
  }
}

async function savedMenuFixture(page, { coldDestination = false, editSavedVisit = true, archivedVisit = false } = {}) {
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  // The physician acknowledges DocPro once, then returns through the Start
  // menu so the shell finishes its normal navigation before opening the chart.
  await navigateMenu(page, 'docpro.html');
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await navigateMenu(page, 'index.html');
  await expectStartTiles(await waitForActualOwner(page, 'Start'));
  // Only the held-network cases require a fresh destination. A real full
  // reload removes the acknowledged DocPro frame before entering patient data.
  if (coldDestination) await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await readyForPatient(start);
  const selectedId = await start.evaluate(async archived => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const dobISO = [today.getFullYear() - 13, month, '01'].join('-');
    const payload = {
      name: 'Fikcyjny Stabilny Panel', timestampISO: today.toISOString(),
      user: { firstName: 'Stabilny Panel', lastName: 'Fikcyjny', sex: 'M', dobISO },
    };
    if (archived) {
      const day = [today.getFullYear(), month, String(today.getDate()).padStart(2, '0')].join('-');
      Object.assign(payload.user, { age: 13, ageMonths: 0, height: 158, weight: 46, measuredAtISO: day });
      payload.visit = { version: 1, origin: 'explicit', visitId: crypto.randomUUID(),
        clinicalDateISO: day, createdAtISO: today.toISOString() };
    }
    const { patientId } = await window.VildaVault.savePatient(payload, { dedup: false });
    return patientId;
  }, archivedVisit);
  expect(selectedId).toBeTruthy();
  await openPatientOverview(start, selectedId);
  await expect(start.locator('#vhomeGabinetHeader')).toContainText('Stabilny Panel');
  if (!archivedVisit) {
    await openVisitAnalysis(start, 'new');
    await expect(start.locator('#age')).toHaveValue('13');
    await expect(start.locator('#ageMonths')).toHaveValue('0');
    await start.locator('#height').fill('158');
    await start.locator('#weight').fill('46');
    await start.locator('#weight').blur();
    await observeRealSave(start);
    await expect.poll(() => start.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
    expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
    await expect.poll(() => start.evaluate(() => window.VildaDataImportExport.isSaveUserDataPending())).toBe(false);
    const { receipt, snapshot } = await lastCommit(start);
    expect(receipt.patientId).toBe(selectedId);
    if (!editSavedVisit) {
      // Saving leaves this visit open. Finish the unchanged visit before the
      // scenarios that start another one on the same patient's chart.
      await start.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
      await expect.poll(() => start.evaluate(id => window.VildaHomeEncounter.state(id), selectedId)).toMatchObject({
        mode: 'browse', visitId: snapshot.payload.visit.visitId, snapshotId: receipt.snapshotId, revision: snapshot.rev, busy: false,
      });
    }
  }
  if (editSavedVisit) await openVisitAnalysis(start, 'restore');
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  const recordIds = [...Object.values(fixture.ids), selectedId];
  return { ...fixture, frame: start, patientId: selectedId, recordIds,
    visitId: await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, selectedId),
    savedRecords: await start.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), recordIds),
    savedReference: await reference(start) };
}

function visibleEmptyFrames(samples, mobile) {
  return samples.frames.filter(frame => {
    const control = frame.controls[mobile ? 'header:status' : 'desktop:status'];
    return !control || !control.visible || control.state === 'hidden' || control.text === 'Brak danych';
  });
}

function presentationChanges(before, samples, mobile, names) {
  const changes = [];
  const prefix = mobile ? 'drawer:' : 'desktop:';
  const palette = node => Object.fromEntries(['text', 'color', 'background', 'image', 'border', 'iconColor', 'opacity', 'filter', 'boxShadow',
      'textFill', 'transitionProperty', 'transitionDuration', 'transitionDelay', 'transitionTimingFunction',
      ...(!mobile ? ['ancestorOpacity', 'effectiveOpacity'] : [])]
    .map(key => [key, node[key]]));
  const differentBox = (a, b) => !a || !b || Object.keys(a).some(key => Math.abs(a[key] - b[key]) > 0.5);
  for (const key of names.map(name => prefix + name)) {
    const initial = before.controls[key];
    if (!initial?.visible || initial.disabled) {
      changes.push({ key, kind: 'initial-control-not-ready', actual: initial });
      continue;
    }
    for (const frame of samples.frames) {
      const current = frame.controls[key];
      if (!current?.visible) {
        if (!mobile) changes.push({ key, frame: frame.frame, kind: 'visible-control-disappeared', actual: current });
        continue; // A mobile navigation intentionally closes the drawer.
      }
      const baseline = palette(initial), actual = palette(current);
      // Until an owner is known the disabled button can show the generic action.
      if (current.disabled && current.preparing === 'true') {
        delete actual.text;
        delete baseline.text;
      }
      if (JSON.stringify(actual) !== JSON.stringify(baseline)) {
        changes.push({ key, frame: frame.frame, kind: 'palette', initial: palette(initial), actual: palette(current) });
      }
      if (key === 'desktop:save') {
        // DocPro splits the same row into Save, a 4px gap and a 44px menu.
        // Check the whole row and both children, including during the split.
        const row = before.controls['desktop:line']?.box, line = frame.controls['desktop:line'];
        const toggle = frame.controls['desktop:toggle'], split = toggle?.visible;
        if (!line?.visible || differentBox(row, line.box)
          || differentBox({ ...row, width: row.width - (split ? 48 : 0) }, current.box)
          || split && differentBox({ ...row, x: row.x + row.width - 44, width: 44 }, toggle.box)) {
          changes.push({ key, frame: frame.frame, kind: 'save-row', row, line: line?.box, save: current.box, toggle: toggle?.box });
        }
      } else if (differentBox(initial.box, current.box)) {
        changes.push({ key, frame: frame.frame, kind: 'geometry', initial: initial.box, actual: current.box });
      }
    }
  }
  return changes;
}

for (const profile of [{ name: 'desktop normal', width: 1440, cpu: 1 },
  { name: 'desktop slow CPU', width: 1440, cpu: 4 }, { name: 'mobile slow CPU', width: 390, cpu: 4 }]) {
  // Every roundtrip owns a fresh fixture: on CI, longer journeys exhausted the
  // unchanged 150 s budget after completed steps. The warm journey repeats the
  // cold one first, unmeasured and at normal speed, in the same two documents.
  for (const journey of [
    { name: 'cold forms', routes: [['docpro.html', 'DocPro'], ['index.html', 'Start']] },
    { name: 'warm forms', warm: true, routes: [['docpro.html', 'DocPro'], ['index.html', 'Start']] },
    { name: 'clinical tool roundtrip', routes: [['kalkulator-klirens.html', 'Kalkulator klirensu'], ['index.html', 'Start']] },
    { name: 'passive tool roundtrip', routes: [['przelicznik-jednostek.html', 'Jednostki laboratoryjne'], ['index.html', 'Start']] },
  ]) {
  test(`${profile.name}, ${journey.name}: same-patient navigation preserves the painted sidebar presentation`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width: profile.width, height: 1000 });
    await installPaintProbe(page);
    // These roundtrips measure a visit reopened from the vault. The separate
    // Save tests exercise entering and committing the measurements in the UI.
    const fixture = await savedMenuFixture(page, { archivedVisit: true });
    await expect(fixture.frame.locator('#height')).toHaveValue('158');
    await expect(fixture.frame.locator('#weight')).toHaveValue('46');
    const warmed = journey.warm ? await warmForms(page, fixture) : null;
    const session = await context.newCDPSession(page);
    const transitions = [], failures = [];
    let primaryError, observationError, cleanupError, attachmentError;
    try {
      for (const [href, title] of journey.routes) {
        const initialMenu = await visibleChromeMenu(page);
        if (/#\/(start|docpro)$/.test(await page.evaluate(() => location.hash))) {
          for (const selector of ['.chrome-menu-save', '.chrome-menu-documents', '[data-menu-clear]']) {
            await expect(initialMenu.locator(selector)).not.toHaveAttribute('aria-disabled', 'true');
          }
        }
        await waitForInitialMenuPaint(initialMenu);
        const label = (await page.evaluate(() => location.hash)) + ' → ' + title;
        // Throttle the complete measured transition, including real readiness
        // and every RAF sample. Prepare the next baseline and inspect stored
        // evidence at normal speed, outside the observation interval.
        await session.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
        const before = await page.evaluate(label => window.__sidebarPaintProbe.start(label), label);
        await navigateMenu(page, href, initialMenu);
        const finalDecision = await finishPaintObservation(page, title, fixture.patientId);
        await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        // Transfer a single lossless JSON string at normal speed. Passing every
        // nested style property through Playwright separately distorts the timing.
        const samples = JSON.parse(await page.evaluate(() => JSON.stringify(window.__sidebarPaintProbe.stop())));
        transitions.push({ before, ...samples, finalDecision });
        expect(samples.frames.length).toBeGreaterThan(0);
        // A warm destination is the document prepared before the measurement.
        if (warmed) expect(await warmed[title].evaluate(() => window.__sidebarWarmForm === true)).toBe(true);
        const otherPatients = samples.frames.filter(frame => frame.owner && frame.owner.patientId !== fixture.patientId);
        if (otherPatients.length) failures.push({ label, otherPatientFrames: otherPatients.map(frame => frame.frame) });
        if (['Start', 'DocPro'].includes(title)) {
          expect(finalDecision?.ready).toBe(true);
          expect(finalDecision?.state).toBe('saved');
        }
        // The same unchanged patient stays Saved on clinical and passive
        // tool routes. Button availability legitimately differs on tools.
        const empty = visibleEmptyFrames(samples, profile.width < 992);
        if (empty.length) failures.push({ label, emptyFrames: empty.map(frame => frame.frame) });
        const statusKey = profile.width < 992 ? 'header:status' : 'desktop:status';
        const wrongState = samples.frames.filter(frame => frame.controls[statusKey]?.state !== 'saved');
        if (wrongState.length) failures.push({ label, wrongStateFrames: wrongState.map(frame => frame.frame) });
        if (['Start', 'DocPro'].includes(title) && /#\/(start|docpro)$/.test(before.route)) {
          const controls = ['save', 'documents', 'clear', 'status'];
          const identity = profile.width < 992 ? 'drawer:identity' : 'desktop:identity';
          expect(before.controls[identity].name).toBe('Fikcyjny Stabilny Panel');
          expect(before.controls[identity].meta).toBeTruthy();
          const lostIdentity = samples.frames.filter(frame =>
            frame.controls[identity].name !== before.controls[identity].name
            || frame.controls[identity].meta !== before.controls[identity].meta
            || profile.width < 992 && !frame.controls['header:status']?.text.includes('Stabilny Panel'));
          if (lostIdentity.length) failures.push({ label, lostIdentity: lostIdentity.map(frame => frame.frame) });
          if (profile.width >= 992) expect(samples.frames.at(-1).controls['desktop:toggle'].visible).toBe(title === 'DocPro');
          const changes = presentationChanges(before, samples, profile.width < 992, controls);
          if (changes.length) failures.push({ label, changes });
          if (profile.width < 992) {
            // The closed drawer has no visible action palette to inspect.
            // Reopen it normally to inspect the controls shared by both views.
            await visibleChromeMenu(page);
            await expect(page.locator('.chrome-drawer-panel')).toHaveCSS('transform', 'none');
            const reopened = await page.evaluate(() => window.__sidebarPaintProbe.current());
            const finalChanges = presentationChanges(before, { frames: [reopened] }, true, controls);
            if (finalChanges.length) failures.push({ label, reopenedChanges: finalChanges });
          }
        }
        if (title === 'Start') {
          await expectStartTiles(fixture.frame);
          const landingMenu = await visibleChromeMenu(page);
          await expect(landingMenu.locator('[data-menu-clear]')).toBeEnabled();
          await expect(landingMenu.locator('.chrome-menu-save')).toBeEnabled();
          await expect(landingMenu.locator('.chrome-menu-documents')).toBeEnabled();
          await resumeVisit(page, fixture.frame, fixture.patientId, fixture.visitId);
          await expect(fixture.frame.locator('#height')).toHaveValue('158');
          await expect(fixture.frame.locator('#weight')).toHaveValue('46');
        } else if (title === 'DocPro') {
          const formMenu = await visibleChromeMenu(page);
          for (const selector of ['.chrome-menu-save', '.chrome-menu-documents', '[data-menu-clear]']) {
            await expect(formMenu.locator(selector)).not.toHaveAttribute('aria-disabled', 'true');
          }
        }
      }
      const start = fixture.frame;
      expect(await start.evaluate(async () => (await window.VildaVault.listPatients()).map(record => record.patientId).sort()))
        .toEqual([...fixture.recordIds].sort());
      expect(await start.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), fixture.recordIds)).toEqual(fixture.savedRecords);
      expect(await reference(start)).toBe(fixture.savedReference);
      expect(failures, 'RAF-visible false Brak danych/hidden status during same-patient form navigation').toEqual([]);
    } catch (error) {
      primaryError = error;
    } finally {
      if (!page.isClosed()) {
        try {
          const unfinished = await page.evaluate(() => window.__sidebarPaintProbe.running
            ? window.__sidebarPaintProbe.stop() : null);
          if (unfinished) transitions.push({ incomplete: true, ...unfinished });
        } catch (error) { observationError = error; }
      }
      // Completed samples are already in Node memory. Preserve them even when
      // a test timeout has closed the page before CDP cleanup can execute.
      try {
        await testInfo.attach('sidebar-painted-frames', { contentType: 'application/json',
          body: JSON.stringify({ profile, journey: journey.name, transitions, failures,
            observationError: observationError?.message }, null, 2) });
      } catch (error) {
        attachmentError = error;
        testInfo.annotations.push({ type: 'attachment-error', description: error.message });
      }
      if (!page.isClosed()) {
        try {
          await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
          await session.detach();
        } catch (error) {
          cleanupError = error;
          testInfo.annotations.push({ type: 'cleanup-error', description: error.message });
        }
      }
    }
    if (primaryError) throw primaryError;
    if (attachmentError) throw attachmentError;
    if (!page.isClosed()) {
      if (observationError) throw observationError;
      if (cleanupError) throw cleanupError;
    }
  });
  }
}

test('DocPro → Start: a click while restoring asks for a retry, only the next click saves that visit', async ({ page }) => {
  await checkReturnClick(page, false);
});

test('DocPro → Start: a restore failure removes the borrowed identity and rejects Save until recovery', async ({ page }) => {
  await checkReturnClick(page, true);
});

async function checkReturnClick(page, waitForFailure) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installPaintProbe(page);
  const fixture = await savedMenuFixture(page, { archivedVisit: true });
  const start = fixture.frame, menu = page.locator('aside.sidebar-v2'), save = menu.locator('.chrome-menu-save');
  const visits = () => start.evaluate(id => window.VildaVault.getPatientVisits(id), fixture.patientId);
  const [original] = await visits();
  await navigateMenu(page, 'docpro.html');
  const docpro = await waitForActualOwner(page, 'DocPro');
  await docpro.locator('#height').fill('162');
  await docpro.locator('#height').blur();
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await expect(save).toBeEnabled();

  // Hold only Start's repaint after its real loading screen appears. Neither
  // readiness nor identity flags are assigned, and the shell stays interactive.
  await start.evaluate(() => {
    const raf = window.requestAnimationFrame, pending = [];
    window.requestAnimationFrame = function(callback) {
      return raf.call(window, time => {
        if (window.__resumeStart && document.querySelector('[data-vhome-screen="loading"]')) pending.push(callback);
        else callback(time);
      });
    };
    window.__resumeStart = () => {
      window.requestAnimationFrame = raf;
      delete window.__resumeStart;
      for (const callback of pending) window.requestAnimationFrame(callback);
    };
  });
  const notice = 'Trwa wczytywanie wizyty. Po wczytaniu kliknij „Zapisz zmiany” ponownie.';
  try {
    await navigateMenu(page, 'index.html');
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe.app-pane[title="Start"]:not([hidden])');
      return !!frame?.contentDocument?.querySelector('[data-vhome-screen="loading"]');
    }, null, { timeout: 15_000 });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveAttribute('aria-busy', 'true');
    await expect(save).toHaveAttribute('data-menu-was-enabled', 'true');
    await expect(save).toHaveAttribute('data-tip', notice);
    const box = await save.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByText(notice, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.__sidebarNativeActions.filter(event =>
      event.target === 'saveDataBtnSidebar' && event.trusted))).toHaveLength(1);

    if (waitForFailure) {
      // Use the real shell deadline. Keep the iframe covered even if some
      // native observers already report that the underlying form is ready.
      await page.locator('#appShellRetry').waitFor({ state: 'visible' });
      await expect(page.locator('.app-shell-error__msg')).toHaveText('Nie udało się przygotować ekranu Start.');
      await expect(menu.locator('[data-menu-patient-name]')).toHaveText('Wybrany pacjent');
      await expect(menu.locator('[data-menu-patient-card]')).not.toHaveAccessibleName(/Fikcyjny/);
      await expect(menu.locator('[data-menu-patient-meta]')).toHaveText('');
      await expect(page.locator('#vildaHeaderSaveStatus')).not.toHaveAttribute('data-header-patient');
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      await expect(save).not.toHaveAttribute('aria-busy', 'true');
      await expect(save).not.toHaveAttribute('data-menu-preparing', 'true');
      await expect(save).toHaveCSS('background-color', 'rgb(230, 238, 238)');
      expect(await page.evaluate(() => window.VildaShell.getSidebarPresentation())).toBeNull();
      const failed = await save.boundingBox();
      await page.mouse.click(failed.x + failed.width / 2, failed.y + failed.height / 2);
      await expect(page.getByText(/^Nie można potwierdzić wizyty\. Po otwarciu ekranu Start/)).toBeVisible();
      expect(await page.evaluate(() => window.__sidebarNativeActions.filter(event =>
        event.target === 'saveDataBtnSidebar' && event.trusted))).toHaveLength(2);
    }
  } finally {
    await start.evaluate(() => window.__resumeStart());
  }
  await expectStartTiles(start);
  await expect(page.locator('#appShellRetry')).toBeHidden();
  await expect(menu.locator('[data-menu-patient-name]')).toHaveText('Fikcyjny Stabilny Panel');
  await expect(menu.locator('[data-menu-patient-meta]')).toBeVisible();
  await expect(save).toBeEnabled();
  await expect(save).not.toHaveAttribute('aria-busy', 'true');
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await expectOriginalRecords(start, fixture);
  for (const frame of [start, docpro]) {
    expect(await frame.evaluate(() => window.__sidebarNativeActions.filter(event => event.target === 'saveDataBtnSidebar'))).toEqual([]);
  }

  await save.click();
  await expect.poll(visits).toMatchObject([{
    patientId: fixture.patientId, visitId: fixture.visitId, snapshotId: original.snapshotId, rev: original.rev + 1,
    payload: { user: { height: 162, weight: 46 } },
  }]);
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  const others = fixture.recordIds.slice(0, -1);
  expect(await start.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), others))
    .toEqual(fixture.savedRecords.slice(0, -1));
}

async function expectOriginalRecords(owner, fixture) {
  expect(await owner.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), fixture.recordIds))
    .toEqual(fixture.savedRecords);
  expect(await reference(owner)).toBe(fixture.savedReference);
}

for (const width of [1440, 390]) {
  test(`${width}px: an immediate real edit stays Dirty through navigation and Clear still warns`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await installPaintProbe(page);
    const fixture = await savedMenuFixture(page);
    // The cold route has its own paint case. This case exercises the short
    // input-to-navigation interval without a new document/network dependency.
    await navigateMenu(page, 'docpro.html');
    await waitForActualOwner(page, 'DocPro');
    await navigateMenu(page, 'index.html');
    const start = await waitForActualOwner(page, 'Start');
    await resumeVisit(page, start, fixture.patientId, fixture.visitId);
    let destination;
    if (width > 992) destination = await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').boundingBox();
    await page.evaluate(() => window.__sidebarPaintProbe.start('actual edit immediately before navigation'));
    await start.locator('#height').fill('159');
    if (destination) await page.mouse.click(destination.x + destination.width / 2, destination.y + destination.height / 2);
    else await navigateMenu(page, 'docpro.html');
    const docpro = await waitForActualOwner(page, 'DocPro');
    const samples = await page.evaluate(() => window.__sidebarPaintProbe.stop());
    await testInfo.attach('immediate-edit-frames', { contentType: 'application/json', body: JSON.stringify(samples, null, 2) });
    await expect(docpro.locator('#height')).toHaveValue('159');
    expect(await docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
    const status = width < 992 ? 'header:status' : 'desktop:status';
    const targetFrames = samples.frames.filter(frame => frame.route === '#/docpro');
    expect(targetFrames.length).toBeGreaterThan(0);
    expect(targetFrames.map(frame => frame.controls[status].state)).toEqual(targetFrames.map(() => 'dirty'));
    await expectOriginalRecords(docpro, fixture);
    const menu = await visibleChromeMenu(page);
    await menu.locator('[data-menu-clear]').click();
    const warning = docpro.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
    await expect(warning).toBeVisible();
    await warning.getByRole('button', {name:'Wróć do wizyty', exact:true}).click();
    await expect(docpro.locator('#height')).toHaveValue('159');
    expect(await docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
    await expectOriginalRecords(docpro, fixture);
  });

  test(`${width}px: real pointer clicks during a cold network wait never invoke the old form`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await installPaintProbe(page);
    const fixture = await savedMenuFixture(page, { coldDestination: true });
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    let held = false;
    const pattern = /\/docpro\.html(?:\?|$)/u;
    await page.route(pattern, async route => {
      const response = await route.fetch();
      held = true;
      await gate;
      await route.fulfill({ response });
    });
    try {
      const start = fixture.frame;
      const beforeActions = await start.evaluate(() => [...window.__sidebarNativeActions]);
      await expect(page.locator('iframe.app-pane[title="DocPro"]')).toHaveCount(0);
      await navigateMenu(page, 'docpro.html');
      await expect.poll(() => held).toBe(true);
      const menu = await visibleChromeMenu(page);
      if (width < 992) await expect(page.locator('.chrome-drawer-panel')).toHaveCSS('transform', 'none');
      const controls = ['.chrome-menu-save', '.chrome-menu-documents', '[data-menu-clear]'];
      for (const selector of controls) await expect(menu.locator(selector)).toHaveAttribute('aria-disabled', 'true');
      await expect(menu.locator('[data-menu-clear]')).toBeDisabled();
      await expect(menu.locator('[data-menu-clear]')).toHaveCSS('opacity', '1');
      await page.evaluate(() => window.__sidebarPaintProbe.start('network-pending real pointer clicks'));
      for (const selector of controls) {
        const box = await menu.locator(selector).boundingBox();
        expect(box).not.toBeNull();
        expect(await menu.locator(selector).evaluate(node => {
          const rect = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }), 'the real pointer reaches the intended pending control').toBe(true);
        // locator.click would auto-wait for enabled and would not exercise the
        // pending handler. A real pointer clicks the currently painted target.
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }
      expect(await start.evaluate(() => window.__sidebarNativeActions)).toEqual(beforeActions);
      await expect(start.locator('#height')).toHaveValue('158');
      await expect(start.locator('#patientDocumentsDialog')).toHaveCount(0);
      await expect(page.locator('#patientDocumentsDialog')).toHaveCount(0);
      await expectOriginalRecords(start, fixture);
      const samples = await page.evaluate(() => window.__sidebarPaintProbe.stop());
      await testInfo.attach('pending-clicks', { contentType: 'application/json', body: JSON.stringify(samples, null, 2) });
      release();
      // Nowy dokument DocPro potwierdza zapisany fikcyjny plan PRO. Od #1362 szkic wizyty
      // odtwarza się dopiero po ustaleniu planu (VildaGrowthMode).
      await useSavedFixturePlan(await shellFrame(page, 'DocPro'));
      const docpro = await waitForActualOwner(page, 'DocPro');
      await expect(docpro.locator('#height')).toHaveValue('158');
      await expectOriginalRecords(docpro, fixture);
      const readyMenu = await visibleChromeMenu(page);
      await expect(readyMenu.locator('.chrome-menu-documents')).not.toHaveAttribute('aria-disabled', 'true');
      await readyMenu.locator('.chrome-menu-documents').click();
      await expect(page.locator('#patientDocumentsDialog')).toBeVisible();
      await expect(start.locator('#patientDocumentsDialog')).toHaveCount(0);
    } finally {
      release();
      await page.unroute(pattern);
    }
  });
}

test('a new visit on the same patient shows Draft until the chart is closed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installPaintProbe(page);
  const fixture = await savedMenuFixture(page, { editSavedVisit: false });
  await navigateMenu(page, 'docpro.html');
  await waitForActualOwner(page, 'DocPro');
  await navigateMenu(page, 'index.html');
  const start = await waitForActualOwner(page, 'Start');
  await expectStartTiles(start);
  await openPatientOverview(start, fixture.patientId);
  const prior = fixture.visitId;
  await openVisitAnalysis(start, 'new');
  const selected = await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  expect(selected).toBe(fixture.patientId);
  const current = await start.evaluate(id => window.VildaHomeEncounter.state(id), selected);
  expect(current.mode).toBe('new');
  expect(current.visitId).toBeTruthy();
  expect(current.visitId).not.toBe(prior);
  expect(current.snapshotId).toBeNull();
  await expect(start.locator('#height')).toHaveValue('');
  await expect(start.locator('#weight')).toHaveValue('');
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  const menu = await visibleChromeMenu(page);
  const status = menu.locator('[data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'draft');
  await expect(status).toHaveText('Szkic wizyty');
  await expect(page.locator('#vildaHeaderSaveStatus')).toHaveAttribute('data-save-state', 'draft');
  await expect(menu.locator('.chrome-menu-save')).toHaveAttribute('aria-disabled', 'true');
  expect(await page.evaluate(() => window.VildaShell.getSidebarPresentation())).toBeNull();
  expect(await start.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), fixture.recordIds))
    .toEqual(fixture.savedRecords);
  const close = menu.getByRole('button', { name: 'Wyczyść', exact: true });
  await expect(close).toHaveAttribute('data-clear-mode', 'patient');
  await close.click();
  const warning = start.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
  if (await warning.isVisible()) await warning.getByRole('button', {name:'Odrzuć niezapisane zmiany i zamknij', exact:true}).click();
  await expect(start.locator('[data-vhome-screen="office"]')).toBeVisible();
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expect(status).toHaveAttribute('data-save-state', 'hidden');
  await navigateMenu(page, 'docpro.html');
  const docpro = await waitForActualOwner(page, 'DocPro');
  await expect(docpro.locator('#height')).toHaveValue('');
  await expect(docpro.locator('#weight')).toHaveValue('');
  expect(await page.evaluate(() => window.VildaShell.getSidebarPresentation())).toBeNull();
  await expect((await visibleChromeMenu(page)).locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'hidden');
  expect(await docpro.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), fixture.recordIds))
    .toEqual(fixture.savedRecords);
});

test('a real account lock on a passive route removes the retained patient presentation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installPaintProbe(page);
  const fixture = await savedMenuFixture(page);
  await navigateMenu(page, 'przelicznik-jednostek.html');
  await waitForActualOwner(page, 'Jednostki laboratoryjne');
  const menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  await expectOriginalRecords(fixture.frame, fixture);
  // The real public lock runs the normal account/key invalidation lifecycle;
  // no identity, readiness, or indicator flag is assigned by this fixture.
  const shell = await shellDocument(page);
  await page.evaluate(() => window.VildaVault.lock('manual'));
  // Lock reloads the shell at Start with the normal account chooser (P-BLOKADA-POWLOKI).
  // Wait for that actual document lifecycle instead of querying a destroyed Vault.
  await expectShellSignIn(page, shell);
  await expect(page.getByRole('heading', { name: 'Wybierz profil', exact: true })).toBeVisible();
  // Every earlier pane document went with the old shell document; nothing in the new one is unlocked.
  expect((await unlockedVaults(page)).some(Boolean)).toBe(false);
  await expect(page.locator('[data-menu-save-status][data-save-state="saved"]:visible')).toHaveCount(0);
  for (const selector of ['.chrome-menu-save', '.chrome-menu-documents', '[data-menu-clear]']) {
    await expect(page.locator(selector + ':visible')).toHaveCount(0);
  }
});

test('a real in-flight Save retains its status through native navigation and reaches the committed Saved state', async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installPaintProbe(page);
  const fixture = await savedMenuFixture(page, { editSavedVisit: false }), start = fixture.frame;
  await openVisitAnalysis(start, 'new');
  const draftVisitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, fixture.patientId);
  await start.locator('#height').fill('158');
  await start.locator('#height').blur();
  // Exercise a genuinely retained same-patient destination. Its indicator can
  // become ready while the source is still awaiting the actual Save receipt.
  await navigateMenu(page, 'docpro.html');
  await waitForActualOwner(page, 'DocPro');
  const warmDocument = await page.evaluate(() => window.__sidebarPaintProbe.current().owner.document);
  await navigateMenu(page, 'index.html');
  await waitForActualOwner(page, 'Start');
  await resumeVisit(page, start, fixture.patientId, draftVisitId);
  // Unmodified native two-click feasibility is recorded separately. For this
  // repeatable regression, hold only delivery of the original receipt AFTER
  // its real encrypted commit; never change readiness, Save results, or data.
  await start.evaluate(() => window.__committedReferenceProbe.restore());
  await observeRealSave(start, { holdAfterCommit: true });
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let samples, clickEvidence, primaryError;
  const secondaryErrors = [];
  try {
    await start.locator('#weight').fill('47');
    await start.locator('#weight').blur();
    await expect.poll(() => start.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
    const menu = await visibleChromeMenu(page);
    const save = await menu.locator('.chrome-menu-save').boundingBox();
    const destination = await menu.locator('a[href="docpro.html"]').boundingBox();
    await page.evaluate(() => {
      window.__nativeSaveNavigation = [];
      document.addEventListener('click', event => {
        if (!event.target.closest?.('a[href="docpro.html"]')) return;
        const win = document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow;
        window.__nativeSaveNavigation.push({ trusted: event.isTrusted, at: performance.now(),
          pending: win?.VildaDataImportExport?.isSaveUserDataPending(),
          state: win?.VildaSaveStatusIndicator?.getState() });
      }, { capture: true });
    });
    await page.evaluate(() => window.__sidebarPaintProbe.start('real Save then native DocPro click'));
    await page.mouse.click(save.x + save.width / 2, save.y + save.height / 2);
    await start.waitForFunction(() => window.__committedReferenceProbe.held);
    await page.mouse.click(destination.x + destination.width / 2, destination.y + destination.height / 2);
    await page.waitForFunction(() => window.__sidebarPaintProbe.frames.some(frame =>
      frame.route === '#/docpro' && frame.owner?.title === 'DocPro'));
    await start.evaluate(() => window.__committedReferenceProbe.release());
    const docpro = await waitForActualOwner(page, 'DocPro');
    await expect.poll(() => start.evaluate(() => window.VildaDataImportExport.isSaveUserDataPending())).toBe(false);
    await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
    samples = await page.evaluate(() => window.__sidebarPaintProbe.stop());
    clickEvidence = await page.evaluate(() => window.__nativeSaveNavigation);
    expect(clickEvidence).toHaveLength(1);
    expect(clickEvidence[0]).toMatchObject({ trusted: true, pending: true, state: 'saving' });
    const afterClick = { frames: samples.frames.filter(frame => frame.at >= clickEvidence[0].at) };
    expect(afterClick.frames.length).toBeGreaterThan(0);
    const targetFrames = afterClick.frames.filter(frame => frame.owner?.title === 'DocPro');
    expect(targetFrames.length).toBeGreaterThan(0);
    expect(targetFrames.every(frame => frame.owner.document === warmDocument)).toBe(true);
    expect(visibleEmptyFrames(afterClick, false)).toEqual([]);
    expect(afterClick.frames.every(frame => ['saving', 'saved'].includes(frame.controls['desktop:status'].state))).toBe(true);
    await expect(docpro.locator('#weight')).toHaveValue('47');
    const records = await docpro.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), fixture.recordIds);
    expect(records.slice(0, -1)).toEqual(fixture.savedRecords.slice(0, -1));
    const old = fixture.savedRecords.at(-1), committed = records.at(-1);
    expect(committed.snapshots).toHaveLength(old.snapshots.length + 1);
    expect(committed.snapshots.filter(snapshot => old.snapshots.some(prior => prior.snapshotId === snapshot.snapshotId))).toEqual(old.snapshots);
    const added = committed.snapshots.filter(snapshot => !old.snapshots.some(prior => prior.snapshotId === snapshot.snapshotId));
    expect(added).toHaveLength(1);
    expect(added[0].payload.user).toMatchObject({ weight: 47, height: 158, age: 13, ageMonths: 0 });
    expect(await start.evaluate(id => window.VildaVault.getPatient(id), fixture.patientId)).toEqual(committed);
    const committedReference = await reference(start);
    expect(committedReference).not.toBe(fixture.savedReference);
    expect(await reference(docpro)).toBe(committedReference);
    expect(await start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
  } catch (error) {
    primaryError = error;
  } finally {
    if (!page.isClosed()) {
      try { await start.evaluate(() => window.__committedReferenceProbe.release()); }
      catch (error) { secondaryErrors.push({ stage: 'release receipt', error }); }
      if (!samples) {
        try { samples = await page.evaluate(() => window.__sidebarPaintProbe.stop()); }
        catch (error) { secondaryErrors.push({ stage: 'read paint evidence', error }); }
      }
      if (!clickEvidence) {
        try { clickEvidence = await page.evaluate(() => window.__nativeSaveNavigation); }
        catch (error) { secondaryErrors.push({ stage: 'read click evidence', error }); }
      }
    }
    // Attach whatever was captured before CDP cleanup, which may encounter a
    // browser already closed by the original test timeout.
    try {
      await testInfo.attach('native-pending-save', { contentType: 'application/json', body: JSON.stringify({
        clickEvidence, samples, primaryError: primaryError?.message,
        secondaryErrors: secondaryErrors.map(({ stage, error }) => ({ stage, message: error.message })),
      }, null, 2) });
    } catch (error) { secondaryErrors.push({ stage: 'attach evidence', error }); }
    if (!page.isClosed()) {
      try {
        await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await session.detach();
      } catch (error) { secondaryErrors.push({ stage: 'restore CDP', error }); }
    }
  }
  if (primaryError) throw primaryError;
  if (secondaryErrors.length) throw secondaryErrors[0].error;
});

// On a basic account the classic, empty Start form shares its owner with the
// calculators. In the PRO workspace Rapid intake instead ends on navigation.
async function emptyMenuFixture(page, context, { rapid = false, warm = false } = {}) {
  await fixturePreferences(page, { pro: rapid });
  await context.route(/https?:\/\/(?:[^/]+\.workers\.dev|sync\.vildasync\.com)(?:\/|$)/u, route => route.fulfill({
    status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}',
  }));
  await context.routeWebSocket(/wss?:\/\/(?:[^/]+\.workers\.dev|sync\.vildasync\.com)(?:\/|$)/u, socket => socket.close());
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  let start = await shellFrame(page, 'Start');
  await start.waitForFunction(() => typeof window.VildaVault?.createUser === 'function');
  if (rapid) await start.evaluate(exposeFictionalPlan);
  await start.evaluate(async pro => {
    await window.VildaVault.createUser('Fikcyjny#PustyPanel26!', { label: 'Fikcyjny lekarz', iterations: 10000 });
    // Konto PRO ma plan od rejestracji: unikamy zmiany planu w otwartym dokumencie. Jej skutku
    // (od #1362 szkic Free z dokumentu rejestracji blokuje po przeładowaniu sesję wzrastania PRO)
    // ten test nie ocenia.
    if (pro) window.useFictionalPlan(window.VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z');
  }, rapid);
  await page.reload({ waitUntil: 'load' });
  // Ramka Startu po przeładowaniu potwierdza plan, zanim czekamy na gotowość zapisu
  // (od #1362 readiness czeka na ustalenie planu: growth-plan-pending).
  if (rapid) await useSavedFixturePlan(page, await shellFrame(page, 'Start'));
  start = await waitForActualOwner(page, 'Start');
  if (rapid) {
    await expectStartTiles(start);
    await expect(page.locator('aside.sidebar-v2 [data-menu-clear]')).toHaveAttribute('data-clear-mode','blocked');
    await expect(page.locator('aside.sidebar-v2 [data-menu-clear]')).toBeDisabled();
    await openAnonymousForm(start);
  } else {
    expect(await start.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
    await expect(start.locator('#calcForm')).toBeVisible();
    await expect(start.locator('#height')).toBeVisible();
  }
  if (warm) {
    await navigateMenu(page, 'kalkulator-klirens.html');
    const clcr = await waitForActualOwner(page, 'Kalkulator klirensu');
    await expect(clcr.locator('#clcrForm')).toBeVisible();
    await navigateMenu(page, 'index.html');
    start = await waitForActualOwner(page, 'Start');
  }
  await expectEmptyOwner(start);
  await expect(page.locator('aside.sidebar-v2 [data-menu-clear]')).toBeEnabled();
  return start;
}

async function expectEmptyOwner(frame, clcr = false) {
  const fields = [...(clcr ? ['fullName'] : ['lastName', 'firstName']), 'age', 'ageMonths', 'height', 'weight'];
  const state = await frame.evaluate(async fields => ({
    fields: fields.map(id => document.getElementById(id)?.value),
    patientId: sessionStorage.getItem('vildaCurrentPatientId'),
    decision: window.VildaSaveStatusIndicator.getCurrentDecision(),
    patients: await window.VildaVault.listPatients(),
  }), fields);
  expect(state.fields).toEqual(fields.map(() => ''));
  expect(state.patientId).toBeNull();
  expect(state.decision).toMatchObject({ ready: true, state: 'hidden' });
  expect(state.patients).toEqual([]);
}

function emptyClearPalette(control) {
  return Object.fromEntries(['color', 'background', 'image', 'border', 'iconColor', 'opacity', 'filter',
    'boxShadow', 'textFill'].map(key => [key, control[key]]));
}

for (const width of [1440, 390]) {
  test(`${width}px: empty form keeps Clear paint through warm Start–Klirens navigation at CPU4`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await installPaintProbe(page);
    await emptyMenuFixture(page, context, { warm: true });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const key = width < 992 ? 'drawer:clear' : 'desktop:clear', transitions = [];
    for (const [title, href] of [['Kalkulator klirensu', 'kalkulator-klirens.html'], ['Start', 'index.html'],
      ['Kalkulator klirensu', 'kalkulator-klirens.html'], ['Start', 'index.html']]) {
      const menu = await visibleChromeMenu(page);
      await expect(menu.locator('[data-menu-clear]')).toBeEnabled();
      await page.mouse.move(width - 4, 4);
      await waitForInitialMenuPaint(menu);
      const before = await page.evaluate(label => window.__sidebarPaintProbe.start(label), `empty → ${title}`);
      await navigateMenu(page, href, menu);
      const owner = await waitForActualOwner(page, title);
      const clcr = title === 'Kalkulator klirensu';
      await expect(owner.locator(clcr ? '#clcrForm' : '#calcForm')).toBeVisible();
      await expect(owner.locator('#sex')).toBeEnabled();
      await expect(owner.locator('#proGateBanner')).toBeHidden();
      await expect(owner.locator('#professionalOverlay')).toBeHidden();
      const clear = page.locator('aside.sidebar-v2 [data-menu-clear]');
      await expect(clear).toBeEnabled();
      await expect(clear).toHaveCSS('opacity', '1');
      await expect(clear).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expectEmptyOwner(owner, clcr);
      // Keep every RAF sample at CPU4. Send the full evidence as a single
      // string instead of marshalling every nested style through Playwright.
      const samples = JSON.parse(await page.evaluate(() => JSON.stringify(window.__sidebarPaintProbe.stop())));
      const readyMenu = await visibleChromeMenu(page);
      const finalClear = readyMenu.locator('[data-menu-clear]');
      await expect(finalClear).toBeEnabled();
      await expect(finalClear).toHaveText('Wyczyść');
      await expect(finalClear).toHaveAttribute('data-clear-mode', 'calculation');
      await page.mouse.move(width - 4, 4);
      const final = await page.evaluate(() => window.__sidebarPaintProbe.current());
      transitions.push({ title, before, ...samples, final });
    }
    await testInfo.attach('empty-clear-painted-frames', { contentType: 'application/json', body: JSON.stringify(transitions) });
    for (const transition of transitions) {
      const before = transition.before.controls[key];
      expect(before.visible).toBe(true);
      expect(before.disabled).toBe(false);
      const visible = transition.frames.filter(frame => frame.controls[key]?.visible);
      expect(visible.length).toBeGreaterThan(0);
      if (width >= 992) expect(visible.length).toBe(transition.frames.length);
      for (const frame of visible) {
        expect(frame.owner?.patientId ?? null).toBeNull();
        expect(emptyClearPalette(frame.controls[key]), `${transition.title}, frame ${frame.frame}`).toEqual(emptyClearPalette(before));
      }
      expect(emptyClearPalette(transition.final.controls[key])).toEqual(emptyClearPalette(before));
      expect(transition.final.controls[key].disabled).toBe(false);
    }
  });

  test(`${width}px: empty Clear keeps its paint and rejects a real click during a cold request`, async ({ page, context }, testInfo) => {
    await checkColdClear(page, context, testInfo, width, false);
  });

  test(`${width}px: leaving rapid intake preserves Clear paint and rejects a real click during a cold request`, async ({ page, context }, testInfo) => {
    await checkColdClear(page, context, testInfo, width, true);
  });
}

async function checkColdClear(page, context, testInfo, width, rapid) {
  await page.setViewportSize({ width, height: 1000 });
  await installPaintProbe(page);
  const start = await emptyMenuFixture(page, context, { rapid });
  const menuBefore = await visibleChromeMenu(page);
  await expect(menuBefore.locator('[data-menu-clear]')).toBeEnabled();
  await page.mouse.move(width - 4, 4);
  await waitForInitialMenuPaint(menuBefore);
  const before = await page.evaluate(() => window.__sidebarPaintProbe.current());
  const actionsBeforeExit = await start.evaluate(() => [...window.__sidebarNativeActions]);
  let release, held = false;
  const gate = new Promise(resolve => { release = resolve; });
  const pattern = /\/docpro\.html(?:\?|$)/u;
  await page.route(pattern, async route => {
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  try {
    await expect(page.locator('iframe.app-pane[title="DocPro"]')).toHaveCount(0);
    await navigateMenu(page, 'docpro.html');
    await expect.poll(() => held).toBe(true);
    const menu = await visibleChromeMenu(page), clear = menu.locator('[data-menu-clear]');
    if (width < 992) await expect(page.locator('.chrome-drawer-panel')).toHaveCSS('transform', 'none');
    await expect(clear).toBeDisabled();
    await expect(clear).toHaveAttribute('aria-disabled', 'true');
    await expect(clear).toHaveAttribute('data-menu-preparing', 'true');
    // Keep the departing rapid form's paint until DocPro becomes available.
    await expect(clear).toHaveAttribute('data-clear-mode', 'blocked');
    await expect(clear).toHaveAttribute('aria-busy', 'true');
    await expect(clear).toHaveAttribute('data-menu-was-enabled', 'true');
    await expect(clear).toHaveCSS('opacity', '1');
    await expect(menu.locator('.chrome-menu-save')).toHaveAttribute('aria-disabled', 'true');
    await expect(menu.locator('.chrome-menu-documents')).toHaveAttribute('aria-disabled', 'true');
    if (rapid) expect(await start.evaluate(() => window.VildaHomeGabinet.isRapidIntake())).toBe(false);
    const originalActions = await start.evaluate(() => [...window.__sidebarNativeActions]);
    if (!rapid) expect(originalActions).toEqual(actionsBeforeExit);
    const pending = await page.evaluate(() => window.__sidebarPaintProbe.current());
    const key = width < 992 ? 'drawer:clear' : 'desktop:clear';
    expect(emptyClearPalette(pending.controls[key])).toEqual(emptyClearPalette(before.controls[key]));
    await page.evaluate(() => window.__sidebarPaintProbe.start('empty cold pending click'));
    const box = await clear.boundingBox();
    expect(box).not.toBeNull();
    expect(await clear.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(width - 4, 4);
    expect(await start.evaluate(() => window.__sidebarNativeActions)).toEqual(originalActions);
    await expectEmptyOwner(start);
    const samples = await page.evaluate(() => window.__sidebarPaintProbe.stop());
    await testInfo.attach('empty-cold-click', { contentType: 'application/json', body: JSON.stringify({ before, ...samples }) });
    expect(samples.frames.length).toBeGreaterThan(0);
    for (const frame of samples.frames) {
      expect(frame.controls[key].visible).toBe(true);
      expect(frame.controls[key].nativeDisabled).toBe(true);
      expect(emptyClearPalette(frame.controls[key])).toEqual(emptyClearPalette(before.controls[key]));
    }
    // Once the cold document arrives its real PRO gate may disable Clear.
    // Only the actual pending interval above promises retained presentation.
    release();
    // Jak wyżej: na koncie PRO nowy dokument DocPro potwierdza zapisany fikcyjny plan (#1362).
    if (rapid) await useSavedFixturePlan(await shellFrame(page, 'DocPro'));
    const docpro = await waitForActualOwner(page, 'DocPro');
    await expectEmptyOwner(docpro);
    expect(await docpro.evaluate(() => window.__sidebarNativeActions.filter(event => event.type === 'click'))).toEqual([]);
  } finally {
    release();
    await page.unroute(pattern);
  }
}
