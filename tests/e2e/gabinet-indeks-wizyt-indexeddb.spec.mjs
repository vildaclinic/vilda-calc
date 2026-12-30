import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { expect, test } from '@playwright/test';
import { captureColdUpgradeRecords } from '../support/cold-upgrade-record-proof.mjs';

test.beforeEach(prepareFictionalPlan);

const pagePath = '/__fikcyjny-indeks-wizyt.html';
const password = 'Fikcyjny#IndeksWizyt2026!';
const indexId = 'recent-visit-index-v1';
const end = '2025-12-31';

test.beforeEach(async ({ page }) => {
  await page.route('**' + pagePath, route => route.fulfill({ contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><meta charset="utf-8"><title>Fikcyjny sejf wizyt</title>'
      + '<script src="/vilda_crypto.js"></script><script src="/vilda_clinical_crypto.js"></script>'
      + '<script src="/vilda_patient_checkpoint_store.js"></script><script src="/vilda_patient_checkpoint.js"></script>'
      + '<script src="/vilda_patient_record_crypto.js"></script><script src="/vilda_patient_record_history.js"></script><script src="/vilda_vault.js"></script>'
      + '<script type="module">import {readStoredRecentVisitIndex} from "/tests/support/gabinet-indeks-wizyt.mjs";window.readStoredRecentVisitIndex=readStoredRecentVisitIndex;</script>',
  }));
  await page.addInitScript(indexId => {
    async function database(store, mode, action, prefix = window.VildaVault.USER_DB_PREFIX) {
      const account = window.VildaVault.getCurrentUser().userId;
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(prefix + account);
        request.onupgradeneeded = () => { request.transaction.abort(); };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(store, mode), result = action(tx.objectStore(store));
          tx.oncomplete = () => resolve(result.result);
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    }
    async function save(name, day, patientId) {
      const id = patientId || crypto.randomUUID();
      const visit = { version: 1, patientId: id, visitId: crypto.randomUUID(), origin: 'explicit',
        clinicalDateISO: day, createdAtISO: day + 'T09:00:00Z' };
      const result = await window.VildaVault.savePatient({ name: 'Fikcyjny ' + name,
        user: { firstName: name, lastName: 'Fikcyjny', measuredAtISO: day }, visit }, { patientId: id, dedup: false });
      return { patientId: result.patientId, snapshotId: result.snapshotId, visitId: visit.visitId };
    }
    async function scan(cutoff) {
      const vault = window.VildaVault;
      const directory = await vault.listPatients({ strict: true });
      const rows = await database('snapshots', 'readonly', store => store.getAll());
      const sources = new Set(rows.map(row => row.payloadCipher.data));
      const snapshotIds = new Set(rows.map(row => row.snapshotId));
      const decrypt = crypto.subtle.decrypt, digest = crypto.subtle.digest;
      let snapshotDecrypts = 0, snapshotHashes = 0;
      crypto.subtle.decrypt = function (algorithm, key, data) {
        if (algorithm.additionalData) {
          const identity = JSON.parse(new TextDecoder().decode(algorithm.additionalData));
          if (identity[3] === 'snapshot' && snapshotIds.has(identity[5])) snapshotDecrypts++;
        }
        return decrypt.call(this, algorithm, key, data);
      };
      crypto.subtle.digest = function (algorithm, bytes) {
        const text = new TextDecoder().decode(bytes);
        if ([...sources].some(ciphertext => text.includes(ciphertext))) snapshotHashes++;
        return digest.call(this, algorithm, bytes);
      };
      const rank = [], reader = vault.createRecentVisitReader({ isCurrent: () => true });
      try {
        for (const entry of directory) {
          const latest = await reader.getRecentVisit(entry.patientId, cutoff, { directoryEntry: entry });
          if (latest) rank.push({ patientId: entry.patientId, ...latest });
        }
        await reader.finish(directory.map(entry => entry.patientId));
      } finally { reader.dispose(); crypto.subtle.decrypt = decrypt; crypto.subtle.digest = digest; }
      const canonical = [];
      for (const entry of directory) {
        const latest = await vault.getRecentVisit(entry.patientId, cutoff, { directoryEntry: entry });
        if (latest) canonical.push({ patientId: entry.patientId, ...latest });
      }
      const byDay = (a, b) => b.day.localeCompare(a.day) || String(b.registeredAt).localeCompare(String(a.registeredAt));
      return { rank: rank.sort(byDay), canonical: canonical.sort(byDay), snapshotDecrypts, snapshotHashes };
    }
    function observeIndexIO() {
      const io = [];
      const open = indexedDB.open;
      indexedDB.open = function (name, ...args) {
        if (name.startsWith('vilda_recent_visits_v1_')) io.push('open');
        return open.call(this, name, ...args);
      };
      for (const method of ['put', 'get']) {
        const original = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function (value, ...args) {
          if (this.name === 'meta' && (value === indexId || value?.id === indexId)) io.push(method);
          return original.call(this, value, ...args);
        };
      }
      return io;
    }
    window.visitIndexTest = { database, save, scan, observeIndexIO,
      readIndex: account => window.readStoredRecentVisitIndex(account),
      writeIndex: row => database('meta', 'readwrite', store => store.put(row), 'vilda_recent_visits_v1_'),
      removeIndex: () => database('meta', 'readwrite', store => store.delete(indexId), 'vilda_recent_visits_v1_'),
      putSnapshot: row => database('snapshots', 'readwrite', store => store.put(row)),
    };
  }, indexId);
  await page.goto(pagePath);
});

async function seed(page) {
  return page.evaluate(async password => {
    const user = await window.VildaVault.createUser(password, { label: 'Fikcyjny indeks wizyt', iterations: 10000 });
    const { save } = window.visitIndexTest;
    const a = await save('Adam', '2025-01-03'), latest = await save('Adam', '2025-05-04', a.patientId);
    const b = await save('Beata', '2025-04-03'), c = await save('Celina', '2025-03-02');
    return { userId: user.userId, a, latest, b, c };
  }, password);
}

async function reopen(page, userId) {
  await page.reload();
  await page.evaluate(({ userId, password }) => window.VildaVault.unlockUser(userId, password), { userId, password });
}

async function rank(page, expected, cutoff = end, expectedHashes) {
  const result = await page.evaluate(day => window.visitIndexTest.scan(day), cutoff);
  expect(result.rank).toEqual(result.canonical);
  expect(result.rank.map(row => row.patientId)).toEqual(expected);
  if (expectedHashes !== undefined) expect(result.snapshotHashes).toBe(expectedHashes);
  return result.snapshotDecrypts;
}

test('nowe konto odrzuca obcy szyfrogram, a czytnik poprzedniego konta nie może niczego zapisać', async ({ page }) => {
  const { userId, a, b, c } = await seed(page);
  await rank(page, [a.patientId, b.patientId, c.patientId]);
  const foreign = await page.evaluate(() => window.visitIndexTest.readIndex());
  await page.evaluate(() => window.visitIndexTest.removeIndex());
  await reopen(page, userId);
  const next = await page.evaluate(async ({ password, previous, patientId, foreign }) => {
    const test = window.visitIndexTest, vault = window.VildaVault;
    const reader = vault.createRecentVisitReader({ isCurrent: () => true });
    await reader.getRecentVisit(patientId, '2025-12-31');
    await vault.lock('manual');
    const { userId } = await vault.createUser(password, { label: 'Drugie fikcyjne konto', iterations: 10000 });
    const other = await test.save('Dorota', '2025-02-14', patientId);
    const stale = await reader.getRecentVisitBatch([{ patientId }], '2025-12-31').then(() => null, error => error.code);
    const fresh = vault.createRecentVisitReader();
    let nextVisit;
    try { [nextVisit] = await fresh.getRecentVisitBatch([{ patientId }], '2025-12-31'); }
    finally { fresh.dispose(); }
    try { await reader.finish([patientId]); } catch (_) { /* Wygasła sesja poprzedniego konta. */ }
    finally { reader.dispose(); }
    const previousIndex = await test.readIndex(previous), currentIndex = await test.readIndex();
    await test.scan('2025-12-31'); // Załóż indeks tego konta przez zwykły odczyt.
    await test.writeIndex(foreign);
    return { previousIndex, currentIndex, userId, patientId: other.patientId, stale, nextVisit };
  }, { password, previous: userId, patientId: a.patientId, foreign });
  expect(next.stale).toBe('VAULT_READ_CANCELLED');
  expect(next.nextVisit.latest.day).toBe('2025-02-14');
  expect(next.previousIndex).toBeUndefined();
  expect(next.currentIndex).toBeUndefined();
  await reopen(page, next.userId);
  expect(await rank(page, [next.patientId])).toBe(1);
  await reopen(page, next.userId);
  expect(await rank(page, [next.patientId])).toBe(0);
  const databases = await page.evaluate(async ({ id, password }) => {
    await window.VildaVault.removeUser(id, password);
    return (await indexedDB.databases()).map(db => db.name);
  }, { id: next.userId, password });
  expect(databases).not.toContain('vilda_recent_visits_v1_' + next.userId);
  expect(databases).toContain('vilda_recent_visits_v1_' + userId);
});

test('indeks pozostaje poza zbiorem danych używanym przez prywatny import, kopię i synchronizację', async ({ page }) => {
  const { userId, a, b, c } = await seed(page), ids = [a.patientId, b.patientId, c.patientId];
  const before = await captureColdUpgradeRecords(page, ids);
  await rank(page, ids);
  const after = await captureColdUpgradeRecords(page, ids);
  expect(after.rawClinicalFingerprint).toBe(before.rawClinicalFingerprint);
  expect(after.fingerprint).toBe(before.fingerprint);
  const result = await page.evaluate(async ({ userId, password, indexId }) => {
    const vault = window.VildaVault, crypto = window.VildaCrypto;
    const cached = await window.visitIndexTest.readIndex();
    const manifest = await (await fetch('/runtime/clinical-workspace-v1/manifest.json')).json();
    const modules = await import(`/runtime/clinical-workspace-v1/${manifest.moduleTreeSHA256.slice(0, 12)}/client/patient-clinical-workspace-native/index.mjs`);
    const accountBinding = await window.VildaClinicalCrypto.deriveLocalBinding(userId);
    const session = vault.captureSyncOperationSession();
    const assertCurrent = () => vault.assertSyncOperationSession(session);
    const transfer = crypto.parseEnvelope(await vault.exportVaultBackup());
    const key = await crypto.unwrapMasterFromEnvelope(transfer, password);
    const { payload: backup } = await crypto.readEnvelopeContents(transfer, key);
    const wrappingKey = await crypto.deriveKey(password, transfer.kdf.salt, transfer.kdf.iterations);
    const master = await crypto.decryptBytes(wrappingKey, transfer.wrappedMasterKey.iv, transfer.wrappedMasterKey.data);
    let records;
    try { records = await window.VildaPatientRecordCrypto.forAccount(new Uint8Array(master), assertCurrent); }
    finally { new Uint8Array(master.buffer || master).fill(0); }
    const source = await modules.workspaceSource.captureWorkspaceSource({
      readNativeImage: () => modules.readNativeWorkspaceImage({ indexedDB, name: vault.USER_DB_PREFIX + userId,
        accountId: userId, accountBinding, assertCurrent, registerCleanup: () => () => {} }),
      decrypt(iv, data, record) {
        if (!record) return vault.decryptPayloadForCurrentUser(iv, data);
        if (record.kind === 'header') return records.openHeader(record.patientId, {iv, data});
        if (record.kind === 'snapshot') return records.openSnapshot(record.patientId, record.snapshotId, {iv, data});
        throw new Error('Nieoczekiwany rodzaj zapisu w fikcyjnej karcie');
      }, assertCurrent,
    });
    const sync = await vault.exportSyncPayload();
    const markers = [indexId, 'vilda_recent_visits_v1_' + userId, cached.cipher.data];
    const hasCache = text => markers.some(marker => text.includes(marker));
    return { sourceBytes: source.bytes.byteLength, inSource: hasCache(new TextDecoder().decode(source.bytes)),
      inBackup: hasCache(JSON.stringify(backup)), inSync: hasCache(JSON.stringify(sync)) };
  }, { userId, password, indexId });
  expect(result.sourceBytes).toBeGreaterThan(0);
  expect([result.inSource, result.inBackup, result.inSync]).toEqual([false, false, false]);
});

for (const mode of ['ephemeral', 'cloud-only', 'custom-adapter']) {
  test(`sejf w trybie ${mode} zachowuje ostatnią wizytę bez trwałego indeksu`, async ({ page }) => {
    const { userId } = await seed(page);
    const result = await page.evaluate(async ({ mode, password, userId, cutoff }) => {
      const vault = window.VildaVault, test = window.visitIndexTest;
      if (mode === 'ephemeral') vault.setEphemeralMode(true);
      if (mode === 'cloud-only') {
        window.useFictionalPlan().setPlan('pro', '2099-12-31T23:59:59.000Z');
        await vault.setStorageMode(userId, 'cloud-only');
        await vault.unlockUser(userId, password);
      }
      if (mode === 'custom-adapter') vault.setStorageAdapter(vault.createInMemoryAdapter());
      const { patientId } = await test.save('Ewa', '2025-08-01');
      const io = test.observeIndexIO();
      const reader = vault.createRecentVisitReader({ isCurrent: () => true });
      let actual, batch;
      try {
        batch = await reader.getRecentVisitBatch([{ patientId }], cutoff);
        actual = await reader.getRecentVisit(patientId, cutoff);
        await reader.finish([patientId]);
      }
      finally { reader.dispose(); }
      return { actual, batch, canonical: await vault.getRecentVisit(patientId, cutoff), io };
    }, { mode, password, userId, cutoff: end });
    expect(result.batch).toBeNull();
    expect(result.actual).toEqual(result.canonical);
    expect(result.actual.day).toBe('2025-08-01');
    expect(result.io).toEqual([]);
  });
}

