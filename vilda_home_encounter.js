/* Explicit visit actions of the preview. Patient data always go through the native
 * accepted-load and save boundaries. Visiting a history card only previews it. */
(function (w, d) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return;
  let working = null, loading = null, saving = null, recording = null, choiceRequest = null, trashChange = null;
  // The save of the open visit now in progress: {scope, finish, done}. done settles when that save has ended.
  let savingRun = null;
  // P-ZAKONCZ-AKTYWNY (owner's decision B, 2026-12-13): the save in progress that a Finish is waiting for. While none
  // waits, state().finishAfterSave tells the header that „Zakończ wizytę” stays available during that save.
  let finishWaiting = null;
  // The public flag grants no write authority. The encrypted tab intent pins the
  // exact visit and expected revision across a reload; the native form owns its data.
  const historicalFlag = 'vildaHomeHistoricalEdit';

  function selected() { return w.sessionStorage.getItem('vildaCurrentPatientId'); }
  function owner(patientId) {
    const vault = w.VildaVault;
    if (!patientId || !vault || !vault.isUnlocked()) return null;
    const user = vault.getCurrentUser();
    if (!user || !user.userId) return null;
    return {vault, patientId, userId: user.userId, token: vault.captureSyncOperationSession()};
  }
  function current(scope) {
    try {
      if (!scope || w.VildaVault !== scope.vault || !scope.vault.isUnlocked() ||
          scope.vault.getCurrentUser().userId !== scope.userId) return false;
      scope.vault.assertSyncOperationSession(scope.token);
      return true;
    } catch (_) { return false; }
  }
  function notify() { d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-changed')); }
  function active(patientId) {
    return !!(working && working.patientId === patientId && selected() === patientId && current(working));
  }
  const resumeKind = 'open-encounter';
  let restoringIntent = null, docProFinish = null;

  // A synchronized correction can keep both the snapshot ID and its revision.
  // Fingerprint the unmodified archive, never the projected or edited form.
  async function sameContent(scope, row, expected = scope.contentDigest) {
    if (!row) return false;
    return !!expected && typeof scope.vault.visitContentDigest === 'function' &&
      await expected === await scope.vault.visitContentDigest(row.identitySource || row.payload);
  }
  // The intent identifies an archive. Separately identify the generation of
  // the *form* that may continue it. Neither random value contains patient
  // data or authorizes a write by itself. A successful Save rotates the base.
  function draftId() {
    try {
      return Array.from(w.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    } catch (_) { return null; }
  }
  function draftForSession(visit, acceptedLoad) {
    if (!visit?.patientId || !visit.visitId) return null;
    const scope = acceptedLoad ? loading : working;
    if (!scope?.draftId || scope.patientId !== visit.patientId) return null;
    if (acceptedLoad) {
      if (choiceRequest?.scope !== scope || !current(scope)) return null;
    } else if (scope.mode === 'browse' || scope.visitId !== visit.visitId || !active(scope.patientId)) return null;
    // The handoff to a tool is the last copy its native editor is allowed
    // to write. A receipt can acknowledge that exact copy while it is hidden.
    scope.nextDraftId = draftId();
    return {base:scope.draftId, copy:scope.nextDraftId};
  }
  function matchesDraft(value, form) {
    const marker = form._vildaVisitDraft;
    return !!value.draftId && (value.draftId === marker?.base || value.draftId === marker?.copy);
  }
  function acceptsSessionDraft(form) {
    if (!working || working.mode === 'browse' || !active(working.patientId)) return true;
    return form.visit?.patientId === working.patientId && form.visit.visitId === working.visitId &&
      matchesDraft(working, form);
  }
  function hasVisitConflict(row) {
    return !!row?.payload?._visitCorrection?.alternatives?.length;
  }
  const conflictSourceMessage = 'Konflikt korekt. Otwórz historię wizyt w Gabinecie i rozstrzygnij konflikt przed przeniesieniem danych do nowej wizyty.';
  function rejectSource(transition) {
    transition?.onCancel?.();
    w.VildaDymek?.pokaz(conflictSourceMessage, {ton:'info', czas:6000});
    return false;
  }
  // An incoming change may have the same timestamp and rev as the displayed
  // form. Update only the warning, never the form or its permission to write.
  let conflictRead = 0;
  async function refreshVisitConflict() {
    const scope = working, read = ++conflictRead;
    if (!scope || !active(scope.patientId)) return;
    const source = scope.mode === 'new' && !scope.snapshotId;
    const snapshotId = source ? scope.baseSnapshotId : scope.snapshotId, revision = scope.revision;
    if (!snapshotId) return;
    try {
      const row = (await scope.vault.getPatientVisits(scope.patientId)).find(item =>
        item.patientId === scope.patientId && (source || item.visitId === scope.visitId) && item.snapshotId === snapshotId);
      if (!row || working !== scope || !active(scope.patientId) || read !== conflictRead ||
          (source ? scope.snapshotId || scope.baseSnapshotId !== snapshotId : scope.snapshotId !== snapshotId) ||
          scope.revision !== revision) return;
      const field = source ? 'sourceConflict' : 'visitConflict';
      if (hasVisitConflict(row) !== !!scope[field]) {
        scope[field] = hasVisitConflict(row);
        if (source && scope.sourceConflict) rejectSource();
        notify();
      }
    } catch (_) { /* A failed read cannot clear a known conflict. */ }
  }
  d.addEventListener('vilda:sync-merged', refreshVisitConflict);
  if (w.frameElement?.classList?.contains('app-pane')) {
    const host = w.parent.document;
    const connect = () => host.addEventListener('vilda:sync-merged', refreshVisitConflict);
    connect();
    w.addEventListener('pageshow', connect);
    w.addEventListener('pagehide', () => host.removeEventListener('vilda:sync-merged', refreshVisitConflict));
  }
  async function rememberEncounter(scope) {
    const intents = w.VildaUiIntents;
    if (!intents || !active(scope.patientId)) return Promise.resolve();
    if (scope.mode === 'browse') { intents.clear(resumeKind); return Promise.resolve(); }
    const pending = scope.contentDigest;
    const valid = () => working === scope && active(scope.patientId) && scope.contentDigest === pending;
    const contentDigest = pending && await pending;
    if (!valid()) return;
    if (pending && !contentDigest) {
      intents.clear(resumeKind);
      w.VildaDymek?.pokaz('Nie można potwierdzić zapisanej wersji. Otwórz wizytę ponownie.', {ton:'info'});
      return;
    }
    return intents.prepare(resumeKind, {
      ...(contentDigest && {contentDigest}), draftId: scope.draftId,
      ...(!scope.snapshotId && scope.profileRevisionId && {profileRevisionId:scope.profileRevisionId}),
      mode: scope.mode, patientId: scope.patientId, visitId: scope.visitId,
      snapshotId: scope.snapshotId, revision: scope.revision,
      sourceSnapshotId: scope.baseSnapshotId, sourceRevision: scope.baseRevision,
      sourceUpdatedAtISO: scope.baseUpdatedAtISO || null, openedAtISO: scope.openedAtISO || null
    }, valid).catch(error => {
      if (error.code !== 'UI_INTENT_SESSION_CHANGED' && working === scope && active(scope.patientId)) w.VildaDymek?.pokaz(
        'Nie udało się zabezpieczyć szkicu po odświeżeniu. Zapisz zmiany przed zamknięciem strony.', {ton: 'info'});
    });
  }

  // The vault can restore a draft before PRO has made the office visible.
  // Only delay the notice, never the decision to refuse the old write intent.
  let pendingResumeNotice = null;
  function clearResumeNotice() {
    pendingResumeNotice = null;
    // Do not carry measurements into the next chart or dismiss its own toast.
    const toast = d.getElementById?.(w.VildaDymek?.ID);
    if (toast?.dataset?.visitComparison) w.VildaDymek.schowaj();
  }
  function showResumeNotice() {
    if (!pendingResumeNotice || w.VildaHomeGabinet?.isAvailable?.() === false) return;
    const {valid, message, czas = 9000} = pendingResumeNotice;
    pendingResumeNotice = null;
    if (!valid()) return;
    const toast = w.VildaDymek?.pokaz(message, {ton: 'info', czas});
    if (toast?.dataset) toast.dataset.visitComparison = '1';
  }
  for (const event of ['vildaProAccessChanged', 'vilda:auth-boot-settled', 'vilda:home-screen-changed']) {
    d.addEventListener(event, showResumeNotice);
  }

  // The old client's reload could copy the measurement day into the
  // consultation date on exit. The draft carries no proof of who changed it.
  // Show the discrepancy without modifying the draft or acknowledging a save.
  async function checkRestoredDate(scope, form, valid) {
    const {patientId} = scope, {visitId} = form.visit;
    const day = w.VildaHomeVisitComparisonModel?.confirmedVisitDate;
    const draft = day?.(form.visit), loaded = w.lastLoadedData?.visit;
    if (!draft || form.visit.patientId !== patientId || form.user?.measuredAtISO !== draft ||
        loaded?.patientId !== patientId || loaded.visitId !== visitId || !day(loaded) || day(loaded) === draft) return;
    try {
      const rows = await scope.vault.getPatientVisits(patientId);
      const saved = rows.find(row => row.patientId === patientId && row.visitId === visitId);
      const original = day(saved);
      if (!original || original !== day(loaded) || saved.payload?.visit?.patientId !== patientId ||
          saved.payload.visit.visitId !== visitId || saved.payload.user?.measuredAtISO !== draft) return;
      const stillCurrent = () => valid() && !w.VildaUiIntents?.peek(resumeKind) &&
        !w.sessionStorage.getItem(historicalFlag) && w.lastLoadedData?.visit === loaded &&
        day(w.VildaDataImportExport.getRestoredVisitReference(patientId)?.visit) === draft;
      if (!stillCurrent()) return;
      const pl = date => date.split('-').reverse().join('.');
      const message = 'Data wizyty w szkicu (' + pl(draft) + ') jest datą pomiaru. W karcie zapisano wizytę z ' +
        pl(original) + '. Sprawdź datę przed zapisem.';
      pendingResumeNotice = {valid: stillCurrent, message};
      showResumeNotice();
    } catch (_) { /* A missing record cannot confirm a date. Keep the existing unsaved status. */ }
  }

  // Compare only values actually present in both records. Never present a
  // measurement from another visit, including the source of a new draft.
  function measurementDifference(form, target) {
    const {patientId, visitId} = form.visit;
    if (!patientId || target?.patientId !== patientId || target.visitId !== visitId ||
        target.payload?.visit?.patientId !== patientId || target.payload.visit.visitId !== visitId) return '';
    const draft = [], saved = [];
    for (const [field, unit] of [['weight','kg'], ['height','cm']]) {
      const first = form.user?.[field], second = target.payload.user?.[field];
      if (!Number.isFinite(first) || !Number.isFinite(second) || first === second) continue;
      draft.push(String(first).replace('.', ',') + ' ' + unit);
      saved.push(String(second).replace('.', ',') + ' ' + unit);
    }
    return draft.length ? ' W szkicu ' + draft.join(' i ') + ', w historii ' + saved.join(' i ') + '.' : '';
  }
  // P-WIZYTA-F5-DWA-OKNA: the version a new visit was opened from can be corrected, for example
  // in another window, before the draft's first save. Without a reload the vault then compares
  // both records and the doctor decides (VisitFirstHead, Bb6), so a reload must not end the visit
  // either. The same rev and change time with other contents proves nothing and stays refused,
  // as in the vault. The vault also needs the source data the form was opened with. A correction made
  // on another page of this tab can already have replaced them (vilda_baseline_pacjenta.js, for example on
  // the renal calculator page). The vault would then take the old values in the form for the doctor's own
  // change and undo the correction without a question. Contents of another visit, or written after the source
  // version last changed, are therefore refused. Both times come from the record itself, so another device's
  // clock does not matter. Missing data is no proof of a replacement: correctedSource asks for it separately.
  function openingDataReplaced(value, source) {
    const opened = w.lastLoadedData, visit = opened?.visit;
    return !!visit && !!source?.visitId && (visit.patientId !== value.patientId || visit.visitId !== source.visitId ||
      !!value.sourceUpdatedAtISO && opened._contentAtISO > value.sourceUpdatedAtISO);
  }
  // The current version itself is refused as well: its values cannot show what was corrected.
  async function correctedSource(scope, value, source) {
    const opened = w.lastLoadedData;
    if (!value.sourceUpdatedAtISO || !source?.visitId || source.snapshotId !== value.sourceSnapshotId || hasVisitConflict(source) ||
      (source.rev || 0) === value.sourceRevision && (source.updatedAtISO || source.savedAtISO) === value.sourceUpdatedAtISO ||
      !opened?.visit || openingDataReplaced(value, source)) return null;
    // Copies: the vault may identify a displayed row by its stored archive instead of the displayed contents.
    const [before, now] = await Promise.all([opened, source.payload].map(item =>
      scope.vault.visitContentDigest(JSON.parse(JSON.stringify(item)))));
    return before === now ? null : opened;
  }
  // Both notices must also be true when the doctor typed nothing or the visit is already saved.
  const changedSinceOpened = 'Po otwarciu nowej wizyty zmieniono wcześniejsze dane tego pacjenta, na przykład w innym oknie albo na innym urządzeniu. ' +
    'Nowa wizyta nie jest jeszcze zapisana. Jeśli jej zapis cofnąłby zmieniony pomiar albo punkt leczenia, aplikacja zapyta, którą wersję zachować. ' +
    'O inne zmienione dane nie zapyta.';
  const resumeNoticeTime = 20000;
  // A refused draft can no longer be saved. Its values stay on screen until the doctor leaves it.
  let draftRefused = false;
  function keepRefusedDraft(patientId, valid, warning) {
    draftRefused = true;
    pendingResumeNotice = {valid, czas: resumeNoticeTime, message: warning + ' Formularz w zakładce „Analiza” jest tylko do odczytu. ' +
      'Jeśli są w nim wpisy, których nie ma w historii wizyt, zanotuj je, zanim otworzysz aktualną wersję lub zamkniesz kartę.'};
    showResumeNotice();
    d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-resumed', {detail: {patientId, refused: true}}));
  }
  async function resumeEncounter(event) {
    const intents = w.VildaUiIntents, raw = intents?.peek(resumeKind);
    const pid = selected(), scope = owner(pid);
    if (working || loading || restoringIntent || !scope) return;
    if (!raw && event?.type !== 'vilda:initial-main-session-restore-settled') return;
    const reference = () => w.VildaDataImportExport?.getRestoredVisitReference?.(pid);
    const form = reference(), visitId = form?.visit?.visitId;
    if (!visitId) return;
    const {base, copy} = form._vildaVisitDraft || {};
    const valid = () => {
      if (working || loading || !current(scope) || selected() !== pid) return false;
      const live = reference();
      return live?.visit?.patientId === pid && live.visit.visitId === visitId &&
        live._vildaVisitDraft?.base === base && live._vildaVisitDraft?.copy === copy;
    };
    if (!raw) {
      // The refusal below ended the intent. The next reload still shows the kept draft.
      if (w.sessionStorage.getItem(historicalFlag) !== '1') return checkRestoredDate(scope, form, valid);
      if (!draftRefused) keepRefusedDraft(pid, valid, 'Nie wznowiono otwartej wizyty.');
      return;
    }
    restoringIntent = scope;
    try {
      const ticket = await intents.open(resumeKind, raw, valid);
      if (!ticket?.current()) return;
      const value = ticket.value;
      if (value.patientId !== pid || form.visit.patientId !== pid || value.visitId !== visitId) return;
      const rows = await scope.vault.getPatientVisits(pid);
      if (!ticket.current()) return;
      const source = rows.find(row => row.snapshotId === value.sourceSnapshotId) ||
        (!rows.length && await identityRow(scope));
      if (!ticket.current()) return;
      const target = rows.find(row => row.visitId === value.visitId);
      const editing = value.mode === 'edit';
      const patient = editing ? null : await scope.vault.getPatient(pid);
      if (!ticket.current()) return;
      const firstWrite = !editing && !value.snapshotId;
      const profile = patient?.profile;
      const profileCurrent = !firstWrite || !!value.profileRevisionId && value.profileRevisionId === profile?.revisionId;
      const usableProfile = editing || profileCurrent && ['ready', 'legacy'].includes(profile?.status);
      // Another tab can already have saved this draft and put that visit in
      // the bin. It is absent from getPatientVisits but still owns the ID.
      const inTrash = firstWrite ? await scope.vault.isVisitIdInTrash?.(pid, value.visitId) : false;
      if (!ticket.current()) return;
      const available = inTrash === false;
      const sameVersion = usableProfile && (value.snapshotId
        ? !!target && target.patientId === pid && target.snapshotId === value.snapshotId &&
          target.rev === value.revision && target.payload?.visit?.patientId === pid && target.payload.visit.visitId === value.visitId
        : !target && !hasVisitConflict(source) && source?.snapshotId === value.sourceSnapshotId && (source.rev || 0) === value.sourceRevision);
      // Older versions kept the revision but no archive digest. Never infer
      // that missing proof from today's vault row or the restored form.
      const sameDraft = matchesDraft(value, form);
      const unchanged = available && sameVersion && value.contentDigest && sameDraft &&
        !(firstWrite && openingDataReplaced(value, source)) && await sameContent(scope, value.snapshotId ? target : source, value.contentDigest);
      if (!ticket.current()) return;
      const opened = !unchanged && firstWrite && available && usableProfile && !target && value.contentDigest && sameDraft &&
        await correctedSource(scope, value, source);
      if (!ticket.current()) return;
      const verified = unchanged || !!opened;
      if (!verified) {
        try {
          w.sessionStorage.setItem(historicalFlag, '1');
          ticket.discardExact();
        } catch (_) { /* Keep the unverified intent if even the read-only flag cannot be stored. */ }
        const warning = !available
          ? 'Sprawdź kosz wizyt. Nie udało się potwierdzić, że można wznowić ten szkic.'
          : !usableProfile
          ? 'Dane kartoteki wymagają sprawdzenia. Porównaj szkic z aktualną kartą pacjenta.'
          : !value.snapshotId && hasVisitConflict(source) ? conflictSourceMessage : sameVersion && (!value.contentDigest || !value.draftId)
          ? 'Szkic ze starszej wersji aplikacji. Nie wznowiono edycji. Sprawdź niezapisane dane przed ponownym otwarciem karty.'
          : sameVersion && !sameDraft
            ? 'Nie można potwierdzić wersji kopii roboczej. Porównaj szkic z historią i otwórz aktualną wizytę przed edycją.'
            : 'Zapis wizyty uległ zmianie. Otwórz aktualną wersję z historii przed edycją.';
        keepRefusedDraft(pid, valid, warning + measurementDifference(form, target));
        return;
      }
      // Read before the visit becomes active: an edit made during this read must not count as the opened form.
      const journalList = target && await obesityListFromJournal({patientId: pid, vault: scope.vault, mode: value.mode, snapshotId: value.snapshotId},
        target.payload.obesityTherapyPoints, () => ticket.current());
      if (!ticket.current()) return;
      // The form data stay as restored. Reopening the canonical snapshot here
      // would silently overwrite the clinician's edits.
      const model = w.VildaHomeVisitComparisonModel, basis = source || target;
      // A corrected source is not what this form was opened with.
      const drafted = payload => target || editing ? payload
        : w.VildaVisitContext?.withChartAges?.(payload, profile?.data?.user?.dobISO).payload ?? payload;
      const origin = drafted(opened || (target || source)?.payload);
      working = Object.assign(scope, {mode: value.mode, resumed: true, draftId:value.draftId, contentDigest:value.contentDigest, openedAtISO: value.openedAtISO || null,
        growthReview: (target || source)?.payload?.growthHistoryReviewRequired === true,
        visitId: value.visitId, date: form.visit.clinicalDateISO, visitConflict:hasVisitConflict(target), profileRevisionId:value.profileRevisionId,
        dateCertain: !editing || !!model.clinicalDate(target), snapshotId: value.snapshotId, revision: value.revision,
        baseSnapshotId: value.sourceSnapshotId, baseRevision: value.sourceRevision, baseUpdatedAtISO: value.sourceUpdatedAtISO || null,
        bisphos: origin?.bisphos || null,
        archivedIntake: JSON.stringify(origin?.intake?.history ?? null),
        inheritedIntake: editing ? null : inheritedIntakeRows(drafted(opened || source?.payload)),
        sourceSnapshotId: basis?.visitId ? basis.snapshotId : null, sourceMeasurementDate: model.measurementDate(basis),
        sourceDownSyndrome: form.clinical?.downSyndrome === true, sourceDiagnosisCode: w.VildaDsSource?.diagnosisCode?.(form),
        savedAtISO: basis?.savedAtISO || null, patientName: [form.user?.firstName, form.user?.lastName].filter(Boolean).join(' ')});
      if (!editing && !target) {
        working.labDraft = w.VildaDataImportExport?.restoredLabVisitDraft?.(pid, value.visitId);
        // After F5 in Lab, hidden Start cannot publish a fresh draft. Its first
        // receipt may acknowledge only the exact copy accepted by this reader.
        if (typeof working.labDraft === 'function' && base === value.draftId &&
            typeof copy === 'string' && copy !== base && /^[a-f0-9]{32}$/.test(copy)) working.nextDraftId = copy;
      }
      if (editing) {
        w.sessionStorage.setItem(historicalFlag, '1');
        // Startup can calculate today's age while the encrypted edit is still being opened.
        // The verified visit now supplies the age at its original measurement.
        if (form.user?.dobISO) w.VildaDobAge?.refresh?.();
      } else w.sessionStorage.removeItem(historicalFlag);
      // Hydration can rebuild display defaults (including the locked current
      // intake row). Only a reload of the exact archived content may equate
      // its complete native projection with this unmodified visit.
      if (target) {
        const api = w.VildaDataImportExport;
        const accepted = api?.restoredLabVisitDraft?.(pid, value.visitId)?.();
        // P-ZGODNA-KOPIA: an updated application can stop asking about the measurements of a visit that
        // stayed open. Its working copy still holds the calculations back, so the button has to stay.
        // It then opens the saved visit again (prepareGrowthReview).
        if (editing && accepted?.growthHistoryReviewRequired === true && !working.growthReview) {
          working.growthReview = working.growthSettled = true;
        }
        const archived = journalList && JSON.stringify(accepted?.obesityTherapyPoints) === journalList
          ? {...target.payload, obesityTherapyPoints: accepted.obesityTherapyPoints} : target.payload;
        if (api?.sameVisitArchiveContent?.(accepted, archived)) {
          rememberOpenedForm(working);
        }
      }
      if (opened) {
        // Another panel can hide Start until after the first save, and then the notice would be false.
        pendingResumeNotice = {valid: () => working === scope && active(pid) && !Number.isInteger(scope.revision),
          czas: resumeNoticeTime, message: changedSinceOpened};
        showResumeNotice();
      }
      d.dispatchEvent(new w.CustomEvent('vilda:home-encounter-resumed', {detail: {patientId: pid}}));
    } catch (_) { /* Unavailable or changing vault: the form remains read-only. */ }
    finally { if (restoringIntent === scope) restoringIntent = null; notify(); }
  }
  // P-OTYLOSC-DO-KARTY (etap 4, PR B): the obesity treatment list of the saved visit comes from the treatment journal, so the
  // patient lists see entries added outside a visit. Everything known only to a list stays (rules L1-L4 in
  // vilda_cykle_leczenia.js). A patient without the journal and the switched-off LISTA_WIZYTY_Z_DZIENNIKA give no list (null)
  // and nothing below changes. An empty list is a valid result: always test the list itself, never its length.
  function obesityList(scope, isCurrent, lists) {
    return w.VildaDziennikOtylosci.listaDoZapisu(scope.patientId, {vault: scope.vault, isCurrent, ...lists});
  }
  // The patient lists follow the most recently saved visit. Only that visit, or a new one, may take the journal's list.
  function changesPatientLists(scope, newest) {
    return w.VildaDziennikOtylosci.wlasciwa({mode: scope.mode, snapshotId: scope.snapshotId}, newest);
  }
  // After F5: the form's list, when it differs from the saved one only by what the journal brought as this visit was opened.
  // Nothing in it is then the doctor's own unsaved change, and the reload may still be treated as an unmodified visit.
  async function obesityListFromJournal(scope, saved, isCurrent) {
    const form = w.obesityTherapyPoints, list = JSON.stringify(form);
    if (!Array.isArray(form) || list === JSON.stringify(saved || []) || !w.VildaDziennikOtylosci?.listaDoZapisu) return null;
    try {
      const own = await obesityList(scope, isCurrent), withForm = await obesityList(scope, isCurrent, {formularz: form});
      return own.lustro && changesPatientLists(scope, own.najnowsza) &&
        JSON.stringify(own.lustro) === JSON.stringify(withForm.lustro) ? list : null;
    } catch (_) { return null; }
  }
  function setObesityList(list) {
    // An empty window list is not enough: an older module copy would refill it during the save.
    if (list.length && JSON.stringify(w.obesityTherapyPoints) === JSON.stringify(list)) return true;
    return w.VildaDziennikOtylosci.ustawListe(w, list);
  }
  // Refreshes the list just before a save. Returns true when saving this recorded visit changes the patient lists:
  // „Zakończ wizytę” then saves it even though the form itself was not edited (ustalenie 5).
  async function prepareObesityList(scope, source, {menu, finishVisit, waited, isCurrent}) {
    // A passive tool has already sealed its copy of the form. The notice about the lists stays instead.
    if (menu || !w.VildaDziennikOtylosci?.listaDoZapisu) return false;
    let data;
    // An unreadable journal keeps the form's list, as before. It never becomes an empty list.
    try { data = await obesityList(scope, isCurrent, {formularz: source.obesityTherapyPoints}); } catch (_) { return false; }
    if (!isCurrent() || !data.lustro || !changesPatientLists(scope, data.najnowsza)) return false;
    const {zgodneListy} = w.VildaDziennikOtylosci;
    const differ = !zgodneListy(data.zapisane, data.lustro);
    // DocPro keeps its own list from the journal. After a checkpoint the form has to stay exactly as it was recorded.
    // Finishing an unedited visit whose lists already agree must not add a revision, so the list is left alone.
    if (source === w && !waited && (differ || !finishVisit || source.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty')) {
      setObesityList(data.lustro);
    }
    return differ && !!scope.snapshotId && zgodneListy(source.obesityTherapyPoints, data.lustro);
  }
  // An entry with the measurement of the open visit has just been written to the journal. Its list joins the form of this visit
  // and is saved with it. False: nothing changed here (an older visit, no journal list, or another visit is open now).
  async function applyObesityEntry(patientId, visitId) {
    if (!w.VildaDziennikOtylosci?.listaDoZapisu) return false;
    const scope = working;
    const isCurrent = () => working === scope && canSave(patientId) && scope.visitId === visitId && !loading;
    if (!isCurrent()) return false;
    // A save in progress compares the form with what it has captured. Join the list after it.
    if (saving === scope) await savingRun?.done;
    if (!isCurrent()) return false;
    try {
      const data = await obesityList(scope, isCurrent, {formularz: w.obesityTherapyPoints});
      return isCurrent() && !saving && !!data.lustro && changesPatientLists(scope, data.najnowsza) && setObesityList(data.lustro);
    } catch (_) { return false; }
  }
  function rememberOpenedForm(scope) {
    scope.opening = true;
    captureOpenedForm();
  }
  function captureOpenedForm() {
    const scope = working;
    if (!scope?.opening || !active(scope.patientId)) return;
    const candidate = w.VildaDataImportExport?.captureVisitArchiveSubmission?.(scope.patientId, scope.visitId);
    if (candidate && working === scope) {
      scope.openedForm = candidate;
      delete scope.opening;
    }
  }
  const VIEW_ONLY = '#vhomeGabinetHeader [role="tab"], .vhome-native-patient-card .vhome-b1-nav > [data-tab], .vhome-native-patient-card .vhome-b1-mobile-select';
  // An accepted load can publish its identity before intake/DOB hydration
  // settles. A later user edit may never become the original archive witness.
  for (const event of ['vilda:intake-restore-readiness','vilda:dob-restored','vilda:patient-load-presentation',
    'vilda:initial-main-session-restore-settled','vilda:home-encounter-changed']) {
    d.addEventListener(event, captureOpenedForm);
  }
  for (const event of ['pointerdown','keydown','beforeinput','input','change']) {
    d.addEventListener(event, input => {
      const scope = working;
      if (!scope?.opening || !input.isTrusted) return;
      if (event === 'pointerdown' || event === 'keydown') {
        captureOpenedForm();
      }
      // Choosing a tab of the header or a section of the patient card only
      // changes the visible view. It can precede the native DOB, GH and intake
      // restore. The phone's section list also sends input and change.
      if (input.target?.closest?.(VIEW_ONLY)) return;
      delete scope.opening;
    }, true);
  }
  function automaticDoctorResultsShown() {
    const scope = working;
    if (!scope?.openedForm || !active(scope.patientId)) return;
    const updated = w.VildaDataImportExport.captureVisitArchiveSubmission(scope.patientId, scope.visitId);
    // Only the one presentation flag changed by the native PRO presenter may
    // advance the opening comparison. Every other archived field must match.
    if (updated?.showsDoctorResultsFor(scope.openedForm) && working === scope) scope.openedForm = updated;
  }
  function isIdentityOnly(patientId) {
    if (loading && loading.patientId === patientId && typeof loading.identityOnly === 'boolean') {
      return loading.identityOnly && current(loading);
    }
    return working?.identityOnly === true && active(patientId);
  }
  function inheritedIntakeRows(payload) {
    const advanced = payload?.advanced?.data?.measurements;
    if (!Array.isArray(advanced) || !advanced.length ||
        payload.intake === null || Object.hasOwn(payload.intake || {}, 'history')) return null;
    const rows = advanced.slice();
    const user = payload.user;
    if (Number.isFinite(user?.age) && Number.isFinite(user.height) && Number.isFinite(user.weight)) {
      rows.push({ageMonths:user.age * 12 + (user.ageMonths || 0), height:user.height, weight:user.weight});
    }
    return Object.freeze(rows.filter(row => row && typeof row === 'object').map(row => Object.freeze({
      ageMonths:row.ageMonths ?? row.months, ageYears:row.ageYears, height:row.height, weight:row.weight
    })));
  }
  function inheritedIntakeForVisit(visit) {
    // An acknowledged first write still compares its submitted form until the
    // consultation transitions to browse. The assigned snapshot does not change the source.
    return visit && active(visit.patientId) && working.mode === 'new' &&
      working.visitId === visit.visitId ? working.inheritedIntake : null;
  }
  function archivedIntakeForVisit(visit, snapshotId, revision) {
    if (!visit || !active(visit.patientId) || working.mode === 'browse' || working.visitId !== visit.visitId ||
        working.snapshotId !== snapshotId || working.revision !== revision) return null;
    return JSON.parse(working.archivedIntake);
  }
  function state(patientId) {
    const item = active(patientId) ? working : {};
    return {mode: item.mode || 'browse', visitId: item.visitId || null, snapshotId: item.snapshotId || null,
      date: item.date || null, dateCertain: item.dateCertain === true, revision: item.revision ?? null,
      visitConflict: item.visitConflict === true,
      sourceSnapshotId: item.sourceSnapshotId || null, sourceMeasurementDate: item.sourceMeasurementDate || null,
      sourceDownSyndrome: item.sourceDownSyndrome === true,
      sourceDiagnosisCode: item.sourceDiagnosisCode || null,
      openedAtISO: item.mode && item.mode !== 'browse' ? item.openedAtISO || null : null,
      busy: !!(loading || restoringIntent || saving || trashChange),
      // P-ZAKONCZ-AKTYWNY: busy only with a save of this open visit that is not a finish, and no finish waits for it yet:
      // a finish now waits for that save and then ends the visit (submitVisit).
      finishAfterSave: item === working && working.mode !== 'browse' && !!savingRun && !savingRun.finish &&
        saving === working && savingRun.scope === working && !finishWaiting && !loading && !restoringIntent && !trashChange,
      requiresLatest: !item.mode && selected() === patientId && w.sessionStorage.getItem(historicalFlag) === '1'};
  }

  function growthReviewPending(id) {
    if (loading?.patientId === id && current(loading)) return !!loading.growthReview;
    return active(id) && !!working.growthReview;
  }
  // The dialog owns no clinical payload. Its receipt pins the reviewed source
  // and a second witness pins the live form until the conditional commit.
  async function prepareGrowthReview(id, visible) {
    const scope = working;
    const stale = () => new Error('Zmieniono wizytę. Otwórz ponownie jej aktualny zapis w Historii wizyt.');
    if (!active(id) || !scope.growthReview || !scope.snapshotId || scope.visitConflict ||
        scope.mode === 'browse' || !mayLeaveLabResults()) throw stale();
    const {snapshotId,visitId,revision,contentDigest,vault} = scope;
    const currentVisit = () => working === scope && visible() && w.VildaGrowthMode?.pro() &&
      scope.snapshotId === snapshotId && scope.visitId === visitId && scope.revision === revision &&
      scope.contentDigest === contentDigest && !saving && !recording && !trashChange &&
      !restoringIntent && canSave(id) && mayLeaveLabResults();
    const allowed = () => !loading && currentVisit();
    if (!allowed()) throw stale();
    const review = await vault.getGrowthReview(id,snapshotId,{isCurrent:allowed});
    const digest = await contentDigest;
    if (allowed() && !review && scope.growthSettled) return {items:[], current:allowed, async submit() {
      const decision = w.VildaSaveStatusIndicator?.getCurrentDecision?.();
      const live = w.VildaDataImportExport.captureVisitArchiveSubmission(id,visitId);
      if (!allowed()) throw stale();
      if (!live || !decision?.ready || decision.state !== 'saved') {
        throw new Error('Te pomiary nie wymagają już sprawdzenia, ale formularz zawiera zmiany. Porównaj je z zapisaną wizytą i otwórz ją ponownie.');
      }
      const exact = () => currentVisit() && live.isCurrent();
      const saved = (await vault.getPatientVisits(id)).find(item => item.snapshotId === snapshotId &&
        item.visitId === visitId && item.rev === revision && !item.payload?.growthHistoryReviewRequired);
      if (!saved || !exact() || hasVisitConflict(saved)) throw stale();
      if (!await loadVisit(id,'edit',saved,exact,() => current(scope) && selected() === id && w.VildaGrowthMode?.pro())) throw stale();
      return true;
    }};
    if (!allowed() || !review?.items?.length || review.ref.snapshotId !== snapshotId ||
        review.ref.revision !== revision || review.ref.visitId !== visitId ||
        !digest || review.ref.contentDigest !== digest) throw stale();
    return {items:review.items, current:allowed, async submit(choices) {
      if (!allowed()) throw stale();
      const live = w.VildaDataImportExport.captureVisitArchiveSubmission(id,visitId);
      // The independent intake calculator can finish rendering a derived
      // estimate after the edit opened. Compare every input, including PAL
      // and the full history, and also require the native saved-state proof.
      const original = scope.openedForm?.correctionPreview();
      const currentForm = live?.correctionPreview();
      if (original?.intake && currentForm?.intake) {
        if (Object.hasOwn(original.intake,'estKcalPerDay')) currentForm.intake.estKcalPerDay = original.intake.estKcalPerDay;
        else delete currentForm.intake.estKcalPerDay;
      }
      const decision = w.VildaSaveStatusIndicator?.getCurrentDecision?.();
      if (!live || !decision?.ready || decision.state !== 'saved' || !scope.openedForm?.matches(currentForm)) {
        throw new Error('Formularz zawiera zmiany. Przed rozstrzygnięciem porównaj je z zapisaną wizytą.');
      }
      const exact = () => allowed() && live.isCurrent();
      const result = await vault.resolveGrowthHistory(id,review.ref,choices,{isCurrent:exact});
      if (!exact()) return false;
      const saved = (await vault.getPatientVisits(id)).find(item =>
        item.snapshotId === snapshotId && item.visitId === visitId &&
        item.rev === result?.visitRevision && !item.payload?.growthHistoryReviewRequired);
      if (!saved || !exact() || hasVisitConflict(saved)) return false;
      return loadVisit(id,'edit',saved,() => currentVisit() && live.isCurrent(),
        () => current(scope) && selected() === id && w.VildaGrowthMode?.pro());
    }};
  }

  // P-GABINET-OTWARCIE-KARTY: opening a chart applies the saved record twice
  // (the accepted load, then the native Restore). Every model setter inside
  // either synchronous pass used to rebuild the result cards and the summary,
  // each with a forced layout. Present each completed pass once, exactly like
  // the main-session restore (VildaHtml.withResultRefreshBatch). Calculations,
  // models, events and both passes keep their order; nothing outlives the pass.
  function presentOnce(callback) {
    const html = w.VildaHtml;
    if (!html || typeof html.withResultRefreshBatch !== 'function') return callback();
    let completed = false, value;
    try {
      return html.withResultRefreshBatch(() => { value = callback(); completed = true; return value; });
    } catch (error) {
      // A card renderer failing after the pass completed only affects that
      // card. It must not turn the completed load or restore into a refusal.
      if (!completed) throw error;
      try { w.vildaLogSwallowedCatch?.('vilda_home_encounter.js', error, {helper: 'presentOnce'}); } catch (_) {}
      return value;
    }
  }

  // P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): choosing another
  // person while a new or edited visit is open always asks to end that visit, in
  // one dialog. Ending a saved visit writes nothing: the next load replaces the
  // working visit, exactly as finishing would. Unsaved changes keep the existing
  // „Zapisz i wczytaj” save path. Read-only browsing switches without a question.
  function dateText(iso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('.') : '';
  }
  function ageText(dobISO) {
    const dob = w.VildaDobAge, age = dob?.ageFromDobISO?.(dobISO);
    return age && typeof dob.describeAgeLabel === 'function' ? dob.describeAgeLabel(age) : '';
  }
  function birthLine(dobISO, extra) {
    return [dateText(dobISO) && 'ur. ' + dateText(dobISO), extra].filter(Boolean).join(' · ');
  }
  function openVisitScope(targetId) {
    const scope = working;
    return scope && scope.patientId !== targetId && ['new', 'edit'].includes(scope.mode) && active(scope.patientId) ? scope : null;
  }
  function returnToVisit() {
    try {
      const shell = w.frameElement?.classList.contains('app-pane') ? w.parent?.VildaShell : null;
      const viaShell = shell && shell.getCurrentRoute?.() !== 'start' ? shell.captureVisitReturn?.() : null;
      const visit = viaShell || w.VildaHomeGabinet?.captureVisitReturn?.({fromTool: true});
      return visit?.open?.() === true;
    } catch (_) { return false; }
  }
  async function describeVisitSwitch(targetId, options = {}) {
    const scope = openVisitScope(targetId || null);
    if (!scope) return null;
    const {mode, visitId} = scope;
    const isCurrent = () => working === scope && active(scope.patientId) && scope.mode === mode && scope.visitId === visitId;
    const identity = w.VildaHomePatient?.getPatientPresentation?.(scope.patientId);
    let target = options.target || null;
    if (!target) {
      let header;
      try { header = targetId ? (await scope.vault.getPatient(targetId))?.header || null : null; } catch (_) { header = null; }
      if (!isCurrent()) return null;
      target = {name: [header?.firstName, header?.lastName].filter(Boolean).join(' ') || header?.name || 'Wybrany pacjent',
        meta: birthLine(header?.dobISO, ageText(header?.dobISO)), note: options.intent === 'new' ? 'Nowa wizyta' : ''};
    }
    // Start's unsaved state as the question about this visit is asked. A discard
    // answered there applies only while Start still holds exactly this content.
    let asked;
    try { asked = w.VildaSaveStatusIndicator?.getCurrentDecision?.() || null; } catch (_) { asked = null; }
    const askedScope = asked?.ready === true ? asked.scope : null;
    const descriptor = Object.freeze({
      patientId: scope.patientId, visitId, mode,
      draft: mode === 'new' && !scope.snapshotId,
      current: {name: identity?.displayName || scope.patientName || 'Otwarta wizyta',
        meta: birthLine(identity?.dobISO, scope.dateCertain && dateText(scope.date) ? 'wizyta ' + dateText(scope.date) : '')},
      target, isCurrent,
      onReturn() {
        try { options.onReturn?.(); } catch (_) {}
        w.setTimeout(returnToVisit, 0);
      },
      // The pane that asked records that the clinician discarded what its
      // question named: unsaved changes (changes) and an unsaved Klirens (clcr).
      confirmDiscard(shown) {
        if (isCurrent() && askedScope) {
          switchDiscards.set(descriptor, Object.freeze({changes: shown?.changes === true, clcr: shown?.clcr === true, scope: askedScope}));
        }
      }
    });
    return descriptor;
  }
  // P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-08): Start honours the
  // answer given in the pane that asked, for the same patient, the same visit and
  // the same unsaved content. A discard there discards here as well; anything
  // that question did not name is still guarded by Start's own one.
  const switchDiscards = new WeakMap();
  function discardedInSwitch(confirmed) {
    const shown = switchDiscards.get(confirmed), status = w.VildaSaveStatusIndicator;
    if (!shown || typeof status?.isSameDecisionContent !== 'function') return false;
    let decision;
    try { decision = status.getCurrentDecision() || null; } catch (_) { decision = null; }
    if (decision?.ready !== true) return false;
    const named = decision.state === 'dirty' ? shown.changes : decision.state === 'saved' && shown.clcr;
    try { return named && status.isSameDecisionContent(shown.scope) === true; } catch (_) { return false; }
  }
  async function guardLeave(modalOwner, patientId, transition, choice) {
    const guard = w.VildaUnsavedGuard;
    if (!guard || typeof guard.run !== 'function') return false;
    if (d.querySelector('.vug-backdrop, .vug[role="dialog"]')) return false;
    // A pane that already ended this visit (the shell's source-pane question)
    // passes its own confirmation. A discard answered there needs no second
    // question; unsaved changes that question did not name are still guarded.
    const confirmed = transition?.visitEnd;
    const ended = !!confirmed && typeof confirmed.isCurrent === 'function' && confirmed.isCurrent() &&
      confirmed.patientId === working?.patientId && confirmed.visitId === working?.visitId;
    if (ended && discardedInSwitch(confirmed)) return true;
    const openVisit = ended ? null : await describeVisitSwitch(patientId, {intent: choice, onReturn: transition?.onVisitReturn});
    if (d.querySelector('.vug-backdrop, .vug[role="dialog"]')) return false;
    return new Promise(resolve => {
      guard.run({reason: 'load', modalOwner, openVisit, onProceed: () => resolve(true), onCancel: () => resolve(false)});
    });
  }

  // P-PRO-HISTORY: discarding data of another plan also closes the card. An action
  // that then does not finish must not end without a word.
  function planDraft() {
    return w.VildaPersistence?.isGrowthSessionBlocked?.() === true &&
      w.VildaSaveStatusIndicator?.getCurrentDecision?.()?.planConflict !== 'empty';
  }
  function noticeDiscarded(scope, choice) {
    if (!current(scope) || selected()) return false;
    w.alert(choice === 'restore' ? 'Dane odrzucono. Wybierz pacjenta ponownie.' : 'Dane odrzucono. Wybierz wizytę ponownie.');
    return true;
  }

  // The native loader supplies an operation-bound presentation and the original
  // form actions. A pick from another native tool can only open the saved data.
  function consumeChoice(detail, newVisit, restore, isCurrent, abandon) {
    let request = choiceRequest;
    if (request) {
      if (request.detail !== detail) return false;
    } else {
      if (loading || saving || trashChange || detail?.source !== 'pick' || selected() !== detail.patientId) return false;
      const scope = owner(detail.patientId);
      if (!scope || !isCurrent()) return false;
      request = {scope, choice: 'restore',
        valid: () => !choiceRequest && !loading && !saving && !trashChange,
        finish(ok) {
          if (ok && current(scope) && selected() === scope.patientId) {
            w.sessionStorage.removeItem(historicalFlag);
            notify();
          }
        }};
    }
    request.received = true;
    let waitingSince;
    const run = () => {
      try {
        if (!request.valid() || !current(request.scope) || !isCurrent()) {
          abandon(); request.finish(false); return;
        }
        // Applying a full record can occupy the event loop. Only time spent
        // waiting on unfinished restores counts against their timeout.
        if (w.VildaDobAge?.restorePending() || Number(w.__vildaLoadInFlightUntil) > Date.now()) {
          waitingSince ??= Date.now();
          if (Date.now() - waitingSince >= 12000) {
            abandon(); request.finish(false); return;
          }
          w.setTimeout(run, 25); return;
        }
        // Only the restore of the saved form is batched; a new visit keeps
        // its own immediate presentation and load-choice announcements.
        const ok = (request.choice === 'new' ? newVisit() : presentOnce(restore)) === true;
        if (!ok) abandon();
        request.finish(ok);
      } catch (_) { abandon(); request.finish(false); }
    };
    w.setTimeout(run, 0);
    return true;
  }

  function mayLeaveLabResults() {
    return w.parent?.VildaShell?.canReplaceLabOwner?.() !== false;
  }
  function load(patientId, choice = 'restore', snapshot, isCurrent, onApply, options = {}) {
    // After finishing in DocPro, Start may still show the older version of
    // the same form. Only the private target passed through that handoff can
    // use the submitting pane's confirmation in place of Start's leave dialog.
    const handoff = docProFinish;
    const confirmed = handoff && choice === 'restore' && handoff.row === snapshot && handoff.patientId === patientId
      ? handoff.current : null;
    return loadVisit(patientId, choice, snapshot, confirmed, isCurrent,
      {onApply, visitEnd: options?.visitEnd || null, onVisitReturn: options?.onVisitReturn});
  }
  // The vault retains the identity of a patient whose last visit is in the
  // bin. Its storage marker is never a visit or part of a new clinical record.
  async function identityRow(scope) {
    const row = await scope.vault.getLatestSnapshot(scope.patientId);
    if (!row?.snapshotId || row.payload?._visitPatientIdentityOnly !== true || row.payload.visit != null) return null;
    const payload = {...row.payload};
    delete payload._visitPatientIdentityOnly;
    return {...row, patientId: scope.patientId, payload, identitySource: row.payload};
  }
  function profileDraft(payload, data) {
    return w.VildaVisitContext.profileDraft(payload, data);
  }
  async function loadVisit(patientId, choice, snapshot, afterOwnSave, isCurrent = () => true, transition) {
    if (!patientId || loading || saving || (trashChange && transition?.trashChange !== trashChange) ||
        !isCurrent() || !['new','restore','edit'].includes(choice)) return false;
    if (!mayLeaveLabResults()) { transition?.onCancel?.(); return false; }
    const scope = owner(patientId), api = w.VildaDataImportExport;
    if (!scope || !api || !w.VildaVisitContext) return false;
    const token = api.captureAcceptedPatientLoad({patientId});
    if (!token) return false;
    const allowed = () => isCurrent() && current(scope) && loading === scope && api.isAcceptedPatientLoadCurrent(token);
    const blocked = planDraft();
    let discarded = false;
    loading = scope; notify();
    try {
      if (!(afterOwnSave ? afterOwnSave() : await guardLeave(transition?.modalOwner, patientId, transition, choice))) {
        transition?.onCancel?.();
        return false;
      }
      discarded = blocked && !planDraft();
      if (!allowed()) return false;
      // Taken before the versions are read, so that no change saved later counts as already seen.
      const openedAtISO = new Date().toISOString();
      const rows = await scope.vault.getPatientVisits(patientId);
      if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
      const model = w.VildaHomeVisitComparisonModel;
      const identityOnly = rows.length === 0 && !snapshot && choice !== 'edit';
      let row = identityOnly ? await identityRow(scope) : model.latest(patientId, rows);
      if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
      if (choice === 'edit' || snapshot) {
        if (!snapshot) return false;
        row = rows.find(item => item.patientId === patientId && item.snapshotId === snapshot.snapshotId &&
          item.visitId === snapshot.visitId && item.rev === snapshot.rev);
      }
      if (!row || (!identityOnly && (row.payload?.visit?.patientId !== patientId || row.payload.visit.visitId !== row.visitId))) return false;
      if (choice === 'new' && hasVisitConflict(row)) return rejectSource(transition);
      if (choice === 'new' && row.payload?.growthHistoryReviewRequired) {
        transition?.onCancel?.();
        w.VildaDymek?.pokaz('Przed przeniesieniem pomiarów do kolejnej wizyty wybierz „Sprawdź pomiary” w poprzedniej wizycie.',{ton:'info',czas:6500});
        return false;
      }
      if (choice !== 'restore' && typeof scope.vault.visitContentDigest !== 'function') {
        w.VildaDymek?.pokaz('Odśwież aplikację przed rozpoczęciem edycji wizyty.', {ton:'info'});
        return false;
      }
      if (choice !== 'restore') {
        scope.contentDigest = await scope.vault.visitContentDigest(row.identitySource || row.payload);
        if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
      }
      const visitConflict = choice !== 'new' && hasVisitConflict(row);
      if (choice === 'edit' && visitConflict) {
        const index = await w.VildaHomeVisitHistory?.reviewCorrections?.(row, allowed);
        if (!Number.isInteger(index)) { transition?.onCancel?.(); return false; }
        if (!allowed()) return false;
        const latest = (await scope.vault.getPatientVisits(patientId)).find(item =>
          item.patientId === patientId && item.snapshotId === row.snapshotId && item.visitId === row.visitId && item.rev === row.rev);
        if (!allowed() || !await sameContent(scope, latest) || !allowed()) return false;
        const selected = index === 0 ? row.payload : row.payload._visitCorrection.alternatives[index-1]?.payload;
        if (!selected?.visit || selected.visit.patientId !== patientId || selected.visit.visitId !== row.visitId) return false;
        // The form starts from the elected copy. The commit still compares
        // the complete encrypted record including every candidate shown.
        row = {...row, clinicalDateISO:selected.visit.clinicalDateISO, origin:selected.visit.origin,
          dateSource:selected.visit.dateSource, payload:selected};
      }
      let payload = row.payload;
      scope.growthReview = payload.growthHistoryReviewRequired === true;
      if (payload._visitCorrection) { payload = {...payload}; delete payload._visitCorrection; }
      if (choice === 'new') {
        const record = await scope.vault.getPatient(patientId);
        if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
        if (hasVisitConflict(record?.snapshots?.find(item => item.snapshotId === row.snapshotId))) return rejectSource(transition);
        const profile = record?.profile;
        if (!profile?.data?.user || !profile.revisionId || !['legacy', 'ready'].includes(profile.status)) {
          const message = profile?.status === 'conflict'
            ? 'Kartoteka ma rozbieżne wersje. Sprawdź dane pacjenta przed rozpoczęciem wizyty.'
            : 'Nie można wczytać danych kartoteki. Otwórz ponownie kartę pacjenta.';
          w.VildaDymek?.pokaz(message, {ton: 'info'});
          return false;
        }
        scope.profileRevisionId = profile.revisionId;
        payload = profileDraft(payload, profile.data);
        scope.ageRecalculation = w.VildaVisitContext.ageRecalculation?.(payload);
        const references = w.VildaDsSource;
        let diagnosisCode;
        try {
          diagnosisCode = await references.readDiagnosisCode({vault: scope.vault, patientId, isCurrent: allowed});
        } catch (_) {
          if (allowed()) w.VildaDymek?.pokaz('Nie można potwierdzić siatek dla nowej wizyty. Spróbuj ponownie.', {ton: 'info'});
          return false;
        }
        if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
        references.applyDiagnosisToVisit(payload, diagnosisCode);
      }
      if (choice !== 'restore' && w.VildaDziennikOtylosci?.listaDoZapisu) {
        let data = null;
        // An unreadable journal must not keep the visit closed. Its list is read again before the save (prepareObesityList).
        try {
          // A new visit, or the elected copy of disputed corrections, can hold points missing in the most recently saved list.
          data = await obesityList(scope, allowed, choice === 'new' || visitConflict ? {szkic: row.payload.obesityTherapyPoints} : {});
        } catch (_) { /* The list of the source visit stays. */ }
        if (!allowed() || afterOwnSave && !afterOwnSave()) return false;
        // A copy: at an edit `payload` can still be the archived record itself.
        if (data?.lustro && (choice === 'new' || row.snapshotId === data.najnowsza?.snapshotId)) {
          payload = {...payload, obesityTherapyPoints: data.lustro};
        }
        // P-WIEK-PO-ZMIANIE-DATY: an entry of the journal is a saved record, so its points keep their age.
        const ages = scope.ageRecalculation && w.VildaDobAge?.recalculateObesityPoints?.(payload.obesityTherapyPoints, scope.ageRecalculation, data);
        if (ages) scope.ageRecalculation = ages.summary;
        if (ages?.points) payload = {...payload, obesityTherapyPoints: ages.points};
      }
      // Podczas odczytu sejfu stan wpisów w zachowanej ramce mógł się zmienić.
      if (!mayLeaveLabResults()) { transition?.onCancel?.(); return false; }
      if (transition?.beforeApply) {
        if (!transition.beforeApply()) {
          transition.onCancel?.();
          return false;
        }
        if (!allowed()) return false;
      }
      let finish;
      const done = new Promise(resolve => { finish = resolve; });
      const request = {choice, scope, finish, received: false,
        valid: () => isCurrent() && choiceRequest === request && loading === scope};
      if (choice !== 'restore') scope.draftId = draftId();
      choiceRequest = request;
      let chosen = false;
      try {
        const applied = api.runAcceptedPatientLoad(token, payload, {
          apply(value) {
            // Applying this record can dismiss the native surface that requested
            // it. Retire that surface check only at the accepted-load boundary.
            transition?.onApply?.();
            if (!allowed()) throw new Error('Zmienił się kontekst otwieranej wizyty.');
            scope.identityOnly = identityOnly && choice === 'restore';
            return presentOnce(() => w.applyLoadedData(value));
          },
          publish(authority) {
            request.detail = Object.assign({patientId, savedAtISO: row.savedAtISO, name: payload.name,
              snapshotCount: rows.reduce((count, item) => count + item.revisionCount, 0), source: 'pick'}, authority);
            w.VildaUiIntents?.clear(resumeKind);
            working = null;
            d.dispatchEvent(new w.CustomEvent('vilda:patient-loaded', {detail: request.detail}));
          }
        });
        // The native listener claims the choice synchronously during publish.
        if (!applied || !request.received) return false;
        chosen = await done;
      } finally { if (choiceRequest === request) choiceRequest = null; }
      if (!chosen || !isCurrent() || !current(scope) || selected() !== patientId) return false;
      const visit = w.VildaVisitContext.capture(null, {patientId,readOnly:true});
      const empty = identityOnly && choice === 'restore';
      if (empty ? !!visit : !visit || (choice === 'new' ? visit.visitId === row.visitId : visit.visitId !== row.visitId)) return false;
      if (choice === 'edit') w.sessionStorage.setItem(historicalFlag, '1');
      else w.sessionStorage.removeItem(historicalFlag);
      working = Object.assign(scope, {mode: choice === 'restore' ? 'browse' : choice, visitConflict,
        // When this visit was opened in this tab: shown to the doctor (decyzja C, 2026-12-07) and
        // compared by the vault before the first save (P-BRAMA-WIEK-DZIEN).
        openedAtISO: choice === 'restore' ? null : openedAtISO,
        visitId: visit?.visitId || null, date: choice === 'new' ? visit.clinicalDateISO : row.clinicalDateISO || null,
        snapshotId: choice === 'new' || empty ? null : row.snapshotId,
        patientName: [payload.user?.firstName, payload.user?.lastName].filter(Boolean).join(' ') || payload.name || '',
        savedAtISO: row.savedAtISO || null,
        dateCertain: choice === 'new' || !!model.clinicalDate(row),
        sourceSnapshotId: identityOnly ? null : row.snapshotId, sourceMeasurementDate: model.measurementDate(row),
        sourceDownSyndrome: payload.clinical?.downSyndrome === true,
        sourceDiagnosisCode: w.VildaDsSource?.diagnosisCode?.(payload),
        bisphos: payload.bisphos || null,
        archivedIntake: JSON.stringify((choice === 'new' ? payload : row.payload)?.intake?.history ?? null),
        baseSnapshotId: row.snapshotId, baseRevision: row.rev || 0, baseUpdatedAtISO: row.updatedAtISO || row.savedAtISO || null,
        inheritedIntake: choice === 'new' ? inheritedIntakeRows(payload) : null,
        revision: choice === 'new' || empty ? null : row.rev || 0});
      // Finishing right after opening an old visit is a read-only action even
      // if its legacy archive predates fields populated by the current reader.
      if (choice === 'edit') rememberOpenedForm(working);
      // P-WIEK-PO-ZMIANIE-DATY: the doctor sees which measurements took their age from the chart's date of birth.
      if (scope.ageRecalculation) w.VildaDobAge?.showMeasurementNotice?.(scope.ageRecalculation);
      await rememberEncounter(working);
      return true;
    } catch (_) { return false; }
    finally {
      if (loading === scope) loading = null;
      notify();
      if (discarded) noticeDiscarded(scope, choice);
    }
  }
  function start(patientId, isCurrent, transition) {
    return loadVisit(patientId, 'new', null, null, isCurrent, transition);
  }
  async function editDisplayedVisit(patientId, expected, isCurrent, onCancel) {
    if (!expected || typeof isCurrent !== 'function') return false;
    const original = working;
    const snapshot = {visitId: expected.visitId, snapshotId: expected.snapshotId, rev: expected.revision};
    if (typeof snapshot.visitId !== 'string' || !snapshot.visitId ||
        typeof snapshot.snapshotId !== 'string' || !snapshot.snapshotId ||
        !Number.isInteger(snapshot.rev) || snapshot.rev < 0) return false;
    // The header's ownership outlives the native apply. The displayed browse
    // selection is checked separately, before it is replaced by that apply.
    const owned = () => current(original) && selected() === patientId && isCurrent();
    function displayed() {
      try {
        if (!owned() || working !== original || original.patientId !== patientId || original.mode !== 'browse' ||
            original.visitId !== snapshot.visitId || original.snapshotId !== snapshot.snapshotId || original.revision !== snapshot.rev ||
            saving || recording || choiceRequest || trashChange ||
            !w.VildaDataImportExport?.getSaveReadiness?.().ready || Number(w.__vildaLoadInFlightUntil) > Date.now()) return false;
        const visit = w.VildaVisitContext?.capture(null, {patientId, readOnly: true});
        return visit?.patientId === patientId && visit.visitId === snapshot.visitId;
      } catch (_) { return false; }
    }
    if (loading || !displayed()) return false;
    return loadVisit(patientId, 'edit', snapshot, null, owned, {beforeApply: displayed, onCancel});
  }

  function canSave(patientId) {
    if (trashChange || !active(patientId) || working.mode === 'browse') return false;
    const visit = w.VildaVisitContext.capture(null, {patientId, readOnly: true});
    return !!visit && visit.patientId === patientId && visit.visitId === working.visitId;
  }

  function manualSaveReason(patientId, source = w) {
    if (!active(patientId) || working.mode !== 'new' || working.snapshotId) return null;
    if (working.sourceConflict) return conflictSourceMessage;
    // Selecting New establishes the native reference for the empty form, with
    // this patient's identity and prior history already present. Compare the
    // complete live clinical form, so an edit can consist of more than measures.
    const decision = source.VildaSaveStatusIndicator?.getCurrentDecision();
    // P-PRO-HISTORY: data of another plan never become ready. Waiting would not help.
    if (!decision?.ready) return decision?.planConflict && source.VildaDataImportExport?.saveReadinessMessage?.('growth-plan-changed') ||
      'Poczekaj na wczytanie danych wizyty.';
    return decision.state === 'dirty' || working.refused ? null : 'Uzupełnij dane nowej wizyty przed zapisem.';
  }

  // P-PRO-HISTORY: the form of a visit in edit mode keeps data of another plan, so checking it again cannot help.
  function unconfirmedVisitMessage(api) {
    return api.getSaveReadiness().reason === 'growth-plan-changed' && api.saveReadinessMessage?.('growth-plan-changed') ||
      'Nie można potwierdzić danych tej wizyty. Sprawdź formularz przed kolejną próbą.';
  }

  // Native validation still rejects malformed, negative or zero values. Only
  // an intentionally empty control is optional on a known visit of this owner.
  function optionalField(payload, id, formDocument = d) {
    if (!['height','weight'].includes(id) || !payload || !payload.visit ||
        !active(payload.visit.patientId) || working.mode === 'browse' || payload.visit.visitId !== working.visitId) return false;
    const field = formDocument.getElementById(id);
    return !!field && String(field.value).trim() === '' && !(field.validity && field.validity.badInput);
  }
  function captureReceipt(patientId, visitId, liveSubmission = false) {
    const scope = working;
    if (!canSave(patientId) || scope.visitId !== visitId) return () => false;
    // A live form can be newer than its last successful autosave. Only a
    // later copy (or the next post-save autosave) may follow this receipt.
    if (liveSubmission) scope.nextDraftId = null;
    const {snapshotId, revision, contentDigest, mode} = scope;
    return () => working === scope && canSave(patientId) && scope.visitId === visitId &&
      scope.mode === mode && scope.snapshotId === snapshotId && scope.revision === revision &&
      scope.contentDigest === contentDigest;
  }
  function revisionTarget(payload, review) {
    if (trashChange) throw new Error('Poczekaj na zakończenie zmiany w koszu wizyt.');
    const historical = w.sessionStorage.getItem(historicalFlag) === '1';
    const scope = working;
    const provisional = !!(scope && scope.mode === 'new' && scope.snapshotId);
    if (!historical && !provisional && scope?.mode !== 'edit') return null;
    if (!scope || !active(scope.patientId) || historical !== (scope.mode === 'edit') || !scope.contentDigest) {
      throw new Error('Otwórz ponownie wizytę z historii przed jej zapisaniem.');
    }
    if (!payload || !payload.visit || payload.visit.visitId !== scope.visitId || payload.visit.patientId !== scope.patientId) {
      throw new Error('Formularz nie odpowiada wybranej wizycie.');
    }
    // A snapshot created for an independently stored result is still the open
    // visit. Completing its form updates that exact revision under the vault lock.
    const currentVersion = captureReceipt(scope.patientId, scope.visitId);
    const resolveVisitConflict = !!review && savingRun?.scope === scope && savingRun.review === review;
    if (scope.visitConflict && !resolveVisitConflict) {
      throw new Error('Konflikt korekt. Wróć do Gabinetu i porównaj zapisy przed zatwierdzeniem.');
    }
    return {patientId: scope.patientId, visitId: scope.visitId, snapshotId: scope.snapshotId,
      contentDigest: scope.contentDigest, revision: scope.revision, resolveVisitConflict,
      isCurrent: () => currentVersion() && historical === (w.sessionStorage.getItem(historicalFlag) === '1')};
  }
  // P-BRAMA-MIESIAC: the first save of a new visit names the exact version its
  // form was opened from. The vault skips the P14 content comparison only while
  // that version is still the record head (same snapshotId, rev and change time);
  // any other head, including an in-place correction or a synchronized record
  // with the same rev, is compared as before.
  function sourceVersion(payload) {
    const scope = working;
    if (!scope || scope.mode !== 'new' || scope.snapshotId || !active(scope.patientId)) return null;
    if (w.sessionStorage.getItem(historicalFlag) === '1') return null;
    if (!payload?.visit || payload.visit.visitId !== scope.visitId || payload.visit.patientId !== scope.patientId) return null;
    if (typeof scope.baseSnapshotId !== 'string' || !scope.baseSnapshotId || !Number.isInteger(scope.baseRevision) ||
      typeof scope.baseUpdatedAtISO !== 'string' || !scope.baseUpdatedAtISO) return null;
    return {patientId: scope.patientId, snapshotId: scope.baseSnapshotId, rev: scope.baseRevision,
      updatedAtISO: scope.baseUpdatedAtISO, openedAtISO: scope.openedAtISO || null,
      contentDigest: scope.contentDigest, profileRevisionId:scope.profileRevisionId};
  }
  function getVisitBisphosBaseline(patientId, visitId) {
    if (!active(patientId) || working.mode === 'browse' || working.visitId !== visitId) return undefined;
    return working.bisphos ? {...working.bisphos} : null;
  }
  function saved(patientId, snapshotId, visitId, revision, payload, menuTicket, committedDigest) {
    if (!active(patientId) || !snapshotId || working.visitId !== visitId) return;
    // DocPro can save the visit while the hidden Start still says that it is unsaved.
    clearResumeNotice();
    if (payload?.visit?.visitId === visitId && payload.visit.patientId === patientId) {
      working.bisphos = payload.bisphos || null;
      working.archivedIntake = JSON.stringify(payload.intake?.history ?? null);
    }
    // Only the vault that wrote this version has the proof for its projected
    // payload. DocPro can be in a different frame from this encounter.
    working.contentDigest = payload?.visit?.visitId === visitId && payload.visit.patientId === patientId
      ? committedDigest ?? working.vault.visitContentDigest(payload).catch(() => null) : Promise.resolve(null);
    working.draftId = working.nextDraftId || draftId();
    working.nextDraftId = null;
    working.visitConflict = hasVisitConflict({payload});
    working.growthReview = payload?.growthHistoryReviewRequired === true;
    working.snapshotId = snapshotId;
    delete working.labDraft;
    delete working.firstLabVersion;
    delete working.lastReceipt;
    delete working.lastSubmission;
    delete working.lastArchive;
    delete working.openedForm;
    delete working.opening;
    // A new native save inserts a fresh snapshot at revision zero. Conditional
    // in-place corrections report the actual incremented revision in the receipt.
    working.revision = Number.isInteger(revision) ? revision : 0;
    // Results typed in Jednostki lab. wait for this first save of the same draft (saveRefusal).
    if (working.refused === 'lab' && working.revision === 0) working.firstLabVersion = captureReceipt(patientId, visitId);
    delete working.refused;
    if (menuTicket && savingRun?.menu?.ticket === menuTicket) savingRun.menu.advance();
    working.pendingIntent = rememberEncounter(working);
    notify();
  }
  const blockedDocumentation = Object.freeze({
    blocked: true,
    message: 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.',
    isCurrent: () => false,
    ensureRecorded: () => Promise.resolve(false)
  });
  function prepareLabDraft(patientId, source) {
    if (!active(patientId) || working.mode !== 'new' || working.snapshotId) return true;
    const scope = working;
    scope.labDraft = null;
    if (source !== w && w.parent?.VildaShell?.captureHomeVisitWriter(source)?.home !== w) return false;
    try {
      const read = source.VildaDataImportExport?.captureLabVisitDraft(patientId, scope.visitId);
      if (!read || working !== scope || !active(patientId)) return false;
      scope.labDraft = read;
      return true;
    } catch (_) { return false; }
  }
  function ownsLabDraft(reader) {
    return typeof reader === 'function' && working?.labDraft === reader && active(working.patientId) &&
      working.mode === 'new' && !working.snapshotId && w.parent?.VildaShell?.getCurrentRoute() === 'lab';
  }
  // Capture while the native form still owns the screen. A passive tool may
  // submit this exact archive, but cannot select a patient or supply a payload.
  function captureMenuSave(patientId, source) {
    try {
      if (!canSave(patientId) || recording || saving || loading || restoringIntent) return null;
      const shell = w.parent.VildaShell, scope = working, {visitId, date, mode} = scope;
      const doc = source.document, api = source.VildaDataImportExport, status = source.VildaSaveStatusIndicator;
      if (!shell?.isMenuSaveCurrent || source !== w && shell.captureHomeVisitWriter?.(source)?.home !== w) return null;
      const action = api.getHomeVisitSaveAction();
      if (action?.reason || action?.patientId !== patientId || action.visitId !== visitId ||
          !api.prepareWorkingVisitIntake(patientId, visitId)) return null;
      const decision = status.getCurrentDecision();
      if (!decision.ready || !['dirty', 'saved'].includes(decision.state)) return null;
      // Lab can edit the shared assessment through either clinical pane.
      // Its publisher is the owner of the observation, even while hidden.
      const assessments = [...new Set([source, w])].map(view => {
        const state = view.VildaPubertyAssessmentState, version = state?.getActivityRevision();
        return () => view.VildaPubertyAssessmentState === state && state?.getActivityRevision() === version;
      });
      let {snapshotId, revision, contentDigest} = scope;
      function isCurrent() {
        return working === scope && canSave(patientId) && scope.mode === mode && scope.date === date &&
          scope.visitId === visitId && scope.snapshotId === snapshotId && scope.revision === revision && scope.contentDigest === contentDigest &&
          !loading && !restoringIntent && source.document === doc && source.VildaDataImportExport === api &&
          source.VildaSaveStatusIndicator === status && w.parent.VildaShell === shell &&
          assessments.every(unchanged => unchanged()) && archive.isCurrent();
      }
      async function saveCaptured() {
        if (saving || recording || !menu.current()) return false;
        const ok = await submitVisit(patientId, null, false, menu);
        if (!ok || !menu.receiptCurrent()) return false;
        menu.completed = true;
        return true;
      }
      const ticket = Object.freeze({patientId, visitId, date, isCurrent, save: saveCaptured,
        submitting: () => savingRun?.menu === menu && isCurrent()});
      const archive = api.captureVisitArchiveSubmission(patientId, visitId, ticket);
      if (!archive?.save || !isCurrent()) return null;
      const menu = {ticket, source, archive, submitted: decision.scope, completed: false,
        current: () => isCurrent() && shell.isMenuSaveCurrent?.(ticket),
        receiptCurrent: () => isCurrent() && shell.isMenuReceiptCurrent?.(ticket),
        // Only a verified native receipt from this submission can advance
        // its version. A separate write (including a lab draft) retires it.
        advance() { ({snapshotId, revision, contentDigest} = scope); }};
      return ticket;
    } catch (_) { return null; }
  }
  // Tylko potwierdzony pierwszy zapis z Lab może nadać wersję temu
  // samemu szkicowi również dla drugiej zakładki. Każda późniejsza
  // korekta wygasza to potwierdzenie, także przy powrocie do Lab.
  function captureLabVersion(patientId, visitId) {
    const scope = working, version = captureReceipt(patientId, visitId);
    if (!version() || scope.mode !== 'new' || scope.snapshotId) return version;
    return () => version() || scope.firstLabVersion?.() === true;
  }
  function captureBinding(patientId, options = {}) {
    if (!active(patientId) || working.mode === 'browse' || loading || saving || trashChange) return null;
    const scope = working, visitId = scope.visitId, date = scope.date;
    if (!date) return null;
    const writer = options.sourceWindow && w.parent?.VildaShell?.captureHomeVisitWriter(options.sourceWindow);
    if (options.sourceWindow && (!writer || writer.home !== w)) return null;
    const sameVisit = () => canSave(patientId) && working === scope && scope.visitId === visitId &&
      scope.date === date && (!writer || writer.isCurrent()) && (!options.isCurrent || options.isCurrent());
    // Zapis z menu może zmienić wersję bez wyjścia z Lab.
    const version = options.lab && captureLabVersion(patientId, visitId);
    const isCurrent = () => sameVisit() && (!version || version());
    if (!isCurrent()) return null;
    return Object.freeze({
      visitContext: Object.freeze({version: 1, visitId, clinicalDateISO: date}), isCurrent,
      ensureRecorded: async () => {
        if (!isCurrent()) return false;
        const guard = options.lab && !scope.snapshotId ? sameVisit : isCurrent;
        return await ensureRecorded(patientId, visitId, writer, options.lab ? guard : null) && isCurrent();
      }
    });
  }
  function captureDocumentationBinding(patientId, options) {
    if (!patientId || selected() !== patientId) return null;
    const item = state(patientId);
    if (item.mode === 'browse' && !item.requiresLatest && !item.busy) return null;
    return captureBinding(patientId, options) || blockedDocumentation;
  }
  function correctionMessage(visit) {
    const day = visit.date?.split('-').reverse().join('.');
    const label = visit.dateCertain && day ? 'wizyty z ' + day :
      day ? 'zapisu z ' + day + ' (data wizyty nieustalona)' : 'zapisu bez ustalonej daty wizyty';
    return 'Zapisano korektę ' + label + (visit.patientName ? ' · ' + visit.patientName : '') + '.';
  }
  function hasResumedVisit(patientId) {
    return active(patientId) && working.resumed === true && working.mode !== 'browse' && canSave(patientId);
  }
  function currentCorrectionMessage(patientId) {
    return active(patientId) && working.mode === 'edit' ? correctionMessage(working) : null;
  }
  function verified(scope, receipt) {
    return active(scope.patientId) && working === scope && receipt && receipt.saved === true &&
      receipt.referenceVerified === true && receipt.patientId === scope.patientId && !!receipt.snapshotId &&
      receipt.snapshotId === scope.snapshotId;
  }
  // P-BRAMA-WIEK-DZIEN: the measurements were changed elsewhere, so this first save needs a
  // decision in the form of the visit. The typed results or entry stay where they are until then,
  // and the visit can be saved from its form even if nothing else was entered in it.
  function saveRefusal(lab) {
    const why = 'pomiary lub leczenie tego pacjenta zmieniono w innym oknie, na innym urządzeniu albo przez synchronizację. ';
    const error = new Error(lab
      ? 'Wyników nie zapisano, bo ' + why + 'Kliknij „Wróć do wizyty”, a potem „Zapisz zmiany”. Następnie wróć tutaj i zapisz wyniki jeszcze raz.'
      : 'Wpisu nie zapisano, bo ' + why + 'Zapisz najpierw wizytę w jej formularzu, a potem dodaj wpis jeszcze raz.');
    error.forUser = true;
    return error;
  }
  async function ensureRecorded(patientId, visitId, writer, labCurrent) {
    if (!active(patientId) || working.mode === 'browse' || working.visitId !== visitId || loading || saving || trashChange) return false;
    const scope = working;
    const canRecord = () => active(patientId) && working === scope && (!writer || writer.isCurrent()) && (!labCurrent || labCurrent());
    if (!canRecord()) return false;
    async function outcome(operation) {
      const recorded = await operation.promise;
      if (operation.refused && canRecord()) throw saveRefusal(!!labCurrent);
      return recorded;
    }
    if (recording) return recording.scope === scope && await outcome(recording) && canRecord();
    if (scope.snapshotId) {
      const rows = await scope.vault.getPatientVisits(patientId);
      const row = rows.find(item => item.patientId === patientId && item.visitId === visitId &&
        item.snapshotId === scope.snapshotId && item.rev === scope.revision);
      return canRecord() && await sameContent(scope, row) && canRecord() &&
        row.snapshotId === scope.snapshotId && row.rev === scope.revision;
    }
    // A patient-level artifact may commit independently of the main form. Save
    // its encounter first, in the native encrypted store, only on submission.
    const source = writer ? writer.win : w;
    const submitted = source.VildaSaveStatusIndicator.getCurrentDecision();
    let options = {};
    if (labCurrent) {
      const draft = scope.labDraft;
      if (!draft) return false;
      options = {collectUserData: draft, documentSubmissionCurrent: () => canRecord() && scope.labDraft === draft};
    }
    const operation = {scope};
    operation.promise = Promise.resolve().then(() => canRecord() && source.VildaDataImportExport.saveUserDataWithReceipt(options)).then(async receipt => {
      if (receipt?.reason === 'measurements-changed' && canRecord()) {
        operation.refused = true;
        scope.refused = labCurrent ? 'lab' : scope.refused || 'entry';
        notify();
      }
      if (!canRecord() || !verified(scope, receipt)) return false;
      scope.lastReceipt = receipt;
      scope.lastSubmission = labCurrent ? null : submitted.scope;
      // Do not release the dependent document while F5 would still see the
      // previous encrypted intent. Recheck the exact receipt after encryption.
      const currentVersion = captureReceipt(patientId, visitId);
      if (labCurrent && scope.revision === 0) scope.firstLabVersion = currentVersion;
      await scope.pendingIntent;
      return canRecord() && currentVersion() && verified(scope, receipt);
    }).catch(() => false);
    recording = operation;
    try { return await outcome(operation); }
    finally { if (recording === operation) recording = null; }
  }
  async function showFinishedDocProVisit(scope, writer, receipt, submitted, savedRow, archive, matchesSaved) {
    const patientId = scope.patientId;
    // A new interaction with Start during the asynchronous return must
    // keep the doctor's form. No other caller receives this row object.
    let interrupted = false;
    const interrupt = event => { if (event.isTrusted) interrupted = true; };
    const handoff = {patientId, row: savedRow, current: () => !interrupted && docProFinish === handoff &&
      current(scope) && active(patientId) && working.visitId === savedRow.visitId &&
      working.snapshotId === savedRow.snapshotId && working.revision === savedRow.rev &&
      !w.VildaHomePatientNative?.hasOpenInlineEditor()};
    docProFinish = handoff;
    const inputs = ['pointerdown', 'keydown', 'input', 'change'];
    for (const type of inputs) d.addEventListener(type, interrupt, true);
    try {
      return await writer.showSavedHistory(receipt, submitted, savedRow, archive.isCurrent, matchesSaved);
    } finally {
      for (const type of inputs) d.removeEventListener(type, interrupt, true);
      if (docProFinish === handoff) docProFinish = null;
    }
  }
  const pendingTimeline = reason => reason === 'dob-restore-pending' || reason === 'intake-restore-pending';
  function waitForCheckpointTimeline(source, current) {
    const doc = source.document;
    return new Promise(resolve => {
      const readinessEvents = ['vilda:dob-restored','vilda:intake-restore-readiness'];
      const interactions = ['pointerdown','keydown','beforeinput','input','change'];
      const timeout = w.setTimeout(() => done(false), 5000);
      function done(ready) {
        w.clearTimeout(timeout);
        for (const name of readinessEvents) doc.removeEventListener(name, check);
        for (const name of interactions) doc.removeEventListener(name, interrupt, true);
        resolve(ready);
      }
      function check() {
        const state = source.VildaDataImportExport.getSaveReadiness();
        if (!current()) done(false);
        else if (!pendingTimeline(state.reason)) done(state.ready);
      }
      function interrupt(event) { if (event.isTrusted) done(false); }
      for (const name of readinessEvents) doc.addEventListener(name, check);
      for (const name of interactions) doc.addEventListener(name, interrupt, true);
      check();
    });
  }
  function waitForDocProMeasurements(source, pending, currentWriter) {
    const doc = source.document;
    return new Promise(resolve => {
      // Let the mirror finish both events and queue its native calculation.
      // No polling, direct edits in Start or repeated writes to the vault.
      let checkTimer, notice;
      const progress = w.setTimeout(() => {
        if (currentWriter()) notice = source.VildaDymek?.pokaz('Aktualizuję pomiary…', {ton:'info'});
      }, 250);
      const deadline = w.setTimeout(check, 2500, true);
      function done(message) {
        for (const timer of [deadline, progress, checkTimer]) w.clearTimeout(timer);
        d.removeEventListener('change', schedule, true);
        d.removeEventListener('input', schedule, true);
        for (const name of ['beforeinput','input','change']) doc.removeEventListener(name, interrupt, true);
        if (notice?.isConnected) source.VildaDymek.schowaj();
        resolve(message);
      }
      function check(expired = false) {
        try {
          const field = pending.difference();
          if (!field) done('');
          else if (expired) done('Nie udało się uzgodnić pomiarów. Sprawdź ' + field + ' i zapisz ponownie.');
        } catch { done('Sprawdź dane wizyty przed ponownym zapisem.'); }
      }
      function schedule() {
        w.clearTimeout(checkTimer);
        checkTimer = w.setTimeout(check, 0);
      }
      function interrupt(event) {
        if (event.isTrusted) done('Dane formularza zmieniły się. Sprawdź je i zapisz ponownie.');
      }
      for (const name of ['beforeinput','input','change']) doc.addEventListener(name, interrupt, true);
      d.addEventListener('input', schedule, true);
      d.addEventListener('change', schedule, true);
    });
  }
  function save(patientId, sourceWindow) { return submitVisit(patientId, sourceWindow, false); }
  function finish(patientId, sourceWindow) { return submitVisit(patientId, sourceWindow, true); }
  async function submitVisit(patientId, sourceWindow, finishVisit, menu = null) {
    // P-ZAKONCZ-W-TRAKCIE-ZAPISU: the Karta GH saves the open visit shortly after a changed treatment point. The header
    // disables „Zakończ wizytę” only on its next frame, so a click can still arrive while that save writes. Finishing
    // then waits for the save of this same visit and continues, as it does for a recording in progress, instead of
    // ending without effect and without a message. Another finish in progress still refuses the second one.
    if (finishVisit && !mayLeaveLabResults()) return false;
    const pending = savingRun;
    if (finishVisit && pending && !pending.finish && saving === pending.scope && working === pending.scope && active(patientId)) {
      finishWaiting = pending; notify();
      try { await pending.done; } finally { if (finishWaiting === pending) finishWaiting = null; }
    }
    // P-OTYLOSC-KONTYNUACJA: „Usuń”, „Cofnij” and „Przywróć” of a treatment entry write to the journal without a window and,
    // in a new visit, save it first. Until then the Karta counts as an open form and would refuse this click in silence. When
    // the entry was not written, the Karta says why and the visit stays open.
    const entry = active(patientId) && w.VildaOtyloscKartaUI?.zapisBezOkna?.(patientId);
    if (entry) {
      const visit = working;
      if (!await entry || working !== visit) return false;
    }
    if (!canSave(patientId) || loading || saving) return false;
    // Only the shell can attest the current DocPro pane, its native save API,
    // its visit and both unlocked accounts. Never accept a caller's receipt.
    const shell = w.parent?.VildaShell;
    const writer = menu ? {win: menu.source, isCurrent: menu.current} :
      sourceWindow && shell?.captureHomeVisitWriter(sourceWindow);
    if (sourceWindow && (!writer || writer.home !== w || !writer.isCurrent())) return false;
    const source = writer ? writer.win : w, sourceDocument = source.document;
    if (menu ? !menu.current() : manualSaveReason(patientId, source)) return false;
    const scope = working;
    const onScreen = writer ? writer.isCurrent : w.VildaHomeGabinet.capturePatientScreen(patientId);
    const currentWriter = () => active(patientId) && working === scope && canSave(patientId) && onScreen() &&
      (source !== w || !w.VildaHomePatientNative?.hasOpenInlineEditor());
    function changed() {
      notify();
      if (writer && source !== w && source.document === sourceDocument) sourceDocument.dispatchEvent(new source.CustomEvent('vilda:home-encounter-changed'));
    }
    let ended;
    const run = {scope, menu, finish: finishVisit, done: new Promise(resolve => { ended = resolve; })};
    saving = scope; savingRun = run; changed();
    try {
      if (recording && (recording.scope !== scope || !await recording.promise)) return false;
      if (!currentWriter()) return false;
      // A keyboard save leaves the edited native input focused. Commit its
      // pending change before taking the submission and accepted-load receipts:
      // disabling that field during the subsequent restore would otherwise send
      // a trusted change belonging to the old form to the new load.
      const focused = sourceDocument.activeElement;
      if (!menu && focused?.matches('input, select, textarea') && sourceDocument.getElementById('calcForm')?.contains(focused)) focused.blur();
      if (!currentWriter()) return false;
      const status = source.VildaSaveStatusIndicator;
      const api = source.VildaDataImportExport;
      const previousArchive = scope.lastArchive;
      let waited = false;
      if (finishVisit && previousArchive && verified(scope, scope.lastReceipt) && pendingTimeline(api.getSaveReadiness().reason)) {
        const {snapshotId, revision} = scope;
        const sameCheckpoint = () => currentWriter() && scope.snapshotId === snapshotId && scope.revision === revision;
        if (!(await waitForCheckpointTimeline(source, sameCheckpoint)) || !sameCheckpoint()) {
          if (currentWriter()) source.VildaDymek?.pokaz('Wizyta pozostaje otwarta. Sprawdź aktualne dane przed zakończeniem.', {ton:'info'});
          return false;
        }
        waited = true;
      }
      if (!menu && api.getSaveReadiness().ready) {
        const pending = {};
        if (api.prepareWorkingVisitIntake(patientId, scope.visitId, pending) === false) {
          let message = pending.message || 'Nie udało się potwierdzić historii pomiarów. Sprawdź dane wizyty i zapisz ponownie.';
          if (pending.current) {
            const problem = await waitForDocProMeasurements(source, pending, currentWriter);
            if (!currentWriter()) return false;
            if (!pending.current()) message = 'Dane formularza zmieniły się. Sprawdź je i zapisz ponownie.';
            else if (problem) message = problem;
            else if (api.prepareWorkingVisitIntake(patientId, scope.visitId)) message = '';
          }
          if (message) {
            if (currentWriter()) {
              const notice = source.VildaDymek?.pokaz(message, {ton:'info'});
              if (finishVisit && notice) notice.dataset.visitFinishProblem = 'true';
            }
            return false;
          }
        }
      }
      if (!currentWriter()) return false;
      const listsChange = await prepareObesityList(scope, source, {menu, finishVisit, waited, isCurrent: currentWriter});
      if (!currentWriter()) return false;
      if (menu && !status.isSubmittedFormCurrent(menu.submitted)) return false;
      let archive = menu ? menu.archive : api.captureVisitArchiveSubmission(patientId, scope.visitId);
      if (!archive) {
        source.VildaDymek?.pokaz(unconfirmedVisitMessage(api), {ton:'info'});
        return false;
      }
      let decision = status.getCurrentDecision();
      let receipt = verified(scope, scope.lastReceipt) && status.isSubmittedFormCurrent(scope.lastSubmission) ? scope.lastReceipt : null;
      // Own-save publication can still display Saving after the vault returned
      // its verified revision. The original live submission is usable only in
      // the same pane; the complete archive is checked against the vault below.
      if (!decision.ready && receipt) decision = {ready:true, state:'saved', scope:scope.lastSubmission};
      if (!decision.ready) {
        source.VildaDymek?.pokaz('Trwa przygotowanie danych wizyty. Poczekaj chwilę i spróbuj ponownie.', {ton: 'info'});
        return false;
      }
      let submitted = decision.scope;
      async function findSaved(rows, target) {
        const row = rows.find(item => item.patientId === patientId && item.snapshotId === target.snapshotId &&
          item.visitId === target.visitId && item.rev === target.rev &&
          item.payload?.visit?.visitId === target.visitId && item.payload.visit.patientId === patientId);
        return await sameContent(scope, row) ? row : null;
      }
      let alreadySaved = false;
      if (scope.snapshotId) {
        const target = {visitId: scope.visitId, snapshotId: scope.snapshotId, rev: scope.revision};
        const row = await findSaved(await scope.vault.getPatientVisits(patientId), target);
        if (!currentWriter() || !status.isSubmittedFormCurrent(submitted) || !archive.isCurrent()) {
          // The form changed while the saved revision was read. As after the
          // write below, finishing must say why the visit stays open.
          if (finishVisit && currentWriter()) source.VildaDymek?.pokaz('Wizyta pozostaje otwarta. Sprawdź aktualne zmiany przed zakończeniem.', {ton: 'info'});
          return false;
        }
        if (!row) {
          source.VildaDymek?.pokaz('Zapis wizyty uległ zmianie. Otwórz aktualną wersję z historii przed edycją.', {ton: 'info'});
          return false;
        }
        // A repeated menu action must still revalidate the form and the exact
        // committed revision. It cannot append a second copy of this submission.
        if (menu?.completed) return true;
        const matchesSaved = archive.matches(row.payload);
        if (waited && !matchesSaved && !archive.sameSubmission(previousArchive)) {
          source.VildaDymek?.pokaz('Dane formularza zmieniły się. Sprawdź je przed zakończeniem wizyty.', {ton:'info'});
          return false;
        }
        if (hasVisitConflict(row)) {
          if (writer || menu || !archive.correctionPreview) {
            source.VildaDymek?.pokaz('Konflikt korekt. Wróć do Gabinetu, aby porównać i zatwierdzić dane.', {ton:'info'});
            return false;
          }
          const valid = () => savingRun === run && currentWriter() && status.isSubmittedFormCurrent(submitted);
          const confirmed = await w.VildaHomeVisitHistory?.reviewCorrections?.(row, valid, archive.correctionPreview());
          if (!confirmed || !valid() || !archive.isCurrent()) return false;
          run.review = archive;
        }
        alreadySaved = !run.review && (matchesSaved ||
          (!listsChange && decision.state === 'saved' && (finishVisit || scope.resumed || menu) && archive.sameSubmission(scope.openedForm)));
      } else if (menu) {
        // A changed head can require a conflict dialog in the native editor.
        // A passive tool cannot answer it or repeat a first save after a race.
        const head = await scope.vault.getLatestSnapshot(patientId);
        if (!await sameContent(scope, head) || !currentWriter() || !status.isSubmittedFormCurrent(submitted) || !archive.isCurrent() ||
            !head || head.snapshotId !== scope.baseSnapshotId || (head.rev || 0) !== scope.baseRevision ||
            (head.updatedAtISO || head.savedAtISO) !== scope.baseUpdatedAtISO) return false;
      }
      if (!alreadySaved) {
        receipt = menu ? await menu.archive.save() :
          await source.VildaDataImportExport.saveUserDataWithReceipt(run.review ? {correctionReview:run.review} : {});
        // DocPro can receive its own completed save while PRO is renewing.
        // Any subsequent write or finish still requires the live writer.
        const receiverCurrent = menu ? menu.receiptCurrent : writer?.ownsSubmission ?
          () => active(patientId) && working === scope && canSave(patientId) && writer.ownsSubmission() : currentWriter;
        if (!receiverCurrent() || !verified(scope, receipt)) return false;
        scope.lastReceipt = receipt;
        scope.lastSubmission = submitted;
        scope.lastArchive = archive;
        await scope.pendingIntent;
        if (!receiverCurrent()) return false;
        if (!finishVisit) return true;
      }

      const savedRow = {visitId: scope.visitId, snapshotId: scope.snapshotId, rev: scope.revision};
      const unchanged = () => currentWriter() && scope.snapshotId === savedRow.snapshotId && scope.revision === savedRow.rev &&
        status.isSubmittedFormCurrent(submitted) && archive.isCurrent();
      // The active editor has just displayed the history explicitly accepted
      // in the conflict dialog. Only its own confirmed write can advance the
      // submission, and only if the entire live archive matches the receipt.
      // Status publication may still be pending on the first frame.
      function confirmAcceptedHistory() {
        if (menu || !receipt?.acceptedHistory || scope.snapshotId !== savedRow.snapshotId ||
            scope.revision !== savedRow.rev || !verified(scope, receipt) ||
            scope.lastReceipt !== receipt || !status.isCurrentDecisionOwner(submitted)) return;
        const latest = status.getCurrentDecision();
        if (!latest.ready || latest.state !== 'saved') return;
        const proof = api.getCommittedSaveWitness({patientId, snapshotId: receipt.snapshotId,
          applySequence: api.getApplyLoadedDataSequence()});
        const visit = proof?.payload?.visit;
        if (!visit || visit.visitId !== savedRow.visitId || visit.patientId !== patientId) return;
        const candidate = api.captureVisitArchiveSubmission(patientId, savedRow.visitId);
        if (!candidate?.matches(proof.payload) || !currentWriter() || !status.isCurrentDecisionOwner(submitted)) return;
        submitted = latest.scope;
        archive = candidate;
        scope.lastSubmission = submitted;
        scope.lastArchive = archive;
        return true;
      }
      // Keep edits made while the write was pending. Its next checkpoint will
      // update the same revision, and an older completion cannot finish it.
      if (!alreadySaved) {
        for (let turn = 0; turn < 20 && !unchanged() && currentWriter(); turn++) {
          if (confirmAcceptedHistory()) break;
          await new Promise(resolve => { w.setTimeout(resolve, 50); });
        }
      }
      if (!unchanged()) {
        if (finishVisit && currentWriter()) source.VildaDymek?.pokaz('Wizyta pozostaje otwarta. Sprawdź aktualne zmiany przed zakończeniem.', {ton: 'info'});
        return false;
      }
      const rows = await scope.vault.getPatientVisits(patientId);
      const row = await findSaved(rows, savedRow);
      if (!unchanged()) return false;
      if (!row) {
        source.VildaDymek?.pokaz('Zapis wizyty uległ zmianie. Otwórz aktualną wersję z historii przed edycją.', {ton: 'info'});
        return false;
      }
      if (!finishVisit) return true;

      const model = w.VildaHomeVisitComparisonModel;
      if (!writer && scope.mode === 'new' && model.latest(patientId, rows)?.snapshotId === row.snapshotId) {
        Object.assign(scope, {mode: 'browse', date: row.clinicalDateISO, dateCertain: !!model.clinicalDate(row),
          sourceSnapshotId: row.snapshotId, sourceMeasurementDate: model.measurementDate(row),
          sourceDownSyndrome: row.payload.clinical?.downSyndrome === true,
          sourceDiagnosisCode: w.VildaDsSource?.diagnosisCode?.(row.payload)});
        await rememberEncounter(scope);
      } else {
        saving = null;
        if (writer) {
          if (!await showFinishedDocProVisit(scope, writer, receipt, submitted, savedRow, archive, archive.matches(row.payload))) return false;
        } else {
          const restoreChart = w.VildaSummaryTabs?.captureChartSelection?.();
          if (!await loadVisit(patientId, 'restore', savedRow, unchanged)) return false;
          if (active(patientId) && working.visitId === savedRow.visitId && working.snapshotId === savedRow.snapshotId) restoreChart?.();
        }
      }
      const finished = current(scope) && active(patientId) && working.mode === 'browse' && working.visitId === savedRow.visitId &&
        working.snapshotId === savedRow.snapshotId && working.revision === savedRow.rev;
      if (finished && scope.mode === 'edit' && scope.lastReceipt) w.VildaDymek?.pokaz(correctionMessage(working));
      return finished;
    } finally {
      if (saving === scope) saving = null;
      if (savingRun === run) savingRun = null;
      ended(); changed();
    }
  }
  // Confirmation belongs to this exact consultation, revision and open chart.
  // A later patient or revision must obtain a new confirmation.
  function captureVisitTrash(patientId) {
    if (!active(patientId) || working.mode !== 'edit' || !working.snapshotId) return null;
    const scope = working;
    const screen = w.VildaHomeGabinet.capturePatientScreen(patientId);
    const {visitId, snapshotId, revision, contentDigest, patientName, savedAtISO, date, dateCertain} = scope;
    if (!contentDigest) return null;
    const isCurrent = () => screen() && active(patientId) && working === scope && scope.mode === 'edit' &&
      scope.visitId === visitId && scope.snapshotId === snapshotId && scope.revision === revision &&
      scope.contentDigest === contentDigest;
    if (!isCurrent()) return null;
    return Object.freeze({patientId, visitId, snapshotId, revision, contentDigest, patientName, savedAtISO, date, dateCertain,
      visitConflict:scope.visitConflict, isCurrent,
      moveToTrash() {
        return changeVisitTrash(scope, visitId, isCurrent, screen, 'move', valid =>
          scope.vault.moveVisitToTrash(patientId, visitId, {snapshotId, revision, contentDigest, isCurrent: valid}));
      }});
  }

  async function restoreTrashedVisit(patientId, group, stillOpen) {
    const scope = owner(patientId);
    if (!scope || group?.patientId !== patientId || !group.visitId || !group.trashId || typeof stillOpen !== 'function') return false;
    const {visitId, trashId} = group;
    const prior = working;
    const screen = w.VildaHomeGabinet.capturePatientScreen(patientId);
    const isCurrent = () => screen() && current(scope) && working === prior && stillOpen(), blocked = planDraft();
    if (loading || saving || recording || trashChange || !isCurrent() || !await guardLeave()) return false;
    if (blocked && !planDraft() && noticeDiscarded(scope)) return false;
    return changeVisitTrash(scope, visitId, isCurrent, screen, 'restore', valid =>
      scope.vault.restoreTrashedVisit(patientId, visitId, {trashId, isCurrent: valid}));
  }

  async function changeVisitTrash(scope, visitId, isCurrent, screen, action, commit) {
    if (loading || saving || recording || trashChange || !isCurrent() || !mayLeaveLabResults()) return false;
    // Keep any independently edited note or plan open until it is saved or cancelled.
    if (w.VildaHomePatient?.isInlineOpen() && !w.VildaHomePatient.closeInline(false)) {
      throw new Error('Najpierw zapisz lub zamknij otwarty formularz w Karcie pacjenta.');
    }
    if (!isCurrent()) return false;
    const operation = {}, patientId = scope.patientId;
    const prior = working;
    trashChange = operation; notify();
    try {
      const receipt = await commit(() => trashChange === operation && isCurrent() && mayLeaveLabResults());
      if (receipt?.patientId !== patientId || receipt.visitId !== visitId || !receipt.trashId) {
        throw new Error('Nie udało się potwierdzić zmiany w koszu wizyt.');
      }
      // The committed operation remains successful if its patient or account
      // has since left the screen. Never reselect a patient in that case.
      if (!current(scope) || selected() !== patientId || working !== prior) return true;
      w.VildaUiIntents?.clear(resumeKind);
      working = null;
      w.sessionStorage.setItem(historicalFlag, '1');
      const samePatient = () => trashChange === operation && current(scope) && selected() === patientId;
      const canRefresh = () => samePatient() && screen();
      const loaded = await loadVisit(patientId, 'restore', null, canRefresh, canRefresh, {trashChange: operation});
      if (!samePatient()) return true;
      if (loaded) {
        if (screen()) w.VildaHomeGabinet.openOverview('antro');
      } else if (!working) {
        // The encrypted change is complete. Drop the obsolete form and its
        // session copy rather than leave the deleted patient data on screen.
        const report = screen();
        w.VildaDataImportExport.clearAllData();
        if (report) {
          w.VildaHomeGabinet.showStart();
          w.alert((action === 'move' ? 'Wizyta jest w koszu.' : 'Wizyta została przywrócona.') +
            ' Wybierz pacjenta ponownie, aby wczytać aktualne dane.');
        }
      }
      return true;
    } finally {
      if (trashChange === operation) trashChange = null;
      notify();
    }
  }
  function history(patientId, patientName, initialVisitId = null) {
    const scope = owner(patientId);
    if (!scope || selected() !== patientId || !w.VildaHomeGabinet?.openVisitHistory) return false;
    if (initialVisitId && (!active(patientId) || working.mode !== 'browse' && !working.visitConflict ||
        working.visitId !== initialVisitId || !working.snapshotId || loading || saving)) return false;
    const isCurrent = () => current(scope) && selected() === patientId;
    const options = {
      patientName, initialVisitId, isCurrent,
      async onEdit(row, beforeApply, modalOwner) {
        let declined = false;
        const ok = await loadVisit(patientId, 'edit', row, null, isCurrent, {beforeApply, modalOwner, onCancel: () => { declined = true; }});
        if (!ok && !declined && isCurrent()) w.alert('Nie otwarto wizyty do edycji. Otwórz ponownie historię i wybierz aktualny zapis.');
        return ok;
      },
      async onStart(beforeApply, modalOwner) {
        let declined = false;
        const ok = await start(patientId, isCurrent, {beforeApply, modalOwner, onCancel: () => { declined = true; }});
        if (!ok && !declined && isCurrent()) w.alert('Nie rozpoczęto nowej wizyty. Otwórz ponownie historię i spróbuj ponownie.');
        return ok;
      }
    };
    return w.VildaHomeGabinet.openVisitHistory(patientId, options);
  }
  d.addEventListener('vilda:patient-loaded', event => {
    clearResumeNotice();
    const detail = event.detail;
    if (!detail || detail.source !== 'save' && (!choiceRequest || detail !== choiceRequest.detail)) {
      w.VildaUiIntents?.clear(resumeKind);
      working = null; notify();
    }
  });
  d.addEventListener('vilda:main-session-restored', resumeEncounter);
  d.addEventListener('vilda:initial-main-session-restore-settled', resumeEncounter);
  d.addEventListener('vilda:session-changed', () => {
    if (!pendingResumeNotice?.valid()) clearResumeNotice();
  });
  function resetEncounter() {
    clearResumeNotice();
    w.VildaUiIntents?.clear(resumeKind); working = null; notify();
  }
  w.addEventListener('vilda:user-state-cleared', resetEncounter);
  d.addEventListener('vilda:user-state-cleared', resetEncounter);
  w.VildaHomeEncounter = Object.freeze({load, start, editDisplayedVisit, state, save, finish, automaticDoctorResultsShown, canSave, manualSaveReason, history, guardLeave, describeVisitSwitch, consumeChoice, optionalField, revisionTarget, sourceVersion, saved, getVisitBisphosBaseline, currentCorrectionMessage, prepareLabDraft, ownsLabDraft, hasResumedVisit, captureBinding, captureDocumentationBinding, ensureRecorded,
    captureVisitTrash, restoreTrashedVisit, isIdentityOnly, profileDraft, inheritedIntakeForVisit, archivedIntakeForVisit, captureMenuSave, captureReceipt, captureLabVersion, draftForSession, acceptsSessionDraft,
    growthReviewPending, prepareGrowthReview, applyObesityEntry});
})(window, document);

/* A blank rapid intake belongs to the open account and carries its own visit
 * UUID. The native encrypted patient store is written only on explicit Save. */
(function (w, d) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return;
  const drafts = new WeakMap();
  function clinicalDraft(value) {
    if (w.VildaGrowthHistory?.project) return w.VildaGrowthHistory.project(value);
    return Object.fromEntries(Object.keys(value)
      .filter(key => !/^(?:growthBasic|basicGrowth)/.test(key)).map(key => [key, value[key]]));
  }
  function sexCode(value) { return value === 'K' ? 'F' : ['F', 'M'].includes(value) ? value : ''; }
  function read(visit) {
    const form = w.VildaDataImportExport;
    if (!form.getSaveReadiness().ready) throw new Error('Poczekaj na zakończenie wczytywania formularza.');
    const problem = form.prepareWorkingGrowthSource?.();
    if (problem) throw new Error(problem);
    const current = form.captureCurrentUserDataReadOnly();
    const payload = clinicalDraft(current);
    const imported = form.isCurrentAnonymousFile?.() === true;
    // A typed birth date belongs to this intake; one loaded from a chart does not.
    const chartBirthDate = d.getElementById('dobInput')?.dataset.dobSource === 'record';
    if (payload.patientId || payload.visit?.patientId || !imported && (payload.visit && payload.visit.visitId !== visit.visitId || chartBirthDate)) {
      throw new Error('Otwórz pustą Szybką ścieżkę, aby zapisać nową wizytę.');
    }
    const user = payload.user;
    if (!user?.firstName?.trim() || !user.lastName?.trim()) throw new Error('Wpisz imię i nazwisko pacjenta.');
    if (!Number.isInteger(user.age) || user.age < 0 || user.age > 130 ||
        !Number.isInteger(user.ageMonths ?? 0) || (user.ageMonths ?? 0) < 0 || (user.ageMonths ?? 0) > 11 ||
        !Number.isFinite(user.height) || user.height <= 0 || !Number.isFinite(user.weight) || user.weight <= 0) {
      throw new Error('Sprawdź wiek, masę ciała i wzrost pacjenta.');
    }
    user.firstName = user.firstName.trim(); user.lastName = user.lastName.trim();
    user.sex = sexCode(d.getElementById('sex')?.value);
    const encounter = imported && payload.visit?.origin === 'explicit' ? payload.visit : visit;
    user.measuredAtISO = imported && user.measuredAtISO || encounter.clinicalDateISO;
    payload.name = [user.lastName, user.firstName].join(' ');
    payload.visit = {...encounter, clinicalDateISO:user.measuredAtISO};
    return payload;
  }
  function matches(vault, rows, payload) {
    const key = vault.normalizePatientName, user = payload.user;
    return rows.filter(({header: h}) => h && !h.external && (h.firstName && h.lastName
      ? key(h.firstName) === key(user.firstName) && key(h.lastName) === key(user.lastName)
      : key(h.name) === key(payload.name))).map(({patientId, header, lastSavedAtISO}) => {
      const dobISO = header.dobISO || '', known = dobISO && vault.calcAgeFromDOB(dobISO, payload.visit.clinicalDateISO);
      const sex = sexCode(header.sex), age = known ? known.years : header.age ?? null;
      const ageMonths = known ? known.ageMonths : header.ageMonths ?? null;
      // Dwie pełne daty rozstrzygają niezależnie od zaokrąglonego wieku.
      // Brak daty nadal pozwala sprawdzić zgodność ręcznie wpisanego wieku.
      const differentBirth = user.dobISO && dobISO && user.dobISO !== dobISO;
      const mismatch = Boolean(differentBirth || (sex && user.sex !== sex) || (known && !user.dobISO &&
        (age !== user.age || (age < 18 || user.ageMonths > 0) && ageMonths !== (user.ageMonths || 0))));
      return {patientId, name: header.name, dobISO, age, ageMonths, sex, mismatch, revisionId:header.profileCard?.revisionId,
        ...(differentBirth ? {conflict:'data urodzenia', enteredDobISO:user.dobISO} : {}),
        shortId: vault.shortHashOfPatientId(patientId), lastSavedAtISO};
    });
  }
  // Whole years/months describe an interval of possible birthdays. Check
  // overlap on the actual measurement days, even for a backdated import.
  // Never infer or store a birth date from either age. A legacy record's
  // save time is not a measurement day.
  function possibleBirthdays(user, day) {
    if (!Number.isInteger(user.age) || !day) return null;
    const [year, month, date] = day.split('-').map(Number);
    const months = user.age * 12 + (user.ageMonths || 0);
    const precision = Number.isInteger(user.ageMonths) && (user.age < 18 || user.ageMonths > 0) ? 1 : 12;
    function minus(count) {
      const last = new Date(Date.UTC(year, month - count, 0)).getUTCDate();
      return Date.UTC(year, month - count - 1, Math.min(date, last));
    }
    return {after:minus(months + precision), through:minus(months)};
  }
  function incompatibleAge(vault, source, previous, payload) {
    const user = payload.user, day = payload.visit.clinicalDateISO;
    if (previous.dobISO) {
      const known = vault.calcAgeFromDOB(previous.dobISO, day);
      return !known || known.years !== user.age;
    }
    if (!Number.isInteger(previous.age)) return false;
    const recorded = w.VildaHomeVisitComparisonModel.clinicalDate(source);
    const prior = possibleBirthdays(previous, recorded), entered = possibleBirthdays(user, day);
    if (!prior || !entered) return previous.age !== user.age;
    if (user.dobISO) {
      const birth = Date.parse(user.dobISO);
      return !(prior.after < birth && birth <= prior.through);
    }
    return prior.after >= entered.through || entered.after >= prior.through;
  }
  function retainPatientFacts(payload, previous, obesityList) {
    if (previous.guardian) payload.guardian = previous.guardian;
    if (previous.clinical) payload.clinical = previous.clinical;
    for (const key of ['perinatal', 'puberty']) {
      if (!payload[key] && previous[key]) payload[key] = previous[key];
    }
    for (const key of ['ghTherapyPoints', 'obesityTherapyPoints', 'bisphosTherapyPoints']) {
      if (payload[key]?.length) continue;
      // P-OTYLOSC-DO-KARTY: the journal's list wins over the copy, also when empty (all entries withdrawn).
      if (key === 'obesityTherapyPoints' && obesityList) payload[key] = obesityList;
      else if (previous[key]?.length) payload[key] = previous[key];
    }
    for (const field of ['motherHeight', 'fatherHeight']) {
      if (payload.advanced && !payload.advanced[field] && previous.advanced?.[field]) {
        payload.advanced[field] = previous.advanced[field];
      }
    }
    // Archive the previous visit's current measurement using the same clinical
    // rules as the native new-visit action, including bone age and GH markers.
    const bone = w.VildaBoneAge, closed = bone.closedVisit(previous);
    w.VildaDataImportExport._ensureCurrentMeasurementInHistory(previous);
    // P-WIEK-KOSTNY-ODCZYT: the same end of the previous visit as in a new visit of the main form. Which rows only copy an
    // undated value was read before this visit joined them.
    const known = w.VildaGrowthMode?.free?.() ? bone.readPayload(previous) : closed, enteredBone = bone.readPayload(payload);
    if (payload.advanced && (known.current || known.last || known.undated)) {
      const rule = w.VildaTempoWzrastania;
      let context = {...enteredBone, version:1, current:enteredBone.current, last:enteredBone.last || known.current || known.last};
      // P-WIEK-KOSTNY-ODCZYT: the list of rows that hold an undated value stays with the patient.
      context = rule?.zachowajBezDaty?.(known, context) || context;
      payload.advanced.boneAgeContext = context;
      payload.advanced.boneAgeYears = bone.currentYearsFor(payload.advanced, payload.user.age * 12 + (payload.user.ageMonths || 0));
      if (!payload.advanced.data) payload.advanced.data = {};
      payload.advanced.data.boneAgeContext = context;
      const latest = context.current || context.last;
      payload.advanced.data.boneAgeMonths = latest ? Math.round(latest.years * 12) : null;
    }
    const prior = previous.advanced?.data?.measurements;
    if (prior?.length) {
      const section = payload.advanced || (payload.advanced = {}), data = section.data || (section.data = {});
      const entered = Array.isArray(data.measurements) ? data.measurements : [];
      const age = row => Number.isFinite(row.ageMonths) ? row.ageMonths : Math.round(row.ageYears * 12);
      // One imported observation can account for at most one archived row.
      // Equal numbers alone must not replace a different day or identity.
      const same = (a, b) => age(a) === age(b) && a.height === b.height && a.weight === b.weight &&
        (a.uid || null) === (b.uid || null) && (a.dateISO || null) === (b.dateISO || null);
      const unmatched = entered.slice();
      data.measurements = entered.concat(prior.filter(row => {
        const index = unmatched.findIndex(item => same(item, row));
        if (index < 0) return true;
        const [item] = unmatched.splice(index, 1), years = bone.currentYearsFor({boneAgeYears:row.boneAgeYears});
        // The same observation without its bone age must not erase the one already in the chart.
        if (years !== null && bone.currentYearsFor({boneAgeYears:item.boneAgeYears}) === null) {
          entered[entered.indexOf(item)] = {...item, boneAgeYears:years};
        }
        return false;
      }));
    }
  }
  async function complete(state, vault, assertCurrent) {
    const {receipt, diagnosis, visitContext} = state.committed;
    assertCurrent();
    if (diagnosis) {
      try {
        receipt.diagnosis = await w.VildaICD10Picker.persistDiagnosis({vault, patientId:receipt.patientId,
          diagnosis, id:'tmt-rapid-' + visitContext.visitId, dateISO:visitContext.clinicalDateISO,
          visitContext, isCurrent:() => { assertCurrent(); return true; }});
      } catch (_) {
        assertCurrent();
        // Retain the native measurement receipt. A retry uses the same visit,
        // patient and note identity even if the first note acknowledgement was lost.
        return {status:'diagnosisPending'};
      }
    }
    assertCurrent();
    const ages = w.VildaDobAge?.measurementNotice?.(state.ageRecalculation), agesText = ages && [ages.info, ages.check].filter(Boolean).join(' ');
    if (agesText) w.VildaDymek?.pokaz(agesText, {ton:'info', czas:9000});
    state.receipt = receipt;
    return receipt;
  }
  async function persist(options, state, vault, assertCurrent) {
    const {visit, choice, diagnosis} = options;
    assertCurrent();
    if (state.committed) return complete(state, vault, assertCurrent);
    if (diagnosis && !w.VildaICD10Picker?.persistDiagnosis) throw new Error('Rozpoznanie nie jest dostępne. Otwórz Szybką ścieżkę ponownie.');
    const payload = read(visit);
    // Resolve identity from a complete decrypted directory. A failed read must
    // never masquerade as zero matching people and create a duplicate.
    const rows = await vault.listPatientDirectory({isCurrent: () => { assertCurrent(); return true; }});
    assertCurrent();
    const candidates = matches(vault, rows, payload);
    const candidate = choice?.patientId && candidates.find(row => row.patientId === choice.patientId);
    const stale = candidate && choice.shown && ['name','dobISO','sex','age','ageMonths','revisionId','lastSavedAtISO']
      .some(field => choice.shown[field] !== candidate[field]);
    if (stale || candidate?.conflict || choice?.patientId && !candidate || candidates.length && !candidate && !choice?.newPatient) return {status:'choose', candidates};
    const rapidVisit = {assertCurrent, explicitNew: choice?.newPatient === true};
    const saveOptions = {rapidVisit, dedup:false, forceNew:!candidate};
    const sourceResolver = w.VildaDsSource;
    let referenceCode = sourceResolver.canonicalDiagnosisCode(diagnosis?.code);
    if (candidate) {
      // The latest write guards this patient record; the latest clinical visit
      // supplies its longitudinal facts even when an older visit was saved later.
      const [latest, visits, record] = await Promise.all([vault.getLatestSnapshot(candidate.patientId),
        vault.getPatientVisits(candidate.patientId), vault.getPatient(candidate.patientId)]);
      assertCurrent();
      if (!latest?.payload || !latest.snapshotId) throw new Error('Kartoteka zmieniła się. Wybierz pacjenta ponownie.');
      const profile = record?.profile;
      if (!profile?.data?.user || !['legacy', 'ready'].includes(profile.status)) {
        throw new Error('Sprawdź aktualne dane kartoteki przed zapisaniem wizyty.');
      }
      const source = w.VildaHomeVisitComparisonModel.latest(candidate.patientId, visits);
      if (visits.length && !source) throw new Error('Nie udało się wskazać aktualnej wizyty pacjenta.');
      const prior = source?.payload || latest.payload;
      if (prior._visitCorrection?.alternatives?.length) {
        throw new Error('Konflikt korekt wizyty. Najpierw porównaj i rozstrzygnij korekty w Gabinecie.');
      }
      // Archiving can mutate nested measurement arrays. Keep the encrypted
      // visit's JSON separate from the draft used to prepare the next visit.
      if (prior?.growthHistoryReviewRequired === true) {
        throw new Error('Najpierw sprawdź wcześniejsze pomiary w Gabinecie.');
      }
      const history = clinicalDraft(prior);
      const inChart = w.VildaHomeEncounter.profileDraft(JSON.parse(JSON.stringify(history)), profile.data);
      // The vault adds the form's date of birth to a chart without one, so the earlier measurements take their age from it.
      // The checks below still compare the form with the chart as it is.
      const aged = !profile.data.user.dobISO && payload.user.dobISO
        ? w.VildaVisitContext.withChartAges?.(JSON.parse(JSON.stringify(history)), payload.user.dobISO) : null;
      const previous = aged ? w.VildaHomeEncounter.profileDraft(aged.payload, profile.data) : inChart;
      state.ageRecalculation = aged ? aged.summary : w.VildaVisitContext.ageRecalculation?.(previous);
      const updated = matches(vault, [{patientId:candidate.patientId,
        header:{...previous.user, name:previous.name, external:record.header?.external}}], payload)[0];
      if (!updated || candidate.dobISO !== updated.dobISO || candidate.sex !== updated.sex ||
          candidate.revisionId && candidate.revisionId !== profile.revisionId) return {status:'choose', candidates};
      const conflict = candidate.sex && payload.user.sex && candidate.sex !== payload.user.sex ? 'płeć' :
        incompatibleAge(vault, source, inChart.user, payload) ? 'wiek' : '';
      if (conflict) {
        candidate.conflict = conflict;
        return {status:'choose', candidates};
      }
      if (candidate.mismatch) return {status:'mismatch', candidate};
      if (candidate.dobISO && !payload.user.dobISO) payload.user.dobISO = candidate.dobISO;
      if (candidate.sex) payload.user.sex = candidate.sex;
      let journal = null;
      if (w.VildaDziennikOtylosci?.listaDoZapisu) {
        // An unreadable journal does not stop the visit: it then keeps the list of the previous one, as before.
        try {
          journal = await w.VildaDziennikOtylosci.listaDoZapisu(candidate.patientId, {vault, szkic: previous.obesityTherapyPoints,
            isCurrent: () => { assertCurrent(); return true; }});
        } catch (_) { /* assertCurrent below repeats the refusal of a changed visit or account. */ }
        assertCurrent();
      }
      const ages = state.ageRecalculation &&
        w.VildaDobAge?.recalculateObesityPoints?.(journal?.lustro || previous.obesityTherapyPoints, state.ageRecalculation, journal);
      if (ages) state.ageRecalculation = ages.summary;
      if (ages?.points && !journal?.lustro) previous.obesityTherapyPoints = ages.points;
      retainPatientFacts(payload, previous, journal?.lustro);
      if (source) {
        rapidVisit.source = {snapshotId:source.snapshotId, revision:source.rev || 0, updatedAtISO:source.updatedAtISO,
          contentDigest:await vault.visitContentDigest(source.payload)};
        assertCurrent();
      }
      // Default anti-clobber uses the technical head. The clinical source above
      // already supplies growth history and previous bone age for this new visit.
      saveOptions.skipAdvancedAntiClobber = true;
      Object.assign(rapidVisit, {patientId:candidate.patientId,snapshotId:latest.snapshotId,revision:latest.rev || 0,
        profileRevisionId:profile.revisionId});
      saveOptions.patientId = candidate.patientId;
      if (!referenceCode) referenceCode = await sourceResolver.readDiagnosisCode({vault, patientId:candidate.patientId,
        isCurrent:() => { assertCurrent(); return true; }});
      // The vault completes a missing profile DOB in the same commit as the visit.
    }
    sourceResolver.applyDiagnosisToVisit(payload, referenceCode);
    assertCurrent();
    const result = await vault.savePatient(payload, saveOptions);
    if (!result?.patientId || !result.snapshotId || candidate && result.patientId !== candidate.patientId) {
      throw new Error('Nie udało się potwierdzić zapisu wizyty.');
    }
    state.committed = {
      receipt:{status:'saved', patientId:result.patientId, snapshotId:result.snapshotId, referenceCode},
      diagnosis:diagnosis && {code:diagnosis.code, name:diagnosis.name},
      visitContext:{version:1, visitId:payload.visit.visitId, clinicalDateISO:payload.visit.clinicalDateISO}
    };
    return complete(state, vault, assertCurrent);
  }
  function save(options) {
    const vault = w.VildaVault, visit = options?.visit, form = w.VildaDataImportExport;
    const importedSequence = form.isCurrentAnonymousFile?.() ? form.getApplyLoadedDataSequence() : null;
    const assertCurrent = () => {
      vault.assertSyncOperationSession(options.session);
      if (importedSequence !== null && (!form.isCurrentAnonymousFile() || form.getApplyLoadedDataSequence() !== importedSequence)) {
        throw new Error('Wczytany plik zmienił się. Sprawdź dane i zapisz ponownie.');
      }
      if (!vault.isUnlocked() || !options.isCurrent() || w.sessionStorage.getItem('vildaCurrentPatientId') ||
        !visit || visit.origin !== 'explicit' || visit.patientId || !visit.visitId) throw new Error('Szybka ścieżka nie jest już aktywna.');
    };
    assertCurrent();
    const state = drafts.get(visit) || {};
    drafts.set(visit, state);
    if (state.receipt) return Promise.resolve(state.receipt);
    if (!state.pending) {
      // The form can change while the directory or the write lock is pending,
      // even though the same account and an empty chart selection are still active.
      // An accepted file has its own visit and is fenced by its import sequence above.
      const visitId = visit.visitId;
      const assertDraft = () => {
        assertCurrent();
        if (importedSequence === null && (form.isCurrentAnonymousFile?.() || visit.visitId !== visitId ||
            w.VildaVisitContext.capture(null, {patientId:null, readOnly:true})?.visitId !== visitId)) {
          throw new Error('Szybka ścieżka dotyczy już innej wizyty. Sprawdź dane przed zapisem.');
        }
      };
      state.pending = persist(options, state, vault, assertDraft).finally(() => { state.pending = null; });
    }
    return state.pending;
  }
  w.VildaRapidPatientSave = Object.freeze({save});
})(window, document);
