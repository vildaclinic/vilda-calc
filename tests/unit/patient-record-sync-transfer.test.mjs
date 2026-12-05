import {webcrypto} from 'node:crypto';
import {afterEach,expect,it,vi} from 'vitest';
import {utworzAtrapeWorkera} from '../support/atrapa-workera-sync.mjs';
import {utworzUrzadzenie,sprzatnijUrzadzenia} from '../support/urzadzenie-sync.mjs';
import {utworzIndexedDB,AtrapaIDBKeyRange} from '../support/atrapa-indexeddb.mjs';

afterEach(async()=>{
  try { await sprzatnijUrzadzenia(); } finally { vi.unstubAllGlobals(); }
});
async function devices() {
  vi.stubGlobal('IDBKeyRange',AtrapaIDBKeyRange);
  const options={atrapa:utworzAtrapeWorkera({tryb:'v37a'}),dodatki:{crypto:webcrypto}};
  const writer=await utworzUrzadzenie({...options,nazwa:'dotychczasowe',indexedDB:utworzIndexedDB()});
  const reader=await utworzUrzadzenie({...options,nazwa:'nowe',zBlizniaka:writer,indexedDB:utworzIndexedDB()});
  return {options,writer,reader};
}

it('przenosi kartę i wizytę w podpisanej pełnej kopii na drugi profil tego samego konta',async()=>{
  const {writer,reader}=await devices();
  const first=await writer.zapiszKarte(1), original=await writer.vault.getPatient(first.patientId);
  const full=await writer.vault.exportSyncPayload();
  expect(full.patientRecordProof).toMatchObject({version:1,kind:'full',mac:expect.stringMatching(/^.{44}$/)});
  await writer.sync.syncPush();
  expect((await reader.sync.syncPull({pierwszePobranie:true})).action).toBe('merged');
  const copy=await reader.vault.getPatient(first.patientId);
  expect(copy.snapshots[0].payload.visit).toEqual(original.snapshots[0].payload.visit);
  expect(copy.snapshots[0].snapshotId).toBe(original.snapshots[0].snapshotId);
});

it('stara pełna kopia wymaga zgodnych lokalnych przypisań; nowy profil zachowuje swoją oczekującą kartę do czasu aktualizacji nadawcy',async()=>{
  const {writer,reader,options}=await devices();
  const first=await writer.zapiszKarte(1);
  // Ten profil ma już lokalną kartę, ale nie ma potwierdzenia jej wersji z serwera.
  const returning=await utworzUrzadzenie({...options,nazwa:'wcześniejszy-odczyt',zBlizniaka:writer,indexedDB:utworzIndexedDB()});
  const pending=await reader.zapiszKarte(2);
  const current=writer.vault.exportSyncPayload;
  writer.vault.exportSyncPayload=async(...args)=>{
    const payload=await current(...args);
    delete payload.patientRecordProof; // Dotychczasowy format pełnej kopii.
    return payload;
  };
  await writer.sync.syncPush(); writer.vault.exportSyncPayload=current;
  expect((await returning.sync.syncPull({pierwszePobranie:true})).action).toBe('merged');
  await expect(reader.sync.syncPull({pierwszePobranie:true})).rejects.toMatchObject({code:'PATIENT_RECORD_UPDATE_REQUIRED'});
  expect(await reader.vault.getPatient(first.patientId)).toBeNull();
  expect((await reader.vault.getPatient(pending.patientId)).patientId).toBe(pending.patientId);
  await writer.sync.syncPull();
  await writer.sync.syncPush();
  await reader.sync.syncPull({pierwszePobranie:true});
  for (const id of [first.patientId,pending.patientId]) expect((await reader.vault.getPatient(id)).patientId).toBe(id);
});

it('nie stosuje nagrobka dawnego formatu przed potwierdzeniem źródła, a przyjmuje go po publikacji z bieżącej aplikacji',async()=>{
  const {writer,reader}=await devices();
  const first=await writer.zapiszKarte(1);
  await reader.vault.mergeSyncPayload(await writer.vault.exportSyncPayload());
  expect(await writer.vault.buildTombstoneDelta(first.patientId,new Date().toISOString())).toBeNull();
  await writer.vault.removePatient(first.patientId);
  const latest=await writer.vault.exportSyncPayload();
  expect(latest.tombstones.map(row=>row.patientId)).toContain(first.patientId);
  const {patientRecordProof,...legacy}=latest;
  await expect(reader.vault.mergeSyncPayload(legacy)).rejects.toMatchObject({code:'PATIENT_RECORD_UPDATE_REQUIRED'});
  expect((await reader.vault.getPatient(first.patientId)).snapshots).toHaveLength(1);
  await reader.vault.mergeSyncPayload(latest);
  expect(await reader.vault.getPatient(first.patientId)).toBeNull();
});

it('V4 zatwierdza pełną kartę po sprawdzeniu wersji i świadectwa; sam aktualny numer nie wystarcza do zmiany starszego formatu',async()=>{
  const {writer,reader}=await devices();
  const api=reader.win.VildaEpochSync, slot='d'.repeat(64), bearer='f'.repeat(64);
  const key=await webcrypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  let packet,head,floor=null,applied=null;
  reader.vault.getEpochSyncContext=async()=>({slotId:slot,epoch:1,syncEncKey:key,deviceCapability:bearer,
    assertCurrent(){},readCheckpoint:async()=>({floor,applied}),pinCheckpoint:async h=>{floor=h;},markApplied:async h=>{applied=h;}});
  reader.win.fetch=async(url,request)=>{
    expect(request.headers.Authorization).toBe('Bearer '+bearer);
    const parsed=new URL(url);
    if (parsed.pathname.endsWith('/state')) return Response.json({...head,recoveryRecipients:[]});
    expect(parsed.pathname.endsWith('/blob')).toBe(true);
    expect(parsed.searchParams.get('digest')).toBe(head.digest);
    return new Response(packet.bytes);
  };
  async function publish(sequence,old) {
    const payload=await writer.vault.exportSyncPayload({epochFullState:true});
    if (old) delete payload.patientRecordProof;
    packet=await api.seal(slot,1,sequence,key,payload);
    head={protocol:4,slotId:slot,epoch:1,sequence,digest:packet.digest};
  }
  const first=await writer.zapiszKarte(1);
  await publish(1,false);
  await api.run(reader.vault,'pull',()=>{});
  expect((await reader.vault.getPatient(first.patientId)).snapshots).toHaveLength(1);
  const second=await writer.zapiszKarte(2);
  await publish(2,true);
  await expect(api.run(reader.vault,'pull',()=>{})).rejects.toMatchObject({code:'PATIENT_RECORD_UPDATE_REQUIRED'});
  expect(applied.sequence).toBe(1);
  expect(await reader.vault.getPatient(second.patientId)).toBeNull();
  await publish(3,false);
  await api.run(reader.vault,'pull',()=>{});
  expect(applied.sequence).toBe(3);
  expect((await reader.vault.getPatient(second.patientId)).snapshots).toHaveLength(1);
});

it('wiąże samodzielną rewizję nazwiska z kartą także w delcie i dzienniku',async()=>{
  const {writer,reader}=await devices();
  writer.win.__VILDA_HOME_GABINET_PREVIEW__=reader.win.__VILDA_HOME_GABINET_PREVIEW__=true;
  const {patientId}=await writer.zapiszKarte(1);
  await reader.vault.mergeSyncPayload(await writer.vault.exportSyncPayload());
  const prior=(await writer.vault.getPatient(patientId)).profile;
  const data=structuredClone(prior.data); data.user.lastName='Fikcyjna aktualizacja';
  await writer.vault.savePatientProfile({patientId,expectedRevisionId:prior.revisionId,data});
  const full=await writer.vault.exportSyncPayload();
  const note=full.patientNotes.find(row=>row.id.startsWith('prf-'));
  expect(note.patientId).toBe(patientId);
  expect(await writer.vault.buildNoteTombstoneDelta(note.id,new Date().toISOString())).toBeNull();
  await expect(reader.vault.mergeSyncPayload({patientNotes:[note]})).rejects.toMatchObject({code:'PATIENT_RECORD_UPDATE_REQUIRED'});
  expect((await reader.vault.getPatient(patientId)).profile.data.user.lastName).toBe(prior.data.user.lastName);
  const event=await writer.vault._eventLog.buildPatientNoteEvent(note.id,'abcdefgh');
  expect(event.patientRecordProof).toMatchObject({kind:'event',version:1});
  const packet=await writer.vault.buildNoteDelta(note.id), material=await reader.vault.getSyncMaterial();
  expect((await writer.vault.decryptPayloadForCurrentUser(packet.iv,packet.data)).patientRecordProof).toMatchObject({kind:'delta'});
  await reader.vault.applyEncryptedDelta(packet,{slotId:material.slotId,epoch:0,eid:packet.eid});
  expect((await reader.vault.getPatient(patientId)).profile.data.user.lastName).toBe(data.user.lastName);
  await writer.vault.removePatient(patientId);
  const tomb=await writer.vault._eventLog.buildPatientNoteTombstoneEvent(note.id,'abcdefgh');
  expect(tomb.patientRecordProof).toMatchObject({kind:'event',version:1});
  await expect(reader.vault.mergeSyncPayload({patientNoteTombstones:tomb.patientNoteTombstones})).rejects.toMatchObject({code:'PATIENT_RECORD_UPDATE_REQUIRED'});
});
