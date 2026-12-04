import { expect, it } from 'vitest';
import { HASLO_A, naglowek, okno } from './sesja-zapisu-uprzaz.mjs';

async function cards() {
  const {win}=okno({krypto:false}), vault=win.VildaVault, adapter=vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  const {userId}=await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  const {patientId:source}=await vault.savePatient(naglowek(1),{dedup:false});
  const {patientId:target}=await vault.savePatient(naglowek(2),{dedup:false});
  return {vault,adapter,userId,source,target};
}

it('przenosi notatkę bez zmiany jej treści i aktualizuje członkostwo list dopiero w zatwierdzonej kartotece', async () => {
  const {vault,adapter,userId,source,target}=await cards();
  const note=await vault.savePatientNote({patientId:source,title:'Fikcyjna notatka',body:'Treść przed scaleniem.',category:'inne'});
  const include=await vault.savePatientList({name:'Lista fikcyjna A',memberIds:[source,target],excludeIds:[source]});
  const exclude=await vault.savePatientList({name:'Lista fikcyjna B',memberIds:[],excludeIds:[source]});
  await adapter.putPatientListTombstoneForUser(userId,{id:include.id,deletedAtISO:'2020-01-02T00:00:00.000Z'});
  const events=[];
  vault.onPatientNoteChanged(event=>events.push(event));
  const result=await vault.mergePatients(source,target);
  expect(result).toMatchObject({notesMoved:1,listsUpdated:2});
  expect(await vault.getPatientNote(note.id)).toMatchObject({patientId:target,title:'Fikcyjna notatka',body:'Treść przed scaleniem.'});
  expect(await vault.getPatient(source)).toBeNull();
  const lists=await vault.listPatientLists();
  expect(lists.find(row=>row.id===include.id)).toMatchObject({memberIds:[target],excludeIds:[]});
  expect(lists.find(row=>row.id===exclude.id)).toMatchObject({memberIds:[],excludeIds:[target]});
  expect((await adapter.listPatientListTombstonesForUser(userId)).some(row=>row.id===include.id)).toBe(false);
  expect(events.filter(event=>event?.id===note.id)).toMatchObject([{patientId:target,action:'save'}]);
});

it('podtrzymuje oczekujący nagrobek docelowej karty i odnawia wcześniejsze usunięcie nieobecnej notatki ze źródła', async () => {
  const {vault,adapter,userId,source,target}=await cards();
  const note=await vault.savePatientNote({patientId:source,title:'Fikcyjny wpis',body:'Fikcyjna treść.',category:'inne'});
  const waiting='2090-02-01T10:00:00.000Z', manual='2000-01-01T10:00:00.000Z';
  await adapter.putPatientNoteTombstoneForUser(userId,{id:note.id,rev:8,deletedAtISO:waiting,
    deletedWithPatient:{patientId:target,deletedAtISO:waiting,manualDeletedAtISO:manual}});
  const absent='fictional-previously-deleted-note';
  await adapter.putPatientNoteTombstoneForUser(userId,{id:absent,rev:4,deletedAtISO:'2010-01-01T01:00:00.000Z',
    deletedWithPatient:{patientId:source,deletedAtISO:'2010-01-01T01:00:00.000Z',manualDeletedAtISO:manual}});
  await vault.mergePatients(source,target);
  expect(await vault.getPatientNote(note.id)).toMatchObject({patientId:target});
  const preserved=await adapter.getPatientNoteTombstoneForUser(userId,note.id);
  expect(preserved).toMatchObject({rev:8,deletedAtISO:waiting,deletedWithPatient:{patientId:target,deletedAtISO:waiting,manualDeletedAtISO:manual}});
  const renewed=await adapter.getPatientNoteTombstoneForUser(userId,absent);
  expect(renewed).toMatchObject({rev:4,deletedWithPatient:{patientId:source,manualDeletedAtISO:manual}});
  const chart=(await adapter.listTombstonesForUser(userId)).find(row=>row.patientId===source);
  expect(renewed.deletedWithPatient.deletedAtISO).toBe(chart.deletedAtISO);
  expect(renewed.deletedAtISO>=chart.deletedAtISO).toBe(true);
});

it('wykrywa równoległą zmianę listy i zachowuje notatkę źródłową bez przedwczesnego powiadomienia', async () => {
  const {vault,adapter,userId,source,target}=await cards();
  const note=await vault.savePatientNote({patientId:source,title:'Fikcyjna notatka robocza',body:'Treść pozostaje przy źródle.',category:'inne'});
  const list=await vault.savePatientList({name:'Lista przed zmianą',memberIds:[source]});
  const committed=[], commit=adapter.commitPatientImportForUser;
  vault.onPatientNoteChanged(event=>committed.push(event));
  adapter.commitPatientImportForUser=async function (account,plan,...rest) {
    adapter.commitPatientImportForUser=commit;
    await vault.savePatientList({id:list.id,name:'Równoległa korekta fikcyjna'});
    return commit.call(this,account,plan,...rest);
  };
  await expect(vault.mergePatients(source,target)).rejects.toMatchObject({code:'PATIENT_MERGE_CHANGED'});
  expect(await vault.getPatientNote(note.id)).toMatchObject({patientId:source});
  expect(await adapter.getPatientForUser(userId,source)).toBeTruthy();
  expect((await vault.listPatientLists()).find(row=>row.id===list.id)).toMatchObject({name:'Równoległa korekta fikcyjna',memberIds:[source]});
  expect(committed.filter(event=>event?.id===note.id)).toEqual([]);
  await vault.mergePatients(source,target);
  expect(await vault.getPatientNote(note.id)).toMatchObject({patientId:target});
  expect((await vault.listPatientLists()).find(row=>row.id===list.id)).toMatchObject({name:'Równoległa korekta fikcyjna',memberIds:[target]});
});
