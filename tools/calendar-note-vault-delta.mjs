import {applyMeasurementHistoryDelta, restoreMeasurementHistoryBaseline} from './measurement-history-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = '3d9975c7ed065c94864f0ca9c5da9a2c56e540652636ec3a61bb99f6b573d13a';
const integrated = '9db5e4371c51402389e4cd5f555f07dbd2310664499764cfefcc84e6ba007c2a';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = '\n' + readFileSync(new URL('./calendar-note-vault-mutation.fragment.txt', import.meta.url), 'utf8') + '\n';

const changes = [
  ['EncounterPublishVault($s);ProfileInstallPresentation($s);',
    'EncounterPublishVault($s);CalendarInstallNoteGuards($s);ProfileInstallPresentation($s);'],
  ['Bsc_s=Bses_opcje(null);',
    'Bsc_s=Bses_opcje({calendarTransferFrom:t});'],
  ['Bme_s=Bses_opcje(null);',
    'Bme_s=Bses_opcje({calendarTransferFrom:t});'],
  ['const id=before.id, options=Bnp_zPrzeniesienia(session);',
    'const id=before.id, options=Bnp_zPrzeniesienia({...session,calendarTransferFrom:sourceId});'],
  ['try{if(!T())throw new Error("Zaloguj si\\u0119, by zmigrowa\\u0107 wpisy spoza bazy.");const e=(await ht()).filter(',
    'try{const calendarMigration=Bses_opcje(null);if(!T())throw new Error("Zaloguj si\\u0119, by zmigrowa\\u0107 wpisy spoza bazy.");const e=(await ht()).filter('],
  ['await ie({id:p.id,patientId:y,title:p.title||p.externalName||"(wpis)",body:p.body||"",category:p.category,dueDateISO:p.dueDateISO||null,externalName:null}),s+=1',
    `const transferred=await ie({id:p.id,patientId:y,externalName:null},
    Bnp_zPrzeniesienia({...calendarMigration,calendarTransferFrom:jt,calendarTransferName:p.externalName}));
  if(!transferred.skipped)s+=1`],
  ['async function ie(t,e){CareMvpRequireLegacyContext(t);const k=t&&typeof t=="object"&&typeof t.id=="string"&&t.id?t.id:null;return k?Ac(k,async function(){if(!e){const CareMvpSaved=await CareMvpLegacyWrite(t);if(CareMvpSaved)return CareMvpSaved;}return Ad(t,e)}):Ad(t,e)}',
    `async function ie(t,e){
  CareMvpRequireLegacyContext(t);
  const k=t && typeof t.id==="string" && t.id;
  const options=e || (T() ? Bses_opcje(null) : null);
  if (!k) return Ad(t,options);
  return Ac(k, async function(){
    Bpz_pilnuj(options);
    if (!e && t.createOnly !== true) {
      const handled=await CareMvpLegacyWrite(t);
      Bpz_pilnuj(options);
      if (handled) return handled;
    }
    return Ad(t,options);
  });
}
`],
  ['if(s){const S=await I().getPatientNoteForUser(b,s);Bpz_pilnuj(e);if(S){Au||',
    `let CalendarPrevious=null;
if(s){const S=await I().getPatientNoteForUser(b,s);Bpz_pilnuj(e);if(S){
  CalendarCheckStored(S,t,e);
  CalendarPrevious=S;
  Au||`],
  ['if(!Ap&&!Aq&&e&&e.Bnp_przen===!0&&!PatientRecordIsProfileId(S.id))Qnp_sz=S.bodyCipher;else if(!Ap&&!Aq)throw new Error(',
    'if(!Ap&&!Aq&&e&&e.Bnp_przen===!0&&!PatientRecordIsProfileId(S.id)&&e.calendarTransferFrom!==jt)Qnp_sz=S.bodyCipher;else if(!Ap&&!Aq||O||S.patientId===jt||he(t.seriesId))throw new Error('],
  ['const Qr4=Qr2[Qr3];Qr4&&Qr4.id===s&&',
    'const Qr4=Qr2[Qr3];if(t.createOnly===true&&Qr4?.id===s)throw CalendarExistingError();Qr4&&Qr4.id===s&&'],
  ['catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);}Bpz_pilnuj(e);if(i&&e&&e.Bnp_przen===!0)',
    'catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);if(t.createOnly===true)throw PatientClinicalCaught;}Bpz_pilnuj(e);if(i&&e&&e.Bnp_przen===!0)'],
  ['const Qr1=I();if(Qr1&&typeof Qr1.listPatientNoteTombstonesForUser=="function"){const Qr2=await Qr1.listPatientNoteTombstonesForUser(b);',
    `const Qr1=I();
if(t.createOnly===true && typeof Qr1?.listPatientNoteTombstonesForUser!=="function")throw CalendarExistingError();
if(Qr1&&typeof Qr1.listPatientNoteTombstonesForUser=="function"){const Qr2=await Qr1.listPatientNoteTombstonesForUser(b);
if(t.createOnly===true && !Array.isArray(Qr2))throw CalendarExistingError();`],
  ['let K;Object.prototype.hasOwnProperty.call(t,"externalName")?typeof t.externalName=="string"&&t.externalName.trim()?K=Z(t.externalName).trim().slice(0,120)||null:K=null:K=f;let H;',
    'let H;/* externalName was checked before conflict resolution */'],
  ['if(!i&&(typeof t.baseUpdatedAtISO=="string"&&t.baseUpdatedAtISO!==""?Qbu0!==t.baseUpdatedAtISO:',
    `let K;
Object.prototype.hasOwnProperty.call(t,"externalName")?typeof t.externalName=="string"&&t.externalName.trim()?K=Z(t.externalName).trim().slice(0,120)||null:K=null:K=f;
if(CalendarPrevious)CalendarCheckExternal(t,e,f,K,Qnp_t,O,he(t.seriesId));
if(!i&&(typeof t.baseUpdatedAtISO=="string"&&t.baseUpdatedAtISO!==""?Qbu0!==t.baseUpdatedAtISO:`],
  ['let Qcf0=null;try{Qcf0=await Fe(s)}catch(PatientClinicalCaught)',
    'let Qcf0=null;try{Qcf0=await Ft(CalendarPrevious);Bpz_pilnuj(e)}catch(PatientClinicalCaught)'],
  ['const note = await Fe(payload.id);assertCurrent();const context = note && note.careContext;',
    `const stored = await adapter.getPatientNoteForUser(account,payload.id); assertCurrent();
  if (!stored) return null;
  CalendarCheckStored(stored,payload,null);
  const note = await Ft(stored); assertCurrent(); const context = note && note.careContext;`],
  ['await I().putPatientNoteForUser(b,PatientClinicalWriteValue(b,nt));',
    `await CalendarStageNote(CalendarPrevious,nt,K,e,t);
Bpz_pilnuj(e);
await I().putPatientNoteForUser(b,PatientClinicalWriteValue(b,nt));`],
  ['async function bo(t){if(!T())throw new Error("Zaloguj si\\u0119, by zobaczy\\u0107 seri\\u0119.");const e=he(t);if(!e)return[];const r=(await ht()).filter(function(o){return o&&o.seriesId===e});return r.sort(function(o,a){const s=o.dueDateISO||"",i=a.dueDateISO||"";return s<i?-1:s>i?1:0}),r}',
    fragment],
  ['function PatientImportMatchList(list,actual) {',
    `function PatientImportMatchList(list,actual) {
  if (list.store === 'patientNotes' && list.calendarOwner) return CalendarCheckMembers(actual,list.calendarOwner);`],
  ['function PatientImportInList(list,row) {',
    `function PatientImportInList(list,row) {
  if (list.store === 'patientNotes' && list.calendarSeries) return he(row.seriesId) === list.calendarSeries;`],
  ['async putPatientNoteForUser(o,a){PatientClinicalGuard(o);',
    'async putPatientNoteForUser(o,a){PatientClinicalGuard(o);if(CalendarNoteStages.has(a))return CalendarCommitNote(CalendarNoteStages.get(a),plan=>PatientImportDatabase(o,plan,r));'],
  ['async putPatientNoteForUser(u,f){PatientClinicalGuard(u);',
    'async putPatientNoteForUser(u,f){PatientClinicalGuard(u);if(CalendarNoteStages.has(f))CalendarValidateMemoryNote(CalendarNoteStages.get(f),s(u));'],
  ['const revision = Number.isSafeInteger(stored.rev) && stored.rev >= 0 ? stored.rev : 0;',
    `let externalNote = null;
    if (stored.patientId === jt && (Object.hasOwn(next,'externalName') || next.baseNote)) {
      externalNote = await Ft(stored,{strict:true}); assertSession();
      CalendarCheckName(next,externalNote.externalName);
      CalendarCheckName(next.baseNote,externalNote.externalName);
    }
    const calendarRemoval = remove && next.seriesId ? await CalendarPrepareRemoval(next, stored, assertSession) : null;
    assertSession();
    const revision = Number.isSafeInteger(stored.rev) && stored.rev >= 0 ? stored.rev : 0;`],
  [`const current = await Ft(stored);
      assertSession();
      if (!Bnp_takSamoWidoczna(current, next.baseNote,`,
    `const current = externalNote || await Ft(stored);
      assertSession();
      if (!Bnp_takSamoWidoczna(current, next.baseNote,`],
  ['    const careNote = await Ft(stored); assertSession();',
    `    const careNote = externalNote || await Ft(stored, calendarRemoval ? {strict:true} : null); assertSession();
    if (calendarRemoval && careNote.careContext) throw CalendarSeriesError();`],
  ['const guard = { token: VildaExistingNoteUpdateToken, beforeCommit: assertSession, account, adapter };',
    'const guard = { token: VildaExistingNoteUpdateToken, beforeCommit: assertSession, account, adapter, calendarRemoval };'],
  ['if(Qwg)Qwg.beforeCommit();await (Qwg?Qwg.adapter:I()).removePatientNoteForUser(Qwg?Qwg.account:b,PatientClinicalWriteValue(Qwg?Qwg.account:b,t));',
    `if(Qwg?.calendarRemoval && Qwg.adapter.__vildaProtectedAdapter !== true) {
  const plan=Qwg.calendarRemoval;
  const now=new Date().toISOString();
  const tomb={id:t,deletedAtISO:Qd2&&Qd2>now?Qd2:now,rev:Qd5};
  plan.rows[1].after=tomb;
  await CalendarCommitNote(plan, value => Qwg.adapter.commitPatientImportForUser(Qwg.account,value));
  Qwg.beforeCommit();
  qr({id:t,patientId:e,action:"delete",deletedAtISO:tomb.deletedAtISO});
  try { if(yt && v.VildaSync?.syncPush) Promise.resolve(v.VildaSync.syncPush()).catch(function(){}); }
  catch(error) { PatientClinicalRethrow(error); }
  return PatientClinicalWriteValue(PatientClinicalOperationAccount,true);
}
if(Qwg)Qwg.beforeCommit();await (Qwg?Qwg.adapter:I()).removePatientNoteForUser(Qwg?Qwg.account:b,PatientClinicalWriteValue(Qwg?Qwg.account:b,t));`],
];
function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected calendar note vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const old = reverse ? after : before, replacement = reverse ? before : after;
    if (source.split(old).length !== 2) throw new Error('Unexpected calendar note vault hook: ' + old.slice(0, 75));
    source = source.replace(old, () => replacement);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected calendar note vault output ' + hash(source));
  return source;
}
export function restoreCalendarNoteBaseline(source) {
  source = restoreMeasurementHistoryBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyCalendarNoteDelta(source) { return applyMeasurementHistoryDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyCalendarNoteDelta(restoreCalendarNoteBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the calendar note vault with --write');
}
