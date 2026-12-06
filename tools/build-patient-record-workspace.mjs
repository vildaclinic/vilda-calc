// Rebuild the protected adapter from the published native fragment and the reviewed
// source edits from the matching private release. Historical module URLs remain valid.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyHistoricalVisitWorkspaceFamily, verifyVisitWorkspaceFamily, visitWorkspaceFamily, writeVisitWorkspaceFamily } from './build-visits-workspace-family.mjs';
import { priorSyncImportSource } from './sync-import-source-delta.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const delta = JSON.parse(readFileSync(new URL('../runtime/patient-record-v1/workspace-native-delta.json', import.meta.url), 'utf8'));
const family = { baseTree: delta.baseModuleTreeSHA256, codecPath: 'runtime/patient-record-v1/workspace-source-codec.mjs',
  nativeAdapterPath: 'runtime/patient-record-v1/workspace-native-adapter.mjs',
  nativeCapturePath: 'runtime/patient-record-v1/workspace-native-capture.mjs' };
const recordTree = '4e66d55ea4b290906bf827a0684bcb3faa38585bab11eb744528572b7f582bd1';
const releasedVault = '3f069c64a5e6725be28904537e5a04eac0316dae372359cd73db65ee77992203';
const begin = '/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */\n';
const end = '\n/* END VILDA CLINICAL WORKSPACE NATIVE V1 */\n';
const hash = source => createHash('sha256').update(source).digest('hex');
function once(source, before, after) {
  if (source.split(before).length !== 2) throw new Error('Patient record native adapter source changed.');
  return source.replace(before, () => after);
}
function changeFragment(original, built, reverse = false) {
  const edits = delta.fragments.flatMap(fragment => fragment.changes).concat({before:built.basePrefix, after:built.prefix});
  return (reverse ? edits.reverse() : edits).reduce((source, {before, after}) =>
    reverse ? once(source, after, before) : once(source, before, after), original);
}
// A fresh checkout of the reviewed source release can reproduce these public
// bytes too. Verify every input before writing, and accept a rerun after completion.
function privateSources(sourceDirectory, built, prepare) {
  const directory = resolve(sourceDirectory), updates = new Map();
  for (const [path, expected] of built.sources) {
    const name = path.slice(built.prefix.length), privatePath = resolve(directory, name);
    const current = readFileSync(privatePath, 'utf8');
    if (current === expected) continue;
    if (!prepare || current !== readFileSync(resolve(root, built.basePrefix + name), 'utf8'))
      throw new Error('Private module differs from its reviewed source: ' + privatePath);
    updates.set(privatePath, expected);
  }
  for (const fragment of [...delta.fragments, delta.privateTestFixture]) {
    const path = resolve(directory, fragment.path), current = readFileSync(path, 'utf8');
    if (hash(current) === fragment.sha256) {
      const old = fragment.changes.slice().reverse().reduce((s, edit) => once(s, edit.after, edit.before), current);
      if (hash(old) !== fragment.baseSHA256) throw new Error('Private source patch baseline differs: ' + path);
    } else {
      if (!prepare || hash(current) !== fragment.baseSHA256) throw new Error('Private source differs: ' + path);
      const next = fragment.changes.reduce((s, edit) => once(s, edit.before, edit.after), current);
      if (hash(next) !== fragment.sha256) throw new Error('Private source patch output differs: ' + path);
      updates.set(path, next);
    }
  }
  for (const [path, contents] of updates) writeFileSync(path, contents);
}
function build(write, sourceDirectory, preparePrivate) {
  const manifest = JSON.parse(readFileSync(resolve(root, 'runtime/clinical-workspace-v1/manifest.json'), 'utf8'));
  const historical = ![family.baseTree, recordTree].includes(manifest.moduleTreeSHA256);
  if (historical && write) throw new Error('Build the active workspace with the reviewed vilda-source builder.');
  const built = historical ? verifyHistoricalVisitWorkspaceFamily(root, family, recordTree) : visitWorkspaceFamily(root, family);
  const path = resolve(root, 'vilda_vault.js');
  if (sourceDirectory) privateSources(sourceDirectory, built, preparePrivate);
  const deployed = readFileSync(path, 'utf8');
  const vault = historical ? priorSyncImportSource('vilda_vault.js', deployed, releasedVault) : deployed;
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
    if (!historical) verifyVisitWorkspaceFamily(root, family);
  }
  return built.moduleTreeSHA256;
}
const args = process.argv.slice(2);
const write = args[0] === '--write';
if (write) args.shift();
if (args.length && (args.length !== 2 || !['--private-source', '--prepare-private'].includes(args[0])))
  throw new Error('Usage: node tools/build-patient-record-workspace.mjs [--write] [--private-source|--prepare-private <source checkout>]');
console.log('Patient record workspace adapter and immutable module family verified:', build(write, args[1], args[0] === '--prepare-private'));
