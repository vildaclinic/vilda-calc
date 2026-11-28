// Exact reversible change to the decrypted directory projection. The stored
// patient header and the encrypted sync / backup representation stay independent.
import { createHash } from 'node:crypto';

const previousHash = 'abf127425b778c18cf66e3c322d31d8302ee3a13793004242d0576e0546a6702';
const currentHash = '54402928b0b4e82a21ca6ece3cb4ebf682fc653ba1ec6ef5d14542fd0fb1f904';
const previous = '    if(profileIndex){header = await ProfileEffectiveHeader(patient.patientId, header, profileIndex);VaultStrictReadAssert(session);}';
const current = `    if (profileIndex) {
      const visitName = header && header.name;
      header = await ProfileEffectiveHeader(patient.patientId, header, profileIndex);
      VaultStrictReadAssert(session);
      if (header && header.profileStatus === 'ready' && typeof visitName === 'string'
          && visitName.trim() && visitName.trim() !== header.name) {
        header.visitHeaderName = visitName.trim();
      }
    }`;

function replaceExact(source, from, to, inputHash, outputHash) {
  const hash = text => createHash('sha256').update(text).digest('hex');
  if (hash(source) !== inputHash || source.split(from).length !== 2) throw new Error('Unexpected integrated image for visit header names');
  const result = source.replace(from, () => to);
  if (hash(result) !== outputHash) throw new Error('Unexpected reconstructed image for visit header names');
  return result;
}

export function applyVisitHeaderNameDelta(source) {
  return replaceExact(source, previous, current, previousHash, currentHash);
}

export function restoreVisitHeaderNameBaseline(source) {
  if (!source.includes('header.visitHeaderName =')) return source;
  return replaceExact(source, current, previous, currentHash, previousHash);
}
