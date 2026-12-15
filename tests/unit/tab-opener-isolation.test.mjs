import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const tabKey = 'vildaTabIdV1';
const patientKeys = {
  vildaCurrentPatientId: 'FICTIONAL-PATIENT',
  vildaMainSessionV1: '{"user":{"height":159}}',
  'vilda-save-ref-v1': 'FICTIONAL-REFERENCE'
};

function storage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(String(key)) ?? null,
    setItem: (key, value) => { data.set(String(key), String(value)); },
    removeItem: key => { data.delete(String(key)); },
    clear: () => { throw new Error('Tab isolation must not clear patient or account storage'); },
    snapshot: () => Object.fromEntries(data)
  };
}

function boot({ session = storage(), local = storage(), opener = null, top, uuid = 'FICTIONAL-NEW-TAB' } = {}) {
  const win = {
    sessionStorage: session, localStorage: local, opener, navigator: {}, name: '',
    crypto: { randomUUID: () => uuid }
  };
  if (opener === 'self') win.opener = win;
  win.top = top || win;
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win;
}

describe('native opener sessionStorage tab identity', () => {
  it('splits a copied identity before consumers run, preserving all patient and account data', () => {
    const local = storage({ vildaUserId: 'FICTIONAL-ACCOUNT', vildaVaultV1: 'FICTIONAL-VAULT' });
    const original = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER', ...patientKeys }), local });
    const originalSession = original.sessionStorage.snapshot();
    const accountBefore = local.snapshot();
    const copied = storage(originalSession);

    const child = boot({ session: copied, local, opener: original });

    // Bootstrap must finish before the tab guard or clear-event listeners read it.
    expect(copied.getItem(tabKey)).toBe('FICTIONAL-NEW-TAB');
    expect(child.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    expect(copied.snapshot()).toEqual({ ...originalSession, [tabKey]: 'FICTIONAL-NEW-TAB' });
    expect(original.sessionStorage.snapshot()).toEqual(originalSession);
    expect(local.snapshot()).toEqual(accountBefore);
  });

  it('keeps the new identity through reload and later opener navigation or clear', () => {
    const original = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER', ...patientKeys }) });
    const copied = storage(original.sessionStorage.snapshot());
    boot({ session: copied, opener: original });
    expect(copied.getItem(tabKey)).toBe('FICTIONAL-NEW-TAB');

    const reload = boot({ session: copied, opener: original, uuid: 'FICTIONAL-UNUSED' });
    expect(reload.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    original.sessionStorage.removeItem(tabKey);
    original.sessionStorage.removeItem('vildaCurrentPatientId');
    Object.defineProperty(original, 'sessionStorage', { get() { throw new Error('FICTIONAL-CROSS-ORIGIN'); } });

    expect(reload.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    const afterNavigation = boot({ session: copied, opener: original, uuid: 'FICTIONAL-UNUSED' });
    expect(afterNavigation.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    expect(copied.getItem('vildaCurrentPatientId')).toBe(patientKeys.vildaCurrentPatientId);
  });

  it('shares one identity with same-tab iframes and splits a popup opened from that tab', () => {
    const original = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER' }) });
    const copied = storage(original.sessionStorage.snapshot());
    const child = boot({ session: copied, opener: original });
    const frame = boot({ session: copied, opener: original, top: child, uuid: 'FICTIONAL-UNUSED' });
    expect(frame.VildaPersistence.getTabId()).toBe(child.VildaPersistence.getTabId());

    const grandchild = boot({ session: storage(copied.snapshot()), opener: child, uuid: 'FICTIONAL-GRANDCHILD' });
    expect(grandchild.VildaPersistence.getTabId()).toBe('FICTIONAL-GRANDCHILD');
    expect(child.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    expect(original.VildaPersistence.getTabId()).toBe('FICTIONAL-OPENER');
  });

  it('does not split an iframe even when its top-level window still has a matching opener', () => {
    const original = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER' }) });
    const sameTab = storage({ [tabKey]: 'FICTIONAL-OPENER' });
    const frame = boot({ session: sameTab, top: { opener: original }, opener: original });
    expect(frame.VildaPersistence.getTabId()).toBe('FICTIONAL-OPENER');
  });

  it.each(['standalone', 'distinct', 'closed', 'inaccessible', 'self'])('preserves an existing identity when opener is %s', kind => {
    let opener = null;
    const session = storage({ [tabKey]: 'FICTIONAL-EXISTING', ...patientKeys });
    if (kind === 'distinct') opener = boot({ session: storage({ [tabKey]: 'FICTIONAL-OTHER' }) });
    if (kind === 'closed') opener = { closed: true, sessionStorage: storage({ [tabKey]: 'FICTIONAL-EXISTING' }) };
    if (kind === 'inaccessible') opener = { get sessionStorage() { throw new Error('FICTIONAL-CROSS-ORIGIN'); } };
    if (kind === 'self') opener = 'self';
    const win = boot({ session, opener });
    expect(win.VildaPersistence.getTabId()).toBe('FICTIONAL-EXISTING');
    expect(session.snapshot()).toEqual({ [tabKey]: 'FICTIONAL-EXISTING', ...patientKeys });
  });

  it('generates the ordinary identity on first demand when no tab ID was copied', () => {
    const opener = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER' }) });
    const child = boot({ session: storage(patientKeys), opener });
    expect(child.sessionStorage.getItem(tabKey)).toBeNull();
    expect(child.VildaPersistence.getTabId()).toBe('FICTIONAL-NEW-TAB');
    expect(child.sessionStorage.getItem('vildaCurrentPatientId')).toBe(patientKeys.vildaCurrentPatientId);
  });

  it('retains the existing identity and patient data if storage rejects the replacement', () => {
    const opener = boot({ session: storage({ [tabKey]: 'FICTIONAL-OPENER' }) });
    const session = storage({ [tabKey]: 'FICTIONAL-OPENER', ...patientKeys });
    session.setItem = () => { throw new Error('FICTIONAL-QUOTA-FAILURE'); };

    const child = boot({ session, opener });

    expect(child.VildaPersistence.getTabId()).toBe('FICTIONAL-OPENER');
    expect(session.snapshot()).toEqual({ [tabKey]: 'FICTIONAL-OPENER', ...patientKeys });
  });
});

// Exercise the actual clear listeners with a controlled gap between window
// capture, the native clear (which removes the ID), and document bubbling.
const chrome = readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const part = (from, to) => chrome.slice(chrome.indexOf('function ' + from + '('), chrome.indexOf('function ' + to + '('));
const bind = new Function('r', 'o', part('Cm_clearOwner', 'Cm_clearBlocked')
  + part('Cm_clearPatientClick', 'Cm_requestPatientClose') + part('jt', 'ye') + ';jt()');

function clearScenario({ unbound = false, beforeCapture } = {}) {
  const pid = patientKeys.vildaCurrentPatientId;
  const account = () => ({ isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fictional-account' }) });
  const panel = () => ({ wlasciciel: () => pid, nieaktualny: () => false });
  const embedded = { classList: { contains: cls => cls === 'vilda-embedded' } };
  const button = { id: 'clearAllDataBtn', isConnected: true, clicks: 0, click() { this.clicks++; } };
  const doc = { documentElement: embedded, getElementById: id => id === button.id ? button : null };
  const target = { document: doc, VildaVault: account(), VildaPanelPacjent: panel() };
  const frame = { hidden: true, isConnected: true, contentDocument: doc, contentWindow: target };
  const ticket = {};
  const shell = { captureSessionWriter: () => ticket, isSessionWriterCurrent: t => t === ticket };
  const parent = { document: { querySelectorAll: () => [frame] }, VildaShell: shell, VildaVault: account() };
  const session = storage(patientKeys);
  let capture, bubble;
  const source = { parent, VildaPanelPacjent: panel(), VildaVault: account(), sessionStorage: session,
    addEventListener(type, fn, early) { if (type === 'click' && early) capture = fn; } };
  bind(source, { documentElement: embedded, addEventListener(type, fn) { if (type === 'click') bubble = fn; } });
  const event = { target: { closest: () => ({ id: 'clearAllDataBtn' }) } };
  if (unbound) {
    session.removeItem('vildaCurrentPatientId');
    target.VildaPanelPacjent.wlasciciel = () => null;
    for (const pane of [source, target]) {
      pane.VildaSaveStatusIndicator = { getUnboundForm: state => state === 'new_patient' ? { patientId: pid } : null };
      pane.lastLoadedData = { visit: { patientId: pid, visitId: 'fictional-visit' } };
    }
  }
  beforeCapture?.(target, source);
  capture(event);
  session.removeItem('vildaCurrentPatientId');
  return { shell, frame, target, button, deliver: () => bubble(event) };
}

describe('one clear for the original hidden document in this shell', () => {
  it('only consumes its own click once', () => {
    const test = clearScenario();
    test.deliver();
    test.deliver();
    expect(test.button.clicks).toBe(1);
  });

  it('clears a later panel of the same unbound visit after deletion of the card', () => {
    const test = clearScenario({ unbound: true });
    test.deliver();
    expect(test.button.clicks).toBe(1);
  });

  it.each(['patientId', 'visitId'])('does not trust an unbound origin missing %s', key => {
    const test = clearScenario({ unbound: true, beforeCapture: (_, source) => { delete source.lastLoadedData.visit[key]; } });
    test.deliver();
    expect(test.button.clicks).toBe(0);
  });

  it.each([
    ['different visit', target => { target.lastLoadedData.visit.visitId = 'other-visit'; }],
    ['missing visit', target => { target.lastLoadedData = null; }],
    ['different patient', target => { target.lastLoadedData.visit.patientId = 'fictional-other'; }],
    ['unverified form', target => { target.VildaSaveStatusIndicator.getUnboundForm = () => null; }],
    ['different owner', target => { target.VildaPanelPacjent.wlasciciel = () => 'fictional-other'; }],
  ])('does not clear an unbound panel without the same visit at capture and delivery (%s)', (_, change) => {
    const early = clearScenario({ unbound: true, beforeCapture: change });
    early.deliver();
    expect(early.button.clicks).toBe(0);
    const late = clearScenario({ unbound: true });
    change(late.target);
    late.deliver();
    expect(late.button.clicks).toBe(0);
  });

  it.each([
    ['document replaced', test => { test.frame.contentDocument = {}; }],
    ['panel now visible', test => { test.frame.hidden = false; }],
    ['patient changed', test => { test.target.VildaPanelPacjent.wlasciciel = () => 'fictional-other'; }],
    ['stale panel', test => { test.target.VildaPanelPacjent.nieaktualny = () => true; }],
    ['account changed', test => { test.target.VildaVault.getCurrentUser = () => ({ userId: 'fictional-other' }); }],
    ['source inactive', test => { test.shell.isSessionWriterCurrent = () => false; }],
  ])('does not deliver after a change to the original scope (%s)', (_, change) => {
    const test = clearScenario();
    change(test);
    test.deliver();
    expect(test.button.clicks).toBe(0);
  });
});
