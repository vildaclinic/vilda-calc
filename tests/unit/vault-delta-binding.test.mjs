import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { sprzatnijUrzadzenia, utworzUrzadzenie } from '../support/urzadzenie-sync.mjs';
import { expectedTestEvent } from '../support/bound-legacy-event.mjs';
import { utworzIndexedDB, AtrapaIDBKeyRange } from '../support/atrapa-indexeddb.mjs';

afterEach(async () => {
  try { await sprzatnijUrzadzenia(); } finally { vi.unstubAllGlobals(); }
});

async function pair() {
  vi.stubGlobal('IDBKeyRange', AtrapaIDBKeyRange);
  const options = {atrapa:utworzAtrapeWorkera({tryb:'v37a'}),dodatki:{crypto:webcrypto}};
  const writer = await utworzUrzadzenie({...options,nazwa:'sender',indexedDB:utworzIndexedDB()});
  const reader = await utworzUrzadzenie({...options,nazwa:'reader',zBlizniaka:writer});
  const card = await writer.zapiszKarte(1);
  const packet = await writer.vault.buildPatientDelta(card.patientId);
  const expected = await expectedTestEvent(writer.vault,packet.eid);
  return {writer,reader,card,packet,expected};
}

it('wystawia identyfikator razem z zaszyfrowaną kartą i sprawdza go w obydwu wejściach sejfu', async () => {
  const {writer,reader,card,packet,expected}=await pair();
  const plain=await writer.vault.decryptPayloadForCurrentUser(packet.iv,packet.data);
  expect(plain.eventBinding).toEqual({version:1,...expected});
  expect(packet.eid).toMatch(/^[a-f0-9-]{36}$/);
  expect((await writer.vault.buildPatientDelta(card.patientId)).eid).not.toBe(packet.eid);
  expect(await reader.vault.applyEncryptedDelta(packet)).toBeNull();
  expect(await reader.vault._eventLog.applyEncryptedEvent(packet)).toEqual({status:'unreadable',reason:'identity'});
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
  expect(await reader.vault.applyEncryptedDelta(packet,expected)).toMatchObject({addedPatientCount:1});
  expect((await reader.vault._eventLog.applyEncryptedEvent(packet,expected)).status).toBe('applied');
  expect((await reader.vault.getPatient(card.patientId)).snapshots).toHaveLength(1);
});

it('po przejściu na nową epokę zapis i echo z epoki zerowej są niedostępne również po odblokowaniu',async()=>{
  const {reader,packet,expected,card}=await pair();
  await reader.vault.requireSyncEpoch();
  await reader.zablokuj();
  await reader.odblokuj();
  expect(reader.vault.epochSyncRequired()).toBe(true);
  for (const own of [false,true]) {
    expect(await reader.vault.applyEncryptedDelta(packet,{...expected,own})).toBeNull();
    expect(await reader.vault._eventLog.applyEncryptedEvent(packet,{...expected,own})).toEqual({status:'unreadable',reason:'identity'});
  }
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
});

it('dane sprzed wiązania nie zmieniają kartoteki po wyczyszczeniu lokalnego nagrobka',async()=>{
  const {reader,writer,packet,expected,card}=await pair();
  await reader.vault.applyEncryptedDelta(packet,expected);
  await reader.vault.removePatient(card.patientId);
  expect((await reader.adapter.listTombstonesForUser(reader.konto.userId)).map(row=>row.patientId)).toContain(card.patientId);
  await reader.adapter.removeTombstoneForUser(reader.konto.userId,card.patientId);
  expect(await reader.adapter.listTombstonesForUser(reader.konto.userId)).toEqual([]);
  const exported=await writer.vault.exportSyncPayload();
  const old=await writer.vault.encryptPayloadForCurrentUser({schemaVersion:exported.schemaVersion,patients:exported.patients});
  expect(await reader.vault._eventLog.applyEncryptedEvent(old,expected)).toEqual({status:'unreadable',reason:'identity'});
  expect(await reader.vault.applyEncryptedDelta(old,expected)).toBeNull();
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
});

it('zgoda na przejście obejmuje tylko źródłowy slot i wygasa wraz z zakończeniem migracji',async()=>{
  const {reader,writer,packet,expected,card}=await pair();
  const vault=reader.vault,password=reader.konto.haslo;
  const {recoveryCode}=await vault.prepareSyncEpoch(password);
  const draft=await vault.beginSyncEpochTransition(password,recoveryCode);
  expect(await vault.applyEncryptedDelta(packet,expected)).toBeNull();
  expect(await draft.applyLegacySourceEvent(packet,{...expected,slotId:draft.slotId})).toEqual({status:'unreadable',reason:'identity'});
  expect(await draft.applyLegacySourceEvent(packet,expected)).toMatchObject({status:'applied',result:{addedPatientCount:1}});
  expect(await vault.getPatient(card.patientId)).toBeTruthy();

  const head={protocol:4,slotId:draft.slotId,epoch:1,sequence:1,digest:'c'.repeat(64)};
  await draft.stageSubmission({bytes:new Uint8Array([5]),sequence:1,digest:head.digest,sourceEtag:'none',sourceHead:0});
  await draft.commit(head);
  const grant=await vault.getEpochSyncContext({forTransport:true});
  expect(grant.retirement.sourceSlotId).toBe(expected.slotId);
  const later=await writer.zapiszKarte(2), additional=await writer.vault.buildPatientDelta(later.patientId);
  const entry=await expectedTestEvent(writer.vault,additional.eid);
  await expect(draft.applyLegacySourceEvent(additional,entry)).rejects.toBeTruthy();
  expect(await vault._eventLog.applyEncryptedEvent(additional,entry)).toEqual({status:'unreadable',reason:'identity'});
  expect(await grant.applyLegacySourceEvent(additional,entry)).toMatchObject({status:'applied',result:{addedPatientCount:1}});
  const other=await writer.zapiszKarte(3), interrupted=await writer.vault.buildPatientDelta(other.patientId);
  const oldEntry=await expectedTestEvent(writer.vault,interrupted.eid);
  reader.magazyn.po('listPatientsForUser',async()=>{ await reader.zablokuj(); await reader.odblokuj(); });
  expect(await grant.applyLegacySourceEvent(interrupted,oldEntry)).toEqual({status:'session-changed'});
  expect(await vault.getPatient(other.patientId)).toBeNull();
  const resumed=await vault.getEpochSyncContext({forTransport:true});
  await resumed.finishRetirement();
  expect((await vault.getEpochSyncContext({forTransport:true})).applyLegacySourceEvent).toBeUndefined();
  await expect(resumed.applyLegacySourceEvent(additional,entry)).rejects.toMatchObject({code:'SYNC_EPOCH_CHANGED'});
  await expect(grant.applyLegacySourceEvent(additional,entry)).rejects.toMatchObject({code:'SESSION_CHANGED'});
});

it('po rotacji źródłowego SIS ponownie sprawdza własny slot także przy prawidłowym kluczu do danych',async()=>{
  const {reader,expected,packet,card}=await pair();
  reader.sync.inspectTemplateLibraryAuthority=async()=>({slotId:expected.slotId,initialized:false,epoch:0,eventsStored:0,bytesStored:0});
  expect(await reader.vault._eventLog.applyEncryptedEvent(packet,{...expected,own:true})).toMatchObject({status:'verified-echo'});
  await reader.vault.rotateSyncIdentity(reader.konto.haslo);
  expect((await reader.vault.getSyncMaterial()).slotId).not.toBe(expected.slotId);
  expect((await reader.vault.decryptPayloadForCurrentUser(packet.iv,packet.data)).patients[0].patientId).toBe(card.patientId);
  expect(await reader.vault.applyEncryptedDelta(packet,expected)).toBeNull();
  expect(await reader.vault._eventLog.applyEncryptedEvent(packet,{...expected,own:true})).toEqual({status:'unreadable',reason:'identity'});
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
});
