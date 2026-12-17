import { expect, test } from '@playwright/test';
import { careSyncPair } from '../support/care-plans-sync-fixture.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { homeRolloutServer } from '../support/home-rollout-server.mjs';

test('PR 1 i Gabinet wymieniają dokument wizyty i oba nazwiska tej samej osoby', async ({browser, baseURL}) => {
  test.setTimeout(180_000);
  const previous = await homeRolloutServer();
  const context = await browser.newContext({baseURL: previous.url, serviceWorkers: 'block'});
  try {
    const page = await context.newPage();
    // The old release cannot prove the ownership of a patient's versions.
    // Keep an isolated copy of the source profile for the upgrade. The
    // original device stays on PR 1 for the read and 428 checks below.
    const devices = await careSyncPair({page, context, browser, baseURL, beforeFirstPull: async ({
      desktop, phone, patientId, cloud, password,
    }) => {
      const first = await desktop.evaluate(id => window.VildaVault.getPatient(id), patientId);
      const oldEtag = cloud.etag;
      const read = await phone.evaluate(() => window.VildaSync.syncPull().then(() => null, error => error.code));
      expect(read).toBe('PATIENT_RECORD_UPDATE_REQUIRED');
      expect(await phone.evaluate(() => window.VildaVault.listPatients({strict: true}))).toEqual([]);
      expect(await desktop.evaluate(id => window.VildaVault.getPatient(id), patientId)).toEqual(first);
      expect(cloud.etag).toBe(oldEtag);

      const userId = await desktop.evaluate(() => window.VildaVault.getCurrentUser().userId);
      const upgraded = await browser.newContext({baseURL: previous.url, serviceWorkers: 'block',
        storageState: await context.storageState({indexedDB: true})});
      previous.deployCurrent();
      try {
        await cloud.attach(upgraded);
        const source = await upgraded.newPage();
        await source.goto('/index.html', {waitUntil: 'load'});
        await source.waitForFunction(() => window.VildaAuthUI?.isBootReady());
        await source.evaluate(({userId,password}) => window.VildaVault.unlockUser(userId,password), {userId,password});
        await source.reload({waitUntil:'load'});
        await readyForPatient(source,{entitlementFromServer:true});
        await source.evaluate(() => window.VildaSync.syncPull());
        expect((await source.evaluate(() => window.VildaSync.syncPush())).action).toBe('uploaded');
        expect(cloud.etag).not.toBe(oldEtag);
      } finally {
        await upgraded.close();
        previous.deployPrevious();
      }
    }});
    const {desktop, phone, patientId} = devices;
    try {
      const oldRecord = await desktop.evaluate(id => window.VildaVault.getPatient(id), patientId);
      const newRecord = await phone.evaluate(id => window.VildaVault.getPatient(id), patientId);
      expect(oldRecord.profile ?? null).toBeNull();
      expect(newRecord.profile.status).toBe('legacy');
      // The sender's local change sequence is specific to that device.
      const sharedSnapshots = record => record.snapshots.map(snapshot => {
        const shared = {...snapshot};
        delete shared.seq;
        return shared;
      });
      expect(sharedSnapshots(newRecord)).toEqual(sharedSnapshots(oldRecord));
      const saved = await phone.evaluate(async id => {
        const vault = window.VildaVault;
        const {profile} = await vault.getPatient(id);
        const data = structuredClone(profile.data);
        data.user.lastName = 'Fikcyjna Kartoteka';
        const revision = await vault.savePatientProfile({patientId: id, expectedRevisionId: profile.revisionId, data});
        const [visit] = await vault.getPatientVisits(id);
        const note = await vault.savePatientNoteOnce({
          id: 'e2e-' + crypto.randomUUID(), patientId: id, category: 'wynik-badania',
          title: 'Fikcyjny opis z telefonu', body: 'Dane syntetyczne do próby synchronizacji.',
          visitContext: {version: 1, visitId: visit.visitId, clinicalDateISO: visit.clinicalDateISO},
        }, {requireActiveVisit: true, isCurrent: () => true});
        return {revisionId: revision.revisionId, noteId: note.id, visitId: visit.visitId};
      }, patientId);
      await phone.evaluate(() => window.VildaSync.syncPush());
      await desktop.evaluate(() => window.VildaSync.syncPull());
      const previousReads = await desktop.evaluate(async ({patientId, noteId}) => ({
        note: await window.VildaVault.getPatientNote(noteId),
        notes: (await window.VildaVault.listPatientNotesForPatient(patientId)).map(note => note.id),
      }), {patientId, noteId: saved.noteId});
      expect(previousReads.note).toMatchObject({patientId, visitContext: {visitId: saved.visitId}});
      expect(previousReads.notes).toContain(saved.noteId);
      expect(previousReads.notes).not.toContain(saved.revisionId);

      const identity = await desktop.evaluate(async () => ({
        userId: window.VildaVault.getCurrentUser().userId, slotId: (await window.VildaVault.getSyncMaterial()).slotId,
      }));
      const anchoredEtag = devices.cloud.etag;
      const denied = await desktop.evaluate(async id => {
        const vault = window.VildaVault;
        await vault.savePatient({
          name: 'Fikcyjna Wizyta Alicja', user: {firstName: 'Alicja', lastName: 'Fikcyjna Wizyta', sex: 'F', age: 12, height: 156, weight: 45},
        }, {patientId: id, dedup: false});
        try { await window.VildaSync.syncPush(); }
        catch (error) { return { code:error.code, status:error.httpStatus }; }
      }, patientId);
      expect(denied).toEqual({code:'UPLOAD_FAILED',status:428});
      expect(devices.cloud.etag).toBe(anchoredEtag);
      const localWeights = (page,id) => page.evaluate(async patientId =>
        (await window.VildaVault.getPatient(patientId)).snapshots.map(row => row.payload.user.weight),id);
      expect(await localWeights(desktop,patientId)).toEqual(expect.arrayContaining([44,45]));

      previous.deployCurrent();
      await desktop.reload({waitUntil:'load'});
      await readyForPatient(desktop,{entitlementFromServer:true});
      expect(await desktop.evaluate(async () => ({
        userId: window.VildaVault.getCurrentUser().userId, slotId: (await window.VildaVault.getSyncMaterial()).slotId,
      }))).toEqual(identity);
      await desktop.evaluate(() => window.VildaSync.syncPull());
      expect(await localWeights(desktop,patientId)).toEqual(expect.arrayContaining([44,45]));
      expect((await desktop.evaluate(() => window.VildaSync.syncPush())).action).toBe('uploaded');
      await phone.evaluate(() => window.VildaSync.syncPull());
      const after = await phone.evaluate(async id => {
        const vault = window.VildaVault;
        const {profile, snapshots} = await vault.getPatient(id);
        const row = (await vault.listPatients({strict: true})).find(patient => patient.patientId === id);
        return {revisionId: profile.revisionId, directory: row.header, weights: snapshots.map(s => s.payload.user.weight)};
      }, patientId);
      expect(after.revisionId).toBe(saved.revisionId);
      expect(after.directory).toMatchObject({name: 'Fikcyjna Kartoteka Alicja', visitHeaderName: 'Fikcyjna Wizyta Alicja'});
      expect(after.weights).toEqual(expect.arrayContaining([44, 45]));
    } finally {
      await devices.close();
    }
  } finally {
    await context.close();
    await previous.close();
  }
});
