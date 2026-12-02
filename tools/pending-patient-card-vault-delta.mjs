// Rebuild or remove only the public card read change over its pinned Vault base.
import { restoreGroupedRecentVisitSourcesBaseline } from './grouped-recent-visit-sources-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const previous = 'b788b8e401e3ba9dae4b16d19caac5794da7f1e1ac6efab4dc144b774c0b8c0b';
const current = '20041b20f5fae9296115a7ee853fb6a1d736d8060bbeeafa05171b2dfacf7032';
const digest = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./pending-patient-card-vault-fragment.txt', import.meta.url), 'utf8');
const read = 'async function ProfilePublicPatient(patientId) {\n';
const snapshots = 'let i=null;try{i=await G(s.payloadCipher.iv,s.payloadCipher.data)}catch{i=null}i=await Bvisit_read(i,t,s);';
const edits = [
  [read, fragment + read + '  if (ProfileEnabled() && T() && PatientClinicalSelectionFor(b).mode===\'legacy\') return ProfileReadCard(patientId);\n'],
  ['async function VisitTrashPublicPatient(patientId) {\n  const patient = await ct(patientId);',
    'async function VisitTrashPublicPatient(patientId, readSnapshot) {\n  const patient = await ct(patientId, null, null, readSnapshot);'],
  ['async function ct(t){', 'async function ct(t,headerToken,directoryEntry,readSnapshot){'],
  ['arguments[1]===ProfileRawHeaderToken&&VisitDirectoryHeaderVerified(arguments[2],e)?null:ProfileEnabled()&&arguments[1]!==ProfileRawHeaderToken',
    'headerToken===ProfileRawHeaderToken&&VisitDirectoryHeaderVerified(directoryEntry,e)?null:ProfileEnabled()&&headerToken!==ProfileRawHeaderToken'],
  [snapshots, snapshots.replace('try{i=', 'if(readSnapshot)i=await readSnapshot(s);else try{i=')],
];

function transform(source, reverse) {
  if (digest(source) !== (reverse ? current : previous)) throw new Error('Pending patient card: unexpected input image');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before;
    if (source.split(from).length !== 2) throw new Error('Pending patient card: missing or ambiguous anchor');
    source = source.replace(from, () => reverse ? before : after);
  }
  if (digest(source) !== (reverse ? previous : current)) throw new Error('Pending patient card: unexpected output ' + digest(source));
  return source;
}
export function applyPendingPatientCardDelta(source) {
  return digest(source) === current ? source : transform(source, false);
}
export function restorePendingPatientCardBaseline(source) {
  source = restoreGroupedRecentVisitSourcesBaseline(source);
  return source.includes('function ProfileReadCard(') ? transform(source, true) : source;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyPendingPatientCardDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const source = restoreGroupedRecentVisitSourcesBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (digest(source) !== current || applyPendingPatientCardDelta(restorePendingPatientCardBaseline(source)) !== source) {
      throw new Error('Pending patient card: round trip differs');
    }
    process.stdout.write('Pending patient card: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/pending-patient-card-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
