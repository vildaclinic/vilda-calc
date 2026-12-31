import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-SLAD-USUNIECIA. The outermost public vault layer, applied after P-BRAMA-DWA-OKNA.
// Deleting a measurement leaves a trace in the record. The save gate asks about a measurement
// deleted elsewhere only on such a trace. Reviewed in the readable fragment.
const base = '0e6d543c4cb173d3f4f26c74eaf91aa751839da3f6cdc3372656ffcea54e14b9';
const integrated = '37eb637f519c9dd1aa36cbefa92dae9d72b0503ad3fc0c61515d9111c958fce2';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./slad-usuniecia-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-SLAD-USUNIECIA';
const next = '// P-PARA-POMIARU (K13). When the doctor accepts measurements corrected elsewhere,';
const edits = [
  [next, fragment + next],
  // A row deleted elsewhere is no pair for another measurement of that month.
  ['if(q?.added)dodany(', 'if(q?.added||q&&MeasurementErased(w,q.item.wZapisie,a,n,e))dodany('],
  // The gate: a deletion is asked about, and applied only after an explicit answer.
  ['o.wiersze.forEach(function(l){l&&l.gdzie&&(c[', 'o.wiersze.forEach(function(l){l&&l.gdzie&&!l.usuniety&&(c['],
  ['if(!i.length&&!y.length)return completed.length?',
    'if(!Bdo)for(const item of MeasurementDeletedRows(a,n,e,i.concat(y).map(({wZapisie})=>wZapisie),o&&o.patientId===t&&Array.isArray(o.wiersze)?o.wiersze:[]))(item.znany?y:i).push(item);if(!i.length&&!y.length)return completed.length?'],
  ['if(!answered){i.splice(', 'MeasurementKept.set(e,answered&&d==="scal"?[]:i.filter(({rodzaj})=>rodzaj==="usuniety").map(({pomiar})=>pomiar));if(!answered){i.splice('],
  ['const p=d==="nadpisz"?y:y.concat(i);', 'const p=d==="nadpisz"?y:y.concat(i.filter(({rodzaj})=>rodzaj!=="usuniety"||answered));'],
  ['d=JSON.parse(JSON.stringify(c.pomiar));if(c.rodzaj==="zmieniony"){',
    'd=JSON.parse(JSON.stringify(c.pomiar));if(c.rodzaj==="usuniety"){const p=y.indexOf(c.wZapisie);p>=0&&y.splice(p,1)}else if(c.rodzaj==="zmieniony"){'],
  ['return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia&&{kopia:c.kopia})}}).concat(completed)}}',
    'return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.rodzaj==="usuniety"&&{usuniety:true}),...(c.kopia&&{kopia:c.kopia})}}).concat(completed)}}'],
  // Its certain copy in the estimated intake history goes with it, and so does a bone age repeated after it.
  ["item.rodzaj !== 'zmieniony' || next.ghId", "!['zmieniony', 'usuniety'].includes(item.rodzaj) || next.ghId"],
  ['    if (moved && !(next.height > 0 && next.weight > 0)) {\n',
    "    if (item.rodzaj === 'usuniety') {\n      // A copy the record still has stays.\n      if ((others[0]?.intake?.history || []).some(row => row && !row.ghId && tn(row) === tn(copy) && Bb4(row, copy))) continue;\n      after = null;\n    }\n    else if (moved && !(next.height > 0 && next.weight > 0)) {\n"],
  ['  for (const {gdzie, rodzaj, pomiar, wZapisie} of items) {\n    const row = ', "  for (const {gdzie, rodzaj, pomiar, wZapisie} of items) {\n    const row = rodzaj === 'usuniety' ? wZapisie : "],
  ['    const old = rows.find(row => row && row.ghSync !== true && Bb7(row) === Bb7(item.wZapisie));', "    const old = item.rodzaj === 'usuniety' ? item.wZapisie : rows.find(row => row && row.ghSync !== true && Bb7(row) === Bb7(item.wZapisie));"],
  ['    changes.push({before, after: {month: tn(pomiar),', "    changes.push({before, after: rodzaj === 'usuniety' ? null : {month: tn(pomiar),"],
  ['changes.filter(({before, after}) => after.years !== null', 'changes.filter(({before, after}) => after && after.years !== null'],
  // After an accepted deletion the shorter table is the doctor's choice: the record's rows and section are not put back.
  ['_=no(t.advanced,E?E.advanced:null,{force:Ba2,noUnion:!!(Bc1&&Bc1.decyzja==="nadpisz"),merge',
    'taken=!!Bc1?.wiersze?.some(row=>row?.usuniety),_=no(t.advanced,E?E.advanced:null,{force:Ba2,noUnion:taken||!!(Bc1&&Bc1.decyzja==="nadpisz"),taken,merge'],
  ['if(!fr(t))return{advanced:JSON.parse(JSON.stringify(e)),acted:!0,reason:"total-wipe"}', 'if(!fr(t)&&!Ba1?.taken)return{advanced:JSON.parse(JSON.stringify(e)),acted:!0,reason:"total-wipe"}'],
  // Where the trace is written: a save of the form, a correction of a saved visit, a deletion in the chart.
  ['t=GrowthNew(await Bvisit_save(t,s,Bc0,new Date().toISOString()),growthMode,',
    'MeasurementKeepTraces(t,Bc0?.payload,n.dolaczPoScaleniu?null:n.baselinePayload,null,n.przyjeteZBazy?.wiersze);t=GrowthNew(await Bvisit_save(t,s,Bc0,new Date().toISOString()),growthMode,'],
  ['      VisitAssertExpected(scope, expected);\n      return Bzw_aktualizujWersje(t, e, n, { preserveSavedAt: true, encounterCommitScope: scope }',
    '      VisitAssertExpected(scope, expected);\n      // The version chosen in a conflict may simply not know a measurement of the other one.\n      MeasurementKeepTraces(n, head.payload, expected.resolveVisitConflict === true ? null : head.payload);\n      return Bzw_aktualizujWersje(t, e, n, { preserveSavedAt: true, encounterCommitScope: scope }'],
  ['  let bone, assumed;\n  for (const {list, row} of group.copies)',
    '  let bone, assumed;\n  const removed = {...(group.copies[0]?.row || MeasurementVisitRow(payload)[0])};\n  for (const {list, row} of group.copies)'],
  ['  follow(bone, true, assumed);\n  return {deleted: true,',
    '  follow(bone, true, assumed);\n  MeasurementKeepTraces(payload, null, null, removed);\n  return {deleted: true,'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected deletion trace vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected deletion trace vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected deletion trace vault output ' + hash(source));
  return source;
}

export function restoreDeletionTraceVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyDeletionTraceVaultDelta(source) {
  return transform(source, false);
}
