// Reproduce the read-only recent visit projection without changing any earlier
// Vault layer, the encrypted envelope, or the private workspace fragment.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { restorePatientDirectoryChangeBaseline } from './patient-directory-change-vault-delta.mjs';

const BASE = 'c0cc449e9806a15d536a5ad8a60e860b4866af2b8a709c553f9297db34e07d6f';
const INTEGRATED = '0e441afe3860d4b15aa95751c41c3ef74285c27c381dd4ea59115748d0021ffd';
const FRAGMENT_SHA256 = '06096582d122ea528712a841f450ba37c651c3330c7bca72f4a632ecc35f003c';
const START = '/* BEGIN VILDA RECENT VISIT DATE INDEX V1 */';
const END = '/* END VILDA RECENT VISIT DATE INDEX V1 */';
const DECLARATION = '/* BEGIN VILDA DURABLE VISITS V1 */\n';
const API = 'getPatientVisits:Bvisit_list,getLatestSnapshot:VisitTrashLatest,';
const API_WITH_INDEX = 'getPatientVisits:Bvisit_list,getRecentVisit:RecentVisit,getRecentVisitDay:RecentVisitDay,getLatestSnapshot:VisitTrashLatest,';
const SOURCE = new URL('./recent-visit-date-index-vault-fragment.txt', import.meta.url);
const digest = value => createHash('sha256').update(value).digest('hex');

function fail(message) { throw new Error('Recent visit date index boundary: ' + message); }

function replaceOnce(source, before, after, label) {
  if (source.split(before).length !== 2) fail('missing or ambiguous ' + label);
  return source.replace(before, () => after);
}

function declarationWithIndex() {
  const fragment = readFileSync(SOURCE, 'utf8');
  if (digest(fragment) !== FRAGMENT_SHA256) fail('readable fragment changed');
  return fragment + '\n' + DECLARATION;
}

export function applyRecentVisitDateIndexDelta(source) {
  if (digest(source) !== BASE) fail('unexpected input image');
  const withIndex = replaceOnce(source, DECLARATION, declarationWithIndex(), 'declaration anchor');
  const integrated = replaceOnce(withIndex, API, API_WITH_INDEX, 'public export anchor');
  if (digest(integrated) !== INTEGRATED) fail('unexpected generated image');
  return integrated;
}

export function restoreRecentVisitDateIndexBaseline(source) {
  source = restorePatientDirectoryChangeBaseline(source);
  if (!source.includes(START) && !source.includes(END) && !source.includes('getRecentVisitDay:')
      && !source.includes('getRecentVisit:')) return source;
  if (digest(source) !== INTEGRATED) fail('unexpected integrated image');
  const withoutExport = replaceOnce(source, API_WITH_INDEX, API, 'public export');
  const previous = replaceOnce(withoutExport, declarationWithIndex(), DECLARATION, 'reviewed fragment');
  if (digest(previous) !== BASE) fail('unrelated Vault change');
  return previous;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    const source = readFileSync(resolve(args[1]), 'utf8');
    writeFileSync(resolve(args[2]), applyRecentVisitDateIndexDelta(source));
  } else if (!args.length) {
    const source = restorePatientDirectoryChangeBaseline(readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (applyRecentVisitDateIndexDelta(restoreRecentVisitDateIndexBaseline(source)) !== source) fail('round trip differs');
    process.stdout.write('Recent visit date index: readable source and exact Vault revision verified.\n');
  } else fail('usage: node tools/recent-visit-date-index-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
