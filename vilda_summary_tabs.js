/* One stable tab shell for the standalone professional summary. The existing
 * centile controller keeps ownership of chart work and fullscreen rendering. */
(function (w) {
  'use strict';
  if (!w || w.VildaSummaryTabs) return;
  var d = w.document, card, wrap, content, mount, home, tabs, chartPanel, empty, guidance;
  var summaryButton, chartButton, heading, started = false, controllerChecked = false, missingRetryBound = false;
  var mode = 'dedicated', selected = 'summary', explicitChoices = 0;
  var information = { available: false, comparisonVisible: false, isChild: false };

  function state() { return { mode: mode, selected: selected }; }
  function announce() {
    d.dispatchEvent(new w.CustomEvent('vilda:summary-chart-state', { detail: state() }));
  }
  function missingController() {
    if (!controllerChecked || mode !== 'summary' || w.VildaCentileLivePanel) return;
    // All deferred scripts have settled. Keep the results usable and place an
    // honest recovery action only inside the explicitly selected chart tab.
    w.clearTimeout(w.__vildaCentileLiveBootTimer);
    w.clearTimeout(w.__vildaCentileLiveMessageTimer);
    d.documentElement.classList.remove('vilda-centile-live-booting');
    mount.hidden = false;
    mount.setAttribute('data-centile-live-state', 'error');
    mount.setAttribute('aria-busy', 'false');
    chartPanel.setAttribute('data-chart-state', 'error');
    var notice = d.getElementById('vildaCentileLiveLoading');
    var title = d.getElementById('vildaCentileLiveLoadingTitle');
    var message = d.getElementById('vildaCentileLiveLoadingMessage');
    var retry = d.getElementById('vildaCentileLiveRetry');
    if (notice) notice.hidden = false;
    if (title) title.hidden = false;
    if (message) {
      message.textContent = 'Nie udało się uruchomić siatki. Spróbuj ponownie.';
      message.hidden = false;
    }
    if (retry) {
      retry.textContent = 'Odśwież stronę';
      retry.hidden = false;
      if (!missingRetryBound) {
        retry.addEventListener('click', function () { w.location.reload(); });
        missingRetryBound = true;
      }
    }
  }
  function select(value, focus, notify) {
    var previous = selected;
    selected = value === 'chart' ? 'chart' : 'summary';
    var chart = mode === 'summary' && selected === 'chart';
    summaryButton.setAttribute('aria-selected', chart ? 'false' : 'true');
    chartButton.setAttribute('aria-selected', chart ? 'true' : 'false');
    summaryButton.tabIndex = chart ? -1 : 0;
    chartButton.tabIndex = chart ? 0 : -1;
    content.hidden = chart;
    chartPanel.hidden = !chart;
    card.setAttribute('data-summary-tab', chart ? 'chart' : 'summary');
    if (focus) (chart ? chartButton : summaryButton).focus();
    missingController();
    if (w.VildaSummaryLayout) w.VildaSummaryLayout.refresh();
    if (notify === true || notify !== false && previous !== selected) announce();
  }
  function choose(value, focus) {
    explicitChoices++;
    select(value, focus);
  }
  function captureChartSelection() {
    if (mode !== 'summary' || selected !== 'chart') return null;
    var choice = explicitChoices;
    return function () {
      if (mode === 'summary' && explicitChoices === choice) select('chart');
    };
  }
  function awaitingComparison() {
    // In the Gabinet the Analysis card "Zmiana od poprzedniej wizyty" owns the
    // comparison and the former card stays hidden. The summary never yields
    // its slot to that card, so there is nothing to reserve (P-GABINET-PODSUMOWANIE).
    if (d.getElementById('vhomeVisitComparison')) return false;
    var id, choice;
    try {
      id = w.sessionStorage.getItem('vildaCurrentPatientId') || w._vildaCurrentPatientId || null;
      choice = w.sessionStorage.getItem('vildaLoadChoiceV1');
    } catch (_) { return false; }
    if (!id || choice !== 'new') return false;
    var comparison = w.VildaSummaryComparison;
    var result = comparison && typeof comparison.getState === 'function' ? comparison.getState() : null;
    // A hidden comparison is not proof that no previous measurement exists.
    // Only its native read/render lifecycle can conclusively establish absence.
    return !result || result.status !== 'absent';
  }
  // P-GABINET-PODSUMOWANIE (decyzja właściciela 2026-12-21): a new Gabinet visit
  // keeps both tabs whenever its chart is available, also before the first
  // measurement. The default options ask for the "new visit" chart alone: a saved
  // visit gets its tabs with a measurement, as before (decyzja 2026-12-22). A failed
  // read keeps its Retry in the chart tab. A transient re-check or a hidden shell
  // pane never moves the chart. With doctor results off the renderer has no rows
  // even for entered measurements, so the sentence would be untrue. A card switched
  // off in Settings cannot show the tabs, so the chart keeps its own slot.
  function newVisitChart(state) {
    if (w.professionalMode !== true || !d.getElementById('vhomeVisitComparison')
      || wrap && wrap.classList.contains('hidden-by-settings') || visitFinished()) return false;
    if (state.status === 'eligible' || state.status === 'error') return true;
    return mode === 'summary' && (state.status === 'pending' || state.reason === 'inactive-document');
  }
  // A finished visit keeps the "new" choice, but it is saved and read-only: like any
  // other saved visit it gets no tabs and no request to enter measurements. While a
  // visit is being opened the encounter is busy, and after a reload an open visit has
  // its resume intent until it is verified, so its chart does not move twice.
  function visitFinished() {
    var encounter = w.VildaHomeEncounter, intents = w.VildaUiIntents, visit;
    if (!encounter) return false;
    try { visit = encounter.state(w.sessionStorage.getItem('vildaCurrentPatientId')); }
    catch (_) { return false; }
    return visit.mode === 'browse'
      && (!!visit.visitId || !visit.busy && !(intents && intents.peek('open-encounter')));
  }
  function entered(id) {
    var field = d.getElementById(id);
    return !!field && parseFloat(field.value) > 0;
  }
  // Weight and height give results only together, so with one of them name the other.
  // Any other entry (e.g. blood pressure) keeps the general sentence.
  function guidanceText() {
    var weight = entered('weight'), height = entered('height');
    if (weight && !height) return 'Wpisz także wzrost, aby zobaczyć podsumowanie.';
    if (height && !weight) return 'Wpisz także masę, aby zobaczyć podsumowanie.';
    return 'Wpisz pomiary z wizyty, aby zobaczyć podsumowanie.';
  }
  // The renderer hides the card without results with an inline style. A class
  // shows it with one sentence only while the tabs hold that visit's chart; the
  // renderer's own state stays untouched for the modules that read it.
  function presentGuidance() {
    var shown = guidance.parentNode === content;
    var needed = mode === 'summary' && !information.available;
    if (needed) {
      var message = guidanceText();
      if (guidance.textContent !== message) guidance.textContent = message;
    }
    if (needed && !shown) content.replaceChildren(guidance);
    if (!needed && shown) content.replaceChildren();
    [wrap, card].forEach(function (element) {
      if (element) element.classList.toggle('vilda-summary-guidance', needed);
    });
  }
  function update() {
    if (!started) return;
    // An intermediate summary written while a saved patient is restoring must
    // not take the reserved comparison/chart slot for a single paint.
    var data = w.VildaCentileLiveData;
    var eligibility = data && typeof data.getEligibility === 'function' ? data.getEligibility() : {};
    var pending = eligibility.status === 'pending';
    var comparisonReserved = information.isChild && awaitingComparison();
    d.documentElement.classList.toggle('vilda-summary-comparison-reserved', comparisonReserved);
    var next = !comparisonReserved && (information.available || newVisitChart(eligibility)) && information.isChild && !information.comparisonVisible && (!pending || mode === 'summary')
      ? 'summary' : 'dedicated';
    var changed = next !== mode;
    mode = next;
    tabs.hidden = mode !== 'summary';
    if (heading) heading.hidden = mode === 'summary';
    card.classList.toggle('vilda-summary-with-tabs', mode === 'summary');
    if (mode === 'summary') {
      if (mount.parentNode !== chartPanel) chartPanel.appendChild(mount);
      content.setAttribute('role', 'tabpanel');
      content.setAttribute('aria-labelledby', summaryButton.id);
    } else {
      if (mount.parentNode !== home.parentNode) home.parentNode.insertBefore(mount, home.nextSibling);
      content.removeAttribute('role');
      content.removeAttribute('aria-labelledby');
    }
    presentGuidance();
    if (changed) selected = 'summary';
    select(selected, false, changed);
  }
  function makeButton(id, text, panelId) {
    var button = d.createElement('button');
    button.type = 'button';
    button.id = id;
    button.textContent = text;
    button.className = 'vilda-summary-tab';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panelId);
    return button;
  }
  function start() {
    if (started) return;
    card = d.getElementById('currentSummaryCard');
    wrap = d.getElementById('currentSummaryWrap');
    content = d.getElementById('currentSummaryContent');
    mount = d.getElementById('vildaCentileLiveMount');
    if (!card || !content || !mount) return;
    started = true;
    home = d.createComment('Centile chart dedicated slot');
    mount.parentNode.insertBefore(home, mount);
    heading = card.querySelector('h3');
    tabs = d.createElement('div');
    tabs.className = 'vilda-summary-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Widok wyników pacjenta');
    summaryButton = makeButton('vildaSummaryTab', 'Podsumowanie', content.id);
    chartButton = makeButton('vildaSummaryChartTab', 'Siatka centylowa', 'vildaSummaryChartPanel');
    tabs.appendChild(summaryButton);
    tabs.appendChild(chartButton);
    card.insertBefore(tabs, content);
    chartPanel = d.createElement('div');
    chartPanel.id = 'vildaSummaryChartPanel';
    chartPanel.className = 'vilda-summary-chart-panel';
    chartPanel.setAttribute('role', 'tabpanel');
    chartPanel.setAttribute('aria-labelledby', chartButton.id);
    chartPanel.hidden = true;
    empty = d.createElement('p');
    empty.className = 'vilda-summary-chart-empty';
    empty.textContent = 'Uzupełnij wiek, płeć oraz wagę lub wzrost, aby zobaczyć siatkę.';
    chartPanel.appendChild(empty);
    guidance = d.createElement('p');
    guidance.className = 'vilda-summary-chart-empty';
    card.appendChild(chartPanel);
    summaryButton.addEventListener('click', function () { choose('summary'); });
    chartButton.addEventListener('click', function () {
      // A tap on a button does not blur the field on iOS. Choosing the chart
      // finishes the measurement edit, so the chart can take the typed value.
      var field = d.activeElement;
      if (field && (field.id === 'height' || field.id === 'weight')) field.blur();
      choose('chart');
    });
    tabs.addEventListener('keydown', function (event) {
      var value;
      if (event.key === 'Home') value = 'summary';
      else if (event.key === 'End') value = 'chart';
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') value = selected === 'chart' ? 'summary' : 'chart';
      else return;
      event.preventDefault();
      choose(value, true);
    });
    d.addEventListener('vilda:comparison-state', update);
    // Finishing a visit changes neither its measurements nor the load choice.
    d.addEventListener('vilda:home-encounter-changed', function () {
      if (!information.available) update();
    });
    d.addEventListener('vilda:professional-summary-updated', function (event) {
      information = event.detail || information;
      update();
    });
    var data = w.VildaCentileLiveData;
    if (data && typeof data.subscribe === 'function') data.subscribe(function (event) {
      if (event && event.identityChanged) select('summary');
      update();
    });
    information = {
      available: card.dataset.summaryAvailable === 'true',
      comparisonVisible: card.dataset.comparisonVisible === 'true',
      isChild: card.dataset.isChild === 'true'
    };
    update();
    function checkController() {
      controllerChecked = true;
      missingController();
    }
    if (d.readyState === 'complete') checkController();
    else d.addEventListener('DOMContentLoaded', checkController, { once: true });
  }
  w.VildaSummaryTabs = Object.freeze({ getState: state, refresh: update, captureChartSelection: captureChartSelection });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})(typeof window !== 'undefined' ? window : undefined);
