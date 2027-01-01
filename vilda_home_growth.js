/* Opt-in home growth workspace. Existing controls, collectors and engines own
 * clinical facts and calculations. Draft input never reaches those controls.
 * Result views copy only the already-rendered native presentation; no new
 * thresholds, equations, method qualification or trajectory logic live here. */
(function (w) {
  'use strict';
  if (!w || w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true || w.VildaHomeGrowth) return;
  var d = w.document, started = false, card, dialog, draft = null, renderFrame = 0, sequence = 0, readinessTimer, ownerBoundary = 0;
  var rowKeys = new WeakMap(), inputChanges = new WeakMap(), inputInitials = new WeakMap(), historyTemplate;
  var ghView = null, resultView = null, selectedMetric = 'height';
  var fields = [
    ['advMotherHeight', 'Wzrost matki · cm'], ['advFatherHeight', 'Wzrost ojca · cm'],
    ['advBoneAge', 'Wiek kostny tej wizyty · lata'], ['advFamilyDelayedPuberty', 'Rodzinne opóźnienie dojrzewania', 'M'],
    ['advTesticularVolume', 'Objętość jąder · ml', 'M'], ['advGrowthExclusion', 'Czynniki wpływające na wzrastanie', 'M'],
    ['pubertyOnsetAge', 'Wiek początku pokwitania · lata'], ['pubertyMenarcheAge', 'Wiek menarche · lata', 'F'],
    ['pubertyMenarcheHeight', 'Wzrost przy menarche · cm', 'F'], ['pubertyMenarcheBoneAge', 'Wiek kostny przy menarche · lata', 'F'],
    ['pubertyCdgp', 'KOWD · ocena lekarza'], ['pubertyGnrhaStatus', 'Leczenie analogiem GnRH'],
    ['pubertyGnrhaStartAge', 'Wiek rozpoczęcia GnRHa · lata'], ['pubertyGnrhaStopAge', 'Wiek zakończenia GnRHa · lata']
  ];
  var historyFields = [
    ['.adv-age-years', 'Wiek · lata'], ['.adv-age-months', 'Wiek · mies.'],
    ['.adv-height', 'Wzrost · cm'], ['.adv-weight', 'Masa · kg'], ['.adv-bone-age', 'Wiek kostny · lata']
  ];
  var tabs = { analysis: 'Analiza', data: 'Dane i pomiary', methods: 'Prognozy' };
  function el(tag, cls, text) {
    var node = d.createElement(tag); if (cls) node.className = cls;
    if (text != null) node.textContent = text; return node;
  }
  function byId(id) { return d.getElementById(id); }
  function value(id) { var node = byId(id); return node ? node.value : ''; }
  function key(row) { if (!rowKeys.has(row)) rowKeys.set(row, 'row-' + (++sequence)); return rowKeys.get(row); }
  function patientId() { try { return w.sessionStorage.getItem('vildaCurrentPatientId') || null; } catch (_) { return null; } }
  function reviewPending() { return !!w.VildaGrowthHistory?.pending(); }
  function canEdit() {
    try {
      return !!(w.VildaVault && w.VildaVault.isUnlocked() && w.VildaAuthUI && w.VildaAuthUI.isBootReady()
        && w.VildaProAccess && w.VildaProAccess.hasAccess() && !w.__vildaPersistRestoring && !w.__vildaLustroWpis
        && !w.VildaDataImportExport.isMainSessionRestorePending()
        && !(w.VildaPersistence && (typeof w.VildaPersistence.isAutosaveSuppressed === 'function' && w.VildaPersistence.isAutosaveSuppressed()
          || typeof w.VildaPersistence.isClearInProgress === 'function' && w.VildaPersistence.isClearInProgress()))
        && !(Number(w.__vildaPersistClearUntil || 0) > Date.now())
        && !(w.VildaPanelPacjent && w.VildaPanelPacjent.nieaktualny())
        && (ghView || !reviewPending()));
    } catch (_) { return false; }
  }
  function measurementsReadOnly() { return w.VildaHomeGabinet?.visitMeasurementsReadOnly?.() === true; }
  function owner(waitingForImport) {
    if (!canEdit() && !(waitingForImport && w.VildaVault?.isUnlocked() && w.VildaProAccess?.hasAccess()
      && (!w.VildaPanelPacjent || (w.VildaPanelPacjent.wlasciciel() || null) === patientId()))) return null;
    var measured = w.VildaDobAge ? w.VildaDobAge.readMeasuredAtISO() : null;
    return { account: w.VildaVault.getCurrentUser().userId, patient: patientId(),
      load: w.VildaDataImportExport.getApplyLoadedDataSequence(), readOnly: measurementsReadOnly(),
      basics: ['firstName', 'lastName', 'sex', 'age', 'ageMonths', 'ageWeeks', 'dobInput', 'height', 'weight'].map(value),
      visit: w.VildaVisitContext ? w.VildaVisitContext.capture({ user: { measuredAtISO: measured } },
        { patientId: patientId(), readOnly: true }) : null };
  }
  function rows() { return Array.from(byId('advMeasurements').querySelectorAll('.measure-row')); }
  function protectedRow(node) { return !!(node.getAttribute('data-gh-id') || node.getAttribute('data-gh-sync') === 'true'); }
  function emptyHistoryValues(values) {
    return values.every(function (v, i) { return v === '' || i === 1 && v === '0'; });
  }
  function rowValues(node) {
    return historyFields.map(function (entry) { return node.querySelector(entry[0]).value; });
  }
  function historyDraft() {
    return rows().map(function (node) {
      return { key: key(node), node: node, values: rowValues(node), protected: protectedRow(node),
        uid: node.dataset.measurementUid || '', dateISO: node.dataset.measurementDate || '' };
    });
  }
  function draftSignature(values, history) {
    return JSON.stringify([values, history.map(function (r) { return [r.key, r.values, r.dateISO]; })]);
  }
  function snapshot() {
    var scope = owner(); if (!scope) return null;
    return { owner: scope, fields: fields.map(function (entry) { return value(entry[0]); }),
      history: rows().map(function (node) { return { key: key(node), values: rowValues(node),
        attributes: Array.from(node.attributes).filter(function (a) { return /^data-(?:gh|intake|sync|measurement-)/.test(a.name); })
          .map(function (a) { return [a.name, a.value]; }),
        arrow: [!!node.querySelector('.adv-arrow-enable')?.checked, node.querySelector('.adv-arrow-comment')?.value || ''] }; }),
      bone: w.VildaBoneAge ? w.VildaBoneAge.capture() : null,
      puberty: w.VildaPubertyAssessmentState ? w.VildaPubertyAssessmentState.readReadOnly().assessment : null,
      source: d.querySelector('input[name="dataSource"]:checked')?.value,
      birth: w.vildaBirthData || null, gh: w.ghTherapyPoints || null, obesity: w.obesityTherapyPoints || null };
  }
  // Keep the native read-only decision captured by this opening intent.
  // Validation may re-read internally; this scope is never replaced later.
  function openingDecision() {
    try {
      var indicator = w.VildaSaveStatusIndicator;
      if (!indicator || typeof indicator.getCurrentDecision !== 'function') return null;
      var decision = indicator.getCurrentDecision();
      return decision?.ready && decision.scope ? { indicator: indicator, scope: decision.scope } : null;
    } catch (_) { return null; }
  }
  function originalDecisionCurrent(item) {
    try {
      return !!(item.decision && item.decision.indicator === w.VildaSaveStatusIndicator
        && typeof item.decision.indicator.isCurrentDecision === 'function'
        && item.decision.indicator.isCurrentDecision(item.decision.scope) === true);
    } catch (_) { return false; }
  }
  function continueFirstVisit(item, currentOwner) {
    try {
      if (item !== draft || ghView || item.visitContinued || item.boundary !== ownerBoundary
        || !item.visitContext || item.visitContext !== w.VildaVisitContext || !currentOwner?.visit) return false;
      var before = JSON.parse(item.fingerprint);
      if (before.owner?.visit !== null || JSON.stringify(before.owner) !== item.ownerKey) return false;
      var current = snapshot();
      if (!current || JSON.stringify(current.owner) !== JSON.stringify(currentOwner)) return false;
      var visit = current.owner.visit;
      // Compare the complete original snapshot, changing only this one detached
      // comparison field. Native clinical values and metadata remain untouched.
      current.owner.visit = null;
      if (JSON.stringify(current.owner) !== item.ownerKey || JSON.stringify(current) !== item.fingerprint
        || !originalDecisionCurrent(item)) return false;
      if (item.vault !== w.VildaVault || item.boundary !== ownerBoundary) return false;
      if (item.token != null) item.vault.assertSyncOperationSession(item.token);
      if (JSON.stringify(owner()) !== JSON.stringify(currentOwner) || !originalDecisionCurrent(item)) return false;
      current.owner.visit = visit;
      item.ownerKey = JSON.stringify(currentOwner);
      item.fingerprint = JSON.stringify(current);
      item.visitContinued = true;
      return true;
    } catch (_) { return false; }
  }
  function tokenValid(item, waitingForImport) {
    try {
      if (item.vault !== w.VildaVault || item.boundary !== ownerBoundary) return false;
      if (item.token != null) item.vault.assertSyncOperationSession(item.token);
      var currentOwner = owner(waitingForImport);
      return JSON.stringify(currentOwner) === item.ownerKey
        || !waitingForImport && continueFirstVisit(item, currentOwner);
    } catch (_) { return false; }
  }
  function prepareAnonymousApplyVisit(item) {
    try {
      var originalOwner = JSON.parse(item.ownerKey);
      // Never infer a save target from a non-null ambient patient identifier.
      // Existing assigned/legacy visits keep the original fail-closed behavior.
      if (originalOwner.patient !== null || originalOwner.visit !== null || !item.visitContext) return true;
      var api = w.VildaDataImportExport;
      if (item !== draft || item.visitContext !== w.VildaVisitContext
        || !originalDecisionCurrent(item) || !stillOwned()
        || !api || typeof api.captureCurrentUserDataReadOnly !== 'function') return false;
      var payload = api.captureCurrentUserDataReadOnly();
      if (!originalDecisionCurrent(item) || !stillOwned()) return false;
      // Explicit Apply may establish its original unassigned encounter before
      // its own native control notifications. Opening and cancelling never do.
      item.visitContext.capture(payload, { patientId: null });
      return tokenValid(item) && stillOwned();
    } catch (_) { return false; }
  }
  function stillOwned() {
    try { return !!(draft && tokenValid(draft) && JSON.stringify(snapshot()) === draft.fingerprint); }
    catch (_) { return false; }
  }
  function dirty() {
    if (ghView) return ghView.phase === 'edit' && ghInputs() !== ghView.initial;
    return !!(draft && (draft.confirmed.size || draftSignature(draft.values, draft.rows) !== draft.initial));
  }
  function viewOwned() { return ghView ? tokenValid(draft, ghView.phase === 'waiting') : stillOwned(); }
  // Keep the draft and coalesce native view notifications while input is
  // blocked. A notification never captures a click or an Apply operation.
  function observeDraft(update) {
    return function () {
      if (!draft) return;
      if (draft.guard?.pending()) { draft.updates.add(update); return; }
      update();
    };
  }
  function disposeResultView() { if (resultView) resultView.dispose(); resultView = null; }
  function fresh() {
    return !!(w.VildaAdvancedGrowth && !reviewPending() && w.VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  }
  // The epicrisis generator and the report's anonymisation preference keep
  // their native owners. Their controls live in the hidden native report
  // actions, so this view exposes the same actors instead of copying them.
  function epicrisisAvailable() {
    var actions = byId('advReportActions');
    return !!(w.VildaEpicrisisUI && typeof w.VildaEpicrisisUI.show === 'function' && actions && !actions.hidden);
  }
  function reportAnonControl() {
    if (!byId('advReportAnon')) w.VildaAdvancedGrowth?.ensureAdvancedGrowthReportControls?.();
    return byId('advReportAnon');
  }
  function reportAnonymized() { var box = reportAnonControl(); return box ? box.checked : null; }
  function setReportAnonymized(on) {
    var box = reportAnonControl(); if (!box) return null;
    // The native listener stores the device preference, as a physician's click did.
    if (box.checked !== !!on) { box.checked = !!on; box.dispatchEvent(new w.Event('change', { bubbles: true })); }
    return box.checked;
  }
  function syncReportAnon() {
    var state = reportAnonymized();
    d.querySelectorAll('[data-growth-report-anon]').forEach(function (input) {
      input.closest('label').hidden = state === null; input.checked = !!state;
    });
  }
  function number(value) { return typeof value === 'number' && Number.isFinite(value); }
  function format(value) { return number(value) ? value.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : '—'; }
  function close(force, focus, fromHistory) {
    if (!dialog || !dialog.open) return true;
    if (!force && draft?.guard?.pending()) return false;
    if (!force && ghView?.phase === 'waiting' && ghView.savedId) {
      settleGh();
      if (!dialog.open) return true;
      if (ghView?.phase === 'waiting') return false;
    }
    if (!force && dirty() && !w.confirm('Odrzucić niezastosowane dane obliczeń wzrostowych?')) return false;
    draft?.dismissCalendar?.(false);
    disposeResultView(); stopGh();
    var old = draft; draft = null;
    if (old) { old.guard?.dispose(); w.clearInterval(old.timer); old.updates.clear(); }
    dialog.close(); dialog.removeAttribute('aria-modal'); dialog.querySelector('.vhome-dialog-body').replaceChildren();
    if (!fromHistory && old && w.history.state?.vildaHomeDialog === old.historyToken) {
      if (force && !focus) {
        // An identity/restore event can retire this editor after DocPro has
        // opened. Traversing the joint iframe history would undo that route.
        var state = Object.assign({}, w.history.state);
        if (old.parentDialogToken) state.vildaHomeDialog = old.parentDialogToken;
        else delete state.vildaHomeDialog;
        w.history.replaceState(state, '', w.location.href);
      } else {
        w.history.back();
      }
    }
    if (focus || !force) {
      var opener = old?.opener?.isConnected ? old.opener : byId('vhomeGrowthExpand');
      opener.focus({ preventScroll: true });
    }
    return true;
  }
  // Cloning already-rendered native result nodes avoids a second calculation
  // path. Namespace IDs so the canonical renderer never selects a preview node.
  function resultCopy(node) {
    var copy = node.cloneNode(true), idMap = new Map(), nodes = [copy].concat(Array.from(copy.querySelectorAll('*')));
    nodes.forEach(function (item) {
      if (item.id) { var next = 'vhomeGrowthResult-' + (++sequence); idMap.set(item.id, next); item.id = next; }
    });
    nodes.forEach(function (item) {
      ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for'].forEach(function (attr) {
        if (item.hasAttribute(attr)) item.setAttribute(attr, item.getAttribute(attr).split(' ').map(function (id) { return idMap.get(id) || id; }).join(' '));
      });
    });
    return copy;
  }
  function hasConfirmedDownSyndrome() {
    var patient = patientId();
    var source = w.VildaDsSource?.getState?.();
    return !!(patient && source?.patientId === patient && source.status === 'ready' && source.population === 'DS');
  }
  function appendDownSyndromeAnalysis(panel) {
    var api = w.VildaDownSyndrome;
    if (!api?.buildResultsHtml || !hasConfirmedDownSyndrome()) return;
    var result = api.buildResultsHtml();
    var section = el('section', 'vhome-growth-ds');
    var box = el('div', 'result-box');
    w.VildaHtml.setTrustedHtml(box, result.html, { context: 'home-growth:down-syndrome-analysis' });
    if (result.severity) box.classList.add(result.severity === 'danger' ? 'rr-danger' : 'rr-warning');
    section.append(el('h3', '', 'Ocena dla zespołu Downa'), box);
    var native = byId('generateDsCentileChart');
    if (native) {
      var button = el('button', 'vhome-growth-secondary', native.textContent.trim());
      button.type = 'button';
      button.disabled = native.disabled;
      button.addEventListener('click', function () {
        if (stillOwned() && !dirty() && hasConfirmedDownSyndrome() && !native.disabled) native.click();
      });
      section.appendChild(button);
    }
    panel.appendChild(section);
  }
  function sameTrajectory(saved, native) {
    if (!native) return false;
    // The plot uses the original measurements, which can differ even when
    // the rounded values in the two rendered summaries are identical.
    var savedView = saved.getAttribute('data-vhome-trajectory');
    var currentView = native.closest('[data-vhome-trajectory]')?.getAttribute('data-vhome-trajectory');
    if (savedView && currentView) {
      try {
        var savedPoints = JSON.parse(savedView).points, currentPoints = JSON.parse(currentView).points;
        if (savedPoints.length !== currentPoints.length || !savedPoints.every(function (point, index) {
          return ['ageMonths', 'height', 'weight', 'bmi'].every(function (field) { return point[field] === currentPoints[index][field]; });
        })) return false;
      } catch (_) { return false; }
    }
    // Compare the shared renderer's results and context before substituting the
    // form's trajectory. The opening state of the details is a UI preference.
    return ['.vtap-meta', '.vtap-cards', '.vtap-tempo', '.vtap-row', '.vtap-det'].every(function (selector) {
      return saved.querySelector(selector)?.innerHTML === native.querySelector(selector)?.innerHTML;
    });
  }
  function renderResults(tab) {
    var panel = byId('vhomeGrowthPanel-' + tab);
    if (tab === 'methods') panel = panel?.querySelector('[data-growth-results]');
    if (!panel) return;
    disposeResultView(); panel.replaceChildren();
    var hasChanges = dirty(), isFresh = fresh(), native = byId('advResults');
    var saved = tab === 'analysis' && draft.trajectory;
    draft.showingSavedTrajectory = !!(!hasChanges && saved &&
      (!isFresh || !sameTrajectory(saved, native?.querySelector('.adv-growth-result-block--trajectory .vtap'))));
    if (draft.showingSavedTrajectory) {
      panel.appendChild(el('p', 'vhome-dialog-context', 'Trajektoria z zapisanych pomiarów w Karcie pacjenta'));
      resultView = w.VildaHomeGrowthViews?.render({ panel: panel, saved: saved, tab: 'analysis', copy: resultCopy,
        metric: selectedMetric, onMetric: function (name) { selectedMetric = name; } });
      if (resultView) return;
      var report = resultCopy(saved);
      report.hidden = false;
      report.querySelector('.vtap-main').open = true;
      panel.appendChild(report);
      return;
    }
    if (hasChanges || !isFresh) {
      panel.appendChild(el('p', 'vhome-growth-empty', hasChanges
        ? 'Masz niezastosowane dane. Zastosuj je, aby zobaczyć aktualną analizę i prognozy.'
        : 'Uzupełnij bieżący pomiar i dane w zakładce „Dane i pomiary”, aby zobaczyć aktualne wyniki.'));
      if (tab === 'analysis') {
        var clinicalEdited = hasChanges && fields.slice(3).some(function (entry) {
          return (!entry[2] || entry[2] === value('sex')) && draft.values[entry[0]] !== value(entry[0]);
        });
        var action = el('button', 'vhome-a2-link', clinicalEdited ? 'Wróć do wywiadu w Prognozach'
          : hasChanges ? 'Wróć do edycji danych' : 'Przejdź do danych i pomiarów');
        action.type = 'button';
        action.addEventListener('click', function () {
          selectTab(clinicalEdited ? 'methods' : 'data', true);
          var editor = clinicalEdited && dialog.querySelector('[data-growth-forecast-editor] details');
          if (editor) { editor.open = true; editor.querySelector('summary').focus(); }
        });
        panel.appendChild(action);
      }
      if (tab === 'analysis' && !hasChanges) appendDownSyndromeAnalysis(panel);
      return;
    }
    if (w.VildaHomeGrowthViews) {
      resultView = w.VildaHomeGrowthViews.render({ panel: panel, native: native, data: w.advancedGrowthData, tab: tab,
        copy: resultCopy, metric: selectedMetric, onMetric: function (name) { selectedMetric = name; }, onData: function () { selectTab('data', true); } });
      if (resultView) {
        if (tab === 'analysis') appendDownSyndromeAnalysis(panel);
        return;
      }
    }
    if (tab === 'methods') {
      panel.appendChild(el('h3', '', 'Prognozy wzrostu ostatecznego'));
      var methods = native.querySelector('.vgcc');
      if (methods) panel.appendChild(resultCopy(methods));
      else panel.appendChild(el('p', 'vhome-growth-empty', 'Brak wyliczonej prognozy dla bieżących danych.'));
    } else {
      panel.appendChild(el('h3', '', 'Analiza trajektorii'));
      var trajectory = native.querySelector('.adv-growth-result-block--trajectory');
      if (trajectory) {
        panel.appendChild(resultCopy(trajectory));
        if (w.VildaTrajectoryAnalysis) w.VildaTrajectoryAnalysis.wirePanelToggle(panel);
      } else panel.appendChild(el('p', 'vhome-growth-empty', 'Do analizy trajektorii potrzebne są wcześniejsze pomiary.'));
      var potential = el('section', 'vhome-growth-potential');
      potential.appendChild(el('h3', '', 'Tempo i potencjał rodzinny'));
      Array.from(native.children).forEach(function (node) {
        if (node.matches('.vgcc, .adv-growth-result-block--trajectory')) return;
        potential.appendChild(resultCopy(node));
      });
      var gcc = native.querySelector('.vgcc');
      if (gcc) ['.vgcc-mph', '.vgcc-stats', '.vgcc-target'].forEach(function (selector) {
        var item = gcc.querySelector(selector); if (item) potential.appendChild(resultCopy(item));
      });
      panel.appendChild(potential);
      appendDownSyndromeAnalysis(panel);
    }
  }
  function selectTab(tab, focus) {
    if (!draft || !tabs[tab] || draft.guard?.pending()) return;
    if (ghView) return;
    if (!stillOwned()) { close(true); return; }
    if (tab === 'data') {
      disposeResultView();
      draft.showingSavedTrajectory = false;
    }
    draft.tab = tab;
    Object.keys(tabs).forEach(function (name) {
      var button = byId('vhomeGrowthTab-' + name);
      button.setAttribute('aria-selected', String(tab === name)); button.tabIndex = tab === name ? 0 : -1;
      byId('vhomeGrowthPanel-' + name).hidden = tab !== name;
    });
    if (tab !== 'data') renderResults(tab);
    if (focus) byId('vhomeGrowthTab-' + tab).focus({ preventScroll: true });
    dialog.querySelector('.vhome-dialog-body').scrollTop = 0;
    refreshFooter();
  }
  function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
  // K13 (decyzje właściciela K13 1–10 i K13-5 1–4, 21–22.12.2026): poprawka albo usunięcie wiersza obejmuje jedyną kopię
  // tego pomiaru w „Szacowanym spożyciu energii”. Lekarz czyta o tym przed „Zastosuj dane”; sam odczyt niczego nie łączy.
  function correctedMeasurement(row) {
    // Wiek 0 l. 0 mies. to pomiar urodzeniowy; bez wieku jest tylko wiersz z dwoma pustymi polami.
    return row ? [row.values[0] === '' && row.values[1] === '' ? null : 12 * Number(row.values[0]) + Number(row.values[1]),
      Number(row.values[2]), Number(row.values[3]), row.dateISO] : null;
  }
  function measurementAge(values) {
    var months = Math.round(12 * Number(values[0] || 0) + Number(values[1] || 0));
    return Math.floor(months / 12) + ' l. ' + months % 12 + ' mies.';
  }
  function oneDecimal(text) { return Number(text).toFixed(1).replace('.', ','); }
  // Wszystkie ręczne wiersze karty z wartościami po „Zastosuj dane” (null — wiersz usuwany); linie i zapis czytają to samo.
  function historyChanges(item) {
    return rows().filter(function (node) { return !protectedRow(node); }).map(function (node) {
      return [node, correctedMeasurement(item.rows.find(function (row) { return row.node === node; }))];
    });
  }
  // P-TEMPO-GH-KOPIA: wiersz punktu leczenia GH, który jest kopią wiersza historii, to ten sam pomiar. Zostaje w tabeli
  // aplikacji, ale lista go nie powtarza, dopóki jest w niej wiersz historii.
  function listedRows(readings) {
    return draft.rows.filter(function (row) {
      var source = row.node && readings?.get(row.node)?.mirror;
      return !source || !draft.rows.some(function (r) { return r.node === source; });
    });
  }
  function therapyReadings() { return w.VildaBoneAge?.therapyReadings?.(rows()); }
  // Czy punkt GH jest po zmianach szkicu nadal tym samym pomiarem co wiersz: po identyfikatorze albo po samych wartościach.
  function keepsPoint(row, linked) {
    return linked ? !!row.values[2] : row.dateISO === (row.node.dataset.measurementDate || '')
      && rowValues(row.node).slice(0, 4).every(function (v, i) { return v === row.values[i]; });
  }
  // Pole może mieć kilka opisów (podpis, wartość z punktu GH, ostrzeżenie); każdy dochodzi i znika osobno.
  function describe(field, id, shown) {
    var before = field.getAttribute('aria-describedby') || '';
    var after = before.split(' ').filter(function (other) { return other && other !== id; }).concat(shown ? id : []).join(' ');
    if (after === before) return;
    if (after) field.setAttribute('aria-describedby', after); else field.removeAttribute('aria-describedby');
  }
  // Wiek kostny i masa z punktu GH dotyczą pomiaru, który zastosowano. Znikają, gdy szkic podaje własną wartość albo zmienia
  // wiersz, z którym łączą punkt same wartości. Punkt z identyfikatorem wiersza to ten sam pomiar także po poprawce (bez wzrostu — nie).
  function refreshTherapyNotes() {
    dialog.querySelectorAll('[data-growth-therapy-note]').forEach(function (note) {
      var row = draft.rows.find(function (r) { return r.key === note.dataset.growthTherapyNote; }), index = Number(note.dataset.index);
      var field = note.closest('.vhome-growth-entry').querySelector('[data-growth-history-field="' + index + '"]');
      note.hidden = !row || !!row.values[index] || !keepsPoint(row, note.dataset.linked === 'true');
      if (note.hidden) field.removeAttribute('placeholder'); else field.setAttribute('placeholder', note.dataset.value);
      describe(field, note.id, !note.hidden);
    });
  }
  // P-WIEK-KOSTNY-ODCZYT: dwie różne wartości wieku kostnego jednego pomiaru. Które się różnią i która się liczy, mówi
  // study() dla zastosowanych danych. Szkic czyta ta sama reguła (badaniaKostne) z wartościami okna, więc ostrzeżenie znika
  // zaraz po poprawce. To tylko odczyt: niczego nie zmienia, nie zapisuje i nie blokuje.
  function boneYears(text) { var years = Number(String(text).replace(',', '.')); return years > 0 ? years : null; }
  function boneAgeReading() {
    var bone = w.VildaBoneAge, study = reviewPending() ? null : bone?.study?.();
    if (!study || !dirty()) return study || null;
    var points = w.ghTherapyPoints || [], copies = bone.pointCopies(points, rows());
    var pairs = [], at = bone.currentAge(), rule = w.VildaTempoWzrastania, uid = w.VildaDataImportExport?.currentMeasurementUid?.();
    // Te same kroki, które po „Zastosuj dane” wykona formularz (vilda_bone_age.js): najpierw spis kopii wartości bez daty.
    var context = rule.zapamietajKopie(bone.capture(), study.kopie), visit = boneYears(draft.values.advBoneAge);
    if (draft.confirmed.has('visit') || visit !== boneYears(value('advBoneAge')))
      context = rule.zachowajBezDaty(context, Object.assign({}, context, { current: visit && { years: visit, atAgeMonths: at, source: 'measured' } }), uid, uid);
    var measurements = listedRows(therapyReadings()).map(function (row) {
      var values = correctedMeasurement(row), measurement = { rowNode: row.node, uid: row.uid, dateISO: row.dateISO,
        ghId: row.protected ? row.node.getAttribute('data-gh-id') : null,
        ageMonths: values[0], height: values[1], weight: values[2], boneAgeYears: row.values[4] };
      // Liczba wpisana w oknie przy pomiarze jest jego badaniem tak samo jak potwierdzona przyciskiem.
      var before = row.node && rowValues(row.node), after = { years: boneYears(row.values[4]), uid: row.uid, atAgeMonths: values[0] };
      var was = { years: before ? boneYears(before[4]) : null, uid: row.uid, atAgeMonths: before ? 12 * Number(before[0]) + Number(before[1]) : null };
      // Jak w formularzu: tylko zmieniony wiersz.
      if (!row.protected && !(before && [0, 1, 4].every(function (i) { return before[i] === row.values[i]; }))) context = rule.poprawionyPomiar(context, was, after);
      if (draft.confirmed.has(row.key)) context = rule.potwierdzBadanie(context, Object.assign(after, { years: draft.confirmed.get(row.key),
        uid: row.uid || (measurement.ghId ? 'gh-' + measurement.ghId : null) }));
      else if (!row.protected && after.years !== null && after.years !== was.years && after.years !== (row.node ? bone.firstYears(row.node) : null)) context = rule.potwierdzBadanie(context, after);
      copies.forEach(function (node, point) {
        if (node && node === row.node && keepsPoint(row, !!row.uid && point.measurementUid === row.uid)) pairs.push({ punkt: point, pomiar: measurement });
      });
      return measurement;
    });
    return w.VildaTempoWzrastania.badaniaKostne({
      wizyta: { ageMonths: at, height: Number(value('height')), weight: Number(value('weight')),
        dateISO: w.VildaDobAge?.measurementDayForVelocity?.(), uid: uid },
      kontekst: context, pomiary: measurements, punkty: points, pary: pairs
    });
  }
  function boneAgeConflictText(conflict) {
    function list(values) {
      var texts = values.map(function (years) {
        return (Number(years.toFixed(1)) === years ? years.toFixed(1) : String(years)).replace('.', ',') + ' l.';
      });
      return texts.length < 2 ? texts.join('') : texts.slice(0, -1).join(', ') + ' i ' + texts[texts.length - 1];
    }
    if (conflict.liczona == null) return 'Punkty leczenia tego pomiaru mają różny wiek kostny: ' + list(conflict.wPunktach)
      + ' Do czasu poprawy pomiar jest liczony bez wieku kostnego.';
    var visit = conflict.gdzie === 'wizyta', here = visit ? conflict.liczona : conflict.wiersz;
    var other = conflict.wPunktach.filter(function (years) { return years !== here; }), one = other.length === 1;
    if (visit) {
      // Pole ma pierwszeństwo przed wierszem historii tej samej wizyty, a wiersz przed jej punktami leczenia.
      var row = conflict.wiersz != null && conflict.wiersz !== here;
      return (row ? 'Wiersz historii tej wizyty ma wiek kostny ' + list([conflict.wiersz]) : '')
        + (row && other.length ? ', a ' + (one ? 'punkt' : 'punkty') + ' leczenia GH ' + list(other) : '')
        + (row ? '' : (one ? 'Punkt leczenia GH z tej wizyty ma' : 'Punkty leczenia GH z tej wizyty mają') + ' wiek kostny ' + list(other))
        + ' Obliczenia korzystają z ' + (Number(String(draft.values.advBoneAge).replace(',', '.')) === here ? 'wartości z tego pola.' : list([here]) + ' z historii pomiarów.');
    }
    return (one ? 'Dwa różne' : 'Różne') + ' wieki kostne tego pomiaru: tutaj ' + list([here]) + (one ? ', w punkcie' : ', w punktach')
        + ' leczenia GH ' + list(other) + ' Obliczenia korzystają z ' + list([conflict.liczona]) + ' Sprawdź wynik badania i popraw błędną wartość.';
  }
  function refreshBoneAgeConflicts() {
    var notes = dialog.querySelectorAll('[data-growth-bone-conflict]'), texts = new Map(), reading = boneAgeReading();
    refreshBoneAgeConfirmations(reading);
    (reading?.konflikty || []).forEach(function (conflict) {
      var row = conflict.pomiar && draft.rows.find(function (r) { return r.node && r.node === conflict.pomiar.rowNode; });
      if (row || conflict.gdzie === 'wizyta') texts.set(row ? row.key : 'visit', boneAgeConflictText(conflict));
    });
    notes.forEach(function (note) {
      var text = texts.get(note.dataset.growthBoneConflict) || '';
      setText(note, text);
      describe(note.closest('.vhome-growth-entry, label').querySelector('[data-growth-history-field="4"], [data-growth-field]'), note.id, !!text);
    });
  }
  // Wartość przepisana dawniej z wcześniejszego pomiaru: lekarz może wskazać, że badanie jest właśnie z tego. Do
  // „Zastosuj dane” to część szkicu, więc da się ją cofnąć.
  function boneAgeConfirmation(tag, name) {
    var node = el(tag, 'vhome-growth-bone-confirm'), text = el('span'), button = el('button', 'vhome-growth-text-action');
    node.dataset.growthBoneConfirm = name; node.hidden = true;
    text.id = 'vhomeGrowthBoneConfirm-' + name; text.setAttribute('aria-live', 'polite');
    button.type = 'button'; button.setAttribute('aria-describedby', text.id);
    button.addEventListener('click', function () {
      if (!draft || draft.guard?.pending() || measurementsReadOnly()) return;
      if (!draft.confirmed.delete(name)) draft.confirmed.set(name, Number(node.dataset.years));
      refreshFooter();
    });
    node.append(text, d.createTextNode(' '), button);
    return node;
  }
  function refreshBoneAgeConfirmations(reading) {
    var values = new Map(), copied = new Set(), visit = w.VildaBoneAge?.capture?.()?.current;
    if (reading && !measurementsReadOnly()) {
      // Potwierdzenie dotyczy tej liczby przy tym pomiarze: inna liczba albo usunięty wiersz je kończy.
      draft.confirmed.forEach(function (years, name) {
        var row = draft.rows.find(function (r) { return r.key === name; }), own = boneYears(name === 'visit' ? draft.values.advBoneAge : row ? row.values[4] : '');
        // Pusty wiek kostny ma wiersz, przy którym liczbę podaje tylko punkt leczenia GH. Wyczyszczony w szkicu nim nie jest.
        if (own !== years && !(own === null && row && row.node && !rowValues(row.node)[4])) draft.confirmed.delete(name);
        // Bez wieku pomiaru nie ma czego obiecać; wskazanie wraca, gdy wiek jest znów wpisany.
        else if (!row || correctedMeasurement(row)[0] !== null) values.set(name, years);
      });
      reading.doWskazania.forEach(function (item) {
        var row = draft.rows.find(function (r) {
          return r.node && (r.node === item.pomiar.rowNode || item.pomiar.ghId != null && r.node.getAttribute('data-gh-id') === String(item.pomiar.ghId));
        });
        if (row) values.set(row.key, item.lata);
        if (row && item.zPomiaru) copied.add(row.key);
      });
      if (reading.kopiaPola?.zPomiaru) copied.add('visit');
      // Pole tej wizyty pyta, dopóki jego liczba nie jest badaniem także z jej wiersza historii albo punktu leczenia GH.
      if (visit?.source === 'legacy' && boneYears(draft.values.advBoneAge) === visit.years && (draft.confirmed.has('visit') || reading.wizyta?.lata !== visit.years))
        values.set('visit', visit.years);
    }
    dialog.querySelectorAll('[data-growth-bone-confirm]').forEach(function (node) {
      var name = node.dataset.growthBoneConfirm, years = values.get(name), chosen = draft.confirmed.has(name), here = name === 'visit' ? 'tej wizyty' : 'tego pomiaru';
      node.hidden = years == null;
      if (node.hidden) return;
      node.dataset.years = String(years);
      var shown = String(years).replace('.', ',') + ' l.';
      setText(node.querySelector('span'), chosen ? 'Po zastosowaniu danych wiek kostny ' + shown + ' będzie badaniem z ' + here + '.'
        : copied.has(name) ? 'Wiek kostny ' + shown + ' przepisano tu z wcześniejszego pomiaru, więc nie liczy się jako nowe badanie.'
          : 'Wiek kostny ' + shown + ' zapisano tu bez daty badania, dlatego nie wchodzi do prognozy ani do normy tempa.');
      setText(node.querySelector('button'), chosen ? 'Cofnij' : 'To badanie jest z ' + here);
    });
  }
  function boneAgeConflictNote(tag, name) {
    var note = el(tag, 'vhome-growth-bone-conflict');
    note.id = 'vhomeGrowthBoneConflict-' + name; note.dataset.growthBoneConflict = name;
    return note;
  }
  function refreshCopyNotes() {
    var changes = measurementsReadOnly() ? [] : historyChanges(draft), plans = w.vildaPlanGrowthHistoryCopies?.(changes) || [];
    function historyCopy(node) {
      return plans[changes.findIndex(function (change) { return change[0] === node; })]?.kind || 'none';
    }
    draft.rows.forEach(function (row) {
      var tools = dialog.querySelector('[data-growth-row-tools="' + row.key + '"]');
      if (!tools) return;
      var note = tools.querySelector('.vhome-growth-copy-note'), copy = historyCopy(row.node);
      setText(note, copy === 'none' ? '' : copy === 'several'
        ? 'Historia pomiarów ma kilka pomiarów z ' + measurementAge(rowValues(row.node)) + ', więc poprawka obejmie tylko ten wiersz.'
        : 'Poprawka obejmie też ten pomiar w historii pomiarów (Spożycie, wykresy).');
      tools.hidden = !note.textContent && !tools.querySelector('.vhome-growth-row-origin > :not([hidden]), .vhome-growth-bone-confirm:not([hidden])');
    });
    setText(byId('vhomeGrowthCopyStatus'), rows().map(function (node) {
      if (draft.rows.some(function (row) { return row.node === node; })) return '';
      var copy = historyCopy(node), values = rowValues(node);
      if (copy === 'none') return '';
      return copy === 'several'
        ? 'Historia pomiarów ma kilka pomiarów z ' + measurementAge(values) + ', więc usunięcie obejmie tylko ten wiersz.'
        : 'Pomiar ' + oneDecimal(values[2]) + ' cm, ' + oneDecimal(values[3]) + ' kg z ' + measurementAge(values) + ' zniknie też z historii pomiarów.';
    }).filter(Boolean).join(' '));
  }
  function refreshFooter() {
    if (!draft) return;
    var applyButton = dialog.querySelector('.vhome-dialog-apply'), cancelButton = dialog.querySelector('.vhome-dialog-cancel');
    var savedResult = draft.showingSavedTrajectory && draft.tab === 'analysis';
    applyButton.hidden = (measurementsReadOnly() || savedResult) && !ghView;
    refreshTherapyNotes(); refreshBoneAgeConflicts(); refreshCopyNotes();
    if (ghView) {
      setText(applyButton, ghView.phase === 'point' ? 'Przejdź do DocPro' : 'Zapisz punkt leczenia');
      setText(cancelButton, ghView.phase === 'point' ? 'Wróć do pomiarów' : 'Anuluj punkt');
      var nativeSave = ghView.host.querySelector('#ghZWierszaZapisz');
      applyButton.disabled = ghView.phase === 'waiting' || ghView.phase === 'edit' && (!nativeSave || nativeSave.disabled);
      cancelButton.disabled = ghView.phase === 'waiting';
      return;
    }
    cancelButton.disabled = false;
    setText(applyButton, 'Zastosuj dane'); setText(cancelButton, measurementsReadOnly() || savedResult ? 'Zamknij' : 'Anuluj');
    var changed = dirty();
    dialog.querySelector('.vhome-dialog-apply').disabled = !changed;
    setText(byId('vhomeGrowthDraftStatus'), savedResult ? '' : measurementsReadOnly() ? 'Odczyt zapisanych pomiarów.' : changed ? 'Masz niezastosowane dane.' : 'Wspólne pomiary · zmiany pozostają szkicem do zatwierdzenia.');
    dialog.querySelector('.vhome-growth-documents').hidden = savedResult;
    dialog.querySelectorAll('[data-growth-document]').forEach(function (button) {
      button.hidden = savedResult;
      button.disabled = savedResult || changed || !fresh() || button.dataset.growthDocument === 'epicrisis' && !epicrisisAvailable();
    });
    syncReportAnon();
    dialog.querySelectorAll('[data-growth-gh]').forEach(function (button) {
      var row = draft.rows.find(function (r) { return r.key === button.dataset.growthGh; });
      // 5a: powód braku działania (bez otwartej wizyty, niepełny pomiar, zajęty wiek) — dymek przycisku (renderRows).
      button.disabled = changed || !row;
      button.title = changed ? 'Najpierw zastosuj zmiany pomiarów.' : '';
    });
    dialog.querySelectorAll('[data-growth-point-analysis]').forEach(function (button) {
      if (changed && button.getAttribute('aria-expanded') === 'true') closePointAnalysis(button);
      button.disabled = changed;
      button.title = changed ? 'Najpierw zastosuj zmiany pomiarów.' : '';
    });
  }
  function inputCopy(original, labelText, container, initial, onChange, disabled) {
    var label = el('label', '', labelText), control = d.createElement(original.tagName.toLowerCase());
    ['type', 'min', 'max', 'step', 'inputmode', 'placeholder'].forEach(function (attr) {
      if (original.hasAttribute(attr)) control.setAttribute(attr, original.getAttribute(attr));
    });
    if (original.tagName === 'SELECT') Array.from(original.options).forEach(function (choice) {
      var option = el('option', '', choice.textContent); option.value = choice.value; option.disabled = choice.disabled; control.appendChild(option);
    });
    control.disabled = !!disabled || measurementsReadOnly(); control.readOnly = false; control.value = initial;
    control.setAttribute('aria-label', labelText); control.setAttribute('autocomplete', 'off');
    inputChanges.set(control, onChange);
    inputInitials.set(control, initial);
    label.appendChild(control); container.appendChild(label); return label;
  }
  function dataField(entry, container) {
    if (entry[2] && entry[2] !== value('sex')) return;
    var original = byId(entry[0]); if (!original) return;
    var label = inputCopy(original, entry[1], container, draft.values[entry[0]], function (next) { draft.values[entry[0]] = next; });
    label.querySelector('input,select').setAttribute('data-growth-field', entry[0]);
    if (entry[0] === 'advBoneAge') { label.appendChild(boneAgeConflictNote('small', 'visit')); container.appendChild(boneAgeConfirmation('div', 'visit')); }
    var note;
    if (entry[0] === 'advTesticularVolume') note = 'Pomiar dodatkowy u chłopców. Wspiera ocenę profilu opóźnionego dojrzewania KOWD/CDGP i interpretację prognoz wzrostu. Nie zastępuje oceny G Tannera ani rozpoznania lekarza.';
    if (entry[0] === 'advGrowthExclusion') note = 'Choroba przewlekła, zaburzenie endokrynologiczne, zespół genetyczny lub leczenie wpływające na wzrastanie. Informacja służy ocenie zakresu zastosowania metod.';
    if (entry[0] === 'pubertyCdgp') note = byId('pubertyCdgpNote').textContent;
    if (entry[0] === 'advBoneAge') note = byId('advBoneAgeLastInfo')?.textContent || 'Wpisz wynik badania odnoszący się do tej wizyty. Wcześniejszy wynik pozostaje w historii.';
    if (entry[0] === 'advBoneAge' && measurementsReadOnly()) note = note.replace('w Gabinecie, w „Dane i pomiary”', 'po wybraniu „Edytuj wizytę”');
    if (note) { var small = el('small', 'vhome-growth-field-note', note); small.id = 'vhomeGrowthNote-' + entry[0]; if (entry[0] === 'advBoneAge' && byId('advBoneAgeLastInfo')?.classList.contains('adv-bone-age-uncertain')) small.classList.add('vhome-growth-bone-conflict'); label.appendChild(small); label.querySelector('input,select').setAttribute('aria-describedby', small.id); }
  }
  function section(title, parent) { var node = el('section', 'vhome-growth-section'); node.appendChild(el('h3', '', title)); parent.appendChild(node); return node; }
  function renderReportedHistory(refreshNative) {
    var host = dialog?.querySelector('[data-growth-reported-history]');
    if (!host || !draft || ghView || draft.guard?.pending()) return;
    if (!stillOwned()) { close(true); return; }
    var journal = w.VildaDziennikOtylosci, native = w.VildaAdvDziennik, reported = [];
    // The native journal returns a projection only for its currently loaded
    // patient. Refresh its read-only DOM before copying, so an old patient's
    // blocks cannot survive a pending journal load. No calculation or save.
    if (journal?.punktyWczytanego?.() && native?.odswiez) {
      if (refreshNative) native.odswiez();
      if (!stillOwned()) { close(true); return; }
      reported = Array.from(byId('advMeasurements').children).filter(function (node) {
        return node.classList.contains('adv-dz-row');
      });
    }
    host.replaceChildren(); host.hidden = !reported.length;
    if (reported.length) {
      host.append(el('h4', '', 'Pomiary z dokumentacji leczenia'),
        el('p', 'vhome-growth-field-note', 'Tylko do odczytu · zmiany w Karcie pacjenta.'));
      reported.forEach(function (node) { host.appendChild(resultCopy(node)); });
    }
    var count = byId('vhomeGrowthHistoryCount'), patientCount = reported.length ? byId('advHistoryPatient')?.textContent : '';
    var listed = listedRows(therapyReadings()).length;
    if (count) count.textContent = 'Wcześniejsze pomiary: ' + (listed + reported.length)
      + (patientCount ? ' · ' + patientCount : '');
    byId('vhomeGrowthRowsEmpty').hidden = listed > 0 || reported.length > 0;
  }
  function closePointAnalysis(button) {
    var panel = byId(button.getAttribute('aria-controls'));
    panel.hidden = true;
    panel.replaceChildren();
    button.textContent = 'Analiza punktu';
    button.setAttribute('aria-expanded', 'false');
  }
  function appendPointAnalysis(row, actions, cell) {
    var native = row.node?.querySelector('.adv-analyze-btn');
    if (!native || native.parentElement.hidden || native.parentElement.style.display === 'none'
      || typeof w.buildHistoricalPointAnalysis !== 'function' || !w.VildaHtml?.setTrustedHtml) return;

    var button = el('button', 'vhome-growth-text-action', 'Analiza punktu');
    var panel = el('div', 'adv-history-analysis-panel vhome-growth-point-analysis');
    button.type = 'button';
    button.dataset.growthPointAnalysis = '';
    panel.id = 'vhomeGrowthPointAnalysis-' + row.key;
    panel.hidden = true;
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    actions.appendChild(button);
    cell.appendChild(panel);

    button.addEventListener('click', function () {
      if (!panel.hidden) { closePointAnalysis(button); return; }
      if (dirty() || !row.node.isConnected || !draft?.rows.includes(row) || !stillOwned()) return;
      var result = w.buildHistoricalPointAnalysis(row.node);
      if (result) {
        w.VildaHtml.setTrustedHtml(panel, result.html, { context: 'home-growth:point-analysis' });
        panel.querySelector('.adv-copy-analysis-btn')?.addEventListener('click', async function () {
          if (dirty() || !row.node.isConnected || !stillOwned()) return;
          var item = draft, message = 'Skopiowano analizę punktu.';
          try { await w.copyAdvancedGrowthHistoryText(result.text); }
          catch (_) { message = 'Nie udało się skopiować analizy punktu.'; }
          var wait = item.guard?.pending();
          if (wait && !await wait) return;
          if (item === draft && panel.isConnected && stillOwned()) w.showAdvancedGrowthHistoryToast(message);
        });
      } else panel.textContent = 'Brak danych do analizy tego pomiaru.';
      panel.hidden = false;
      button.textContent = 'Ukryj analizę';
      button.setAttribute('aria-expanded', 'true');
    });
  }

  // Only the detached editor owns this date until Apply. The calendar navigates
  // to a likely month, but age alone must never create a measurement day.
  function dayBounds() {
    var dob = w.VildaDobAge, now = dob.localToday(), visit = owner()?.visit?.clinicalDateISO;
    var today = [now.getFullYear(), twoDigits(now.getMonth() + 1), twoDigits(now.getDate())].join('-');
    var birth = dob.readISO() || '';
    return { birth: birth, first: birth || '1900-01-01', last: visit && visit < today ? visit : today };
  }
  function twoDigits(n) { return String(n).padStart(2, '0'); }
  function dayLabel(iso) { return w.VildaDobAge.formatDobDisplay(iso).replaceAll('-', '.'); }
  function ageOnDay(birth, day) {
    return birth && day ? w.VildaDobAge.ageFromDobISO(birth, new Date(day + 'T12:00:00')) : null;
  }
  function calendarIcon(selected) {
    var ns = 'http://www.w3.org/2000/svg', svg = d.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var outline = d.createElementNS(ns, 'rect'), lines = d.createElementNS(ns, 'path');
    outline.setAttribute('x', '3'); outline.setAttribute('y', '5'); outline.setAttribute('rx', '3');
    outline.setAttribute('width', '18'); outline.setAttribute('height', '16');
    lines.setAttribute('d', 'M7.5 3v4m9-4v4M3 10h18' + (selected ? 'M9 15.4l2 2 4-4' : 'M9.3 15.5h5.4M12 12.8v5.4'));
    svg.append(outline, lines); return svg;
  }
  function showCalendar(row, trigger, update) {
    if (!draft || draft.dismissCalendar || draft.guard?.pending() || measurementsReadOnly() || row.protected) return;
    if (!stillOwned()) { close(true); return; }
    var item = draft, bounds = dayBounds(), initial = bounds.last;
    if (bounds.birth && row.values[0] !== '' && row.values[1] !== '') {
      var estimate = new Date(bounds.birth + 'T12:00:00');
      estimate.setMonth(estimate.getMonth() + Number(row.values[0]) * 12 + Number(row.values[1]), 1);
      if (Number.isFinite(estimate.getTime())) initial = estimate.getFullYear() + '-' + twoDigits(estimate.getMonth() + 1) + '-01';
    }
    if (row.dateISO && w.VildaDobAge.parseDobInput(row.dateISO).iso) initial = row.dateISO;
    initial = initial > bounds.last ? bounds.last : initial < bounds.first ? bounds.first : initial;
    var year = Number(initial.slice(0, 4)), month = Number(initial.slice(5, 7));
    var layer = el('div', 'vhome-growth-date-layer'), popup = el('div', 'vhome-growth-calendar');
    popup.setAttribute('role', 'dialog'); popup.setAttribute('aria-modal', 'true');
    popup.setAttribute('aria-label', 'Data pomiaru');
    var top = el('div', 'vhome-growth-month'), grid = el('div', 'vhome-growth-days'), footer = el('div', 'vhome-growth-calendar-footer');
    var siblings = Array.from(dialog.children).filter(function (node) { return !node.inert; });
    function dismiss(focus) {
      if (item.dismissCalendar !== dismiss) return;
      delete item.dismissCalendar;
      dialog.removeEventListener('cancel', cancel, true);
      dialog.removeEventListener('keydown', cancelWithEscape, true);
      layer.remove(); siblings.forEach(function (node) { node.inert = false; });
      if (focus !== false && trigger.isConnected) trigger.focus({ preventScroll: true });
    }
    function cancel(event) { event.preventDefault(); event.stopImmediatePropagation(); dismiss(); }
    function cancelWithEscape(event) { if (event.key === 'Escape') cancel(event); }
    function choose(iso) {
      if (item !== draft || item.guard?.pending() || !item.rows.includes(row) || measurementsReadOnly()) return;
      if (!stillOwned()) { close(true); return; }
      if (iso && (iso < bounds.first || iso > bounds.last || w.VildaDobAge.parseDobInput(iso).iso !== iso)) return;
      var age = ageOnDay(bounds.birth, iso);
      if (age) {
        if (row.values[0] !== '' && (Number(row.values[0]) !== age.years || Number(row.values[1]) !== age.ageMonths)) {
          row.ageNotice = 'Wiek zmienił się z ' + row.values[0] + ' l. ' + (row.values[1] || '0') + ' mies. na ' + w.VildaDobAge.describeAge(age) + '.';
        }
        row.values[0] = String(age.years); row.values[1] = String(age.ageMonths);
      } else row.ageNotice = iso ? 'Brak pełnej daty urodzenia. Wpisz wiek w dniu pomiaru.' : '';
      row.dateISO = iso;
      dismiss(); update(); refreshFooter();
    }
    function button(text, label, action) {
      var node = el('button', '', text); node.type = 'button'; node.setAttribute('aria-label', label);
      node.addEventListener('click', action); return node;
    }
    function selector(label, change) {
      var node = el('select'); node.setAttribute('aria-label', label);
      // The window's capture listener keeps all edits local to this dialog.
      inputChanges.set(node, change); return node;
    }
    var names = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień'];
    var monthSelect = selector('Miesiąc pomiaru', function (next) { month = Number(next); paint(); });
    var yearSelect = selector('Rok pomiaru', function (next) { year = Number(next); paint(); });
    names.forEach(function (name, i) { monthSelect.add(new w.Option(name, String(i + 1))); });
    for (var y = Number(bounds.last.slice(0, 4)); y >= Number(bounds.first.slice(0, 4)); y--) yearSelect.add(new w.Option(String(y), String(y)));
    var previous = button('‹', 'Poprzedni miesiąc', function () { if (--month === 0) { year--; month = 12; } paint(); });
    var next = button('›', 'Następny miesiąc', function () { if (++month === 13) { year++; month = 1; } paint(); });
    function paint() {
      var lo = year === Number(bounds.first.slice(0, 4)) ? Number(bounds.first.slice(5, 7)) : 1;
      var hi = year === Number(bounds.last.slice(0, 4)) ? Number(bounds.last.slice(5, 7)) : 12;
      month = Math.min(hi, Math.max(month, lo));
      Array.from(monthSelect.options).forEach(function (o) { o.disabled = Number(o.value) < lo || Number(o.value) > hi; });
      monthSelect.value = String(month); yearSelect.value = String(year);
      var prefix = year + '-' + twoDigits(month);
      previous.disabled = prefix <= bounds.first.slice(0, 7); next.disabled = prefix >= bounds.last.slice(0, 7);
      grid.replaceChildren();
      ['Pn','Wt','Śr','Cz','Pt','So','Nd'].forEach(function (s) { grid.appendChild(el('span', '', s)); });
      var days = new Date(year, month, 0).getDate();
      var firstWeekday = new Date(year, month - 1, 1).getDay() || 7;
      for (var blank = 1; blank < firstWeekday; blank++) grid.appendChild(el('span'));
      for (let day = 1; day <= days; day++) {
        const iso = prefix + '-' + twoDigits(day);
        var cell = button(String(day), dayLabel(iso), function () { choose(iso); });
        cell.dataset.growthDay = iso;
        cell.disabled = iso < bounds.first || iso > bounds.last;
        cell.setAttribute('aria-pressed', String(row.dateISO === iso));
        grid.appendChild(cell);
      }
    }
    if (row.dateISO) {
      var clear = button('Usuń datę', 'Usuń datę', function () { choose(''); });
      clear.dataset.growthClearDate = ''; footer.appendChild(clear);
    }
    footer.appendChild(button('Anuluj', 'Anuluj wybór daty', cancel));
    layer.addEventListener('click', function (event) { if (event.target === layer) cancel(event); });
    dialog.addEventListener('cancel', cancel, true);
    dialog.addEventListener('keydown', cancelWithEscape, true);
    item.dismissCalendar = dismiss;
    top.append(previous, monthSelect, yearSelect, next);
    popup.append(el('h3', '', 'Data pomiaru'), top, grid, footer);
    layer.appendChild(popup); dialog.appendChild(layer); paint();
    siblings.forEach(function (node) { node.inert = true; });
    (grid.querySelector('[aria-pressed="true"]:enabled') || monthSelect).focus({ preventScroll: true });
  }
  function appendCalendar(row, ageCell, agePair) {
    var heading = el('div', 'vhome-growth-age-heading'), date = el('span', 'vhome-growth-day');
    heading.append(el('span', 'vhome-growth-history-title', 'Wiek'), date); ageCell.prepend(heading);
    var trigger = el('button', 'vhome-growth-calendar-button'), notice = el('span', 'vhome-growth-date-note');
    notice.setAttribute('role', 'status'); ageCell.insertBefore(notice, agePair);
    if (!row.protected && !measurementsReadOnly()) {
      trigger.type = 'button'; trigger.dataset.growthCalendar = ''; trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.addEventListener('click', function () { showCalendar(row, trigger, update); });
      agePair.appendChild(trigger);
    }
    function update() {
      var day = dayLabel(row.dateISO);
      date.textContent = day ? '· ' + day : '';
      trigger.replaceChildren(calendarIcon(day));
      trigger.setAttribute('aria-label', day ? 'Zmień datę pomiaru ' + day : 'Wybierz datę pomiaru');
      trigger.title = trigger.getAttribute('aria-label');
      var calculated = !!day && !!w.VildaDobAge.readISO();
      agePair.querySelectorAll('input').forEach(function (control, i) {
        control.value = row.values[i]; control.readOnly = calculated;
      });
      notice.textContent = row.ageNotice || '';
    }
    update();
  }
  var historyLabelLayout = 'inline';
  function renderRows() {
    var host = byId('vhomeGrowthRows'); host.replaceChildren();
    var table = el('table', 'vhome-growth-table'), head = el('thead'), header = el('tr');
    table.setAttribute('role', 'table');
    table.setAttribute('aria-labelledby', 'vhomeGrowthHistoryTitle');
    ['Wiek · lata / mies.', 'Wzrost · cm', 'Masa · kg', 'Wiek kostny · lata', 'Akcje'].forEach(function (text) {
      var th = el('th', '', text); th.scope = 'col'; header.appendChild(th);
    }); head.appendChild(header); table.appendChild(head); host.appendChild(table);
    if (w.VildaGhPunktZWiersza) w.VildaGhPunktZWiersza.odswiez();
    // Display newest first; retain the canonical array and node order for Apply.
    var readings = therapyReadings(), listed = listedRows(readings);
    // Punkty leczenia, które reprezentuje wiersz historii: ich oznaczenie i Karta stoją przy tym wierszu.
    var copies = w.VildaBoneAge?.rowCopies?.(w.ghTherapyPoints || [], rows()) || new Map();
    var ordered = listed.sort(function (a, b) {
      if (!a.node || !b.node) return a.node ? 1 : b.node ? -1 : 0;
      return (Number(b.values[0]) * 12 + Number(b.values[1])) - (Number(a.values[0]) * 12 + Number(a.values[1]));
    });
    ordered.forEach(function (row) {
      var body = el('tbody', 'vhome-growth-entry'); body.setAttribute('role', 'rowgroup');
      table.appendChild(body);
      var node = el('tr', 'vhome-growth-history-row'); node.dataset.growthRow = row.key;
      node.setAttribute('role', 'row');
      node.dataset.growthSourceIndex = String(draft.rows.indexOf(row));
      var ageCell = el('td', 'vhome-growth-age'), agePair = el('div', 'vhome-growth-age-pair'); ageCell.setAttribute('role', 'cell');
      ageCell.appendChild(agePair); node.appendChild(ageCell);
      historyFields.forEach(function (entry, index) {
        var original = row.node ? row.node.querySelector(entry[0]) : draft.template.querySelector(entry[0]);
        var cell = index < 2 ? agePair : el('td');
        if (index >= 2) { cell.setAttribute('role', 'cell'); node.appendChild(cell); }
        var label = inputCopy(original, entry[1], cell, row.values[index], function (next) { row.values[index] = next; }, row.protected);
        label.classList.add('vhome-growth-history-label');
        // Every row carries its own visible field names and units. The two age
        // controls share the title above their pair, but keep distinct units.
        label.firstChild.remove();
        var caption = el('span', 'vhome-growth-history-caption');
        if (index >= 2) caption.appendChild(el('span', 'vhome-growth-history-title', entry[1].split(' · ')[0]));
        caption.appendChild(el('small', 'vhome-growth-history-unit', index === 1 ? 'miesiące' : entry[1].split(' · ')[1]));
        label.prepend(caption);
        var control = label.querySelector('input'); control.setAttribute('data-growth-history-field', String(index));
        inputInitials.set(control, row.node ? original.value : index === 1 ? '0' : '');
      });
      appendCalendar(row, ageCell, agePair);
      var actions = el('td', 'vhome-growth-row-remove');
      actions.setAttribute('role', 'cell');
      var remove = el('button', 'vhome-growth-remove', '×'); remove.type = 'button'; remove.disabled = row.protected || measurementsReadOnly();
      remove.setAttribute('aria-label', 'Usuń pomiar'); remove.title = row.protected ? 'Punkt leczenia poprawisz w Karcie pacjenta.' : 'Usuń pomiar';
      remove.addEventListener('click', function () { draft.rows = draft.rows.filter(function (item) { return item !== row; }); renderRows(); refreshFooter(); });
      actions.appendChild(remove); node.appendChild(actions); body.appendChild(node);
      var tools = el('tr', 'vhome-growth-row-tools'), cell = el('td'), line = el('div', 'vhome-growth-row-origin'); cell.colSpan = 5;
      tools.setAttribute('role', 'row'); cell.setAttribute('role', 'cell');
      cell.appendChild(line);
      if (row.protected) line.appendChild(el('span', 'vhome-growth-gh-badge',
        row.node.querySelector('.gh-z-wiersza-etykieta')?.textContent || 'Punkt terapii GH'));
      var points = !row.node || row.protected ? [] : Array.from(copies.keys()).filter(function (point) { return copies.get(point) === row.node; });
      if (points.length) cell.insertBefore(boneAgeConflictNote('p', row.key), line);
      if (row.node) cell.insertBefore(boneAgeConfirmation('div', row.key), line);
      points.forEach(function (point) {
        line.appendChild(el('span', 'vhome-growth-gh-badge', w.VildaGhPunktZWiersza?.etykietaWierszaGh?.(point) || 'Punkt terapii GH'));
      });
      if (points.length) [[4, readings.get(row.node).boneAgeYears, 'Wiek kostny z punktu leczenia GH: ', ' (lata)'],
        [3, readings.get(row.node).weight, 'Masa z punktu leczenia GH: ', ' kg']].forEach(function (entry) {
        if (entry[1] == null) return;
        var text = String(entry[1]).replace('.', ','), therapyNote = el('span', 'vhome-growth-gh-badge', entry[2] + text + entry[3]);
        therapyNote.id = 'vhomeGrowthTherapyNote-' + entry[0] + '-' + row.key;
        Object.assign(therapyNote.dataset, { growthTherapyNote: row.key, index: entry[0], value: text,
          linked: points.some(function (point) { return !!row.uid && point.measurementUid === row.uid; }) });
        line.appendChild(therapyNote);
      });
      appendPointAnalysis(row, line, cell);
      var nativeButton = row.node?.querySelector('.gh-z-wiersza-btn');
      // 5a (decyzje E5 7–8, makieta E5-7): punkt leczenia GH — tylko w Karcie pacjenta. Wiersz punktu: „Zobacz w Karcie
      // pacjenta” (Karta na „Punktach leczenia”, wiersz punktu podświetlony); wiersz ręczny: „Dodaj punkt GH w Karcie pacjenta”
      // („Dodaj punkt wsteczny” z pomiarem wiersza) — w otwartej wizycie, u pacjenta z punktami; inaczej nieaktywny z dymkiem.
      // Wiersz, który reprezentuje punkt leczenia, też prowadzi do tego punktu: jego miesiąc jest już zajęty.
      var pointId = row.protected ? row.node.getAttribute('data-gh-id') : points.map(function (point) { return point.id; }).find(Boolean);
      if (row.protected || pointId || nativeButton) {
        var gh = el('button', 'vhome-growth-text-action', row.protected || pointId ? 'Zobacz w Karcie pacjenta' : 'Dodaj punkt GH w Karcie pacjenta');
        gh.type = 'button'; gh.dataset.growthGh = row.key; gh.disabled = dirty();
        if (row.protected || pointId) {
          gh.addEventListener('click', openGhInCard.bind(null, pointId));
          line.appendChild(gh);
        } else {
          var reason = ghRetroReason() || (nativeButton.getAttribute('data-gh-stan') === 'gotowy' ? null
            : nativeButton.getAttribute('data-gh-powod') || 'Uzupełnij wiek, wzrost i masę w tym wierszu.');
          var tip = el('span', 'vhome-growth-tip', reason || ghRetroHint(row));
          var wrap = el('span', 'vhome-growth-tipwrap'); tip.id = 'vhomeGrowthGhTip-' + row.key; tip.setAttribute('role', 'tooltip');
          gh.setAttribute('aria-describedby', tip.id);
          if (reason) gh.setAttribute('aria-disabled', 'true');
          gh.addEventListener('click', function () {
            if (gh.getAttribute('aria-disabled') === 'true') { wrap.classList.toggle('is-tip-open'); return; }
            openGhRetroInCard(row);
          });
          gh.addEventListener('keydown', function (event) { if (event.key === 'Escape' && wrap.classList.contains('is-tip-open')) { event.stopPropagation(); wrap.classList.remove('is-tip-open'); } });
          gh.addEventListener('blur', function () { wrap.classList.remove('is-tip-open'); });
          wrap.append(gh, tip); line.appendChild(wrap);
        }
      }
      // refreshCopyNotes fills this note while the doctor edits the row.
      var note = el('p', 'vhome-growth-copy-note'); note.setAttribute('aria-live', 'polite');
      cell.appendChild(note); tools.dataset.growthRowTools = row.key; tools.hidden = !line.childElementCount;
      if (row.node || line.childElementCount) { tools.appendChild(cell); body.appendChild(tools); }
    });
    byId('vhomeGrowthRowsEmpty').hidden = listed.length > 0; table.hidden = !listed.length;
    renderReportedHistory(true);
  }
  function renderForecastEditor(editor) {
    var details = el('details', 'vhome-growth-fold vhome-growth-clinical');
    details.open = editor.querySelector('details')?.open === true;
    details.appendChild(el('summary', '', 'Dojrzewanie i wywiad'));
    [['Warunki interpretacji', fields.slice(3, 6)], ['Przebieg dojrzewania i leczenie', fields.slice(6)]].forEach(function (group) {
      var section = el('section', 'vhome-growth-clinical-section'), grid = el('div', 'vhome-growth-fields');
      group[1].forEach(function (entry) { dataField(entry, grid); });
      if (!grid.childElementCount) return;
      section.append(el('h4', '', group[0]), grid); details.appendChild(section);
    });
    editor.replaceChildren(details);
  }
  function renderData(panel) {
    var family = section('Dane rodzinne i wiek kostny', panel), familyGrid = el('div', 'vhome-growth-fields vhome-growth-family-fields'); family.appendChild(familyGrid);
    family.classList.add('vhome-growth-family'); fields.slice(0, 3).forEach(function (entry) { dataField(entry, familyGrid); });
    var history = section('Historyczne pomiary', panel); history.classList.add('vhome-growth-history');
    history.dataset.growthLabelLayout = historyLabelLayout;
    var add = el('button', 'vhome-growth-secondary vhome-growth-add', '+ Dodaj pomiar'); add.type = 'button'; add.dataset.growthAdd = '';
    var heading = history.querySelector('h3'), top = el('div', 'vhome-growth-history-heading'), title = el('div', 'vhome-growth-history-heading-title');
    heading.id = 'vhomeGrowthHistoryTitle';
    var count = el('p', 'vhome-growth-history-count'); count.id = 'vhomeGrowthHistoryCount';
    heading.replaceWith(top); title.append(heading, count); top.append(title, add);
    var current = el('p', 'vhome-growth-current-measurement');
    var measurement = [['height', 'cm'], ['weight', 'kg']].map(function (entry) {
      var raw = value(entry[0]); return raw ? raw.replace('.', ',') + ' ' + entry[1] : '';
    }).filter(Boolean).join(' · ');
    current.append(el('strong', '', 'Bieżąca wizyta'), el('span', '', measurement || 'Brak pomiarów'));
    history.appendChild(current);
    var labels = el('label', 'vhome-growth-label-layout', 'Etykiety pól');
    var labelSelect = el('select'); labelSelect.dataset.growthHistoryLabelLayout = '';
    [['stack', 'Pod sobą'], ['inline', 'W jednej linii']].forEach(function (entry) {
      var option = el('option', '', entry[1]); option.value = entry[0]; labelSelect.appendChild(option);
    });
    labelSelect.value = historyLabelLayout; labels.appendChild(labelSelect); history.appendChild(labels);
    var list = el('div', 'vhome-growth-table-wrap'); list.id = 'vhomeGrowthRows'; history.appendChild(list);
    var empty = el('p', 'vhome-growth-empty', 'Brak wcześniejszych pomiarów.'); empty.id = 'vhomeGrowthRowsEmpty'; history.appendChild(empty);
    var reported = el('div', 'vhome-growth-reported-history'); reported.dataset.growthReportedHistory = ''; reported.hidden = true;
    history.appendChild(reported);
    add.disabled = measurementsReadOnly();
    add.addEventListener('click', function () {
      if (draft?.guard?.pending() || measurementsReadOnly()) return;
      if (!stillOwned()) { close(true); return; }
      // The native table starts with an editable placeholder already paired
      // with intake. Reuse that pair when the user adds their first measurement.
      var row = draft.rows.find(function (entry) {
        return entry.node && !entry.protected && entry.key === key(entry.node)
          && emptyHistoryValues(entry.values) && emptyHistoryValues(rowValues(entry.node));
      });
      if (!row) {
        row = { node: null, values: ['', '0', '', '', ''], protected: false, uid: '', dateISO: '' };
        draft.rows.push(row);
      }
      row.key = 'new-' + (++sequence);
      renderRows(); refreshFooter();
      list.querySelector('[data-growth-row="' + row.key + '"] input').focus();
    });
    renderRows();
  }
  function ghInputs() {
    return ghView ? JSON.stringify(Array.from(ghView.host.querySelectorAll('input,select')).map(function (node) {
      return [node.id, node.value, node.type === 'radio' || node.type === 'checkbox' ? node.checked : null];
    })) : '';
  }
  function pointIds() { return (w.ghTherapyPoints || []).map(function (point) { return String(point.id); }); }
  function sameGhList(left, right) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    // GH record serialization is part of the native vault merge contract.
    // Compare it intact; do not reorder records or normalize their fields.
    return JSON.stringify(left) === JSON.stringify(right);
  }
  function ghSessionAcknowledged(item, view) {
    function current() { return draft === item && ghView === view && canEdit() && tokenValid(item); }
    if (!current()) return false;
    var points = w.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null);
    if (!current() || !Array.isArray(points) || !points.some(function (point) { return String(point.id) === view.savedId; })) return false;
    var saved = w.VildaPersistence.readMainSession();
    if (!current()) return false;
    if (sameGhList(saved?.ghTherapyPoints, points)) return true;
    // A native import can finish its rows before its queued session writer.
    // Complete this explicit point-save through that same protected writer;
    // never force it through restore, pause, ownership or carrier refusals.
    var readiness = w.VildaDataImportExport.getSaveReadiness();
    if (!current() || !readiness.ready || w.VildaDataImportExport.isMainSessionAutosavePaused()
      || !sameGhList(w.ghTherapyPoints, points)) return false;
    if (!current()) return false;
    view.saveRefused = w.VildaDataImportExport.saveMainSessionNow() === false;
    if (!current()) return false;
    saved = w.VildaPersistence.readMainSession();
    if (!current()) return false;
    points = w.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null);
    return current() && Array.isArray(points) && points.some(function (point) { return String(point.id) === view.savedId; })
      && sameGhList(saved?.ghTherapyPoints, points);
  }
  function stopGh() {
    var old = ghView; ghView = null;
    if (!old) return;
    if (old.observer) old.observer.disconnect();
    if (w.VildaGhPunktZWiersza) w.VildaGhPunktZWiersza.zamknijDlaKontenera(old.host);
  }
  function ghShell() {
    disposeResultView();
    var panel = byId('vhomeGrowthPanel-data'); panel.replaceChildren();
    dialog.querySelector('.vhome-growth-tabs').hidden = true;
    dialog.querySelector('.vhome-growth-documents').hidden = true;
    var host = el('div', 'vhome-growth-gh-host'); panel.appendChild(host); return host;
  }
  function returnFromGh() {
    if (draft?.guard?.pending()) return;
    if (!draft || !tokenValid(draft)) { close(true); return; }
    var current = snapshot(); if (!current) { close(true); return; }
    stopGh();
    var values = {}; fields.forEach(function (entry) { values[entry[0]] = value(entry[0]); });
    var history = historyDraft();
    draft.values = values; draft.rows = history; draft.confirmed = new Map();
    draft.initial = draftSignature(values, history);
    draft.fingerprint = JSON.stringify(current);
    var panel = byId('vhomeGrowthPanel-data'); panel.replaceChildren(); renderData(panel);
    renderForecastEditor(dialog.querySelector('[data-growth-forecast-editor]'));
    dialog.querySelector('.vhome-growth-tabs').hidden = false;
    dialog.querySelector('.vhome-growth-documents').hidden = false;
    selectTab('data', true); schedule();
  }
  function settleGh() {
    if (!ghView || ghView.phase !== 'waiting' || draft?.guard?.pending()) return;
    var item = draft, view = ghView;
    if (!tokenValid(item, true)) { close(true); return; }
    if (!canEdit()) return;
    if (view.savedId) {
      if (!rows().some(function (row) { return row.getAttribute('data-gh-id') === view.savedId; })) return;
      var acknowledged = false;
      try { acknowledged = ghSessionAcknowledged(item, view); } catch (_) { view.saveRefused = true; }
      if (draft !== item || ghView !== view || !tokenValid(item, true)) { close(true); return; }
      if (!acknowledged) {
        setText(byId('vhomeGrowthDraftStatus'), view.saveRefused
          ? 'Nie udało się jeszcze potwierdzić zapisu punktu leczenia. Ponawiam potwierdzenie.'
          : 'Czekam na potwierdzenie zapisu punktu leczenia.');
        return;
      }
    }
    if (!canEdit()) return;
    returnFromGh();
  }
  // 5a (E5 8): powód nieaktywnego „Dodaj punkt GH w Karcie pacjenta” — null, gdy przycisk działa.
  function ghRetroReason() {
    var id = patientId(), state;
    try { state = id && w.VildaHomeEncounter ? w.VildaHomeEncounter.state(id) : null; } catch (_) { state = null; }
    if (!state || !state.visitId || state.mode !== 'new' && state.mode !== 'edit') return 'Punkt leczenia dodasz w otwartej wizycie. Rozpocznij albo edytuj wizytę.';
    return null;
  }
  function ghRetroHint(row) {
    var v = row.values, months = Number(v[1]) || 0;
    var parts = [String(v[0] || '0') + ' l. ' + months + ' mies.'];
    if (v[2]) parts.push(String(v[2]).replace('.', ',') + ' cm');
    if (v[3]) parts.push(String(v[3]).replace('.', ',') + ' kg');
    return 'Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (' + parts.join(', ') + ').';
  }
  // Karta pacjenta w Gabinecie na sekcji „Leczenie” po zamknięciu tego okna (bez niezastosowanych danych: przycisk nieaktywny).
  function openCardTreatment(register) {
    var id = patientId(), treatment = w.VildaPatientTreatment;
    if (!id || dirty() || !stillOwned() || !treatment || !w.VildaHomeGabinet?.openOverview) return;
    close(true);
    if (register(treatment, id) === true) w.VildaHomeGabinet.openOverview('treatment');
  }
  function openGhInCard(pointId) {
    if (!pointId) return;
    openCardTreatment(function (treatment, id) { return typeof treatment.showGhPoint === 'function' && treatment.showGhPoint(id, String(pointId)); });
  }
  function openGhRetroInCard(row) {
    if (row.protected || ghRetroReason()) return;
    var v = row.values, visitId;
    // 5a, poprawka D (decyzje właściciela 5A13 4 i 8, plansza 5A10): Karta dostaje też kliknięty wiersz karty (row.node —
    // ten sam element #advMeasurements, tylko w pamięci) i wizytę, w której kliknięto. Po udanym zapisie punktu usuwa
    // DOKŁADNIE ten wiersz, gdy nadal ma ten sam pomiar i mostek schowałby za nim punkt (usunWierszZrodlowy w Karcie).
    try {
      var state = w.VildaHomeEncounter ? w.VildaHomeEncounter.state(patientId()) : null;
      visitId = state && state.visitId ? String(state.visitId) : '';
    } catch (_) { visitId = ''; }
    var source = row.node ? { wiersz: row.node, visitId: visitId } : null;
    openCardTreatment(function (treatment, id) {
      return typeof treatment.addGhRetroPoint === 'function'
        && treatment.addGhRetroPoint(id, { lata: v[0], miesiace: v[1], wzrost: v[2], masa: v[3], wiekKostny: v[4] }, source);
    });
  }
  function openGh(row) {
    if (measurementsReadOnly() || !stillOwned() || dirty() || !row.node || row.protected || !w.VildaGhPunktZWiersza) return;
    var before = pointIds(), host = ghShell();
    ghView = { phase: 'edit', host: host, initial: '', before: before };
    host.addEventListener('click', function (event) {
      if (draft?.guard?.pending()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
      if (!tokenValid(draft)) { event.preventDefault(); event.stopImmediatePropagation(); close(true); }
    }, true);
    if (!w.VildaGhPunktZWiersza.otworzDlaWiersza(row.node, host)) { returnFromGh(); return; }
    ghView.initial = ghInputs();
    ghView.observer = new w.MutationObserver(observeDraft(function () {
      if (!ghView || ghView.host !== host) return;
      if (!tokenValid(draft, ghView.phase === 'waiting')) { close(true); return; }
      if (!host.querySelector('.gh-z-wiersza-panel')) {
        ghView.phase = 'waiting'; ghView.savedId = pointIds().find(function (id) { return before.indexOf(id) < 0; }) || null;
        byId('vhomeGrowthDraftStatus').textContent = ghView.savedId ? 'Potwierdzam zapis punktu leczenia i aktualizuję historię pomiarów…' : 'Wracam do pomiarów…';
        refreshFooter(); settleGh();
      } else refreshFooter();
    }));
    ghView.observer.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    byId('vhomeGrowthDraftStatus').textContent = 'Pomiar z historii · zapis przez monitor leczenia GH.'; refreshFooter();
  }
  function openGhPoint(row) {
    if (!stillOwned() || dirty() || !row.node || !row.protected) return;
    var host = ghShell(); ghView = { phase: 'point', host: host };
    host.append(el('h3', '', 'DocPro · Monitorowanie leczenia GH'),
      el('p', 'vhome-growth-field-note', 'Punkt leczenia jest tu tylko do odczytu. Poprawki wykonuje się w DocPro.'));
    var values = el('div', 'vhome-growth-fields');
    historyFields.forEach(function (entry, index) { var item = el('div'); item.append(el('span', '', entry[1]), el('strong', '', row.values[index] || '—')); values.appendChild(item); });
    host.appendChild(values);
    var id = row.node.getAttribute('data-gh-id'), point = (w.ghTherapyPoints || []).find(function (p) { return String(p.id) === id; });
    if (point) host.appendChild(el('p', 'vhome-growth-gh-badge', w.VildaGhPunktZWiersza.etykietaWierszaGh(point)));
    refreshFooter();
  }
  // Allocate the identity during an explicit edit only. In particular, the
  // first reused placeholder is a real row even when "+ Dodaj" was never used.
  function prepareMeasurements() {
    var bounds = dayBounds();
    for (var row of draft.rows) {
      if (row.protected) continue;
      var source = row.node, error = '';
      var dateChanged = row.dateISO !== (source?.dataset.measurementDate || '');
      if (!dateChanged && source && rowValues(source).every(function (v, i) { return row.values[i] === v; })) continue;
      var measured = row.values.slice(2).some(function (v) { return v !== ''; });
      if (row.dateISO) {
        var age = ageOnDay(bounds.birth, row.dateISO);
        if (row.dateISO < bounds.first || row.dateISO > bounds.last || w.VildaDobAge.parseDobInput(row.dateISO).iso !== row.dateISO) {
          error = 'Sprawdź datę pomiaru względem dat urodzenia i wizyty.';
        } else if (row.values[0] === '' || row.values[1] === '') {
          error = 'Uzupełnij wiek w dniu pomiaru.';
        } else if (age && (age.years !== Number(row.values[0]) || age.ageMonths !== Number(row.values[1]))) {
          error = 'Wiek i data są rozbieżne. Wybierz datę ponownie lub ją usuń.';
        } else if (!measured) {
          error = 'Uzupełnij pomiar albo usuń datę.';
        }
      }
      if (!error && !row.uid && (measured || dateChanged)) {
        // P-POMIAR-NOWY-W-MIESIACU: the identifier tells a corrected older measurement from a newly typed one.
        var corrected = !!source && rowValues(source).slice(2).some(function (v) { return v !== ''; });
        row.uid = w.VildaDataImportExport.newMeasurementUid(corrected ? 'm-earlier-' : undefined);
        if (!row.uid) error = 'Nie udało się nadać identyfikatora pomiaru. Spróbuj ponownie.';
      }
      if (error) {
        selectTab('data');
        var node = dialog.querySelector('[data-growth-row="' + row.key + '"]');
        node.querySelector('.vhome-growth-date-note').textContent = error;
        node.querySelector('[data-growth-calendar]').focus();
        return false;
      }
    }
    return true;
  }
  function apply() {
    if (!draft || draft.guard?.pending() || draft.dismissCalendar) return;
    if (ghView) {
      if (!tokenValid(draft)) { close(true); return; }
      if (ghView.phase === 'point') {
        close(true);
        if (w.parent !== w) w.parent.location.hash = '/docpro';
        else w.location.assign('app.html#/docpro');
      } else if (ghView.phase === 'edit') ghView.host.querySelector('#ghZWierszaZapisz')?.click();
      return;
    }
    if (!stillOwned()) { close(true); return; }
    if (measurementsReadOnly() || !dirty()) return;
    var controls = Array.from(dialog.querySelectorAll('[data-growth-field], [data-growth-history-field]'));
    var invalid = controls.find(function (control) {
      return !control.disabled && control.value !== inputInitials.get(control) && !control.checkValidity();
    });
    if (invalid) {
      var clinical = invalid.closest('.vhome-growth-clinical');
      selectTab(clinical ? 'methods' : 'data');
      if (clinical) clinical.open = true;
      invalid.reportValidity();
      return;
    }
    if (!prepareMeasurements()) return;
    if (!prepareAnonymousApplyVisit(draft)) { close(true); return; }
    var item = draft, oldRows = rows(), notifications = [];
    var factsChanged = fields.some(function (entry) {
      return (entry[0] === 'advTesticularVolume' || entry[0].indexOf('puberty') === 0)
        && (!entry[2] || entry[2] === value('sex')) && value(entry[0]) !== item.values[entry[0]];
    });
    // Every retained native node keeps its unknown metadata, arrow annotations,
    // sync identity and listeners. Protected therapy rows cannot enter this edit.
    close(true, true);
    function valid() { return tokenValid(item); }
    if (!valid()) return;
    if (factsChanged && w.VildaPubertyAssessmentState) {
      var authorization = w.VildaPubertyAssessmentState.markFactsEdited();
      if (!authorization?.ok || !valid()) return;
    }
    // K13: join while the native rows still hold the measurement both tables share. The events below carry the rest.
    w.vildaLinkGrowthHistoryCopies?.(historyChanges(item));
    if (!valid()) return;
    for (var index = 0; index < item.rows.length; index += 1) {
      var row = item.rows[index];
      if (row.protected) continue;
      if (!row.node) {
        var previous = rows();
        byId('advAddMeasurementBtn').click();
        if (!valid()) return;
        row.node = rows().find(function (node) { return previous.indexOf(node) < 0; });
        if (!row.node) return;
      }
      if (row.uid && row.node.dataset.measurementUid !== row.uid) {
        row.node.dataset.measurementUid = row.uid;
        // The linked intake copy must take the new ID too. A bone age alone sends it no event, and
        // a save refuses two linked rows with different IDs.
        notifications.push(row.node.querySelector('.adv-age-years'));
      }
      if (row.dateISO !== (row.node.dataset.measurementDate || '')) {
        if (row.dateISO) row.node.dataset.measurementDate = row.dateISO;
        else row.node.removeAttribute('data-measurement-date');
        w.VildaDataImportExport.confirmManualMeasurementDay(row.uid);
        // A day-only correction can leave all numeric inputs unchanged.
        notifications.push(row.node.querySelector('.adv-age-years'));
      }
      historyFields.forEach(function (entry, i) {
        var original = row.node.querySelector(entry[0]);
        if (original.value !== row.values[i]) { original.value = row.values[i]; notifications.push(original); }
      });
    }
    fields.forEach(function (entry) {
      if (entry[2] && entry[2] !== value('sex')) return;
      var original = byId(entry[0]);
      if (original.value !== item.values[entry[0]]) { original.value = item.values[entry[0]]; notifications.push(original); }
    });
    for (var removed of oldRows) {
      if (!valid()) return;
      if (!protectedRow(removed) && !item.rows.some(function (row) { return row.node === removed; })) removed.querySelector('.remove-measure').click();
    }
    for (var control of notifications) {
      if (!valid()) return;
      control.dispatchEvent(new w.Event('input', { bubbles: true }));
      if (!valid()) return;
      control.dispatchEvent(new w.Event('change', { bubbles: true }));
    }
    if (!valid()) return;
    item.confirmed.forEach(function (years, name) {
      var confirmedRow = item.rows.find(function (row) { return row.key === name; });
      if (name === 'visit' || confirmedRow) w.VildaBoneAge.confirmStudy(confirmedRow ? confirmedRow.node : null);
    });
    if (!valid()) return;
    w.calculateGrowthAdvanced();
    if (!valid()) return;
    // Commit the paired intake calculation before capturing the working visit.
    // A queued retry owns the next save if the calculation is still restoring.
    if (w.vildaFlushPendingIntakeForVisit?.() === false || !valid()) { schedule(); return; }
    if (typeof w.vildaPersistFlushNow === 'function') w.vildaPersistFlushNow({ force: true });
    if (valid()) w.VildaDataImportExport.saveMainSessionNow();
    schedule();
  }
  function open(tab, trajectory, opener) {
    if (!started || !canEdit() || card.hidden && !trajectory) return false;
    if (dialog?.open) {
      if (trajectory) return false;
      selectTab(tabs[tab] ? tab : 'analysis', true); return true;
    }
    if (d.querySelector('dialog[open]')) return false;
    var base = snapshot(); if (!base) return false;
    var decision = base.owner.visit === null ? openingDecision() : null;
    if (!dialog) {
      dialog = w.VildaHomeWorkspace.createDialog({ id: 'vhomeGrowthDialog', titleId: 'vhomeGrowthTitle', title: 'Zaawansowane obliczenia wzrostowe',
        applyLabel: 'Zastosuj dane', onApply: apply, onClose: function () { close(false); } });
      // P-WYLOGUJ-PYTANIE: „Wyloguj się” pyta tylko o niezastosowane dane, tak samo jak zamknięcie tego okna.
      dialog.vildaUnsaved = dirty;
      dialog.querySelector('.vhome-dialog-cancel').addEventListener('click', function (event) {
        if (!ghView) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if (ghView.phase === 'edit') ghView.host.querySelector('#ghZWierszaAnuluj')?.click();
        else if (ghView.phase === 'point') returnFromGh();
      }, true);
    }
    var vault = w.VildaVault, token = typeof vault.captureSyncOperationSession === 'function' ? vault.captureSyncOperationSession() : null;
    var values = {}; fields.forEach(function (entry) { values[entry[0]] = value(entry[0]); });
    var history = historyDraft();
    draft = { values: values, rows: history, confirmed: new Map(), template: rows()[0] || historyTemplate, tab: 'data', vault: vault, token: token, updates: new Set(),
      trajectory: trajectory ? resultCopy(trajectory) : null, opener: opener || null,
      fingerprint: JSON.stringify(base), ownerKey: JSON.stringify(base.owner),
      decision: decision, visitContext: w.VildaVisitContext || null, visitContinued: false, boundary: ownerBoundary,
      parentDialogToken: w.history.state?.vildaHomeDialog, historyToken: 'growth-' + Date.now(), initial: draftSignature(values, history) };
    var body = dialog.querySelector('.vhome-dialog-body');
    body.appendChild(el('p', 'vhome-dialog-context', [value('firstName'), value('lastName')].filter(Boolean).join(' ') || 'Bieżący pomiar'));
    var bar = el('div', 'vhome-growth-tabs'); bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Zaawansowane obliczenia wzrostowe');
    Object.keys(tabs).forEach(function (name) {
      var button = el('button', '', tabs[name]); button.type = 'button'; button.id = 'vhomeGrowthTab-' + name;
      button.setAttribute('role', 'tab'); button.setAttribute('aria-controls', 'vhomeGrowthPanel-' + name);
      button.addEventListener('click', function () { selectTab(name, true); });
      button.addEventListener('keydown', function (event) {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(event.key) < 0) return;
        event.preventDefault(); var names = Object.keys(tabs), index = names.indexOf(name);
        selectTab(event.key === 'Home' ? names[0] : event.key === 'End' ? names[2] : names[(index + (event.key === 'ArrowRight' ? 1 : 2)) % 3], true);
      }); bar.appendChild(button);
    }); body.appendChild(bar);
    Object.keys(tabs).forEach(function (name) {
      var panel = el('div', 'vhome-growth-panel'); panel.id = 'vhomeGrowthPanel-' + name;
      panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', 'vhomeGrowthTab-' + name); body.appendChild(panel);
    });
    renderData(byId('vhomeGrowthPanel-data'));
    var forecastResults = el('div'), forecastEditor = el('div');
    forecastResults.dataset.growthResults = ''; forecastEditor.dataset.growthForecastEditor = '';
    byId('vhomeGrowthPanel-methods').append(forecastResults, forecastEditor);
    renderForecastEditor(forecastEditor);
    var status = el('p', 'vhome-growth-draft-status'); status.id = 'vhomeGrowthDraftStatus'; status.setAttribute('role', 'status'); body.appendChild(status);
    var copyStatus = el('p', 'vhome-growth-copy-note'); copyStatus.id = 'vhomeGrowthCopyStatus'; copyStatus.setAttribute('aria-live', 'polite'); body.appendChild(copyStatus);
    var documents = el('div', 'vhome-growth-documents');
    var documentsTitle = el('h3', '', 'Siatki i raport'); documentsTitle.id = 'vhomeGrowthDocumentsTitle';
    documents.setAttribute('role', 'region'); documents.setAttribute('aria-labelledby', documentsTitle.id);
    documents.appendChild(documentsTitle);
    [['Generuj siatki', 'charts'], ['Raport wzrastania', 'report'], ['Epikryza', 'epicrisis']].forEach(function (entry) {
      var button = el('button', 'vhome-growth-secondary', entry[0]); button.type = 'button'; button.dataset.growthDocument = entry[1];
      button.addEventListener('click', function () {
        if (!stillOwned() || draft.showingSavedTrajectory || dirty() || !fresh()) return;
        if (entry[1] === 'charts') openCharts();
        else if (entry[1] === 'epicrisis') openEpicrisis();
        else { close(true, true); w.generateAdvancedGrowthPdfReport(); }
      }); documents.appendChild(button);
    });
    var anon = el('label', 'vhome-growth-report-anon'), anonBox = el('input');
    anonBox.type = 'checkbox'; anonBox.dataset.growthReportAnon = '';
    anon.append(anonBox, d.createTextNode('Anonimizuj raport wzrastania — tylko inicjały (np. „N.F.”)'));
    documents.appendChild(anon); body.appendChild(documents);
    selectTab(tabs[tab] ? tab : 'analysis');
    w.VildaHomeWorkspace.fitDialog(dialog); dialog.setAttribute('aria-modal', 'true'); dialog.showModal();
    w.history.pushState(Object.assign({}, w.history.state, { vildaHomeDialog: draft.historyToken }), '', w.location.href);
    var item = draft;
    item.guard = w.VildaProAccess?.guardView?.(dialog, {
      isCurrent: function () { return draft === item && viewOwned(); },
      onInvalid: function () { if (draft === item) close(true); },
      onResume: function () {
        item.updates.forEach(function (update) { if (draft === item) update(); });
        item.updates.clear();
      }
    });
    item.timer = w.setInterval(function () {
      if (draft !== item || item.guard?.pending()) return;
      if (!viewOwned()) close(true);
      else if (ghView?.phase === 'waiting') settleGh();
    }, 250);
    byId('vhomeGrowthTab-' + draft.tab).focus({ preventScroll: true });
    return true;
  }
  function refreshReadiness() {
    w.clearTimeout(readinessTimer); readinessTimer = null;
    if (!started) return;
    var pending = reviewPending(), ready = !pending && canEdit();
    byId('vhomeGrowthReview').hidden = !pending;
    [byId('vhomeGrowthExpand')].concat(Array.from(card.querySelectorAll('[data-growth-open]'))).forEach(function (button) {
      if (button.disabled !== !ready) button.disabled = !ready;
    });
    // Restore/upgrade can release its final native guard after the last event.
    // Recheck only readiness, never calculations or persistence. Stop as soon
    // as ready, hidden, locked or owned by a different patient.
    var panel = w.VildaPanelPacjent;
    if (!pending && !ready && !card.hidden && w.VildaVault?.isUnlocked()
      && (!panel || typeof panel.wlasciciel !== 'function' || (panel.wlasciciel() || null) === patientId())) {
      var until = Number(w.__vildaPersistClearUntil || 0);
      readinessTimer = w.setTimeout(refreshReadiness, until > Date.now() ? until - Date.now() + 1 : 250);
    }
  }
  function renderCardValue(strong, text, unit) {
    if (strong.textContent === text + unit) return;
    strong.replaceChildren(d.createTextNode(text));
    if (unit) strong.appendChild(el('small', '', unit));
  }
  function renderCard() {
    renderFrame = 0; if (!started) return;
    if (!historyTemplate && rows()[0]) historyTemplate = rows()[0].cloneNode(true);
    var native = byId('advancedGrowthSection'); card.hidden = native.hidden || w.getComputedStyle(native).display === 'none';
    var grid = byId('vhomeMainCards'), heading = byId('vhomeAnalysisHeading');
    if (grid && heading) heading.hidden = grid.hidden = Array.from(grid.children).every(function (node) { return node.hidden; });
    var valid = fresh(), data = valid ? w.advancedGrowthData : null;
    [['velocity', data?.growthVelocity, ' cm/rok'], ['mph', data?.targetHeight, ' cm']].forEach(function (entry) {
      var value = entry[0] === 'velocity' && number(entry[1]) ? entry[1].toFixed(1).replace('.', ',') : format(entry[1]);
      renderCardValue(byId('vhomeGrowth-' + entry[0]), value, number(entry[1]) ? entry[2] : '');
    });
    setText(byId('vhomeGrowth-velocity').nextElementSibling, w.VildaTempoWzrastania?.opisPary?.(data?.tempo) || 'Z historii pomiarów');
    var hero = valid ? byId('advResults').querySelector('.vgcc-hero') : null;
    var headline = hero?.querySelector('.vgcc-hero-big')?.textContent.trim() || '—';
    var method = hero?.querySelector('.vgcc-hero-cap')?.textContent.trim() || 'Brak aktualnej prognozy';
    var unit = headline.endsWith(' cm') ? ' cm' : '';
    var forecast = byId('vhomeGrowth-forecast');
    renderCardValue(forecast, unit ? headline.slice(0, -unit.length) : headline, unit);
    setText(forecast.nextElementSibling, method);
    refreshReadiness();
  }
  function schedule() { if (!renderFrame) renderFrame = w.requestAnimationFrame(renderCard); }
  function start() {
    if (started || !d.documentElement.classList.contains('vilda-home-workspace') || !w.VildaHomeWorkspace || !byId('advancedGrowthSection') || !byId('advMeasurements')) return;
    started = true;
    historyTemplate = rows()[0]?.cloneNode(true);
    var native = byId('advancedGrowthSection'); native.classList.add('vhome-growth-native');
    native.inert = true; native.setAttribute('aria-hidden', 'true');
    // Keep the canonical volume node in its original hidden owner. Only the
    // advanced draft edits it; the pubertal observation dialog has no copy.
    card = el('section', 'vhome-growth-card'); card.id = 'vhomeGrowthCard'; card.setAttribute('aria-labelledby', 'vhomeGrowthHeading');
    var header = el('div', 'vhome-growth-heading'), heading = el('h2', '', 'Zaawansowane obliczenia wzrostowe'); heading.id = 'vhomeGrowthHeading';
    var expand = el('button', 'vhome-growth-expand');
    var expandIcon = byId('tannerToggleBtn').querySelector('svg');
    if (expandIcon) expand.appendChild(expandIcon.cloneNode(true)); expand.type = 'button'; expand.id = 'vhomeGrowthExpand';
    expand.setAttribute('aria-label', 'Powiększ zaawansowane obliczenia wzrostowe'); expand.setAttribute('aria-haspopup', 'dialog');
    expand.addEventListener('click', function () { open('analysis'); }); header.append(heading, expand); card.appendChild(header);
    var review = el('p', 'vhome-growth-review', 'Historia pomiarów jest niepełna. W nagłówku karty wybierz „Sprawdź pomiary”, aby wznowić obliczenia wzrastania.');
    review.id = 'vhomeGrowthReview'; review.setAttribute('role', 'status'); review.hidden = true; card.appendChild(review);
    var summary = el('div', 'vhome-growth-summary');
    [['velocity', 'Tempo wzrastania', 'Z historii pomiarów'], ['mph', 'Potencjał genetyczny · MPH', 'Z danych rodzinnych'],
      ['forecast', 'Prognoza wzrostu ostatecznego', 'Brak aktualnej prognozy']].forEach(function (entry) {
      var item = el('div', ''); item.appendChild(el('span', '', entry[1])); var strong = el('strong', '', '—'); strong.id = 'vhomeGrowth-' + entry[0];
      item.append(strong, el('small', '', entry[2])); summary.appendChild(item);
    }); card.appendChild(summary);
    var bottom = el('div', 'vhome-growth-bottom');
    var actions = el('div', 'vhome-growth-entry-actions');
    [['data', 'Pomiary i obliczenia'], ['analysis', 'Analiza trajektorii']].forEach(function (entry) {
      var button = el('button', 'vhome-growth-secondary', entry[1]); button.type = 'button'; button.dataset.growthOpen = entry[0];
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', function () { open(entry[0]); }); actions.appendChild(button);
    }); bottom.appendChild(actions); card.appendChild(bottom);
    var label = el('div', 'vhome-analysis-heading'); label.id = 'vhomeAnalysisHeading';
    label.append(el('span', '', 'ANALIZA I DOKUMENTACJA'), el('span', '', 'Dane pacjenta w jednym miejscu'));
    var grid = el('div', 'vhome-main-cards'); grid.id = 'vhomeMainCards'; grid.appendChild(card); byId('calcForm').after(label, grid);
    // Capture before the legacy expanding listener, without replacing it in
    // the normal app. Existing callers can still use the public native ID.
    byId('toggleAdvancedGrowth').addEventListener('click', function (event) { event.preventDefault(); event.stopImmediatePropagation(); open('data'); }, true);
    new w.MutationObserver(schedule).observe(native, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
    new w.MutationObserver(observeDraft(function () {
      if (!ghView) renderReportedHistory(false);
    })).observe(byId('advMeasurements'), { childList: true });
    var updateResults = observeDraft(function () {
      if (!viewOwned()) close(true);
      else if (!ghView && !dirty() && draft.tab !== 'data') renderResults(draft.tab);
    });
    new w.MutationObserver(function () { schedule(); updateResults(); })
      .observe(byId('advResults'), { childList: true });
    d.addEventListener('vilda:ds-source-state', observeDraft(function () {
      if (draft.tab === 'analysis' && !ghView && stillOwned()) renderResults('analysis');
    }));
    ['input', 'change'].forEach(function (name) {
      w.addEventListener(name, function (event) {
        if (!dialog?.open || !dialog.contains(event.target)) return;
        if (draft?.guard?.pending()) { event.stopImmediatePropagation(); return; }
        if (ghView && ghView.host.contains(event.target)) {
          if (!tokenValid(draft)) { event.stopImmediatePropagation(); close(true); }
          else refreshFooter();
          return;
        }
        event.stopImmediatePropagation();
        if (!stillOwned()) { close(true); return; }
        if (event.target.matches('[data-growth-report-anon]')) {
          // A checkbox emits input before change; store once, on change.
          if (event.type === 'change') { setReportAnonymized(event.target.checked); syncReportAnon(); }
          return;
        }
        if (event.target.matches('[data-growth-history-label-layout]')) {
          historyLabelLayout = event.target.value === 'stack' ? 'stack' : 'inline';
          event.target.closest('.vhome-growth-history').dataset.growthLabelLayout = historyLabelLayout;
          return;
        }
        var change = inputChanges.get(event.target);
        if (change && !measurementsReadOnly()) { change(event.target.value); refreshFooter(); }
      }, true);
    });
    ['input', 'change', 'vilda:data-applied', 'vilda:measurement-changed', 'vilda:professional-summary-updated', 'vilda:main-session-restored',
      'vilda:initial-main-session-restore-settled', 'vilda:state-restored', 'vilda:persist-restored',
      'vilda:session-changed', 'vilda:auth-boot-settled', 'vildaProAccessChanged'].forEach(function (name) { d.addEventListener(name, schedule); });
    // During a PWA upgrade the host can finish restoring after this document's
    // first render. Re-read the native readiness gates on the settled lifecycle.
    w.addEventListener('pageshow', schedule);
    function retireOwner() { ownerBoundary += 1; close(true); schedule(); }
    ['vilda:user-state-cleared', 'vilda:patient-loaded', 'vilda:auth-loaded',
      'vilda:state-restored', 'vilda:load-choice-applied'].forEach(function (name) {
      d.addEventListener(name, retireOwner);
    });
    w.addEventListener('vilda:user-state-cleared', retireOwner);
    if (w.VildaVault?.onLock) w.VildaVault.onLock(retireOwner);
    w.addEventListener('popstate', function () {
      if (!draft || !dialog.open || w.history.state?.vildaHomeDialog === draft.historyToken) return;
      if (draft.dismissCalendar) {
        draft.dismissCalendar();
        w.history.pushState(Object.assign({}, w.history.state, { vildaHomeDialog: draft.historyToken }), '', w.location.href);
        return;
      }
      if (!close(false, true, true)) w.history.pushState(Object.assign({}, w.history.state, { vildaHomeDialog: draft.historyToken }), '', w.location.href);
    });
    renderCard();
  }
  function canOpenCharts() {
    return !!(canEdit() && w.VildaHomeGrowthCharts && (!dialog?.open || stillOwned() && !dirty() && !ghView && !draft.showingSavedTrajectory));
  }
  function openCharts(options) {
    if (!canOpenCharts()) return false;
    var vault = w.VildaVault, item = { vault: vault, token: vault.captureSyncOperationSession(), ownerKey: JSON.stringify(owner()), boundary: ownerBoundary };
    var handoff = !!dialog?.open;
    if (handoff) close(true, false, true);
    return w.VildaHomeGrowthCharts.open({ valid: function () { return tokenValid(item); }, snapshot: snapshot,
      mode: options?.mode, onBack: options?.onBack, opener: options?.opener || byId('vhomeGrowthExpand'), replaceHistory: handoff });
  }
  // Same gate as the dialog's report: current native results, no unapplied draft.
  function canOpenEpicrisis() {
    return !!(canEdit() && fresh() && epicrisisAvailable()
      && (!dialog?.open || stillOwned() && !dirty() && !ghView && !draft.showingSavedTrajectory));
  }
  function openEpicrisis() {
    if (!canOpenEpicrisis()) return false;
    // The generator is a fixed overlay; the modal top layer must close first.
    if (dialog?.open) close(true, true);
    return w.VildaEpicrisisUI.show() !== false;
  }
  function openTrajectory(source, opener) {
    if (!source?.isConnected || !source.matches('#vhomePatientOverview .vhome-b1-centile .vtap')) return false;
    return open('analysis', source, opener);
  }
  w.VildaHomeGrowth = Object.freeze({ open: function (tab) { return open(tab); }, openTrajectory: openTrajectory,
    openCharts: openCharts, canOpenCharts: canOpenCharts, openEpicrisis: openEpicrisis, canOpenEpicrisis: canOpenEpicrisis,
    reportAnonymized: reportAnonymized, setReportAnonymized: setReportAnonymized, refresh: schedule });
  d.addEventListener('vilda:home-workspace-ready', start);
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})(typeof window !== 'undefined' ? window : globalThis);
