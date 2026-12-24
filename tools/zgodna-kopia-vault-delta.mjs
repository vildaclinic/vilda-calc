import { createHash } from 'node:crypto';

// P-ZGODNA-KOPIA (owner's decision of 2026-12-24). A public vault layer
// applied after P-PARA-POMIARU and under P-WIEK-KOSTNY-ODCZYT: "Sprawdź pomiary" no longer asks about an older basic
// row when it is the only one of its month, the PRO history also has only one row of
// that month, and both say the same. The PRO row alone may have the day and the bone
// age. The accepted record gets the identifiers an answer used to give. The save gate
// (BbaDawny) reads such an identifier in the base copy as none. The original still
// goes to the encrypted archive with the first correction.
const base = '8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce';
const integrated = '1477a8f3d50b6040fbd6299dc8cddcaef5750c5f260a4a1b9507667077783cc4';
const hash = source => createHash('sha256').update(source).digest('hex');
const marker = 'P-ZGODNA-KOPIA';
const edits = [
  ["  // Only an unambiguous linked observation can be projected automatically.\n" +
   "  // Age and coordinates can suggest rows for the doctor to compare, never a\n" +
   "  // reason to eliminate one. Return only clinical values to the review UI.\n" +
   "  function review(payload) {\n",
   "  // Only an unambiguous linked observation can be projected automatically.\n" +
   "  // Age and coordinates suggest rows for the doctor to compare. They settle a\n" +
   "  // pair by themselves only under P-ZGODNA-KOPIA below, which reports the PRO\n" +
   "  // rows it accepted in `paired`. Return only clinical values to the review UI.\n" +
   "  function review(payload, paired = []) {\n"],
  ["    for (const row of source) {\n" +
   "      if (row == null && Array.isArray(old) ||",
   "    // P-ZGODNA-KOPIA. The only row of a month. A second row of that month, also from GH\n" +
   "    // treatment or with unusable values, leaves the month undecided.\n" +
   "    const single = list => {\n" +
   "      const months = new Map();\n" +
   "      for (const r of list) months.set(month(r),months.has(month(r)) ? null : r);\n" +
   "      return months;\n" +
   "    };\n" +
   "    const singleSource = single(source), singlePro = single(advanced), patient = payload.visit?.patientId;\n" +
   "    // As in tempoMeasurements: a removed row, or one of another patient, stands for nothing.\n" +
   "    const live = r => !r.deletedAtISO && !r.invalidatedAtISO && !r.voidedAtISO &&\n" +
   "      (!patient || !r.patientId || r.patientId === patient);\n" +
   "    // The older table often had no day. The day of the PRO row then stays; a day only the older row has is never dropped.\n" +
   "    const agrees = (a,b) => equal(a.dateISO ? a : {...a,dateISO:b.dateISO},b);\n" +
   "    for (const row of source) {\n" +
   "      if (row == null && Array.isArray(old) ||"],
  ["      const candidates = [...new Set([...linked,",
   "      // P-ZGODNA-KOPIA: the previous application kept every measurement in both tables. When\n" +
   "      // this month has one row in each, or one identifier names the pair, and nothing differs,\n" +
   "      // there is nothing to ask about. A day or a bone age only the older row has, or\n" +
   "      // contradictory identifiers still need an answer.\n" +
   "      const named = linked.length === 1 && counts.get(row.uid) === 1;\n" +
   "      const twin = named ? other : !linked.length && singleSource.get(month(row)) === row && singlePro.get(month(row));\n" +
   "      if (twin && safe(row) && safe(twin) && live(twin) && agrees(row,twin) && !therapy(row) && compatible(row,twin) &&\n" +
   "          (named || (!id(row) || counts.get(row.uid) === 1) &&\n" +
   "          (!id(twin) || byId.get(twin.uid).length === 1 && !counts.has(twin.uid)))) {\n" +
   "        paired.push(twin);\n" +
   "        continue;\n" +
   "      }\n" +
   "      const candidates = [...new Set([...linked,"],
  ["  function clinical(payload) {\n" +
   "    const result = project(payload);\n" +
   "    if (payload === result || !pending(payload)) return result;\n" +
   "    return {...result,growthHistoryReviewRequired:true};\n" +
   "  }\n",
   "  function clinical(payload) {\n" +
   "    const result = project(payload), paired = [];\n" +
   "    if (payload === result) return result;\n" +
   "    if (payload.growthHistoryReviewRequired === true || review(payload,paired).length)\n" +
   "      return {...result,growthHistoryReviewRequired:true};\n" +
   "    return paired.length ? identified(result) : result;\n" +
   "  }\n" +
   "  // P-ZGODNA-KOPIA. An answer in the review gave every PRO row an identifier. Without one, a correction\n" +
   "  // made in another tab or on another device would leave both versions of the measurement in the history.\n" +
   "  // The identifier follows from the row, so every reader of the same visit gives the same one.\n" +
   "  function identified(payload) {\n" +
   "    const rows = history(payload), used = new Set(rows.map(id)), patient = payload.visit?.patientId || null;\n" +
   "    const measurements = rows.map(row => {\n" +
   "      if (id(row) || !safe(row) || therapy(row)) return row;\n" +
   "      const facts = JSON.stringify([patient,month(row),row.height ?? null,row.weight ?? null,\n" +
   "        row.boneAgeYears ?? null,row.dateISO || null]);\n" +
   "      let uid;\n" +
   "      for (let n = 0; !uid || used.has(uid); n++) uid = 'm-para-' + mark(n + facts,0x811c9dc5) + mark(n + facts,0x9e3779b9);\n" +
   "      used.add(uid);\n" +
   "      return {...row,uid};\n" +
   "    });\n" +
   "    return {...payload,advanced:{...payload.advanced,data:{...payload.advanced.data,measurements}}};\n" +
   "  }\n" +
   "  function mark(text,seed) {\n" +
   "    for (let n = 0; n < text.length; n++) seed = Math.imul(seed ^ text.charCodeAt(n),0x01000193);\n" +
   "    seed = Math.imul(seed ^ seed >>> 15,0x85ebca6b);\n" +
   "    return ((seed ^ seed >>> 13) >>> 0).toString(16).padStart(8,'0');\n" +
   "  }\n"],
  // The save gate. An answer given on a device that is not updated yet has its own identifiers.
  // Only the base copy is read without the given identifier. The form row keeps it.
  ["    const pasuje = t => qe(t).filter(x => Bb7(x) === S), z = pasuje(baza), F = pasuje(formularz);\n" +
   "    if (!S || z.length !== 1 || !Bb4(w, z[0]) || F.length > 1 || pasuje(glowa).length ||\n",
   "    // P-ZGODNA-KOPIA: identyfikator nadany przy odczycie kopii znaczy tyle, co jego brak. Formularz ma go dalej.\n" +
   "    const pasuje = t => qe(t).filter(x => Bb7(x) === S),\n" +
   "      z = qe(baza).filter(x => Bb7(String(x.uid).startsWith('m-para-') ? {...x, uid: null} : x) === S), nadany = z[0]?.uid,\n" +
   "      F = qe(formularz).filter(x => Bb7(x) === S || nadany && x.uid === nadany);\n" +
   "    if (!S || z.length !== 1 || !Bb4(w, z[0]) || F.length > 1 || pasuje(glowa).length ||\n" +
   "      nadany && qe(glowa).some(x => x.uid === nadany) ||\n"],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected matching copy vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected matching copy vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected matching copy vault output ' + hash(source));
  return source;
}

export function restoreMatchingCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMatchingCopyVaultDelta(source) {
  return transform(source, false);
}
