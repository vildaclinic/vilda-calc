import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty”. The outermost public vault layer, applied after
// P-GH-PUNKT-DWA-URZADZENIA: after the clinician's confirmation, measurements missing from the newest adult visit return to it
// from an earlier visit of the same chart. Nothing runs on reading or synchronization. Reviewed in the readable fragment.
const base = 'e3c2cbf89435d7b5886e4feb44b319a502aca5d604e626af80c4b5a9eef3f366';
const integrated = 'fb574bae3c834902c7158a4abeee03ae64f3f9a4440b1c352fdd59467109043c';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./growth-recovery-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'function GrowthRecover(';
const next = "/* P-LACZENIE-POMIAROW (owner's decisions of 2026-12-24 and 2026-12-28). PRO: which rows of `source` the list";
const edits = [
  [`  } else if (decision) throw VisitChanged();
  next._visitCorrection.growth = growth;
`, `  } else if (decision) throw VisitChanged();
  const recovered = GrowthRecoveries.get(expected);
  if (recovered) growth = {version:1,originals:[...growth.originals,...recovered]};
  next._visitCorrection.growth = growth;
`],
  [next, fragment + next],
  ['resolveGrowthHistory:GrowthResolve,', 'resolveGrowthHistory:GrowthResolve,getMissingGrowthHistory:GrowthGetMissing,recoverGrowthHistory:GrowthRecover,'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected growth recovery vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected growth recovery vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected growth recovery vault output ' + hash(source));
  return source;
}

export function restoreGrowthRecoveryVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyGrowthRecoveryVaultDelta(source) {
  return transform(source, false);
}
