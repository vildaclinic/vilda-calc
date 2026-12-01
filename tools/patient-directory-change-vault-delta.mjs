// Reproduce the two native directory writers and the notification they share.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { restorePersistentRecentVisitIndexBaseline } from './persistent-recent-visit-index-vault-delta.mjs';

const previous = '0e441afe3860d4b15aa95751c41c3ef74285c27c381dd4ea59115748d0021ffd';
const current = '612c83324e8b3ec5eeaa0a310c0d26374d2da4b94831550b492be188a7578704';
const digest = value => createHash('sha256').update(value).digest('hex');
const declaration = 'function VaultChangeSignal(detail, action) {';
const addition = `// The direct import and legacy name migration can change the directory without a
// patient save. Send one anonymous invalidation after visible data was written,
// including when a later step failed. Clinical and sync callbacks have their own semantics.
const PatientDirectoryListeners = new Set();
function OnPatientDirectoryChanged(callback) {
  if (typeof callback === 'function') PatientDirectoryListeners.add(callback);
}
function PatientDirectoryChanged() {
  const signal = VaultChangeSignal(null, 'directory-changed');
  for (const listener of PatientDirectoryListeners) {
    try { listener(signal); } catch {}
  }
  Is(null, signal);
}
`;

const edits = [
  [declaration, addition + declaration],
  ['onPatientSaved:ys,onPatientDeleted:hs,', 'onPatientSaved:ys,onPatientDeleted:hs,onPatientDirectoryChanged:OnPatientDirectoryChanged,'],
  ['const Bpi_s=Bses_opcje(null);',
    'const Bpi_s=Bses_opcje(null);\nlet directoryChanged = false;\ntry {\n'],
  ['for(let A=0;A<O.length;A+=1)await I().putSnapshotForUser(b,PatientClinicalWriteValue(b,O[A])),Bpz_pilnuj(Bpi_s);',
    `for (let A=0;A<O.length;A+=1) {
  await I().putSnapshotForUser(b,PatientClinicalWriteValue(b,O[A]));
  // New patients become visible only once their header is written.
  if (c) directoryChanged = true;
  Bpz_pilnuj(Bpi_s);
}
`],
  ['{patientId:i,headerCipher:Bng_u,createdAtISO:E,lastSavedAtISO:m,snapshotCount:f}));Bpz_pilnuj(Bpi_s);',
    '{patientId:i,headerCipher:Bng_u,createdAtISO:E,lastSavedAtISO:m,snapshotCount:f}));\ndirectoryChanged = true;\nBpz_pilnuj(Bpi_s);'],
  ['}async function rs(){const PatientClinicalOperationAccount=b;',
    '\n} finally { if (directoryChanged) PatientDirectoryChanged(); }\n}async function rs(){const PatientClinicalOperationAccount=b;'],
  ['let e=0,Bpb_z=0;for(let n=0;n<t.length;n+=1)', 'let e=0,Bpb_z=0;\ntry {\nfor(let n=0;n<t.length;n+=1)'],
  ['{migrated:e,total:t.length})}async function pr(',
    '{migrated:e,total:t.length})\n} finally { if (e > 0) PatientDirectoryChanged(); }\n}async function pr('],
];

function replaceExact(source, edits, input, output) {
  if (digest(source) !== input) throw new Error('Patient directory change: unexpected input or integrated image');
  for (const [before, after] of edits) {
    if (source.split(before).length !== 2) throw new Error('Patient directory change: missing or ambiguous anchor ' + before.slice(0, 60));
    source = source.replace(before, () => after);
  }
  if (digest(source) !== output) throw new Error('Patient directory change: unexpected generated image ' + digest(source));
  return source;
}
export function applyPatientDirectoryChangeDelta(source) {
  if (digest(source) === current) return source;
  return replaceExact(source, edits, previous, current);
}
export function restorePatientDirectoryChangeBaseline(source) {
  source = restorePersistentRecentVisitIndexBaseline(source);
  if (!source.includes('onPatientDirectoryChanged:') && !source.includes('function PatientDirectoryChanged()')) return source;
  return replaceExact(source, edits.slice().reverse().map(([before, after]) => [after, before]), current, previous);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyPatientDirectoryChangeDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const source = restorePersistentRecentVisitIndexBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (applyPatientDirectoryChangeDelta(restorePatientDirectoryChangeBaseline(source)) !== source) throw new Error('Patient directory change: round trip differs');
    process.stdout.write('Patient directory change: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/patient-directory-change-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
