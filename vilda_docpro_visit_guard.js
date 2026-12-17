/* DocPro follows the explicitly opened encounter. Visit actions are delegated
 * to the same patient- and visit-scoped writer as the sidebar. */
(function (w) {
  'use strict';
  const d = w.document;
  if (!d || w.__VILDA_HOME_GABINET_PREVIEW__ !== true || w.VildaDocproVisitGuard ||
      !/(?:^|\/)docpro\.html$/.test(w.location.pathname)) return;

  const fields = '.main-content input, .main-content select, .main-content textarea, ' +
    '#ghZWierszaPanel input, #ghZWierszaPanel select';
  // These are display/account/PDF choices, not edits to the patient's visit.
  const displayIds = new Set(['isDoctor', 'pwzNumber', 'pulseOnce', 'ghTherapyViewMode']);
  const actions = [
    '#dobClear', '#restoreStateBtn', '#advAddMeasurementBtn', '#advClearBtn',
    '#basicGrowthAddMeasurementBtn', '#basicGrowthClearBtn', '#intakeAddRow',
    '#resetSgaBirth', '#computeSgaBirth', '#btnZscorePalczewska', '#btnZscoreOlaf', '#computeZscoreBatch',
    '#obesityPrefillBtn', '#obesityMonDrugSuggest button.obs-act.sec', '#btnGhStart', '#btnGhContinue', '#btnGhEnd',
    '#btnGhRetro', '#btnGhRetroAdd', '#ghDamagedRemoveBtn', '#ghZWierszaZapisz',
    '#tzAdd90', '#tzAdd180', '#tzAddManual', '.gh-uszkodzone-napraw',
    '.edit-gh-pt-btn', '.delete-gh-pt-btn', '.obm-edit', '.obm-del', '.obm-msg-btn', '.bpm-del',
    '.remove-measure', '.remove-intake-row', '.remove-row', '.add-row',
    '[data-cel-wlasny-choice]', '[data-puberty-stage]', '#obesityDoseHints button[data-dawka]',
    '#therPenNote button[data-gh-dawka]', '#snackList button.icon', '#mealList button.icon',
    'button[onclick*="obesityAddTherapyPoint"]', 'button[onclick*="bisphosAddTherapyPoint"]',
    '#ghDeleteOverlay button:last-child'
  ].join(',');
  const controls = fields + ',' + actions;
  const owned = new Map(), watched = new WeakSet(), affected = new Set();
  let observer = null, queued = false, applying = false, paintedMode = null;
  let readOnly = false, editOwner = null;

  function embeddedShell() {
    try {
      const frame = w.frameElement;
      if (!frame?.classList.contains('app-pane') || w.parent === w) return {embedded: false, shell: null};
      return {embedded: true, shell: w.parent.VildaShell || null};
    } catch (_) { return {embedded: true, shell: null}; }
  }
  function state() {
    // Independent DocPro remains an independent calculator, including when no
    // patient has been selected. Only the opted-in app shell owns this gate.
    const context = embeddedShell(), shell = context.shell;
    if (!context.embedded) return {readOnly: false, mode: 'standalone'};
    if (!shell) return {readOnly: true, mode: 'preparing'};
    try {
      const api = w.VildaDataImportExport, auth = w.VildaAuthUI;
      if (d.readyState === 'loading' || !api || !auth?.isBootReady?.() ||
          api.isMainSessionRestorePending() || w.__vildaPersistRestoring || w.__vildaLustroWpis ||
          Number(w.__vildaPersistClearUntil || 0) > Date.now() || w.VildaPersistence?.isClearInProgress?.() ||
          w.VildaPanelPacjent?.nieaktualny?.() ||
          w.VildaDobAge?.restorePending?.() || !w.VildaDocproStatePersistence?.isReady?.())
        return {readOnly: true, mode: 'preparing'};
      const patientId = w.sessionStorage.getItem('vildaCurrentPatientId');
      if (!patientId) return w.VildaPanelPacjent?.wlasciciel?.()
        ? {readOnly: true, mode: 'preparing'} : {readOnly: false, mode: 'calculator'};
      // A patient is still bound while another document verifies the grant.
      // Only a form without a patient can fall back to the calculator.
      if (shell.hasHomePatientNavigation?.() === false || w.VildaProAccess?.hasAccess?.() === false)
        return {readOnly: true, mode: 'browse'};
      const writer = shell.captureHomeVisitWriter?.(w);
      return writer?.isCurrent() === true
        ? {readOnly: false, mode: 'edit', writer} : {readOnly: true, mode: 'browse'};
    } catch (_) { return {readOnly: true, mode: 'preparing'}; }
  }
  function isField(control) {
    if (!control?.matches?.(fields) || displayIds.has(control.id) ||
        control.name === 'palPdfLayout' ||
        control.closest('dialog, #vilda-auth-ui-root, [data-patient-report-pdf-dialog]')) return false;
    return !['hidden', 'button', 'submit', 'reset'].includes(String(control.type).toLowerCase());
  }
  function isAction(control) {
    return !!control?.matches?.(actions) && !!control.closest('.main-content, #ghDeleteOverlay, #ghZWierszaPanel');
  }
  function property(control) {
    if (!isField(control)) return 'disabled';
    return control.tagName === 'TEXTAREA' || control.tagName === 'INPUT' &&
      !['checkbox', 'radio', 'file', 'range', 'color'].includes(String(control.type).toLowerCase()) ? 'readOnly' : 'disabled';
  }
  function collectBranch(node, selector) {
    if (node.nodeType !== 1) return;
    affected.add(node);
    if (node.firstElementChild) for (const control of node.querySelectorAll(selector)) affected.add(control);
  }
  function readNativeChanges(records) {
    if (!readOnly) return;
    // Observe native policies while our lock is active. In particular, a DOB,
    // identity or GH controller can add/remove its own lock during restoration.
    // Our writes happen with this observer disconnected and cannot become the
    // baseline that is restored when the encounter becomes editable.
    for (const record of records || []) {
      if (record.type === 'childList') {
        for (const node of record.removedNodes) collectBranch(node, '[data-docpro-visit-readonly]');
        for (const node of record.addedNodes) collectBranch(node, controls);
        // Adding/removing a sibling can change which delete button is :last-child.
        if (record.target.closest?.('#ghDeleteOverlay'))
          for (const child of record.target.children) if (child.tagName === 'BUTTON') affected.add(child);
        continue;
      }
      affected.add(record.target);
      const item = owned.get(record.target);
      if (item &&
          record.attributeName === (item.property === 'readOnly' ? 'readonly' : 'disabled'))
        item.native = !!record.target[item.property];
    }
  }
  function observe() {
    if (observer && d.documentElement) observer.observe(d.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['readonly', 'disabled']
    });
  }
  function release(control, item) {
    if (item.guardOnly !== true) control[item.property] = item.native;
    if (item.aria === null) control.removeAttribute(item.ariaName);
    else control.setAttribute(item.ariaName, item.aria);
    control.removeAttribute('data-docpro-visit-readonly');
    owned.delete(control);
  }
  function bindVault() {
    const vault = w.VildaVault;
    if (!vault || watched.has(vault)) return;
    watched.add(vault);
    vault.onLock?.(refresh);
    vault.onUnlock?.(refresh);
  }
  let finishing = false, finishFeedbackVisit = null;
  function refreshFinish(mode) {
    const button = d.getElementById('docproFinishVisit');
    if (!button) return;
    const action = mode === 'edit' && w.VildaDataImportExport?.getWorkingVisitFinishAction?.();
    const feedback = d.getElementById('docproFinishFeedback');
    if (finishFeedbackVisit && (!action || finishFeedbackVisit.patientId !== action.patientId ||
        finishFeedbackVisit.visitId !== action.visitId)) {
      feedback.textContent = '';
      finishFeedbackVisit = null;
    }
    const disabled = !action || finishing || !!action.reason;
    const title = !action ? '' : action.reason || (finishing ? 'Trwa kończenie wizyty.' :
      'Zapisz zmiany i przejdź do podglądu tej wizyty.');
    if (button.disabled === disabled && button.title === title && button.hasAttribute('data-visit-active') === !!action) return;
    button.toggleAttribute('data-visit-active', !!action);
    if (button.disabled !== disabled) button.disabled = disabled;
    if (button.title !== title) button.title = title;
    d.dispatchEvent(new w.CustomEvent('vilda:docpro-finish-changed'));
  }
  async function finishVisit(event) {
    if (event.target?.id !== 'docproFinishVisit' || finishing || state().mode !== 'edit') return;
    const api = w.VildaDataImportExport;
    const action = api?.getWorkingVisitFinishAction?.();
    if (!action || action.reason) return;
    const feedback = d.getElementById('docproFinishFeedback');
    const previousToast = d.getElementById(w.VildaDymek?.ID);
    feedback.textContent = '';
    finishing = true;
    refreshFinish('edit');
    let finished = false;
    try { finished = await api.finishWorkingVisit(); }
    catch (_) { /* Report a failed write only while this visit is still open. */ }
    finally {
      finishing = false;
      const current = api.getWorkingVisitFinishAction();
      // The form's new refusal already has a polite live region. Keep the inline
      // fallback for silent failures, including when a previous toast remains.
      const toast = d.getElementById(w.VildaDymek?.ID);
      const explained = toast && toast !== previousToast && !toast.hidden && toast.textContent.trim() &&
        toast.dataset.visitFinishProblem === 'true';
      if (!finished && !explained && current?.visitId === action.visitId && current.patientId === action.patientId) {
        finishFeedbackVisit = action;
        feedback.textContent = current.reason || 'Wizyta nadal jest otwarta. Sprawdź stan zapisu przed jej zakończeniem.';
      }
      refresh();
    }
  }
  function refresh() {
    if (applying) return;
    bindVault();
    readNativeChanges(observer?.takeRecords());
    const next = state();
    if (next.writer || (editOwner && !w.VildaProAccess?.isRenewing?.())) editOwner = next.writer;
    refreshFinish(next.mode);
    // Invocation still validates the current native writer. Repainting every
    // field on each key/click is unnecessary when no native control changed.
    const changed = paintedMode !== next.mode;
    if (!changed && readOnly === next.readOnly && !affected.size) return;
    const enteringLock = !readOnly && next.readOnly;
    readOnly = next.readOnly;
    applying = true;
    observer?.disconnect();
    try {
      // Scan the whole document once on entering read-only mode. Thereafter
      // reconcile only changed controls, including moves into exempt dialogs.
      if (!readOnly) {
        for (const [control, item] of owned) release(control, item);
      } else for (const control of enteringLock ? d.querySelectorAll(controls) : affected) {
        let item = owned.get(control);
        if (!d.documentElement.contains(control) || (!isField(control) && !isAction(control))) {
          if (item) release(control, item);
          continue;
        }
        if (!item) {
          const key = property(control), ariaName = key === 'readOnly' ? 'aria-readonly' : 'aria-disabled';
          item = {property: key, native: !!control[key], ariaName, aria: control.getAttribute(ariaName),
            // The accepted native loader activates Restore programmatically.
            // Keep that path; trusted pointer/keyboard activation is guarded below.
            guardOnly: control.id === 'restoreStateBtn'};
          owned.set(control, item);
        }
        if (!item.guardOnly && control[item.property] !== true) control[item.property] = true;
        if (control.getAttribute(item.ariaName) !== 'true') control.setAttribute(item.ariaName, 'true');
        if (!control.hasAttribute('data-docpro-visit-readonly')) control.setAttribute('data-docpro-visit-readonly', '');
      }
      affected.clear();
      if (changed) d.documentElement.dataset.docproVisitMode = next.mode;
      paintedMode = next.mode;
    } finally { applying = false; observe(); }
    // A preloaded DocPro can become the current writer without another input
    // or restore event. Re-evaluate the native Save and Documents controls.
    if (changed) d.dispatchEvent(new w.CustomEvent('vilda:form-action-overlay-changed'));
  }
  function schedule(records) {
    readNativeChanges(records);
    if (queued) return;
    queued = true;
    w.queueMicrotask(() => { queued = false; refresh(); });
  }
  // A session ping during verification makes the PRO gate hide the form.
  // Keep the previous writer only as a witness to the exact open encounter.
  async function keepEditPosition() {
    const writer = editOwner, field = d.activeElement;
    if (!writer || !isField(field) || property(field) !== 'readOnly' ||
        !w.VildaProAccess?.isRenewing?.()) return;
    editOwner = null; // A storage ping and BroadcastChannel can report the same change.
    try {
      if (!writer.receiptCurrent()) return;
      const sequence = w.VildaDataImportExport.getApplyLoadedDataSequence();
      const left = w.scrollX, top = w.scrollY, value = field.value;
      const selection = typeof field.selectionStart === 'number'
        ? [field.selectionStart, field.selectionEnd, field.selectionDirection] : null;
      const verified = await Promise.all([w, writer.home, w.parent].map(view => view.VildaProAccess.waitForRenewal()));
      if (!verified.every(Boolean) || !writer.isCurrent() || readOnly ||
          sequence !== w.VildaDataImportExport.getApplyLoadedDataSequence() ||
          !field.isConnected || field.value !== value || field.disabled || field.readOnly || !field.getClientRects().length ||
          field.closest('[inert]') || !d.documentElement.classList.contains('vilda-pro-active') ||
          !d.hasFocus() || (d.activeElement !== d.body && d.activeElement !== field)) return;
      field.focus({preventScroll: true});
      if (d.activeElement !== field) return;
      if (selection) field.setSelectionRange(...selection);
      w.scrollTo({left, top, behavior: 'instant'});
    } catch (_) { /* A replaced or detached document cannot reclaim focus. */ }
  }
  function preventEdit(event) {
    // Native restore/calculation producers use synthetic events to present the
    // saved record; those events are not a clinician editing its fields.
    if (!event.isTrusted) return;
    const target = event.target?.closest?.('input, select, textarea, button, [role="button"]');
    if (!target || !isField(target) && !isAction(target)) return;
    refresh(); // Recheck the real owner at invocation, not just the last paint.
    if (!readOnly) return;
    if (event.type === 'keydown') {
      if (['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      if ((event.ctrlKey || event.metaKey) && !['v', 'x', 'z', 'y'].includes(event.key.toLowerCase())) return;
      if (isField(target) && property(target) === 'readOnly' &&
          ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    }
    if (event.type === 'click' && isField(target) && property(target) === 'readOnly') return;
    if (event.type === 'pointerdown' && isField(target) && property(target) === 'readOnly') return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  ['beforeinput', 'input', 'change', 'paste', 'cut', 'drop', 'keydown', 'pointerdown', 'click'].forEach(type =>
    d.addEventListener(type, preventEdit, true));
  d.addEventListener('click', finishVisit);
  d.addEventListener('vilda:session-changed', keepEditPosition, true);
  ['DOMContentLoaded', 'vilda:auth-loaded', 'vilda:auth-boot-settled', 'vilda:session-changed',
    'vilda:patient-loaded', 'vilda:user-state-cleared', 'vilda:persist-restored', 'vilda:main-session-restored',
    'vilda:state-restored', 'vilda:docpro-state-ready', 'vilda:dob-restored', 'vilda:home-encounter-changed',
    'vildaProRenewalChanged', 'vildaProAccessChanged']
    .forEach(type => d.addEventListener(type, refresh));
  w.addEventListener('pageshow', refresh);
  w.addEventListener('storage', event => {
    if (event.key === 'vildaCurrentPatientId' || event.key === null) refresh();
  });
  function nativeDisabled(control) {
    const item = owned.get(control);
    return item?.property === 'disabled' && !item.guardOnly ? item.native : !!control.disabled;
  }
  w.VildaDocproVisitGuard = Object.freeze({refresh, isReadOnly: () => state().readOnly, nativeDisabled});
  if (typeof w.MutationObserver === 'function') observer = new w.MutationObserver(schedule);
  refresh();
})(window);
