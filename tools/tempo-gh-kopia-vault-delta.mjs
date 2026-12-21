import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-TEMPO-GH-KOPIA. The outermost public vault layer, applied after the
// session-restore layer. It replaces only the tempoMeasurements span that
// tempo-vault-delta.mjs inserted and restores the previous image byte for byte.
// The current implementation is reviewed in the readable fragment.
const base = 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05';
const integrated = '8852a49e3c6e09a4eb194ad9b24abcc35ba3b05c9e1e8dd622b4cc6a7d91a1b8';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const previous = read('./tempo-vault-history.fragment.txt');
const current = read('./tempo-gh-kopia-vault.fragment.txt');
const marker = 'P-TEMPO-GH-KOPIA';

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected GH copy tempo vault input ' + hash(source));
  const from = reverse ? current : previous, to = reverse ? previous : current;
  if (source.split(from).length !== 2) throw new Error('Unexpected GH copy tempo vault hook');
  source = source.replace(from, () => to);
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected GH copy tempo vault output ' + hash(source));
  return source;
}

export function restoreTempoGhCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyTempoGhCopyVaultDelta(source) {
  return transform(source, false);
}
