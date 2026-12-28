import { expect } from '@playwright/test';
import { ustawNaMiejscu } from './uklad-czekanie.mjs';

// Only fictional patient data. These tests never create/unlock a real vault.
// The explicit facade replaces encrypted I/O and its session-presence probe;
// production clinical code, note writers, shared saved-result readers,
// renderers and navigation remain untouched.
export const PATIENT_ID = 'fictional-klirens-record-patient';
export const OTHER_PATIENT_ID = 'fictional-klirens-record-other';
export const PATIENT = {
  name: 'Fikcyjna Pacjentka Nerkowa',
  user: { name: 'Fikcyjna Pacjentka Nerkowa', sex: 'F', age: 10, ageMonths: 0, height: 140, weight: 32 },
};

export async function prepareBrowser(page) {
  await page.route(/^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.sheetjs\.com|cdn\.jsdelivr\.net)\//, route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    // Preserve production observers registered before the I/O facade is
    // installed. Actual browser startup and guest mode still use the original
    // locked vault; the wrapper only records public subscription callbacks.
    window.__clcrEarlyNoteListeners = new Set();
    // Match actual onUnlock/onLock registration: ordered arrays, no immediate
    // callback and no unsubscribe value. The original encrypted vault stays locked.
    window.__clcrVaultLifecycleListeners = { onUnlock: [], onLock: [] };
    let exportedVault;
    Object.defineProperty(window, 'VildaVault', {
      configurable: true,
      get: () => exportedVault,
      set: value => {
        exportedVault = value;
        if (!value || typeof value.onPatientNoteChanged !== 'function' || value.__clcrSubscriptionProbe) return;
        const subscribe = value.onPatientNoteChanged.bind(value);
        value.onPatientNoteChanged = listener => {
          window.__clcrEarlyNoteListeners.add(listener);
          return subscribe(listener);
        };
        if (!value.__clcrMemoryLifecycle) {
          for (const method of ['onUnlock', 'onLock']) {
            if (typeof value[method] !== 'function') continue;
            const register = value[method].bind(value);
            value[method] = listener => {
              if (typeof listener === 'function') window.__clcrVaultLifecycleListeners[method].push(listener);
              return register(listener);
            };
          }
        }
        Object.defineProperty(value, '__clcrSubscriptionProbe', { value: true });
      },
    });
  });
}

export async function enterGuest(scope, { calculator = false } = {}) {
  await scope.waitForFunction(() => Boolean(window.VildaSession || window.VildaAuthUI));
  await scope.evaluate(() => window.VildaSession?.ensureAuthLoaded());
  await scope.waitForFunction(() => Boolean(window.VildaVault && window.VildaAuthUI));
  const guest = scope.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await guest.isVisible()) await guest.evaluate(button => button.click());
  await scope.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  if (calculator) await waitForCalculatorReady(scope);
  const decline = scope.locator('#consent-decline');
  if (await decline.isVisible()) await decline.click();
}

export async function waitForCalculatorReady(scope) {
  await scope.waitForFunction(() => document.documentElement.classList.contains('clcr-workflow-ready') &&
    typeof window.applyClcrSessionSnapshot === 'function' && Boolean(window.ClcrUiWorkflow && window.ClcrVisitSave) &&
    window.clcrIsResetting !== true);
}

// The facade appears without the sign-in screen. In the app a sign-in first
// clears what the guest entered (resetAppSessionState); otherwise the guest's
// draft blocks saving and the question about it covers the page.
export async function installMemoryVault(scope, { patientId = PATIENT_ID, select = true, clearGuest = false } = {}) {
  if (clearGuest) {
    await scope.evaluate(() => window.VildaDataImportExport.clearAllData());
    await scope.waitForFunction(() => window.clcrIsResetting !== true);
  }
  await scope.evaluate(zainstalujFasade, { pid: patientId, otherId: OTHER_PATIENT_ID, patient: PATIENT, shouldSelect: select });
}

// Samodzielna funkcja fasady: trafia do scope.evaluate i do skryptu startowego
// ramki Klirensu w powłoce (zainstalujPrzyStarcieKalkulatora). Zostaje między
// installMemoryVault a `export const memory`: ten wycinek wykonuje test
// jednostkowy klirens-memory-vault-authority.
// wTymSamymObiekcie: fasada zajmuje obiekt window.VildaVault zamiast go podmieniać
// (prawdziwy sejf wznawia sesję w tym samym obiekcie; patrz zainstalujPrzyStarcieKalkulatora).
function zainstalujFasade({ pid, otherId, patient, shouldSelect, wTymSamymObiekcie = false }) {
    const host = window.top;
    const original = window.VildaVault;
    if (!original || original.isUnlocked()) throw new Error('Original vault must exist and remain locked');
    if (window.__clcrRecordOriginalVault) return;
    window.__clcrRecordOriginalVault = original;
    // Po przejęciu obiektu jego isUnlocked należy do fasady; blokadę zaszyfrowanego
    // sejfu nadal odczytuje jego własna funkcja (stan klucza w domknięciu sejfu).
    const lockedOriginal = wTymSamymObiekcie ? Object.freeze({ isUnlocked: original.isUnlocked }) : original;
    const clone = value => JSON.parse(JSON.stringify(value));
    if (!host.__clcrRecordStore) {
      const payloads = new Map([[pid, patient], [otherId, {
        name: 'Fikcyjny Drugi Pacjent', user: { name: 'Fikcyjny Drugi Pacjent', sex: 'M', age: 15, ageMonths: 0, height: 165, weight: 50 },
      }]]);
      // The vault supplies a stable visit even for a legacy snapshot without
      // a DOB. Keep its owner and visit distinct from the anonymous draft.
      for (const [id, payload] of payloads) {
        payload.visit = { version: 1, patientId: id, visitId: crypto.randomUUID(),
          clinicalDateISO: '2026-10-20', createdAtISO: '2026-10-20T00:00:00.000Z',
          origin: 'legacy-inferred', dateSource: 'savedAt' };
      }
      host.__clcrRecordStore = {
        notes: new Map(), tombstones: new Set(), payloads, series: [], windows: new Set(), originalVaults: new Set(), observerErrors: [],
        unlocked: true, userId: 'fictional-klirens-account', sessionGeneration: 0, sequence: 0, saves: [], updates: [], deletes: [], noteReads: [],
        patientReads: [], patientSaves: [], holdPatientReads: false, pendingPatientReads: [], failPatientReads: false,
        failBefore: [], failAfter: [], hold: false, pending: [], rejectUpdate: null, rejectDelete: null,
      };
    }
    const store = host.__clcrRecordStore;
    store.windows.add(window);
    // Keep actual locked vault objects, not WindowProxy lookups that can point
    // at a replacement document after legitimate application navigation.
    store.originalVaults.add(lockedOriginal);
    window.__clcrFacadeNoteListeners = new Set();
    const notify = (patientId, noteId, action) => {
      // Only the writer window gets local vault callbacks. Other documents
      // must refresh through the application's real metadata-only BC/storage
      // invalidation path; directly calling sibling callbacks would hide bugs.
      const callbacks = new Set([...(window.__clcrEarlyNoteListeners || []), ...window.__clcrFacadeNoteListeners]);
      for (const listener of callbacks) {
        try { listener({ patientId, noteId, action }); }
        catch (error) { store.observerErrors.push(String(error)); }
      }
      const ping = { type: 'note-changed', ts: Date.now(), sender: 'fictional-klirens-record-io', action };
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel('vilda-notes'); channel.postMessage(ping); channel.close();
      }
      localStorage.setItem('vilda-note-changed-ping-v1', JSON.stringify(ping));
    };
    const ensureUnlocked = () => { if (!store.unlocked) throw new Error('Fictional vault locked'); };
    const noteValue = (payload, previous) => {
      const now = new Date().toISOString();
      return {
        ...clone(payload), id: payload.id || `fictional-note-${++store.sequence}`,
        title: String(payload.title || ''), body: original.sanitizeNoteText(payload.body),
        labResult: payload.labResult ? original.sanitizeLabResult(payload.labResult) : null,
        rev: (previous?.rev || 0) + 1, createdAtISO: previous?.createdAtISO || now, updatedAtISO: now,
      };
    };
    const rejected = (id, patientId, baseRev, flag) => {
      const current = store.notes.get(id);
      if (flag) return { id, [flag]: false, reason: flag === 'updated' ? store.rejectUpdate : store.rejectDelete };
      if (store.tombstones.has(id)) return { id, reason: 'deleted' };
      if (!current) return { id, reason: 'missing' };
      if (current.patientId !== patientId) return { id, reason: 'patient-mismatch' };
      if (current.rev !== baseRev) return { id, reason: 'conflict', conflict: true, rev: current.rev, current: clone(current) };
      return null;
    };
    const canonical = payload => ({
      patientId: payload.patientId, category: payload.category || 'observation',
      title: original.sanitizeNoteText(payload.title || '').trim(), body: original.sanitizeNoteText(payload.body),
      clinicalDateISO: payload.clinicalDateISO || null,
      labResult: payload.labResult ? original.sanitizeLabResult(payload.labResult) : null,
      linkedAgeMonths: Number.isFinite(payload.linkedAgeMonths) ? payload.linkedAgeMonths : null,
    });
    const persist = async (payload, once) => {
      ensureUnlocked();
      if (once && (!payload.id || !payload.patientId)) throw new Error('Fictional once-write requires allocated IDs');
      const attempt = store.saves.length + 1; store.saves.push(clone(payload));
      if (store.hold) await new Promise(resolve => { store.pending.push(resolve); });
      ensureUnlocked();
      if (store.failBefore.includes(attempt)) throw new Error(`Fictional failure before write ${attempt}`);
      const previous = payload.id ? store.notes.get(payload.id) : null;
      if (once) {
        if (store.tombstones.has(payload.id)) return { id: payload.id, saved: false, reason: 'deleted' };
        if (previous) return JSON.stringify(canonical(previous)) === JSON.stringify(canonical(payload))
          ? { id: payload.id, saved: true, reused: true }
          : { id: payload.id, saved: false, reason: 'conflict', conflict: true };
      }
      const note = noteValue(payload, previous);
      store.notes.set(note.id, note); notify(note.patientId, note.id, previous ? 'update' : 'save');
      if (store.failAfter.includes(attempt)) throw new Error(`Fictional transport failure after write ${attempt}`);
      return { id: note.id, isNew: !previous, updatedAtISO: note.updatedAtISO, ...(once ? { saved: true, reused: false } : {}) };
    };
    // Match the real vault's opaque operation-session capability. The patient
    // picker captures it before showing the native unsaved-data confirmation;
    // an unlocked flag alone must not authorize a delayed load after relogin.
    const operationSessions = new WeakMap();
    const facade = {
      __clcrMemoryLifecycle: true,
      onUnlock: listener => { if (typeof listener === 'function') window.__clcrVaultLifecycleListeners.onUnlock.push(listener); },
      onLock: listener => { if (typeof listener === 'function') window.__clcrVaultLifecycleListeners.onLock.push(listener); },
      isUnlocked: () => store.unlocked,
      getCurrentUser: () => ({ userId: store.userId }),
      captureSyncOperationSession: () => {
        ensureUnlocked();
        const token = Object.freeze({});
        operationSessions.set(token, { vault: window.VildaVault, userId: store.userId, generation: store.sessionGeneration });
        return token;
      },
      assertSyncOperationSession: token => {
        ensureUnlocked();
        const captured = operationSessions.get(token);
        if (!captured || captured.vault !== window.VildaVault || captured.userId !== store.userId || captured.generation !== store.sessionGeneration) {
          throw new Error('Fictional operation session changed');
        }
        return true;
      },
      getPatient: async id => {
        ensureUnlocked(); store.patientReads.push(id);
        // Capture the response before deliberately holding I/O, so the test can
        // prove a late response cannot authorize another patient's current UI.
        const payload = clone(store.payloads.get(id) || null);
        if (store.holdPatientReads) await new Promise(resolve => { store.pendingPatientReads.push(resolve); });
        ensureUnlocked();
        if (store.failPatientReads) throw new Error('Fictional patient read failed');
        if (!payload) return null;
        return { id, patientId: id, snapshotCount: 1, header: { name: payload.name, age: Number(payload.user.age), sex: payload.user.sex },
          snapshots: [{ snapshotId: `fictional-snapshot-${id}`, savedAtISO: '2026-10-20T12:00:00.000Z', payload: clone(payload) }] };
      },
      savePatient: async (payload, options = {}) => {
        ensureUnlocked();
        const id = options.patientId || `fictional-created-patient-${++store.sequence}`;
        const isNew = !store.payloads.has(id);
        store.patientSaves.push({ patientId: id, payload: clone(payload), options: clone(options) });
        store.payloads.set(id, clone(payload));
        return { patientId: id, snapshotId: `fictional-snapshot-${id}`, isNew,
          savedAtISO: new Date().toISOString(), updatedAtISO: new Date().toISOString() };
      },
      listPatients: async () => {
        ensureUnlocked(); return [...store.payloads].map(([id, payload]) => ({ patientId: id,
          header: { name: payload.name, age: Number(payload.user.age), sex: payload.user.sex },
          snapshotCount: 1, updatedAtISO: '2026-10-20T12:00:00.000Z' }));
      },
      listExternalPatients: async () => [], countLegacyExternalNotes: async () => 0,
      getPatientNote: async id => { ensureUnlocked(); store.noteReads.push(id); return clone(store.notes.get(id) || null); },
      listPatientNotesForPatient: async id => { ensureUnlocked(); return clone([...store.notes.values()].filter(note => note.patientId === id)); },
      // Klirens notes intentionally need not exist in the generic laboratory
      // index (e.g. a negative UAG). Their reader must use the full note list.
      listPatientLabSeries: async id => {
        ensureUnlocked(); return clone(store.series.map(series => ({ ...series,
          points: series.points.filter(point => store.notes.get(point.noteId)?.patientId === id),
        })).filter(series => series.points.length));
      },
      listPatientTreatmentPeriods: async () => [], listPatientTimelineEvents: async () => [], listPatientNotesDueByDate: async () => [],
      onPatientNoteChanged: listener => { window.__clcrFacadeNoteListeners.add(listener); return () => window.__clcrFacadeNoteListeners.delete(listener); },
      savePatientNote: payload => persist(payload, false),
      savePatientNoteOnce: payload => persist(payload, true),
      updateExistingPatientNote: async payload => {
        ensureUnlocked(); store.updates.push(clone(payload));
        const error = rejected(payload.id, payload.patientId, payload.baseRev, store.rejectUpdate ? 'updated' : null);
        if (error) return { ...error, isNew: false, updated: false };
        const note = noteValue(payload, store.notes.get(payload.id));
        store.notes.set(note.id, note); notify(note.patientId, note.id, 'update');
        return { id: note.id, isNew: false, updated: true, updatedAtISO: note.updatedAtISO };
      },
      removeExistingPatientNote: async payload => {
        ensureUnlocked(); store.deletes.push(clone(payload));
        const error = rejected(payload.id, payload.patientId, payload.baseRev, store.rejectDelete ? 'removed' : null);
        if (error) return { ...error, removed: false };
        store.notes.delete(payload.id); store.tombstones.add(payload.id); notify(payload.patientId, payload.id, 'delete');
        return { id: payload.id, removed: true };
      },
      normalizePatientName: original.normalizePatientName,
      sanitizeNoteText: original.sanitizeNoteText, sanitizeLabResult: original.sanitizeLabResult,
    };
    if (wTymSamymObiekcie) {
      // Ten sam obiekt dostaje dokładnie powierzchnię fasady: metody zaszyfrowanego
      // sejfu znikają z niego jak przy podmianie, więc nic nie wywoła ich na koncie.
      for (const key of Reflect.ownKeys(original)) {
        if (Object.getOwnPropertyDescriptor(original, key).configurable) delete original[key];
      }
      Object.defineProperties(original, Object.getOwnPropertyDescriptors(facade));
      if (window.VildaVault !== original || !original.isUnlocked()) throw new Error('Facade must occupy the same vault object');
    } else window.VildaVault = facade;
    // The isolated facade represents an already authenticated fictional account.
    // Align its public UI state without invoking a real login/logout transition;
    // the original encrypted vault objects remain locked and are checked below.
    window.VildaGuestMode = false;
    // Frame sync compares these two public authentication predicates on every
    // sibling auth ping. The fictional vault and its session must agree or a
    // delayed guest-mode ping reloads this document and discards the fixture.
    // This facade exposes presence only; no real session key is created.
    window.VildaSession.hasSessionKey = () => store.unlocked;
    // A private UI fixture does not create real audit-log writes.
    window.VildaAuditLog = { log: () => {} };
    // This facade represents an already authenticated restored session. Deliver
    // the same public unlock payload after account/session presence is aligned.
    // No real vault is unlocked and no private UI/status setter is invoked.
    const restored = { userId: store.userId, label: 'Fikcyjne konto Klirensu', trigger: 'restore' };
    const listeners = [...window.__clcrVaultLifecycleListeners.onUnlock];
    for (const listener of listeners) {
      try { listener(restored); }
      catch (error) { store.observerErrors.push('onUnlock: ' + String(error)); }
    }
    window.__clcrRecordFixture = {
      snapshot: () => ({ notes: clone([...store.notes.values()]), saves: clone(store.saves), updates: clone(store.updates),
        deletes: clone(store.deletes), noteReads: [...store.noteReads], patientReads: [...store.patientReads],
        patientSaves: clone(store.patientSaves), pendingPatientReads: store.pendingPatientReads.length, tombstones: [...store.tombstones], pending: store.pending.length,
        unlocked: store.unlocked, observerErrors: [...store.observerErrors], originalsLocked: [...store.originalVaults].every(originalVault => !originalVault.isUnlocked()) }),
      configure: options => {
        if (Object.hasOwn(options, 'unlocked') && options.unlocked !== store.unlocked ||
            Object.hasOwn(options, 'userId') && options.userId !== store.userId) store.sessionGeneration++;
        Object.assign(store, options);
      },
      release: () => { store.hold = false; for (const resolve of store.pending.splice(0)) resolve(); },
      releasePatientReads: () => { store.holdPatientReads = false; for (const resolve of store.pendingPatientReads.splice(0)) resolve(); },
      removePatient: id => { store.payloads.delete(id); },
      seed: notes => { for (const note of notes) store.notes.set(note.id, clone(note)); },
      addSeries: series => store.series.push(clone(series)),
      removeExternally: id => { const note = store.notes.get(id); store.notes.delete(id); store.tombstones.add(id); if (note) notify(note.patientId, id, 'delete'); },
    };
    if (shouldSelect) {
      sessionStorage.setItem('vildaCurrentPatientId', pid);
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: pid, patientName: patient.name } }));
      window.ClcrVisitSave?._setPatientId(pid); window.ClcrVisitSave?._refresh();
    }
}

// Od #1362 dokument wiąże szkic wzrastania z planem i kontem przy pierwszym odczycie.
// Dokument, który odczytał szkic jako gość, blokuje go po zalogowaniu
// (VildaPersistence.isGrowthSessionBlocked()): szkic z innego planu lub konta zostaje
// odizolowany (decyzja właściciela z 22.12.2026, wariant (a)); ten pomocnik tego nie
// sprawdza i omija tę ścieżkę: prawdziwy panel otwarty po zalogowaniu
// startuje od razu z kontem, więc ramka Klirensu dostaje fasadę konta przy
// zakończeniu startu logowania, przed odczytem szkicu Startu.
// Pod obciążeniem dokument zdąży wcześniej odłożyć pierwsze odtworzenie sesji
// i zapamiętać obiekt sejfu; wznowienie przerywa je, gdy window.VildaVault jest
// innym obiektem. Prawdziwy sejf zostaje tym samym obiektem, więc fasada go zajmuje.
const zainstalowanePrzyStarcie = new WeakSet();
async function zainstalujPrzyStarcieKalkulatora(page) {
  if (!zainstalowanePrzyStarcie.has(page)) {
    zainstalowanePrzyStarcie.add(page);
    const hook = (install, args) => {
      if (window === window.top) return;
      // Ramka powłoki zaczyna od about:blank i zachowuje ten sam obiekt window,
      // więc ścieżkę i zgłoszenie sprawdzamy dopiero w chwili zdarzenia.
      const run = () => {
        const request = window.top.__clcrFasadaKalkulatora;
        if (!request || request.used || !location.pathname.endsWith('/kalkulator-klirens.html')) return;
        if (!window.VildaAuthUI?.isBootReady?.() || !window.VildaVault || window.VildaVault.isUnlocked()) return;
        request.used = true;
        try { install(args); request.installed = true; } catch (error) { request.error = String(error); }
      };
      window.addEventListener('vilda:auth-boot-settled', run, true);
    };
    const args = { pid: PATIENT_ID, otherId: OTHER_PATIENT_ID, patient: PATIENT, shouldSelect: false, wTymSamymObiekcie: true };
    await page.addInitScript({ content: `(${hook})(${zainstalujFasade}, ${JSON.stringify(args)});` });
  }
  await page.evaluate(() => { window.__clcrFasadaKalkulatora = { used: false, installed: false, error: null }; });
}

export const memory = scope => scope.evaluate(() => window.__clcrRecordFixture.snapshot());
export const configureMemory = (scope, options) => scope.evaluate(options => window.__clcrRecordFixture.configure(options), options);
export const releaseWrites = scope => scope.evaluate(() => window.__clcrRecordFixture.release());
export const releasePatientReads = scope => scope.evaluate(() => window.__clcrRecordFixture.releasePatientReads());

// P-KLIRENS-WYCZYSC (decyzja właściciela 2026-11-12): „Wyczyść dane Klirensu” przy otwartym
// sejfie i niezapisanym obliczeniu pyta przed jego odrzuceniem. Test, który świadomie
// zaczyna nowy pomiar, potwierdza odrzucenie w tym oknie.
export async function odrzucObliczenieKlirensu(scope) {
  const dialog = scope.getByRole('dialog', { name: 'Odrzucić obliczenie Klirensu?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Odrzuć obliczenie i wyczyść' }).click();
  await expect(dialog).toHaveCount(0);
}

// Przed gotową decyzją stanu zapisu vilda_clear_recovery.js przechwytuje „Wyczyść”
// i otwiera okno ratunkowe „Otworzyć czysty Start?”. Te testy dotyczą obliczeń Klirensu,
// więc klikają dopiero przy gotowej decyzji dokumentu z przyciskiem. Szybkiego „Wyczyść”
// zaraz po wyborze pacjenta (przed gotową decyzją) te testy nie oceniają i tu go
// omijamy. Limit 5 s: zmierzone okno niegotowości po wyborze pacjenta jest krótkie
// (ułamek sekundy), więc długie czekanie ma być czerwone, a nie zakryte.
export async function wyczyscIOdrzucObliczenieKlirensu(scope) {
  const button = scope.locator('#clearBtn');
  await ustawNaMiejscu(button);
  await scope.waitForFunction(() => window.VildaSaveStatusIndicator?.getCurrentDecision?.().ready === true,
    null, { timeout: 5_000 });
  await button.click();
  await odrzucObliczenieKlirensu(scope);
}

export async function selectPatient(scope, patientId = PATIENT_ID) {
  await scope.evaluate(pid => {
    if (pid) sessionStorage.setItem('vildaCurrentPatientId', pid);
    else sessionStorage.removeItem('vildaCurrentPatientId');
    const name = pid ? window.top.__clcrRecordStore.payloads.get(pid)?.name || '' : '';
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: pid, patientName: name } }));
    window.ClcrVisitSave?._setPatientId(pid); window.ClcrVisitSave?._refresh();
  }, patientId);
}

export async function openCalculator(page, { width = 1440, select = true } = {}) {
  await prepareBrowser(page); await page.setViewportSize({ width, height: 1000 });
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'domcontentloaded' });
  await enterGuest(page, { calculator: true });
  await installMemoryVault(page, { select });
  return page;
}

export async function applyAcr(scope, albumin = '45', { age = '10', creatinine = '100' } = {}) {
  expect(await scope.evaluate(({ albuminValue, creatinineValue, ageYears }) => window.applyClcrSessionSnapshot({
    version: 2, currentVersion: 'spot', selectedFormula: 'ACR', inputs: {
      currentVersion: 'spot', formulaPicker: 'ACR', fullName: 'Fikcyjna Pacjentka Nerkowa', age: ageYears, ageMonths: '', ageDays: '', sex: 'F',
      U_Alb: albuminValue, U_Alb_unit: 'mg/L', Ucr_spot: creatinineValue, Ucr_spot_unit: 'mg/dl',
      ACR_entry_mode: 'concentration', ACR_reported: '', ACR_reported_unit: 'mg/g', ACR_same_specimen: '', spotSampleKind: '',
      spotMenstruation: false, spotHematuria: false, spotInfection: false, spotExercise: false, spotAcuteIllness: false,
    },
  }, { source: 'e2e-fictional-patient-record', update: true, dispatchEvents: false, preserveAcrossVersions: true }),
  { albuminValue: albumin, creatinineValue: creatinine, ageYears: age })).toBe(true);
  await expect(scope.locator('#clcrResultReport .clcr-result-card[data-clcr-series="ACR"]')).toBeVisible();
}

export async function applyU25(scope, creatinine = '0.600') {
  await scope.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
  await scope.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'ckid_u25' && window.clcrIsResetting !== true);
  await scope.evaluate(scr => {
    const fields = { age: '10', ageMonths: '', ageDays: '', sex: 'F', height: '140', Scr: scr, ScrUnit: 'mg/dl', ScrAssay: 'enzymatic_idms', creatinineState: 'stable' };
    for (const [id, value] of Object.entries(fields)) {
      const element = document.getElementById(id); if (!element) throw new Error(`Missing fixture input ${id}`);
      element.value = value; element.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.clcrUpdate();
  }, creatinine);
  await expect(scope.locator('#clcrResultReport .clcr-result-card[data-clcr-series="ckid_u25"]')).toBeVisible();
}

export async function saveVisible(scope, clinicalDateISO = '2026-10-25') {
  await scope.locator('#clcrVisitDate').fill(clinicalDateISO);
  const before = await memory(scope);
  await expect(scope.locator('#clcrVisitSaveBtn')).toBeEnabled();
  await scope.locator('#clcrVisitSaveBtn').click();
  await expect(scope.locator('#clcrVisitStatus')).toContainText('Zapisano');
  const after = await memory(scope);
  expect(after.originalsLocked).toBe(true);
  return after.notes.filter(note => !before.notes.some(old => old.id === note.id));
}

export async function shellFrame(page, title) {
  const iframe = page.locator(`iframe.app-pane[title="${title}"]`);
  await expect(iframe).toBeVisible();
  // The shell shows an iframe before its document has loaded. Its own loading
  // overlay is cleared by the active pane's production load handler.
  await page.waitForFunction(() => document.getElementById('appShellSkeleton')?.hidden === true);
  const frame = await (await iframe.elementHandle()).contentFrame();
  if (!frame) throw new Error(`Missing actual app frame: ${title}`);
  return frame;
}

export async function openShellCalculator(page, { width = 1440, select = true } = {}) {
  await prepareBrowser(page); await page.setViewportSize({ width, height: 1000 });
  await page.goto('/app.html#/start', { waitUntil: 'domcontentloaded' });
  await enterGuest(page);
  const start = await shellFrame(page, 'Start');
  await enterGuest(start);
  // Align the account in the shell and Start before the real patient picker runs.
  for (const scope of [page, start]) await installMemoryVault(scope, { select: false });
  let visit;
  if (select) {
    await start.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    await start.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready);
    await start.evaluate(id => window.VildaAuthUI.showPatientCard(id, record => {
      if (record) window.applyLoadedData(record);
    }, null), PATIENT_ID);
    await start.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
    await start.locator('#vildaLcmRestore').click();
    await start.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id &&
      !window.VildaDobAge.restorePending() && !window.__vildaPersistRestoring &&
      !window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(), PATIENT_ID);
    visit = await start.evaluate(() => window.VildaPersistence.readMainSession()?.visit);
    expect(visit).toMatchObject({ patientId: PATIENT_ID, visitId: expect.any(String) });
  }
  // Także bez wyboru pacjenta: ramka startująca jako gość zapisałaby szkic
  // z kontem null i po późnej fasadzie byłaby zablokowana, a powłoka
  // przeładowałaby ją po wczytaniu pacjenta w Starcie.
  await zainstalujPrzyStarcieKalkulatora(page);
  await page.evaluate(() => { window.location.hash = '#/klirens'; });
  const calculator = await shellFrame(page, 'Kalkulator klirensu');
  await enterGuest(calculator, { calculator: true });
  expect(await page.evaluate(() => window.__clcrFasadaKalkulatora), 'fasada konta przed odczytem szkicu')
    .toEqual({ used: true, installed: true, error: null });
  if (select) {
    // The calculator booted with the fictional account. Replay Start's draft
    // just like a reactivated shell pane, before entering data.
    // The patient ID alone cannot authorize a write to this specific visit.
    await calculator.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    expect(await calculator.evaluate(() => window.vildaSession.restore())).toBe(true);
    await calculator.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending() &&
      !window.__vildaPersistRestoring && !window.VildaDobAge.restorePending() && window.clcrIsResetting !== true);
    expect(await calculator.evaluate(() => ({
      active: window.VildaDataImportExport.captureCurrentUserDataReadOnly()?.visit,
      saved: window.VildaPersistence.readMainSession()?.visit,
      unconfirmed: window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(),
    }))).toEqual({ active: visit, saved: visit, unconfirmed: false });
    await expect.poll(() => calculator.evaluate(() => window.ClcrVisitSave.resolveCurrentPatientId())).toBe(PATIENT_ID);
  }
  return { calculator, start };
}

export async function applyProtein(scope) {
  await scope.evaluate(() => window.ClcrUiWorkflow.selectFormula('Prot_mgkg'));
  await scope.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'Prot_mgkg' && window.clcrIsResetting !== true);
  await scope.evaluate(() => {
    const values = { age: '10', ageMonths: '', ageDays: '', sex: 'F', weight: '30', height: '140', U_Prot: '',
      Prot_inputMode: 'concentration', Prot_concentration: '1000', Prot_concentrationUnit: 'mg/L',
      Prot_volume: '1500', Prot_volumeUnit: 'mL', Prot_collectionHours: '24', Prot_collectionSource: 'hours',
      Prot_reportedValue: '', Prot_reportedUnit: 'mg/24h', Prot_outputUnit: 'mg/24h',
      collectionStartAt: '', collectionEndAt: '' };
    for (const [id, value] of Object.entries(values)) {
      const element = document.getElementById(id); if (!element) throw new Error(`Missing protein fixture field ${id}`);
      element.value = value; element.dispatchEvent(new Event('change', { bubbles: true }));
    }
    for (const id of ['collectionStartVoidDiscarded', 'collectionFinalVoidIncluded', 'collectionNoMissedVoids',
      'collectionNoSpillage', 'collectionNoExtraVoids', 'collectionStorageFollowed']) {
      const element = document.getElementById(id); element.checked = true; element.dispatchEvent(new Event('change', { bubbles: true }));
      const answer = document.getElementById(`ui_${id}_answer`);
      if (answer) { answer.value = 'yes'; answer.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    window.clcrUpdate();
  });
  await expect.poll(() => scope.evaluate(() => window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'Prot_mgkg' }).length)).toBe(1);
}
