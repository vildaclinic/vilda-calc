import { afterEach, describe, expect, it } from 'vitest';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { rebuildTestBackup } from '../support/rebuild-test-backup.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const devices = [];
const clone = value => JSON.parse(JSON.stringify(value));
const PATIENT = { name: 'Fikcyjny Pacjent Profilu', user: { firstName: 'Pacjent Profilu', lastName: 'Fikcyjny', sex: 'F', age: 10,
  dobISO: '2016-11-03', measuredAtISO: '2026-11-03', height: 139, weight: 30.2 },
  guardian: { name: 'Fikcyjny Opiekun', phone: '000-000-000' }, advanced: { motherHeight: 165, fatherHeight: 180,
    boneAgeYears: 9, data: { measurements: [{ ageMonths: 108, height: 132 }] } },
  perinatal: { gestationalWeeks: 37, birthWeightG: 2450, sdsSourceLabel: 'Fikcyjne zapisane źródło' },
  birth: { weeks: '37', weight: '2450', sourceKeys: ['niklasson'], hasComputed: false }, puberty: { onsetAgeYears: 9, assessment: { fictional: true } } };
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; } };
}
function observeWebCrypto(observe) {
  const platform = globalThis.crypto;
  if (!observe) return platform;
  const subtle = new Proxy(platform.subtle, { get(target, method) {
    const value = Reflect.get(target, method, target);
    if (typeof value !== 'function') return value;
    return async (...args) => {
      const algorithm = args[0];
      if (algorithm?.name === 'AES-GCM') {
        const identity = algorithm.additionalData ? JSON.parse(new TextDecoder().decode(algorithm.additionalData)) : null;
        await observe(method, identity?.[3], algorithm.iv);
      }
      return value.apply(target, args);
    };
  } });
  return { subtle, getRandomValues: platform.getRandomValues.bind(platform), randomUUID: platform.randomUUID.bind(platform) };
}
async function device({ seed = true, account = true, preview = true, ephemeral = true, paired = false, observe } = {}) {
  const win = { crypto: observeWebCrypto(observe), TextEncoder, TextDecoder, btoa, atob, localStorage: storage(), sessionStorage: storage(),
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, document: { hidden: false, addEventListener() {}, removeEventListener() {} } };
  win.window = win; win.self = win; win.top = win;
  win.__VILDA_HOME_GABINET_PREVIEW__ = preview;
  for (const file of ['vilda_crypto.js', 'vilda_vault.js']) loadBrowserScript(file, win);
  const vault = win.VildaVault, adapter = vault.createInMemoryAdapter();
  vault.setEphemeralMode(ephemeral); vault.setStorageAdapter(adapter); devices.push(vault);
  const password = 'Fictional#ProfileOnly!2026';
  if (account) {
    const options = { iterations: 1000, label: 'Fikcyjny sejf kartoteki', deferServerContact: true };
    if (paired) await profilTegoSamegoKonta(win, password, options);
    else await vault.createUser(password, options);
  }
  const patientId = account && seed ? (await vault.savePatient(clone(PATIENT))).patientId : null;
  return { win, vault, adapter, patientId, password, userId: vault.getCurrentUser()?.userId || null };
}
afterEach(() => devices.splice(0).forEach(vault => vault.lock('fictional-profile-test-complete')));
async function profile(d, patientId = d.patientId) { return (await d.vault.getPatient(patientId)).profile; }
async function save(d, changes, patientId = d.patientId) {
  const before = await profile(d, patientId), data = clone(before.data); changes(data);
  return d.vault.savePatientProfile({ patientId, expectedRevisionId: before.revisionId, data });
}

async function firstVisit(d) {
  const {vault, patientId} = d;
  const source = await vault.getLatestSnapshot(patientId);
  const initial = await profile(d);
  const visit = {version:1, visitId:globalThis.crypto.randomUUID(), patientId,
    createdAtISO:'2026-11-04T10:00:00.000Z', clinicalDateISO:'2026-11-04', origin:'explicit'};
  const draft = {...clone(PATIENT), visit};
  const options = {patientId, dedup:false, baselinePayload:source.payload,
    firstVisit:{patientId,visitId:visit.visitId,isCurrent:()=>true},
    zrodloWizyty:{snapshotId:source.snapshotId, rev:source.rev, updatedAtISO:source.updatedAtISO || source.savedAtISO,
      contentDigest:await vault.visitContentDigest(source.payload), profileRevisionId:initial.revisionId}};
  return {draft, options, initial, visit};
}

async function withoutBirthDate(paired = false) {
  const d = await device({seed:false, paired});
  const seed = clone(PATIENT);
  delete seed.user.dobISO;
  d.patientId = (await d.vault.savePatient(seed)).patientId;
  await save(d, data => { data.guardian.name = 'Fikcyjna opiekunka z kartoteki'; });
  return d;
}

async function reviseVisit({vault, patientId}, snapshotId, fields) {
  const row = (await vault.getPatientVisits(patientId)).find(item => item.snapshotId === snapshotId);
  const expectedVisit = {patientId, snapshotId, visitId:row.visitId, revision:row.rev,
    contentDigest:await vault.visitContentDigest(row.payload), isCurrent:() => true};
  const updated = clone(row.payload);
  Object.assign(updated.user, fields);
  return vault.updateSnapshotPayload(patientId, snapshotId, updated, {expectedVisit});
}

describe('immutable patient profiles through the real encrypted vault', () => {
  it.each([
    ['OLAF', 3, 95, 16, '2026-11-03'],
    ['WHO', 2, 86, 12, '2025-11-04'],
  ])('refuses a first visit if history recovery replaces its %s result with another grid or measurement', async (grid, age, height, weight, day) => {
    const d = await device({ seed: false }), { win, vault } = d;
    const before = {
      version: 1, name: 'Fikcyjny Pomiar', user: { firstName: 'Pomiar', lastName: 'Fikcyjny', sex: 'M',
        age, ageMonths: 0, height, weight, measuredAtISO: day },
      zscore: { dataSource: 'WHO' },
      advanced: { motherHeight: 165, data: { currentAgeMonths: age * 12, currentHeight: height, measurements: [],
        calculationFingerprint: `M~${age}~0~${height}~${weight}~~165~~~~~WHO~{}~~{}` } },
    };
    d.patientId = (await vault.savePatient(before, { dedup: false })).patientId;
    const { visit, options } = await firstVisit(d);
    const previous = await vault.getPatientVisits(d.patientId);
    const messages = [];
    Object.assign(win.document, { readyState: 'loading', getElementById: () => null, querySelector: () => null,
      querySelectorAll: () => [], dispatchEvent() {} });
    Object.assign(win, {
      location: { pathname: '/index.html' }, lastLoadedData: clone(options.baselinePayload),
      VildaHomeGabinet: { isAvailable: () => true },
      VildaHomeEncounter: {
        canSave: id => id === d.patientId, state: () => ({ visitId: visit.visitId, busy: true }),
        captureReceipt: () => () => true, revisionTarget: () => null, optionalField: () => false,
        sourceVersion: () => ({ ...options.zrodloWizyty, patientId: d.patientId }),
      },
      VildaStatusBar: { pokaz: message => { messages.push(message); return true; }, wyczysc() {} },
    });
    win.sessionStorage.setItem('vildaCurrentPatientId', d.patientId);
    loadBrowserScript('vilda_advanced_growth.js', win);
    loadBrowserScript('vilda_data_import_export.js', win);
    const api = win.VildaDataImportExport;
    // The previous observation and parental height were removed in this new form.
    const draft = { version: 1, name: before.name, visit, zscore: { dataSource: grid },
      user: { ...before.user, age: 3, height: 95, weight: 16, measuredAtISO: visit.clinicalDateISO },
      advanced: { data: { currentAgeMonths: 36, currentHeight: 95, measurements: [],
        calculationFingerprint: `M~3~0~95~16~~~~~~~${grid}~{}~~{}` } } };
    const save = () => api.saveUserDataWithReceipt({ collectUserData: () => clone(draft) });
    expect(await save()).toMatchObject({ saved: false });
    expect(await vault.getPatientVisits(d.patientId)).toEqual(previous);
    expect(messages).toContainEqual(expect.objectContaining({ ton: 'blad', tekst: expect.stringContaining('Wróć do wizyty') }));
    // Reinsert the actual previous observation, then retry the same visit.
    const restored = clone(options.baselinePayload);
    api._ensureCurrentMeasurementInHistory(restored);
    draft.advanced.data.measurements = restored.advanced.data.measurements;
    draft.advanced.data.calculationFingerprint = `M~3~0~95~16~~~~~~~${grid}~{}~${age*12}/${height}.00/${weight}.00/~{}`;
    expect(await save()).toMatchObject({ saved: true, patientId: d.patientId });
    const after = await vault.getPatientVisits(d.patientId);
    expect(after).toHaveLength(2);
    expect(after.find(row => row.visitId === visit.visitId)?.payload).toMatchObject({
      zscore: { dataSource: grid }, advanced: { motherHeight: 165, data: draft.advanced.data },
    });
    expect(after.find(row => row.visitId === previous[0].visitId)).toEqual(previous[0]);
  });

  it.each(['unchanged','changed','conflict','race'])('validates the profile at first visit commit (%s)', async mode => {
    const a = await device({paired:true});
    const {vault, patientId} = a;
    const {draft, options, visit} = await firstVisit(a);
    if (mode === 'unchanged') {
      await vault.savePatient(draft, options);
      expect((await vault.getPatientVisits(patientId)).some(row => row.visitId === visit.visitId)).toBe(true);
      return;
    }
    const b = await device({paired:true,seed:false});
    await b.vault.mergeSyncPayload(await vault.exportSyncPayload());
    await save(b, data => { data.user.dobISO = '2016-10-12'; data.user.sex = 'M'; }, patientId);
    if (mode === 'conflict') await save(a, data => { data.user.lastName = 'Inna'; });
    if (mode === 'race') {
      const put = a.adapter.putPatientForUser.bind(a.adapter);
      const notes = await b.adapter.listPatientNotesForUser(b.userId, patientId);
      expect(notes.length).toBeGreaterThan(0);
      a.adapter.putPatientForUser = async (...args) => {
        for (const n of notes) await a.adapter.putPatientNoteForUser(a.userId, n);
        return put(...args);
      };
    } else {
      await vault.mergeSyncPayload(await b.vault.exportSyncPayload());
      const current = await profile(a);
      if (mode === 'conflict') expect(current.status).toBe('conflict');
      else expect(current.data.user).toMatchObject({dobISO:'2016-10-12', sex:'M'});
    }
    const before = await vault.getPatientVisits(patientId);
    await expect(vault.savePatient(draft, options)).rejects.toMatchObject({code:'VISIT_REVISION_CHANGED'});
    expect(await vault.getPatientVisits(patientId)).toEqual(before);
  });

  it.each(['first', 'later'])('fills only the missing profile birth date on the %s save of a visit', async moment => {
    const d = await withoutBirthDate(), {vault, patientId} = d;
    const {draft, options, initial} = await firstVisit(d);
    expect(initial.status).toBe('ready');
    expect(initial.data.user.dobISO).toBeNull();
    const changes = [];
    vault.onPatientNoteChanged(event => changes.push(event));
    if (moment === 'first') {
      await vault.savePatient(draft, options);
    } else {
      const empty = clone(draft);
      delete empty.user.dobISO;
      const {snapshotId} = await vault.savePatient(empty, options);
      expect(await profile(d)).toEqual(initial);
      await reviseVisit(d, snapshotId, {dobISO:draft.user.dobISO});
    }
    const after = await profile(d), expected = clone(initial.data);
    expected.user.dobISO = draft.user.dobISO;
    expect(after.data).toEqual(expected);
    expect(after.history).toHaveLength(initial.history.length + 1);
    expect(after.history).toContainEqual(initial.history[0]);
    expect(after.history.find(entry => entry.revisionId === after.revisionId).parents).toEqual([initial.revisionId]);
    expect(changes).toEqual([{id:after.revisionId, patientId, action:'save'}]);
    expect((await vault.getPatientVisits(patientId)).find(row => row.visitId === draft.visit.visitId).payload.user.dobISO)
      .toBe(draft.user.dobISO);
  });

  it.each(['latest', 'earlier', 'correction'])('keeps the birth date available across legacy visits (%s)', async mode => {
    const d = await device({seed:false});
    const seed = clone(PATIENT);
    delete seed.user.dobISO;
    const {patientId, snapshotId} = await d.vault.savePatient(seed);
    d.patientId = patientId;
    const {draft, options, initial} = await firstVisit(d);
    expect(initial.status).toBe('legacy');
    if (mode === 'earlier') draft.visit.clinicalDateISO = '2026-11-01';
    if (mode === 'correction') delete draft.user.dobISO;
    await d.vault.savePatient(draft, options);
    if (mode === 'correction') {
      const newer = await d.vault.getLatestSnapshot(patientId);
      await reviseVisit(d, snapshotId, {dobISO:PATIENT.user.dobISO});
      expect(await d.vault.getLatestSnapshot(patientId)).toEqual(newer);
    }
    const after = await profile(d);
    expect(after.data.user.dobISO).toBe(PATIENT.user.dobISO);
    expect(after.status).toBe(mode === 'latest' ? 'legacy' : 'ready');
    expect(after.history).toHaveLength(mode === 'latest' ? 0 : 1);
  });

  it('refuses to rewrite unrelated legacy fields while adding a birth date', async () => {
    const d = await device({seed:false});
    const seed = clone(PATIENT);
    delete seed.user.dobISO;
    seed.guardian.name = '  Fikcyjna opiekunka  ';
    d.patientId = (await d.vault.savePatient(seed)).patientId;
    const {draft, options, initial} = await firstVisit(d);
    draft.visit.clinicalDateISO = '2026-11-01';
    const before = await d.vault.getPatientVisits(d.patientId);
    await expect(d.vault.savePatient(draft, options)).rejects.toMatchObject({code:'PATIENT_PROFILE_INVALID'});
    expect(await profile(d)).toEqual(initial);
    expect(await d.vault.getPatientVisits(d.patientId)).toEqual(before);
  });

  it('preserves an existing profile birth date even if the visit has a different date', async () => {
    const d = await device();
    const current = await save(d, data => { data.user.dobISO = '2016-10-12'; });
    const {draft, options} = await firstVisit(d);
    const changes = [];
    d.vault.onPatientNoteChanged(event => changes.push(event));
    const saved = await d.vault.savePatient(draft, options);
    expect(d.vault.getCommittedSavePayload(saved).user.dobISO).toBe(PATIENT.user.dobISO);
    expect(await profile(d)).toEqual(current);
    expect(changes).toEqual([]);
  });

  it('does not reintroduce a removed birth date when correcting a measurement on a visit that already had it', async () => {
    const d = await device();
    const cleared = await save(d, data => { delete data.user.dobISO; });
    const [row] = await d.vault.getPatientVisits(d.patientId);
    expect(row.payload.user.dobISO).toBe(PATIENT.user.dobISO);
    await reviseVisit(d, row.snapshotId, {height:140});
    expect(await profile(d)).toEqual(cleared);
  });

  it('commits neither a visit nor its birth date if another profile revision arrives at commit', async () => {
    const a = await withoutBirthDate(true), b = await device({paired:true, seed:false});
    const {vault, patientId} = a;
    const {draft, options} = await firstVisit(a);
    await b.vault.mergeSyncPayload(await vault.exportSyncPayload());
    const competing = await save(b, data => { data.guardian.name = 'Fikcyjny opiekun B'; }, patientId);
    const note = await b.adapter.getPatientNoteForUser(b.userId, competing.revisionId);
    const before = await vault.getPatientVisits(patientId), changes = [];
    vault.onPatientNoteChanged(event => changes.push(event));
    const put = a.adapter.putPatientForUser.bind(a.adapter);
    a.adapter.putPatientForUser = async (...args) => {
      await a.adapter.putPatientNoteForUser(a.userId, note);
      return put(...args);
    };
    await expect(vault.savePatient(draft, options)).rejects.toMatchObject({code:'VISIT_REVISION_CHANGED'});
    expect(await vault.getPatientVisits(patientId)).toEqual(before);
    expect(await profile(a)).toEqual(competing);
    expect(changes).toEqual([]);
  });

  it('retains the profile and exposes the visit name when another device saves under its former interface', async () => {
    const current = await device({ paired: true }), older = await device({ paired: true, seed: false, preview: false });
    const revision = await save(current, data => { data.user.lastName = 'Kartoteka Fikcyjna'; });
    await older.vault.mergeSyncPayload(await current.vault.exportSyncPayload());
    const payload = clone(PATIENT);
    payload.user.lastName = 'Wizyta Fikcyjna';
    payload.name = payload.user.lastName + ' ' + payload.user.firstName;
    payload.user.height = 145;
    await older.vault.savePatient(payload, { patientId: current.patientId, dedup: false });
    await current.vault.mergeSyncPayload(await older.vault.exportSyncPayload());
    const [row] = await current.vault.listPatientDirectory();
    expect(row.patientId).toBe(current.patientId);
    expect(row.header).toMatchObject({ name: 'Kartoteka Fikcyjna Pacjent Profilu', visitHeaderName: payload.name });
    expect(row.header.profileCard).toEqual({ revisionId: revision.revisionId, parents: true, birthWeight: true });
    const [publicSource] = await current.vault.listPatients({ strict: true });
    expect(publicSource.header).not.toHaveProperty('profileCard');
    loadBrowserScript('vilda_global_search.js', current.win);
    const search = current.win.VildaGlobalSearch.create({vault:current.vault, document:current.win.document});
    try {
      for (const query of [row.header.name, payload.name]) {
        const matches = await search.search(query);
        expect(matches.map(match => match.patientId)).toEqual([current.patientId]);
        expect(matches[0]).toMatchObject({kind:'patient', title:row.header.name, body:'W zapisie wizyty: ' + payload.name});
        expect(matches[0].source).toEqual(publicSource);
      }
    } finally { search.destroy(); }
    expect((await profile(current)).revisionId).toBe(revision.revisionId);
    expect((await older.vault.listPatientDirectory())[0].header.name).toBe(payload.name);
    const stored = await current.vault.getLatestSnapshot(current.patientId);
    expect(stored.payload.user).toMatchObject({ lastName: payload.user.lastName, height: 145 });
    const exported = JSON.stringify(await current.vault.exportSyncPayload());
    expect(exported).not.toContain('visitHeaderName');
    expect(exported).not.toContain('profileCard');
  });
  it('keeps non-preview patient reads and explicit visit saves free of profile lookups', async () => {
    const d = await device(), saved = await save(d, data => { data.user.lastName = 'Fikcyjny Profil Zmieniony'; });
    const original = d.adapter.listPatientNotesForUser.bind(d.adapter); let reads = 0;
    d.adapter.listPatientNotesForUser = function (...args) { reads += 1; return original(...args); };
    d.win.__VILDA_HOME_GABINET_PREVIEW__ = false;
    const legacy = await d.vault.getPatient(d.patientId);
    expect(legacy).not.toHaveProperty('profile'); expect(legacy.header.name).toBe(PATIENT.name);
    expect((await d.vault.listPatientDirectory())[0].header.name).toBe(PATIENT.name);
    expect(reads).toBe(0);
    await d.vault.savePatient(clone(PATIENT), { patientId: d.patientId, dedup: false });
    expect(reads).toBe(0);
    d.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    await d.vault.savePatient(clone(PATIENT), { patientId: d.patientId, dedup: false });
    expect(reads).toBe(0);
    expect((await profile(d)).revisionId).toBe(saved.revisionId);
  });
  it('can read the same visit history after the directory check without repeating the profile lookup', async () => {
    const d = await device();
    await save(d, data => { data.user.lastName = 'Fikcyjna aktualna kartoteka'; });
    const directory = await d.vault.listPatients({ strict: true });
    expect(directory[0].header.lastName).toBe('Fikcyjna aktualna kartoteka');
    const normal = await d.vault.getPatientVisits(d.patientId);
    expect(normal).toHaveLength(1);

    d.adapter.listPatientNotesForUser = async () => { throw new Error('Fikcyjny błąd odczytu profilu'); };
    const historyOnly = { includeProfile: false };
    expect(await d.vault.getPatientVisits(d.patientId, historyOnly)).toEqual(normal);
    await expect(d.vault.getPatientVisits(d.patientId)).rejects.toThrow('Fikcyjny błąd odczytu profilu');
    await expect(d.vault.listPatients({ strict: true })).rejects.toThrow('Fikcyjny błąd odczytu profilu');
    expect(await d.vault.getPatientVisits('fikcyjna-nieistniejąca-kartoteka', historyOnly)).toEqual([]);

    d.vault.lock('fictional-visit-history-test');
    await expect(d.vault.getPatientVisits(d.patientId, historyOnly)).rejects.toThrow();
  });
  it('skips exactly the AES header read vouched for by this user’s strict directory', async () => {
    const calls = [];
    const d = await device({ ephemeral: false, observe(method, kind, iv) {
      if (method === 'decrypt') calls.push({ kind, iv: Buffer.from(iv).toString('base64') });
    } });
    const [entry] = await d.vault.listPatients({ strict: true });
    const stored = await d.adapter.getPatientForUser(d.userId, d.patientId);
    const history = directoryEntry => d.vault.getPatientVisits(d.patientId, { includeProfile: false, directoryEntry });
    const headerReads = () => calls.filter(call => call.kind === 'header' && call.iv === stored.headerCipher.iv).length;
    calls.length = 0;
    const normal = await history();
    expect(headerReads()).toBe(1);
    const coldReads = calls.length;
    calls.length = 0;
    expect(await history(entry)).toEqual(normal);
    expect(headerReads()).toBe(0);
    expect(calls).toHaveLength(coldReads - 1);

    expect((await d.vault.getPatient(d.patientId, {}, entry)).header.name).toBe(PATIENT.name);
    const [nonStrict] = await d.vault.listPatients();
    calls.length = 0;
    for (const unverified of [clone(entry), {}, nonStrict]) expect(await history(unverified)).toEqual(normal);
    expect(headerReads()).toBe(3);

    d.vault.lock('fictional-relogin');
    await d.vault.unlockUser(d.userId, d.password);
    calls.length = 0;
    expect(await history(entry)).toEqual(normal);
    expect(headerReads()).toBe(1);

    const [fresh] = await d.vault.listPatients({ strict: true });
    const cipher = stored.headerCipher;
    const corrupt = { iv: cipher.iv, data: (cipher.data[0] === 'A' ? 'B' : 'A') + cipher.data.slice(1) };
    await d.adapter.putPatientForUser(d.userId, { ...stored, headerCipher: corrupt });
    calls.length = 0;
    await expect(history(fresh)).rejects.toThrow();
    expect(headerReads()).toBe(0);
  });
  it('reads legacy facts without writing or copying visit assessments into the profile', async () => {
    const d = await device(), snapshots = clone(await d.adapter.listSnapshotsForUser(d.userId, d.patientId));
    const current = await profile(d);
    expect(current.status).toBe('legacy'); expect(current.revisionId).toMatch(/^legacy:[a-f0-9]{64}$/);
    expect(current.data.advanced).toEqual({ motherHeight: 165, fatherHeight: 180 });
    expect(current.data.puberty).toEqual({ onsetAgeYears: 9 }); expect(current.data).not.toHaveProperty('birth');
    expect(await d.adapter.listPatientNotesForUser(d.userId)).toEqual([]);
    expect(await d.adapter.listSnapshotsForUser(d.userId, d.patientId)).toEqual(snapshots);
  });
  it('saves encrypted profile revisions without altering any snapshot and projects identity consistently', async () => {
    const d = await device(), snapshots = clone(await d.adapter.listSnapshotsForUser(d.userId, d.patientId));
    const current = await save(d, data => { data.user.lastName = 'Fikcyjna Zmieniona'; data.guardian.name = 'Fikcyjny Nowy Opiekun'; });
    expect(current.status).toBe('ready'); expect(current.history).toHaveLength(1); expect(current.revisionId).toMatch(/^prf-/);
    expect(await d.adapter.listSnapshotsForUser(d.userId, d.patientId)).toEqual(snapshots);
    const rows = await d.adapter.listPatientNotesForUser(d.userId);
    expect(rows).toHaveLength(1); expect(rows[0]).not.toHaveProperty('profileContext');
    expect(d.win.VildaPatientRecordCrypto.format(rows[0].bodyCipher)).toBe(1);
    expect(JSON.stringify(rows)).not.toContain('Fikcyjny Nowy Opiekun');
    expect((await d.vault.getPatient(d.patientId)).header.name).toBe('Fikcyjna Zmieniona Pacjent Profilu');
    expect((await d.vault.listPatientDirectory())[0].header.name).toBe('Fikcyjna Zmieniona Pacjent Profilu');
    expect(await d.vault.findSameNamePatients('Fikcyjna Zmieniona Pacjent Profilu')).toHaveLength(1);
    expect(await d.vault.listPatientNotesForPatient(d.patientId)).toEqual([]);
    expect(await d.vault.listAllPatientNotes()).toEqual([]); expect(await d.vault.getPatientNote(current.revisionId)).toBeNull();
    expect((await d.vault.listPatientTimelineEvents(d.patientId)).some(row => row.noteId === current.revisionId)).toBe(false);
    const transport = await d.vault.exportSyncPayload();
    expect(transport.patientNotes).toHaveLength(1); expect(transport.patientNotes[0].profileContext.data.guardian.name).toBe('Fikcyjny Nowy Opiekun');
  });
  it('does not write no-op edits and refuses stale forms and ordinary mutation/removal of a revision', async () => {
    const d = await device(), legacy = await profile(d);
    expect(await d.vault.savePatientProfile({ patientId: d.patientId, expectedRevisionId: legacy.revisionId, data: clone(legacy.data) })).toMatchObject({ unchanged: true });
    expect(await d.adapter.listPatientNotesForUser(d.userId)).toEqual([]);
    const current = await save(d, data => { data.guardian.name = 'Fikcyjna Zmiana A'; });
    await expect(d.vault.savePatientProfile({ patientId: d.patientId, expectedRevisionId: legacy.revisionId, data: legacy.data })).rejects.toMatchObject({ code: 'PATIENT_PROFILE_CONFLICT' });
    await expect(d.vault.savePatientNote({ id: current.revisionId, patientId: d.patientId, body: 'Niedozwolona edycja' })).rejects.toMatchObject({ code: 'PATIENT_PROFILE_IMMUTABLE' });
    await expect(d.vault.removePatientNote(current.revisionId)).rejects.toMatchObject({ code: 'PATIENT_PROFILE_IMMUTABLE' });
    expect((await profile(d)).history).toHaveLength(1);
  });
  it('retains simultaneous offline branches and resolves them by appending a revision with both parents', async () => {
    const a = await device({ paired: true }), b = await device({ paired: true, seed: false });
    await b.vault.mergeSyncPayload(await a.vault.exportSyncPayload()); b.patientId = a.patientId;
    const left = await save(a, data => { data.guardian.name = 'Fikcyjna Gałąź A'; });
    const right = await save(b, data => { data.guardian.name = 'Fikcyjna Gałąź B'; });
    await a.vault.mergeSyncPayload(await b.vault.exportSyncPayload());
    await b.vault.mergeSyncPayload(await a.vault.exportSyncPayload());
    const conflict = await profile(a);
    expect(conflict.status).toBe('conflict'); expect(conflict.data).toBeNull();
    expect(conflict.heads).toEqual([left.revisionId, right.revisionId].sort()); expect((await profile(b)).heads).toEqual(conflict.heads);
    const result = await a.vault.resolvePatientProfile({ patientId: a.patientId, expectedHeadIds: conflict.heads, data: left.data });
    expect(result.status).toBe('ready'); expect(result.history).toHaveLength(3);
    expect(result.history.find(row => row.revisionId === result.revisionId).parents).toEqual(conflict.heads);
    await b.vault.mergeSyncPayload(await a.vault.exportSyncPayload()); expect((await profile(b)).revisionId).toBe(result.revisionId);
    expect((await b.vault.getPatient(a.patientId)).snapshots).toHaveLength(1);
  });
  it('keeps independent profile history while all clinical visits are moved to trash and restored', async () => {
    const d = await device(), current = await save(d, data => { data.guardian.name = 'Fikcyjny Opiekun po zmianie'; });
    const visits = await d.vault.getPatientVisits(d.patientId);
    await d.vault.moveVisitToTrash(d.patientId, visits[0].visitId, { snapshotId: visits[0].snapshotId, revision: visits[0].rev, contentDigest: d.vault.visitContentDigest(visits[0].payload), isCurrent: () => true });
    expect((await d.vault.getPatient(d.patientId)).snapshots).toHaveLength(0);
    expect((await profile(d)).revisionId).toBe(current.revisionId);
    const trashed = await d.vault.listTrashedVisits(d.patientId);
    await d.vault.restoreTrashedVisit(d.patientId, trashed[0].visitId, { trashId: trashed[0].trashId, isCurrent: () => true });
    expect((await profile(d)).revisionId).toBe(current.revisionId);
  });
  it('preserves exact revision identities, parents and data through patient transfer and both backup paths', async () => {
    const source = await device();
    await save(source, data => { data.guardian.name = 'Fikcyjny Pierwszy Opiekun'; });
    const expected = await save(source, data => { data.perinatal = {}; data.user.sex = 'K'; });
    const imported = await device({ seed: false }), restored = await device({ account: false }), merged = await device({ seed: false });
    const result = await imported.vault.importPatientFromEnvelope(await source.vault.exportPatientEnvelope(source.patientId), source.password);
    const backup = await source.vault.exportVaultBackup();
    await restored.vault.restoreVaultBackup(backup, source.password, { label: 'Fikcyjnie odtworzona kartoteka' });
    await merged.vault.mergeVaultBackup(backup, source.password);
    for (const [d, patientId] of [[imported, result.patientId], [restored, source.patientId], [merged, source.patientId]]) {
      const actual = await profile(d, patientId);
      expect(actual.status).toBe('ready'); expect(actual.revisionId).toBe(expected.revisionId);
      expect(actual.history).toEqual(expected.history); expect(actual.data.perinatal).toEqual({}); expect(actual.data.user.sex).toBe('F');
      expect((await d.vault.getPatient(patientId)).snapshots[0].payload.birth).toEqual(PATIENT.birth);
      expect(await d.vault.listPatientNotesForPatient(patientId)).toEqual([]);
    }
  });
  it('moves complete revision graphs when patients merge, exposing divergent heads without dropping either history', async () => {
    const d = await device(), left = await save(d, data => { data.guardian.name = 'Fikcyjna Rodzina A'; });
    const payload = clone(PATIENT); payload.name = 'Fikcyjny Drugi Pacjent'; payload.user.lastName = 'Fikcyjny Drugi';
    const targetId = (await d.vault.savePatient(payload, { dedup: false })).patientId;
    const right = await save(d, data => { data.guardian.name = 'Fikcyjna Rodzina B'; }, targetId);
    await d.vault.mergePatients(d.patientId, targetId);
    expect(await d.vault.getPatient(d.patientId)).toBeNull();
    const current = await profile(d, targetId);
    expect(current.status).toBe('conflict'); expect(current.heads).toEqual([left.revisionId, right.revisionId].sort());
    expect(current.history).toHaveLength(2); expect(current.history.map(row => row.data.guardian.name).sort()).toEqual(['Fikcyjna Rodzina A', 'Fikcyjna Rodzina B']);
    expect(await d.vault.listPatientNotesForPatient(targetId)).toEqual([]);
  });
  it('keeps unknown future profile records encrypted and read-only without exposing them as ordinary notes', async () => {
    const d = await device(); await save(d, data => { data.guardian.name = 'Fikcyjna Zmiana'; });
    const packet = await d.vault.exportSyncPayload(), future = clone(packet.patientNotes[0]);
    future.id = 'prf-' + crypto.randomUUID(); future.profileContext.schemaVersion = 99;
    future.profileContext.futureField = { untouched: 'Fikcyjne dane przyszłego formatu' };
    const backup = await rebuildTestBackup(d.win.VildaCrypto, await d.vault.exportVaultBackup(), d.password, payload => {
      payload.patientNotes = [future];
    });
    await d.vault.mergeVaultBackup(backup, d.password);
    const current = await profile(d);
    expect(current.status).toBe('unsupported'); expect(current.data).toBeNull(); expect(current.editable).toBe(false);
    await expect(d.vault.savePatientProfile({ patientId: d.patientId, expectedRevisionId: 'anything', data: packet.patientNotes[0].profileContext.data })).rejects.toMatchObject({ code: 'PATIENT_PROFILE_UNSUPPORTED' });
    const roundTrip = await d.vault.exportSyncPayload();
    expect(roundTrip.patientNotes.find(row => row.id === future.id).profileContext).toEqual(future.profileContext);
    expect(await d.vault.listAllPatientNotes()).toEqual([]);
  });
  it('preserves the opaque profile context when a newer legacy sync row omits it', async () => {
    const d = await device(), saved = await save(d, data => { data.guardian.name = 'Fikcyjne Dane Zachowane'; });
    const packet = await d.vault.exportSyncPayload(), oldClient = clone(packet.patientNotes[0]);
    delete oldClient.profileContext;
    oldClient.body = 'Fikcyjny starszy klient nie zna pola profilu.';
    oldClient.updatedAtISO = new Date(Date.parse(oldClient.updatedAtISO) + 5000).toISOString(); oldClient.rev += 1;
    delete oldClient.contentAtISO; delete oldClient.contentSavedAtISO;
    await expect(d.vault.mergeSyncPayload({ patientNotes: [oldClient] })).rejects.toMatchObject({code: 'PATIENT_RECORD_UPDATE_REQUIRED'});
    const backup = await rebuildTestBackup(d.win.VildaCrypto, await d.vault.exportVaultBackup(), d.password, payload => {
      payload.patientNotes = [oldClient];
    });
    await d.vault.mergeVaultBackup(backup, d.password);
    const actual = await profile(d);
    expect(actual.status).toBe('ready'); expect(actual.revisionId).toBe(saved.revisionId); expect(actual.data).toEqual(saved.data);
    expect((await d.vault.exportSyncPayload()).patientNotes[0].profileContext).toEqual(packet.patientNotes[0].profileContext);
    expect(await d.vault.listAllPatientNotes()).toEqual([]);
  });
  it('ignores an individual profile tombstone without blocking unrelated sync or rolling back to a parent', async () => {
    const d = await device(); await save(d, data => { data.guardian.name = 'Fikcyjny Starszy Opiekun'; });
    const saved = await save(d, data => { data.guardian.name = 'Fikcyjny Aktualny Opiekun'; });
    const witness = await d.vault.savePatientNote({ patientId: d.patientId, title: 'Fikcyjny wzorzec notatki', body: 'Fikcyjny zapis zwykły' });
    const packet = await d.vault.exportSyncPayload(), incoming = clone(packet.patientNotes.find(row => row.id === witness.id));
    incoming.id = 'fictional-ordinary-sync-' + crypto.randomUUID(); incoming.title = 'Fikcyjna notatka z synchronizacji';
    const request = { patientNotes: [incoming], patientNoteTombstones: [{ id: saved.revisionId,
      deletedAtISO: new Date(Date.now() + 10000).toISOString(), rev: 10 }] };
    const unchanged = clone(request);
    await expect(d.vault.mergeSyncPayload(request)).rejects.toMatchObject({code: 'PATIENT_RECORD_UPDATE_REQUIRED'});
    const backup = await rebuildTestBackup(d.win.VildaCrypto, await d.vault.exportVaultBackup(), d.password, payload => {
      payload.patientNotes = payload.patientNotes.map(row => row.id === witness.id ? incoming : row);
      payload.patientNoteTombstones = request.patientNoteTombstones;
    });
    await d.vault.mergeVaultBackup(backup, d.password);
    expect(request).toEqual(unchanged);
    const current = await profile(d); expect(current.revisionId).toBe(saved.revisionId); expect(current.history).toHaveLength(2);
    expect(current.data.guardian.name).toBe('Fikcyjny Aktualny Opiekun');
    expect(await d.vault.getPatientNote(incoming.id)).toMatchObject({ title: incoming.title });
    expect((await d.vault.exportSyncPayload()).patientNoteTombstones.some(row => row.id === saved.revisionId)).toBe(false);
  });
  it('retains the existing full-patient deletion and its qualified document tombstones', async () => {
    const source = await device({ paired: true }), saved = await save(source, data => { data.guardian.name = 'Fikcyjny Opiekun do usunięcia z całą kartą'; });
    const target = await device({ paired: true, seed: false }); await target.vault.mergeSyncPayload(await source.vault.exportSyncPayload());
    await source.vault.removePatient(source.patientId);
    const packet = await source.vault.exportSyncPayload(), tombstone = packet.patientNoteTombstones.find(row => row.id === saved.revisionId);
    expect(tombstone.deletedWithPatient.patientId).toBe(source.patientId);
    await target.vault.mergeSyncPayload(packet);
    expect(await target.vault.getPatient(source.patientId)).toBeNull();
    expect((await target.vault.exportSyncPayload()).patientNoteTombstones.find(row => row.id === saved.revisionId).deletedWithPatient.patientId).toBe(source.patientId);
  });
  it('refuses a changed owner at the actual encryption barrier and leaves no revision behind', async () => {
    let current = true, entered, release, armed = false;
    const reached = new Promise(resolve => { entered = resolve; }), held = new Promise(resolve => { release = resolve; });
    const d = await device({ async observe(method, kind) {
      if (armed && method === 'encrypt' && kind === 'profile-note') { armed = false; entered(); await held; }
    } });
    const before = await profile(d), data = clone(before.data); data.guardian.name = 'Fikcyjny niedozwolony zapis';
    armed = true;
    const pending = d.vault.savePatientProfile({ patientId: d.patientId, expectedRevisionId: before.revisionId, data }, { isCurrent: () => current });
    await reached; current = false; release();
    await expect(pending).rejects.toMatchObject({ code: 'PATIENT_PROFILE_STALE' });
    expect(await d.adapter.listPatientNotesForUser(d.userId)).toEqual([]); expect((await profile(d)).status).toBe('legacy');
  });
});
