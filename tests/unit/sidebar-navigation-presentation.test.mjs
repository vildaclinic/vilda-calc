import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

const source = fs.readFileSync(new URL('../../vilda_shell.js', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('/* Sidebar handoff is presentation only.'), source.indexOf('/* Menu actions follow the visible, ready form.'));
function events(object = {}) {
  const listeners = new Map();
  object.addEventListener = (type, fn) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); };
  object.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn);
  object.dispatch = (type, detail = {}, isTrusted = false) => { for (const fn of [...(listeners.get(type) || [])]) fn({ type, detail, isTrusted }); };
  return object;
}
function button() {
  const attrs = new Map();
  return { disabled: false, getAttribute: key => attrs.get(key) ?? null, hasAttribute: key => attrs.has(key),
    setAttribute: (key, value) => attrs.set(key, String(value)), removeAttribute: key => attrs.delete(key), click: vi.fn() };
}
function account() {
  const state = { user: 'fictional-owner', key: 1, unlocked: true };
  const vault = { getCurrentUser: () => ({ userId: state.user }), isUnlocked: () => state.unlocked,
    captureSyncOperationSession: () => ({ key: state.key }),
    assertSyncOperationSession: token => { if (token.key !== state.key || !state.unlocked) throw Error('Old synthetic key'); } };
  return { state, vault };
}
function fixture({ lateStartChip = false } = {}) {
  const local = new Map([['vilda:sharedLoadSeq', 'fictional-tab:7']]);
  const observers = [];
  class MutationObserver {
    constructor(callback) { this.callback = callback; this.targets = new Map(); this.records = []; observers.push(this); }
    observe(target, options) { this.targets.set(target, options); }
    disconnect() { this.targets.clear(); this.records = []; }
    takeRecords() { const records = this.records; this.records = []; return records; }
  }
  function chip() {
    const attrs = new Map();
    const node = { getAttribute: key => attrs.get(key) ?? null,
      setAttribute(key, value) {
        if (attrs.get(key) === String(value)) return;
        attrs.set(key, String(value));
        for (const observer of observers) {
          const options = observer.targets.get(node);
          if (!options?.attributes || options.attributeFilter && !options.attributeFilter.includes(key)) continue;
          observer.records.push({ type: 'attributes', target: node, attributeName: key });
          if (observer.scheduled) continue;
          observer.scheduled = true;
          queueMicrotask(() => {
            observer.scheduled = false;
            const records = observer.takeRecords();
            if (records.length) observer.callback(records, observer);
          });
        }
      },
      get className() { return attrs.get('class') || ''; },
      set className(value) { node.setAttribute('class', value); } };
    return node;
  }
  let patient = 'fictional-patient-a';
  const hostAccount = account(), clear = button();
  const host = { VildaVault: hostAccount.vault, localStorage: { getItem: key => local.get(key) ?? null }, MutationObserver };
  const document = { querySelector: () => clear };
  function pane(route, loaded = true) {
    const auth = account(), save = button(), scope = {};
    const state = { ready: true, decision: 'saved', cached: 'saved', reference: 'fictional-reference-46', documents: 'ready', decisionCurrent: true, stale: false };
    let statusChip = route === 'start' && lateStartChip ? null : chip();
    const doc = events({ getElementById: id => id === 'saveDataBtnSidebar' ? save : id === 'vildaPatientChip' ? statusChip : null });
    const api = { getCurrentDecision: vi.fn(() => ({ ready: state.ready, state: state.decision, scope })),
      isCurrentDecisionOwner: value => value === scope && state.decisionCurrent,
      isReadyForSharedReference: () => state.ready, getState: vi.fn(() => state.cached),
      getReferenceFingerprint: () => state.reference,
      _buildTitleAttr: value => value + ': synthetic saved metadata' };
    const documents = { getState: () => ({ disabled: state.documents !== 'ready', busy: state.documents === 'busy' }),
      getReadinessPhase: () => state.documents };
    const win = events({ document: doc, VildaVault: auth.vault, VildaSaveStatusIndicator: api,
      VildaPatientDocuments: documents, VildaPanelPacjent: { nieaktualny: () => state.stale } });
    const frame = { contentWindow: win, contentDocument: doc, hidden: route !== 'start', isConnected: true };
    const entry = { frame, loaded, navigationGeneration: loaded ? 1 : 0, stale: false };
    return { route, auth, save, doc, api, documents, win, frame, entry, state,
      get chip() { return statusChip; }, mountChip() { statusChip = chip(); return statusChip; } };
  }
  const panes = { start: pane('start'), docpro: pane('docpro'), lab: pane('lab'), klirens: pane('klirens') };
  delete panes.lab.win.VildaSaveStatusIndicator;
  const ctx = vm.createContext({ a: host, o: document, c: 'start', l: Object.fromEntries(Object.entries(panes).map(([route, pane]) => [route, pane.entry])),
    Ss_patientId: () => patient, Gp5_obcy: win => win.VildaPanelPacjent.nieaktualny(), Promise });
  vm.runInContext(block + source.slice(source.indexOf('var Sm_visit='), source.indexOf('function Sm_actionSource('))
    + funkcjaZ(source, 'Sn_headerPatient'), ctx);
  for (const pane of Object.values(panes)) ctx.Sp_bind(pane.entry);
  function navigate(route) {
    ctx.Sp_begin(route);
    panes[ctx.c].frame.hidden = true;
    ctx.c = route; panes[route].frame.hidden = false; ctx.Sp_target(panes[route].entry);
  }
  return { ctx, panes, host, hostAccount, clear, local, navigate, view: () => ctx.Sp_presentation(), setPatient: value => { patient = value; },
    observersFor: node => observers.filter(observer => observer.targets.has(node)), flushMutations: () => Promise.resolve() };
}

function returnFromDocpro() {
  const h = fixture(), { ctx, panes: { start, docpro } } = h;
  h.navigate('docpro');
  const id = ctx.Ss_patientId(), state = { mode: 'edit', visitId: 'v1', revision: 3, snapshotId: 's1' };
  const ticket = { patientId: id, visitId: state.visitId, save: vi.fn(), isCurrent: () => false };
  const header = { patientId: id, firstName: 'Fikcyjna', lastName: 'Testowa', ageLabel: '13 lat', ...state,
    get finishReason() { throw Error('A label must never inspect actions'); }, finish: vi.fn() };
  const loading = { dataset: { vhomeScreen: 'loading' } };
  start.doc.querySelector = () => loading;
  start.win.VildaPanelPacjent.wlasciciel = () => id;
  start.win.VildaHomeEncounter = { state: () => state, captureMenuSave: () => ticket };
  start.win.VildaHomeGabinet = { getHeaderPatient: () => header };
  start.win.VildaDataImportExport = { isMainSessionRestorePending: () => false };
  docpro.win.VildaDataImportExport = { getHomeVisitSaveAction: () => ticket };
  docpro.win.VildaUnsavedGuard = { run: vi.fn() };
  Object.assign(ctx, {
    Gp_w: route => h.panes[route].win, Sn_hasHomeNavigation: () => true, Sw_source: () => true,
    Sc_token: () => 'epoch', Sc_sync: () => 'epoch',
    Dpd_source: () => ({ ...docpro, generation: docpro.entry.navigationGeneration }),
  });
  ctx.Sm_parkMenuVisit(docpro.win);
  h.navigate('start');
  start.win.VildaHomeGabinet.getHeaderPatient = () => null;
  return { ...h, start, docpro, ticket, state, read: () => ctx.Sm_presentation() };
}

describe('DocPro → Start: display during the last frame of restoration', () => {
  it('retains only text while the form is not live and retires it at Start', () => {
    const { ctx, start, read } = returnFromDocpro();
    expect(ctx.Sn_headerPatient()).toBeNull();
    expect(read()).toMatchObject({ save: true, returnPatient: { firstName: 'Fikcyjna', lastName: 'Testowa' } });
    expect(read().returnPatient).not.toHaveProperty('finish');
    expect(ctx.Sm_availableVisit()).toBeNull();
    const previous = start.doc.querySelector;
    start.doc.querySelector = () => null;
    expect(read().returnPatient).toBeUndefined();
    expect(read().save).toBeNull();
    start.doc.querySelector = previous;
    expect(read().returnPatient).toBeUndefined();
  });

  it.each(['profile changed', 'selection changed'])('removes rendered text and accessible names when the view expires (%s)', async reason => {
    const { ctx, host, start, read, setPatient } = returnFromDocpro();
    const chrome = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
    const name = {}, meta = {}, open = button();
    const node = { querySelector: key => ({ '[data-menu-patient-name]': name, '[data-menu-patient-card]': open })[key] };
    ctx.o.querySelectorAll = key => key === '.chrome-menu-patient' ? [node] : [meta];
    host.VildaShell = { getPatientContextToken: ctx.Sc_token, isStartUnavailable: ctx.Sm_startUnavailable };
    Object.assign(ctx, {
      r: host, Ce: ctx.Ss_patientId, Cm_directory: null, Ch_headerPatient: ctx.Sn_headerPatient, Cm_hasGabinetAccess: () => true,
      Cm_homePatientPresentation: () => null, Cm_menuOwner: () => ({ vault: host.VildaVault }), Cm_navigationPresentation: read,
    });
    vm.runInContext(['Cm_selectedPatient', 'Cm_refreshMenuPatient', 'Cm_refreshMenuPatientMeta', 'Ch_attr', 'Ch_fullDate']
      .map(key => funkcjaZ(chrome, key)).join('\n'), ctx);
    host.VildaChrome = { refreshPatientChip: ctx.Cm_refreshMenuPatient };
    ctx.Cm_refreshMenuPatient();
    expect(name.textContent).toBe('Testowa Fikcyjna');
    expect(meta.textContent).toBe('13 lat');
    expect(open.getAttribute('aria-label')).toContain('Testowa Fikcyjna');
    if (reason === 'profile changed') start.doc.dispatch('vilda:patient-profile-changed');
    else setPatient('other');
    expect(read()).toBeNull();
    await Promise.resolve();
    expect(name.textContent).toBe('Wybrany pacjent');
    expect(meta.textContent).toBe('');
    expect(open.getAttribute('title')).toBe('Wybrany pacjent');
    expect(open.getAttribute('aria-label')).not.toContain('Testowa Fikcyjna');
  });

  it.each(['timeout', 'throwing readiness getter'])('keeps Save blocked through %s until the shell actually reveals Start', async reason => {
    const { ctx, start, ticket, read, host } = returnFromDocpro();
    const save = button(), tip = vi.fn();
    let pending = true, throwing = false;
    save.addEventListener = (name, handler) => { if (name === 'click') save.click = () => handler({ preventDefault() {} }); };
    start.entry.loadedDocument = start.doc;
    start.win.VildaHomeGabinet.showStart = vi.fn();
    start.doc.querySelector = selector => selector === '[data-vhome-screen]'
      ? { dataset: { vhomeScreen: pending ? 'analysis' : 'start' } } : null;
    start.doc.querySelectorAll = ctx.o.querySelectorAll = () => [];
    ctx.o.getElementById = () => save;
    start.win.VildaDataImportExport.isMainSessionRestorePending = () => {
      if (throwing) throw new Error('fictional restore failure');
      return pending;
    };
    ticket.isCurrent = () => !pending;
    ticket.save.mockResolvedValue(true);
    Object.assign(host, { AbortController, VildaChrome: { refreshPatientChip: vi.fn(), refreshMenuActions: read } });
    Object.assign(ctx, {
      Sn_target: { launch: true, route: 'start', owner: ctx.Sp_account(host), deadline: 0 },
      R: ['saveDataBtnSidebar'], lt: false, Dpd_tip: tip, Dpd_mirror: vi.fn(), Sm_refreshDocproVisitAccess: vi.fn(),
      Sn_patientSourceAccount: () => () => true, Sn_captureVisitReturn: () => ticket, Sm_actionSource: () => start.save,
      Sw_capture: () => start, Sw_current: () => true, N: () => null, X: vi.fn(), z: vi.fn(), Lt: vi.fn(),
      Sn_tryFocusPane: vi.fn(), ut: vi.fn(),
    });
    vm.runInContext(['Sn_deliverTarget', 'Sn_coverHome', 'Sn_failHome', 'Sn_revealHome', 'Sn_clearTarget', 'st', 'Mt']
      .map(name => funkcjaZ(source, name)).join('\n'), ctx);
    ctx.Mt();
    ctx.st();
    expect(save.getAttribute('aria-busy')).toBe('true');
    expect(read().returnPatient).toBeTruthy();

    throwing = reason === 'throwing readiness getter';
    if (throwing) {
      expect(() => ctx.st()).not.toThrow();
      expect(save.getAttribute('aria-disabled')).toBe('true');
      expect(save.getAttribute('aria-busy')).toBeNull();
      expect(read()).toBeNull();
    }
    ctx.Sn_deliverTarget();
    expect(start.frame.inert).toBe(true);
    expect(ctx.Lt).toHaveBeenCalledOnce();
    expect(read()).toBeNull();
    expect(host.VildaChrome.refreshPatientChip).toHaveBeenCalled();

    // The form, ticket and native Save are now ready. The error still covers
    // this frame, so neither the native action nor the parked visit may run.
    throwing = pending = false;
    save.click();
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.getAttribute('aria-busy')).toBeNull();
    expect(tip).toHaveBeenCalledWith(save, expect.stringContaining('Nie można potwierdzić wizyty'));
    expect(ctx.Sm_availableVisit()).toBeNull();
    expect(ctx.Sm_visitCurrent(ticket)).toBe(false);
    expect(start.save.click).not.toHaveBeenCalled();
    ctx.Sn_deliverTarget();
    await Promise.resolve();
    expect(start.frame.inert).toBe(false);
    expect(save.getAttribute('aria-disabled')).toBeNull();
    expect(ctx.Sm_availableVisit()).toBe(ticket);
    expect(ticket.save).not.toHaveBeenCalled();
    save.click();
    await Promise.resolve();
    expect(ticket.save).toHaveBeenCalledOnce();
  });

  it.each([
    ['patient', h => h.setPatient('other')],
    ['owner of Start', h => { h.start.win.VildaPanelPacjent.wlasciciel = () => 'other'; }],
    ['same patient selected again', h => { h.ctx.Sc_token = () => 'next'; }],
    ['visit', h => { h.state.visitId = 'v2'; }],
    ['visit date', h => { h.state.date = '2026-03-19'; }],
    ['visit mode', h => { h.state.mode = 'browse'; }],
    ['save ticket', h => { h.ctx.Sm_visit = null; }],
    ['revision', h => { h.state.revision++; }],
    ['conflict', h => { h.state.visitConflict = true; }],
    ['snapshot', h => { h.state.snapshotId = 's2'; }],
    ['source key', h => { h.docpro.auth.state.key++; }],
    ['Start key', h => { h.start.auth.state.key++; }],
    ['account lock', h => { h.hostAccount.state.unlocked = false; }],
    ['source document', h => { h.docpro.frame.contentDocument = {}; }],
    ['profile', h => h.start.doc.dispatch('vilda:patient-profile-changed')],
    ['sync', h => h.start.doc.dispatch('vilda:sync-merged')],
    ['incoming patient', h => { h.start.win.VildaDataImportExport.getPatientLoadPresentation = () => ({ state: 'loading' }); }],
    ['explicit load', h => h.start.doc.dispatch('vilda:patient-loaded')],
  ])('drops the label and rejects a request during a change of %s', async (_name, change) => {
    const h = returnFromDocpro();
    h.start.state.ready = false;
    expect(h.read()).toMatchObject({ state: 'saved', save: true, returnPatient: { patientId: h.ticket.patientId } });
    change(h);
    expect(h.read()).toBeNull();
    expect(h.ctx.Sm_availableVisit()).toBeNull();
    await h.ctx.Sm_saveFromMenu({});
    expect(h.ticket.save).not.toHaveBeenCalled();
  });
});

describe('sidebar presentation: actual production handoff, without action authority', () => {
  it('retains only Clear presentation from a verified empty form until the destination is ready', () => {
    const h = fixture(), source = h.panes.start, target = h.panes.docpro;
    h.setPatient(null);
    source.state.decision = source.state.cached = 'hidden';
    source.save.disabled = true; source.state.documents = 'unavailable';
    target.state.ready = false; h.navigate('docpro');
    expect(h.view()).toMatchObject({ state: null, save: null, documents: null, clear: true });
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    h.view(); h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view()).toMatchObject({ state: null, save: null, documents: null, clear: true });
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    target.state.ready = true;
    expect(h.view()).toBeNull();
    expect(h.clear.click).not.toHaveBeenCalled();
    for (const pane of Object.values(h.panes)) expect(pane.save.click).not.toHaveBeenCalled();
  });
  it.each([
    ['klirens', 'hidden', 'empty'], ['docpro', 'hidden', 'draft'], ['klirens', 'saved', 'empty'], ['docpro', 'dirty', 'draft'],
  ])('po zmianie planu nie przedstawia panelu %s jako wczytywanego (poprzedni stan: %s, dane: %s)', (route, state, planConflict) => {
    const h = fixture(), source = h.panes.start, target = h.panes[route];
    source.state.decision = source.state.cached = state;
    target.state.ready = false; h.navigate(route);
    expect(h.view()).toMatchObject({ clear: true });
    // Blokada, której nie da się jeszcze ocenić, jest nadal wczytywaniem.
    target.win.VildaPersistence = { isGrowthSessionBlocked: () => true };
    expect(h.view()).toMatchObject({ clear: true });
    target.api.getCurrentDecision.mockReturnValue({ ready: false, state: 'hidden', scope: {}, planConflict });
    target.frame.hidden = true; expect(h.view()).toMatchObject({ clear: true });
    target.frame.hidden = false; expect(h.view()).toBeNull();
    expect(h.clear.click).not.toHaveBeenCalled();
    for (const pane of Object.values(h.panes)) expect(pane.save.click).not.toHaveBeenCalled();
  });
  it.each(['unready', 'stale-scope'])('does not retain an unverified empty-form presentation: %s', reason => {
    const h = fixture(), source = h.panes.start;
    h.setPatient(null); source.state.decision = source.state.cached = 'hidden';
    if (reason === 'unready') source.state.ready = false;
    else source.state.decisionCurrent = false;
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).toBeNull();
  });
  it.each(['saved', 'dirty', 'new_patient', 'error'])('retires empty-form presentation when its source publishes %s', state => {
    const h = fixture(), source = h.panes.start;
    h.setPatient(null); source.state.decision = source.state.cached = 'hidden';
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).toMatchObject({ state: null, clear: true });
    source.state.cached = state; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view()).toBeNull();
  });
  it.each(['edit', 'clear', 'patient', 'account-key'])('retires empty-form presentation at the actual %s boundary', boundary => {
    const h = fixture(), source = h.panes.start;
    h.setPatient(null); source.state.decision = source.state.cached = 'hidden';
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).toMatchObject({ state: null, clear: true });
    if (boundary === 'edit') h.panes.docpro.doc.dispatch('input', {}, true);
    if (boundary === 'clear') h.panes.docpro.doc.dispatch('vilda:user-state-cleared');
    if (boundary === 'patient') h.setPatient('fictional-patient-b');
    if (boundary === 'account-key') h.hostAccount.state.key++;
    expect(h.view()).toBeNull();
  });
  it('uses a fresh readonly decision rather than the debounced Saved label', () => {
    const h = fixture(); h.panes.start.state.decision = 'dirty'; h.panes.docpro.state.ready = false;
    h.navigate('docpro');
    expect(h.view()).toEqual({ state: 'dirty', title: 'dirty: synthetic saved metadata', save: true, documents: true, clear: true });
    expect(h.panes.start.api.getCurrentDecision).toHaveBeenCalledOnce();
    expect(h.panes.start.api.getState).toHaveBeenCalledOnce();
    h.view(); h.view();
    expect(h.panes.start.api.getCurrentDecision).toHaveBeenCalledOnce();
    for (const p of Object.values(h.panes)) expect(p.save.click).not.toHaveBeenCalled();
    expect(h.clear.click).not.toHaveBeenCalled();
  });
  it.each(['saved', 'error'])('captures actual pending Saving with an unready live decision and follows native %s', outcome => {
    const h = fixture(), source = h.panes.start;
    let pending = true;
    source.state.ready = false; source.state.decision = 'hidden'; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: vi.fn(() => pending) };
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view().state).toBe('saving');
    expect(source.win.VildaDataImportExport.isSaveUserDataPending).toHaveBeenCalledTimes(2);
    pending = false; source.state.ready = true; source.state.cached = outcome;
    h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view().state).toBe(outcome);
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    expect(source.save.click).not.toHaveBeenCalled();
  });
  it.each(['saved', 'dirty', 'error'])('binds a late same-document chip on frame load and follows pending Save to %s through its observer', async outcome => {
    const h = fixture({ lateStartChip: true }), source = h.panes.start, originalDoc = source.doc;
    expect(source.chip).toBeNull();
    source.mountChip();
    // The shell binds the loading document before Chrome mounts its header,
    // then binds that same document again from the iframe's load listener.
    h.ctx.Sp_bind(source.entry);
    h.ctx.Sp_bind(source.entry);
    expect(source.frame.contentDocument).toBe(originalDoc);
    expect(h.observersFor(source.chip)).toHaveLength(1);
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('lab'); expect(h.view().state).toBe('saving');
    pending = false; source.state.ready = true; source.state.cached = outcome;
    source.chip.className = 'vilda-save-state--' + outcome;
    await h.flushMutations();
    expect(h.view().state).toBe(outcome);
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    expect(source.save.click).not.toHaveBeenCalled();
  });
  it('binds a newly mounted source chip at the navigation handoff without needing another frame load', async () => {
    const h = fixture({ lateStartChip: true }), source = h.panes.start;
    source.mountChip();
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('lab'); expect(h.view().state).toBe('saving');
    expect(h.observersFor(source.chip)).toHaveLength(1);
    pending = false; source.state.ready = true; source.state.cached = 'error';
    source.chip.setAttribute('title', 'Fictional late save failed'); await h.flushMutations();
    expect(h.view().state).toBe('error');
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
  });
  it('rebinds a replaced chip in the same document and disconnects its former observer', async () => {
    const h = fixture(), source = h.panes.start, oldChip = source.chip, [oldObserver] = h.observersFor(oldChip);
    source.mountChip(); h.ctx.Sp_bind(source.entry);
    expect(oldObserver.targets.size).toBe(0);
    expect(h.observersFor(source.chip)).toHaveLength(1);
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('lab'); expect(h.view().state).toBe('saving');
    pending = false; source.state.ready = true; source.state.cached = 'saved';
    oldChip.className = 'vilda-save-state--saved'; await h.flushMutations();
    expect(h.view().state).toBe('saving');
    source.chip.className = 'vilda-save-state--saved'; await h.flushMutations();
    expect(h.view().state).toBe('saved');
  });
  it.each(['patient', 'key', 'document'])('fences an already queued chip callback after the source %s boundary', boundary => {
    const h = fixture(), source = h.panes.start, originalDoc = source.doc, [observer] = h.observersFor(source.chip);
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => true };
    h.navigate('lab'); expect(h.view().state).toBe('saving');
    if (boundary === 'patient') h.setPatient('fictional-patient-b');
    if (boundary === 'key') source.auth.state.key++;
    if (boundary === 'document') {
      const replacement = events({ getElementById: () => null });
      source.frame.contentDocument = source.win.document = replacement;
      h.ctx.Sp_bind(source.entry);
      expect(observer.targets.size).toBe(0);
    }
    source.state.cached = 'error'; source.api.getState.mockClear();
    // A callback already delivered to the event loop may outlive disconnect.
    // Exercise that callback, rather than calling the shell status reader.
    const deliverOldCallback = () => observer.callback([{ type: 'attributes', target: source.chip, attributeName: 'class' }], observer);
    deliverOldCallback();
    expect(h.view()).toBeNull(); expect(source.api.getState).not.toHaveBeenCalled();
    if (boundary === 'patient') h.setPatient('fictional-patient-a');
    if (boundary === 'key') source.auth.state.key--;
    if (boundary === 'document') source.frame.contentDocument = source.win.document = originalDoc;
    deliverOldCallback(); expect(h.view()).toBeNull();
  });
  it.each(['missing', 'not-current'])('never treats a stale Saving label as a pending operation: %s', proof => {
    const h = fixture(), source = h.panes.start;
    source.state.ready = false; source.state.decision = 'hidden'; source.state.cached = 'saving';
    if (proof === 'not-current') source.win.VildaDataImportExport = { isSaveUserDataPending: () => false };
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).toBeNull();
  });

  it('retains a proven source Saving when the ready target still compares against the old reference', () => {
    const h = fixture(), source = h.panes.start, target = h.panes.docpro;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => true };
    target.state.cached = target.state.decision = 'dirty';
    h.navigate('docpro'); source.state.ready = true;
    expect(h.view()).toMatchObject({ state: 'saving', save: null, documents: null, clear: null });
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    expect(target.api.getCurrentDecision).not.toHaveBeenCalled();
    expect(source.save.click).not.toHaveBeenCalled(); expect(target.save.click).not.toHaveBeenCalled();
  });

  it('waits for native publication and exact reference adoption, then exposes genuine target Dirty', () => {
    const h = fixture(), source = h.panes.start, target = h.panes.docpro;
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    target.state.cached = target.state.decision = 'dirty';
    h.navigate('docpro');
    pending = false; source.state.reference = 'fictional-reference-47';
    expect(h.view().state).toBe('saving');
    source.state.ready = true; source.state.cached = 'saved'; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view()).toMatchObject({ state: 'saving', title: 'saving: synthetic saved metadata' });
    target.state.reference = source.state.reference;
    expect(h.view().state).toBeNull();
    expect(target.state.cached).toBe('dirty');
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
    expect(source.state.reference).toBe('fictional-reference-47');
  });

  it('keeps the original pending operation through a ready intermediate route', () => {
    const h = fixture(), source = h.panes.start;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => true };
    h.panes.docpro.state.cached = h.panes.docpro.state.decision = 'dirty';
    h.navigate('docpro'); h.navigate('lab');
    expect(h.view().state).toBe('saving');
    h.navigate('klirens'); expect(h.view().state).toBe('saving');
    expect(source.api.getCurrentDecision).toHaveBeenCalledOnce();
  });

  it('keeps reference adoption pending when the Save completes on a passive route', () => {
    const h = fixture(), source = h.panes.start, target = h.panes.docpro;
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('lab'); expect(h.view().state).toBe('saving');
    pending = false; source.state.ready = true; source.state.cached = 'saved';
    source.state.reference = 'fictional-reference-47'; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view().state).toBe('saved');
    h.navigate('docpro');
    expect(h.view()).toMatchObject({ state: 'saving', title: 'saving: synthetic saved metadata' });
    target.state.reference = source.state.reference; target.state.cached = 'dirty';
    expect(h.view().state).toBeNull();
  });

  it.each([false, true, null])('projects the original account storage on a passive route (session only: %s)', sessionOnly => {
    const h = fixture(), source = h.panes.start;
    const savedVisit = { sessionOnly, draft: false, hasRecord: true };
    source.api.getSavedVisitPresentation = vi.fn(() => savedVisit);
    source.state.ready = false; source.state.cached = 'saving';
    let pending = true;
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('lab');
    expect(h.view().state).toBe('saving');
    expect(source.api.getSavedVisitPresentation).not.toHaveBeenCalled();
    pending = false; source.state.ready = true; source.state.cached = 'saved';
    h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view()).toMatchObject({ state: 'saved', savedVisit });
    h.hostAccount.state.key++;
    expect(h.view()).toBeNull();
  });

  it.each(['input', 'change'])('a trusted target %s immediately retires a still-pending source Save', type => {
    const h = fixture(), source = h.panes.start;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => true };
    h.navigate('docpro'); expect(h.view().state).toBe('saving');
    h.panes.docpro.doc.dispatch(type, {}, true);
    expect(h.view()).toBeNull();
  });

  it('preserves native Error, then permanently gives status to a verified new target Save', () => {
    const h = fixture(), source = h.panes.start, target = h.panes.docpro;
    let sourcePending = true, targetPending = false;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => sourcePending };
    target.win.VildaDataImportExport = { isSaveUserDataPending: () => targetPending };
    h.navigate('docpro');
    sourcePending = false; source.state.ready = true; source.state.cached = 'error'; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view()).toMatchObject({ state: 'error', save: null, documents: null, clear: null });
    targetPending = true; target.state.ready = false; target.state.cached = 'saving';
    expect(h.view().state).toBeNull();
    targetPending = false;
    expect(h.view().state).toBeNull();
    source.state.cached = 'saved'; h.ctx.Sp_sourceStatus(source.doc);
    source.state.cached = 'error'; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view().state).toBeNull();
    target.state.ready = true; target.state.cached = 'dirty';
    expect(h.view().state).toBeNull();
  });

  it('releases a cancelled source Save to the target without waiting for Saved', () => {
    const h = fixture(), source = h.panes.start;
    let pending = true;
    source.state.ready = false; source.state.cached = 'saving';
    source.win.VildaDataImportExport = { isSaveUserDataPending: () => pending };
    h.navigate('docpro'); expect(h.view().state).toBe('saving');
    pending = false; source.state.ready = true; source.state.cached = 'dirty'; h.ctx.Sp_sourceStatus(source.doc);
    expect(h.view().state).toBeNull();
  });

  it('keeps a visible native Error, although the live comparison reports unsaved data', () => {
    const h = fixture(); h.panes.start.state.cached = 'error'; h.panes.start.state.decision = 'dirty';
    h.navigate('lab');
    expect(h.view().state).toBe('error');
  });
  it('ignores unchanged debounced Saved/title-only signals, but follows actual source state transitions', () => {
    const h = fixture(); h.panes.start.state.decision = 'dirty'; h.navigate('lab');
    h.ctx.Sp_sourceStatus(h.panes.start.doc, false);
    expect(h.view().state).toBe('dirty');
    h.panes.start.state.cached = 'saving'; h.ctx.Sp_sourceStatus(h.panes.start.doc, false);
    expect(h.view().state).toBe('saving');
    h.panes.start.state.cached = 'error'; h.ctx.Sp_sourceStatus(h.panes.start.doc, false);
    expect(h.view().state).toBe('error');
    expect(h.panes.start.api.getCurrentDecision).toHaveBeenCalledOnce();
  });
  it('keeps a verified same-visit own save and accepts its later native outcome without collecting hidden data', () => {
    const h = fixture(); h.panes.start.state.decision = 'dirty'; h.panes.start.state.cached = 'dirty'; h.navigate('lab');
    const receipt = { source: 'save', referenceVerified: true, patientId: 'fictional-patient-a', snapshotId: 'fictional-snapshot', applySequence: 4 };
    h.panes.start.win.VildaDataImportExport = { getCommittedSaveWitness: vi.fn(() => ({ patientId: receipt.patientId, sourcePatientId: receipt.patientId })) };
    h.panes.start.doc.dispatch('vilda:patient-loaded', receipt);
    expect(h.view().state).toBe('dirty');
    expect(h.panes.start.win.VildaDataImportExport.getCommittedSaveWitness).toHaveBeenCalledWith({ patientId: receipt.patientId, snapshotId: receipt.snapshotId, applySequence: 4 });
    h.panes.start.state.cached = 'saved'; h.ctx.Sp_sourceStatus(h.panes.start.doc, false);
    expect(h.view().state).toBe('saved');
    expect(h.panes.start.api.getCurrentDecision).toHaveBeenCalledOnce();
  });
  it('waits for native post-save publication instead of blessing the earlier Saved label', () => {
    const h = fixture(); h.panes.start.state.decision = 'dirty'; h.navigate('lab');
    h.panes.start.state.ready = false;
    h.panes.start.win.VildaDataImportExport = { getCommittedSaveWitness: () => ({ patientId: 'fictional-patient-a', sourcePatientId: 'fictional-patient-a' }) };
    h.panes.start.doc.dispatch('vilda:patient-loaded', { source: 'save', referenceVerified: true, patientId: 'fictional-patient-a', snapshotId: 'fictional-new', applySequence: 4 });
    expect(h.view().state).toBe('dirty');
    h.ctx.Sp_sourceStatus(h.panes.start.doc);
    expect(h.view().state).toBe('dirty');
    h.panes.start.state.ready = true;
    h.ctx.Sp_sourceStatus(h.panes.start.doc);
    expect(h.view().state).toBe('saved');
    expect(h.panes.start.api.getCurrentDecision).toHaveBeenCalledOnce();
  });

  it('rejects a same-PID save-shaped event without a current committed witness', () => {
    const h = fixture(); h.navigate('lab');
    h.panes.start.win.VildaDataImportExport = { getCommittedSaveWitness: () => null };
    h.panes.start.doc.dispatch('vilda:patient-loaded', { source: 'save', referenceVerified: true, patientId: 'fictional-patient-a', snapshotId: 'fictional-old', applySequence: 4 });
    expect(h.view()).toBeNull();
  });

  it('ends each pending projection when its current native owner becomes ready', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view().save).toBe(true);
    h.panes.docpro.state.ready = true; h.panes.docpro.state.documents = 'preparing';
    expect(h.view()).toMatchObject({ state: null, save: null, clear: null, documents: true });
    h.panes.docpro.state.documents = 'unavailable';
    expect(h.view().documents).toBeNull();
  });
  it('carries only the name of a kartoteka form without its card to a passive route (P-FORMULARZ-BEZ-KARTY)', () => {
    const h = fixture(), source = h.panes.start;
    h.setPatient(null);
    source.state.decision = source.state.cached = 'new_patient';
    source.api.getUnboundForm = vi.fn(state => state === 'new_patient' ? { patientId: 'fictional-card-not-open', name: 'Fikcyjny Pacjent Bez Karty' } : null);
    h.navigate('lab');
    const view = h.view();
    expect(view).toMatchObject({ state: 'new_patient', unbound: { name: 'Fikcyjny Pacjent Bez Karty' } });
    expect(Object.keys(view.unbound)).toEqual(['name']);
    // Control: a typed new patient travels as plain new_patient.
    const typed = fixture();
    typed.setPatient(null);
    typed.panes.start.state.decision = typed.panes.start.state.cached = 'new_patient';
    typed.panes.start.api.getUnboundForm = () => null;
    typed.navigate('lab');
    expect(typed.view()).toMatchObject({ state: 'new_patient' });
    expect(typed.view().unbound).toBeUndefined();
  });
  it('retains truthful patient status on a passive route while actions are genuinely unavailable', () => {
    const h = fixture(); h.panes.start.state.decision = 'dirty'; h.navigate('lab');
    expect(h.view()).toMatchObject({ state: 'dirty', save: null, documents: null, clear: null });
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).toMatchObject({ state: 'dirty', save: true, documents: true, clear: true });
  });
  it('observes the cold destination before exposing retained presentation and accepts only its first load', () => {
    const h = fixture(), target = h.panes.docpro;
    target.entry.loaded = false; target.entry.navigationGeneration = 0; target.state.ready = false;
    h.navigate('docpro'); expect(h.view().state).toBe('saved');
    target.entry.loaded = true; target.entry.navigationGeneration = 1;
    expect(h.view().state).toBe('saved');
    target.entry.navigationGeneration = 2;
    expect(h.view()).toBeNull();
  });
  it.each(['host-key', 'source-key', 'host-account', 'source-account', 'host-vault', 'source-vault', 'lock', 'guest', 'auth-guest', 'session-guest', 'logged-out', 'patient', 'same-pid-visit', 'source-document', 'target-document', 'source-stale', 'target-stale', 'target-entry-stale', 'target-account', 'target-key', 'target-detached'])('retires presentation on %s', change => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    expect(h.view()).not.toBeNull();
    if (change === 'host-key') h.hostAccount.state.key++;
    if (change === 'source-key') h.panes.start.auth.state.key++;
    if (change === 'host-account') h.hostAccount.state.user = 'fictional-other';
    if (change === 'source-account') h.panes.start.auth.state.user = 'fictional-other';
    if (change === 'host-vault') h.host.VildaVault = account().vault;
    if (change === 'source-vault') h.panes.start.win.VildaVault = account().vault;
    if (change === 'lock') h.hostAccount.state.unlocked = false;
    if (change === 'guest') h.host.VildaGuestMode = true;
    if (change === 'auth-guest') h.host.VildaAuthUI = { isGuestMode: () => true };
    if (change === 'session-guest') h.panes.start.win.VildaSession = { isGuestMode: () => true };
    if (change === 'logged-out') h.host.VildaSession = { isLoggedIn: () => false };
    if (change === 'patient') h.setPatient('fictional-patient-b');
    if (change === 'same-pid-visit') h.local.set('vilda:sharedLoadSeq', 'fictional-tab:8');
    if (change === 'source-document') h.panes.start.frame.contentDocument = {};
    if (change === 'target-document') h.panes.docpro.frame.contentDocument = events({});
    if (change === 'source-stale') h.panes.start.state.stale = true;
    if (change === 'target-stale') h.panes.docpro.state.stale = true;
    if (change === 'target-entry-stale') h.panes.docpro.entry.stale = true;
    if (change === 'target-account') h.panes.docpro.auth.state.user = 'fictional-other';
    if (change === 'target-key') h.panes.docpro.auth.state.key++;
    if (change === 'target-detached') h.panes.docpro.frame.isConnected = false;
    expect(h.view()).toBeNull();
  });
  it.each(['vilda:patient-loaded', 'vilda:state-restored', 'vilda:json-imported', 'vilda:load-choice-applied', 'vilda:user-state-cleared', 'vilda:guest-mode-changed'])('retires on accepted %s before a new frame is ready', event => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.panes.docpro.doc.dispatch(event);
    expect(h.view()).toBeNull();
  });
  it.each(['flag', 'auth-guest', 'session-guest', 'logged-out', 'locked'])('rejects a positively unavailable destination before its first account binding: %s', state => {
    const h = fixture(), target = h.panes.docpro;
    target.state.ready = false;
    if (state === 'flag') target.win.VildaGuestMode = true;
    if (state === 'auth-guest') target.win.VildaAuthUI = { isGuestMode: () => true };
    if (state === 'session-guest') target.win.VildaSession = { isGuestMode: () => true };
    if (state === 'logged-out') target.win.VildaSession = { isLoggedIn: () => false };
    if (state === 'locked') target.auth.state.unlocked = false;
    h.navigate('docpro');
    expect(h.view()).toBeNull();
  });

  it('allows unknown cold identity, then binds its first known same-account key', () => {
    const h = fixture(), target = h.panes.docpro, vault = target.win.VildaVault;
    delete target.win.VildaVault; target.win.VildaSession = { isLoggedIn: () => false };
    target.state.ready = false; h.navigate('docpro');
    expect(h.view().state).toBe('saved');
    target.win.VildaSession.isLoggedIn = () => true;
    target.win.VildaVault = vault; expect(h.view().state).toBe('saved');
    target.auth.state.key++;
    expect(h.view()).toBeNull();
  });

  it('keeps the original source through the exact native retirement/load, never the retired target as owner', () => {
    const h = fixture(), target = h.panes.docpro;
    target.state.ready = false; h.navigate('docpro'); target.state.stale = true;
    const intermediate = [];
    Object.assign(h.ctx, { Sw_blockDocument: vi.fn(), Dpd_invalidate: () => intermediate.push(h.view()), Sn_target: null,
      Dpd_mirror: () => intermediate.push(h.view()), z: vi.fn(), g: vi.fn(), B: vi.fn() });
    target.win.VildaPanelPacjent.utrwal = vi.fn(); target.win.location = { reload: vi.fn() };
    vm.runInContext(funkcjaZ(source, 'Gp5_przeladuj'), h.ctx);
    h.ctx.Gp5_przeladuj('docpro', target.entry, target.win);
    expect(intermediate.every(view => view?.state === 'saved')).toBe(true);
    expect(target.entry.loaded).toBe(false);
    expect(target.win.location.reload).toHaveBeenCalledOnce();
    expect(h.view().state).toBe('saved');
    const freshDoc = events({ getElementById: () => null });
    target.frame.contentDocument = freshDoc; target.win.document = freshDoc; target.state.stale = false;
    target.entry.navigationGeneration++; target.entry.loaded = true;
    expect(h.view().state).toBe('saved');
    target.frame.contentDocument = events({});
    expect(h.view()).toBeNull();
  });
  it('waits for actual auth boot before binding a cold key, then rejects later replacement', () => {
    const h = fixture(), target = h.panes.docpro;
    let bootReady = false, loggedIn = false;
    target.win.VildaAuthUI = { isBootReady: () => bootReady, isLoggedIn: () => loggedIn };
    target.auth.state.unlocked = false; target.state.ready = false; h.navigate('docpro');
    expect(h.view().state).toBe('saved');
    target.auth.state.unlocked = true; target.auth.state.key++;
    expect(h.view().state).toBe('saved');
    target.auth.state.key++; loggedIn = true; bootReady = true;
    expect(h.view().state).toBe('saved');
    target.auth.state.key++;
    expect(h.view()).toBeNull();
  });
  it.each(['foreign', 'guest'])('does not excuse a positive %s identity during auth boot', change => {
    const h = fixture(), target = h.panes.docpro;
    target.win.VildaAuthUI = { isBootReady: () => false };
    if (change === 'foreign') target.auth.state.user = 'fictional-other';
    else target.win.VildaGuestMode = true;
    target.state.ready = false; h.navigate('docpro');
    expect(h.view()).toBeNull();
  });

  it('the real explicit Reload retires presentation instead of adopting another target document', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    Object.assign(h.ctx, { y: route => route, Dpd_invalidate: vi.fn(), Sn_focusTarget: null, Sn_target: null,
      Sn_cancelRequest: vi.fn(), Sn_auth: null, Sn_quietClose: vi.fn(), Sw_blockDocument: vi.fn(), Dpd_mirror: vi.fn(),
      d: { docpro: { src: 'docpro.html?embedded=1' } }, z: vi.fn(), g: vi.fn() });
    vm.runInContext(funkcjaZ(source, 'B'), h.ctx);
    h.ctx.B('docpro');
    expect(h.panes.docpro.entry.loaded).toBe(false);
    expect(h.view()).toBeNull();
  });

  it('does not authorize an ordinary document replacement via the native reload helper after an explicit visit change', () => {
    const h = fixture(), target = h.panes.docpro;
    target.state.ready = false; h.navigate('docpro');
    h.local.set('vilda:sharedLoadSeq', 'fictional-tab:8');
    h.ctx.Sp_restoreReload('docpro', target.entry);
    expect(h.view()).toBeNull();
  });
  it('auth bootstrap guest:false preserves the visit while live account fences still reject real guest mode', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.panes.docpro.doc.dispatch('vilda:guest-mode-changed', { guest: false });
    expect(h.view().state).toBe('saved');
    h.panes.docpro.win.VildaGuestMode = true;
    h.panes.docpro.doc.dispatch('vilda:guest-mode-changed', { guest: false });
    expect(h.view()).toBeNull();
  });

  it('does not resurrect the projection after A→B→A once a mismatched identity was observed', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.setPatient('fictional-patient-b'); expect(h.view()).toBeNull();
    h.setPatient('fictional-patient-a'); expect(h.view()).toBeNull();
  });
  it.each(['input', 'change'])('a genuine %s invalidates; replay and ordinary session restores do not', event => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.panes.docpro.doc.dispatch(event);
    for (const type of ['vilda:persist-restored', 'vilda:main-session-restored', 'vilda:dob-restored']) h.panes.docpro.doc.dispatch(type);
    expect(h.view().state).toBe('saved');
    h.panes.docpro.doc.dispatch(event, {}, true);
    expect(h.view()).toBeNull();
  });
  it('an explicit clinical edit invalidates without an input event', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.panes.docpro.doc.dispatch('vilda:puberty-assessment-changed', { reason: 'edit' });
    expect(h.view()).toBeNull();
  });
  it('does not retain old Saved when the new ready source is empty', () => {
    const h = fixture(); h.panes.docpro.state.ready = false; h.navigate('docpro');
    h.panes.docpro.state.ready = true; h.panes.docpro.state.decision = 'hidden';
    h.navigate('start'); expect(h.view()).toBeNull();
  });
  it('requires real key-session and fresh decision APIs instead of an identity-only fallback', () => {
    const h = fixture(); delete h.host.VildaVault.captureSyncOperationSession;
    h.panes.docpro.state.ready = false; h.navigate('docpro'); expect(h.view()).toBeNull();
  });
  it('detaches old document boundary listeners on replacement', () => {
    const h = fixture(), old = h.panes.lab.doc, replacement = events({});
    h.panes.lab.frame.contentDocument = replacement; h.panes.lab.win.document = replacement;
    h.ctx.Sp_bind(h.panes.lab.entry);
    h.panes.docpro.state.ready = false; h.navigate('docpro');
    old.dispatch('vilda:user-state-cleared'); expect(h.view().state).toBe('saved');
    replacement.dispatch('vilda:user-state-cleared'); expect(h.view()).toBeNull();
  });
});

describe('Aktualizacja po zamknięciu karty na Starcie', () => {
  function hiddenDocpro(before = () => {}) {
    const h = fixture();
    const { ctx, host, panes: { docpro: pane } } = h;
    const { doc, frame, win, state } = pane;
    const id = ctx.Ss_patientId();
    const field = { value: 'test' };
    Object.assign(doc, {
      defaultView: win, readyState: 'complete', documentElement: { dataset: { docproVisitMode: 'browse' } },
      querySelector: () => null, querySelectorAll: () => [field],
    });
    Object.assign(win, {
      _vildaCurrentPatientId: id,
      VildaDocproStatePersistence: { isReady: () => true, isRestoring: () => false },
      VildaDocproVisitGuard: { isReadOnly: () => true },
      VildaDataImportExport: {
        getApplyLoadedDataSequence: () => 1, isCurrentAnonymousFile: () => false,
        isMainSessionRestorePending: () => false, isSaveUserDataPending: () => false,
        hasRejectedSaveRetry: () => false, hasUnconfirmedMainSessionWrite: () => false,
      },
    });
    Object.assign(win.VildaPanelPacjent, {
      wlasciciel: () => id, isPatientOwnershipStale: () => state.stale, utrwal: vi.fn(() => true),
    });
    host.sessionStorage = { getItem: () => ctx.Ss_patientId() };
    ctx.Sc_discard = vi.fn(() => { frame.isConnected = false; });
    h.navigate('docpro');
    before(pane);
    h.navigate('start');
    h.setPatient('fictional-patient-b');
    state.stale = true;
    state.ready = false;
    h.setPatient(null);
    return { ...h, pane, field, discard: () => ctx.Su_discardSavedPane(frame) };
  }

  function preloadedCalculator() {
    const h = hiddenDocpro();
    const { ctx, pane } = h;
    delete ctx.l.docpro;
    ctx.l.klirens = pane.entry;
    pane.entry.wasActive = false;
    pane.entry.loadedDocument = pane.doc;
    pane.win.ClcrVisitSave = { hasUnsavedMeasurement: () => false };
    pane.win.dispatch('pagehide'); // Kalkulator nigdy nie dostał potwierdzenia podglądu DocPro.
    return h;
  }

  it('odłącza nieaktualny kalkulator wczytany w tle, jeżeli nie był używany i nie ma niezapisanego pomiaru', () => {
    const h = preloadedCalculator();
    expect(h.discard()).toBe(true);
    expect(h.ctx.Sc_discard).toHaveBeenCalledWith('klirens');
  });

  it.each([
    ['używany kalkulator', p => { p.entry.wasActive = true; }],
    ['brak historii aktywacji', p => { delete p.entry.wasActive; }],
    ['inny dokument', p => { p.entry.loadedDocument = {}; }],
    ['niezapisany pomiar', p => { p.win.ClcrVisitSave.hasUnsavedMeasurement = () => true; }],
    ['brak potwierdzenia pomiaru', p => { delete p.win.ClcrVisitSave; }],
    ['zapis czekający na wysłanie', p => { p.win.VildaSession = { hasUnsentChanges: () => true }; }],
    ['odtwarzanie', p => { p.win.VildaDataImportExport.isMainSessionRestorePending = () => true; }],
    ['inne konto', p => { p.auth.state.user = 'fictional-other'; }],
    ['niezapisana zmiana', p => { p.state.cached = 'dirty'; }],
  ])('nie usuwa kalkulatora przy niepewnym stanie (%s)', (_, change) => {
    const h = preloadedCalculator();
    change(h.pane);
    expect(h.discard()).toBe(false);
    expect(h.pane.win.VildaPanelPacjent.utrwal).not.toHaveBeenCalled();
    expect(h.ctx.Sc_discard).not.toHaveBeenCalled();
  });

  it('zamyka wyłącznie potwierdzony podgląd A i zabezpiecza go przed zapisem przy odłączeniu', () => {
    const h = hiddenDocpro();
    h.pane.doc.dispatch('vilda:session-changed');
    expect(h.discard()).toBe(true);
    expect(h.pane.win.VildaPanelPacjent.utrwal).toHaveBeenCalledBefore(h.ctx.Sc_discard);
    expect(h.ctx.Sc_discard).toHaveBeenCalledWith('docpro');
    expect(h.discard()).toBe(false);
  });

  it.each([
    ['zapisana etykieta, ale zmieniony formularz', p => { p.state.decision = 'dirty'; }],
    ['decyzja innego właściciela', p => { p.state.decisionCurrent = false; }],
    ['tryb edycji wizyty', p => { p.doc.documentElement.dataset.docproVisitMode = 'edit'; }],
    ['niegotowy formularz', p => { p.state.ready = false; }],
  ])('nie potwierdza stanu przy wyjściu z DocPro (%s)', (_, before) => {
    const h = hiddenDocpro(before);
    expect(h.discard()).toBe(false);
    expect(h.ctx.Sc_discard).not.toHaveBeenCalled();
  });

  it.each([
    ['inna karta', h => h.setPatient('fictional-patient-c')],
    ['aktywny panel', h => { h.pane.frame.hidden = false; }],
    ['aktualny właściciel', h => { h.pane.state.stale = false; }],
    ['inna sesja', h => { h.hostAccount.state.key++; }],
    ['inna nawigacja', h => { h.pane.entry.navigationGeneration++; }],
    ['inny dokument', h => { h.pane.frame.contentDocument = {}; }],
    ['inny pacjent', h => { h.pane.win._vildaCurrentPatientId = 'fictional-patient-c'; }],
    ['nowa referencja', h => { h.pane.state.reference = 'fictional-new'; }],
    ['wczytanie danych', h => { h.pane.win.VildaDataImportExport.getApplyLoadedDataSequence = () => 2; }],
    ['niepotwierdzony zapis', h => { h.pane.win.VildaDataImportExport.hasUnconfirmedMainSessionWrite = () => true; }],
    ['zapis w toku', h => { h.pane.win.VildaDataImportExport.isSaveUserDataPending = () => true; }],
    ['edytor', h => { h.pane.doc.querySelector = () => ({}); }],
    ['edycja w tle', h => h.pane.doc.dispatch('input', {}, true)],
    ['zakończenie sesji', h => {
      h.pane.auth.state.unlocked = false;
      h.pane.doc.dispatch('vilda:session-changed');
      h.pane.auth.state.unlocked = true;
    }],
    ['przejście do gościa', h => h.pane.doc.dispatch('vilda:guest-mode-changed', { guest: true })],
    ['opuszczenie dokumentu', h => h.pane.win.dispatch('pagehide')],
    ['zmiana punktów leczenia', h => { h.pane.win.ghTherapyPoints = [{}]; }],
    ['zmiana pomiarów w pamięci', h => { h.pane.win.advancedGrowthData = { measurements: [{}] }; }],
    ['zmiana wartości bez zdarzenia', h => { h.field.value = 'zmiana'; }],
    ['odmowa zamknięcia', h => { h.pane.win.VildaPanelPacjent.utrwal = () => false; }],
  ])('zachowuje panel po utracie pewności (%s)', (_, change) => {
    const h = hiddenDocpro();
    change(h);
    expect(h.discard()).toBe(false);
    expect(h.ctx.Sc_discard).not.toHaveBeenCalled();
  });
});

it('odróżnia automatyczną zmianę trybu wyświetlania od zmiany pola danych pacjenta', () => {
  const { ctx } = fixture();
  for (const id of ['resultsModeToggle', 'other']) {
    const field = { id };
    expect(ctx.Su_fieldChanged({ field, checked: false }, { field, checked: true })).toBe(id !== 'resultsModeToggle');
    expect(ctx.Su_fieldChanged({ field, checked: true }, { field: { id }, checked: true })).toBe(true);
  }
});

it('rozróżnia przywrócenie domyślnej pozycji pustej listy w tle i zmianę ustawionej wartości', () => {
  const { ctx } = fixture();
  for (const [id, value] of [['bisphosIndication', 'oi'], ['bisphosDoseNumber', 'first']]) {
    const field = { id };
    const empty = { field, value: '', index: -1 };
    const first = { field, value, index: 0 };
    expect(ctx.Su_fieldChanged(empty, first)).toBe(false);
    expect(ctx.Su_fieldChanged(first, empty)).toBe(true);
    expect(ctx.Su_fieldChanged(empty, { field, value: 'test', index: 1 })).toBe(true);
    expect(ctx.Su_fieldChanged({ field, value: 'test', index: 1 }, first)).toBe(true);
  }
  const field = { id: 'other' };
  expect(ctx.Su_fieldChanged({ field, value: '', index: -1 }, { field, value: 'test', index: 0 })).toBe(true);
});
