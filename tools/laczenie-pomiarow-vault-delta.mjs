import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-LACZENIE-POMIAROW (owner's decision of 2026-12-24). The outermost public vault layer,
// applied after P-BRAMA-WIEK-DZIEN: in PRO, merging two cards of one patient (Bsc2) and the
// protection of earlier rows at a save (BAK_legacyNo) no longer double older measurements
// without an identifier of their own. Free keeps its keys. The rule is in the readable fragment.
const base = '1d59720cccaa23b32260100bd3d5f601a4411b339f3dc7a3876ea5128486a1c6';
const integrated = '39d35f7466041c276bab1bcca8fa61b0c9068406e304a6dd5f9b22638a829ece';
const marker = 'P-LACZENIE-POMIAROW';
const fragment = readFileSync(new URL('./laczenie-pomiarow-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['function GrowthMergeKey(row) {\n' +
   '  // Unlinked observations are not interchangeable, even on the same day.\n' +
   "  return row?.uid ? 'uid:' + row.uid : Symbol();\n" +
   '}\n', fragment],
  ['const a={};n.data.measurements.forEach(function(l){l&&(a[MeasurementUseBasic()?String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight):GrowthMergeKey(l)]=!0)});let s=0;' +
   'o.forEach(function(l){const y=MeasurementUseBasic()?String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight):GrowthMergeKey(l);a[y]||(a[y]=!0,n.data.measurements.push(JSON.parse(JSON.stringify(l))),s+=1)});',
   'const a={};n.data.measurements.forEach(function(l){l&&(a[String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight)]=!0)});let s=0;' +
   '(MeasurementUseBasic()?o.filter(function(l){const y=String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight);return!a[y]&&(a[y]=!0)}):' +
   'GrowthMissingRows(n.data.measurements,o.filter(function(l,k){return!l.uid||o.findIndex(function(y){return y.uid===l.uid})===k})))' +
   '.forEach(function(l){n.data.measurements.push(JSON.parse(JSON.stringify(l))),s+=1});'],
  ['c&&c.ghSync!==!0&&(a[MeasurementUseBasic()?String(c.ageMonths)+"|"+String(c.height):GrowthMergeKey(c)]=!0)',
   'c&&c.ghSync!==!0&&(a[String(c.ageMonths)+"|"+String(c.height)]=!0)'],
  ['const i=qe(e).filter(function(c){return!a[MeasurementUseBasic()?String(c.ageMonths)+"|"+String(c.height):GrowthMergeKey(c)]});',
   'const i=MeasurementUseBasic()?qe(e).filter(function(c){return!a[String(c.ageMonths)+"|"+String(c.height)]}):GrowthMissingRows(qe(n),qe(e));'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected measurement merge vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected measurement merge vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected measurement merge vault output ' + hash(source));
  return source;
}

export function restoreMeasurementMergeVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementMergeVaultDelta(source) {
  return transform(source, false);
}
