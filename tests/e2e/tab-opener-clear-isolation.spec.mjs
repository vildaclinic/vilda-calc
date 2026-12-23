import { expect, test } from '@playwright/test';
import { openCommittedPatient } from '../support/save-commit-reference-fixture.mjs';
import { sendLegacyClear } from '../support/clear-current-state-fixture.mjs';
import { loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

async function ready(owner) {
  await owner.waitForLoadState('load');
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && (!window.VildaAuthUI?.isBootReady || window.VildaAuthUI.isBootReady())
    && window.VildaSaveStatusIndicator?.isReadyForSharedReference?.()
    && !window.__vildaPersistRestoring && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.());
}

async function workingState(owner) {
  return owner.evaluate(() => ({
    height: document.getElementById('height')?.value,
    state: window.VildaSaveStatusIndicator.getState(),
    decision: window.VildaSaveStatusIndicator.getCurrentDecision().state,
    patientId: sessionStorage.getItem('vildaCurrentPatientId'),
    mainHeight: window.VildaPersistence.readMainSession()?.user?.height ?? null,
    reference: window.VildaSaveStatusIndicator.getReferenceFingerprint(),
    tabId: window.VildaPersistence.getTabId(),
    clearSources: window.__openerClearObservation.clearSources.slice(),
  }));
}

test('a native opener copy gets its own tab identity and keeps its dirty draft when the opener clears', async ({ page, context }, info) => {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  // Observations run before application scripts in the real popup and frames.
  // They never create, replace or remove any application storage or identity.
  await context.addInitScript(() => {
    window.__openerClearObservation = {
      beforeBootstrap: {
        topLevel: window.top === window,
        hasOpener: Boolean(window.opener),
        copiedTabId: sessionStorage.getItem('vildaTabIdV1'),
      },
      clearSources: [],
      clearPings: [],
    };
    window.addEventListener('vilda:user-state-cleared', event => {
      window.__openerClearObservation.clearSources.push(event.detail?.source ?? null);
    });
    window.addEventListener('storage', event => {
      if (event.key !== 'vilda-shell-clear-ping-v1' || !event.newValue) return;
      try {
        window.__openerClearObservation.clearPings.push(JSON.parse(event.newValue).tabId);
      } catch { /* The observer must never affect application handlers. */ }
    });
  });

  // Only fictional encrypted records in this test's isolated browser context.
  // Konto podstawowe: obie karty mają ten sam ustalony plan. Dawniej druga karta konta PRO działała
  // bez potwierdzonego planu (zwykły formularz Free). Od #1362 szkic odtwarza się dopiero po ustaleniu
  // planu (P-PRO-HISTORY), a karta z potwierdzonym PRO jest osobnym stanowiskiem z kartą tylko do
  // odczytu. Tożsamość karty i izolacja jej szkicu nie zależą od planu.
  const fixture = await openCommittedPatient(page, { shell: true, pro: false });
  const firstStart = fixture.owner, patientId = fixture.ids.a;
  await ready(firstStart);
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  const firstTabId = await page.evaluate(() => window.VildaPersistence.getTabId());
  expect(firstTabId).toBeTruthy();
  expect(await firstStart.evaluate(() => window.VildaPersistence.getTabId())).toBe(firstTabId);

  const [secondPage] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => window.open('/app.html#/start', '_blank')),
  ]);
  try {
    await secondPage.waitForLoadState('load');
    let secondStart = await shellFrame(secondPage, 'Start');
    await ready(secondStart);
    const copied = await secondPage.evaluate(() => window.__openerClearObservation.beforeBootstrap);
    expect(copied).toEqual({ topLevel: true, hasOpener: true, copiedTabId: firstTabId });
    const secondTabId = await secondPage.evaluate(() => window.VildaPersistence.getTabId());
    expect(secondTabId).toBeTruthy();
    expect(secondTabId).not.toBe(firstTabId);
    expect(await secondStart.evaluate(() => window.VildaPersistence.getTabId())).toBe(secondTabId);
    expect(await page.evaluate(() => window.VildaPersistence.getTabId())).toBe(firstTabId);
    await expect(secondStart.locator('#height')).toHaveValue('158');

    // A real, durable lab pin must survive either tab's working-form lifecycle.
    await page.evaluate(() => window.VildaShell.navigate('lab'));
    const firstLab = await shellFrame(page, 'Jednostki laboratoryjne');
    await ready(firstLab);
    expect(await firstLab.evaluate(() => window.VildaPersistence.getTabId())).toBe(firstTabId);
    await firstLab.locator('#labSubstance').fill('LH');
    await firstLab.locator('#labSubstanceDropdown [data-id="lh"]').click();
    await firstLab.locator('#labValue').fill('2');
    await expect(firstLab.locator('#labPinResultBtn')).toBeVisible();
    await firstLab.locator('#labPinResultBtn').click();
    await firstLab.locator('#labPinSave').click();
    await expect(firstLab.locator('#labPinOverlay')).toHaveCount(0);
    await expect.poll(() => firstLab.evaluate(async id =>
      (await window.VildaVault.listPatientNotesForPatient(id)).length, patientId)).toBe(1);
    const pinned = await firstLab.evaluate(async id => ({
      patient: await window.VildaVault.getPatient(id),
      notes: await window.VildaVault.listPatientNotesForPatient(id),
    }), patientId);
    expect(pinned.notes[0].labResult).toMatchObject({ testKey: 'lh', valueNum: 2 });
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await ready(firstStart);

    await secondStart.locator('#height').fill('159');
    await secondStart.locator('#height').blur();
    await expect(secondPage.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
    await expect.poll(() => secondStart.evaluate(() => window.VildaPersistence.readMainSession()?.user?.height)).toBe(159);
    await secondPage.reload({ waitUntil: 'load' });
    secondStart = await shellFrame(secondPage, 'Start');
    await ready(secondStart);
    expect(await secondPage.evaluate(() => window.__openerClearObservation.beforeBootstrap.copiedTabId)).toBe(secondTabId);
    expect(await secondPage.evaluate(() => window.VildaPersistence.getTabId())).toBe(secondTabId);
    expect(await secondStart.evaluate(() => window.VildaPersistence.getTabId())).toBe(secondTabId);
    await expect(secondStart.locator('#height')).toHaveValue('159');
    await expect(secondPage.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
    const before = await workingState(secondStart);
    expect(before).toMatchObject({ height: '159', state: 'dirty', decision: 'dirty',
      patientId, mainHeight: 159, tabId: secondTabId });
    const hostClearsBefore = await secondPage.evaluate(() => window.__openerClearObservation.clearSources.slice());

    // From this checkpoint there is no input or confirmation in the second tab.
    await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
    await page.locator('aside.sidebar-v2 [data-menu-clear]').click();
    await expect(firstStart.locator('#height')).toHaveValue('');
    await expect.poll(() => firstLab.evaluate(() => document.getElementById('labValue').value)).toBe('');
    expect(await firstLab.evaluate(() =>
      window.__openerClearObservation.clearSources.filter(source => source === 'shell.clear-all'))).toHaveLength(1);
    expect(await page.evaluate(() => localStorage.getItem('vilda-shell-clear-ping-v1'))).toBeNull();
    await sendLegacyClear(firstStart, secondStart, firstTabId);
    await expect.poll(() => secondStart.evaluate(() => window.__openerClearObservation.clearPings)).toContain(firstTabId);
    await expect(secondStart.locator('#height')).toHaveValue('159');
    await expect(secondPage.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
    const after = await workingState(secondStart);
    expect(after).toEqual(before);
    expect(await secondPage.evaluate(() => window.__openerClearObservation.clearSources)).toEqual(hostClearsBefore);
    expect(await secondStart.evaluate(async id => ({
      patient: await window.VildaVault.getPatient(id),
      notes: await window.VildaVault.listPatientNotesForPatient(id),
    }), patientId)).toEqual(pinned);
    await info.attach('native-opener-clear-isolation', { contentType: 'application/json',
      body: JSON.stringify({ copiedBeforeBootstrap: copied, firstTabId, secondTabId, before, after }, null, 2) });
  } finally {
    await secondPage.close();
  }
});

test('a second shell with copied session storage and no live opener keeps its own patient and unsaved change', async ({ page, context }) => {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  const { owner: first, ids } = await openCommittedPatient(page, { shell: true, pro: false });
  await ready(first);
  const tabId = await first.evaluate(() => window.VildaPersistence.getTabId());
  expect(tabId).toBeTruthy();

  // The browser copies sessionStorage before the opener is detached. No edits to
  // either application's patient ID, tab ID, saved data or clear implementation.
  const [copy] = await Promise.all([
    context.waitForEvent('page'),
    page.evaluate(() => {
      const other = window.open('about:blank', '_blank');
      other.opener = null;
      other.location = '/app.html#/start';
    }),
  ]);
  try {
    await copy.waitForURL(/app\.html/);
    const second = await shellFrame(copy);
    await ready(second);
    expect(await copy.evaluate(() => Boolean(window.opener))).toBe(false);
    expect(await second.evaluate(() => window.VildaPersistence.getTabId())).toBe(tabId);
    const banner = copy.locator('#ww-tab-guard-dismiss');
    if (await banner.isVisible()) await banner.click();
    await loadPatient(second, ids.b, 'restore');
    await ready(second);
    await expect(second.locator('#height')).toHaveValue('150');
    await second.locator('#height').fill('151');
    await second.locator('#height').blur();
    await expect.poll(() => second.evaluate(() => window.VildaPersistence.readMainSession()?.user?.height)).toBe(151);
    await expect(copy.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
    await second.evaluate(() => {
      window.__openerClearObservation = { clearSources: [], pings: [], clicks: 0 };
      window.addEventListener('vilda:user-state-cleared', event =>
        window.__openerClearObservation.clearSources.push(event.detail?.source));
      window.addEventListener('storage', event => {
        if (event.key === 'vilda-shell-clear-ping-v1' && event.newValue) {
          window.__openerClearObservation.pings.push(JSON.parse(event.newValue).tabId);
        }
      });
      document.addEventListener('click', event => {
        if (event.target.id === 'clearAllDataBtn') window.__openerClearObservation.clicks++;
      }, true);
    });
    const before = await workingState(second);
    expect(before).toMatchObject({ height: '151', state: 'dirty', decision: 'dirty',
      patientId: ids.b, mainHeight: 151, tabId });
    const records = () => first.evaluate(({ a, b }) =>
      Promise.all([window.VildaVault.getPatient(a), window.VildaVault.getPatient(b)]), ids);
    const saved = await records();

    await page.bringToFront();
    expect(await first.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
    await page.locator('aside.sidebar-v2 [data-menu-clear]').click();
    await expect(first.locator('#height')).toHaveValue('');
    expect(await first.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    expect(await first.evaluate(() => localStorage.getItem('vilda-shell-clear-ping-v1'))).toBeNull();
    expect(await workingState(second)).toEqual(before);

    await sendLegacyClear(first, second, tabId);
    await expect.poll(() => second.evaluate(() => window.__openerClearObservation.pings)).toEqual([tabId]);
    await copy.bringToFront();
    expect(await second.evaluate(() => window.__openerClearObservation.clicks)).toBe(0);
    expect(await workingState(second)).toEqual(before);
    await expect(copy.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
    expect(await records()).toEqual(saved);
  } finally {
    await copy.close();
  }
});
