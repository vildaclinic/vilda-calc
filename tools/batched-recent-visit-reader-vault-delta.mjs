// Replay the bounded read over the exact deployed encrypted-index reader.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { restoreGroupedRecentVisitSourcesBaseline } from './grouped-recent-visit-sources-vault-delta.mjs';

const previous = '563ebc2a3e8cf14adbe3434fc325d961e372c1aa4f940164ea25b4ee496ac543';
const current = 'b788b8e401e3ba9dae4b16d19caac5794da7f1e1ac6efab4dc144b774c0b8c0b';
const digest = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./batched-recent-visit-reader-vault-fragment.txt', import.meta.url), 'utf8');
const read = "    getRecentVisit(id, cutoff, entry) { return invoke('read', id, cutoff, entry); },";
const accept = "method !== 'read' && method !== 'finish'";
const operation = 'async function RecentVisitReaderOperation(ticket, method, value, cutoff, entry) {';
const finish = "  if (method === 'finish') return state.reader.finish(value);";
const access = '  return { getRecentVisit: reader.getRecentVisit, finish: reader.finish, dispose };';
const edits = [
  [read, `    async getRecentVisitBatch(requests, cutoff) {
      return invoke('batch', RecentVisitBatchRequests(requests, cutoff), cutoff);
    },
` + read],
  [accept, accept + " && method !== 'batch'"],
  [operation, fragment + '\n' + operation],
  [finish, "  if (method === 'batch') return RecentVisitReadBatch(ticket, state, value, cutoff);\n" + finish],
  [access, `  return {
    getRecentVisit: reader.getRecentVisit, finish: reader.finish, dispose, check,
    canBatch: () => persistent && canPersist() && !PatientWorkspaceActive && PatientWorkspaceReadyMode(),
  };`],
];

function transform(source, reverse) {
  if (digest(source) !== (reverse ? current : previous)) throw new Error('Batched recent visit reader: unexpected input image');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before;
    if (source.split(from).length !== 2) throw new Error('Batched recent visit reader: missing or ambiguous anchor');
    source = source.replace(from, () => reverse ? before : after);
  }
  if (digest(source) !== (reverse ? previous : current)) throw new Error('Batched recent visit reader: unexpected output ' + digest(source));
  return source;
}
export function applyBatchedRecentVisitReaderDelta(source) {
  return digest(source) === current ? source : transform(source, false);
}
export function restoreBatchedRecentVisitReaderBaseline(source) {
  source = restoreGroupedRecentVisitSourcesBaseline(source);
  return source.includes('function RecentVisitReadBatch(') ? transform(source, true) : source;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyBatchedRecentVisitReaderDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const source = restoreGroupedRecentVisitSourcesBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (digest(source) !== current || applyBatchedRecentVisitReaderDelta(restoreBatchedRecentVisitReaderBaseline(source)) !== source) {
      throw new Error('Batched recent visit reader: round trip differs');
    }
    process.stdout.write('Batched recent visit reader: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/batched-recent-visit-reader-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
