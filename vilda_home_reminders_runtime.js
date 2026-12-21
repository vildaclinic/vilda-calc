/* Selected-patient lifetime for the opt-in home Reminder presentation.
 * Native AuthUI owns readers, dates, categories, actions, forms and writes.
 * This module moves only the original host and supplies an immutable owner.
 */
(function (w) {
  'use strict';
  if (!w || w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true || w.VildaHomeRemindersRuntime) return;
  var d = w.document, started = false, suspended = false, host = null, origin = null;
  var originalMarker = null, originalHidden = false, registration = null, active = null, generation = 0;
  var frame = 0, readRequested = true, listeners = [], frameObserver = null, removeParentStorage = null;
  var subscribed = new WeakSet();
  var overviewSlot = null, overviewOwner = null, parking = null;

  function byId(id) { return d.getElementById(id); }
  function value(id) { var node = byId(id); return node ? node.value : ''; }
  function patientId() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId') || null; }
    catch (_) { return null; }
  }
  function pageCurrent() {
    try { return !suspended && (!w.frameElement || w.frameElement.isConnected && !w.frameElement.hidden); }
    catch (_) { return false; }
  }
  function canRead() { return !d.hidden && pageCurrent(); }
  function shell() {
    return w.frameElement && w.parent.VildaShell ? w.parent : null;
  }
  function captureDocumentationBinding(id) {
    var host = w.VildaHomeGabinet || w.VildaHomeEncounter, capture = host?.captureDocumentationBinding;
    return typeof capture === 'function' ? capture.call(host, id) : {blocked:true};
  }
  function ownerSnapshot(verifiedSave) {
    try {
      var vault = w.VildaVault, importer = w.VildaDataImportExport, panel = w.VildaPanelPacjent;
      var id = patientId(), user = vault && vault.getCurrentUser(), parent = w.frameElement && shell();
      if (!pageCurrent() || !id || !user || !vault.isUnlocked() || !w.VildaAuthUI?.isBootReady()
        || !w.VildaProAccess?.hasAccess() || parent && !parent.VildaProAccess?.hasAccess()
        || !importer || typeof importer.getApplyLoadedDataSequence !== 'function'
        || !panel || panel.nieaktualny() || panel.wlasciciel() !== id
        || w.__vildaPersistRestoring || w.__vildaLustroWpis || w.__vildaSuspendIntakeUserReset
        || importer.isMainSessionRestorePending() || (!verifiedSave && w.VildaDobAge?.restorePending?.())
        || w.VildaPersistence?.isClearInProgress?.() || Number(w.__vildaPersistClearUntil || 0) > Date.now()) return null;
      var measured = w.VildaDobAge?.readMeasuredAtISO();
      var encounter = integrated() && w.VildaHomeEncounter?.state(id);
      if (encounter && encounter.busy) return null;
      var documentation = integrated() ? captureDocumentationBinding(id) : null;
      if (documentation?.blocked) return null;
      if (encounter && (encounter.mode === 'new' || encounter.mode === 'edit') && !documentation) return null;
      var binding = documentation ? Object.freeze({ mode: encounter.mode, visitId: documentation.visitContext.visitId,
        date: documentation.visitContext.clinicalDateISO }) : null;
      return { account: user.userId, patientId: id, encounter: binding, load: importer.getApplyLoadedDataSequence(),
        identity: ['firstName', 'lastName', 'sex', 'dobInput'].map(value),
        visit: w.VildaVisitContext?.capture({ user: { measuredAtISO: measured } }, { patientId: id, readOnly: true }) || null };
    } catch (_) { return null; }
  }
  function mounted(view) {
    try {
      if (!started || !view || view !== active || view.generation !== generation || view.vault !== w.VildaVault
        || !pageCurrent() || view.owner.patientId !== patientId() || !host?.isConnected || (integrated() ? !ownsOverviewHost(host)
          : host.parentNode !== byId('vhomeMainCards'))) return false;
      view.vault.assertSyncOperationSession(view.token);
      if (view.shellVault) {
        if (view.shellVault !== shell()?.VildaVault) return false;
        view.shellVault.assertSyncOperationSession(view.shellToken);
      }
      return true;
    } catch (_) { return false; }
  }
  function sameOwner(view) {
    try {
      if (!mounted(view) || overviewOwner && !overviewOwner.isCurrent()) return false;
      return (!view.binding || view.binding.isCurrent()) && JSON.stringify(ownerSnapshot(view.savedDobPending === true)) === view.key;
    } catch (_) { return false; }
  }
  function current(view) { return !view?.hold && sameOwner(view); }
  // The dialog lives in the shell, its registration in Start. Keep both
  // inaccessible until both grants and the original mounted card are current.
  function waitForRenewal(view) {
    if (!mounted(view)) return null;
    if (view.hold) return view.hold.ready;
    var access = w.VildaProAccess, parentAccess = shell()?.VildaProAccess;
    if (!access?.isRenewing?.() && !parentAccess?.isRenewing?.()) return null;
    var hold = { masks: [] };
    hold.ready = new Promise(function (resolve) { hold.finish = resolve; });
    view.hold = hold;
    async function check(pending) {
      // One refusal retires the UI even if another document is still waiting.
      if (pending && !await pending && active === view) invalidated();
    }
    async function resume() {
      try {
        hold.masks.push(access.pauseView(host));
        view.dialogs.forEach(function (release) {
          if (release.target.isConnected) hold.masks.push(access.pauseView(release.target));
        });
        view.note?.pauseForRenewal?.();
        do {
          await Promise.all([check(access.waitForRenewal()), check(parentAccess?.waitForRenewal()),
            check(overviewOwner?.waitForRenewal())]);
          if (active !== view) return;
        } while (access.isRenewing() || parentAccess?.isRenewing());
        if (!sameOwner(view)) { invalidated(); return; }
        hold.masks.forEach(function (restore) { restore(); });
        view.hold = null;
        hold.finish(true);
        if (host.getAttribute('aria-busy') === 'true') readRequested = true;
        schedule();
      } catch (_) { if (active === view) invalidated(); }
    }
    resume();
    return hold.ready;
  }
  function disposeRegistration() {
    function dispose() {
      // Retire the closure before native cleanup can run a delayed callback.
      generation += 1;
      var previous = registration, oldView = active; registration = null; active = null; readRequested = true;
      if (host) host.hidden = true;
      if (oldView?.cancelDobWait) oldView.cancelDobWait();
      if (oldView?.note) { oldView.note.destroy(); oldView.note = null; }
      if (previous && host && typeof previous.api.disposeHomeReminders === 'function') {
        previous.api.disposeHomeReminders(host, previous.options);
      }
      if (oldView?.dialogs) oldView.dialogs.forEach(function (release) { release(); });
      if (oldView?.hold) {
        oldView.hold.masks.forEach(function (resume) { resume(false); });
        oldView.hold.finish(false);
      }
    }
    // Child, parent and note entries retire through the same origin history
    // coordinator in one batch, without competing browser traversals.
    if (w.VildaHomeDialogHistory?.batch) w.VildaHomeDialogHistory.batch(dispose);
    else dispose();
  }
  function invalidated() { disposeRegistration(); schedule(); }
  function requestRead() { readRequested = true; schedule(); }
  function listen(target, name, handler) {
    target.addEventListener(name, handler);
    listeners.push(function () { target.removeEventListener(name, handler); });
  }
  function subscribe(vault) {
    if (!vault || subscribed.has(vault)) return;
    subscribed.add(vault);
    if (typeof vault.onLock === 'function') vault.onLock(function () {
      if (started && w.VildaVault === vault) invalidated();
    });
    if (typeof vault.onUnlock === 'function') vault.onUnlock(function () {
      if (started && w.VildaVault === vault) {
        checkOwner();
        requestRead();
      }
    });
    ['onPatientSaved', 'onPatientNoteChanged', 'onPatientDeleted'].forEach(function (name) {
      if (typeof vault[name] !== 'function') return;
      vault[name](function (event) {
        if (!started || w.VildaVault !== vault || event?.patientId && event.patientId !== patientId()) return;
        if (name === 'onPatientDeleted') invalidated();
        else requestRead();
      });
    });
  }
  function placeHost() {
    var grid = byId('vhomeMainCards'), diet = byId('vhomeDietCard');
    if (!grid || !host) return false;
    if (integrated()) {
      if (!parking) {
        parking = d.createElement('div');
        parking.hidden = true;
        grid.appendChild(parking);
      }
      var destination = validSlot(overviewSlot) ? overviewSlot : parking;
      if (host.parentNode !== destination) destination.appendChild(host);
      return true;
    }
    if (diet && diet.parentNode === grid) {
      if (diet.nextElementSibling !== host) diet.after(host);
    } else if (grid.lastElementChild !== host) grid.appendChild(host);
    return host.parentNode === grid;
  }
  function integrated() { return w.__VILDA_HOME_GABINET_PREVIEW__ === true; }
  function validSlot(slot) {
    var overview = byId('vhomePatientOverview');
    return !!(slot && overview && overview.contains(slot) && slot === byId('vhomePatientRemindersSlot')
      && slot.dataset.homePatientId && slot.dataset.homePatientId === patientId());
  }
  function ownsOverviewHost(candidate) {
    return !!(integrated() && host && host === candidate && candidate === byId('remindersInline')
      && validSlot(overviewSlot) && host.parentNode === overviewSlot);
  }
  function mountOverview(slot, id, owner) {
    if (!integrated() || !validSlot(slot) || slot.dataset.homePatientId !== id) return false;
    if (overviewSlot !== slot) {
      disposeRegistration();
      overviewSlot = slot;
    }
    overviewOwner = owner;
    if (!started) start(); else refresh();
    return ownsOverviewHost(host);
  }
  function unmountOverview(slot) {
    if (!slot || overviewSlot !== slot) return;
    disposeRegistration();
    overviewSlot = null; overviewOwner = null;
    if (started) refresh();
  }
  function openPatient(view, id, noteId) {
    if (!current(view) || id !== view.owner.patientId || typeof w.VildaAuthUI?.showPatientCard !== 'function') return false;
    if (integrated()) {
      if (noteId && w.VildaHomePatient?.focusInlineNote?.(noteId)) return true;
      if (!noteId && w.VildaHomeGabinet?.openOverview?.()) return true;
    }
    return w.VildaAuthUI.showPatientCard(id, null,
      { homePatientPresentation: true, homePatientOpenerId: 'vhomePatientExpand' },
      { activeTab: noteId ? 'notes' : 'antro', focusNoteId: noteId || null });
  }
  function openNote(view, request) {
    if (!current(view) || !request || request.patientId !== view.owner.patientId
      || request.note && request.note.patientId !== view.owner.patientId || !w.VildaHomePatientNoteHost?.open) return false;
    var caller = request, options = Object.assign({}, request, {
      waitForRenewal: function () { return waitForRenewal(view); },
      isCurrent: function () {
        return current(view) && (typeof caller.isCurrent !== 'function' || caller.isCurrent() === true);
      }, historyGroup: view,
      opener: byId('remindersInline')?.querySelector('.vild-rem-all') || d.activeElement,
      openPlan: function (destination) {
        if (!current(view)) return;
        if (typeof caller.openPlan === 'function') return caller.openPlan(destination);
        return w.VildaHomePatient?.open?.('care', destination);
      },
      onSaved: function () {
        view.note = null; if (!current(view)) return;
        requestRead(); w.VildaHomePatient?.refresh?.();
        if (typeof caller.onSaved === 'function') caller.onSaved();
      },
      onCancel: function () {
        view.note = null; if (!current(view)) return;
        if (integrated()) w.VildaHomePatient?.refresh?.();
        if (typeof caller.onCancel === 'function') caller.onCancel();
      }
    });
    var editor = w.VildaHomePatientNoteHost.open(options);
    if (editor) view.note = editor;
    return editor;
  }
  function onDialog(view, target) {
    if (!current(view) || !target || !w.VildaHomeDialogHistory?.watchNativeDialog) return null;
    var released = false, cleanup = w.VildaHomeDialogHistory.watchNativeDialog(target, { group: view });
    function release() {
      if (released) return;
      released = true; target.removeEventListener('close', release);
      cleanup(); view.dialogs.delete(release);
      if (integrated() && !view.dialogs.size && current(view)) w.VildaHomePatientNative?.resumeDeferredInlineRefresh?.();
    }
    // The shared coordinator dispatches the native cancel event on Back.
    // It respects each actor's dirty/busy refusal and never calls .close().
    release.target = target;
    target.addEventListener('close', release); view.dialogs.add(release);
    return release;
  }
  function waitForRecordedDate(view) {
    if (!view.savedDobPending || !w.VildaDobAge.restorePending()) return Promise.resolve(true);
    return new Promise(function (resolve) {
      // Saving the first snapshot triggers the native DOB reader. Keep the
      // originating editor until its verified own record has been restored.
      function finish(ready) {
        d.removeEventListener('vilda:dob-restored', restored);
        w.clearTimeout(timer); view.cancelDobWait = null; resolve(ready);
      }
      function restored() { if (!w.VildaDobAge.restorePending()) finish(true); }
      var timer = w.setTimeout(function () { finish(false); }, 8000);
      view.cancelDobWait = function () { finish(false); };
      d.addEventListener('vilda:dob-restored', restored);
      restored();
    });
  }
  function register(owner) {
    var api = w.VildaAuthUI, view = null;
    if (owner) {
      try {
        var binding = owner.encounter ? captureDocumentationBinding(owner.patientId) : null;
        if (binding?.blocked) binding = null;
        var shellVault = shell()?.VildaVault;
        view = { owner: owner, binding: binding, key: JSON.stringify(owner), vault: w.VildaVault,
          shellVault: shellVault, shellToken: shellVault?.captureSyncOperationSession(),
          token: w.VildaVault.captureSyncOperationSession(), generation: generation, note: null, dialogs: new Set() };
      } catch (_) { view = null; }
    }
    if (owner?.encounter && !view?.binding) view = null;
    active = view;
    var options = Object.freeze({ homePresentation: true, patientId: view ? owner.patientId : null,
      encounter: view ? owner.encounter : null,
      waitForRenewal: function () { return waitForRenewal(view); },
      visitContext: view?.binding?.visitContext || null,
      ensureRecorded: async function () {
        if (!view?.binding || !current(view)) return false;
        const recorded = await view.binding.ensureRecorded();
        var wait = waitForRenewal(view);
        if (wait && !await wait) return false;
        var settled = recorded && current(view) && await waitForRecordedDate(view);
        wait = waitForRenewal(view);
        if (wait && !await wait) return false;
        view.savedDobPending = false;
        return settled && current(view);
      },
      contextLabel: view ? [value('firstName'), value('lastName')].filter(Boolean).join(' ') || value('name') || 'Wybrany pacjent' : '',
      showPatientName: false, isCurrent: function () { return !!view && !d.hidden && current(view); },
      openPatient: function (id, noteId) { return openPatient(view, id, noteId); },
      openNote: function (request) { return openNote(view, request); },
      onDialog: function (target) { return onDialog(view, target); } });
    registration = { api: api, options: options };
    // An explicit null patient is an inactive scoped registration. Native
    // automatic refreshes must not fall back to the account-wide card.
    readRequested = true;
  }
  function refresh() {
    frame = 0; if (!started) return;
    subscribe(w.VildaVault);
    if (!placeHost()) { disposeRegistration(); return; }
    if (!pageCurrent()) {
      if (registration) disposeRegistration();
      return;
    }
    if (d.hidden || waitForRenewal(active)) return;
    var owner = !integrated() || ownsOverviewHost(host) ? ownerSnapshot() : null;
    if (registration && (registration.api !== w.VildaAuthUI || active && !current(active))) disposeRegistration();
    if (!registration || !active && owner) register(owner);
    host.hidden = !active;
    var grid = byId('vhomeMainCards'), heading = byId('vhomeAnalysisHeading');
    if (grid && heading) heading.hidden = grid.hidden = Array.from(grid.children).every(function (node) { return node.hidden; });
    if (active?.savedDobPending && w.VildaDobAge?.restorePending?.()) return;
    if (readRequested && registration) {
      readRequested = false;
      // Native read failures keep their original visible retry UI. This
      // adapter neither repeats a read nor interprets an empty/error result.
      registration.api.renderRemindersInline(host, registration.options);
    }
  }
  function schedule() { if (started && !frame && canRead()) frame = w.requestAnimationFrame(refresh); }
  function checkOwner() {
    if (!started) return;
    subscribe(w.VildaVault);
    if (waitForRenewal(active)) return;
    if (active && !current(active)) invalidated();
    else if (!active && (!integrated() || validSlot(overviewSlot)) && ownerSnapshot()) schedule();
  }
  function patientStorageChanged(event) {
    if (event.key !== 'vildaCurrentPatientId' && event.key !== null) return;
    try {
      if (event.storageArea ? event.storageArea !== event.currentTarget.sessionStorage : event.key === null) return;
    } catch (_) { return; }
    // The live key can already be back to A when the A → B event arrives.
    // Retire the old scope even then, before it can accept another callback.
    if (active && (event.key === null || event.newValue !== active.owner.patientId)) invalidated();
    else checkOwner();
  }
  function connectEmbedding() {
    // The storage event is delivered to other documents of this tab, not to
    // the writer. The shell receives writes made from this Start frame.
    try {
      var ownedFrame = w.frameElement, parent = w.parent;
      if (!ownedFrame) return;
      if (parent.VildaShell && !removeParentStorage) {
        parent.addEventListener('storage', patientStorageChanged);
        removeParentStorage = function () {
          parent.removeEventListener('storage', patientStorageChanged);
          removeParentStorage = null;
        };
      }
      if (!frameObserver && typeof w.MutationObserver === 'function') {
        frameObserver = new w.MutationObserver(visibilityChanged);
        frameObserver.observe(ownedFrame, { attributes: true, attributeFilter: ['hidden'] });
      }
    } catch (_) {}
  }
  function disconnectEmbedding() {
    removeParentStorage?.();
    frameObserver?.disconnect();
    frameObserver = null;
  }
  function visibilityChanged() {
    if (canRead()) { requestRead(); return; }
    if (frame) w.cancelAnimationFrame(frame);
    frame = 0;
    if (registration && !pageCurrent()) disposeRegistration();
  }
  function start() {
    if (started || !w.VildaHomeWorkspace || !w.VildaHomeRemindersPresentation || !byId('vhomeMainCards')
      || !byId('remindersInline') || typeof w.VildaAuthUI?.renderRemindersInline !== 'function'
      || typeof w.VildaAuthUI?.disposeHomeReminders !== 'function') return;
    host = byId('remindersInline'); origin = d.createComment('Original Reminder host position'); host.before(origin);
    originalMarker = host.getAttribute('data-home-reminders-presentation'); originalHidden = host.hidden; host.hidden = true;
    host.setAttribute('data-home-reminders-presentation', 'true');
    started = true; suspended = false; placeHost();
    ['vilda:user-state-cleared', 'vilda:data-applied', 'vilda:patient-loaded', 'vilda:auth-loaded', 'vilda:session-changed']
      .forEach(function (name) { listen(d, name, function (event) {
        // A frame sync ping can also announce the existing session. The
        // tokens of both windows and the selected patient must still match.
        if (name === 'vilda:session-changed' && waitForRenewal(active)) return;
        if (name === 'vilda:patient-loaded' && integrated() && active?.binding?.isCurrent()
          && w.VildaHomePatient?.ownsSavePublication?.(event, active.owner.patientId)) {
          active.savedDobPending = !!w.VildaDobAge?.restorePending?.();
          requestRead(); return;
        }
        invalidated();
      }); });
    if (integrated()) listen(d, 'vilda:home-encounter-changed', checkOwner);
    listen(d, 'vilda:dob-restored', function () {
      if (integrated() && active && !w.VildaDobAge?.restorePending?.()) { active.savedDobPending = false; requestRead(); }
      checkOwner();
    });
    ['vilda:persist-restored', 'vilda:intake-restore-readiness', 'vilda:patient-load-presentation']
      .forEach(function (name) { listen(d, name, checkOwner); });
    listen(w, 'vilda:user-state-cleared', invalidated);
    ['vilda:auth-boot-settled', 'vilda:main-session-restored', 'vilda:initial-main-session-restore-settled',
      'vilda:state-restored', 'vilda:sync-merged'].forEach(function (name) { listen(d, name, requestRead); });
    ['vilda:auth-hidden', 'vildaProAccessChanged'].forEach(function (name) {
      listen(d, name, function () { checkOwner(); requestRead(); });
    });
    ['input', 'change'].forEach(function (name) { listen(d, name, function () { checkOwner(); schedule(); }); });
    listen(w, 'pagehide', function () { suspended = true; disconnectEmbedding(); visibilityChanged(); });
    listen(w, 'pageshow', function () { suspended = false; connectEmbedding(); visibilityChanged(); });
    listen(d, 'visibilitychange', visibilityChanged);
    listen(w, 'storage', patientStorageChanged);
    [d, shell()?.document].forEach(function (doc) {
      if (!doc) return;
      listen(doc, 'vildaProRenewalChanged', checkOwner);
      if (doc !== d) listen(doc, 'vildaProAccessChanged', checkOwner);
    });
    connectEmbedding();
    refresh();
  }
  function destroy() {
    if (!started) return;
    disposeRegistration(); started = false;
    if (frame) w.cancelAnimationFrame(frame); frame = 0;
    disconnectEmbedding();
    listeners.splice(0).forEach(function (remove) { remove(); });
    if (host) {
      if (originalMarker == null) host.removeAttribute('data-home-reminders-presentation');
      else host.setAttribute('data-home-reminders-presentation', originalMarker);
      host.hidden = originalHidden;
      if (origin?.parentNode) origin.parentNode.insertBefore(host, origin);
    }
    if (parking) parking.remove(); parking = null; overviewSlot = null; overviewOwner = null;
    if (origin) origin.remove(); origin = null; host = null;
  }
  w.VildaHomeRemindersRuntime = Object.freeze({ start: start, refresh: requestRead, destroy: destroy,
    mountOverview: mountOverview, unmountOverview: unmountOverview, ownsOverviewHost: ownsOverviewHost,
    overviewIsEditing: function () {
      return integrated() && !!(active?.note || active?.dialogs.size) && (current(active) || !!waitForRenewal(active));
    } });
  d.addEventListener('vilda:home-workspace-ready', start);
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})(typeof window !== 'undefined' ? window : null);
