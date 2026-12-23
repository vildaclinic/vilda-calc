import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-PRO-HISTORY: accepting a corrected measurement also replaces its confirmed
// copy in the intake history of the visit that is being saved.
const base = '61c5fb1c90ec50153606810370bc5e7de66308b4f9fbb0fd224003f990ebb7c0';
const integrated = '38d08bbc9a081c923f4e3fc52792a1dc3bfabbb9675e72cccfc708ea6ffa8620';
const marker = 'function MeasurementAcceptCopy(';
const fragment = readFileSync(new URL('./accepted-measurement-copy-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['async function Bb6(t,e,n,r,o,Bdo){', fragment + 'async function Bb6(t,e,n,r,o,Bdo){'],
  ['p>=0?y[p]=d:y.push(d)}else y.push(d)}), GrowthTables()',
   'p>=0?(MeasurementAcceptCopy(e,y,y[p],d),y[p]=d):y.push(d)}else y.push(d)}), GrowthTables()'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected accepted measurement copy vault source');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected accepted measurement copy vault hook');
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected accepted measurement copy vault result');
  return source;
}

export function restoreAcceptedCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyAcceptedCopyVaultDelta(source) {
  return transform(source, false);
}
