/* Estimated intake uses the same input, energy/risk, and presentation models
 * as the native card. Only Apply reaches the native shared history actors. */
(function (w, d) {
  'use strict';
  const tools = w.VildaHomeTools;
  if (!tools) return;

  const fields = [
    ['ageYears', 'intake-ageY', 'Wiek · lata', 1, 0, 130],
    ['ageMonths', 'intake-ageM', 'Wiek · miesiące', 1, 0, 11],
    ['height', 'intake-ht', 'Wzrost · cm', 'any'],
    ['weight', 'intake-wt', 'Masa · kg', 'any'],
  ];
  const rowIds = new WeakMap();
  const counts = new Intl.PluralRules('pl');
  const numbers = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 });
  let nextRowId = 0;
  const byId = id => d.getElementById(id);
  const nativeRows = () => Array.from(d.querySelectorAll('#intakeMeasurements .measure-row-intake'));
  const fieldControl = (node, className) => node.querySelector('.' + className);
  const event = name => new w.Event(name, { bubbles: true });

  function copyRow(node) {
    if (!rowIds.has(node)) rowIds.set(node, ++nextRowId);
    const locked = node.dataset.locked === 'true';
    const syncId = node.dataset.advIntakeSyncId || null;
    const advanced = syncId && w._findAdvRowBySyncId?.(syncId);
    // A legacy positional syncId can temporarily refer to a different manual
    // measurement. Only the native twin or a confirmed matching point owns GH.
    const uid = node.dataset.measurementUid || null;
    const dateISO = node.dataset.measurementDate || null;
    const ghTwin = !uid && !dateISO && advanced && w.VildaAdvancedGrowth?.matchesAdvancedIntakeMeasurement?.(advanced, node) ? advanced : null;
    const ghId = node.getAttribute('data-gh-id') || ghTwin?.getAttribute('data-gh-id') || null;
    const gh = !!ghId || node.getAttribute('data-gh-sync') === 'true' || ghTwin?.getAttribute('data-gh-sync') === 'true';
    const values = Object.fromEntries(fields.map(([key, className]) => [key, fieldControl(node, className).value]));
    return { id: rowIds.get(node), locked, gh, ghId, uid, dateISO, syncId, values,
      visitId: node.dataset.visitId || null, snapshotId: node.dataset.snapshotId || null };
  }

  const months = values => values.ageYears === '' && values.ageMonths === '' ? null : Number(values.ageYears) * 12 + Number(values.ageMonths);
  // One measurement in both histories. An empty field in the growth table does not make it another one.
  function sameObservation(growth, row) {
    if (months(growth.values) !== months(row.values) || growth.uid && row.uid && growth.uid !== row.uid
      || growth.dateISO && row.dateISO && growth.dateISO !== row.dateISO) return false;
    return ['height', 'weight'].every(key => growth.values[key] === '' || Math.abs(growth.values[key] - row.values[key]) <= .05 + 1e-9);
  }

  // P-SPOZYCIE-WZRASTANIE: measurements that only the growth history has. The application itself pairs the
  // tables of a new patient, so these count at once. Two saved histories stay apart until the doctor adds one.
  const paired = () => !w.vildaShouldPreserveRestoredGrowthSync?.('advanced', 'intake');
  function growthSources() {
    const state = w.vildaCurrentGrowthHistoryRestore?.();
    if (!w.VildaGrowthMode?.pro() || !w._advRows || !paired() && (!state || state.loading)) return [];
    const nodes = w._advRows().map(node => {
      if (!rowIds.has(node)) rowIds.set(node, ++nextRowId);
      const { measurementUid, measurementDate, visitId = null, snapshotId = null } = node.dataset, ghId = node.getAttribute('data-gh-id') || null;
      return { key: rowIds.get(node), node, uid: measurementUid || null, dateISO: measurementDate || null,
        visitId, snapshotId, ghId, gh: !!ghId || node.getAttribute('data-gh-sync') === 'true', values: Object.fromEntries(
          ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'].map((field, i) => [fields[i][0], node.querySelector(field)?.value || ''])) };
    });
    // The form of an adult does not show the rows of a saved visit. The save keeps them.
    const stored = !paired() && w.getUserBasics().ageMonths >= 216 && w.VildaDataImportExport.visitGrowthRows?.() || [];
    const text = value => value == null ? '' : String(value);
    return nodes.concat(stored.map((record, index) => {
      const age = Math.round(record.ageMonths ?? record.ageYears * 12);
      return { key: 'stored-' + index, record, uid: record.uid || null, dateISO: record.dateISO || null, ghId: record.ghId || null,
        visitId: record.visitId || null, snapshotId: record.snapshotId || null,
        gh: !!record.ghId || record.ghSync === true, values: { ageYears: text(Math.floor(age / 12)), ageMonths: text(age % 12),
          height: text(record.height), weight: text(record.weight) } };
    }).filter(item => !nodes.some(shown => item.uid ? shown.uid === item.uid : item.ghId ? shown.ghId === item.ghId
      : sameObservation(item, shown) && sameObservation(shown, item))))
      .filter(({ values }) => months(values) !== null && (Number(values.height) > 0 || Number(values.weight) > 0));
  }
  // The same measurement by its pair, identifier or treatment point, not by its values.
  function owns(item, row) {
    const syncId = item.node?.dataset.advIntakeSyncId, twin = syncId && w._findIntakeHistoryRowBySyncId(syncId);
    return !!twin && rowIds.get(twin) === row.id || (item.gh ? !!item.ghId && row.ghId === item.ghId : !!item.uid && row.uid === item.uid);
  }
  // P-SPOZYCIE-OBA-MIEJSCA (owner decision 2B): an older copy has no identifier, so only its age, height and weight can
  // point to its growth measurement. Exactly one measurement must fit on each side, and no identifier, day, visit or
  // treatment point may speak against it. The tolerance is that of the growth window (K13).
  function copyOf(row, rows, sources) {
    if (paired() || row.locked || row.gh || row.uid || !complete(row.values) || sources.some(item => owns(item, row))) return null;
    const near = values => complete(values) && months(values) === months(row.values)
      && ['height', 'weight'].every(key => Math.abs(values[key] - row.values[key]) <= .05 + 1e-9);
    if (rows.some(other => other.id !== row.id && !other.locked && near(other.values))) return null;
    const same = sources.filter(item => near(item.values)), manual = same.filter(item => !item.gh), item = manual[0];
    // An identifier repeated in the growth history names no single row, so a pair made with it would not carry the change.
    if (manual.length !== 1 || item.uid && sources.some(other => other !== item && !other.gh && other.uid === item.uid) || rows.some(other => owns(item, other)) || row.dateISO && row.dateISO !== item.dateISO
      || ['visitId', 'snapshotId'].some(key => row[key] && item[key] && row[key] !== item[key])) return null;
    // A treatment point saved from this very measurement has its identifier. Any other one is another measurement.
    const points = (Array.isArray(w.ghTherapyPoints) ? w.ghTherapyPoints : []).filter(Boolean).map(point => ({ uid: point.measurementUid,
      values: { ageYears: String(point.ageYears || 0), ageMonths: String(point.ageMonths || 0), height: point.height, weight: point.weight } }));
    return [...same.filter(other => other.gh), ...points].some(point => near(point.values) && !(item.uid && point.uid === item.uid)) ? null : item;
  }
  function growthOnly(rows, basics) {
    const sources = growthSources(), manual = sources.filter(item => !item.gh), taken = new Set(), found = new Set();
    const known = rows.filter(row => !row.locked && !blank(row.values));
    const take = (item, row) => { if (row) { taken.add(row); found.add(item); } };
    for (const item of sources) take(item, known.find(row => owns(item, row)));
    for (const item of manual) if (!found.has(item)) take(item, known.find(row => !taken.has(row) && sameObservation(item, row)));
    // A treatment point can be a copy of a growth or intake row, and any row a copy of the current visit.
    const current = { values: rows.find(row => row.locked)?.values || currentValues(basics) };
    return sources.filter(item => !found.has(item) && !(item.gh && [...manual.filter(row => !found.has(row)), ...known].some(row => sameObservation(item, row)))
      && !(current.values && sameObservation(item, current)));
  }
  function currentValues({ ageMonths, height, weight }) {
    if (!(height > 0 && weight > 0)) return null;
    return { ageYears: String(Math.floor(ageMonths / 12)), ageMonths: String(ageMonths % 12), height: String(height), weight: String(weight) };
  }
  // The growth measurement that stays when this row leaves the calculation. Null when there is none, when it lacks
  // a value that only the calculation has, or when the window could not show it any more, as with the current visit.
  function keptGrowth(row, rows, basics, copy) {
    if (row.locked || blank(row.values)) return null;
    const item = growthOnly(rows.filter(other => other !== row), basics).find(source => copy ? source.key === copy.key : owns(source, row));
    return item && complete(item.values) ? item.values : null;
  }
  function allRows() {
    const rows = nativeRows().map(copyRow), basics = w.getUserBasics(), ready = paired();
    const growth = growthOnly(rows, basics).map(({ key, node, uid, dateISO, gh, ghId, values }) =>
      ({ id: null, source: key, stored: !node, included: ready, locked: false, gh, ghId, uid, dateISO, syncId: null, values }));
    // The table of a new patient is filled with the current visit only when it is first used.
    const current = ready && !rows.some(row => row.locked) && currentValues(basics);
    // The doctor learns before a correction or a removal that it reaches the growth table too.
    // The rows of an adult's saved visit are not in the form. The save corrects or removes them by the identifier.
    const sources = ready ? [] : growthSources(), stored = sources.filter(item => item.record);
    const copies = new Map(rows.map(row => [row, copyOf(row, rows, sources)]));
    const listed = rows.map(row => ({ ...row, kept: ready ? null : keptGrowth(row, rows, basics, copies.get(row)), withdrawn: false,
      growthDay: copies.get(row)?.dateISO || null,
      linked: !row.locked && !row.gh && !blank(row.values) && (!!copies.get(row) || !!row.syncId && !!w._findAdvRowBySyncId?.(row.syncId) || stored.some(item => !item.gh && owns(item, row))) }));
    return [...current ? [{ id: 'current', locked: true, gh: false, ghId: null, uid: null, dateISO: null, syncId: null, values: current }] : [], ...listed, ...growth];
  }

  function read() {
    const pal = byId('intakePal');
    if (!pal || !byId('intakeMeasurements') || byId('toggleIntakeCard')?.style.display === 'none'
        || !w.VildaAnorexiaRisk?.previewRiskAdjustment || !w.VildaEstimatedIntakeInputModel || !w.VildaEstimatedIntakeUI
        || !w.VildaEstimatedIntakeDomMount || !w.VildaEstimatedIntakeRuntime || !w.VildaEstimatedIntake
        || !w.VildaDataImportExport?.scheduleMainSessionSave || typeof w.vildaPersistScheduleSave !== 'function'
        || typeof w.vildaHandleIntakeHistoryAdd !== 'function' || typeof w.vildaHandleIntakeHistoryRowRemove !== 'function') return null;
    return {
      pal: pal.value,
      palOptions: Array.from(pal.options, option => [option.value, option.text]),
      nativePalDefault: w.__vildaIntakePalDefault || null,
      nativePalTouched: w.__vildaIntakePalTouched === true,
      source: d.querySelector('[name="dataSource"]:checked')?.value || null,
      population: w.VildaDsSource?.populacja?.() || 'OGOLNA',
      basics: w.getUserBasics(),
      paired: paired(),
      rows: allRows(),
    };
  }

  function element(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function describe({ ageYears, ageMonths, height, weight }, short) {
    const number = value => Number(value).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
    const years = Number(ageYears), rest = Number(ageMonths);
    const age = [years && years + ' ' + ({ one: 'rok', few: 'lata' }[counts.select(years)] || 'lat'), (rest || !years) && rest + ' mies.'].filter(Boolean).join(' ');
    return [...short ? [] : [age], height === '' ? 'brak wzrostu' : number(height) + ' cm', weight === '' ? 'brak masy' : number(weight) + ' kg'].join(' · ');
  }

  function mount(view, draft, edit) {
    const doc = view.document;
    const panel = element(doc, 'div', 'vhome-tool-intake-panel');
    const palMode = element(doc, 'p', 'muted');
    const openingPal = draft.pal;
    const updatePalMode = value => {
      palMode.textContent = draft.nativePalTouched || value !== openingPal
        ? 'Ustawienie własne' : 'Domyślnie jak w zaleceniach dietetycznych';
    };
    const pal = view.makeField({ key: 'pal', label: 'Poziom aktywności (PAL)', type: 'select', options: draft.palOptions }, draft, (key, value) => {
      updatePalMode(value);
      edit(key, value);
    });
    updatePalMode(draft.pal);
    view.controls.get('pal').id = 'intakePal';
    const list = element(doc, 'div', 'vhome-tool-intake-rows');
    list.id = 'intakeMeasurements';
    const outside = element(doc, 'section', 'vhome-tool-intake-outside');
    outside.setAttribute('aria-label', 'Pomiary tylko we „Wzrastaniu”');
    const add = element(doc, 'button', 'vhome-tool-action', 'Dodaj pomiar');
    add.type = 'button';
    panel.append(pal, palMode, outside, element(doc, 'h4', '', 'Pomiary historyczne'), list, add);
    view.input.append(panel);

    let rows = draft.rows.slice();
    const opening = new Map(rows.filter(row => row.source).map(row => [row.source, row.values]));
    // The draft follows what the doctor types, so the stored values are kept from the moment the window opened.
    const saved = new Map(rows.filter(row => row.id !== null).map(row => [row.id, row.values]));
    function updateRows() {
      edit('rows', rows);
    }
    const isOutside = row => row.withdrawn || !!row.source && !row.included;
    const include = indexes => {
      rows = rows.map((row, i) => !indexes.includes(i) ? row : row.source ? { ...row, included: true } : { ...row, withdrawn: false });
      draw(indexes[0]);
      updateRows();
    };
    function drawOutside() {
      const waiting = rows.map((row, index) => ({ row, index })).filter(({ row }) => isOutside(row))
        .map(({ row, index }) => ({ index, row: row.withdrawn ? { ...row, values: row.kept } : row }));
      outside.replaceChildren();
      outside.hidden = !waiting.length;
      if (!waiting.length) return;
      outside.append(element(doc, 'h4', '', 'Tylko we „Wzrastaniu”'),
        element(doc, 'p', '', 'Obliczenie nie uwzględnia ' + (waiting.length > 1 ? 'tych pomiarów.' : 'tego pomiaru.')));
      const button = (text, indexes) => {
        const control = element(doc, 'button', 'vhome-tool-action', text);
        control.type = 'button';
        control.addEventListener('click', () => include(indexes));
        return control;
      };
      waiting.forEach(({ row, index }) => {
        const item = element(doc, 'div', 'vhome-tool-intake-outside-row'), { values } = row;
        const month = rows.find((other, i) => i !== index && !blank(other.values) && !isOutside(other) && months(other.values) === months(values));
        const label = describe(values) + (row.gh ? ' · leczenie GH' : '');
        item.append(element(doc, 'span', '', label));
        if (month) item.append(element(doc, 'small', '', 'W tym miesiącu wieku obliczenie ma inny pomiar: ' + describe(month.values, true) + '.'));
        if (complete(values) && (!row.gh || row.ghId)) item.append(button('Dodaj do obliczenia', [index]));
        else if (!row.gh) item.append(button(values.weight === '' ? 'Dopisz masę i dodaj' : 'Dopisz wzrost i dodaj', [index]));
        item.dataset.index = index;
        item.querySelector('button')?.setAttribute('aria-label', item.querySelector('button').textContent + ': ' + label);
        outside.append(item);
      });
      const ready = waiting.filter(({ row }) => complete(row.values) && (!row.gh || row.ghId)).map(({ index }) => index);
      if (ready.length > 1) outside.append(button('Dodaj wszystkie (' + ready.length + ')', ready));
    }
    function draw(focusIndex) {
      drawOutside();
      list.replaceChildren();
      rows.forEach((row, index) => {
        if (isOutside(row)) return;
        const card = element(doc, 'div', 'measure-row-intake vhome-tool-intake-row');
        if (row.locked) card.dataset.locked = 'true';
        const readOnly = row.locked || row.gh;
        const title = row.locked ? 'Bieżąca wizyta' : row.gh ? 'Pomiar z leczenia GH' : 'Pomiar historyczny';
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', title);
        card.append(element(doc, 'h4', '', title));
        const both = row.source && !row.gh && !row.stored;
        if (row.source) card.append(element(doc, 'p', 'muted', 'Z „Wzrastania”' + (!both ? ''
          : draft.paired ? '. Poprawka i usunięcie obejmą oba miejsca.' : '. Poprawka obejmie oba miejsca.')));
        else if (row.linked) card.append(element(doc, 'p', 'muted', 'Poprawka i usunięcie obejmą też „Wzrastanie”.'));
        fields.forEach(([key, className, label, step, min, max]) => {
          const descriptor = { key, type: 'number', label, disabled: readOnly || row.stored && opening.get(row.source)[key] !== '', step };
          const control = view.makeField({ ...descriptor, min, max }, row.values, (name, value) => {
            rows = rows.map((previous, i) => i === index
              ? { ...previous, values: { ...previous.values, [name]: value } } : previous);
            updateRows();
          });
          const input = control.querySelector('input');
          // Already stored entries remain editable with their original values.
          if (!input.validity.valid) {
            input.removeAttribute('min');
            input.removeAttribute('max');
            input.step = 'any';
          }
          if (ageFromDate(row) && (key === 'ageYears' || key === 'ageMonths')) {
            input.readOnly = true;
            input.title = 'Wiek wynika z daty pomiaru. Datę możesz poprawić we Wzrastaniu.';
          }
          input.className = className;
          card.append(control);
        });
        // The growth history or the treatment point keeps the measurement, so a correction typed here is dropped too.
        if (row.kept) {
          const withdraw = element(doc, 'button', 'vhome-tool-action', 'Usuń z obliczenia');
          const values = saved.get(row.id);
          withdraw.type = 'button';
          withdraw.setAttribute('aria-label', withdraw.textContent + ': ' + describe(values));
          withdraw.addEventListener('click', () => {
            rows = rows.map((item, i) => i === index ? { ...item, values, withdrawn: true } : item);
            draw();
            updateRows();
            outside.querySelector('[data-index="' + index + '"] button')?.focus();
          });
          card.append(withdraw);
        }
        // Taking back an addition leaves the measurement in the growth history, unlike a removal.
        const undo = row.source && !draft.paired;
        if (undo || !readOnly && (row.id === null || Object.values(row.values).some(Boolean))) {
          const remove = element(doc, 'button', 'vhome-tool-action', undo ? 'Cofnij dodanie' : 'Usuń pomiar');
          remove.type = 'button';
          remove.addEventListener('click', () => {
            rows = undo ? rows.map((item, i) => i === index ? { ...item, included: false, values: opening.get(row.source) } : item)
              : rows.filter((_, i) => i !== index);
            draw(Math.min(index, rows.length - 1));
            updateRows();
          });
          card.append(remove);
        }
        list.append(card);
        if (index === focusIndex) (Array.from(card.querySelectorAll('input:enabled')).find((input, _, all) => row.source ? !input.value : input === all[0])
          || card.querySelector('button'))?.focus();
      });
      if (focusIndex !== undefined && !list.contains(doc.activeElement)) add.focus();
    }

    add.addEventListener('click', () => {
      rows = [...rows, { id: null, locked: false, gh: false, ghId: null, syncId: null,
        values: Object.fromEntries(fields.map(([key]) => [key, ''])) }];
      draw(rows.length - 1);
      updateRows();
    });
    draw();
  }

  function previewEnergy(input) {
    return w.energyBuildIntakeObservedState({ ...input, renderRisk: false });
  }

  function render(draft, view) {
    const doc = view.document;
    const inputAdapter = w.VildaEstimatedIntakeInputModel;
    const intake = w.VildaEstimatedIntake;
    const native = w.getVildaEstimatedIntakeCalculationModelDependencies();
    const dependencies = {
      ...native,
      energyBuildIntakeObservedState: previewEnergy,
      buildIntakeIntervals: intake.buildIntakeIntervals,
      intervalDependencies: { ...native.intervalDependencies, energyBuildIntakeObservedState: previewEnergy },
    };
    const input = inputAdapter.buildEstimatedIntakeCalcInputModel({ document: doc }, {
      getUserBasics: () => draft.basics,
      readIntakeRows: () => intake.readIntakeRows({ document: doc }),
    });
    const lastObserved = inputAdapter.buildEstimatedIntakeLastObservedModel(input, {}, dependencies);
    const model = intake.buildEstimatedIntakeCalculationModel(input, lastObserved, dependencies);
    const markup = w.VildaEstimatedIntakeUI.buildResultsHtml(model);
    const result = element(doc, 'div', 'vhome-tool-intake-result');
    const nativeResult = element(doc, 'div', 'result-box');
    nativeResult.id = 'intakeResults';
    const legend = element(doc, 'div', 'muted');
    legend.id = 'intakeLegend';
    const nativeLegend = byId('intakeLegend');
    if (nativeLegend) legend.append(...Array.from(nativeLegend.childNodes, node => doc.importNode(node, true)));
    w.VildaEstimatedIntakeDomMount.applyEstimatedIntakeResultsRenderModel({ res: nativeResult, legendEl: legend }, markup);
    const last = model.intervals.at(-1);
    if (last && Number.isFinite(last.intakePerDay) && Number.isFinite(last.energyDeltaPerDay)) {
      const summary = element(doc, 'section', 'vhome-tool-intake-kpis');
      summary.setAttribute('aria-label', 'Ostatni analizowany okres');
      const balance = (last.energyDeltaPerDay > 0 ? '+' : '') + numbers.format(last.energyDeltaPerDay);
      for (const [label, value] of [['Szacowane spożycie', numbers.format(last.intakePerDay)], ['Bilans energii', balance]]) {
        const item = element(doc, 'div', '');
        item.append(element(doc, 'span', '', label), element(doc, 'strong', '', value + ' kcal/d'));
        summary.append(item);
      }
      result.append(summary);
    }
    result.append(nativeResult, legend);
    const plan = model.postRenderRiskPlan;
    if (plan?.shouldRun) {
      const risk = previewEnergy({
        ageYears: plan.row.ageYears,
        ageMonthsOpt: (plan.row.ageMonths || 0) % 12,
        sex: plan.sex,
        weightKg: plan.row.weight,
        heightCm: plan.rowHeight,
        palInput: plan.pal,
        history: w.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(model.commitPlan.rows),
        intakeKcalPerDay: plan.intakeKcalPerDay,
        applyRiskAdjust: true,
      });
      if (risk.riskHtml) {
        // A small-child notice (level „info”) is not a warning: no severity on the result panel.
        const severity = { high: 'danger', info: 'info' }[risk.risk.level] || 'warn';
        const alert = element(doc, 'div', 'intake-alert ' + severity);
        alert.setAttribute('role', 'status');
        w.VildaHtml.setTrustedHtml(alert, risk.riskHtml, { context: 'home-tools:intake-risk' });
        nativeResult.append(alert);
        result.severity = { danger: 'danger', warn: 'warning' }[severity] || '';
      }
    }
    return result;
  }

  function sameValues(a, b) {
    return fields.every(([key]) => a[key] === b[key]);
  }

  function complete(values) {
    const { ageYears, ageMonths, height, weight } = values;
    return (ageYears !== '' || ageMonths !== '') && Number(ageYears) >= 0 && Number(ageMonths) >= 0
      && Number(height) > 0 && Number(weight) > 0;
  }

  function ageFromDate(row) {
    return !!(row.dateISO || row.growthDay) && !!w.VildaDobAge?.readISO?.();
  }

  function planRows(draft) {
    const originals = new Map(nativeRows().map(node => {
      const row = copyRow(node);
      return [row.id, { node, row }];
    }));
    const growth = new Map(growthOnly(Array.from(originals.values(), item => item.row), w.getUserBasics()).map(item => [item.key, item]));
    const nativeList = Array.from(originals.values(), item => item.row), sources = paired() ? [] : growthSources();
    // An older copy joins its growth measurement before the correction or the removal, so both places follow.
    const links = [], copy = original => copyOf(original.row, nativeList, sources);
    const keep = new Set(), shown = new Set();
    const edits = [], additions = [], joins = [], withdraw = [];
    const listed = draft.rows.some(row => row.withdrawn) ? allRows() : [];
    let current = null;
    if (draft.paired !== paired()) return null;
    for (const row of draft.rows) {
      if (row.id === 'current') { current = row.values; continue; }
      if (row.source) {
        const item = growth.get(row.source);
        if (!item || shown.has(row.source)) return null;
        shown.add(row.source);
        const changed = !sameValues(row.values, item.values);
        if (changed && (item.gh || ageFromDate(item) && months(row.values) !== months(item.values))) return null;
        if (row.included && (changed || !draft.paired) && !complete(row.values)) return null;
        joins.push({ ...item, values: row.values, changed, included: row.included });
        continue;
      }
      if (row.id === null) {
        if (!complete(row.values)) return null;
        // The current visit is not in its table yet. Entered by hand, it does not become a second measurement.
        if (!current || !sameMeasurement(current, row.values)) additions.push(row.values);
        continue;
      }
      const original = originals.get(row.id);
      if (!original || keep.has(row.id) || original.row.uid !== row.uid || original.row.dateISO !== row.dateISO) return null;
      keep.add(row.id);
      if (row.withdrawn) {
        if (!listed.some(item => item.id === row.id && item.kept)) return null;
        withdraw.push(original);
        continue;
      }
      if (sameValues(row.values, original.row.values)) continue;
      if (original.row.locked || original.row.gh || !complete(row.values)) return null;
      const twin = copy(original);
      if (ageFromDate({ ...original.row, growthDay: twin?.dateISO }) && ['ageYears', 'ageMonths'].some(key =>
        row.values[key] !== original.row.values[key])) return null;
      if (twin) links.push({ node: original.node, item: twin });
      edits.push({ ...original, values: row.values });
    }
    const remove = Array.from(originals.values()).filter(({ row }) => !keep.has(row.id));
    if (remove.some(({ row }) => row.locked || row.gh)) return null;
    for (const original of remove) {
      const twin = copy(original);
      if (twin) links.push({ node: original.node, item: twin });
    }
    const drop = Array.from(growth.values()).filter(item => !shown.has(item.key));
    if (drop.some(item => item.gh || !draft.paired)) return null;
    // The very measurement that the window shows from the growth history, entered by hand, is that measurement.
    const typed = new Set();
    const join = values => {
      // Entered again, it did not leave.
      const back = withdraw.findIndex(({ row }) => !row.gh && sameMeasurement(row.values, values));
      if (back >= 0) return withdraw.splice(back, 1).length > 0;
      const kept = remove.findIndex(({ node, row }) => links.some(link => link.node === node) && sameMeasurement(row.values, values));
      if (kept >= 0) {
        const [{ node }] = remove.splice(kept, 1);
        links.splice(links.findIndex(link => link.node === node), 1);
        return true;
      }
      const same = joins.filter(item => !item.gh && !typed.has(item) && sameMeasurement(item.values, values));
      const item = same.find(({ values: { weight } }) => weight !== '') || same[0];
      if (!item) return false;
      typed.add(item);
      const filled = { ...item.values, weight: item.values.weight || values.weight };
      Object.assign(item, { included: true, changed: item.changed || !sameValues(filled, item.values), values: filled });
      return true;
    };
    const entries = edits.filter(({ row }) => blank(row.values));
    for (const entry of entries) if (join(entry.values)) { edits.splice(edits.indexOf(entry), 1); remove.push(entry); }
    return { edits, additions: additions.filter(values => !join(values)), remove, drop, withdraw, links, joins: joins.filter(item => item.included) };
  }

  function validate(draft) {
    return draft.palOptions.some(([value]) => value === draft.pal) && !!planRows(draft);
  }

  function sameMeasurement(live, typed) {
    return months(live) === months(typed) && Number(live.height) === Number(typed.height)
      && (live.weight === '' || Number(live.weight) === Number(typed.weight));
  }

  // The event copies the values to the growth table. Without them the next pairing
  // of both tables removes the row as an empty one.
  function write(node, values) {
    const live = copyRow(node);
    if (!node.isConnected || live.locked || live.gh) return false;
    if (!live.uid && w.VildaGrowthMode?.pro()) {
      const uid = w.VildaDataImportExport.newMeasurementUid?.();
      if (!uid) return false;
      // Both rows of a pair without an identifier get it. With one named row, the correction would not reach the other.
      const twin = paired() && live.syncId && w._findAdvRowBySyncId(live.syncId);
      for (const row of [node, twin]) if (row && !row.dataset.measurementUid) row.dataset.measurementUid = uid;
    }
    fields.forEach(([key, className]) => { fieldControl(node, className).value = values[key]; });
    fieldControl(node, 'intake-ageY').dispatchEvent(event('input'));
    return true;
  }

  function add(values) {
    const before = new Set(nativeRows());
    if (w.vildaHandleIntakeHistoryAdd() !== true) return false;
    const node = nativeRows().filter(row => !before.has(row)).at(-1);
    return !!node && blank(copyRow(node).values) && write(node, values);
  }

  function blank(values) {
    return !Object.values(values).some(Boolean);
  }

  const intakeTwin = syncId => syncId && w._findIntakeHistoryRowBySyncId(syncId) || null;

  // The first entry in a row that a visit with two saved histories showed empty gets its own growth row.
  // Another measurement at this age has to be added, so that both tables keep it.
  function freeRow({ node, row }, values) {
    if (!blank(row.values)) return true;
    if (!node.isConnected || !blank(copyRow(node).values)) return false;
    return !!row.syncId || !!w.vildaCurrentGrowthHistoryRestore?.()?.first?.get(node)
      && !growthSources().some(item => months(item.values) === months(values));
  }

  function join(item) {
    let node;
    if (paired()) {
      node = item.node.isConnected && intakeTwin(item.node.dataset.advIntakeSyncId);
      if (!node) return !item.changed && !item.node.isConnected;
    } else node = w.vildaAddGrowthMeasurementToIntake?.(item.node || item.record);
    return !!node && (!item.changed || write(node, item.values));
  }

  function apply(draft, isCurrent) {
    if (!isCurrent() || typeof w.update !== 'function') return false;
    const pal = byId('intakePal');
    if (!pal || !Array.from(pal.options).some(option => option.value === draft.pal)) return false;
    const plan = planRows(draft);
    if (!plan) return false;
    // A bone age keeps a growth row that repeats the current visit, and pairing would then bring its intake copy back.
    const growth = plan.drop.map(item => item.node).concat(!paired() ? [] : plan.remove.filter(({ row }) => row.syncId && !blank(row.values))
      .map(({ row }) => w._findAdvRowBySyncId(row.syncId)).filter(node => node && !node.getAttribute('data-gh-id')));
    // Pairing first gives every measurement its row in both tables, so no later step can bring back an old value.
    if (paired() && Object.values(plan).some(list => list.length)) w._pairAdvancedAndIntakeRowsByOrder();
    // Pairing can replace the row of a measurement.
    const live = ({ node, row }) => node.isConnected ? node : !blank(row.values) && intakeTwin(row.syncId);
    for (const { node, item } of plan.links) if (!isCurrent() || w.vildaJoinIntakeCopyToGrowth?.(node, item.node || item.record) !== true) return false;
    const empty = plan.edits.filter(({ row }) => blank(row.values));
    for (const edit of plan.edits.filter(item => !empty.includes(item)).concat(empty)) {
      if (!isCurrent()) return false;
      const node = live(edit);
      if (node && freeRow({ ...edit, node }, edit.values)) {
        if (!write(node, edit.values)) return false;
      } else {
        if (!add(edit.values)) return false;
        // The added row took the entry, so its empty row goes with the removed ones.
        if (blank(edit.row.values)) plan.remove.push(edit);
      }
    }
    for (const item of plan.joins) if (!isCurrent() || !join(item)) return false;
    for (const values of plan.additions) if (!isCurrent() || !add(values)) return false;
    const gone = [];
    for (const item of plan.remove) {
      const node = live(item);
      // Pairing could remove the row, or fill an empty one with another measurement.
      if (node && (!blank(item.row.values) || blank(copyRow(node).values))) gone.push(node);
    }
    for (const node of gone) {
      if (!isCurrent()) return false;
      const { gh, values } = copyRow(node);
      if (gh) return false;
      // The table keeps its last empty row, which is not a measurement.
      if (node.isConnected && w.vildaHandleIntakeHistoryRowRemove(node) !== true && !blank(values)) return false;
    }
    for (const { node } of plan.withdraw) if (!isCurrent() || w.vildaWithdrawMeasurementFromIntake?.(node) !== true) return false;
    for (const node of growth) if (node.isConnected && (!isCurrent() || w.vildaHandleAdvancedMeasurementRowRemove(node) !== true)) return false;
    w.VildaBoneAge?.rowsEdited?.(true);
    if (!isCurrent()) return false;
    if (pal.value !== draft.pal) {
      pal.value = draft.pal;
      w.__vildaIntakePalTouched = true;
      w.__vildaIntakePalDefault = null;
      pal.dispatchEvent(event('change'));
    }
    if (!isCurrent()) return false;
    w.calcEstimatedIntake();
    if (!isCurrent()) return false;
    // The plan reads the history and energy estimate published by the intake
    // calculation. Reassess the goal before the user can reopen the plan.
    w.update();
    if (!isCurrent()) return false;
    w.vildaPersistScheduleSave();
    w.VildaDataImportExport.scheduleMainSessionSave();
    return true;
  }

  function historyCount(values) {
    return values?.rows.filter(row => !row.locked && !row.source && complete(row.values)).length || 0;
  }

  // Measurements that wait for Apply in this window.
  function pending(values) {
    return values.rows.some(row => row.source && row.included && complete(row.values));
  }

  function status(values) {
    if (!values) return 'Uzupełnij główny formularz';
    const count = historyCount(values);
    const outside = values.rows.filter(row => row.source).length;
    const growth = outside ? ' · ' + outside + ' tylko we „Wzrastaniu”' : '';
    if (!count) return outside ? 'Historia' + growth : 'Dodaj historię pomiarów';
    const noun = counts.select(count);
    const label = { one: 'wcześniejszy pomiar', few: 'wcześniejsze pomiary', many: 'wcześniejszych pomiarów' }[noun];
    return 'Historia · ' + count + ' ' + label + growth;
  }

  tools.register('intake', { read, mount, render, validate, apply, status, pending, hasData: values => historyCount(values) > 0 });
})(window, document);
