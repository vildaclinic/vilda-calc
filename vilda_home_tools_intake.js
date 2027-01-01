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
    return { id: rowIds.get(node), locked, gh, ghId, uid, dateISO, syncId, values };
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
      rows: nativeRows().map(copyRow),
    };
  }

  function element(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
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
    const add = element(doc, 'button', 'vhome-tool-action', 'Dodaj pomiar');
    add.type = 'button';
    panel.append(pal, palMode, element(doc, 'h4', '', 'Pomiary historyczne'), list, add);
    view.input.append(panel);

    let rows = draft.rows.slice();
    function updateRows() {
      edit('rows', rows);
    }
    function draw(focusIndex) {
      list.replaceChildren();
      rows.forEach((row, index) => {
        const card = element(doc, 'div', 'measure-row-intake vhome-tool-intake-row');
        if (row.locked) card.dataset.locked = 'true';
        const readOnly = row.locked || row.gh;
        const title = row.locked ? 'Bieżąca wizyta' : row.gh ? 'Pomiar z leczenia GH' : 'Pomiar historyczny';
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', title);
        card.append(element(doc, 'h4', '', title));
        fields.forEach(([key, className, label, step, min, max]) => {
          const descriptor = { key, type: 'number', label, disabled: readOnly, step };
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
        if (!readOnly && (row.id === null || Object.values(row.values).some(Boolean))) {
          const remove = element(doc, 'button', 'vhome-tool-action', 'Usuń pomiar');
          remove.type = 'button';
          remove.addEventListener('click', () => {
            rows = rows.filter((_, i) => i !== index);
            draw(Math.min(index, rows.length - 1));
            updateRows();
          });
          card.append(remove);
        }
        list.append(card);
        if (index === focusIndex && !readOnly) card.querySelector('input').focus();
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
        otherReasonInPlan: plan.otherReasonInPlan,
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
    return !!row.dateISO && !!w.VildaDobAge?.readISO?.();
  }

  function planRows(draft, nodes) {
    const originals = new Map(nodes.map(node => {
      const row = copyRow(node);
      return [row.id, { node, row }];
    }));
    const keep = new Set();
    const edits = [];
    const additions = [];
    for (const row of draft.rows) {
      if (row.id === null) {
        if (!complete(row.values)) return null;
        additions.push(row.values);
        continue;
      }
      const original = originals.get(row.id);
      if (!original || keep.has(row.id) || original.row.uid !== row.uid || original.row.dateISO !== row.dateISO) return null;
      keep.add(row.id);
      if (sameValues(row.values, original.row.values)) continue;
      if (original.row.locked || original.row.gh || !complete(row.values)) return null;
      if (ageFromDate(original.row) && ['ageYears', 'ageMonths'].some(key =>
        row.values[key] !== original.row.values[key])) return null;
      edits.push({ ...original, values: row.values });
    }
    const remove = Array.from(originals.values()).filter(({ row }) => !keep.has(row.id));
    if (remove.some(({ row }) => row.locked || row.gh)) return null;
    return { edits, additions, remove };
  }

  function validate(draft) {
    return draft.palOptions.some(([value]) => value === draft.pal) && !!planRows(draft, nativeRows());
  }

  function sameMeasurement(live, typed) {
    const age = values => Number(values.ageYears) * 12 + Number(values.ageMonths);
    return age(live) === age(typed) && Number(live.height) === Number(typed.height)
      && (live.weight === '' || Number(live.weight) === Number(typed.weight));
  }

  // The event copies the values to the growth table. Without them the next pairing
  // of both tables removes the row as an empty one.
  function write(node, values) {
    const live = copyRow(node);
    if (!node.isConnected || live.locked || live.gh) return false;
    if (!live.uid && w.VildaGrowthMode?.pro()) {
      // P-POMIAR-NOWY-W-MIESIACU: the identifier tells a corrected older measurement from a newly typed one.
      const corrected = live.values.height !== '' || live.values.weight !== '';
      const uid = w.VildaDataImportExport.newMeasurementUid?.(corrected ? 'm-earlier-' : undefined);
      if (!uid) return false;
      node.dataset.measurementUid = uid;
    }
    fields.forEach(([key, className]) => { fieldControl(node, className).value = values[key]; });
    fieldControl(node, 'intake-ageY').dispatchEvent(event('input'));
    return true;
  }

  // One Add can create many rows: it first fills an empty table with the current visit
  // and the growth history. The requested row is always the last one.
  function add(values, seen) {
    if (w.vildaHandleIntakeHistoryAdd() !== true) return false;
    const created = nativeRows().filter(row => !seen.has(row));
    const node = created.at(-1);
    if (!node || !blank(copyRow(node).values)) return false;
    // The window did not show these rows, so the doctor could enter the same measurement again.
    const twins = created.filter(row => !copyRow(row).gh && sameMeasurement(copyRow(row).values, values));
    const twin = twins.find(row => copyRow(row).values.weight !== '') || twins[0];
    if (twin && copyRow(twin).locked) return true;
    seen.add(twin || node);
    return write(twin || node, twin ? { ...copyRow(twin).values, weight: values.weight } : values);
  }

  function blank(values) {
    return !Object.values(values).some(Boolean);
  }

  // Two saved histories are never paired by position. The first entry in a row that such a visit showed empty
  // gets its own growth row. It stays alone when the growth table already holds this very measurement, which
  // the window did not show. Another measurement at this age has to be added, so that both tables keep it.
  function firstEntry(node, values, removed) {
    if (!w.vildaCurrentGrowthHistoryRestore?.()?.first?.get(node)) return false;
    const age = Number(values.ageYears) * 12 + Number(values.ageMonths), measured = w.vildaGrowthRowMeasurement;
    const same = (row, anyWeight) => {
      const [, height, weight] = measured(row);
      return measured(row)[0] === age && height === Number(values.height) && (weight === Number(values.weight) || anyWeight && !weight);
    };
    const atAge = w._advRows().filter(row => measured(row)[0] === age);
    const shown = nativeRows().some(row => row.dataset.locked !== 'true' && !removed.some(item => item.node === row)
      && !w._findAdvRowBySyncId(row.dataset.advIntakeSyncId) && same(row));
    return !atAge.length || !shown && atAge.some(row => w.vildaManualGrowthHistoryRow(row)
      && !w._findIntakeHistoryRowBySyncId(row.dataset.advIntakeSyncId) && same(row, true));
  }

  // Pairing can bring a removed measurement back as a new row, which the doctor must know about.
  function recreated(removed, seen) {
    const rows = nativeRows().filter(row => !seen.has(row)).map(copyRow).filter(row => !row.locked && !row.gh);
    return removed.some(({ row: { values } }) => !blank(values)
      && rows.some(row => sameMeasurement(row.values, values) && sameMeasurement(values, row.values)));
  }

  function apply(draft, isCurrent) {
    if (!isCurrent() || typeof w.update !== 'function') return false;
    const pal = byId('intakePal');
    if (!pal || !Array.from(pal.options).some(option => option.value === draft.pal)) return false;
    const plan = planRows(draft, nativeRows());
    if (!plan) return false;
    // Pairing can fill an empty row with a measurement the window did not show.
    const seen = new Set(nativeRows().filter(row => !blank(copyRow(row).values)));
    const empty = plan.edits.filter(({ row }) => blank(row.values));
    for (const { node, row, values } of plan.edits.filter(edit => !empty.includes(edit)).concat(empty)) {
      if (!isCurrent()) return false;
      // An empty row without its own growth row would be paired with such a measurement too.
      const free = !blank(row.values) || node.isConnected && blank(copyRow(node).values)
        && (!!row.syncId || firstEntry(node, values, plan.remove));
      if (free ? !write(node, values) : !add(values, seen)) return false;
      if (free) seen.add(node);
      // The added row took the entry, so its empty row goes with the removed ones.
      else if (!row.uid) plan.remove.push({ node, row });
    }
    for (const values of plan.additions) {
      if (!isCurrent() || !add(values, seen)) return false;
    }
    for (const { node, row } of plan.remove) {
      if (!isCurrent()) return false;
      const empty = blank(row.values);
      // Pairing could remove the row, or fill an empty one with a measurement the window did not show.
      if (!node.isConnected || empty && !blank(copyRow(node).values)) continue;
      if (copyRow(node).gh) return false;
      // The table keeps its last empty row, which is not a measurement.
      if (w.vildaHandleIntakeHistoryRowRemove(node) !== true && !empty) return false;
    }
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
    return !recreated(plan.remove, seen);
  }

  function historyCount(values) {
    return values?.rows.filter(row => !row.locked && complete(row.values)).length || 0;
  }

  function status(values) {
    if (!values) return 'Uzupełnij główny formularz';
    const count = historyCount(values);
    if (!count) return 'Dodaj historię pomiarów';
    const noun = counts.select(count);
    const label = { one: 'wcześniejszy pomiar', few: 'wcześniejsze pomiary', many: 'wcześniejszych pomiarów' }[noun];
    return 'Historia · ' + count + ' ' + label;
  }

  tools.register('intake', { read, mount, render, validate, apply, status, hasData: values => historyCount(values) > 0 });
})(window, document);
