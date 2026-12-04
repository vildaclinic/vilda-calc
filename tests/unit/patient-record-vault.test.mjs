import { expect, it, vi } from 'vitest';
import { okno, HASLO_A, naglowek } from './sesja-zapisu-uprzaz.mjs';

async function device() {
  const {win}=okno({krypto:false});
  const vault=win.VildaVault, adapter=vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  const {userId}=await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  return {win,vault,adapter,userId,crypto:win.VildaPatientRecordCrypto};
}

it('opens both saved visits after relogin and keeps their IDs when updating a chart and merging patients',async()=>{
  const {vault,adapter,userId,crypto}=await device();
  const a=await vault.savePatient(naglowek(1),{dedup:false});
  const b=await vault.savePatient(naglowek(2),{dedup:false});
  const first=(await vault.getPatient(a.patientId)).snapshots[0].payload;
  const visitId=first.visit.visitId;
  first.name='Zmienione nazwisko fikcyjne';
  first.user.firstName='Zmienione';first.user.lastName='Nazwisko fikcyjne';
  await vault.updateSnapshotPayload(a.patientId,a.snapshotId,first);
  const header=await adapter.getPatientForUser(userId,a.patientId), history=await adapter.listSnapshotsForUser(userId,a.patientId);
  expect(crypto.format(header.headerCipher)).toBe(1);
  expect(crypto.format(history[0].payloadCipher)).toBe(1);
  vault.lock(); await vault.unlockUser(userId,HASLO_A);
  expect((await vault.getPatient(a.patientId)).snapshots[0].payload).toMatchObject({name:first.name,visit:{visitId,patientId:a.patientId}});
  await vault.mergePatients(a.patientId,b.patientId);
  expect(await vault.getPatient(a.patientId)).toBeNull();
  const combined=await vault.getPatient(b.patientId), moved=combined.snapshots.find(row=>row.snapshotId===a.snapshotId);
  expect(moved.payload.visit).toMatchObject({visitId,patientId:b.patientId});
  expect(combined.snapshots.map(row=>row.snapshotId)).toContain(b.snapshotId);
});

it('stops an ordinary chart read if its adapter returns the wrong patient record',async()=>{
  const {vault,adapter,userId}=await device();
  const first=await vault.savePatient(naglowek(1),{dedup:false});
  const second=await vault.savePatient(naglowek(2),{dedup:false});
  const read=adapter.getPatientForUser.bind(adapter);
  adapter.getPatientForUser=(id,patient)=>read(id,id===userId && patient===first.patientId ? second.patientId : patient);
  await expect(vault.getPatient(first.patientId)).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
  expect((await vault.getPatient(second.patientId)).patientId).toBe(second.patientId);
});

it('retains both charts when a prepared merge cannot commit and retries it once after reopening',async()=>{
  const {vault,adapter,userId}=await device();
  const first=await vault.savePatient(naglowek(1),{dedup:false});
  await vault.savePatient(naglowek(1,{masa:24}),{patientId:first.patientId,dedup:false});
  const target=await vault.savePatient(naglowek(2),{dedup:false});
  const sourceCard=await vault.getPatient(first.patientId), targetCard=await vault.getPatient(target.patientId);
  const note=await vault.savePatientNote({patientId:first.patientId,title:'Wpis fikcyjny',body:'Dane fikcyjne.',category:'inne'});
  const sourceNotes=await vault.listPatientNotesForPatient(first.patientId);
  const targetNotes=await vault.listPatientNotesForPatient(target.patientId);
  const apply=adapter.commitPatientImportForUser.bind(adapter);
  let rowsPrepared=false;
  adapter.commitPatientImportForUser=(id,plan)=>apply(id,plan,()=>{
    rowsPrepared=plan.rows.some(row=>row.store==='patients' && row.key===first.patientId && row.after===null) &&
      sourceCard.snapshots.every(snapshot=>plan.rows.some(row=>row.store==='snapshots' &&
        row.key===snapshot.snapshotId && row.after.patientId===target.patientId));
    throw new Error('Fikcyjna niedostępność magazynu');
  });
  await expect(vault.mergePatients(first.patientId,target.patientId)).rejects.toThrow('Fikcyjna niedostępność magazynu');
  expect(rowsPrepared).toBe(true);
  expect(await vault.getPatient(first.patientId)).toEqual(sourceCard);
  expect(await vault.getPatient(target.patientId)).toEqual(targetCard);
  expect(await vault.listPatientNotesForPatient(target.patientId)).toEqual(targetNotes);
  expect(await vault.listPatientNotesForPatient(first.patientId)).toEqual(sourceNotes);
  expect(await adapter.listTombstonesForUser(userId)).toEqual([]);

  vault.lock();
  adapter.commitPatientImportForUser=apply;
  const reopened=okno({krypto:false}).win.VildaVault;
  reopened.setStorageAdapter(adapter);
  await reopened.unlockUser(userId,HASLO_A);
  const result=await reopened.mergePatients(first.patientId,target.patientId);
  const merged=await reopened.getPatient(target.patientId);
  expect(merged.snapshots).toHaveLength(sourceCard.snapshots.length+targetCard.snapshots.length+1);
  expect(merged.snapshotCount).toBe(result.snapshotCount);
  for(const snapshot of sourceCard.snapshots){
    const transferred=merged.snapshots.find(item=>item.snapshotId===snapshot.snapshotId);
    const expected=structuredClone(snapshot.payload);
    expected.visit.patientId=target.patientId;
    // The W3 content checksum includes the authenticated visit owner.
    if(expected._pinnedState?.h)expected._pinnedState.h=expect.any(String);
    expect(transferred.payload).toEqual(expected);
  }
  expect((await reopened.listPatientNotesForPatient(target.patientId)).map(row=>row.id)).toContain(note.id);
  expect(await reopened.getPatient(first.patientId)).toBeNull();
  expect(await adapter.listTombstonesForUser(userId)).toEqual([expect.objectContaining({patientId:first.patientId})]);
});

it.each([[8,3,false],[10,10,true]])('retention after merging %i source and %i target versions follows the original target threshold',async(sourceSize,targetSize,startsOnMerge)=>{
  const {win,vault,adapter,userId}=await device();
  async function fill(id,size){
    const first=await vault.savePatient(naglowek(id),{dedup:false});
    for(let i=1;i<size;i++)await vault.savePatient(naglowek(id),{patientId:first.patientId,dedup:false});
    return first.patientId;
  }
  const source=await fill(1,sourceSize), target=await fill(2,targetSize);
  win.localStorage.removeItem('vildaRetention');
  const get=vi.spyOn(win.localStorage,'getItem');
  const computed=vi.spyOn(win.VildaRetention,'computeRetention');
  const total=sourceSize+targetSize+1;
  expect((await vault.mergePatients(source,target)).snapshotCount).toBe(total);
  expect((await adapter.getPatientForUser(userId,target)).snapshotCount).toBe(total);
  expect((await adapter.listSnapshotsForUser(userId,target)).length).toBe(total);
  expect(get.mock.calls.filter(([key])=>key==='vildaRetention')).toHaveLength(startsOnMerge?1:0);
  if(startsOnMerge)await vi.waitFor(()=>expect(computed).toHaveBeenCalledTimes(1));
  const next=await vault.savePatient(naglowek(2),{patientId:target,dedup:false});
  expect(next.snapshotCount).toBe(total+1);
  await vi.waitFor(()=>expect(computed).toHaveBeenCalledTimes(startsOnMerge?2:1));
  expect(computed.mock.lastCall[0]).toHaveLength(total+1);
});
