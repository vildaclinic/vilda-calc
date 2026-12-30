/* The opt-in workspace arranges the original clinical tools. The selected
 * patient, encounter data, and editor lifetimes belong to the native actors. */
(function (w) {
  'use strict';
  if (!w || w.__VILDA_HOME_GABINET_PREVIEW__ !== true || w.VildaHomeGabinet) return;
  const d = w.document;
  let root, main, header, entryHeader, landing, overview, analysis, picker, historyHost, historyView;
  let account = null, screen = 'start', target = null, section = 'antro';
  let resumeHeader = null, accessStatus;
  let resumedPatient = null, resumeRefused = false, directoryReturn = null;
  let sequence = 0, selecting = false, frame = 0, pendingNote = null, pendingOfficeRecord = null;
  let rapid = null, rapidHeader, rapidDiagnosisField, entryView = 'launch';
  let registration = null, registrationHost;
  const rapidDraftKind = 'rapid-draft';
  let restoringRapid = false;
  let displayedVisit = null, measurementAge = null, pendingPatientAction = null;
  const labels = {history: 'Historia wizyt', overview: 'Przegląd', analysis: 'Analiza'};
  const defaultScrollRestoration = w.history.scrollRestoration;
  const entryTrails = {
    start: [null,'Start'], office: ['Start','Gabinet'],
    registration: ['Start','Dodaj pacjenta'], rapid: ['Start','Szybka ścieżka']
  };
  const paths = {
    home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    overview: '<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/>',
    analysis: '<path d="M3 3v17h18M6 15l4-5 4 2 6-7"/>',
    history: '<path d="M3 11a9 9 0 1 1 2 7M2 4v7h7m3-4v5l4 2"/>',
    edit: '<path d="m14 6 4 4M4 20l4.5-1 11-11a2 2 0 0 0-3-3l-11 11L4 20z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
    start: '<path d="M12 5v14M5 12h14"/>', finish: '<path d="m4 12 5 5L20 6"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>', down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    lab: '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2M6.453 15h11.094M8.5 2h7"/>'
  };
  function icon(key) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65">' + paths[key] + '</svg>';
  }
  function field(id) { return d.getElementById(id)?.value?.trim() || ''; }
  function access() {
    const vault = w.VildaVault;
    return vault?.isUnlocked() && w.VildaAuthUI?.isBootReady() && w.VildaProAccess?.hasAccess() ? vault.getCurrentUser()?.userId || null : null;
  }
  // P-START-BEZ-FORMULARZA: index.html hides the native form from the first
  // paint (html.vhome-booting) until this module shows a screen. Without an
  // account the form is the page itself (guest, account without PRO), so only
  // the cold checks wait: auth boot and a subscription still being verified.
  // A sign-in screen hides the whole page; keep the form hidden behind it.
  function endBoot() { d.documentElement.classList.remove('vhome-booting'); }
  function bootDecided() {
    if (!w.VildaAuthUI?.isBootReady?.()) return false;
    if (!w.VildaVault?.isUnlocked?.()) return !d.documentElement.classList.contains('vilda-auth-locked');
    return w.VildaProAccess?.getDisplayState?.() !== 'unknown';
  }
  function selected() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (_) { return null; }
  }
  function owns(id) {
    return !!id && !!account && account === access() && selected() === id && !w.VildaPanelPacjent?.nieaktualny() &&
      w.VildaPanelPacjent?.wlasciciel() === id && !w.__vildaPersistRestoring &&
      !w.VildaDataImportExport?.isMainSessionRestorePending();
  }
  function getVisibleFormContext() {
    const view = main?.dataset.vhomeScreen;
    if (!view && !access()) return null;
    if (!view || !account || account !== access() || selecting || view === 'loading') return 'preparing';
    if (registration || historyView || screen === 'start') return 'separate';
    if (isRapidIntake()) return currentRapid(rapid) ? 'rapid' : 'preparing';
    if (w.VildaHomePatientNative?.hasOpenInlineEditor?.()) return 'separate';
    return owns(target) && (view === 'analysis' || view === 'overview') ? 'patient' : 'preparing';
  }
  function captureVisitReturn(options = {}) {
    return captureReturn(options, false);
  }
  // A chart opened for reading can be shown again without starting an edit
  // or loading another revision. It never grants the right to save a visit.
  function captureCardReturn(options = {}) {
    return captureReturn(options, true);
  }
  function captureReturn(options, browse) {
    const patientId = selected(), encounter = w.VildaHomeEncounter;
    function available() {
      return owns(patientId) && !!encounter && (browse ?
        encounter.state(patientId).mode === 'browse' && !registration && !selecting && !isRapidIntake() &&
          !w.VildaHomePatientNative?.hasOpenInlineEditor?.() : encounter.canSave(patientId));
    }
    if (!available() || isRapidIntake()) return null;
    if (!options.fromTool && getVisibleFormContext() !== 'separate') return null;
    const visit = encounter.state(patientId), vault = w.VildaVault, session = vault.captureSyncOperationSession();
    if ((!browse && !visit.visitId) || visit.busy) return null;
    const identity = w.VildaHomePatient?.getPatientPresentation?.(patientId);
    const name = identity?.displayName || [field('firstName'), field('lastName')].filter(Boolean).join(' ') || field('name');
    if (!name) return null;
    function isCurrent() {
      try {
        if (vault !== w.VildaVault || encounter !== w.VildaHomeEncounter || !available()) return false;
        vault.assertSyncOperationSession(session);
        const current = encounter.state(patientId);
        return !current.busy && current.visitId === visit.visitId && current.mode === visit.mode &&
          current.snapshotId === visit.snapshotId && current.revision === visit.revision &&
          current.date === visit.date && current.dateCertain === visit.dateCertain;
      } catch (_) { return false; }
    }
    function open() {
      if (!isCurrent() || isRapidIntake() || (w.frameElement?.matches('iframe.app-pane') &&
          w.parent.VildaShell?.getCurrentRoute() !== 'start')) return false;
      if (browse) return showOverview();
      if (registration) {
        if (!registration.dispose || registrationHost.querySelector('[inert], .gb-registration-primary:disabled')) return false;
        if (registration.initial !== registrationValues() &&
            !w.confirm('Opuścić formularz nowego pacjenta i wrócić do otwartej wizyty?')) return false;
        if (!isCurrent()) return false;
        clearRegistration();
      }
      if (!detach(false)) return false;
      target = patientId;
      return showAnalysis();
    }
    return {patientId, visitId:visit.visitId, name, date:visit.dateCertain ? visit.date : '', isCurrent, open};
  }
  // P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): the phone header
  // shows the open card's first name, surname initial and age; its popover shows
  // the full identity and the open visit. Presentation of the selected owner only.
  function getHeaderPatient() {
    const id = selected();
    if (!owns(id)) return null;
    const identity = w.VildaHomePatient?.getPatientPresentation?.(id);
    if (!identity || identity.patientId !== id) return null;
    const visit = w.VildaHomeEncounter.state(id), open = visit.mode === 'new' || visit.mode === 'edit';
    const dob = w.VildaDobAge, age = dob?.ageFromDobISO?.(identity.dobISO);
    return Object.freeze({patientId: id, firstName: identity.firstName || '', lastName: identity.lastName || '',
      displayName: identity.displayName || identity.name || '', dobISO: identity.dobISO || '', sex: identity.sex || '',
      ageShort: age && dob.describeAgeShort ? dob.describeAgeShort(age) : '',
      ageLabel: age && dob.describeAgeLabel ? dob.describeAgeLabel(age) : '',
      mode: visit.mode, visitId: visit.visitId, date: visit.dateCertain ? visit.date : null,
      draft: visit.mode === 'new' && !visit.snapshotId, openedAtISO: open ? visit.openedAtISO : null,
      parked: open && !!registration, busy: !!visit.busy || selecting,
      // P-ZAKONCZ-AKTYWNY on the phone (P-OKIENKO-PACJENTA-A): the popover's „Zakończ wizytę” stays active during the same
      // save as the chart header's button, and waits for it.
      finishAfterSave: open && !selecting && visit.finishAfterSave === true,
      // Only the open popover asks for this reason. Drawing the patient chip
      // must not compare the entire form. Read live each time, never cache it.
      get finishReason() { return open ? w.VildaHomeEncounter.manualSaveReason(id) || '' : ''; },
      finish: () => finishOpenVisit(id), cardActions: () => headerCardActions(id), runCardAction: kind => runHeaderCardAction(id, kind)});
  }
  // P-OKIENKO-PACJENTA-A (decyzja właściciela 2026-12-12): the phone header popover offers
  // the displayed chart's own actions. It only describes them here and runs the same paths
  // as the chart header's „Nowa wizyta”, „Opcje › Edytuj wizytę” and „Zamknij kartę pacjenta”.
  function headerCardActions(id) {
    const shown = capturePatientScreen(id)() && !!header && !header.hidden && !registration && !isRapidIntake();
    const actions = shown ? visitActions(id) : null;
    const close = shown && !selecting && [...header.querySelectorAll('[data-close-patient-menu]')].some(node => !node.disabled);
    return Object.freeze({onCard: shown, start: !!actions?.start.enabled,
      edit: actions?.edit.enabled ? actions.edit.label : '', close});
  }
  function runHeaderCardAction(id, kind) {
    const now = headerCardActions(id);
    if (!now.onCard) return Promise.resolve(false);
    if (kind === 'start' && now.start) return runVisitAction(id, 'start');
    if (kind === 'edit' && now.edit) return runVisitAction(id, 'edit');
    if (kind === 'close' && now.close) return Promise.resolve(requestPatientClose(header.querySelector('[data-visit-actions]')));
    return Promise.resolve(false);
  }
  // „Zakończ wizytę” from the header popover (decision B) runs the visit's own
  // Finish action on its own screen, as if the clinician pressed it there.
  async function finishOpenVisit(id) {
    const visit = w.VildaHomeEncounter.state(id);
    if (!owns(id) || selecting || visit.busy && visit.finishAfterSave !== true || (visit.mode !== 'new' && visit.mode !== 'edit')) return false;
    if (screen === 'start' || target !== id || registration || historyView || isRapidIntake()) {
      const back = captureVisitReturn({fromTool: true});
      if (!back || back.patientId !== id || back.open() !== true) return false;
    }
    const button = header.querySelector('[data-home-encounter]');
    if (!button || button.disabled || button.dataset.homeEncounter !== 'finish') return false;
    return runEncounter(id, 'finish');
  }
  // P-WIZYTA-ZMIANA-PACJENTA: the open-card panel on Start (mockups T1/E1/E2).
  // Return reopens the visit, Finish runs its own action, and a read-only chart
  // opens or closes through the same paths as the header and the menu.
  async function openCardAction(key, id, button) {
    if (!owns(id) || selected() !== id || selecting) return false;
    if (key === 'return') {
      const back = captureVisitReturn({fromTool: true});
      return !!back && back.patientId === id && back.open() === true;
    }
    if (key === 'finish') return finishOpenVisit(id);
    if (key === 'open') return openCard();
    if (key === 'close') {
      // The guard needs a visible, owned chart. Show the current form without
      // loading another visit, then use the header's close action and opener.
      const visit = w.VildaHomeEncounter.state(id);
      if (!button?.isConnected || button.disabled || main?.dataset.vhomeScreen !== 'start' ||
          visit.busy || visit.mode !== 'browse' || (w.frameElement?.matches('iframe.app-pane') &&
          w.parent.VildaShell?.getCurrentRoute() !== 'start')) return false;
      if (!showOverview() || !sameVisit(visit, w.VildaHomeEncounter.state(id))) return false;
      return runHeaderCardAction(id, 'close');
    }
    return false;
  }
  function capturePatientScreen(id) {
    if (!owns(id)) return () => false;
    const ticket = sequence;
    return () => !!root && !!account && account === access() && sequence === ticket &&
      screen !== 'start' && target === id && selected() === id &&
      (!w.frameElement?.classList.contains('app-pane') || w.parent.VildaShell?.getCurrentRoute() === 'start');
  }
  function showMessage(text) { root.querySelector('.vhome-gabinet-message').textContent = text; }
  function patientPresentation() {
    return target && owns(target) ? w.VildaHomePatient?.getPatientPresentation?.(target) : null;
  }
  function patientName() {
    return patientPresentation()?.displayName || [field('firstName'), field('lastName')].filter(Boolean).join(' ') || field('name') || 'Pacjent';
  }
  function setVisitMenu(open, restoreFocus = false) {
    const toggle = header.querySelector('[data-visit-actions]');
    if (toggle.getAttribute('aria-expanded') === String(open)) return;
    if (restoreFocus) toggle.focus({preventScroll: true});
    const menu = header.querySelector('#gbVisitActions');
    toggle.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    // P-NAGLOWKI-TELEFON-A: a phone styles out items the header pill already offers.
    if (open) [...menu.querySelectorAll('button:not([hidden]):enabled')].find(item => item.getClientRects().length)?.focus({preventScroll: true});
  }
  function visitMeasurementsReadOnly() {
    if (isRapidIntake()) return !!rapid.receipt || rapid.busy;
    // Documents can use the selected patient after the patient screen has closed.
    const id = target || selected();
    if (!id) return false;
    if (!owns(id)) return true;
    const mode = w.VildaHomeEncounter.state(id).mode;
    return mode !== 'new' && mode !== 'edit';
  }
  function ageInHeader(status, date) {
    if (status.mode === 'browse' && date && date === status.sourceMeasurementDate && status.sourceSnapshotId) {
      const context = w.VildaHomePatientNative?.getInlineMeasurementContext?.(target);
      if (context?.sameVisitDate && context.measurementDateISO === date) {
        measurementAge = {patientId: target, snapshotId: status.sourceSnapshotId, label: context.ageLabel};
      }
      if (measurementAge?.patientId === target && measurementAge.snapshotId === status.sourceSnapshotId && measurementAge.label) {
        return measurementAge.label;
      }
      // The selected measurement may be visible before its overview mounts.
      // Use the age or date of birth from that loaded visit in the meantime.
      const saved = w.lastLoadedData;
      if (saved?.visit?.patientId === target && saved.visit.visitId === status.visitId && saved.user) {
        const {age, ageMonths, dobISO} = saved.user;
        if (Number.isFinite(age) && Number.isFinite(ageMonths ?? 0)) {
          return w.VildaDobAge.describeAge({years: age, ageMonths: ageMonths ?? 0});
        }
        const recordedAge = dobISO && w.VildaDobAge.ageFromDobISO(dobISO, new Date(date + 'T12:00:00'));
        if (recordedAge) return w.VildaDobAge.describeAge(recordedAge);
      }
    } else measurementAge = null;
    const identity = patientPresentation();
    const birth = identity ? identity.dobISO : w.VildaDobAge?.readISO();
    const day = date ? new Date(date + 'T12:00:00') : new Date();
    const age = birth && w.VildaDobAge.ageFromDobISO(birth, day);
    if (age) return w.VildaDobAge.describeAge(age);
    const years = field('age'), months = field('ageMonths');
    return years || months ? w.VildaDobAge.describeAge({years: Number(years), ageMonths: Number(months)}) + (identity ? ' w zapisie' : '') : '';
  }
  function headerState() {
    const status = w.VildaHomeEncounter.state(target);
    const shell = w.parent?.VildaShell, route = shell?.peekPatientReturnRoute?.();
    const parentLabel = shell?.routes?.[route]?.title || (directoryReturn ? 'Baza pacjentów' : 'Gabinet');
    const breadcrumb = header.querySelector('[data-start]');
    breadcrumb.querySelector('.gb-back-label').textContent = parentLabel;
    breadcrumb.setAttribute('aria-label', 'Wróć do: ' + parentLabel);
    const draft = status.mode === 'new' || status.mode === 'edit';
    const date = status.dateCertain && status.date ? status.date : '';
    const age = header.querySelector('.gb-identity-meta');
    header.querySelector('h1').textContent = patientName();
    age.textContent = ageInHeader(status, date);
    age.hidden = !age.textContent;
    const stateLabel = draft ? (status.mode === 'edit' ? 'Edycja wizyty' : 'Nowa wizyta') :
      status.visitId ? 'Podgląd wizyty' : 'Karta pacjenta';
    const context = header.querySelector('.gb-visit-context');
    const readOnly = !draft && !!status.visitId;
    context.hidden = !draft && !readOnly;
    const contextLabel = context.querySelector('[data-state-label]');
    const archiveDate = !date && status.date;
    contextLabel.textContent = archiveDate ? (draft ? 'Edycja zapisu z' : 'Zapis z') : readOnly ? 'Wizyta' : stateLabel;
    contextLabel.hidden = readOnly && !status.date;
    context.querySelector('.gb-readonly-badge').hidden = !readOnly;
    const formatted = (date || archiveDate || '').split('-').reverse().join('.');
    const time = context.querySelector('time');
    if (status.date) time.dateTime = status.date; else time.removeAttribute('datetime');
    time.textContent = formatted || 'Data nieustalona';
    const formLabel = analysis.querySelector('.vhome-card-heading > span');
    if (formLabel) formLabel.textContent = stateLabel;
    const button = header.querySelector('[data-home-encounter]');
    const action = draft ? 'finish' : 'start';
    const actionLabel = draft ? 'Zakończ wizytę' : 'Nowa wizyta';
    const caption = button.querySelector('[data-action-caption]');
    if (caption.textContent !== actionLabel) {
      button.dataset.homeEncounter = action;
      caption.innerHTML = icon(action) + '<span>' + actionLabel + '</span>';
    }
    const busy = !!status.busy || selecting;
    const conflict = header.querySelector('[data-visit-conflict]');
    conflict.hidden = !status.visitConflict || !!historyView;
    conflict.disabled = busy;
    const growth = header.querySelector('[data-review-growth]');
    growth.hidden = !!historyView || !w.VildaHomeEncounter.growthReviewPending?.(target);
    growth.disabled = busy || !!status.visitConflict;
    growth.textContent = draft ? 'Sprawdź pomiary' : 'Edytuj i sprawdź pomiary';
    const missingKey = readOnly && !selecting && owns(target) && w.VildaGrowthMode?.pro() && !planBlocked() ?
      JSON.stringify([target, status.snapshotId, status.revision, sequence]) : '';
    if (missingKey !== missingGrowth.key) findMissingGrowth(missingKey, target);
    const missing = header.querySelector('[data-missing-growth]');
    missing.hidden = !missingGrowth.found || !!historyView;
    missing.disabled = busy;
    const reason = draft && w.VildaHomeEncounter.manualSaveReason?.(target);
    // P-ZAKONCZ-AKTYWNY (owner's decision B, 2026-12-13): during a save of this open visit (the Karta GH after a point,
    // „Zapisz zmiany”) „Zakończ wizytę” stays active; the click waits for that save and ends the visit. Other work keeps it off.
    // The save-readiness reason of a new visit is checked again by the finish itself once that save has ended (submitVisit).
    const finishWaits = draft && !selecting && status.finishAfterSave === true;
    button.disabled = !finishWaits && (busy || Boolean(reason));
    button.title = finishWaits ? '' : reason || '';
    const edit = header.querySelector('[data-edit-visit]');
    const canEdit = readOnly && !!status.snapshotId;
    if (displayedVisit && (displayedVisit.patientId !== target || displayedVisit.visitId !== status.visitId ||
      displayedVisit.snapshotId !== status.snapshotId || displayedVisit.revision !== status.revision || !canEdit)) setVisitMenu(false, true);
    displayedVisit = canEdit ? {patientId: target, visitId: status.visitId, snapshotId: status.snapshotId, revision: status.revision} : null;
    edit.hidden = !canEdit;
    edit.querySelector('span').textContent = formatted
      ? (archiveDate ? 'Edytuj zapis z ' : 'Edytuj wizytę z ') + formatted : 'Edytuj wizytę';
    header.querySelector('[data-trash-visit]').hidden = status.mode !== 'edit' || !status.snapshotId;
    header.querySelector('[data-visit-actions]').disabled = busy;
    for (const close of header.querySelectorAll('[data-close-patient],[data-close-patient-menu]')) close.disabled = busy;
    if (busy) setVisitMenu(false);
    const visibleTab = historyView ? 'history' : screen;
    header.querySelectorAll('[role="tab"]').forEach(tab => {
      const active = visibleTab === tab.dataset.screen;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
  }
  function destroyPicker() {
    const ended = picker;
    picker = null;
    ended?.destroy();
  }
  // P-START-PUSTY: the landing ends itself when its vault session changes (a
  // second unlock in this document, a lock) and is then hidden or touched. A
  // kept handle to it left Start blank until a reload; mount a current one.
  function pickerEnded(ended) {
    if (ended !== picker) return;
    picker = null;
    schedule();
  }
  function detach(force) {
    const detached = !w.VildaHomePatient?.isInlineOpen?.() || w.VildaHomePatient.closeInline(force) !== false;
    if (detached) showAccessStatus(false);
    return detached;
  }
  function dismissHistory() {
    if (!historyView) return;
    const previous = historyView;
    historyView = null;
    previous.destroy();
    historyHost.hidden = true;
  }
  function openVisitHistory(id, options) {
    if (!root || !owns(id) || target !== id || screen === 'start' || !options.isCurrent()) return false;
    if (historyView) return true;
    const focus = header.querySelector('[role="tab"][aria-selected="true"]');
    const scroll = w.scrollY;
    function back(restore = true) {
      dismissHistory();
      render();
      if (restore && owns(id)) {
        w.scrollTo({top: scroll, behavior: 'instant'});
        focus?.focus({preventScroll: true});
      }
      return true;
    }
    historyHost.hidden = false;
    const inPatientScreen = capturePatientScreen(id);
    const view = w.VildaHomeVisitHistory.mount(historyHost, {
      ...options, patientId: id, sharedHeader: true,
      isCurrent: () => inPatientScreen() && owns(id) && options.isCurrent(),
      backLabel: screen === 'analysis' ? 'Wróć do analizy' : 'Wróć do przeglądu',
      onBack: back,
      onEdit(row, isActionCurrent, modalOwner) {
        if (!historyView || !inPatientScreen() || !owns(id) || typeof isActionCurrent !== 'function' || !isActionCurrent()) return false;
        const editing = historyView;
        // Keep the history visible while the clinician decides about a draft.
        // The native form must be available when the verified revision loads.
        return options.onEdit(row, () => historyView === editing && inPatientScreen() && owns(id) && isActionCurrent() && back(), modalOwner);
      },
      onStart(isActionCurrent, modalOwner) {
        if (!historyView || !inPatientScreen() || !owns(id) || typeof isActionCurrent !== 'function' || !isActionCurrent()) return false;
        const starting = historyView;
        return options.onStart(() => historyView === starting && inPatientScreen() && owns(id) && isActionCurrent() && back(), modalOwner);
      },
      onOpenRecord(key) {
        if (owns(id)) { back(false); showOverview(key); }
      }
    });
    historyView = {destroy: view.destroy, back};
    render();
    w.scrollTo({top: 0, behavior: 'instant'});
    return true;
  }
  function renderEntryTrail(view) {
    const labels = entryTrails[view];
    entryHeader.hidden = !labels;
    if (!labels || entryHeader.dataset.screen === view) return;
    entryHeader.dataset.screen = view;
    const [parent, current = ''] = labels;
    const button = entryHeader.querySelector('button');
    button.hidden = !parent;
    if (parent) button.querySelector('span').textContent = parent;
    entryHeader.querySelector('[data-entry-separator]').hidden = !parent || !current;
    const caption = entryHeader.querySelector('[aria-current="page"]');
    caption.hidden = !current;
    caption.textContent = current;
  }
  function setScreen(value) {
    const fields = d.getElementById('vhomeVisitFields');
    if (fields) fields.disabled = visitMeasurementsReadOnly();
    analysis.setAttribute('aria-labelledby', value === 'rapid' ? 'gbRapidTitle' : 'vhomeGabinetAnalysisTab');
    const view = value === 'start' && entryView === 'office' ? 'office' : value;
    const patientView = Object.hasOwn(labels, view);
    // The patient workspace owns restoration when its History entry is released.
    if (defaultScrollRestoration) w.history.scrollRestoration = patientView ? 'manual' : defaultScrollRestoration;
    // Keep the returning iframe's scroll range while the vault verifies its
    // owner. An empty loading view can clamp scrollY before Analysis remounts.
    const previous = main.dataset.vhomeScreen ?? null;
    if (w.frameElement?.matches('iframe.app-pane:not([hidden])') &&
        ((view === 'loading' && previous === 'analysis') || (previous === 'loading' && view !== previous))) {
      w.VildaHeaderLayout?.reserveAnalysisScroll?.(view === 'loading');
    }
    if (view) main.dataset.vhomeScreen = view;
    else delete main.dataset.vhomeScreen;
    if (view) endBoot();
    renderEntryTrail(view);
    const pane = w.frameElement;
    if (pane?.classList.contains('app-pane')) {
      pane.toggleAttribute('data-vhome-workspace', Boolean(value));
      pane.toggleAttribute('data-vhome-patient', patientView);
    }
    if (view !== previous) d.dispatchEvent(new w.CustomEvent('vilda:home-screen-changed'));
  }
  function showAccessStatus(show) {
    if (!accessStatus || accessStatus.hidden === !show) return;
    accessStatus.hidden = !show;
    accessStatus.textContent = show ? 'Sprawdzam dostęp do karty…' : '';
  }
  function waitingForProof() {
    if (!account || !w.VildaProAccess?.isRenewing?.()) {
      showAccessStatus(false);
      return false;
    }
    // The patient header lives outside the native card. Keep it covered
    // until render has checked the account and selected patient again.
    if (header && !header.hidden && !resumeHeader) resumeHeader = w.VildaProAccess.pauseView(header);
    // Only the covered patient overview needs a placeholder. Other screens
    // (including Analysis) keep their own visible content while the header waits.
    showAccessStatus(Boolean(resumeHeader && !header.hidden && main.dataset.vhomeScreen === 'overview'
      && !overview.hidden && target && target === selected()
      && overview.querySelector('.vhome-native-patient-card[inert]')?.dataset.homePatientId === target));
    return true;
  }
  function render() {
    if (!root || waitingForProof()) return;
    const previous = target;
    renderAccount(access());
    if (resumeHeader) {
      resumeHeader(!header.hidden && previous === target && owns(target));
      resumeHeader = null;
    }
  }
  function renderAccount(nextAccount) {
    if (account !== nextAccount) {
      sequence++; selecting = false; pendingNote = pendingOfficeRecord = null; dismissHistory(); detach(true); clearRegistration(true); destroyPicker(); clearRapidUI(); entryView = w.location.hash === '#gabinet' && !w.frameElement ? 'office' : 'launch';
      clearDirectoryReturn(true); target = null; screen = 'start'; section = 'antro'; account = nextAccount;
      header.querySelector('h1').textContent = '';
      header.querySelector('.gb-identity-meta').textContent = '';
      header.querySelector('.gb-visit-context').hidden = true;
      displayedVisit = null; measurementAge = null; pendingPatientAction = null; forgetMissingGrowth();
      setVisitMenu(false);
      showMessage('');
    }
    if (!account) {
      root.hidden = header.hidden = true;
      setScreen(null);
      if (bootDecided()) endBoot();
      return;
    }
    if (!rapid && !target && !selecting && !registration && screen === 'start' && entryView === 'launch') resumeRapidDraft();
    if (resumedPatient) {
      if (!selecting && !registration && !isRapidIntake() && (!target || target === resumedPatient) &&
          selected() === resumedPatient && (resumeRefused ? w.VildaHomeEncounter.state(resumedPatient).requiresLatest
            : w.VildaHomeEncounter.canSave(resumedPatient))) {
        // P-WIZYTA-F5-DWA-OKNA: values of a refused draft are only in its form, so show that form.
        target = resumedPatient; screen = resumeRefused ? 'analysis' : 'overview'; section = 'antro';
      }
      resumedPatient = null;
    }
    if (target && !selecting && selected() !== target) {
      dismissHistory(); detach(true); clearDirectoryReturn(true); target = null; screen = 'start';
    }
    if (pendingPatientAction && (screen !== 'overview' || historyView || !pendingPatientAction.isCurrent())) pendingPatientAction = null;
    root.hidden = false;
    if (registration) {
      setScreen('registration');
      header.hidden = overview.hidden = landing.hidden = rapidHeader.hidden = true;
      registrationHost.hidden = false;
      renderParkedVisit();
      return;
    }
    if (isRapidIntake() && selected()) { clearRapidUI(); screen = 'start'; }
    if (isRapidIntake()) {
      installRapid(); setScreen('rapid');
      main.toggleAttribute('data-rapid-saved', !!rapid.receipt);
      main.toggleAttribute('data-rapid-sex-pending', !field('sex'));
      renderRapidDiagnosis();
      header.hidden = overview.hidden = landing.hidden = true; rapidHeader.hidden = false;
      if (picker) destroyPicker();
      return;
    }
    rapidHeader.hidden = true;
    if (!target || screen === 'start') {
      setScreen('start');
      header.hidden = overview.hidden = true; landing.hidden = false;
      if (picker?.isCurrent?.() === false) destroyPicker();
      if (!picker) picker = w.VildaHomeGabinetStart.mount(landing, {onSelect:selectPatient,
        openCard: {describe: getHeaderPatient, run: openCardAction},
        initialView:entryView, onViewChange: view => {
          entryView = view;
          if (['start','office'].includes(main.dataset.vhomeScreen)) setScreen('start');
        },
        onAll:openOfficeList, onRapid:enterRapid, onNewPatient:showRegistration, onDestroy:pickerEnded});
      return;
    }
    if (!owns(target)) {
      dismissHistory(); setScreen('loading');
      header.hidden = overview.hidden = landing.hidden = true;
      detach(true);
      return;
    }
    if (historyView) {
      // The native chart uses host.hidden to invalidate its owner during a
      // read. Cover the overview visually while retaining its live editor.
      setScreen('history'); header.hidden = false; landing.hidden = true;
      headerState();
      return;
    }
    setScreen(screen);
    if (picker) destroyPicker();
    header.hidden = false; landing.hidden = true; overview.hidden = screen !== 'overview';
    headerState();
    if (screen === 'overview' && !w.VildaHomePatient.isInlineOpen()) {
      const note = pendingNote?.patientId === target ? pendingNote : null;
      const opened = w.VildaHomePatient.openInline(overview, {
        activeTab: section, focusNoteId: note?.id, workspaceHeader: true,
        onClose: closePatientCard,
        onAnalysis: () => { if (showAnalysis()) w.VildaHomeGrowth?.open('analysis'); }
      });
      if (opened && pendingNote === note) pendingNote = null;
    }
    if (screen === 'overview' && pendingNote && pendingNote.patientId === target &&
        w.VildaHomePatient.focusInlineNote(pendingNote.id)) pendingNote = null;
    if (screen === 'overview' && pendingOfficeRecord?.patientId === target && pendingOfficeRecord.section === section) {
      const {id} = pendingOfficeRecord;
      const focused = section === 'care' ? w.VildaHomePatient.focusInlineCarePlan(id) : w.VildaHomePatient.focusInlineReminder(id);
      if (focused) pendingOfficeRecord = null;
    }
  }
  function schedule() {
    if (!frame) frame = w.requestAnimationFrame(() => { frame = 0; render(); });
  }
  function showStart(view = 'launch', endedPatient = false) {
    if (account && !endedPatient && target && getVisibleFormContext() === 'patient' &&
        w.frameElement?.matches('iframe.app-pane')) w.parent.VildaShell?.parkMenuVisit?.(w);
    if (!account || !leaveRapidIntake() || !detach(false)) return false;
    clearRegistration(); resumedPatient = null; clearDirectoryReturn(endedPatient && !selected());
    entryView = view === 'office' ? 'office' : 'launch';
    if (picker) picker.showView(entryView);
    dismissHistory();
    sequence++; selecting = false; pendingNote = pendingOfficeRecord = null; target = null; section = 'antro'; screen = 'start';
    showMessage(''); render();
    return true;
  }
  // P-WIZYTA-ZMIANA-PACJENTA (makieta T5): registering another person parks the
  // open visit. The strip names it and returns to it. Creating the record opens
  // the new person, and the change-patient dialog then asks to end the visit.
  function renderParkedVisit() {
    const strip = registrationHost.querySelector('[data-registration-parked]');
    const person = registration ? getHeaderPatient() : null;
    if (!person?.parked) { strip.hidden = true; strip.replaceChildren(); return; }
    const initial = person.lastName ? Array.from(person.lastName)[0] + '.' : '';
    const name = [person.firstName, initial].filter(Boolean).join(' ') || person.displayName || 'Pacjent';
    const day = person.date ? person.date.split('-').reverse().join('.') : '';
    const signature = [person.patientId, person.visitId, name, day].join('|');
    if (strip.dataset.signature === signature && !strip.hidden) return;
    strip.dataset.signature = signature;
    strip.innerHTML = '<div class="gb-parked-box"><span class="gb-parked-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg></span>' +
      '<div class="gb-parked-copy"><strong>Wizyta czeka w tle</strong><span></span></div><button type="button" class="gb-parked-return">Wróć do wizyty</button></div>' +
      '<p class="gb-parked-note"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/></svg><span></span></p>';
    strip.querySelector('.gb-parked-copy span').textContent = [name, day].filter(Boolean).join(' · ');
    strip.querySelector('.gb-parked-note span').textContent = 'Po założeniu kartoteki zapytamy, czy zakończyć otwartą wizytę (' + name + ').';
    strip.querySelector('.gb-parked-return').onclick = () => {
      const back = captureVisitReturn({fromTool: true});
      if (back && back.patientId === person.patientId) back.open();
    };
    strip.hidden = false;
  }
  function clearRegistration(quiet = false) {
    const item = registration;
    if (!item) return;
    registration = null;
    registrationHost.hidden = true;
    item.dispose?.();
    item.releaseHistory?.(quiet);
  }
  function registrationValues() {
    return JSON.stringify(Array.from(registrationHost.querySelectorAll('input, textarea, select, [aria-pressed]'), field =>
      field.hasAttribute('aria-pressed') ? field.getAttribute('aria-pressed') :
        field.type === 'checkbox' || field.type === 'radio' ? field.checked : field.value));
  }
  function closeRegistration(launch = false) {
    const item = registration;
    if (!item) return;
    clearRegistration();
    render();
    if (launch) picker?.showView('launch', true);
    else if (item.opener?.getClientRects().length) item.opener.focus({preventScroll:true});
    else if (entryView === 'office') picker?.focusSearch();
    picker?.refresh();
  }
  async function showRegistration() {
    if (!account || account !== access() || !picker || registration) return false;
    const opener = d.activeElement?.shadowRoot?.activeElement || d.activeElement;
    const item = registration = {opener};
    const embedded = w.frameElement?.classList.contains('app-pane');
    const shell = embedded && w.parent.VildaShell;
    const current = () => registration === item && account === access() && (!embedded || shell?.getCurrentRoute() === 'start');
    render();
    w.scrollTo(0, 0);
    if (!w.VildaICD10Picker) await w.VildaAuthUI.loadICD10Picker?.();
    const renewed = !w.VildaProAccess?.isRenewing?.() || await w.VildaProAccess.waitForRenewal();
    if (!renewed || !current()) {
      if (registration === item) { clearRegistration(true); schedule(); }
      return false;
    }
    item.dispose = w.VildaAuthUI.showGabinetNewPatient({
      host: registrationHost.querySelector('[data-registration-form]'), isCurrent: current,
      async waitForRenewal() {
        if (await w.VildaProAccess.waitForRenewal()) return true;
        // A later proof can be valid by the next render even though this
        // form's session expired. Never leave a committed submission busy.
        if (registration === item) {
          const explain = current();
          clearRegistration(true);
          if (explain) showMessage('Przerwano rejestrację. Sprawdź na liście pacjentów, czy kartoteka i rozpoznanie zostały zapisane.');
          schedule();
        }
        return false;
      },
      onPatient(id) { clearRegistration(); render(); openPatient(id); },
      onReturn() { closeRegistration(); }
    });
    if (!item.dispose) { closeRegistration(); return false; }
    item.initial = registrationValues();

    function shellBack() {
      if (!current()) return;
      if (item.dispose.closeDuplicate()) shell.ensureAuthHistory(w, shellBack, d);
      else closeRegistration();
    }
    if (shell?.ensureAuthHistory(w, shellBack, d)) {
      item.releaseHistory = quiet => shell.releaseAuthHistory(w, {quiet});
    } else {
      const handle = w.VildaHomeDialogHistory.create({isOpen:current, requestClose() {
        if (item.dispose.closeDuplicate()) return false;
        closeRegistration();
        return true;
      }});
      handle.enter();
      item.releaseHistory = () => handle.release();
    }
    return true;
  }
  function clearDirectoryReturn(superseded = false) {
    const previous = directoryReturn;
    directoryReturn = null;
    if (!previous) return;
    // A newer chart may follow a shell overlay already cleared in place, so
    // it always retires. Otherwise the coordinator keeps a newer shell entry.
    if (superseded) previous.history.retire();
    else previous.history.release();
  }
  function attachDirectoryReturn(id, reopen) {
    if (target !== id || !owns(id) || typeof reopen !== 'function' || w.parent?.VildaShell?.peekPatientReturnRoute?.()) return;
    clearDirectoryReturn(true);
    const entry = {reopen};
    directoryReturn = entry;
    // Nested note and treatment editors keep their own Back entries above
    // the chart. Browser Back and the breadcrumb return to the same list.
    entry.history = w.VildaHomeDialogHistory.create({
      isOpen: () => directoryReturn === entry && owns(id),
      requestClose: closePatientCard
    });
    entry.history.enter();
    headerState();
  }
  // The breadcrumb is navigation. Ending work with a patient is a separate,
  // explicit action shared by the card header, Analysis and the side panel.
  function capturePatientClose() {
    const patientId = target;
    if (!root || !owns(patientId) || !Object.hasOwn(labels, screen) || selecting ||
        w.VildaHomePatientNative?.hasOpenInlineEditor() || w.VildaHomeEncounter.state(patientId).busy) return null;
    const inScreen = capturePatientScreen(patientId), visit = w.VildaHomeEncounter.state(patientId);
    function current(receipt) {
      if (!inScreen() || !owns(patientId) || selecting || w.VildaHomePatientNative?.hasOpenInlineEditor()) return false;
      const now = w.VildaHomeEncounter.state(patientId);
      return !now.busy && now.visitId === visit.visitId && (now.snapshotId === visit.snapshotId && now.revision === visit.revision ||
        receipt?.patientId === patientId && receipt.snapshotId === now.snapshotId);
    }
    return {patientId, current, get patientLabel() { return patientName(); }};
  }
  function requestPatientClose(button) {
    // P-OTYLOSC-KONTYNUACJA: an entry deleted or restored in the Karta is still being written. Close after it, unless it failed:
    // then the Karta says why.
    const entry = target && w.VildaOtyloscKartaUI?.zapisBezOkna?.(target);
    if (entry) {
      const onScreen = capturePatientScreen(target);
      entry.then(written => { if (written && onScreen() && button.isConnected) requestPatientClose(button); });
      return true;
    }
    if (w.VildaHomePatientNative?.hasOpenInlineEditor()) {
      showMessage('Zakończ edycję otwartego formularza, aby zamknąć kartę pacjenta.');
      return false;
    }
    const chrome = w.frameElement?.classList.contains('app-pane') ? w.parent.VildaChrome : w.VildaChrome;
    return chrome?.requestPatientClose(button) === true;
  }
  function closePatientCard() {
    const shell = w.parent?.VildaShell;
    if (shell?.deferPatientCardReturn?.(closePatientCard)) return true;
    const directory = directoryReturn;
    if (!showStart('office')) return false;
    if (shell?.peekPatientReturnRoute?.()) shell.returnFromPatientCard();
    else if (directory) {
      const closedAt = sequence;
      const reopen = () => {
        if (sequence === closedAt && !registration && !isRapidIntake() && !target && screen === 'start' && account === access() &&
            (!w.frameElement?.classList.contains('app-pane') || shell?.getCurrentRoute() === 'start')) directory.reopen();
      };
      // A breadcrumb releases the chart's history entry asynchronously. If the
      // directory registers its own Back entry first, that traversal closes it.
      // Browser Back has already reached its destination when it calls us.
      if (w.history.state?.vildaHomeDialogStack?.tokens?.includes(directory.history.token))
        w.addEventListener('popstate', () => queueMicrotask(reopen), {capture:true, once:true});
      else reopen();
    }
    return true;
  }
  function showAnalysis() {
    if (!owns(target) || !detach(false)) return false;
    pendingNote = pendingOfficeRecord = null; dismissHistory(); screen = 'analysis'; showMessage(''); render(); w.VildaHomeWorkspace.refresh();
    return true;
  }
  function selectPatientTab(next) {
    if (next === 'history') {
      if (!historyView && owns(target)) return w.VildaHomeEncounter.history(target, patientName());
      return;
    }
    if (historyView && next === screen) return historyView.back();
    const opened = next === 'analysis' ? showAnalysis() : showOverview();
    if (opened) header.querySelector('[role="tab"][aria-selected="true"]')?.focus({preventScroll: true});
    return opened;
  }
  const docproNavigation = 'docpro-visit';
  let docproDeparture = null, preparingDocpro = false;
  function takeDocproDeparture(event) {
    if (!event?.isTrusted || !docproDeparture) return false;
    const allow = docproDeparture;
    docproDeparture = null;
    try { return allow() === true; } catch (_) { return false; }
  }
  function replaceLegacyDocpro(url, handoff, caller, currentForm) {
    // Older WebKit dispatches beforeunload after Location.replace returns.
    // Only the first native event may use the verified draft. Another gesture
    // or a stale form cancels the handoff before a different exit can use it.
    const changes = ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'click', 'input', 'change', 'wheel', 'hashchange', 'popstate'];
    function dispose() {
      if (docproDeparture === allow) docproDeparture = null;
      w.clearTimeout(timer);
      for (const type of changes) w.removeEventListener(type, cancel, true);
      w.removeEventListener('blur', blur); w.removeEventListener('pagehide', dispose);
      caller.dispose();
    }
    function cancel() { dispose(); handoff.discardExact(); }
    function blur() { if (docproDeparture === allow) cancel(); }
    function allow() {
      if (!handoff.current() || !currentForm()) { cancel(); return false; }
      w.clearTimeout(timer); caller.dispose();
      // After another guard cancels the exit, the next interaction also removes
      // its encrypted ticket. A successful pagehide leaves it for the new page.
      return true;
    }
    const timer = w.setTimeout(cancel, 5000);
    for (const type of changes) w.addEventListener(type, cancel, true);
    w.addEventListener('blur', blur); w.addEventListener('pagehide', dispose, {once:true});
    docproDeparture = allow;
    try { w.location.replace(url); } catch (err) { cancel(); throw err; }
  }
  function sameVisit(left, right) {
    return left.mode === right.mode && left.visitId === right.visitId &&
      left.snapshotId === right.snapshotId && left.revision === right.revision;
  }
  function openStandaloneVisitInDocpro() {
    const view = main?.dataset.vhomeScreen, id = target;
    if (w.top !== w || !id || !['overview', 'analysis', 'loading'].includes(view)) return false;
    const encounter = w.VildaHomeEncounter, visit = encounter.state(id);
    const notice = message => w.VildaDymek?.pokaz(message, {ton:'uwaga'});
    if (visit.busy || view === 'loading') {
      notice('Trwa przygotowywanie wizyty. Otwórz DocPro po wczytaniu karty.');
      return true;
    }
    if (!visit.visitId) return false;
    if (w.VildaHomeLegacyClinical?.blocked('docpro', w)) { w.VildaHomeLegacyClinical.explain(w); return true; }
    if (preparingDocpro) return true;
    if (getVisibleFormContext() !== 'patient' || historyView ||
        Array.from(d.querySelectorAll('dialog[open], [aria-modal="true"], [data-pne-dirty="1"]'))
          .some(node => !node.closest('[data-vilda-chrome-drawer]') && node.getClientRects().length)) {
      notice('Dokończ lub zamknij otwarte okno przed przejściem do DocPro.'); return true;
    }
    preparingDocpro = true;
    async function leave() {
      const transport = w.VildaUiIntents, status = w.VildaSaveStatusIndicator;
      let handoff, caller, legacyOwnsCaller = false;
      try {
        const decision = status?.getCurrentDecision();
        if (!decision?.ready || visit.mode === 'browse' && decision.state !== 'saved') throw Error();
        caller = transport.captureCallerScope();
        const current = () => caller.isCurrent() && getVisibleFormContext() === 'patient' && screen === view &&
          owns(id) && !encounter.state(id).busy && sameVisit(visit, encounter.state(id));
        // The destination can resume an edit only from the existing encrypted
        // encounter. Never turn the selected patient's ID into write authority.
        if (visit.mode !== 'browse') {
          const existing = await transport.open('open-encounter', transport.peek('open-encounter'), current);
          if (!existing?.current() || existing.value.patientId !== id || !sameVisit(existing.value, visit)) throw Error();
        }
        handoff = await transport.prepare(docproNavigation, {screen:view, patientId:id, mode:visit.mode,
          visitId:visit.visitId, snapshotId:visit.snapshotId, revision:visit.revision}, current);
        if (!handoff.current()) throw Error();
        w.vildaPersistFlushNow?.({force:true});
        if (!handoff.current() || !status.isSubmittedFormCurrent(decision.scope) || !w.vildaSession?.saveNow({force:true})) throw Error();
        const stored = w.VildaPersistence.readMainSession()?.visit;
        const reservation = w.sessionStorage.getItem(transport.reservationKey(docproNavigation));
        if (!reservation || stored?.patientId !== id || stored.visitId !== visit.visitId || !handoff.current() || !status.isSubmittedFormCurrent(decision.scope)) throw Error();
        // In WebKit Location.replace defers beforeunload. Navigation.navigate
        // checks the guards inside this call, so cancellation never leaves an
        // exemption for a later Back, reload, tab close or external link.
        const url = 'app.html#/start/continue-docpro/' + encodeURIComponent(reservation);
        if (w.navigation?.navigate) {
          docproDeparture = () => true;
          try {
            const navigation = w.navigation.navigate(url, {history:'replace'});
            navigation.committed.catch(() => handoff.discardExact());
            navigation.finished.catch(() => {});
          } finally { docproDeparture = null; }
        } else {
          replaceLegacyDocpro(url, handoff, caller, () => status.isSubmittedFormCurrent(decision.scope));
          legacyOwnsCaller = true;
        }
      } catch (_) {
        handoff?.discardExact();
        notice('Nie udało się przekazać bieżącej wizyty. Formularz pozostaje otwarty.');
      } finally { if (!legacyOwnsCaller) caller?.dispose(); preparingDocpro = false; }
    }
    void leave();
    return true;
  }
  async function restoreDocproSource(visit, isCurrent) {
    if (!isCurrent() || !owns(visit.patientId)) return false;
    const restored = w.VildaDataImportExport?.getRestoredVisitReference?.(visit.patientId);
    if (restored?.visit?.visitId !== visit.visitId) return false;
    const current = w.VildaHomeEncounter.state(visit.patientId);
    if (visit.mode === 'browse') {
      if (current.mode !== 'browse' || current.visitId && !sameVisit(visit, current)) return false;
      // The chosen historical row can differ from the latest saved visit.
      const row = {visitId:visit.visitId, snapshotId:visit.snapshotId, rev:visit.revision};
      if (!await openPatient(visit.patientId, {savedRow:row, isCurrent})) return false;
    } else {
      if (!sameVisit(visit, w.VildaHomeEncounter.state(visit.patientId)) ||
          !await openPatient(visit.patientId, {isCurrent})) return false;
    }
    return isCurrent() && sameVisit(visit, w.VildaHomeEncounter.state(visit.patientId)) &&
      (visit.screen === 'overview' || showAnalysis());
  }
  function prepareLabEntry(source = w, enteringLab = true) {
    if (screen === 'start' || !owns(target)) return true;
    const ready = w.VildaHomeEncounter.prepareLabDraft(target, source);
    if (!ready && enteringLab) (source.VildaDymek || w.VildaDymek)?.pokaz('Poczekaj na przygotowanie danych wizyty i ponownie otwórz Jednostki lab.', {ton:'info'});
    return ready;
  }
  // Header actions shared with the Karta GH block (P-GH-DO-KARTY etap 4a, rata 2: links „Nowa wizyta” and „Edytuj wizytę
  // z …” in a read-only visit). The header keeps its behaviour: edit opens Analysis, start keeps the overview.
  // Only the compatibility reader sees the previous format. This dialog
  // receives clinical values and candidate indexes for one pinned revision.
  function describeMeasurement(row) {
    if (!row) return 'Niepełny pomiar. Sprawdź dane źródłowe.';
    const age = Math.floor(row.ageMonths / 12), m = row.ageMonths % 12;
    return [row.dateISO ? row.dateISO.split('-').reverse().join('.') : 'Bez daty',
      (age ? age + (age === 1 ? ' rok ' : age < 5 ? ' lata ' : ' lat ') : '') + m + ' mies.',
      Number.isFinite(row.height) && row.height.toLocaleString('pl-PL') + ' cm',
      Number.isFinite(row.weight) && row.weight.toLocaleString('pl-PL') + ' kg',
      Number.isFinite(row.boneAgeYears) && 'Wiek kostny (lata) ' + row.boneAgeYears.toLocaleString('pl-PL')
    ].filter(Boolean).join(' · ');
  }
  async function reviewGrowth(id) {
    const describe = describeMeasurement;
    const encounter = w.VildaHomeEncounter;
    if (!owns(id) || !encounter.growthReviewPending(id) || d.getElementById('gbGrowthReview')) return;
    if (encounter.state(id).mode === 'browse' && !await editDisplayed(id)) return;
    if (!owns(id) || !encounter.growthReviewPending(id)) return;
    const dialog = d.createElement('dialog');
    dialog.id = 'gbGrowthReview';
    dialog.setAttribute('aria-labelledby','gbGrowthHeading');
    const make = (tag,text,parent=dialog) => {
      const el = d.createElement(tag);
      if (text) el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    make('h2','Sprawdź wcześniejsze pomiary').id = 'gbGrowthHeading';
    make('p','Historia jest niepełna. Obliczenia wymagające pełnej historii są wstrzymane. Oryginał pozostanie w archiwum.');
    const content = make('div'), status = make('p','Wczytywanie pomiarów…');
    status.setAttribute('role','status');
    const actions = make('div');
    actions.className = 'gb-growth-actions';
    const cancel = make('button','Rozstrzygnę później',actions);
    const commit = make('button','Zatwierdź pomiary',actions);
    commit.disabled = true;
    let writing = false;
    const inScreen = capturePatientScreen(id);
    const visible = () => dialog.open && inScreen() && owns(id) && !selecting && !historyView;
    const close = () => { if (dialog.open) dialog.close(); dialog.remove(); };
    const check = () => { if (!visible() || !access()) close(); };
    const events = ['vilda:session-changed','vilda:user-state-cleared','vildaProAccessChanged','vilda:auth-hidden'];
    cancel.onclick = close;
    dialog.oncancel = event => { if (writing) event.preventDefault(); };
    dialog.onclose = () => {
      events.forEach(name => d.removeEventListener(name,check));
      dialog.remove();
    };
    d.body.appendChild(dialog);
    dialog.showModal();
    events.forEach(name => d.addEventListener(name,check));
    try {
      const review = await encounter.prepareGrowthReview(id,visible);
      if (!visible()) return close();
      const choices = new Map();
      status.textContent = '';
      review.items.forEach((item,index) => {
        const group = make('fieldset','',content);
        make('legend','Pomiar ' + (index+1) + ' z ' + review.items.length,group);
        make('p','Dawny zapis podstawowy · ' + describe(item.source),group);
        const option = (text,action,targetIndex=null) => {
          const label = make('label','',group);
          const radio = make('input','',label);
          radio.type = 'radio';
          radio.name = 'gb-review-' + index;
          make('span',text,label);
          radio.onchange = () => {
            choices.set(index,{action,target:targetIndex});
            commit.disabled = choices.size !== review.items.length;
          };
        };
        for (const candidate of item.candidates) {
          make('p','PRO · ' + describe(candidate.point),group);
          if (item.protected) continue;
          // Only the older record has a bone age. The doctor decides whether it belongs to this row.
          const bone = item.source.boneAgeYears != null && item.source.boneAgeYears <= 20 && candidate.point.boneAgeYears == null;
          if (bone) option('To jeden pomiar. Dodaj wiek kostny do wersji PRO','one',candidate.index);
          option(candidate.same ? 'To jeden pomiar' : 'Zachowaj tę wersję PRO' + (bone ? ' bez wieku kostnego' : ''),
            candidate.same ? 'one' : 'keep',candidate.index);
        }
        if (item.protected) {
          make('p','Ten wpis wymaga sprawdzenia w danych źródłowych lub w leczeniu GH. Nie można go automatycznie przenieść.',group);
        } else if (item.candidates.length) {
          option(item.candidates.length === 1 ? 'To dwa pomiary' : 'Dodaj jako odrębny pomiar','both');
        } else option('Przenieś pomiar do PRO','import');
        if (item.protected || !item.candidates.length) option('Pozostaw tylko w archiwum','archive');
      });
      commit.onclick = async () => {
        if (writing || choices.size !== review.items.length) return;
        writing = true;
        commit.disabled = cancel.disabled = true;
        content.inert = true;
        status.textContent = review.items.length ? 'Zapisywanie decyzji…' : 'Wczytywanie wizyty…';
        try {
          const applied = await review.submit(review.items.map((_,k) => choices.get(k)));
          close();
          if (!owns(id)) return;
          if (!applied) {
            showMessage('Pomiary zapisano. Otwórz aktualną wersję w Historii wizyt, aby odświeżyć formularz.');
            return;
          }
          d.dispatchEvent(new w.CustomEvent('vilda:measurement-changed',{detail:{patientId:id,action:'review'}}));
          if (screen === 'overview') { detach(true); showOverview('timeline'); }
          w.VildaHomeWorkspace.refresh();
          schedule();
        } catch (error) {
          if (!visible()) return close();
          status.textContent = error?.message || 'Nie udało się potwierdzić wersji pomiarów. Wczytaj ponownie wizytę.';
          writing = false;
          content.inert = false;
          cancel.disabled = false;
          commit.disabled = !review.current();
        }
      };
      // Nothing to ask about any more: only the open form has to be read again from the saved visit.
      if (!review.items.length) await commit.onclick();
    } catch (error) {
      if (!visible()) return close();
      status.textContent = error?.message || 'Nie udało się wczytać pomiarów. Sprawdź aktualność zapisu wizyty.';
    }
  }
  // P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty” (EDM pkt 51). Reading a chart only finds the difference.
  // The clinician reads the source visit, selects the measurements and confirms them. An open visit is never changed.
  // The list belongs to one opening of the chart (`sequence`). The next opening reads it again: an earlier visit can
  // change without a new revision of the displayed one. It never outlives a lock or another account.
  let missingGrowth = {key: '', found: null};
  function forgetMissingGrowth() { missingGrowth = {key: '', found: null}; }
  function findMissingGrowth(key, id) {
    const reading = missingGrowth = {key, found: null};
    if (!key) return;
    const isCurrent = () => missingGrowth === reading && owns(id);
    // A failed reading changes nothing. The button stays hidden until the chart is opened again.
    reading.ready = Promise.resolve().then(() => w.VildaVault.getMissingGrowthHistory?.(id, {isCurrent})).catch(() => null).then(found => {
      if (!isCurrent()) return;
      reading.found = found || null;
      schedule();
    });
  }
  async function recoverGrowth(id) {
    const list = missingGrowth, {key} = list;
    // After a refused save the list is being read again. A click waits for it instead of doing nothing.
    if (!list.found) await list.ready;
    const {found} = list;
    if (!found || missingGrowth !== list || !owns(id) || !access() || d.getElementById('gbGrowthReview')) return;
    const dialog = d.createElement('dialog');
    dialog.id = 'gbGrowthReview';
    dialog.setAttribute('aria-labelledby', 'gbGrowthHeading');
    const make = (tag, text, parent = dialog) => {
      const el = d.createElement(tag);
      if (text) el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    const day = iso => iso ? iso.split('-').reverse().join('.') : 'bez daty';
    make('h2', 'Pomiary z wcześniejszej wizyty').id = 'gbGrowthHeading';
    const describe = row => describeMeasurement(row).replace(/ (cm|kg|mies\.)/g, '\u00a0$1');
    make('p', 'Tych pomiarów nie ma w najnowszej wizycie (' + day(found.visitDateISO) + '). Mógł je pominąć błąd programu przy zapisie wizyty osoby dorosłej. ' +
      'Mogły też zostać celowo usunięte albo poprawione. Program tego nie rozróżnia.');
    make('p', 'Zaznacz pomiary, które mają wrócić do historii pacjenta. Wcześniejsza wizyta się nie zmieni.');
    const content = make('div'), status = make('p');
    status.setAttribute('role', 'status');
    const actions = make('div');
    actions.className = 'gb-growth-actions';
    const cancel = make('button', 'Zdecyduję później', actions), commit = make('button', '', actions);
    const picked = new Set(), items = found.sources.flatMap(source => source.items), shown = items.length;
    const marked = items.some(item => item.confirmed);
    const total = () => {
      commit.textContent = picked.size ? 'Dodaj zaznaczone (' + picked.size + ')' : 'Nie dodawaj żadnego pomiaru';
      status.textContent = !picked.size ? 'Ta lista nie pojawi się ponownie. Pomiary zostaną we wcześniejszej wizycie.' :
        picked.size < shown ? 'Pozostałe pomiary z tej listy nie pojawią się ponownie. Zostaną we wcześniejszej wizycie.' : '';
    };
    found.sources.forEach((source, position) => {
      const group = make('fieldset', '', content);
      make('legend', 'Wizyta z ' + day(source.clinicalDateISO), group);
      source.items.forEach((item, index) => {
        if (!item.available) {
          const other = item.existing[0] || item.copies[0];
          make('p', describe(item.row), group);
          // A treatment point has no edit action in „Historia”.
          make('p', item.existing.length ? 'W najnowszej wizycie jest już pomiar z tego wieku: ' + describe(other) +
            '. Drugi nie zostanie dodany.' + (other.therapy ? '' : ' W razie potrzeby popraw go w zakładce „Historia”.') :
            'W „Szacowanym spożyciu energii” ten pomiar jest zapisany inaczej: ' + describe(other) +
            '. Mógł zostać celowo poprawiony, dlatego program go nie doda.', group);
          return;
        }
        const label = make('label', '', group), box = make('input', '', label), choice = {source: position, index};
        box.type = 'checkbox';
        box.checked = item.confirmed;
        if (box.checked) picked.add(choice);
        make('span', describe(item.row), label);
        if (item.copies.length) make('p', 'W „Szacowanym spożyciu energii” ten pomiar jest zapisany inaczej: ' + describe(item.copies[0]) + '. Mógł zostać celowo poprawiony.', group);
        else if (marked && !item.confirmed) make('p', 'Sprawdź przed dodaniem. Ten pomiar mógł zostać celowo usunięty albo poprawiony.', group);
        box.onchange = () => { if (box.checked) picked.add(choice); else picked.delete(choice); total(); };
      });
    });
    total();
    let writing = false, rejected = false;
    // P-WYLOGUJ-PYTANIE: „Wyloguj się” pyta o zmienione zaznaczenia i o zapis w toku, a nie o samo otwarte okno.
    const offered = [...picked];
    dialog.vildaUnsaved = () => writing || picked.size !== offered.length || offered.some(choice => !picked.has(choice));
    const inScreen = capturePatientScreen(id);
    const visible = () => dialog.open && missingGrowth.key === key && inScreen() && owns(id) && !selecting && !historyView &&
      w.VildaHomeEncounter.state(id).mode === 'browse' && !w.VildaHomeEncounter.state(id).busy;
    const close = () => { if (dialog.open) dialog.close(); dialog.remove(); };
    const check = () => { if (!visible() || !access()) close(); };
    const events = ['vilda:session-changed', 'vilda:user-state-cleared', 'vildaProAccessChanged', 'vilda:auth-hidden'];
    cancel.onclick = close;
    dialog.oncancel = event => { if (writing) event.preventDefault(); };
    dialog.onclose = () => {
      events.forEach(name => d.removeEventListener(name, check));
      dialog.remove();
      // After a refused save the button opens a list read again, not the same one.
      if (rejected && missingGrowth.key === key) findMissingGrowth(key, id);
    };
    d.body.appendChild(dialog);
    dialog.showModal();
    events.forEach(name => d.addEventListener(name, check));
    commit.onclick = async () => {
      if (writing) return;
      writing = true;
      commit.disabled = cancel.disabled = true;
      content.inert = true;
      status.textContent = 'Zapisywanie decyzji…';
      const count = picked.size;
      try {
        // The chart is read again after this save. That needs the form just opened to finish loading first.
        const loading = () => w.VildaSaveStatusIndicator?.getCurrentDecision?.()?.ready === false;
        for (let wait = 0; wait < 100 && visible() && loading(); wait += 1) await new Promise(done => { w.setTimeout(done, 100); });
        await w.VildaVault.recoverGrowthHistory(id, found.ref, [...picked], {isCurrent: visible});
        close();
        forgetMissingGrowth();
        if (!owns(id)) return;
        d.dispatchEvent(new w.CustomEvent('vilda:measurement-changed', {detail: {patientId: id, action: 'recover'}}));
        // The displayed visit has a new revision. Open the chart again, exactly like a pick from the directory.
        const opened = await openPatient(id, {intent: 'browse', section: 'timeline'});
        // The button that opened the window is gone. The keyboard goes on from the chart, as after a change of its tab.
        if (opened && d.activeElement === d.body) header.querySelector('[role="tab"][aria-selected="true"]')?.focus({preventScroll: true});
        if (owns(id)) w.VildaDymek?.pokaz(count ? 'Dodano pomiary: ' + count + '. Są w zakładce „Historia”.' :
          'Zapisano decyzję. Nie dodano żadnego pomiaru.', {ton: 'ok'});
        schedule();
      } catch (error) {
        if (!dialog.isConnected) return;
        status.textContent = error?.message || 'Nie dodano pomiarów. Otwórz kartę pacjenta ponownie.';
        rejected = true;
        writing = false;
        content.inert = false;
        cancel.disabled = false;
        commit.disabled = false;
      }
    };
  }
  async function editDisplayed(id, after) {
    const expected = displayedVisit;
    setVisitMenu(false, true);
    if (!expected || expected.patientId !== id) return false;
    // A form blocked after a plan change no longer shows that visit. Its exact saved row is read again.
    if (planBlocked()) return await openPatient(id, {intent: 'edit',
      savedRow: {visitId: expected.visitId, snapshotId: expected.snapshotId, rev: expected.revision}}) && (!after || showOverview(after));
    historyView?.back();
    const inPatientScreen = capturePatientScreen(id);
    const current = () => inPatientScreen() && !historyView && !selecting;
    let cancelled = false;
    const opened = await w.VildaHomeEncounter.editDisplayedVisit(id, expected, current, () => { cancelled = true; });
    if (!current() || !owns(id)) return false;
    if (opened && after) return showOverview(after);
    if (opened && showAnalysis()) header.querySelector('#vhomeGabinetAnalysisTab').focus({preventScroll: true});
    else if (!opened && !cancelled) showMessage('Nie otwarto wizyty do edycji. Sprawdź aktualny zapis w Historii wizyt.');
    return !!opened;
  }
  async function runEncounter(id, action) {
    const button = header.querySelector('[data-home-encounter]');
    historyView?.back();
    button.disabled = true;
    try { return await w.VildaHomeEncounter[action](id) === true; }
    catch (_) { if (owns(id)) showMessage('Nie udało się zatwierdzić operacji wizyty.'); return false; }
    finally { schedule(); }
  }
  function visitActions(patientId) {
    const none = Object.freeze({start: Object.freeze({enabled: false}), edit: Object.freeze({enabled: false, label: '', snapshotId: null})});
    if (!header || screen === 'start' || target !== patientId || !owns(patientId)) return none;
    const button = header.querySelector('[data-home-encounter]'), edit = header.querySelector('[data-edit-visit]');
    const status = w.VildaHomeEncounter.state(patientId), idle = !status.busy && !selecting && !!button && !button.disabled;
    const editable = idle && !!displayedVisit && displayedVisit.patientId === patientId && !!edit && !edit.hidden;
    return Object.freeze({
      start: Object.freeze({enabled: idle && button.dataset.homeEncounter === 'start'}),
      edit: Object.freeze({enabled: editable, label: editable ? edit.querySelector('span')?.textContent || '' : '',
        snapshotId: editable ? displayedVisit.snapshotId : null})
    });
  }
  async function runVisitAction(patientId, kind, options = {}) {
    if (target !== patientId || !owns(patientId)) return false;
    const after = options.screen === 'treatment' ? 'treatment' : null;
    if (kind === 'edit') {
      if (!visitActions(patientId).edit.enabled) return false;
      return editDisplayed(patientId, after);
    }
    if (kind !== 'start' || !visitActions(patientId).start.enabled) return false;
    const started = await runEncounter(patientId, 'start');
    if (!started || target !== patientId || !owns(patientId)) return false;
    return after ? showOverview(after) : true;
  }
  function showOverview(key, focusNoteId) {
    const id = selected();
    if (!owns(id) || !leaveRapidIntake()) return false;
    dismissHistory();
    if (key && target === id && screen === 'overview' && w.VildaHomePatient.isInlineOpen()) {
      if (!w.VildaHomePatient.selectInline(key)) return false;
      section = key; pendingNote = focusNoteId ? {patientId: id, id: focusNoteId} : null; render();
      return true;
    }
    if (key || target !== id) section = key || 'antro';
    pendingNote = focusNoteId ? {patientId: id, id: focusNoteId} : null;
    target = id; screen = 'overview'; showMessage(''); render();
    return true;
  }
  // P-KARTA-PO-ODSWIEZENIU (decyzja właściciela 2026-12-08): after a reload or a
  // relaunch of the iPhone app Start keeps the selected patient, but not the
  // read-only visit it displayed. Opening the card from the menu, the header
  // pill or Start's open card then reads the latest saved visit, as a directory
  // pick does, so the header names that visit and offers „Edytuj wizytę z …”.
  // A form with unsaved or failed data keeps the earlier path: the card is only
  // shown (P-WYCZYSC-START asks its close question there).
  function visitUnknown(id) {
    const encounter = w.VildaHomeEncounter, status = encounter.state(id);
    if (status.busy || status.visitId || encounter.isIdentityOnly(id)) return false;
    try {
      const decision = w.VildaSaveStatusIndicator?.getCurrentDecision?.();
      return decision?.ready === true && decision.state === 'saved';
    } catch (_) { return false; }
  }
  // P-PRO-HISTORY: the form still holds data of another plan. The card is then
  // opened by reading the saved visit again, so the guard asks about them first.
  function planBlocked() {
    return !!account && account === access() && w.VildaPersistence?.isGrowthSessionBlocked?.() === true;
  }
  function openCard(key) {
    const id = selected();
    if (id && !selecting && (planBlocked() || owns(id) && visitUnknown(id))) {
      void openPatient(id, {intent: 'browse', section: key});
      return true;
    }
    return showOverview(key);
  }
  function openPatientAction(key) {
    const id = target;
    setVisitMenu(false, true);
    historyView?.back();
    pendingPatientAction = null;
    if (!owns(id) || (screen !== 'overview' && !showOverview())) return;
    if (w.VildaHomePatientNative?.runInlineAction?.(key) === null) {
      const current = capturePatientScreen(id), visitId = w.VildaHomeEncounter.state(id).visitId;
      const isCurrent = () => current() && w.VildaHomeEncounter.state(id).visitId === visitId;
      pendingPatientAction = {key, isCurrent};
    }
  }
  async function selectPatient(id, mode, context) {
    const section = context?.section;
    const opened = await openPatient(id, {intent: mode === 'start' ? 'new' : 'browse', section});
    const recordId = section === 'care' ? context.planId : section === 'reminders' ? context.noteId : null;
    if (opened && recordId && target === id && owns(id)) {
      pendingOfficeRecord = {patientId:id, section, id:recordId};
      render();
    }
    return opened;
  }
  function openOfficeList(section, context = {}) {
    if (!account || account !== access() || main.dataset.vhomeScreen !== 'office') return false;
    const embedded = w.frameElement?.classList.contains('app-pane');
    const shell = embedded && w.parent.VildaShell;
    if (embedded && shell?.getCurrentRoute() !== 'start') return false;
    if (section === 'patients') {
      return shell ? shell.openPatientsInStart(null, {sourceWindow:w}) : w.VildaAuthUI.showPatientsList();
    }
    if (section === 'schedule') {
      const href = 'terminarz.html#vilda-day=today';
      if (shell) shell.navigate('terminarz', true, href, null, {focusPane:true});
      else w.location.assign(href);
      return true;
    }
    // The header bell and account-wide plans share one native dialog in the shell.
    const owner = embedded ? w.parent : w;
    const ui = owner.VildaAuthUI;
    if (embedded && (!ui?.isBootReady() || !owner.VildaVault?.isUnlocked() || owner.VildaVault.getCurrentUser()?.userId !== account)) return false;
    if (section === 'reminders') return ui.maybeShowReminders({force:true, noteId:context.noteId});
    if (section === 'care') return ui.showCarePlans({planId:context.planId});
    return false;
  }
  async function openPatient(id, options = {}) {
    const intent = options.intent || 'browse', key = options.section || 'antro';
    const isCurrent = options.isCurrent || (() => true);
    // Editing opens one exact saved row, never whichever visit is latest.
    if (!id || selecting || !account || !['browse','new','edit'].includes(intent) ||
        intent === 'edit' && !options.savedRow || !isCurrent()) return false;
    if (!leaveRapidIntake()) return false;
    pendingOfficeRecord = null;
    clearRegistration();
    const same = owns(id);
    const encounter = w.VildaHomeEncounter.state(id);
    // A restored tab has no authority to present a historical form as the
    // latest visit. A normal directory pick reads the latest record again.
    // Following a document in the open chart keeps the visit the doctor is
    // reading. Picking a patient from the directory still reloads the latest.
    const inChartDocument = !!options.focusNoteId && same && target === id && screen === 'overview'
      && w.VildaHomePatient.isInlineOpen();
    // The shell's "open the card" request (menu button, lab card links) may
    // return to the chart Start already shows. Start re-applied its session on
    // arrival, so a second browse read would only remount the same chart.
    const keepOpenChart = options.keepOpenChart === true && intent === 'browse' && same && target === id &&
      screen !== 'start' && !!encounter.visitId && !encounter.busy;
    const load = planBlocked() || !same || !!options.savedRow || options.restoreLatest === true ||
      encounter.mode === 'browse' && !inChartDocument && !keepOpenChart;
    if (load && !detach(false)) return false;
    const generation = ++sequence, vault = w.VildaVault, session = vault.captureSyncOperationSession();
    const current = () => generation === sequence && isCurrent() && account === access();
    selecting = true; showMessage('');
    try {
      if (load) {
        const loaded = await w.VildaHomeEncounter.load(id, intent === 'browse' ? 'restore' : intent, options.savedRow || null, current, options.onApply,
          {visitEnd: options.visitEnd || null, onVisitReturn: options.onVisitReturn});
        if (!loaded) return false;
      }
      vault.assertSyncOperationSession(session);
      if (!current() || !owns(id)) return false;
      if (!showOverview(key === 'visits' ? 'antro' : key, options.focusNoteId)) return false;
      if (key === 'visits' && !w.VildaHomeEncounter.history(id, patientName())) return false;
      if (intent === 'edit' && !showAnalysis()) return false;
      // The new chart supersedes the previous directory return. Traversing
      // here can consume the shell's newer directory entry instead.
      clearDirectoryReturn(true);
      return true;
    } catch (_) {
      if (current()) showMessage('Nie udało się otworzyć wizyty. Spróbuj ponownie.');
      return false;
    } finally {
      if (generation === sequence) { selecting = false; schedule(); }
    }
  }
  function isRapidIntake() { return screen === 'rapid' && !!rapid; }
  function hasRapidDraft() {
    return isRapidIntake() && !rapid.receipt && (rapid.dirty || w.VildaDataImportExport?.isCurrentAnonymousFile?.() === true);
  }
  function currentRapid(item) {
    if (!item || rapid !== item || screen !== 'rapid' || selected() || account !== access() ||
        w.VildaPanelPacjent?.nieaktualny() || w.frameElement?.classList.contains('app-pane') && w.parent.VildaShell?.getCurrentRoute() !== 'start') return false;
    try { w.VildaVault.assertSyncOperationSession(item.session); return true; } catch (_) { return false; }
  }
  function captureRapidClear() {
    const item = rapid;
    if (!currentRapid(item) || item.busy || item.receipt || item.diagnosisPending) return null;
    return {
      current: () => currentRapid(item),
      hasDraft: () => currentRapid(item) && hasRapidDraft(),
      async save() {
        if (!currentRapid(item) || !await saveRapid(true)) return null;
        return currentRapid(item) ? item.receipt : null;
      },
      clear(receipt) {
        if (!currentRapid(item) || item.busy || item.diagnosisPending ||
            (receipt ? item.receipt !== receipt || !receipt.patientId || !receipt.snapshotId : !!item.receipt)) return false;
        return resetRapidForm(item.session);
      }
    };
  }
  function rapidDiagnosis() {
    if (!currentRapid(rapid)) return null;
    return rapid.receipt?.referenceCode ?? w.VildaDsSource?.canonicalDiagnosisCode(rapid.diagnosis?.code) ?? null;
  }
  function renderRapidDiagnosis() {
    const pending = !!rapid?.diagnosisPending;
    if (rapidDiagnosisField) {
      rapidDiagnosisField.element.hidden = !rapid || !!rapid.receipt;
      rapidDiagnosisField.setDisabled(!!rapid?.busy || pending);
    }
    const fields = analysis.querySelector('#vhomeVisitFields');
    if (fields) fields.inert = pending;
    const save = analysis.querySelector('[data-rapid-save]');
    if (save) save.textContent = pending ? 'Ponów zapis rozpoznania' : 'Zapisz pacjenta';
  }
  async function rememberRapidDraft(item) {
    if (!currentRapid(item) || !item.dirty || item.receipt || item.diagnosisPending) return;
    try {
      const receipt = await w.VildaUiIntents?.prepare(rapidDraftKind, {visitId:item.visit.visitId, diagnosis:item.diagnosis},
        () => currentRapid(item) && !item.busy && !item.receipt && !item.diagnosisPending);
      if (receipt?.current()) item.hasResumeIntent = true;
    } catch (error) {
      if (currentRapid(item) && error.code !== 'UI_INTENT_SESSION_CHANGED') {
        showMessage('Nie udało się zabezpieczyć szkicu po odświeżeniu. Zapisz pacjenta przed zamknięciem strony.');
      }
    }
  }
  function openRapidForm(visit, session, dirty, diagnosis) {
    rapid = {visit, session, busy:false, dirty, hasResumeIntent:dirty, receipt:null, choice:null, diagnosis, diagnosisPending:false};
    screen = 'rapid'; target = null; pendingNote = null; dismissHistory();
    for (const id of ['firstName','lastName']) d.getElementById(id).setAttribute('aria-required', 'true');
  }
  async function resumeRapidDraft() {
    const intents = w.VildaUiIntents, raw = intents?.peek(rapidDraftKind);
    if (!raw || restoringRapid || selected() || w.__vildaPersistRestoring ||
        w.VildaDataImportExport?.isMainSessionRestorePending()) return;
    const liveVisit = () => w.VildaVisitContext?.capture(null, {patientId:null, readOnly:true});
    const visit = liveVisit(), generation = sequence;
    if (!visit || visit.patientId || visit.origin !== 'explicit') return;
    const current = () => sequence === generation && account && account === access() && !target && !selected() &&
      !rapid && !selecting && !registration && screen === 'start' && entryView === 'launch' &&
      !w.VildaPanelPacjent?.nieaktualny() && liveVisit()?.visitId === visit.visitId &&
      (!w.frameElement?.classList.contains('app-pane') || w.parent.VildaShell?.getCurrentRoute() === 'start');
    restoringRapid = true;
    try {
      const ticket = await intents.open(rapidDraftKind, raw, current);
      if (!ticket?.current()) return;
      if (ticket.value.visitId !== visit.visitId) { ticket.discardExact(); return; }
      if (!w.VildaICD10Picker) await w.VildaAuthUI.loadICD10Picker?.();
      if (!ticket.current()) return;
      openRapidForm(visit, w.VildaVault.captureSyncOperationSession(), true, ticket.value.diagnosis);
      render();
      rapidDiagnosisField?.restoreSelection(ticket.value.diagnosis);
      if (ticket.value.diagnosis) w.VildaDsSource?.draftChanged();
      w.VildaHomeWorkspace.refresh();
      d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed'));
    } catch (_) { /* The original form stays parked when its owner cannot be verified. */ }
    finally { restoringRapid = false; }
  }
  function clearRapidUI() {
    const hadDiagnosis = !!(rapid?.diagnosis || rapid?.receipt?.referenceCode);
    if (rapid) w.VildaUiIntents?.clear(rapidDraftKind);
    if (rapid) for (const id of ['firstName','lastName','dobInput','age','ageMonths','height','weight']) d.getElementById(id)?.setCustomValidity('');
    for (const id of ['firstName','lastName']) d.getElementById(id)?.removeAttribute('aria-required');
    rapid = null;
    rapidDiagnosisField?.reset();
    renderRapidDiagnosis();
    if (hadDiagnosis) w.VildaDsSource?.draftChanged();
    const dialog = d.getElementById('gbRapidMatches');
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    main.removeAttribute('data-rapid-saved');
    main.removeAttribute('data-rapid-sex-pending');
    analysis.inert = false;
    rapidHeader.hidden = true;
    const receipt = analysis.querySelector('[data-rapid-receipt]');
    if (receipt) {
      receipt.hidden = true;
      for (const node of receipt.querySelectorAll('h3,p,dd')) node.textContent = '';
    }
  }
  function clearRapidForm() {
    if (!w.VildaDataImportExport.clearAllData() || selected() || w.VildaPanelPacjent?.nieaktualny()) return false;
    if (w.frameElement?.classList.contains('app-pane')) w.parent.VildaShell?.afterRapidClear?.(w);
    return true;
  }
  function leaveRapidIntake() {
    if (!isRapidIntake()) return true;
    if (rapid.busy) return false;
    if (hasRapidDraft()) {
      const message = rapid.diagnosisPending ? 'Pomiary zapisano. Opuścić Szybką ścieżkę bez potwierdzenia zapisu rozpoznania?' :
        'Opuścić Szybką ścieżkę i odrzucić niezapisane dane pacjenta?';
      if (!w.confirm(message)) return false;
    }
    // An external patient selection already owns the form; never clear that record.
    if (currentRapid(rapid) && !clearRapidForm()) return false;
    clearRapidUI(); screen = 'start';
    schedule();
    return true;
  }
  function setValue(id, value) {
    const input = d.getElementById(id);
    input.value = String(value);
    input.dispatchEvent(new w.Event('input', {bubbles:true}));
    input.dispatchEvent(new w.Event('change', {bubbles:true}));
  }
  function resetRapidForm(session) {
    if (!clearRapidForm()) return false;
    clearRapidUI(); w.VildaVault.assertSyncOperationSession(session);
    const visit = w.VildaVisitContext.beginNew({});
    openRapidForm(visit, session, false, null);
    setValue('sex', '');
    w.VildaPolaTozsamosci?.odswiez?.();
    render();
    w.VildaHomeWorkspace.refresh();
    d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed'));
    w.scrollTo(0, 0); d.getElementById('firstName').focus({preventScroll:true});
    return true;
  }
  async function enterRapid() {
    if (!account || selecting || w.parent?.VildaShell?.canReplaceLabOwner?.() === false || !detach(false)) return false;
    const session = w.VildaVault.captureSyncOperationSession(), generation = ++sequence;
    const allowed = () => generation === sequence && account === access() && screen === 'start' &&
      (!w.frameElement?.classList.contains('app-pane') || w.parent.VildaShell?.getCurrentRoute() === 'start');
    // Switching from a chart or a parked draft follows the usual unsaved-work decision.
    // An open visit is ended first (P-WIZYTA-ZMIANA-PACJENTA, decyzja właściciela 2026-12-07).
    // After a reload the draft of another plan stays in the session above empty fields.
    // While that is still being read the guard asks to wait; nothing is cleared.
    if (selected() || w.VildaDataImportExport.anyDataEntered() ||
        planBlocked() && w.VildaSaveStatusIndicator?.getCurrentDecision?.()?.planConflict !== 'empty') {
      const openVisit = await w.VildaHomeEncounter.describeVisitSwitch?.(null,
        {target: {name: 'Szybka ścieżka', meta: 'Nowe obliczenie bez karty pacjenta'}});
      if (!allowed()) return false;
      const proceed = await new Promise(resolve => {
        w.VildaUnsavedGuard.run({reason:'load', openVisit, onProceed:() => resolve(true), onCancel:() => resolve(false)});
      });
      if (!proceed || !allowed()) return false;
    }
    if (!w.VildaICD10Picker) await w.VildaAuthUI.loadICD10Picker?.();
    if (!allowed()) return false;
    w.VildaVault.assertSyncOperationSession(session);
    return allowed() && w.parent?.VildaShell?.canReplaceLabOwner?.() !== false && resetRapidForm(session);
  }
  // An unreadable birth date is never dropped silently: the age beside it
  // would otherwise be saved as if the clinician had typed it.
  function rapidBirthDateError() {
    const dob = w.VildaDobAge, status = dob?.parseDobInput(field('dobInput')).status;
    return status && status !== 'empty' && status !== 'ok' ? dob.messages[status] || dob.messages.format : '';
  }
  function validateRapid() {
    const required = {firstName:'Wpisz imię pacjenta.', lastName:'Wpisz nazwisko pacjenta.',
      dobInput:rapidBirthDateError(), age:'Wpisz datę urodzenia albo wiek pacjenta.',
      weight:'Wpisz masę ciała pacjenta.', height:'Wpisz wzrost pacjenta.'};
    for (const id of ['firstName','lastName','dobInput','age','ageMonths','weight','height']) {
      const input = d.getElementById(id);
      if (!input) continue;
      input.setCustomValidity(id === 'dobInput' ? required.dobInput : required[id] && !field(id) ? required[id] : '');
      if (!input.reportValidity()) { input.focus(); return false; }
    }
    return true;
  }
  // Decyzja właściciela z 2026-12-01: wyniki przyniesione na wizytę Szybkiej
  // ścieżki dodaje się z pokwitowania (przycisk albo „Jednostki lab.” w menu).
  // Zapisana wizyta otwiera się do uzupełnienia, jak po „Edytuj wizytę”, więc
  // Jednostki lab. dopinają wyniki właśnie do niej; pakiet badań otwiera się
  // z ostatnio używanym pakietem. Zwraca true, gdy przejęło przejście. Tylko
  // w powłoce: na samodzielnej stronie otwarta wizyta nie przechodzi do
  // przelicznika, więc wynik nie byłby dopięty do wizyty.
  const RAPID_LAB_HREF = 'przelicznik-jednostek.html?tryb=pakiet';
  let openingRapidLab = false;
  function rapidLabShell() {
    return w.frameElement?.classList.contains('app-pane') ? w.parent.VildaShell || null : null;
  }
  function addRapidLabResults() {
    if (openingRapidLab) return true;
    const item = rapid, receipt = item?.receipt;
    if (!rapidLabShell() || !currentRapid(item) || !receipt || item.busy) return false;
    openingRapidLab = true;
    const failed = 'Wizyta została zapisana. Aby dodać wyniki, wybierz pacjenta w Gabinecie, w „Opcjach” wybierz „Edytuj wizytę”, a potem Jednostki lab.';
    void (async () => {
      let opened = false;
      try {
        const id = receipt.patientId, rows = await w.VildaVault.getPatientVisits(id);
        if (!currentRapid(item) || item.receipt !== receipt) return;
        const row = rows.find(entry => entry.patientId === id && entry.snapshotId === receipt.snapshotId);
        opened = !!row && await openPatient(id, {intent:'edit', savedRow:{visitId:row.visitId, snapshotId:row.snapshotId, rev:row.rev}});
        if (!opened) return;
        rapidLabShell()?.navigate('lab', true, RAPID_LAB_HREF);
      } catch (_) { opened = false; }
      finally {
        openingRapidLab = false;
        // A clinician who moved on keeps the screen they chose.
        if (!opened && (currentRapid(item) || !rapid && screen === 'start')) showMessage(failed);
      }
    })();
    return true;
  }
  function rapidAction(text, action, primary = false) {
    const button = d.createElement('button');
    button.type = 'button'; button.textContent = text; button.className = primary ? 'gb-rapid-button gb-rapid-primary' : 'gb-rapid-button';
    button.onclick = action;
    return button;
  }
  // Decyzja właściciela z 2026-12-02: po zapisie formularz z „Podsumowaniem
  // wyników” znika, więc pokwitowanie ma własny przycisk kopiowania. Naciska on
  // ten sam przycisk formularza: tekst w schowku, komunikat i warunki (płeć,
  // tryb wyników, ustawienie widoczności) są takie same jak przed zapisem.
  // Wygląda jak „Skopiuj podsumowanie wyników” na karcie pacjenta (Status):
  // przyciski kopiujące podsumowania mają w aplikacji jeden styl.
  function rapidSummaryButton() {
    const button = d.getElementById('metabolicSummaryBtn');
    return button && !button.hidden && !button.disabled ? button : null;
  }
  function syncRapidCopy() {
    const copy = analysis.querySelector('[data-rapid-copy]');
    if (copy) copy.hidden = !rapidSummaryButton();
  }
  function copyRapidResults() {
    if (!currentRapid(rapid) || !rapid.receipt || rapid.busy) return;
    rapidSummaryButton()?.click();
  }
  function chooseRapid(item, candidates, waitForChoice) {
    const dialog = d.getElementById('gbRapidMatches');
    dialog.innerHTML = '<h2 id="gbRapidMatchTitle">Pacjent o tym samym imieniu i nazwisku</h2><p>Wybierz kartotekę, do której chcesz dodać wizytę, lub utwórz osobną.</p><div class="gb-match-list"></div><div class="gb-match-actions"></div>';
    let selected = false, complete;
    const outcome = waitForChoice ? new Promise(resolve => { complete = resolve; }) : false;
    if (waitForChoice) dialog.addEventListener('close', () => { if (!selected) complete(false); }, {once:true});
    const choose = choice => {
      selected = true; dialog.close();
      if (!currentRapid(item)) { if (complete) complete(false); return; }
      item.choice = choice;
      const saved = saveRapid(waitForChoice);
      if (complete) complete(saved);
    };
    const conflict = candidates.find(row => row.conflict && !row.enteredDobISO);
    const differentBirth = candidates.find(row => row.enteredDobISO);
    if (conflict || differentBirth) {
      const problem = conflict && (conflict.conflict === 'wiek' ? 'Wiek nie zgadza się z historią pomiarów.' : 'Płeć nie zgadza się z kartoteką.');
      const birth = differentBirth && 'Wpisana data urodzenia ' + differentBirth.enteredDobISO.split('-').reverse().join('.') +
        ' wyklucza wybór kartoteki z inną datą urodzenia.';
      const instruction = candidates.some(row => !row.conflict)
        ? 'Wybierz zgodną kartotekę, utwórz osobną lub anuluj, aby sprawdzić dane.'
        : 'Anuluj, aby sprawdzić dane, lub utwórz osobną kartotekę.';
      dialog.querySelector('p').textContent = [birth, problem, instruction].filter(Boolean).join(' ');
    }
    for (const candidate of candidates) {
      const option = rapidAction(candidate.name, () => choose({patientId:candidate.patientId, shown:candidate}));
      option.disabled = !!candidate.conflict;
      const detail = d.createElement('small');
      detail.textContent = [candidate.dobISO && 'ur. ' + candidate.dobISO.split('-').reverse().join('.'),
        Number.isFinite(candidate.age) && w.VildaDobAge.describeAge({years:candidate.age, ageMonths:candidate.ageMonths || 0}),
        {F:'płeć żeńska',M:'płeć męska'}[candidate.sex], candidate.shortId && 'ID ' + candidate.shortId,
        candidate.enteredDobISO ? 'Inna data urodzenia' : candidate.conflict && 'Niezgodność danych'].filter(Boolean).join(' · ');
      option.append(detail); dialog.querySelector('.gb-match-list').append(option);
    }
    const cancel = rapidAction('Anuluj', () => dialog.close());
    dialog.querySelector('.gb-match-actions').append(cancel, rapidAction('Utwórz osobną kartotekę', () => choose({newPatient:true})));
    dialog.showModal(); cancel.focus();
    return outcome;
  }
  async function saveRapid(waitForChoice = false) {
    const item = rapid;
    if (!currentRapid(item) || item.busy || item.receipt ||
        Array.from(d.querySelectorAll('dialog[open], .vug-backdrop, .vilda-auth-patients, .vilda-auth-screen'))
          .some(element => element.getClientRects().length) ||
        !item.diagnosisPending && !validateRapid()) return false;
    if (analysis.contains(d.activeElement)) d.activeElement.blur();
    // The status comparison uses the form exactly as it was before this write.
    const status = w.VildaSaveStatusIndicator, submitted = status?.getCurrentDecision?.();
    const choice = item.choice;
    // A reload during an unacknowledged write must not repeat a first save.
    const intents = w.VildaUiIntents, hasResumeIntent = item.hasResumeIntent || intents?.peek(rapidDraftKind);
    if (intents && !intents.clear(rapidDraftKind) && hasResumeIntent) {
      showMessage('Nie udało się zamknąć szkicu w tej karcie. Zapis nie rozpoczął się. Spróbuj ponownie.');
      return false;
    }
    item.hasResumeIntent = false;
    item.busy = true; analysis.inert = true; renderRapidDiagnosis(); showMessage('');
    let result;
    try {
      result = await w.VildaRapidPatientSave.save({session:item.session, visit:item.visit, choice,
        diagnosis:item.diagnosis, isCurrent:() => currentRapid(item)});
      if (!currentRapid(item)) return false;
    } catch (error) {
      if (currentRapid(item)) showMessage(error?.message || 'Nie udało się zapisać pacjenta. Spróbuj ponownie.');
      return false;
    } finally {
      item.busy = false;
      if (rapid === item) { analysis.inert = false; renderRapidDiagnosis(); }
    }
    if (result.status === 'choose') {
      item.choice = null;
      rememberRapidDraft(item);
      return chooseRapid(item, result.candidates, waitForChoice === true);
    }
    if (result.status === 'mismatch') {
      const candidate = result.candidate;
      // The chart's birth date fills the visible field, which then derives the age.
      if (candidate.dobISO && !field('dobInput')) setValue('dobInput', w.VildaDobAge.formatDobDisplay(candidate.dobISO));
      if (candidate.sex) setValue('sex', candidate.sex);
      item.choice = {patientId:candidate.patientId,shown:candidate};
      rememberRapidDraft(item);
      showMessage('Wczytano dane dostępne w kartotece. Sprawdź wyniki i ponownie wybierz „Zapisz pacjenta”.');
      analysis.querySelector('[data-rapid-save]').focus();
      return false;
    }
    if (result.status === 'diagnosisPending') {
      item.diagnosisPending = true;
      renderRapidDiagnosis();
      showMessage('Zapisano pomiary. Ponów zapis rozpoznania, aby dokończyć wizytę.');
      analysis.querySelector('[data-rapid-save]').focus();
      return false;
    }
    if (result.status !== 'saved' || !result.patientId || !result.snapshotId) {
      showMessage('Nie udało się potwierdzić zapisu wizyty. Spróbuj ponownie.');
      return false;
    }
    item.diagnosisPending = false; item.receipt = result;
    const receipt = analysis.querySelector('[data-rapid-receipt]');
    receipt.querySelector('h3').textContent = patientName();
    receipt.querySelector('p').textContent = choice?.patientId ? 'Dodano wizytę do wybranej kartoteki.' : 'Utworzono kartotekę i zapisano pierwszą wizytę.';
    receipt.querySelector('[data-rapid-weight]').textContent = field('weight').replace('.', ',') + ' kg';
    receipt.querySelector('[data-rapid-height]').textContent = field('height').replace('.', ',') + ' cm';
    const diagnosis = receipt.querySelector('[data-rapid-diagnosis]');
    diagnosis.parentElement.hidden = !result.diagnosis;
    diagnosis.textContent = result.diagnosis ? [result.diagnosis.code, result.diagnosis.name].join(' · ') : '';
    receipt.hidden = false; syncRapidCopy();
    render(); d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed'));
    w.VildaDsSource?.draftChanged();
    status?.notifyRapidVisitSaved?.({scope:submitted?.scope, patientId:result.patientId, name:patientName(),
      isCurrent:() => currentRapid(item) && item.receipt === result});
    w.scrollTo(0,0); receipt.querySelector('[data-rapid-next]').focus({preventScroll:true});
    return true;
  }
  function installRapid() {
    const content = analysis.querySelector('.vhome-form-content');
    if (!content) return;
    const measurements = content.querySelector('#weight')?.closest('.vhome-field-section');
    if (!rapidDiagnosisField && measurements && w.VildaICD10Picker?.mountDiagnosisField) {
      rapidDiagnosisField = w.VildaICD10Picker.mountDiagnosisField({host:measurements,
        context:'Rozpoznanie zostanie zapisane razem z wizytą.',
        notice:'Źródło dla pomiarów z tej wizyty: Zemel 2015.',
        isCurrent:() => currentRapid(rapid) && !rapid.busy && !rapid.receipt && !rapid.diagnosisPending,
        onChange(selection) {
          if (!currentRapid(rapid) || rapid.busy || rapid.receipt || rapid.diagnosisPending) return;
          rapid.diagnosis = selection;
          if (!rapid.dirty) {
            rapid.dirty = true; d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed'));
          }
          rememberRapidDraft(rapid);
          w.VildaDsSource?.draftChanged();
        }
      });
      renderRapidDiagnosis();
    }
    if (content.querySelector('[data-rapid-save]')) return;
    const save = rapidAction('Zapisz pacjenta', saveRapid, true);
    save.dataset.rapidSave = ''; content.append(save);
    const receipt = d.createElement('section');
    receipt.dataset.rapidReceipt = ''; receipt.hidden = true;
    receipt.innerHTML = '<h2>Zapisano wizytę</h2><h3></h3><p></p><dl><div><dt>Masa ciała</dt><dd data-rapid-weight></dd></div><div><dt>Wzrost</dt><dd data-rapid-height></dd></div><div hidden><dt>Rozpoznanie</dt><dd data-rapid-diagnosis></dd></div></dl><div class="gb-receipt-actions"></div>';
    const next = rapidAction('Następny pacjent', () => {
      if (!currentRapid(rapid) || !rapid.receipt) return;
      showMessage(''); resetRapidForm(rapid.session);
    }, true);
    next.dataset.rapidNext = '';
    const copy = d.createElement('button');
    copy.type = 'button'; copy.className = 'vilda-auth-btn vilda-copy-summary-btn'; copy.dataset.rapidCopy = '';
    copy.textContent = 'Skopiuj podsumowanie wyników'; copy.onclick = copyRapidResults;
    const summary = d.getElementById('metabolicSummaryBtn');
    if (summary) new w.MutationObserver(syncRapidCopy).observe(summary, {attributes:true, attributeFilter:['hidden','disabled']});
    const lab = rapidAction('Dodaj wyniki badań', addRapidLabResults);
    lab.dataset.rapidLab = ''; lab.innerHTML = icon('lab') + '<span>Dodaj wyniki badań</span>';
    lab.hidden = !rapidLabShell();
    const open = rapidAction('Otwórz kartę pacjenta', async () => {
      if (!currentRapid(rapid) || !rapid.receipt) return;
      const id = rapid.receipt.patientId;
      if (!leaveRapidIntake()) return;
      if (!await openPatient(id)) { showMessage('Wizyta została zapisana. Otwórz kartotekę, wybierając pacjenta w Gabinecie.'); }
    });
    receipt.querySelector('.gb-receipt-actions').append(next,copy,lab,open);
    content.after(receipt); syncRapidCopy();
  }
  function install() {
    analysis = d.getElementById('calcForm')?.closest('.container');
    if (root || !analysis || !w.VildaHomeGabinetStart || !w.VildaHomeEncounter) return;
    main = analysis.parentElement;
    analysis.id ||= 'vhomeGabinetAnalysis';
    root = d.createElement('div'); root.id = 'vhomeGabinet'; root.hidden = true;
    const workspaceHeader = d.createElement('div'); workspaceHeader.id = 'gbWorkspaceHeader';
    entryHeader = d.createElement('div');
    entryHeader.id = 'gbEntryHeader'; entryHeader.className = 'gb-header-top'; entryHeader.hidden = true;
    entryHeader.innerHTML = '<nav class="gb-breadcrumb" aria-label="Ścieżka nawigacji">' +
      '<button type="button">' + icon('home') + '<span></span></button>' +
      '<span data-entry-separator>' + icon('chevron') + '</span><span aria-current="page"></span></nav>';
    entryHeader.querySelector('button').onclick = () => {
      if (registration) return closeRegistration(true);
      return showStart();
    };
    root.innerHTML = '<div id="vhomeGabinetStart"></div><div id="vhomeGabinetHeader" hidden>' +
      '<div class="gb-header-top"><nav class="gb-breadcrumb" aria-label="Ścieżka nawigacji"><button type="button" data-start>' + icon('home') +
      // A phone shows „Gabinet” as a back arrow beside the name; the label stays its accessible name.
      '<span class="gb-back-icon" aria-hidden="true">' + icon('back') + '</span><span class="gb-back-label">Gabinet</span></button>' + icon('chevron') + '<span aria-current="page">Karta pacjenta</span></nav>' +
      // Closing the card is a quiet card action beside Options; on a phone it is
      // the last Options item, so the patient's name leads the identity line.
      '<div class="gb-card-actions" role="group" aria-label="Działania karty pacjenta">' +
      '<button type="button" data-close-patient aria-label="Zamknij kartę pacjenta" title="Zamknij kartę pacjenta">' +
      icon('close') + '<span>Zamknij kartę</span></button><div class="gb-visit-actions">' +
      // A phone shows Options as „⋯”; the label stays its accessible name.
      '<button type="button" data-visit-actions aria-expanded="false" aria-controls="gbVisitActions"><span class="gb-options-label">Opcje</span>' +
      icon('down') + '<span class="gb-options-more" aria-hidden="true">' + icon('more') + '</span></button>' +
      '<div id="gbVisitActions" role="group" aria-label="Opcje karty pacjenta" hidden>' +
      '<button type="button" data-edit-visit hidden>' + icon('edit') + '<span>Edytuj wizytę</span></button>' +
      '<button type="button" data-trash-visit hidden>' + icon('trash') + '<span>Przenieś wizytę do kosza</span></button>' +
      '<div class="gb-patient-actions" role="group" aria-label="Kartoteka"><span class="gb-action-group-label" aria-hidden="true">Kartoteka</span>' +
      '<button type="button" data-patient-action="edit">Edytuj pacjenta</button>' +
      '<button type="button" data-patient-action="versions">Historia wersji</button></div>' +
      '<div class="gb-close-actions"><button type="button" data-close-patient-menu>' + icon('close') +
      '<span>Zamknij kartę pacjenta</span></button></div></div></div>' +
      '<button type="button" class="gb-primary" data-home-encounter><span class="gb-action-copy" data-action-caption></span>' +
      '<span class="gb-action-copy gb-action-reserve" aria-hidden="true" data-longest="Zakończ wizytę"></span></button></div></div>' +
      '<div class="gb-person-line"><div class="gb-identity"><h1></h1><div class="gb-visit-summary"><span class="gb-identity-meta" hidden></span>' +
      '<div class="gb-visit-context" hidden><span class="gb-visit-source"><span data-state-label></span> <time></time></span>' +
      '<button type="button" data-visit-conflict hidden>Konflikt korekt · Porównaj</button>' +
      '<button type="button" data-review-growth hidden>Sprawdź pomiary</button>' +
      '<button type="button" data-missing-growth hidden>Pomiary z wcześniejszej wizyty</button>' +
      '<span class="gb-readonly-badge" hidden><span>Tylko odczyt</span></span></div></div></div>' +
      '<div class="gb-patient-nav"><div class="gb-patient-tabs" role="tablist" aria-label="Karta pacjenta"></div></div></div></div>' +
      '<div id="gbRapidHeader" hidden><h1 id="gbRapidTitle">Analiza</h1></div>' +
      '<section id="vhomeGabinetRegistration" hidden aria-labelledby="gbRegistrationTitle"><div class="gb-parked" data-registration-parked hidden></div><div class="gb-registration-heading">' +
      '<h1 id="gbRegistrationTitle">Dodaj pacjenta</h1></div><div data-registration-form></div></section>' +
      '<dialog id="gbRapidMatches" aria-labelledby="gbRapidMatchTitle"></dialog><div class="vhome-gabinet-message" role="status"></div><div id="vhomePatientOverview" hidden></div><section id="vhomeVisitHistory" hidden></section>';
    header = root.querySelector('#vhomeGabinetHeader');
    accessStatus = d.createElement('div');
    accessStatus.id = 'vhomeGabinetAccessStatus';
    accessStatus.setAttribute('role', 'status');
    accessStatus.hidden = true;
    root.appendChild(accessStatus);
    workspaceHeader.append(entryHeader, header);
    analysis.before(workspaceHeader, root);
    // P-NAGLOWKI-TELEFON-A (decyzja właściciela 2026-12-12): a phone pins only the patient
    // tabs. The header sticks with a negative top as large as the tabs' offset, so the
    // patient's name and Options scroll away with the card while the tabs stay.
    if (w.ResizeObserver) {
      const tabs = header.querySelector('.gb-patient-nav');
      let tabsOffset = '';
      new w.ResizeObserver(() => {
        const offset = header.hidden ? 0 : tabs.getBoundingClientRect().top - workspaceHeader.getBoundingClientRect().top;
        // Rounded down to 0.01 px: a rounded-up offset would lift the pinned tabs above the top edge.
        const value = Math.max(0, Math.floor(offset * 100) / 100) + 'px';
        if (value !== tabsOffset) d.documentElement.style.setProperty('--gb-tabs-offset', tabsOffset = value);
      }).observe(header);
    }
    landing = d.getElementById('vhomeGabinetStart'); overview = d.getElementById('vhomePatientOverview');
    historyHost = d.getElementById('vhomeVisitHistory');
    rapidHeader = d.getElementById('gbRapidHeader');
    registrationHost = d.getElementById('vhomeGabinetRegistration');
    installRapid();
    d.addEventListener('vilda:home-workspace-ready', installRapid);
    const onRapidEdit = event => {
      if (!isRapidIntake() || rapid.receipt || rapid.busy || rapid.diagnosisPending) return;
      const input = event.target;
      if (input.id === 'sex') main.toggleAttribute('data-rapid-sex-pending', !field('sex'));
      if (!event.isTrusted) return;
      if (analysis.contains(input) || input.closest?.('.vhome-detail-dialog')) {
        if (!rapid.dirty) {
          rapid.dirty = true; rememberRapidDraft(rapid);
          d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed'));
        }
        if (['firstName','lastName','age','ageMonths','sex','dobInput'].includes(input.id)) rapid.choice = null;
        if (analysis.contains(input) && input.validity?.customError) input.setCustomValidity('');
      }
    };
    for (const name of ['input','change']) d.addEventListener(name, onRapidEdit);
    analysis.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing && !event.repeat && isRapidIntake() && !rapid.receipt &&
          event.target.closest('#vhomeVisitFields') && event.target.matches('input')) {
        event.preventDefault(); saveRapid();
      }
    });
    header.querySelector('[data-start]').onclick = closePatientCard;
    header.querySelector('[data-close-patient]').onclick = event => requestPatientClose(event.currentTarget);
    for (const action of header.querySelectorAll('[data-patient-action]')) {
      action.onclick = () => openPatientAction(action.dataset.patientAction);
    }
    header.querySelector('[data-visit-conflict]').onclick = () => {
      if (!owns(target)) return;
      const visit = w.VildaHomeEncounter.state(target);
      if (visit.visitConflict && !visit.busy) w.VildaHomeEncounter.history(target, patientName(), visit.visitId);
    };
    header.querySelector('[data-edit-visit]').onclick = () => { editDisplayed(target); };
    header.querySelector('[data-review-growth]').onclick = () => reviewGrowth(target);
    header.querySelector('[data-missing-growth]').onclick = () => recoverGrowth(target);
    w.VildaVault?.onLock?.(() => { forgetMissingGrowth(); d.getElementById('gbGrowthReview')?.close(); });
    const visitActions = header.querySelector('.gb-visit-actions'), toggle = visitActions.querySelector('[data-visit-actions]');
    toggle.onclick = () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      setVisitMenu(open, !open);
    };
    visitActions.onkeydown = event => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        event.preventDefault(); event.stopPropagation(); setVisitMenu(false, true);
      }
    };
    // The menu closes first; Options is the request's opener, so a cancelled
    // close returns focus to a control that is still visible.
    header.querySelector('[data-close-patient-menu]').onclick = () => {
      setVisitMenu(false, true);
      requestPatientClose(toggle);
    };
    d.addEventListener('pointerdown', event => { if (!visitActions.contains(event.target)) setVisitMenu(false); });
    // Keyboard focus leaving Options closes it; a press outside is handled above.
    // WebKit (Safari, the iPhone app) does not focus a pressed button: a tap on an
    // item moves focus to nothing (relatedTarget null). Closing the menu then hid
    // the item before its click, so no Options action worked on an iPhone.
    // Chromium has no onfocusout property, hence the explicit listener.
    visitActions.addEventListener('focusout', event => {
      if (event.relatedTarget && !visitActions.contains(event.relatedTarget)) setVisitMenu(false);
    });
    let trashRead = null;
    header.querySelector('[data-trash-visit]').onclick = async () => {
      const id = target, capture = owns(id) && w.VildaHomeEncounter.captureVisitTrash(id);
      setVisitMenu(false, true);
      if (!capture) return;
      // A second click while the journal of this visit is still being read opens nothing more.
      if (trashRead?.()) return;
      historyView?.back();
      const current = () => target === id && !header.hidden && owns(id) && capture.isCurrent();
      trashRead = current;
      const wpisy = await w.VildaHomeVisitHistory.wpisyDoKosza(id, capture.visitId);
      if (trashRead === current) trashRead = null;
      if (!current()) return;
      const confirmed = await w.VildaHomeVisitHistory.confirmRemoval(capture, current, toggle, {wpisy});
      if (!confirmed || !current()) return;
      try {
        if (await capture.moveToTrash()) return;
      } catch (_) { /* Preserve the edit and let the clinician reopen the current revision. */ }
      if (target === id && owns(id)) showMessage('Nie przeniesiono wizyty do kosza. Otwórz ponownie wizytę i sprawdź jej aktualny zapis.');
    };
    header.querySelector('[data-home-encounter]').onclick = event => {
      if (!owns(target)) return;
      runEncounter(target, event.currentTarget.dataset.homeEncounter);
    };
    const tablist = header.querySelector('[role="tablist"]');
    const panels = { history: historyHost, overview, analysis };
    const tabs = Object.entries(labels).map(([key, label]) => {
      const panel = panels[key];
      const tab = d.createElement('button'); tab.type = 'button'; tab.setAttribute('role','tab');
      tab.id = 'vhomeGabinet' + key[0].toUpperCase() + key.slice(1) + 'Tab';
      tab.dataset.screen = key; tab.innerHTML = icon(key) + label;
      tab.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role','tabpanel'); panel.setAttribute('aria-labelledby', tab.id);
      tab.onclick = () => selectPatientTab(key);
      return tab;
    });
    tablist.append(...tabs);
    tablist.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const index = tabs.indexOf(event.target);
      if (index < 0) return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs[(index + step + tabs.length) % tabs.length];
      next.click();
      tablist.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
    };
    render();
  }
  d.addEventListener('vilda:patient-loaded', event => {
    if (!account || selecting || !root || registration) return;
    const id = event.detail?.patientId || selected();
    if (!id) return;
    // A receipt for an explicit menu save must leave the launch tiles in
    // place. An actual load, including an ordinary rapid intake, still opens
    // the patient's overview through the usual path below.
    if (screen === 'start' && !target && event.detail?.source === 'save' &&
        id === selected() && w.frameElement?.matches('iframe.app-pane') &&
        w.parent.VildaShell?.isMenuSaving?.(w, id)) {
      schedule();
      return;
    }
    if (isRapidIntake()) clearRapidUI();
    if (id !== target || screen === 'start') {
      dismissHistory(); detach(true); pendingNote = null; target = id; screen = 'overview'; section = 'antro';
    }
    schedule();
  });
  d.addEventListener('vilda:home-encounter-resumed', event => {
    resumedPatient = event.detail?.patientId || null;
    resumeRefused = event.detail?.refused === true;
    schedule();
  });
  d.addEventListener('vilda:auth-hidden', () => clearRegistration(true));
  d.addEventListener('vilda:home-patient-inline-mounted', event => {
    if (event.detail?.patientId !== target || screen !== 'overview' || historyView) return;
    const action = pendingPatientAction;
    pendingPatientAction = null;
    if (action?.isCurrent()) w.VildaHomePatientNative.runInlineAction(action.key);
    schedule();
  });
  d.addEventListener('vildaProRenewalChanged', () => {
    if (!waitingForProof()) schedule();
  });
  ['vilda:auth-boot-settled','vilda:auth-hidden','vilda:session-changed','vilda:auth-loaded','vildaProAccessChanged',
    'vilda:main-session-restored','vilda:initial-main-session-restore-settled','vilda:intake-restore-readiness','vilda:data-applied','vilda:home-patient-inline-ready',
    'vilda:home-encounter-changed','vilda:user-state-cleared','vilda:patient-profile-presentation-ready'].forEach(name => d.addEventListener(name, schedule));
  ['input','change','vilda:puberty-assessment-changed'].forEach(name => d.addEventListener(name, () => {
    if (target && w.VildaHomeEncounter.state(target).mode === 'new') schedule();
  }));
  w.addEventListener('vilda:user-state-cleared', schedule);
  w.addEventListener('pageshow', schedule);
  w.addEventListener('pagehide', () => { dismissHistory(); clearRegistration(true); if (main) setScreen(null); sequence++; selecting = false; detach(true); if (picker) destroyPicker(); });
  w.VildaHomeGabinet = Object.freeze({
    isAvailable: () => Boolean(access()),
    getVisibleFormContext, captureVisitReturn, captureCardReturn, getHeaderPatient,
    isRapidIntake, hasRapidDraft, leaveRapidIntake, saveRapid, rapidDiagnosis, captureRapidClear, addRapidLabResults,
    capturePatientScreen, capturePatientClose, requestPatientClose, attachDirectoryReturn,
    openStandaloneVisitInDocpro, restoreDocproSource, takeDocproDeparture,
    showStart, showAnalysis, selectPatient, openPatient, prepareLabEntry, visitMeasurementsReadOnly, openVisitHistory, openOverview: (key = 'antro') => openCard(key),
    openReminders: () => screen !== 'start' && showOverview('reminders'),
    visitActions, runVisitAction,
    captureVisitBinding: patientId => screen !== 'start' && target === patientId && owns(patientId)
      ? w.VildaHomeEncounter.captureBinding(patientId) : null,
    captureDocumentationBinding(patientId, options = {}) {
      if (screen === 'start' || target !== patientId) return null;
      const ticket = sequence;
      return w.VildaHomeEncounter.captureDocumentationBinding(patientId, {...options,
        isCurrent: () => sequence === ticket && screen !== 'start' && target === patientId && owns(patientId) &&
          (!options.isCurrent || options.isCurrent())});
    },
    refreshStart: () => { install(); render(); return picker?.refresh(); }
  });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', install, {once:true}); else install();
})(typeof window !== 'undefined' ? window : null);
