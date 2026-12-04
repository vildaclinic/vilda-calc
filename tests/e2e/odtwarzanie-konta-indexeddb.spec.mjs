import { expect, test } from '@playwright/test';

test('przerwana transakcja IndexedDB zachowuje aktywne konto, a ponowienie publikuje pełną kopię', async ({ page }) => {
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.addScriptTag({ url: '/vilda_crypto.js' });
  await page.addScriptTag({ url: '/vilda_patient_record_crypto.js' });
  await page.addScriptTag({ url: '/vilda_patient_record_history.js' });
  await page.addScriptTag({ url: '/vilda_vault.js' });
  const result = await page.evaluate(async () => {
    const vault = window.VildaVault;
    const password = 'Fikcyjne#Hasło2026!';
    const label = 'Fikcyjne konto o tej samej nazwie';
    await vault.createUser(password, { label, iterations: 100000, deferServerContact: true });
    const first = vault.getCurrentUser();
    await vault.savePatient({ name: 'Fikcyjna karta', user: { firstName: 'Fikcyjna', age: 12, sex: 'F' } });
    const backup = await vault.exportVaultBackup();
    const seen = [];
    vault.onUnlock(() => seen.push(vault.getCurrentUser().userId));
    const dbNames = async () => (await indexedDB.databases()).map(row => row.name).sort();
    const before = await dbNames();
    const add = IDBObjectStore.prototype.add;
    let interrupted = false;
    IDBObjectStore.prototype.add = function (record, ...args) {
      if (!interrupted && record?.snapshotId && record?.payloadCipher) {
        interrupted = true;
        this.transaction.abort();
      }
      return add.call(this, record, ...args);
    };
    let failed = false;
    try { await vault.restoreVaultBackup(backup, password, { label }); }
    catch { failed = true; }
    finally { IDBObjectStore.prototype.add = add; }
    const afterFailure = {
      sameSession: vault.getCurrentUser()?.userId === first.userId && vault.getCurrentUser()?.label === label,
      users: (await vault.listUsers()).length, patients: (await vault.listPatients()).length,
      events: seen.length, sameDbs: JSON.stringify(await dbNames()) === JSON.stringify(before),
    };
    const restored = await vault.restoreVaultBackup(backup, password, { label });
    return { interrupted, failed, afterFailure, restoredPatients: restored.patientCount, restoredSnapshots: restored.snapshotCount,
      activeRestored: vault.getCurrentUser()?.userId === restored.userId && restored.userId !== first.userId,
      events: seen, newId: restored.userId, users: (await vault.listUsers()).length };
  });
  expect(result).toMatchObject({ interrupted: true, failed: true, afterFailure: {
    sameSession: true, users: 1, patients: 1, events: 0, sameDbs: true,
  }, restoredPatients: 1, restoredSnapshots: 1, activeRestored: true, users: 2 });
  expect(result.events).toEqual([result.newId]);
});
