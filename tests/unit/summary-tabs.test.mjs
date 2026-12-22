import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

function setup({ available = true, child = true, comparison = false, pending = false, missingController = false, readyState = 'complete', choice = null, comparisonState = 'unknown', gabinet = false, status = 'eligible', reason = undefined, professional = true, visit = null, intent = null } = {}) {
  const elements = [], subscribers = [], listeners = new Map();
  function element(tag = 'div') {
    const classes = new Set(), events = new Map();
    const node = { tagName: tag.toUpperCase(), children: [], parentNode: null, dataset: {}, attributes: {}, style: {}, hidden: false,
      setAttribute(key, value) { this.attributes[key] = value; }, removeAttribute(key) { delete this.attributes[key]; },
      classList: { toggle(key, active) { if (active) classes.add(key); else classes.delete(key); }, contains: key => classes.has(key) },
      replaceChildren(...next) { this.children.splice(0).forEach(c => { c.parentNode = null; }); next.forEach(c => this.appendChild(c)); },
      appendChild(child) { this.insertBefore(child, null); },
      insertBefore(child, before) {
        if (child.parentNode) child.parentNode.children.splice(child.parentNode.children.indexOf(child), 1);
        const at = before ? this.children.indexOf(before) : -1;
        if (at < 0) this.children.push(child); else this.children.splice(at, 0, child);
        child.parentNode = this;
      },
      querySelector(selector) { return selector === 'h3' ? this.children.find(c => c.tagName === 'H3') : null; },
      addEventListener(type, callback) { events.set(type, callback); },
      fire(type, fields = {}) { const event = { type, preventDefault: vi.fn(), ...fields }; events.get(type)?.(event); return event; },
      focus: vi.fn(),
      get nextSibling() { return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] || null; },
    };
    elements.push(node); return node;
  }
  const home = element(), card = element(), content = element(), heading = element('h3'), mount = element(), wrap = element();
  wrap.id = 'currentSummaryWrap';
  card.id = 'currentSummaryCard'; content.id = 'currentSummaryContent'; mount.id = 'vildaCentileLiveMount';
  card.dataset = { summaryAvailable: String(available), comparisonVisible: String(comparison), isChild: String(child) };
  home.appendChild(mount); home.appendChild(card); card.appendChild(heading); card.appendChild(content);
  if (gabinet) element('section').id = 'vhomeVisitComparison';
  const fields = { weight: element('input'), height: element('input') };
  Object.entries(fields).forEach(([id, field]) => Object.assign(field, { id, value: '' }));
  const doc = { readyState, documentElement: { classList: { remove: vi.fn(), toggle: vi.fn() } }, getElementById: id => elements.find(e => e.id === id), createElement: element,
    createComment: () => element('#comment'),
    addEventListener(type, callback) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(callback); },
    dispatchEvent(event) { for (const callback of listeners.get(event.type) || []) callback(event); },
  };
  const win = { document: doc, professionalMode: professional, clearTimeout: vi.fn(), location: { reload: vi.fn() }, VildaCentileLivePanel: missingController ? undefined : {}, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    sessionStorage: { getItem: key => key === 'vildaLoadChoiceV1' ? choice : key === 'vildaCurrentPatientId' && choice ? 'fictional-patient' : null },
    VildaSummaryComparison: { getState: () => ({ patientId: choice ? 'fictional-patient' : null, status: comparisonState }) },
    // Jak w vilda_centile_live_data.js: bez opcji pytamy tylko o siatkę nowej wizyty (centile-live-data.test.mjs, „measurement-mode”).
    VildaCentileLiveData: { getEligibility: options => choice === 'restore' && options?.mode !== 'summary'
      ? { status: 'ineligible', reason: 'measurement-mode' } : { status: pending ? 'pending' : status, reason }, subscribe: fn => subscribers.push(fn) } };
  if (visit) {
    win.VildaHomeEncounter = { state: id => id === 'fictional-patient' ? { visitId: null, busy: false, ...visit } : { mode: 'browse', visitId: null, busy: false } };
    win.VildaUiIntents = { peek: kind => kind === 'open-encounter' ? intent : null };
  }
  const changes = []; doc.addEventListener('vilda:summary-chart-state', event => changes.push(event.detail));
  loadBrowserScript('vilda_summary_tabs.js', win);
  return { win, doc, card, wrap, content, heading, mount, home, changes,
    summary: doc.getElementById('vildaSummaryTab'), chart: doc.getElementById('vildaSummaryChartTab'),
    panel: doc.getElementById('vildaSummaryChartPanel'),
    report: detail => doc.dispatchEvent({ type: 'vilda:professional-summary-updated', detail }),
    signal: event => subscribers.forEach(fn => fn(event)),
    setPending: value => { pending = value; },
    setStatus: (value, why) => { status = value; reason = why; },
    setComparison: value => { comparisonState = value; doc.dispatchEvent({ type: 'vilda:comparison-state' }); },
    // Wizyta należy do vilda_home_encounter.js: zmiana stanu to samo zdarzenie, bez nowego przeliczenia Podsumowania.
    setVisit: (value, resume = intent) => { visit = value; intent = resume; doc.dispatchEvent({ type: 'vilda:home-encounter-changed' }); },
    setChoice: value => { choice = value; },
    enter: values => Object.entries(values).forEach(([id, value]) => { fields[id].value = value; }),
  };
}

describe('professional summary tabs — stable DOM and chart ownership', () => {
  it('defaults to summary and moves the sole chart mount into the tab panel', () => {
    const e = setup();
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(e.mount.parentNode).toBe(e.panel);
    expect(e.panel.hidden).toBe(true);
    expect(e.content.hidden).toBe(false);
    expect(e.heading.hidden).toBe(true);
    expect(e.summary.attributes).toMatchObject({ role: 'tab', 'aria-selected': 'true', 'aria-controls': 'currentSummaryContent' });
  });

  it('keeps both buttons and selected chart through result updates caused by blur', () => {
    const e = setup();
    e.chart.fire('click');
    e.chart.fire('click'); // Already selected: no redundant chart teardown.
    const button = e.chart;
    e.report({ available: true, comparisonVisible: false, isChild: true });
    expect(e.doc.getElementById('vildaSummaryChartTab')).toBe(button);
    expect(e.win.VildaSummaryTabs.getState().selected).toBe('chart');
    expect(e.panel.hidden).toBe(false);
    expect(e.content.hidden).toBe(true);
    expect(e.changes).toHaveLength(2); // Initial placement and explicit selection only.
  });

  it('implements roving focus and keyboard selection without a form submit', () => {
    const e = setup();
    const event = e.summary.parentNode.fire('keydown', { key: 'End' });
    expect(event.preventDefault).toHaveBeenCalled();
    expect(e.chart.focus).toHaveBeenCalled();
    expect(e.summary.tabIndex).toBe(-1);
    expect(e.chart.tabIndex).toBe(0);
    e.summary.parentNode.fire('keydown', { key: 'Home' });
    expect(e.summary.focus).toHaveBeenCalled();
    expect(e.content.hidden).toBe(false);
    expect(e.summary.type).toBe('button');
  });

  it('resets selection on an ownership change and moves the mount home for comparison', () => {
    const e = setup();
    e.chart.fire('click');
    e.signal({ identityChanged: true, reason: 'patient-change' });
    expect(e.panel.hidden).toBe(true);
    e.report({ available: true, comparisonVisible: true, isChild: true });
    expect(e.mount.parentNode).toBe(e.home);
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(e.content.hidden).toBe(false);
    expect(e.heading.hidden).toBe(false);
    expect(e.content.attributes.role).toBeUndefined();
  });

  it('leaves the reserved dedicated slot during restore until ownership settles', () => {
    const e = setup({ pending: true });
    expect(e.mount.parentNode).toBe(e.home);
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    e.setPending(false); e.signal({ reason: 'startup-settled' });
    expect(e.mount.parentNode).toBe(e.panel);
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
  });

  it('keeps a selected chart in its summary slot during a same-owner save acknowledgement', () => {
    const e = setup();
    e.chart.fire('click');
    e.setPending(true);
    e.signal({ reason: 'patient-saved', identityChanged: false });
    e.report({ available: true, comparisonVisible: false, isChild: true });
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
    expect(e.mount.parentNode).toBe(e.panel);
    expect(e.changes).toHaveLength(2);
  });

  it('restores an explicitly selected chart only while the same correction still owns the choice', () => {
    const e = setup();
    expect(e.win.VildaSummaryTabs.captureChartSelection()).toBeNull();
    e.chart.fire('click');
    const resumeAfterCorrection = e.win.VildaSummaryTabs.captureChartSelection();
    e.signal({ identityChanged: true, reason: 'patient-loaded' });
    expect(e.panel.hidden).toBe(true);
    resumeAfterCorrection();
    expect(e.panel.hidden).toBe(false);
    e.summary.fire('click');
    resumeAfterCorrection();
    expect(e.panel.hidden).toBe(true);
  });

  it('waits for deferred scripts before deciding that the controller failed', () => {
    const e = setup({ missingController: true, readyState: 'interactive' });
    expect(e.mount.attributes['data-centile-live-state']).toBeUndefined();
    e.win.VildaCentileLivePanel = {};
    e.doc.dispatchEvent({ type: 'DOMContentLoaded' });
    expect(e.mount.attributes['data-centile-live-state']).toBeUndefined();
    expect(e.panel.hidden).toBe(true);
  });

  it('keeps Summary usable if the deferred chart controller failed and exposes its error only inside Chart', () => {
    const e = setup({ missingController: true });
    expect(e.content.hidden).toBe(false);
    expect(e.panel.hidden).toBe(true);
    expect(e.mount.attributes['data-centile-live-state']).toBe('error');
    expect(e.panel.attributes['data-chart-state']).toBe('error');
    e.chart.fire('click');
    expect(e.content.hidden).toBe(true);
    expect(e.panel.hidden).toBe(false);
    expect(e.mount.hidden).toBe(false);
    expect(e.win.location.reload).not.toHaveBeenCalled();
    e.summary.fire('click');
    expect(e.content.hidden).toBe(false);
    expect(e.panel.hidden).toBe(true);
  });

  it.each(['unknown', 'pending', 'error'])('keeps the dedicated slot when a New measurement comparison is %s', status => {
    const e = setup({ choice: 'new', comparisonState: status });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(e.mount.parentNode).toBe(e.home);
    expect(e.doc.documentElement.classList.toggle).toHaveBeenLastCalledWith('vilda-summary-comparison-reserved', true);
    e.signal({ reason: 'startup-settled' });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    e.setComparison('absent');
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(e.doc.documentElement.classList.toggle).toHaveBeenLastCalledWith('vilda-summary-comparison-reserved', false);
    expect(e.mount.parentNode).toBe(e.panel);
  });

  it.each(['unknown', 'pending', 'ready'])('keeps the summary tabs in the Gabinet when a New visit comparison is %s', status => {
    // P-GABINET-PODSUMOWANIE: the Analysis card owns the comparison there and hides the former one.
    const e = setup({ choice: 'new', comparisonState: status, gabinet: true });
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(e.doc.documentElement.classList.toggle).toHaveBeenLastCalledWith('vilda-summary-comparison-reserved', false);
    expect(e.mount.parentNode).toBe(e.panel);
    e.setComparison('ready');
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('summary');
  });

  it('does not wait for previous-measurement reads in Restore', () => {
    const e = setup({ choice: 'restore', comparisonState: 'pending' });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('summary');
    expect(e.mount.parentNode).toBe(e.panel);
  });

  it('does not replace the selected summary chart while a resolved absence is revalidating', () => {
    const e = setup({ choice: 'new', comparisonState: 'absent' });
    e.chart.fire('click');
    e.signal({ reason: 'patient-saved', identityChanged: false });
    e.setComparison('absent');
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
    expect(e.mount.parentNode).toBe(e.panel);
  });

  it.each([{ child: false }, { available: false }, { comparison: true }])('does not expose pediatric chart tabs for %o', options => {
    const e = setup(options);
    expect(e.summary.parentNode.hidden).toBe(true);
    expect(e.mount.parentNode).toBe(e.home);
  });

  const TEXT = 'Wpisz pomiary z wizyty, aby zobaczyć podsumowanie.';
  const texts = e => e.content.children.map(child => child.textContent);
  function stale(e) { const row = e.doc.createElement('div'); row.textContent = 'Tempo wzrastania: 4,1 cm/rok'; e.content.appendChild(row); }
  // Klasa z vilda_centile_live_panel.css pokazuje kartę mimo stylu renderera (P-STYLE: bez stylów na elementach).
  const shown = node => node.classList.contains('vilda-summary-guidance');
  // Jak renderProfessionalSummaryCardImmediately bez wyników: karta ukryta, stare wiersze zostają w DOM.
  function rendererWithoutResults(e, detail = {}) {
    e.card.style.display = e.wrap.style.display = 'none';
    e.report({ available: false, comparisonVisible: false, isChild: true, ...detail });
  }

  it('Gabinet: pusta nowa wizyta ma obie zakładki i jedno zdanie zamiast starych wierszy', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    stale(e);
    rendererWithoutResults(e);
    // start() pokazał już zdanie; stary wiersz dołożony później znika przy wymianie treści
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(e.summary.parentNode.hidden).toBe(false);
    expect(shown(e.card)).toBe(true);
    expect(shown(e.wrap)).toBe(true);
  });

  it('Gabinet: stare wiersze ukrytej karty nie wracają pod zakładkami', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true, pending: true });
    stale(e);
    rendererWithoutResults(e);
    expect(shown(e.card)).toBe(false);
    e.setPending(false); e.signal({ reason: 'startup-settled' });
    expect(texts(e)).toEqual([TEXT]);
    expect(shown(e.card)).toBe(true);
  });

  it('Gabinet: pierwsza cyfra i jej usunięcie nie zmieniają wybranej siatki', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.chart.fire('click');
    const before = e.changes.length;
    e.content.replaceChildren(); e.report({ available: true, comparisonVisible: false, isChild: true });
    rendererWithoutResults(e);
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
    expect(e.changes).toHaveLength(before);
    expect(texts(e)).toEqual([TEXT]);
  });

  function expectSavedVisitWithoutResults(e) {
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(e.summary.parentNode.hidden).toBe(true);
    expect(e.mount.parentNode).toBe(e.home);
    expect(texts(e)).toEqual([]);
    expect(shown(e.card)).toBe(false);
    expect(shown(e.wrap)).toBe(false);
  }
  // Jak renderer z wynikami: karta pokazana, wiersze wymienione, potem zdarzenie.
  function rendererWithResults(e, row = 'Waga: 47 kg') {
    e.card.style.display = e.wrap.style.display = 'block';
    const node = e.doc.createElement('div'); node.textContent = row; e.content.replaceChildren(node);
    e.report({ available: true, comparisonVisible: false, isChild: true });
  }

  it('Gabinet: zapisana wizyta bez pomiarów nie ma zakładek ani zdania, dopóki nie ma wyników', () => {
    // Decyzja właściciela 2026-12-22: w zapisanej wizycie (przegląd i edycja, wybór „restore”) nic się nie zmienia.
    const e = setup({ available: false, choice: 'restore', gabinet: true, visit: { mode: 'browse', visitId: 'wizyta-1' } });
    rendererWithoutResults(e);
    expectSavedVisitWithoutResults(e);
    e.setVisit({ mode: 'edit', visitId: 'wizyta-1' });
    e.enter({ weight: '47' });
    rendererWithoutResults(e);
    expectSavedVisitWithoutResults(e);
    e.enter({ height: '159' });
    rendererWithResults(e);
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(texts(e)).toEqual(['Waga: 47 kg']);
  });

  it('Gabinet: wizyta zakończona bez pomiarów od razu traci zakładki i zdanie, także przy powrocie do edycji', () => {
    const open = { mode: 'new', visitId: 'wizyta-1' };
    const e = setup({ available: false, choice: 'new', gabinet: true, visit: open });
    e.chart.fire('click');
    e.setVisit({ ...open, busy: true }); // trwa zapis
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
    // Zakończenie zostawia wybór „new” i dostępną siatkę; zmienia się tylko stan wizyty.
    e.setVisit({ mode: 'browse', visitId: 'wizyta-1' });
    expectSavedVisitWithoutResults(e);
    e.setVisit({ mode: 'browse', visitId: 'wizyta-1', busy: true }); // „Edytuj wizytę”: jeszcze przed wczytaniem zapisu
    expectSavedVisitWithoutResults(e);
    e.setChoice('restore');
    e.setVisit({ mode: 'edit', visitId: 'wizyta-1' });
    expectSavedVisitWithoutResults(e);
  });

  it('Gabinet: zakończona wizyta z wynikami zachowuje zakładki', () => {
    const e = setup({ available: true, choice: 'new', gabinet: true, visit: { mode: 'new', visitId: 'wizyta-1' } });
    e.chart.fire('click');
    e.setVisit({ mode: 'browse', visitId: 'wizyta-1' });
    e.report({ available: true, comparisonVisible: false, isChild: true });
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
  });

  it.each([
    ['w trakcie otwierania', { visit: { mode: 'browse', busy: true } }],
    ['po F5, przed wznowieniem', { visit: { mode: 'browse' }, intent: 'zaszyfrowany zamiar' }],
  ])('Gabinet: pusta nowa wizyta %s ma od razu zakładki, a siatka nie zmienia potem miejsca', (_name, options) => {
    // Do potwierdzenia wizyta jest „browse” bez numeru, tak jak po F5 wizyty już zakończonej.
    const e = setup({ available: false, choice: 'new', gabinet: true, ...options });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('summary');
    const placed = e.changes.length;
    e.setVisit({ mode: 'browse', busy: true });
    e.setVisit({ mode: 'new', visitId: 'wizyta-1' });
    expect(texts(e)).toEqual([TEXT]);
    expect(e.changes).toHaveLength(placed);
  });

  it('Gabinet: po F5 wizyta zakończona bez pomiarów nadal nie ma zakładek ani zdania', () => {
    expectSavedVisitWithoutResults(setup({ available: false, choice: 'new', gabinet: true, visit: { mode: 'browse' } }));
  });

  it.each([
    ['sama masa', { weight: '42' }, 'Wpisz także wzrost, aby zobaczyć podsumowanie.'],
    ['sam wzrost', { height: '159' }, 'Wpisz także masę, aby zobaczyć podsumowanie.'],
    ['ani masa, ani wzrost (np. samo ciśnienie)', {}, TEXT],
    ['zero to jeszcze nie pomiar', { weight: '0' }, TEXT],
  ])('Gabinet: zdanie bez wyników nazywa brakujący pomiar: %s', (_name, values, sentence) => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.enter(values);
    rendererWithoutResults(e);
    expect(texts(e)).toEqual([sentence]);
    expect(shown(e.card)).toBe(true);
    e.enter({ weight: '', height: '' });
    rendererWithoutResults(e);
    expect(texts(e)).toEqual([TEXT]);
  });

  it('Gabinet: zdanie nie zakrywa ani nie zastępuje wyników, także przy samym wzroście', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.enter({ height: '159' });
    rendererWithResults(e, 'Tempo wzrastania: 1,9 cm/rok');
    expect(texts(e)).toEqual(['Tempo wzrastania: 1,9 cm/rok']);
    expect(shown(e.card)).toBe(false);
    expect(shown(e.wrap)).toBe(false);
    e.setComparison('ready'); // kolejne odświeżenie zakładek też zostawia wiersze
    expect(texts(e)).toEqual(['Tempo wzrastania: 1,9 cm/rok']);
  });

  it.each(['pending', 'error'])('Gabinet: stan %s tej samej wizyty nie zabiera zakładek', status => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.chart.fire('click');
    e.setStatus(status); e.signal({ reason: 'vilda:dob-restored', identityChanged: false });
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'chart' });
  });

  it('Gabinet: blokada, wyczyszczenie i tryb Odtwórz chowają kartę otwartą tylko dla zdania', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    expect(shown(e.card)).toBe(true);
    e.setStatus('ineligible'); e.signal({ reason: 'vilda:auth-hidden', identityChanged: false });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(shown(e.card)).toBe(false);
    expect(shown(e.wrap)).toBe(false);
    expect(texts(e)).toEqual([]);
  });

  it.each([
    ['dorosły', { child: false, gabinet: true }], ['siatka niedostępna', { status: 'ineligible', gabinet: true }],
    ['siatka jeszcze ustalana', { status: 'pending', gabinet: true }], ['błąd bez Gabinetu', { status: 'error' }],
    ['formularz bez Gabinetu', { comparisonState: 'absent' }],
  ])('bez wyników i bez zakładek: %s', (_name, options) => {
    const e = setup({ available: false, choice: 'new', ...options });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(shown(e.card)).toBe(false);
    expect(texts(e)).toEqual([]);
  });

  it('Gabinet: przy wyłączonych wynikach lekarza zdanie nie zastępuje wpisanych pomiarów', () => {
    const e = setup({ available: true, choice: 'new', gabinet: true });
    e.win.professionalMode = false;
    e.wrap.style.display = e.card.style.display = 'none'; // renderer bez wyników
    e.report({ available: false, comparisonVisible: false, isChild: true });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(e.content.children.map(c => c.textContent)).not.toContain(TEXT);
    expect(shown(e.card)).toBe(false);
  });

  it('Gabinet: ukrycie panelu powłoki nie zwija karty, a blokada tak', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.chart.fire('click');
    e.setStatus('ineligible', 'inactive-document');
    e.signal({ reason: 'frame-visibility', identityChanged: true });
    // Powrót do Podsumowania po ukryciu panelu jest jak dotąd; karta zachowuje wysokość.
    expect(e.win.VildaSummaryTabs.getState()).toEqual({ mode: 'summary', selected: 'summary' });
    expect(shown(e.card)).toBe(true);
    e.setStatus('ineligible', 'locked');
    e.signal({ reason: 'lock', identityChanged: true });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(shown(e.card)).toBe(false);
  });

  it('arkusz pokazuje kartę ze zdaniem mimo stylu renderera, ale nie kartę wyłączoną w Ustawieniach', () => {
    const css = fs.readFileSync(new URL('../../vilda_centile_live_panel.css', import.meta.url), 'utf8');
    expect(css).toContain('#currentSummaryWrap.vilda-summary-guidance:where(:not(.hidden-by-settings)),#currentSummaryCard.vilda-summary-guidance{display:block!important}');
    // Zdanie jest jedyną treścią karty: kontrast 5,13:1 na białym tle (WCAG AA wymaga 4,5:1).
    expect(css).toMatch(/\.vilda-summary-chart-empty\{[^}]*;color:var\(--text-muted\);/);
  });

  it('Gabinet: karta wyłączona w Ustawieniach nie zabiera siatki pustej wizyty z jej miejsca', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    e.wrap.classList.toggle('hidden-by-settings', true); // applyCardVisibilitySettings w index.html
    e.signal({ reason: 'frame-visibility', identityChanged: true });
    expect(e.win.VildaSummaryTabs.getState().mode).toBe('dedicated');
    expect(e.mount.parentNode).toBe(e.home);
    expect(texts(e)).toEqual([]);
  });

  it('wybór zakładki siatki kończy edycję wzrostu lub masy, ale nie innego pola', () => {
    const e = setup({ available: false, choice: 'new', gabinet: true });
    for (const id of ['height', 'weight', 'dobInput']) {
      const field = { id, blur: vi.fn() };
      e.doc.activeElement = field;
      e.chart.fire('click');
      expect(field.blur).toHaveBeenCalledTimes(id === 'dobInput' ? 0 : 1);
    }
  });
});
