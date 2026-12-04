// Rebuild the protected adapter from the published native fragment and the reviewed
// source edits from the matching private release. Historical module URLs remain valid.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyVisitWorkspaceFamily, visitWorkspaceFamily, writeVisitWorkspaceFamily } from './build-visits-workspace-family.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const delta = JSON.parse(readFileSync(new URL('../runtime/patient-record-v1/workspace-native-delta.json', import.meta.url), 'utf8'));
const family = { baseTree: delta.baseModuleTreeSHA256, codecPath: 'runtime/patient-record-v1/workspace-source-codec.mjs' };
const begin = '/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */\n';
const end = '\n/* END VILDA CLINICAL WORKSPACE NATIVE V1 */\n';
const hash = source => createHash('sha256').update(source).digest('hex');
function once(source, before, after) {
  if (source.split(before).length !== 2) throw new Error('Patient record native adapter source changed.');
  return source.replace(before, () => after);
}
function changeFragment(original, built, reverse = false) {
  const edits = delta.changes.concat({before:built.basePrefix, after:built.prefix});
  return (reverse ? edits.reverse() : edits).reduce((source, {before, after}) =>
    reverse ? once(source, after, before) : once(source, before, after), original);
}
function build(write) {
  const built = visitWorkspaceFamily(root, family), path = resolve(root, 'vilda_vault.js');
  const vault = readFileSync(path, 'utf8');
  if (vault.split(begin).length !== 2 || vault.split(end).length !== 2) throw new Error('Ambiguous native adapter boundary.');
  const current = vault.slice(vault.indexOf(begin) + begin.length, vault.indexOf(end));
  const previous = current.includes(built.prefix) ? changeFragment(current, built, true) : current;
  if (hash(previous) !== delta.baseFragmentSHA256) throw new Error('Unexpected public base for the native adapter.');
  const expected = changeFragment(previous, built);
  if (write) {
    writeVisitWorkspaceFamily(root, family);
    // Other work may be editing unrelated vault operations. Replace only this checked region.
    if (current !== expected) writeFileSync(path, once(readFileSync(path, 'utf8'), begin + current + end, begin + expected + end));
  } else {
    if (current !== expected) throw new Error('Native adapter differs from its reviewed source.');
    verifyVisitWorkspaceFamily(root, family);
  }
  return built.moduleTreeSHA256;
}
const args = process.argv.slice(2);
if (args.length > 1 || args.length === 1 && args[0] !== '--write') throw new Error('Usage: node tools/build-patient-record-workspace.mjs [--write]');
console.log('Patient record workspace adapter and immutable module family verified:', build(args[0] === '--write'));
