/* Read-only comparison in the Analysis workspace. Source selection belongs to
 * the encounter chronology, clinical calculations to the existing clinical actors. */
(function (w, d) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return;
  const dates = w.VildaHomeVisitComparisonModel;
  const clinical = w.VildaHomeComparisonClinical;
  const subscribed = new WeakSet();
  const defaultTitle = 'Zmiana od poprzedniej wizyty';
  const plurals = new Intl.PluralRules('pl');
  const savedTime = new Intl.DateTimeFormat('pl-PL', {timeZone: 'Europe/Warsaw', day: '2-digit',
    month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  let card, title, visitInterval, visitSources, birthDateNotice, stateText, metrics, velocity, fallback, expand, retry;
  let picker, recordSelect, difference;
  let dialog, detailInterval, historyHandle, scope, earlierId, shown, renderFrame = 0;
  let switcher, previousButton, latestButton, otherButton, chooser, chooserHistory, chooserOpener;

  function node(tag, className, text) {
    const result = d.createElement(tag);
    if (className) result.className = className;
    if (text != null) result.textContent = text;
    return result;
  }
  function button(label, id, action) {
    const result = node('button', 'vcomp-action', label);
    result.type = 'button';
    result.id = id;
    result.addEventListener('click', action);
    return result;
  }
  function icon(name, size = 16) {
    const shape = w.lucide?.icons?.[name];
    if (shape) return w.lucide.createElement(shape, {'aria-hidden': 'true', focusable: 'false', width: size, height: size});
    return node('span', '', name === 'Check' ? '✓' : '');
  }
  function day(iso) { return iso ? iso.split('-').reverse().join('.') : ''; }
  function visitDay(row) { return day(dates.clinicalDate(row)) || 'data nieustalona'; }
  function savedLabel(row) {
    const time = dates.savedTimestamp(row);
    return time === null ? '' : savedTime.format(time);
  }
  function countRecords(count) {
    const noun = {one: 'zapis', few: 'zapisy', many: 'zapisów'};
    return count + ' ' + noun[plurals.select(count)];
  }
  function undatedMessage(count, measured) {
    if (!count) return '';
    const verb = plurals.select(count) === 'few' ? 'są' : 'jest';
    const summary = 'W historii ' + verb + ' ' + countRecords(count) + ' bez potwierdzonej daty wizyty. ';
    if (!measured) return summary + (count === 1 ? 'Zapis nie zawiera pomiarów.' : 'Żaden z tych zapisów nie zawiera pomiarów.');
    if (measured === count) return summary + (count === 1 ? 'Zapis zawiera pomiary.' : 'Każdy z tych zapisów zawiera pomiary.');
    return summary + 'Pomiary ' + (plurals.select(measured) === 'few' ? 'zawierają ' : 'zawiera ') + countRecords(measured) + '.';
  }
  function recordLabel(row) {
    const confirmedDay = dates.confirmedVisitDate(row), inferredMeasurement = dates.clinicalDate(row);
    const saved = savedLabel(row);
    const label = confirmedDay ? 'Data wizyty ' + day(confirmedDay) : inferredMeasurement ? 'Data pomiaru ' + day(inferredMeasurement) :
      saved ? 'Data zapisu ' + saved : 'Data zapisu nieznana';
    const samples = clinical.recordMeasurements(row).slice(0, 2).map(item => item.label + ' ' + formatted(item.value, item.digits) + ' ' + item.unit);
    return [label, ...samples].join(' · ');
  }
  function formatted(value, digits, signed = false) {
    if (!Number.isFinite(value)) return '—';
    return value.toLocaleString('pl-PL', {
      minimumFractionDigits: 0, maximumFractionDigits: digits, signDisplay: signed ? 'exceptZero' : 'auto'
    });
  }
  function interval(days) {
    if (days === null) return '';
    if (days === 0) return 'Tego samego dnia';
    return days === 1 ? '1 dzień' : days + ' dni';
  }
  function intervalLabel(pair, result) {
    const duration = interval(pair.elapsedDays);
    if (pair.measurement) return duration ? 'Odstęp pomiarów · ' + duration : 'Odstęp nieustalony';
    const visits = duration ? 'Odstęp wizyt · ' + duration : '';
    if (pair.manualReference || !Number.isFinite(result.measurementDays) ||
        [pair.reference, pair.current].every(row => dates.measurementDate(row) === dates.confirmedVisitDate(row))) return visits;
    return [visits, 'Odstęp pomiarów · ' + interval(result.measurementDays)].filter(Boolean).join('\n');
  }
  function currentLabel(mode) {
    return mode === 'browse' ? 'Oglądana wizyta' : mode === 'edit' ? 'Korekta w formularzu' : 'Nowa wizyta';
  }
  function differenceLabel(mode) {
    const source = mode === 'browse' ? 'oglądanej wizycie' : mode === 'edit' ? 'korekcie w formularzu' : 'nowej wizycie';
    return 'Różnica = wartość w ' + source + ' minus wartość w wybranym zapisie.';
  }
  function closeDetails(restoreFocus = true) {
    if (!dialog?.open) return true;
    dialog.close();
    detailInterval.textContent = '';
    dialog.querySelector('.vhome-dialog-body').replaceChildren();
    historyHandle?.release();
    historyHandle = null;
    if (restoreFocus && card.isConnected && !card.hidden && !expand.hidden) expand.focus({preventScroll: true});
    return true;
  }
  function reset() {
    scope = null;
    earlierId = null;
    shown = null;
    closeDetails(false);
    if (card) {
      card.hidden = true;
      clearComparison();
      stateText.textContent = fallback.textContent = '';
    }
  }
  function active() {
    if (!card?.closest('[data-vhome-screen="analysis"]') || !w.VildaAuthUI?.isBootReady() ||
        !w.VildaProAccess?.hasAccess() || w.__vildaPersistRestoring ||
        w.VildaDataImportExport?.isMainSessionRestorePending() || w.VildaPanelPacjent?.nieaktualny()) return null;
    const vault = w.VildaVault, patientId = w.sessionStorage.getItem('vildaCurrentPatientId');
    if (!vault?.isUnlocked() || !patientId || w.VildaPanelPacjent?.wlasciciel() !== patientId) return null;
    if (w.frameElement?.classList.contains('app-pane') && w.parent.VildaShell?.getCurrentRoute() !== 'start') return null;
    const encounter = w.VildaHomeEncounter?.state(patientId);
    if (!encounter?.visitId || encounter.busy) return null;
    return {patientId, encounter, vault};
  }
  function matches(owner, current) {
    if (!owner || !current || scope !== owner || owner.vault !== current.vault || owner.patientId !== current.patientId ||
        owner.encounter.visitId !== current.encounter.visitId || owner.encounter.mode !== current.encounter.mode ||
        owner.encounter.snapshotId !== current.encounter.snapshotId || owner.encounter.revision !== current.encounter.revision) return false;
    try { owner.vault.assertSyncOperationSession(owner.token); return true; } catch (_) { return false; }
  }
  function schedule() {
    if (!renderFrame) renderFrame = w.requestAnimationFrame(() => { renderFrame = 0; update(); });
  }
  function invalidate() { reset(); schedule(); }
  function refreshArchive() {
    if (!scope) return;
    if (!matches(scope, active())) { invalidate(); return; }
    // Keep only the current owner's selection. Replacing the scope also
    // invalidates an earlier read, even when two changes arrive out of order.
    scope = {...scope, rows: null};
    shown = null;
    clearComparison();
    fallback.hidden = expand.hidden = retry.hidden = true;
    stateText.textContent = 'Odświeżanie porównania…';
    if (dialog?.open) {
      detailInterval.textContent = '';
      dialog.querySelector('.vhome-dialog-body').textContent = stateText.textContent;
    }
    read(scope);
  }
  let lastChangeId;
  function recordChanged(signal) {
    if (!scope || signal?.type !== 'note-changed') return;
    if (signal.changeId && signal.changeId === lastChangeId) return;
    lastChangeId = signal.changeId;
    if (!['patient-saved', 'patient-deleted'].includes(signal.action)) { profileChanged(); return; }
    // The cross-window notification contains no patient identity. Read only
    // the unlocked owner's chart and recheck the exact reference revision.
    refreshArchive();
  }
  // A chart correction is stored as a note and announced like any other note, so only
  // a different date of birth rebuilds the comparison.
  async function profileChanged() {
    const owner = scope;
    if (!owner.rows) { refreshArchive(); return; }
    const birthDate = await readBirthDate(owner);
    if (scope === owner && birthDate !== owner.birthDate) refreshArchive();
  }
  function storageChanged(event) {
    if (!scope || event.key !== 'vilda-note-changed-ping-v1' || !event.newValue) return;
    try { recordChanged(JSON.parse(event.newValue)); } catch (_) { /* Ignore malformed signals. */ }
  }
  function subscribe(vault) {
    if (subscribed.has(vault)) return;
    subscribed.add(vault);
    vault.onLock?.(() => { if (w.VildaVault === vault) reset(); });
    function changed(event, signal) {
      if (scope?.vault !== vault || event?.patientId && event.patientId !== scope.patientId) return;
      if (signal) recordChanged(signal);
      else refreshArchive();
    }
    vault.onPatientSaved?.(changed);
    vault.onPatientDeleted?.(changed);
    vault.onPatientNoteChanged?.(changed);
  }
  function status(text, allowRetry = false) {
    shown = null;
    closeDetails(false);
    clearComparison();
    stateText.textContent = text;
    fallback.hidden = expand.hidden = true;
    retry.hidden = !allowRetry;
    card.hidden = false;
  }
  async function read(owner) {
    try {
      // P-WIEK-PO-ZMIANIE-DATY: the chart's date of birth decides about the ages, so nothing is shown before it.
      // Without it the comparison stays complete, with the ages as recorded.
      const [rows, birthDate] = await Promise.all([owner.vault.getPatientVisits(owner.patientId), readBirthDate(owner)]);
      if (!matches(owner, active())) return;
      Object.assign(owner, {rows, birthDate});
      schedule();
    } catch (_) {
      if (matches(owner, active())) status('Nie udało się odczytać poprzednich wizyt.', true);
    }
  }
  async function readBirthDate(owner) {
    try { return (await owner.vault.getPatient(owner.patientId))?.profile?.data?.user?.dobISO || null; } catch (_) { return null; }
  }
  function birthDateNotes(pair) {
    return pair.birthDates.map(item => w.VildaDobAge.comparisonBirthDateNote(item.savedDobISO, item.dobISO, item));
  }
  function birthDateText(notes) {
    return notes.flatMap(note => [node('strong', '', note.title + '. '), note.text + ' ']);
  }
  function clearComparison() {
    closeChooser(false);
    switcher.hidden = true;
    title.textContent = defaultTitle;
    visitInterval.textContent = '';
    visitSources.replaceChildren();
    birthDateNotice.replaceChildren();
    metrics.replaceChildren();
    metrics.classList.remove('vcomp-compact');
    picker.hidden = true;
    recordSelect.replaceChildren();
    difference.hidden = true;
    velocity.replaceChildren();
  }
  function setClinicalTone(element, tone) {
    if (['ok', 'warn', 'alert'].includes(tone)) element.dataset.tone = tone;
  }
  function isCaution(tone) { return tone === 'warn' || tone === 'alert'; }
  function deltaUnit(row) {
    return row.unit === '%' ? 'p.p.' : row.unit;
  }
  function compactMetric(row, manualMode) {
    const item = node('div', 'vcomp-metric');
    item.dataset.comparisonMetric = row.key;
    const delta = node('dd', 'vcomp-delta', formatted(row.delta, row.digits, true));
    const unit = deltaUnit(row);
    if (unit) delta.append(' ', node('span', 'vcomp-unit', unit));
    const values = node('dd', 'vcomp-values');
    if (manualMode) {
      values.classList.add('vcomp-record-values');
      for (const [label, value] of [['Wybrany zapis', row.before], [currentLabel(manualMode), row.after]]) {
        const line = node('span', 'vcomp-record-value');
        line.append(label + ' ', node('strong', '', [formatted(value, row.digits), row.unit].filter(Boolean).join(' ')));
        values.append(line);
      }
    } else {
      values.append(node('span', 'vcomp-before', formatted(row.before, row.digits)),
        node('span', 'vcomp-arrow', ' → '), node('strong', '', formatted(row.after, row.digits)));
      if (row.unit) values.append(node('span', 'vcomp-values-unit', ' ' + row.unit));
    }
    item.append(node('dt', '', row.label), delta, values);
    if (!manualMode && row.interpretation?.text) {
      setClinicalTone(item, row.interpretation.tone);
      item.append(node('dd', 'vcomp-verdict', row.interpretation.text));
    }
    if (!manualMode && row.patientWeights) {
      const latest = node('dd', 'vcomp-patient-weight', row.patientWeights.latest);
      const diamond = node('span', 'vilda-romb-pacjent');
      diamond.setAttribute('aria-hidden', 'true');
      latest.prepend(diamond);
      item.append(latest, node('dd', 'vcomp-patient-count', row.patientWeights.count));
    }
    return item;
  }
  function visitTime(iso) {
    const time = node('time', '', day(iso));
    time.dateTime = iso;
    return time;
  }
  function ageLabel(months) {
    if (!Number.isInteger(months) || months < 0) return '';
    if (months < 12) return months + ' mies.';
    return w.VildaDobAge.describeAge({years: Math.floor(months / 12), ageMonths: months % 12});
  }
  function measurementLabels(items) {
    // A letter distinguishes otherwise indistinguishable labels. It does not
    // order observations or become an identifier in the medical record.
    const groups = new Map();
    const labels = items.map(item => {
      const age = ageLabel(item.ageMonths);
      const date = day(item.dateISO) || age || 'Wiek nieznany';
      const visit = item.source === 'visit';
      const visitDate = visit && day(dates.confirmedVisitDate(item.row));
      const source = visit ? item.previous ? 'Poprzednia wizyta' : 'Wizyta' :
        item.dateISO ? 'Historia' : 'Bez daty';
      const extra = [
        item.conflict ? (visit ? 'Wersja z wizyty' : 'Wersja z historii') : '',
        visitDate && visitDate !== day(item.dateISO) ? 'Wizyta ' + visitDate : ''
      ].filter(Boolean).join(' · ');
      const key = date + '|' + source;
      if (!groups.has(key)) groups.set(key, []);
      const label = {date, age, source, extra};
      groups.get(key).push(label);
      return label;
    });
    for (const group of groups.values()) {
      if (group.length > 1) group.forEach((label, index) => {
        label.source += ' · ' + (index < 26 ? String.fromCharCode(65 + index) : index + 1);
      });
    }
    return labels;
  }
  function addMeasurement(target, pair) {
    const item = pair.measurement;
    const label = measurementLabels(pair.measurements)[pair.measurements.findIndex(entry => entry.id === item.id)];
    const box = node('div', 'vcomp-source');
    const source = label.source === 'Historia' ? 'Pomiar historyczny' : label.source;
    const date = node('dd', 'vcomp-date');
    if (item.dateISO) date.append(icon('CalendarDays'), visitTime(item.dateISO));
    else date.textContent = label.date;
    box.append(node('dt', '', source), date);
    if (item.dateISO && label.age) box.append(node('dd', 'vcomp-muted', label.age));
    if (label.extra) box.append(node('dd', 'vcomp-muted', label.extra));
    if (!item.dateISO) box.append(node('dd', 'vcomp-muted', item.source === 'visit' ? 'Brak daty pomiaru' : 'Pomiar historyczny'));
    target.append(box);
  }
  function addSource(body, label, row, manual, byMeasurement = false) {
    const box = node('div', 'vcomp-source');
    const visit = dates.confirmedVisitDate(row), inferredMeasurement = !visit && dates.clinicalDate(row), measuredDay = dates.measurementDate(row);
    const date = node('dd', 'vcomp-date');
    const saved = !visit && !inferredMeasurement && manual && savedLabel(row);
    if (byMeasurement && measuredDay) date.append(visitTime(measuredDay));
    else if (byMeasurement) date.textContent = 'Brak daty pomiaru';
    else if (visit) date.append(visitTime(visit));
    else if (inferredMeasurement) date.append('Data pomiaru ', visitTime(inferredMeasurement));
    else if (saved) {
      const time = node('time', '', saved);
      time.dateTime = row.savedAtISO;
      date.append('Data zapisu ', time);
    } else date.textContent = 'Data wizyty nieustalona';
    if (!manual && !switcher.hidden && date.querySelector('time')) date.prepend(icon('CalendarDays'));
    box.append(node('dt', '', label), date);
    if (byMeasurement && visit && visit !== measuredDay) {
      const appointment = node('dd', 'vcomp-muted', 'Wizyta · ');
      appointment.append(visitTime(visit));
      box.append(appointment);
    } else if (!byMeasurement && measuredDay && measuredDay !== inferredMeasurement && (manual || measuredDay !== visit)) {
      const measurement = node('dd', 'vcomp-muted', 'Pomiar · ');
      measurement.append(visitTime(measuredDay));
      box.append(measurement);
    }
    if (!manual && !switcher.hidden && measuredDay) {
      const age = ageLabel(w.VildaHomeVisitProjection.project({...row, clinicalDateISO: measuredDay}).ageMonths);
      if (age) box.append(node('dd', 'vcomp-muted', age));
    }
    body.append(box);
  }
  function renderSources(target, pair, mode) {
    target.replaceChildren();
    target.classList.toggle('vcomp-pair', !switcher.hidden && !pair.manualReference);
    if (pair.measurement) addMeasurement(target, pair);
    else if (pair.reference) {
      const label = pair.manualReference ? 'Wybrany zapis' : pair.undatedCount ? 'Zapis porównawczy' :
        pair.reference === pair.previous ? 'Poprzednia wizyta' : 'Wcześniejsza wizyta';
      addSource(target, label, pair.reference, !!pair.manualReference);
    }
    addSource(target, currentLabel(mode), pair.current, !!pair.manualReference, !!pair.measurement);
  }
  function comparisonTable(rows, manualMode, selected) {
    const wrap = node('div', 'vcomp-table-wrap');
    const table = node('table', 'vcomp-table');
    table.setAttribute('aria-label', 'Porównanie pomiarów');
    if (manualMode) table.createCaption().textContent = differenceLabel(manualMode);
    const heading = table.createTHead().insertRow();
    const columns = manualMode ? ['Pomiar', 'Wybrany zapis', currentLabel(manualMode), 'Różnica'] :
      selected ? ['Pomiar', 'Wybrany', 'Obecnie', 'Różnica'] : ['Pomiar', 'Poprzednio', 'Obecnie', 'Zmiana'];
    const shortLabels = manualMode ? {[columns[1]]: 'Zapis', [columns[2]]: 'Wizyta'} : {Poprzednio: 'Poprz.'};
    for (const label of columns) {
      const cell = node('th', '', label);
      cell.scope = 'col';
      if (shortLabels[label]) {
        cell.setAttribute('aria-label', label);
        cell.replaceChildren(node('span', 'vcomp-long-label', label), node('span', 'vcomp-short-label', shortLabels[label]));
      }
      heading.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const line = body.insertRow();
      line.dataset.comparisonMetric = row.key;
      const label = node('th', '', row.label);
      label.scope = 'row';
      if (row.unit) label.append(' ', node('span', 'vcomp-table-unit', row.unit));
      const delta = formatted(row.delta, row.digits, true) + (row.unit === '%' ? ' p.p.' : '');
      const change = node('td', 'vcomp-table-delta', delta);
      if (!manualMode) setClinicalTone(change, row.interpretation?.tone);
      line.append(label, node('td', '', formatted(row.before, row.digits)), node('td', '', formatted(row.after, row.digits)), change);
    }
    wrap.append(table);
    return wrap;
  }
  function detailMetric(row) {
    const item = node('section', 'vcomp-detail-metric');
    if (Number.isFinite(row.deltaSds)) {
      const source = row.reference ? ' · ' + row.reference : '';
      item.append(node('p', 'vcomp-note', 'SDS ' + formatted(row.sdsBefore, 2) + ' → ' + formatted(row.sdsAfter, 2) +
        ' · ΔSDS ' + formatted(row.deltaSds, 2, true) + source));
    }
    if (Number.isFinite(row.percentileBefore) && Number.isFinite(row.percentileAfter)) {
      item.append(node('p', 'vcomp-note', 'Centyl ' + formatted(row.percentileBefore, 1) + ' → ' + formatted(row.percentileAfter, 1)));
    }
    if (row.detail) item.append(node('p', 'vcomp-note', row.detail));
    if (row.patientWeights) item.append(node('p', 'vcomp-note', row.patientWeights.latest + ' · ' + row.patientWeights.count));
    if (row.interpretation?.text) {
      const label = node('p', 'vcomp-interpretation', row.interpretation.text);
      setClinicalTone(label, row.interpretation.tone);
      item.append(label);
    }
    if (!item.hasChildNodes()) return null;
    item.prepend(node('h3', '', row.label));
    return item;
  }
  function renderDetails(view) {
    const {pair, result, mode} = view;
    const body = dialog.querySelector('.vhome-dialog-body');
    const sources = node('dl', 'vcomp-sources');
    renderSources(sources, pair, mode);
    detailInterval.textContent = intervalLabel(pair, result);
    const content = d.createDocumentFragment();
    const birthDates = birthDateNotes(pair);
    content.append(sources);
    if (birthDates.length) {
      const note = node('p', 'vcomp-birth-date');
      note.append(...birthDateText(birthDates));
      content.append(note);
    }
    content.append(comparisonTable(result.rows, pair.manualReference && mode, pair.measurement));
    if (!pair.manualReference) content.append(...result.rows.map(detailMetric).filter(Boolean));
    const notes = node('div', 'vcomp-context');
    if (result.velocity?.text) {
      const tempo = node('p', 'vcomp-note', result.velocity.text);
      if (isCaution(result.velocity.tone)) {
        tempo.classList.add('vcomp-interpretation');
        setClinicalTone(tempo, result.velocity.tone);
      }
      notes.append(tempo);
    } else if (result.velocityReason && !pair.manualReference) {
      notes.append(node('p', 'vcomp-note', 'Tempo wzrastania · ' + result.velocityReason));
    }
    if (result.referenceNote) notes.append(node('p', 'vcomp-note', result.referenceNote));
    for (const text of result.context || []) notes.append(node('p', 'vcomp-note', text));
    if (notes.hasChildNodes()) content.append(notes);
    body.replaceChildren(content);
  }
  function openDetails() {
    if (!shown || expand.hidden || !matches(scope, active()) || d.querySelector('dialog[open]')) return;
    if (!dialog) {
      const close = () => closeDetails();
      dialog = w.VildaHomeWorkspace.createDialog({id: 'vhomeVisitComparisonDialog', titleId: 'vhomeVisitComparisonDialogTitle',
        title: 'Szczegóły porównania', applyLabel: 'Zamknij', onApply: close, onClose: close});
      const heading = dialog.querySelector('.vhome-dialog-heading'), intro = node('div');
      detailInterval = node('p', 'vcomp-interval');
      intro.append(heading.querySelector('h2'), detailInterval);
      heading.prepend(intro);
      dialog.querySelector('.vhome-dialog-cancel').remove();
      dialog.setAttribute('aria-modal', 'true');
    }
    renderDetails(shown);
    w.VildaHomeWorkspace.fitDialog(dialog);
    dialog.showModal();
    historyHandle = w.VildaHomeDialogHistory.create({isOpen: () => dialog.open, requestClose: () => closeDetails()});
    historyHandle.enter();
    dialog.querySelector('.vhome-dialog-close').focus({preventScroll: true});
  }
  function closeChooser(restoreFocus = true) {
    if (!chooser?.open) return true;
    chooser.close();
    chooser.removeAttribute('aria-describedby');
    chooser.querySelector('.vhome-dialog-body').replaceChildren();
    chooserHistory?.release();
    chooserHistory = null;
    chooserOpener.setAttribute('aria-expanded', 'false');
    chooserOpener.removeAttribute('aria-controls');
    if (restoreFocus && !switcher.hidden) chooserOpener.focus({preventScroll: true});
    chooserOpener = null;
    return true;
  }
  function changeMeasurement(item, latest = false) {
    if (!shown || !matches(scope, active())) { invalidate(); return; }
    // Keep an exact reference even for "Ostatni pomiar". An archive refresh
    // must not silently replace the measurement the doctor is looking at.
    scope.choice = item?.id || null;
    scope.latest = latest;
    scope.missing = false;
    scope.manualVisit = null;
    earlierId = null;
    update();
  }
  function measurementOption(item, label, checked) {
    const option = node('button', 'vcomp-option');
    option.type = 'button';
    option.setAttribute('aria-pressed', String(checked));
    const mark = node('span', 'vcomp-mark');
    if (checked) mark.append(icon('Check', 13));
    const source = node('span', 'vcomp-origin', label.source);
    if (label.extra) source.append(node('small', '', label.extra));
    const description = [label.date, label.source, label.extra];
    for (const [name, value] of [['Talia', item.waist], ['Biodra', item.hip]]) {
      if (value == null) continue;
      const text = name + ' ' + formatted(value, 1) + ' cm';
      source.append(node('small', '', text));
      description.push(text);
    }
    const height = item.height != null ? formatted(item.height, 1) + ' cm' : '—';
    const weight = item.weight != null ? formatted(item.weight, 2) + ' kg' : '—';
    if (item.height != null) description.push('Wzrost ' + height);
    if (item.weight != null) description.push('Masa ' + weight);
    option.setAttribute('aria-label', description.filter(Boolean).join(', '));
    option.append(mark, node('span', 'vcomp-when', label.date), source, node('span', '', height), node('span', '', weight));
    option.addEventListener('click', () => {
      if (!chooser.open || !chooser.contains(option)) return;
      const pair = shown.pair;
      const previous = item.previous && item.row === pair.previous;
      closeChooser(false);
      changeMeasurement(previous ? null : item, !previous && item === pair.latestMeasurement);
      switcher.querySelector('[aria-pressed="true"]')?.focus({preventScroll: true});
    });
    return option;
  }
  function openChooser(opener) {
    if (!shown || switcher.hidden || !matches(scope, active()) || d.querySelector('dialog[open]')) return;
    if (!chooser) {
      const close = () => closeChooser();
      chooser = w.VildaHomeWorkspace.createDialog({id: 'vhomeCompareMeasurements', titleId: 'vhomeCompareMeasurementsTitle',
        title: 'Wybierz pomiar', onApply: close, onClose: close});
      chooser.querySelector('.vhome-dialog-footer').remove();
      chooser.querySelector('.vhome-dialog-close').setAttribute('aria-label', 'Zamknij wybór pomiaru');
      chooser.setAttribute('aria-modal', 'true');
      chooser.addEventListener('keydown', event => {
        if (!event.target.classList.contains('vcomp-option')) return;
        const options = chooser.querySelectorAll('.vcomp-option');
        const targets = {ArrowDown: event.target.nextElementSibling, ArrowUp: event.target.previousElementSibling,
          Home: options[0], End: options[options.length - 1]};
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        targets[event.key]?.focus();
      });
    }
    const pair = shown.pair;
    const body = chooser.querySelector('.vhome-dialog-body');
    if (opener === latestButton) {
      const note = node('p', 'vcomp-choice-note', 'Nie można ustalić kolejności pomiarów. Wybierz wpis do porównania.');
      note.id = 'vhomeCompareMeasurementsNote';
      chooser.setAttribute('aria-describedby', note.id);
      body.append(note);
    }
    const heading = node('div', 'vcomp-columns');
    heading.setAttribute('aria-hidden', 'true');
    for (const text of ['Data lub wiek', 'Źródło', 'Wzrost', 'Masa']) heading.append(node('span', '', text));
    const list = node('div', 'vcomp-choices');
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Pomiar do porównania');
    const labels = measurementLabels(pair.measurements);
    pair.measurements.forEach((item, index) => {
      const checked = pair.measurement ? item.id === pair.measurement.id :
        !pair.manualReference && item.source === 'visit' && item.row.visitId === pair.reference?.visitId;
      list.append(measurementOption(item, labels[index], checked));
    });
    body.append(heading, list);
    chooserOpener = opener;
    opener.setAttribute('aria-controls', chooser.id);
    opener.setAttribute('aria-expanded', 'true');
    w.VildaHomeWorkspace.fitDialog(chooser);
    chooser.showModal();
    chooserHistory = w.VildaHomeDialogHistory.create({isOpen: () => chooser.open, requestClose: () => closeChooser()});
    chooserHistory.enter();
    const focus = opener === latestButton ? list.firstElementChild : list.querySelector('[aria-pressed="true"]') || list.firstElementChild;
    focus.focus({preventScroll: true});
    body.scrollTop = opener === latestButton ? 0 : Math.max(0, focus.offsetTop - body.clientHeight / 2);
  }
  function createSwitcher() {
    switcher = node('div', 'vcomp-switch');
    switcher.hidden = true;
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Porównaj z');
    previousButton = button('Poprzednia wizyta', 'vhomeComparePrevious', () => changeMeasurement(null));
    latestButton = button('Ostatni pomiar', 'vhomeCompareLatest', () => {
      if (shown?.pair.latestMeasurement) changeMeasurement(shown.pair.latestMeasurement, true);
      else openChooser(latestButton);
    });
    otherButton = button('Inny pomiar', 'vhomeCompareOther', () => openChooser(otherButton));
    previousButton.prepend(icon('ClipboardList'));
    latestButton.prepend(icon('History'));
    otherButton.prepend(icon('List'));
    otherButton.append(icon('ChevronDown', 14));
    otherButton.setAttribute('aria-haspopup', 'dialog');
    otherButton.setAttribute('aria-expanded', 'false');
    switcher.append(previousButton, latestButton, otherButton);
  }
  function updateSwitcher(pair) {
    switcher.hidden = !pair.measurements.length || !pair.hasCurrentMeasurements;
    const direct = !pair.measurement && !pair.manualReference && pair.reference === pair.previous;
    previousButton.setAttribute('aria-pressed', String(direct));
    latestButton.setAttribute('aria-pressed', String(!!pair.measurement && scope.latest));
    otherButton.setAttribute('aria-pressed', String(!direct && !scope.latest));
    if (!pair.latestMeasurement) {
      latestButton.setAttribute('aria-haspopup', 'dialog');
      latestButton.setAttribute('aria-expanded', 'false');
    } else {
      latestButton.removeAttribute('aria-haspopup');
      latestButton.removeAttribute('aria-expanded');
    }
  }
  function updatePicker(pair) {
    const candidates = pair.manualCandidates;
    picker.hidden = !candidates.length;
    const previous = shown?.pair.manualCandidates;
    if (!previous || previous.length !== candidates.length || candidates.some((row, i) => row !== previous[i])) {
      const auto = node('option');
      auto.value = '';
      const labels = candidates.map(recordLabel);
      const counts = new Map(), positions = new Map();
      for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1);
      const options = candidates.map((row, i) => {
        const label = labels[i], number = (positions.get(label) || 0) + 1;
        positions.set(label, number);
        const option = node('option', '', counts.get(label) > 1 ? label + ' · zapis ' + number + ' z ' + counts.get(label) : label);
        option.value = row.visitId;
        return option;
      });
      recordSelect.replaceChildren(auto, ...options);
    }
    recordSelect.options[0].textContent = earlierId && pair.earlierMeasured?.visitId === earlierId ?
      'Porównanie z wcześniejszą wizytą' : 'Porównanie automatyczne';
    recordSelect.value = pair.manualReference?.visitId || '';
  }
  function hasAdditionalDetails(result, tiles) {
    if (!result.rows.length) return false;
    if (result.rows.length > tiles.length || result.referenceNote || result.context?.length) return true;
    if (tiles.some(row => Number.isFinite(row.deltaSds) ||
      Number.isFinite(row.percentileBefore) && Number.isFinite(row.percentileAfter) || row.detail)) return true;
    // The full tempo sentence may add a screening limit or other context.
    // The engine and the compact card use different separators for the same facts.
    const words = text => text.replace(/[\s:·—]+/g, ' ').trim();
    return !!result.velocity?.text && words(result.velocity.text) !== words(velocity.textContent);
  }
  function render(pair, result, mode) {
    const {current, previous, reference, earlierMeasured, manualReference} = pair;
    const changedBaseline = !pair.measurement && !manualReference && reference?.visitId !== previous?.visitId;
    const sourceDates = [reference, current].map(row => [dates.clinicalDate(row), dates.measurementDate(row)]);
    const earlierDay = earlierMeasured && dates.measurementDate(earlierMeasured);
    const birthDates = birthDateNotes(pair);
    const signature = JSON.stringify([birthDates, sourceDates, pair.elapsedDays, mode, result, current.visitId, previous?.visitId, reference?.visitId,
      earlierMeasured?.visitId, earlierDay, earlierMeasured && visitDay(earlierMeasured),
      pair.hasCurrentMeasurements, pair.hasReferenceMeasurements, !!manualReference, pair.undatedCount, pair.undatedMeasuredCount,
      pair.manualCandidates.map(row => [row.visitId, row.snapshotId, row.rev]),
      pair.measurements.map(item => item.id), pair.measurement?.id, pair.latestMeasurement?.id, scope.latest, scope.missing,
      current.payload.user?.age, current.payload.user?.ageMonths, current.payload.user?.dobISO]);
    if (shown?.signature === signature) return;
    closeChooser(false);
    updateSwitcher(pair);
    if (pair.measurement) {
      title.textContent = !pair.elapsedDays ? 'Porównanie z wybranym pomiarem' :
        scope.latest ? 'Zmiana od ostatniego pomiaru' : 'Zmiana od wybranego pomiaru';
    } else {
      title.textContent = manualReference ? 'Porównanie z wybranym zapisem' : previous && pair.undatedCount ? 'Porównanie pomiarów' :
        changedBaseline ? 'Zmiana od wcześniejszej wizyty' : defaultTitle;
    }
    visitInterval.textContent = intervalLabel(pair, result);
    if (visitInterval.textContent) visitInterval.prepend(icon('Clock', 15));
    renderSources(visitSources, pair, mode);
    birthDateNotice.replaceChildren(...birthDateText(birthDates));
    let message = '';
    if (pair.measurement) {
      if (!result.rows.length) message = 'Brak wspólnych parametrów w tych pomiarach.';
    } else if (manualReference) {
      if (!result.rows.length) message = 'W tych zapisach zmierzono różne parametry.';
    } else if (!pair.hasCurrentMeasurements) {
      message = mode === 'browse' ? 'Brak pomiarów na tej wizycie.' : 'Wpisz pomiar, aby zobaczyć zmianę.';
      const measured = pair.hasReferenceMeasurements ? reference : earlierMeasured;
      const measuredDay = measured && dates.measurementDate(measured);
      if (measuredDay) message += ' Pomiar z wcześniejszej wizyty · ' + day(measuredDay);
      else if (measured) message += ' Ostatnia wizyta z pomiarami · ' + visitDay(measured);
    } else if (!dates.clinicalDate(current)) message = 'Data wizyty nieustalona. Brak podstaw do wyboru poprzedniej wizyty.';
    else if (!previous) message = pair.undatedCount ? '' : 'Brak wcześniejszej wizyty do porównania.';
    else if (!pair.hasReferenceMeasurements) message = pair.undatedCount ? 'Wizyta porównawcza nie zawiera pomiarów.' : 'Poprzednia wizyta bez pomiarów.';
    else if (!result.rows.length) message = 'Na tych wizytach zmierzono różne parametry.';
    const missing = scope.missing ? 'Wybrany pomiar zmienił się lub jest niedostępny. Przywrócono porównanie automatyczne.' : '';
    stateText.textContent = [missing, message, manualReference || pair.measurement ? '' :
      undatedMessage(pair.undatedCount, pair.undatedMeasuredCount)].filter(Boolean).join(' ');
    updatePicker(pair);
    const primary = result.rows.filter(row => ['height', 'weight', 'bmi'].includes(row.key));
    const tiles = primary.length ? primary : result.rows.slice(0, 3);
    const manualMode = manualReference && mode;
    difference.hidden = !manualMode || !tiles.length;
    difference.textContent = difference.hidden ? '' : differenceLabel(mode);
    metrics.classList.toggle('vcomp-compact', !manualMode && !switcher.hidden && tiles.length > 0 &&
      tiles.every(row => !row.interpretation?.text && !row.patientWeights));
    metrics.replaceChildren(...tiles.map(row => compactMetric(row, manualMode)));
    velocity.replaceChildren();
    if (result.velocity?.value) {
      velocity.append(icon('TrendingUp', 20), 'Tempo wzrastania · ', node('strong', '', result.velocity.value));
      if (result.velocity.period) velocity.append(' (' + result.velocity.period + ')');
      if (result.velocity.assessment && isCaution(result.velocity.tone)) {
        const label = node('span', 'vcomp-interpretation', result.velocity.assessment);
        setClinicalTone(label, result.velocity.tone);
        velocity.append(' ', label);
      }
    } else if (result.velocityReason && !manualReference && !switcher.hidden) {
      velocity.append(icon('TrendingUp', 20), 'Tempo wzrastania ', node('span', 'vcomp-reason', result.velocityReason));
    }
    const offered = pair.hasCurrentMeasurements && earlierMeasured && earlierMeasured.visitId !== previous?.visitId;
    fallback.hidden = !!pair.measurement || !!manualReference || !offered && !changedBaseline;
    if (!fallback.hidden) fallback.textContent = changedBaseline ? (pair.undatedCount ? 'Wróć do automatycznego porównania' : 'Wróć do poprzedniej wizyty') :
      earlierDay ? 'Porównaj z pomiarem z ' + day(earlierDay) : 'Porównaj z wizytą z ' + visitDay(earlierMeasured);
    expand.hidden = !pair.measurement && !hasAdditionalDetails(result, tiles);
    retry.hidden = true;
    card.hidden = false;
    shown = {pair, result, mode, signature};
    if (dialog?.open) {
      if (!expand.hidden) renderDetails(shown);
      else closeDetails(false);
    }
  }
  function update() {
    const now = active();
    if (!now) { reset(); return; }
    if (!matches(scope, now)) {
      reset();
      subscribe(now.vault);
      scope = {...now, token: now.vault.captureSyncOperationSession()};
      read(scope);
      return;
    }
    if (!scope.rows) return;
    try {
      const draft = now.encounter.mode !== 'browse' ? w.VildaDataImportExport.captureCurrentUserDataReadOnly() : null;
      let pair = dates.select(now.patientId, scope.rows, now.encounter, draft, earlierId, scope.manualVisit, scope.choice, scope.birthDate);
      if (scope.choice && (pair.measurementMissing || scope.latest && pair.latestMeasurement?.id !== scope.choice)) {
        scope.choice = null;
        scope.latest = false;
        scope.missing = true;
        closeDetails(false);
        pair = dates.select(now.patientId, scope.rows, now.encounter, draft, null, null, null, scope.birthDate);
      }
      if (scope.manualVisit && !pair.manualReference) {
        scope.manualVisit = null;
        closeDetails(false);
      }
      if (!pair.current) { status('Nie można ustalić wizyty do porównania.', true); return; }
      const result = pair.manualReference ? clinical.compareUnordered(pair.manualReference, pair.current) :
        pair.reference ? clinical.compare(pair.reference, pair.current) : {rows: []};
      render(pair, result, now.encounter.mode);
    } catch (_) {
      status('Porównanie jest chwilowo niedostępne.', true);
    }
  }
  function start() {
    const form = d.getElementById('calcForm');
    if (!form || card || !dates || !clinical || !d.documentElement.classList.contains('vilda-home-workspace')) return;
    card = node('section', 'vcomp-card');
    card.id = 'vhomeVisitComparison';
    card.hidden = true;
    card.setAttribute('aria-labelledby', 'vhomeVisitComparisonTitle');
    const header = node('div', 'vcomp-heading');
    title = node('h2', '', defaultTitle);
    title.id = 'vhomeVisitComparisonTitle';
    title.setAttribute('aria-live', 'polite');
    visitInterval = node('p', 'vcomp-interval');
    visitSources = node('dl', 'vcomp-sources');
    birthDateNotice = node('p', 'vcomp-birth-date');
    createSwitcher();
    expand = button('Szczegóły porównania', 'vhomeVisitComparisonDetails', openDetails);
    expand.append(icon('ChevronRight', 15));
    expand.hidden = true;
    expand.setAttribute('aria-haspopup', 'dialog');
    header.append(title, visitInterval);
    stateText = node('p', 'vcomp-state');
    stateText.setAttribute('role', 'status');
    picker = node('div', 'vcomp-picker');
    picker.hidden = true;
    const pickerLabel = node('label', '', 'Wybierz zapis do porównania');
    recordSelect = node('select');
    recordSelect.id = 'vhomeVisitComparisonRecord';
    pickerLabel.htmlFor = recordSelect.id;
    recordSelect.addEventListener('change', () => {
      if (!shown || !matches(scope, active())) return;
      const record = shown.pair.manualCandidates.find(row => row.visitId === recordSelect.value);
      scope.choice = null;
      scope.latest = scope.missing = false;
      scope.manualVisit = record ? {visitId: record.visitId, snapshotId: record.snapshotId, rev: record.rev} : null;
      update();
    });
    picker.append(pickerLabel, recordSelect);
    difference = node('p', 'vcomp-difference');
    difference.hidden = true;
    metrics = node('dl', 'vcomp-metrics');
    velocity = node('div', 'vcomp-velocity');
    fallback = button('', 'vhomeVisitComparisonEarlier', () => {
      if (!shown || !matches(scope, active())) return;
      scope.missing = false;
      earlierId = shown.pair.reference?.visitId === shown.pair.earlierMeasured?.visitId ? null : shown.pair.earlierMeasured?.visitId;
      update();
    });
    retry = button('Spróbuj ponownie', 'vhomeVisitComparisonRetry', invalidate);
    retry.hidden = fallback.hidden = true;
    const actions = node('div', 'vcomp-actions');
    actions.append(velocity, fallback, retry, expand);
    card.append(header, switcher, visitSources, birthDateNotice, stateText, picker, difference, metrics, actions);
    form.after(card);
    const host = form.closest('.container')?.parentElement;
    if (host) new w.MutationObserver(schedule).observe(host, {attributes: true, attributeFilter: ['data-vhome-screen']});
    if (w.frameElement?.classList.contains('app-pane')) {
      new w.MutationObserver(schedule).observe(w.frameElement, {attributes: true, attributeFilter: ['class', 'hidden']});
    }
    ['input','change','vilda:home-encounter-changed','vilda:initial-main-session-restore-settled','vilda:professional-summary-updated',
      'vilda:measurement-changed','vilda:therapy-points-changed','vilda:ds-source-state','vildaProAccessChanged'].forEach(name => d.addEventListener(name, schedule));
    ['vilda:patient-loaded','vilda:user-state-cleared','vilda:session-changed','vilda:data-applied'].forEach(name => d.addEventListener(name, invalidate));
    d.addEventListener('vilda:sync-merged', refreshArchive);
    w.addEventListener('storage', storageChanged);
    const shellDocument = w.frameElement?.classList.contains('app-pane') ? w.parent.document : null;
    let changes;
    function connect() {
      shellDocument?.addEventListener('vilda:sync-merged', refreshArchive);
      if (!changes && typeof w.BroadcastChannel === 'function') {
        try {
          changes = new w.BroadcastChannel('vilda-notes');
          changes.onmessage = event => recordChanged(event.data);
        } catch (_) { /* Storage notifications remain available. */ }
      }
    }
    connect();
    w.addEventListener('pageshow', connect);
    w.addEventListener('pageshow', schedule);
    w.addEventListener('pagehide', () => {
      shellDocument?.removeEventListener('vilda:sync-merged', refreshArchive);
      changes?.close(); changes = null;
      reset();
    });
    schedule();
  }
  d.addEventListener('vilda:home-workspace-ready', start);
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, {once: true}); else start();
})(window, document);
