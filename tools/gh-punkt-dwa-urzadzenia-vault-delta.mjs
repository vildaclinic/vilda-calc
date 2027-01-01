import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-GH-PUNKT-DWA-URZADZENIA. The outermost public vault layer, applied after P-SLAD-USUNIECIA.
// The save gate also asks about treatment points changed or added elsewhere (obesity and bisphosphonates: P-PUNKTY-LECZENIA-DWA-URZADZENIA).
// Reviewed in the readable fragment.
const base = 'd7bc0919ed2953f5f981dc392e34f4ecb77d2de5796083b829e118ccc2dbd939';
const integrated = '1902e59e5f22579361daba231c2520b2df4c37d3515db2f1600bc6a676fc5dff';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./gh-punkt-dwa-urzadzenia-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-GH-PUNKT-DWA-URZADZENIA';
const next = '// P-SLAD-USUNIECIA.';
const edits = [
  [next, fragment + next],
  ['(item.znany?y:i).push(item);if(!i.length&&!y.length)return completed.length?',
    '(item.znany?y:i).push(item);if(!Bdo)for(const item of TreatmentPointChanges(a,e,n,o&&o.patientId===t?o.wiersze:null))(item.znany?y:i).push(item);if(!i.length&&!y.length)return completed.length?'],
  // Points come last: their links and copies depend on the accepted measurements.
  ['BpaKopie(e,p,[a,n]);MeasurementStudyAccept(e,p,a,n);p.forEach(function(c){const l=c.gdzie;(!e[l]',
    'TreatmentPointVisitRow(e,p,a,n);BpaKopie(e,p,[a,n]);MeasurementStudyAccept(e,p,a,n);p.sort((x,y)=>TreatmentPointListed(x)-TreatmentPointListed(y)).forEach(function(c){const l=c.gdzie;if(TreatmentPointListed(c))return TreatmentPointAccept(e,c,a);(!e[l]'],
  // Without an answer the doctor's own change of the same point stays.
  ['i.splice(0,i.length,...MeasurementUnanswered(i));', 'i.splice(0,i.length,...MeasurementUnanswered(i).filter(({wObu,usunietyPomiar})=>!wObu&&!usunietyPomiar));'],
  ['...(c.kopia&&{kopia:c.kopia})}}).concat(completed)}}',
    '...(c.kopia&&{kopia:c.kopia}),...(TreatmentPointListed(c)&&c.wZapisie&&{zamiast:c.wZapisie})}}).concat(completed)}}'],
  ['n.przyjeteZBazy?.wiersze);t=GrowthNew(', 'n.przyjeteZBazy?.wiersze);TreatmentPointLateRow(t);t=GrowthNew('],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected treatment point vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected treatment point vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected treatment point vault output ' + hash(source));
  return source;
}

export function restoreTreatmentPointVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyTreatmentPointVaultDelta(source) {
  return transform(source, false);
}
