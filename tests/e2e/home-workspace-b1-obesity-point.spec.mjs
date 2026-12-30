// One actual app shell → accepted homepage B1 → native obesity point → DocPro.
// Disposable fictional account; no guard/API/crypto/timer/lifetime replacement.
import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { prepareDocProUserFlow, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

const CARD = '#vhomePatientOverview';
const NATIVE = '.vhome-native-patient-card';
const DRUG = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const START = { id: 'fictional-home-b1-start', type: 'start', dateISO: '2026-04-14',
  ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: DRUG, dose: '0,25 mg / tydz.' };
const CONTROL = { id: 'fictional-home-b1-control', type: 'continue', dateISO: '2026-10-13',
  ageYears: 13, ageMonths: 6, weight: 75.2, height: 162.9, drug: DRUG, dose: '2,4 mg / tydz.' };

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
test.setTimeout(300_000);

async function settled(frame) {
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.__vildaSuspendIntakeUserReset
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending());
}
async function records(frame, ids) {
  return frame.evaluate(async map => {
    const all = {}, byId = rows => rows.slice().sort((a, b) => a.id.localeCompare(b.id));
    for (const [name, id] of Object.entries(map)) all[name] = {
      patient: await window.VildaVault.getPatient(id),
      notes: byId(await window.VildaVault.listPatientNotesForPatient(id)),
    };
    return JSON.parse(JSON.stringify(all));
  }, ids);
}

async function assertProfessionalAvailable(frame) {
  // The native success path hides the old informational #professionalModule.
  // Verify the actual clinical controls and the native account/confirmation
  // receipts instead; all queries here observe the ordinary prepared flow.
  await expect(frame.locator('#professionalOverlay')).toBeHidden();
  await expect(frame.locator('#abxButtonWrapper')).toBeVisible();
  await expect(frame.locator('#toggleObesityTherapy')).toBeVisible();
  await expect(frame.locator('#toggleObesityTherapy')).toBeEnabled();
  expect(await frame.evaluate(() => ({
    access: window.VildaProAccess.hasAccess(),
    initialized: window.VildaInit.isInitialized('app:professional-module'),
    persistenceReady: window.VildaDocproStatePersistence.isReady() && !window.VildaDocproStatePersistence.isRestoring(),
    doctor: document.getElementById('isDoctor').checked,
    verifiedUi: JSON.parse(sessionStorage.getItem('vildaChromeUiSnapV1') || '{}').docproPro === true,
    pwz: localStorage.getItem('pwzNumber'),
    confirmed: Number(localStorage.getItem('professionalConfirmedDate')) > 0,
  }))).toEqual({ access: true, initialized: true, persistenceReady: true, doctor: true,
    verifiedUi: true, pwz: '6000001', confirmed: true });
}

test('home B1 shell: selected patient Leczenie opens its existing obesity Włączenie in native DocPro without saving records', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  // This existing fixture creates a disposable native account and its legitimate
  // test PRO entitlement, then waits for account readiness before its one reload.
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pwzNumber: '6000001' });
  // Prepare the ordinary professional receiver before testing the handoff;
  // this case isolates B1 navigation rather than racing its ten-second boot.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const preparedDocpro = await shellFrame(page, 'DocPro');
  await readyForPatient(preparedDocpro);
  // Native speculative preload has a three-pane limit. Observe completion of
  // its actual panes; no clocks, lifecycle flags or readiness guards are forced.
  await page.waitForFunction(() => {
    const panes = [...document.querySelectorAll('iframe.app-pane')];
    return panes.length >= 3 && panes.every(pane => pane.contentDocument?.readyState === 'complete');
  });
  for (const pane of await page.locator('iframe.app-pane').elementHandles()) {
    const frame = await pane.contentFrame();
    if (frame && await frame.evaluate(() => Boolean(window.VildaDataImportExport))) {
      // Wstępnie załadowane panele nie dostają fikcyjnego planu z init-skryptu; bez niego ich
      // odtworzenie sesji czeka na plan (growth-plan-pending, #1362). Ten sam zapisany plan co Start.
      await frame.waitForFunction(() => Boolean(window.VildaProAccess));
      await useSavedFixturePlan(frame);
      await readyClearPage(frame);
    }
    await pane.dispose();
  }
  const nativePwz = preparedDocpro.locator('#pwzNumber');
  if (await nativePwz.isVisible()) await nativePwz.fill('6000001');
  await prepareDocProUserFlow(preparedDocpro);
  await assertProfessionalAvailable(preparedDocpro);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  const start = await shellFrame(page, 'Start');
  await readyForPatient(start);
  const payload = fictionalPatient({ firstName: 'B1-Skok-Fikcyjna', sex: 'F', age: 13, height: 163.6, weight: 72.4 });
  Object.assign(payload.user, { ageMonths: 7, dobISO: '2013-04-11', measuredAtISO: '2026-11-18' });
  payload.obesityTherapyPoints = [START, CONTROL];
  payload.doctor = { isDoctor: true, pwzNumber: '6000001' };
  const id = await start.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, payload);
  await start.evaluate(patientId => window.VildaVault.savePatientNote({ patientId,
    title: 'Fikcyjna niezależna notatka B1', body: 'Ta notatka nie należy do skoku ani punktu leczenia.', category: 'observation' }), id);
  await openPatientOverview(start, id);
  await settled(start);
  await start.waitForFunction(() => Boolean(window.VildaHomePatient));
  await expect(page).toHaveURL(/\/app\.html#\/start$/u);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(start.locator(CARD)).toBeVisible();
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(id);
  const ids = { ...fixture.ids, selected: id }, before = await records(start, ids);

  const native = start.locator(NATIVE);
  await expect(native).toBeVisible();
  await expect(native).toHaveAttribute('data-home-patient-id', id);
  const originalRoot = await native.elementHandle();
  await native.locator('.vhome-b1-nav [data-tab="treatment"]').click();
  const treatment = native.locator('.vilda-patient-tab-content[data-tab="treatment"]');
  await expect(treatment).toBeVisible();
  const entries = treatment.locator('.vilda-ko-karta').getByRole('tab', { name: /^Wpisy(?: \(\d+\))?$/u });
  await entries.click();
  await expect(entries).toHaveAttribute('aria-selected', 'true');
  const entry = treatment.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="2026-04-14"]');
  await expect(await rozwin(entry)).toContainText('Od Włączenia zależą cykl, ocena wg ChPL i listy pacjentów.');
  await expect(start.locator('#vhomeGabinetHeader').getByRole('tab', {name: 'Przegląd', exact: true}))
    .toHaveAttribute('aria-selected', 'true');
  expect(await start.evaluate(patientId => window.VildaHomeEncounter.state(patientId).mode, id)).toBe('browse');
  const editPoint = entry.getByRole('button', { name: 'Edytuj w DocPro →', exact: true });
  const retainedButton = await editPoint.elementHandle();
  await editPoint.click();

  await expect(page).toHaveURL(/\/app\.html#\/docpro$/u);
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const docpro = await shellFrame(page, 'DocPro');
  // No entitlement, professional-mode or authority changes after the tested
  // click. Native restore/readiness is observed in the actual destination.
  await readyClearPage(docpro);
  await assertProfessionalAvailable(docpro);
  await expect.poll(() => docpro.evaluate(() => window._vildaCurrentPatientId)).toBe(id);
  await expect(docpro.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 20_000 });
  await expect(docpro.locator('#obesityMonitorSection')).toBeVisible();
  await expect(docpro.locator('#obesityAge')).toHaveValue('13');
  await expect(docpro.locator('#obesityAgeMonths')).toHaveValue('0');
  await expect(docpro.locator('#obesityWeight')).toHaveValue('80');
  await expect(docpro.locator('#obesityHeight')).toHaveValue('160');
  await expect(docpro.locator('#obesityDate')).toHaveValue('2026-04-14');
  await expect(docpro.locator('#obesityMonDrug')).toHaveValue('wegovy');
  await expect(docpro.locator('#obesityMonDrug option:checked')).toHaveText(DRUG);
  await expect(docpro.locator('#obesityDose')).toHaveValue('0,25 mg / tydz.');
  await expect(docpro.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  // visibilityChanged() preserves a same-owner draft while the pane is
  // hidden. A retained action must already be inert at this point.
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  const handoff = () => start.evaluate(() => ({
    route: window.parent.VildaShell.getCurrentRoute(), patientId: sessionStorage.getItem('vildaCurrentPatientId'),
    encrypted: sessionStorage.getItem('vilda:gh-jump'),
    reservation: sessionStorage.getItem(window.VildaUiIntents.reservationKey('gh-jump')),
  }));
  const hiddenState = await handoff();
  expect(hiddenState).toMatchObject({ route: 'docpro', patientId: id, encrypted: null });
  await retainedButton.evaluate(node => node.click());
  await settled(docpro);
  expect(await handoff()).toEqual(hiddenState);
  expect(await page.evaluate(() => history.state?.shellAuthOwner || null)).toBeNull();
  await settled(docpro);
  await docpro.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));
  expect(await docpro.evaluate(() => sessionStorage.getItem('vilda:gh-jump'))).toBeNull();
  expect(await records(docpro, ids)).toEqual(before);

  // A retained callback from the retired card cannot open its point for the next patient.
  await page.evaluate(() => window.VildaShell.navigate('start'));
  const anotherPatient = await shellFrame(page, 'Start');
  await openPatientOverview(anotherPatient, fixture.ids.b);
  expect(await retainedButton.evaluate(node => node.isConnected)).toBe(false);
  await expect.poll(() => originalRoot.evaluate(node => node.isConnected)).toBe(false);
  await originalRoot.dispose();
  const startingState = await handoff();
  expect(startingState).toMatchObject({ route: 'start', patientId: fixture.ids.b, encrypted: null });
  await retainedButton.evaluate(node => node.click());
  await retainedButton.dispose();
  expect(await handoff()).toEqual(startingState);
  expect(await records(anotherPatient, ids)).toEqual(before);
  expect(errors).toEqual([]);
});
