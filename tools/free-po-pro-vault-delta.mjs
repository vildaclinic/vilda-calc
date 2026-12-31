import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-FREE-PO-PRO. The outermost public vault layer: a Free account saves a patient whose chart was saved on PRO, and the
// chart keeps its PRO measurements and log. recovery-wait-vault-delta.mjs removes it first and applies it last.
const base = '164732705f00c70d7e6b5c190a0cba3ca894f2b077219fe25a4ac8c8780fff7f';
const integrated = '6a1eaf4712c81713b064a446933e0f9849c66cb0943aa214d5b37862cdae01e4';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./free-po-pro-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'function GrowthKeepPro(';
const next = '// One AEAD record and one existing compare-and-swap. Store the recovery log\n';
const edits = [
  ['if(growthMode==="free"&&GrowthProofs.has(Bc0?.payload))throw VisitChanged();if(n.rapidVisit)',
    'if(!n._import&&!n._restore)GrowthKeepPro(t,GrowthOpened(t,n.baselinePayload,Bc0?.payload,firstVisit));if(n.rapidVisit)'],
  ['  let active = v.VildaGrowthHistory.clinical(payload);\n',
    `  // P-FREE-PO-PRO: a visit corrected on Free also has the Free measurements. Free keeps its own table.
  const read = MeasurementMode() === 'free' ? item => item : v.VildaGrowthHistory.clinical;
  let active = read(payload);
`],
  ['({...item,payload:v.VildaGrowthHistory.clinical(item.payload)});\n    active = ', '({...item,payload:read(item.payload)});\n    active = '],
  [next, fragment + next],
  ["    if (previous || MeasurementMode() === 'pending') throw VisitChanged();\n",
    `    if (previous && MeasurementMode() !== 'free' || MeasurementMode() === 'pending') throw VisitChanged();
    // P-FREE-PO-PRO: the log and the professional table stay with the corrected visit.
    if (previous) next._visitCorrection.growth = previous;
    GrowthKeepPro(next, old);
`],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected Free after PRO vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected Free after PRO vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected Free after PRO vault output ' + hash(source));
  return source;
}

export function restoreFreeAfterProVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyFreeAfterProVaultDelta(source) {
  return transform(source, false);
}
