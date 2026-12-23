import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-WIEK-KOSTNY-ZAPIS (stage 2 of the bone age rule). The outermost public vault
// layer, applied after the intake copy correction: the save gate P14 also notices a bone age
// changed elsewhere, and "Sprawdź pomiary" can keep a bone age only the older record
// has. The gate helpers are reviewed in the readable fragment.
const base = '61c5fb1c90ec50153606810370bc5e7de66308b4f9fbb0fd224003f990ebb7c0';
const integrated = 'c52cbcc99cc1a56c12d3efdee3a5ec445cad352d5b3dc96aae8751705f74c6ff';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./wiek-kostny-zapis-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-WIEK-KOSTNY-ZAPIS';
const row = "function Bb3(t){const e={};return qe(t).forEach(";
const reader = `  // P-WIEK-KOSTNY-ZAPIS. \`row\`: a visit's measurement that a treatment point already
  // shows without this bone age. Where can the bone age stay so that every reader still
  // counts one measurement? The new row, or the only equal row without an ID and a day
  // (\`replaces\`). Null when only this row would make the month's measurements impossible
  // to order: velocity could then no longer be calculated.
  function boneAgeRow(payload, row) {
    const rows = Array.isArray(history(payload)) ? history(payload) : [], own = id(row);
    const read = list => tempoMeasurements({visit:{patientId:payload.visit?.patientId},ghTherapyPoints:payload.ghTherapyPoints,
      advanced:{data:{measurements:list}}}).filter(p => p.ageMonths === month(row));
    const ordered = list => list.length < 2 || list.every(p => p.dateISO) && new Set(list.map(p => p.dateISO)).size === list.length;
    const before = read(rows), after = read([...rows,row]);
    const kept = after.some(p => own && p.uid === own);
    if (kept && ordered(after)) return {row};
    const near = (a,b) => (a ?? null) === (b ?? null) || Math.abs(a - b) <= 0.11;
    const equal = r => near(r.height,row.height) && near(r.weight,row.weight);
    const equalRows = rows.filter(r => record(r) && !id(r) && !r.dateISO && !therapy(r) && month(r) === month(row) && equal(r));
    if (before.filter(equal).length === 1 && equalRows.length === 1) return equalRows[0].boneAgeYears != null ? null :
      {row:{...equalRows[0],boneAgeYears:row.boneAgeYears},replaces:equalRows[0]};
    return kept && !ordered(before) ? {row} : null;
  }
`;
const exported = "  return Object.freeze({project,clean,tempoMeasurements,";
const edits = [
  [row, fragment + row],
  [exported, reader + exported + "boneAgeRow,"],
  ["async function Bb6(t,e,n,r,o,Bdo){", "async function Bb6(t,e,n,r,o,Bdo,Bzr){"],
  ["Bc1=await Bb6(s,t,n.baselinePayload,Bc0,n.przyjeteZBazy,!!n.dolaczPoScaleniu);",
    "Bc1=await Bb6(s,t,n.baselinePayload,Bc0,n.przyjeteZBazy,!!n.dolaczPoScaleniu,Bgz_zr);"],
  ["    const items = [];\n" +
    "    const counts = new Map(), byId",
    "    const items = [];\n" +
    "    let measured = null;\n" +
    "    const counts = new Map(), byId"],
  ["        .map(n => ({index:n,point:point(advanced[n]),same:equal(row,advanced[n])}));\n",
    "        .map(n => {\n" +
    "          const own = point(advanced[n]);\n" +
    "          // P-WIEK-KOSTNY-ZAPIS: its treatment point may already give this row a bone age.\n" +
    "          if (row.boneAgeYears != null && own.boneAgeYears == null) {\n" +
    "            const read = (measured ||= tempoMeasurements(payload)).filter(p => !p.ghId && p.uid === id(advanced[n]) && equal(own,p));\n" +
    "            if (read.length === 1 && read[0].boneAgeYears != null) own.boneAgeYears = read[0].boneAgeYears;\n" +
    "          }\n" +
    "          return {index:n,point:own,same:equal(row,own)};\n" +
    "        });\n"],
  ["        if (!selected || (action === 'one' && !selected.same) || targets.has(target)) fail();\n" +
    "        targets.add(target);\n" +
    "        if (!id(rows[target])) rows[target] = {...rows[target],uid:newId()};\n",
    "        // One measurement has one bone age. When the doctor confirms the same\n" +
    "        // measurement, a value only the older record has goes to the PRO row.\n" +
    "        // Above 20 years it is not a bone age, as in the save gate.\n" +
    "        const bone = action === 'one' && selected?.point.boneAgeYears == null && item.source.boneAgeYears <= 20 ?\n" +
    "          item.source.boneAgeYears : null;\n" +
    "        if (!selected || (action === 'one' && !selected.same && bone == null) || targets.has(target)) fail();\n" +
    "        targets.add(target);\n" +
    "        if (!id(rows[target])) rows[target] = {...rows[target],uid:newId()};\n" +
    "        if (bone != null) rows[target] = {...rows[target],boneAgeYears:bone};\n"],
  ["qe(a[l]).forEach(function(w){const S=Bb7(w);if(!S)return;const z=d[S],F=p[S];",
    "const pewnosc=BbaPewnosc(r,n,Bzr);qe(a[l]).concat(l===\"advanced\"&&pewnosc===2?BbaWizyta(a,p,e,n):[]).forEach(function(w){const S=Bb7(w);if(!S)return;const {z,F}=!d[S]&&!p[S]&&BbaDawny(w,a[l],e[l],n&&n[l])||{z:d[S],F:p[S]};"],
  ["if(!z&&!F){i.push({gdzie:l,rodzaj:\"dodany\",pomiar:w});return}",
    "if(!z&&!F){i.push({gdzie:l,rodzaj:\"dodany\",pomiar:w,...(l===\"advanced\"?BbaPunkt(w,e):{})});return}"],
  ["if(!F||Bb4(w,F))return;z&&Bb4(F,z)&&i.push({gdzie:l,rodzaj:\"zmieniony\",pomiar:w,wZapisie:F})})});",
    "if(!F)return;\n" +
    "const hw=!Bb4(w,F)&&!!z&&Bb4(F,z),jeden=BbaJeden(S,[a[l],e[l],n&&n[l]]),ba=jeden&&BbaInny(w,F,z,pewnosc);\n" +
    "// Przyjecie bierze z bazy tylko to, co zmieniono gdzie indziej: wlasny wiek kostny albo wymiary lekarza zostaja.\n" +
    "(hw||ba)&&i.push({gdzie:l,rodzaj:\"zmieniony\",pomiar:jeden?BbaZ(hw?w:F,ba?w:F):w,wZapisie:F})})});"],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected bone age write vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected bone age write vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected bone age write vault output ' + hash(source));
  return source;
}

export function restoreBoneAgeWriteVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyBoneAgeWriteVaultDelta(source) {
  return transform(source, false);
}
