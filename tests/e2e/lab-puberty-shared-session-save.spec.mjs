import { ustawOcenePokwitania } from '../support/gabinet-ocena-pokwitania.mjs';
import { openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(600_000);

const badge = page => page.locator('aside.sidebar-v2 [data-menu-save-status]');
const save = page => page.locator('aside.sidebar-v2 #saveDataBtnSidebar');
const stage = (frame, editor, axis, value) => frame.locator(`${editor} .vpa-segments [data-puberty-axis="${axis}"][data-puberty-stage="${value}"]`);

async function openLab(page, { saving = false } = {}) {
  await page.locator('aside.sidebar-v2 a[href="przelicznik-jednostek.html"]').click();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.VildaLabPubertyRuntime && window.VildaAuthUI?.isBootReady());
  // Nowy dokument Lab odtwarza wizytę konta PRO dopiero po potwierdzeniu planu
  // w tym dokumencie (P-PRO-HISTORY, #1362). Bez tego wspólna ocena nie trafia do sesji.
  await useSavedFixturePlan(lab);
  if (saving) await expect(save(page)).toBeDisabled();
  else await expect(save(page)).toBeEnabled();
  await lab.locator('#labSubstance').fill('LH');
  await lab.locator('#labSubstanceDropdown [data-id="lh"]').click();
  await lab.locator('#labValue').fill('2');
  await lab.locator('#labPubertyRefineStage').click();
  await expect(lab.locator('#labPubertyStageHint')).toContainText('Wspólna ocena tej wizyty');
  return lab;
}

async function savedRecord(frame, patientId) {
  return frame.evaluate(async id => {
    const record = await window.VildaVault.getPatient(id);
    const row = record.snapshots[0];
    return { count: record.snapshots.length, user: row.payload.user,
      visitId: row.payload.visit?.visitId, snapshotId: row.snapshotId, rev: row.rev ?? 0 };
  }, patientId);
}

// Saving the assessment does not pin the raw LH value. Prove that the
// unpinned result still prevents finishing and that clearing it is explicit.
async function clearUnpinnedLH({ page, frame, patientId, visitId, revision }) {
  expect(await page.evaluate(() => window.VildaShell.getLabClearState())).toBe('pending');
  const written = await savedRecord(frame, patientId);
  const lhNotes = () => frame.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id))
    .filter(note => note.labResult?.testKey === 'lh'), patientId);
  expect(await lhNotes()).toEqual([]);
  expect(written).toMatchObject({ visitId, rev: revision, user: { pubertyAssessment: { observations: { P: { stage: 2 } } } } });
  await frame.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect(frame.getByText('W Jednostkach lab. są niezapisane wyniki.', { exact: false }).first()).toBeVisible();
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId))
    .toMatchObject({ mode: 'edit', visitId, revision });
  await page.locator('aside.sidebar-v2 a[href="przelicznik-jednostek.html"]').click();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await expect(lab.locator('#labValue')).toHaveValue('2');
  await lab.locator('#labClearBtn').click();
  await expect(lab.locator('#labValue')).toHaveValue('');
  await expect.poll(() => page.evaluate(() => window.VildaShell.getLabClearState())).toBe('ready');
  await page.locator('aside.sidebar-v2').getByRole('button', { name: /^Wróć do wizyty/ }).click();
  expect(await savedRecord(frame, patientId)).toEqual(written);
  expect(await lhNotes()).toEqual([]);
}

for (const scenario of [{ pin: false, reload: false }, { pin: true, reload: true }, { firstTyped: true }]) {
  test(`shared Lab P2 remains an unsaved working edit until Start saves it (${JSON.stringify(scenario)})`, async ({ page, context, baseURL }) => {
    await context.route(url => url.origin !== new URL(baseURL).origin && !/^(data|blob):$/.test(url.protocol), route => route.abort());
    const { frame: originalMain, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    await loadPatient(originalMain, ids.a, 'restore');
    await originalMain.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready && !window.__vildaPersistRestoring);
    if (!scenario.firstTyped) {
      await ustawOcenePokwitania(originalMain, { G: 3, P: 1 });
      const initial = await saveVisit(page, originalMain, ids.a);
      await openVisitAnalysis(originalMain, 'restore', initial.payload.visit.visitId);
    }
    await expect(badge(page)).toHaveAttribute('data-save-state', 'saved');
    const before = await savedRecord(originalMain, ids.a);
    const reference = await originalMain.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint());
    const lab = await openLab(page);
    await stage(lab, '#labPubertySharedEditor', 'P', 2).click();
    await expect.poll(() => lab.evaluate(() => window.VildaPersistence.readMainSession()?.user?.pubertyAssessment?.observations?.P?.stage)).toBe(2);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
    await expect(badge(page)).toContainText('Niezapisane zmiany');
    // Lab now owns a newer shared assessment. The previous Start visit cannot save over it.
    await expect(save(page)).toBeDisabled();
    expect(await originalMain.evaluate(() => window.VildaPanelPacjent.canWriteSession())).toBe(false);
    expect(await originalMain.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint())).toBe(reference);
    expect(await savedRecord(originalMain, ids.a)).toEqual(before);
    if (scenario.pin) {
      await lab.locator('#labPinResultBtn').click();
      await lab.locator('#labPinComment').fill('Fikcyjny test zachowania wspólnej oceny P2');
      await lab.locator('#labPinSave').click();
      await expect(lab.locator('#labPinOverlay')).toHaveCount(0);
      await expect(lab.locator('#labPinResultBtn')).toHaveText('✓ Przypięto');
      expect(await lab.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(note => note.labResult?.testKey === 'lh').length, ids.a)).toBe(1);
      await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
      expect(await savedRecord(originalMain, ids.a)).toEqual(before);
    }
    if (scenario.reload) {
      await page.reload({ waitUntil: 'load' });
      // Po F5 Lab jest nowym dokumentem: stan wizyty pokazuje dopiero po
      // potwierdzeniu planu również w nim (P-PRO-HISTORY, #1362).
      const reloadedLab = await shellFrame(page, 'Jednostki laboratoryjne');
      await useSavedFixturePlan(page, reloadedLab, await shellFrame(page));
      await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
    }
    await page.locator('aside.sidebar-v2').getByRole('button', { name: /^Wróć do wizyty/ }).click();
    const main = await shellFrame(page);
    if (scenario.reload) await readyForPatient(main);
    const restored = await main.evaluate(id => ({ pro: window.VildaProAccess.hasAccess(),
      available: window.VildaHomeGabinet.isAvailable(), encounter: window.VildaHomeEncounter.state(id) }), ids.a);
    expect(restored).toMatchObject({ pro: true, available: true, encounter: { mode: 'edit', snapshotId: before.snapshotId, revision: before.rev } });
    if (scenario.reload) await showResumedVisitAnalysis(main);
    await expect(main.locator('#height')).toBeVisible();
    await expect.poll(() => main.evaluate(() => window.VildaPubertyAssessmentState.read().assessment?.observations?.P?.stage)).toBe(2);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
    expect(await savedRecord(main, ids.a)).toEqual(before);
    const saved = await saveVisit(page, main, ids.a, { beforeFinish: scenario.pin ? null : clearUnpinnedLH });
    await expect(badge(page)).toHaveAttribute('data-save-state', 'saved');
    const after = await savedRecord(main, ids.a);
    expect(after.count).toBe(before.count);
    expect(after.snapshotId).toBe(before.snapshotId);
    expect(after.rev).toBe(before.rev + 1);
    expect(after.visitId).toBe(saved.payload.visit.visitId);
    expect(after.user.pubertyAssessment.observations.P.stage).toBe(2);
    expect(after.user.pubertyAssessment.observations.G?.stage ?? null).toBe(scenario.firstTyped ? null : 3);
  });
}

test('a shared Lab edit made while an earlier Start save receipt is pending keeps its own dirty state', async ({ page, context, baseURL }) => {
  await context.route(url => url.origin !== new URL(baseURL).origin && !/^(data|blob):$/.test(url.protocol), route => route.abort());
  const { frame: main, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await loadPatient(main, ids.a, 'restore');
  await ustawOcenePokwitania(main, { G: 3, P: 1 });
  const baseline = await saveVisit(page, main, ids.a);
  await expect(badge(page)).toHaveAttribute('data-save-state', 'saved');
  await openVisitAnalysis(main, 'restore', baseline.payload.visit.visitId);
  await main.locator('#weight').fill('47');
  await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
  await main.evaluate(() => {
    const vault = window.VildaVault, original = vault.updateSnapshotPayload;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    window.__pubertyPendingSave = { release, restore() { vault.updateSnapshotPayload = original; release(); } };
    vault.updateSnapshotPayload = async function (...args) {
      const receipt = await original.apply(this, args);
      window.__pubertyPendingSave.held = true;
      await gate;
      return receipt;
    };
  });
  try {
    await save(page).click();
    await main.waitForFunction(() => window.__pubertyPendingSave.held);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'saving');
    const lab = await openLab(page, { saving: true });
    await stage(lab, '#labPubertySharedEditor', 'P', 2).click();
    await expect.poll(() => lab.evaluate(() => window.VildaPersistence.readMainSession()?.user?.pubertyAssessment?.observations?.P?.stage)).toBe(2);
    await main.evaluate(() => window.__pubertyPendingSave.release());
    await expect.poll(() => main.evaluate(() => window.VildaDataImportExport.isSaveUserDataPending())).toBe(false);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
    expect((await savedRecord(main, ids.a)).user.pubertyAssessment.observations.P.stage).toBe(1);
    await page.locator('aside.sidebar-v2').getByRole('button', { name: /^Wróć do wizyty/ }).click();
    await expect(main.locator('#weight')).toHaveValue('47');
    await expect.poll(() => main.evaluate(() => window.VildaPubertyAssessmentState.read().assessment?.observations?.P?.stage)).toBe(2);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'dirty');
    await main.evaluate(() => window.__pubertyPendingSave.restore());
    const saved = await saveVisit(page, main, ids.a, { beforeFinish: clearUnpinnedLH });
    expect(saved.snapshotId).toBe(baseline.snapshotId);
    expect(saved.rev).toBe(baseline.rev + 2);
    expect(saved.payload.user.weight).toBe(47);
    await expect(badge(page)).toHaveAttribute('data-save-state', 'saved');
    expect((await savedRecord(main, ids.a)).user.pubertyAssessment.observations.P.stage).toBe(2);
  } finally {
    await main.evaluate(() => window.__pubertyPendingSave.restore());
  }
});
