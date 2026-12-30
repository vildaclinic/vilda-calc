import { expect, test } from '@playwright/test';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  installPatientLoadMenuProbe, capturePatientLoadState, waitForPatientLoadReady,
  createPatientLoadMenuFixture,
} from '../support/patient-load-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference',
  // DOM serialization before each traced action materially perturbs CPU4.
  // Keep actions/screenshots/sources and the full per-paint JSON oracle. This
  // option also disables trace HAR; failed requests are attached separately.
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: true, sources: true } });

const networkProblems = new WeakMap();
test.beforeEach(({ page }) => {
  const problems = [];
  networkProblems.set(page, problems);
  page.on('requestfailed', request => problems.push({ url: request.url(),
    method: request.method(), failure: request.failure()?.errorText }));
  page.on('response', response => {
    if (response.status() >= 400) problems.push({ url: response.url(), status: response.status() });
  });
});
test.afterEach(async ({ page }, testInfo) => {
  await testInfo.attach('network-problems', { contentType: 'application/json',
    body: JSON.stringify(networkProblems.get(page) || []) });
});

function expectLoading(control, { visible = true } = {}) {
  expect(control).not.toBeNull();
  if (visible) expect(control.visible).toBe(true);
  expect(control.state).toBe('loading');
  expect(control.text).toBe('Wczytywanie…');
  if (control.header) expect(control.ariaLabel).toBe('Wczytywanie…');
  expect(control.busy).toBe('true');
  expect(control.ariaDisabled).toBe('true');
}

function expectGabinetLoading(paint, key) {
  const hiddenByDirectory = key === 'desktop:status' && paint.overlayHidesSidebar;
  const control = paint.controls[key];
  expectLoading(control, { visible: !hiddenByDirectory });
  if (hiddenByDirectory) expect(control.visible).toBe(false);
}

function expectNeutralPending(control) {
  expect(control.loadPending).toBe('true');
  expect(control.opacity).toBe('1');
  expect(control.color).toBe('rgb(113, 136, 139)');
  expect(control.background).toBe('rgb(230, 238, 238)');
  expect(control.image).toBe('none');
  // Presentation must not replace the native disabled/guard contract.
}

async function waitForSavedPaint(page, width) {
  const selector = width < 992 ? '#vildaHeaderSaveStatus'
    : 'aside.sidebar-v2 .sidebar-inner [data-menu-save-status]';
  // Observe the real UI first: the test must not retire Loading by polling a
  // native presentation getter before the application has painted Saved.
  await page.waitForFunction(target => {
    const status = document.querySelector(target);
    return status && !status.hidden && status.getClientRects().length > 0
      && status.getAttribute('data-save-state') === 'saved';
  }, selector, { polling: 100 });
}

for (const [width, choice] of [[1440, 'new'], [390, 'restore']]) {
  test(`${width}px: Gabinet zachowuje wiarygodny stan zapisu przy wyborze pacjenta i wizyty (${choice})`, async ({ page, context }, testInfo) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 1000 });
    await installPatientLoadMenuProbe(page);
    const { frame, ids, recordIds, records } = await createPatientLoadMenuFixture(page, {
      entry: width < 992 ? 'docpro' : 'start',
    });
    const cdp = await context.newCDPSession(page);
    const statusKey = width < 992 ? 'header:status' : 'desktop:status';
    const prefix = width < 992 ? 'drawer:' : 'desktop:';
    let samples;
    try {
      await openPatientOverview(frame, ids.b, { beforeSelect: async () => {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await page.evaluate(() => window.__patientLoadMenuProbe.start());
      } });
      await expect(page).toHaveURL(/#\/start$/u);
      await waitForSavedPaint(page, width);
      await waitForPatientLoadReady(frame, ids.b);
      samples = await page.evaluate(() => window.__patientLoadMenuProbe.stop());
      const loading = samples.frames.filter(paint => paint.controls[statusKey]?.state === 'loading');
      expect(loading.length, 'wczytanie z sejfu ma widoczny etap oczekiwania').toBeGreaterThan(0);
      for (const paint of loading) {
        expectGabinetLoading(paint, statusKey);
        for (const key of ['save', 'documents', 'clear']) {
          if (paint.controls[prefix + key].visible) expectNeutralPending(paint.controls[prefix + key]);
        }
      }
      const begin = loading[0].at;
      const transitions = samples.savedTransitions.filter(change => change.at >= begin);
      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({ patientId: ids.b, decision: { state: 'saved', ready: true }, presentation: null });
      for (const paint of [...samples.frames, samples.final].filter(paint => paint.at >= begin)) {
        expect(paint.scrollWidth - paint.viewportWidth).toBeLessThanOrEqual(1);
        if (paint.at < transitions[0].at) expectGabinetLoading(paint, statusKey);
        else {
          expect(paint.controls[statusKey].state).toBe('saved');
          expect(paint.owner).toMatchObject({ patientId: ids.b, indicatorReady: true, cachedState: 'saved' });
        }
      }
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await cdp.detach();
      samples ??= await page.evaluate(() => window.__patientLoadMenuProbe.stop());
      await testInfo.attach('gabinet-patient-load-paint', { contentType: 'application/json', body: JSON.stringify(samples) });
    }
    await openVisitAnalysis(frame, choice);
    await waitForPatientLoadReady(frame, ids.b);
    await expect.poll(() => capturePatientLoadState(frame), {message:'stan po odtworzeniu wybranej wizyty'})
      .toMatchObject({ patientId: ids.b, decision: { ready: true, state: 'saved' },
        presentation: null, fields: { lastName: 'Fikcyjny', firstName: 'Beata', sex: 'F',
          height: choice === 'restore' ? '150' : '', weight: choice === 'restore' ? '41' : '' },
        reference: expect.any(String) });
    expect((await capturePatientLoadState(frame)).reference).toBeTruthy();
    expect(await frame.evaluate(values => Promise.all(values.map(id => window.VildaVault.getPatient(id))), recordIds)).toEqual(records);
  });
}

test('Gabinet: anulowanie wyboru innej osoby zachowuje niezapisany pomiar i tożsamość pacjenta', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame, ids, recordIds, records } = await createPatientLoadMenuFixture(page);
  let menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  const directory = frame.locator('.vilda-patient-database');
  await expect(directory).toBeVisible();
  await directory.getByRole('button', {name:'Wróć do Karty pacjenta', exact:true}).click();
  await expect(directory).toBeHidden();
  expect((await capturePatientLoadState(frame)).patientId).toBe(ids.a);
  await openPatientOverview(frame, ids.b);
  await openVisitAnalysis(frame, 'new');
  await waitForPatientLoadReady(frame, ids.b);
  const before = await capturePatientLoadState(frame);
  await frame.locator('#height').fill('151');
  await frame.locator('#weight').fill('42');
  await frame.locator('#weight').blur();
  menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await directory.locator(`.pt-row[data-patient-id="${ids.a}"] .pt-row-open`).click();
  // P-WIZYTA-ZMIANA-PACJENTA: the open visit asks to be ended first, in one dialog.
  const warning = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
  await warning.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(warning).toBeHidden();
  expect(await capturePatientLoadState(frame)).toMatchObject({ patientId: ids.b,
    fields: { height: '151', weight: '42' }, decision: { ready: true, state: 'dirty' },
    reference: before.reference, presentation: null });
  expect(await frame.evaluate(values => Promise.all(values.map(id => window.VildaVault.getPatient(id))), recordIds)).toEqual(records);
});
