import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'espree';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { powloka } from '../support/powloka-harness.mjs';
import { verifyClinicalWorkspaceBackup } from '../../tools/check_clinical_workspace_backup_boundary.mjs';

const settle = async () => { for (let index = 0; index < 45; index++) await Promise.resolve(); };
function fixture(mode = 'legacy') {
  const state = { route: { mode }, locked: false, generation: 1, userId: 'fictional-user', timers: [], prefs: {}, exports: [] };
  const document = atrapaDokumentu();
  const vault = { isUnlocked: () => !state.locked, getCurrentUser: () => state.locked ? null : ({ userId: state.userId, label: 'Fikcyjne konto' }),
    captureSyncOperationSession: () => state.generation,
    assertSyncOperationSession: token => { if (state.locked || token !== state.generation) throw new Error('Session changed'); },
    preparePatientClinicalRoute: vi.fn(async () => state.route), selectPatientClinicalRoute: () => ({ mode: 'legacy' }),
    isCloudOnlyMode: () => false, onPatientSaved: callback => { state.saved = callback; },
    exportVaultBackup: vi.fn(async () => ({ format: 'original-legacy-backup', fictional: true })),
    exportPatientEnvelope: vi.fn(async () => ({ format: 'original-patient-backup', fictional: true })),
    showPatientWorkspaceRecovery: vi.fn() };
  const win = { document, VildaVault: vault, Blob, URL: { createObjectURL: value => { state.exports.push(value); return 'blob:fictional'; }, revokeObjectURL() {} },
    setTimeout: (callback, delay) => { state.timers.push({ callback, delay }); return state.timers.length; }, clearTimeout() {} };
  win.window = win; loadBrowserScript('vilda_file_export.js', win);
  const storage = { getPrefs: vi.fn(async () => state.prefs), putPrefs: vi.fn(async (_, value) => { state.prefs = value; }),
    getFolderHandle: async () => null };
  win.VildaFileExport.setStorageAdapter(storage);
  return { state, vault, win, api: win.VildaFileExport, document, storage };
}

const settingsSource = readFileSync(new URL('../../inline_ustawienia_04.js', import.meta.url), 'utf8');
const settingsTree = parse(settingsSource, { ecmaVersion: 'latest', range: true });
const statements = settingsTree.body[0].expression.callee.body.body;
const functions = new Map(statements.filter(node => node.type === 'FunctionDeclaration').map(node => [node.id.name, settingsSource.slice(...node.range)]));
let forceSource;
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.object.name === 'R'
    && node.callee.property.name === 'addEventListener' && node.arguments[0].value === 'click') forceSource = settingsSource.slice(...node.arguments[1].range);
  for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') visit(value);
}
statements.forEach(visit);
function settings(f) {
  const ids = ['autoBackupTag','autoBackupEnabledToggle','autoBackupIntervalSelect','autoBackupRunNowBtn','autoBackupStatus',
    'backupSectionNote','backupFolderDesc','downloadVaultBackupBtn','clinicalWorkspaceBackupLink','backupChooseFolderBtn','backupClearFolderBtn',
    'backupSupportChip','backupFolderTag','backupFolderChip','vaultBackupStatus'];
  const elements = {};
  for (const id of ids) { const node = f.document.createElement('div'); node.id = id; node.textContent = 'original'; f.document.body.appendChild(node); elements[id] = node; }
  const deps = { M: elements.autoBackupEnabledToggle, W: elements.autoBackupIntervalSelect, R: elements.autoBackupRunNowBtn,
    J: elements.autoBackupStatus, ne: elements.autoBackupTag };
  const code = 'const {' + Object.keys(deps).join(',') + '}=deps;var ClinicalBackupOriginalLabels=null;\n'
    + ['n','e','zt','ClinicalBackupSettingsAvailability','re'].map(name => functions.get(name)).join('\n')
    + '\nreturn {refresh:re,force:' + forceSource + '};';
  return { ...new Function('window', 'document', 'deps', code)(f.win, f.document, deps), elements };
}

describe('actual legacy backup functions respect the native clinical route', () => {
  it('preserves both pinned artifacts outside the reviewed boundary', () => { expect(verifyClinicalWorkspaceBackup()).toBe(2); });
  it('keeps legacy auto-backup defaults, actual timer export, original format and last-backup preferences', async () => {
    const f = fixture();
    expect(await f.api.getAutoBackupStatus()).toMatchObject({ enabled: true, effectivelyEnabled: true });
    f.state.saved({ patientId: 'fictional-patient' });
    expect(f.state.timers.at(-1).delay).toBe(2000); f.state.timers.at(-1).callback(); await settle();
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    expect(f.state.prefs.lastVaultBackupFilename).toMatch(/\.wiw$/);
    expect(JSON.parse(await f.state.exports[0].text())).toEqual({ format: 'original-legacy-backup', fictional: true });
  });
  it('disables protected auto status and stops force, timer, manual account and patient exports before legacy calls', async () => {
    const f = fixture('protected-workspace');
    const status = await f.api.getAutoBackupStatus();
    expect(status).toMatchObject({ supported: false, enabled: false, effectivelyEnabled: false, reason: 'protected-workspace', nextDueMs: null });
    expect(status.message).toContain('Kopia i odtwarzanie');
    expect(await f.api.tryAutoVaultBackup({ force: true })).toMatchObject({ skipped: true, supported: false });
    await expect(f.api.exportVaultBackupToFile()).rejects.toMatchObject({ code: 'CLINICAL_WORKSPACE_LEGACY_BACKUP_UNAVAILABLE' });
    await expect(f.api.exportPatient('fictional-patient')).rejects.toMatchObject({ code: 'CLINICAL_WORKSPACE_LEGACY_BACKUP_UNAVAILABLE' });
    await expect(f.api.setAutoBackupEnabled(true)).rejects.toMatchObject({ code: 'CLINICAL_WORKSPACE_LEGACY_BACKUP_UNAVAILABLE' });
    f.state.saved({ patientId: 'fictional-patient' }); f.state.timers.at(-1).callback(); await settle();
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled(); expect(f.vault.exportPatientEnvelope).not.toHaveBeenCalled();
    expect(f.storage.putPrefs).not.toHaveBeenCalled(); expect(f.state.exports).toEqual([]);
  });
  it('awaits native marker discovery rather than trusting synchronous legacy selection', async () => {
    const f = fixture(); let release, completed = false;
    f.vault.preparePatientClinicalRoute.mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const pending = f.api.getAutoBackupStatus().then(value => { completed = true; return value; });
    await settle(); expect(completed).toBe(false);
    release({ mode: 'protected-workspace' }); expect(await pending).toMatchObject({ enabled: false, reason: 'protected-workspace' });
  });
  it.each(['missing', 'corrupt', 'unsupported'])('fails closed when native route is %s', async kind => {
    const f = fixture();
    if (kind === 'missing') delete f.vault.preparePatientClinicalRoute;
    else if (kind === 'corrupt') f.vault.preparePatientClinicalRoute.mockRejectedValue(new Error('corrupt marker'));
    else f.state.route = { mode: 'protected-unavailable' };
    expect(await f.api.getAutoBackupStatus()).toMatchObject({ enabled: false, effectivelyEnabled: false, reason: 'route-unavailable' });
    expect(await f.api.tryAutoVaultBackup({ force: true })).toMatchObject({ skipped: true, reason: 'route-unavailable' });
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
  });
  it('rechecks cutover that happens while preferences are being read', async () => {
    const f = fixture(); f.storage.getPrefs.mockImplementation(async () => { f.state.route = { mode: 'protected-workspace' }; return {}; });
    expect(await f.api.getAutoBackupStatus()).toMatchObject({ enabled: false, effectivelyEnabled: false });
  });
  it('does not export when the account changes during native route discovery', async () => {
    const f = fixture(); f.vault.preparePatientClinicalRoute.mockImplementation(async () => { f.state.userId = 'other-account'; f.state.generation++; return { mode: 'legacy' }; });
    expect(await f.api.tryAutoVaultBackup({ force: true })).toMatchObject({ skipped: true, reason: 'route-unavailable' });
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
  });
});

describe('scheduling the real patient-saved backup', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function scheduled({ shell = true, mode = 'legacy' } = {}) {
    const f = fixture(mode);
    f.win.setTimeout = vi.fn(setTimeout);
    f.win.clearTimeout = clearTimeout;
    f.win.performance = { now: () => Date.now() };
    for (const target of [f.win, f.document]) {
      const events = new EventTarget();
      for (const method of ['addEventListener', 'removeEventListener', 'dispatchEvent']) {
        target[method] = events[method].bind(events);
      }
    }
    const save = id => f.state.saved({ patientId: id || 'fictional-patient' });
    if (!shell) return { ...f, save };

    // Use real shell navigation, with the harness's two iframe documents and
    // the same visible-pane lookup as a browser. The exporting Start frame
    // stays alive while the active frame changes to the calendar.
    const host = powloka(null, win => win.history.replaceState(null, '', '#/start'));
    const start = host.load('start');
    start.contentDocument.readyState = 'complete';
    const originalQuery = host.doc.querySelector;
    host.doc.querySelector = selector => selector === '#appPanes iframe.app-pane:not([hidden])'
      ? [...host.ramki.values()].find(frame => !frame.hidden) : originalQuery(selector);
    f.win.parent = host.win;
    f.win.frameElement = start;
    // The lightweight DOM has plain className properties. Deliver real shell
    // class changes at the next microtask, as a browser MutationObserver does.
    const root = host.doc.documentElement, observers = new Set();
    let className = root.className, queued = false;
    Object.defineProperty(root, 'className', {
      get: () => className,
      set(value) {
        if (value === className) return;
        className = value;
        if (queued || !observers.size) return;
        queued = true;
        Promise.resolve().then(() => { queued = false; for (const notify of observers) notify(); });
      },
    });
    f.win.MutationObserver = class {
      constructor(notify) { this.notify = notify; }
      observe(target, options) {
        expect(target).toBe(root);
        expect(options.attributeFilter).toEqual(['class']);
        observers.add(this.notify);
      }
      disconnect() { observers.delete(this.notify); }
    };
    const openCalendar = () => {
      host.shell.navigate('terminarz');
      const calendar = host.ramki.get('terminarz.html');
      expect(start.hidden).toBe(true);
      expect(calendar.hidden).toBe(false);
      return calendar;
    };
    function readyCalendar() {
      const calendar = openCalendar();
      host.load('terminarz');
      calendar.contentDocument.readyState = 'complete';
      calendar.contentWindow.VildaAuthUI.isBootReady = () => true;
      const next = calendar.contentDocument.createElement('button');
      calendar.contentDocument.querySelector = selector => selector === '#terminarzRoot #tzNext' ? next : null;
    }
    return { ...f, save, openCalendar, readyCalendar, host, observers };
  }
  const advance = ms => vi.advanceTimersByTimeAsync(ms);

  it('starts on time in a standalone document and in an unchanged visible shell', async () => {
    const page = scheduled({ shell: false }), office = scheduled();
    page.save(); office.save();
    await advance(1999);
    expect(page.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(page.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    await advance(1999);
    expect(office.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(office.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
  });

  it('still backs up in an older shell without route discovery', async () => {
    const f = scheduled({ shell: false });
    f.win.parent = { VildaShell: {}, document: f.document };
    f.save();
    await advance(1999);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
  });

  it('lets a navigation begun after the two-second debounce reach a usable calendar before export', async () => {
    const f = scheduled();
    f.save();
    await advance(3000);
    const calendar = f.openCalendar();
    await advance(1500);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    calendar.contentDocument.readyState = 'complete';
    await advance(150);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    calendar.contentWindow.VildaAuthUI.isBootReady = () => true;
    await advance(150);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    const button = calendar.contentDocument.createElement('button');
    calendar.contentDocument.querySelector = selector => selector === '#terminarzRoot #tzNext' ? button : null;
    await advance(1499);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(151); // One readiness poll and the entire quiet interval.
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    expect(f.state.prefs.lastVaultBackupFilename).toMatch(/\.wiw$/);
  });

  it('lets the next ready route settle after a warm calendar and ignores incidental root class changes', async () => {
    const f = scheduled();
    f.save();
    await advance(3000);
    f.readyCalendar();
    await advance(2000); // Calendar ready at the 4 s check, backup due at 5.5 s.
    f.host.shell.navigate('start');
    await advance(500);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1400);
    f.host.doc.documentElement.classList.add('unrelated-layout-change');
    await advance(99);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    expect(f.observers.size).toBe(0);
  });

  it('caps the quiet interval for a newly ready route at the first outstanding deadline', async () => {
    const f = scheduled();
    f.save();
    await advance(3000);
    f.openCalendar();
    await advance(8300);
    f.host.shell.navigate('start');
    await advance(699);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    expect(f.observers.size).toBe(0);
  });

  it('backs up by the hard deadline even when the source frame stays hidden and the target never finishes', async () => {
    const f = scheduled();
    f.save();
    await advance(2500);
    f.openCalendar();
    await advance(9499);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    expect(f.win.requestIdleCallback).toBeUndefined();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
  });

  it('keeps the first outstanding deadline across repeated saves, including one just before it expires', async () => {
    const f = scheduled();
    f.save();
    for (let i = 0; i < 3; i++) {
      await advance(3000);
      f.save();
    }
    await advance(2999);
    f.save();
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    await advance(12000);
    expect(f.storage.putPrefs).toHaveBeenCalledTimes(1);
  });

  it.each(['other account', 'lock', 'reopened account'])('drops a pending export on %s', async change => {
    const f = scheduled();
    f.save();
    await advance(2500);
    if (change === 'other account') f.state.userId = 'other-fictional-user';
    else if (change === 'lock') f.state.locked = true;
    else f.state.generation++;
    await advance(12000);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    expect(f.storage.putPrefs).not.toHaveBeenCalled();
  });

  it('gives a fresh session its own deadline after locking and reopening the same account', async () => {
    const f = scheduled();
    f.save();
    await advance(3000);
    f.openCalendar();
    await advance(8000);
    f.state.locked = true;
    f.state.generation++;
    f.state.locked = false;
    f.save();
    await advance(11999);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
  });

  it('coalesces two saves and ignores a replaced callback even if delivered late', async () => {
    const f = scheduled();
    f.save('first');
    const replaced = f.win.setTimeout.mock.calls[0][0];
    await advance(1000);
    f.save('second');
    expect(f.observers.size).toBe(1);
    f.host.shell.navigate('start');
    f.host.doc.documentElement.classList.add('unrelated-layout-change');
    await advance(2999);
    replaced(); await settle();
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1000);
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    await advance(1);
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    await advance(12000);
    expect(f.storage.putPrefs).toHaveBeenCalledTimes(1);
  });

  it.each(['pagehide', 'visibilitychange'])('flushes a due backup once on %s', async type => {
    const f = scheduled();
    f.save();
    await advance(3000);
    f.openCalendar();
    expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    if (type === 'visibilitychange') {
      f.document.dispatchEvent(new Event(type));
      await settle();
      expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
      f.document.hidden = true;
      f.document.dispatchEvent(new Event(type));
    } else {
      f.win.dispatchEvent(new Event(type));
    }
    await settle();
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);
    expect(f.observers.size).toBe(0);
    await advance(12000);
    expect(f.storage.putPrefs).toHaveBeenCalledTimes(1);
  });

  it('keeps force immediate and respects a switch to protected data before a deferred export', async () => {
    const f = scheduled();
    f.save(); f.openCalendar();
    await advance(2500);
    expect(await f.api.tryAutoVaultBackup({ force: true })).toMatchObject({ skipped: false });
    expect(f.vault.exportVaultBackup).toHaveBeenCalledTimes(1);

    const other = scheduled();
    other.save();
    await advance(2500);
    other.state.route = { mode: 'protected-workspace' };
    await advance(12000);
    expect(other.vault.exportVaultBackup).not.toHaveBeenCalled();
    expect(other.storage.putPrefs).not.toHaveBeenCalled();
  });
});

describe('actual settings status and force handlers', () => {
  it('does not claim enabled/ready and exposes the full recovery link for protected data', async () => {
    const f = fixture('protected-workspace'), ui = settings(f); await ui.refresh();
    expect(ui.elements.autoBackupTag.textContent).toBe('Niedostępny dla tego zapisu');
    expect(ui.elements.autoBackupEnabledToggle.checked).toBe(false);
    for (const id of ['autoBackupEnabledToggle','autoBackupIntervalSelect','autoBackupRunNowBtn','downloadVaultBackupBtn']) expect(ui.elements[id].disabled).toBe(true);
    expect(ui.elements.autoBackupStatus.textContent).toContain('Kopia i odtwarzanie');
    expect(ui.elements.clinicalWorkspaceBackupLink.hidden).toBe(false);
    await ui.force(); expect(ui.elements.autoBackupStatus.textContent).toContain('Kopia i odtwarzanie');
    expect(ui.elements.autoBackupStatus.textContent).not.toContain('gotowy');
  });
  it('preserves a real manual export failure instead of overwriting it in the final status refresh', async () => {
    const f = fixture(), ui = settings(f);
    f.vault.exportVaultBackup.mockRejectedValue(new Error('Fictional disk failure'));
    await ui.force();
    expect(ui.elements.autoBackupStatus.textContent).toContain('Fictional disk failure');
    expect(f.state.prefs.lastVaultBackupAtISO).toBeUndefined();
  });
  it('restores legacy controls when switching back to a verified legacy account without changing preferences', async () => {
    const f = fixture('protected-workspace'), ui = settings(f); await ui.refresh();
    f.state.route = { mode: 'legacy' }; await ui.refresh();
    expect(ui.elements.autoBackupTag.textContent).toBe('Włączony');
    expect(ui.elements.autoBackupEnabledToggle.disabled).toBe(false);
    expect(ui.elements.clinicalWorkspaceBackupLink.hidden).toBe(true);
    expect(f.storage.putPrefs).not.toHaveBeenCalled();
  });
});
