import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { tabPersistence } from '../support/tab-load-notice.mjs';

function setup({ lazy = false, frame = null } = {}) {
  const values = new Map();
  const source = { value: 'PALCZEWSKA' };
  const vaultState = { userId: 'fictional-documents-owner', generation: 1, unlocked: true };
  const d = new EventTarget();
  d.querySelector = vi.fn(() => source);
  const w = new EventTarget();
  Object.assign(w, {
    document: d, location: { pathname: '/index.html' }, frameElement: frame,
    professionalMode: true, CustomEvent,
    sessionStorage: { getItem: (key) => values.get(key) || null },
    VildaDataImportExport: { getApplyLoadedDataSequence: () => 1 },
    VildaVault: { isUnlocked: () => vaultState.unlocked, onLock: vi.fn(),
      getCurrentUser: () => vaultState.unlocked ? { userId: vaultState.userId } : null,
      captureSyncOperationSession: () => Object.freeze({ userId: vaultState.userId, generation: vaultState.generation }),
      assertSyncOperationSession(token) {
        if (!vaultState.unlocked || token.userId !== vaultState.userId || token.generation !== vaultState.generation) throw new Error('Fictional stale documents session');
        return true;
      } },
  });
  w.parent = w;
  if (lazy) w.VildaPatientReportLoader = { ensure: vi.fn(() => Promise.resolve()) };
  loadBrowserScript('vilda_patient_documents.js', w);
  return { w, d, values, source, vaultState, api: w.VildaPatientDocuments };
}
const ready = { shouldShow: true, proMode: true, isDocPro: false };

describe('Dokumenty — fresh summary after the native intake restore completes', () => {
  function restoring() {
    const h = setup();
    h.intake = { pending: true, failed: false };
    h.w.vildaGetIntakeRestoreReadiness = () => h.intake;
    h.w.VildaDataImportExport.isMainSessionRestorePending = () => h.intake.pending;
    h.api.setSummaryState(ready);
    h.rendered = { ...ready };
    h.w.updateProfessionalSummaryCard = vi.fn(() => h.api.setSummaryState(h.rendered));
    h.complete = () => {
      h.intake = { pending: false, failed: false };
      h.d.dispatchEvent(new Event('vilda:intake-restore-readiness'));
    };
    return h;
  }

  it('reads a fresh native summary after pending ownership settles, without rebinding the old boolean', async () => {
    const h = restoring();
    expect(h.api.getReadinessPhase()).toBe('preparing');
    h.complete();
    h.d.dispatchEvent(new Event('vilda:intake-restore-readiness'));
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(h.api.getState().disabled).toBe(false);
    h.d.dispatchEvent(new Event('vilda:intake-restore-readiness'));
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
  });

  it('waits for the same visit to become visible again when intake finishes on a separate screen', async () => {
    const h = restoring();
    h.values.set('vildaCurrentPatientId', 'patient-a');
    let context = 'separate';
    h.w.VildaDataImportExport.getVisibleFormContext = () => context;
    h.complete();
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
    expect(h.api.getState().disabled).toBe(true);

    context = 'patient';
    h.d.dispatchEvent(new Event('vilda:home-screen-changed'));
    expect(h.api.getState().disabled).toBe(true);
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(h.api.getReadinessPhase()).toBe('ready');
  });

  it('uses the actual empty result after completion instead of the previous available summary', async () => {
    const h = restoring();
    h.rendered.shouldShow = false;
    h.complete();
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(h.api.getReadinessPhase()).toBe('unavailable');
    expect(h.api.getState().disabled).toBe(true);
  });

  it('does not reschedule itself if a failing renderer emits another completion event', async () => {
    const h = restoring();
    h.w.updateProfessionalSummaryCard.mockImplementation(() => {
      h.d.dispatchEvent(new Event('vilda:intake-restore-readiness'));
      throw new Error('Fictional renderer failure');
    });
    h.complete();
    await Promise.resolve();
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(h.api.getState().disabled).toBe(true);
  });

  it.each([false, true])('runs outside the actual synchronous result batch, clear=%s', async (clear) => {
    const h = restoring();
    loadBrowserScript('vilda_html.js', h.w);
    const report = fs.readFileSync(new URL('../../vilda_patient_report.js', import.meta.url), 'utf8');
    const wrapper = report.slice(report.indexOf('function updateProfessionalSummaryCard(e) {'), report.indexOf('function patientReportEscapeHtml'));
    const render = vi.fn(() => h.api.setSummaryState(h.rendered));
    const node = { isConnected: true };
    h.w.updateProfessionalSummaryCard = new Function('window', 'document', 'renderProfessionalSummaryCardImmediately', `${wrapper};return updateProfessionalSummaryCard;`)(h.w, { getElementById: () => node }, render);
    h.w.VildaHtml.withResultRefreshBatch(() => {
      h.complete();
      if (clear) h.d.dispatchEvent(new Event('vilda:user-state-cleared'));
      expect(render).not.toHaveBeenCalled();
    });
    await Promise.resolve();
    expect(render).toHaveBeenCalledTimes(clear ? 0 : 1);
    expect(h.api.getState().disabled).toBe(clear);
  });

  it.each(['pending', 'failed', 'throw', 'missing-renderer'])('does not publish a replacement summary while %s', async (reason) => {
    const h = restoring();
    if (reason === 'failed') h.intake = { pending: false, failed: true };
    if (reason === 'throw') h.w.vildaGetIntakeRestoreReadiness = () => { throw new Error('unavailable'); };
    if (reason === 'missing-renderer') { h.intake = { pending: false, failed: false }; delete h.w.updateProfessionalSummaryCard; }
    const render = h.w.updateProfessionalSummaryCard;
    h.d.dispatchEvent(new CustomEvent('vilda:intake-restore-readiness', { detail: { pending: false, failed: false } }));
    await Promise.resolve();
    if (render) expect(render).not.toHaveBeenCalled();
    expect(h.api.getState().disabled).toBe(true);
  });

  const changes = {
    clear: h => h.d.dispatchEvent(new Event('vilda:user-state-cleared')),
    patient: h => h.values.set('vildaCurrentPatientId', 'fictional-new-patient'),
    visit: h => { h.w.VildaDataImportExport.getApplyLoadedDataSequence = () => 2; },
    loaded: h => { h.w.lastLoadedData = {}; },
    source: h => { h.source.value = 'WHO'; },
    account: h => { h.vaultState.userId = 'fictional-other-account'; },
    key: h => { h.vaultState.generation += 1; },
    hidden: h => { h.w.frameElement = { hidden: true }; },
    document: h => { h.w.document = new EventTarget(); },
    restarted: h => { h.intake = { pending: true, failed: false }; },
  };

  it.each(Object.keys(changes))('retires the queued fresh render after %s changes', async (change) => {
    const h = restoring();
    h.complete();
    changes[change](h);
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
    expect(h.api.getState().disabled).toBe(true);
  });

  it.each(['clear', 'patient', 'account', 'key'])('rejects a stale result before publication if %s changes inside the renderer', async (change) => {
    const h = restoring(), enabled = [];
    h.d.addEventListener('vilda:patient-documents-state', event => { if (!event.detail.disabled) enabled.push(event.detail); });
    h.w.updateProfessionalSummaryCard.mockImplementation(() => {
      changes[change](h);
      h.api.setSummaryState(ready);
    });
    h.complete();
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(enabled).toEqual([]);
    expect(h.api.getState().disabled).toBe(true);
  });
});

describe('Dokumenty pacjenta — native readiness and operation ownership', () => {
  it('separates transient readiness from actual unavailable content without changing getState shape', () => {
    const { api, w } = setup();
    expect(api.getReadinessPhase()).toBe('preparing');
    expect(Object.keys(api.getState()).sort()).toEqual(['busy', 'disabled', 'reason']);
    api.setSummaryState(ready);
    expect(api.getReadinessPhase()).toBe('ready');
    w.VildaDataImportExport.getApplyLoadedDataSequence = () => 2;
    expect(api.getReadinessPhase()).toBe('preparing');
    expect(api.getState().disabled).toBe(true);
    api.setSummaryState({ ...ready, shouldShow: false });
    expect(api.getReadinessPhase()).toBe('unavailable');
    w.professionalMode = false;
    expect(api.getReadinessPhase()).toBe('unavailable');
  });

  it('publishes preparing-to-unavailable even when public disabled text is identical', () => {
    const { api, w, d } = setup();
    const phases = [];
    d.addEventListener('vilda:patient-documents-state', () => phases.push(api.getReadinessPhase()));
    api.setSummaryState(ready);
    w.__vildaPersistRestoring = true;
    api.setSummaryState(ready);
    w.__vildaPersistRestoring = false;
    d.dispatchEvent(new Event('vilda:main-session-restored'));
    expect(api.getReadinessPhase()).toBe('preparing');
    expect(phases.at(-1)).toBe('preparing');
    const before = api.getState();
    api.setSummaryState({ ...ready, shouldShow: false });
    expect(api.getState()).toEqual(before);
    expect(phases.at(-1)).toBe('unavailable');
  });

  it('requires the native summary gate and keeps the existing PRO gate', () => {
    const { api, w } = setup();
    expect(api.getState().disabled).toBe(true);
    api.setSummaryState(ready);
    expect(api.getState().disabled).toBe(false);
    w.professionalMode = false;
    expect(api.getState().disabled).toBe(true);
    expect(api.getState().reason).toContain('PRO');
    w.location.pathname = '/docpro.html';
    api.setSummaryState({ ...ready, isDocPro: true, proMode: false });
    expect(api.getState().disabled).toBe(false);
    api.setSummaryState({ ...ready, shouldShow: false });
    expect(api.getState().disabled).toBe(true);
  });

  it('allows explicitly loading/retrying the report, but never opens from stale pre-load summary', async () => {
    const { api, w } = setup({ lazy: true });
    expect(api.getState().disabled).toBe(false);
    w.updateProfessionalSummaryCard = vi.fn(() => api.setSummaryState({ ...ready, shouldShow: false }));
    expect(await api.open()).toBe(false);
    expect(w.VildaPatientReportLoader.ensure).toHaveBeenCalledOnce();
    expect(w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(api.getState().disabled).toBe(true);
    expect(api.getState().busy).toBe(false);
  });

  it('allows retry after lazy loading fails and shares a pending open request', async () => {
    const { api, w } = setup({ lazy: true });
    w.VildaPatientReportLoader.ensure.mockRejectedValueOnce(new Error('offline'));
    const first = api.open();
    expect(api.open()).toBe(first);
    expect(await first).toBe(false);
    expect(api.getState().busy).toBe(false);
    expect(api.getState().disabled).toBe(false);
    w.updateProfessionalSummaryCard = vi.fn(() => api.setSummaryState({ ...ready, shouldShow: false }));
    expect(await api.open()).toBe(false);
    expect(w.VildaPatientReportLoader.ensure).toHaveBeenCalledTimes(2);
  });

  it.each(['patient', 'source', 'route', 'lock'])('cancels before reading native results after %s changes during lazy loading', async (change) => {
    const { api, w, values, source } = setup({ lazy: true });
    let finish;
    w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    w.updateProfessionalSummaryCard = vi.fn();
    const options = { isCurrent: () => true };
    const request = api.open(options);
    await Promise.resolve();
    if (change === 'patient') values.set('vildaCurrentPatientId', 'synthetic-next-patient');
    if (change === 'source') source.value = 'OLAF';
    if (change === 'route') options.isCurrent = () => false;
    if (change === 'lock') w.VildaVault.isUnlocked = () => false, values.set('vildaCurrentPatientId', 'synthetic-locked-patient');
    finish();
    expect(await request).toBe(false);
    expect(w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
    expect(api.getState().busy).toBe(false);
  });

  it('does not revive a pending open after visiting a separate task and returning to the same visit', async () => {
    const { api, w, d } = setup({ lazy: true });
    let context = 'patient', finish;
    w.VildaDataImportExport.getVisibleFormContext = () => context;
    w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    w.updateProfessionalSummaryCard = vi.fn();
    context = 'separate';
    expect(api.getState()).toMatchObject({ disabled: true, reason: expect.stringContaining('widocznym formularzu') });
    expect(await api.open()).toBe(false);
    expect(w.VildaPatientReportLoader.ensure).not.toHaveBeenCalled();
    context = 'patient';
    const request = api.open();
    await Promise.resolve();
    context = 'separate';
    d.dispatchEvent(new Event('vilda:home-screen-changed'));
    expect(api.getState().disabled).toBe(true);
    context = 'patient';
    d.dispatchEvent(new Event('vilda:home-screen-changed'));
    finish();
    expect(await request).toBe(false);
    expect(w.VildaPatientReportLoader.ensure).toHaveBeenCalledOnce();
    expect(w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
    expect(api.getState().disabled).toBe(false);
  });

  it('does not revive a pending open after a patient/source round trip', async () => {
    const { api, w, d, source } = setup({ lazy: true });
    let finish;
    w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    w.updateProfessionalSummaryCard = vi.fn();
    const request = api.open();
    await Promise.resolve();
    source.value = 'OLAF';
    d.dispatchEvent(new Event('vilda:zrodlo-pacjenta-zmienione'));
    source.value = 'PALCZEWSKA';
    finish();
    expect(await request).toBe(false);
    expect(w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
  });

  it('captures native readiness in a preloaded frame without enabling its inactive action', () => {
    const frame = { hidden: true, isConnected: true, getAttribute: () => null };
    const { api } = setup({ frame });
    api.setSummaryState(ready);
    expect(api.getState().disabled).toBe(true);
    frame.hidden = false;
    expect(api.getState().disabled).toBe(false);
  });

  it('rejects cached ownership once the session points to another patient', () => {
    const { api, values } = setup();
    values.set('vildaCurrentPatientId', 'synthetic-patient-a');
    api.setSummaryState(ready);
    expect(api.getState().disabled).toBe(false);
    values.set('vildaCurrentPatientId', 'synthetic-patient-b');
    expect(api.getState().disabled).toBe(true);
  });

  it('announces authoritative gates and busy transitions to the persistent menu', async () => {
    const { api, w, d } = setup({ lazy: true });
    const states = [];
    d.addEventListener('vilda:patient-documents-state', (event) => states.push(event.detail));
    w.updateProfessionalSummaryCard = () => api.setSummaryState({ ...ready, shouldShow: false });
    await api.open();
    expect(states.some((state) => state.busy)).toBe(true);
    expect(states.at(-1)).toMatchObject({ disabled: true, busy: false });
  });
});

// Exercise the production package orchestrator with the PDF rendering/delivery
// boundaries replaced; no report content or clinical functions are duplicated.
async function reportRuntime() {
  const { default: vm } = await import('node:vm');
  const { readFileSync } = await import('node:fs');
  const context = {
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null,
      documentElement: { classList: { add() {}, remove() {} } } }, console, Blob,
  };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../../vilda_patient_report.js', import.meta.url), 'utf8'), context);
  context.patientReportGetPdfChoiceOptions = () => [{ value: 'visit', title: 'Visit' }, { value: 'diet', title: 'Diet' }];
  context.patientReportResolveFilenameBase = () => 'synthetic';
  context.vildaEnsureGlobalDependencyContract = () => true;
  context.vildaRequireGlobalFunction = () => class {
    setProperties() {} addPage() {} addImage() {}
    output() { return new Blob(['synthetic-pdf']); }
  };
  context.patientReportShowToast = vi.fn();
  context.patientReportDeliverFiles = vi.fn(() => Promise.resolve('download'));
  return context;
}

describe('Native PDF package — cancelled patient ownership', () => {
  it('stops between collectors when a patient changes while the first PDF awaits rendering', async () => {
    const runtime = await reportRuntime();
    let samePatient = true;
    runtime.patientReportCollectVisitPdfPages = vi.fn(async () => {
      samePatient = false;
      return { pages: [{ dataUrl: 'synthetic', orientation: 'portrait' }], filenameBase: 'synthetic' };
    });
    runtime.dietRecommendationsCollectPdfPages = vi.fn();
    await expect(runtime.patientReportBuildSelectedPdfPackage(['visit', 'diet'], {
      isCurrent: () => samePatient,
    })).rejects.toMatchObject({ code: 'USER_CANCELLED' });
    expect(runtime.patientReportCollectVisitPdfPages).toHaveBeenCalledOnce();
    expect(runtime.dietRecommendationsCollectPdfPages).not.toHaveBeenCalled();
    expect(runtime.patientReportDeliverFiles).not.toHaveBeenCalled();
  });

  it('checks ownership again immediately before delivering a completed native package', async () => {
    const runtime = await reportRuntime();
    let samePatient = true;
    runtime.patientReportBuildSelectedPdfPackage = vi.fn(async () => {
      samePatient = false;
      return { blob: new Blob(['synthetic-pdf']), filename: 'synthetic.pdf' };
    });
    await runtime.generatePatientSelectedPdfPackage(null, ['visit'], { isCurrent: () => samePatient });
    expect(runtime.patientReportBuildSelectedPdfPackage).toHaveBeenCalledOnce();
    expect(runtime.patientReportDeliverFiles).not.toHaveBeenCalled();
    expect(runtime.patientReportShowToast).not.toHaveBeenCalled();
  });

  it('keeps the original generator callable without the new optional ownership guard', async () => {
    const runtime = await reportRuntime();
    runtime.patientReportBuildSelectedPdfPackage = vi.fn(async () => ({ blob: new Blob(['synthetic-pdf']), filename: 'synthetic.pdf' }));
    runtime.patientReportToastPoZapisie = () => 'PDF ready';
    await runtime.generatePatientSelectedPdfPackage(null, ['visit']);
    expect(runtime.patientReportDeliverFiles).toHaveBeenCalledOnce();
    expect(runtime.patientReportDeliverFiles.mock.calls[0][0][0].filename).toBe('synthetic.pdf');
  });
});

// Minimal DOM boundary for executing the entire production dialog. It does not
// calculate narrative/PDF content; existing E2E covers those native modules.
function dialogEnvironment({ lazy = false } = {}) {
  const h = setup({ lazy });
  class Node extends EventTarget {
    constructor(tag) {
      super(); this.tagName = tag.toUpperCase(); this.children = []; this.attributes = new Map(); this.open = false;
      const names = new Set(); this.classList = { contains: name => names.has(name), add: name => names.add(name),
        toggle(name, on) { if (on) names.add(name); else names.delete(name); } };
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    appendChild(node) { this.children.push(node); node.parentNode = this; return node; }
    append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(node => node !== this); this.parentNode = null; }
    querySelectorAll(selector) {
      const rows = [], visit = node => { for (const child of node.children) { rows.push(child); visit(child); } }; visit(this);
      return rows.filter(node => selector.split(',').some(value => {
        const attribute = value.match(/^\[([^\]]+)\]$/)?.[1];
        if (attribute) return node.attributes.has(attribute);
        const tag = value.match(/^([a-z]+)/)?.[1];
        return (!tag || node.tagName === tag.toUpperCase()) && (!value.includes(':checked') || node.checked)
          && (!value.includes(':not(:disabled)') || !node.disabled);
      }));
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    focus() { h.d.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  h.d.documentElement = new Node('html'); h.d.body = h.d.documentElement.appendChild(new Node('body'));
  h.d.defaultView = h.w; h.d.createElement = tag => new Node(tag);
  h.d.getElementById = id => h.d.documentElement.querySelectorAll('*').find(node => node.id === id) || null;
  h.w.lastLoadedData = { name: 'Fikcyjny Pacjent Dokumentów', birth: { weeks: '39' } };
  h.w.VildaPatientNarrativeUI = { describeCurrent: () => ({ text: 'Fikcyjny opis do dokumentacji.' }),
    copyCurrent: vi.fn(async () => ({ ok: true })) };
  h.w.updateProfessionalSummaryCard = vi.fn(() => h.api.setSummaryState(ready));
  h.api.setSummaryState(ready);
  return { ...h, dialog: () => h.d.getElementById('patientDocumentsDialog'),
    imported: detail => h.d.dispatchEvent(new CustomEvent('vilda:json-imported', { detail })) };
}

describe('Documents retain their exact owner across deferred import completion', () => {
  it('retains the shown dialog, focus and enabled Copy after its own finalized import notification', async () => {
    const h = dialogEnvironment(); expect(await h.api.open()).toBe(true);
    const dialog = h.dialog(), focus = h.d.activeElement;
    h.imported({ applySequence: 1, source: 'json-import' });
    expect(h.dialog()).toBe(dialog); expect(dialog.open).toBe(true); expect(h.d.activeElement).toBe(focus);
    expect(dialog.querySelector('[data-patient-documents-copy]').disabled).toBe(false);
    dialog.querySelector('[data-patient-documents-copy]').dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(h.w.VildaPatientNarrativeUI.copyCurrent).toHaveBeenCalledOnce());
  });

  it('does not cancel the same pending owner when the import notification arrives during cold report loading', async () => {
    const h = dialogEnvironment({ lazy: true }); let finish;
    h.w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const opening = h.api.open(); await Promise.resolve();
    h.imported({ applySequence: 1, source: 'json-import' }); finish();
    expect(await opening).toBe(true); expect(h.dialog()?.open).toBe(true);
  });

  for (const phase of ['active', 'pending']) it.each(['account', 'new-session', 'replaced-vault', 'guest-mode'])(`does not retain ${phase} documents after %s changes without onLock`, async change => {
    const h = dialogEnvironment({ lazy: phase === 'pending' }); let finish;
    if (phase === 'pending') h.w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const opening = h.api.open(); await Promise.resolve();
    if (phase === 'active') expect(await opening).toBe(true);
    if (change === 'account') h.vaultState.userId = 'fictional-other-documents-account';
    if (change === 'new-session') h.vaultState.generation++;
    if (change === 'replaced-vault') h.w.VildaVault = { ...h.w.VildaVault };
    if (change === 'guest-mode') h.w.VildaGuestMode = true;
    h.imported({ applySequence: 1, source: 'json-import' });
    if (phase === 'pending') { finish(); expect(await opening).toBe(false); }
    expect(h.dialog()).toBeNull();
  });

  it.each(['locked', 'guest-without-vault'])('preserves the same %s no-account document mode', async mode => {
    const h = dialogEnvironment(); h.vaultState.unlocked = false;
    if (mode === 'guest-without-vault') { h.w.VildaGuestMode = true; delete h.w.VildaVault; }
    expect(await h.api.open()).toBe(true); const dialog = h.dialog();
    h.imported({ applySequence: 1, source: 'json-import' });
    expect(h.dialog()).toBe(dialog); expect(dialog.open).toBe(true);
  });

  it.each(['missing-ticket', 'capture-failed', 'assert-failed'])('falls back to invalidation when import account proof is %s', async reason => {
    const h = dialogEnvironment();
    if (reason === 'missing-ticket') delete h.w.VildaVault.captureSyncOperationSession;
    if (reason === 'capture-failed') h.w.VildaVault.captureSyncOperationSession = () => { throw new Error('Fictional missing account proof'); };
    if (reason === 'assert-failed') h.w.VildaVault.assertSyncOperationSession = () => { throw new Error('Fictional failed account proof'); };
    expect(await h.api.open()).toBe(true);
    h.imported({ applySequence: 1, source: 'json-import' });
    expect(h.dialog()).toBeNull();
  });

  it.each(['missing-sequence', 'string-sequence', 'zero-sequence', 'fraction-sequence', 'wrong-sequence', 'new-load', 'loaded-identity', 'patient', 'source', 'route', 'lock', 'clear', 'input', 'restore-pending'])('still invalidates an active dialog for %s', async change => {
    const h = dialogEnvironment(); expect(await h.api.open()).toBe(true);
    let detail = { applySequence: 1, source: 'json-import' };
    if (change === 'missing-sequence') detail = { source: 'json-import' };
    if (change === 'string-sequence') detail.applySequence = '1';
    if (change === 'zero-sequence') detail.applySequence = 0;
    if (change === 'fraction-sequence') detail.applySequence = 1.5;
    if (change === 'wrong-sequence') detail.applySequence = 2;
    if (change === 'new-load') { h.w.VildaDataImportExport.getApplyLoadedDataSequence = () => 2; detail.applySequence = 2; }
    if (change === 'loaded-identity') h.w.lastLoadedData = structuredClone(h.w.lastLoadedData);
    if (change === 'patient') h.values.set('vildaCurrentPatientId', 'fictional-other-documents-patient');
    if (change === 'source') h.source.value = 'OLAF';
    if (change === 'route') h.w.location.pathname = '/docpro.html';
    if (change === 'restore-pending') h.w.VildaDobAge = { restorePending: () => true };
    if (change === 'lock') h.w.VildaVault.onLock.mock.calls[0][0]();
    else if (change === 'clear') h.d.dispatchEvent(new Event('vilda:user-state-cleared'));
    else if (change === 'input') {
      const event = new Event('input'); Object.defineProperty(event, 'target', { value: { closest: () => ({}) } }); h.d.dispatchEvent(event);
    } else h.imported(detail);
    expect(h.dialog()).toBeNull();
  });
});

// P-FORMULARZ-BEZ-KARTY (owner decision 2026-12-02): documents need an open card.
// A kartoteka form without one is unavailable with its reason. Fictional data only.
describe('P-FORMULARZ-BEZ-KARTY: Dokumenty for a kartoteka form without an open card', () => {
  const FORM = Object.freeze({ patientId: 'fictional-card-without-tab-id', name: 'Fikcyjny Pacjent Bez Karty' });
  const REASON = 'Dokumenty wymagają otwartej karty pacjenta.';

  it('are unavailable with the reason, announced to the shell, and return when the qualifier clears', () => {
    const h = setup(); h.api.setSummaryState(ready);
    expect(h.api.getState().disabled).toBe(false);
    let form = FORM; const published = [];
    h.w.VildaSaveStatusIndicator = { getUnboundForm: vi.fn(() => form) };
    h.d.addEventListener('vilda:patient-documents-state', event => published.push(event.detail));
    h.d.dispatchEvent(new Event('vilda:unbound-form-changed'));
    expect(published.at(-1)).toEqual({ disabled: true, reason: REASON, busy: false });
    expect(h.api.getState()).toMatchObject({ disabled: true, reason: REASON });
    expect(h.api.getReadinessPhase()).toBe('unavailable');
    form = null;
    h.d.dispatchEvent(new Event('vilda:unbound-form-changed'));
    expect(published.at(-1)).toMatchObject({ disabled: false });
    expect(h.api.getState().disabled).toBe(false);
  });

  it('wins over the owner check: the document may still name the card that is no longer open', () => {
    const h = setup(); h.api.setSummaryState(ready);
    h.values.set('vildaCurrentPatientId', 'patient-a');
    h.w.VildaSaveStatusIndicator = { getUnboundForm: () => FORM };
    expect(h.api.getState()).toMatchObject({ disabled: true, reason: REASON });
  });

  it('reverse: a form without the qualifier (no visit, a typed new patient) stays enabled', () => {
    const h = setup(); h.api.setSummaryState(ready);
    h.w.VildaSaveStatusIndicator = { getUnboundForm: () => null };
    expect(h.api.getState().disabled).toBe(false);
    h.w.VildaSaveStatusIndicator = { getUnboundForm: () => { throw new Error('Fikcyjny błąd kwalifikatora.'); } };
    expect(h.api.getState().disabled).toBe(false);
  });
});

// P-KARTA-DOKUMENTY-RAZ (2026-12-09): a synchronous result restoration (opening a visit,
// the DOB restore, the field-mirror replay) renders the summary many times. Each render
// published readiness and each readiness check read the visible form context, which forces
// a layout. Inside VildaHtml.withResultRefreshBatch the publication now happens once, after
// the batch's cards, with the final state. Outside a batch it stays immediate. Fictional data.
describe('P-KARTA-DOKUMENTY-RAZ: one readiness publication per result restoration', () => {
  function batched() {
    const h = setup();
    loadBrowserScript('vilda_html.js', h.w);
    h.published = [];
    h.d.addEventListener('vilda:patient-documents-state', event => h.published.push(event.detail));
    h.context = 'preparing';
    h.w.VildaDataImportExport.getVisibleFormContext = vi.fn(() => h.context);
    return h;
  }

  it('publishes once, after the batch, the state of its last render', () => {
    const h = batched();
    h.w.VildaHtml.withResultRefreshBatch(() => {
      h.api.setSummaryState({ ...ready, shouldShow: false });
      h.context = 'patient';
      h.api.setSummaryState(ready);
      h.api.setSummaryState(ready);
      expect(h.published).toEqual([]);
      // Readers outside the event still see the current state during the batch.
      expect(h.api.getState().disabled).toBe(false);
    });
    expect(h.published).toEqual([{ disabled: false, reason: '', busy: false }]);
  });

  it('reverse: outside a restoration every render still publishes at once', () => {
    const h = batched();
    h.api.setSummaryState({ ...ready, shouldShow: false });
    expect(h.published).toEqual([{ disabled: true, reason: 'Poczekaj na wczytanie danych pacjenta.', busy: false }]);
    h.context = 'patient';
    h.api.setSummaryState(ready);
    expect(h.published.at(-1)).toEqual({ disabled: false, reason: '', busy: false });
    expect(h.published).toHaveLength(2);
  });

  it('reads the visible form context once per readiness check, with the same result', () => {
    const h = batched();
    h.context = 'patient';
    h.api.setSummaryState(ready);
    for (const [context, disabled] of [['patient', false], ['preparing', true], ['separate', true], [null, false]]) {
      h.context = context;
      h.w.VildaDataImportExport.getVisibleFormContext.mockClear();
      expect(h.api.getState().disabled).toBe(disabled);
      expect(h.w.VildaDataImportExport.getVisibleFormContext).toHaveBeenCalledTimes(1);
    }
  });

  it('a failing deferred publication is logged and does not fail the restoration', () => {
    const h = batched();
    h.context = 'patient';
    h.w.vildaLogSwallowedCatch = vi.fn();
    h.w.VildaHomeWorkspace = { hasUnspecifiedSex: () => { throw new Error('Fikcyjny błąd odczytu płci.'); } };
    expect(() => h.w.VildaHtml.withResultRefreshBatch(() => { h.api.setSummaryState(ready); return 'ok'; })).not.toThrow();
    expect(h.w.vildaLogSwallowedCatch).toHaveBeenCalledWith('vilda_patient_documents.js', expect.any(Error), { helper: 'publish' });
    // Outside a batch the same failure reaches the caller, as before.
    expect(() => h.api.setSummaryState(ready)).toThrow('Fikcyjny błąd odczytu płci.');
  });
});

describe('Dokumenty są przypisane do konta, kartoteki i wizyty także w samodzielnym DocPro', () => {
  function fixture() {
    const h = dialogEnvironment({ lazy: true });
    const visit = { patientId: 'fikcyjny-A', visitId: 'fikcyjna-wizyta-1' };
    h.values.set('vildaCurrentPatientId', visit.patientId);
    h.w.location.pathname = '/docpro.html';
    h.w.lastLoadedData = { visit: { ...visit } };
    h.w.VildaVisitContext = { capture: vi.fn(() => ({ ...visit })) };
    h.api.setSummaryState(ready);
    return { ...h, visit };
  }

  it.each(['main-session-owner-conflict', 'accepted-load-pending'])(
    'zatrzymuje dokumenty przy niepotwierdzonym właścicielu (%s), także po odświeżeniu bez danych wizyty', async reason => {
      const h = fixture();
      h.w.lastLoadedData = null;
      h.w.VildaVisitContext.capture.mockReturnValue(null);
      h.w.VildaDataImportExport.isMainSessionRestorePending = () => false;
      h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason });
      h.api.setSummaryState(ready);
      expect(h.api.getState().disabled).toBe(true);
      expect(await h.api.open()).toBe(false);
      expect(h.w.VildaPatientReportLoader.ensure).not.toHaveBeenCalled();
      expect(h.dialog()).toBeNull();
    });

  it.each(['main-session-owner-conflict', 'accepted-load-pending'])(
    'anuluje przygotowanie po utracie potwierdzenia (%s) i pozwala ponownie otworzyć dokumenty', async reason => {
      const h = fixture();
      let blocked = false, finish;
      h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: !blocked, reason: blocked ? reason : null });
      h.w.VildaPatientReportLoader.ensure.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      const opening = h.api.open();
      await Promise.resolve();
      blocked = true;
      finish();
      expect(await opening).toBe(false);
      expect(h.w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
      expect(h.dialog()).toBeNull();
      blocked = false;
      expect(await h.api.open()).toBe(true);
      expect(h.dialog()?.open).toBe(true);
      blocked = true;
      h.d.dispatchEvent(new Event('vilda:patient-load-presentation'));
      expect(h.dialog()).toBeNull();
    });

  it('nie wznawia anulowanego otwierania po powrocie do tego samego pacjenta i wizyty', async () => {
    const h = fixture();
    let finish;
    h.w.VildaPatientReportLoader.ensure.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const opening = h.api.open();
    await Promise.resolve();
    h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'accepted-load-pending' });
    h.d.dispatchEvent(new Event('vilda:patient-load-presentation'));
    h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: true, reason: null });
    h.d.dispatchEvent(new Event('vilda:patient-load-presentation'));
    finish();
    expect(await opening).toBe(false);
    expect(h.dialog()).toBeNull();
    expect(await h.api.open()).toBe(true);
    expect(h.dialog()?.open).toBe(true);
  });

  it('ponownie oblicza podsumowanie po potwierdzonym wczytaniu i pozwala czytać bez rozpoczęcia wizyty', async () => {
    const h = fixture();
    h.w.vildaGetIntakeRestoreReadiness = () => ({ pending: false, failed: false });
    h.w.VildaVisitContext.capture.mockReturnValue(null);
    h.w.lastLoadedData = { patientId: h.visit.patientId };
    h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'accepted-load-pending' });
    h.api.setSummaryState(ready);
    expect(h.api.getState().disabled).toBe(true);
    h.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: true, reason: null });
    h.d.dispatchEvent(new Event('vilda:patient-load-presentation'));
    await Promise.resolve();
    expect(h.w.updateProfessionalSummaryCard).toHaveBeenCalledOnce();
    expect(h.api.getState().disabled).toBe(false);
    expect(await h.api.open()).toBe(true);
    expect(h.dialog()?.open).toBe(true);
    expect(h.w.VildaVisitContext.capture.mock.calls.every(([, options]) => options.readOnly === true)).toBe(true);
  });

  it.each(['inna wizyta', 'inne konto', 'ponowne logowanie', 'inna kartoteka', 'inny identyfikator zapisu'])(
    'wstrzymuje otwieranie po zmianie kontekstu (%s)', async mode => {
      const h = fixture();
      let finish;
      h.w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
      h.w.updateProfessionalSummaryCard = vi.fn();
      expect(h.api.getState().disabled).toBe(false);
      const opening = h.api.open();
      await Promise.resolve();
      expect(h.w.VildaVisitContext.capture).toHaveBeenCalledWith(null, { patientId: 'fikcyjny-A', readOnly: true });
      if (mode === 'inna wizyta') h.visit.visitId = 'fikcyjna-wizyta-2';
      if (mode === 'inne konto') h.vaultState.userId = 'inne-fikcyjne-konto';
      if (mode === 'ponowne logowanie') h.vaultState.generation++;
      if (mode === 'inna kartoteka') h.w.lastLoadedData.visit.patientId = 'fikcyjny-B';
      if (mode === 'inny identyfikator zapisu') h.w.lastLoadedData.patientId = 'fikcyjny-B';
      finish();
      expect(await opening).toBe(false);
      expect(h.w.updateProfessionalSummaryCard).not.toHaveBeenCalled();
      expect(h.api.getState().disabled).toBe(true);
    });
});

describe('Documents and tab-specific form loads', () => {
  function tab({lazy = false, local = false} = {}) {
    const h = dialogEnvironment({lazy});
    h.values.set('vildaTabIdV1','fictional-a');
    h.values.set('vildaCurrentPatientId','fictional-patient');
    h.w.localStorage = {};
    h.w.VildaPersistence = tabPersistence(h.w.sessionStorage, local);
    h.api.setSummaryState(ready);
    return {...h, load: newValue => h.w.dispatchEvent(Object.assign(new Event('storage'),
      {key:'vilda:sharedLoadSeq',newValue,storageArea:h.w.localStorage}))};
  }

  it.each(['active','pending'])('keeps %s documents on an unrelated tab load', async phase => {
    const h = tab({lazy:phase === 'pending'});
    let finish;
    if (phase === 'pending') h.w.VildaPatientReportLoader.ensure.mockImplementation(() => new Promise(resolve => {finish = resolve;}));
    const opening = h.api.open();
    await Promise.resolve();
    if (phase === 'active') expect(await opening).toBe(true);
    h.load('fictional-b:9');
    finish?.();
    expect(await opening).toBe(true);
    expect(h.dialog()?.open).toBe(true);
    h.load('fictional-a:10');
    expect(h.dialog()).toBeNull();
  });

  it.each(['own','account','tab'])('checks the PDF owner after the dialog closes, including %s changes', async reason => {
    const h = tab();
    let finish;
    h.w.patientReportGetPdfChoiceOptions = () => [{value:'visit', checkedByDefault:true}];
    h.w.generatePatientSelectedPdfPackage = vi.fn(() => new Promise(resolve => {finish = resolve;}));
    expect(await h.api.open()).toBe(true);
    h.dialog().querySelector('[data-patient-documents-generate]').dispatchEvent(new Event('click'));
    expect(h.dialog()).toBeNull();
    const {isCurrent} = h.w.generatePatientSelectedPdfPackage.mock.calls[0][2];
    h.load('fictional-b:9');
    expect(isCurrent()).toBe(true);
    if (reason === 'own') h.load('fictional-a:10');
    if (reason === 'account') h.vaultState.generation++;
    if (reason === 'tab') h.values.set('vildaTabIdV1','fictional-c');
    expect(isCurrent()).toBe(false);
    finish();
  });

  it('closes and blocks an unbound form even if its payload and empty patient ID are unchanged', async () => {
    const h = tab();
    h.values.delete('vildaCurrentPatientId');
    h.api.setSummaryState(ready);
    expect(await h.api.open()).toBe(true);
    h.w.VildaSaveStatusIndicator = {getUnboundForm: () => ({patientId:'fictional-orphan'})};
    h.d.dispatchEvent(new Event('vilda:unbound-form-changed'));
    expect(h.dialog()).toBeNull();
    expect(await h.api.open()).toBe(false);
  });

  it.each(['account','token','patient','tab','visit','unknown','malformed','local'])('still invalidates after %s', async reason => {
    const h = tab({local:reason === 'local'});
    expect(await h.api.open()).toBe(true);
    if (reason === 'account') h.vaultState.userId = 'fictional-other';
    if (reason === 'token') h.vaultState.generation++;
    if (reason === 'patient') h.values.set('vildaCurrentPatientId','fictional-other-patient');
    if (reason === 'tab') h.values.set('vildaTabIdV1','fictional-c');
    if (reason === 'visit') h.w.VildaDataImportExport.getApplyLoadedDataSequence = () => 3;
    h.load(reason === 'unknown' ? null : reason === 'malformed' ? 'fictional-b:invalid' : 'fictional-b:9');
    expect(h.dialog()).toBeNull();
  });
});
