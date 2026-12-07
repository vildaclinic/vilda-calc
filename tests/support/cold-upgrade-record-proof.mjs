import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Observe the application's authenticated read of the fixture account's receipt.
 * Register before the upgraded documents load (including their same-origin frames).
 * Only the ciphertext and receipt payload are kept. Crypto keys stay in Web Crypto.
 */
export async function observeColdUpgradeReceipt(context, before) {
  const { name, version } = before.rawClinicalStorage;
  assert.equal(version, 5);
  assert.match(name, /^vilda_user_.+/);
  const { origin, hostname } = new URL(before.origin);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(hostname), 'expected a local PWA fixture');
  await context.addInitScript(({ origin, user }) => {
    if (location.origin !== origin || window.top.location.origin !== origin) return;
    const tag = Symbol.for('vilda.test.cold-upgrade-receipt');
    const aad = new TextEncoder().encode(JSON.stringify(['vilda/local-record-history/1', user, 'accepted']));
    const subtle = crypto.subtle, original = subtle.decrypt.bind(subtle);
    const base64 = view => btoa(Array.from(new Uint8Array(view), byte => String.fromCharCode(byte)).join(''));
    subtle.decrypt = function (algorithm, key, data) {
      const result = original(algorithm, key, data);
      const context = algorithm?.additionalData;
      if (algorithm?.name === 'AES-GCM' && context?.byteLength === aad.length &&
          aad.every((byte, index) => byte === context[index])) {
        result.then(plain => {
          window.top[tag] = { cipher: { iv: base64(algorithm.iv), data: base64(data) },
            payload: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)) };
        }).catch(() => { delete window.top[tag]; });
      }
      return result;
    };
  }, { origin, user: name.slice('vilda_user_'.length) });
}

/** Read the complete public projection and every original user DB store/key.
 * `meta` also contains encrypted snapshot tombstones and clinical shadow rows;
 * it is therefore included in full alongside patient, note and snapshot stores.
 * No decrypt/re-encrypt or application mutation is used by this observer.
 */
export async function captureColdUpgradeRecords(owner, ids, { includeNotes = false, lockedAccountId } = {}) {
  const observed = await owner.evaluate(async ({ patientIds, includeNotes, lockedAccountId }) => {
    // Preserve types and all bytes before Playwright/JSON serialization. In the
    // actual vault iv/data are base64 strings; this also fails safely if a later
    // schema stores binary values or an unsupported structured-clone type.
    const encode = value => {
      if (value === null) return ['null'];
      if (value === undefined) return ['undefined'];
      if (typeof value === 'string' || typeof value === 'boolean') return [typeof value, value];
      if (typeof value === 'number') return ['number', Object.is(value, -0) ? '-0' : String(value)];
      if (value instanceof ArrayBuffer) return ['ArrayBuffer', Array.from(new Uint8Array(value))];
      if (ArrayBuffer.isView(value)) return [value.constructor.name,
        Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))];
      if (value instanceof Date) return ['Date', value.toISOString()];
      if (Array.isArray(value)) return ['Array', value.map(encode)];
      if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) {
        return ['Object', Object.entries(value).map(([key, item]) => [key, encode(item)])];
      }
      throw Error('Unsupported raw clinical storage value: ' + Object.prototype.toString.call(value));
    };
    if (lockedAccountId && (patientIds.length || window.VildaVault.isUnlocked())) {
      throw Error('A locked-profile observer can only compare the encrypted database.');
    }
    const records = await Promise.all(patientIds.map(async id => {
      const patient = await window.VildaVault.getPatient(id);
      return includeNotes ? { patient, notes: await window.VildaVault.listPatientNotesForPatient(id) } : patient;
    }));
    const name = window.VildaVault.USER_DB_PREFIX + (lockedAccountId || window.VildaVault.getCurrentUser().userId);
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onupgradeneeded = () => { request.transaction.abort(); reject(Error('Read observer must not create the patient database')); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const names = [...database.objectStoreNames].sort();
      const transaction = database.transaction(names, 'readonly');
      const read = request => new Promise((resolve, reject) => {
        request.onsuccess = () => {
          try { resolve(request.result.map(encode)); } catch (error) { reject(error); }
        };
        request.onerror = () => reject(request.error);
      });
      const rows = await Promise.all(names.map(async name => {
        const store = transaction.objectStore(name);
        const [values, keys] = await Promise.all([read(store.getAll()), read(store.getAllKeys())]);
        return { name, values, keys };
      }));
      const receipt = (window.top || window)[Symbol.for('vilda.test.cold-upgrade-receipt')];
      return { records, origin: window.location?.origin, ...(receipt ? { acceptedReceipt: receipt } : {}),
        rawClinicalStorage: { name, version: database.version,
        stores: Object.fromEntries(rows.map(row => [row.name, row.values])),
        keys: Object.fromEntries(rows.map(row => [row.name, row.keys])) } };
    } finally { database.close(); }
  }, { patientIds: ids, includeNotes, lockedAccountId });
  return { ...observed, fingerprint: fingerprint(observed.records),
    rawClinicalFingerprint: fingerprint(observed.rawClinicalStorage) };
}

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

// W3's documented content checksum: sorted JSON, excluding only its own pin and
// content-clock bookkeeping. A new read projection must update this checksum;
// dropping it from the comparison would conceal an unrelated content mutation.
function contentChecksum(payload) {
  const content = structuredClone(payload);
  delete content._pinned; delete content._pinnedState; delete content._contentAtISO;
  const text = canonical(content);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36) + '.' + text.length.toString(36);
}

function inferredVisit(patientId, date) {
  // Public v1 legacy identity contract: SHA-256 namespace + owner + clinical
  // day, first128 bits with UUIDv8/version and RFC variant. Never use a runtime
  // random UUID or the upgraded API as the expected-value oracle.
  const bytes = createHash('sha256').update('vilda-legacy-visit-v1\0' + patientId + '\0' + date).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 128; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString('hex');
  return { version: 1,
    visitId: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
    patientId, clinicalDateISO: date, createdAtISO: date + 'T00:00:00.000Z',
    origin: 'legacy-inferred', dateSource: 'measuredAt' };
}

// The old stores are type-tagged by the observer so that every original byte
// can also be compared below. Read only the fields participating in the v6 receipt.
function field(object, key) {
  if (object?.[0] === 'Object') return object[1].find(([name]) => name === key)?.[1];
}
function stringField(object, key) {
  const value = field(object, key);
  if (value?.[0] === 'string') return value[1];
}
function legacyReceiptHashes(stores) {
  const hashes = new Set();
  function add(kind, patientId, id, cipher) {
    if (!cipher || cipher[0] === 'null' || cipher[0] === 'undefined') return;
    const iv = stringField(cipher, 'iv'), data = stringField(cipher, 'data');
    assert.ok(iv && data && patientId && (kind === 'header' || id), 'incomplete historical cipher identity');
    // Already-bound records do not require acceptance of an older assignment.
    if (!data.startsWith('VklMREEtUkVDT1JE')) hashes.add(fingerprint([kind, patientId, id, iv, data]));
  }
  for (const row of stores.patients) add('header', stringField(row, 'patientId'), null, field(row, 'headerCipher'));
  for (const row of stores.snapshots) {
    add('snapshot', stringField(row, 'patientId'), stringField(row, 'snapshotId'), field(row, 'payloadCipher'));
  }
  for (const row of stores.patientNotes) {
    const id = stringField(row, 'id');
    if (id?.startsWith('prf-')) add('profile-note', stringField(row, 'patientId'), id, field(row, 'bodyCipher'));
  }
  for (const row of stores.meta) {
    const cipher = field(row, 'c');
    if (cipher && stringField(row, 'key') === stringField(cipher, 'iv')) {
      add('snapshot', stringField(row, 'patientId'), stringField(row, 'snapshotId'), cipher);
    }
    const tombstones = field(row, 'snapshotTombstones');
    if (tombstones?.[0] === 'Array') {
      for (const entry of tombstones[1]) {
        const patientId = stringField(entry, 'patientId'), id = stringField(entry, 'snapshotId');
        add('snapshot', patientId, id, field(field(field(entry, 'Bpk'), 't'), 'c'));
        add('snapshot', patientId, id, field(entry, 'payloadCipher'));
        add('visit-identity', patientId, id, field(entry, 'visitCipher'));
      }
    }
  }
  return [...hashes].sort();
}

function expectedV6Storage(expected, receipt) {
  const store = 'patientRecordHistory';
  assert.ok(!Object.hasOwn(expected.stores, store) && !Object.hasOwn(expected.keys, store));
  assert.ok(receipt?.cipher && receipt.payload, 'missing authenticated local history receipt');
  const payload = { hashes: legacyReceiptHashes(expected.stores), cloudHead: null };
  assert.deepStrictEqual(receipt.payload, payload, 'receipt accepts exactly the original local records');
  const { iv, data } = receipt.cipher;
  for (const [encoded, size] of [[iv, 12], [data, Buffer.byteLength(JSON.stringify(payload)) + 16]]) {
    assert.equal(typeof encoded, 'string');
    const bytes = Buffer.from(encoded, 'base64');
    assert.equal(bytes.length, size);
    assert.equal(bytes.toString('base64'), encoded, 'expected canonical base64');
  }
  expected.version = 6;
  expected.keys[store] = [['string', 'accepted']];
  expected.stores[store] = [['Object', [['iv', ['string', iv]], ['data', ['string', data]]]]];
  // IndexedDB presents store names in sorted order, including the new store.
  for (const part of ['keys', 'stores']) {
    const table = expected[part];
    expected[part] = Object.fromEntries(Object.keys(table).sort().map(key => [key, table[key]]));
  }
}

/** One-time, exact old-release → durable-visits projection proof for the dated
 * synthetic patients in these PWA tests. Nothing is stripped from either side.
 * Later assertions continue comparing the complete upgraded public fingerprint,
 * so any subsequent UUID, provenance, pin, clinical, note or timestamp mutation
 * remains a failure.
 */
export function assertLegacyVisitUpgrade(before, after, {
  clinicalDateISO = '2026-06-17', includeNotes = false, expectedDatabaseVersion = 6
} = {}) {
  assert.equal(before.rawClinicalStorage.version, 5);
  assert.ok([5, 6].includes(expectedDatabaseVersion));
  assert.equal(after.rawClinicalStorage.version, expectedDatabaseVersion);
  assert.ok(before.records.length > 0, 'the upgrade proof contains patients');
  assert.ok(before.rawClinicalStorage.stores.patients.length > 0, 'the proof reads native encrypted patients');
  assert.ok(before.rawClinicalStorage.stores.snapshots.length > 0, 'the proof reads native encrypted snapshots');
  const expectedStorage = structuredClone(before.rawClinicalStorage);
  // Existing account migration (observed with pinned old deployments) adds only
  // this boolean to the existing singleton. Its other fields, encrypted trash,
  // clinical shadow rows, all store keys and every cipher byte stay exact.
  const singletonKey = JSON.stringify(['string', 'singleton']);
  const beforeMetaKeys = expectedStorage.keys.meta;
  assert.equal(beforeMetaKeys.filter(key => JSON.stringify(key) === singletonKey).length, 1,
    'the native vault has exactly one existing singleton');
  const singletonIndex = beforeMetaKeys.findIndex(key => JSON.stringify(key) === singletonKey);
  const singleton = expectedStorage.stores.meta[singletonIndex];
  const observedSingleton = after.rawClinicalStorage.stores.meta[singletonIndex];
  assert.equal(singleton[0], 'Object');
  assert.equal(observedSingleton[0], 'Object');
  const marker = 'clinicalScrubDoneV1';
  const beforeMarker = singleton[1].find(([key]) => key === marker);
  const afterMarker = observedSingleton[1].find(([key]) => key === marker);
  if (!beforeMarker && afterMarker) {
    assert.deepStrictEqual(afterMarker, [marker, ['boolean', true]], 'only the known completed schema marker may be added');
    singleton[1].push([marker, ['boolean', true]]);
  }
  if (expectedDatabaseVersion === 6) expectedV6Storage(expectedStorage, after.acceptedReceipt);
  assert.deepStrictEqual(after.rawClinicalStorage, expectedStorage,
    'cold upgrade preserves every original value and key except the verified migration changes');
  assert.equal(before.rawClinicalFingerprint, fingerprint(before.rawClinicalStorage));
  assert.equal(after.rawClinicalFingerprint, fingerprint(expectedStorage));
  assert.equal(before.fingerprint, fingerprint(before.records));
  const expected = structuredClone(before.records);
  for (const record of expected) {
    const patient = includeNotes ? record.patient : record;
    assert.ok(patient.snapshots.length > 0, 'each synthetic patient has a stored snapshot');
    assert.equal(Object.hasOwn(patient, 'profile'), false, 'the previous release exposes the original record');
    // These fixtures carry identity, date of birth and parental heights in
    // their latest visit. The new read projection derives a legacy profile
    // from those exact source fields without creating a revision or a note.
    const { advanced, user } = patient.snapshots[0].payload;
    const data = {};
    if (advanced) data.advanced = { fatherHeight: advanced.fatherHeight, motherHeight: advanced.motherHeight };
    if (user.firstName || user.lastName) {
      data.user = { dobISO: user.dobISO, firstName: user.firstName, lastName: user.lastName, sex: user.sex };
    } else {
      const [lastName, ...firstNames] = patient.header.name.trim().split(/\s+/);
      data.user = { firstName: firstNames.join(' '), lastName };
    }
    const revisionId = 'legacy:' + createHash('sha256').update(canonical(data)).digest('hex');
    patient.profile = { status: 'legacy', data, revisionId, history: [], heads: [], editable: true };
    for (const snapshot of patient.snapshots) {
      const payload = snapshot.payload;
      assert.equal(Object.hasOwn(payload, 'visit'), false, 'the pinned old release has no durable visit metadata');
      assert.equal(payload.user.measuredAtISO, clinicalDateISO, 'the fixture provides an exact clinical date');
      const hasChecksum = typeof payload._pinnedState?.h === 'string';
      if (hasChecksum) assert.equal(payload._pinnedState.h, contentChecksum(payload), 'the old W3 checksum is intact');
      payload.visit = inferredVisit(patient.patientId, clinicalDateISO);
      if (hasChecksum) payload._pinnedState.h = contentChecksum(payload);
    }
  }
  assert.deepStrictEqual(after.records, expected, 'the public projection adds the exact inferred visit, W3 checksum and legacy profile');
  assert.equal(after.fingerprint, fingerprint(expected), 'the upgraded fingerprint includes all metadata and clinical content');
  return { fromVersion: before.rawClinicalStorage.version, toVersion: expectedDatabaseVersion,
    addedRecord: expectedDatabaseVersion === 6 ? 'patientRecordHistory/accepted' : null,
    addedClinicalScrubMarker: !beforeMarker && Boolean(afterMarker) };
}
