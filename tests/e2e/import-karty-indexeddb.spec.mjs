import { expect, test } from '@playwright/test';

for (const merge of [false, true]) {
  const scenario = merge ? 'scalanie z istniejącą kartą' : 'dodawanie nowej karty';
  test(`${scenario}: przerwanie zapisu w IndexedDB zachowuje kartotekę, a ponowienie importuje całą kartę`, async ({ page }) => {
    await page.goto('/tests/fixtures/service-worker-runner.html');
    const origin = new URL(page.url()).origin;
    await page.context().route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.addScriptTag({ url: '/vilda_crypto.js' });
    await page.addScriptTag({ url: '/vilda_patient_record_crypto.js' });
    await page.addScriptTag({ url: '/vilda_patient_record_history.js' });
    await page.addScriptTag({ url: '/vilda_vault.js' });

    const result = await page.evaluate(async merge => {
      const vault = window.VildaVault;
      const password = 'Fikcyjne#Hasło2026!';
      const account = label => vault.createUser(password, { label, iterations: 100000, deferServerContact: true });
      const visit = weight => ({ name: 'Fikcyjna Karta', user: { firstName: 'Karta', lastName: 'Fikcyjna', age: 12, sex: 'F', weight } });
      await account('Fikcyjne źródło');
      const first = await vault.savePatient(visit(41));
      const patientId = first.patientId;
      const second = await vault.savePatient(visit(42), { patientId, dedup: false });
      const importedIds = [first.snapshotId, second.snapshotId];
      const importedNote = await vault.savePatientNote({ patientId, title: 'Fikcyjna notatka z pliku', body: 'Fikcyjna treść.' });
      const file = await vault.exportPatientEnvelope(patientId);
      const crypto = window.VildaCrypto, parsed = crypto.parseEnvelope(file);
      const key = await crypto.unwrapMasterFromEnvelope(parsed, password);
      const { payload: exported } = await crypto.readEnvelopeContents(parsed, key);
      function importedContent(snapshots, notes) {
        return {
          weights: importedIds.map(id => snapshots.find(row => row.snapshotId === id)?.payload.user.weight),
          body: notes.find(row => row.id === importedNote.id)?.body,
        };
      }

      await account('Fikcyjny cel');
      const keep = await vault.savePatient({ name: 'Fikcyjna osobna karta', user: { firstName: 'Osobna', lastName: 'Testowa', age: 8, sex: 'F' } });
      const localVisit = merge ? await vault.savePatient(visit(40), { patientId, dedup: false }) : null;
      const localNote = merge ? await vault.savePatientNote({ patientId, title: 'Fikcyjna notatka lokalna', body: 'Do zachowania.' }) : null;
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open(vault.USER_DB_PREFIX + vault.getCurrentUser().userId);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      // Odczyt magazynów bez pośrednictwa katalogu wykrywa także wersje osierocone bez nagłówka karty.
      async function records() {
        return await new Promise((resolve, reject) => {
          const stores = ['meta', 'patients', 'snapshots', 'patientNotes', 'tombstones', 'patientNoteTombstones'];
          const tx = db.transaction(stores);
          const rows = stores.map(name => tx.objectStore(name).getAll());
          tx.oncomplete = () => resolve(rows.map(request => request.result));
          tx.onabort = () => reject(tx.error);
        });
      }
      let failed = false;
      const writes = new Set();
      // A fresh account runs a real background migration which updates meta/singleton.
      // Capture the baseline after it commits so the only concurrent change is our interrupted import.
      const deadline = performance.now() + 15000;
      let before = await records();
      while (!before[0].some(row => row.clinicalScrubDoneV1 === true)) {
        if (performance.now() > deadline) throw new Error('Nie zakończyło się przygotowanie fikcyjnego konta.');
        await new Promise(resolve => { setTimeout(resolve, 100); });
        before = await records();
      }
      const originalMethods = { add: IDBObjectStore.prototype.add, put: IDBObjectStore.prototype.put };
      try {
        for (const [method, original] of Object.entries(originalMethods)) {
          IDBObjectStore.prototype[method] = function (record, ...args) {
            const request = original.call(this, record, ...args);
            if (this.transaction.db.name === db.name && this.name === 'snapshots' && importedIds.includes(record.snapshotId)) {
              request.addEventListener('success', () => {
                writes.add(record.snapshotId);
                if (writes.size === 2) this.transaction.abort();
              }, { once: true });
            }
            return request;
          };
        }
        try { await vault.importPatientFromEnvelope(file, password); } catch { failed = true; }
      } finally { Object.assign(IDBObjectStore.prototype, originalMethods); }
      const afterFailure = await records();
      db.close();
      const observed = { encrypt: new Set(), decrypt: new Set() };
      const subtle = SubtleCrypto.prototype;
      const originalCrypto = { encrypt: subtle.encrypt, decrypt: subtle.decrypt };
      let retried, patient;
      try {
        for (const [operation, original] of Object.entries(originalCrypto)) {
          subtle[operation] = async function (algorithm, ...args) {
            const result = await original.call(this, algorithm, ...args);
            if (algorithm.name === 'AES-GCM' && algorithm.additionalData) {
              const binding = JSON.parse(new TextDecoder().decode(algorithm.additionalData));
              if (binding[0] === 'vilda-patient-record' && binding[3] === 'snapshot' &&
                  binding[4] === patientId && importedIds.includes(binding[5])) observed[operation].add(binding[5]);
            }
            return result;
          };
        }
        retried = await vault.importPatientFromEnvelope(file, password);
        observed.decrypt.clear();
        patient = await vault.getPatient(patientId);
      } finally { Object.assign(subtle, originalCrypto); }
      const notes = await vault.listPatientNotesForPatient(patientId);
      return { failed, writes: writes.size, before, afterFailure, retried,
        bindings: [[...observed.encrypt].sort(), [...observed.decrypt].sort()], incomingIds: [...importedIds].sort(),
        patientIds: (await vault.listPatients()).map(row => row.patientId).sort(), expectedPatients: [keep.patientId, patientId].sort(),
        snapshots: patient.snapshots.map(row => row.snapshotId).sort(), expectedSnapshots: [...importedIds, ...(localVisit ? [localVisit.snapshotId] : [])].sort(),
        exported: importedContent(exported.snapshots, exported.patientNotes), restored: importedContent(patient.snapshots, notes),
        notes: notes.map(row => row.id).sort(), expectedNotes: [importedNote.id, ...(localNote ? [localNote.id] : [])].sort(),
      };
    }, merge);
    expect(result.writes).toBe(2);
    expect(result.failed).toBe(true);
    expect(result.afterFailure).toEqual(result.before);
    expect(result.retried).toMatchObject({ isNew: !merge, addedSnapshots: 2 });
    expect(result.bindings).toEqual([result.incomingIds, result.incomingIds]);
    expect(result.patientIds).toEqual(result.expectedPatients);
    expect(result.snapshots).toEqual(result.expectedSnapshots);
    expect(result.notes).toEqual(result.expectedNotes);
    expect(result.exported).toEqual({ weights: [41, 42], body: 'Fikcyjna treść.' });
    expect(result.restored).toEqual(result.exported);
  });
}
