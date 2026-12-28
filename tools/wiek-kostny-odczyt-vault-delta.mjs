import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-WIEK-KOSTNY-ODCZYT (stage 3 of the bone age rule). The outermost public vault layer,
// applied after P-LACZENIE-POMIAROW. Historia, its chart dot and its automatic observation read
// the visit's bone age from the one shared rule. A measurement corrected or removed in the
// chart, or accepted from the database when a visit is saved, takes its study along.
// Reviewed in the readable fragment.
const base = 'f55e8a0d5179587bce9abc477761f3ef3db98388f6140f0bb6e25fe7646464d4';
const integrated = '085483d2b71791b4fd96baeca69efa722d60193bbd68ab69bce3228e452260b7';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./wiek-kostny-odczyt-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-WIEK-KOSTNY-ODCZYT';
const timeline = 'async function MeasurementTimeline(points, head, session) {';
const edits = [
  [timeline, fragment + timeline],
  // Historia: one entry for the visit's measurement, with its bone age and the conflict of its values.
  ['  const therapy = observations.filter(p => p.ghId);\n  const rows = [];',
    `  // P-WIEK-KOSTNY-ODCZYT: a treatment point of the visit's own measurement is its current entry, not one more.
  const hidden = MeasurementVisitCopies(head.payload), study = MeasurementStudies(head.payload);
  const {conflicts, copied: undated} = MeasurementStudyNotes(head.payload, observations);
  for (const key of hidden.values()) represented.add(key);
  const therapy = observations.filter(p => p.ghId && !hidden.has(p.ghId));
  const rows = [];`],
  [`observations.filter(p => !p.ghId && (group.uid ? p.uid === group.uid
          : !p.uid && Me(p) === group.key && MeasurementDay(p.dateISO) === group.day));`,
    'observations.filter(MeasurementOf(group));'],
  ['        event.boneAgeYears = boneAge?.row.boneAgeYears ?? null;\n      }\n      rows.push(event);',
    `        event.boneAgeYears = boneAge?.row.boneAgeYears ?? null;
      }
      const conflict = conflicts.find(({gdzie, pomiar}) => gdzie === 'wizyta' ? group.current : MeasurementOf(group)(pomiar));
      if (study && group.current) event.boneAgeYears = study.wizyta?.lata ?? null;
      else if (conflict || undated.some(MeasurementOf(group))) event.boneAgeYears = conflict?.liczona ?? null;
      if (conflict) event.boneAgeConflict = MeasurementStudyConflict(conflict);
      rows.push(event);`],
  ['rows.push({...point,boneAgeYears:null,...gh});',
    'rows.push({...point,boneAgeYears:null,...gh,...(study && MeasurementPointStudy(head.payload, gh, undated))});'],
  ['MeasurementUseBasic()||v.VildaGrowthHistory.tempoMeasurements(s?.payload,GhCopied);\n',
    'MeasurementUseBasic()||v.VildaGrowthHistory.tempoMeasurements(s?.payload,GhCopied);\nfor(const [k,copy] of MeasurementVisitPoints(s?.payload))GhCopied.set(k,copy);\n'],
  ['    points = v.VildaGrowthHistory.tempoMeasurements(payload);\n',
    `    const hidden = MeasurementVisitCopies(payload);
    points = v.VildaGrowthHistory.tempoMeasurements(payload).filter(p => !hidden.has(p.ghId));
`],
  // The chart dot of the visit, also for a patient without treatment records.
  ['    if (treated && matches.length) {',
    `    // P-WIEK-KOSTNY-ODCZYT: except the dot of the visit's own measurement and of a row that holds only a copy
    // of an undated value. Both take the bone age of their entry.
    if (matches.length && (treated || !MeasurementUseBasic() &&
      matches.some(row => row.rowRef?.current || row.boneAgeYears === null && dot.boneAgeYears != null))) {`],
  // The automatic observation judges the newest measurement with the study that counts for it.
  ['Vr(measurements,t,s?.payload?.user?.sex)', 'Vr(measurements,t,s?.payload?.user?.sex,s?.payload)'],
  ['function Vr(r,e,patientSex){', 'function Vr(r,e,patientSex,payload){'],
  ['const ctx=Number.isFinite(l.boneAgeYears)?{boneAge:{baMonths:Math.round(l.boneAgeYears*12),atAgeMonths:l.ageMonths}}:null;\n',
    `// P-WIEK-KOSTNY-ODCZYT: the study that counts for this measurement. The stage of puberty belongs to the visit, so
// it is used as in the patient chart and only when this is the visit's own measurement.
const visit=l.rowRef?.current===true,study=MeasurementStudies(payload,visit?undefined:l);
const ctx=study?{boneAge:study.norma}:Number.isFinite(l.boneAgeYears)?{boneAge:{baMonths:Math.round(l.boneAgeYears*12),atAgeMonths:l.ageMonths}}:null;
const stage=study&&visit?v.VildaPubertyAssessment?.gonadalContext?.(payload.user,{sex,currentAgeMonths:l.ageMonths,measuredAtISO:payload.user.measuredAtISO,scope:"growth"}):null;
if(stage?.usableForGrowth===true)Object.assign(ctx,{tannerStage:stage.stage,tannerKind:stage.kind,tannerAtAgeMonths:stage.ageMonths});
`],
  // The patient's lists of measurements with an undated value outlive a visit saved without them, and a merge of two records.
  // The merge reads the other record as it was (`e`): there its points and its rows still name each other.
  ['  const kontekst=BAK_kontekst(t)||BAK_kontekst(e),wynik=BAK_legacyNo(t,e,Ba1);\n',
    '  const kontekst=MeasurementStudyKept(t,e),wynik=BAK_legacyNo(t,e,Ba1);\n'],
  ['(n[c]=JSON.parse(JSON.stringify(r[c])))});return{payload:n,stats:o}}', '(n[c]=JSON.parse(JSON.stringify(r[c])))});MeasurementStudyMerge(n,t,e,o);return{payload:n,stats:o}}'],
  // A save from a form left open on a card merged meanwhile: the lists follow the identifiers it exchanges.
  ['      if (!now.uid && row.uid) now.uid = row.uid;\n', '      if (!now.uid && row.uid) { now.uid = row.uid; MeasurementStudyNumbered(form.advanced, now); }\n'],
  ['  const result = GrowthRelinked({...head}, same);\n', '  MeasurementStudyRejoined(head, same);\n  const result = GrowthRelinked({...head}, same);\n'],
  // Rows accepted from the database, then the doctor's own correction and removal of a measurement.
  ['BpaKopie(e,p,[a,n]);p.forEach(function(c){', 'BpaKopie(e,p,[a,n]);MeasurementStudyAccept(e,p,a);p.forEach(function(c){'],
  // The visit from which the form was opened: a bone age removed there together with a change of its height, weight or
  // age, or while the form has its own change of them, is still a removed one.
  ['  if (w) return lata !== null || Me(w) === S ? [{...w, boneAgeYears: lata}] : [];\n',
    '  if (w) return [{...w, boneAgeYears: lata}];\n'],
  ["  if (day === false) throw new Error('Sprawdź datę pomiaru.');\n",
    `  if (day === false) throw new Error('Sprawdź datę pomiaru.');
  // P-WIEK-KOSTNY-ODCZYT: a number of years, null clears it, undefined leaves it alone.
  const bone = edit.boneAgeYears, follow = MeasurementStudyFollow(payload, group);
  if (bone != null && (typeof bone !== 'number' || BbaLata(edit) === null))
    throw new Error('Wiek kostny musi być większy od 0 i nie większy niż 20 lat.');
`],
  ['    if (Number.isFinite(edit.boneAgeYears)) row.boneAgeYears = edit.boneAgeYears;\n',
    `    if (bone != null) row.boneAgeYears = bone;
    else if (bone === null) delete row.boneAgeYears;
`],
  ['    Pr(payload);\n  }\n  return {updated: true};', '    Pr(payload);\n  }\n  follow(bone);\n  return {updated: true};'],
  ['  const payload = record.snapshots[0].payload;\n  for (const {list, row} of group.copies) list.splice(',
    '  const payload = record.snapshots[0].payload, follow = MeasurementStudyFollow(payload, group);\n  let bone, assumed;\n  for (const {list, row} of group.copies) list.splice('],
  ["    if (!latest) throw new Error('To jedyny pomiar pacjenta. Możesz poprawić jego wartości przyciskiem „Edytuj”.');\n",
    `    if (!latest) throw new Error('To jedyny pomiar pacjenta. Możesz poprawić jego wartości przyciskiem „Edytuj”.');
    // P-WIEK-KOSTNY-ODCZYT: this row becomes the visit's measurement. Its own study becomes the visit's.
    const study = MeasurementStudies({...payload, user: null}, latest)?.badanie;
    if (study && study.lata === BbaLata(latest) && study.atAgeMonths === tn(latest) && study.uid === (latest.uid || null))
      [bone, assumed] = [study.lata, study.przyjete];
`],
  ['    Bzw_dataAwansu(payload, latest, record);\n    Pr(payload);\n  }\n', '    Bzw_dataAwansu(payload, latest, record);\n    Pr(payload);\n  }\n  follow(bone, true, assumed);\n'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected bone age read vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected bone age read vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected bone age read vault output ' + hash(source));
  return source;
}

export function restoreBoneAgeReadVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyBoneAgeReadVaultDelta(source) {
  return transform(source, false);
}
