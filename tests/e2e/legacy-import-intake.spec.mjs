import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { test, expect } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block' });

async function importOlderVisit(page, frame) {
  const payload = fictionalPatient({ firstName: 'Celina', sex: 'F', age: 12, height: 150, weight: 41 });
  payload.name = 'Import Celina';
  payload.user.lastName = 'Import';
  payload.timestampISO = '2026-06-17T12:00:00.000Z';
  expect(payload).not.toHaveProperty('intake');
  expect(payload).not.toHaveProperty('growthBasic');
  expect(payload.advanced.data.measurements).toContainEqual({ ageMonths: 144, height: 153, weight: 40 });
  await frame.evaluate(() => window.VildaAuthUI.showImportPatientsFlow());
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.getByRole('button', { name: 'Wybierz pliki (.wiw lub .json)', exact: true }).click(),
  ]);
  await chooser.setFiles({ name: 'fikcyjna-wizyta.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)) });
  await frame.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(frame.locator('.vilda-auth-info').filter({ hasText: 'Import zakończony' })).toContainText('Nowych zapisów: 1');
}

async function readRecords(frame, ids) {
  return frame.evaluate(ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), ids);
}

// P14 compares a new visit with the vault only when its source has genuinely
// changed. Another authenticated tab records a measurement on the same chart.
async function addConcurrentObservation(page, patientId) {
  const peer = await page.context().newPage();
  try {
    await peer.goto('/index.html');
    await unlockFictionalAccount(peer, FICTIONAL_VAULT_PASSWORD);
    return await peer.evaluate(async id => {
      const head = (await window.VildaVault.getPatient(id)).snapshots[0];
      const payload = structuredClone(head.payload);
      payload.advanced.data.measurements.push({ ageMonths: 141, height: 148, weight: 38 });
      payload.advanced.data.measurements.sort((a, b) => a.ageMonths - b.ageMonths);
      return (await window.VildaVault.savePatient(payload, { patientId: id, dedup: false })).snapshotId;
    }, patientId);
  } finally {
    await peer.close();
  }
}

for (const width of [390, 1440]) {
  test(`Starszy JSON przy ${width} px zachowuje pomiar historii po F5, korekcie i zapisie nowej wizyty`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 1000 });
    const { frame: entry, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const initialIds = await entry.evaluate(async () => (await window.VildaVault.listPatients()).map(person => person.patientId));
    await importOlderVisit(page, entry);
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload());
    let frame = await shellFrame(page, 'Start');
    await readyForPatient(frame, { pro: true });
    const importedIds = await frame.evaluate(async existing => (await window.VildaVault.listPatients())
      .map(person => person.patientId).filter(id => !existing.includes(id)), initialIds);
    expect(importedIds).toHaveLength(1);
    const [id] = importedIds;
    await openPatientOverview(frame, id);
    const before = await readRecords(frame, [ids.a, id]);
    await openVisitAnalysis(frame, 'new');
    const visitId = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, id);
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload());
    frame = await shellFrame(page, 'Start');
    await readyForPatient(frame, { pro: true });
    await frame.waitForFunction(({ id, visitId }) => {
      const state = window.VildaHomeEncounter.state(id);
      return state.mode === 'new' && state.visitId === visitId && !state.busy;
    }, { id, visitId });
    const status = page.locator(width < 992 ? '#vildaHeaderSaveStatus' : 'aside.sidebar-v2 .sidebar-inner [data-menu-save-status]');
    await expect(status).toHaveAttribute('data-save-state', 'draft');
    expect(await readRecords(frame, [ids.a, id])).toEqual(before);
    const header = frame.locator('#vhomeGabinetHeader');
    await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
    await frame.locator('#height').fill('157');
    await frame.locator('#weight').fill('46');
    await frame.locator('#weight').blur();
    const tools = frame.locator('#vhomeOtherToolsToggle');
    if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
    await frame.locator('[data-home-tool="intake"]').click();
    const dialog = frame.locator('#vhomeToolDialog');
    const draft = dialog.frameLocator('iframe[data-home-tool-draft]');
    const height = draft.locator('.vhome-tool-intake-row input.intake-ht');
    await expect(height.first()).toBeVisible();
    const index = await height.evaluateAll(fields => fields.findIndex(field => field.value === '153'));
    expect(index).toBeGreaterThanOrEqual(0);
    const row = draft.locator('.vhome-tool-intake-row').nth(index);
    await expect(row.locator('.intake-wt')).toHaveValue('40');
    await height.nth(index).fill('153.5');
    await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    expect(await readRecords(frame, [ids.a, id])).toEqual(before);
    const concurrentId = await addConcurrentObservation(page, id);
    const [priorToSave] = await readRecords(frame, [id]);
    expect(priorToSave.snapshots[0].snapshotId).toBe(concurrentId);
    expect(priorToSave.snapshots).toEqual(expect.arrayContaining(before[1].snapshots));
    await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    // The stored chart has changed. Its historical measurement at age 12
    // differs from the one projected into the clinician's new form.
    const conflict = frame.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
    await expect(conflict).toContainText('wzrost 148 cm, masa 38 kg');
    await expect(conflict).toContainText('wzrost 153 cm, masa 40 kg');
    await expect(conflict).toContainText('wzrost 150 cm, masa 41 kg');
    await conflict.getByRole('button', { name: 'Zapisz to, co w formularzu', exact: true }).click();
    await expect.poll(async () => (await readRecords(frame, [id]))[0].snapshots.length).toBe(priorToSave.snapshots.length + 1);
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload());
    frame = await shellFrame(page, 'Start');
    await readyForPatient(frame, { pro: true });
    const [other, saved] = await readRecords(frame, [ids.a, id]);
    expect(other).toEqual(before[0]);
    expect(saved.snapshots).toEqual(expect.arrayContaining(priorToSave.snapshots));
    const added = saved.snapshots.find(snapshot => !priorToSave.snapshots.some(old => old.snapshotId === snapshot.snapshotId));
    expect(added.payload.visit.visitId).toBe(visitId);
    expect(added.payload.user).toMatchObject({ height: 157, weight: 46 });
    expect(added.payload.intake.history).toContainEqual(expect.objectContaining({ ageMonths: 144, height: 153.5, weight: 40 }));
  });
}
