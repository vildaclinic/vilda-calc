import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { expect, test as base } from '@playwright/test';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { createFictionalVault, FICTIONAL_VAULT_PASSWORD, loadPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- samodzielny serwer nie potrzebuje innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});
test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 30_000 });
test.setTimeout(180_000);

async function settled(owner) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady?.()
    && typeof window.collectUserData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(owner);
  await owner.waitForFunction(() => !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
    && (!/\/docpro\.html$/u.test(location.pathname)
      || (window.VildaDocproStatePersistence?.isReady?.() === true
        && window.VildaDocproStatePersistence.isRestoring() === false)));
}

async function observed(page, owner) {
  const clinical = await owner.evaluate(() => ({
    state: window.VildaSaveStatusIndicator?.getState(),
    reference: window.VildaSaveStatusIndicator?.getReferenceFingerprint(),
    current: window.VildaSaveStatusIndicator?._computeCanonicalFingerprint(),
    patientId: sessionStorage.getItem('vildaCurrentPatientId'),
    rawReference: sessionStorage.getItem('vilda-save-ref-v1'),
    main: window.VildaPersistence?.readMainSession(),
    shared: window.VildaPersistence?.readShared?.(),
    dom: Object.fromEntries(['weight', 'height', 'bpSystolic', 'bpDiastolic']
      .map(id => [id, document.getElementById(id)?.value])),
  }));
  const host = await page.evaluate(async () => ({
    url: location.href,
    caches: await caches.keys(),
    chipClass: document.getElementById('vildaPatientChip')?.className,
    lifecycle: window.__vildaServiceWorkerClientLifecycle,
    panels: [...document.querySelectorAll('iframe.app-pane')].map(frame => ({
      title: frame.title, hidden: frame.hidden,
      bp: frame.contentDocument?.getElementById('bpSystolic')?.value,
      owner: frame.contentWindow?.VildaPanelPacjent?.wlasciciel?.(),
      stale: frame.contentWindow?.VildaPanelPacjent?.nieaktualny?.(),
    })),
  }));
  return { clinical, host };
}

async function fillPressure(owner, systolic, diastolic) {
  const native = owner.locator('#bpSystolic');
  if (await native.isVisible()) {
    await native.fill(String(systolic));
    if (diastolic !== undefined) {
      await owner.locator('#bpDiastolic').fill(String(diastolic));
      await owner.locator('#bpDiastolic').blur();
    } else await native.blur();
    return;
  }
  await pressureToolAction(owner, systolic, diastolic, 'Zastosuj dane');
  await expect(native).toHaveValue(String(systolic));
}

async function pressureToolAction(owner, systolic, diastolic, action) {
  const tool = owner.locator('[data-home-tool="pressure"]');
  if (!(await tool.isVisible())) await owner.locator('#vhomeOtherToolsToggle').click();
  await tool.click();
  const dialog = owner.locator('#vhomeToolDialog');
  const draft = dialog.frameLocator('iframe[data-home-tool-draft]');
  await draft.locator('[data-home-tool-field="sbpRaw"]').fill(String(systolic));
  if (diastolic !== undefined) await draft.locator('[data-home-tool-field="dbpRaw"]').fill(String(diastolic));
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function saveInputs(owner, { weight, systolic }) {
  if (weight !== undefined) await owner.locator('#weight').fill(String(weight));
  await fillPressure(owner, systolic, 74);
  await expect.poll(() => owner.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready))
    .toBe(true);
  const receipt = await owner.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt());
  expect(receipt).toMatchObject({ saved: true, referenceVerified: true });
  // A confirmed vault save precedes the ordinary main-session debounce. This
  // fixture starts the PWA update from a settled saved visit; immediate
  // Save→navigation is covered separately without waiting for this publication.
  await expect.poll(() => owner.evaluate(({ expectedWeight, expectedSystolic }) => {
    const main = window.VildaPersistence.readMainSession();
    return {
      ready: window.VildaDataImportExport.getSaveReadiness().ready,
      state: window.VildaSaveStatusIndicator.getState(),
      inputsPublished: main?.bp?.systolic === expectedSystolic && main?.bp?.diastolic === 74
        && (expectedWeight === undefined || main?.user?.weight === expectedWeight),
    };
  }, { expectedWeight: weight, expectedSystolic: systolic }), { timeout: 20_000 }).toEqual({
    ready: true, state: 'saved', inputsPublished: true,
  });
  const fingerprint = await owner.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint());
  expect(fingerprint).toBeTruthy();
  return { patientId: receipt.patientId, snapshotId: receipt.snapshotId, fingerprint };
}

async function reopenConfirmedVisit(owner, saved) {
  const landing = owner.locator('#vhomeGabinetStart [data-entry="office"]');
  const analysis = owner.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await expect(landing.or(analysis).or(owner.locator('#weight')).filter({ visible: true }).first()).toBeVisible();
  if (!(await landing.isVisible())) {
    await showResumedVisitAnalysis(owner, 'restore');
    return;
  }
  // A cold standalone Gabinet shows its launcher before opening any form.
  // Confirm the authenticated draft against the exact pre-reload save and
  // the latest encrypted snapshot before choosing the same visit again.
  await expect.poll(() => owner.evaluate(async ({ patientId, snapshotId, fingerprint }) => {
    if (!window.VildaVault.isUnlocked() || sessionStorage.getItem('vildaCurrentPatientId') !== patientId) return false;
    const main = window.VildaPersistence.readMainSession();
    const reference = JSON.parse(sessionStorage.getItem('vilda-save-ref-v1'));
    const [latest] = (await window.VildaVault.getPatient(patientId)).snapshots;
    return latest?.snapshotId === snapshotId && main?.visit?.patientId === patientId
      && latest.payload.visit?.visitId === main.visit.visitId && reference?.dirty === false
      && reference.fp === fingerprint && window.VildaSaveStatusIndicator._computeCanonicalFingerprint() === fingerprint;
  }, saved)).toBe(true);
  await openPatientOverview(owner, saved.patientId);
  await openVisitAnalysis(owner, 'restore');
}

async function deployAndUpdate(page, server) {
  const oldCache = server.cacheName();
  const cacheName = server.deployNextVersion();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) throw new Error('Brak aktywnej rejestracji SW przed aktualizacją');
    await registration.update();
  });
  const update = page.locator('#sw-update-banner #sw-refresh');
  await expect(update).toBeVisible({ timeout: 60_000 });
  const loaded = page.waitForEvent('load', { timeout: 60_000 });
  await update.click();
  await loaded;
  await expect.poll(() => page.evaluate(async ({ previous, next }) => {
    const keys = await caches.keys();
    const registration = await navigator.serviceWorker.getRegistration('/');
    return {
      newCache: keys.includes(next), oldCache: keys.includes(previous),
      controller: navigator.serviceWorker.controller?.state,
      active: registration?.active?.state,
      waiting: registration?.waiting ?? null,
      installing: registration?.installing ?? null,
    };
  }, { previous: oldCache, next: cacheName }), { timeout: 60_000 }).toEqual({
    newCache: true, oldCache: false, controller: 'activated', active: 'activated',
    waiting: null, installing: null,
  });
  return cacheName;
}

for (const { shell, trigger } of [
  { shell: true, trigger: 'update' },
  { shell: false, trigger: 'update' },
  { shell: true, trigger: 'reload' },
]) {
  for (const dirty of [false, true]) {
    test(`${shell ? 'powłoka z DocPro i Klirensem' : 'strona samodzielna'}: ${trigger === 'update' ? 'aktualizacja PWA' : 'F5'} zachowuje ${dirty ? 'rzeczywistą edycję BP121' : 'zapisany pomiar'}`, async ({ page, updateServer }, testInfo) => {
      const observations = {};
      let owner;
      try {
        const fixture = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
        owner = fixture.frame;
        const userId = await owner.evaluate(() => window.VildaVault.getCurrentUser().userId);
        await loadPatient(owner, fixture.ids.a, 'restore', { clear: true });
        await settled(owner);
        const initialSave = await saveInputs(owner, { systolic: 118 });
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 120_000 });
        // Aktualizacja dotyczy wizyty, która już rozpoczęła się pod kontrolą SW.
        await page.reload({ waitUntil: 'load' });
        await unlockFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, userId);
        owner = shell ? await shellFrame(page, 'Start') : page;
        await useSavedFixturePlan(...(shell ? [page, owner] : [page]));
        await settled(owner);

        if (shell) {
          for (const [route, title] of [['docpro', 'DocPro'], ['klirens', 'Kalkulator klirensu']]) {
            await page.evaluate(value => window.VildaShell.navigate(value), route);
            owner = await shellFrame(page, title);
            await settled(owner);
            const professional = owner.locator('#professionalConfirmBtn');
            if (await professional.isVisible()) await professional.click();
          }
          await page.evaluate(() => window.VildaShell.navigate('start'));
          owner = await shellFrame(page, 'Start');
          await settled(owner);
        }
        // Ukryte panele powstały dla wcześniejszego pomiaru. Aktywny Start
        // zapisuje nowy pomiar tego samego pacjenta i jego rzeczywistą datę.
        await reopenConfirmedVisit(owner, initialSave);
        await saveInputs(owner, { weight: 47, systolic: 120 });
        observations.saved = await observed(page, owner);
        const saved = observations.saved.clinical;
        expect(saved.current).toBe(saved.reference);
        expect(saved.main.user.measuredAtISO).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
        expect(saved.main.bp.systolic).toBe(120);
        observations.savedVault = await owner.evaluate(async id => (
          await window.VildaVault.getPatient(id)
        ).snapshots, saved.patientId);

        // The standalone Gabinet edits a draft in a dialog. DocPro's visible
        // native field commits directly and has no separate Cancel action.
        if (dirty && !shell) {
          page.once('dialog', confirmation => confirmation.accept());
          await pressureToolAction(owner, 122, undefined, 'Anuluj');
          const cancelled = await observed(page, owner);
          expect(cancelled.clinical.state).toBe('saved');
          expect(cancelled.clinical.reference).toBe(saved.reference);
          expect(cancelled.clinical.current).toBe(saved.current);
          expect(cancelled.clinical.dom.bpSystolic).toBe('120');
          expect(cancelled.clinical.main.bp).toEqual(saved.main.bp);
          expect(await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, saved.patientId))
            .toEqual(observations.savedVault);
        }
        if (dirty) {
          await fillPressure(owner, 121);
          await expect.poll(() => owner.evaluate(() => ({
            state: window.VildaSaveStatusIndicator?.getState(),
            systolic: window.VildaPersistence.readMainSession()?.bp?.systolic,
          }))).toEqual({ state: 'dirty', systolic: 121 });
        }
        observations.before = await observed(page, owner);
        const before = observations.before.clinical;
        expect(before.reference).toBe(saved.reference);
        expect(before.patientId).toBe(saved.patientId);
        expect(before.state).toBe(dirty ? 'dirty' : 'saved');
        expect(before.current === before.reference).toBe(!dirty);
        if (shell) {
          expect(observations.before.host.panels).toEqual(expect.arrayContaining([
            expect.objectContaining({ title: 'DocPro', hidden: true, bp: '118' }),
            expect.objectContaining({ title: 'Kalkulator klirensu', hidden: true }),
          ]));
        }

        let expectedCache = updateServer.cacheName();
        if (trigger === 'update') expectedCache = await deployAndUpdate(page, updateServer);
        else await page.reload({ waitUntil: 'load' });
        await unlockFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, userId);
        owner = shell ? await shellFrame(page, 'Start') : page;
        await useSavedFixturePlan(...(shell ? [page, owner] : [page]));
        await settled(owner);
        await expect.poll(async () => {
          const state = await observed(page, owner);
          return {
            status: state.clinical.state,
            reference: state.clinical.reference,
            current: state.clinical.current,
            patientId: state.clinical.patientId,
          };
        }, { timeout: 20_000 }).toEqual({
          status: dirty ? 'dirty' : 'saved', reference: before.reference,
          current: before.current, patientId: before.patientId,
        });
        observations.after = await observed(page, owner);
        const after = observations.after.clinical;
        expect(after.rawReference).toBe(before.rawReference);
        expect(after.main.user).toEqual(before.main.user);
        expect(after.main.bp).toEqual(before.main.bp);
        expect(after.dom.bpSystolic).toBe(dirty ? '121' : '120');
        expect(after.dom.weight).toBe('47');
        expect(observations.after.host.caches).toContain(expectedCache);
        if (trigger === 'reload') {
          expect([...observations.after.host.caches].sort())
            .toEqual([...observations.before.host.caches].sort());
        }
        await expect(page.locator('#vildaPatientChip'))
          .toHaveClass(new RegExp(`vilda-save-state--${dirty ? 'dirty' : 'saved'}(?:\\s|$)`, 'u'));

        const stored = await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, saved.patientId);
        expect(stored, 'aktualizacja nie zapisuje edycji ani nowej migawki w sejfie').toEqual(observations.savedVault);
        expect(stored[0].payload.bp.systolic).toBe(120);
      } catch (error) {
        try { if (owner && !owner.isDetached?.()) observations.failure = await observed(page, owner); } catch { /* dokument w trakcie reload */ }
        await testInfo.attach('patient-status-pwa-update', {
          body: JSON.stringify(observations, null, 2), contentType: 'application/json',
        });
        throw error;
      }
    });
  }
}
