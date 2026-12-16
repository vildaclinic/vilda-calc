import { applyClcrMergeRetryDelta, restoreClcrMergeRetryBaseline } from './clcr-merge-retry-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = 'e5b441fbaa2f55fb83c0550ef25a99859a9bfa9ada5abedc3d01b45bd67cb876';
const integrated = '7d61814d2ef27f4e0dc42064d98a1e0407e13753fa82bb14facd450c6d2d3e64';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./visit-first-owner-mutation.fragment.txt', import.meta.url), 'utf8') + '\n';
const check = 'async function VisitFirstHead(patientId, visitId, source, originals, scope, expected) {';
const anchor = '  const base = record.snapshots.find(row => row.snapshotId === source.snapshotId);';
const pair = '    VisitCommitHeaders.set(patient, {assertCurrent:stage.assertCurrent, rows, lists});';
const row = 'function PatientImportMatchRow(row,actual) {';
const list = 'function PatientImportMatchList(list,actual) {';
const changes = [
  [check, fragment + check],
  ['listTrashedVisits:VisitTrashList,', 'listTrashedVisits:VisitTrashList,\nisVisitIdInTrash:FirstVisitIdInTrash,'],
  [anchor, '  await FirstVisitCheckOwner(patientId, visitId, source, originals, () => VisitAssertExpected(scope, expected));\n' + anchor],
  [pair, '    FirstVisitFence(snapshots, rows, lists);\n' + pair],
  [row, row + `
  if (row.store === 'meta' && row.visitTrashFor) {
    if (!actual) throw PatientImportChanged();
    actual = (actual.snapshotTombstones || []).filter(entry => entry.patientId === row.visitTrashFor);
  }`],
  [list, list + `
  if (list.store === 'patientNotes' && list.visitProfile) actual = ProfileTrashRows(actual, list.patientId);`],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected first visit input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected first visit hook ' + from.slice(0, 60));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected first visit output ' + hash(source));
  return source;
}
export function restoreFirstVisitBaseline(source) {
  source = restoreClcrMergeRetryBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyFirstVisitDelta(source) { return applyClcrMergeRetryDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyFirstVisitDelta(restoreFirstVisitBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the first visit layer with --write');
}
