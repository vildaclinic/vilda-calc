import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-WIEK-KOSTNY-ZAPIS (stage 2 of the bone age rule). The outermost public vault
// layer, applied after P-TEMPO-GH-KOPIA: the save gate P14 also notices a bone age
// changed elsewhere, and "Sprawdź pomiary" can keep a bone age only the older record
// has. The gate helpers are reviewed in the readable fragment.
const base = '9130a999038107e1c05c3ebd94b4e931fa4adc8d7e958d4ae3ef1169e315a922';
const integrated = 'd3e0c5a82048a42a5d7987bd8a4053ff5ff25b5b33251fef40b27de308714790';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./wiek-kostny-zapis-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-WIEK-KOSTNY-ZAPIS';
const row = "function Bb3(t){const e={};return qe(t).forEach(";
const edits = [
  [row, fragment + row],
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
    "        const bone = action === 'one' && selected?.point.boneAgeYears == null ? item.source.boneAgeYears : null;\n" +
    "        if (!selected || (action === 'one' && !selected.same && bone == null) || targets.has(target)) fail();\n" +
    "        targets.add(target);\n" +
    "        if (!id(rows[target])) rows[target] = {...rows[target],uid:newId()};\n" +
    "        if (bone != null) rows[target] = {...rows[target],boneAgeYears:bone};\n"],
  ["qe(a[l]).forEach(function(w){const S=Bb7(w);if(!S)return;const z=d[S],F=p[S];",
    "qe(a[l]).concat(l===\"advanced\"?BbaWizyta(a,p,e):[]).forEach(function(w){let S=Bb7(w);if(!S)return;d[S]||p[S]||(S=BbaDawny(w,a[l],e[l],n&&n[l])||S);const z=d[S],F=p[S];"],
  ["if(!F||Bb4(w,F))return;z&&Bb4(F,z)&&i.push({gdzie:l,rodzaj:\"zmieniony\",pomiar:w,wZapisie:F})})});",
    "if(!F)return;\n" +
    "const hw=!Bb4(w,F)&&!!z&&Bb4(F,z),jeden=BbaJeden(S,[a[l],e[l],n&&n[l]]),ba=jeden&&BbaLata(w)!==BbaLata(F)&&BbaLata(F)===BbaLata(z);\n" +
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
