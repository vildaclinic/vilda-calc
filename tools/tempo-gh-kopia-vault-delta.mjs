import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-TEMPO-GH-KOPIA. The outermost public vault layer, applied after the
// session-restore layer. It replaces the tempoMeasurements span that
// tempo-vault-delta.mjs inserted and two lines of the Historia timeline, and
// restores the previous image byte for byte. The tempoMeasurements
// implementation is reviewed in the readable fragment.
const base = 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05';
const integrated = 'abd7930059a30adfe6c6b2a113574ef4671d10bdadc31481c30d2bf3b69fb7b6';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const previous = read('./tempo-vault-history.fragment.txt');
const current = read('./tempo-gh-kopia-vault.fragment.txt');
const marker = 'P-TEMPO-GH-KOPIA';
// Historia: a chart point of a treatment record that a manual row represents is
// not shown again as a separate read-only reading.
const edits = [
  [previous, current],
  ['  const therapy = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload).filter(p => p.ghId);\n',
    '  const copied = new Set();\n' +
    '  const therapy = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload, copied).filter(p => p.ghId);\n'],
  ['    if (!matches.length) { if (!linked.length) rows.push(point); continue; }\n',
    '    // P-TEMPO-GH-KOPIA: the manual row already shows a treatment point it represents.\n' +
    '    if (!matches.length) { if (!linked.length && !copied.has(point.rowKey)) rows.push(point); continue; }\n'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected GH copy tempo vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected GH copy tempo vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected GH copy tempo vault output ' + hash(source));
  return source;
}

export function restoreTempoGhCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyTempoGhCopyVaultDelta(source) {
  return transform(source, false);
}
