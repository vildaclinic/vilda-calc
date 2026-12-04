/* Local patient headers and snapshot payloads. Keys and the account binding are
 * derived from the vault master key, which a paired profile shares even when
 * its local profile ID or sync credentials differ. */
(function (root) {
  'use strict';
  if (!root || root.VildaPatientRecordCrypto) return;

  const standardIv = /^[A-Za-z0-9+/]{16}$/;
  // Twelve bytes keep the prefix aligned on a base64 boundary. Both fields
  // retain the established {iv,data} binary encoding used in stored archives.
  const signature = new TextEncoder().encode('VILDA-RECORD');
  const signatureBase64 = 'VklMREEtUkVDT1JE';
  const headerSize = signature.length + 1;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const salt = encoder.encode('vilda/patient-record/v1');

  function invalid() {
    return Object.assign(new Error('Nie udało się potwierdzić, do której kartoteki należy zapis.'), {
      code: 'PATIENT_RECORD_INVALID'
    });
  }
  function object(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }
  function format(cipher) {
    if (!object(cipher) || typeof cipher.iv !== 'string' || !standardIv.test(cipher.iv) ||
        typeof cipher.data !== 'string' || !cipher.data) throw invalid();
    if (!cipher.data.startsWith(signatureBase64)) return 0;
    try {
      if (cipher.data.length < 40) throw invalid();
      const header = root.VildaCrypto.base64ToBytes(cipher.data.slice(0,20));
      if (header[signature.length] === 1) return 1;
    } catch { /* Report a malformed versioned record, never try historical decryption. */ }
    throw invalid();
  }

  async function forAccount(masterBytes, assertCurrent) {
    if (typeof assertCurrent !== 'function') throw invalid();
    assertCurrent();
    if (!(masterBytes instanceof Uint8Array) || masterBytes.length !== 32) throw invalid();
    const subtle = root.crypto.subtle, codec = root.VildaCrypto;
    const material = await subtle.importKey('raw', masterBytes, 'HKDF', false, ['deriveKey','deriveBits']);
    assertCurrent();
    function parameters(purpose) {
      return { name:'HKDF', hash:'SHA-256', salt, info:encoder.encode(purpose) };
    }
    const [bits, key, transferKey] = await Promise.all([
      subtle.deriveBits(parameters('account-binding'), material, 256),
      subtle.deriveKey(parameters('record-encryption'), material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']),
      subtle.deriveKey(parameters('transfer-authentication'), material, {name:'HMAC',hash:'SHA-256',length:256}, false, ['sign','verify'])
    ]);
    assertCurrent();
    const accountBinding = codec.bytesToBase64(new Uint8Array(bits));

    function aad(kind, patientId, snapshotId) {
      if (typeof patientId !== 'string' || !patientId ||
          (kind !== 'header' && (typeof snapshotId !== 'string' || !snapshotId))) throw invalid();
      return encoder.encode(JSON.stringify(['vilda-patient-record',1,accountBinding,kind,patientId,snapshotId]));
    }
    function checkPayload(kind, patientId, plain) {
      if (!object(plain)) throw invalid();
      if (kind === 'visit-identity' && (plain.version !== 1 || typeof plain.visitId !== 'string' || !plain.visitId)) throw invalid();
      if (kind === 'snapshot' && plain.visit != null &&
          (!object(plain.visit) || plain.visit.patientId !== patientId ||
            typeof plain.visit.visitId !== 'string' || !plain.visit.visitId)) throw invalid();
    }
    async function seal(kind, patientId, snapshotId, plain, capture) {
      assertCurrent();
      const additionalData = aad(kind, patientId, snapshotId);
      checkPayload(kind, patientId, plain);
      const json = JSON.stringify(plain);
      if (capture) capture(json);
      const bytes = encoder.encode(json), iv = root.crypto.getRandomValues(new Uint8Array(12));
      try {
        const ciphertext = await subtle.encrypt({name:'AES-GCM',iv,additionalData}, key, bytes);
        assertCurrent();
        const encoded = new Uint8Array(headerSize + ciphertext.byteLength);
        encoded.set(signature);
        encoded[signature.length] = 1;
        encoded.set(new Uint8Array(ciphertext),headerSize);
        return {iv:codec.bytesToBase64(iv), data:codec.bytesToBase64(encoded)};
      } finally { bytes.fill(0); }
    }
    async function open(kind, patientId, snapshotId, cipher) {
      assertCurrent();
      const additionalData = aad(kind, patientId, snapshotId);
      if (format(cipher) === 0) {
        throw Object.assign(new Error('Ten starszy zapis nie zawiera potwierdzenia tożsamości rekordu.'), {
          code:'PATIENT_RECORD_UNBOUND'
        });
      }
      let bytes;
      try {
        const iv = codec.base64ToBytes(cipher.iv);
        const data = codec.base64ToBytes(cipher.data);
        if (data.length < headerSize + 16 || codec.bytesToBase64(data) !== cipher.data) throw invalid();
        bytes = new Uint8Array(await subtle.decrypt({name:'AES-GCM',iv,additionalData}, key, data.subarray(headerSize)));
        const plain = JSON.parse(decoder.decode(bytes));
        checkPayload(kind, patientId, plain);
        return plain;
      } catch {
        throw invalid();
      } finally {
        if (bytes) bytes.fill(0);
        assertCurrent();
      }
    }
    async function signTransfer(serialized) {
      assertCurrent();
      if (typeof serialized !== 'string') throw invalid();
      const bytes=encoder.encode(serialized);
      try {
        const mac=await subtle.sign('HMAC',transferKey,bytes);
        assertCurrent();
        return codec.bytesToBase64(new Uint8Array(mac));
      } finally { bytes.fill(0); }
    }
    async function verifyTransfer(serialized,mac) {
      assertCurrent();
      if (typeof serialized !== 'string' || typeof mac !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(mac)) return false;
      const signature=codec.base64ToBytes(mac), bytes=encoder.encode(serialized);
      try {
        const ok=codec.bytesToBase64(signature)===mac && await subtle.verify('HMAC',transferKey,signature,bytes);
        assertCurrent();
        return ok;
      } finally { bytes.fill(0); }
    }
    return Object.freeze({
      signTransfer,verifyTransfer,
      sealProfileNote:(patientId,noteId,plain) => seal('profile-note',patientId,noteId,plain),
      openProfileNote:(patientId,noteId,cipher) => open('profile-note',patientId,noteId,cipher),
      sealHeader:(patientId,plain) => seal('header',patientId,null,plain),
      openHeader:(patientId,cipher) => open('header',patientId,null,cipher),
      sealSnapshot:(patientId,snapshotId,plain,capture) => seal('snapshot',patientId,snapshotId,plain,capture),
      openSnapshot:(patientId,snapshotId,cipher) => open('snapshot',patientId,snapshotId,cipher),
      sealVisitIdentity:(patientId,snapshotId,plain) => seal('visit-identity',patientId,snapshotId,plain),
      openVisitIdentity:(patientId,snapshotId,cipher) => open('visit-identity',patientId,snapshotId,cipher)
    });
  }
  root.VildaPatientRecordCrypto = Object.freeze({forAccount,format});
})(typeof window !== 'undefined' ? window : globalThis);
