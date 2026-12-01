// Rebuild the public encrypted index over the exact deployed recent-visit reader.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreBatchedRecentVisitReaderBaseline } from './batched-recent-visit-reader-vault-delta.mjs';

const previous = '612c83324e8b3ec5eeaa0a310c0d26374d2da4b94831550b492be188a7578704';
const current = '563ebc2a3e8cf14adbe3434fc325d961e372c1aa4f940164ea25b4ee496ac543';
const digest = value => createHash('sha256').update(value).digest('hex');
const fragment = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const original = fragment('./recent-visit-date-index-vault-fragment.txt');
const compute = fragment('./recent-visit-persistent-index-vault-fragment.txt');
const storage = fragment('./recent-visit-index-storage-vault-fragment.txt');

function replaceOnce(source, from, to) {
  if (source.split(from).length !== 2) throw new Error('Persistent recent visit index: missing or ambiguous anchor ' + from.slice(0, 60));
  return source.replace(from, () => to);
}
// All changes to the earlier session reader are confined to its pinned readable
// fragment. Both paths use the same group/head/cutoff calculation and RAM cache.
function integratedReader() {
  let reader = replaceOnce(original, 'function RecentVisitSnapshot(index, cache, row, patientId, check)',
    'function RecentVisitSnapshot(index, cache, row, patientId, check, projected)');
  const start = reader.indexOf('  let payload;'), end = reader.indexOf('  const bytes =', start);
  if (start < 0 || end <= start) throw new Error('Persistent recent visit index: missing snapshot projection');
  const originalProjection = reader.slice(start, end);
  const inside = replaceOnce(originalProjection, '  const visit = metadata &&', '  visit = metadata &&').trimEnd();
  reader = replaceOnce(reader, originalProjection, '  let visit = projected;\n  if (visit === undefined) {\n'
    + inside.split('\n').map(line => '  ' + line).join('\n') + '\n  }\n');
  return replaceOnce(reader, '    const visit = await RecentVisitSnapshot(index, cache, row, patientId, check);',
    `    const disk = RecentVisitDiskReads.get(options);
    const visit = disk ? await disk(index, cache, row, patientId, check)
      : await RecentVisitSnapshot(index, cache, row, patientId, check);`);
}
const edits = [
  [original, integratedReader() + '\n' + compute + '\n' + storage],
  ['    if (!nazwy || nazwy.indexOf(Bkr_DZIENNIK + uid) >= 0) Bkr_kasujDziennik(uid);',
    '    if (!nazwy || nazwy.includes(RecentVisitDatabasePrefix + uid)) await RecentVisitRemoveDatabase(uid);\n'
      + '    if (!nazwy || nazwy.indexOf(Bkr_DZIENNIK + uid) >= 0) Bkr_kasujDziennik(uid);'],
  ['getRecentVisit:RecentVisit,getRecentVisitDay:RecentVisitDay,',
    'getRecentVisit:RecentVisit,getRecentVisitDay:RecentVisitDay,createRecentVisitReader:RecentVisitCreateReader,runRecentVisitReader:RecentVisitReaderOperation,'],
];

function transform(source, reverse) {
  if (digest(source) !== (reverse ? current : previous)) throw new Error('Persistent recent visit index: unexpected input or integrated image');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    source = replaceOnce(source, reverse ? after : before, reverse ? before : after);
  }
  if (digest(source) !== (reverse ? previous : current)) throw new Error('Persistent recent visit index: unexpected generated image ' + digest(source));
  return source;
}
export function applyPersistentRecentVisitIndexDelta(source) {
  return digest(source) === current ? source : transform(source, false);
}
export function restorePersistentRecentVisitIndexBaseline(source) {
  source = restoreBatchedRecentVisitReaderBaseline(source);
  return source.includes('function RecentVisitCreateReader(') || source.includes('createRecentVisitReader:')
    ? transform(source, true) : source;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyPersistentRecentVisitIndexDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const source = restoreBatchedRecentVisitReaderBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (applyPersistentRecentVisitIndexDelta(restorePersistentRecentVisitIndexBaseline(source)) !== source) throw new Error('Persistent recent visit index: round trip differs');
    process.stdout.write('Persistent recent visit index: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/persistent-recent-visit-index-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
