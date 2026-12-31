(function(){let Bkr_trwa=!1;function Bkr_bu(t){t.preventDefault(),t.returnValue=""}function Bkr_powloka(t){try{const o=window.parent;o&&o.VildaShell&&typeof o.VildaShell.removeUserWaiting=="function"&&o.VildaShell.removeUserWaiting(t)}catch{}}function Bkr_podpowiedz(t){e(n("removeUserWaitHint"),t),Bkr_powloka(t)}function Bkr_tekst(t,o){return o&&t&&typeof t.REMOVE_USER_WAITING_TEXT=="string"?t.REMOVE_USER_WAITING_TEXT:""}function Bkr_czekanie(t){Bkr_trwa=!0;try{window.addEventListener("beforeunload",Bkr_bu)}catch{}let o=null;try{typeof t.onRemoveUserWaiting=="function"&&(o=t.onRemoveUserWaiting(function(i){Bkr_podpowiedz(Bkr_tekst(t,i))}))}catch{}return o}function Bkr_koniec(t){Bkr_trwa=!1;try{window.removeEventListener("beforeunload",Bkr_bu)}catch{}try{typeof t=="function"&&t()}catch{}Bkr_podpowiedz("")}try{window.addEventListener("pagehide",function(t){Bkr_trwa&&!(t&&t.persisted)&&Bkr_powloka("")}),window.addEventListener("pageshow",function(t){if(Bkr_trwa&&t&&t.persisted)try{const o=window.VildaVault;Bkr_podpowiedz(Bkr_tekst(o,!!(o&&typeof o.isRemoveUserWaiting=="function"&&o.isRemoveUserWaiting())))}catch{}})}catch{}function n(t){return document.getElementById(t)}
/* .wiw settings reflect actual native-route availability, including marker
   discovery after reload/cutover. Full protected backups have their own UI. */
var ClinicalBackupOriginalLabels = null;
function ClinicalBackupSettingsAvailability(status) {
  var note = n('backupSectionNote'), description = n('backupFolderDesc'), manual = n('downloadVaultBackupBtn');
  if (!ClinicalBackupOriginalLabels) ClinicalBackupOriginalLabels = {
    note: note && note.textContent, description: description && description.textContent
  };
  var link = n('clinicalWorkspaceBackupLink');
  var unavailable = !!status && status.supported === false;
  if (link) link.hidden = !unavailable;
  if (!unavailable) {
    if (note && ClinicalBackupOriginalLabels.note) note.textContent = ClinicalBackupOriginalLabels.note;
    if (manual && manual.hasAttribute('data-clinical-backup-unavailable')) {
      manual.disabled = false; manual.removeAttribute('data-clinical-backup-unavailable');
    }
    return false;
  }
  for (var id of ['autoBackupEnabledToggle','autoBackupIntervalSelect','autoBackupRunNowBtn','downloadVaultBackupBtn','backupChooseFolderBtn','backupClearFolderBtn']) {
    var control = n(id); if (control) control.disabled = true;
  }
  if (manual) manual.setAttribute('data-clinical-backup-unavailable', '1');
  var toggle = n('autoBackupEnabledToggle'); if (toggle) toggle.checked = false;
  e(n('autoBackupTag'), 'Niedost\u0119pny dla tego zapisu');
  e(n('backupSupportChip'), 'Pe\u0142na kopia dokumentacji');
  e(n('backupFolderTag'), 'Kopie .wiw niedost\u0119pne');
  e(n('backupFolderChip'), 'Kopie .wiw niedost\u0119pne');
  e(n('autoBackupStatus'), status.message); e(n('vaultBackupStatus'), status.message);
  e(note, status.message); e(description, status.message);
  return true;
}
const ct=n("backupSupportChip"),Ie=n("backupFolderChip"),Pe=n("backupFolderTag"),ge=n("backupFolderDesc"),L=n("backupChooseFolderBtn"),U=n("backupClearFolderBtn"),Lt=n("backupHelp"),Bt=n("backupSectionNote");function e(t,o){t&&(t.textContent=o)}function rt(t){e(Pe,"wymaga logowania"),e(Ie,"wymaga logowania"),e(ge,t||"Aby zarz\u0105dza\u0107 folderem kopii zapasowych, zaloguj si\u0119 do swojego konta na ekranie startowym aplikacji."),L&&(L.disabled=!0),U&&(U.style.display="none")}async function me(){const t=window.VildaFileExport,o=window.VildaVault;if(t&&typeof t.getAutoBackupStatus==="function"&&o&&o.isUnlocked()&&ClinicalBackupSettingsAvailability(await t.getAutoBackupStatus()))return;if(!t){e(ct,"Modu\u0142 nieobecny"),rt("Modu\u0142 kopii zapasowych nie zosta\u0142 za\u0142adowany.");return}if(e(ct,t.SUPPORTS_FSA?"Chrome / Edge desktop":"Tylko folder Pobrane"),!t.SUPPORTS_FSA){e(Ie,"Pobrane"),e(Pe,"Pobrane"),e(ge,"W tej przegl\u0105darce nie mo\u017Cna wybra\u0107 w\u0142asnego folderu \u2014 pliki .wiw zawsze trafiaj\u0105 do domy\u015Blnego folderu Pobrane systemu operacyjnego."),L&&(L.disabled=!0),U&&(U.style.display="none");return}if(!o||typeof o.isUnlocked!="function"||!o.isUnlocked()){rt();return}L&&(L.disabled=!1);try{const i=await t.getFolderInfoForCurrentUser();i&&i.hasFolder?(e(Ie,i.folderName||"wybrany folder"),e(Pe,i.folderName||"wybrany folder"),e(ge,"Pliki .wiw po ka\u017Cdym zapisie pacjenta s\u0105 nadpisywane w tym folderze. Folder pami\u0119tany jest lokalnie w tej przegl\u0105darce dla zalogowanego u\u017Cytkownika."),L&&(L.textContent="Zmie\u0144 folder kopii"),U&&(U.style.display="inline-flex")):(e(Ie,"nie wybrany"),e(Pe,"brak"),e(ge,"Aktualnie pliki kopii trafiaj\u0105 do domy\u015Blnego folderu Pobrane. Wybierz dedykowany folder (np. w OneDrive lub na Pulpicie), aby aplikacja sama nadpisywa\u0142a ten sam plik dla ka\u017Cdego pacjenta."),L&&(L.textContent="Wybierz folder kopii"),U&&(U.style.display="none"))}catch(i){e(ge,"Nie uda\u0142o si\u0119 odczyta\u0107 aktualnego folderu kopii: "+(i&&i.message?i.message:i))}}async function mt(){const t=window.VildaFileExport,o=window.VildaVault;if(!(!t||!o||!o.isUnlocked())){L.disabled=!0;try{await t.setFolderForCurrentUser()}catch(i){i&&i.name!=="AbortError"&&e(ge,"Nie uda\u0142o si\u0119 zapisa\u0107 folderu: "+(i&&i.message?i.message:i))}finally{L.disabled=!1,await me()}}}async function kt(){const t=window.VildaFileExport,o=window.VildaVault;if(!(!t||!o||!o.isUnlocked())){U.disabled=!0;try{await t.clearFolderForCurrentUser()}finally{U.disabled=!1,await me()}}}L&&L.addEventListener("click",mt),U&&U.addEventListener("click",kt);const ne=n("autoBackupTag"),M=n("autoBackupEnabledToggle"),W=n("autoBackupIntervalSelect"),R=n("autoBackupRunNowBtn"),J=n("autoBackupStatus");function zt(t){if(!t)return"nigdy";try{const o=Date.now()-new Date(t).getTime();if(!isFinite(o))return t;if(o<6e4)return"przed chwil\u0105";const i=Math.round(o/6e4);if(i<60)return i+" min temu";const d=Math.round(i/60);return d<24?d+" godz. temu":d<36?"1 dzie\u0144 temu":Math.round(d/24)+" dni temu"}catch{return t}}// P-KOPIA-DO-POTWIERDZENIA: whether the server confirmed the data, and what that means for the file.
function cloudBackupText(cloud){
  if(!cloud)return"";
  const when=cloud.confirmedAtISO?"ostatnie potwierdzone wys\u0142anie "+zt(cloud.confirmedAtISO):"brak potwierdzonego wys\u0142ania";
  const file=cloud.hasFolder?"":cloud.state==="missing"?" Dlatego po zapisie pacjenta powstaje kopia plikowa.":" Dop\u00F3ki chmura potwierdza zapis, kopia plikowa po zapisie pacjenta jest zwykle pomijana.";
  const reason=cloud.refused?"serwer nie przyj\u0105\u0142 zmian (sprawd\u017A plan PRO), ":cloud.state==="waiting"?"ostatnie zmiany czekaj\u0105 na potwierdzenie, ":cloud.state==="missing"&&cloud.unsentSinceISO?"cz\u0119\u015B\u0107 zmian nie zosta\u0142a potwierdzona, ":"";
  return" \u00B7 Chmura: "+reason+when+"."+file;
}
// P-KLUCZ-OPISY: a missing or outdated account file, and a file that needs the previous key.
const accountFileAdvice=n("accountFileAdvice"),accountFileAdviceText=n("accountFileAdviceText"),accountFileAdviceBtn=n("accountFileAdviceBtn");
const accountFileAdviceTexts={
  "key-changed":"\u26A0\uFE0F Ostatnia zapisana tu kopia mog\u0142a powsta\u0107 przed zmian\u0105 klucza odzyskiwania. Zapisz now\u0105 kopi\u0119. Poprzedni klucz zachowaj do starszych plik\u00F3w.",
  "no-file":"\u26A0\uFE0F Na tym urz\u0105dzeniu nie ma informacji o zapisanej kopii konta. Zapisz kopi\u0119 i trzymaj j\u0105 poza tym urz\u0105dzeniem.",
  "old-file":"\u26A0\uFE0F Ostatnia kopia konta ma ponad 7 dni, a od tego czasu zapisano zmiany u pacjent\u00F3w. Zapisz now\u0105 kopi\u0119.",
  "cloud-only-copy":"Dane s\u0105 w chmurze, ale na tym urz\u0105dzeniu nie ma informacji o pliku kopii konta. Klucz odzyskiwania nie otworzy danych z chmury. Otworzy plik kopii, je\u015Bli go zapiszesz.",
};
let accountFileAdviceRun=0;
async function refreshAccountFileAdvice(){
  const run=++accountFileAdviceRun,vault=window.VildaVault,api=window.VildaFileExport;
  if(!accountFileAdvice)return;
  if(!vault?.isUnlocked?.()||typeof api?.getAccountFileAdvice!="function"){accountFileAdvice.hidden=true;return;}
  let kind,text;
  try{kind=await api.getAccountFileAdvice();text=accountFileAdviceTexts[kind];}
  catch{text="Nie uda\u0142o si\u0119 sprawdzi\u0107, czy na tym urz\u0105dzeniu jest \u015Bwie\u017Ca kopia konta.";}
  if(run!==accountFileAdviceRun)return;
  accountFileAdvice.hidden=!text||!vault.isUnlocked();
  e(accountFileAdviceText,text||"");
}
async function saveAccountFile(button,status){
  const label=button.textContent;button.disabled=true;button.textContent="Zapisuj\u0119...";
  try{const saved=await window.VildaFileExport.exportVaultBackupToFile();const file=saved.filename||"plik";e(status,saved.method==="fsa"?"\u2713 Zapisano kopi\u0119: "+file+" w wybranym folderze.":"Przekazano kopi\u0119 do pobrania: "+file+". Sprawd\u017A, czy plik zosta\u0142 zapisany.");}
  catch(error){e(status,"Nie uda\u0142o si\u0119 zapisa\u0107 kopii: "+(error?.message||error));}
  finally{button.disabled=false;button.textContent=label;void refreshAccountFileAdvice();void re();}
}
accountFileAdviceBtn?.addEventListener("click",()=>saveAccountFile(accountFileAdviceBtn,n("vaultBackupStatus")));
window.VildaVault?.onUnlock?.(refreshAccountFileAdvice);window.VildaVault?.onLock?.(refreshAccountFileAdvice);
window.VildaFileExport?.onExport?.(()=>setTimeout(refreshAccountFileAdvice,300)); // After the date is saved.
n("settings-section-backup")?.addEventListener("toggle",refreshAccountFileAdvice);
setTimeout(refreshAccountFileAdvice,300);setTimeout(refreshAccountFileAdvice,1600);
// The app shell keeps this page alive while hidden, and other pages also save copies.
function refreshOnReturn(){void refreshAccountFileAdvice();void re();}
if(typeof IntersectionObserver==="function")new IntersectionObserver(entries=>{if(entries.at(-1).isIntersecting)refreshOnReturn();}).observe(document.body);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshOnReturn();});
async function re(){const t=window.VildaFileExport,o=window.VildaVault;if(!t||!o){ne&&e(ne,"Brak modu\u0142u"),M&&(M.disabled=!0),W&&(W.disabled=!0),R&&(R.disabled=!0),e(J,"Modu\u0142 kopii zapasowych nie zosta\u0142 za\u0142adowany.");return}if(!o.isUnlocked()){ne&&e(ne,"wymaga logowania"),M&&(M.disabled=!0),W&&(W.disabled=!0),R&&(R.disabled=!0),e(J,"Aby zarz\u0105dza\u0107 auto-backupem, zaloguj si\u0119 na ekranie startowym aplikacji.");return}try{const i=await t.getAutoBackupStatus();if(!i){ne&&e(ne,"niedost\u0119pne");return}if(ClinicalBackupSettingsAvailability(i))return;M&&(M.disabled=!1,M.checked=!!i.enabled),W&&(W.disabled=!1,W.value=String(i.intervalMin)),R&&(R.disabled=!1),ne&&e(ne,i.enabled?"W\u0142\u0105czony":"Wy\u0142\u0105czony");const manual=Date.parse(i.accountFileAtISO)>(Date.parse(i.lastBackupAtISO)||0),lastFile=manual?i.accountFileAtISO:i.lastBackupAtISO,lastName=manual?i.accountFileName:i.lastBackupFilename,d=lastFile?"Ostatni backup: "+zt(lastFile)+(lastName?" \xB7 plik: "+lastName:""):"Ostatni backup: brak informacji na tym urz\u0105dzeniu",cloudSkips=i.cloud&&!i.cloud.hasFolder&&i.cloud.state!=="missing",u=cloudSkips||!i.enabled?"":i.nextDueMs>0?" \xB7 nast\u0119pny mo\u017Cliwy za "+Math.ceil(i.nextDueMs/6e4)+" min":" \xB7 gotowy do wykonania przy najbli\u017Cszym zapisie pacjenta";e(J,d+u+(i.enabled?cloudBackupText(i.cloud):""))}catch(i){e(J,"B\u0142\u0105d odczytu statusu: "+(i&&i.message?i.message:i))}}M&&M.addEventListener("change",async function(){const t=window.VildaFileExport;if(t)try{await t.setAutoBackupEnabled(M.checked),await re()}catch(o){e(J,"B\u0142\u0105d: "+(o&&o.message?o.message:o))}}),W&&W.addEventListener("change",async function(){const t=window.VildaFileExport;if(t)try{const o=parseInt(W.value,10);await t.setAutoBackupInterval(o),await re()}catch(o){e(J,"B\u0142\u0105d: "+(o&&o.message?o.message:o))}}),R&&R.addEventListener("click",async function(){const t=window.VildaFileExport;if(!t)return;R.disabled=!0;const o=R.textContent;R.textContent="Wykonywanie...";try{const i=await t.tryAutoVaultBackup({force:!0});i&&i.skipped?e(J,i.message||"Pomini\u0119te: "+(i.reason||"")):e(J,"\u2713 Backup wykonany: "+(i.filename||"plik")+(i.method==="fsa"?" w wybranym folderze.":" w folderze Pobrane."))}catch(i){e(J,"B\u0142\u0105d: "+(i&&i.message?i.message:i))}finally{const d=J&&J.textContent,u=window.VildaVault&&window.VildaVault.getCurrentUser();R.disabled=!1,R.textContent=o,await re();const k=window.VildaVault&&window.VildaVault.getCurrentUser();if(d&&u&&k&&u.userId===k.userId)e(J,d)}});function ht(){const t=window.VildaVault;if(t)try{typeof t.onUnlock=="function"&&t.onUnlock(re),typeof t.onLock=="function"&&t.onLock(re)}catch{}}ht(),setTimeout(re,250),setTimeout(re,1500),(function(){const t=n("cloudOnlySection"),o=n("cloudOnlyToggle"),i=n("cloudOnlyStatusTag"),d=n("cloudOnlyStatus"),u=n("cloudOnlyApplyHint"),k=n("cloudOnlyIdleRow"),B=n("cloudOnlyIdleSelect");let v=null;function S(w){const z=typeof w=="string"?w==="cloud-only":typeof w=="boolean"?w:o&&o.checked;if(k&&(k.style.display=z?"":"none"),B&&window.VildaAuthUI&&typeof window.VildaAuthUI.getCloudOnlyIdlePref=="function"){const h=window.VildaAuthUI.getCloudOnlyIdlePref(),A=window.VildaVault&&typeof window.VildaVault.CLOUD_ONLY_IDLE_LOCK_MS=="number"?window.VildaVault.CLOUD_ONLY_IDLE_LOCK_MS:6e5;B.value=String(h||A)}}B&&B.addEventListener("change",function(){const w=parseInt(B.value,10);try{window.VildaAuthUI&&typeof window.VildaAuthUI.setCloudOnlyIdlePref=="function"&&window.VildaAuthUI.setCloudOnlyIdlePref(w)}catch{}});async function I(){const w=window.VildaVault;if(!t||!o)return;if(!w||typeof w.getStorageMode!="function"||!w.isUnlocked||!w.isUnlocked()){t.style.display="none";return}t.style.display="";const z=w.getCurrentUser();if(!z){t.style.display="none";return}let h="local";try{h=await w.getStorageMode(z.userId)}catch{}v=h,o.checked=h==="cloud-only",i&&(i.textContent=h==="cloud-only"?"W\u0142\u0105czony":"Wy\u0142\u0105czony",i.style.background=h==="cloud-only"?"rgba(0,131,141,0.12)":"",i.style.color=h==="cloud-only"?"#00838d":""),u&&(u.style.display="none"),S(h)}o&&o.addEventListener("change",async function(){const w=window.VildaVault;if(!w||typeof w.setStorageMode!="function"||!w.isUnlocked())return;const z=w.getCurrentUser();if(!z)return;const h=o.checked?"cloud-only":"local";if(h==="cloud-only"){if(window.VildaProAccess?.hasAccess?.()!==true){o.checked=!1,d&&(d.style.color="#b45309",d.textContent="\u26A0\uFE0F Tryb chmurowy wymaga aktywnego planu PRO. Zobacz Subskrypcja.",setTimeout(function(){d&&(d.style.color="",d.textContent="Wymaga aktywnej synchronizacji PRO oraz internetu przy ka\u017Cdym logowaniu.")},6e3));return}if(!(function(){try{return localStorage.getItem("vilda-sync-enabled-v1")==="true"}catch{return!1}})()){o.checked=!1,d&&(d.style.color="#b45309",d.textContent="\u26A0\uFE0F W\u0142\u0105cz najpierw synchronizacj\u0119 (sekcja powy\u017Cej) \u2014 tryb chmurowy wymaga aktywnej synchronizacji PRO.",setTimeout(function(){d&&(d.style.color="",d.textContent="Wymaga aktywnej synchronizacji PRO oraz internetu przy ka\u017Cdym logowaniu.")},6e3));return}typeof navigator<"u"&&navigator.onLine===!1&&d&&(d.style.color="#b45309",d.textContent="\u26A0\uFE0F Jeste\u015B offline. Tryb chmurowy ustawiony, ale wymaga internetu przy nast\u0119pnym logowaniu.",setTimeout(function(){d&&(d.style.color="",d.textContent="Wymaga aktywnej synchronizacji PRO oraz internetu przy ka\u017Cdym logowaniu.")},6e3))}try{try{var uiIntent=window.VildaUiIntents;if(uiIntent&&uiIntent.version===1&&typeof uiIntent.clear==="function")uiIntent.clear()}catch{}await w.setStorageMode(z.userId,h),i&&(i.textContent=h==="cloud-only"?"W\u0142\u0105czony":"Wy\u0142\u0105czony",i.style.background=h==="cloud-only"?"rgba(0,131,141,0.12)":"",i.style.color=h==="cloud-only"?"#00838d":""),u&&h!==v?u.style.display="":u&&(u.style.display="none"),S(h)}catch(A){console.error("[ustawienia] setStorageMode failed:",A),o.checked=!o.checked}});try{const w=window.VildaVault;w&&typeof w.onUnlock=="function"&&w.onUnlock(I),w&&typeof w.onLock=="function"&&w.onLock(I)}catch{}setTimeout(I,250),setTimeout(I,1500)})(),(function(){const t="vilda-sync-enabled-v1",o=n("syncEnabledChip"),i=n("syncLastSyncChip"),d=n("syncToggleTag"),u=n("syncEnabledToggle"),k=n("syncToggleStatus"),B=n("syncStatusTag"),v=n("syncNowBtn"),S=n("syncPullBtn"),I=n("syncStatusNote"),Nw=n("syncStaleWarning"),Zc=n("syncClockSkewWarning"),w=n("syncClearStateBtn"),z=n("syncDeleteSlotBtn"),h=n("syncSlotTag"),A=n("syncSlotStatus"),T=n("accountSlotIdText"),m=n("accountSlotIdCopyBtn"),C=n("accountSlotIdStatus"),X=n("realtimeStatusTag"),Me=n("realtimeStatusDesc"),V=n("exportAllDataBtn"),Z=n("exportAllDataStatus"),We=n("auditLogTag"),je=n("auditLogList"),Fe=n("auditLogRefreshBtn"),Qe=n("auditLogExportBtn"),Ze=n("auditLogClearBtn"),ae=n("auditLogStatus"),jt={"patient.view":"Otwarcie karty pacjenta","note.create":"Utworzenie notatki","note.edit":"Edycja notatki","note.delete":"Usuni\u0119cie notatki","export.all":"Eksport wszystkich danych","snapshot.trash":"Usuni\u0119cie zapisu do kosza","snapshot.restore":"Przywr\xF3cenie zapisu z kosza",unlock:"Odblokowanie sejfu","sync.error":"B\u0142\u0105d synchronizacji","sync.push.ok":"Udana wysy\u0142ka do chmury"};async function Ke(){const a=window.VildaAuditLog;if(!a||!window.VildaVault||!window.VildaVault.isUnlocked||!window.VildaVault.isUnlocked()){je&&(je.textContent="Zaloguj si\u0119, aby zobaczy\u0107 dziennik."),We&&e(We,"\u2014"),[Fe,Qe,Ze].forEach(function(s){s&&(s.disabled=!0)});return}const wylaczony=typeof a.isOff=="function"&&a.isOff();[Fe,Qe,Ze].forEach(function(s){s&&(s.disabled=wylaczony)});if(wylaczony){We&&e(We,"wy\u0142\u0105czony"),je&&(je.textContent="Sesja jednorazowa nie zapisuje dziennika na tym komputerze.");return}try{const s=await a.verify();We&&e(We,s.ok?"\u2713 sp\xF3jny ("+s.count+")":"\u26A0 naruszony @"+s.brokenAt);const c=await a.list(50);if(!je)return;if(!c.length){je.textContent="Brak zdarze\u0144.";return}je.innerHTML="",c.forEach(function(r){const l=new Date(r.ts),f=isNaN(l)?r.ts:l.toLocaleString("pl-PL"),g=jt[r.action]||r.action,b=r.meta&&(r.meta.patientId||r.meta.noteId)?" \xB7 "+(r.meta.patientId?"pac:"+String(r.meta.patientId).slice(0,8):"")+(r.meta.noteId?" not:"+String(r.meta.noteId).slice(0,8):""):"",Qy4=r.meta&&r.meta.code?" \xB7 "+String(r.meta.code).slice(0,40)+(r.meta.httpStatus?" "+r.meta.httpStatus:"")+(r.meta.operation?" ("+String(r.meta.operation).slice(0,12)+")":""):"",x=document.createElement("div");x.style.cssText="padding:3px 0;border-bottom:1px solid #eef3f4;",x.textContent=f+" \u2014 "+g+b+Qy4,je.appendChild(x)})}catch{ae&&e(ae,"\u26A0 B\u0142\u0105d odczytu dziennika.")}}const ft=n("syncBackupCodeReminder"),yt=n("syncBackupCodeReminderLink"),D=n("registerRoamingPasskeyBtn"),He=n("registerRoamingPasskeyTag"),Ce=n("registerRoamingPasskeyStatus"),ee=n("syncShowCodeBtn"),qe=n("syncCodePanel"),K=n("syncCodePwInput"),we=n("syncGenerateCodeBtn"),Ve=n("syncCodeOutput"),H=n("syncCodeText"),Te=n("syncCopyCodeBtn"),wt=n("syncHideCodeBtn"),j=n("syncCodeStatus"),ie=n("syncCodeTag");function Ct(){try{return localStorage.getItem(t)==="true"}catch{return!1}}function at(a){if(!a)return null;const s=typeof a=="string"?new Date(a).getTime():a;if(!s||isNaN(s))return null;const c=Date.now()-s;return c<6e4?"przed chwil\u0105":c<36e5?Math.floor(c/6e4)+" min temu":c<864e5?Math.floor(c/36e5)+" godz. temu":Math.floor(c/864e5)+" dni temu"}function pt(){if(X){var a=null;try{a=window.top&&window.top.VildaRealtime?window.top.VildaRealtime:window.VildaRealtime}catch{a=window.VildaRealtime}var s=a&&typeof a.info=="function"?a.info():null,c="\u2014",r="var(--color-text-secondary)",l=null;if(!s)c="niedost\u0119pne",r="#9aa0a6",l="Modu\u0142 \u0142\u0105czno\u015Bci na \u017Cywo nie jest za\u0142adowany (od\u015Bwie\u017C aplikacj\u0119, aby pobra\u0107 najnowsz\u0105 wersj\u0119).";else if(s.supported===!1)c="brak wsparcia",r="#b45309",l="Ta przegl\u0105darka nie wspiera po\u0142\u0105cze\u0144 na \u017Cywo \u2014 zmiany docieraj\u0105 przez okresowe od\u015Bwie\u017Canie.";else if(s.status==="open"){c="\u25CF po\u0142\u0105czono",r="#0a7d33";var f=at(s.lastChangeAt);l="Aktywne \u2014 zmiany z innych urz\u0105dze\u0144 pojawiaj\u0105 si\u0119 natychmiast."+(f?" Ostatnia zmiana z innego urz\u0105dzenia: "+f+".":"")}else s.status==="connecting"?(c="\u0142\u0105czenie\u2026",r="#b45309",l="Trwa nawi\u0105zywanie po\u0142\u0105czenia na \u017Cywo\u2026"):(c="roz\u0142\u0105czono",r="#b45309",l=s.opens>0?"Po\u0142\u0105czenie chwilowo zerwane \u2014 wznawiam automatycznie. Zmiany w mi\u0119dzyczasie doci\u0105gnie od\u015Bwie\u017Canie.":"Brak po\u0142\u0105czenia na \u017Cywo \u2014 zmiany docieraj\u0105 przez okresowe od\u015Bwie\u017Canie (sprawd\u017A internet / czy zalogowano).");if(s&&s.status!=="open"){var g=[];g.push("pr\xF3by: "+(s.opens||0)),s.lastError&&g.push("b\u0142\u0105d: "+s.lastError),s.leader===!1&&g.push("nie-lider"),s.supported===!1&&g.push("brak WS"),g.length&&(l=(l?l+" ":"")+"["+g.join(", ")+"]")}try{X.textContent=c,X.style.color=r}catch{}if(Me&&l)try{Me.textContent=l}catch{}}}try{pt(),setInterval(pt,2500)}catch{}function Nx(t){if(Nw){if(!t||t.warn!==!0){Nw.hidden=!0,Nw.textContent="";return}const a=t.localStale?"\u26A0 To urz\u0105dzenie nie synchronizowa\u0142o si\u0119 od "+t.localDays+" dni.":"\u26A0 Dane przysz\u0142y z urz\u0105dzenia, kt\u00F3re nie synchronizowa\u0142o si\u0119 od "+t.remoteDays+" dni.";Nw.textContent=a+" Znaczniki usuni\u0119\u0107 \u017Cyj\u0105 "+t.thresholdDays+" dni, wi\u0119c starsze usuni\u0119cia mog\u0142y ju\u017C wygasn\u0105\u0107 \u2014 sprawd\u017A, czy w kalendarzu i na listach nie wr\u00F3ci\u0142y wpisy skasowane na innym urz\u0105dzeniu.",Nw.hidden=!1}}/* G17 (D13): ostrzezenie o rozjezdzie zegarow. Zapala sie tylko przy offsecie DODATNIM,
   czyli gdy nadawca ladunku ma zegar do przodu wzgledem naszego - to jedyny kierunek,
   ktorego nie tlumaczy opoznienie transmisji, i zarazem ten grozny dla nagrobkow.
   Zadnego stanu ani odpytywania: renderujemy to, co przyszlo w rozgloszeniu ze scalania. */
function Zk(t){if(!Zc)return;if(!t||t.warn!==!0||!(t.offsetMs>0)){Zc.hidden=!0,Zc.textContent="";return}var e=Math.round(t.offsetMs/1e3),a=e>=60?Math.round(e/60)+" min":e+" s";Zc.textContent="\u26A0 "+"Zegar innego Twojego urz\u0105dzenia jest o "+a+" do przodu wzgl\u0119dem tego. Przy takim rozje\u017Adzie skasowanie wpisu tam mo\u017Ce wygra\u0107 z p\xF3\u017Aniejsz\u0105 edycj\u0105 tutaj \u2014 w\u0142\u0105cz automatyczne ustawianie czasu w obu urz\u0105dzeniach.",Zc.hidden=!1}
try{document.addEventListener("vilda:sync-clock-skew",function(t){try{Zk(t&&t.detail)}catch{}})}catch{}
async function Ny(){try{const t=window.VildaVault;if(!t||typeof t.getSyncStaleness!="function"||!t.isUnlocked||!t.isUnlocked()){Nx(null);return}Nx(await t.getSyncStaleness())}catch{Nx(null)}}try{document.addEventListener("vilda:sync-stale-device",function(t){try{Nx(t&&t.detail)}catch{}})}catch{}/* P-SYNC-SLAD (diagnostyka 2026-10-07): trwale linie pod nota stanu synchronizacji - ostatnia udana wysylka z tego urzadzenia i ostatni blad synchronizacji (klucze localStorage zapisuje vilda_sync_integration.js). q() je odswieza, ale nie nadpisuje: osobne elementy <p> tworzone dynamicznie pod #syncStatusNote. Qy0 jest czysta (bez DOM, format czasu wzglednego podany jako parametr) - test wycina ja z tego pliku. */function Qy0(a,s,c,pull){
  var push="Ostatnia udana wysy\u0142ka z tego urz\u0105dzenia: "+(a?(c(a)||a)+Qy2(a):"brak zapisu");
  var note=null,historical=false,receipt;
  try{receipt=JSON.parse(pull||"null")}catch{}
  try{
    var failure=JSON.parse(s||"null");
    if(failure&&failure.ts){
      var title="Ostatni b\u0142\u0105d synchronizacji: ",confirmation="";
      if(failure.operation==="pull"&&receipt&&receipt.errorAt===failure.ts&&
          receipt.pullId===failure.pullId&&typeof receipt.at==="string"&&Qy2(receipt.at)){
        historical=true;
        title=failure.pullId?"Rozwi\u0105zany b\u0142\u0105d pobierania: ":"Historia pobierania: ";
        confirmation=(failure.pullId?". P\u00F3\u017Aniejsze pobranie powiod\u0142o si\u0119":
          ". P\u00F3\u017Aniejsze pobranie dla bie\u017C\u0105cego konta powiod\u0142o si\u0119")+Qy2(receipt.at)+".";
      }
      note=title+(c(failure.ts)||failure.ts)+Qy2(failure.ts)+" \u2014 "+(failure.code||"?")+
        (!historical&&failure.httpStatus?" "+failure.httpStatus:"")+(failure.operation?" ("+failure.operation+")":"")+
        (!historical&&failure.message?" \u2014 "+failure.message:"")+(!historical&&failure.resolvedAt?" (potem udana wysy\u0142ka)":"")+confirmation;
    }
  }catch{}
  return {push:push,error:note,historical:historical};
}
function Qy2(a){try{var s=new Date(a);return isNaN(s)?"":" ("+s.toLocaleString("pl-PL")+")"}catch{return""}}function Qy1(){try{var a=null,s=null,pull=null,k="";try{var u=window.VildaVault&&typeof window.VildaVault.getCurrentUser=="function"?window.VildaVault.getCurrentUser():null;k=u&&u.userId?":"+String(u.userId).slice(0,64):""}catch{}try{a=localStorage.getItem("vilda-sync-last-push-ok-v1"+k),s=localStorage.getItem("vilda-sync-last-error-v1"+k),pull=localStorage.getItem("vilda-sync-last-pull-ok-v1"+k)}catch{}var c=Qy0(a,s,at,pull),r=Qy3("syncLastPushNote",""),l=Qy3("syncLastErrorNote"," settings-note-warn");r&&e(r,c.push),l&&(c.error?(e(l,c.error),l.classList.toggle("settings-note-warn",!c.historical),l.hidden=!1):(e(l,""),l.hidden=!0))}catch{}}function Qy3(a,s){var c=n(a);if(c)return c;if(!I||!I.parentNode)return null;c=document.createElement("p"),c.id=a,c.className="settings-inline-note settings-backup-note"+s;var r=a==="syncLastErrorNote"&&n("syncLastPushNote")||I;return r.insertAdjacentElement("afterend",c),c}async function q(){const a=window.VildaSync,s=window.VildaVault;if(!a){e(o,"Brak modu\u0142u"),d&&e(d,"Brak modu\u0142u"),u&&(u.disabled=!0),[v,S,w,z,D].forEach(function(y){y&&(y.disabled=!0)}),e(I,"Modu\u0142 synchronizacji nie jest za\u0142adowany.");return}const c=Ct();if(o&&e(o,c?"W\u0142\u0105czona":"Wy\u0142\u0105czona"),d&&e(d,c?"W\u0142\u0105czona":"Wy\u0142\u0105czona"),u&&(u.disabled=!1,u.checked=c),ft&&(ft.style.display=c?"flex":"none"),!s||!s.isUnlocked()){[v,S,w,z,D].forEach(function(y){y&&(y.disabled=!0)}),ee&&(ee.disabled=!0),te&&(te.disabled=!0),Nx(null),e(I,"Zaloguj si\u0119, aby zarz\u0105dza\u0107 synchronizacj\u0105."),B&&e(B,"wymaga logowania"),h&&e(h,"wymaga logowania"),i&&(i.style.display="none"),T&&e(T,"zaloguj si\u0119, aby zobaczy\u0107"),m&&(m.disabled=!0),V&&(V.disabled=!0),Z&&e(Z,"Zaloguj si\u0119, aby wyeksportowa\u0107 dane.");try{Ke()}catch{}return}V&&(V.disabled=typeof s.exportSyncPayload!="function",Z&&e(Z,typeof s.exportSyncPayload=="function"?"Plik zawiera dane wra\u017Cliwe \u2014 przechowuj bezpiecznie.":"Eksport niedost\u0119pny w tej wersji."));try{Ke()}catch{}if(T)try{const y=typeof s.getSyncMaterial=="function"?await s.getSyncMaterial():null;y&&y.slotId?(e(T,y.slotId),m&&(m.disabled=!1)):(e(T,"niedost\u0119pne na tej stronie"),m&&(m.disabled=!0))}catch{e(T,"niedost\u0119pne"),m&&(m.disabled=!0)}Ny();let r=null;try{r=await a.getSyncStatus()}catch{}const l=r&&r.localEtag?r.localEtag.slice(0,8)+"\u2026":null,f=r&&r.lastSyncAt?r.lastSyncAt:null,g=r&&!!r.registered;B&&e(B,g?"aktywna":"nieaktywna"),h&&e(h,g?"aktywna":"nieaktywna");const b=f?at(f):null;i&&(b?(e(i,"Zsynchronizowano: "+b),i.style.display=""):i.style.display="none");const x=f?"Ostatnia synchronizacja: "+at(f):g?"Konto jest po\u0142\u0105czone z serwerem.":"Synchronizacja nie by\u0142a jeszcze uruchomiona \u2014 w\u0142\u0105cz j\u0105 powy\u017Cej, aby rozpocz\u0105\u0107.";if(e(I,x),Qy1(),[v,w].forEach(function(y){y&&(y.disabled=!c)}),S&&(S.disabled=!1),z&&(z.disabled=!g),ee&&(ee.disabled=!1),te&&(te.disabled=!1),D){const y=typeof s.registerPasskeyForRoaming=="function";D.disabled=!y,He&&e(He,y?"dost\u0119pne":"niewspierane"),y&&typeof s.isPrfSupported=="function"&&s.isPrfSupported().then(function(E){E||(D.disabled=!0,He&&e(He,"niewspierane na tym urz\u0105dzeniu"),e(Ce,"To urz\u0105dzenie/przegl\u0105darka nie obs\u0142uguje logowania biometri\u0105. Skonfiguruj logowanie telefonem na urz\u0105dzeniu, kt\xF3re to wspiera (np. telefon z Face ID/odciskiem)."))}).catch(function(){})}}D&&D.addEventListener("click",async function(){const a=window.VildaVault;if(!a||typeof a.registerPasskeyForRoaming!="function"){e(Ce,"Funkcja niedost\u0119pna w tej wersji.");return}if(!a.isUnlocked||!a.isUnlocked()){e(Ce,"Zaloguj si\u0119, aby skonfigurowa\u0107 logowanie telefonem.");return}const s=D.textContent;D.disabled=!0,D.textContent="Potwierd\u017A na urz\u0105dzeniu\u2026",e(Ce,"");try{const c=await a.registerPasskeyForRoaming();e(Ce,"\u2713 Skonfigurowano logowanie telefonem \u201E"+(c&&c.deviceLabel?c.deviceLabel:"urz\u0105dzenie")+'". Mo\u017Cesz teraz logowa\u0107 si\u0119 nim na wsp\xF3\u0142dzielonym komputerze.')}catch(c){const r=c&&c.code;let l;r==="ESCROW_UPLOAD_FAILED"||r==="ESCROW_UPLOAD_REJECTED"||r==="ESCROW_NO_SYNC"?l="Skonfigurowano lokalnie, ale nie uda\u0142o si\u0119 zapisa\u0107 w chmurze \u2014 sprawd\u017A internet i spr\xF3buj ponownie.":c&&c.name==="NotAllowedError"?l="Rejestracja przerwana lub odrzucona.":l=c&&c.message?c.message:"Nie uda\u0142o si\u0119 skonfigurowa\u0107 logowania telefonem.",e(Ce,l)}finally{D.disabled=!1,D.textContent=s}}),yt&&yt.addEventListener("click",function(a){a.preventDefault();var s=document.getElementById("settings-section-login"),c=document.getElementById("syncCodeCard");s&&(s.open=!0),setTimeout(function(){var r=c||s;r&&r.scrollIntoView({behavior:"smooth",block:"start"})},80)}),u&&u.addEventListener("change",async function(){try{if(u.checked&&window.VildaProAccess?.hasAccess?.()!==true){u.checked=false;e(k,'W\u0142\u0105czenie synchronizacji wymaga potwierdzonego planu PRO.');return;}const a=window.VildaSyncIntegration;a&&typeof a.setSyncEnabled=="function"?a.setSyncEnabled(u.checked):localStorage.setItem(t,u.checked?"true":"false"),window.VildaChrome&&typeof window.VildaChrome.refreshSyncBtn=="function"&&window.VildaChrome.refreshSyncBtn(),e(k,u.checked?"\u2713 Synchronizacja w\u0142\u0105czona. Przy nast\u0119pnym logowaniu dane zostan\u0105 pobrane z serwera.":"Synchronizacja wy\u0142\u0105czona."),await q()}catch(a){e(k,"B\u0142\u0105d: "+(a&&a.message?a.message:a))}}),v&&v.addEventListener("click",async function(){const a=window.VildaSync;if(!a)return;v.disabled=!0;const s=v.textContent;v.textContent="Synchronizuj\u0119\u2026";try{const c=await a.syncFull(),r=c&&c.action?c.action:"ok";e(I,r==="not-registered"?"\u2713 Konto zosta\u0142o w\u0142a\u015Bnie zarejestrowane na serwerze.":r==="up-to-date"?"\u2713 Dane s\u0105 aktualne \u2014 brak zmian do pobrania.":r==="merged"?"\u2713 Dane scalone z serwera i wys\u0142ane.":"\u2713 Synchronizacja zako\u0144czona."),await q()}catch(c){e(I,"B\u0142\u0105d sync: "+(c&&c.message?c.message:c))}finally{v.disabled=!1,v.textContent=s}}),S&&S.addEventListener("click",async function(){const a=window.VildaSync;if(!a)return;S.disabled=!0;const s=S.textContent;S.textContent="Pobieranie\u2026";try{const c=await a.syncPull(),r=c&&c.action?c.action:"ok",l=c&&c.mergeResult;e(I,r==="not-registered"?"\u26A0 Konto nie istnieje jeszcze na serwerze \u2014 uruchom synchronizacj\u0119, aby je utworzy\u0107.":r==="up-to-date"?"\u2713 Masz najnowsz\u0105 wersj\u0119 danych.":r==="merged"&&l?"\u2713 Scalono: +"+l.addedSnapshotCount+" snapshot\xF3w, +"+l.addedPatientCount+" pacjent\xF3w.":"\u2713 Dane pobrane i scalone."),await q()}catch(c){e(I,"B\u0142\u0105d pull: "+(c&&c.message?c.message:c))}finally{S.disabled=!1,S.textContent=s}}),w&&w.addEventListener("click",function(){const a=window.VildaSync;if(!(!a||typeof a.clearSyncState!="function"))try{a.clearSyncState(),window.VildaSyncIntegration?.forgetCloudCopy?.(),e(A,"\u2713 Stan synchronizacji zresetowany. Przy nast\u0119pnym uruchomieniu dane zostan\u0105 ponownie zweryfikowane."),q()}catch(s){e(A,"B\u0142\u0105d: "+(s&&s.message?s.message:s))}}),z&&z.addEventListener("click",async function(){if(!confirm(`Czy na pewno chcesz usun\u0105\u0107 dane synchronizacji z serwera?
Inne urz\u0105dzenia zostan\u0105 od\u0142\u0105czone. Przy nast\u0119pnym uruchomieniu synchronizacji konto zostanie utworzone od nowa.`))return;const a=window.VildaSync;if(!a||typeof a.deleteSyncSlot!="function")return;z.disabled=!0;const s=z.textContent;z.textContent="Usuwanie\u2026";try{await a.deleteSyncSlot(),window.VildaSyncIntegration?.forgetCloudCopy?.(),e(A,"\u2713 Dane synchronizacji usuni\u0119te z serwera. Stan lokalny zresetowany."),await q()}catch(c){e(A,"B\u0142\u0105d: "+(c&&c.message?c.message:c))}finally{z.disabled=!1,z.textContent=s}});const te=n("syncQRScanBtn"),Ye=n("syncQRPanel"),se=n("syncQRVideoWrap"),xe=n("syncQRVideo"),O=n("syncQRManualWrap"),_=n("syncQRTokenInput"),Y=n("syncQRPwInput"),pe=n("syncQRApproveBtn"),p=n("syncQRStatus"),ce=n("syncQRApproveTag"),Ge=n("syncQRPhotoWrap"),gt=n("syncQRPhotoBtn"),Le=n("syncQRPhotoInput");let reviewedQrCode = "", reviewedQrOwner = null, qrReviewRevision = 0, qrRisk = false;
function qrConsent(code) {
  if (code.startsWith("vsc4-qr:")) return "add-device";
  if (/^vsc[34]e-qr:/.test(code)) return "temporary-session";
  return "";
}
function reviewQr(code) {
  qrReviewRevision++;
  reviewedQrCode = code;
  const owner = window.VildaVault?.getCurrentUser?.();
  reviewedQrOwner = owner?.userId || null;
  const consent = qrConsent(code);
  const numer = n("syncQRNumber"), risk = n("syncQRRisk"), accept = n("syncQRRiskAccept");
  if (pe) pe.textContent = consent === "add-device" ? "Zatwierd\u017A: Zapami\u0119taj m\u00F3j profil" :
    consent === "temporary-session" ? "Zatwierd\u017A: Zaloguj jednorazowo" : "Sprawd\u017A kod QR";
  const message = consent === "add-device" ? "Drugie urz\u0105dzenie zapami\u0119ta Tw\u00F3j profil i b\u0119dzie mo\u017Cna logowa\u0107 si\u0119 na nim tak\u017Ce p\u00F3\u017Aniej." :
    consent === "temporary-session" ? "Zezwalasz na jedn\u0105 sesj\u0119. Profil nie zostanie zapami\u0119tany na drugim urz\u0105dzeniu." :
    code ? "Zaktualizuj aplikacj\u0119 na obu urz\u0105dzeniach i wygeneruj nowy kod QR." : "";
  if (p) e(p,consent && owner?.label ? "Konto \u201E" + owner.label + "\u201D. " + message : message);
  if (numer) {
    numer.hidden = true;
    numer.dataset.kod = "";
    if (consent) window.VildaAuthUI?.showQrNumber?.(numer, code, "Czy na drugim ekranie jest ten sam numer? Je\u015Bli nie, nie zatwierdzaj.");
  }
  // Konto bez nowej synchronizacji: komputer dostaje klucze, kt\u00F3rych nie da si\u0119 odebra\u0107 tylko jemu.
  qrRisk = consent === "temporary-session";
  if (risk) risk.hidden = true;
  if (accept) accept.checked = false;
  if (!qrRisk) return;
  const revision = qrReviewRevision;
  Promise.resolve().then(() => window.VildaVault.getSyncEpochStatus()).then(status => status.active === true, () => false).then(safe => {
    if (revision !== qrReviewRevision) return;
    qrRisk = !safe;
    if (risk) risk.hidden = safe;
  });
}
if (_) _.addEventListener("input",function(){reviewQr(_.value.trim())});
if(te){const matchesQR=value=>typeof value==="string"&&/^(vsc1|vsc[34]e?)-qr:/.test(value);let a=function(){return new Promise(function(r){if(window.jsQR){r(window.jsQR);return}var l=!1;const f=document.createElement("script");f.src="jsQR.min.js?v=1";var g=setTimeout(function(){l||(l=!0,r(null))},9e3);f.onload=function(){l||(l=!0,clearTimeout(g),r(window.jsQR||null))},f.onerror=function(){l||(l=!0,clearTimeout(g),r(null))},document.head.appendChild(f)})},s=function(r,l){l&&l.getTracks().forEach(function(f){f.stop()}),se&&(se.style.display="none"),Ge&&(Ge.style.display="none"),O&&(O.style.display=""),_&&(_.value=r),reviewQr(r),Y&&Y.focus()};var Tt=a,Et=s;async function c(r){if(!r)return null;const l=await a();if(!l)return null;const f=URL.createObjectURL(r);try{const g=await new Promise(function(Re,xt){const Je=new Image;Je.onload=function(){Re(Je)},Je.onerror=function(){xt(new Error("img-load"))},Je.src=f}),b=g.naturalWidth||g.width,x=g.naturalHeight||g.height,y=Math.max(b,x)||1,E=y>1600?1600/y:1,P=Math.max(1,Math.round(b*E)),N=Math.max(1,Math.round(x*E)),G=document.createElement("canvas");G.width=P,G.height=N;const Ee=G.getContext("2d");Ee.drawImage(g,0,0,P,N);const it=Ee.getImageData(0,0,P,N),st=l(it.data,it.width,it.height,{inversionAttempts:"attemptBoth"});if(st&&st.data){const Re=st.data;return Re}return null}finally{URL.revokeObjectURL(f)}}gt&&Le&&(gt.addEventListener("click",function(){Le.value="",Le.click()}),Le.addEventListener("change",async function(){const r=Le.files&&Le.files[0]||null;if(!r)return;p&&e(p,"\u{1F50D} Odczytuj\u0119 kod ze zdj\u0119cia\u2026");const revision=++qrReviewRevision;let l=null;try{l=await c(r)}catch{}if(revision!==qrReviewRevision)return;matchesQR(l)?s(l,null):(O&&(O.style.display=""),p&&e(p,"\u26A0 Nie uda\u0142o si\u0119 odczyta\u0107 kodu ze zdj\u0119cia. Zr\xF3b wyra\u017Aniejsze (ca\u0142y kod w kadrze, bez odblasku) albo wpisz kod r\u0119cznie."),_&&_.focus())})),te.addEventListener("click",async function(){if(!Ye)return;Ye.style.display="",te.disabled=!0,p&&e(p,""),ce&&e(ce,""),_&&(_.value=""),reviewQr(""),Y&&(Y.value="");const revision=qrReviewRevision;const r=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);if(Ge&&(Ge.style.display=""),!r){se&&(se.style.display="none"),O&&(O.style.display=""),p&&e(p,"\u2139 Podgl\u0105d kamery na \u017Cywo nie dzia\u0142a w tej aplikacji (PWA). Zr\xF3b zdj\u0119cie kodu QR przyciskiem wy\u017Cej, albo wpisz kod r\u0119cznie.");return}let l;try{l=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:640},height:{ideal:640}}})}catch{if(revision!==qrReviewRevision)return;O&&(O.style.display=""),p&&e(p,"\u26A0 Brak uprawnie\u0144 do kamery. Wpisz kod r\u0119cznie poni\u017Cej."),_&&_.focus();return}function staleCamera(){
  if(revision===qrReviewRevision)return false;
  l.getTracks().forEach(track=>track.stop());
  return true;
}
if(staleCamera())return;xe&&(xe.srcObject=l),se&&(se.style.display=""),O&&(O.style.display="none"),p&&e(p,"\u{1F50D} Skieruj kamer\u0119 na kod QR\u2026");let f=!0;if(typeof BarcodeDetector<"u"){const y=new BarcodeDetector({formats:["qr_code"]});(async function E(){if(staleCamera())return;if(!f||!xe||xe.readyState<2){f&&setTimeout(E,200);return}try{const P=await y.detect(xe);if(staleCamera())return;if(P&&P.length>0){const N=P[0].rawValue||"",G=N;if(matchesQR(G)){f=!1,s(G,l);return}}}catch{}f&&setTimeout(E,250)})();return}const g=await a();if(staleCamera())return;if(!g){l&&l.getTracks().forEach(function(y){y.stop()}),se&&(se.style.display="none"),O&&(O.style.display=""),p&&e(p,"\u26A0 Nie mo\u017Cna za\u0142adowa\u0107 skanera. Wpisz kod r\u0119cznie poni\u017Cej."),_&&_.focus();return}const b=document.createElement("canvas"),x=b.getContext("2d");(function y(){if(!f||staleCamera())return;const E=xe;if(!E||E.readyState<2||E.videoWidth===0){setTimeout(y,200);return}b.width=E.videoWidth,b.height=E.videoHeight,x.drawImage(E,0,0);try{const P=x.getImageData(0,0,b.width,b.height),N=g(P.data,P.width,P.height,{inversionAttempts:"dontInvert"});if(N&&N.data){const G=N.data,Ee=G;if(matchesQR(Ee)){f=!1,s(Ee,l);return}}}catch{}setTimeout(y,250)})()})}pe&&pe.addEventListener("click",async function(){const a=window.VildaVault;if(!a||typeof a.approveQRLogin!="function"){p&&e(p,"\u26A0 Modu\u0142 nie obs\u0142uguje tej funkcji.");return}if(a.qrConsentVersion!==4){p&&e(p,"Zaktualizuj aplikacj\u0119 na obu urz\u0105dzeniach i wygeneruj nowy kod QR.");return}if(!a.isUnlocked()){p&&e(p,"\u26A0 Zaloguj si\u0119 przed zatwierdzeniem kodu QR.");return}let s=_?(_.value||"").trim():"";const c=Y?Y.value:"";if(!s){p&&e(p,"\u26A0 Nieprawid\u0142owy kod QR \u2014 sprawd\u017A czy wklejony tekst jest kompletny.");return}const consent=qrConsent(s);if(s!==reviewedQrCode||!reviewedQrOwner||reviewedQrOwner!==a.getCurrentUser()?.userId||!consent){reviewQr(s);return}if(qrRisk&&!n("syncQRRiskAccept")?.checked){p&&e(p,"\u26A0 Najpierw przeczytaj ostrze\u017Cenie i zaznacz zgod\u0119."),n("syncQRRiskAccept")?.focus();return}if(!c){p&&e(p,"\u26A0 Podaj has\u0142o do konta."),Y&&Y.focus();return}pe.disabled=!0;const r=pe.textContent;pe.textContent="Wysy\u0142am\u2026",p&&e(p,"");const revision=qrReviewRevision;
function sameReview(){return revision===qrReviewRevision && reviewedQrOwner===a.getCurrentUser()?.userId}
try{await a.approveQRLogin(s,c,consent);if(!sameReview())return;p&&e(p,"\u2713 Zatwierdzono! Drugie urz\u0105dzenie mo\u017Ce teraz si\u0119 zalogowa\u0107."),ce&&e(ce,"sukces"),setTimeout(function(){if(!sameReview())return;Ye&&(Ye.style.display="none"),te&&(te.disabled=!1),Y&&(Y.value=""),ce&&e(ce,""),p&&e(p,"")},4e3)}catch(l){if(!sameReview())return;const f=l&&l.message?l.message:String(l),g=l&&l.code==="BAD_PASSWORD"?"\u26A0 Nieprawid\u0142owe has\u0142o.":f.includes("wygas\u0142")||f.includes("nie istnieje")?"\u26A0 Kod QR wygas\u0142 lub ju\u017C by\u0142 u\u017Cyty. Wr\xF3\u0107 na komputer i wygeneruj nowy kod.":"\u26A0 B\u0142\u0105d: "+f;p&&e(p,g),ce&&e(ce,"b\u0142\u0105d")}finally{pe.disabled=!1;const code=_?_.value.trim():"";if(s!==code||reviewedQrOwner!==a.getCurrentUser()?.userId)reviewQr(code);else pe.textContent=r}}),ee&&ee.addEventListener("click",function(){qe&&(qe.style.display="",ee.disabled=!0,K&&(K.value=""),Ve&&(Ve.style.display="none"),H&&(H.value=""),j&&e(j,""),ie&&e(ie,""),K&&K.focus())}),we&&we.addEventListener("click",async function(){const a=window.VildaVault;if(!a||typeof a.exportSyncCode!="function"){j&&e(j,"\u26A0 Modu\u0142 nie obs\u0142uguje tej funkcji.");return}const s=K?K.value:"";if(!s){j&&e(j,"\u26A0 Podaj has\u0142o do konta."),K&&K.focus();return}we.disabled=!0;const c=we.textContent;we.textContent="Generuj\u0119\u2026",j&&e(j,"");try{const r=await a.exportSyncCode(s);H&&(H.value=r),Ve&&(Ve.style.display=""),j&&e(j,"\u2713 Kod wygenerowany. Skopiuj go i przechowaj w bezpiecznym miejscu."),ie&&e(ie,"gotowy")}catch(r){const l=r&&r.message?r.message:String(r),f=l.toLowerCase().includes("nieprawid\u0142ow")||l.toLowerCase().includes("wrong")||l.toLowerCase().includes("invalid")?"\u26A0 Nieprawid\u0142owe has\u0142o.":"\u26A0 B\u0142\u0105d: "+l;j&&e(j,f),ie&&e(ie,"b\u0142\u0105d")}finally{we.disabled=!1,we.textContent=c}}),Te&&Te.addEventListener("click",function(){const a=H?H.value:"";a&&(navigator&&navigator.clipboard&&typeof navigator.clipboard.writeText=="function"?navigator.clipboard.writeText(a).then(function(){const s=Te.textContent;Te.textContent="\u2713 Skopiowano!",setTimeout(function(){Te.textContent=s},2e3)}).catch(function(){j&&e(j,"\u26A0 Nie uda\u0142o si\u0119 skopiowa\u0107 \u2014 zaznacz tekst r\u0119cznie.")}):(H&&H.select(),j&&e(j,"Zaznacz i skopiuj r\u0119cznie (Ctrl+C / \u2318C).")))}),m&&m.addEventListener("click",function(){const a=T?(T.textContent||"").trim():"";if(!a||a.length!==64)return;function s(){const c=m.textContent;m.textContent="\u2713 Skopiowano",setTimeout(function(){m.textContent=c},2e3)}navigator&&navigator.clipboard&&typeof navigator.clipboard.writeText=="function"?navigator.clipboard.writeText(a).then(s).catch(function(){C&&e(C,"\u26A0 Nie uda\u0142o si\u0119 skopiowa\u0107 \u2014 zaznacz r\u0119cznie.")}):C&&e(C,"Zaznacz i skopiuj r\u0119cznie (Ctrl+C / \u2318C).")}),(function(){var a=n("importPatientsBtn");a&&a.addEventListener("click",function(){var s=window.VildaAuthUI;if(s&&typeof s.showImportPatientsFlow=="function")s.showImportPatientsFlow();else try{window.alert("Import pacjent\xF3w chwilowo niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.")}catch{}})})(),V&&V.addEventListener("click",async function(){const a=window.VildaVault;if(!a||typeof a.isUnlocked!="function"||!a.isUnlocked()||typeof a.exportSyncPayload!="function"){Z&&e(Z,"Zaloguj si\u0119, aby wyeksportowa\u0107 dane.");return}const s=V.textContent;V.disabled=!0,V.textContent="Eksportuj\u0119\u2026";try{const c=await a.exportSyncPayload();let r="";try{const y=a.getCurrentUser&&a.getCurrentUser();r=y&&y.label||""}catch{}const l={_meta:{format:"vilda-eksport-danych",version:1,exportedAt:new Date().toISOString(),account:r,note:"Komplet danych konta odszyfrowany lokalnie (RODO art. 20 \u2014 przenoszalno\u015B\u0107). Plik zawiera dane wra\u017Cliwe pacjent\xF3w \u2014 przechowuj bezpiecznie."},dane:c},f=new Blob([JSON.stringify(l,null,2)],{type:"application/json"}),g=URL.createObjectURL(f),b=document.createElement("a"),x=new Date;b.href=g,b.download="vilda_moje_dane_"+x.getFullYear()+String(x.getMonth()+1).padStart(2,"0")+String(x.getDate()).padStart(2,"0")+".json",document.body.appendChild(b),b.click(),setTimeout(function(){try{document.body.removeChild(b),URL.revokeObjectURL(g)}catch{}},1500);try{window.VildaAuditLog&&window.VildaAuditLog.log("export.all",{})}catch{}Z&&e(Z,"\u2713 Wyeksportowano. Plik zawiera dane wra\u017Cliwe \u2014 przechowuj bezpiecznie.")}catch(c){Z&&e(Z,"\u26A0 Nie uda\u0142o si\u0119 wyeksportowa\u0107: "+(c&&c.message?c.message:c))}V.disabled=!1,V.textContent=s}),Fe&&Fe.addEventListener("click",function(){Ke()}),Qe&&Qe.addEventListener("click",async function(){const a=window.VildaAuditLog;if(!(!a||typeof a.exportLog!="function"))try{const s=await a.exportLog(),c=new Blob([JSON.stringify(s,null,2)],{type:"application/json"}),r=URL.createObjectURL(c),l=document.createElement("a"),f=new Date;l.href=r,l.download="vilda_dziennik_dostepu_"+f.getFullYear()+String(f.getMonth()+1).padStart(2,"0")+String(f.getDate()).padStart(2,"0")+".json",document.body.appendChild(l),l.click(),setTimeout(function(){try{document.body.removeChild(l),URL.revokeObjectURL(r)}catch{}},1500),ae&&e(ae,"\u2713 Wyeksportowano dziennik.")}catch{ae&&e(ae,"\u26A0 Nie uda\u0142o si\u0119 wyeksportowa\u0107 dziennika.")}}),Ze&&Ze.addEventListener("click",async function(){if(!window.confirm("Wyczy\u015Bci\u0107 dziennik dost\u0119pu? Tej operacji nie mo\u017Cna cofn\u0105\u0107."))return;const a=window.VildaAuditLog;a&&typeof a.clear=="function"&&await a.clear(),ae&&e(ae,"Dziennik wyczyszczony."),Ke()}),wt&&wt.addEventListener("click",function(){Ve&&(Ve.style.display="none"),qe&&(qe.style.display="none"),K&&(K.value=""),H&&(H.value=""),j&&e(j,""),ie&&e(ie,""),ee&&(ee.disabled=!1)}),document.addEventListener("vilda:sync-status-changed",function(a){const s=a&&a.detail?a.detail:{};(s.state==="ok"||s.state==="error")&&setTimeout(q,300)});function Vt(){const a=window.VildaVault;if(a)try{typeof a.onUnlock=="function"&&a.onUnlock(q),typeof a.onLock=="function"&&a.onLock(q)}catch{}}Vt(),setTimeout(q,300),setTimeout(q,1600)})();const Ue=n("accountUserChip"),ke=n("cpOldInput"),le=n("cpNew1Input"),Ae=n("cpNew2Input"),$=n("changePasswordBtn"),oe=n("changePasswordStatus"),ze=n("regenRecoveryBtn"),recoveryPassword=n("regenRecoveryPassword"),$e=n("regenRecoveryResult"),De=n("regenRecoveryStatus"),de=n("revokeDevicesBtn"),he=n("revokeDevicesPwInput"),Xe=n("revokeDevicesResult"),be=n("revokeDevicesStatus"),ue=n("trustDeviceToggle"),et=n("trustDeviceStatus"),Oe=n("removeUserPwInput"),ve=n("removeUserBtn"),_e=n("removeUserStatus");const temporaryCredentialText="Has\u0142o i klucz odzyskiwania zmienisz po zalogowaniu do w\u0142asnego profilu.";
function hideRecoveryResult(){if($e){$e.textContent="";$e.style.display="none";}}
function clearCredentialFields(){if(oe?.textContent===temporaryCredentialText)e(oe,"");for(const field of [ke,le,Ae,recoveryPassword])if(field)field.value="";hideRecoveryResult();if(De)e(De,"");clearKeyCheck();}
// P-KLUCZ-OPISY: compares a written key with this device without logging in or changing anything.
const checkKeyInput=n("checkRecoveryKeyInput"),checkKeyBtn=n("checkRecoveryKeyBtn"),checkKeyStatus=n("checkRecoveryKeyStatus"),newKeyBackupBtn=n("regenRecoveryBackupBtn"),newKeyBackup=n("regenRecoveryBackup");
const checkKeyHint=checkKeyStatus?.textContent;
let keyCheckRun=0;
function clearKeyCheck(){keyCheckRun++;if(checkKeyInput)checkKeyInput.value="";if(checkKeyStatus)e(checkKeyStatus,checkKeyHint);if(newKeyBackup)newKeyBackup.hidden=true;}
checkKeyBtn?.addEventListener("click",async()=>{
  const vault=window.VildaVault,key=checkKeyInput.value.trim();
  if(!vault?.isUnlocked()){e(checkKeyStatus,"Zaloguj si\u0119, aby sprawdzi\u0107 klucz.");return;}
  if(!window.VildaCrypto?.isValidRecoveryKeyShape(key)){e(checkKeyStatus,"Klucz ma nieprawid\u0142owy format. Powinien mie\u0107 24 znaki w 6 grupach po 4.");checkKeyInput.focus();return;}
  const run=++keyCheckRun;checkKeyInput.value="";checkKeyBtn.disabled=true;e(checkKeyStatus,"Sprawdzam...");
  let text;
  try{
    // The confirmation this returns could authorise a password reset, so it is not kept.
    await vault.confirmCredentialOperation("reset-password",{recoveryKey:key});
    text="\u2713 Klucz pasuje do konta na tym urz\u0105dzeniu.";
  }catch(error){
    text=error?.code==="ACCOUNT_RECOVERY_INVALID"?"Ten klucz nie pasuje do konta na tym urz\u0105dzeniu. Mo\u017Ce otwiera\u0107 starsze pliki kopii albo konto na innym urz\u0105dzeniu, wi\u0119c go nie wyrzucaj. Je\u015Bli nie masz pasuj\u0105cego klucza, wygeneruj tu nowy. Je\u015Bli zapisujesz pliki kopii konta, zapisz potem now\u0105 kopi\u0119."
      :"Nie uda\u0142o si\u0119 sprawdzi\u0107 klucza: "+(error?.message||error);
  }finally{checkKeyBtn.disabled=false;}
  if(run!==keyCheckRun)return;
  e(checkKeyStatus,text);
  if(document.activeElement===document.body)checkKeyBtn.focus(); // A disabled button loses focus.
});
newKeyBackupBtn?.addEventListener("click",()=>saveAccountFile(newKeyBackupBtn,De));
// A problem with the backup note must not stop the key change or hide the new key.
async function changeKeyWithNote(change){
  let started=false;
  const run=()=>{started=true;return change();};
  try{return await window.VildaFileExport.changeRecoveryKey(run);}
  catch(error){if(started||error?.code==="FILE_EXPORT_SESSION_CHANGED")throw error;return run();}
}
// Runs after the new key is on the screen.
async function afterNewRecoveryKey(){
  const api=window.VildaFileExport;
  try{
    const status=await api.getAutoBackupStatus();
    if($e?.textContent&&status&&status.supported!==false&&!status.cloudOnly){
      e(De,"\u2713 Nowy klucz jest powy\u017Cej. Zapisz go, a potem zapisz now\u0105 kopi\u0119 konta. Wcze\u015Bniejsze pliki otwiera tylko poprzedni klucz albo has\u0142o z dnia ich utworzenia.");
      if(newKeyBackup)newKeyBackup.hidden=false;
    }
  }catch{/* The basic message stays. */}
  void refreshAccountFileAdvice();
}
window.VildaVault?.onLock?.(clearCredentialFields);window.VildaVault?.onUnlock?.(clearCredentialFields);
function Gp0(){try{var t=window.VildaPersistence;if(!t||typeof t.readPreferenceRaw!="function")return;var o=t.readPreferenceRaw("PASSWORD_CHANGED_REMOTELY_AT",null);if(!o)return;var i=String(o);try{i=new Date(o).toLocaleString("pl-PL")}catch{i=String(o)}e(oe,"\u26A0 Has\u0142o do konta zosta\u0142o zmienione na innym urz\u0105dzeniu ("+i+"). Na tym urz\u0105dzeniu obowi\u0105zuje ju\u017C nowe has\u0142o. Je\u015Bli to nie by\u0142a Twoja zmiana, u\u017Cyj \u201EWyloguj wszystkie urz\u0105dzenia\u201D."),oe&&oe.classList.add("settings-note-warn");}catch{}}function Ne(){Gp0();const t=window.VildaVault;if(!t||!t.isUnlocked()){Ue&&e(Ue,"wymaga logowania"),[$,ze,ve].forEach(function(i){i&&(i.disabled=!0)}),[ke,le,Ae,Oe,recoveryPassword,checkKeyInput,checkKeyBtn].forEach(function(i){i&&(i.disabled=!0)});return}const o=t.getCurrentUser();Ue&&e(Ue,o&&o.label?o.label:"zalogowany"),[$,ze,ve].forEach(function(i){i&&(i.disabled=Bkr_trwa&&i===ve)}),[ke,le,Ae,Oe,recoveryPassword,checkKeyInput,checkKeyBtn].forEach(function(i){i&&(i.disabled=!1)});if(o&&/^eph[:-]/.test(o.userId)){for(const field of [$,ze,ke,le,Ae,recoveryPassword,checkKeyInput,checkKeyBtn])if(field)field.disabled=true;e(oe,temporaryCredentialText);e(De,temporaryCredentialText);}}if($&&$.addEventListener("click",async function(){const t=window.VildaVault;if(!t||!t.isUnlocked()){e(oe,"Zaloguj si\u0119 przed zmian\u0105 has\u0142a.");return}if(e(oe,""),!ke.value){e(oe,"Wpisz stare has\u0142o.");return}if(le.value.length<8){e(oe,"Nowe has\u0142o musi mie\u0107 minimum 8 znak\xF3w.");return}if(le.value!==Ae.value){e(oe,"Nowe has\u0142a nie s\u0105 takie same.");return}if(le.value===ke.value){e(oe,"Nowe has\u0142o musi by\u0107 inne ni\u017C stare.");return}$.disabled=!0;const o=$.textContent;$.textContent="Zmieniam...";try{await t.changePassword(ke.value,le.value),e(oe,"\u2713 Has\u0142o zmienione dla ca\u0142ego konta. Na pozosta\u0142ych urz\u0105dzeniach zacznie obowi\u0105zywa\u0107 po ich najbli\u017Cszej synchronizacji \u2014 urz\u0105dzenie bez sieci do tego czasu otworzy si\u0119 starym has\u0142em. Uwaga: urz\u0105dzenie z zapami\u0119tan\u0105 sesj\u0105 lub logowaniem biometrycznym nie potrzebuje has\u0142a. \u201EWyloguj wszystkie urz\u0105dzenia\u201D od\u0142\u0105czy je od synchronizacji, ale nie usunie danych, kt\u00F3re ju\u017C ma."),ke.value=le.value=Ae.value=""}catch(i){e(oe,"Nie uda\u0142o si\u0119 zmieni\u0107 has\u0142a: "+(i&&i.message?i.message:i))}finally{$.disabled=!1,$.textContent=o}}),ze&&ze.addEventListener("click",async function(){const t=window.VildaVault;if(!t||!t.isUnlocked()){e(De,"Zaloguj si\u0119 przed regeneracj\u0105.");return}if(!recoveryPassword?.value){e(De,"Wpisz aktualne has\u0142o konta, aby wygenerowa\u0107 nowy klucz odzyskiwania.");recoveryPassword?.focus();return}if(confirm("Wygenerowa\u0107 nowy klucz odzyskiwania dla tego profilu? Stary klucz przestanie otwiera\u0107 konto na tym urz\u0105dzeniu, ale nadal b\u0119dzie potrzebny do wcze\u015Bniejszych plik\u00F3w kopii.")){ze.disabled=!0,e(De,"Generuj\u0119..."),hideRecoveryResult(),clearKeyCheck();try{const password=recoveryPassword.value,o=await changeKeyWithNote(()=>t.regenerateRecoveryKey(password));clearKeyCheck();$e.textContent=o.recoveryKey,$e.style.display="block",e(De,"\u2713 Nowy klucz jest powy\u017Cej. Zapisz go w bezpiecznym miejscu."),void afterNewRecoveryKey()}catch(o){e(De,o?.code==="SESSION_CHANGED"?"Klucz m\u00F3g\u0142 zosta\u0107 zmieniony. Zaloguj si\u0119 has\u0142em i wygeneruj go ponownie.":o?.code==="FILE_EXPORT_SESSION_CHANGED"?"Klucz nie zosta\u0142 zmieniony, bo sesja konta si\u0119 zako\u0144czy\u0142a. Zaloguj si\u0119 i spr\u00F3buj ponownie.":"Nie uda\u0142o si\u0119 wygenerowa\u0107 klucza: "+(o&&o.message?o.message:o))}finally{recoveryPassword.value="";ze.disabled=!1}}}),de&&de.addEventListener("click",async function(){const t=window.VildaVault,o=window.VildaSync;if(!t||!t.isUnlocked()){e(be,"Zaloguj si\u0119 przed t\u0105 operacj\u0105.");return}if(!o||typeof o.revokeAllDevices!="function"){e(be,"\u26A0 Modu\u0142 synchronizacji nie obs\u0142uguje tej funkcji.");return}he&&(he.value=""),e(be,"Nie mo\u017Cna teraz od\u0142\u0105czy\u0107 urz\u0105dze\u0144. Je\u015Bli to urz\u0105dzenie straci\u0142o dost\u0119p do synchronizacji, najpierw powi\u0105\u017C je ponownie w sekcji Synchronizacja.")}),ue){const t=window.VildaAuthUI,o=n("trustDeviceCard"),i=function(){try{const u=window.VildaVault;return!!(u&&typeof u.isCloudOnlyMode=="function"&&u.isCloudOnlyMode())}catch{return!1}},d=function(){const u=!!(t&&typeof t.isTrustedDevice=="function"&&t.isTrustedDevice());ue.checked=u,e(et,u?"\u2713 To urz\u0105dzenie jest zaufane \u2014 blokada dopiero po 7 dniach bezczynno\u015Bci (w obr\u0119bie otwartej karty). Zamkni\u0119cie przegl\u0105darki nadal wylogowuje.":"Blokada po 20 minutach bezczynno\u015Bci \u2014 zalecane, zw\u0142aszcza na sprz\u0119cie wsp\xF3\u0142dzielonym.")};!t||typeof t.setTrustedDevice!="function"?(ue.disabled=!0,e(et,"Ta opcja wymaga nowszej wersji aplikacji.")):i()?(o&&(o.style.opacity="0.55",o.style.pointerEvents="none"),ue.disabled=!0,ue.checked=!1,e(et,'Nieaktywne w trybie chmurowym. Obowi\u0105zuje \u201EAuto-wylogowanie po bezczynno\u015Bci" ustawione w sekcji Synchronizacja \u2014 to ustawienie ma pierwsze\u0144stwo (bezpiecze\u0144stwo na wsp\xF3\u0142dzielonym sprz\u0119cie).')):(d(),ue.addEventListener("change",function(){try{t.setTrustedDevice(ue.checked)}catch{}d()}))}document.addEventListener("vilda:sync-status-changed",function(){setTimeout(Gp0,300)});(function(){var t=n("settings-section-account");t&&t.addEventListener("toggle",Gp0)})();const lt=n("dataSafetyBtn");lt&&lt.addEventListener("click",function(){try{window.VildaDataSafety&&window.VildaDataSafety.open()}catch{}});const dt=n("cryptoStrengthBtn");dt&&dt.addEventListener("click",function(){try{window.VildaCryptoStrength&&window.VildaCryptoStrength.open()}catch{}}),ve&&ve.addEventListener("click",async function(){const t=window.VildaVault;if(!t||!t.isUnlocked()){e(_e,"Zaloguj si\u0119 przed usuni\u0119ciem konta.");return}if(!Oe.value){e(_e,"Wpisz has\u0142o, aby potwierdzi\u0107.");return}if(confirm("UWAGA \u2014 wszystkie dane pacjent\xF3w na tym urz\u0105dzeniu zostan\u0105 nieodwracalnie usuni\u0119te. Kontynuowa\u0107?")){ve.disabled=!0,e(_e,"Usuwam...");const Bkr_w=Bkr_czekanie(t);try{const o=t.getCurrentUser();await t.removeUser(o.userId,Oe.value),Bkr_koniec(Bkr_w),window.location.replace("index.html")}catch(o){Bkr_koniec(Bkr_w),e(_e,"Nie uda\u0142o si\u0119 usun\u0105\u0107 konta: "+(o&&o.message?o.message:o)),ve.disabled=!1}}});const Se=n("passkeyList"),F=n("addPasskeyBtn"),Q=n("passkeyStatus"),tt=n("bioAutoTriggerRow"),Be=n("bioAutoTriggerToggle"),ut=n("bioAutoTriggerLabel");function nt(t,o){if(!tt)return;if(!t||!o||!window.VildaAuthUI||typeof window.VildaAuthUI.getBiometricAutoTrigger!="function"){tt.style.display="none";return}tt.style.display="",ut&&typeof window.VildaAuthUI.getBiometricLabel=="function"&&(ut.textContent=window.VildaAuthUI.getBiometricLabel());const i=window.VildaAuthUI.getBiometricAutoTrigger(t.userId);Be&&(Be.checked=i==="on")}Be&&Be.addEventListener("change",function(){const t=window.VildaVault;if(!t||!t.isUnlocked()||!window.VildaAuthUI)return;const o=t.getCurrentUser();if(!o)return;const i=Be.checked?"on":"off";try{window.VildaAuthUI.setBiometricAutoTrigger(o.userId,i),typeof window.VildaAuthUI.resetBiometricDismissCount=="function"&&window.VildaAuthUI.resetBiometricDismissCount(o.userId)}catch{}});async function fe(){const t=window.VildaVault;if(!t)return;let o=!1;try{o=await t.isPrfSupported()}catch{}if(!o){const k=n("passkeyCard");k&&(k.style.display="none");return}const i=n("passkeyCard");if(i&&(i.style.display=""),F&&(F.style.display=""),!t.isUnlocked()){Se&&(Se.innerHTML='<p class="settings-inline-note">Zaloguj si\u0119, aby zarz\u0105dza\u0107 biometri\u0105.</p>'),F&&(F.disabled=!0),nt(null,!1);return}F&&(F.disabled=!1);const d=t.getCurrentUser();if(!d){nt(null,!1);return}let u=[];try{u=await t.listPasskeys(d.userId)}catch{}if(nt(d,u.length>0),!!Se){if(u.length===0){Se.innerHTML='<p class="settings-inline-note">Brak zarejestrowanej biometrii na tym urz\u0105dzeniu.</p>';return}Se.innerHTML="",u.forEach(function(k){const B=k.createdAtISO?new Date(k.createdAtISO).toLocaleDateString("pl-PL",{day:"numeric",month:"long",year:"numeric"}):"\u2014",v=document.createElement("div");v.style.cssText="display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:10px 0; border-bottom:1px solid rgba(0,131,141,0.1);";const S=document.createElement("div");S.style.cssText="min-width:0; flex:1 1 auto; word-wrap:break-word;";const w=k.roaming===!0?'<span style="display:inline-block;margin-left:6px;padding:1px 7px;font-size:0.68rem;font-weight:600;color:#854f0b;background:#fef3e2;border-radius:999px;vertical-align:1px;">\u{1F4F1} Cross-device</span>':"",z=k.isRemote===!0,h=z?'<span style="display:inline-block;margin-left:6px;padding:1px 7px;font-size:0.68rem;font-weight:600;color:#1d4ed8;background:#dbeafe;border-radius:999px;vertical-align:1px;">\u{1F310} Inne urz\u0105dzenie</span>':"",A=z?'<br><span style="font-size:0.74rem; color:#1d4ed8; font-style:italic;">Zsynchronizowane z innego urz\u0105dzenia. Mo\u017Cesz aktywowa\u0107 ten klucz tutaj (do biometrycznego logowania), albo usun\u0105\u0107 je\u015Bli straci\u0142e\u015B dost\u0119p.</span>':"";S.innerHTML='<strong style="font-size:0.9rem;color:#0f2b33;">'+bt(k.deviceLabel)+"</strong>"+w+h+'<br><span style="font-size:0.78rem; color:#5b6672;">dodano: '+B+"</span>"+A;const T=document.createElement("div");T.style.cssText="display:flex; flex-direction:column; gap:6px; flex:0 0 auto; align-self:flex-start;";let m=null;z&&typeof t.adoptSyncedPasskey=="function"&&(m=document.createElement("button"),m.type="button",m.className="vilda-auth-btn vilda-auth-btn-small",m.style.cssText="background:#00838d !important; color:#fff !important; border-color:#00838d !important; width:auto !important; min-width:140px !important; flex:0 0 auto !important; padding:6px 14px !important; font-weight:600;",m.textContent="Aktywuj tutaj",m.addEventListener("click",async function(){if(!t.isUnlocked()){e(Q,"Najpierw zaloguj si\u0119 has\u0142em.");return}m.disabled=!0,C&&(C.disabled=!0),e(Q,"Potwierd\u017A biometri\u0105 \u2014 aktywuj\u0119 klucz na tym urz\u0105dzeniu\u2026");try{await t.adoptSyncedPasskey(k.credentialId),e(Q,"\u2713 Klucz aktywny \u2014 mo\u017Cesz teraz logowa\u0107 si\u0119 biometri\u0105."),fe()}catch(X){e(Q,"B\u0142\u0105d: "+(X&&X.message?X.message:X)),m.disabled=!1,C&&(C.disabled=!1)}}),T.appendChild(m));
if (k.canEnableRecovery) {
  const enable = document.createElement('button');
  enable.type = 'button'; enable.className = 'vilda-auth-btn vilda-auth-btn-small';
  enable.textContent = 'W\u0142\u0105cz odzyskiwanie przez passkey';
  enable.addEventListener('click', async function () {
    enable.disabled = true;
    try {
      await t.enablePasskeyEpochRecovery(k.credentialId);
      e(Q, 'Mo\u017cesz odzyska\u0107 konto na nowym urz\u0105dzeniu za pomoc\u0105 tego passkey.'); fe();
    } catch (error) { e(Q, error.message); enable.disabled = false; }
  });
  T.appendChild(enable);
}
const C=document.createElement("button");C.type="button",C.className="vilda-auth-btn vilda-auth-btn-small",C.style.cssText="background:#fef2f3 !important; color:#b00020 !important; border-color:#b00020 !important; width:auto !important; min-width:64px !important; flex:0 0 auto !important; padding:6px 14px !important;",C.textContent="Usu\u0144",C.addEventListener("click",async function(){const Me=u.length===1?"To Twoja OSTATNIA biometria dla tego konta (\u201E"+k.deviceLabel+'"). Po usuni\u0119ciu b\u0119dziesz logowa\u0107 si\u0119 tylko has\u0142em na tym urz\u0105dzeniu \u2014 bez Touch ID / Face ID. Na pewno usun\u0105\u0107?':"Usun\u0105\u0107 logowanie biometri\u0105 \u201E"+k.deviceLabel+'"? Biometryczne logowanie z tego urz\u0105dzenia przestanie dzia\u0142a\u0107.';if(confirm(Me)){C.disabled=!0,m&&(m.disabled=!0);try{await t.removePasskey(d.userId,k.credentialId),e(Q,"\u2713 Logowanie biometri\u0105 usuni\u0119te."),fe()}catch(V){e(Q,"B\u0142\u0105d: "+(V&&V.message?V.message:V)),C.disabled=!1,m&&(m.disabled=!1)}}}),T.appendChild(C),v.appendChild(S),v.appendChild(T),Se.appendChild(v)})}}function bt(t){return String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}F&&F.addEventListener("click",async function(){const t=window.VildaVault;if(!t||!t.isUnlocked()){e(Q,"Zaloguj si\u0119 przed rejestracj\u0105 biometrii.");return}F.disabled=!0,e(Q,"Czekam na potwierdzenie biometryczne\u2026");try{const o=await t.registerPasskey();e(Q,"\u2713 Zarejestrowano: "+o.deviceLabel),fe()}catch(o){e(Q,"Nie uda\u0142o si\u0119 zarejestrowa\u0107: "+(o&&o.message?o.message:o))}finally{F.disabled=!1}});function vt(){const t=window.VildaVault;if(t)try{typeof t.onUnlock=="function"&&(t.onUnlock(Ne),t.onUnlock(fe)),typeof t.onLock=="function"&&(t.onLock(Ne),t.onLock(fe))}catch{}}vt(),setTimeout(Ne,250),setTimeout(Ne,1500),setTimeout(fe,300),setTimeout(fe,1600);const ye=n("downloadVaultBackupBtn"),ot=n("vaultBackupStatus");ye&&ye.addEventListener("click",async function(){const t=window.VildaFileExport,o=window.VildaVault;if(!t||!o||!o.isUnlocked()){e(ot,"Aby pobra\u0107 kopi\u0119 konta, musisz by\u0107 zalogowany.");return}ye.disabled=!0;const i=ye.textContent;ye.textContent="Eksportuj\u0119...";try{const d=await t.exportVaultBackupToFile();e(ot,"\u2713 Zapisano kopi\u0119: "+(d.filename||"(plik)")+(d.method==="fsa"?" w wybranym folderze.":" w folderze Pobrane."))}catch(d){e(ot,"Nie uda\u0142o si\u0119 zapisa\u0107 kopii: "+(d&&d.message?d.message:d))}finally{ye.disabled=!1,ye.textContent=i}});function St(){const t=window.VildaVault;if(t)try{typeof t.onUnlock=="function"&&t.onUnlock(me),typeof t.onLock=="function"&&t.onLock(me)}catch{}}document.addEventListener("DOMContentLoaded",function(){St(),setTimeout(me,200)}),setTimeout(me,1500)})();
(function (win) {
  'use strict';
  var button = win.document.getElementById('openCareTemplateLibraryBtn');
  if (!button) return;
  var pending = null, generation = 0, loadingText = 'Wczytywanie biblioteki szablon\u00f3w\u2026';
  function availability() {
    var vault = win.VildaVault, module = win.VildaCarePlans, user = vault && vault.getCurrentUser && vault.getCurrentUser();
    button.disabled = !!pending || !button.isConnected || !vault || !vault.isUnlocked() || !user || !module || typeof module.openTemplates !== 'function';
  }
  function sessionChanged() {
    generation++; pending = null;
    var status = win.document.getElementById('vaultBackupStatus');
    if (status && status.textContent === loadingText) status.textContent = '';
    availability();
  }
  var lifecycleVault = win.VildaVault;
  if (lifecycleVault && typeof lifecycleVault.onLock === 'function') lifecycleVault.onLock(sessionChanged);
  if (lifecycleVault && typeof lifecycleVault.onUnlock === 'function') lifecycleVault.onUnlock(sessionChanged);
  availability();
  button.addEventListener('click', async function () {
    if (pending) return;
    var vault = win.VildaVault, module = win.VildaCarePlans, status = win.document.getElementById('vaultBackupStatus');
    if (!vault || !vault.isUnlocked() || !module || typeof module.openTemplates !== 'function') { if (status) status.textContent = 'Zaloguj si\u0119 i od\u015bwie\u017c aplikacj\u0119, aby otworzy\u0107 bibliotek\u0119 szablon\u00f3w.'; return; }
    var owner = vault.getCurrentUser(), ownerId = owner && owner.userId, previous = status && status.textContent, attempt = { generation: generation };
    function current() { var user = vault.getCurrentUser(); return attempt.generation === generation && button.isConnected && vault.isUnlocked() && user && user.userId === ownerId; }
    pending = attempt; availability(); if (status) status.textContent = loadingText;
    try { await module.openTemplates({ vault: vault, isCurrent: current }); if (current() && status) status.textContent = previous; }
    catch (error) { if (current() && status) status.textContent = error && error.message || 'Nie uda\u0142o si\u0119 otworzy\u0107 biblioteki szablon\u00f3w.'; }
    finally { if (pending === attempt) pending = null; availability(); }
  });
})(window);
/* Protected clinical workspace: native hooks own account fencing, complete
   backup verification and empty-target installation. UI never supplies an
   account/root identifier or substitutes legacy import/export routes. */
(function (win) {
  'use strict';
  var recovery = win.document.getElementById('clinicalWorkspaceRecoveryBtn');
  var conflict = win.document.getElementById('clinicalWorkspaceConflictBtn');
  var status = win.document.getElementById('clinicalWorkspaceRecoveryStatus');
  if (!recovery || !conflict || !status) return;
  var generation = 0, pending = null;
  function availability() {
    var vault = win.VildaVault;
    var unlocked = !!(vault && typeof vault.isUnlocked === 'function' && vault.isUnlocked());
    recovery.disabled = !!pending || !unlocked || typeof vault.showPatientWorkspaceRecovery !== 'function';
    conflict.disabled = !!pending || !unlocked || typeof vault.showPatientWorkspaceConflict !== 'function';
  }
  function changed() {
    generation++; pending = null;
    status.textContent = 'Wybierz kopi\u0119 dokumentacji lub przegl\u0105d zmian synchronizacji.';
    availability();
  }
  async function open(method) {
    if (pending) return;
    var vault = win.VildaVault, user = vault && vault.getCurrentUser && vault.getCurrentUser();
    if (!vault || !vault.isUnlocked() || !user || typeof vault[method] !== 'function') { availability(); return; }
    var attempt = { generation: generation, userId: user.userId };
    function current() { var next = vault.getCurrentUser(); return generation === attempt.generation && vault.isUnlocked() && next && next.userId === attempt.userId && status.isConnected; }
    pending = attempt; availability(); status.textContent = 'Wczytywanie\u2026';
    try {
      var result = await vault[method]();
      if (current()) status.textContent = result && result.restored ? 'Dokumentacja zosta\u0142a odtworzona.' : 'Mo\u017cesz wr\u00f3ci\u0107 do pracy z dokumentacj\u0105.';
    } catch (_) {
      if (current()) status.textContent = 'Nie uda\u0142o si\u0119 otworzy\u0107 tego widoku. Sprawd\u017a po\u0142\u0105czenie i spr\u00f3buj ponownie.';
    } finally { if (pending === attempt) pending = null; availability(); }
  }
  var vault = win.VildaVault;
  if (vault && typeof vault.onLock === 'function') vault.onLock(changed);
  if (vault && typeof vault.onUnlock === 'function') vault.onUnlock(changed);
  recovery.addEventListener('click', function () { open('showPatientWorkspaceRecovery'); });
  conflict.addEventListener('click', function () { open('showPatientWorkspaceConflict'); });
  availability();
})(window);

(function bindEpochSettings(win) {
  "use strict";
  const doc = win.document;
  const byId = id => doc.getElementById(id);
  const panel = byId("syncEpochSettings");
  if (!panel) return;
  const form = byId("syncEpochForm");
  const password = byId("syncEpochPassword");
  const prepare = byId("syncEpochPrepare");
  const verification = byId("syncEpochVerification");
  const code = byId("syncEpochCode");
  const confirmation = byId("syncEpochConfirm");
  const activate = byId("syncEpochActivate");
  const message = byId("syncEpochMessage");
  const vault = win.VildaVault;
  const sync = win.VildaSync;
  if (!vault || typeof vault.getSyncEpochStatus !== "function" ||
      !sync || typeof sync.activateSyncEpoch !== "function") return;

  const shortcut = byId("syncEpochShortcut");
  const legacyHelp = byId("syncLegacyCodeHelp");
  let generation = 0;
  let active = false;
  let busy = false;
  let retirementPending = false;
  let reviewedSource = null;
  // P-STARSZE-WERSJE: offered only to an account whose older versions the server keeps.
  const older = byId("olderVersionsCard");
  let olderOwner = null;
  function offerOlder(owner, possible, current) {
    if (owner && possible && olderOwner === owner) return;
    older.hidden = true;
    olderOwner = null;
    if (!owner || !possible || typeof win.VildaEpochSync?.olderVersionsKept !== "function") return;
    void win.VildaEpochSync.olderVersionsKept(vault).then(kept => {
      if (!kept || current !== generation || owner !== userId()) return;
      olderOwner = owner;
      older.hidden = false;
    });
  }

  function userId() {
    const user = vault.isUnlocked() && vault.getCurrentUser();
    return user && user.userId;
  }
  function reset() {
    generation++;
    busy = false;
    password.value = "";
    // The password typed next to "Wyloguj wszystkie urządzenia" must not outlive the session either.
    const typed = byId("revokeDevicesPwInput");
    if (typed) typed.value = "";
    code.value = "";
    confirmation.value = "";
    verification.hidden = true;
    prepare.hidden = false;
    prepare.disabled = false;
    activate.disabled = false;
    message.textContent = "";
    reviewedSource = null;
    byId("syncEpochReview").hidden = true;
    byId("syncEpochApproveSource").checked = false;
  }
  async function refresh() {
    const current = ++generation;
    const owner = userId();
    panel.hidden = !owner;
    shortcut.hidden = true;
    byId("syncEpochRelinkNotice").hidden = true;
    if (!owner) { offerOlder(null); return; }
    try {
      const status = await vault.getSyncEpochStatus();
      if (current !== generation || owner !== userId()) return;
      offerOlder(owner, status.active && !status.relinkRequired && !status.erased && vault.isEphemeralMode?.() !== true, current);
      active = status.active;
      retirementPending = Boolean(status.retirementPending);
      byId("syncEpochRelinkNotice").hidden = !status.relinkRequired;
      if (status.relinkRequired) {
        panel.hidden = true;
        shortcut.hidden = true;
        byId("syncCurrentCodeHelp").hidden = false;
        legacyHelp.hidden = true;
        return;
      }
      shortcut.hidden = active && !retirementPending;
      byId("syncEpochShortcutLink").textContent = retirementPending ? "Doko\u0144cz zabezpieczanie synchronizacji" : "Zabezpiecz synchronizacj\u0119 tego konta";
      legacyHelp.hidden = active;
      byId("syncCurrentCodeHelp").hidden = !active;
      prepare.textContent = retirementPending ? "Doko\u0144cz przej\u015bcie" : "Przygotuj kod odzyskiwania";
      byId("syncEpochDescription").textContent = active
        ? (status.started
          ? "Zmiana kodu odzyskiwania nie jest doko\u0144czona. Wysy\u0142anie i pobieranie s\u0105 wstrzymane."
          : "To urz\u0105dzenie jest powi\u0105zane. Nowy kod od\u0142\u0105cza pozosta\u0142e urz\u0105dzenia. Po\u0142\u0105czysz je ponownie kodem QR.")
        : "Przed przej\u015bciem zsynchronizuj niewys\u0142ane wpisy na pozosta\u0142ych urz\u0105dzeniach. Nowa synchronizacja rozpocznie si\u0119 od kartoteki na tym urz\u0105dzeniu. Pozosta\u0142e urz\u0105dzenia zachowaj\u0105 swoje dane lokalne i b\u0119d\u0105 wymaga\u0107 jednorazowego powi\u0105zania.";
      const ready = active && !retirementPending;
      form.hidden = ready;
      change.hidden = !ready;
      if (ready) {
        byId("syncEpochChangeBtn").textContent = status.started ? "Doko\u0144cz zmian\u0119 kodu" : "Zmie\u0144 kod odzyskiwania";
        byId("syncEpochCheckBtn").hidden = !status.codeKnown || status.started;
      }
      if (retirementPending) {
        byId("syncEpochDescription").textContent = "Nowa synchronizacja jest ju\u017c przygotowana. Sprawd\u017a poprzedni\u0105 kartotek\u0119 i zako\u0144cz przej\u015bcie.";
      }
    } catch {
      if (current === generation) panel.hidden = true;
    }
  }
  function sessionChanged() {
    reset();
    panel.open = false;
    void refresh();
  }
  function problem(error) {
    const key = String(error && error.code || "");
    if (key === "SYNC_EPOCH_PERSISTENT_REQUIRED") return "Wykonaj t\u0119 operacj\u0119 na w\u0142asnym urz\u0105dzeniu z zapisan\u0105 i aktualn\u0105 kartotek\u0105.";
    if (key === "BAD_PASSWORD") return "Sprawd\u017a has\u0142o do konta i spr\u00f3buj ponownie.";
    if (/RECOVERY.*(INVALID|MISMATCH)|BAD_RECOVERY/.test(key)) return "Wklej ca\u0142y kod z zapisanej kopii i spr\u00f3buj ponownie.";
    if (/CONFLICT|STALE|CHANGED|NOT_CAUGHT_UP/.test(key)) return "Stan synchronizacji uleg\u0142 zmianie. Zsynchronizuj urz\u0105dzenia i pon\u00f3w pr\u00f3b\u0119.";
    if (key === 'PRO_REQUIRED' || key === 'SYNC_BILLING_IDENTITY_REQUIRED') return error.message;
    if (key === 'SYNC_DEVICE_RESTRICTED') return error.message;
    if (/RELINK|REVOKED|REPAIR_REQUIRED|GRANT_REQUIRED/.test(key)) return "Aby wznowi\u0107 synchronizacj\u0119, powi\u0105\u017c to urz\u0105dzenie przez QR lub u\u017cyj aktualnego kodu odzyskiwania.";
    if (/TEMPLATE|CLINICAL|WORKSPACE|PROTECTED/.test(key)) return "To konto korzysta z osobnej synchronizacji dokumentacji lub szablon\u00f3w. Doko\u0144cz jej obs\u0142ug\u0119 przed prze\u0142\u0105czeniem konta.";
    return "Nie uda\u0142o si\u0119 doko\u0144czy\u0107 operacji. Sprawd\u017a po\u0142\u0105czenie, has\u0142o i zapisany kod, po czym pon\u00f3w pr\u00f3b\u0119.";
  }
  function showSourceReview(snapshot) {
    reviewedSource = snapshot;
    const counts = [];
    if (Number.isInteger(snapshot.patientCount)) counts.push("kart pacjent\u00f3w " + snapshot.patientCount);
    if (Number.isInteger(snapshot.visitCount)) counts.push("zapisanych wersji wizyt " + snapshot.visitCount);
    if (Number.isInteger(snapshot.retainedDeltaCount)) counts.push("wpis\u00f3w dziennika do sprawdzenia " + snapshot.retainedDeltaCount);
    else if (Number.isInteger(snapshot.deltaCount)) counts.push("p\u00f3\u017aniejszych zmian " + snapshot.deltaCount);
    const detail = counts.length ? " W poprzednim zapisie: " + counts.join(", ") + "." : "";
    byId("syncEpochReviewSummary").textContent = "Poprzedni zapis synchronizacji r\u00f3\u017cni si\u0119 od ostatnio potwierdzonego na tym urz\u0105dzeniu." +
      detail + " Po zatwierdzeniu aplikacja scali ten zapis z lokaln\u0105 kartotek\u0105 i zapisze wynik w nowej synchronizacji.";
    byId("syncEpochApproveSource").checked = false;
    byId("syncEpochReview").hidden = false;
    message.textContent = "Sprawd\u017a zakres i potwierd\u017a scalenie, aby kontynuowa\u0107.";
    byId("syncEpochApproveSource").focus();
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const owner = userId();
    if (busy || !owner || !password.value) return;
    const confirming = !verification.hidden;
    if (confirming && (!confirmation.value.trim() || confirmation.value.trim() !== code.value)) {
      message.textContent = "Wklej dok\u0142adn\u0105 kopi\u0119 zapisanego kodu.";
      confirmation.focus();
      return;
    }
    if (reviewedSource && !byId("syncEpochApproveSource").checked) {
      message.textContent = "Potwierd\u017a scalenie wskazanej wersji albo zamknij panel.";
      return;
    }
    const current = ++generation;
    const valid = () => current === generation && owner === userId();
    busy = true;
    prepare.disabled = true;
    activate.disabled = true;
    message.textContent = (confirming || retirementPending) ? "Trwa zabezpieczanie synchronizacji\u2026" : "Trwa przygotowywanie kodu\u2026";
    try {
      if (confirming || retirementPending) {
        const integration = win.VildaSyncIntegration;
        if (!active && !retirementPending && typeof integration?.isSyncEnabled === "function" && !integration.isSyncEnabled()) {
          message.textContent = "Najpierw w\u0142\u0105cz synchronizacj\u0119 mi\u0119dzy urz\u0105dzeniami w tej sekcji, aby zezwoli\u0107 na wys\u0142anie zaszyfrowanej kartoteki.";
          byId("syncEnabledToggle").focus();
          return;
        }
        const options = {};
        if (reviewedSource) options.reviewedSource = reviewedSource;
        const result = await sync.activateSyncEpoch(password.value, confirmation.value.trim(), options);
        if (!valid()) return;
        reset();
        const completedGeneration = generation + 1;
        await refresh();
        if (completedGeneration !== generation || owner !== userId()) return;
        message.textContent = result && result.retirementPending
          ? "Nowa synchronizacja jest przygotowana. Po\u0142\u0105cz si\u0119 z sieci\u0105 i wybierz \u201eSynchronizuj teraz\u201d, aby zako\u0144czy\u0107 przej\u015bcie."
          : "Gotowe. Zachowaj potwierdzony kod odzyskiwania. To urz\u0105dzenie mo\u017ce synchronizowa\u0107 dane automatycznie.";
      } else {
        const result = await vault.prepareSyncEpoch(password.value);
        if (!valid()) return;
        if (!result || typeof result.recoveryCode !== "string" || !result.recoveryCode) throw new Error();
        code.value = result.recoveryCode;
        verification.hidden = false;
        prepare.hidden = true;
        message.textContent = "Zapisz kod przed potwierdzeniem.";
        code.focus();
        code.select();
      }
    } catch (error) {
      if (valid() && error && error.code === "SYNC_EPOCH_SOURCE_REVIEW" && typeof sync.reviewEpochSyncSource === "function") {
        try {
          const snapshot = await sync.reviewEpochSyncSource();
          if (valid()) showSourceReview(snapshot);
        } catch (reviewError) {
          if (valid()) message.textContent = problem(reviewError);
        }
      } else if (valid()) message.textContent = problem(error);
    } finally {
      if (valid()) {
        busy = false;
        prepare.disabled = false;
        activate.disabled = false;
      }
    }
  });
  byId("syncEpochCancel").addEventListener("click", () => {
    if (busy) return;
    reset();
    panel.open = false;
    void refresh();
  });
  panel.addEventListener("toggle", () => {
    if (!panel.open && !busy && (code.value || password.value || reviewedSource)) reset();
  });
  byId("syncEpochShortcutLink").addEventListener("click", event => {
    event.preventDefault();
    panel.open = true;
    password.focus();
  });
  // P-ZMIANA-KODU: a protected account changes and checks its code on the screens of the main window.
  const change = byId("syncEpochChange");
  byId("syncEpochChangeBtn").addEventListener("click", () => win.VildaEpochSync?.noteCodeChange?.(vault, "zmien"));
  byId("syncEpochCheckBtn").addEventListener("click", () => win.VildaEpochSync?.noteCodeChange?.(vault, "sprawdz"));
  byId("olderVersionsBtn").addEventListener("click", () => win.VildaEpochSync?.noteOlderVersions?.(vault));
  const revoke = byId("revokeDevicesBtn");
  if (revoke) revoke.addEventListener("click", event => {
    if (!userId() || panel.hidden) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const section = panel.closest("details.settings-accordion");
    if (section) section.open = true;
    panel.open = true;
    const priorPassword = byId("revokeDevicesPwInput");
    if (!change.hidden) {
      if (priorPassword) priorPassword.value = "";
      byId("syncEpochChangeBtn").click();
      return;
    }
    if (priorPassword && priorPassword.value) {
      password.value = priorPassword.value;
      priorPassword.value = "";
    }
    password.focus();
  }, true);
  if (typeof vault.onLock === "function") vault.onLock(sessionChanged);
  if (typeof vault.onUnlock === "function") vault.onUnlock(sessionChanged);
  byId("syncEpochRelinkBtn").addEventListener("click", () => win.VildaEpochSync?.noteRelink?.(vault, true));
  doc.addEventListener("vilda:sync-relink-required", event => {
    if (event.detail?.userId !== userId()) return;
    reset();
    void refresh();
  });
  win.addEventListener("vilda:sync-relink-changed", () => {
    if (!busy && verification.hidden) void refresh();
  });
  win.addEventListener("vilda:sync-epoch-required", () => {
    if (!busy && verification.hidden) void refresh();
  });
  // The link or the code may change in the main window or in another tab.
  win.addEventListener("storage", event => {
    if (["vilda-sync-v4-relink:" + userId(), "vilda-sync-v4:" + userId()].includes(event.key) && !busy && verification.hidden) void refresh();
  });
  win.addEventListener("pagehide", reset);
  win.addEventListener("pageshow", () => { if (!busy && verification.hidden) void refresh(); });
  void refresh();
})(window);
