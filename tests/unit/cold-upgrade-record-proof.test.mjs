import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertLegacyVisitUpgrade, captureColdUpgradeRecords } from '../support/cold-upgrade-record-proof.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const visit = {
  version: 1, visitId: 'f4da51e9-f258-8e89-88e5-2a4a7045d288', patientId: 'fictional-old-patient',
  clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T00:00:00.000Z', origin: 'legacy-inferred', dateSource: 'measuredAt',
};

function proof(includeNotes = false) {
  const patient = { patientId: 'fictional-old-patient', header: { name: 'Fictional' }, snapshotCount: 1,
    snapshots: [{ snapshotId: 'fictional-snapshot', savedAtISO: '2026-06-17T12:00:00.000Z', rev: 1,
      payload: { version: 1, user: { measuredAtISO: '2026-06-17', height: 142 },
        _pinnedState: { pin: false, at: null, h: '4gtt8p.1s' }, _contentAtISO: '2026-06-17T12:00:00.000Z' } }] };
  const records = [includeNotes ? { patient, notes: [{ id: 'fictional-note', body: 'Synthetic test only' }] } : patient];
  const rawClinicalStorage = { name: 'vilda_user_fictional', version: 5,
    stores: { patients: [{ patientId: patient.patientId, headerCipher: 'original-header-cipher' }],
      snapshots: [{ snapshotId: 'fictional-snapshot', payloadCipher: 'original-payload-cipher' }],
      patientNotes: [], tombstones: [], meta: [
        ['Object', [['id', ['string', 'singleton']], ['userId', ['string', 'fictional']],
          ['snapshotTombstones', ['Object', [['fictional-deleted-snapshot', ['Object', [
            ['cipher', ['string', 'original-trash-cipher']], ['visitCipher', ['string', 'original-visit-cipher']],
          ]]]]]]]],
        ['Object', [['id', ['string', 'cien:synthetic-iv']], ['cipher', ['string', 'original-shadow-cipher']]]],
      ] },
    keys: { patients: ['fictional-old-patient'], snapshots: ['fictional-snapshot'], patientNotes: [], tombstones: [],
      meta: [['string', 'singleton'], ['string', 'cien:synthetic-iv']] } };
  const before = { records, rawClinicalStorage, fingerprint: hash(records), rawClinicalFingerprint: hash(rawClinicalStorage) };
  const after = structuredClone(before);
  const target = includeNotes ? after.records[0].patient : after.records[0];
  target.snapshots[0].payload.visit = structuredClone(visit);
  target.snapshots[0].payload._pinnedState.h = 'xg6adb.89';
  target.profile = { status: 'legacy', data: { user: { firstName: '', lastName: 'Fictional' } },
    revisionId: 'legacy:cf7ec5216b0fc8e718548dad65051cb341e47b26f2514fa17829bc25ef74ab2f',
    history: [], heads: [], editable: true };
  after.fingerprint = hash(after.records);
  after.rawClinicalStorage.stores.meta[0][1].push(['clinicalScrubDoneV1', ['boolean', true]]);
  after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
  return { before, after, target };
}

describe('exact public projection proof across an old-release cold upgrade', () => {
  it.each([false, true])('accepts only deterministic inference and its complete W3 checksum (notes: %s)', includeNotes => {
    const { before, after } = proof(includeNotes);
    expect(() => assertLegacyVisitUpgrade(before, after, { includeNotes, expectedDatabaseVersion: 5 })).not.toThrow();
    expect(after.rawClinicalStorage.stores.snapshots).toEqual(before.rawClinicalStorage.stores.snapshots);
    expect(after.fingerprint).not.toBe(before.fingerprint);
  });

  it.each([
    ['UUID', payload => { payload.visit.visitId = '11111111-1111-8111-8111-111111111111'; }],
    ['patient owner', payload => { payload.visit.patientId = 'other-fictional-patient'; }],
    ['clinical date', payload => { payload.visit.clinicalDateISO = '2026-06-18'; }],
    ['creation timestamp', payload => { payload.visit.createdAtISO = '2026-06-17T00:00:00.001Z'; }],
    ['inference provenance', payload => { payload.visit.origin = 'explicit'; }],
    ['date provenance', payload => { payload.visit.dateSource = 'savedAt'; }],
    ['future version', payload => { payload.visit.version = 2; }],
    ['unexpected metadata', payload => { payload.visit.unreviewed = true; }],
    ['clinical measurement', payload => { payload.user.height = 143; }],
    ['pin value', payload => { payload._pinnedState.pin = true; }],
    ['pin clock', payload => { payload._pinnedState.at = '2026-06-17T13:00:00.000Z'; }],
    ['checksum', payload => { payload._pinnedState.h = 'arbitrary'; }],
    ['content timestamp', payload => { payload._contentAtISO = '2026-06-17T12:00:00.001Z'; }],
  ])('rejects a changed %s even when the observed fingerprint is internally consistent', (_label, mutate) => {
    const { before, after, target } = proof();
    mutate(target.snapshots[0].payload); after.fingerprint = hash(after.records);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it('rejects an encrypted record write hidden by an unchanged public projection', () => {
    const { before, after } = proof();
    after.rawClinicalStorage.stores.snapshots[0].payloadCipher = 'rewritten-payload-cipher';
    after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it('rejects a general note change during the upgrade', () => {
    const { before, after } = proof(true);
    after.records[0].notes[0].body = 'Unintended change'; after.fingerprint = hash(after.records);
    expect(() => assertLegacyVisitUpgrade(before, after, { includeNotes: true, expectedDatabaseVersion: 5 })).toThrow();
  });

  it.each([
    ['identity', profile => { profile.data.user.lastName = 'Other'; }],
    ['revision token', profile => { profile.revisionId = 'legacy:' + '0'.repeat(64); }],
    ['extra revision', profile => { profile.history.push({ id: 'unexpected' }); }],
  ])('rejects a changed legacy profile %s even with a matching overall fingerprint', (_label, mutate) => {
    const { before, after, target } = proof();
    mutate(target.profile);
    after.fingerprint = hash(after.records);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it('rejects a changed IndexedDB key even with identical row values', () => {
    const { before, after } = proof();
    after.rawClinicalStorage.keys.snapshots[0] = 'different-storage-key';
    after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it('rejects an extra technical revision', () => {
    const { before, after, target } = proof();
    target.snapshots.push(structuredClone(target.snapshots[0])); target.snapshotCount += 1;
    after.fingerprint = hash(after.records);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it.each([
    ['encrypted tombstone', meta => { meta[0][1][2][1][1][0][1][1][0][1][1] = 'changed-trash-cipher'; }],
    ['tombstone visit identity', meta => { meta[0][1][2][1][1][0][1][1][1][1][1] = 'changed-visit-cipher'; }],
    ['clinical shadow row', meta => { meta[1][1][1][1][1] = 'changed-shadow-cipher'; }],
    ['singleton owner', meta => { meta[0][1][1][1][1] = 'different-account'; }],
    ['unapproved migration flag', meta => { meta[0][1].push(['anotherMigration', ['boolean', true]]); }],
    ['wrong approved flag value', meta => { meta[0][1].at(-1)[1][1] = false; }],
  ])('rejects a changed meta %s', (_label, mutate) => {
    const { before, after } = proof();
    mutate(after.rawClinicalStorage.stores.meta);
    after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).toThrow();
  });

  it('preserves a previously recorded scrub marker without special rewriting', () => {
    const { before, after } = proof();
    before.rawClinicalStorage.stores.meta[0][1].push(['clinicalScrubDoneV1', ['boolean', true]]);
    before.rawClinicalFingerprint = hash(before.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after, { expectedDatabaseVersion: 5 })).not.toThrow();
  });
});

// These are the value/key representations returned by the browser observer, including
// nested snapshot tombstones, shadow rows and an ordinary note outside the receipt.
function tagged(value) {
  if (Array.isArray(value)) return ['Array', value.map(tagged)];
  if (value !== null && typeof value === 'object') {
    return ['Object', Object.entries(value).map(([field, item]) => [field, tagged(item)])];
  }
  if (value === null) return ['null'];
  return [typeof value, typeof value === 'number' ? String(value) : value];
}

function fixtureCipher(byte) {
  return { iv: Buffer.alloc(12, byte).toString('base64'), data: Buffer.alloc(24, byte).toString('base64') };
}

// The browser E2E observes a successful native decryption. This unit fixture supplies
// only its reported result and correctly sized opaque bytes for the storage comparison.
function setObservedReceipt(after, payload) {
  const cipher = { iv: fixtureCipher(8).iv,
    data: Buffer.alloc(Buffer.byteLength(JSON.stringify(payload), 'utf8') + 16, 8).toString('base64') };
  after.rawClinicalStorage.stores = orderedStores({ ...after.rawClinicalStorage.stores, patientRecordHistory: [tagged(cipher)] });
  after.acceptedReceipt = { cipher, payload };
  after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
}

function orderedStores(stores) {
  return Object.fromEntries(Object.keys(stores).sort().map(name => [name, stores[name]]));
}

function versionSixProof() {
  const { before, after } = proof();
  const patientId = before.records[0].patientId;
  const snapshotId = before.records[0].snapshots[0].snapshotId;
  const header = fixtureCipher(1), snapshot = fixtureCipher(2), profile = fixtureCipher(3);
  const shadow = fixtureCipher(4), savedTrash = fixtureCipher(5), archivedTrash = fixtureCipher(6), identity = fixtureCipher(7);
  const profileId = 'prf-fictional-profile', deletedId = 'fictional-deleted-snapshot', shadowId = 'fictional-shadow-snapshot';
  const rows = {
    meta: [
      { id: 'cien:' + shadow.iv, key: shadow.iv, patientId, snapshotId: shadowId, c: shadow },
      { id: 'singleton', userId: 'fictional', snapshotTombstones: [
        { patientId, snapshotId: deletedId, payloadCipher: savedTrash, visitCipher: identity, Bpk: { t: { c: archivedTrash } } },
        { patientId, snapshotId, payloadCipher: snapshot }, // duplicate reference to the same tuple
      ] },
    ],
    notes: [], noteTombstones: [], patientLists: [], patientListTombstones: [], patientNoteTombstones: [],
    patientNotes: [{ id: 'fictional-ordinary-note', patientId, bodyCipher: fixtureCipher(9) },
      { id: profileId, patientId, bodyCipher: profile }],
    patients: [{ patientId, headerCipher: header }], snapshots: [{ patientId, snapshotId, payloadCipher: snapshot }], tombstones: [],
  };
  const stores = {}, keys = {};
  for (const [name, values] of Object.entries(rows)) {
    stores[name] = values.map(tagged);
    keys[name] = values.map(row => tagged(name === 'patients' ? row.patientId : name === 'snapshots' ? row.snapshotId : row.id));
  }
  before.rawClinicalStorage = { name: 'vilda_user_fictional', version: 5, stores: orderedStores(stores), keys: orderedStores(keys) };
  before.rawClinicalFingerprint = hash(before.rawClinicalStorage);
  after.rawClinicalStorage = structuredClone(before.rawClinicalStorage);
  after.rawClinicalStorage.version = 6;
  after.rawClinicalStorage.stores.meta[1][1].push(['clinicalScrubDoneV1', tagged(true)]);
  after.rawClinicalStorage.keys = orderedStores({ ...after.rawClinicalStorage.keys, patientRecordHistory: [tagged('accepted')] });
  // Enumerate the expected tuples independently of the collector and of its store traversal.
  const expected = Object.fromEntries([
    ['header', 'header', null, header], ['snapshot', 'snapshot', snapshotId, snapshot],
    ['profile note', 'profile-note', profileId, profile], ['shadow snapshot', 'snapshot', shadowId, shadow],
    ['deleted snapshot', 'snapshot', deletedId, savedTrash], ['archived snapshot', 'snapshot', deletedId, archivedTrash],
    ['deleted visit identity', 'visit-identity', deletedId, identity],
  ].map(([label, kind, id, cipher]) => [label, hash([kind, patientId, id, cipher.iv, cipher.data])]));
  setObservedReceipt(after, { hashes: Object.values(expected).sort(), cloudHead: null });
  return { before, after, expected };
}

describe('exact v5 to v6 record history migration', () => {
  it('accepts one observed receipt covering every legacy ciphertext with its original record identity', () => {
    const { before, after } = versionSixProof();
    expect(assertLegacyVisitUpgrade(before, after)).toEqual({ fromVersion: 5, toVersion: 6,
      addedRecord: 'patientRecordHistory/accepted', addedClinicalScrubMarker: true });
  });

  it('recognizes the history store as the only addition when the scrub marker already existed', () => {
    const { before, after } = versionSixProof();
    before.rawClinicalStorage.stores.meta[1][1].push(['clinicalScrubDoneV1', tagged(true)]);
    before.rawClinicalFingerprint = hash(before.rawClinicalStorage);
    expect(assertLegacyVisitUpgrade(before, after)).toEqual({ fromVersion: 5, toVersion: 6,
      addedRecord: 'patientRecordHistory/accepted', addedClinicalScrubMarker: false });
  });

  it('distinguishes an actual schema change from unchanged v5 stores', () => {
    const { before, after } = proof();
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });

  it('requires the observation for the stored receipt', () => {
    const { before, after } = versionSixProof();
    delete after.acceptedReceipt;
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });

  it.each(['header', 'snapshot', 'profile note', 'shadow snapshot', 'deleted snapshot', 'archived snapshot', 'deleted visit identity'])(
    'rejects a receipt missing the %s fingerprint even when both observations contain that subset', label => {
      const { before, after, expected } = versionSixProof();
      const payload = structuredClone(after.acceptedReceipt.payload);
      payload.hashes = payload.hashes.filter(digest => digest !== expected[label]);
      setObservedReceipt(after, payload);
      expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
    });

  it.each([
    ['owner', 'snapshot', 'another-fictional-owner', 'fictional-snapshot'],
    ['snapshot ID', 'snapshot', 'fictional-old-patient', 'different-fictional-snapshot'],
    ['record kind', 'visit-identity', 'fictional-old-patient', 'fictional-snapshot'],
  ])('rejects a hash for the same ciphertext bound to a different %s', (_label, kind, owner, id) => {
    const { before, after, expected } = versionSixProof();
    const cipher = fixtureCipher(2);
    const wrongIdentity = hash([kind, owner, id, cipher.iv, cipher.data]);
    const hashes = after.acceptedReceipt.payload.hashes.map(digest => digest === expected.snapshot ? wrongIdentity : digest).sort();
    setObservedReceipt(after, { hashes, cloudHead: null });
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });

  it.each([
    ['unexpected hash', p => { p.hashes.push('f'.repeat(64)); p.hashes.sort(); }],
    ['duplicate hash', p => { p.hashes.push(p.hashes[0]); p.hashes.sort(); }],
    ['incorrect order', p => { p.hashes.reverse(); }],
    ['unexpected cloud head', p => { p.cloudHead = 12; }],
  ])('rejects an observed receipt with %s', (_label, mutate) => {
    const { before, after } = versionSixProof();
    const payload = structuredClone(after.acceptedReceipt.payload);
    mutate(payload); setObservedReceipt(after, payload);
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });

  it.each([
    ['no row', storage => { storage.stores.patientRecordHistory.length = 0; }],
    ['no accepted key', storage => { storage.keys.patientRecordHistory.length = 0; }],
    ['a different key', storage => { storage.keys.patientRecordHistory[0] = tagged('rejected'); }],
    ['an extra keyed row', storage => {
      storage.keys.patientRecordHistory.push(tagged('other'));
      storage.stores.patientRecordHistory.push(structuredClone(storage.stores.patientRecordHistory[0]));
    }],
    ['a different stored IV', storage => { storage.stores.patientRecordHistory[0][1][0][1] = tagged(fixtureCipher(10).iv); }],
    ['a different old note primary key', storage => { storage.keys.patientNotes[0] = tagged('changed ordinary note key'); }],
    ['a modified old note cipher', storage => { storage.stores.patientNotes[0] = tagged({ id: 'fictional-ordinary-note',
      patientId: 'fictional-old-patient', bodyCipher: fixtureCipher(10) }); }],
  ])('rejects %s even with a recomputed raw fingerprint', (_label, alterStorage) => {
    const { before, after } = versionSixProof();
    alterStorage(after.rawClinicalStorage); after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });

  it.each([[4, 6], [6, 6], [5, 7]])('rejects an unsupported schema pair %i to %i', (oldVersion, newVersion) => {
    const { before, after } = versionSixProof();
    before.rawClinicalStorage.version = oldVersion; before.rawClinicalFingerprint = hash(before.rawClinicalStorage);
    after.rawClinicalStorage.version = newVersion; after.rawClinicalFingerprint = hash(after.rawClinicalStorage);
    expect(() => assertLegacyVisitUpgrade(before, after)).toThrow();
  });
});

describe('raw clinical storage observer', () => {
  afterEach(() => vi.unstubAllGlobals());

  function observer(payloadCipher) {
    const request = value => {
      const pending = { result: value };
      queueMicrotask(() => pending.onsuccess());
      return pending;
    };
    const database = { version: 5, objectStoreNames: ['meta', 'patients', 'snapshots'], close: vi.fn(),
      transaction: vi.fn((names, mode) => {
        expect(names).toEqual(['meta', 'patients', 'snapshots']); expect(mode).toBe('readonly');
        return { objectStore: name => ({
          getAll: () => request(name === 'snapshots' ? [{ snapshotId: 'fictional-snapshot', payloadCipher, optional: undefined }]
            : [{ patientId: 'fictional-old-patient' }]),
          getAllKeys: () => request([name === 'snapshots' ? 'fictional-snapshot' : 'fictional-old-patient']),
        }) };
      }) };
    const patient = proof().before.records[0];
    vi.stubGlobal('window', { VildaVault: { USER_DB_PREFIX: 'vilda_user_',
      getCurrentUser: () => ({ userId: 'fictional' }), getPatient: async () => patient } });
    vi.stubGlobal('indexedDB', { open: () => request(database) });
    return { owner: { evaluate: (fn, args) => fn(args) }, database };
  }

  it('captures exact cipher bytes, typed-array offsets, undefined fields and primary keys', async () => {
    const binary = new Uint8Array([1, 255, 3]);
    const { owner, database } = observer({ iv: binary.buffer, data: new Uint8Array(binary.buffer, 1, 1) });
    const before = await captureColdUpgradeRecords(owner, ['fictional-old-patient']);
    expect(before.rawClinicalStorage.stores.snapshots).toEqual([['Object', [
      ['snapshotId', ['string', 'fictional-snapshot']],
      ['payloadCipher', ['Object', [['iv', ['ArrayBuffer', [1, 255, 3]]], ['data', ['Uint8Array', [255]]]]]],
      ['optional', ['undefined']],
    ]]]);
    expect(before.rawClinicalStorage.keys.snapshots).toEqual([['string', 'fictional-snapshot']]);
    binary[1] = 254;
    const after = await captureColdUpgradeRecords(owner, ['fictional-old-patient']);
    expect(after.rawClinicalFingerprint).not.toBe(before.rawClinicalFingerprint);
    expect(after.fingerprint).toBe(before.fingerprint);
    expect(database.close).toHaveBeenCalledTimes(2);
  });

  it('rejects unsupported storage types instead of silently serializing them as empty objects', async () => {
    const { owner, database } = observer(new Map([['cipher', 'synthetic']]));
    await expect(captureColdUpgradeRecords(owner, ['fictional-old-patient'])).rejects.toThrow('Unsupported raw clinical storage value');
    expect(database.close).toHaveBeenCalledOnce();
  });
});
