// Reconstruct the reviewed AuthUI images across the Gabinet / audyt merge
// and the subsequent focus, Zemel and Home synchronization updates. Each
// offset is a UTF-8 byte position in its layer's source image. The original tools still verify the
// prior security baselines after these changes are reversed.
//
// The topmost "current" layer (tests/fixtures/current-auth-delta.json) follows
// vilda_auth_ui.js after the Home synchronization checkpoint. It is generated,
// never edited by hand. After any change to vilda_auth_ui.js, including the
// version numbers rewritten by `npm run podbij-wersje`, run:
//   node tools/clinical-audit-auth-delta.mjs --write
// Without arguments the tool verifies that the layers reproduce the file.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const delta = JSON.parse(readFileSync(new URL('../tests/fixtures/clinical-audit-auth-delta.json', import.meta.url), 'utf8'));
const zemel = JSON.parse(readFileSync(new URL('../tests/fixtures/zemel-auth-delta.json', import.meta.url), 'utf8'));
const syncHome = JSON.parse(readFileSync(new URL('../tests/fixtures/sync-home-auth-delta.json', import.meta.url), 'utf8'));
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUTH = join(ROOT, 'vilda_auth_ui.js');
const CURRENT_FIXTURE = 'tests/fixtures/current-auth-delta.json';
const current = JSON.parse(readFileSync(join(ROOT, CURRENT_FIXTURE), 'utf8'));
const REFRESH = 'vilda_auth_ui.js differs from its recorded image. After changing the file (also after npm run podbij-wersje) run: node tools/clinical-audit-auth-delta.mjs --write';
const hash = value => createHash('sha256').update(value).digest('hex');
const BASE = 'ddb115c8990ae53af311a4b322fef41e25d9fb5d0a9567c70e76ed8145516a39';
const INTEGRATED = '27609864105b4e3295d09814283ef8cb38726f0e0f52648191c6e1ce9144b116';
const FOCUS_CHECK = '41a284fe95f22849d5fb553109eb9446d175dc44280edf9aa0643d429ca95bb4';
const ZEMEL = '0454ef3ceffe9e4c7450a7763ed797ba1455dc45c31f20c90a8cc7037bc6f2d7';
const SYNC_HOME = 'acc666b0348ff4f405f4466aacad3f555ce2b10c47db30d5ccf424b0a9077241';
if (delta.baseSHA256 !== BASE || delta.integratedSHA256 !== INTEGRATED) throw new Error('Unexpected clinical AuthUI checkpoint.');
if (zemel.baseSHA256 !== FOCUS_CHECK || zemel.integratedSHA256 !== ZEMEL) throw new Error('Unexpected Zemel AuthUI checkpoint.');
if (syncHome.baseSHA256 !== ZEMEL || syncHome.integratedSHA256 !== SYNC_HOME) throw new Error('Unexpected Home synchronization AuthUI checkpoint.');
if (current.baseSHA256 !== SYNC_HOME || !Array.isArray(current.changes)) throw new Error('Unexpected current AuthUI layer.');

function transform(source, reverse, layer = delta) {
  const expected = reverse ? layer.integratedSHA256 : layer.baseSHA256;
  const target = reverse ? layer.baseSHA256 : layer.integratedSHA256;
  const input = Buffer.from(source, 'utf8');
  if (hash(input) !== expected) throw new Error('AuthUI differs from its reviewed clinical audit checkpoint.');
  const output = [];
  let cursor = 0, shift = 0;
  for (const {offset, before, after} of layer.changes) {
    const old = Buffer.from(reverse ? after : before), replacement = Buffer.from(reverse ? before : after);
    const start = offset + (reverse ? shift : 0), end = start + old.length;
    if (!Number.isSafeInteger(start) || start < cursor || end > input.length || !input.subarray(start, end).equals(old)) {
      throw new Error('Invalid clinical AuthUI change at ' + offset);
    }
    output.push(input.subarray(cursor, start), replacement);
    if (reverse) shift += old.length - replacement.length;
    cursor = end;
  }
  output.push(input.subarray(cursor));
  const result = Buffer.concat(output);
  if (hash(result) !== target) throw new Error('Clinical AuthUI delta did not reproduce the target.');
  return result.toString('utf8');
}

export function hasClinicalAuditAuth(source) {
  return source.includes('legacySummary:i.VildaHomePatientNative.describeLegacy(KlL ? KlL.grupy : [])');
}
const invalidate = '  BscReadId += 1; BscCache = null; BscRefresh();';
const focusCheck = `  // Focus can return during a statistics read or export. Refresh the directory
  // only when this account's saved duplicate dismissals need another read.
  if (!event && BscCache && BscCache.scope === scope && !BscCache.error) {
    try { if (scope.storage.getItem(scope.key) === BscCache.raw) return; }
    catch (_) { /* Discard the cache and retry through the normal refresh. */ }
  }
` + invalidate;

function transformFocusCheck(source, reverse) {
  const from = reverse ? focusCheck : invalidate, to = reverse ? invalidate : focusCheck;
  if (hash(source) !== (reverse ? FOCUS_CHECK : INTEGRATED) || source.split(from).length !== 2)
    throw new Error('Unexpected duplicate-dismissal focus checkpoint.');
  const result = source.replace(from, to);
  if (hash(result) !== (reverse ? INTEGRATED : FOCUS_CHECK)) throw new Error('Incorrect duplicate-dismissal focus replay.');
  return result;
}
// The single deployment layer sits above the reviewed Home sync image.
// Historical editor checks replay it after verifying their original byte pins.
export function reverseCurrentAuthLayer(source) { return transform(source, true, current); }
export function applyCurrentAuthLayer(source) { return transform(source, false, current); }

export function reverseClinicalAuditAuth(source) {
  const image = hash(source);
  if (image !== SYNC_HOME && image === current.integratedSHA256) source = transform(source, true, current);
  else if (![SYNC_HOME, ZEMEL, FOCUS_CHECK, INTEGRATED].includes(image)) throw new Error(REFRESH);
  if (hash(source) === SYNC_HOME) source = transform(source, true, syncHome);
  const focused = hash(source) === ZEMEL ? transform(source, true, zemel) : source;
  return transform(hash(focused) === INTEGRATED ? focused : transformFocusCheck(focused, true), true);
}
export function applyClinicalAuditAuth(source, original) {
  const integrated = transform(source, false);
  if (original === integrated) return integrated;
  const focused = transformFocusCheck(integrated, false);
  if (original === focused) return focused;
  const withZemel = transform(focused, false, zemel);
  if (original === withZemel) return withZemel;
  const merged = transform(withZemel, false, syncHome);
  if (original === merged) return merged;
  const latest = transform(merged, false, current);
  if (original !== undefined && original !== latest) throw new Error('Requested AuthUI is outside the reviewed clinical audit checkpoints.');
  return latest;
}
export function replayClinicalAuditIfBase(source) { return hash(source) === BASE ? applyClinicalAuditAuth(source) : source; }

// --- generated current layer -------------------------------------------------

function lineStarts(buffer) {
  const starts = [0];
  for (let index = 0; index < buffer.length; index += 1) if (buffer[index] === 10) starts.push(index + 1);
  return starts;
}
const continuation = byte => (byte & 0xC0) === 0x80;

// Byte-exact description of base → next as ordered, non-overlapping replacements.
// git supplies the changed line ranges; each range is then narrowed to the bytes
// that differ, without splitting a UTF-8 sequence.
export function describeAuthChange(base, next) {
  const directory = mkdtempSync(join(tmpdir(), 'vilda-auth-delta-'));
  let listing;
  try {
    const before = join(directory, 'before'), after = join(directory, 'after');
    writeFileSync(before, base); writeFileSync(after, next);
    try {
      listing = execFileSync('git', ['diff', '--no-index', '--no-color', '--text', '--unified=0', '--', before, after],
        { encoding: 'utf8', maxBuffer: 1 << 28 });
    } catch (error) {
      if (error.status !== 1) throw error;
      listing = error.stdout;
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const baseStarts = lineStarts(base), nextStarts = lineStarts(next);
  const at = (starts, buffer, line) => (line < starts.length ? starts[line] : buffer.length);
  const changes = [];
  for (const match of listing.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const oldLine = Number(match[1]), oldCount = match[2] === undefined ? 1 : Number(match[2]);
    const newLine = Number(match[3]), newCount = match[4] === undefined ? 1 : Number(match[4]);
    // With no lines on one side git names the line after which the other side belongs.
    const oldStart = at(baseStarts, base, oldCount ? oldLine - 1 : oldLine);
    const newStart = at(nextStarts, next, newCount ? newLine - 1 : newLine);
    const removed = base.subarray(oldStart, at(baseStarts, base, (oldCount ? oldLine - 1 : oldLine) + oldCount));
    const added = next.subarray(newStart, at(nextStarts, next, (newCount ? newLine - 1 : newLine) + newCount));
    const limit = Math.min(removed.length, added.length);
    let prefix = 0;
    while (prefix < limit && removed[prefix] === added[prefix]) prefix += 1;
    while (prefix > 0 && (continuation(removed[prefix] ?? 0) || continuation(added[prefix] ?? 0))) prefix -= 1;
    let suffix = 0;
    while (suffix < limit - prefix && removed[removed.length - 1 - suffix] === added[added.length - 1 - suffix]) suffix += 1;
    while (suffix > 0 && continuation(removed[removed.length - suffix])) suffix -= 1;
    const change = { offset: oldStart + prefix,
      before: removed.subarray(prefix, removed.length - suffix).toString('utf8'),
      after: added.subarray(prefix, added.length - suffix).toString('utf8') };
    if (change.before !== change.after) changes.push(change);
  }
  return changes;
}

function recordedSyncHomeImage() {
  const show = (ref, path) => execFileSync('git', ['show', ref + ':' + path], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  // Any consistent pair of the file and its layer reverses to the same checkpoint.
  const pairs = [() => ({ file: readFileSync(AUTH), layer: current })];
  for (const ref of ['HEAD', 'MERGE_HEAD', 'ORIG_HEAD', 'origin/audyt']) {
    pairs.push(() => ({ file: show(ref, 'vilda_auth_ui.js'), layer: JSON.parse(show(ref, CURRENT_FIXTURE).toString('utf8')) }));
    pairs.push(() => ({ file: show(ref, 'vilda_auth_ui.js'), layer: null }));
  }
  for (const read of pairs) {
    let pair;
    try { pair = read(); } catch { continue; }
    const image = hash(pair.file);
    if (image === SYNC_HOME) return pair.file;
    if (pair.layer && pair.layer.baseSHA256 === SYNC_HOME && pair.layer.integratedSHA256 === image) {
      return Buffer.from(transform(pair.file.toString('utf8'), true, pair.layer), 'utf8');
    }
  }
  throw new Error('No recorded vilda_auth_ui.js image in the working tree, HEAD, MERGE_HEAD, ORIG_HEAD or origin/audyt.');
}

export function buildCurrentAuthDelta(base, next) {
  const layer = { baseSHA256: hash(base), integratedSHA256: hash(next), changes: describeAuthChange(base, next) };
  if (transform(base.toString('utf8'), false, layer) !== next.toString('utf8')
    || transform(next.toString('utf8'), true, layer) !== base.toString('utf8')) {
    throw new Error('Generated AuthUI layer does not reproduce the file.');
  }
  return layer;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--write')) throw new Error('usage: node tools/clinical-audit-auth-delta.mjs [--write]');
  if (args.length) {
    const layer = buildCurrentAuthDelta(recordedSyncHomeImage(), readFileSync(AUTH));
    writeFileSync(join(ROOT, CURRENT_FIXTURE), JSON.stringify(layer, null, 2) + '\n');
    process.stdout.write('AuthUI current layer: ' + layer.changes.length + ' changes written to ' + CURRENT_FIXTURE + '.\n');
  } else {
    const source = readFileSync(AUTH, 'utf8');
    if (applyClinicalAuditAuth(reverseClinicalAuditAuth(source)) !== source) throw new Error(REFRESH);
    process.stdout.write('AuthUI layers verified; current layer has ' + current.changes.length + ' changes.\n');
  }
}
