/* A single opt-in entry for the original chart generators and point annotations.
 * No PDF renderer, chart eligibility, reference or persisted schema is replaced. */
(function (w) {
  'use strict';
  if (w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true) return;
  var d = w.document, active = null, sequence = 0, cachedDialog = null;
  var draftChanges = new WeakMap(), watchedVaults = new WeakSet();
  function el(tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function byId(id) { return d.getElementById(id); }
  function exportOnly() { return w.VildaHomeGabinet?.visitMeasurementsReadOnly?.() === true; }
  function annotations() {
    // P-TEMPO-GH-KOPIA: kopia punktu GH to ten sam pomiar co jej wiersz historii. Zostaje na liście tylko z włączoną strzałką.
    var readings = w.VildaBoneAge?.therapyReadings?.();
    return [{ check: byId('advCurrentArrowEnable'), comment: byId('advCurrentArrowComment'), label: 'Bieżący pomiar' }]
      .concat(Array.from(byId('advMeasurements').querySelectorAll('.measure-row')).filter(function (row) {
        return !readings?.get(row)?.mirror || row.querySelector('.adv-arrow-enable')?.checked;
      }).map(function (row) {
        var age = row.querySelector('.adv-age-years').value, months = row.querySelector('.adv-age-months').value;
        return { check: row.querySelector('.adv-arrow-enable'), comment: row.querySelector('.adv-arrow-comment'),
          label: (age || '—') + ' lat ' + (months || '0') + ' mies. · ' + (row.querySelector('.adv-height').value || '—') + ' cm' };
      })).filter(function (item) { return item.check && item.comment; });
  }
  function values(record) { return JSON.stringify([record.points.map(function (p) { return [p.checked, p.text]; }), record.publication, record.layout]); }
  function ownerCurrent(record) {
    try { return record.options.valid() && JSON.stringify(record.options.snapshot()) === record.fingerprint
      && record.exportOnly === exportOnly()
      && record.population === population(record.patient)
      && record.originalPublication === byId('publicationChartsToggle').checked
      && record.originalLayout === d.querySelector('input[name="palPdfLayout"]:checked')?.value
      && record.points.every(function (point) { return point.node.check.isConnected && point.node.comment.isConnected
        && point.node.check.checked === point.originalChecked && point.node.comment.value === point.originalText; }); } catch (_) { return false; }
  }
  function current(record) { return record === active && ownerCurrent(record); }
  function ready(record) {
    if (active !== record || record.guard?.pending()) return false;
    if (current(record)) return true;
    close(true);
    return false;
  }
  function dirty(record) { return values(record) !== record.initial; }
  function close(force, fromHistory) {
    var record = active; if (!record) return true;
    if (!force && record.guard?.pending()) return false;
    if (!force && dirty(record) && !w.confirm('Odrzucić niezastosowane ustawienia i komentarze siatek?')) return false;
    active = null; record.guard?.dispose(); w.clearInterval(record.timer);
    record.dialog.close(); record.dialog.querySelector('.vhome-dialog-body').replaceChildren();
    record.dialog.querySelectorAll('[data-chart-heading]').forEach(function (node) { node.remove(); });
    if (!fromHistory && w.history.state?.vildaHomeDialog === record.historyToken) w.history.back();
    record.options.opener?.focus({ preventScroll: true }); return true;
  }
  function available(node) { return !!(node && !node.disabled && !node.hidden && node.style.display !== 'none'); }
  function population(patient) {
    if (!patient || !w.VildaDsSource?.getState) return 'OGOLNA';
    var state = w.VildaDsSource.getState();
    return state.patientId === patient && state.status === 'ready' ? state.population : null;
  }
  var presets = [
    { key: 'olaf', name: 'OLAF / OLA', age: '3–18 lat', source: 'OLAF', layout: 'portrait' },
    { key: 'pal-portrait', name: 'Palczewska', age: '1–18 lat', source: 'PALCZEWSKA', range: 'EXTENDED_ONLY', layout: 'portrait' },
    { key: 'pal-landscape', name: 'Palczewska', age: '1–18 lat', source: 'PALCZEWSKA', range: 'EXTENDED_ONLY', layout: 'landscape' },
    { key: 'pal-infant', name: 'Palczewska', age: '0–3 lata', source: 'PALCZEWSKA', range: 'INFANT_ONLY', layout: 'portrait' },
    { key: 'who', name: 'WHO', age: 'Poniżej 3 lat', source: 'WHO', layout: 'portrait' }
  ];
  var zemel = { key: 'ds', name: 'Zemel 2015', age: '0–20 lat', source: 'DS', layout: 'portrait' };
  function state(source) { return w.getCentileChartState?.(source); }
  function palPdfPlan() { return w.getPalczewskaPdfPlan?.() || state('PALCZEWSKA')?.palPlan; }
  function hasMeasurement() {
    return ['age', 'height', 'weight'].every(function (id) { return Number.isFinite(byId(id)?.valueAsNumber); });
  }
  function presetAvailable(preset) {
    if (preset.source === 'DS') return available(byId('generateDsCentileChart'));
    var native = state(preset.source);
    if (!native?.supported) return false;
    if (preset.range) {
      var mode = palPdfPlan()?.mode;
      return mode === preset.range || mode === 'CHOICE' || mode === 'BOTH_REQUIRED' && preset.range === 'EXTENDED_ONLY';
    }
    return true;
  }
  function nativeId(mode) { return mode === 'creator' ? 'openChartCreatorBtn' : 'openPublicationCreatorBtn'; }
  function canLaunch(mode, record) {
    return !record.exportOnly && hasMeasurement() && (mode !== 'publication' || record.population !== 'DS') && available(byId(nativeId(mode)));
  }
  function action(label, cls, click) {
    var button = el('button', cls, label); button.type = 'button';
    button.addEventListener('click', click); return button;
  }
  function showStage(record, stage) {
    if (!ready(record)) return;
    record.stage = record.exportOnly && (stage === 'creator' || stage === 'publication') ? 'choose' : stage; render(record);
    record.dialog.querySelector('[data-chart-back]')?.focus({ preventScroll: true });
  }
  function launchNative(record, id) {
    if (!ready(record)) return false;
    var node = byId(id);
    if (record.exportOnly && (id === nativeId('creator') || id === nativeId('publication'))) return false;
    if (dirty(record) || !hasMeasurement() || !available(node)) return false;
    close(true);
    if (!ownerCurrent(record)) return false;
    node.click();
    return true;
  }
  function changeMode(record, mode) {
    if (!ready(record)) return;
    if (canLaunch(mode, record)) { launchNative(record, nativeId(mode)); return; }
    showStage(record, mode);
  }
  async function generate(record, preset) {
    if (!ready(record)) return;
    if (dirty(record) || !hasMeasurement() || !presetAvailable(preset) || preset.source === 'PALCZEWSKA' && record.publication) return;
    var generator = preset.source === 'DS' ? w.VildaPublicationCreator?.generateDsChart :
      preset.source === 'PALCZEWSKA' ? w.generatePalczewskaCentileCharts : w.generateCentileChart;
    var status = record.dialog.querySelector('[data-chart-status]');
    if (typeof generator !== 'function') {
      status.textContent = 'Generator PDF jest niedostępny. Spróbuj ponownie.'; status.hidden = false;
      return;
    }
    // Reserve exactly one tab while the trusted click still has user activation.
    // After loading the PDF library, Safari may already reject a fresh window.open.
    var tab = w.open('about:blank', '_blank');
    if (!tab) {
      status.textContent = 'Przeglądarka zablokowała nową kartę. Zezwól na otwieranie wyskakujących okien i spróbuj ponownie.';
      status.hidden = false;
      return;
    }
    var url, displayed = false;
    try {
      tab.opener = null;
      close(true);
      var request = { source: preset.source, range: preset.range, layout: preset.layout, returnBlob: true,
        isCurrent: function () { return !tab.closed && ownerCurrent(record); } };
      var blob = await generator(request);
      if (!blob || !request.isCurrent()) return;
      url = w.URL.createObjectURL(blob);
      tab.location.replace(url);
      displayed = true;
    } catch (_) {
      if (!tab.closed && ownerCurrent(record)) w.alert('Nie udało się wygenerować pliku PDF. Spróbuj ponownie.');
    } finally {
      if (!displayed) {
        if (url) w.URL.revokeObjectURL(url);
        if (!tab.closed) tab.close();
      }
    }
  }
  function refresh(record) {
    var changed = dirty(record), dialog = record.dialog;
    var submit = dialog.querySelector('.vhome-dialog-apply');
    dialog.querySelector('.vhome-dialog-footer').hidden = record.stage === 'choose';
    submit.hidden = record.stage !== 'publication' || !record.settingsAvailable;
    submit.disabled = !changed;
    var status = dialog.querySelector('[data-chart-status]');
    var text = changed ? 'Zastosuj zmiany przed generowaniem siatek.' : '';
    status.hidden = !text; status.textContent = text;
    dialog.querySelectorAll('[data-chart-native]').forEach(function (button) {
      button.disabled = changed || !hasMeasurement() || !available(byId(button.dataset.chartNative));
    });
  }
  function apply(record) {
    if (!ready(record)) return;
    // Publication controls and point comments belong to the clinical working
    // copy. Browsing a saved visit only uses the native PDF request below;
    // its family and layout never dispatch to these canonical controls.
    if (record.exportOnly) return;
    if (!dirty(record)) return;
    close(true);
    if (!record.options.valid()) return;
    function notify(node, value, checked) {
      if (!record.options.valid()) return false;
      var property = checked ? 'checked' : 'value';
      if (node[property] !== value) {
        node[property] = value;
        node.dispatchEvent(new w.Event(node.type === 'text' ? 'input' : 'change', { bubbles: true }));
      }
      return record.options.valid();
    }
    // A native publication change refreshes layout controls from its preference.
    // Commit each original control together with its event, in native order.
    if (!notify(byId('publicationChartsToggle'), record.publication, true)) return;
    var layout = d.querySelector('input[name="palPdfLayout"][value="' + record.layout + '"]');
    if (layout && !notify(layout, true, true)) return;
    for (var point of record.points) {
      if (!notify(point.node.check, point.checked, true) || !notify(point.node.comment, point.text, false)) return;
    }
    if (!record.options.valid()) return;
    w.calculateGrowthAdvanced();
    if (!record.options.valid()) return;
    if (typeof w.vildaPersistFlushNow === 'function') w.vildaPersistFlushNow({ force: true });
    if (record.options.valid()) w.VildaDataImportExport.saveMainSessionNow();
  }
  function section(body, title) {
    var panel = el('section', 'vhome-charts-panel');
    panel.appendChild(el('h3', '', title)); body.appendChild(panel); return panel;
  }
  function tile(label, desc, click) {
    var button = action('', 'vhome-charts-tile', click);
    button.append(el('strong', '', label), el('span', '', desc)); return button;
  }
  function pdfTile(record, preset) {
    var both = preset.range === 'EXTENDED_ONLY' && palPdfPlan()?.mode === 'BOTH_REQUIRED';
    var pages = preset.source === 'OLAF' ? (hasMeasurement() ? w.getOlafCentilePdfPageCount?.() : null) :
      preset.range === 'EXTENDED_ONLY' ? (preset.layout === 'landscape' ? 1 : 2) + Number(both) : 1;
    var direction = preset.layout === 'landscape' ? (both ? 'Pion i poziom' : 'Poziom') : 'Pion';
    var age = both ? '0–3 i 1–18 lat' : preset.age;
    if (preset.source === 'OLAF' && pages === 2) age += ' + Palczewska poniżej 3 lat';
    var format = direction + (pages ? ' · ' + pages + (pages === 1 ? ' strona A4' : ' strony A4') : '');
    var button = action('', 'vhome-charts-tile vhome-charts-pdf', function () { generate(record, preset); });
    button.dataset.chartPreset = preset.key;
    button.dataset.layout = preset.layout;
    if (pages) button.dataset.pages = pages;
    if (preset.source === 'DS') button.dataset.chartNative = 'generateDsCentileChart';
    button.disabled = !hasMeasurement() || !presetAvailable(preset) || preset.source === 'PALCZEWSKA' && record.publication;
    button.setAttribute('aria-label', ['Generuj PDF', preset.name, age, format].join(', '));
    var copy = el('span', 'vhome-charts-copy'), generateLabel = el('span', 'vhome-charts-generate', 'Generuj PDF');
    copy.append(el('strong', '', preset.name), el('span', 'vhome-charts-age', age), el('span', 'vhome-charts-format', format));
    generateLabel.appendChild(chartIcon('external-link'));
    button.append(chartArt(preset.layout, pages || 1), copy, generateLabel);
    return button;
  }
  function renderChoice(record, body) {
    var pdf = section(body, 'Gotowe siatki PDF'), grid = el('div', 'vhome-charts-presets'), ready = hasMeasurement();
    pdf.classList.add('vhome-charts-ready');
    pdf.appendChild(el('p', 'vhome-charts-hint', 'Dokument uwzględni bieżącą wizytę i historię pomiarów.'));
    var choices = record.population === 'DS' ? [zemel] : presets.filter(presetAvailable);
    choices.forEach(function (preset) { grid.appendChild(pdfTile(record, preset)); });
    pdf.appendChild(grid);
    if (!ready) pdf.appendChild(el('p', 'vhome-growth-field-note', 'Uzupełnij wiek, masę i wzrost w formularzu wizyty.'));
    else if (!choices.some(presetAvailable))
      pdf.appendChild(el('p', 'vhome-growth-field-note', 'Brak dostępnych siatek dla wieku z bieżącego pomiaru.'));
    if (record.publication && choices.some(function (preset) { return preset.source === 'PALCZEWSKA'; })) {
      pdf.appendChild(el('p', 'vhome-growth-field-note', 'Zwykły PDF Palczewskiej wymaga wyłączenia ustawienia „Siatki do publikacji”.'));
      if ((record.exportOnly || !record.settingsAvailable) && typeof w.setPublicationChartsPreference === 'function' && !byId('publicationChartsToggle').disabled) {
        pdf.appendChild(action('Wyłącz „Siatki do publikacji” w ustawieniach użytkownika', 'vhome-growth-secondary', function () { useRegularPdf(record); }));
      } else if (!record.settingsAvailable) {
        pdf.appendChild(el('p', 'vhome-growth-field-note', 'W formularzu wybierz referencję Palczewskiej, aby otworzyć ustawienia publikacji.'));
      }
    }
    if (record.exportOnly) {
      var note = el('div', 'vhome-charts-note');
      note.append(chartIcon('lock'), el('p', '', record.population === 'DS' ? 'Kreator siatek jest dostępny w nowej lub edytowanej wizycie.' :
        'Kreator siatek i wersja do publikacji są dostępne w nowej lub edytowanej wizycie.'));
      body.appendChild(note);
      return;
    }
    var tools = section(body, 'Opracowanie siatek'), actions = el('div', 'vhome-charts-presets vhome-charts-tools');
    ['creator', 'publication'].filter(function (mode) { return mode !== 'publication' || record.population !== 'DS'; }).forEach(function (mode) {
      var item = mode === 'creator' ? ['Kreator siatek', 'Adnotacje i elementy wykresu'] : ['Siatki do publikacji', 'Palczewska · wersja czarno-biała'];
      var button = tile(item[0], item[1], function () { changeMode(record, mode); });
      button.dataset.chartMode = mode;
      if (canLaunch(mode, record)) button.dataset.chartNative = nativeId(mode);
      actions.appendChild(button);
    });
    tools.appendChild(actions);
    if (record.settingsAvailable) body.appendChild(action('Ustawienia publikacji i komentarze', 'vhome-charts-back', function () {
      showStage(record, 'publication');
    }));
  }
  function selectField(parent, name, choices, value, change) {
    var label = el('label', 'vhome-charts-select', name), select = el('select');
    choices.forEach(function (item) { var entry = el('option', '', item[1]); entry.value = item[0]; select.appendChild(entry); });
    select.value = value; select.setAttribute('aria-label', name); label.appendChild(select); parent.appendChild(label);
    draftChanges.set(select, function () { change(select.value); }); return select;
  }
  var layouts = [['portrait', '2 strony A4 · pion'], ['landscape', '1 strona A4 · poziom']];
  function useRegularPdf(record) {
    if (!ready(record)) return;
    if (!record.publication || typeof w.setPublicationChartsPreference !== 'function') return;
    if (!w.setPublicationChartsPreference(false)) {
      var status = record.dialog.querySelector('[data-chart-status]');
      status.textContent = 'Nie udało się zmienić ustawienia publikacji.'; status.hidden = false;
      return;
    }
    // This is a lasting change to the user's document preference, not a
    // temporary render flag or an Apply of the saved visit's clinical data.
    record.publication = record.originalPublication = false;
    record.initial = values(record);
    if (!ready(record)) return;
    render(record);
    record.dialog.querySelector('[data-chart-preset^="pal-"]:enabled')?.focus({ preventScroll: true });
  }
  function renderPublication(record, body) {
    var settings = section(body, 'Ustawienia siatek Palczewskiej'), publication = byId('publicationChartsToggle');
    if (!record.settingsAvailable) {
      settings.appendChild(el('p', 'vhome-growth-field-note', 'Siatki do publikacji są dostępne dla referencji Palczewskiej w zakresie 1–18 lat.'));
      return;
    }
    var select = selectField(settings, 'Układ PDF', layouts, record.layout, function (value) { record.layout = value; refresh(record); });
    select.disabled = record.publication;
    var pubLabel = el('label', 'vhome-charts-check'), pub = el('input');
    pub.type = 'checkbox'; pub.checked = record.publication; pub.disabled = publication.disabled;
    pubLabel.append(pub, d.createTextNode('Siatki do publikacji')); settings.appendChild(pubLabel);
    var publicationNote = el('p', 'vhome-growth-field-note', 'Siatki do publikacji mają układ pionowy.');
    publicationNote.hidden = !record.publication; settings.appendChild(publicationNote);
    var points = el('div', 'vhome-charts-points');
    record.points.forEach(function (point) {
      var line = el('div', 'vhome-charts-point'), label = el('label', 'vhome-charts-check'), check = el('input'), comment = el('input');
      check.type = 'checkbox'; check.checked = point.checked; label.append(check, d.createTextNode('Komentarz ze strzałką · ' + point.node.label));
      comment.type = 'text'; comment.value = point.text; comment.placeholder = 'Komentarz do punktu'; comment.setAttribute('aria-label', 'Komentarz · ' + point.node.label);
      comment.hidden = !point.checked; draftChanges.set(check, function () { point.checked = check.checked; comment.hidden = !point.checked; refresh(record); });
      draftChanges.set(comment, function () { point.text = comment.value; refresh(record); }); line.append(label, comment); points.appendChild(line);
    });
    points.hidden = !record.publication;
    draftChanges.set(pub, function () {
      record.publication = pub.checked; points.hidden = publicationNote.hidden = !record.publication;
      select.disabled = record.publication; refresh(record);
    });
    settings.appendChild(points);
    var tools = el('div', 'vhome-charts-extra');
    [['generatePalCentileChart', 'Generuj PDF z bieżącymi ustawieniami'], ['openPublicationCreatorBtn', 'Otwórz kreator adnotacji']].forEach(function (item) {
      var button = action(item[1], 'vhome-growth-secondary', function () { launchNative(record, item[0]); });
      button.dataset.chartNative = item[0]; tools.appendChild(button);
    });
    settings.appendChild(tools);
  }
  function render(record) {
    var body = record.dialog.querySelector('.vhome-dialog-body');
    var heading = record.dialog.querySelector('.vhome-dialog-heading');
    record.dialog.dataset.chartStage = record.stage;
    heading.querySelectorAll('[data-chart-heading]').forEach(function (node) { node.remove(); });
    body.replaceChildren();
    body.scrollTop = 0;
    if (record.stage !== 'choose' || record.options.onBack) {
      var back = action(record.stage === 'choose' ? '← Dokumenty pacjenta' : '← Wybór siatek', 'vhome-charts-back', function () {
        if (!ready(record) || dirty(record) && !w.confirm('Odrzucić niezastosowane ustawienia i komentarze siatek?')) return;
        if (record.stage !== 'choose') {
          record.layout = record.originalLayout; record.publication = record.originalPublication;
          record.points.forEach(function (point) { point.checked = point.originalChecked; point.text = point.originalText; });
          showStage(record, 'choose'); return;
        }
        if (current(record) && close(true)) record.options.onBack();
      });
      back.dataset.chartBack = ''; body.appendChild(back);
    }
    if (record.stage === 'choose') {
      var art = chartHeaderArt(), badge = el('span', 'vhome-charts-mode'), patient = el('p', 'vhome-charts-patient');
      var mode = record.patient && w.VildaHomeEncounter?.state(record.patient)?.mode;
      var label = record.exportOnly ? 'Podgląd wizyty' : mode === 'edit' ? 'Edycja wizyty' : mode === 'new' ? 'Nowa wizyta' : 'Bieżący pomiar';
      badge.append(chartIcon(record.exportOnly ? 'eye' : 'pencil'), d.createTextNode(label));
      patient.textContent = [record.name, record.age].filter(Boolean).join(' · ');
      [art, badge, patient].forEach(function (node) { node.dataset.chartHeading = ''; });
      heading.prepend(art, badge);
      heading.querySelector('h2').after(patient);
      renderChoice(record, body);
    } else {
      var context = el('div', 'vhome-charts-context');
      context.append(el('strong', 'vhome-dialog-context', record.name), el('p', 'vhome-growth-field-note', 'Dane pochodzą z bieżącej wizyty i historii pomiarów.'));
      body.appendChild(context);
      if (record.stage === 'publication') renderPublication(record, body);
      else section(body, 'Kreator siatek').appendChild(el('p', 'vhome-growth-field-note', 'Kreator jest dostępny, gdy wybrana w formularzu referencja obejmuje wiek pacjenta.'));
    }
    var status = el('p', 'vhome-growth-draft-status');
    status.dataset.chartStatus = ''; status.setAttribute('role', 'status'); body.appendChild(status);
    refresh(record);
  }
  function open(options) {
    if (active || d.querySelector('dialog[open]') || !options.valid()) return false;
    var base = options.snapshot(); if (!base) return false;
    var patient = base.owner.patient, sourcePopulation = population(patient);
    if (!sourcePopulation) return false;
    var readOnly = exportOnly(), mode = !readOnly && (options.mode === 'creator' || options.mode === 'publication') ? options.mode : 'choose';
    if (!options.replaceHistory && mode !== 'choose' && canLaunch(mode, { population: sourcePopulation, exportOnly: readOnly }) && options.valid()) {
      byId(nativeId(mode)).click(); return true;
    }
    if (w.VildaVault?.onLock && !watchedVaults.has(w.VildaVault)) {
      watchedVaults.add(w.VildaVault); w.VildaVault.onLock(function () { close(true); });
    }
    var publication = byId('publicationChartsToggle'), layout = d.querySelector('input[name="palPdfLayout"]:checked')?.value || 'portrait';
    var years = byId('age').valueAsNumber, months = byId('ageMonths')?.valueAsNumber || 0;
    var age = Number.isFinite(years) ? w.VildaDobAge?.describeAge({ years: years, ageMonths: months }) : '';
    var record = { options: options, stage: mode, patient: patient, population: sourcePopulation, exportOnly: readOnly, fingerprint: JSON.stringify(base),
      name: [byId('firstName').value, byId('lastName').value].filter(Boolean).join(' ') || 'Bieżący pomiar',
      age: age && (years === 0 ? months + ' mies.' : age.replace(/ 0 mies\.$/, '')),
      publication: publication.checked, originalPublication: publication.checked, layout: layout, originalLayout: layout,
      settingsAvailable: sourcePopulation !== 'DS' && state()?.source === 'PALCZEWSKA',
      points: annotations().map(function (point) { return { node: point, checked: point.check.checked, text: point.comment.value, originalChecked: point.check.checked, originalText: point.comment.value }; }),
      historyToken: 'growth-charts-' + Date.now() + '-' + (++sequence) };
    var dialog = cachedDialog || w.VildaHomeWorkspace.createDialog({ id: 'vhomeGrowthChartsDialog', titleId: 'vhomeGrowthChartsTitle', title: 'Generuj siatki',
      applyLabel: 'Zastosuj ustawienia', onApply: function () {
        if (active?.stage === 'publication') apply(active);
      }, onClose: function () { close(false); } });
    dialog.querySelector('.vhome-dialog-close').setAttribute('aria-label', 'Zamknij okno');
    cachedDialog = dialog; record.dialog = dialog; record.initial = values(record); active = record; render(record);
    dialog.vildaUnsaved = function () { return !!active && dirty(active); }; // P-WYLOGUJ-PYTANIE: jak w close()
    w.VildaHomeWorkspace.fitDialog(dialog); dialog.setAttribute('aria-modal', 'true'); dialog.showModal();
    w.history[options.replaceHistory ? 'replaceState' : 'pushState'](Object.assign({}, w.history.state, { vildaHomeDialog: record.historyToken }), '', w.location.href);
    record.guard = w.VildaProAccess?.guardView?.(dialog, {
      isCurrent: function () { return current(record); },
      onInvalid: function () { if (active === record) close(true); }
    });
    record.timer = w.setInterval(function () { ready(record); }, 250);
    dialog.querySelector('.vhome-dialog-close').focus({ preventScroll: true }); return true;
  }
  // Draft events do not reach canonical autosave or calculation listeners.
  ['input', 'change'].forEach(function (name) {
    w.addEventListener(name, function (event) {
      if (!active || !active.dialog.contains(event.target)) return;
      event.stopImmediatePropagation();
      if (!ready(active)) return;
      var change = draftChanges.get(event.target); if (change) change();
    }, true);
  });
  w.addEventListener('popstate', function () {
    if (active && w.history.state?.vildaHomeDialog !== active.historyToken && !close(false, true))
      w.history.pushState(Object.assign({}, w.history.state, { vildaHomeDialog: active.historyToken }), '', w.location.href);
  });
  function chartIcon(name) {
    var icons = { eye: 'Eye', pencil: 'Pencil', lock: 'LockKeyhole', 'external-link': 'ExternalLink' };
    var icon = w.lucide?.icons?.[icons[name]];
    if (icon) return w.lucide.createElement(icon, { width: 16, height: 16, 'aria-hidden': 'true', focusable: 'false' });
    return d.createTextNode('');
  }
  function svgElement(tag, attributes) {
    var node = d.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attributes).forEach(function (key) { node.setAttribute(key, attributes[key]); });
    return node;
  }
  function chartHeaderArt() {
    var svg = svgElement('svg', { class: 'vhome-charts-contours', viewBox: '0 0 270 140',
      preserveAspectRatio: 'none', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.2', 'aria-hidden': 'true', focusable: 'false' });
    [0, -10, -20, -30, -40].forEach(function (y) {
      svg.appendChild(svgElement('path', { d: 'M0 152C61 139 75 116 110 98S174 89 196 61S229 26 272 16', transform: 'translate(0 ' + y + ')' }));
    });
    return svg;
  }
  // Decorative sheet outlines illustrate only the document layout. No patient or reference values are plotted here.
  function chartArt(layout, pages) {
    var art = el('span', 'vhome-charts-art');
    art.setAttribute('aria-hidden', 'true');
    for (var layer = pages - 1; layer >= 0; layer--) {
      var sheet = el('span', 'vhome-charts-sheet');
      sheet.dataset.layer = String(layer);
      art.appendChild(sheet);
      if (layer) continue;
      var plots = el('span', 'vhome-charts-plots');
      sheet.append(el('span', 'vhome-charts-sheet-mark'), plots);
      var plotCount = layout === 'landscape' || pages === 1 ? 2 : 1;
      for (var i = 0; i < plotCount; i++) {
        var plot = svgElement('svg', { viewBox: '0 0 90 44', preserveAspectRatio: 'none', fill: 'none', stroke: 'currentColor', focusable: 'false' });
        plot.appendChild(svgElement('path', { d: 'M9 0v44m9 0V0m9 0v44m9 0V0m9 0v44m9 0V0m9 0v44m9 0V0m9 0v44M0 6h90m0 6H0m0 6h90m0 6H0m0 6h90m0 6H0m0 6h90', opacity: '.32', 'stroke-width': '.55' }));
        [0, 5, 10, 15].forEach(function (y) {
          plot.appendChild(svgElement('path', { d: 'M0 32C14 28 21 20 36 17S51 15 60 10S75 5 90 3', transform: 'translate(0 ' + y + ')' }));
        });
        plots.appendChild(plot);
      }
    }
    return art;
  }
  w.VildaHomeGrowthCharts = Object.freeze({ open: open });
})(typeof window !== 'undefined' ? window : globalThis);
