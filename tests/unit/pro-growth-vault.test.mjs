import {afterEach, describe, expect, it, vi} from 'vitest';
import {czytnikRekordowTegoKonta, profilTegoSamegoKonta} from '../support/profil-tego-samego-konta.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);
const current = {isCurrent:() => true};
const stale = {code:'VISIT_REVISION_CHANGED'};
const blocked = {code:'GROWTH_REVIEW_REQUIRED'};
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
const point = {ageMonths:133,height:146,weight:38};
// Te same liczby pod sprzecznymi identyfikatorami: aplikacja nadal pyta (P-ZGODNA-KOPIA).
const mixed = () => ({
  name:'Fikcyjna Karta',
  user:{firstName:'Karta',lastName:'Fikcyjna',sex:'F',age:11,ageMonths:4},
  visit:{version:1,visitId:globalThis.crypto.randomUUID(),clinicalDateISO:'2026-12-17',createdAtISO:new Date().toISOString(),origin:'explicit'},
  advanced:{data:{measurements:[{...point,uid:'m-pro'}]}},
  growthBasic:{data:{measurements:[{...point,uid:'m-dawny'}]}},
  _vildaPersist:{globals:{basicGrowthData:{measurements:[{...point,uid:'m-dawny'}]},intakeHistory:[]}},
  lab:{TSH:[1,2],FT3:[3,4],FT4:[5,6]},
});
const one = [{action:'one',target:0}];
const raw = (packet,id) => packet.patients.flatMap(p => p.snapshots).find(row => row.snapshotId === id).payload;
async function shared() {
  const d=await urzadzenie({krypto:false});
  d.v.lock();
  const account=await profilTegoSamegoKonta(d.win,d.A.haslo,{label:'Fikcyjna lekarka',iterations:10000});
  return {...d,userId:account.userId,records:await czytnikRekordowTegoKonta(d.win)};
}
async function setup(payload=mixed(),paired=false) {
  const d=paired ? await shared() : await urzadzenie({krypto:false});
  const v=d.v;
  const {patientId:id,snapshotId:sid}=await v.savePatient(payload,{dedup:false});
  const old=await v.exportSyncPayload();
  d.win.VildaGrowthMode=mode('pro');
  const read=async () => (await v.getPatient(id)).snapshots.find(row => row.snapshotId===sid).payload;
  const review = () => v.getGrowthReview(id,sid,current);
  const resolve = (ref,decisions=one) => v.resolveGrowthHistory(id,ref,decisions,current);
  const wire = async () => raw(await v.exportSyncPayload(),sid);
  return {d,v,id,sid,old,read,review,resolve,wire};
}

describe('PRO • sejf i odzyskiwanie historii', () => {
  it('sam odczyt nie zmienia źródła. Korekta zapisuje oryginał razem z decyzją i zachowuje go przy następnej korekcie',async () => {
    const {v,id,sid,old,read,review,resolve,wire}=await setup();
    const before=raw(old,sid), active=await read(), {ref,items}=await review();
    expect(items).toHaveLength(1);
    expect(active).toMatchObject({growthHistoryReviewRequired:true,lab:before.lab});
    expect(JSON.stringify(active)).not.toMatch(/growthBasic|basicGrowth/);
    expect(await v.visitContentDigest(active)).toBe(await v.visitContentDigest(before));
    expect(ref.contentDigest).toBe(await v.visitContentDigest(before));
    expect(await wire()).toEqual(before);
    await expect(v.updateSnapshotPayload(id,sid,active)).rejects.toMatchObject(blocked);
    await expect(resolve({...ref})).rejects.toMatchObject(stale);
    const receipt=await resolve(ref);
    expect(receipt).toMatchObject({patientId:id,snapshotId:sid,visitRevision:1});
    const result=await read();
    expect(v.getCommittedSavePayload(receipt)).toEqual(result);
    expect(JSON.stringify(result)).not.toMatch(/growthBasic|basicGrowth|growthHistoryReviewRequired|originals/);
    expect(result.advanced.data.measurements).toEqual([{...point,uid:'m-pro'}]);
    expect(result.user).toEqual(before.user);
    const log=(await wire())._visitCorrection.growth;
    expect(log).toMatchObject({version:1,originals:[{source:{snapshotId:sid,patientId:id,revision:0,digest:ref.contentDigest},
      author:expect.any(String),atISO:expect.any(String),choices:one,original:before}]});
    await expect(resolve(ref)).rejects.toMatchObject(stale);
    await v.updateSnapshotPayload(id,sid,{...result,lab:{TSH:[1,2,3]}});
    expect((await wire())._visitCorrection.growth).toEqual(log);
    await v.mergeSyncPayload(old);
    expect((await wire())._visitCorrection.growth).toEqual(log);
    expect(await review()).toBeNull();
    expect((await read()).lab.TSH).toEqual([1,2,3]);
    expect((await v.getPatient(id)).snapshots).toHaveLength(1);
  });

  it('ta sama para bez identyfikatorów i bez daty nie pyta. Zapis jest dostępny od razu, a oryginał trafia do archiwum przy pierwszej korekcie',async () => {
    const source=mixed(), bone={...point,boneAgeYears:10.5};
    source.advanced.data.measurements=[{...bone}];
    source.growthBasic.data.measurements=[{...point}];
    source._vildaPersist.globals.basicGrowthData.measurements=[{...point}];
    const {v,id,sid,old,read,review,wire}=await setup(source,true);
    expect(await review()).toBeNull();
    const active=await read();
    expect(active).not.toHaveProperty('growthHistoryReviewRequired');
    const rows=[{...bone,uid:expect.stringMatching(/^m-para-/)}];
    expect(active.advanced.data.measurements).toEqual(rows);
    expect(JSON.stringify(active)).not.toMatch(/growthBasic|basicGrowth/);
    expect(await wire()).toEqual(raw(old,sid));
    await v.updateSnapshotPayload(id,sid,{...active,lab:{TSH:[1,2,3]}});
    expect((await wire())._visitCorrection.growth.originals).toMatchObject([{choices:null,original:raw(old,sid)}]);
    expect((await read()).advanced.data.measurements).toEqual(active.advanced.data.measurements);
    const peer=await shared();
    peer.win.VildaGrowthMode=mode('pro');
    await peer.v.mergeSyncPayload(old);
    expect(await peer.v.getGrowthReview(id,sid,current)).toBeNull();
    // Drugie urządzenie nadaje temu samemu wierszowi ten sam identyfikator.
    const other=async () => (await peer.v.getPatient(id)).snapshots[0].payload.advanced.data.measurements;
    expect(await other()).toEqual(active.advanced.data.measurements);
    await peer.v.mergeSyncPayload(await v.exportSyncPayload());
    await peer.v.mergeSyncPayload(old);
    expect(raw(await peer.v.exportSyncPayload(),sid)).toEqual(await wire());
    expect(await other()).toEqual(active.advanced.data.measurements);
  });

  it.each(['both','import','archive'])('decyzja %s zachowuje źródło także bez pomiarów PRO',async action => {
    const source=mixed();
    if(action!=='both')source.advanced.data.measurements=[];
    const {resolve,review,read,wire}=await setup(source);
    const {ref}=await review();
    await resolve(ref,[{action,target:null}]);
    const observations=(await read()).advanced.data.measurements;
    expect(observations).toHaveLength(action==='both'?2:action==='archive'?0:1);
    expect(new Set(observations.map(row=>row.uid)).size).toBe(observations.length);
    expect((await wire())._visitCorrection.growth.originals[0].original.growthBasic).toEqual(source.growthBasic);
  });

  it('odrzuca nieaktualną kartę, zmianę planu i błąd transakcji bez zmiany źródła',async () => {
    const {d,v,id,sid,review,resolve,old,wire}=await setup();
    const {ref}=await review();
    await expect(v.resolveGrowthHistory(id,ref,one,{isCurrent:()=>false})).rejects.toMatchObject(stale);
    d.win.VildaGrowthMode=mode('free');
    await expect(resolve(ref)).rejects.toMatchObject(stale);
    d.win.VildaGrowthMode=mode('pro');
    d.magazyn.blad('putPatientForUser',{komunikat:'Przerwano zapis'});
    await expect(resolve(ref)).rejects.toThrow();
    expect(await wire()).toEqual(raw(old,sid));
    d.magazyn.przed('putPatientForUser',()=>{d.win.VildaGrowthMode=mode('free');});
    await expect(resolve(ref)).rejects.toMatchObject(stale);
    d.win.VildaGrowthMode=mode('pro');
    expect(await wire()).toEqual(raw(old,sid));
    await v.setSnapshotPinned(id,sid,true);
    await expect(resolve(ref)).rejects.toMatchObject(stale);
    expect((await wire()).growthBasic).toEqual(raw(old,sid).growthBasic);
  });

  it('starsze poprawnie powiązane dane z datą lub identyfikatorem GH otwierają się bez pytań',async () => {
    const source=mixed();
    const dated={...point,dateISO:'2026-09-11'}, therapy={...point,ghId:'gh-fiction',ghSync:true};
    source.advanced.data.measurements=[{...dated,uid:'observed'},therapy];
    source.growthBasic.data.measurements=[therapy,dated];
    const {review,read,wire,old,sid}=await setup(source);
    expect(await review()).toBeNull();
    const active=await read();
    expect(active.growthHistoryReviewRequired).toBeUndefined();
    expect(active.advanced).toEqual(source.advanced);
    expect(await wire()).toEqual(raw(old,sid));
  });

  it('sprawdza limity czynnej wizyty i jej zachowanego źródła niezależnie w ramach całej karty',async () => {
    const {win}=await urzadzenie({krypto:false});
    const crypto=win.VildaCrypto, row='Ł'.repeat(32000);
    const large={...mixed(),observations:Array(9).fill(row)};
    const entry={original:large};
    const form={...large,_visitCorrection:{growth:{version:1,originals:[entry]}}};
    const check=()=>crypto.checkPatientCardData({snapshots:[{payload:form}]});
    expect(check).not.toThrow();
    const excess={data:{measurements:Array(257).fill(point)}};
    entry.original={...large,advanced:excess};
    expect(check).toThrow(expect.objectContaining({code:'IMPORT_LIMIT'}));
    entry.original=large;
    form.advanced=excess;
    expect(check).toThrow(expect.objectContaining({code:'IMPORT_LIMIT'}));
  });

  it('po imporcie starszego JSON przegląd i przywrócenie z kosza nie pokazują oryginału ani nie gubią decyzji',async () => {
    const d=await urzadzenie({krypto:false}), v=d.v;
    d.win.VildaGrowthMode=mode('pro');
    const {patientId:id,snapshotId:sid}=await v.importLegacyJsonPatient(JSON.stringify(mixed()));
    const {ref}=await v.getGrowthReview(id,sid,current);
    await v.resolveGrowthHistory(id,ref,one,current);
    const archive=raw(await v.exportSyncPayload(),sid)._visitCorrection.growth;
    const newer=mixed();
    delete newer.growthBasic;
    delete newer._vildaPersist;
    await v.savePatient(newer,{patientId:id,dedup:false});
    await v.moveSnapshotToTrash(id,sid);
    const trashed=await v.listTrashedSnapshots();
    expect(trashed).toMatchObject([{patientId:id,snapshotId:sid}]);
    expect(JSON.stringify(trashed)).not.toMatch(/growthBasic|basicGrowth|originals/);
    await v.restoreTrashedSnapshot(id,sid);
    expect(raw(await v.exportSyncPayload(),sid)._visitCorrection.growth).toEqual(archive);
    expect(await v.getGrowthReview(id,sid,current)).toBeNull();
  });

  it('nie pobiera treści Free z nowego formularza i blokuje zapis do czasu rozstrzygnięcia planu',async () => {
    const d=await urzadzenie({krypto:false}), form=mixed();
    const get=vi.fn(() => {throw new Error('Dostęp do Free');});
    Object.defineProperty(form,'growthBasic',{enumerable:true,get});
    d.win.VildaGrowthMode=mode('pro');
    await expect(d.v.savePatient(form,{dedup:false})).rejects.toMatchObject({code:'GROWTH_INCOMPATIBLE_FORM'});
    expect(get).not.toHaveBeenCalled();
    d.win.VildaGrowthMode=mode('pending');
    await expect(d.v.savePatient(mixed(),{dedup:false})).rejects.toMatchObject(stale);
  });
  it('pełna kopia i ponowny import zaszyfrowanej karty zachowują decyzję i oryginał poza aktywną wizytą',async () => {
    const {d,v,id,sid,resolve,review,wire}=await setup(mixed(),true);
    await resolve((await review()).ref);
    const expected=(await wire())._visitCorrection.growth;
    const record=await d.baza.getSnapshotForUser(d.userId,sid);
    expect(JSON.stringify(record)).not.toContain('growthBasic');
    const stored=await d.records.openSnapshot(id,sid,record.payloadCipher);
    expect(stored.visit.version).toBe(2);
    expect(stored.growth).toEqual(expected);
    expect(JSON.stringify(stored.payload)).not.toMatch(/growthBasic|basicGrowth|originals/);
    const envelope=await v.exportPatientEnvelope(id), backup=await v.exportVaultBackup();
    const card=await urzadzenie({krypto:false}), account=await urzadzenie({krypto:false});
    card.win.VildaGrowthMode=account.win.VildaGrowthMode=mode('pro');
    const options={confirmSeparatePatient:item=>item.patientId===id};
    await card.v.importPatientFromEnvelope(envelope,d.A.haslo,options);
    await card.v.importPatientFromEnvelope(envelope,d.A.haslo,options);
    await account.v.restoreVaultBackup(backup,d.A.haslo,{label:'Fikcyjne odtworzenie'});
    for (const copy of [card.v,account.v]) {
      expect((await copy.getPatient(id)).snapshots).toHaveLength(1);
      expect(JSON.stringify(await copy.getPatient(id))).not.toMatch(/growthBasic|basicGrowth|originals/);
      expect(raw(await copy.exportSyncPayload(),sid)._visitCorrection.growth).toEqual(expected);
      expect(await copy.getGrowthReview(id,sid,current)).toBeNull();
    }
  });

  it('równoległe rozstrzygnięcia pozostają w archiwum obu urządzeń także po powtórzeniu starszego zapisu',async () => {
    const {v,id,sid,old,resolve,review,wire}=await setup(mixed(),true);
    const peer=await shared();
    peer.win.VildaGrowthMode=mode('pro');
    const b=peer.v;
    await b.mergeSyncPayload(old);
    await resolve((await review()).ref);
    await b.resolveGrowthHistory(id,(await b.getGrowthReview(id,sid,current)).ref,[{action:'both',target:null}],current);
    const packet=await v.exportSyncPayload();
    await v.mergeSyncPayload(await b.exportSyncPayload());
    await b.mergeSyncPayload(packet);
    for(const device of [v,b]) {
      await device.mergeSyncPayload(old);
      const visits=await device.getPatientVisits(id);
      expect(visits).toHaveLength(1);
      expect(JSON.stringify(visits)).not.toMatch(/growthBasic|basicGrowth|originals/);
      expect(visits[0].payload._visitCorrection.alternatives).toHaveLength(1);
      expect(raw(await device.exportSyncPayload(),sid)._visitCorrection.growth.originals).toHaveLength(2);
    }
    expect(await wire()).toEqual(raw(await b.exportSyncPayload(),sid));
  });

  it('zgodny identyfikator nie wymaga pytania. Korekta zabezpiecza oryginał starszej wizyty, bez zmiany najnowszej',async () => {
    const source=mixed();
    source.advanced.data.measurements[0].uid=source.growthBasic.data.measurements[0].uid='m-origin';
    const {v,id,sid,review,wire,old}=await setup(source);
    expect(await review()).toBeNull();
    const next=mixed();
    delete next.growthBasic;
    delete next._vildaPersist;
    const receipt=await v.savePatient(next,{patientId:id,dedup:false});
    const latest=await v.getLatestSnapshot(id);
    expect(latest.snapshotId).toBe(receipt.snapshotId);
    const row=(await v.getPatientVisits(id)).find(r=>r.snapshotId===sid);
    const expectedVisit={...current,patientId:id,snapshotId:sid,visitId:row.visitId,revision:row.rev,
      contentDigest:await v.visitContentDigest(row.payload)};
    const corrected=await v.updateSnapshotPayload(id,sid,{...row.payload,lab:{TSH:[1,2,3]}},{expectedVisit});
    expect(await v.visitContentDigest(v.getCommittedSavePayload(corrected))).toBe(await v.visitContentDigest(await wire()));
    expect((await wire())._visitCorrection.growth.originals).toMatchObject([{choices:null,original:raw(old,sid)}]);
    expect(await v.getLatestSnapshot(id)).toEqual(latest);
  });
  it('późniejsza zmiana starego urządzenia nie przywraca Basic i pozostaje do rozstrzygnięcia jako konflikt wizyt',async () => {
    const {v,id,sid,old,resolve,review,wire}=await setup(mixed(),true);
    const peer=await shared(), b=peer.v;
    await b.mergeSyncPayload(old);
    await resolve((await review()).ref);
    const packet=await v.exportSyncPayload();
    const previous=(await b.getPatient(id)).snapshots[0].payload;
    previous.growthBasic.data.measurements[0].height=145;
    previous.lab.TSH.push(9);
    await b.updateSnapshotPayload(id,sid,previous);
    await v.mergeSyncPayload(await b.exportSyncPayload());
    await b.mergeSyncPayload(packet);
    for(const device of [v,b]) {
      const row=(await device.getPatientVisits(id))[0];
      expect(row.payload.growthHistoryReviewRequired).toBeUndefined();
      expect(row.payload._visitCorrection.alternatives).toHaveLength(1);
      expect(JSON.stringify(row)).not.toMatch(/growthBasic|basicGrowth|originals/);
      const competing=raw(await device.exportSyncPayload(),sid)._visitCorrection.alternatives[0].payload;
      expect(competing.growthBasic.data.measurements[0].height).toBe(145);
      expect(competing.lab.TSH).toEqual([1,2,9]);
    }
    expect(await wire()).toEqual(raw(await b.exportSyncPayload(),sid));
    const head=(await v.getPatientVisits(id))[0];
    const expectedVisit={...current,patientId:id,snapshotId:sid,visitId:head.visitId,revision:head.rev,
      contentDigest:await v.visitContentDigest(head.payload),resolveVisitConflict:true};
    await v.updateSnapshotPayload(id,sid,{...head.payload,lab:{TSH:[1,2,9]}},{expectedVisit});
    expect((await wire())._visitCorrection.growth.originals).toHaveLength(1);
    expect((await wire())._visitCorrection.history.some(r=>r.payload.growthBasic?.data.measurements[0].height===145)).toBe(true);
    await b.mergeSyncPayload(await v.exportSyncPayload());
    expect(await wire()).toEqual(raw(await b.exportSyncPayload(),sid));
  });

  it('zapis nowej wizyty i poprawka nie przyjmują pól Free, także z mechanizmu uzupełniania wcześniejszej wizyty',async () => {
    const source=mixed();
    source.growthBasic.data.measurements=[];
    const {v,id,sid}=await setup(source);
    const next=mixed();
    delete next.growthBasic;
    delete next._vildaPersist;
    const saved=await v.savePatient(next,{patientId:id,baseSnapshotId:'inny',baselinePayload:source});
    const visible=(await v.getLatestSnapshot(id)).payload;
    expect(JSON.stringify(visible)).not.toMatch(/growthBasic|basicGrowth|originals/);
    const rawSaved=raw(await v.exportSyncPayload(),saved.snapshotId);
    expect(JSON.stringify(rawSaved)).not.toMatch(/growthBasic|basicGrowth/);
    expect(rawSaved._visitCorrection.growth).toEqual({version:1,originals:[]});
    expect((await v.getPatient(id)).snapshots.map(row=>row.snapshotId)).toEqual([saved.snapshotId,sid]);
    await expect(v.updateSnapshotPayload(id,saved.snapshotId,{...visible,growthBasic:null}))
      .rejects.toMatchObject({code:'GROWTH_INCOMPATIBLE_FORM'});
  });
});
