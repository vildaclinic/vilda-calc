import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-USUNIETY. The outermost public vault layer, applied after P-BRAMA-DWA-OKNA: the
// question before a save (P14) also covers a measurement deleted elsewhere. Only in PRO
// (`pro` in Bb6, from P-BRAMA-DWA-OKNA).
const base = 'cd5afc6c3c7ecfb890860e49d5d4eabbe7c10d8e1b1bb22a19d09f6932763b47';
const integrated = '6ec5692906d1924968a4e6325c1b5b80c7f0f342336c3cd9dc1b60274a429195';
const marker = 'P-BRAMA-USUNIETY';
const fragment = readFileSync(new URL('./measurement-removed-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['// A save without its form on screen', fragment + '// A save without its form on screen'],
  // An accepted removal is not a row the doctor took from the record.
  ['l&&l.gdzie&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)', 'l&&l.gdzie&&l.rodzaj!=="usuniety"&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)'],
  ['wZapisie:F})})});if(!i.length&&!y.length)return completed.length?',
    'wZapisie:F})});if(pro)i.push(...MeasurementRemovedElsewhere(r,n,e,Bzr,i.concat(y)))});if(pro)await MeasurementRemovedCertain(t,r,n,e,Bzr,i);if(!i.length&&!y.length)return completed.length?'],
  // Without an answer from the doctor the deleted measurement stays too.
  ['...MeasurementUnanswered(i))', '...MeasurementUnanswered(i).filter(c=>c.rodzaj!=="usuniety"))'],
  ['BpaKopie(e,p,[a,n]);MeasurementStudyAccept(e,p,a,n);p.forEach(function(c){const l=c.gdzie;',
    'const removed=p.filter(c=>c.rodzaj==="usuniety"),kept=p.filter(c=>!removed.includes(c));BpaKopie(e,kept,[a,n]);MeasurementStudyAccept(e,p,a,n);MeasurementRemoveAccepted(e,removed,a);kept.forEach(function(c){const l=c.gdzie;'],
  // Its bone age (P-WIEK-KOSTNY-ODCZYT) goes with it, as after „Usuń pomiar”.
  ["    const row = gdzie === 'advanced' && rodzaj === 'zmieniony' &&\n", "    const row = gdzie === 'advanced' && rodzaj !== 'dodany' &&\n"],
  ['changes.push({before, after: {month: tn(pomiar), day: pomiar.dateISO || null, uid: pomiar.uid || null,\n',
    "changes.push({before, after: rodzaj === 'usuniety' ? null : {month: tn(pomiar), day: pomiar.dateISO || null, uid: pomiar.uid || null,\n"],
  ['const named = changes.filter(({before, after}) => after.years !== null &&', 'const named = changes.filter(({before, after}) => after && after.years !== null &&'],
  ['return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia', 'return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.rodzaj==="usuniety"&&{rodzaj:c.rodzaj}),...(c.kopia'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected removed measurement vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected removed measurement vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected removed measurement vault output ' + hash(source));
  return source;
}

export function restoreMeasurementRemovedVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementRemovedVaultDelta(source) {
  return transform(source, false);
}
