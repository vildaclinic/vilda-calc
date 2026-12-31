import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-DWA-OKNA. A public vault layer applied after P-GH-KOREKTA-WIZYTY: the question
// before a save (P14) also covers a measurement corrected both in the form and
// elsewhere. Accepting takes from the record only the values changed there. Only in PRO:
// Bb6 computes `pro` once and uses it in three places. Free runs the earlier code, unchanged.
const base = '6fad99c20b45844bd5e363eaaaedccce534df1f6869a0be9f574f91ce7ab47d8';
const integrated = '9837a38493b0eef4b543fd29b541a3a9f9966e37cd0d9c42e3107c15bcb66aa2';
const marker = 'P-BRAMA-DWA-OKNA';
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const fragment = read('./measurement-two-windows-vault.fragment.txt');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['// A save without its form on screen', fragment + '// A save without its form on screen'],
  ['const i=[],y=[],completed=[];if(Bdo){', 'const i=[],y=[],completed=[],pro=!MeasurementUseBasic();if(Bdo){'],
  ['const dodany=()=>{i.push({gdzie:l,rodzaj:"dodany",pomiar:w,', 'const dodany=(pomiar=w)=>{i.push({gdzie:l,rodzaj:"dodany",pomiar,'],
  // Both stay as two measurements: an identifier given at reading cannot name them both.
  ['opened=qe(n&&n[l]),former=!z&&!F&&MeasurementFormerKey(',
    'opened=qe(n&&n[l]);\nif(pro){const submitted=qe(e[l]),q=MeasurementQuestion(w,z,F,{payload:a,alone:BbaJeden(S,[a[l],e[l],n&&n[l]]),rows,opened,submitted,since,certainty:pewnosc});' +
    'if(q?.added)dodany(submitted.some(c=>c.uid&&c.uid===w.uid)?MeasurementOwnUid(w):w);else if(q)(q.quiet?y:i).push(q.item);return}\n' +
    'const former=!z&&!F&&MeasurementFormerKey('],
  ['let d="scal";if(i.length&&Bb9&&!Bdo)', 'let d="scal",answered=!1;if(i.length&&Bb9&&!Bdo)'],
  ['l==="nadpisz"||l==="anuluj"||l==="scal"?d=l:d="scal"}catch{d="scal"}\n',
    'l==="nadpisz"||l==="anuluj"||l==="scal"?(d=l,answered=!0):d="scal"}catch{d="scal"}\n' +
    'if(!answered){i.splice(0,i.length,...MeasurementUnanswered(i));if(!i.length&&!y.length)return null}\n'],
  // Two rows can share the key: the question named one of them.
  ['if(c.rodzaj==="zmieniony"){let p=-1;for(let w=0;w<y.length;w+=1)', 'if(c.rodzaj==="zmieniony"){let p=y.indexOf(c[MeasurementReplaced]);for(let w=0;p<0&&w<y.length;w+=1)'],
  // The bone age (P-WIEK-KOSTNY-ODCZYT) then follows the same one of them.
  ['      qe(payload.advanced).find(old => old && old.ghSync !== true && Bb7(old) === Bb7(wZapisie)); // the row replaced below\n',
    '      qe(payload.advanced).filter(old => old && old.ghSync !== true && Bb7(old) === Bb7(wZapisie))\n' +
    '        .sort((a, b) => (b === wZapisie) - (a === wZapisie))[0]; // the row replaced below\n'],
  // P-POMIAR-NOWY-W-MIESIACU: the chart marks the identifier it gives to an older measurement.
  ["const uid = group.uid || (group.copies.length ? 'm-' + ne() : null);",
    "const uid = group.uid || (group.copies.length ? (MeasurementMode() === 'pro' ? MeasurementEarlierUid : 'm-') + ne() : null);"],
  ["user.measurementUid = uid || 'm-' + ne();",
    "user.measurementUid = uid || MeasurementEarlierUid + ne();"],
  ["if (!latest.uid) latest.uid = 'm-' + ne();",
    "if (!latest.uid) latest.uid = MeasurementEarlierUid + ne();"],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected two windows vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected two windows vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected two windows vault output ' + hash(source));
  return source;
}

export function restoreMeasurementTwoWindowsVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementTwoWindowsVaultDelta(source) {
  return transform(source, false);
}
