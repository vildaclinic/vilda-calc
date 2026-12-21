import { expect, test } from '@playwright/test';
import { createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { createPatientLoadMenuFixture } from '../support/patient-load-menu-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { installPatientRefreshProbe, captureRefreshPatient } from '../support/patient-refresh-status-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference',
  // Full DOM snapshots would perturb the CPU4 reload. Retain trace actions,
  // screenshots and sources; per-paint JSON and failed requests are separate.
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: true, sources: true } });

function preparedRefreshCase(width, state) {
  return test.extend({
    // Registration and the initial visit have their own budget. The CPU4 reload
    // and the following unsaved-data interaction keep the standard test timeout.
    baseline: [async ({ page }, use) => {
      await page.setViewportSize({ width, height: 1000 });
      await installPatientRefreshProbe(page);
      const networkProblems = [], pageErrors = [];
      page.on('requestfailed', request => networkProblems.push({ url: request.url(),
        method: request.method(), failure: request.failure()?.errorText }));
      page.on('response', response => {
        if (response.status() >= 400) networkProblems.push({ url: response.url(), status: response.status() });
      });
      page.on('pageerror', error => pageErrors.push(error.message));
      const fixture = state === 'empty'
        ? await createFictionalVault(page, { shell: true }) : await createPatientLoadMenuFixture(page);
      const owner = await shellFrame(page, 'Start');
      if (state === 'dirty') {
        await owner.locator('#height').fill('159');
        await owner.locator('#height').blur();
        await owner.waitForFunction(() => window.VildaSaveStatusIndicator.getState() === 'dirty');
      }
      const ids = Object.values(fixture.ids);
      const records = await owner.evaluate(values => Promise.all(values.map(id => window.VildaVault.getPatient(id))), ids);
      const before = await captureRefreshPatient(owner);
      if (state !== 'empty') {
        expect(before.encounter).toMatchObject({ mode: 'edit', busy: false, visitId: expect.any(String),
          sourceSnapshotId: expect.any(String), sourceMeasurementDate: '2026-06-17' });
        expect(before.user).toMatchObject({ age: 13, ageMonths: 0, measuredAtISO: '2026-06-17' });
      }
      expect(before.decision).toMatchObject({ ready: true, state: state === 'empty' ? 'hidden' : state });
      await page.evaluate(() => sessionStorage.setItem('e2e-patient-refresh-probe', '1'));
      await use({ fixture, before, ids, records, networkProblems, pageErrors });
    }, { timeout: 60_000 }],
  });
}

for (const width of [1440, 390]) {
  for (const state of ['saved', 'dirty', 'empty']) {
    const refresh = preparedRefreshCase(width, state);
    refresh(`${width}px: F5 restores ${state} without a false no-data status`, async ({ page, context, baseline }, testInfo) => {
      const { fixture, before, ids, records, networkProblems, pageErrors } = baseline;
      const cdp = await context.newCDPSession(page);
      let samples, after, primaryError;
      try {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await page.reload({ waitUntil: 'load' });
        const owner = await shellFrame(page, 'Start');
        // Both new documents confirm the account plan on their own. Since #1362
        // (P-PRO-HISTORY) the PRO card restores its draft only after that, so
        // reuse this account's saved test plan before observing the restore.
        await useSavedFixturePlan(page, owner);
        if (state === 'empty') {
          const result = await owner.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
          expect(result.ready).toBe(true);
          await owner.waitForFunction(() => window.VildaSaveStatusIndicator.isReadyForSharedReference());
        } else {
          // Let the application itself retire Loading. Poll only the actual
          // rendered state; a getter must not finish restoration for the test.
          await page.waitForFunction(({ width, state }) => {
            const status = document.querySelector(width < 992 ? '#vildaHeaderSaveStatus'
              : 'aside.sidebar-v2 .sidebar-inner [data-menu-save-status]');
            return status && !status.hidden && status.getAttribute('data-save-state') === state;
          }, { width, state }, { polling: 100 });
          // The menu can finish before the encrypted historical visit is
          // reopened. Keep sampling every paint until the encounter has
          // settled. Compare identity, measurements and age separately below.
          await owner.waitForFunction(() => {
            const visit = window.VildaVisitContext.homeEncounterState();
            return visit?.busy === false && !window.VildaDobAge.restorePending();
          }, null, { polling: 100 });
        }
        await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
        samples = await page.evaluate(() => window.__patientRefreshProbe.stop());
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        after = await captureRefreshPatient(owner);
        expect(await owner.evaluate(() => document.documentElement.classList.contains('vhome-resuming'))).toBe(false);
        expect(after.patientId).toBe(before.patientId);
        expect(after.reference).toBe(before.reference);
        expect(after.encounter).toEqual(before.encounter);
        expect(after.user).toEqual(before.user);
        expect(after.fields).toEqual(before.fields);
        expect(after.readiness.ready).toBe(true);
        expect(after.decision).toMatchObject({ ready: true, state: state === 'empty' ? 'hidden' : state });
        expect(after.explicitLoad).toBeNull();
        expect(await owner.evaluate(values => Promise.all(values.map(id => window.VildaVault.getPatient(id))), ids))
          .toEqual(records);
        expect(pageErrors).toEqual([]);
        const frames = [...samples.frames, samples.final];
        expect(frames.length).toBeGreaterThan(0);
        let loading = 0, reachedFinal = false;
        const mismatches = [];
        for (const [index, frame] of frames.entries()) {
          const check = (field, actual, expected) => {
            if (actual !== expected) mismatches.push({ frame: index, field, actual, expected });
          };
          if (state !== 'empty' && frame.owner?.visibleMonths != null) {
            check('age at measurement', frame.owner.visibleMonths, before.fields.ageMonths);
          }
          const overflow = frame.scrollWidth - frame.viewportWidth;
          if (!(overflow <= 1)) mismatches.push({ frame: index, field: 'overflow', actual: overflow, maximum: 1 });
          const status = frame.controls[width < 992 ? 'header:status' : 'desktop:status'];
          if (!status) continue; // The control has not been created yet.
          if (state === 'empty') {
            check('status.state', status.state, 'hidden');
            if (width < 992) check('status.visible', status.visible, false);
          } else {
            check('status.visible', status.visible, true);
            if (status.state === state) {
              check('owner.patientId', frame.owner.patientId, fixture.ids.a);
              check('owner.cached', frame.owner.cached, state);
              check('owner.ready', frame.owner.ready, true);
              reachedFinal = true;
            } else {
              check('terminal state already reached', reachedFinal, false);
              check('status.state', status.state, 'loading');
              check('status.text', status.text, 'Wczytywanie…');
              if (status.header) check('status.ariaLabel', status.ariaLabel, 'Wczytywanie…');
              check('status.busy', status.busy, 'true');
              check('status.ariaDisabled', status.ariaDisabled, 'true');
              loading += 1;
            }
          }
        }
        expect(mismatches, 'Every captured paint must match the active patient and the save status').toEqual([]);
        if (state === 'empty') {
          expect(after.patientId).toBeNull();
          expect(after.fields.age).toBe('');
          expect(after.fields.ageMonths).toBe('');
          expect(after.sexDisabled).toBe(false);
          expect(samples.terminalTransitions).toEqual([]);
        } else {
          expect(loading).toBeGreaterThan(0);
          expect(reachedFinal).toBe(true);
          expect(samples.terminalTransitions).toHaveLength(1);
          expect(samples.terminalTransitions[0]).toMatchObject({ state, patientId: fixture.ids.a,
            decision: { ready: true, state } });
        }
        if (state === 'dirty') {
          // The paint trace is complete. Exercise the PRO patient-card guard.
          const menu = await visibleChromeMenu(page);
          const clear = menu.getByRole('button', { name: 'Wyczyść', exact: true });
          await expect(clear).toHaveAttribute('data-clear-mode', 'patient');
          await clear.click();
          const warning = owner.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
          await expect(warning).toBeVisible();
          await warning.getByRole('button', {name:'Wróć do wizyty',exact:true}).click();
          expect((await captureRefreshPatient(owner)).fields).toEqual(after.fields);
        }
      } catch (error) {
        primaryError = error;
      } finally {
        try {
          if (!samples && !page.isClosed()) samples = await page.evaluate(() => window.__patientRefreshProbe?.stop());
          await testInfo.attach('patient-refresh-paint', { contentType: 'application/json',
            body: JSON.stringify({ width, state, before, after, samples, networkProblems, pageErrors }) });
        } catch (error) { primaryError ||= error; }
        try {
          if (!page.isClosed()) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach(); }
        } catch (error) { primaryError ||= error; }
      }
      if (primaryError) throw primaryError;
    });
  }
}
