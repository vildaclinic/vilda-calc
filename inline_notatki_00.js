(function(){"use strict";var k="vilda-notes-pii-notice-dismissed-v1";function p(){return window.VildaVault||null}function n(e){return document.getElementById(e)}var r={notes:[],filter:"all",query:"",editingId:null,loaded:!1,error:null,notice:null};function g(e){var t=n("notesPiiNotice");if(!t)return;var i=!1;try{i=localStorage.getItem(k)==="1"}catch{}t.style.display=e&&!i?"flex":"none"}function z(){try{localStorage.setItem(k,"1")}catch{}var e=n("notesPiiNotice");e&&(e.style.display="none")}var N={badanie:"Opis badania",zalecenia:"Zalecenia",wywiad:"Wywiad",wlasne:"W\u0142asne"};function Qn1(e){var t=n("notesAlert");if(!t)return;var i=String(e||""),o=t.querySelector(".notes-alert__body");o&&(o.textContent=i),t.style.display=i?"flex":"none"}function Qn2(){Qn1("")}function Qs2(){r.notice=null,Qn2()}function Qn0(e,t){var i=e&&e.message?String(e.message):"";return i?t+": "+i:t+"."}function u(){var e=p();return!!(e&&typeof e.isUnlocked=="function"&&e.isUnlocked())}function E(){return!!(window.VildaProAccess&&typeof window.VildaProAccess.hasAccess=="function"&&window.VildaProAccess.hasAccess())}

// BEGIN notebook write access (tools/patch-notebook-write-access.mjs)
const noteAccessMessage = "Do zapisu zmian potrzebujesz aktywnego planu PRO.";
function canEditNotes() {
  try { return u() && window.VildaProAccess?.hasAccess?.() === true; }
  catch { return false; }
}
function refreshNoteEditorAccess() {
  if (!n("noteEditorOverlay").classList.contains("is-open")) return;
  const blocked = !canEditNotes();
  n("noteEditorSave").disabled = blocked;
  n("noteFieldTitle").readOnly = blocked;
  n("noteFieldCategory").disabled = blocked;
  n("noteFieldBody").readOnly = blocked;
  const error = n("noteEditorErr");
  if (blocked) {
    error.textContent = noteAccessMessage;
    error.classList.add("is-shown");
  } else if (error.textContent === noteAccessMessage) {
    error.textContent = "";
    error.classList.remove("is-shown");
  }
}
function allowNoteChange() {
  if (canEditNotes()) return true;
  if (!u()) w();
  else {
    refreshNoteEditorAccess();
    notesPlanAllowsRead();
  }
  return false;
}
function discardNoteEditor() {
  Qn8 = false;
  y();
  n("noteFieldTitle").value = "";
  n("noteFieldCategory").value = "badanie";
  n("noteFieldBody").value = "";
}
// END notebook write access
var notesReadGeneration = 0;
function notesAuthPending() {
  const auth = window.VildaAuthUI;
  return typeof auth?.isBootReady === "function" && !auth.isBootReady();
}
function showNotesLoading() {
  Qn6(false);
  if (!n("notesLoadingState")) {
    n("notesContainer").innerHTML = '<div class="notes-empty" id="notesLoadingState" role="status"><p class="notes-empty__title">Wczytywanie notatek…</p></div>';
  }
}
var notesPlanTimer = null;
var notesPlanUnresolved = false;
function resetNotesPlanWait() {
  if (notesPlanTimer !== null) clearTimeout(notesPlanTimer);
  notesPlanTimer = null;
  notesPlanUnresolved = false;
}
// Podczas wymiany poprawnego podpisu nie uruchamiamy limitu pierwszego
// odczytu. Zostawiamy otwarte okno i pola, a po sprawdzeniu odświeżamy
// wyłącznie dostęp i odczyt. Zapis wymaga kolejnego kliknięcia.
var notesRenewal = null;
function waitingForNotesRenewal(reload = false) {
  if (notesRenewal) {
    if (reload) notesRenewal.reload = true;
    return true;
  }
  const access = window.VildaProAccess, vault = p();
  if (!u() || !access?.isRenewing?.()) return false;
  let session;
  try { session = vault.captureSyncOperationSession(); }
  catch { w(); return true; }
  const pending = notesRenewal = { reload: reload || !r.loaded || notesPlanTimer !== null || notesPlanUnresolved };
  resetNotesPlanWait();
  if (n("noteEditorOverlay").classList.contains("is-open")) {
    n("noteEditorSave").disabled = true;
    n("noteFieldTitle").readOnly = true;
    n("noteFieldCategory").disabled = true;
    n("noteFieldBody").readOnly = true;
  }
  function finish(granted) {
    if (notesRenewal !== pending) return;
    notesRenewal = null;
    if (p() !== vault || !u()) { w(); return; }
    try { vault.assertSyncOperationSession(session); }
    catch { w(); return; }
    // Nie przebudowuj listy przy każdym odnowieniu. Odczytaj ją, jeśli
    // przerwano wczytywanie lub w tle pojawiła się zmiana.
    if (granted && canEditNotes() && !pending.reload) refreshNoteEditorAccess();
    else l();
  }
  access.waitForRenewal().then(finish, () => finish(false));
  return true;
}
function guardNotesClick(event) {
  // Podpis w pamięci współdzielonej może zmienić się przed zdarzeniem storage.
  if (!waitingForNotesRenewal()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}
function notesPlanAllowsRead() {
  if (waitingForNotesRenewal(true)) return false;
  const access = window.VildaProAccess;
  let free = false;
  try {
    const granted = access?.hasAccess?.();
    if (granted === true) { resetNotesPlanWait(); return true; }
    if (granted === false) {
      free = typeof access.getDisplayState === "function" ? access.getDisplayState() === "free" : true;
    }
  } catch { /* The provider has not established access. */ }
  if (free) { resetNotesPlanWait(); L(); return false; }

  closeNotePreview();
  Qn6(false);
  g(false);
  Qn2();
  if (!notesPlanUnresolved) {
    showNotesLoading();
    // A provider may finish without changing its last boolean verdict. Recheck locally once.
    if (notesPlanTimer === null) notesPlanTimer = setTimeout(() => {
      notesPlanTimer = null;
      notesPlanUnresolved = true;
      l();
    }, 3000);
  } else if (!n("notesPlanRetry")) {
    n("notesContainer").innerHTML = '<div class="notes-empty" role="status"><p class="notes-empty__title">Nie udało się potwierdzić dostępu do notatek.</p><div class="notes-empty__retry"><button type="button" id="notesPlanRetry">Wczytaj Notatnik ponownie</button></div></div>';
    n("notesPlanRetry").addEventListener("click", () => window.location.reload());
  }
  return false;
}
async function l() {
  if (notesAuthPending()) return;
  if (!u()) { w(); return; }
  if (waitingForNotesRenewal(true)) return;
  const generation = ++notesReadGeneration;
  refreshNoteEditorAccess();
  if (!notesPlanAllowsRead()) return;
  if (!r.loaded) showNotesLoading();
  try {
    const notes = await p().listNotes();
    if (generation !== notesReadGeneration || waitingForNotesRenewal(true)) return;
    r.notes = notes;
    r.loaded = true;
    r.error = null;
    Qn2();
    h();
    refreshNotePreview();
  } catch (error) {
    if (generation !== notesReadGeneration || waitingForNotesRenewal(true)) return;
    r.error = error || new Error("Nieznany błąd.");
    h();
  }
}
function Qn6(e){var t=n("notesToolbar");t&&(t.style.display=e?"":"none");var i=n("notesNewBtn");i&&(i.hidden=!e)}function L(){closeNotePreview(),Qn6(!1),g(!1),Qn2();if(n("notesContainer").innerHTML='<div class="notes-empty"><div class="notes-empty__icon">\u2B50</div><p class="notes-empty__title">Notatki to funkcja Vilda PRO</p><p class="notes-empty__desc">Tw\xF3rz w\u0142asn\u0105 bibliotek\u0119 szablon\xF3w (opisy bada\u0144, zalecenia) dost\u0119pn\u0105 z ka\u017Cdego urz\u0105dzenia po zalogowaniu. Aktywuj PRO, aby zacz\u0105\u0107.</p><div style="margin-top:1.1rem;"><a class="notes-btn-primary" style="text-decoration:none;" href="subskrypcja.html"><i data-lucide="zap"></i> Zobacz plan PRO</a></div></div>',window.lucide&&typeof window.lucide.createIcons=="function")try{window.lucide.createIcons()}catch{}}function w(){
  discardNoteEditor();
  notesRenewal = null;
  ++notesReadGeneration;
  resetNotesPlanWait();
  r.notes = [];
  r.loaded = false;
  r.error = null;
  r.notice = null;
  closeNotePreview(),Qn6(!1),g(!1),Qn2(),n("notesContainer").innerHTML='<div class="notes-empty"><div class="notes-empty__icon">\u{1F512}</div><p class="notes-empty__title">Zaloguj si\u0119, aby zobaczy\u0107 notatki</p><p class="notes-empty__desc">Notatki s\u0105 zaszyfrowane i dost\u0119pne tylko po odblokowaniu konta.</p></div>'}function Qn5(e){var t=String(e==null?"":e).toLowerCase();try{return t.replace(/\u0142/g,"l").normalize("NFD").replace(/[\u0300-\u036f]/g,"")}catch{return t}}function T(){var e=Qn5(r.query).trim();return r.notes.filter(function(t){return r.filter!=="all"&&t.category!==r.filter?!1:e?Qn5(t.title).indexOf(e)>=0||Qn5(t.body).indexOf(e)>=0:!0})}function h(){if(notesAuthPending())return;if(!u()){w();return}if(!notesPlanAllowsRead())return;if(!r.loaded&&!r.error){showNotesLoading();return}Qn6(!0),g(!0);var e=T(),t=n("notesContainer");if(r.error&&!r.notes.length){Qn2(),t.innerHTML="",t.appendChild(Qn3(r.error));return}if(r.error)Qn1(Qn0(r.error,"Nie uda\u0142o si\u0119 od\u015Bwie\u017Cy\u0107 listy \u2014 pokazujemy ostatni\u0105 znan\u0105 wersj\u0119"));else if(r.notice)Qn1(r.notice);if(r.notes.length===0){t.innerHTML='<div class="notes-empty"><div class="notes-empty__icon">\u{1F4DD}</div><p class="notes-empty__title">Nie masz jeszcze notatek</p><p class="notes-empty__desc">Dodaj pierwszy szablon \u2014 np. opis badania albo zalecenia.</p></div>';return}if(e.length===0){t.innerHTML='<div class="notes-empty"><div class="notes-empty__icon">\u{1F50D}</div><p class="notes-empty__title">Brak wynik\xF3w</p><p class="notes-empty__desc">Zmie\u0144 fraz\u0119 wyszukiwania lub filtr kategorii.</p></div>';return}var i=document.createElement("div");if(i.className="notes-grid",e.forEach(function(o){i.appendChild(I(o))}),t.innerHTML="",t.appendChild(i),window.lucide&&typeof window.lucide.createIcons=="function")try{window.lucide.createIcons()}catch{}}function Qn3(e){var t=document.createElement("div");t.className="notes-empty notes-empty--error";var i=document.createElement("div");i.className="notes-empty__icon",i.textContent="\u26A0",t.appendChild(i);var o=document.createElement("p");o.className="notes-empty__title",o.textContent="Nie uda\u0142o si\u0119 wczyta\u0107 notatek",t.appendChild(o);var a=document.createElement("p");a.className="notes-empty__desc",a.textContent=Qn0(e,"Zapis w sejfie jest ca\u0142y \u2014 to b\u0142\u0105d odczytu, nie utrata danych"),t.appendChild(a);var c=document.createElement("div");c.className="notes-empty__retry";var d=document.createElement("button");d.type="button",d.className="notes-btn-primary",d.textContent="Spr\u00F3buj ponownie",d.addEventListener("click",function(){l()}),c.appendChild(d),t.appendChild(c);return t}function I(e){var t=document.createElement("div");t.className="note-card"+(e.pinned?" is-pinned":"");var i=document.createElement("div");i.className="note-card__top";var o=document.createElement("span");o.className="note-cat note-cat--"+(e.category||"wlasne"),o.textContent=N[e.category]||"W\u0142asne",i.appendChild(o);var a=document.createElement("button");a.type="button",a.className="note-pin"+(e.pinned?" is-on":""),a.title=e.pinned?"Odepnij":"Przypnij",a.setAttribute("aria-label",e.pinned?"Odepnij notatk\u0119":"Przypnij notatk\u0119"),a.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',a.addEventListener("click",function(){x(e)}),i.appendChild(a),t.appendChild(i);var c=document.createElement("p");if(c.className="note-card__title",c.textContent=e.title||"(bez tytu\u0142u)",t.appendChild(c),e.body){var s=document.createElement("p");s.className="note-card__body",s.textContent=e.body,t.appendChild(s)}var d=document.createElement("div");d.className="note-card__actions";n("notePreview")&&d.appendChild(createNotePreviewButton(e));var f=document.createElement("button");f.type="button",f.className="note-act note-act--copy",f.innerHTML='<i data-lucide="copy"></i> Kopiuj',f.addEventListener("click",function(){j(e,f)}),d.appendChild(f);var m=document.createElement("button");m.type="button",m.className="note-act",m.innerHTML='<i data-lucide="pencil"></i> Edytuj',m.addEventListener("click",function(){_(e)}),d.appendChild(m);var v=document.createElement("button");return v.type="button",v.className="note-act note-act--danger",v.innerHTML='<i data-lucide="trash-2"></i>',v.title="Usu\u0144",v.addEventListener("click",function(){O(e)}),d.appendChild(v),t.appendChild(d),t}
let notePreviewId = null;
let notePreviewFrameObserver = null;

function createNotePreviewButton(note) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "note-act note-act--preview";
  button.setAttribute("aria-haspopup", "dialog");
  button.innerHTML = '<i data-lucide="eye" aria-hidden="true"></i> Podgląd';
  button.addEventListener("click", () => openNotePreview(note, button));
  return button;
}

function renderNotePreview(note) {
  n("notePreviewTitle").textContent = note.title || "(bez tytułu)";
  n("notePreviewBody").textContent = note.body || "Ta notatka nie zawiera treści.";
}

function openNotePreview(note, button) {
  const dialog = n("notePreview");
  if (!dialog || dialog.open || !u() || !E()) return;
  notePreviewId = note.id;
  renderNotePreview(note);
  button.focus({ preventScroll: true });
  dialog.showModal();
  n("notePreviewBody").scrollTop = 0;

  const frame = window.frameElement;
  if (frame) {
    notePreviewFrameObserver = new MutationObserver(() => {
      if (frame.hidden) closeNotePreview();
    });
    notePreviewFrameObserver.observe(frame, { attributes: true, attributeFilter: ["hidden"] });
  }
}

function closeNotePreview() {
  const dialog = n("notePreview");
  if (!dialog || !dialog.open) return;
  notePreviewFrameObserver?.disconnect();
  notePreviewFrameObserver = null;
  notePreviewId = null;
  n("notePreviewTitle").textContent = "";
  n("notePreviewBody").textContent = "";
  dialog.close();
}

function refreshNotePreview() {
  if (notePreviewId === null) return;
  const note = r.notes.find(entry => entry.id === notePreviewId);
  if (note) renderNotePreview(note);
  else closeNotePreview();
}

function bindNotePreview() {
  const dialog = n("notePreview");
  if (!dialog) return;
  n("notePreviewClose").addEventListener("click", closeNotePreview);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeNotePreview();
  });
  window.addEventListener("pagehide", closeNotePreview);
}

function P(e){/* P-SCHOWEK-HIS-2: tekst do schowka bez znaków spoza Windows-1250 — HIS zamieniał je w „?" (vilda_schowek.js) */e=(function(x){var S=typeof window<"u"?window.VildaSchowek:null;return S&&typeof S.dlaSystemuSzpitalnego=="function"?S.dlaSystemuSzpitalnego(x):x})(e);return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(e):new Promise(function(t,i){try{var o=document.createElement("textarea");o.value=e,o.style.position="fixed",o.style.opacity="0",document.body.appendChild(o),o.focus(),o.select(),document.execCommand("copy"),document.body.removeChild(o),t()}catch(a){i(a)}})}function j(e,t){var Qj1=String(e&&e.body||""),Qj0=Qj1.trim()?Qj1:String(e&&e.title||"").trim();if(!Qj0){Qn1("Ta notatka jest pusta \u2014 nie ma czego skopiowa\u0107.");return}Qn2(),P(Qj0).then(function(){if(t.classList.add("is-done"),t.innerHTML='<i data-lucide="check"></i> Skopiowano',window.lucide)try{window.lucide.createIcons()}catch{}setTimeout(function(){if(t.classList.remove("is-done"),t.innerHTML='<i data-lucide="copy"></i> Kopiuj',window.lucide)try{window.lucide.createIcons()}catch{}},1600)}).catch(function(o){Qn1(Qn0(o,"Nie uda\u0142o si\u0119 skopiowa\u0107 notatki"))})}async function x(e){var t=p();if(!u()){Qn1("Sejf jest zablokowany \u2014 zaloguj si\u0119, aby przypina\u0107 notatki.");return}if(!allowNoteChange())return;try{await t.saveNote({id:e.id,title:e.title,category:e.category,body:e.body,pinned:!e.pinned,order:e.order}),Qn2(),await l()}catch(i){Qn1(Qn0(i,e.pinned?"Nie uda\u0142o si\u0119 odpi\u0105\u0107 notatki":"Nie uda\u0142o si\u0119 przypi\u0105\u0107 notatki"))}}async function O(e){if(!u()){Qn1("Sejf jest zablokowany \u2014 zaloguj si\u0119, aby usuwa\u0107 notatki.");return}if(!allowNoteChange())return;if(window.confirm("Usun\u0105\u0107 notatk\u0119 \u201E"+(e.title||"bez tytu\u0142u")+'"? Tej operacji nie mo\u017Cna cofn\u0105\u0107.')){if(!allowNoteChange())return;var t=p();try{await t.removeNote(e.id),Qn2(),await l()}catch(i){Qn1(Qn0(i,"Nie uda\u0142o si\u0119 usun\u0105\u0107 notatki \u2014 zosta\u0142a na miejscu"))}}}function M(){function e(i){try{var o=i.document.getElementById("mobileBottomDock");if(!o)return 0;var a=o.getBoundingClientRect(),c=i.visualViewport&&i.visualViewport.height||i.innerHeight||0;if(!c||!a||!a.height)return 0;var s=Math.max(0,Math.round(c-a.top));return s>0&&s<c?s:0}catch{return 0}}var t=e(window);if(t)return t;try{if(window.parent&&window.parent!==window)return e(window.parent)}catch{}return 0}function b(){var e=n("noteEditorOverlay");e&&(e.style.bottom=M()+"px")}try{window.addEventListener("resize",b,{passive:!0})}catch{}function _(e){if(!allowNoteChange())return;r.editingId=e?e.id:null,n("noteEditorTitle").textContent=e?"Edytuj notatk\u0119":"Nowa notatka",n("noteFieldTitle").value=e&&e.title||"",n("noteFieldCategory").value=e?e.category||"wlasne":"badanie",n("noteFieldBody").value=e&&e.body||"";var t=n("noteEditorErr");t.classList.remove("is-shown"),t.textContent="",b(),n("noteEditorOverlay").classList.add("is-open"),refreshNoteEditorAccess(),setTimeout(b,600),setTimeout(function(){try{n("noteFieldTitle").focus()}catch{}},60)}var Qn8=!1,Qn9=null;function Qn7(){var e=n("noteEditorOverlay");if(e&&e.classList.contains("is-open")){Qn8=!0;return}if(!Qn9)Qn9=setTimeout(function(){Qn9=null,l()},250)}function y(){n("noteEditorOverlay").classList.remove("is-open"),r.editingId=null,Qn8&&(Qn8=!1,l())}async function A(){var e=p();if(!allowNoteChange())return;var t=n("noteFieldTitle").value||"",i=n("noteFieldCategory").value||"wlasne",o=n("noteFieldBody").value||"",a=n("noteEditorErr");if(!t.trim()&&!o.trim()){a.textContent="Podaj tytu\u0142 lub tre\u015B\u0107 notatki.",a.classList.add("is-shown");return}var c={title:t,category:i,body:o};if(r.editingId){c.id=r.editingId;var s=r.notes.filter(function(d){return d.id===r.editingId})[0];s&&(c.pinned=s.pinned,c.order=s.order)}try{var Qs0=await e.saveNote(c),Qs1=!!(r.editingId&&Qs0&&Qs0.isNew===!0);y(),Qs1&&(r.notice="Ta notatka by\u0142a w mi\u0119dzyczasie skasowana na innym urz\u0105dzeniu \u2014 zapis przywr\u00F3ci\u0142 j\u0105. Je\u015Bli mia\u0142a zosta\u0107 usuni\u0119ta, skasuj j\u0105 ponownie."),await l()}catch(d){a.textContent=d&&d.message?d.message:"Nie uda\u0142o si\u0119 zapisa\u0107 notatki.",a.classList.add("is-shown")}}function B(){bindNotePreview(),n("notesNewBtn").addEventListener("click",function(){u()&&E()&&_(null)}),n("notesPiiClose").addEventListener("click",z);var Qn4=n("notesAlertClose");Qn4&&Qn4.addEventListener("click",Qs2);n("noteEditorClose").addEventListener("click",y),n("noteEditorCancel").addEventListener("click",y),n("noteEditorSave").addEventListener("click",A),n("noteEditorOverlay").addEventListener("click",function(o){o.target===n("noteEditorOverlay")&&y()}),document.addEventListener("keydown",function(o){o.key==="Escape"&&n("noteEditorOverlay").classList.contains("is-open")&&y()});var e=n("notesSearch"),t=null;e.addEventListener("input",function(){clearTimeout(t),t=setTimeout(function(){r.query=e.value||"",h()},120)}),n("notesFilters").addEventListener("click",function(o){var a=o.target.closest(".notes-filter");a&&(r.filter=a.getAttribute("data-cat")||"all",Array.prototype.forEach.call(n("notesFilters").children,function(c){c.classList.toggle("is-active",c===a)}),h())});var i=p();i&&(typeof i.onUnlock=="function"&&i.onUnlock(function(){resetNotesPlanWait();l()}),typeof i.onLock=="function"&&i.onLock(w),typeof i.onNoteChanged=="function"&&i.onNoteChanged(function(){l()}));try{document.addEventListener("vilda:sync-merged",Qn7)}catch{}try{document.addEventListener("vildaProAccessChanged",function(){queueMicrotask(l)})}catch{}}function C() {
  try { document.body.classList.remove("js-loading"); } catch {}
  B();
  document.addEventListener("vildaProRenewalChanged", () => waitingForNotesRenewal());
  n("notesContainer").addEventListener("click", guardNotesClick, true);
  n("noteEditorSave").addEventListener("click", guardNotesClick, true);
  g(false);
  if (notesAuthPending()) {
    showNotesLoading();
    document.addEventListener("vilda:auth-boot-settled", l, {once:true});
  } else {
    l();
  }
  if (!u() && typeof p()?.onUnlock !== "function") {
    let attempts = 0;
    const timer = setInterval(() => {
      if (u()) { clearInterval(timer); l(); }
      else if (++attempts > 40) clearInterval(timer);
    }, 250);
  }
}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",C):C()})();
