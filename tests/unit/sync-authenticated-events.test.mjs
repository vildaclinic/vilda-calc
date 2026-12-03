import { randomUUID, webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { cisza, sprzatnijUrzadzenia, utworzUrzadzenie } from '../support/urzadzenie-sync.mjs';
import { AtrapaIDBKeyRange, utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(async () => {
  try { await sprzatnijUrzadzenia(); } finally { vi.unstubAllGlobals(); }
});

async function fixture() {
  vi.stubGlobal('IDBKeyRange', AtrapaIDBKeyRange);
  const atrapa = utworzAtrapeWorkera({ tryb:'v37a', eventsEnabled:true });
  const options = { atrapa, magazynSejfu:'natywny', dodatki:{crypto:webcrypto} };
  const writer = await utworzUrzadzenie({...options, nazwa:'A', indexedDB:utworzIndexedDB()});
  expect((await writer.sync.syncPush()).action).toBe('registered');
  await cisza([writer]);
  const reader = await utworzUrzadzenie({...options, nazwa:'B', zBlizniaka:writer});
  for (const device of [writer,reader]) {
    device.win.localStorage.setItem('vilda-event-log-v1','1');
    await device.sync.detectApi();
  }
  const card = await writer.zapiszKarte(1);
  const log = writer.vault._eventLog;
  await log.emissionsSettled();
  const taken = await log.outboxTake();
  const row = taken.wiersze[0];
  expect(row).toBeDefined();
  const ack = await writer.sync.pushEvents([{eid:row.eid,...row.env}]);
  expect(ack.ok).toBe(true);
  await log.outboxAccept([row.eid]);
  return {writer,reader,card,frame:{eid:row.eid,seq:ack.accepted[0].seq,payload:row.env}};
}

it('authenticates the submitted event, slot and epoch before a merge or echo acknowledgement', async () => {
  const {writer,reader,frame,card} = await fixture();
  const expected = {slotId:reader.slotId,epoch:0,eid:frame.eid};
  for (const change of [{eid:randomUUID()},{slotId:'0'.repeat(64)},{epoch:1}]) {
    const status = await reader.vault._eventLog.applyEncryptedEvent(frame.payload,{...expected,...change});
    expect(status).toEqual({status:'unreadable',reason:'identity'});
  }
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
  const own = await writer.sync.applyRealtimeFrame(frame);
  expect(own).toMatchObject({ok:true,status:'wlasne',kursor:true,zmiana:false});
  expect(writer.sync.getChangesCursor(writer.slotId)).toBe(1);

  const unrelated = {...frame,eid:randomUUID()};
  expect((await reader.sync.applyRealtimeFrame(unrelated)).ok).toBe(false);
  expect((await reader.sync.applyRealtimeFrame({...frame,seq:3})).ok).toBe(false);
  expect((await reader.sync.applyRealtimeFrame({...frame,stored:false})).ok).toBe(false);
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
  expect(await reader.sync.applyRealtimeFrame(frame)).toMatchObject({ok:true,status:'applied',kursor:true,zmiana:true});
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(1);
  expect(await reader.vault.getPatient(card.patientId)).toBeTruthy();
  expect((await reader.sync.applyRealtimeFrame(frame)).kursor).toBe(false);
});

it('ignores an old cursor, applies a contiguous page, and resumes after its committed prefix on restart', async () => {
  const {reader,frame} = await fixture();
  reader.win.localStorage.setItem('vilda-sync-cursor-v1:'+reader.slotId, '99');
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);
  await reader.sync.syncPull({czekajNaDrenaz:true});
  await cisza([reader]);
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  const restarted=await utworzUrzadzenie({atrapa:reader.atrapa, magazynSejfu:'natywny',
    nazwa:'reopened', zBlizniaka:reader,klon:'wszystko',dodatki:{crypto:webcrypto}});
  await restarted.sync.detectApi();
  expect(restarted.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  expect((await restarted.sync.applyRealtimeFrame(frame)).kursor).toBe(false);
});

it('uses only snapshot coverage to migrate a previously applied but unverified cursor', async () => {
  const {writer,reader,frame,card}=await fixture();
  const key='vilda-sync-cursor-v2:0:'+reader.slotId+':'+encodeURIComponent(reader.konto.userId);
  reader.win.localStorage.setItem(key,String(frame.seq));
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);
  expect(await reader.sync.applyRealtimeFrame(frame)).toMatchObject({ok:false,kursor:false});
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);

  await writer.sync.syncPull({czekajNaDrenaz:true});
  expect(writer.sync.getChangesCursor(writer.slotId)).toBe(frame.seq);
  await writer.sync.syncPush();
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(await reader.vault.getPatient(card.patientId)).toBeTruthy();
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  // Reopen with this full copy already verified but a missing new-format cursor.
  const cursor='vilda-sync-cursor-v3:0:'+reader.slotId+':'+encodeURIComponent(reader.konto.userId);
  reader.win.localStorage.removeItem(cursor);
  const reopened=await utworzUrzadzenie({atrapa:reader.atrapa,magazynSejfu:'natywny',nazwa:'migrated',
    zBlizniaka:reader,klon:'wszystko',dodatki:{crypto:webcrypto}});
  const merge=vi.spyOn(reopened.vault,'mergeSyncPayload');
  await reopened.sync.syncPull({czekajNaDrenaz:true});
  expect(reopened.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  expect(merge).not.toHaveBeenCalled();
});

it('retries safely after an interrupted cursor write and keeps each local profile’s cursor separate', async () => {
  const {reader,frame,card} = await fixture();
  const storage = reader.win.localStorage;
  const key = 'vilda-sync-cursor-v3:0:'+reader.slotId+':'+encodeURIComponent(reader.konto.userId);
  storage.setItem('vilda-sync-cursor-v3:0:'+reader.slotId+':'+randomUUID(),'23');
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);
  const original = storage.setItem.bind(storage);
  const write = vi.spyOn(storage,'setItem').mockImplementation((k,v) => {
    if (k===key) throw new DOMException('fixture interrupted','QuotaExceededError');
    return original(k,v);
  });
  const result = await reader.sync.applyRealtimeFrame(frame);
  expect(result.ok).toBe(false);
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(0);
  write.mockRestore();
  const beforeRetry = await reader.vault.getPatient(card.patientId);
  expect(beforeRetry.snapshots).toHaveLength(1);
  const reopened = await utworzUrzadzenie({atrapa:reader.atrapa, magazynSejfu:'natywny', nazwa:'retry',
    zBlizniaka:reader,klon:'wszystko',dodatki:{crypto:webcrypto}});
  await reopened.sync.detectApi();
  expect(await reopened.sync.applyRealtimeFrame(frame)).toMatchObject({ok:true,kursor:true});
  expect(reopened.sync.getChangesCursor(reader.slotId)).toBe(1);
  expect((await reopened.vault.getPatient(card.patientId)).snapshots).toEqual(beforeRetry.snapshots);
});

it('uses an authenticated full copy for a historical change without adopting its sequence', async () => {
  const {writer,reader,frame} = await fixture();
  await reader.sync.syncPull({czekajNaDrenaz:true});
  await writer.sync.syncPull({czekajNaDrenaz:true});
  const oldCard=await writer.zapiszKarte(2);
  const legacy=await writer.vault.encryptPayloadForCurrentUser(await writer.vault.exportSyncPayload());
  const old=writer.atrapa.dopisz({payload:legacy});
  const expected={slotId:reader.slotId,epoch:0,eid:randomUUID(),own:true};
  expect(await reader.vault._eventLog.applyEncryptedEvent(legacy,expected)).toEqual({status:'unreadable',reason:'identity'});
  const later=await writer.zapiszKarte(3);
  const delta=await writer.vault.buildPatientDelta(later.patientId);
  const sent=await writer.sync.pushEvents([{eid:delta.eid,iv:delta.iv,data:delta.data}]);
  expect(sent.accepted[0].seq).toBe(old.seq+1);
  const local=await reader.zapiszKarte(4);
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(await reader.vault.getPatient(oldCard.patientId)).toBeNull();
  expect(await reader.vault.getPatient(later.patientId)).toBeNull();
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);

  await writer.sync.syncPush();
  const recovery=await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(recovery.action).toBe('merged');
  for (const card of [local,oldCard,later]) expect(await reader.vault.getPatient(card.patientId)).toBeTruthy();
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  const reads=()=>reader.atrapa.zadania.filter(x=>x.urzadzenie==='B' && x.trasa==='blob').length;
  const before=reads();
  await reader.sync.syncPull({czekajNaDrenaz:true});
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(reads()).toBe(before);
});

it('keeps incremental data closed after a registration with earlier acknowledged events is wiped', async () => {
  const {writer,reader,frame} = await fixture();
  await reader.sync.syncPull({czekajNaDrenaz:true});
  await writer.sync.syncPull({czekajNaDrenaz:true});
  writer.atrapa.wipe(writer.slotId);
  const card=await writer.zapiszKarte(5);
  const delta=await writer.vault.buildPatientDelta(card.patientId);
  const sent=await writer.sync.pushEvents([{eid:delta.eid,iv:delta.iv,data:delta.data}]);
  const fresh={seq:sent.accepted[0].seq,eid:delta.eid,payload:delta};
  expect(await reader.sync.applyRealtimeFrame(fresh)).toMatchObject({ok:false,powod:'incarnation'});
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
  expect(await reader.vault.getPatient(card.patientId)).toBeNull();
  await writer.sync.syncPush();
  await reader.sync.syncPull({czekajNaDrenaz:true});
  expect(await reader.vault.getPatient(card.patientId)).toBeTruthy();
  expect(reader.sync.getChangesCursor(reader.slotId)).toBe(frame.seq);
});
