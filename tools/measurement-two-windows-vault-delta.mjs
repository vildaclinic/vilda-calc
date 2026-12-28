import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-DWA-OKNA. A public vault layer applied after P-WIEK-KOSTNY-ODCZYT: the question
// before a save (P14) also covers a measurement corrected both in the form and
// elsewhere. Accepting takes from the record only the values changed there.
const base = '01ec0471cd2c16c1592ceaaf61071ed6546e5c5caadd85a2566fb77b27531aba';
const integrated = '9b72c0831378fbb0b284a1aef2836deffb3b617ba0e978dddc7d169cb3bf038f';
const marker = 'P-BRAMA-DWA-OKNA';
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const fragment = read('./measurement-two-windows-vault.fragment.txt');
// The rule for a changed key in P-BRAMA-WIEK-DZIEN: from its description to the next one.
const previous = /\/\/ A correction can also change the key of a row[^]*?(?=\/\/ A row found by MeasurementFormerKey)/
  .exec(read('./measurement-age-day-vault.fragment.txt'))[0];
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  [previous, fragment],
  ['// A row found by MeasurementFormerKey is not', '// A row found by MeasurementFormer is not'],
  // The same rule for a value, also when the form changed it too (`twice`).
  ['function MeasurementForeignChange(head, base, form, since, single, same) {', 'function MeasurementForeignChange(head, base, form, since, single, same, twice) {'],
  ['  const otherAge = since && age !== null && age !== tn(form) && tn(form) === tn(base);\n' +
    '  const otherDay = since && day(head) !== day(form) && day(form) === day(base);\n' +
    '  if (!sizes && !otherAge && !otherDay) return null;\n',
    '  // `twice`: a value saved after the form was opened counts also when it was changed here too.\n' +
    '  const lost = MeasurementDifferences(head, base).filter(key => MeasurementDifferences(head, form).includes(key));\n' +
    "  const otherSize = twice ? lost.includes('height') || lost.includes('weight') : sizes;\n" +
    "  const otherAge = since && age !== null && lost.includes('age') && (twice || tn(form) === tn(base));\n" +
    "  const otherDay = since && lost.includes('day') && (twice || day(form) === day(base));\n" +
    '  if (!otherSize && !otherAge && !otherDay) return null;\n'],
  ['  const aged = taken(age, tn(base)), dated = taken(day(head), day(base));\n',
    '  // The day gives the age: when both versions corrected the day, the one taken brings its age.\n' +
    '  const aged = otherDay && day(form) !== day(base) ? head : taken(age, tn(base)), dated = taken(day(head), day(base));\n'],
  ['  const number = value => Number.isFinite(value) ? value : null;\n' +
    '  const size = key => (number(head[key]) !== number(base[key]) ? head : form)[key];\n',
    '  const size = key => (MeasurementSize(head[key]) !== MeasurementSize(base[key]) ? head : form)[key];\n'],
  ['  return {row, ask:!(otherDay && !day(form) && age === tn(form) && Bb4(head, base))};\n',
    '  return {row, ask:otherSize || otherAge || age === null || !!day(form) || !!day(base)};\n'],
  ['  const size = key => row => Number.isFinite(row[key]) ? row[key] : null;\n',
    '  const size = key => row => MeasurementSize(row[key]);\n'],
  ['opened=qe(n&&n[l]),former=!z&&!F&&MeasurementFormerKey(w,rows,opened,qe(e[l]));if(!z&&!F&&!former)return dodany();if(former){z=d[former];F=p[former]}if(!F)return;\nconst jeden=BbaJeden(S,[a[l],e[l],n&&n[l]]),corrected=',
    'opened=qe(n&&n[l]),submitted=qe(e[l]),alone=BbaJeden(S,[a[l],e[l],n&&n[l]]),versions=MeasurementVersions(w,z,F,alone,rows,opened,submitted,since);if(!versions)return;if(versions.added)return dodany();({z,F}=versions);\nconst jeden=alone||!!versions.single,same=!!z&&MeasurementCertain(z,w,F,opened,rows,submitted),corrected='],
  ['jeden,MeasurementSame(z,w,F,opened,rows,qe(e[l]))):null;', 'jeden,same,since):null;'],
  // Both stay as two measurements. In PRO an identifier given at reading cannot name them both.
  ['rodzaj:"dodany",pomiar:w,...(l==="advanced"', 'rodzaj:"dodany",pomiar:!MeasurementUseBasic()&&submitted.some(c=>c.uid&&c.uid===w.uid)?MeasurementOwnUid(w):w,...(l==="advanced"'],
  ['if(former&&MeasurementLost(', 'if(versions.former&&MeasurementLost('],
  ['rodzaj:"zmieniony",pomiar,wZapisie:F})})});',
    'rodzaj:"zmieniony",pomiar,wZapisie:F,...(jeden&&same&&MeasurementOwnChange(F,z)&&{wBazie:MeasurementStated(w,a,l),[MeasurementOpened]:z})})})});'],
  ['let d="scal";if(i.length&&Bb9&&!Bdo)', 'let d="scal",answered=!1;if(i.length&&Bb9&&!Bdo)'],
  ['l==="nadpisz"||l==="anuluj"||l==="scal"?d=l:d="scal"}catch{d="scal"}\n',
    'l==="nadpisz"||l==="anuluj"||l==="scal"?(d=l,answered=!0):d="scal"}catch{d="scal"}\n' +
    'if(!answered){i.splice(0,i.length,...MeasurementUnanswered(i));if(!i.length&&!y.length)return null}\n'],
  // Two rows can share the key: the question named one of them.
  ['if(c.rodzaj==="zmieniony"){let p=-1;for(let w=0;w<y.length;w+=1)', 'if(c.rodzaj==="zmieniony"){let p=y.indexOf(c.wZapisie);for(let w=0;p<0&&w<y.length;w+=1)'],
  // The bone age (P-WIEK-KOSTNY-ODCZYT) then follows the same one of them.
  ['      qe(payload.advanced).find(old => old && old.ghSync !== true && Bb7(old) === Bb7(wZapisie)); // the row replaced below\n',
    '      qe(payload.advanced).filter(old => old && old.ghSync !== true && Bb7(old) === Bb7(wZapisie))\n' +
    '        .sort((a, b) => (b === wZapisie) - (a === wZapisie))[0]; // the row replaced below\n'],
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
