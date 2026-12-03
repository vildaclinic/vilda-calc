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

it('retries safely after an interrupted cursor write and keeps each local profile’s cursor separate', async () => {
  const {reader,frame,card} = await fixture();
  const storage = reader.win.localStorage;
  const key = 'vilda-sync-cursor-v2:0:'+reader.slotId+':'+encodeURIComponent(reader.konto.userId);
  storage.setItem('vilda-sync-cursor-v2:0:'+reader.slotId+':'+randomUUID(),'23');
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

it('applies compatible unbound V1 changes without trusting a duplicate hint', async () => {
  const {writer,reader,card} = await fixture();
  const encrypted = await writer.vault.buildPatientDelta(card.patientId);
  const result = await reader.vault._eventLog.applyEncryptedEvent(encrypted,{slotId:reader.slotId,epoch:0,eid:randomUUID(),own:true});
  expect(result.status).toBe('applied');
  expect((await reader.vault.getPatient(card.patientId)).snapshots).toHaveLength(1);
});
