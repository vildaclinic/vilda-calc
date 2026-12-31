import { observeOwnerTimers, waitForOwnerTimers } from '../support/home-session-writes.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault, fixturePreferences, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

async function open(page, { shell = false } = {}) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const fixture = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
  await observeOwnerTimers(fixture.frame);
  await loadPatient(fixture.frame, fixture.ids.a, 'restore');
  await fixture.frame.waitForFunction(() => !window.__vildaPersistRestoring && !window.__vildaLustroWpis
    && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDobAge.restorePending());
  return fixture;
}
async function snapshot(frame) {
  return frame.evaluate(() => {
    const payload = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    delete payload.timestampISO;
    const session = window.VildaPersistence.readMainSession();
    // Existing background autosave may refresh its envelope time independently
    // of this window. Every clinical date, value and observation still counts.
    if (session) delete session.timestampISO;
    return { payload, session, activity: window.VildaPubertyAssessmentState.getActivityRevision() };
  });
}
const draftField = (dialog, id) => dialog.locator(`[data-puberty-draft-field="${id}"]`);
const apply = dialog => dialog.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true });

test('homepage puberty: cancel is pure, both axes apply while the advanced volume and history survive F5', async ({ page }) => {
  const { frame, ids } = await open(page);
  await frame.evaluate(() => {
    window.__pubertyCanonical = document.getElementById('pubertyOnsetAge');
    const history = { pubertyOnsetAge: '11.2', pubertyGnrhaStatus: 'zakonczone', pubertyGnrhaStartAge: '8.5', pubertyGnrhaStopAge: '10.5', pubertyCdgp: 'tak', advTesticularVolume: 'gt6' };
    Object.entries(history).forEach(([id, value]) => { document.getElementById(id).value = value; });
    Object.keys(history).forEach(id => document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true })));
    window.vildaPersistFlushNow({ force: true });
    window.__draftEvents = 0;
    document.addEventListener('input', event => { if (event.target.closest('#vhomePubertyDialog')) window.__draftEvents++; }, true);
    document.addEventListener('change', event => { if (event.target.closest('#vhomePubertyDialog')) window.__draftEvents++; }, true);
  });
  // Let the native debounced calculation consume the seeded history before
  // comparing the complete clinical payload during an untouched draft.
  await frame.waitForFunction(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly()
    .advanced?.data?.calculationFingerprint?.includes('"gnrhaStatus":"zakonczone"'));
  await frame.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  await frame.waitForFunction(() => {
    const saved = window.VildaPersistence.readMainSession();
    return saved?.puberty?.gnrhaStatus === 'zakonczone'
      && saved.advanced?.data?.calculationFingerprint?.includes('"gnrhaStatus":"zakonczone"');
  });
  await waitForOwnerTimers(frame);
  const before = await snapshot(frame);
  const shortcut = frame.locator('#tannerToggleBtn');
  await expect(shortcut).toHaveClass(/vhome-input-shortcut/);
  await expect(shortcut).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(shortcut.locator('.vhome-shortcut-title')).toHaveText('Danepokwitaniowe');
  await expect(shortcut.locator('svg')).toBeVisible();
  expect((await shortcut.boundingBox()).height).toBe(104);
  await frame.locator('#tannerToggleBtn').click();
  const dialog = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-puberty-select-axis]').first()).toBeFocused();
  await expect(dialog.getByLabel('Data oceny — data bieżącej wizyty', { exact: true })).toHaveAttribute('readonly');
  await expect(dialog.getByRole('tablist')).toHaveCount(0);
  await expect(dialog.getByText('Pomiary i początek dojrzewania', { exact: true })).toHaveCount(0);
  await expect(dialog.locator('[data-puberty-draft-field]')).toHaveCount(0);
  await expect(dialog.getByLabel('Objętość jąder · opcjonalnie', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('puberty-desktop.png') });
  await dialog.getByRole('button', { name: 'Ściąga: G — narządy płciowe', exact: true }).click();
  await dialog.locator('[data-puberty-guide-choice][data-puberty-axis="G"][data-puberty-stage="4"]').click();
  await expect(dialog.locator('[data-puberty-select-axis="G"]')).toHaveValue('4');
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await dialog.locator('[data-puberty-select-axis="P"]').selectOption('2');
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  expect(await snapshot(frame)).toEqual(before);
  expect(await frame.evaluate(() => window.__draftEvents)).toBe(0);
  page.once('dialog', confirmation => confirmation.dismiss());
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeVisible();
  page.once('dialog', confirmation => confirmation.accept());
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(frame.locator('#tannerToggleBtn')).toBeFocused();
  await expect(shortcut.locator('.vhome-shortcut-status')).toBeVisible();
  expect(await snapshot(frame)).toEqual(before);
  await frame.evaluate(() => window.VildaPubertyAssessmentUI.open());
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await dialog.locator('[data-puberty-select-axis="P"]').selectOption('2');
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await expect(dialog.locator('[data-puberty-draft-field^=puberty]')).toHaveCount(0);
  await apply(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(shortcut.locator('.vhome-shortcut-status')).toHaveText('G3 · P2');
  // Native refreshes must preserve the tile instead of restoring the old + label.
  await frame.evaluate(() => window.updateTannerVisibility());
  await expect(shortcut).toHaveClass(/vhome-input-shortcut/);
  await expect(shortcut.locator('.vhome-shortcut-status')).toHaveText('G3 · P2');
  await expect.poll(() => frame.evaluate(() => window.VildaPubertyAssessmentState.readReadOnly().assessment?.observations.G?.stage)).toBe(3);
  expect(await frame.evaluate(() => window.VildaPubertyAssessmentState.readReadOnly().assessment.observations.P.stage)).toBe(2);
  expect(await frame.evaluate(() => document.getElementById('pubertyOnsetAge') === window.__pubertyCanonical
    && document.getElementById('pubertyOnsetAge').form === document.getElementById('calcForm'))).toBe(true);
  await expect(frame.locator('#pubertyOnsetAge')).toHaveValue('11.2');
  const saved = await frame.evaluate(() => { window.vildaPersistFlushNow({ force: true }); return window.VildaDataImportExport.captureCurrentUserDataReadOnly(); });
  expect(saved.puberty).toEqual(before.payload.puberty);
  expect(saved.advanced.testicularVolume).toBe('gt6');
  await page.reload({ waitUntil: 'load' });
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && !window.VildaDataImportExport?.isMainSessionRestorePending()
    && window.VildaPubertyAssessmentState?.readReadOnly().assessment?.observations.G?.stage === 3);
  await showRestoredAnalysis(frame);
  await frame.locator('#tannerToggleBtn').click();
  await expect(dialog).toBeVisible();
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('gt6');
  await expect(frame.locator('#pubertyOnsetAge')).toHaveValue('11.2');
  await expect(frame.locator('#pubertyGnrhaStopAge')).toHaveValue('10.5');
  await expect(dialog.locator('[data-puberty-draft-field^=puberty]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await loadPatient(frame, ids.b, 'restore');
  await frame.evaluate(() => { document.getElementById('pubertyMenarcheAge').value = '11.5'; });
  await frame.locator('#tannerToggleBtn').click();
  await expect(dialog.locator('[data-puberty-select-axis="Th"]')).toBeVisible();
  await expect(dialog.locator('[data-puberty-select-axis="G"]')).toHaveCount(0);
  await expect(draftField(dialog, 'advTesticularVolume')).toHaveCount(0);
  await dialog.locator('[data-puberty-select-axis="Th"]').selectOption('2');
  await expect(dialog.locator('[data-puberty-draft-field]')).toHaveCount(0);
  await apply(dialog).click();
  expect(await frame.evaluate(() => window.VildaPubertyAssessmentState.readReadOnly().assessment.observations.Th.stage)).toBe(2);
  await expect(frame.locator('#pubertyMenarcheAge')).toHaveValue('11.5');
});

test('homepage puberty: a synchronous owner change during Apply cannot write optional facts into the next patient', async ({ page }) => {
  const { frame, ids } = await open(page);
  await frame.locator('#tannerToggleBtn').click();
  const dialog = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await frame.evaluate(nextPatientId => {
    const unsubscribe = window.VildaPubertyAssessmentState.subscribe(reason => {
      if (reason !== 'edit') return;
      unsubscribe(); sessionStorage.setItem('vildaCurrentPatientId', nextPatientId);
    });
  }, ids.b);
  await apply(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(frame.locator('#advTesticularVolume')).toHaveValue('');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
});

test('B.1 pokazuje tę samą sprzeczność w szkicu i po zastosowaniu oraz usuwa ją po zgodnej ocenie', async ({ page }) => {
  test.setTimeout(300_000);
  await fixturePreferences(page);
  await page.goto('/index.html');
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('Fikcyjna#B1!29', {
    label: 'Fikcyjne B1', iterations: 10000, deferServerContact: true,
  }));
  await page.reload();
  await readyForPatient(page);
  const patientId = await page.evaluate(async () => {
    const saved = await window.VildaVault.savePatient({
      name: 'Modelowy Jan',
      user: { firstName: 'Jan', lastName: 'Modelowy', sex: 'M', age: 12, ageMonths: 0,
        dobISO: '2014-06-10', height: 148, weight: 40, measuredAtISO: '2026-06-17' },
      puberty: { onsetAgeYears: 10 },
    }, { dedup: false });
    return saved.patientId;
  });
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore');
  await expect(page.locator('#pubertyOnsetAge')).toHaveValue('10');
  const shortcut = page.locator('#tannerToggleBtn');
  await shortcut.click();
  const dialog = page.locator('#vhomePubertyDialog');
  const draftNotice = dialog.locator('#vhomePubertyDraftConflicts');
  const committedNotice = page.locator('#pubertyConflicts');
  const stage = dialog.locator('[data-puberty-select-axis="G"]');
  const notice = 'Do sprawdzenia: Wpisano start pokwitania w 10 r.ż., a etap to Tanner I — dziecko po starcie pokwitania nie jest przedpokwitaniowe.';
  await expect(draftNotice).toBeHidden();
  await stage.selectOption('1');
  await expect(draftNotice).toBeVisible();
  await expect(draftNotice).toHaveText(notice);
  await apply(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(committedNotice).toBeVisible();
  await expect(committedNotice).toHaveText(notice);
  await shortcut.click();
  await expect(draftNotice).toBeVisible();
  await stage.selectOption('3');
  await expect(draftNotice).toBeHidden();
  await apply(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(committedNotice).toBeHidden();
  await expect(committedNotice).toHaveText('');
});
