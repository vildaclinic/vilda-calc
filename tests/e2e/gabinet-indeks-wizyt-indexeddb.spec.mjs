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

function damaged(cipher) {
  const position = Math.floor(cipher.data.length / 2);
  const char = cipher.data[position] === 'A' ? 'B' : 'A';
  return { ...cipher, data: cipher.data.slice(0, position) + char + cipher.data.slice(position + 1) };
}

test('zaszyfrowany indeks przeżywa F5 i weryfikuje bajty migawki także bez zmiany IV i daty', async ({ page }) => {
  const { userId, a, b, c, latest } = await seed(page);
  const all = [a.patientId, b.patientId, c.patientId];
  expect(await rank(page, all)).toBe(4);
  const cached = await page.evaluate(() => window.visitIndexTest.readIndex());
  expect(cached).toEqual({ id: indexId, cipher: { iv: expect.any(String), data: expect.any(String) } });
  await reopen(page, userId);
  expect(await rank(page, all)).toBe(0);
  expect(await rank(page, [c.patientId, a.patientId], '2025-03-31', 0)).toBe(0);

  const original = await page.evaluate(id => window.visitIndexTest.database('snapshots', 'readonly', store => store.get(id)), latest.snapshotId);
  await page.evaluate(row => window.visitIndexTest.putSnapshot(row), { ...original, payloadCipher: damaged(original.payloadCipher) });
  await reopen(page, userId);
  expect(await rank(page, [b.patientId, c.patientId, a.patientId])).toBe(1);
  await page.evaluate(row => window.visitIndexTest.putSnapshot(row), original);
  await reopen(page, userId);
  await rank(page, all);

  const trashId = await page.evaluate(async item => {
    const vault = window.VildaVault;
    const visit = (await vault.getPatientVisits(item.patientId)).find(row => row.visitId === item.visitId);
    await vault.moveVisitToTrash(item.patientId, item.visitId,
      { snapshotId: visit.snapshotId, revision: visit.rev, contentDigest: await vault.visitContentDigest(visit.payload), isCurrent: () => true });
    return (await vault.listTrashedVisits(item.patientId)).find(row => row.visitId === item.visitId).trashId;
  }, latest);
  await reopen(page, userId);
  await rank(page, [b.patientId, c.patientId, a.patientId]);
  await page.evaluate(({ item, trashId }) => window.VildaVault.restoreTrashedVisit(item.patientId, item.visitId,
    { trashId, isCurrent: () => true }), { item: latest, trashId });
  await reopen(page, userId);
  await rank(page, all);
});

test('uszkodzony, przestarzały lub pominięty pomocniczy zapis nie zmienia kolejności i danych pacjentów', async ({ page }) => {
  const { userId, a, b, c } = await seed(page), all = [a.patientId, b.patientId, c.patientId];
  await rank(page, all);
  const stored = await page.evaluate(() => window.visitIndexTest.readIndex());
  await page.evaluate(row => window.visitIndexTest.writeIndex(row), { ...stored, cipher: damaged(stored.cipher) });
  await reopen(page, userId);
  expect(await rank(page, all)).toBe(4);
  const previousSchema = await page.evaluate(async cipher => {
    const vault = window.VildaVault;
    const envelope = await vault.decryptPayloadForCurrentUser(cipher.iv, cipher.data);
    envelope.schema = 'vilda-recent-visit-index-v1';
    return vault.encryptPayloadForCurrentUser(envelope);
  }, stored.cipher);
  await page.evaluate(row => window.visitIndexTest.writeIndex(row), { id: indexId, cipher: previousSchema });
  await reopen(page, userId);
  expect(await rank(page, all)).toBe(4);

  const wrongFormat = await page.evaluate(async cipher => {
    const vault = window.VildaVault;
    const envelope = await vault.decryptPayloadForCurrentUser(cipher.iv, cipher.data);
    envelope.index.version = -1;
    return vault.encryptPayloadForCurrentUser(envelope);
  }, stored.cipher);
  await page.evaluate(row => window.visitIndexTest.writeIndex(row), { id: indexId, cipher: wrongFormat });
  await reopen(page, userId);
  expect(await rank(page, all)).toBe(4);

  await page.evaluate(() => window.visitIndexTest.removeIndex());
  await reopen(page, userId);
  await page.evaluate(indexId => {
    const put = IDBObjectStore.prototype.put;
    window.__indexQuota = 0;
    IDBObjectStore.prototype.put = function (row, ...args) {
      if (this.name === 'meta' && row?.id === indexId) {
        window.__indexQuota++;
        throw new DOMException('fikcyjny limit miejsca', 'QuotaExceededError');
      }
      return put.call(this, row, ...args);
    };
  }, indexId);
  expect(await rank(page, all)).toBe(4);
  expect(await page.evaluate(() => window.__indexQuota)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.visitIndexTest.readIndex())).toBeUndefined();
  await reopen(page, userId);
  expect(await rank(page, all)).toBe(4);
});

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

test('późne zakończenie starszego odczytu po nowej wizycie nie przywraca nieaktualnego rankingu', async ({ page }) => {
  const { userId, a, b, c } = await seed(page);
  await page.evaluate(async ({ ids, c, cutoff }) => {
    const reader = window.VildaVault.createRecentVisitReader({ isCurrent: () => true });
    try {
      for (const id of ids) await reader.getRecentVisit(id, cutoff);
      await window.visitIndexTest.save('Celina', '2025-06-07', c);
      await window.visitIndexTest.scan(cutoff);
      await reader.finish(ids);
    } finally { reader.dispose(); }
  }, { ids: [a.patientId, b.patientId, c.patientId], c: c.patientId, cutoff: end });
  await reopen(page, userId);
  expect(await rank(page, [c.patientId, a.patientId, b.patientId])).toBe(0);
});

test('zamknięcie czytnika podczas zapisu wycofuje transakcję pomocniczego indeksu', async ({ page }) => {
  const { a } = await seed(page);
  const result = await page.evaluate(async ({ id, indexId, cutoff }) => {
    const vault = window.VildaVault;
    const dismissed = vault.createRecentVisitReader({ isCurrent: () => true });
    try { await dismissed.getRecentVisit(id, cutoff); } finally { dismissed.dispose(); }
    const cacheName = 'vilda_recent_visits_v1_' + vault.getCurrentUser().userId;
    const createdOnRead = (await indexedDB.databases()).some(db => db.name === cacheName);
    const reader = vault.createRecentVisitReader({ isCurrent: () => true });
    const put = IDBObjectStore.prototype.put;
    let intercepted = false;
    await reader.getRecentVisit(id, cutoff);
    IDBObjectStore.prototype.put = function (row, ...args) {
      const request = put.call(this, row, ...args);
      if (this.name === 'meta' && row?.id === indexId) {
        intercepted = true;
        queueMicrotask(() => reader.dispose());
      }
      return request;
    };
    try { await reader.finish([id]); } catch (_) { /* Czytnik został świadomie zamknięty. */ }
    finally { IDBObjectStore.prototype.put = put; reader.dispose(); }
    return { createdOnRead, intercepted, index: await window.visitIndexTest.readIndex(), latest: await vault.getRecentVisit(id, cutoff) };
  }, { id: a.patientId, indexId, cutoff: end });
  expect(result.intercepted).toBe(true);
  expect(result.createdOnRead).toBe(false);
  expect(result.index).toBeUndefined();
  expect(result.latest.day).toBe('2025-05-04');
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

test('zmiana na chronioną ścieżkę odczytu nie otwiera ponownie zapisanego indeksu lokalnego', async ({ page }) => {
  const { userId, a, b, c } = await seed(page);
  await rank(page, [a.patientId, b.patientId, c.patientId]);
  await reopen(page, userId);
  const result = await page.evaluate(async ({ id, cutoff }) => {
    const vault = window.VildaVault;
    await vault.inspectPatientAuthority();
    const mode = vault.selectPatientClinicalRoute().mode;
    const io = window.visitIndexTest.observeIndexIO();
    async function outcome(read) {
      try { return { value: await read() }; } catch (error) { return { code: error.code || error.message }; }
    }
    const canonical = await outcome(() => vault.getRecentVisit(id, cutoff));
    const reader = vault.createRecentVisitReader({ isCurrent: () => true });
    let batch, indexed;
    try {
      batch = await reader.getRecentVisitBatch([{ patientId: id }], cutoff);
      indexed = await outcome(() => reader.getRecentVisit(id, cutoff));
      await reader.finish([id]);
    } finally { reader.dispose(); }
    return { mode, canonical, indexed, batch, io };
  }, { id: a.patientId, cutoff: end });
  expect(result.mode).toBe('protected-unavailable');
  expect(result.batch).toBeNull();
  expect(result.indexed).toEqual(result.canonical);
  expect(result.io).toEqual([]);
});

test('partia zwraca kanoniczne daty w kolejności wejścia i odróżnia błąd karty od braku wizyty', async ({ page }) => {
  const { a, b, c } = await seed(page);
  const result = await page.evaluate(async ({ ids, cutoff }) => {
    const vault = window.VildaVault, test = window.visitIndexTest;
    const [first, broken, last] = ids;
    const requests = [first, broken, crypto.randomUUID(), last].map(patientId => ({ patientId }));
    const canonical = await Promise.all(requests.map(({ patientId }) => vault.getRecentVisit(patientId, cutoff)));
    const original = await test.database('patients', 'readonly', store => store.get(broken));
    const data = original.headerCipher.data;
    const cipher = { ...original.headerCipher, data: (data[0] === 'A' ? 'B' : 'A') + data.slice(1) };
    await test.database('patients', 'readwrite', store => store.put({ ...original, headerCipher: cipher }));
    const reader = vault.createRecentVisitReader({ isCurrent: () => true });
    const rows = [];
    try {
      while (rows.length < requests.length) {
        const remaining = requests.slice(rows.length);
        const part = await reader.getRecentVisitBatch(remaining, cutoff);
        if (!Array.isArray(part) || !part.length || part.length > remaining.length) throw Error('Niepoprawna długość partii');
        rows.push(...part);
      }
      await reader.finish(ids);
    } finally { reader.dispose(); }
    return { rows, canonical, index: await test.readIndex() };
  }, { ids: [a.patientId, b.patientId, c.patientId], cutoff: end });
  expect(result.rows).toEqual([{ latest: result.canonical[0] }, { failed: true }, { latest: null }, { latest: result.canonical[3] }]);
  expect(result.canonical.map(visit => visit?.day ?? null)).toEqual(['2025-05-04', '2025-04-03', null, '2025-03-02']);
  expect(result.index).toBeUndefined();
});

test('nagłówki i migawki pary dzielą transakcję, a po jej przerwaniu każda karta jest ponawiana', async ({ page }) => {
  const { userId, a, b, c, latest } = await seed(page);
  const ids = [c.patientId, a.patientId, b.patientId];
  const scan = abort => page.evaluate(async ({ ids, cutoff, abort }) => {
    const vault = window.VildaVault, reader = vault.createRecentVisitReader(), rows = [];
    const directory = await vault.listPatients({ strict: true });
    const requests = ids.map(patientId => ({ patientId, directoryEntry: directory.find(row => row.patientId === patientId) }));
    const log = [], transaction = IDBDatabase.prototype.transaction;
    const stores = new WeakMap(), get = IDBObjectStore.prototype.get, getAll = IDBIndex.prototype.getAll;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (tx.objectStoreNames.contains('patients') || tx.objectStoreNames.contains('snapshots')) {
        const entry = { headers: [], histories: [] };
        if (abort && !log.length) queueMicrotask(() => tx.abort());
        log.push(entry); stores.set(tx, entry);
      }
      return tx;
    };
    IDBObjectStore.prototype.get = function (id) {
      if (this.name === 'patients') stores.get(this.transaction)?.headers.push(id);
      return get.call(this, id);
    };
    IDBIndex.prototype.getAll = function (...args) {
      if (this.objectStore.name === 'snapshots') stores.get(this.objectStore.transaction)?.histories.push(args[0].lower);
      return getAll.apply(this, args);
    };
    try {
      while (rows.length < requests.length) rows.push(...await reader.getRecentVisitBatch(requests.slice(rows.length), cutoff));
      await reader.finish(ids);
      return { rows, log };
    } finally {
      reader.dispose();
      IDBDatabase.prototype.transaction = transaction;
      IDBObjectStore.prototype.get = get;
      IDBIndex.prototype.getAll = getAll;
    }
  }, { ids, cutoff: end, abort });

  const expected = ['2025-03-02', '2025-05-04', '2025-04-03'];
  const pairs = [ids.slice(0, 2), ids.slice(2)].map(group => ({ headers: group, histories: group }));
  const first = await scan(false);
  expect(first.log).toEqual(pairs);
  expect(first.rows.map(row => row.latest.day)).toEqual(expected);
  await reopen(page, userId);
  const retried = await scan(true);
  expect(retried.rows).toEqual(first.rows);
  expect(retried.log[0]).toEqual(pairs[0]);
  expect(retried.log.slice(1).filter(group => group.histories.length === 0).flatMap(group => group.headers).sort()).toEqual(ids.slice(0, 2).sort());
  expect(retried.log.slice(1).filter(group => group.headers.length === 0).flatMap(group => group.histories).sort()).toEqual(ids.slice(0, 2).sort());
  expect(retried.log.at(-1)).toEqual(pairs[1]);

  // The committed index still has Adam's May visit. Change only its ciphertext.
  const snapshot = await page.evaluate(id => window.visitIndexTest.database('snapshots', 'readonly', store => store.get(id)), latest.snapshotId);
  await page.evaluate(row => window.visitIndexTest.putSnapshot(row), { ...snapshot, payloadCipher: damaged(snapshot.payloadCipher) });
  await reopen(page, userId);
  const changed = await scan(false);
  expect(changed.log).toEqual(pairs);
  expect(changed.rows.map(row => row.latest.day)).toEqual(['2025-03-02', '2025-01-03', '2025-04-03']);
});

// Stop an actual header decryption after the vault acquires its shared operation lease.
// This gives the other operation a deterministic turn regardless of browser speed.
async function holdFirstHeader(page, patientId, requests) {
  await page.evaluate(async ({ patientId, requests, cutoff }) => {
    const vault = window.VildaVault, test = window.visitIndexTest;
    const header = await test.database('patients', 'readonly', store => store.get(patientId));
    const decrypt = crypto.subtle.decrypt;
    const probe = window.batchReadTest = { current: true, release: null };
    const reader = vault.createRecentVisitReader({ isCurrent: () => probe.current });
    probe.reader = reader;
    const waiting = new Promise(resolve => {
      crypto.subtle.decrypt = async function (algorithm, key, data) {
        if (btoa(String.fromCharCode(...algorithm.iv)) === header.headerCipher.iv && !probe.release) {
          const held = new Promise(release => { probe.release = release; });
          resolve();
          await held;
        }
        return decrypt.call(this, algorithm, key, data);
      };
    });
    probe.first = reader.getRecentVisitBatch(requests.map(patientId => ({ patientId })), cutoff)
      .then(rows => ({ rows }), error => ({ code: error.code }));
    await waiting;
    crypto.subtle.decrypt = decrypt;
  }, { patientId, requests, cutoff: end });
}

test('anulowana partia nie udostępnia gotowego fragmentu ani wyniku przez poprzedni uchwyt', async ({ page }) => {
  const { a, b, c } = await seed(page);
  await holdFirstHeader(page, a.patientId, [a.patientId, b.patientId, c.patientId]);
  const result = await page.evaluate(async ({ patientId, cutoff }) => {
    const probe = window.batchReadTest;
    probe.current = false;
    probe.release();
    const first = await probe.first;
    probe.current = true;
    const later = await probe.reader.getRecentVisitBatch([{ patientId }], cutoff).then(rows => ({ rows }), error => ({ code: error.code }));
    probe.reader.dispose();
    return { first, later, index: await window.visitIndexTest.readIndex() };
  }, { patientId: a.patientId, cutoff: end });
  expect(result.first).toEqual({ code: 'VAULT_READ_CANCELLED' });
  expect(result.later).toEqual(result.first);
  expect(result.index).toBeUndefined();
});

test('kolejna partia czeka na wyłączną blokadę konta zakolejkowaną podczas poprzedniej', async ({ page, context }) => {
  const { userId, a, b, c } = await seed(page);
  const key = 'vilda-clinical-workspace-native-operation-v1:' + userId;
  const peer = await context.newPage();
  await peer.goto('/robots.txt');
  await holdFirstHeader(page, a.patientId, [a.patientId, b.patientId]);
  await peer.evaluate(key => {
    window.writer = navigator.locks.request(key, { mode: 'exclusive' }, () => new Promise(resolve => { window.releaseWriter = resolve; }));
  }, key);
  await expect.poll(() => peer.evaluate(async key => {
    const { pending } = await navigator.locks.query();
    return pending.some(lock => lock.name === key && lock.mode === 'exclusive');
  }, key)).toBe(true);
  const first = await page.evaluate(async ({ patientId, cutoff }) => {
    const probe = window.batchReadTest;
    probe.release();
    const first = await probe.first;
    const requests = [{ patientId }];
    // The caller owns the array. Its extra iterable and later mutation cannot add work to a queued lease.
    requests[Symbol.iterator] = function* () { yield* Array(33).fill({ patientId: 'obca-fikcyjna-karta' }); };
    probe.second = probe.reader.getRecentVisitBatch(requests, cutoff);
    requests[0].patientId = 'zmieniona-fikcyjna-karta';
    return first;
  }, { patientId: c.patientId, cutoff: end });
  expect(first.rows?.[0]?.latest.day).toBe('2025-05-04');
  await expect.poll(() => peer.evaluate(async key => {
    const state = await navigator.locks.query();
    return state.held.some(r => r.name === key && r.mode === 'exclusive') && state.pending.some(r => r.name === key && r.mode === 'shared');
  }, key)).toBe(true);
  await peer.evaluate(async () => { window.releaseWriter(); await window.writer; });
  const second = await page.evaluate(async () => {
    try { return await window.batchReadTest.second; } finally { window.batchReadTest.reader.dispose(); }
  });
  expect(second).toHaveLength(1);
  expect(second[0].latest.day).toBe('2025-03-02');
  await peer.close();
});
