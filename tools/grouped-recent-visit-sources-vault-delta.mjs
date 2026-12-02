// Rebuild the grouped native reads over the deployed Vault with in-flight card reads.
import { restoreBackupVisitFingerprintBaseline } from './backup-visit-fingerprint-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const previous = '20041b20f5fae9296115a7ee853fb6a1d736d8060bbeeafa05171b2dfacf7032';
const current = '8645a218496adb171a90c093ad2eb1a0edcbe78ce54d6858f63258ff3f9cd320';
const digest = value => createHash('sha256').update(value).digest('hex');
const fragment = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const prior = fragment('./batched-recent-visit-reader-vault-fragment.txt');
const start = prior.indexOf('async function RecentVisitReadBatch('), end = prior.indexOf('/* END VILDA');
if (start < 0 || end <= start) throw new Error('Unexpected parent fragment');
const oldBatch = prior.slice(start, end);
const adapter = 'PatientCheckpointNativeAdapters.add(PatientCheckpointNativeAdapter);';
const native = 'const PatientCheckpointNativeAdapters = new WeakSet();';
const edits = [
  [native, native + '\nconst RecentVisitNativeConnections = new WeakMap();'],
  [adapter, adapter + 'RecentVisitNativeConnections.set(PatientCheckpointNativeAdapter,r);'],
  [oldBatch, fragment('./grouped-recent-visit-sources-vault-fragment.txt')],
  ['    canBatch: () => persistent', '    readSources: pair => RecentVisitReadSources(RecentVisitNativeConnections.get(adapter), account, pair, check, lifecycle),\n    canBatch: () => persistent'],
  ['  async function getRecentVisit(patientId, cutoff, options) {', '  async function getRecentVisit(patientId, cutoff, options, sources) {'],
  ['    RecentVisitDiskReads.set(request, (index, cache, row, id, strictCheck) => {', '    RecentVisitDiskReads.set(request, { sources, project(index, cache, row, id, strictCheck) {'],
  ['      return projected(index, cache, row, id, strictCheck);\n    });', '      return projected(index, cache, row, id, strictCheck);\n    } });'],
  ['  const patient = await adapter.getPatientForUser(account, patientId);\n  check();\n  if (!patient) { RecentVisitForgetPatient',
    '  const disk = RecentVisitDiskReads.get(options);\n  const patient = disk?.sources ? disk.sources.patient : await adapter.getPatientForUser(account, patientId);\n  check();\n  if (!patient) { RecentVisitForgetPatient'],
  ['  const stored = await adapter.listSnapshotsForUser(account, patientId);\n  check();\n  let cache = index.patients.get(patientId);',
    '  const stored = disk?.sources ? disk.sources.snapshots : await adapter.listSnapshotsForUser(account, patientId);\n  check();\n  let cache = index.patients.get(patientId);'],
  ['    const disk = RecentVisitDiskReads.get(options);\n    const visit = disk ? await disk(index, cache, row, patientId, check)',
    '    const visit = disk ? await disk.project(index, cache, row, patientId, check)'],
];

function transform(source, reverse) {
  if (digest(source) !== (reverse ? current : previous)) throw new Error('Grouped recent visit sources: unexpected input image');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before;
    if (source.split(from).length !== 2) throw new Error('Grouped recent visit sources: missing or ambiguous anchor ' + from.slice(0, 60));
    source = source.replace(from, () => reverse ? before : after);
  }
  if (digest(source) !== (reverse ? previous : current)) throw new Error('Grouped recent visit sources: unexpected output ' + digest(source));
  return source;
}
export function applyGroupedRecentVisitSourcesDelta(source) {
  return digest(source) === current ? source : transform(source, false);
}
export function restoreGroupedRecentVisitSourcesBaseline(source) {
  source = restoreBackupVisitFingerprintBaseline(source);
  return source.includes('function RecentVisitReadSources(') ? transform(source, true) : source;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyGroupedRecentVisitSourcesDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const source = restoreBackupVisitFingerprintBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (digest(source) !== current || applyGroupedRecentVisitSourcesDelta(restoreGroupedRecentVisitSourcesBaseline(source)) !== source) {
      throw new Error('Grouped recent visit sources: round trip differs');
    }
    process.stdout.write('Grouped recent visit sources: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/grouped-recent-visit-sources-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
