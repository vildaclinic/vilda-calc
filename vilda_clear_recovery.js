/* Recovery must work when the current panel, shell or navigation failed to boot.
 * Keep independent from patient data and from the scripts it protects. */
(function (win, doc) {
  "use strict";

  function host() {
    return win.frameElement?.matches("iframe.app-pane") ? win.parent : win;
  }

  // A lasting plan conflict is not ready to save either, but the guard can
  // answer it by asking to discard the data.
  function answerable(decision) {
    return decision?.ready === true || !!decision?.planConflict;
  }

  // Only an actual user request can read the fresh decision. Rendering
  // the sidebar checks for the protocol without touching the form.
  function ready(fresh = false) {
    try {
      const guard = win.VildaUnsavedGuard;
      return typeof host().VildaChrome?.requestPatientClose === "function" &&
        guard?.isClearInstalled?.() === true && typeof guard.run === "function" &&
        typeof win.VildaSaveStatusIndicator?.getCurrentDecision === "function" &&
        typeof win.VildaDataImportExport?.clearAllData === "function" &&
        typeof win.vildaExport?.clearAllData === "function" &&
        (!fresh || answerable(win.VildaSaveStatusIndicator.getCurrentDecision()));
    } catch { return false; }
  }

  function startLink(standalone) {
    // noopener is essential. A same-origin opener copies the tab's patient,
    // draft, navigation intents and sessionStorage keys into a new tab.
    const link = doc.createElement("a");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.href = standalone ? "index.html?standalone=1" : "app.html#/start";
    link.className = "vilda-auth-btn vilda-auth-btn-primary";
    link.textContent = "Otwórz Start";
    return link;
  }

  function open() {
    if (doc.getElementById("vildaClearRecovery")) return;
    const dialog = doc.createElement("dialog");
    dialog.id = "vildaClearRecovery";
    dialog.className = "vilda-auth-sheet";
    dialog.setAttribute("aria-labelledby", "vildaClearTitle");
    dialog.setAttribute("aria-describedby", "vildaClearDesc");
    const title = doc.createElement("h2");
    title.className = "vilda-auth-sheet-title";
    title.id = "vildaClearTitle";
    title.textContent = "Otworzyć czysty Start?";
    const message = doc.createElement("p");
    message.id = "vildaClearDesc";
    message.className = "vilda-auth-sheet-body";
    message.textContent = "Start otworzy się w nowej karcie. Bieżące okno pozostanie otwarte. Nie zamykaj go, dopóki nie sprawdzisz zapisu zmian.";
    const actions = doc.createElement("div");
    actions.className = "vilda-auth-sheet-actions";
    const cancel = doc.createElement("button");
    cancel.type = "button";
    cancel.className = "vilda-auth-btn vilda-auth-btn-ghost";
    cancel.textContent = "Anuluj";
    cancel.addEventListener("click", () => dialog.close());
    const link = startLink(!!doc.getElementById("appPanes") && !win.VildaShell);
    link.addEventListener("click", () => dialog.close());
    actions.append(cancel, link);
    dialog.append(title, message, actions);
    doc.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), {once: true});
    dialog.showModal();
  }

  // This capture precedes the document guard and the native handlers in
  // app.js, userData, persistence and individual modules. Missing a script
  // must never turn a guarded click into several independent partial clears.
  win.addEventListener("click", event => {
    const button = event.target?.closest?.("#clearAllDataBtn, #clearBtn");
    if (!button) return;
    let saving;
    try {
      saving = host().VildaShell?.isMenuSaving?.() || win.VildaDataImportExport?.isSaveUserDataPending?.();
      if (!saving && ready(event.isTrusted)) return;
    } catch { /* An incomplete save API cannot authorize a reset. */ }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.isTrusted && !saving) (host().VildaClearRecovery || win.VildaClearRecovery).open();
  }, true);

  win.VildaClearRecovery = Object.freeze({ready, open});
  // A partial update may miss both this script and the unsaved guard.
  // Native controls are inert in HTML until the capture listener is in place.
  const button = doc.querySelector("[data-clear-unready]");
  if (button) {
    button.disabled = false;
    button.removeAttribute("data-clear-unready");
  }

  // A missing shell/chrome script cannot mount its own error controls.
  // Leave the original document intact and use the independent Start entry.
  if (!doc.getElementById("appPanes")) return;
  const hasMenu = () => win.VildaShell && doc.querySelector("[data-menu-clear]");
  win.setTimeout(() => {
    if (hasMenu()) return;
    const fallback = doc.createElement("div");
    fallback.id = "appShellRecovery";
    fallback.className = "vilda-auth-sheet";
    const message = doc.createElement("p");
    message.className = "vilda-auth-sheet-body";
    message.textContent = "Nie udało się uruchomić menu aplikacji. Możesz otworzyć Start w nowej karcie.";
    fallback.append(message, startLink(true));
    doc.body.prepend(fallback);
    // A very slow connection may still complete the regular startup.
    win.addEventListener("load", () => { if (hasMenu()) fallback.remove(); }, { once: true });
  }, 8000);
})(window, document);
