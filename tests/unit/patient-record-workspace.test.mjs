import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';
import { okno } from './sesja-zapisu-uprzaz.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../runtime/clinical-workspace-v1/manifest.json', import.meta.url)));
const base = '../../runtime/clinical-workspace-v1/' + manifest.moduleTreeSHA256.slice(0, 12) + '/client/';
const codec = await import(new URL(base + 'patient-clinical-workspace-source/index.mjs', import.meta.url));
const patientId = 'fictional-card', snapshotId = 'fictional-visit-row';
const header = { name:'Fikcyjna karta' };
const visit = { visit:{version:1,patientId,visitId:'a1a1a1a1-0000-4000-8000-000000000001'},user:{weight:24} };
const identity = {version:1,visitId:visit.visit.visitId};
const revisionId = 'prf-01010101-0000-4000-8000-000000000001';
const profile = {title:'Profil fikcyjny',profileContext:{schemaVersion:1,kind:'patient-profile',parents:[],revisionId}};

it('captures, reopens and reprojects native headers, visits, trash and shadows with their exact clinical record identity', async () => {
  const win = okno({krypto:false,skrypty:['vilda_crypto.js','vilda_patient_record_crypto.js']}).win;
  const keys = win.VildaCrypto.generateMasterKeyBytes();
  const source = await win.VildaPatientRecordCrypto.forAccount(keys, () => {});
  const destination = await win.VildaPatientRecordCrypto.forAccount(keys.slice(), () => {});
  const inTrash = 'fictional-trash-row', shadowId = 'fictional-shadow-row';
  const shadow = await source.sealSnapshot(patientId, shadowId, visit);
  const rows = {
    patientNotes: [{key:revisionId,value:{id:revisionId,patientId,bodyCipher:await source.sealProfileNote(patientId,revisionId,profile)}}],
    patients: [{key:patientId,value:{patientId,headerCipher:await source.sealHeader(patientId, header)}}],
    snapshots: [{key:snapshotId,value:{patientId,snapshotId,payloadCipher:await source.sealSnapshot(patientId, snapshotId, visit)}}]
  };
  const image = {
    accountBinding:'1'.repeat(64), databaseVersion:6,
    stores:codec.STORES.map(name => ({name,records:rows[name] || []})),
    shadows:[{key:'cien:' + shadow.iv,value:{id:'cien:' + shadow.iv,key:shadow.iv,patientId,snapshotId:shadowId,od:'2026-01-01',c:shadow}}],
    clinicalMeta:{key:'singleton',value:{snapshotTombstones:[
      {patientId,snapshotId:inTrash,payloadCipher:await source.sealSnapshot(patientId,inTrash,visit),
        visitCipher:await source.sealVisitIdentity(patientId,inTrash,identity)},
      {patientId,snapshotId:shadowId,Bpk:{t:{c:{iv:shadow.iv,cien:1}}}}
    ]}}
  };
  const decrypt = (iv,data,record) => {
    const cipher = {iv,data};
    if (record.kind === 'profile-note') return source.openProfileNote(record.patientId,record.snapshotId,cipher);
    if (record.kind === 'header') return source.openHeader(record.patientId,cipher);
    if (record.kind === 'visit-identity') return source.openVisitIdentity(record.patientId,record.snapshotId,cipher);
    return source.openSnapshot(record.patientId,record.snapshotId,cipher);
  };
  const encrypt = (plain,record) => {
    if (record.kind === 'profile-note') return destination.sealProfileNote(record.patientId,record.snapshotId,plain);
    if (record.kind === 'header') return destination.sealHeader(record.patientId,plain);
    if (record.kind === 'visit-identity') return destination.sealVisitIdentity(record.patientId,record.snapshotId,plain);
    return destination.sealSnapshot(record.patientId,record.snapshotId,plain);
  };
  const packed = await codec.captureWorkspaceSource({readNativeImage:async () => image,decrypt,assertCurrent() {}});
  const reopened = await codec.createWorkspaceSource(await codec.verifyWorkspaceSource(packed));
  const next = await codec.reprojectWorkspaceSource(reopened,{encrypt,assertCurrent() {}});
  const row = store => next.stores.find(item => item.name === store).records[0].value;
  expect(await destination.openProfileNote(patientId,revisionId,row('patientNotes').bodyCipher)).toEqual(profile);
  expect(await destination.openHeader(patientId,row('patients').headerCipher)).toEqual(header);
  expect(await destination.openSnapshot(patientId,snapshotId,row('snapshots').payloadCipher)).toEqual(visit);
  const [trash, detached] = next.clinicalMeta.value.snapshotTombstones;
  expect(await destination.openSnapshot(patientId,inTrash,trash.payloadCipher)).toEqual(visit);
  expect(await destination.openVisitIdentity(patientId,inTrash,trash.visitCipher)).toEqual(identity);
  expect(detached.Bpk.t.c).toEqual({iv:next.shadows[0].value.key,cien:1});
  expect(await destination.openSnapshot(patientId,shadowId,next.shadows[0].value.c)).toEqual(visit);
  const recaptured = await codec.captureWorkspaceSource({readNativeImage:async () => nextImage(next),decrypt,assertCurrent() {}});
  const initialDigest = await codec.workspaceDigests(await codec.verifyWorkspaceSource(packed));
  const nextDigest = await codec.workspaceDigests(await codec.verifyWorkspaceSource(recaptured));
  expect(nextDigest.operationalDigest).toEqual(initialDigest.operationalDigest);
});

function nextImage({accountBinding,databaseVersion,stores,shadows,clinicalMeta}) {
  return {accountBinding,databaseVersion,stores,shadows,clinicalMeta};
}

it.each([
  [5, [], true],
  [6, ['patientRecordHistory'], true],
  [6, [], false],
  [6, ['patientRecordHistory','unknownStore'], false],
  [7, ['patientRecordHistory'], false],
])('captures only the clinical tables from supported native schema %i with stores %j', async (version, extra, supported) => {
  const {readNativeWorkspaceImage} = await import(new URL(base + 'patient-clinical-workspace-native/capture.mjs', import.meta.url));
  const {STORE_KEYS} = await import(new URL(base + 'patient-clinical-workspace-native/adapter.mjs', import.meta.url));
  const accountId = 'c'.repeat(32), name = 'vilda_user_' + accountId;
  const log = [], indexedDB = utworzIndexedDB({log});
  await new Promise((resolve, reject) => {
    const open = indexedDB.open(name, version);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => {
      const db = open.result;
      const meta = db.createObjectStore('meta', {keyPath:'id'});
      meta.put({id:'singleton',userId:accountId,schemaVersion:2,userPreferences:{wlsched:{value:'fictional'}}});
      for (const [table, keyPath] of Object.entries(STORE_KEYS)) {
        const store = db.createObjectStore(table,{keyPath});
        if (table === 'snapshots' || table === 'patientNotes') store.createIndex('byPatient','patientId');
        if (table === 'patients') store.put({patientId:'fictional-chart'});
      }
      for (const table of extra) db.createObjectStore(table).put({privateMarker:'fictional-local-only'}, 'accepted');
    };
    open.onsuccess = () => { open.result.close(); resolve(); };
  });
  log.length = 0;
  const capture = readNativeWorkspaceImage({indexedDB,name,accountId,accountBinding:'f'.repeat(64),
    assertCurrent() {},registerCleanup:() => () => {}});
  if (!supported) { await expect(capture).rejects.toMatchObject({code:'CLINICAL_NATIVE_UNSUPPORTED'}); return; }
  const image = await capture;
  expect(image.databaseVersion).toBe(version);
  expect(image.stores.map(store => store.name)).toEqual(Object.keys(STORE_KEYS).sort());
  expect(image.stores.find(store => store.name === 'patients').records).toEqual([{key:'fictional-chart',value:{patientId:'fictional-chart'}}]);
  expect(image.clinicalMeta.value.userPreferences).toEqual({wlsched:{value:'fictional'}});
  expect(JSON.stringify(image)).not.toContain('fictional-local-only');
  expect(JSON.stringify(log)).not.toContain('patientRecordHistory');
});
