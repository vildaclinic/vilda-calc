import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-PRO-HISTORY: accepting a corrected measurement also replaces its confirmed
// copy in the intake history of the visit that is being saved.
const base = 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05';
const integrated = '54ca55281cc8da17a19af9bc5aecf631e6cd77fc0e9b9549cbd6d62e54a4c24d';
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
