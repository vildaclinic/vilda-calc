// Exact reversible change to the decrypted directory projection. The stored
// patient header and the encrypted sync / backup representation stay independent.
import { createHash } from 'node:crypto';
import { restoreRecentVisitDateIndexBaseline } from './recent-visit-date-index-vault-delta.mjs';

const previousHash = 'abf127425b778c18cf66e3c322d31d8302ee3a13793004242d0576e0546a6702';
const currentHash = '72b0687a2dd4a5ca17f763d9a2166d68a0da24bc83a32e1f5dc6cda6bc4b7080';
const visitHistoryHash = 'c0cc449e9806a15d536a5ad8a60e860b4866af2b8a709c553f9297db34e07d6f';
const previous = '    if(profileIndex){header = await ProfileEffectiveHeader(patient.patientId, header, profileIndex);VaultStrictReadAssert(session);}';
const current = `    if (profileIndex) {
      const visitName = header && header.name;
      header = await ProfileEffectiveHeader(patient.patientId, header, profileIndex, source === 'all');
      VaultStrictReadAssert(session);
      if (header && header.profileStatus === 'ready' && typeof visitName === 'string'
          && visitName.trim() && visitName.trim() !== header.name) {
        header.visitHeaderName = visitName.trim();
      }
    }`;

// The directory receives only which profile facts are present. Other callers
// of the same header projector keep its original contract.
const changes = [
  [previous, current],
  ['async function ProfileEffectiveHeader(patientId, header, index) {', 'async function ProfileEffectiveHeader(patientId, header, index, directory) {'],
  ['  result.profileStatus = profile.status;', String.raw`  if (directory) {
    const facts = profile.data, positive = value => {
      const number = Number(String(value ?? '').replace(/\s+/g, '').replace(',', '.'));
      return Number.isFinite(number) && number > 0;
    };
    result.profileCard = {
      revisionId: profile.revisionId,
      parents: positive(facts.advanced?.motherHeight) && positive(facts.advanced?.fatherHeight),
      // Older visits can carry birth.weight separately from the editable
      // birthWeightG. Once the latter was recorded, clearing it is explicit.
      birthWeight: profile.history.some(row => Object.hasOwn(row.data.perinatal || {}, 'birthWeightG'))
        ? positive(facts.perinatal?.birthWeightG) : null
    };
  }
  result.profileStatus = profile.status;`]
];

const visitHistoryChange = [[
  `async function Bvisit_list(patientId) {
  const session = Bses_opcje(null);
  const patient = await ct(patientId);`,
  `async function Bvisit_list(patientId, options) {
  const session = Bses_opcje(null);
  // The office directory already resolved the profile before requesting visit history.
  const patient = options?.includeProfile === false
    ? await ct(patientId, ProfileRawHeaderToken, options.directoryEntry) : await ct(patientId);`
],
  [`async function VaultPatientHeaders(options, source) {`,
  `// An exact row returned by the strict directory may vouch for its unchanged encrypted
// header. The proof is private to this session and expires with the directory row.
const VisitDirectoryHeaders = new WeakMap();
function VisitDirectoryHeaderVerified(entry, patient) {
  const proof = entry && VisitDirectoryHeaders.get(entry);
  if (!proof || proof.id !== patient.patientId || proof.iv !== patient.headerCipher?.iv
      || proof.data !== patient.headerCipher?.data) return false;
  try { return CareTplAssertNetworkSession(proof.session); } catch (_) { return false; }
}
async function VaultPatientHeaders(options, source) {`],
  [`    patients.push({ patientId: patient.patientId, header: header, snapshotCount: Math.max(0, (patient.snapshotCount || 0) - (identities.get(patient.patientId) || 0)),
      createdAtISO: patient.createdAtISO, lastSavedAtISO: patient.lastSavedAtISO });`,
  `    const entry = { patientId: patient.patientId, header: header, snapshotCount: Math.max(0, (patient.snapshotCount || 0) - (identities.get(patient.patientId) || 0)),
      createdAtISO: patient.createdAtISO, lastSavedAtISO: patient.lastSavedAtISO };
    if (session && source === 'base') VisitDirectoryHeaders.set(entry, {
      id: patient.patientId, session: session.token, iv: patient.headerCipher.iv, data: patient.headerCipher.data
    });
    patients.push(entry);`],
  [`const n=ProfileEnabled()&&arguments[1]!==ProfileRawHeaderToken?await ProfileEffectiveHeader(t,await G(e.headerCipher.iv,e.headerCipher.data)):await G(e.headerCipher.iv,e.headerCipher.data),r=await I().listSnapshotsForUser(b,t)`,
  `const n=arguments[1]===ProfileRawHeaderToken&&VisitDirectoryHeaderVerified(arguments[2],e)?null:ProfileEnabled()&&arguments[1]!==ProfileRawHeaderToken?await ProfileEffectiveHeader(t,await G(e.headerCipher.iv,e.headerCipher.data)):await G(e.headerCipher.iv,e.headerCipher.data),r=await I().listSnapshotsForUser(b,t)`]
];

function replaceExact(source, forward, inputHash, outputHash, replacements = changes) {
  const hash = text => createHash('sha256').update(text).digest('hex');
  if (hash(source) !== inputHash) throw new Error('Unexpected integrated image for directory headers');
  let result = source;
  for (const pair of replacements) {
    const [from, to] = forward ? pair : [pair[1], pair[0]];
    if (result.split(from).length !== 2) throw new Error('Unexpected directory header projection');
    result = result.replace(from, () => to);
  }
  if (hash(result) !== outputHash) throw new Error('Unexpected reconstructed image for directory headers');
  return result;
}

export function applyVisitHeaderNameDelta(source) {
  return replaceExact(source, true, previousHash, currentHash);
}

export function applyDirectoryVisitHistoryDelta(source) {
  return replaceExact(source, true, currentHash, visitHistoryHash, visitHistoryChange);
}

export function restoreVisitHeaderNameBaseline(source) {
  source = restoreRecentVisitDateIndexBaseline(source);
  if (source.includes(visitHistoryChange[0][1])) {
    source = replaceExact(source, false, visitHistoryHash, currentHash, visitHistoryChange);
  }
  if (!source.includes('header.visitHeaderName =')) return source;
  return replaceExact(source, false, currentHash, previousHash);
}
