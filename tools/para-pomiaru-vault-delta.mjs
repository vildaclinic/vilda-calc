import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-PARA-POMIARU (K13). The outermost public vault layer, applied after
// P-WIEK-KOSTNY-ZAPIS: when the doctor accepts a corrected measurement in the save
// gate P14, its certain copy in the estimated intake history follows, and the result
// names the changed copy for the form. Reviewed in the readable fragment.
const base = 'c52cbcc99cc1a56c12d3efdee3a5ec445cad352d5b3dc96aae8751705f74c6ff';
const integrated = '8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./para-pomiaru-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-PARA-POMIARU';
const row = 'function Bb3(t){const e={};return qe(t).forEach(';
const edits = [
  [row, fragment + row],
  ['p.forEach(function(c){const l=c.gdzie;', 'BpaKopie(e,p,[a,n]);p.forEach(function(c){const l=c.gdzie;'],
  ['return{gdzie:c.gdzie,pomiar:c.pomiar}', 'return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia&&{kopia:c.kopia})}'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected measurement pair vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected measurement pair vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected measurement pair vault output ' + hash(source));
  return source;
}

export function restoreMeasurementPairVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementPairVaultDelta(source) {
  return transform(source, false);
}
