import { describe, expect, it, vi } from 'vitest';
import { powloka } from '../support/powloka-harness.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const OLD = { version: 1, name: 'Fikcyjny Pacjent Przekazania',
  user: { age: 13, ageMonths: 0, measuredAtISO: '2026-07-06' },
  advanced: { data: { measurements: [{ ageMonths: 144, height: 151, weight: 41 }] } } };
const CURRENT = { ...clone(OLD), user: { ...OLD.user, ageMonths: 4, measuredAtISO: '2026-11-06' },
  advanced: { data: { measurements: [...OLD.advanced.data.measurements, { ageMonths: 156, height: 158, weight: 46 }] } } };

describe('shell authorizes the actual restored document on handoff', () => {
  it('invalidates a captured documentation binding when the pane or account session changes', () => {
    const patientId = 'fictional-documentation-patient';
    let epoch = 0;
    const vault = () => ({
      isUnlocked: () => true,
      getCurrentUser: () => ({userId: 'fictional-documentation-doctor'}),
      captureSyncOperationSession: () => epoch,
      assertSyncOperationSession: token => { if (token !== epoch) throw new Error('Account session changed'); }
    });
    const p = powloka(null, win => {
      win.__VILDA_HOME_GABINET_PREVIEW__ = true;
      win.sessionStorage = {getItem: key => key === 'vildaCurrentPatientId' ? patientId : null};
      win.VildaVault = vault();
    });
    p.shell.navigate('start');
    const start = p.load('start'), home = start.contentWindow;
    start.isConnected = true;
    home.VildaVault = vault();
    const visitContext = {version: 1, visitId: '06a12f42-b3dc-4cac-9d4a-bd54727489a0', clinicalDateISO: '2026-11-20'};
    home.VildaHomeGabinet = {captureDocumentationBinding: (id, options) =>
      id === patientId && options.isCurrent() ? {visitContext, isCurrent: options.isCurrent} : {blocked: true}};
    const dialogBinding = p.shell.captureActiveHomeDocumentationBinding(patientId);
    expect(dialogBinding?.visitContext).toEqual(visitContext);
    expect(dialogBinding.isCurrent()).toBe(true);
    p.shell.navigate('lab');
    expect(dialogBinding.isCurrent()).toBe(false);
    expect(p.shell.captureActiveHomeDocumentationBinding(patientId)).toBeNull();
    const frame = p.load('lab'), lab = frame.contentWindow;
    frame.isConnected = true;
    lab.VildaVault = vault();
    const captured = p.shell.captureDocumentationBinding(lab, patientId);
    expect(captured?.visitContext).toEqual(visitContext);
    expect(captured.isCurrent()).toBe(true);
    expect(p.shell.captureDocumentationBinding(lab, 'another-fictional-patient')).toBeNull();

    epoch++;
    expect(captured.isCurrent()).toBe(false);
    const reopened = p.shell.captureDocumentationBinding(lab, patientId);
    expect(reopened.isCurrent()).toBe(true);
    p.shell.navigate('start');
    expect(reopened.isCurrent()).toBe(false);
    expect(p.shell.captureDocumentationBinding(lab, patientId)?.blocked).toBe(true);
  });

  it('chroni niezapisane badania przy zmianie pacjenta i czeka na zakończenie zapisu przed opuszczeniem Lab', () => {
    const p = powloka();
    const notice = vi.fn();
    p.win.VildaDymek = {pokaz:notice};
    expect(p.shell.canReplaceLabOwner()).toBe(true);
    p.shell.navigate('lab');
    const lab = p.load('lab').contentWindow;
    let saving = true, status = 'busy';
    lab.VildaLabClearState = {isSaving: () => saving, read: () => status};
    p.shell.navigate('start');
    expect(p.shell.getCurrentRoute()).toBe('lab');
    expect(notice).toHaveBeenLastCalledWith(expect.stringMatching(/Trwa zapisywanie/), expect.anything());
    p.history.back(); p.tick(0);
    expect(p.shell.getCurrentRoute()).toBe('lab');
    expect(p.win.location.hash).toBe('#/lab');
    expect(p.shell.canReplaceLabOwner()).toBe(false);
    status = 'pending'; saving = false;
    p.shell.navigate('start');
    expect(p.shell.getCurrentRoute()).toBe('start');
    expect(p.shell.canReplaceLabOwner()).toBe(false);
    expect(notice).toHaveBeenLastCalledWith(expect.stringMatching(/niezapisane wyniki/), expect.anything());
    status = 'ready';
    expect(p.shell.canReplaceLabOwner()).toBe(true);
    lab.VildaLabClearState.read = () => { throw Error('Fikcyjna awaria'); };
    expect(p.shell.canReplaceLabOwner()).toBe(false);
  });

  it('nie zmienia niepotwierdzonej wizyty w ogólny wpis do karty i odrzuca sprzeczny szkic po F5', () => {
    const patientId = 'fikcyjna-karta';
    const vault = {isUnlocked: () => true, getCurrentUser: () => ({userId:'fikcyjne-konto'}),
      captureSyncOperationSession: () => 0, assertSyncOperationSession() {}};
    const p = powloka(null, win => {
      win.__VILDA_HOME_GABINET_PREVIEW__ = true;
      win.sessionStorage = {getItem: key => key === 'vildaCurrentPatientId' ? patientId : null};
      win.VildaVault = vault;
    });
    p.shell.navigate('start');
    const frame = p.load('start'), home = frame.contentWindow;
    frame.isConnected = true; home.VildaVault = vault;
    home.VildaHomeGabinet = {captureDocumentationBinding: () => null};
    const visit = {mode:'edit', visitId:'wizyta'};
    home.VildaHomeEncounter = {state: () => visit, canSave: () => false};
    p.shell.navigate('lab');
    const lab = p.load('lab').contentWindow;
    lab.VildaVault = vault;
    const capture = () => p.shell.captureDocumentationBinding(lab,patientId);
    expect(capture()?.blocked).toBe(true);
    visit.mode = 'browse';
    expect(capture()).toBeNull();
    home.VildaDataImportExport = {getSaveReadiness: () => ({ready:false, reason:'main-session-owner-conflict'})};
    expect(capture()?.blocked).toBe(true);
    home.VildaDataImportExport = {getSaveReadiness: () => ({ready:true})};
    expect(capture()).toBeNull();
    p.win.VildaPersistence = {readMainSession: () => ({visit:{patientId:'inna-karta'}})};
    expect(capture()?.blocked).toBe(true);
    p.win.VildaPersistence = {readMainSession: options => {
      if (options?.strict) throw new Error('Błąd odczytu');
      return null;
    }};
    expect(capture()?.blocked).toBe(true);
  });

  it.each(['patient', 'visit', 'account', 'date', 'home', 'lab', 'new-edit', 'revision', 'content', 'first'])('po powrocie do Lab wymaga nieprzerwanej tożsamości (%s)', difference => {
    let patient = 'fikcyjna-karta', epoch = 0;
    const vault = {isUnlocked: () => true, getCurrentUser: () => ({userId:'fikcyjne-konto'}),
      captureSyncOperationSession: () => epoch, assertSyncOperationSession: ticket => { if (epoch !== ticket) throw Error(); }};
    const p = powloka(null, win => {
      win.__VILDA_HOME_GABINET_PREVIEW__ = true;
      win.sessionStorage = {getItem: key => key === 'vildaCurrentPatientId' ? patient : null};
      win.VildaVault = vault;
    });
    p.shell.navigate('start');
    const frame = p.load('start'), home = frame.contentWindow;
    frame.isConnected = true; home.VildaVault = vault;
    const visit = {mode:difference === 'first' ? 'new' : 'edit', visitId:'wizyta', date:'2026-12-01', openedAtISO:'2026-12-01T12:00:00Z'};
    let unchanged = true;
    home.VildaHomeEncounter = {state: () => ({...visit}), captureLabVersion: () => () => unchanged};
    p.shell.navigate('lab');
    const lab = p.load('lab').contentWindow;
    lab.VildaVault = vault;
    const canReturn = p.shell.captureLabReturn(lab,patient);
    expect(canReturn()).toBe(false);
    p.shell.navigate('notatki');
    expect(canReturn()).toBe(false);
    p.shell.navigate('lab');
    expect(canReturn()).toBe(true);
    if (difference === 'patient') { patient = 'inna-karta'; p.shell.getPatientContextToken(); patient = 'fikcyjna-karta'; }
    if (difference === 'visit') visit.visitId = 'inna-wizyta';
    if (difference === 'date') visit.date = '2026-12-12';
    if (difference === 'revision') visit.revision = 3;
    if (difference === 'content') unchanged = false;
    if (difference === 'first') {
      visit.snapshotId = 'pierwszy-zapis'; visit.revision = 0;
      expect(canReturn()).toBe(true);
      unchanged = false;
    }
    if (difference === 'new-edit') visit.openedAtISO = '2026-12-12T12:00:00Z';
    if (difference === 'account') epoch++;
    if (difference === 'home' || difference === 'lab') p.replaceDocument(difference === 'home' ? 'start' : 'lab');
    expect(canReturn()).toBe(false);
  });

  it.each(['patient', 'visit'])('refuses to attach a pending laboratory order to a different %s after reload', async difference => {
    const patientId = 'fikcyjna-karta', visitId = 'fikcyjna-wizyta';
    const vault = {isUnlocked: () => true, getCurrentUser: () => ({userId:'fikcyjne-konto'}),
      captureSyncOperationSession: () => 1, assertSyncOperationSession: () => {}};
    const p = powloka(null, win => {
      win.__VILDA_HOME_GABINET_PREVIEW__ = true;
      win.sessionStorage = {getItem:key => key === 'vildaCurrentPatientId' ? patientId : null};
      win.VildaVault = vault;
    });
    p.shell.navigate('start');
    const start = p.load('start'), home = start.contentWindow;
    start.isConnected = true; home.VildaVault = vault;
    home.VildaHomeGabinet = {captureDocumentationBinding: () => null};
    p.shell.navigate('lab');
    const lab = p.load('lab').contentWindow;
    lab.VildaVault = vault;
    expect(p.shell.captureDocumentationBinding(lab, patientId)).toBeNull();
    const ensureRecorded = vi.fn();
    home.VildaHomeEncounter = {canSave: () => true,
      captureDocumentationBinding: () => ({visitContext:{visitId:difference === 'visit' ? 'inna-wizyta' : visitId},
        isCurrent:() => true, ensureRecorded})};
    const ticket = {current: () => true,
      value:{patientId:difference === 'patient' ? 'inna-karta' : patientId, visitId}};
    p.win.VildaUiIntents = {peek:() => 'zaszyfrowany-zamiar', open:async () => ticket};
    const pending = p.shell.captureDocumentationBinding(lab, patientId);
    expect(pending).toBeTruthy();
    expect(pending.isCurrent()).toBe(true);
    expect(await pending.ensureRecorded()).toBe(false);
    expect(ensureRecorded).not.toHaveBeenCalled();
  });

  it.each([true, false])('captures the active draft before lab navigation without committing a visit (%s)', ready => {
    const p = powloka();
    p.shell.navigate('start');
    const frame = p.load('start'), home = frame.contentWindow;
    const prepareLabEntry = vi.fn(source => {
      expect(source).toBe(home);
      expect(p.shell.captureSessionWriter(home)).toBeTruthy();
      return ready;
    });
    home.__VILDA_HOME_GABINET_PREVIEW__ = true;
    home.VildaHomeGabinet = {prepareLabEntry};
    p.shell.navigate('lab', true);
    expect(prepareLabEntry).toHaveBeenCalledTimes(1);
    expect(p.shell.getCurrentRoute()).toBe(ready ? 'lab' : 'start');
  });

  it('restores the latest visit after a hidden frame finishes loading an older same-patient visit', () => {
    const p = powloka();
    const docpro = p.ramki.get(p.shell.routes.docpro.src.split('?')[0]);
    let shared = clone(OLD), docproModel = clone(OLD);
    docpro.contentWindow.VildaPersistence = { readMainSession: () => clone(shared) };
    docpro.contentWindow.vildaPersistRestoreAll = vi.fn();
    docpro.contentWindow.vildaSession = { saveNow: vi.fn(), restore: vi.fn(() => { docproModel = clone(shared); }) };

    // Its clinical restore has happened, but the iframe load event is delayed.
    // Start becomes active and advances the same patient's current visit.
    p.shell.navigate('start');
    const start = p.ramki.get(p.shell.routes.start.src.split('?')[0]);
    start.contentWindow.VildaPersistence = { readMainSession: () => clone(shared) };
    shared = clone(CURRENT);
    p.load('start');
    p.load('docpro');
    expect(docpro.hidden).toBe(true);
    expect(docproModel).toEqual(OLD);
    expect(docpro.contentWindow.vildaSession.restore).not.toHaveBeenCalled();

    // The real shell must not stamp the hidden old model as CURRENT merely
    // because CURRENT was in shared storage at its late load event.
    p.shell.navigate('docpro');
    expect(docpro.contentWindow.vildaPersistRestoreAll).toHaveBeenCalledTimes(1);
    expect(docpro.contentWindow.vildaSession.restore).toHaveBeenCalledTimes(1);
    expect(docproModel).toEqual(CURRENT);
    expect(shared).toEqual(CURRENT);
  });

  it('keeps locked identity cleanup limited to the actual active document during app-update quarantine', () => {
    const p = powloka(), docpro = p.load('docpro');
    p.shell.navigate('start');
    const start = p.load('start');
    p.win.location.reload = vi.fn();
    start.contentWindow.VildaVault.isUnlocked = () => false;
    let patientId = 'fictional-patient-before-lock';
    start.contentWindow.sessionStorage = { getItem: key => key === 'vildaCurrentPatientId' ? patientId : null };
    start.contentWindow.lastLoadedData = clone(OLD);
    loadBrowserScript('vilda_panel_pacjent.js', start.contentWindow);

    expect(p.shell.captureSessionWriter(start.contentWindow)).not.toBeNull();
    expect(p.shell.reloadForAppUpdate('fictional-controllerchange')).toBe(true);
    expect(p.shell.isAppUpdateReloadPending()).toBe(true);
    expect(p.shell.captureSessionWriter(start.contentWindow)).toBeNull();
    expect(p.shell.canClearLockedSessionIdentity(start.contentWindow)).toBe(true);
    expect(p.shell.canClearLockedSessionIdentity(docpro.contentWindow)).toBe(false);
    patientId = 'fictional-patient-from-another-pane';
    expect(p.shell.canClearLockedSessionIdentity(start.contentWindow)).toBe(false);
    patientId = 'fictional-patient-before-lock';
    expect(p.shell.canClearLockedSessionIdentity(start.contentWindow)).toBe(true);
    start.contentWindow.document = {};
    expect(p.shell.canClearLockedSessionIdentity(start.contentWindow)).toBe(false);
  });

  it('restores hidden local drift even when the authoritative shared session stamp has not changed', () => {
    const p = powloka();
    const docpro = p.ramki.get(p.shell.routes.docpro.src.split('?')[0]);
    const shared = clone(CURRENT);
    let docproModel = clone(CURRENT);
    docpro.contentWindow.VildaPersistence = { readMainSession: () => clone(shared) };
    docpro.contentWindow.vildaPersistRestoreAll = vi.fn();
    docpro.contentWindow.vildaSession = { saveNow: vi.fn(), restore: vi.fn(() => { docproModel = clone(shared); }) };
    p.load('docpro');
    p.shell.navigate('start');
    const start = p.ramki.get(p.shell.routes.start.src.split('?')[0]);
    start.contentWindow.VildaPersistence = { readMainSession: () => clone(shared) };
    p.load('start');

    // A background producer mutates only its own model. The writer fence has
    // kept CURRENT intact, so comparing only shared stamps misses this drift.
    expect(docproModel).toEqual(CURRENT);
    docproModel = clone(OLD);
    expect(shared).toEqual(CURRENT);
    p.shell.navigate('docpro');
    expect(docpro.contentWindow.vildaSession.restore).toHaveBeenCalledTimes(1);
    expect(docproModel).toEqual(CURRENT);
    expect(shared).toEqual(CURRENT);
  });

  it.each(['same', 'via lab', 'via clinical pane', 'new Start', 'stale ticket', 'fake ticket', 'patient', 'no session', 'account', 'changed key', 'different receiver'])(
    'only the next clinical pane can confirm the anonymous Start intake selector (%s)', cause => {
      let epoch = 0, patient = null;
      const vault = (userId = 'fictional-doctor') => ({
        isUnlocked: () => true,
        getCurrentUser: () => ({ userId }),
        captureSyncOperationSession: () => epoch,
        assertSyncOperationSession: token => { if (token !== epoch) throw new Error('Changed key'); },
      });
      const p = powloka(null, win => {
        win.VildaVault = vault();
        win.sessionStorage = { getItem: key => key === 'vildaCurrentPatientId' ? patient : null };
      });
      const docpro = p.load('docpro').contentWindow;
      docpro.VildaVault = vault(cause === 'account' ? 'different-doctor' : 'fictional-doctor');
      p.shell.navigate('start');
      const home = p.load('start').contentWindow;
      home.VildaVault = vault();
      const ticket = p.shell.captureSessionWriter(home);
      home.VildaDataImportExport = {
        confirmedDraftSource: (json, account, receiver) => {
          if (cause === 'changed key') epoch++;
          if (json !== 'fictional-draft' || account !== 'fictional-doctor' || receiver !== 'docpro') return null;
          return cause === 'fake ticket' ? { ...ticket } : ticket;
        },
      };
      if (cause === 'via lab') p.shell.navigate('lab');
      if (cause === 'via clinical pane') p.shell.navigate('klirens');
      p.shell.navigate('docpro');
      if (cause === 'stale ticket') { p.shell.navigate('start'); p.shell.navigate('docpro'); }
      if (cause === 'patient') patient = 'fictional-patient';
      if (cause === 'no session') p.win.sessionStorage.getItem = () => { throw new Error('Fikcyjna awaria sesji'); };
      if (cause === 'new Start') p.replaceDocument('start');
      expect(p.shell.isSessionWriterCurrent(ticket, home)).toBe(false);
      const receiver = cause === 'different receiver' ? home : docpro;
      expect(p.shell.confirmsStartDraft(receiver, 'fictional-draft')).toBe(cause === 'same' || cause === 'via lab');
      expect(p.shell.confirmsStartDraft(receiver, 'different-draft')).toBe(false);
      expect(p.shell.isSessionWriterCurrent(ticket, home)).toBe(false);
    },
  );

  // P-POWROT-SZKIC: a reload of the whole app removes the pane that wrote the draft.
  it.each(['same', 'other visit', 'other account', 'chart in the tab', 'draft of a chart', 'other draft', 'changed draft',
    'unconfirmed write', 'no proof', 'cleared', 'after an exit', 'wrong pane', 'opened in another tab', 'discarded while hidden', 'duplicated while hidden', 'cleared while hidden',
    'shown again before another tab', 'reloaded twice'])(
    'after a reload only the remembered visit of the same account confirms its draft (%s)', async cause => {
      // Web Locks of the browser, common to all its tabs.
      const held = new Map(), locks = { request: async (name, options, run = options) => {
        if (held.has(name)) return run(null);
        held.set(name, true);
        try { return await run({ name }); } finally { held.delete(name); }
      } };
      const VISIT = 'c1e2aea8-7e35-49be-b691-beda603793dc', store = new Map();
      let draft = { name: 'Fikcyjna Osoba', visit: { visitId: VISIT, patientId: null } };
      const open = doctor => {
        const vault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: doctor }),
          captureSyncOperationSession: () => 0, assertSyncOperationSession() {} };
        const prepare = win => {
          win.VildaVault = vault;
          win.VildaPersistence = { readMainSession: () => clone(draft) };
          win.VildaVisitContext = { capture: () => clone(draft.visit) };
          win.VildaDataImportExport = { hasUnconfirmedMainSessionWrite: () => cause === 'unconfirmed write' };
          return win;
        };
        const p = powloka(null, win => {
          prepare(win);
          win.navigator = { ...win.navigator, locks };
          win.sessionStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value),
            removeItem: key => store.delete(key) };
        });
        // The app opens on DocPro.
        return { ...p, pane: prepare(p.load('docpro').contentWindow) };
      };
      if (cause === 'draft of a chart') draft.visit.patientId = 'fictional-patient';
      const before = open('fictional-doctor');
      before.shell.navigate('lab');
      // A tab opened now copies the storage of this one, so nothing is there yet.
      expect([...store.keys()]).toEqual([]);
      const show = hidden => { before.doc.hidden = hidden; before.doc.dispatchEvent({ type: 'visibilitychange' }); };
      const clear = () => { draft = { name: '', visit: { visitId: null, patientId: null } }; before.shell.navigate('docpro'); before.pane.document.dispatchEvent({ type: 'vilda:user-state-cleared' }); };
      if (cause === 'cleared') clear();
      if (cause.includes('hidden') || cause.startsWith('shown')) show(true);
      if (cause === 'cleared while hidden') clear();
      if (cause.startsWith('shown')) show(false);
      if (cause !== 'opened in another tab' && !cause.includes('hidden') && !cause.startsWith('shown')) before.win.dispatchEvent({ type: 'pagehide' });
      const none = ['unconfirmed write', 'draft of a chart', 'cleared', 'cleared while hidden', 'opened in another tab', 'shown again before another tab'];
      expect([...store.keys()]).toEqual(none.includes(cause) ? [] : ['vildaShellDraftVisitV1']);
      expect(JSON.stringify([...store])).not.toContain('Osoba');
      if (cause === 'no proof') store.clear();
      if (cause === 'reloaded twice') {
        // The second reload comes before any pane could restore the draft.
        const between = open('fictional-doctor');
        between.pane.VildaVisitContext.capture = () => null;
        expect([...store.keys()]).toEqual([]);
        between.win.dispatchEvent({ type: 'pagehide' });
      }
      if (cause === 'other visit') draft.visit.visitId = '06a12f42-b3dc-4cac-9d4a-bd54727489a0';
      if (cause === 'discarded while hidden') held.clear();
      const after = open(cause === 'other account' ? 'different-doctor' : 'fictional-doctor');
      await new Promise(resolve => { setTimeout(resolve, 0); });
      if (cause === 'after an exit') { after.shell.navigate('start'); after.shell.navigate('docpro'); }
      if (cause === 'chart in the tab') store.set('vildaCurrentPatientId', 'fictional-patient');
      const payload = JSON.stringify(cause === 'other draft' ? { ...draft, name: 'Inna Osoba' } : draft);
      if (cause === 'changed draft') draft = { ...draft, name: 'Inna Osoba' };
      const receiver = cause === 'wrong pane' ? after.win : after.pane;
      expect(after.shell.confirmsDocproDraft(receiver, payload)).toBe(['same', 'discarded while hidden', 'reloaded twice'].includes(cause));
      expect(after.shell.confirmsReturnDraft(receiver, payload)).toBe(false);
      expect(after.shell.confirmsRenalDraft(receiver, payload)).toBe(false);
    },
  );

  for (const [source, destination] of [['start', 'klirens'], ['docpro', 'klirens'], ['start', 'docpro'], ['klirens', 'docpro']])
    it.each(['direct', 'via notes', 'different patient', 'different doctor',
    'different key', 'different document', 'stale', 'wrong target', 'copied ticket'])(
    destination + ' checks the last confirmed ' + source + ' draft (%s)', cause => {
      let epoch = 0, patient = null;
      const vault = (userId = 'fictional-doctor') => ({
        isUnlocked: () => true,
        getCurrentUser: () => ({ userId }),
        captureSyncOperationSession: () => epoch,
        assertSyncOperationSession: token => { if (token !== epoch) throw new Error('Changed key'); },
      });
      const p = powloka(null, win => {
        win.VildaVault = vault();
        win.sessionStorage = { getItem: key => key === 'vildaCurrentPatientId' ? patient : null };
      });
      if (source !== 'docpro') p.shell.navigate(source);
      const from = p.load(source).contentWindow;
      from.VildaVault = vault();
      const ticket = p.shell.captureSessionWriter(from);
      from.VildaDataImportExport = {
        confirmedDraftSource: (json, account, receiver) => {
          if (cause === 'different key') epoch++;
          if (json !== 'fictional-draft' || account !== 'fictional-doctor' || receiver !== destination) return null;
          return cause === 'copied ticket' ? { ...ticket } : ticket;
        },
      };
      if (cause === 'via notes') p.shell.navigate('notatki');
      if (cause === 'stale') p.shell.navigate(['docpro', 'start', 'klirens'].find(route => route !== source && route !== destination));
      p.shell.navigate(destination);
      const target = p.load(destination).contentWindow;
      target.VildaVault = vault(cause === 'different doctor' ? 'second-doctor' : 'fictional-doctor');
      if (cause === 'different patient') patient = 'fictional-patient';
      if (cause === 'different document') p.replaceDocument(source);
      const receiver = cause === 'wrong target' ? from : target;
      const valid = cause === 'direct' || cause === 'via notes';
      expect(p.shell.confirmsStartDraft(receiver, 'fictional-draft')).toBe(valid && source === 'start' && destination === 'docpro');
      expect(p.shell.confirmsRenalDraft(receiver, 'fictional-draft')).toBe(valid && destination === 'klirens');
      expect(p.shell.confirmsDocproDraft(receiver, 'fictional-draft')).toBe(valid && destination === 'docpro');
      expect(p.shell.confirmsRenalDraft(receiver, 'other-draft')).toBe(false);
      expect(p.shell.confirmsDocproDraft(receiver, 'other-draft')).toBe(false);
      expect(p.shell.isSessionWriterCurrent(ticket, from)).toBe(false);
    },
  );

  it('rejects a queued mirror token from a prior host even when tab ID, patient and local counters coincide', () => {
    function host() {
      const p = powloka(), frame = p.load('docpro'), win = frame.contentWindow;
      win.sessionStorage = { getItem: key => key === 'vildaCurrentPatientId' ? 'fictional-same-patient'
        : key === 'vildaTabIdV1' ? 'fictional-retained-tab-id' : null };
      loadBrowserScript('vilda_panel_pacjent.js', win);
      const authority = win.VildaPanelPacjent.captureWriteAuthority();
      expect(authority).not.toBeNull();
      const token = p.shell.captureSessionWriterMessage(win, authority);
      expect(typeof token).toBe('string');
      return { ...p, token };
    }
    const beforeReload = host(), afterReload = host();
    expect(afterReload.token).not.toBe(beforeReload.token);
    expect(beforeReload.shell.isSessionWriterMessageCurrent(beforeReload.token)).toBe(true);
    expect(afterReload.shell.isSessionWriterMessageCurrent(afterReload.token)).toBe(true);
    expect(afterReload.shell.isSessionWriterMessageCurrent(beforeReload.token)).toBe(false);
    expect(beforeReload.shell.isSessionWriterMessageCurrent(afterReload.token)).toBe(false);
  });
});
