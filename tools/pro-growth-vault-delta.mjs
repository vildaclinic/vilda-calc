import {applyTempoVaultDelta, restoreTempoVaultBaseline} from './tempo-vault-delta.mjs';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const base = '9116a5bde57a65bde2fb5128576fe19ac74ba188b4988d23d62c41fa3eaf877b';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const history = read('./pro-growth-history.fragment.txt');
const storage = read('./pro-growth-vault.fragment.txt');
const insert = (before, text) => [before,text + '\n' + before];
const exact = (before, after, count) => [before,after,count];
const growthMarker = 'const GrowthRaw = Symbol(\'growth archive\');';
const changes = [
  insert('const PatientCheckpointNativeAdapters = new WeakSet();',history),
  insert('function VisitAssertExpected(scope, expected) {',storage),
  ['PatientClinicalGuard(saved.account); return JSON.parse(saved.json);','PatientClinicalGuard(saved.account); return GrowthClinical(JSON.parse(saved.json));'],
  ["if(kind==='snapshot')return ctx.sealSnapshot(patientId,snapshotId,plain,capture);",
   "if(kind==='snapshot')return GrowthSeal(ctx,patientId,snapshotId,plain,capture);"],
  ["if(kind==='snapshot')return ctx.openSnapshot(patientId,snapshotId,cipher);",
   "if(kind==='snapshot')return GrowthOpen(await ctx.openSnapshot(patientId,snapshotId,cipher));"],
  ['async function ct(t,headerToken,directoryEntry,readSnapshot){','async function ct(t,headerToken,directoryEntry,readSnapshot,growthRead){const readMode=MeasurementMode();'],
  ['return Bzu_zapamietaj(e.patientId,o.map','if(growthRead!==GrowthRaw&&readMode!==MeasurementMode())throw VisitChanged();return Bzu_zapamietaj(e.patientId,o.map'],
  ['i=await Bvisit_read(i,t,s);o.push','i=await Bvisit_read(i,t,s);if(growthRead!==GrowthRaw)i=GrowthClinical(i);o.push'],
  ['async function Bkz_lista() {','async function Bkz_lista() {\n  const readMode=MeasurementMode();'],
  ['      payload: Bvisit_owner(tresc, e.patientId),','      payload: GrowthClinical(Bvisit_owner(tresc, e.patientId)),'],
  ['  wynik.sort(function (x, y) { return x.deletedAtISO < y.deletedAtISO ? 1',
   '  if (readMode !== MeasurementMode()) throw VisitChanged();\n  wynik.sort(function (x, y) { return x.deletedAtISO < y.deletedAtISO ? 1'],
  ['Bnw_p=await Bvisit_read(Bnw_p,t,Bnw_n.k);','Bnw_p=GrowthClinical(await Bvisit_read(Bnw_p,t,Bnw_n.k));'],
  ['  });\n  if (!karta || !Array.isArray(karta.snapshots) || karta.snapshots.length <= 1)',
   '  },GrowthRaw);\n  if (!karta || !Array.isArray(karta.snapshots) || karta.snapshots.length <= 1)'],
  ['getPatientVisits:Bvisit_list,visitContentDigest:CareMvpValueDigest,',
   'getPatientVisits:Bvisit_list,visitContentDigest:GrowthDigest,getGrowthReview:GrowthGetReview,resolveGrowthHistory:GrowthResolve,'],
  ['    const payload = {...base.payload};','    const payload = VisitTrashIdentity(base) ? {...base.payload} : base.payload;'],
  ['source.contentDigest !== await CareMvpValueDigest(payload))','source.contentDigest !== await GrowthDigest(payload))'],
  ['ref.contentDigest !== await CareMvpValueDigest(payload))','ref.contentDigest !== await GrowthDigest(payload))'],
  exact('await CareMvpValueDigest(head.payload)','await GrowthDigest(head.payload)',2),
  ['contentDigest:await CareMvpValueDigest(moved.payload)','contentDigest:await GrowthDigest(moved.payload)'],

  // Anti-clobber, retry and chart merge must never revive the second table.
  ['function Bsc1(t,e){const n=',`function Bsc1(t,e){
  if (!MeasurementUseBasic()) {
    t=GrowthClinical(t);e=GrowthClinical(e);
    if (MeasurementIncomplete(t)||MeasurementIncomplete(e)) throw GrowthReviewRequired();
  }
  const n=`],
  exact('["advanced","growthBasic"].forEach',' GrowthTables().forEach',3),
  exact("  ['advanced', 'growthBasic'].forEach(function (l) {","  GrowthTables().forEach(function (l) {",2),
  ['p ? qe(p.advanced).concat(qe(p.growthBasic)) : [];','p ? GrowthTables().flatMap(key => qe(p[key])) : [];'],
  ['if(Ba2){const Ba3=no(t.growthBasic','if(Ba2&&MeasurementUseBasic()){const Ba3=no(t.growthBasic'],
  ['function Bb7(t){return t&&t.ageMonths',`function Bb7(t){
  if(!MeasurementUseBasic() && t?.uid)return 'uid:'+t.uid;
  if(!MeasurementUseBasic() && t?.dateISO)return 'day:'+t.dateISO+'|'+Me(t);
  return t&&t.ageMonths`],
  exact('String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight)',
    'MeasurementUseBasic()?String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight):GrowthMergeKey(l)',2),
  exact('a[String(c.ageMonths)+"|"+String(c.height)]',
    'a[MeasurementUseBasic()?String(c.ageMonths)+"|"+String(c.height):GrowthMergeKey(c)]',2),

  // Check again inside the native compare-and-swap. Guard the protected
  // transaction and the rapid path as well, including a switch while awaiting UI.
  ['  function wrapped(fn, name) {',`  const growthWrites = new Set(['savePatient','updateSnapshotPayload','setSnapshotPinned','resolveGrowthHistory',
    'restoreSnapshotAsNew','mergePatients','updateMeasurementRow','deleteMeasurementRow','importLegacyJsonPatient']);
  function wrapped(operation, name) {`],
  ['      var args = arguments, receiver = this;',`      var args = arguments, receiver = this;
      // Preserve the plan at admission across the asynchronous workspace
      // lease as well as across the later patient lock and native commit.
      const mode = growthWrites.has(name) ? MeasurementMode() : null;
      const fn = mode ? function () { GrowthCheck(mode); return operation.apply(this,arguments); } : operation;`],
  ['  VisitCorrectionRequireReviewed(base.payload);',
   '  VisitCorrectionRequireReviewed(base.payload);\n  if (MeasurementIncomplete(base.payload)) throw GrowthReviewRequired();'],
  ['  VisitCorrectionRequireReviewed(payload);\n  if (!payload || !source.contentDigest',
   '  VisitCorrectionRequireReviewed(payload);\n  if (!MeasurementUseBasic() && v.VildaGrowthHistory.pending(payload)) throw GrowthReviewRequired();\n  if (!payload || !source.contentDigest'],
  ['if(!i&&n.skipAdvancedAntiClobber!==!0)try{',
   'if(!i&&n.skipAdvancedAntiClobber!==!0&&!(growthMode==="pro"&&n._import&&n[legacyPatientImportCommit]))try{'],
  ['async function _e(t,e){',`async function _e(t,e){
  const mode=MeasurementMode();
  GrowthCheck(mode);
  if(mode==='pro' && !e?.[legacyPatientImportCommit]) GrowthAssertClean(t);`],
  ['e.rapidVisit.assertCurrent(); return Bpz_zapis(t,e,!1);','GrowthCheck(mode);e.rapidVisit.assertCurrent(); return Bpz_zapis(t,e,!1);'],
  ['async function $e(t, e, n, r) {',`async function $e(t, e, n, r) {
  const mode=MeasurementMode();
  GrowthCheck(mode);
  if(mode==='pro') GrowthAssertClean(n);`],
  ['    const scope = CareTplCaptureNetworkSession(), expected = {...r.expectedVisit};',
   `    const scope = CareTplCaptureNetworkSession(), expected = {...r.expectedVisit};
    const check = expected.isCurrent;
    expected.isCurrent=()=>{GrowthCheck(mode);return typeof check==='function' && check()};`],
  ['return Bzw_aktualizujWersje(t, e, n, r);','GrowthCheck(mode);return Bzw_aktualizujWersje(t, e, n, r);'],
  ['async function Bpz_zapisWSesji(t,e,Bpz_bez,Bpz_s){',
   'async function Bpz_zapisWSesji(t,e,Bpz_bez,Bpz_s){const growthMode=MeasurementMode();GrowthCheck(growthMode);'],
  ['Bpz_pilnuj(Bpz_s);if(n.rapidVisit)RapidVisitBase(',
   'Bpz_pilnuj(Bpz_s);GrowthCheck(growthMode);if(!(n._import&&n[legacyPatientImportCommit])&&MeasurementIncomplete(Bc0?.payload))throw GrowthReviewRequired();if(growthMode==="free"&&GrowthProofs.has(Bc0?.payload))throw VisitChanged();if(n.rapidVisit)RapidVisitBase('],
  ['t=await Bvisit_save(t,s,Bc0,new Date().toISOString());',
   't=GrowthNew(await Bvisit_save(t,s,Bc0,new Date().toISOString()),growthMode,!!(n._import&&n[legacyPatientImportCommit]));'],
  ['const stage=n.rapidVisit||commitLegacy?null:VisitStage(w,Bcommit_scope,n.firstVisit);',
   'GrowthCheck(growthMode);const stage=n.rapidVisit||commitLegacy?null:VisitStage(w,Bcommit_scope,n.firstVisit,growthMode);'],
  ['Bpz_pilnuj(Bpz_s);if(commitLegacy){','Bpz_pilnuj(Bpz_s);GrowthCheck(growthMode);if(commitLegacy){'],
  ['profile:rapidProfile,source:rapidSource,assertCurrent:n.rapidVisit.assertCurrent',
   'profile:rapidProfile,source:rapidSource,assertCurrent:()=>{GrowthCheck(growthMode);n.rapidVisit.assertCurrent()}'],
  ['function VisitStage(snapshot, scope, expected) {','function VisitStage(snapshot, scope, expected, growthMode) {\n  GrowthCheck(growthMode);'],
  ['return {snapshot, assertCurrent: () => VisitAssertExpected(scope, expected)};',
   'return {snapshot, assertCurrent: () => {GrowthCheck(growthMode); VisitAssertExpected(scope, expected);}};'],
  ['async function Bzw_aktualizujWersje(t,e,n,r,source){',
   'async function Bzw_aktualizujWersje(t,e,n,r,source){const growthMode=MeasurementMode();GrowthCheck(growthMode);'],
  ['const stage=VisitStage(snapshot,editSession,source?.expected);','const stage=VisitStage(snapshot,editSession,source?.expected,growthMode);'],
  exact('if(!stage)VisitAssertExpected(editSession,source?.expected);',
   'if(!stage){GrowthCheck(growthMode);VisitAssertExpected(editSession,source?.expected);}',2),
  ['  const written = await VisitCorrectionWrite(old, record, next, pin, expected);',
   '  const written = await VisitCorrectionWrite(old, record, next, pin, expected);\n  await GrowthCorrection(old, original, record, written, pin, expected);'],

  // Keep the entire sealed correction log. Never let a stale W3 head or
  // an old client move a retired table back into clinical content.
  ["!keys(data, ['version','ancestors','alternatives','history']) ||",
   `!keys(data, ['version','ancestors','alternatives','history',...(data.growth ? ['growth'] : [])]) ||
      data.growth && !GrowthValidate(data.growth,keys,time) ||`],
  ['!data.ancestors.length && !data.alternatives.some(item => item.ancestors.length)',
   '!data.growth && !data.ancestors.length && !data.alternatives.some(item => item.ancestors.length)'],
  ['      if (!VisitCorrectionArchive(snapshot?.payload)) continue;',
   `      if (!VisitCorrectionArchive(snapshot?.payload) &&
          !(protectedIds && !MeasurementUseBasic() && v.VildaGrowthHistory.hasLegacy(snapshot?.payload))) continue;`],
  ['return !!(data?.alternatives?.length || data?.history?.length);',
   'return !!(data?.alternatives?.length || data?.history?.length || data?.growth?.originals?.length);'],
  ['return !!(incoming._visitCorrection && local._visitCorrection) ||',
   'return !!(incoming._visitCorrection?.growth || local._visitCorrection?.growth || incoming._visitCorrection && local._visitCorrection) ||'],
  ['if (!left.ancestors.some(id => old.has(id)) && !VisitCorrectionArchive(remote)',
   'const growth = GrowthUnion(remote,plain);\n  if (!growth && !left.ancestors.some(id => old.has(id)) && !VisitCorrectionArchive(remote)'],
  ['let [main, ...alternatives] = [...heads].sort(order).map(entry => entry[1]);',
   `// A newer clock on an unconverted writer cannot make its old table
  // active again. It remains a full competing revision for human review.
  const sorted = [...heads].sort(order).map(entry => entry[1]);
  if (growth && sorted.length > 1) sorted.sort((a,c) =>
    Number(v.VildaGrowthHistory.hasLegacy(a.payload))-Number(v.VildaGrowthHistory.hasLegacy(c.payload)));
  let [main, ...alternatives] = sorted;`],
  ['if (main.atISO > left.atISO || main.atISO > right.atISO) return null;',
   'if (!growth && (main.atISO > left.atISO || main.atISO > right.atISO)) return null;'],
  ['    if (Bgw_kanon(left) === Bgw_kanon(right)) {',
   '    if (remote._visitCorrection && plain._visitCorrection && Bgw_kanon(left) === Bgw_kanon(right)) {'],
  ['const body = {...main.payload, _visitCorrection:{version:1, ancestors:main.ancestors, alternatives,',
   'const body = {...main.payload, _visitCorrection:{version:1, ancestors:main.ancestors, alternatives,...(growth ? {growth} : {}),'],
  ['  if (Bgw_kanon(tresc) === Bgw_kanon(plain)) return {zLadunku:false, localCorrection:true};',
   `  if (growth) tresc = {...tresc,_visitCorrection:{...tresc._visitCorrection,growth}};
  if (Bgw_kanon(tresc) === Bgw_kanon(plain)) return {zLadunku:false, localCorrection:true};`],
];

function transform(source, reverse) {
  if (!reverse && hash(source) !== base) throw new Error('Unexpected PRO growth vault baseline');
  for (const [before, after, count=1] of reverse ? changes.slice().reverse() : changes) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== count+1) throw new Error('Unexpected PRO growth vault hook ' + from.slice(0,100));
    source = source.split(from).join(to);
  }
  if (reverse && hash(source) !== base) throw new Error('Unexpected PRO growth vault rollback');
  return source;
}
export function restoreProGrowthVaultBaseline(source) {
  source = restoreTempoVaultBaseline(source);
  return source.includes(growthMarker) ? transform(source,true) : source;
}
export function applyProGrowthVaultDelta(source) {
  const built = transform(source,false);
  transform(built,true);
  return applyTempoVaultDelta(built);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js',import.meta.url);
  const input = readFileSync(vault,'utf8');
  const rebuilt = applyProGrowthVaultDelta(restoreProGrowthVaultBaseline(input));
  if (process.argv[2] === '--write') writeFileSync(vault,rebuilt);
  else if (rebuilt !== input) throw new Error('Regenerate PRO growth vault with --write');
}
