// Exact reversible change to the decrypted directory projection. The stored
// patient header and the encrypted sync / backup representation stay independent.
import { createHash } from 'node:crypto';

const previousHash = 'abf127425b778c18cf66e3c322d31d8302ee3a13793004242d0576e0546a6702';
const currentHash = '72b0687a2dd4a5ca17f763d9a2166d68a0da24bc83a32e1f5dc6cda6bc4b7080';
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

function replaceExact(source, forward, inputHash, outputHash) {
  const hash = text => createHash('sha256').update(text).digest('hex');
  if (hash(source) !== inputHash) throw new Error('Unexpected integrated image for directory headers');
  let result = source;
  for (const pair of changes) {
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

export function restoreVisitHeaderNameBaseline(source) {
  if (!source.includes('header.visitHeaderName =')) return source;
  return replaceExact(source, false, currentHash, previousHash);
}
