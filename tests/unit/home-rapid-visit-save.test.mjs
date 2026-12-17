import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const source = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');
function storage() {
  const data = new Map();
  return {getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key), key: index => [...data.keys()][index] ?? null, get length() { return data.size; }};
}
async function device(sharedAccount = false) {
  const doc = {addEventListener() {}, removeEventListener() {}, hidden:false, getElementById: key => key === 'sex' ? {value:fieldSex} : null};
  const win = {crypto:globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, localStorage:storage(), sessionStorage:storage(),
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, document:doc, __VILDA_HOME_GABINET_PREVIEW__:true};
  win.window = win; win.self = win; win.top = win;
  win.localStorage.setItem('vildaRetention','0');
  for (const script of ['vilda_crypto.js','vilda_retention.js','vilda_vault.js','vilda_visit_context.js','vilda_ds_source.js','vilda_home_visit_comparison_model.js','vilda_bone_age.js']) loadBrowserScript(script, win);
  const vault = win.VildaVault, adapter = vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
  const create = sharedAccount ? profilTegoSamegoKonta.bind(null, win) : vault.createUser.bind(vault);
  await create('Fictional#Visits!2026Aa', {label:'Fictional rapid intake',iterations:10000});
  let fieldSex = '';
  const draft = {name:'Testowa Osoba',user:{firstName:'Osoba',lastName:'Testowa',age:12,ageMonths:1,height:145,weight:35,sex:'M'},
    advanced:{motherHeight:170},plan:{palFactor:1.6}};
  win.VildaDataImportExport = {getSaveReadiness:()=>({ready:true}),captureCurrentUserDataReadOnly:()=>structuredClone(draft),
    _ensureCurrentMeasurementInHistory() {}};
  new Function('window','document',source)(win, doc);
  function begin(clinicalDateISO = '2026-11-22') { return {session:vault.captureSyncOperationSession(),visit:win.VildaVisitContext.beginNew({clinicalDateISO}),isCurrent:()=>true}; }
  return {vault, adapter, win, draft, begin, sex:val=>{fieldSex=val;}, save:options => win.VildaRapidPatientSave.save(options)};
}
describe('Szybka ścieżka — zapis w sejfie', () => {
  it('commits anonymous analysis as one patient/one visit, with no inferred DOB or sex, and coalesces two clicks', async () => {
    const d = await device(), input = d.begin();
    expect(await d.vault.listPatients()).toEqual([]);
    const [a,b] = await Promise.all([d.save(input),d.save(input)]);
    expect(a).toEqual(b);
    expect(await d.save(input)).toEqual(a);
    const [row] = await d.vault.getPatientVisits(a.patientId);
    expect(row.payload).toMatchObject({user:{sex:'',age:12,ageMonths:1},advanced:{motherHeight:170},plan:{palFactor:1.6},visit:{visitId:input.visit.visitId,patientId:a.patientId}});
    expect(row.payload.user).not.toHaveProperty('dobISO');
    expect((await d.vault.listPatients())[0].snapshotCount).toBe(1);
  });
  it('refuses a conflicting growth source before the first save and allows a clean retry', async () => {
    const d = await device(), input = d.begin();
    const prepare = vi.fn().mockReturnValueOnce('Sprawdź wybraną siatkę.');
    d.win.VildaDataImportExport.prepareWorkingGrowthSource = prepare;
    await expect(d.save(input)).rejects.toThrow('Sprawdź wybraną siatkę.');
    expect(await d.vault.listPatients()).toEqual([]);
    const receipt = await d.save(input);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(await d.vault.getPatientVisits(receipt.patientId)).toHaveLength(1);
  });

  it('stops a first save if a different anonymous visit replaces the form during directory lookup', async () => {
    const d = await device(), initial = d.begin();
    const list = d.vault.listPatientDirectory.bind(d.vault);
    let active;
    vi.spyOn(d.vault, 'listPatientDirectory').mockImplementationOnce(async options => {
      const rows = await list(options);
      active = d.begin();
      return rows;
    });
    await expect(d.save(initial)).rejects.toThrow('Szybka ścieżka');
    expect(await d.vault.listPatients()).toEqual([]);
    const saved = await d.save(active);
    expect(await d.vault.getPatientVisits(saved.patientId)).toMatchObject([{visitId:active.visit.visitId}]);
  });

  it('stops copying facts from disputed visits and checks again inside the vault', async () => {
    const d = await device(true), peer = await device(true);
    const {patientId} = await d.save(d.begin());
    const [base] = await d.vault.getPatientVisits(patientId);
    const {snapshotId, visitId} = base;
    await peer.vault.mergeSyncPayload(await d.vault.exportSyncPayload());
    const edit = async (vault, row, patch, resolveVisitConflict = false) => {
      const expectedVisit = {patientId, snapshotId, visitId, revision:row.rev, isCurrent:() => true,
        contentDigest:await vault.visitContentDigest(row.payload), resolveVisitConflict};
      const payload = structuredClone(row.payload);
      Object.assign(payload.user, patch);
      await vault.updateSnapshotPayload(patientId, snapshotId, payload, {expectedVisit});
    };
    await edit(d.vault, base, {weight:41});
    await edit(peer.vault, base, {height:147});
    const save = d.vault.savePatient.bind(d.vault);
    const saveSpy = vi.spyOn(d.vault, 'savePatient').mockImplementationOnce(async (...args) => {
      await d.vault.mergeSyncPayload(await peer.vault.exportSyncPayload());
      return save(...args);
    });
    const attach = () => d.save({...d.begin('2026-11-24'), choice:{patientId}});
    // A real merge after copying the source, before entering the vault.
    await expect(attach()).rejects.toMatchObject({code:'VISIT_CORRECTION_CONFLICT'});
    const [conflict] = await d.vault.getPatientVisits(patientId);
    expect(conflict.payload._visitCorrection.alternatives).toHaveLength(1);
    const history = vi.spyOn(d.win.VildaDataImportExport, '_ensureCurrentMeasurementInHistory');
    await expect(attach()).rejects.toThrow('Konflikt korekt wizyty');
    expect(history).not.toHaveBeenCalled();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(await d.vault.getPatientVisits(patientId)).toEqual([conflict]);
    await edit(d.vault, conflict, {weight:41, height:147}, true);
    expect(await attach()).toMatchObject({status:'saved', patientId});
    expect(await d.vault.getPatientVisits(patientId)).toHaveLength(2);
  });

  it('archives the previous measurement on a separate draft and verifies the unchanged source when adding a visit', async () => {
    const d = await device();
    d.draft.advanced.data = {measurements:[]};
    d.draft.growthBasic = {data:{measurements:[]}};
    const {patientId} = await d.save(d.begin());
    const [original] = await d.vault.getPatientVisits(patientId);
    const before = structuredClone(original);
    const observation = {ageMonths:145, height:145, weight:35};
    // The native history helper can append to arrays inside the previous form.
    d.win.VildaDataImportExport._ensureCurrentMeasurementInHistory = previous => {
      for (const key of ['advanced', 'growthBasic']) previous[key].data.measurements.push({...observation});
    };
    vi.spyOn(d.vault, 'getPatientVisits').mockResolvedValueOnce([original]);
    d.draft.user.weight = 36;
    const receipt = await d.save({...d.begin('2026-11-23'), choice:{patientId}});
    expect(receipt).toMatchObject({status:'saved', patientId});
    expect(original).toEqual(before);
    const rows = await d.vault.getPatientVisits(patientId);
    expect(rows).toHaveLength(2);
    expect(rows.find(row => row.snapshotId === original.snapshotId)).toEqual(before);
    const added = rows.find(row => row.snapshotId === receipt.snapshotId);
    expect(added.visitId).not.toBe(original.visitId);
    expect(added.payload).toMatchObject({user:{weight:36}, advanced:{data:{measurements:[observation]}},
      growthBasic:{data:{measurements:[observation]}}});
  });

  it('preserves independent measurements on different days when rapid intake supplies the same values', async () => {
    const d = await device();
    const point = {ageMonths:120, height:142, weight:34};
    const a = {...point, dateISO:'2024-10-23', uid:'m-one'};
    const b = {...point, dateISO:'2024-10-29', uid:'m-two'};
    for (const key of ['advanced', 'growthBasic']) {
      d.draft[key] = {...d.draft[key], data:{measurements:[{...a}, {...b}]}};
    }
    const {patientId} = await d.save(d.begin());
    const [original] = await d.vault.getPatientVisits(patientId);
    for (const key of ['advanced', 'growthBasic']) d.draft[key].data.measurements = [{...a}];
    d.draft.user.weight = 36;
    const receipt = await d.save({...d.begin('2026-11-23'), choice:{patientId}});
    expect(receipt).toMatchObject({status:'saved', patientId});
    const rows = await d.vault.getPatientVisits(patientId);
    expect(rows.find(row => row.snapshotId === original.snapshotId)).toEqual(original);
    const {payload} = rows.find(row => row.snapshotId === receipt.snapshotId);
    for (const key of ['advanced', 'growthBasic']) expect(payload[key].data.measurements).toEqual([a, b]);
  });

  it('rejects a same-revision change of the source at the native rapid intake commit', async () => {
    const d = await device(), {patientId} = await d.save(d.begin());
    const [row] = await d.vault.getPatientVisits(patientId);
    const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
    vi.spyOn(d.adapter, 'commitRapidVisitForUser').mockImplementationOnce(async (account, change) => {
      const head = await d.adapter.getSnapshotForUser(account, row.snapshotId);
      const altered = {...head, payloadCipher:{...head.payloadCipher, data:head.payloadCipher.data + 'A'}};
      await d.adapter.putSnapshotForUser(account, altered);
      try { return await commit(account, change); }
      finally { await d.adapter.putSnapshotForUser(account, head); }
    });
    await expect(d.save({...d.begin(), choice:{patientId}})).rejects.toThrow('Dane ostatniej wizyty zmieniły się');
    expect(await d.vault.getPatientVisits(patientId)).toEqual([row]);
  });

  it('checks that the selected chart still receives the active draft at the atomic write', async () => {
    const d = await device(), {patientId} = await d.save(d.begin());
    const before = await d.vault.getPatient(patientId);
    const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
    vi.spyOn(d.adapter, 'commitRapidVisitForUser').mockImplementationOnce((account, change) => {
      d.win.VildaVisitContext.clear();
      return commit(account, change);
    });
    await expect(d.save({...d.begin(), choice:{patientId}})).rejects.toThrow('Szybka ścieżka');
    expect(await d.vault.getPatient(patientId)).toEqual(before);
  });

  it('preserves the explicit visit of an accepted anonymous file in place of the blank intake', async () => {
    const d = await device(), initial = d.begin(), form = d.win.VildaDataImportExport;
    form.isCurrentAnonymousFile = () => true;
    form.getApplyLoadedDataSequence = () => 1;
    d.draft.visit = d.win.VildaVisitContext.beginNew({clinicalDateISO:'2026-10-23'});
    const saved = await d.save(initial);
    expect(await d.vault.getPatientVisits(saved.patientId)).toMatchObject([{visitId:d.draft.visit.visitId}]);
  });

  it('rejects a superseded anonymous import before its atomic write', async () => {
    const d = await device(), form = d.win.VildaDataImportExport;
    let sequence = 1;
    form.isCurrentAnonymousFile = () => true;
    form.getApplyLoadedDataSequence = () => sequence;
    const list = d.vault.listPatientDirectory.bind(d.vault);
    vi.spyOn(d.vault, 'listPatientDirectory').mockImplementation(async options => {
      const rows = await list(options);
      sequence++;
      return rows;
    });
    await expect(d.save(d.begin())).rejects.toThrow('Wczytany plik zmienił się');
    expect(await d.vault.listPatients()).toHaveLength(0);
  });

  it('requires an explicit homonym choice, reconciles DOB and sex before attachment, and retains the previous visit', async () => {
    const d = await device();
    const patient = await d.vault.savePatient({name:'Testowa Osoba',user:{firstName:'Osoba',lastName:'Testowa',age:4,sex:'K',dobISO:'2014-10-22'},
      guardian:{name:'Opiekun'},advanced:{fatherHeight:181},plan:{palFactor:1.4}}, {dedup:false});
    const input = d.begin(), select = {patientId:patient.patientId};
    const result = await d.save(input);
    expect(result).toMatchObject({status:'choose',candidates:[{patientId:patient.patientId,mismatch:true,sex:'F',age:12,ageMonths:1}]});
    expect(await d.save({...input,choice:select})).toMatchObject({status:'mismatch'});
    expect(await d.vault.getPatientVisits(patient.patientId)).toHaveLength(1);
    d.sex('F');
    expect((await d.save({...input,choice:select})).patientId).toBe(patient.patientId);
    const rows = await d.vault.getPatientVisits(patient.patientId);
    expect(rows).toHaveLength(2);
    expect(rows.find(row=>row.visitId===input.visit.visitId).payload).toMatchObject({guardian:{name:'Opiekun'},advanced:{motherHeight:170,fatherHeight:181},user:{dobISO:'2014-10-22',sex:'F'}});
    const another = await d.save({...d.begin(),choice:{newPatient:true}});
    expect(another.patientId).not.toBe(patient.patientId);
    expect(await d.vault.listPatients()).toHaveLength(2);
  });
  it('saves a typed birth date and tells a homonym with the same age but another birth date apart', async () => {
    const d = await device();
    d.sex('M');
    d.draft.user.dobISO = '2014-10-22';
    const created = await d.save(d.begin());
    expect(created.status).toBe('saved');
    const [first] = await d.vault.getPatientVisits(created.patientId);
    expect(first.payload.user).toMatchObject({dobISO:'2014-10-22', age:12, ageMonths:1, sex:'M', measuredAtISO:'2026-11-22'});
    const [entry] = await d.vault.listPatientDirectory();
    expect(entry.header).toMatchObject({dobISO:'2014-10-22'});

    // 21.10.2014 gives the same 12 years 1 month on 22.11.2026, so only the dates differ.
    d.draft.user.dobISO = '2014-10-21';
    const input = d.begin(), select = {patientId:created.patientId};
    const blocked = {status:'choose', candidates:[{patientId:created.patientId, dobISO:'2014-10-22',
      enteredDobISO:'2014-10-21', age:12, ageMonths:1, mismatch:true, conflict:'data urodzenia'}]};
    const before = await d.vault.getPatient(created.patientId);
    expect(await d.save(input)).toMatchObject(blocked);
    // Nawet bez pośrednictwa okna wyboru nie można powtórzyć dawnego przypisania.
    expect(await d.save({...input, choice:select})).toMatchObject(blocked);
    expect(await d.vault.getPatientVisits(created.patientId)).toEqual([first]);
    expect(await d.vault.getPatient(created.patientId)).toEqual(before);

    d.draft.user.dobISO = '2014-10-22';
    expect(await d.save({...input, choice:select})).toMatchObject({status:'saved', patientId:created.patientId});
    const visits = await d.vault.getPatientVisits(created.patientId);
    expect(visits).toHaveLength(2);
    expect(visits.find(row => row.visitId === input.visit.visitId).payload.user).toMatchObject({dobISO:'2014-10-22', age:12, ageMonths:1});
    expect(await d.vault.listPatients()).toHaveLength(1);
  });
  it.each([null, '2021-10-22'])('rejects a child attached to a 46-year-old homonym with no DOB (typed %s)', async dobISO => {
    const d = await device();
    d.sex('M');
    const old = await d.vault.savePatient({name:d.draft.name, user:{...d.draft.user, age:46, height:168, weight:55,
      measuredAtISO:'2026-10-22'}, guardian:{name:'Fikcyjny opiekun'}}, {dedup:false});
    const before = await d.vault.getPatient(old.patientId);
    Object.assign(d.draft.user, {age:5, weight:17, height:105, dobISO});
    const input = d.begin(), choice = {patientId:old.patientId};
    expect(await d.save({...input, choice})).toMatchObject({status:'choose',
      candidates:[{patientId:old.patientId, age:46, conflict:'wiek'}]});
    expect(await d.vault.getPatient(old.patientId)).toEqual(before);
    const separate = await d.save({...input, choice:{newPatient:true}});
    expect(separate.patientId).not.toBe(old.patientId);
    const [visit] = await d.vault.getPatientVisits(separate.patientId);
    expect(visit.payload.user).toMatchObject({age:5, height:105, weight:17});
    expect(visit.payload.guardian).toBeUndefined();
    expect(await d.vault.getPatient(old.patientId)).toEqual(before);
  });
  it('rejects conflicting sex and reopens the chooser if the displayed chart has changed', async () => {
    const d = await device();
    d.sex('F');
    const {patientId} = await d.save(d.begin()), input = d.begin();
    d.sex('M');
    const {candidates:[shown]} = await d.save(input);
    expect(await d.save({...input, choice:{patientId, shown}})).toMatchObject({status:'choose', candidates:[{conflict:'płeć'}]});
    d.sex('F');
    const {profile} = await d.vault.getPatient(patientId);
    const changed = await d.vault.savePatientProfile({patientId, expectedRevisionId:profile.revisionId,
      data:{...profile.data, advanced:{motherHeight:166}}});
    expect(await d.save({...input, choice:{patientId, shown}})).toMatchObject({status:'choose',
      candidates:[{patientId, revisionId:changed.revisionId}]});
    expect(await d.vault.getPatientVisits(patientId)).toHaveLength(1);
  });
  it('checks age in both directions using the measurement dates, including a previous year and a short month', async () => {
    const d = await device();
    d.sex('M');
    const original = d.begin('2026-02-28');
    d.draft.user.ageMonths = 4;
    const {patientId} = await d.save(original);
    d.draft.user.ageMonths = 1;
    const input = d.begin('2025-11-22'), choice = {patientId};
    expect(await d.save({...input, choice})).toMatchObject({status:'saved', patientId});
    d.draft.user.ageMonths = 2;
    expect(await d.save({...d.begin('2025-11-22'), choice})).toMatchObject({status:'choose', candidates:[{conflict:'wiek'}]});
  });
  it('completes the birth date of an edited chart that has none, as one profile revision, and writes the visit once', async () => {
    const d = await device();
    const old = await d.vault.savePatient({name:'Testowa Osoba',user:{firstName:'Osoba',lastName:'Testowa',age:12,ageMonths:1,sex:'M',height:140,weight:30}}, {dedup:false});
    const legacy = (await d.vault.getPatient(old.patientId)).profile;
    const edited = await d.vault.savePatientProfile({patientId:old.patientId, expectedRevisionId:legacy.revisionId,
      data:{...legacy.data, advanced:{...legacy.data.advanced, motherHeight:165}}});
    expect(edited).toMatchObject({status:'ready', data:{user:{dobISO:null}}});
    d.sex('M'); d.draft.user.dobISO = '2014-10-22';
    const input = d.begin(), select = {patientId:old.patientId};
    expect(await d.save(input)).toMatchObject({status:'choose', candidates:[{patientId:old.patientId, dobISO:'', mismatch:false}]});
    expect(await d.save({...input, choice:select})).toMatchObject({status:'saved', patientId:old.patientId});
    const profile = (await d.vault.getPatient(old.patientId)).profile;
    expect(profile).toMatchObject({status:'ready', data:{user:{dobISO:'2014-10-22', sex:'M'}, advanced:{motherHeight:165}}});
    expect(profile.history).toHaveLength(edited.history.length + 1);
    const [entry] = await d.vault.listPatientDirectory();
    expect(entry.header.dobISO).toBe('2014-10-22');
    const visits = await d.vault.getPatientVisits(old.patientId);
    expect(visits).toHaveLength(2);
    expect(visits.find(row => row.visitId === input.visit.visitId).payload.user).toMatchObject({dobISO:'2014-10-22'});
    // The next intake with the same date finds the completed chart and adds no revision.
    const next = d.begin();
    expect(await d.save({...next, choice:select})).toMatchObject({status:'saved', patientId:old.patientId});
    expect((await d.vault.getPatient(old.patientId)).profile.history).toHaveLength(profile.history.length);
  });
  it('accepts a typed birth date but refuses one that the form loaded from a chart', async () => {
    const d = await device();
    d.draft.user.dobISO = '2014-10-22';
    const birthDate = {dataset:{dobSource:'record'}};
    const lookup = d.win.document.getElementById;
    d.win.document.getElementById = key => key === 'dobInput' ? birthDate : lookup(key);
    await expect(d.save(d.begin())).rejects.toThrow('Otwórz pustą Szybką ścieżkę');
    expect(await d.vault.listPatients()).toEqual([]);
    delete birthDate.dataset.dobSource;
    expect((await d.save(d.begin())).status).toBe('saved');
  });
  it('commits a missing edited profile DOB and its visit together, including after a failed write and retry', async () => {
    const d = await device();
    d.sex('M');
    const {patientId} = await d.save(d.begin());
    const {profile} = await d.vault.getPatient(patientId);
    const edited = await d.vault.savePatientProfile({patientId, expectedRevisionId:profile.revisionId,
      data:{...profile.data, advanced:{motherHeight:166}}});
    const before = await d.vault.getPatient(patientId);
    d.draft.user.dobISO = '2014-10-22';
    const input = {...d.begin(), choice:{patientId}};
    const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
    d.adapter.commitRapidVisitForUser = async (_account, change) => {
      expect(change.profile.note.patientId).toBe(patientId);
      throw new Error('Test odmowy transakcji');
    };
    await expect(d.save(input)).rejects.toThrow('Test odmowy transakcji');
    expect(await d.vault.getPatient(patientId)).toEqual(before);
    d.adapter.commitRapidVisitForUser = commit;
    expect(await d.save(input)).toMatchObject({status:'saved', patientId});
    expect(await d.vault.getPatientVisits(patientId)).toHaveLength(2);
    const current = (await d.vault.getPatient(patientId)).profile;
    expect(current.history).toHaveLength(edited.history.length + 1);
    expect(current.data.user.dobISO).toBe('2014-10-22');
  });
  it('checks the exact profile revision set again at commit before appending a visit', async () => {
    const d = await device();
    d.sex('M');
    const {patientId} = await d.save(d.begin());
    const {profile} = await d.vault.getPatient(patientId);
    const edited = await d.vault.savePatientProfile({patientId, expectedRevisionId:profile.revisionId,
      data:{...profile.data, advanced:{motherHeight:166}}});
    const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
    d.adapter.commitRapidVisitForUser = async (account, change) => {
      const current = await d.adapter.getPatientNoteForUser(account, edited.revisionId);
      const injected = 'prf-' + globalThis.crypto.randomUUID();
      await d.adapter.putPatientNoteForUser(account, {...current, id:injected});
      try { return await commit(account, change); }
      finally { await d.adapter.removePatientNoteForUser(account, injected); }
    };
    await expect(d.save({...d.begin(), choice:{patientId}})).rejects.toThrow('Dane kartoteki zmieniły się');
    expect(await d.vault.getPatientVisits(patientId)).toHaveLength(1);
    expect((await d.vault.getPatient(patientId)).profile).toEqual(edited);
  });
  it('aborts a stale commit before either encrypted row is visible and permits a clean retry', async () => {
    const d = await device(), options = d.begin();
    let active = true;
    options.isCurrent = () => active;
    const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
    d.adapter.commitRapidVisitForUser = (...args) => {active = false; return commit(...args);};
    await expect(d.save(options)).rejects.toThrow();
    expect(await d.vault.listPatients()).toHaveLength(0);
    expect((await d.vault.exportSyncPayload()).patients).toHaveLength(0);
    active = true; d.adapter.commitRapidVisitForUser = commit;
    expect((await d.save(options)).status).toBe('saved');
  });
  it('serializes automatic new records for a shared name and never switches an owner', async () => {
    const d = await device(), first = d.begin(), second = d.begin();
    const results = await Promise.allSettled([d.save(first),d.save(second)]);
    expect(results.filter(row=>row.status==='fulfilled' && row.value.status==='saved')).toHaveLength(1);
    expect(await d.vault.listPatients()).toHaveLength(1);
    const other = d.begin(); d.win.sessionStorage.setItem('vildaCurrentPatientId','different');
    expect(()=>d.save(other)).toThrow();
  });
});

it('adds an infant visit without a birth date and carries history from the newest clinical visit even after a backdated entry', async () => {
  const d = await device();
  d.draft.user = {...d.draft.user, age:0, ageMonths:3, height:60, weight:5.8};
  function prior(day, months, fatherHeight) {
    const visit = d.win.VildaVisitContext.beginNew({clinicalDateISO:day});
    return {name:d.draft.name, visit, user:{...d.draft.user, sex:'', ageMonths:months, measuredAtISO:day},
      advanced:{fatherHeight}, guardian:{name:'Opiekun '+months}};
  }
  const newer = await d.vault.savePatient(prior('2026-11-01', 2, 183), {dedup:false});
  const backdated = await d.vault.savePatient(prior('2026-10-01', 1, 169), {patientId:newer.patientId});
  const original = await d.vault.getPatientVisits(newer.patientId);
  expect(original.map(row => row.snapshotId)).toEqual([newer.snapshotId,backdated.snapshotId]);
  expect((await d.vault.getLatestSnapshot(newer.patientId)).snapshotId).toBe(backdated.snapshotId);
  const input = d.begin(), match = await d.save(input);
  expect(match).toMatchObject({status:'choose',candidates:[{patientId:newer.patientId, dobISO:'', mismatch:false}]});
  const result = await d.save({...input,choice:{patientId:newer.patientId}});
  expect(result).toMatchObject({status:'saved',patientId:newer.patientId});
  const [current,...previous] = await d.vault.getPatientVisits(newer.patientId);
  expect(previous).toEqual(original);
  expect(current.payload).toMatchObject({guardian:{name:'Opiekun 2'},advanced:{fatherHeight:183},
    user:{age:0,ageMonths:3,height:60,weight:5.8}});
  expect(current.payload.user).not.toHaveProperty('dobISO');
});

it('checks the clinical source inside the atomic commit, including legacy records without updatedAtISO', async () => {
  const d = await device(), previous = await d.save(d.begin()), account = d.vault.getCurrentUser().userId;
  const raw = await d.adapter.getSnapshotForUser(account, previous.snapshotId);
  delete raw.updatedAtISO;
  await d.adapter.putSnapshotForUser(account, raw);
  const options = {...d.begin(), choice:{patientId:previous.patientId}};
  const commit = d.adapter.commitRapidVisitForUser.bind(d.adapter);
  d.adapter.commitRapidVisitForUser = async (user, change) => {
    await d.adapter.putSnapshotForUser(account, {...raw, rev:raw.rev+1});
    return commit(user, change);
  };
  await expect(d.save(options)).rejects.toThrow('Dane ostatniej wizyty');
  expect(await d.vault.getPatientVisits(previous.patientId)).toHaveLength(1);
  d.adapter.commitRapidVisitForUser = commit;
  expect((await d.save(options)).status).toBe('saved');
  expect(await d.vault.getPatientVisits(previous.patientId)).toHaveLength(2);
});
