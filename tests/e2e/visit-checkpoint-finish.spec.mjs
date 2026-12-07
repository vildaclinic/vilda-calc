import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({serviceWorkers: 'block'});

test('kolejne zapisy i zakończenie dotyczą jednej wizyty, a późniejsza edycja pozostaje otwarta', async ({page}) => {
  test.setTimeout(180_000);
  const {frame, ids} = await prepareGabinet(page);
  const id = ids.a;
  await choosePatient(frame, 'Antoni');
  const rows = () => frame.evaluate(pid => VildaVault.getPatientVisits(pid), id);
  const state = () => frame.evaluate(pid => VildaHomeEncounter.state(pid), id);
  const waitForState = expected => frame.waitForFunction(({pid, expected}) => {
    const current = VildaHomeEncounter.state(pid);
    return Object.entries(expected).every(([key, value]) => current[key] === value);
  }, {pid: id, expected});
  const original = await rows();
  const header = frame.locator('#vhomeGabinetHeader');
  const analysis = header.getByRole('tab', {name: 'Analiza', exact: true});
  const checkpoint = page.locator('#saveDataBtnSidebar');
  const finish = header.getByRole('button', {name: 'Zakończ wizytę', exact: true});
  const weight = frame.locator('#weight');

  await header.getByRole('button', {name: 'Nowa wizyta', exact: true}).click();
  await waitForState({mode: 'new', busy: false});
  const {visitId, date} = await state();
  await analysis.click();
  await frame.locator('#height').fill('159');
  await weight.fill('51');
  await weight.blur();
  await expect(checkpoint).toHaveAccessibleName('Zapisz zmiany');
  await checkpoint.click();
  await waitForState({mode: 'new', visitId, revision: 0, busy: false});
  const {snapshotId} = await state();
  expect(snapshotId).toBeTruthy();
  const record = async () => (await rows()).find(row => row.visitId === visitId);
  const first = await record();
  expect(first).toMatchObject({patientId: id, snapshotId, clinicalDateISO: date, rev: 0, payload: {user: {weight: 51}}});
  await expect(analysis).toHaveAttribute('aria-selected', 'true');
  await expect(weight).toBeEditable();
  await checkpoint.click();
  await waitForState({mode: 'new', busy: false, revision: 0});
  expect(await record()).toEqual(first);

  // Hold the same Web Lock as another tab saving this patient. Only the
  // submitted weight may reach this revision while the doctor edits again.
  await frame.evaluate(pid => new Promise(acquired => {
    navigator.locks.request('vilda-save-pat:' + pid, () => new Promise(release => {
      window.releaseCheckpointLock = release;
      acquired();
    }));
  }), id);
  try {
    await weight.fill('52');
    await finish.click();
    await expect.poll(() => frame.evaluate(async pid => {
      const { pending } = await navigator.locks.query();
      return pending.some(lock => lock.name === 'vilda-save-pat:' + pid);
    }, id), { timeout: 30_000 }).toBe(true);
    await weight.fill('53');
    await weight.blur();
  } finally {
    await frame.evaluate(() => window.releaseCheckpointLock());
  }
  await waitForState({mode: 'new', visitId, snapshotId, revision: 1, busy: false});
  expect(await record()).toMatchObject({rev: 1, payload: {user: {weight: 52}}});
  await expect(weight).toHaveValue('53');
  await expect(weight).toBeEditable();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  // The real post-checkpoint DOB reader is scheduled after the vault commits.
  // Hold delivery of that callback alone so both user actions land in its
  // normal pending state. All reads, writes and readiness events stay native.
  await frame.evaluate(() => {
    const original = window.setTimeout;
    const schedule = original.bind(window);
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    window.setTimeout = (fn, delay, ...args) => {
      if (fn?.name === 'przyjmijIOglos' && delay === 0) {
        return schedule(() => gate.then(() => fn(...args)), delay);
      }
      return schedule(fn, delay, ...args);
    };
    window.releaseCheckpointDate = () => { window.setTimeout = original; release(); };
  });
  let last;
  try {
    await checkpoint.click();
    await waitForState({mode: 'new', snapshotId, revision: 2, busy: false});
    last = await record();
    expect(last).toMatchObject({rev: 2, payload: {user: {weight: 53}}});
    await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().reason === 'dob-restore-pending');
    await finish.click();
    await waitForState({busy: true});
    await weight.press('ArrowLeft');
    await waitForState({mode: 'new', snapshotId, revision: 2, busy: false});
    expect(await record()).toEqual(last);
    await finish.click();
    await waitForState({busy: true});
  } finally {
    await frame.evaluate(() => window.releaseCheckpointDate());
  }
  await waitForState({mode: 'browse', visitId, snapshotId, revision: 2, busy: false});
  await expect(header.getByText('Tylko odczyt', {exact: true})).toBeVisible();
  expect(await record()).toEqual(last);
  expect((await rows()).filter(row => row.visitId !== visitId)).toEqual(original);

  expect(await rows()).toHaveLength(original.length + 1);
});

test('F5 zachowuje potwierdzony zapis, a nowsza wersja w innym panelu blokuje zakończenie starej', async ({page}) => {
  test.setTimeout(180_000);
  const {frame, ids} = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const id = ids.a;
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', {name: 'Opcje', exact: true}).click();
  await header.getByRole('button', {name: /^Edytuj wizytę z /}).click();
  await frame.waitForFunction(pid => VildaHomeEncounter.state(pid).mode === 'edit' && !VildaHomeEncounter.state(pid).busy, id);
  const base = await frame.evaluate(pid => VildaHomeEncounter.state(pid), id);
  const original = await frame.evaluate(async pid => (await VildaVault.getPatientVisits(pid))
    .find(row => row.snapshotId === VildaHomeEncounter.state(pid).snapshotId), id);
  await header.getByRole('tab', {name: 'Analiza', exact: true}).click();
  await frame.locator('#weight').fill('57');
  await page.locator('#saveDataBtnSidebar').click();
  await frame.waitForFunction(({pid, expected}) => {
    const status = VildaHomeEncounter.state(pid);
    return !status.busy && status.revision === expected;
  }, {pid: id, expected: base.revision + 1});
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload());
  const restored = await shellFrame(page);
  await readyForPatient(restored);
  await restored.waitForFunction(({pid, ref}) => {
    const status = VildaHomeEncounter.state(pid);
    return !status.busy && status.mode === 'edit' && status.snapshotId === ref.snapshotId &&
      status.revision === ref.revision + 1 && VildaSaveStatusIndicator.getCurrentDecision().ready;
  }, {pid: id, ref: base});
  const saved = await restored.evaluate(pid => VildaVault.getPatientVisits(pid), id);
  expect(saved.find(row => row.snapshotId === base.snapshotId)).toMatchObject({
    visitId: base.visitId, rev: base.revision + 1, clinicalDateISO: original.clinicalDateISO, savedAtISO: original.savedAtISO,
    payload: {user: {weight: 57}}});
  await expect(restored.locator('#vhomeGabinetHeader')).toBeVisible();
  expect(await restored.evaluate(pid => VildaHomeEncounter.save(pid), id)).toBe(true);
  expect(await restored.evaluate(pid => VildaVault.getPatientVisits(pid), id)).toEqual(saved);

  // The shell owns a separate unlocked Vault instance for the same local
  // database. Its commit must not grant the outdated Start form a newer revision.
  await page.evaluate(async ({pid, ref}) => {
    const row = (await VildaVault.getPatientVisits(pid)).find(item => item.snapshotId === ref.snapshotId);
    row.payload.user.weight = 58;
    await VildaVault.updateSnapshotPayload(pid, row.snapshotId, row.payload, {expectedVisit: {
      patientId: pid, visitId: row.visitId, snapshotId: row.snapshotId, revision: row.rev, isCurrent: () => true,
    }});
  }, {pid: id, ref: base});
  expect(await restored.evaluate(pid => VildaHomeEncounter.finish(pid), id)).toBe(false);
  expect(await restored.evaluate(pid => VildaHomeEncounter.state(pid), id)).toMatchObject({
    mode: 'edit', visitId: base.visitId, snapshotId: base.snapshotId, revision: base.revision + 1});
  const actual = await restored.evaluate(pid => VildaVault.getPatientVisits(pid), id);
  expect(actual).toHaveLength(saved.length);
  expect(actual.find(row => row.snapshotId === base.snapshotId)).toMatchObject({
    visitId: base.visitId, rev: base.revision + 2, payload: {user: {weight: 58}}});
  expect(actual.filter(row => row.snapshotId !== base.snapshotId)).toEqual(saved.filter(row => row.snapshotId !== base.snapshotId));
});
