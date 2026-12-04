import { expect, it } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';

function environment() {
  return okno({krypto:false,skrypty:['vilda_crypto.js','vilda_patient_record_crypto.js']}).win;
}
const current = () => {};
const patient = 'fictional-card-1', snapshot = 'fictional-snapshot-1';
const visit = {visit:{version:1,patientId:patient,visitId:'fictional-visit-1'},user:{weight:27}};
const header = {name:'Pacjent fikcyjny'};

it('opens a written header and snapshot in a second account profile and preserves the snapshot when renaming the patient', async () => {
  const laptop=environment(), phone=environment(), dek=laptop.VildaCrypto.generateMasterKeyBytes();
  const first=await laptop.VildaPatientRecordCrypto.forAccount(dek,current);
  const second=await phone.VildaPatientRecordCrypto.forAccount(dek.slice(),current);
  const encryptedHeader=await first.sealHeader(patient,header);
  let captured;
  const encryptedVisit=await first.sealSnapshot(patient,snapshot,visit,json=>{captured=json;});
  expect(laptop.VildaPatientRecordCrypto.format(encryptedVisit)).toBe(1);
  expect(laptop.VildaCrypto.base64ToBytes(encryptedVisit.iv)).toHaveLength(12);
  expect(laptop.VildaCrypto.bytesToBase64(laptop.VildaCrypto.base64ToBytes(encryptedVisit.data))).toBe(encryptedVisit.data);
  expect(JSON.parse(captured)).toEqual(visit);
  expect(await second.openHeader(patient,encryptedHeader)).toEqual(header);
  expect(await second.openSnapshot(patient,snapshot,encryptedVisit)).toEqual(visit);
  const renamed=await second.sealHeader(patient,{name:'Nowe nazwisko fikcyjne'});
  expect(await first.openHeader(patient,renamed)).toEqual({name:'Nowe nazwisko fikcyjne'});
  expect(await first.openSnapshot(patient,snapshot,encryptedVisit)).toEqual(visit);
});

it('requires the matching account, patient, version identifier and record kind',async()=>{
  const window=environment(), service=window.VildaPatientRecordCrypto;
  const first=await service.forAccount(window.VildaCrypto.generateMasterKeyBytes(),current);
  const other=await service.forAccount(window.VildaCrypto.generateMasterKeyBytes(),current);
  const record=await first.sealSnapshot(patient,snapshot,visit);
  for(const read of [()=>other.openSnapshot(patient,snapshot,record),
    ()=>first.openSnapshot('other-fictional-card',snapshot,record),
    ()=>first.openSnapshot(patient,'other-fictional-snapshot',record), ()=>first.openHeader(patient,record)]) {
    await expect(read()).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
  }
  await expect(first.sealSnapshot('other-fictional-card',snapshot,visit)).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
});

it('identifies historical ciphertext separately and stops on an invalid or unknown new record',async()=>{
  const window=environment(), codec=window.VildaCrypto, service=window.VildaPatientRecordCrypto;
  const raw=codec.generateMasterKeyBytes(), oldKey=await codec.importMasterKeyFromBytes(raw);
  const currentKey=await service.forAccount(raw,current);
  const old=await codec.encryptString(oldKey,JSON.stringify(header));
  expect(service.format(old)).toBe(0);
  await expect(currentKey.openHeader(patient,old)).rejects.toMatchObject({code:'PATIENT_RECORD_UNBOUND'});
  const record=await currentKey.sealHeader(patient,header);
  const future=codec.base64ToBytes(record.data);
  future[12]=2;
  for(const data of [record.data.slice(0,20),codec.bytesToBase64(future)]) {
    await expect(currentKey.openHeader(patient,{...record,data})).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
  }
  await expect(currentKey.openHeader(patient,{...record,iv:'invalid'})).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
});

it('authenticates a transfer in the paired account with an independently derived key',async()=>{
  const laptop=environment(), phone=environment(), master=laptop.VildaCrypto.generateMasterKeyBytes();
  const sender=await laptop.VildaPatientRecordCrypto.forAccount(master,current);
  const receiver=await phone.VildaPatientRecordCrypto.forAccount(master.slice(),current);
  const other=await phone.VildaPatientRecordCrypto.forAccount(phone.VildaCrypto.generateMasterKeyBytes(),current);
  const body=JSON.stringify(['fictional-event',patient,snapshot,visit]);
  const mac=await sender.signTransfer(body);
  expect(await receiver.verifyTransfer(body,mac)).toBe(true);
  expect(await receiver.verifyTransfer(JSON.stringify(['fictional-event',patient]),mac)).toBe(false);
  expect(await other.verifyTransfer(body,mac)).toBe(false);
});

it('authenticates the chart and immutable revision of a profile note separately from a saved visit',async()=>{
  const win=environment(), ctx=await win.VildaPatientRecordCrypto.forAccount(win.VildaCrypto.generateMasterKeyBytes(),current);
  const id='prf-fictional-revision', plain={name:'Profil fikcyjny'};
  const note=await ctx.sealProfileNote(patient,id,plain);
  expect(await ctx.openProfileNote(patient,id,note)).toEqual(plain);
  for(const open of [()=>ctx.openProfileNote('other-chart',id,note),()=>ctx.openProfileNote(patient,'other-revision',note),()=>ctx.openSnapshot(patient,id,note)]){
    await expect(open()).rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
  }
});
