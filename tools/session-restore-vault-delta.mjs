import { readFileSync } from 'node:fs';
import { transformSource } from './source-byte-delta.mjs';
import { applyTempoGhCopyVaultDelta, restoreTempoGhCopyVaultBaseline } from './tempo-gh-kopia-vault-delta.mjs';
import { applyIntakeCopyVaultDelta, restoreIntakeCopyVaultBaseline } from './intake-copy-correction-vault-delta.mjs';
import { applyBoneAgeWriteVaultDelta, restoreBoneAgeWriteVaultBaseline } from './wiek-kostny-zapis-vault-delta.mjs';
import { applyMeasurementPairVaultDelta, restoreMeasurementPairVaultBaseline } from './para-pomiaru-vault-delta.mjs';
import { applyMeasurementAgeDayVaultDelta, restoreMeasurementAgeDayVaultBaseline } from './measurement-age-day-vault-delta.mjs';
import { applyDeletionTraceVaultDelta, restoreDeletionTraceVaultBaseline } from './slad-usuniecia-vault-delta.mjs';
import { applyTreatmentPointVaultDelta, restoreTreatmentPointVaultBaseline } from './gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { applyMeasurementTwoWindowsVaultDelta, restoreMeasurementTwoWindowsVaultBaseline } from './measurement-two-windows-vault-delta.mjs';
import { applyMatchingCopyVaultDelta, restoreMatchingCopyVaultBaseline } from './zgodna-kopia-vault-delta.mjs';
import { applyMeasurementMergeVaultDelta, restoreMeasurementMergeVaultBaseline } from './laczenie-pomiarow-vault-delta.mjs';
import { applyBoneAgeReadVaultDelta, restoreBoneAgeReadVaultBaseline } from './wiek-kostny-odczyt-vault-delta.mjs';
import { applyGhVisitCorrectionVaultDelta, restoreGhVisitCorrectionVaultBaseline } from './gh-korekta-wizyty-vault-delta.mjs';
import { applyGrowthRecoveryVaultDelta, restoreGrowthRecoveryVaultBaseline } from './growth-recovery-vault-delta.mjs';
import { applyRecoveryWaitVaultDelta, restoreRecoveryWaitVaultBaseline } from './recovery-wait-vault-delta.mjs';
import { applyCardReadPlanVaultDelta, restoreCardReadPlanVaultBaseline } from './odczyt-plan-vault-delta.mjs';

// Keep the pre-fix session functions byte-exact for the historical vault checks.
// The current implementation is reviewed in the readable fragment.
const previous = [
  "function Ae(){try{if(!v.sessionStorage||!B||!b)return;const t=L(),e={v:2,userId:b,label:st,keyB64:t.bytesToBase64(B),savedAtISO:new Date().toISOString(),expiresAtISO:new Date(Date.now()+Ea()).toISOString()};v.sessionStorage.setItem(wn,JSON.stringify(QrContinuitySessionRecord(e)))}catch{}}",
  "function Ta(t){if(!T())return!1;const e=Date.now();return!t&&e-Xn<wa?!1:(Xn=e,Ae(),!0)}",
  "function ke(){try{v.sessionStorage&&v.sessionStorage.removeItem(wn)}catch{}}",
  "async function Qe(t){const e=!!(t&&t.ephemeral)||yt;if(!ot||!B){it=null;return}try{const n=L();if(e||!b){it=new Uint8Array(B);return}const Bmk_u=b,r=await I().getUserMeta(Bmk_u);if(!r){it=new Uint8Array(B);return}const o=r.encryptedSisByMaster;if(o&&typeof o.iv==\"string\"&&typeof o.data==\"string\")try{const i=await n.decryptBytes(ot,o.iv,o.data),c=new Uint8Array(i);if(c.length===B.length){it=c;return}}catch{}const a=new Uint8Array(B),s=await n.encryptBytes(ot,a);let Bmk_s=null;if(await Bmk_zmien(Bmk_u,function(Bmk_r){if(!Bmk_r)return null;const x=Bmk_r.encryptedSisByMaster;if(x&&typeof x.iv==\"string\"&&typeof x.data==\"string\"&&!Bmk_tenSamSis(Bmk_r,r)){Bmk_s=x;return null}const y=Object.assign({},Bmk_r,{encryptedSisByMaster:{iv:n.bytesToBase64(s.iv),data:n.bytesToBase64(s.data)}});return typeof y.bundleSchemaVersion!=\"number\"&&(y.bundleSchemaVersion=1),y})){it=a;return}if(Bmk_s){const i=await n.decryptBytes(ot,Bmk_s.iv,Bmk_s.data),c=new Uint8Array(i);if(c.length===B.length){it=c;return}}it=null}catch{it=null}}",
  "async function _a(){try{if(!v.sessionStorage||T())return!1;const t=v.sessionStorage.getItem(wn);if(!t)return Bkr_startu=Bkr_bezSesji(),!1;const e=JSON.parse(t);if(!e||e.v!==2||typeof e.userId!=\"string\"||typeof e.keyB64!=\"string\"||e.expiresAtISO&&new Date(e.expiresAtISO).getTime()<Date.now())return Bkr_startu=Bkr_wygaslyZapis(e),ke(),Bpt_sprzatnij(),!1;let n=!1;try{n=!!(v.sessionStorage&&v.sessionStorage.getItem(gn))}catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);}if(n&&Pe(!0),!await I().getUserMeta(e.userId)&&!n)return Bkr_usunietaSesja(e.userId),ke(),Bpt_sprzatnij(),!1;const o=L(),a=o.base64ToBytes(e.keyB64);ot=await o.importMasterKeyFromBytes(a),B=new Uint8Array(a),b=e.userId,st=e.label||(await I().getRegistryEntry(e.userId)||{}).label||qt,Wt=null;try{lt=await pn(e.userId)}catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);lt=gt}return Pn(),await An(),await Qe({ephemeral:n}),Buk_instalacja(e.userId,a,\"user-removed-elsewhere\"),QrContinuityRestoreSeed(e,n),await SyncEpochDiscover(),Ae(),He(\"restore\"),!0}catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);return ke(),!1}}"
].join('');
const current = '\n' + readFileSync(new URL('./session-restore-vault.fragment.txt', import.meta.url), 'utf8');
const layer = {
  baseSHA256: 'bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29',
  integratedSHA256: 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05',
  changes: [
    { offset: 76050, before: previous, after: current },
    { offset: 83121, before: "function kn(t){const Bkr_u=b;", after: "function kn(t){activeLoginId=null;const Bkr_u=b;" }
  ]
};

export function restoreSessionRestoreVaultBaseline(source) {
  source = restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
    restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(source)))))))));
  source = restoreMeasurementAgeDayVaultBaseline(source);
  source = restoreMatchingCopyVaultBaseline(source);
  source = restoreBoneAgeWriteVaultBaseline(restoreMeasurementPairVaultBaseline(source));
  source = restoreTempoGhCopyVaultBaseline(restoreIntakeCopyVaultBaseline(source));
  return source.includes('function restoreOwnsSession(') ? transformSource(source, true, layer) : source;
}

export function applySessionRestoreVaultDelta(source) {
  source = applyIntakeCopyVaultDelta(applyTempoGhCopyVaultDelta(transformSource(source, false, layer)));
  source = applyMeasurementPairVaultDelta(applyBoneAgeWriteVaultDelta(source));
  source = applyMeasurementAgeDayVaultDelta(applyMatchingCopyVaultDelta(source));
  source = applyBoneAgeReadVaultDelta(applyCardReadPlanVaultDelta(applyMeasurementMergeVaultDelta(source)));
  source = applyTreatmentPointVaultDelta(applyDeletionTraceVaultDelta(applyMeasurementTwoWindowsVaultDelta(applyGhVisitCorrectionVaultDelta(source))));
  return applyRecoveryWaitVaultDelta(applyGrowthRecoveryVaultDelta(source));
}
