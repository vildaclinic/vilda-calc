(function(f){"use strict";var j="vug-css",H=8e3,R=[".vug-backdrop{position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:24px 14px;overflow:auto;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}",'.vug{width:100%;max-width:430px;background:#fff;border-radius:16px;box-shadow:0 24px 60px rgba(0,20,24,.42);overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1a2b30;padding:22px 22px 18px}',".vug-head{display:flex;gap:13px;align-items:flex-start;margin-bottom:12px}",".vug-ic{flex:0 0 44px;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px}",".vug-ic.dirty{background:#fef3e2;color:#b45309}",".vug-ic.newp{background:#f3ecfe;color:#6d28d9}",".vug-kicker{font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}",".vug-kicker.dirty{color:#b45309}.vug-kicker.newp{color:#6d28d9}",".vug-ttl{font-size:17px;font-weight:700;color:#0f2b33;line-height:1.2;margin:2px 0 3px}",".vug-body{font-size:14px;color:#3f5a5c;line-height:1.55;margin:0 0 6px}",".vug-who{display:inline-flex;align-items:center;gap:7px;background:#f5fafb;border:1px solid #e2eef0;border-radius:9px;padding:6px 10px;margin:8px 0 2px;font-size:13.5px}",".vug-who b{color:#1a2b30;font-weight:700}",".vug-who .dot{width:8px;height:8px;border-radius:50%}",".vug-who .dot.dirty{background:#f59e0b}.vug-who .dot.newp{background:#a855f7}",".vug-ic.same{background:#e0f4f5;color:#00747e}",".vug-kicker.same{color:#00747e}",".vug-who .dot.same{background:#00838d}",".vug-note{color:#b45309;font-weight:600}",".vug-err{margin-top:10px;font-size:12.5px;color:#b91c1c;background:#fdecec;border:1px solid #f1c4c4;border-radius:9px;padding:8px 10px;display:none}",".vug-err.show{display:block}",".vug-actions{display:flex;flex-direction:column;gap:9px;margin-top:16px}",".vug-btn{display:flex;align-items:center;justify-content:center;gap:8px;border-radius:11px;padding:11px 14px;font-size:14px;font-weight:600;cursor:pointer;border:1.5px solid transparent;line-height:1;font-family:inherit}",".vug-btn:disabled{opacity:.6;cursor:default}",".vug-backdrop .vug-btn{border-radius:11px !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important}",".vug-backdrop .vug-btn.vug-primary{background:#00838d !important;color:#fff !important;border:1.5px solid #00838d !important;box-shadow:0 6px 16px rgba(0,131,141,.28) !important}",".vug-backdrop .vug-btn.vug-primary:hover:not(:disabled){background:#0b6e77 !important;border-color:#0b6e77 !important}",".vug-backdrop .vug-btn.vug-danger{background:#fff !important;color:#b91c1c !important;border:1.5px solid #f1c4c4 !important;box-shadow:none !important}",".vug-backdrop .vug-btn.vug-danger:hover:not(:disabled){background:#fdf4f4 !important}",".vug-backdrop .vug-btn.vug-ghost{background:#fff !important;color:#3f5a5c !important;border:1.5px solid #dbe6e8 !important;box-shadow:none !important}",".vug-backdrop .vug-btn.vug-ghost:hover:not(:disabled){background:#f5fafb !important}","@media(max-width:520px),(pointer:coarse) and (max-width:1366px){.vug-backdrop{align-items:stretch;padding:0;bottom:var(--vilda-dock-occ,calc(env(safe-area-inset-bottom,0px) + max(var(--vilda-shell-dock-h,0px),var(--mobile-dock-visible-lift,0px))))}.vug{max-width:none;min-height:100%;border-radius:0;box-shadow:none;display:flex;flex-direction:column;justify-content:center;padding-top:calc(22px + env(safe-area-inset-top,0px))}}"].join("");function p(){return f.document}function L(){return f.VildaSaveStatusIndicator||null}function _(){var e=L();try{return e&&typeof e.getState=="function"?e.getState():null}catch{return null}}function k(e){return e==="dirty"||e==="new_patient"}function S(e){return k(e)?"prompt":"proceed"}function N(e,t){var a=e==="clear",i=a?"wyczy\u015B\u0107":"wczytaj",s=a?"wyczyszczeniem":"wczytaniem";return t?{variant:"newp",kicker:"Nowy pacjent \u2014 niezapisany",title:"Zapisa\u0107 wpisane dane przed "+s+"?",body:a?"Wpisane dane nie s\u0105 jeszcze zapisane jako karta pacjenta. Wyczyszczenie p\xF3l je usunie.":"Wpisane dane nie s\u0105 jeszcze zapisane jako karta pacjenta. Wczytanie innego pacjenta je usunie.",primary:"Zapisz nowego i "+i,discard:"Odrzu\u0107 dane i "+i,cancel:"Anuluj"}:{variant:"dirty",kicker:"Niezapisane zmiany",title:"Zapisa\u0107 zmiany przed "+s+"?",body:a?"Bie\u017C\u0105cy pacjent ma zmiany, kt\xF3rych nie zapisano jako now\u0105 wersj\u0119 w karcie. Wyczyszczenie p\xF3l je usunie.":"Bie\u017C\u0105cy pacjent ma zmiany, kt\xF3rych nie zapisano jako now\u0105 wersj\u0119 w karcie. Je\u015Bli wczytasz innego pacjenta teraz, te zmiany przepadn\u0105.",primary:"Zapisz i "+i,discard:"Odrzu\u0107 zmiany i "+i,cancel:"Anuluj"}}function G(){var e=p();if(!e)return!0;for(var t=["lastName","firstName","name"],a=0;a<t.length;a++){var i=e.getElementById(t[a]);if(i&&typeof i.value=="string"&&i.value.trim()!=="")return!0}return!1}function Y(){var e=p();if(e){var t=e.getElementById("lastName")||e.getElementById("name")||e.getElementById("firstName");if(t&&typeof t.focus=="function")try{t.focus(),t.select&&t.select()}catch{}}}function J(e){if(e&&String(e).trim())return String(e).trim();var t=L();try{var a=t&&typeof t.getLastPatientName=="function"?t.getLastPatientName():"";if(a&&String(a).trim())return String(a).trim()}catch{}var i=p();if(i){var s=((i.getElementById("lastName")||{}).value||"").trim(),o=((i.getElementById("firstName")||{}).value||"").trim(),d=(s+" "+o).trim();if(d)return d}return""}var v=null,E=!1;function B(){if(!E){var e=f.VildaVault;e&&typeof e.onPatientSaved=="function"&&(e.onPatientSaved(function(){if(v){var t=v;v=null;try{clearTimeout(t.timer)}catch{}try{t.proceed()}catch{}}}),E=!0)}}function q(){var e=p();if(!e)return!1;var t=e.getElementById("saveDataBtnSidebar");if(t&&typeof t.click=="function")try{return t.click(),!0}catch{}return!1}function Q(e,t){if(B(),!E){t("Nie mo\u017Cna potwierdzi\u0107 zapisu (brak po\u0142\u0105czenia z magazynem). Zapisz r\u0119cznie i spr\xF3buj ponownie.");return}if(v){try{clearTimeout(v.timer)}catch{}v=null}var a=f.setTimeout(function(){v=null,t("Nie uda\u0142o si\u0119 potwierdzi\u0107 zapisu w wyznaczonym czasie. Sprawd\u017A dane i spr\xF3buj ponownie.")},H);if(v={proceed:e,timer:a},!q()){try{clearTimeout(a)}catch{}v=null,t("Nie znaleziono przycisku zapisu. Zapisz r\u0119cznie i spr\xF3buj ponownie.")}}function n(e,t,a){var i=p(),s=i.createElement(e);if(t){for(var o in t)if(Object.prototype.hasOwnProperty.call(t,o)){var d=t[o];o==="class"?s.className=d:o==="text"?s.textContent=d:o.slice(0,2)==="on"&&typeof d=="function"?s.addEventListener(o.slice(2).toLowerCase(),d):d!=null&&s.setAttribute(o,d)}}return a!=null&&(Array.isArray(a)?a:[a]).forEach(function(u){u!=null&&s.appendChild(typeof u=="string"?i.createTextNode(u):u)}),s}function P(){var e=p();if(!(!e||e.getElementById(j))){var t=e.createElement("style");t.id=j,t.textContent=R,e.head.appendChild(t)}}
/* KLIRENS-NIEZAPISANY-POMIAR: loading a patient replaces the specimen too.
 * Inspect only the current document and same-origin panels of this shell.
 * No clinical values or patient data leave their owning document.
 */
R += ".vug--klirens .vug-btn{min-height:48px;font-size:16px;line-height:1.4;white-space:normal}.vug .vug-btn[hidden]{display:none!important}";
R += ".vug-native{width:auto;height:auto;max-width:none;max-height:none;margin:0;border:0}.vug-native:not([open]){display:none}.vug-native::backdrop{background:transparent}";
/* P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): wybór innej osoby
 * przy otwartej wizycie zawsze pyta o jej zakończenie, w jednym oknie. Zapis idzie
 * tą samą ścieżką co „Zapisz i wczytaj”; okno nie zmienia danych ani reguł zapisu. */
R += ".vug--visit{max-width:580px;padding:24px 26px 20px}.vug--visit .vug-head{margin-bottom:14px}" +
  ".vug-kicker.visit{color:#5a7274}.vug-ic.visit{background:#e0f4f5;color:#00747e}" +
  ".vug-x{flex:0 0 44px;width:44px;height:44px;margin:-8px -10px 0 auto;border:0;border-radius:10px;background:transparent;color:#4f696e;display:flex;align-items:center;justify-content:center;cursor:pointer;font:inherit;font-size:22px;line-height:1}" +
  ".vug-x:hover:not(:disabled){background:#f5fafb}.vug-x:disabled{opacity:.5;cursor:default}" +
  ".vug-switch{display:flex;flex-direction:row;align-items:stretch;gap:10px;margin:4px 0 14px}" +
  ".vug-card{flex:1 1 0;min-width:0;background:#f4f8f8;border:1px solid #dbe7e8;border-radius:12px;padding:12px 14px}" +
  ".vug-card.is-dirty{background:#fdf8ef;border-color:#f2cf95}.vug-card.is-target{background:#fff;border-color:#9fcfcc}" +
  ".vug-card-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-height:20px}" +
  ".vug-card-label{font-size:12px;font-weight:600;color:#5a7274;white-space:nowrap}" +
  ".vug-pill{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;border-radius:999px;padding:2px 8px;white-space:nowrap}" +
  ".vug-pill.saved{color:#15803d;background:#eaf6ee}.vug-pill.dirty{color:#7c3a06;background:#fdf0dc}.vug-pill.draft{color:#4f696e;background:#eef3f4}" +
  ".vug-card-name{font-size:16px;font-weight:650;color:#1d4148;line-height:21px;margin-top:2px;overflow-wrap:anywhere}" +
  ".vug-card-meta{font-size:13.5px;color:#4f696e;line-height:18px}" +
  ".vug-card-note{margin-top:8px;font-size:12.5px;font-weight:600;color:#087b7d}" +
  ".vug-arrow{align-self:center;flex:none;color:#5a7274;font-size:20px;line-height:1}" +
  ".vug--visit .vug-body{font-size:14.5px;color:#4f696e;line-height:21px;margin:0 0 4px}" +
  ".vug--visit .vug-actions{flex-direction:row;flex-wrap:wrap;align-items:center;gap:10px;margin-top:18px}" +
  ".vug--visit .vug-btn{min-height:48px;padding:0 20px;font-size:15px}" +
  ".vug-backdrop .vug-btn.vug-link{background:transparent !important;border-color:transparent !important;box-shadow:none !important;color:#0b5f66 !important;min-height:44px}" +
  ".vug-backdrop .vug-btn.vug-link.vug-danger{color:#b91c1c !important}" +
  ".vug-backdrop .vug-btn.vug-link:hover:not(:disabled){background:#f5fafb !important}" +
  ".vug--visit .vug-cancel{display:none}.vug-links{display:flex;flex-basis:100%;align-items:center;justify-content:space-between;gap:8px}" +
  ".vug-links .vug-btn{flex:0 1 auto;white-space:nowrap;padding:0 10px}" +
  "@media(max-width:520px),(pointer:coarse) and (max-width:1366px){" +
  // As in mockup T4 the sheet covers the dock; the shell hides it (P-MODALE).
  ".vug-backdrop.vug-backdrop--sheet{align-items:flex-end;bottom:0}" +
  ".vug-backdrop--sheet .vug--visit{min-height:0;max-height:100%;overflow:auto;border-radius:24px 24px 0 0;justify-content:flex-start;box-shadow:0 -12px 32px -12px rgba(15,40,45,.35);padding:10px 20px calc(20px + env(safe-area-inset-bottom,0px))}" +
  ".vug--visit::before{content:\"\";display:block;width:40px;height:4px;border-radius:2px;background:#cbdcde;margin:0 auto 14px;flex:none}" +
  ".vug--visit .vug-x{display:none}.vug--visit .vug-cancel{display:flex}" +
  ".vug-switch{flex-direction:column;gap:2px;margin:0 0 12px}.vug-arrow{transform:rotate(90deg);font-size:18px}" +
  ".vug--visit .vug-card{padding:10px 14px}.vug--visit .vug-body{font-size:14px;line-height:20px}" +
  ".vug--visit .vug-actions{flex-direction:column;align-items:stretch;margin-top:14px}.vug--visit .vug-btn{font-size:16px}" +
  ".vug--visit .vug-btn.vug-link{min-height:44px}}";
// Pytanie zadane przez stronę: przyciski są przygaszone, dopóki nie przyjmują odpowiedzi.
R += ".vug[tabindex]{outline:none}.vug--wait .vug-btn{opacity:.55;cursor:default}";
function VildaVisitSwitchCard(label, card, pill) {
  card = card || {};
  return n("div", { class: "vug-card" + (pill ? pill.className === "dirty" ? " is-dirty" : "" : " is-target") }, [
    n("div", { class: "vug-card-top" }, [n("span", { class: "vug-card-label", text: label }),
      pill ? n("span", { class: "vug-pill " + pill.className, text: pill.text }) : null]),
    n("div", { class: "vug-card-name", text: String(card.name || "Pacjent") }),
    card.meta ? n("div", { class: "vug-card-meta", text: String(card.meta) }) : null,
    card.note ? n("div", { class: "vug-card-note", text: String(card.note) }) : null
  ]);
}
function VildaVisitSwitchCopy(visit, mainDirty, copy) {
  var draft = visit.draft === true, saveAvailable = !!copy.primary;
  if (mainDirty) {
    return { variant: "dirty", kicker: "Niezapisane zmiany w otwartej wizycie",
      title: "Zakończ wizytę, zanim otworzysz innego pacjenta",
      body: !saveAvailable ? copy.body : draft
        ? "Nowa wizyta nie jest jeszcze zapisana. Zapisz ją, żeby trafiła do historii pacjenta. Odrzucenie usunie wpisane dane."
        : "Zapisz zmiany, żeby trafiły do dokumentacji wizyty. Odrzucenie usuwa tylko zmiany wprowadzone od ostatniego zapisu; zapisane wcześniej dane zostają.",
      primary: saveAvailable ? "Zapisz, zakończ wizytę i przejdź" : "", discard: "Odrzuć zmiany i przejdź", cancel: "Anuluj",
      pill: { className: "dirty", text: "Niezapisane zmiany" } };
  }
  return { variant: "visit", kicker: "Otwarta wizyta", title: "Najpierw zakończ otwartą wizytę",
    body: draft
      ? "Nowa wizyta nie ma jeszcze wpisanych danych. Szkic zostanie zamknięty bez zapisu; historia pacjenta się nie zmieni."
      : "Wizyta jest zapisana i zostanie w historii pacjenta. Poprawki zrobisz później przez „Edytuj wizytę”.",
    primary: "", discard: draft ? "Zamknij szkic i przejdź" : "Zakończ wizytę i przejdź", cancel: "Anuluj",
    pill: draft ? { className: "draft", text: "Pusty szkic" } : { className: "saved", text: "Zapisano" } };
}
function VildaKlirensGuardHasPending() {
  var root = f, windows = [f], seen = [];
  try {
    if (f.parent && f.parent !== f && f.parent.VildaShell &&
        f.parent.VildaShell.protokolPanelu >= 1) root = f.parent;
  } catch (_) { /* isolated parent: the local guard still applies */ }
  if (root !== f) windows.push(root);
  for (var index = 0; index < windows.length && index < 32; index += 1) {
    var current = windows[index];
    if (!current || seen.indexOf(current) !== -1) continue;
    seen.push(current);
    try {
      var api = current.ClcrVisitSave;
      if (api && typeof api.hasUnsavedMeasurement === "function" &&
          api.hasUnsavedMeasurement()) return true;
      if (root.VildaShell && root.VildaShell.protokolPanelu >= 1) {
        for (var child = 0; current.frames && child < current.frames.length; child += 1) {
          windows.push(current.frames[child]);
        }
      }
    } catch (_) { /* cross-origin/unloaded panel has no accessible calculation */ }
  }
  return false;
}
function VildaKlirensGuardCopy(reason, mainDirty, original) {
  var clear = reason === "clear", copy = Object.assign({}, original);
  copy.cancel = "Wróć do obliczenia";
  if (!mainDirty) {
    return {
      variant: "dirty", kicker: "Niezapisane obliczenie Klirensu",
      title: "Odrzucić obliczenie Klirensu?",
      body: clear
        ? "Wyczyszczenie formularza odrzuci niezapisane oznaczenia i wynik Klirensu. Wróć do obliczenia, aby je zachować."
        : "Wczytanie pacjenta odrzuci niezapisane oznaczenia i wynik Klirensu. Wróć do obliczenia, aby je zachować.",
      primary: "", discard: clear ? "Odrzuć obliczenie i wyczyść" : "Odrzuć obliczenie i wczytaj",
      cancel: copy.cancel
    };
  }
  copy.primary = clear ? "Zapisz dane pacjenta i wyczyść" : "Zapisz dane pacjenta i wczytaj";
  copy.discard = clear ? "Odrzuć dane i obliczenie, wyczyść" : "Odrzuć dane i obliczenie, wczytaj";
  return copy;
}
function VildaKlirensGuardNote(reason) {
  return "Zapis danych pacjenta nie zapisuje wyniku Klirensu w Badaniach. " +
    (reason === "closePatient" ? "Zamknięcie karty" : reason === "clear" ? "Wyczyszczenie" : "Wczytanie") +
    " odrzuci obliczenie także po zapisie danych pacjenta. Wróć do obliczenia, aby je zachować.";
}

var b=!1, openedQuestion = null;
/* Destructive actions inspect the current form. Reading this decision never
 * flushes autosave, publishes a new saved reference, or waits for debounce. */
function VildaGuardCurrentDecision() {
  var indicator = L();
  if (!indicator || typeof indicator.getCurrentDecision !== "function") {
    try {
      return { ready: true, state: typeof indicator?.getState === "function" ? indicator.getState() : null, legacy: true };
    } catch (_) { return { ready: false, state: "error", legacy: true }; }
  }
  try {
    var decision = indicator.getCurrentDecision();
    return { ready: !!(decision && decision.ready === true), state: decision && decision.state,
      scope: decision && decision.scope, indicator: indicator, legacy: false,
      planConflict: decision && decision.ready !== true && decision.planConflict || null };
  } catch (_) { return { ready: false, state: "error", legacy: false }; }
}
// P-FORMULARZ-BEZ-KARTY: the indicator's qualifier of the fresh new_patient decision.
function VildaGuardUnboundForm() {
  try {
    var indicator = L();
    return indicator && typeof indicator.getUnboundForm === "function" ? indicator.getUnboundForm("new_patient") || null : null;
  } catch (_) { return null; }
}
function VildaGuardDecisionCurrent(decision, receipt) {
  if (decision.legacy) return true;
  if (decision.planConflict) {
    try { return L() === decision.indicator && decision.indicator.isCurrentPlanConflict?.(decision.scope) === true; } catch (_) { return false; }
  }
  if (!decision.ready || L() !== decision.indicator) return false;
  try {
    return receipt
      ? typeof decision.indicator.isCurrentDecisionAfterSave === "function" &&
        decision.indicator.isCurrentDecisionAfterSave(decision.scope, receipt) === true
      : typeof decision.indicator.isCurrentDecision === "function" &&
        decision.indicator.isCurrentDecision(decision.scope) === true;
  } catch (_) { return false; }
}
function VildaGuardDecisionOwner(decision) {
  if (decision.legacy) return true;
  try {
    return decision.ready && L() === decision.indicator &&
      typeof decision.indicator.isCurrentDecisionOwner === "function" &&
      decision.indicator.isCurrentDecisionOwner(decision.scope) === true;
  } catch (_) { return false; }
}
function VildaGuardUnavailable(changed, state) {
  try {
    var message = changed ? "Formularz zmienił się. Wykonaj tę czynność ponownie."
      : "Trwa przygotowanie lub zapis danych. Spróbuj ponownie za chwilę.";
    if (state === "error") message = "Nie udało się potwierdzić stanu zapisu. Dane pozostają w formularzu.";
    if (typeof f.alert === "function") f.alert(message);
  } catch (_) { /* The action remains cancelled if a notification is unavailable. */ }
}
// P-PRO-HISTORY (decyzja właściciela 2026-12-22): dane wpisane w innym planie lub
// przed zalogowaniem można tylko odrzucić. Okno nie pokazuje, czyje to dane.
function VildaGuardPlanCopy(reason, kept) {
  var entries = f.VildaDataImportExport?.openEntries?.() || {}, others = entries.others ? "Usunie też dane wpisane w innych kalkulatorach. " : "";
  if (reason === "opened") return VildaGuardKeptDraftCopy(kept, entries, others);
  var end = reason === "closePatient" ? ["zamknąć kartę", "zamknij"] : reason === "clear" ? ["wyczyścić formularz", "wyczyść"] : ["przejść dalej", "przejdź dalej"];
  // Blokuje sam szkic. To, co jest w formularzu, wpisano już w bieżącym planie. Gdy plan szkicu wrócił
  // w otwartej stronie, szkicu nie trzeba odrzucać, wystarczy odświeżyć stronę.
  if (kept) return { variant: "dirty", kicker: "Niezapisany szkic", title: "Odrzucić szkic i " + end[0] + "?",
    body: "W tej karcie przeglądarki czeka niezapisany szkic" + (kept.returned
      ? ". Aby do niego wrócić, wybierz „Anuluj” i odśwież stronę. "
      : " " + VildaGuardDraftSource(kept)[0] + ". Dopóki go nie odrzucisz, nie zapiszesz nowych danych. ") +
      "Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. " + others + "Zapisane karty pacjentów się nie zmienią.",
    primary: "", discard: "Odrzuć szkic i " + end[1], cancel: "Anuluj" };
  return { variant: "dirty", kicker: "Dane z innego planu lub sprzed zalogowania", title: "Odrzucić te dane i " + end[0] + "?",
    body: "Wpisano je w innym planie albo przed zalogowaniem na to konto. Nie można ich zapisać ani przenieść. " +
      "Odrzucenie usunie wszystko z formularza. " + others + "Zapisane karty pacjentów się nie zmienią.",
    primary: "", discard: "Odrzuć dane i " + end[1], cancel: "Anuluj" };
}
// Niezapisany szkic, który został w tej karcie przeglądarki. Bez nazwiska i bez treści:
// szkic mógł wpisać ktoś, kto pracował tu przed zalogowaniem. Wylogowanie, także po
// bezczynności, usuwa niezapisaną pracę tej karty przeglądarki (vildaEndTabSession).
function VildaGuardDraftSource(kept) {
  return {
    pro: ["z planu PRO", "wpisano w planie PRO. W planie bezpłatnym nie można ich zapisać."],
    free: ["z planu bezpłatnego", "wpisano w planie bezpłatnym. Nie można ich przenieść do PRO."],
    guest: ["sprzed zalogowania", "wpisano przed zalogowaniem na to konto. Nie można ich na nim zapisać."]
  }[kept.from];
}
// Zapis kalkulatora, np. Klirensu, nie ma oznaczenia planu. Gdy szkic formularza jest pusty, okno nie
// twierdzi więc, w którym planie wpisano te dane.
function VildaGuardKeptDraftCopy(kept, entries, others) {
  var from = VildaGuardDraftSource(kept), tools = entries.form === false;
  return { variant: "dirty", kicker: "Niezapisany szkic" + (tools ? "" : " " + from[0]), title: "Odrzucić niezapisany szkic?",
    body: (tools ? "W kalkulatorach są niezapisane dane. Mogą pochodzić " + from[0] + "." : "Te dane " + from[1]) + " „Odrzuć szkic” usunie je i " +
      (entries.page ? "wszystko, co jest teraz w formularzu. " : "wyczyści formularz. ") + (tools ? "" : others) + "Zapisane karty pacjentów się nie zmienią.",
    note: "„Zostaw” zachowa szkic do wylogowania (także automatycznego) lub zamknięcia tej karty przeglądarki. " + (kept.from === "pro"
      ? "Jeśli wcześniej odnowisz PRO, szkic wróci po odświeżeniu strony. Do tego czasu nie zapiszesz tu nowych danych."
      : "Dopóki go nie odrzucisz, nie zapiszesz tu nowych danych."),
    primary: "", discard: "Odrzuć szkic", cancel: "Zostaw" };
}
// Strona przywrócona przez „Wstecz” może mieć otwarte okno o szkicu, na który odpowiedziano już na
// innej stronie. Nowy szkic ma inny identyfikator, więc wymaga własnego pytania.
function VildaGuardKeptDraftId() {
  return f.VildaPersistence?.keptGrowthDraft?.()?.id || null;
}
// Blokadę zdejmuje tylko pełne „Wyczyść” tej strony; powłoka powtarza je w swoich
// panelach. Wynik: "done", "discarded" (wybór trzeba powtórzyć) albo "refused".
function VildaGuardDiscardPlanDraft(waiting) {
  var doc = p(), data = f.VildaDataImportExport, clcr = !!doc.getElementById("clcrForm");
  var button = doc.getElementById(clcr ? "clearBtn" : "clearAllDataBtn");
  if (!button || typeof data?.discardGrowthConflict !== "function") return "refused";
  return data.discardGrowthConflict(function () {
    if (clcr) {
      var event = new f.MouseEvent("click", { bubbles: true, cancelable: true, view: f });
      event.clcrClearPatient = true; button.dispatchEvent(event); return;
    }
    button.__vugClearBypass = true;
    try { button.click(); } finally { button.__vugClearBypass = false; }
  }, waiting);
}
// Rozpoznanie z Szybkiej ścieżki czeka w osobnym szkicu. Należy do odrzuconych danych.
function VildaGuardDropRapidDraft() {
  try { if (f.VildaPersistence.isGrowthSessionBlocked() === false) f.VildaUiIntents?.clear?.("rapid-draft"); } catch (_) {}
}
// Odrzucenie czyści też „Jednostki lab.”. Niezapisane wyniki zatrzymują je, jak „Wyczyść” z menu.
function VildaGuardLabResults() {
  var state = "ready";
  try { if (f.frameElement?.classList?.contains?.("app-pane")) state = f.parent.VildaShell?.getLabClearState?.() || "ready"; } catch (_) { state = "busy"; }
  return state === "ready" ? "" : state === "pending" ? "W Jednostkach lab. są niezapisane wyniki. Zapisz je lub wyczyść pola badania."
    : "Nie można teraz sprawdzić wyników. Dokończ pracę w Jednostkach lab. i spróbuj ponownie.";
}
function I(options) { return VildaGuardRunDecision(options, VildaGuardCurrentDecision()); }
function VildaGuardRunDecision(options, decision) {
  options = options || {};
  var proceed = typeof options.onProceed === "function" ? options.onProceed : function () {};
  var cancel = typeof options.onCancel === "function" ? options.onCancel : function () {};
  var plan = !decision.ready && !!decision.planConflict;
  if (!decision.ready && !plan || !VildaGuardDecisionCurrent(decision)) {
    cancel(); VildaGuardUnavailable(decision.ready || plan); return;
  }
  var reason = options.reason || "load", state = decision.state;
  var rapid = reason === "clear" && options.rapidClear && options.rapidClear.current() ? options.rapidClear : null;
  if (rapid && rapid.hasDraft()) state = "new_patient";
  // P-KLIRENS-WYCZYSC: clcrOnly to „Wyczyść dane Klirensu” — pacjent zostaje, więc
  // okno pyta wyłącznie o niezapisane obliczenie, bez zapisu danych pacjenta.
  var clcrOnly = options.clcrOnly === true;
  var closing = reason === "closePatient";
  // Dane laboratoryjne nie wchodzą do zapisu wizyty. Ten sam warunek
  // dotyczy wyboru z bazy i porzucenia karty przez Szybką ścieżkę.
  if (!clcrOnly && reason === "load" && f.frameElement?.classList?.contains?.("app-pane") &&
      f.parent?.VildaShell?.canReplaceLabOwner?.() === false) { cancel(); return; }
  var clcrPending = (clcrOnly || closing || reason === "load" || reason === "clear") && VildaKlirensGuardHasPending();
  // P-WIZYTA-ZMIANA-PACJENTA: an open visit is ended explicitly even when saved.
  var visit = reason === "load" && !clcrOnly && !rapid && state !== "new_patient" &&
    options.openVisit && typeof options.openVisit === "object" ? options.openVisit : null;
  if (visit && typeof visit.isCurrent === "function" && !visit.isCurrent()) { cancel(); VildaGuardUnavailable(true); return; }
  // P-PRO-HISTORY: „Wyczyść” i zamknięcie karty same zdejmują blokadę. Wczytanie musi
  // najpierw odrzucić dane; czeka na nie dokładnie ten wybór, który zadał pytanie.
  var planDraft = plan && !clcrOnly && (decision.planConflict === "draft" || state === "new_patient");
  var waiting = plan && reason === "load" ? f.VildaDataImportExport?.waitingPatientLoad?.() || null : null;
  function planProceed(next) {
    if (reason !== "load") { next(); VildaGuardDropRapidDraft(); return; }
    function again() { cancel(); try { f.alert("Dane odrzucono. Wybierz pacjenta ponownie."); } catch (_) {} }
    var result = b ? "refused" : VildaGuardDiscardPlanDraft(waiting);
    if (result !== "refused") VildaGuardDropRapidDraft();
    // Wyczyszczony formularz kończy swoje zerowe timery, zanim wypełni go nowy pacjent.
    if (result === "done") f.setTimeout(function () {
      if (waiting && f.VildaDataImportExport?.waitingPatientLoad?.() !== waiting) again(); else next();
    }, 0);
    else if (result === "discarded") again();
    else { cancel(); VildaGuardUnavailable(true); }
  }
  if (!planDraft && !visit && !(closing && options.confirmClean) && (clcrOnly || S(state) === "proceed") && !clcrPending) {
    if (plan && !clcrOnly) planProceed(proceed); else proceed();
    return;
  }
  if (decision.legacy) B();
  // Czynność lekarza ma własne pytanie. Pytanie zadane po otwarciu strony ustępuje mu bez wyboru.
  if (openedQuestion) openedQuestion.close();
  var doc = p();
  if (!doc || !doc.body) { if (closing) cancel(); else proceed(); return; }
  if (b) { if (closing) cancel(); return; }
  var modalOwner = options.modalOwner;
  if (modalOwner && (modalOwner.ownerDocument !== doc || modalOwner.localName !== "dialog" ||
      !modalOwner.open || !modalOwner.isConnected)) { cancel(); return; }
  var isNew = !closing && !clcrOnly && state === "new_patient", copy = N(reason, isNew), patient = J(options.patientLabel);
  var mainDirty = !clcrOnly && k(state);
  if (clcrPending) copy = VildaKlirensGuardCopy(reason, mainDirty, copy);
  if (modalOwner && mainDirty && !clcrPending) {
    copy.title = "Zapisać zmiany w otwartej wizycie?";
    copy.body = "W otwartej wizycie są niezapisane dane. Wybierz, co zrobić przed przejściem dalej.";
    copy.primary = "Zapisz i przejdź dalej";
    copy.discard = "Odrzuć zmiany i przejdź dalej";
  }
  if (mainDirty && !rapid && f.__VILDA_HOME_GABINET_PREVIEW__ === true) {
    const data = f.VildaDataImportExport;
    const calculation = reason === "clear" && isNew && doc.getElementById("clcrForm") && f.VildaProAccess?.hasAccess?.();
    const action = calculation ? data?.getHomeVisitSaveAction?.() :
      (data?.getWorkingVisitSaveAction || data?.getHomeVisitSaveAction)?.();
    // Loading the next patient is pending while this guard runs. The current
    // working visit may still be saved using the guard's operation-bound receipt.
    // A null action belongs to the ordinary calculator. An unavailable action
    // provider or a Gabinet without an editable visit must still fail closed.
    if (action !== null && !action?.visitId) copy = Object.assign({}, copy, {primary: "",
      body: "Formularz zawiera zmiany. " + (action?.reason || "Zapis wizyty jest dostępny w Gabinecie.")});
    if (reason === "clear" && !copy.primary) copy.title = "Odrzucić niezapisane dane i wyczyścić formularz?";
  }
  if (closing && mainDirty && doc.getElementById("clcrForm")) {
    // Klirens stores its own measured result in Badania. Its form does not
    // hold the authority to commit a particular revision of the open visit.
    copy = Object.assign({}, copy, {primary: "",
      body: "Aby zapisać zmiany wizyty, wróć do jej formularza. Wynik Klirensu możesz zapisać w Badaniach."});
  }
  // P-FORMULARZ-BEZ-KARTY (owner decision 2026-12-02): the form holds a kartoteka
  // patient's data without an open card. Saving it would create a duplicate patient,
  // so the question offers only to discard it. The decision and k() are unchanged.
  var unbound = isNew && !rapid && !clcrPending ? VildaGuardUnboundForm() : null;
  if (unbound) {
    var unboundName = unbound.name ? " " + unbound.name : "";
    copy = { variant: "dirty", kicker: "Formularz bez otwartej karty",
      title: "Odrzucić niezapisany formularz pacjenta" + unboundName + "?",
      body: "Dane w formularzu pochodzą z karty pacjenta, ale karta nie jest otwarta, więc nie można ich zapisać. " +
        (reason === "clear" ? "Wyczyszczenie pól je usunie." : "Wczytanie innego pacjenta je usunie."),
      primary: "", discard: reason === "clear" ? "Odrzuć formularz i wyczyść" : "Odrzuć formularz i wczytaj", cancel: "Anuluj" };
  }
  var saveBlocked = closing && mainDirty && !copy.primary;
  if (closing) {
    copy = Object.assign({}, copy, {
      title: "Zamknąć kartę pacjenta?",
      body: saveBlocked ? copy.body : mainDirty ? "W otwartej wizycie są niezapisane zmiany." :
        "Zamknięcie karty odrzuci niezapisane oznaczenia i wynik Klirensu.",
      primary: mainDirty ? "Zapisz i zamknij" : "",
      discard: "Odrzuć niezapisane zmiany i zamknij", cancel: "Wróć do wizyty"
    });
  }
  if (closing && !mainDirty && !clcrPending && options.confirmClean) {
    copy = { variant: "same", kicker: "Karta pacjenta", title: "Zamknąć kartę pacjenta?",
      body: "Wyczyścisz bieżącą pracę. Zapisana dokumentacja pozostanie w bazie.",
      primary: "", discard: "Wyczyść", cancel: "Anuluj" };
  }
  function planCopy() { return VildaGuardPlanCopy(reason, options.keptDraft || f.VildaPersistence?.keptGrowthDraft?.()); }
  var draftId = planDraft ? VildaGuardKeptDraftId() : null;
  if (planDraft) { visit = null; isNew = false; patient = null; saveBlocked = false; copy = planCopy(); }
  if (visit) copy = VildaVisitSwitchCopy(visit, mainDirty, copy);
  var note = planDraft ? [copy.note, clcrPending && reason !== "opened" ? "Odrzucenie usunie też niezapisane oznaczenia i wynik Klirensu." : ""].filter(Boolean).join(" ")
    : [options.extraNote, clcrPending && mainDirty ? VildaKlirensGuardNote(reason) : "",
    visit && clcrPending && !mainDirty ? "Przejście odrzuci też niezapisane oznaczenia i wynik Klirensu." : "",
    mainDirty && !clcrOnly && f.VildaOtyloscKartaUI?.dodanyPoZapisie?.() === true ? "Dodany wpis leczenia otyłości zostanie." : ""].filter(Boolean).join(" ");
  P(); b = true;
  var error = n("div", { class: "vug-err", role: "alert" });
  var save = n("button", { class: "vug-btn vug-primary", type: "button", text: copy.primary });
  var discard = n("button", { class: visit && !mainDirty ? "vug-btn vug-primary" : visit ? "vug-btn vug-link vug-danger" : "vug-btn vug-danger", type: "button", text: copy.discard });
  var back = n("button", { class: visit ? "vug-btn vug-link vug-cancel" : "vug-btn vug-ghost", type: "button", text: copy.cancel });
  var ret = visit ? n("button", { class: "vug-btn vug-ghost", type: "button", text: "Wróć do wizyty" }) : null;
  var dismiss = visit ? n("button", { class: "vug-x", type: "button", "aria-label": "Anuluj", text: "\u00D7" }) : null;
  var who = visit
    ? n("div", { class: "vug-switch" }, [VildaVisitSwitchCard("Teraz otwarta", visit.current, copy.pill),
      n("span", { class: "vug-arrow", "aria-hidden": "true", text: "→" }),
      VildaVisitSwitchCard("Otworzysz", visit.target, null)])
    : unbound
    ? n("div", { class: "vug-who" }, [n("span", { class: "dot dirty" }), n("span", {}, [n("span", { text: "W formularzu: " }), n("b", { text: (unbound.name || "pacjent") + " (bez otwartej karty)" })])])
    : isNew
    ? n("div", { class: "vug-who" }, [n("span", { class: "dot newp" }), n("span", {}, [n("span", { text: "W formularzu: " }), n("b", { text: "nowy pacjent (bez karty)" })])])
    : patient ? n("div", { class: "vug-who" }, [n("span", { class: "dot dirty" }), n("span", {}, [n("span", { text: "Otwarty: " }), n("b", { text: patient })])]) : null;
  var actions = !visit ? [save, discard, back]
    : mainDirty ? [save, ret, n("div", { class: "vug-links" }, [discard, back])] : [save, discard, ret, back];
  var dialog = n("div", { class: "vug" + (clcrPending ? " vug--klirens" : "") + (visit ? " vug--visit" : ""), tabindex: reason === "opened" ? "-1" : null,
    role: modalOwner ? null : "dialog", "aria-modal": modalOwner ? null : "true", "aria-label": modalOwner ? null : copy.title }, [
    n("div", { class: "vug-head" }, [visit ? null : n("div", { class: "vug-ic " + copy.variant, "aria-hidden": "true", text: isNew && !unbound ? "＋" : "✎" }),
      n("div", {}, [n("div", { class: "vug-kicker " + copy.variant, text: copy.kicker }), n("div", { class: "vug-ttl", text: copy.title })]), dismiss]),
    visit ? who : null,
    n("p", { class: "vug-body", text: copy.body }), note ? n("p", { class: "vug-body vug-note", text: String(note) }) : null,
    visit ? null : who, error, n("div", { class: "vug-actions" }, actions)
  ]);
  // A guard opened from a native dialog needs its own top-layer entry.
  var backdrop = modalOwner
    ? n("dialog", { class: "vug-backdrop vug-native", "aria-label": copy.title }, dialog)
    : n("div", { class: "vug-backdrop" + (visit ? " vug-backdrop--sheet" : "") }, dialog);
  var pending = null, closed = false, failedCloseSave = false;
  save.hidden = !copy.primary;
  save.disabled = saveBlocked;
  doc.body.appendChild(backdrop);
  if (modalOwner) {
    modalOwner.addEventListener("close", ownerClosed, { once: true });
    backdrop.addEventListener("cancel", function (event) { event.preventDefault(); if (!back.disabled) finish(cancel); });
    try { backdrop.showModal(); } catch (_) { finish(cancel); return; }
  }
  function ownerClosed() { finish(cancel); }
  function releaseRequest(request) {
    f.clearTimeout(request.timer);
    if (request.restoreListener) {
      doc.removeEventListener("vilda:dob-restored", request.restoreListener);
      request.restoreListener = null;
    }
    if (request.questionListener) {
      doc.removeEventListener("vilda:save-question", request.questionListener);
      request.questionListener = null;
    }
  }
  function close() {
    if (closed) return;
    closed = true; b = false; openedQuestion?.release(); openedQuestion = null;
    if (pending) { releaseRequest(pending); pending = null; }
    if (modalOwner) {
      modalOwner.removeEventListener("close", ownerClosed);
      if (backdrop.open) backdrop.close();
    }
    try { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); } catch (_) {}
    try { doc.removeEventListener("keydown", escape, true); } catch (_) {}
  }
  function finish(callback) { close(); if (typeof callback === "function") try { callback(); } catch (_) {} }
  function stale() { finish(cancel); VildaGuardUnavailable(true); }
  function showError(message) { error.textContent = message; error.className = "vug-err show"; }
  function saving(value) {
    save.disabled = value; discard.disabled = value; back.disabled = value;
    if (ret) ret.disabled = value;
    if (dismiss) dismiss.disabled = value;
    save.textContent = value ? "Zapisywanie…" : copy.primary;
  }
  function currentAction() {
    if (options.isCurrent && !options.isCurrent()) return false;
    if (visit && typeof visit.isCurrent === "function" && !visit.isCurrent()) return false;
    if (VildaGuardDecisionCurrent(decision)) return true;
    if (!failedCloseSave || !VildaGuardDecisionOwner(decision)) return false;
    const fresh = decision.indicator.getUnchangedDecisionAfterSaveError?.(decision.scope);
    if (!fresh) return false;
    failedCloseSave = false;
    decision.scope = fresh.scope;
    return true;
  }
  function failedWrite(message, cancelled) {
    failedCloseSave = closing || cancelled === true;
    saving(false); showError(message);
    // The question took the focus and is gone; without it Tab would leave this dialog.
    if (cancelled) try { save.focus(); } catch (_) {}
  }
  function startOwnSave() {
    var api = f.VildaDataImportExport;
    if (!api || typeof api.saveUserDataWithReceipt !== "function") {
      saving(false); showError("Nie udało się uruchomić zapisu. Odśwież aplikację i spróbuj ponownie."); return;
    }
    var request = { timer: null, receipt: null, restoreListener: null, questionListener: null }; pending = request;
    function active() { return !closed && pending === request; }
    function startLimit() {
      request.timer = f.setTimeout(function () {
        if (!settled()) return;
        if (request.receipt) { finish(cancel); VildaGuardUnavailable(false); return; }
        if (!VildaGuardDecisionOwner(decision)) { stale(); return; }
        saving(false);
        showError("Nie udało się potwierdzić zapisu w wyznaczonym czasie. Sprawdź dane i spróbuj ponownie.");
      }, H);
    }
    // P-BRAMA-WIEK-DZIEN: the save can stop to ask the doctor about measurements changed
    // elsewhere. The limit measures the save alone: it pauses for the question and starts
    // again with the answer.
    request.questionListener = function (event) {
      if (!active()) return;
      f.clearTimeout(request.timer);
      if (event.detail && event.detail.open === false) startLimit();
    };
    doc.addEventListener("vilda:save-question", request.questionListener);
    startLimit();
    function settled() {
      if (!active()) return false;
      releaseRequest(request); pending = null; return true;
    }
    function continueAfterSave() {
      if (!active()) return;
      try {
        var dob = f.VildaDobAge;
        if (dob && typeof dob.restorePending === "function" && dob.restorePending()) {
          if (!request.restoreListener) {
            request.restoreListener = continueAfterSave;
            doc.addEventListener("vilda:dob-restored", request.restoreListener);
            // The existing boundary may have settled just before registration.
            // Recheck its counter; an event alone never authorizes the replay.
            continueAfterSave();
          }
          return;
        }
      } catch (_) {
        if (settled()) { finish(cancel); VildaGuardUnavailable(false); }
        return;
      }
      if (!settled()) return;
      if (!VildaGuardDecisionCurrent(decision, request.receipt)) { stale(); return; }
      // A caller handing off to the native form can revalidate this same own
      // receipt while the cached Saved label is still being published. This
      // opaque RAM proof carries no patient payload and grants no other path.
      var ownSave = Object.freeze({ indicator: decision.indicator, scope: decision.scope, receipt: request.receipt });
      finish(function () { proceed(ownSave); });
    }
    var promise;
    try { promise = api.saveUserDataWithReceipt({ showTooltip: typeof f.showTooltip === "function" ? f.showTooltip : null }); }
    catch (failure) {
      if (settled()) {
        if (!VildaGuardDecisionOwner(decision)) { stale(); return; }
        failedWrite(failure && failure.message || "Nie udało się zapisać danych. Spróbuj ponownie.");
      }
      return;
    }
    Promise.resolve(promise).then(function (receipt) {
      if (!active()) return;
      if (!receipt || receipt.saved !== true || typeof receipt.patientId !== "string" || !receipt.patientId) {
        if (!settled()) return;
        if (!VildaGuardDecisionOwner(decision)) { stale(); return; }
        var cancelled = !!receipt && receipt.reason === "cancelled";
        failedWrite(cancelled ? "Zapis anulowany — nic nie zmieniono."
          : "Nie potwierdzono zapisu danych. Sprawdź formularz i spróbuj ponownie.", cancelled); return;
      }
      request.receipt = receipt;
      continueAfterSave();
    }, function (failure) {
      if (settled()) {
        if (!VildaGuardDecisionOwner(decision)) { stale(); return; }
        failedWrite(failure && failure.message || "Nie udało się zapisać danych. Spróbuj ponownie.");
      }
    });
  }
  save.addEventListener("click", function () {
    if (save.disabled) return;
    if (!currentAction()) { stale(); return; }
    if (rapid) { finish(options.onRapidSave); return; }
    if (isNew && !G()) { finish(cancel); Y(); return; }
    error.className = "vug-err"; failedCloseSave = false; saving(true);
    if (decision.legacy) Q(function () { finish(proceed); }, function (message) { saving(false); showError(message); });
    else startOwnSave();
  });
  discard.addEventListener("click", function () {
    if (discard.disabled) return;
    if (!currentAction()) { stale(); return; }
    var otherDraft = planDraft && VildaGuardKeptDraftId() !== draftId;
    if (otherDraft && reason !== "opened") { stale(); return; }
    if (reason === "opened") {
      if (otherDraft) { close(); VildaGuardPlanLater(0); return; }
      var results = VildaGuardLabResults();
      if (results) { showError(results); return; }
      // Formularz wypełnił się już przy otwartym oknie. Odpowiedź musi dotyczyć prawdziwego tekstu.
      if (planCopy().body !== copy.body) { close(); VildaGuardPlanLater(0); return; }
    }
    // P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-08): a caller that
    // passes onDiscard learns what this question named for discarding, so the
    // pane loading the next person does not ask about the same changes again.
    var shown = Object.freeze({ changes: mainDirty, clcr: clcrPending });
    var next = typeof options.onDiscard === "function" ? function () { options.onDiscard(shown); } : proceed;
    finish(plan && !clcrOnly ? function () { planProceed(next); } : next);
  });
  back.addEventListener("click", function () { if (!back.disabled) finish(cancel); });
  if (dismiss) dismiss.addEventListener("click", function () { if (!dismiss.disabled) finish(cancel); });
  if (ret) ret.addEventListener("click", function () {
    if (ret.disabled) return;
    // The caller records the choice before the pending load is cancelled,
    // then reopens the visit once that load has released its lock.
    finish(function () {
      try { if (typeof visit.onReturn === "function") visit.onReturn(); } catch (_) {}
      cancel();
    });
  });
  function escape(event) {
    if (event && event.key === "Escape") {
      event.stopPropagation();
      if (modalOwner) event.preventDefault();
      if (!back.disabled) finish(cancel);
    }
  }
  if (reason === "opened") openedQuestion = { close: close, backdrop: backdrop, id: options.keptDraft.id,
    generation: f.VildaPersistence.growthGeneration(), release: VildaGuardCalmAnswer(doc, backdrop, dialog) };
  doc.addEventListener("keydown", escape, true);
  backdrop.addEventListener("click", function (event) { if (event.target === backdrop && !back.disabled) finish(cancel); });
  try {
    (visit ? (mainDirty ? (save.hidden ? ret : save) : discard) : reason === "opened" ? dialog : saveBlocked ? back : save.hidden ? discard : save).focus();
  } catch (_) {}
  dialog.addEventListener("keydown", function (event) {
    if (event.key !== "Tab") return;
    var buttons = [dismiss, save, discard, ret, back].filter(function (button) {
      return button && !button.disabled && !button.hidden && button.getClientRects().length > 0;
    });
    if (!buttons.length) return;
    var first = buttons[0], last = buttons[buttons.length - 1], active = doc.activeElement;
    // Z samego okna Tab prowadzi do bezpiecznego przycisku.
    if (active === dialog) { event.preventDefault(); back.focus(); }
    else if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  });
}
// Okno, które otwiera się samo, trafia w środek pisania, stuknięcia albo podwójnego kliknięcia. Odpowiedzią
// jest dopiero dotyk lub klawisz zaczęty po sekundzie spokoju od pokazania okna. Litera albo cyfra znaczy,
// że lekarz dalej pisze: fokus wraca na samo okno, w którym Enter i Spacja nic nie robią.
function VildaGuardCalmAnswer(doc, backdrop, dialog) {
  var timer = null, since = null, painted = false, closed = false, press = planPress ? false : null;
  var frame = typeof f.requestAnimationFrame === "function" ? function (next) { f.requestAnimationFrame(next); } : function (next) { f.setTimeout(next, 0); };
  function wait() {
    if (!painted || closed) return;
    since = null; dialog.classList.add("vug--wait"); f.clearTimeout(timer);
    timer = f.setTimeout(function () { since = f.performance?.now?.() || 0; dialog.classList.remove("vug--wait"); }, 1000);
  }
  // Dotyk sprzed tej chwili mógł czekać w kolejce, gdy strona była zajęta.
  function calm(event) { return since !== null && !(event.timeStamp < since); }
  function stop(event) { event.preventDefault(); event.stopImmediatePropagation(); }
  function key(event) {
    if (!event.isTrusted) return;
    var typed = !event.metaKey && (!event.ctrlKey || event.altKey) &&
      (event.key !== " " && String(event.key).length === 1 || /^(Backspace|Delete|Dead|Process|Unidentified)$/.test(event.key));
    var answer = /^(Tab|Enter|Escape| )$/.test(event.key), ready = calm(event);
    if (ready && !typed && !(answer && event.repeat)) return;
    wait();
    if (typed) dialog.focus();
    if (answer) stop(event);
  }
  function point(event) { if (event.isTrusted) { press = calm(event); if (!press) wait(); } }
  function click(event) {
    if (!event.isTrusted) return;
    // Bez dotyku klika klawiatura albo czytnik ekranu.
    var ready = event.detail > 1 ? false : event.detail > 0 && press !== null ? press : calm(event);
    press = null;
    if (!ready) { stop(event); wait(); }
  }
  // Stuknięcie, które otworzyło okno, przenosi potem fokus do pola pod oknem.
  function trap(event) { if (!closed && !backdrop.contains(event.target)) dialog.focus(); }
  dialog.classList.add("vug--wait");
  frame(function () { frame(function () { painted = true; wait(); }); });
  doc.addEventListener("keydown", key, true);
  doc.addEventListener("focusin", trap, true);
  backdrop.addEventListener("pointerdown", point, true);
  backdrop.addEventListener("click", click, true);
  return function () {
    closed = true; f.clearTimeout(timer);
    doc.removeEventListener("keydown", key, true); doc.removeEventListener("focusin", trap, true);
  };
}
// P-PRO-HISTORY (decyzja właściciela 2026-12-22): po otwarciu strony niezapisany szkic z innego
// planu lub sprzed zalogowania pyta sam, zanim lekarz wpisze dane, których nie zapisze.
// Blokada bez żadnych danych znika bez pytania. „Zostaw” obowiązuje w tej karcie
// przeglądarki, dopóki szkic, konto i plan są te same.
var PLAN_DRAFT_KEPT = "vilda:planDraftKept", planTimer = null, planDelay = 0, planLeft = null, planPress = false, planTyped = 0;
function VildaGuardPlanLater(delay) {
  if (planTimer !== null) f.clearTimeout(planTimer);
  planDelay = delay;
  planTimer = f.setTimeout(VildaGuardCheckPlanDraft, delay);
}
function VildaGuardPlanRetry() { if (planDelay < 16000) VildaGuardPlanLater(planDelay ? planDelay * 2 : 250); }
function VildaGuardPlanChanged() { planLeft = null; VildaGuardPlanLater(0); }
// Pytanie nie może zasłonić logowania ani innego okna, także okna powłoki.
function VildaGuardPageCovered(own) {
  try {
    return [f].concat(f.frameElement ? f.parent : []).some(function (view) {
      var doc = view.document;
      return !own && doc.visibilityState === "hidden" || doc.documentElement.classList.contains("vilda-auth-locked") ||
        Array.from(doc.querySelectorAll('dialog[open],[aria-modal="true"],#vilda-auth-ui-root .vilda-auth-screen,#vilda-auth-ui-root .vilda-auth-patients,' +
          '#vilda-auth-ui-root .vilda-auth-patient-card,#vilda-auth-ui-root .vilda-auth-overlay,#vildaLoadChoiceModal,#professionalOverlay,#rememberPwzOverlay,#zscoreLoadingOverlay'))
          .some(function (node) { return !own?.contains(node) && node.getClientRects().length > 0 && view.getComputedStyle(node).visibility !== "hidden"; });
    });
  } catch (_) { return true; }
}
// Baza pacjentów, Karta i ekrany otwierane z nich, np. „Dodaj pacjenta”, import i scalanie kart.
function VildaGuardDatabaseOpen() {
  return Array.from(f.document.querySelectorAll("#vilda-auth-ui-root .vilda-auth-screen,#vilda-auth-ui-root .vilda-auth-patients," +
    "#vilda-auth-ui-root .vilda-auth-patient-card,#vilda-auth-ui-root .vilda-auth-overlay"))
    .some(function (node) { return node.getClientRects().length > 0; });
}
function VildaGuardCheckPlanDraft(touched) {
  if (planTimer !== null) { f.clearTimeout(planTimer); planTimer = null; }
  try {
    var store = f.VildaPersistence, data = f.VildaDataImportExport, memory = store?.getStorage?.("session"), question = openedQuestion;
    function loading() { return data.waitingPatientLoad() || memory.getItem("vilda:pendingPatientLoad") !== null; }
    if (question) {
      // Odpowiedź w innym panelu, inny szkic, zmiana planu, przejście do innego panelu albo nowe okno: pytanie znika bez wyboru.
      if (!store.isGrowthSessionBlocked() || VildaGuardKeptDraftId() !== question.id || store.growthGeneration() !== question.generation || f.frameElement?.hidden ||
          memory.getItem(PLAN_DRAFT_KEPT) === question.id || loading() || VildaGuardPageCovered(question.backdrop)) question.close();
      VildaGuardPlanLater(250);
      return;
    }
    if (b || typeof data?.releaseEmptyGrowthConflict !== "function" || store?.isGrowthSessionBlocked?.() !== true ||
        f.frameElement?.hidden || planLeft === store.growthGeneration()) return;
    var kept = store.keptGrowthDraft();
    function left() { return kept && !kept.returned && memory.getItem(PLAN_DRAFT_KEPT) === kept.id; }
    if (left()) return;
    var decision = VildaGuardCurrentDecision();
    // Zdjęcie blokady odświeża pusty Start. Otwarte okno, także z wpisanymi już danymi, zniknęłoby lekarzowi z ekranu.
    if (decision.planConflict && VildaGuardDatabaseOpen()) return;
    if (decision.planConflict && data.releaseEmptyGrowthConflict(touched === true)) return;
    if (decision.planConflict === "draft" && !kept && data.detachEmptyForms()) { kept = store.keptGrowthDraft(); if (left()) return; }
    // Dane widoczne w formularzu mają pytanie przy czynności, która ich dotyczy.
    if (decision.planConflict === "draft" && (!kept || kept.returned)) { planLeft = store.growthGeneration(); return; }
    // DocPro pokazuje okno „Moduł profesjonalny” dopiero pod koniec otwierania strony.
    if (decision.planConflict !== "draft" || !data.keptDraftMayHoldData() || loading() || VildaGuardPageCovered() ||
        planDelay < 2000 && f.document.getElementById("professionalOverlay") && data.getInitialMainSessionRestoreState() === null) {
      // Koniec odtwarzania i zamknięcie okna nie zawsze mają zdarzenie. Kliknięcie sprawdza od razu.
      VildaGuardPlanRetry();
      return;
    }
    // Pytanie nie przerywa pisania. Czeka na dwie sekundy przerwy.
    if (Date.now() - planTyped < 2000) { VildaGuardPlanLater(2000); return; }
    VildaGuardRunDecision({ reason: "opened", keptDraft: kept,
      onProceed: function () { if (data.waitingPatientLoad() || VildaGuardDiscardPlanDraft(null) === "refused") { VildaGuardUnavailable(true); VildaGuardPlanChanged(); } },
      onCancel: function () {
        if (VildaGuardDecisionCurrent(decision)) try { memory.setItem(PLAN_DRAFT_KEPT, kept.id); } catch (_) { planLeft = store.growthGeneration(); }
        else VildaGuardPlanChanged();
      } }, decision);
    if (openedQuestion) VildaGuardPlanLater(250);
  } catch (_) { /* Bez pewnej odpowiedzi blokada zostaje, a pytanie zada czynność lekarza. */ }
}
function VildaGuardInstallPlanDraft(doc) {
  ["vilda:growth-mode-changed", "vilda:auth-boot-settled", "vilda:auth-hidden", "vilda:initial-main-session-restore-settled",
    "vilda:main-session-restored", "visibilitychange"].forEach(function (type) { doc.addEventListener(type, VildaGuardPlanChanged); });
  // Ostatnia chwila przed pierwszym wpisem.
  ["pointerdown", "focusin"].forEach(function (type) { doc.addEventListener(type, function () {
    if (type === "pointerdown") planPress = true;
    planDelay = 0; VildaGuardCheckPlanDraft(true);
  }, true); });
  ["pointerup", "pointercancel"].forEach(function (type) { doc.addEventListener(type, function () { planPress = false; }, true); });
  ["keydown", "input"].forEach(function (type) { doc.addEventListener(type, function (event) { if (event.isTrusted) planTyped = Date.now(); }, true); });
  try { if (f.frameElement) new f.MutationObserver(VildaGuardPlanChanged).observe(f.frameElement, { attributes: true, attributeFilter: ["hidden"] }); } catch (_) {}
}
function VildaGuardSamePatientReload(options) {
  options = options || {};
  var decision = VildaGuardCurrentDecision();
  if (k(decision.state) || decision.planConflict) {
    return VildaGuardRunDecision(Object.assign({}, options, { reason: "load" }), decision);
  }
  function cancel(changed) {
    if (typeof options.onCancel === "function") options.onCancel();
    VildaGuardUnavailable(changed, decision.state);
  }
  if (!decision.ready || decision.state === "error" || decision.state === "saving") return cancel(false);
  if (!VildaGuardDecisionCurrent(decision)) return cancel(true);
  return X(Object.assign({}, options, { onProceed: function () {
    if (!VildaGuardDecisionCurrent(decision)) return cancel(true);
    if (typeof options.onProceed === "function") return options.onProceed();
  } }));
}
function X(e){e=e||{};var t=typeof e.onProceed=="function"?e.onProceed:function(){},a=typeof e.onCancel=="function"?e.onCancel:function(){},i=p();if(!i||!i.body){t();return}if(b)return;P(),b=!0;var clcrPending=VildaKlirensGuardHasPending(),s=e.patientLabel&&String(e.patientLabel).trim()||"",o=n("button",{class:"vug-btn vug-primary",type:"button",text:clcrPending?"Odrzuć obliczenie i wczytaj ponownie":"Wczytaj ponownie"}),d=n("button",{class:"vug-btn vug-ghost",type:"button",text:clcrPending?"Wróć do obliczenia":"Anuluj"}),u=n("div",{class:"vug"+(clcrPending?" vug--klirens":""),role:"dialog","aria-modal":"true","aria-label":"Ten pacjent jest ju\u017C wczytany"},[n("div",{class:"vug-head"},[n("div",{class:"vug-ic same","aria-hidden":"true",text:"\u2139"}),n("div",{},[n("div",{class:"vug-kicker same",text:"Pacjent ju\u017C wczytany"}),n("div",{class:"vug-ttl",text:"Ten pacjent jest ju\u017C wczytany"})])]),n("p",{class:"vug-body",text:"Wybrany pacjent jest ju\u017C wczytany w tej karcie. Ponowne wczytanie przywr\xF3ci ostatni zapis z karty pacjenta (np. zmiany zapisane w innej karcie)."}),clcrPending?n("p",{class:"vug-body vug-note",text:"Ponowne wczytanie odrzuci niezapisane oznaczenia i wynik Klirensu. Wróć do obliczenia, aby je zachować."}):null,s?n("div",{class:"vug-who"},[n("span",{class:"dot same"}),n("span",{},[n("span",{text:"Pacjent: "}),n("b",{text:s})])]):null,n("div",{class:"vug-actions"},[o,d])]),y=n("div",{class:"vug-backdrop"},u);i.body.appendChild(y);function m(){b=!1;try{y.parentNode&&y.parentNode.removeChild(y)}catch{}try{i.removeEventListener("keydown",g,!0)}catch{}}function l(c){if(m(),typeof c=="function")try{c()}catch{}}o.addEventListener("click",function(){l(t)}),d.addEventListener("click",function(){l(a)});function g(c){c&&c.key==="Escape"&&(c.stopPropagation(),l(a))}i.addEventListener("keydown",g,!0),y.addEventListener("click",function(c){c.target===y&&l(a)});try{d.focus()}catch{}}function $(e){var t=e&&e.target;if(!t)return null;if(typeof t.closest=="function")try{return t.closest("#clearAllDataBtn, #clearBtn")}catch{return null}var a=t.id;return a==="clearAllDataBtn"||a==="clearBtn"?t:null}function T(event) {
  try {
    var button = $(event);
    if (!button) return;
    if (button.id === "clearBtn" && p()?.getElementById?.("clcrForm")) {
      // P-KLIRENS-WYCZYSC (decyzja właściciela 2026-11-12): pełne czyszczenie
      // pacjenta (znacznik clcrClearPatient) pyta już w menu bocznym. Zwykłe
      // kliknięcie czyści tylko dane Klirensu i pyta jedynie o niezapisane
      // obliczenie, gdy można je zapisać (otwarty sejf, nie gość).
      if (event.clcrClearPatient === true) return;
      if (button.__vugClearBypass) { button.__vugClearBypass = false; return; }
      if (event.isTrusted === false || f.VildaGuestMode === true) return;
      var vault = f.VildaVault;
      if (!vault || typeof vault.isUnlocked !== "function" || !vault.isUnlocked()) return;
      if (!VildaKlirensGuardHasPending()) return;
      if (typeof event.preventDefault === "function") event.preventDefault();
      if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
      var clcrDecision = VildaGuardCurrentDecision();
      if (!clcrDecision.ready && !clcrDecision.planConflict) { VildaGuardUnavailable(false); return; }
      VildaGuardRunDecision({ reason: "clear", clcrOnly: true, onProceed: function () {
        try { button.__vugClearBypass = true; button.click(); } catch (_) {}
      } }, clcrDecision);
      return;
    }
    if (button.__vugClearBypass) { button.__vugClearBypass = false; return; }
    if (event && event.isTrusted === false) return;
    if (button.id === "clearAllDataBtn" && (button.closest?.('[data-vhome-screen="analysis"]') || button.hasAttribute?.("data-close-patient"))) {
      event.preventDefault(); event.stopImmediatePropagation();
      var chrome = f.frameElement?.classList.contains("app-pane") ? f.parent.VildaChrome : f.VildaChrome;
      chrome?.requestPatientClose(button);
      return;
    }
    var decision = VildaGuardCurrentDecision();
    if (decision.ready && !k(decision.state) && !VildaKlirensGuardHasPending()) return;
    if (typeof event.preventDefault === "function") event.preventDefault();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    if (!decision.ready && !decision.planConflict) { VildaGuardUnavailable(false); return; }
    VildaGuardRunDecision({ reason: "clear", onProceed: function () {
      try { button.__vugClearBypass = true; button.click(); } catch (_) {}
    } }, decision);
  } catch (_) {
    // If deciding how to protect a clear failed, do not let the original
    // click reach the module listeners either.
    event?.preventDefault?.();
    event?.stopImmediatePropagation?.();
    VildaGuardUnavailable(false, "error");
  }
}
// A tool can finish restoring the current draft before the shell's clinical
// owner. Its read-only decision may request a native departure warning only.
// Never delegate a save, clear, patient switch or discard to the tool.
function VildaGuardToolUnloadWarning(){
  try{
    if(!f.VildaShell||f.VildaGuestMode||!f.VildaVault?.isUnlocked())return false;
    var id=f.sessionStorage.getItem("vildaCurrentPatientId"),user=f.VildaVault.getCurrentUser()?.userId;
    if(!id||!user)return false;
    var frame=p().getElementById("appPanes")?.querySelector("iframe.app-pane:not([hidden])");
    if(!frame||frame.hidden||!frame.isConnected)return false;
    var win=frame.contentWindow;
    if(!win||win.document!==frame.contentDocument||win.VildaGuestMode||!win.VildaVault?.isUnlocked()||
      win.VildaVault.getCurrentUser()?.userId!==user||win.sessionStorage.getItem("vildaCurrentPatientId")!==id||
      win.VildaPanelPacjent?.nieaktualny?.())return false;
    var indicator=win.VildaSaveStatusIndicator;
    if(!indicator?.isReadyForSharedReference?.())return false;
    var decision=indicator.getCurrentDecision();
    return decision?.ready===true&&k(decision.state);
  }catch{return false}
}
function D(e){try{/* P-POWLOKA-OBCY (2026-10-06): dokument nieaktualny (inna ramka powloki wczytala innego pacjenta) nie zapisze juz zmian, a powloka przeladowuje go przy pokazaniu - natywne okno "Opuscic strone?" zatrzymaloby panel na "Ladowanie". Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */var Gq5v=f.VildaPanelPacjent;if(Gq5v&&typeof Gq5v.nieaktualny=="function"&&Gq5v.nieaktualny())return}catch{}try{
  if(f.VildaHomeGabinet?.takeDocproDeparture?.(e) && !VildaKlirensGuardHasPending()) return;
  var decision=VildaGuardCurrentDecision(),cached=_(),api=f.VildaDataImportExport;
  var pending=!!(api&&typeof api.isSaveUserDataPending==="function"&&api.isSaveUserDataPending());
  var unsaved=decision.ready?k(decision.state):k(cached)||cached==="saving"||pending;
  if(decision.legacy&&decision.state==="hidden"&&cached==="hidden")unsaved=VildaGuardToolUnloadWarning();
  if(unsaved||VildaKlirensGuardHasPending()){
    if(e&&typeof e.preventDefault==="function")e.preventDefault();
    if(e)e.returnValue="";
    return "";
  }
}catch{}}var A=!1;function C(){if(!A){var e=p();if(!(!e||typeof e.addEventListener!="function")){e.addEventListener("click",T,!0),A=!0;VildaGuardInstallPlanDraft(e);try{typeof f.addEventListener=="function"&&f.addEventListener("beforeunload",D)}catch{}}}}try{var z=p();z&&typeof z.addEventListener=="function"&&(z.readyState==="loading"?z.addEventListener("DOMContentLoaded",C,{once:!0}):C())}catch{}var W={run:I,confirmSamePatientReload:VildaGuardSamePatientReload,STYLE_ID:j,install:C,isClearInstalled:function(){return A},_decide:S,_hasPendingKlirens:VildaKlirensGuardHasPending,_hasUnsaved:k,_copy:N,_onClearCaptureClick:T,_onBeforeUnload:D};try{f&&(f.VildaUnsavedGuard=W)}catch{}typeof module<"u"&&module.exports&&(module.exports=W)})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
