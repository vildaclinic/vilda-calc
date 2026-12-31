/* Opt-in B1 presentation of the authoritative native patient card.
 * Native AuthUI retains reads, computations, actions, routing and history.
 * This module only moves the supplied live nodes and presents their results.
 */
(function (w) {
  'use strict';
  if (!w || w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true || w.VildaHomePatientNative) return;
  var d = w.document, active = null, serial = 0, boundVaults = new WeakSet();
  var order = ['antro', 'treatment', 'traj', 'notes', 'timeline', 'lab', 'care'];
  var names = { antro: 'Status', treatment: 'Leczenie', traj: 'Siatki centylowe', notes: 'Notatki', timeline: 'Historia', lab: 'Badania', care: 'Plany opieki', reminders: 'Przypomnienia' };
  var focusActions = new Set(['new-diagnosis', 'edit-diagnosis', 'new-therapy', 'edit-therapy', 'show-therapy', 'show-gh', 'show-module', 'new-followup', 'edit-followup',
    'slot-docpro', 'slot-wlaczenie', 'slot-retry', 'slot-cancel', 'gh-add-visit', 'gh-start', 'gh-start-continue', 'gh-show-all', 'gh-points-retry']);

  function node(tag, className, value) {
    var item = d.createElement(tag);
    if (className) item.className = className;
    if (value != null) item.textContent = value;
    return item;
  }
  function button(label, callback, className) {
    var item = node('button', className || 'vhome-b1-button', label);
    item.type = 'button'; item.addEventListener('click', callback); return item;
  }
  function dateLabel(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.slice(8) + '.' + value.slice(5, 7) + '.' + value.slice(0, 4) : '';
  }
  function describeLegacy(panels) {
    if (!Array.isArray(panels)) return '';
    return [[panels[0], 'Leczenie GH / IGF-1'], [panels[2], 'Leczenie otyłości']].filter(function (entry) { return entry[0]; })
      .map(function (entry) {
        var state = entry[0].querySelector('.vilda-gh-summary-head .vilda-gh-summary-chip');
        return entry[1] + (state?.textContent ? ' · ' + state.textContent.trim() : '');
      }).join(' · ');
  }
  // P-GH-DO-KARTY, etap 1: the GH section reads the same visit payload as the
  // native GH panel (AuthUI: the first of the record's, or the selected visit's,
  // snapshots). The live panel node is handed over unchanged; nothing is copied.
  function ghTherapy(native) {
    var record = native.patientRecord;
    if (!record || record.patientId !== native.patientId || !Array.isArray(record.snapshots)) return null;
    var rows = record.snapshots;
    try {
      if (native.inline?.snapshotId && typeof native.inline.historicalSnapshots === 'function') rows = native.inline.historicalSnapshots(rows);
    } catch (_) { return null; }
    if (!Array.isArray(rows)) return null;
    // A patient with documents only has no visit yet, hence no GH points.
    var payload = rows[0] && rows[0].payload && typeof rows[0].payload === 'object' ? rows[0].payload : {};
    var panel = null;
    native.legacyPanels.forEach(function (item) { panel = panel || item && item.querySelector?.('.vilda-kl-gh') || null; });
    // P-GH-DO-KARTY etap 4a (rata 2): the shown visit's date names the version of the panel's indicators.
    var date = payload.visit && typeof payload.visit.clinicalDateISO === 'string' ? payload.visit.clinicalDateISO : '';
    // P-GH-DO-KARTY etap 4c-3 (decyzja 2): the shown visit's age in months — „ta wizyta” of a visit shown in „Tylko odczyt”.
    var user = payload.user && typeof payload.user === 'object' ? payload.user : {}, years = Number(user.age), months = Number(user.ageMonths) || 0;
    var age = user.age != null && user.age !== '' && isFinite(years) && years >= 0 && years * 12 + months > 0 ? Math.round(years * 12 + months) : null;
    return Object.freeze({ points: Array.isArray(payload.ghTherapyPoints) ? payload.ghTherapyPoints.slice() : [], panel: panel, date: date,
      visitAgeMonths: age, lastCalculation: lastGhCalculation(rows) });
  }
  // P-GH-DO-KARTY etap 5a (decyzja E5 6): the newest dose calculation saved with a visit (payload.ghCalculation, version 1)
  // among the rows shown — Karta w oknie shows it read-only in „Wydanie leku”, with that visit's date.
  function lastGhCalculation(rows) {
    for (var i = 0; i < rows.length; i += 1) {
      var payload = rows[i] && rows[i].payload, calc = payload && payload.ghCalculation;
      if (!calc || typeof calc !== 'object' || calc.version !== 1) continue;
      var date = payload.visit && typeof payload.visit.clinicalDateISO === 'string' ? payload.visit.clinicalDateISO : '';
      try { return Object.freeze({ calculation: JSON.parse(JSON.stringify(calc)), date: date }); } catch (_) { return null; }
    }
    return null;
  }
  function blocked(view) {
    return !!(view.treatment?.isEditing?.() || view.note?.isEditing?.() || view.dialogCleanups.size
      || view.inline && w.VildaHomeRemindersRuntime?.overviewIsEditing?.());
  }
  function resumeRefresh(view) {
    if (!view || !view.deferred || view.resumeQueued) return;
    view.resumeQueued = true;
    Promise.resolve().then(function () {
      view.resumeQueued = false;
      if (!current(view) || !view.deferred || blocked(view)) return;
      view.deferred = false; view.resumeNativeRefresh();
    });
  }
  function loadedSequence() {
    try { return w.VildaDataImportExport?.getApplyLoadedDataSequence?.(); }
    catch (_) { return null; }
  }
  function current(view) {
    try {
      if (!view || view.disposed || view.renewal || active !== view || view.vault !== w.VildaVault || !view.vault.isUnlocked()) return false;
      view.vault.assertSyncOperationSession(view.token);
      if (w.VildaProAccess && !w.VildaProAccess.hasAccess()) return false;
      if (view.homeOwner && view.homeOwner() !== true) return false;
      return view.ownerCurrent() === true && view.root.isConnected && loadedSequence() === view.loaded;
    } catch (_) { return false; }
  }
  // The token may already have changed in another tab before the storage
  // event arrives. Preserve only this mounted DOM. No caller of current()
  // (including the store) gets authority until the owner is rechecked.
  function renewalVisit(view) {
    var visit = w.VildaHomeEncounter?.state?.(view.patientId);
    return JSON.stringify([w.sessionStorage.getItem('vildaCurrentPatientId'), visit?.visitId, visit?.mode,
      visit?.sourceSnapshotId, visit?.snapshotId, visit?.revision, visit?.date]);
  }
  function waitForRenewal(view) {
    try {
      var access = w.VildaProAccess;
      if (!view?.mounted || view.disposed || active !== view || !view.root.isConnected ||
          !access?.isRenewing?.() || view.vault !== w.VildaVault || !view.vault.isUnlocked() ||
          loadedSequence() !== view.loaded) return null;
      view.vault.assertSyncOperationSession(view.token);
      if (view.renewal) return view.renewal.ready;
      var hold = { visit: renewalVisit(view), form: w.lastLoadedData, loadedVisit: w.lastLoadedData?.visit };
      hold.ready = new Promise(function (resolve) { hold.finish = resolve; });
      view.renewal = hold;
      hold.resume = access.pauseView(view.root);
      view.dialogCleanups.forEach(function (cleanup) { cleanup.pause(); });
      view.note?.pauseForRenewal?.();
      view.treatment?.pauseForRenewal?.(hold.ready);
      return hold.ready;
    } catch (_) { return null; }
  }
  // A nested editor may resume only after both the grant and the exact
  // mounted chart have been checked. Disposal settles the chart wait too.
  function waitForChild(view) {
    var ready = view.renewal?.ready || waitForRenewal(view);
    if (!ready) return null;
    var grant = w.VildaProAccess.waitForRenewal();
    return ready.then(function () { return current(view) && grant; });
  }
  function mountReminders(view) {
    w.VildaHomeRemindersRuntime?.mountOverview?.(view.reminderSlot, view.patientId, {
      isCurrent: function () { return current(view); },
      waitForRenewal: function () { return waitForChild(view); }
    });
  }
  function inspectOwner(view) {
    if (!view?.mounted || view.disposed || current(view) || waitForRenewal(view)) return;
    var hold = view.renewal;
    if (!hold) { destroy(view); return; }
    view.renewal = null;
    try {
      if (!current(view) || !w.VildaProAccess?.hasAccess() || hold.form !== w.lastLoadedData || hold.loadedVisit !== w.lastLoadedData?.visit ||
          hold.visit !== renewalVisit(view)) { destroy(view); return; }
      hold.resume();
      view.note?.resumeAfterRenewal?.();
      view.dialogCleanups.forEach(function (cleanup) { cleanup.resume(); });
      mountTreatment(view);
      resumeRefresh(view);
    } catch (_) { destroy(view); }
    finally { hold.finish(); }
  }
  function accessChanged() { inspectOwner(active); }
  d.addEventListener('vildaProRenewalChanged', accessChanged);
  d.addEventListener('vildaProAccessChanged', accessChanged);
  function profileName(record, id) {
    if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true || record?.patientId !== id) return '';
    var header = record.header;
    if (!header || typeof header !== 'object' || Array.isArray(header)) return '';
    return typeof header.name === 'string' && header.name ||
      [header.lastName, header.firstName].filter(function (value) { return typeof value === 'string' && value; }).join(' ') || 'Pacjent';
  }
  function refreshProfile(view) {
    if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true || !current(view)) return;
    var ticket = ++view.identityRead;
    Promise.resolve().then(function () { return current(view) ? view.vault.getPatient(view.patientId) : null; }).then(function (record) {
      if (!current(view) || ticket !== view.identityRead) return;
      var name = profileName(record, view.patientId); if (!name) return;
      view.patientName = name;
      if (view.identityLabel) view.identityLabel.textContent = name;
      if (view.treatmentOptions) view.treatmentOptions.patientLabel = name;
    }).catch(function () { /* Identity presentation never replaces clinical state. */ });
  }
  function captureFocus(view, native) {
    if (!native.backgroundRefresh || !view || native.patientId !== view.patientId || !current(view)) return null;
    var focused = d.activeElement;
    if (!focused || !view.root.contains(focused) || !focused.matches('button[data-treatment-action]') || !focused.getClientRects().length) return null;
    var action = focused.dataset.treatmentAction, id = focused.dataset.treatmentId || '';
    if (!focusActions.has(action) || id.length > 256) return null;
    // Opaque UI identity only: never retain the detached button or its record.
    return { action: action, id: id };
  }
  function clearFocus(view) {
    view.pendingFocus = null;
    if (!view.cancelFocus) return;
    d.removeEventListener('focusin', view.cancelFocus, true);
    d.removeEventListener('pointerdown', view.cancelFocus, true);
    d.removeEventListener('keydown', view.cancelFocus, true);
    view.cancelFocus = null;
  }
  function armFocus(view) {
    if (!view.pendingFocus) return;
    view.cancelFocus = function () { if (!view.restoringFocus) clearFocus(view); };
    d.addEventListener('focusin', view.cancelFocus, true);
    d.addEventListener('pointerdown', view.cancelFocus, true);
    d.addEventListener('keydown', view.cancelFocus, true);
  }
  function restoreFocus(view, final) {
    var hint = view.pendingFocus;
    if (!hint) return;
    if (!current(view) || view.selected !== 'treatment') { clearFocus(view); return; }
    var target = Array.from(view.root.querySelectorAll('button[data-treatment-action]')).find(function (item) {
      return item.dataset.treatmentAction === hint.action && (item.dataset.treatmentId || '') === hint.id;
    });
    if (target && !target.disabled && target.getClientRects().length) {
      view.restoringFocus = true;
      try { target.focus({preventScroll: true}); } finally { view.restoringFocus = false; clearFocus(view); }
    } else if (final) clearFocus(view);
  }
  function wipe(root) {
    if (!root) return;
    root.querySelectorAll('input,textarea,select').forEach(function (field) { try { field.value = ''; } catch (_) {} });
    var descendants = Array.from(root.querySelectorAll('*'));
    root.remove(); descendants.forEach(function (item) { item.textContent = ''; }); root.textContent = '';
  }
  function hideMenu(view, focus) {
    if (!view || !view.menu) return;
    view.menu.hidden = true; view.menuToggle.setAttribute('aria-expanded', 'false');
    if (view.menuBack) { view.menuBack(); view.menuBack = null; }
    if (focus && current(view)) view.menuToggle.focus({ preventScroll: true });
  }
  // F: the previous card (kept while the treatment module moves over) leaves the document and is cleared.
  function retire(view) {
    var old = view && view.retiredRoot;
    if (!old) return;
    view.retiredRoot = null;
    wipe(old);
    // P-PRZYPOMNIENIA-PO-PRZEBUDOWIE: the previous card's reminder slot had the same id, so the reminders refused
    // the new card while both were in the document. Once the previous card is gone, they enter the new one
    // (only then: a slot the reminders already accepted is not read a second time).
    var shadowed = view.reminderShadowed;
    view.reminderShadowed = false;
    if (shadowed && view.mounted && view.selected === 'reminders' && view.reminderSlot && current(view)) {
      mountReminders(view);
    }
  }
  function destroy(view, keepRoot) {
    if (!view || view.disposed) return;
    view.disposed = true; hideMenu(view, false);
    if (view.renewal) { view.renewal.finish(); view.renewal = null; }
    view.identityRead += 1;
    d.removeEventListener('vilda:patient-profile-changed', view.profileChanged);
    clearFocus(view);
    if (view.observer) view.observer.disconnect();
    view.notesObserver?.disconnect();
    view.timelineObserver?.disconnect();
    view.navObserver?.disconnect();
    view.labObserver?.disconnect();
    if (view.centileObserver) view.centileObserver.disconnect();
    view.statusObserver?.disconnect();
    if (view.fit) { w.removeEventListener('resize', view.fit); w.visualViewport?.removeEventListener('resize', view.fit); }
    // Invalidate the exact owner before disposing native async editors. Their
    // existing submit guards must never borrow a replacement card's lifetime.
    var disposeNativeViews = view.disposeNativeViews; view.disposeNativeViews = null;
    if (typeof disposeNativeViews === 'function') disposeNativeViews();
    if (view.treatment) view.treatment.destroy();
    if (view.carriedTreatment) { view.carriedTreatment.destroy(); view.carriedTreatment = null; }
    if (view.note) view.note.destroy();
    view.dialogCleanups.forEach(function (cleanup) { cleanup(); }); view.dialogCleanups.clear();
    if (view.back) view.back();
    d.removeEventListener('pointerdown', view.outside);
    d.removeEventListener('vilda:patient-loaded', view.ownerChanged);
    d.removeEventListener('vilda:data-applied', view.ownerChanged);
    d.removeEventListener('vilda:user-state-cleared', view.ownerChanged);
    w.removeEventListener('vilda:user-state-cleared', view.ownerChanged);
    if (active === view) active = null;
    if (view.reminderSlot) w.VildaHomeRemindersRuntime?.unmountOverview?.(view.reminderSlot);
    retire(view);
    if (!keepRoot) wipe(view.root);
    view.root = null; view.panels = null; view.tabs = null; view.treatment = null;
    view.identityLabel = null; view.treatmentOptions = null; view.patientName = ''; view.ghTherapy = null;
    view.nativeActions = null; view.measurementContext = null;
  }
  function close(view) {
    if (!current(view)) return false;
    hideMenu(view, false);
    if (view.note?.isEditing?.()) return view.note.requestClose() === true && !view.note.isEditing();
    if (view.treatment?.isEditing?.()) return view.treatment.requestClose() === true && !view.treatment.isEditing();
    var nativeClose = view.close;
    nativeClose();
    if (!view.root?.isConnected) destroy(view);
    var opener = view.openerId && d.getElementById(view.openerId);
    if (opener?.isConnected) opener.focus({preventScroll: true});
    return true;
  }
  function showMenu(view) {
    if (!current(view) || !view.menu) return;
    if (!view.menu.hidden) { hideMenu(view, true); return; }
    view.menu.hidden = false; view.menuToggle.setAttribute('aria-expanded', 'true');
    view.menuBack = view.registerBack(function () { hideMenu(view, true); });
    view.menu.querySelector('button')?.focus({ preventScroll: true });
  }
  function treatmentSummary(view, summary) {
    if (!view.summary) return;
    var generic = summary?.status === 'ready' && summary.activeCount > 0
      ? summary.activeCount === 1 ? summary.activeLabels[0] : 'Aktywne leczenie: ' + summary.activeCount : '';
    var label = [view.legacySummary, generic].filter(Boolean).join(' · ');
    view.summary.hidden = view.workspaceHeader && !label;
    view.summary.querySelector('strong').textContent = label || 'Dokumentacja leczenia pacjenta';
  }
  function mountTreatment(view) {
    if (!current(view) || view.treatment) return;
    var module = w.VildaPatientTreatment;
    if (!module || typeof module.mount !== 'function') {
      view.treatmentBody.replaceChildren(node('p', 'vilda-patient-empty-msg', 'Moduł leczenia jest niedostępny. Odśwież aplikację.'));
      view.legacy.forEach(function (item) { view.treatmentBody.appendChild(item); });
      return;
    }
    view.treatmentOptions = {
      patientId: view.patientId, patientLabel: view.patientName, vault: view.vault, compact: view.workspaceHeader,
      // P-GH-DO-KARTY etap 4a (rata 2): the GH point block adds points only in the Gabinet card (Q1).
      cardPresentation: view.inline ? 'gabinet' : 'okno',
      captureVisitBinding: function (id) {
        if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return view.inline?.captureVisitBinding?.(id) || null;
        if (!current(view) || id !== view.patientId) return {blocked:true};
        var host = w.VildaHomeGabinet || w.VildaHomeEncounter, capture = host?.captureDocumentationBinding;
        return typeof capture === 'function' ? capture.call(host, id) : {blocked:true};
      }, isCurrent: function () { return current(view); },
      waitForRenewal: function () { return view.renewal?.ready || waitForRenewal(view); },
      titleNode: view.treatmentTitle,
      focusNoteId: view.treatmentFocus || null,
      selectedEpisodeId: view.workspaceHeader ? view.inline.selectedTreatmentId : null,
      onSelection: function (id) {
        if (view.workspaceHeader && current(view)) view.inline.selectedTreatmentId = id;
      },
      legacyPanels: view.legacy, ghTherapy: view.ghTherapy, registerBack: view.registerBack,
      onDialog: function (dialog, metadata) { return nativeDialog(view, dialog, Object.assign({}, metadata, {historyHandled: true})); },
      onSummary: function (summary) { if (current(view)) { treatmentSummary(view, summary); resumeRefresh(view); if (summary.status === 'ready' || summary.status === 'error') restoreFocus(view, true); } },
      onChange: function (summary) {
        if (!current(view)) return;
        treatmentSummary(view, summary); view.changed(); w.VildaHomePatient?.refresh?.();
      },
      // Sekcja leczenia odczytała wpisy, których ta Karta nie pokazuje: ponowny odczyt pacjenta (Karta w Gabinecie albo w oknie).
      onReload: function () {
        if (!current(view)) return;
        if (view.inline) w.VildaHomePatient?.refresh?.(); else view.resumeNativeRefresh?.();
      }
    };
    var carried = view.carriedTreatment;
    view.carriedTreatment = null;
    if (carried) {
      var adopted;
      try { adopted = carried.adopt(view.treatmentBody, view.treatmentOptions, function () { retire(view); }) === true; } catch (_) { adopted = false; }
      if (adopted) { view.treatment = carried; retire(view); return; }
      // Refused (e.g. newly applied data): the module leaves while its focus is still in the previous card (its blocks remember
      // the focus), then the previous card goes — the new module finds the focus nowhere and restores it, as before F.
      carried.destroy();
      retire(view);
    }
    view.treatment = module.mount(view.treatmentBody, view.treatmentOptions);
  }
  function select(view, key) {
    if (!view || view.disposed || !view.tabs.some(function (tab) { return tab.dataset.tab === key; })) return;
    hideMenu(view, false); view.selected = key;
    if (view.inline) {
      if (view.inline.selected === 'lab' && key !== 'lab') view.inline.labView?.clearDescriptionNotice?.();
      view.inline.selected = key;
      const retainedTab = view.inline.refreshOtherTabs === 'lab' ? 'lab' : view.inline.refreshOtherTabs === 'care' ? 'care' : 'notes';
      if (key !== retainedTab && view.inline.refreshOtherTabs) {
        view.inline.refreshOtherTabs = false;
        w.VildaHomePatient.refresh();
      }
    }
    view.tabs.forEach(function (tab) {
      var selected = tab.dataset.tab === key;
      tab.classList.toggle('vilda-patient-tab--active', selected);
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
    });
    view.panels.forEach(function (panel) {
      var selected = panel.dataset.tab === key;
      panel.classList.toggle('vilda-patient-tab-content--hidden', !selected);
      panel.hidden = !selected;
    });
    view.mobile.value = key;
    if (view.scroller) view.scroller.scrollTop = 0;
    if (key === 'treatment') mountTreatment(view);
    if (key === 'reminders' && view.mounted && view.reminderSlot) {
      view.reminderShadowed = !!view.retiredRoot && d.getElementById('vhomePatientRemindersSlot') !== view.reminderSlot;
      mountReminders(view);
    }
  }
  function choose(view, key) {
    if (!current(view)) return false;
    if (view.treatment?.isEditing?.()) { view.treatment.requestClose(); return false; }
    if (view.note?.isEditing?.()) { view.note.requestClose(); return false; }
    var target = view.tabs.find(function (tab) { return tab.dataset.tab === key; });
    if (!target) return false;
    target.click(); return true;
  }
  function nativeDialog(view, target, metadata) {
    if (!current(view) || !target) return null;
    target.classList.add('vhome-patient-native-dialog', 'vhome-b1-child-dialog');
    var compactDiary = view.workspaceHeader && target.classList.contains('vdo-dialog');
    if (compactDiary) target.classList.add('vpt-compact');
    var compactLab = view.workspaceHeader && (target.id === 'labResultDetailsDialog' || target.id === 'labPendingDescribeDialog');
    if (compactLab) target.classList.add('vhome-b1-lab-dialog');
    var closed = false, observer = null, release = null, resume = null;
    function isOpen() { return target.isConnected && (typeof metadata?.isOpen === 'function' ? metadata.isOpen() : target.open); }
    function fit() { w.VildaHomeWorkspace?.fitDialog?.(target); }
    function cleanup() {
      if (closed) return; closed = true;
      target.classList.remove('vhome-b1-child-dialog');
      if (compactDiary) target.classList.remove('vpt-compact');
      if (compactLab) target.classList.remove('vhome-b1-lab-dialog');
      if (observer) observer.disconnect(); if (release) release();
      target.removeEventListener('close', sync); w.removeEventListener('resize', fit);
      w.visualViewport?.removeEventListener('resize', fit); view.dialogCleanups.delete(cleanup);
      if (typeof metadata?.dispose === 'function') metadata.dispose();
      if (resume) resume(false);
      resumeRefresh(view);
    }
    cleanup.pause = function () { if (!resume && isOpen()) resume = w.VildaProAccess.pauseView(target); };
    cleanup.resume = function () {
      if (!isOpen()) { cleanup(); return; }
      if (resume) { resume(); resume = null; }
    };
    function sync() { if (!isOpen()) cleanup(); }
    if (!metadata?.historyHandled) release = view.registerBack(function () {
        if (view.renewal || waitForRenewal(view)) return false;
        if (!current(view) || !isOpen()) { cleanup(); return; }
        if (metadata && typeof metadata.requestClose === 'function') metadata.requestClose();
        else target.dispatchEvent(new w.Event('cancel', {cancelable: true}));
      });
    target.addEventListener('close', sync); w.addEventListener('resize', fit); w.visualViewport?.addEventListener('resize', fit);
    observer = new w.MutationObserver(function () { if (!isOpen() || !view.renewal && !current(view) && !waitForRenewal(view)) cleanup(); });
    observer.observe(d.documentElement, {childList: true, subtree: true});
    view.dialogCleanups.add(cleanup); fit(); cleanup.actorLifetimeVersion = 1; return cleanup;
  }
  function presentNotes(view, panel) {
    if (!view.workspaceHeader || !panel) return;
    panel.classList.add('vhome-b1-notes-compact');
    function refresh() {
      if (!current(view)) return;
      // AuthUI replaces this list after its asynchronous read and on save.
      // Keep its original controls and callbacks when grouping the header.
      var header = panel.querySelector(':scope > .vilda-patient-notes-header');
      var firstGroup = panel.querySelector('.vilda-patient-notes-subheader');
      if (header && firstGroup) {
        var focused = d.hasFocus() && d.activeElement;
        firstGroup.appendChild(header);
        if (focused && header.contains(focused)) focused.focus({ preventScroll: true });
      }
      panel.querySelectorAll('.vilda-patient-note-card').forEach(function (card) {
        var meta = card.firstElementChild;
        if (!meta || meta.classList.contains('vilda-patient-note-meta')) return;
        meta.classList.add('vilda-patient-note-meta');
        Array.from(card.children).slice(1).forEach(function (part) {
          // AuthUI assigns fixed styles to the title, body and timestamp.
          var style = part.style;
          if (style.fontWeight === '600' && style.fontSize === '0.95rem') part.classList.add('vilda-patient-note-title');
          else if (style.whiteSpace === 'pre-wrap') part.classList.add('vilda-patient-note-body');
          else if (part === card.lastElementChild && style.fontSize === '0.74rem') part.classList.add('vilda-patient-note-saved');
        });
      });
    }
    view.notesObserver = new w.MutationObserver(refresh);
    view.notesObserver.observe(panel, { childList: true, subtree: true });
    refresh();
  }
  function presentTimeline(view, panel) {
    if (!view.workspaceHeader || !panel) return;
    panel.classList.add('vhome-b1-timeline');
    function refresh() {
      if (!current(view)) return;
      panel.querySelectorAll('.vilda-patient-timeline-filters > button').forEach(function (filter) {
        // The native filter paints its pressed state white on a colored
        // background. Keep its listener and expose the same state to AT.
        filter.setAttribute('aria-pressed', String(filter.style.color === 'rgb(255, 255, 255)'));
        filter.style.removeProperty('border-radius');
      });
      var list = panel.querySelector('.vilda-patient-timeline-list');
      if (!list) return;
      Array.from(list.children).forEach(function (row) {
        if (row.dataset.timelinePart || row.tagName !== 'DIV') return;
        if (row === list.firstElementChild) return; // Native axis.
        var children = Array.from(row.children);
        if (!children.length) {
          row.dataset.timelinePart = 'group';
          return;
        }
        // AuthUI registers these handlers as listeners, not onclick
        // properties. Only native event cards use the pointer treatment.
        var card = children.find(function (child) { return child.style.cursor === 'pointer'; });
        row.dataset.timelinePart = card ? 'event' : 'anchor';
        var date = children[1];
        if (date && date !== card && (card || children.length > 2)) date.dataset.timelinePart = 'date';
        if (!card) return;
        var linked = children[0]?.tagName.toLowerCase() === 'svg';
        if (linked) row.classList.add('vhome-timeline-linked');
        card.dataset.timelinePart = 'card';
        var badge = card.firstElementChild;
        if (badge) badge.dataset.timelinePart = linked ? 'meta' : 'badge';
        if (card.children[1]) card.children[1].dataset.timelinePart = 'body';
        card.tabIndex = 0;
        if (!card.querySelector('button, a')) card.setAttribute('role', 'link');
        card.addEventListener('keydown', function (event) {
          if (!current(view) || event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
          event.preventDefault();
          card.click();
        });
      });
    }
    // The same native list rebuilds its children each time a filter changes.
    view.timelineObserver = new w.MutationObserver(refresh);
    view.timelineObserver.observe(panel, { childList: true, subtree: true });
    refresh();
  }
  function presentLab(view, panel) {
    if (!view.workspaceHeader || !panel) return;
    panel.classList.add('vhome-b1-lab');
    function refresh() {
      if (!current(view)) return;
      var lab = panel.querySelector('.vilda-lab-hist');
      var actions = lab?.querySelector('.vilda-lab-hist-actions');
      if (!actions) return;
      // Native reads can replace the complete view. Keep the same actions and
      // their listeners, including on views with no toolbar yet.
      var toolbar = lab.querySelector('.vilda-lab-hist-toolbar');
      if (toolbar && actions.parentElement !== toolbar) {
        var focused = d.hasFocus() && d.activeElement;
        toolbar.appendChild(actions);
        if (focused && actions.contains(focused)) focused.focus({ preventScroll: true });
      }
      var add = actions.querySelector('.vilda-lab-hist-check');
      if (add?.textContent === 'Dodaj wyniki →') add.textContent = 'Dodaj wyniki';
      lab.querySelectorAll('.vilda-lab-hist-pending-enter').forEach(function (entry) {
        if (entry.textContent === 'Wpisz wynik →') entry.textContent = 'Wpisz wynik';
      });
    }
    view.labObserver = new w.MutationObserver(refresh);
    view.labObserver.observe(panel, { childList: true, subtree: true });
    refresh();
  }
  function presentCentileCharts(view, panel) {
    if (!view.workspaceHeader || !panel) return;
    var charts = panel.querySelector('.vilda-siatka-charts');
    if (!charts?.querySelector('svg.vilda-patient-chart')) return;
    var titles = new Map([
      ['Siatka centylowa wzrostu', 'Wzrost · cm'],
      ['Siatka centylowa wagi', 'Masa ciała · kg'],
      ['Siatka centylowa BMI', 'BMI · kg/m²']
    ]);
    var presets = new Map([['cały okres', 'Cały okres'], ['12 mies', '12 mies.'], ['6 mies', '6 mies.'], ['3 mies', '3 mies.']]);
    var originalTitles = new WeakMap();
    var reference = node('p', 'vhome-b1-centile-reference');
    var range = panel.querySelector('.vilda-siatka-range');
    var rangeLabel = range?.querySelector(':scope > span');
    var rangeButtons = Array.from(range?.querySelectorAll('.vilda-siatka-range-btn') || []);
    if (rangeLabel) rangeLabel.textContent = 'Zakres';
    rangeButtons.forEach(function (item) {
      var label = presets.get(item.textContent);
      if (label) item.textContent = label;
    });
    var disclaimer = panel.querySelector('.vilda-patient-chart-disclaimer');
    if (disclaimer) disclaimer.textContent = 'Uproszczony podgląd trajektorii.';
    var trajectory = null;
    var analysis = button('Otwórz analizę trajektorii', function () {
      if (!trajectory || !current(view) || blocked(view)) return;
      if (!w.VildaHomeGrowth?.openTrajectory?.(trajectory, analysis)) {
        trajectory.hidden = false;
        var details = trajectory.querySelector('.vtap-main');
        if (details) details.open = true;
      }
    }, 'vhome-b1-text-button vhome-b1-centile-analysis');
    analysis.hidden = true;
    analysis.dataset.homeCentileAnalysis = '';
    analysis.setAttribute('aria-haspopup', 'dialog');
    // P-KARTA-BEZ-PDF-SIATEK: Karta nie ma już przycisku PDF siatek; analiza stoi tam, gdzie stał — zaraz po dopisku.
    panel.insertBefore(analysis, disclaimer ? disclaimer.nextSibling : null);
    panel.classList.add('vhome-b1-centile');
    panel.prepend(reference);

    function refreshTrajectory() {
      var next = charts.querySelector(':scope > .vtap');
      if (trajectory === next && !analysis.hidden) return;
      trajectory = next;
      analysis.hidden = !(trajectory && typeof w.VildaHomeGrowth?.openTrajectory === 'function');
      if (trajectory) trajectory.hidden = !analysis.hidden;
    }

    function refreshTitles() {
      var items = Array.from(charts.querySelectorAll(':scope > .vilda-patient-section-h')).map(function (heading) {
        if (!originalTitles.has(heading)) {
          var original = heading.textContent.trim(), separator = original.indexOf(' · ');
          var name = separator < 0 ? original : original.slice(0, separator);
          originalTitles.set(heading, {
            label: titles.get(name),
            source: separator < 0 ? '' : original.slice(separator + 3)
          });
        }
        return { heading: heading, title: originalTitles.get(heading) };
      });
      var source = items[0]?.title.source;
      var shared = !!source && items.every(function (item) { return item.title.label && item.title.source === source; });
      reference.hidden = !shared;
      // Tytuł siatki zespołu Downa brzmi „siatka DS (Zemel 2015)”: nagłówek nie powtarza słowa „siatka”.
      var heading = 'Siatki ' + String(source || '').replace(/^siatka /, '');
      if (shared && reference.textContent !== heading) reference.textContent = heading;
      items.forEach(function (item) {
        if (!item.title.label) return;
        var label = item.title.label + (!shared && item.title.source ? ' · ' + item.title.source : '');
        if (item.heading.textContent !== label) item.heading.textContent = label;
      });
    }
    function refreshComparison() {
      var compare = panel.querySelector('.vilda-cmp-btn');
      if (!compare) return;
      var pressed = compare.classList.contains('on');
      var label = pressed ? 'Zakończ porównanie' : 'Porównaj pomiary';
      compare.setAttribute('aria-pressed', String(pressed));
      if (compare.textContent !== label) compare.textContent = label;
    }
    function refreshRange() {
      // The native range renderer paints its selected preset inline. A
      // custom zoom window leaves all presets unselected.
      rangeButtons.forEach(function (item) {
        item.setAttribute('aria-pressed', String(item.style.backgroundColor === 'rgb(14, 133, 127)'));
      });
    }
    refreshTitles(); refreshComparison(); refreshRange(); refreshTrajectory();
    // Native range changes replace the charts and comparison toolbar. Leave
    // pointer readouts, overlays and the chart engine on their original nodes.
    view.centileObserver = new w.MutationObserver(function (changes) {
      if (changes.some(function (change) { return change.target === charts; })) {
        refreshTitles(); refreshTrajectory();
      }
      if (changes.some(function (change) { return change.target === panel || change.target.classList?.contains('vilda-cmp-btn'); })) refreshComparison();
      if (changes.some(function (change) { return change.type === 'attributes'; })) refreshRange();
    });
    view.centileObserver.observe(panel, { childList: true, subtree: true });
    if (range) view.centileObserver.observe(range, { attributes: true, attributeFilter: ['style'], subtree: true });
  }
  function decorateStatusMetrics(native, grid) {
    var diary = grid.hasAttribute('data-pomiar') || grid.hasAttribute('data-bez-plci');
    var labels = {Wzrost: 'height', Waga: 'weight', Masa: 'weight', BMI: 'bmi', "Wskaźnik Cole'a": 'cole'};
    Array.from(grid.children).forEach(function (item) {
      var label = item.querySelector('.vilda-patient-stat-label');
      var key = diary ? labels[label?.textContent] : ['height', 'weight', 'bmi', 'cole'].find(function (metric) {
        return native.primaryMetrics[metric] === item;
      });
      if (!key) return;
      item.dataset.homePatientMetric = key;
      if (key === 'weight') label.textContent = 'Masa';
      var value = item.querySelector('.vilda-patient-stat-value');
      if (value) {
        value.dataset.homePatientMetricValue = '';
        // Keep native symbols such as ≈ and split only the formatted unit.
        var last = value.lastChild;
        var parts = last?.nodeType === w.Node.TEXT_NODE && /^(.*?)(\s*(?:kg\/m²|cm|kg|%))$/.exec(last.textContent);
        if (parts) {
          last.textContent = parts[1];
          value.appendChild(node('span', 'vhome-b1-metric-unit', parts[2]));
        }
      }
      item.dataset.tone = item.classList.contains('vilda-patient-stat--alert') ? 'danger'
        : item.classList.contains('vilda-patient-stat--improve') ? 'warn'
          : item.classList.contains('vilda-patient-stat--ok') ? 'normal' : 'neutral';
      var assessment = native.metricAssessments?.[key];
      if (!diary && ['bmi', 'cole'].includes(key) && typeof assessment === 'string' && assessment.trim()) {
        var alreadyShown = Array.from(item.querySelectorAll('.vilda-patient-stat-sub,.vilda-patient-stat-sub-alt,.vilda-patient-stat-extra,.vhome-b1-assessment'))
          .some(function (text) { return text.textContent.trim() === assessment.trim(); });
        if (!alreadyShown) item.appendChild(node('span', 'vhome-b1-assessment', assessment));
      }
    });
  }
  function statusGroups(view, native) {
    var host = native.panels.antro;
    if (!host) return;
    var original = Array.from(host.children), grids = original.filter(function (item) { return item.classList.contains('vilda-patient-stats-grid'); });
    var groups = [];
    if (!view.workspaceHeader) {
      var title = node('div', 'vhome-b1-section-heading');
      title.append(node('h3', '', 'Status'), node('p', '', 'Zapisane wyniki i kontekst pacjenta.'));
      groups.push(title);
    }
    var missingSex = native.referenceSex === '';
    // P-STATUS-OSTATNI-POMIAR: without a sex this grid already holds plain values with their own dates.
    var plainGrid = missingSex && !!grids[0]?.hasAttribute('data-bez-plci');
    if (missingSex && !plainGrid) {
      // Native legacy cards contain classifications even for an empty sex.
      // Expose only measurements and their units from this saved record.
      var rawGrid = node('div', 'vilda-patient-stats-grid');
      [['height','Wzrost'], ['weight','Masa'], ['bmi','BMI']].forEach(function (entry) {
        var raw = native.primaryMetrics[entry[0]]?.querySelector('.vilda-patient-stat-value');
        if (!raw) return;
        var tile = node('div', 'vilda-patient-stat');
        tile.dataset.homePatientMetric = entry[0];
        tile.dataset.tone = 'neutral';
        var number = node('div', 'vilda-patient-stat-value', raw.textContent);
        number.dataset.homePatientMetricValue = '';
        tile.append(node('div','vilda-patient-stat-label',entry[1]), number);
        rawGrid.appendChild(tile);
      });
      if (rawGrid.childElementCount) grids[0] = rawGrid;
    }
    if (missingSex) {
      native.panels.traj.replaceChildren(node('p','vilda-patient-empty-msg',
        'Uzupełnij płeć w kartotece, aby wyświetlić siatki centylowe.'));
    }
    if (grids[0] && native.measureNodes.length) {
      var measure = node('section', 'vhome-b1-status-measure');
      var encounter = native.inline && w.VildaHomeEncounter?.state(native.patientId);
      var measurementDate = encounter?.visitId ? encounter.sourceMeasurementDate : native.measuredAtISO;
      var date = dateLabel(measurementDate);
      var visitDate = encounter?.dateCertain && dateLabel(encounter.date) ? encounter.date : null;
      var ageLabel = typeof native.ageLabel === 'string' ? native.ageLabel : '';
      var sameVisitDate = !!(view.workspaceHeader && encounter?.mode === 'browse' && visitDate && measurementDate === visitDate);
      // The values come from an earlier measurement: its own date and age, never the date of this visit.
      var source = native.measurementSource || null;
      if (!source || source.currentMeasured) view.measurementContext = Object.freeze({ patientId: view.patientId, ageLabel: ageLabel,
        measurementDateISO: date ? measurementDate : null, visitDateISO: visitDate, sameVisitDate: sameVisitDate });
      var grid = grids[0], showSource = null, sourceHeading = null;
      if (source) {
        showSource = function () {
          // Values of different days carry their dates in the tiles.
          var mixed = grid.hasAttribute('data-pomiar'), sourceDate = dateLabel(source.dateISO);
          var heading = mixed ? node('h3', 'vhome-b1-status-measure-title', 'Pomiar') : node('div', 'vhome-b1-status-context');
          if (!mixed) {
            // Without a birth date only the day of the visit (or of an old save) is known; it still marks an earlier visit.
            heading.appendChild(node('strong', '', !sourceDate ? 'Zapisany pomiar · z wcześniejszej wizyty'
              : source.dateKind ? 'Zapisany pomiar · ' + (source.dateKind === 'zapis' ? 'z zapisu ' : 'z wizyty ') + sourceDate
                : (encounter?.mode === 'new' ? 'Ostatni pomiar' : 'Pomiar') + ' · ' + sourceDate));
            heading.appendChild(node('span', '', source.ageLabel));
          }
          if (sourceHeading) sourceHeading.replaceWith(heading); else measure.appendChild(heading);
          sourceHeading = heading;
        };
        showSource();
      } else if (sameVisitDate) {
        measure.appendChild(node('h3', 'vhome-b1-status-measure-title', 'Pomiar'));
      } else {
        var label = encounter?.mode === 'new' ? 'Ostatni pomiar' : 'Pomiar';
        var context = node('div', 'vhome-b1-status-context');
        context.appendChild(node('strong', '', date ? label + ' · ' + date : 'Zapisany pomiar'));
        if (ageLabel) context.appendChild(node('span', '', ageLabel));
        measure.appendChild(context);
      }
      var ageNote = original.find(function (item) { return item.classList.contains('vilda-patient-age-note'); });
      var duplicateAge = !!source || !!(view.workspaceHeader && visitDate && date && ageLabel);
      measure.toggleAttribute('data-home-measurement-age-duplicate', duplicateAge);
      if (ageNote && (!duplicateAge || grid.hasAttribute('data-pomiar'))) measure.appendChild(ageNote);
      measure.appendChild(grid); groups.push(measure);
      if (missingSex) measure.appendChild(node('p', 'vilda-patient-empty-msg',
        'Uzupełnij płeć w kartotece, aby wyświetlić wyniki zależne od płci.'));
      if (!missingSex || plainGrid) {
        decorateStatusMetrics(native, grid);
        view.statusObserver = new w.MutationObserver(function () {
          if (!current(view)) return;
          decorateStatusMetrics(native, grid);
          if (showSource) showSource();
        });
        view.statusObserver.observe(grid, { childList: true });
      }
    }
    var growthNodes = native.growthNodes.filter(function (item) { return item && item !== native.sgaNode; });
    if (!missingSex && growthNodes.length) {
      var growth = node('section', 'vhome-b1-status-growth');
      var head = node('div', 'vhome-b1-section-heading'); head.appendChild(node('h3', '', 'Wzrastanie i dane rodzinne'));
      if (!view.workspaceHeader) {
        var analysis = button('Pełna analiza', function () {
          if (!current(view)) return;
          if (view.inline) view.inline.onAnalysis();
          else { view.close(); w.VildaHomeGrowth?.open?.('analysis'); }
        }, 'vhome-b1-text-button'); head.appendChild(analysis);
      }
      growth.appendChild(head);
      var grid = node('div', 'vilda-patient-stats-grid'); growthNodes.forEach(function (item) { grid.appendChild(item); });
      growth.appendChild(grid); groups.push(growth);
    }
    if (!missingSex && native.sgaNode) {
      native.sgaNode.classList.add('vhome-b1-sga-summary'); groups.push(native.sgaNode);
    }
    if (!missingSex) native.extraPanels.filter(Boolean).forEach(function (item) { groups.push(item); });
    original.forEach(function (item) {
      if (item.classList.contains('vilda-patient-empty-msg') || !missingSex && item.classList.contains('vilda-copy-summary-row')) groups.push(item);
    });
    view.summary = node('div', 'vhome-b1-treatment-summary');
    view.summary.appendChild(node('strong', ''));
    treatmentSummary(view, null);
    if (!view.workspaceHeader) {
      view.summary.appendChild(button('Otwórz leczenie →', function () { choose(view, 'treatment'); }, 'vhome-b1-text-button'));
    }
    groups.push(view.summary); host.replaceChildren.apply(host, groups);
  }
  // F (decyzje właściciela 2026-12-10, F1–F4): przebudowa Karty w Gabinecie dla tego samego pacjenta (zapis w otwartej wizycie)
  // przenosi moduł leczenia do nowej Karty (VildaPatientTreatment: park → adopt) — sekcja „Leczenie” zostaje na miejscu,
  // bez „Wczytywanie”, z fokusem i wybraną zakładką karty GH. Poprzednia Karta zostaje w dokumencie (retiredRoot), aż moduł
  // przejdzie wprost do nowej (gospodarz dokłada nową obok: keepsPrevious), i wtedy znika — element z fokusem nie stoi po drodze
  // gdzie indziej, więc przeglądarka nie przewija strony. Moduł w edycji albo inna Karta — montaż od nowa, jak dotąd.
  function carryTreatment(view, native) {
    if (!view || !native.inline || view.inline !== native.inline || view.patientId !== native.patientId || !current(view)) return null;
    var treatment = view.treatment;
    if (!treatment || typeof treatment.park !== 'function' || typeof treatment.adopt !== 'function' || blocked(view)) return null;
    try { if (treatment.park() !== true) return null; } catch (_) { return null; }
    view.treatment = null;
    return treatment;
  }
  function decorate(native) {
    if (!native || !native.root || !native.patientId || typeof native.isCurrent !== 'function' || typeof native.selectTreatment !== 'function') return null;
    var focus = captureFocus(active, native), carried = carryTreatment(active, native), retired = carried ? active.root : null;
    if (active) destroy(active, !!carried);
    var vault = w.VildaVault, token;
    try { token = vault.captureSyncOperationSession(); } catch (_) { return null; }
    var root = native.root, view = {
      root: root, patientId: native.patientId, patientName: profileName(native.patientRecord, native.patientId) || native.patientName || 'Pacjent', openerId: native.openerId || '', vault: vault, token: token, loaded: loadedSequence(), ownerCurrent: native.isCurrent,
      homeOwner: w.VildaHomePatient?.captureOwner?.() || null, inline: native.inline || null,
      workspaceHeader: native.inline?.workspaceHeader === true,
      nativeActions: native.inline?.workspaceHeader === true ? { edit: native.actions.edit, versions: native.actions.versions } : null,
      measurementContext: null,
      disposed: false, selected: native.activeTab || 'antro', close: native.close, changed: native.onChanged, disposeNativeViews: native.disposeNativeViews,
      registerBack: native.registerBack, legacy: native.legacyPanels.filter(Boolean), legacySummary: native.legacySummary || '', ghTherapy: ghTherapy(native),
      tabs: [], panels: [], treatment: null, note: null, treatmentFocus: native.focusNoteId || null, dialogCleanups: new Set(), menuBack: null, observer: null, back: null, mounted: false,
      deferred: false, resumeQueued: false, resumeNativeRefresh: native.resumeRefresh, pendingFocus: focus, cancelFocus: null, restoringFocus: false,
      identityRead: 0, identityLabel: null, treatmentOptions: null, profileChanged: null, carriedTreatment: carried, retiredRoot: retired
    };
    if (retired) Promise.resolve().then(function () { retire(view); });
    active = view; var suffix = String(++serial);
    root.classList.add('vhome-native-patient-card'); root.dataset.homePatientId = view.patientId;
    var header = null, menuWrap = null;
    if (!view.workspaceHeader) {
      header = node('header', 'vhome-b1-heading'); var identity = node('div', 'vhome-b1-heading-copy');
      view.identityLabel = node('span', 'vhome-b1-identity', view.patientName);
      identity.appendChild(node('h2', '', 'Karta pacjenta')); identity.appendChild(view.identityLabel);
      var actions = node('div', 'vhome-b1-actions'); menuWrap = node('div', 'vhome-b1-menu-wrap');
      view.menuToggle = button('Działania ⌄', function () { showMenu(view); }, 'vhome-b1-menu-toggle');
      view.menuToggle.setAttribute('aria-haspopup', 'menu'); view.menuToggle.setAttribute('aria-expanded', 'false');
      view.menu = node('div', 'vhome-b1-action-menu'); view.menu.id = 'vhomePatientNativeActions-' + suffix;
      view.menu.hidden = true; view.menu.setAttribute('role', 'menu'); view.menuToggle.setAttribute('aria-controls', view.menu.id);
      [['edit','Edytuj pacjenta'],['newMeasure',native.homeNavigation ? 'Rozpocznij nową wizytę' : 'Nowy pomiar'],['visits','Historia wizyt'],['versions','Historia wersji'],['load',null],['return',null]].forEach(function (entry) {
        if (view.inline && (entry[0] === 'load' || entry[0] === 'return' || (native.homeNavigation && entry[0] === 'newMeasure'))) return;
        var item = native.actions[entry[0]]; if (!item) return;
        if (view.inline && entry[0] === 'visits' && w.VildaHomeGabinet?.openVisitHistory) {
          item = button(entry[1], function () {
            if (current(view)) w.VildaHomeEncounter.history(view.patientId, view.patientName);
          }, item.className);
        }
        if (entry[1]) { item.replaceChildren(d.createTextNode(entry[1])); item.setAttribute('aria-label', entry[1]); }
        item.setAttribute('role', 'menuitem'); item.dataset.homePatientAction = entry[0];
        item.addEventListener('click', function () { hideMenu(view, false); }); view.menu.appendChild(item);
      });
      menuWrap.append(view.menuToggle, view.menu); actions.appendChild(menuWrap);
      actions.appendChild(button('×', function () { close(view); }, 'vhome-b1-close'));
      actions.lastElementChild.setAttribute('aria-label', 'Zamknij kartę pacjenta'); header.append(identity, actions);
    }
    var mobile = node('div', 'vhome-b1-mobile-nav'), label = node('label', '', 'Sekcja karty');
    view.mobile = node('select', 'vhome-b1-mobile-select'); view.mobile.id = 'vhomePatientNativeSection-' + suffix; label.htmlFor = view.mobile.id;
    mobile.append(label, view.mobile);
    var workspace = node('div', 'vhome-b1-workspace'), nav = native.tabs;
    nav.classList.add('vhome-b1-nav'); nav.setAttribute('aria-label', 'Sekcje karty pacjenta');
    var treatmentTab = button('Leczenie', function () { if (current(view)) native.selectTreatment(); }, 'vilda-patient-tab'); treatmentTab.dataset.tab = 'treatment';
    var treatmentPanel = node('section', 'vilda-patient-tab-content vilda-patient-tab-content--hidden'); treatmentPanel.dataset.tab = 'treatment';
    view.treatmentTitle = node('h3', '', 'Leczenie'); treatmentPanel.appendChild(view.treatmentTitle);
    view.treatmentBody = node('div', 'vhome-b1-treatment-body'); treatmentPanel.appendChild(view.treatmentBody);
    var tabMap = Object.create(null); Array.from(nav.children).forEach(function (item) { if (item.dataset.tab) tabMap[item.dataset.tab] = item; }); tabMap.treatment = treatmentTab;
    var panels = Object.assign({}, native.panels, { treatment: treatmentPanel });
    var sectionOrder = order;
    if (view.inline) {
      var reminders = button(names.reminders, function () { if (current(view)) select(view, 'reminders'); }, 'vilda-patient-tab');
      reminders.dataset.tab = 'reminders';
      tabMap.reminders = reminders;
      var reminderPanel = node('section', 'vilda-patient-tab-content');
      reminderPanel.dataset.tab = 'reminders';
      view.reminderSlot = node('div'); view.reminderSlot.id = 'vhomePatientRemindersSlot';
      view.reminderSlot.dataset.homePatientId = view.patientId;
      reminderPanel.appendChild(view.reminderSlot); panels.reminders = reminderPanel; sectionOrder = order.concat('reminders');
    }
    view.scroller = node('div', 'vhome-b1-panels');
    sectionOrder.forEach(function (key) {
      var tab = tabMap[key], panel = panels[key]; if (!tab || !panel) return;
      if (['treatment','care','reminders'].indexOf(key) !== -1 && !tab.querySelector('svg')) {
        var icon = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('class', 'vilda-patient-tab-ico'); icon.setAttribute('width', '20'); icon.setAttribute('height', '20'); icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('fill', 'none'); icon.setAttribute('stroke', 'currentColor'); icon.setAttribute('stroke-width', '1.6'); icon.setAttribute('stroke-linecap', 'round'); icon.setAttribute('stroke-linejoin', 'round'); icon.setAttribute('aria-hidden', 'true');
        var path = d.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', key === 'care' ? 'M5 4h14v17H5zM9 4V2h6v2M8 11l2 2 4-4M8 17h8' : 'M5 3v5a4 4 0 0 0 8 0V3M3 3h4M11 3h4M9 12v3a5 5 0 0 0 10 0v-3M22 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0');
        if (key === 'reminders') path.setAttribute('d', 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4');
        icon.appendChild(path); var text = tab.textContent; tab.replaceChildren(icon, node('span', 'vilda-patient-tab-lbl', text));
      }
      tab.id = 'vhomePatientNativeTab-' + suffix + '-' + key; tab.setAttribute('role', 'tab');
      panel.id = 'vhomePatientNativePanel-' + suffix + '-' + key; panel.setAttribute('role', 'tabpanel');
      tab.setAttribute('aria-controls', panel.id); panel.setAttribute('aria-labelledby', tab.id);
      if (key === 'lab') panel.dataset.homePatientView = 'labs';
      if (key === 'care') {
        panel.dataset.homePatientView = 'care';
        if (view.workspaceHeader) panel.dataset.carePlanLayout = 'patient-overview';
      }
      var option = node('option', '', key === 'traj' ? tab.textContent.trim() : names[key]); option.value = key; view.mobile.appendChild(option);
      nav.appendChild(tab); view.scroller.appendChild(panel); view.tabs.push(tab); view.panels.push(panel);
    });
    view.mobile.addEventListener('change', function () { choose(view, view.mobile.value); });
    function revealFocusedSection() {
      var tab = d.activeElement;
      if (tab?.parentElement !== nav || !tab.matches(':focus-visible')) return;
      var item = tab.getBoundingClientRect(), list = nav.getBoundingClientRect();
      if (item.top < list.top) nav.scrollTop += item.top - list.top;
      else if (item.bottom > list.bottom) nav.scrollTop += item.bottom - list.bottom;
    }
    if (view.inline && w.ResizeObserver) {
      view.navObserver = new w.ResizeObserver(revealFocusedSection);
      view.navObserver.observe(nav);
    }
    nav.addEventListener('click', function (event) {
      if (!view.treatment?.isEditing?.() && !view.note?.isEditing?.()) return;
      var target = event.target.closest('button[data-tab]');
      if (!target || target.dataset.tab === view.selected) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (view.note?.isEditing?.()) view.note.requestClose(); else view.treatment.requestClose();
    }, true);
    nav.addEventListener('keydown', function (event) {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].indexOf(event.key) === -1) return;
      var index = Math.max(0, view.tabs.indexOf(d.activeElement));
      index = event.key === 'Home' ? 0 : event.key === 'End' ? view.tabs.length - 1
        : (index + (['ArrowDown','ArrowRight'].indexOf(event.key) !== -1 ? 1 : -1) + view.tabs.length) % view.tabs.length;
      event.preventDefault();
      var next = view.tabs[index];
      next.focus({ preventScroll: true });
      choose(view, next.dataset.tab);
      if (view.inline) revealFocusedSection();
    });
    workspace.append(nav, view.scroller);
    var children = [mobile, workspace];
    if (!view.workspaceHeader) {
      var footer = node('footer', 'vhome-b1-footer'); footer.appendChild(node('span', 'vhome-b1-footer-note', 'Dokumentacja tego pacjenta'));
      footer.appendChild(button('Zamknij kartę', function () { close(view); }));
      children.unshift(header); children.push(footer);
    }
    statusGroups(view, native);
    presentCentileCharts(view, panels.traj);
    root.replaceChildren.apply(root, children);
    view.outside = function (event) { if (view.menu && !view.menu.hidden && !menuWrap.contains(event.target)) hideMenu(view, false); };
    d.addEventListener('pointerdown', view.outside);
    root.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && view.menu && !view.menu.hidden) { event.preventDefault(); event.stopImmediatePropagation(); hideMenu(view, true); }
    }, true);
    view.ownerChanged = function () { if (view.mounted && !current(view)) destroy(view); };
    view.profileChanged = function (event) { if (event.detail?.patientId === view.patientId) refreshProfile(view); };
    d.addEventListener('vilda:patient-profile-changed', view.profileChanged);
    ['vilda:patient-loaded','vilda:data-applied','vilda:user-state-cleared'].forEach(function (name) { d.addEventListener(name, view.ownerChanged); });
    w.addEventListener('vilda:user-state-cleared', view.ownerChanged);
    if (w.VildaHomePatientNativeNote?.create) view.note = w.VildaHomePatientNativeNote.create({
      patientId: view.patientId, isCurrent: function () { return current(view); }, openNative: native.openNote,
      waitForRenewal: function () { return view.renewal?.ready || waitForRenewal(view); },
      registerBack: native.inline?.registerBack,
      compactPresentation: function () { return view.workspaceHeader && view.selected === 'notes'; },
      openPlan: function (destination) { if (current(view)) native.openPlan(destination); }, onDisposed: function () { resumeRefresh(view); }
    });
    if (!boundVaults.has(vault)) { boundVaults.add(vault); vault.onLock(function () { if (active?.vault === vault) destroy(active); }); }
    return Object.freeze({
      actorLifetimeVersion: typeof w.VildaHomePatient?.captureOwner === 'function' ? 1 : 0,
      select: function (key) { select(view, key); },
      waitForRenewal: function () { return waitForChild(view); },
      onDialog: function (target, metadata) { return nativeDialog(view, target, metadata); },
      openNote: function (request) {
        if (!current(view) || request?.patientId !== view.patientId) return false;
        if (request.note && Object.prototype.hasOwnProperty.call(request.note, 'treatmentContext')) {
          view.treatmentFocus = request.note.id; choose(view, 'treatment'); view.treatment?.focusRecord?.(view.treatmentFocus); return true;
        }
        return view.note ? view.note.open(request) : false;
      },
      mounted: function () {
        if (view.disposed || !root.isConnected) return;
        view.mounted = true;
        presentNotes(view, panels.notes);
        presentTimeline(view, panels.timeline);
        presentLab(view, panels.lab);
        armFocus(view); select(view, view.selected);
        // The connected hidden treatment host may perform its guarded read.
        // Status must include persisted generic therapies on first opening.
        mountTreatment(view); retire(view);
        var shell = root.parentElement, heading = header?.querySelector('h2');
        if (heading) {
          heading.id = 'vhomePatientNativeHeading-' + suffix;
          if (shell?.classList.contains('vilda-auth-card')) shell.setAttribute('aria-labelledby', heading.id);
        }
        view.fit = function () {
          if (!shell?.isConnected) return;
          w.VildaHomeWorkspace?.fitDialog?.(shell);
          var height = shell.style.getPropertyValue('--vhome-dialog-viewport-height');
          // The overlay must share the fitted card's measured visible iframe
          // height; CSS cannot read its intersection with the parent viewport.
          if (height && shell.parentElement) shell.parentElement.style.setProperty('--vhome-dialog-viewport-height', height);
        };
        if (!view.inline) { view.fit(); w.addEventListener('resize', view.fit); w.visualViewport?.addEventListener('resize', view.fit); }
        view.observer = new w.MutationObserver(function () { inspectOwner(view); });
        view.observer.observe(d.documentElement, { childList: true, subtree: true });
        if (view.workspaceHeader && current(view)) d.dispatchEvent(new w.CustomEvent('vilda:home-patient-inline-mounted', { detail: { patientId: view.patientId } }));
      },
      destroy: function () { destroy(view); },
      // F: the host adds this card next to the previous one (kept until the treatment module moved over) instead of replacing it.
      keepsPrevious: function () { return !!view.retiredRoot && view.retiredRoot.isConnected; },
      isCurrent: function () { return current(view); }
    });
  }
  w.VildaHomePatientNative = Object.freeze({ decorate: decorate, describeLegacy: describeLegacy,
    runInlineAction: function (key) {
      var view = active;
      if (!view?.workspaceHeader || !view.inline || !view.mounted || !current(view)) return null;
      if (blocked(view) || (key !== 'edit' && key !== 'versions')) return false;
      var action = view.nativeActions?.[key];
      if (!action || action.disabled || action.isConnected || typeof action.click !== 'function') return false;
      action.click(); return true;
    },
    getInlineMeasurementContext: function (patientId) {
      var view = active;
      return view?.workspaceHeader && view.inline && view.mounted && view.patientId === patientId && current(view) ? view.measurementContext : null;
    },
    selectInline: function (key) { return !!active?.inline && choose(active, key); },
    hasOpenInlineEditor: function () { return !!(active?.inline && blocked(active)); },
    releaseInline: function (force) {
      if (!active?.inline) return true;
      if (!force && blocked(active)) return false;
      destroy(active); return true;
    },
    deferRefresh: function () { if (!active || !current(active) || !blocked(active)) return false; active.deferred = true; return true; },
    resumeDeferredInlineRefresh: function () { if (active?.inline) resumeRefresh(active); },
    close: function (force) { if (!active) return true; if (force) { var view = active; destroy(view); view.close(); return true; } return close(active); },
    isOpen: function () { return !!(active && current(active)); }
  });
})(typeof window !== 'undefined' ? window : null);
