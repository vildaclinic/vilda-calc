import { createHash } from 'node:crypto';

// P-ZGODNA-KOPIA (owner's decision of 2026-12-24). The outermost public vault layer,
// applied after P-PARA-POMIARU: "Sprawdź pomiary" no longer asks about an older basic
// row when it is the only one of its month, the PRO history also has only one row of
// that month, and both say the same. Only VildaGrowthHistory.review changes. The
// original still goes to the encrypted archive with the first correction.
const base = '8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce';
const integrated = 'b24c72c715c67729a29411aeebb2d2b4e0b972a4ba74d3966b8b74fede63346a';
const hash = source => createHash('sha256').update(source).digest('hex');
const marker = 'P-ZGODNA-KOPIA';
const edits = [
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
   "    for (const row of source) {\n" +
   "      if (row == null && Array.isArray(old) ||"],
  ["      const candidates = [...new Set([...linked,",
   "      // P-ZGODNA-KOPIA: the previous application kept every measurement in both tables. When\n" +
   "      // this month has one row in each and nothing differs, there is nothing to ask about.\n" +
   "      // A day only one of them has, a bone age only the older row has, or contradictory identifiers still need an answer.\n" +
   "      const twin = singleSource.get(month(row)) === row && singlePro.get(month(row));\n" +
   "      if (twin && !linked.length && safe(row) && safe(twin) && live(twin) && equal(row,twin) && !therapy(row) && compatible(row,twin) &&\n" +
   "          (!id(row) || counts.get(row.uid) === 1) &&\n" +
   "          (!id(twin) || byId.get(twin.uid).length === 1 && !counts.has(twin.uid))) continue;\n" +
   "      const candidates = [...new Set([...linked,"],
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
