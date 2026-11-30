import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Szybka ścieżka zapisuje wizytę bez wybierania pacjenta w formularzu. Prawdziwy
// wskaźnik, fikcyjne dane: „Zapisano” tylko dla formularza odczytanego przed zapisem,
// tylko dopóki Gabinet pokazuje to samo pokwitowanie.
const clone = value => JSON.parse(JSON.stringify(value));

function environment() {
  const storage = new Map();
  const listeners = {}, windowListeners = {};
  let payload = {
    name: 'Fikcyjna Szybka', visit: { version: 1, visitId: '6f0c6c0e-1e0b-4c7a-9d5e-0f2f3c4a5b6d', patientId: null,
      clinicalDateISO: '2026-11-30', createdAtISO: '2026-11-30T09:00:00.000Z', origin: 'explicit' },
    user: { firstName: 'Szybka', lastName: 'Fikcyjna', sex: 'F', age: 10, ageMonths: 8, dobISO: '2016-03-15', height: 141, weight: 34 },
  };
  const win = {
    setTimeout, clearTimeout, setInterval, clearInterval, console: { debug() {} },
    addEventListener(type, callback) { (windowListeners[type] ||= []).push(callback); },
    document: { readyState: 'complete', getElementById: () => null,
      addEventListener(type, callback) { (listeners[type] ||= []).push(callback); } },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key) },
    VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fictional-account' }), onPatientSaved() {} },
    VildaDataImportExport: { getApplyLoadedDataSequence: () => 1, captureCurrentUserDataReadOnly: () => clone(payload),
      isSaveUserDataPending: () => false, isMainSessionRestorePending: () => false },
    VildaPersistence: { readMainSession: () => clone(payload) },
    collectUserData: () => clone(payload),
    hasMeaningfulMainSessionData: value => Boolean(value?.name),
    saveMainSessionNow: vi.fn(() => true),
  };
  loadBrowserScript('vilda_save_status_indicator.js', win);
  const indicator = win.VildaSaveStatusIndicator;
  indicator._onUnlock();
  return {
    indicator, storage,
    get payload() { return payload; },
    replace(value) { payload = clone(value); },
    compare() { indicator.notifyExternalChange(); vi.advanceTimersByTime(400); },
    emitWindow(type, detail) { for (const callback of windowListeners[type] || []) callback({ type, detail }); },
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-30T12:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('Szybka ścieżka — status zapisu po „Zapisz pacjenta”', () => {
  it('shows Saved for the unchanged submitted form only while its receipt is current', () => {
    const env = environment();
    const submitted = env.indicator.getCurrentDecision();
    expect(submitted).toMatchObject({ ready: true, state: 'new_patient' });
    let current = true;
    expect(env.indicator.notifyRapidVisitSaved({ scope: submitted.scope, patientId: 'fictional-rapid',
      name: 'Fikcyjna Szybka', isCurrent: () => current })).toBe(true);
    expect(env.indicator.getState()).toBe('saved');
    expect(env.indicator.getSavedVisitPresentation()).toMatchObject({ draft: false, hasRecord: true });
    expect(env.indicator.getCurrentDecision().state).toBe('saved');

    env.compare();
    expect(env.indicator.getState()).toBe('saved');

    // A changed form is not the saved copy, and is not reported as an edit of a chart either.
    const saved = clone(env.payload);
    env.payload.user.weight = 35;
    env.compare();
    expect(env.indicator.getState()).toBe('new_patient');
    env.replace(saved);
    env.compare();
    expect(env.indicator.getState()).toBe('saved');

    // „Następny pacjent” and leaving the rapid form retire the receipt.
    current = false;
    env.compare();
    expect(env.indicator.getState()).toBe('new_patient');
    expect(env.indicator.getSavedVisitPresentation().hasRecord).toBe(false);
  });

  it('refuses a stale, foreign or empty decision and forgets the receipt after a clear', () => {
    const env = environment();
    const submitted = env.indicator.getCurrentDecision();
    expect(env.indicator.notifyRapidVisitSaved({ scope: submitted.scope, patientId: 'fictional-rapid' })).toBe(false);
    expect(env.indicator.notifyRapidVisitSaved({ scope: {}, patientId: 'fictional-rapid', isCurrent: () => true })).toBe(false);
    expect(env.indicator.notifyRapidVisitSaved({ scope: submitted.scope, patientId: '', isCurrent: () => true })).toBe(false);
    expect(env.indicator.getState()).not.toBe('saved');

    // A decision for a selected chart belongs to the native save, not to the rapid receipt.
    env.storage.set('vildaCurrentPatientId', 'fictional-chart');
    const chart = env.indicator.getCurrentDecision();
    env.storage.delete('vildaCurrentPatientId');
    expect(env.indicator.notifyRapidVisitSaved({ scope: chart.scope, patientId: 'fictional-chart', isCurrent: () => true })).toBe(false);

    const fresh = env.indicator.getCurrentDecision();
    expect(env.indicator.notifyRapidVisitSaved({ scope: fresh.scope, patientId: 'fictional-rapid', isCurrent: () => true })).toBe(true);
    expect(env.indicator.getState()).toBe('saved');
    env.emitWindow('vilda:user-state-cleared');
    expect(env.indicator.getState()).toBe('hidden');
    vi.advanceTimersByTime(5000);
    env.compare();
    expect(env.indicator.getState()).toBe('new_patient');
  });
});
