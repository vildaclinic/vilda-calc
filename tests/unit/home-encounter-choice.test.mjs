import { afterEach, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const patientId = 'fikcyjny-pacjent';

function nativeChoice() {
  vi.useFakeTimers();
  const document = new EventTarget();
  vi.stubGlobal('document', document);
  const storage = new Map([['vildaCurrentPatientId', patientId]]);
  const vault = { isUnlocked: () => true, getCurrentUser: () => ({userId: 'fikcyjne-konto'}),
    captureSyncOperationSession: () => 'sesja', assertSyncOperationSession: () => {} };
  const win = { __VILDA_HOME_GABINET_PREVIEW__: true, document, addEventListener: () => {},
    sessionStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
    CustomEvent, VildaVault: vault, VildaDobAge: {restorePending: () => false}, setTimeout };
  loadBrowserScript('vilda_home_encounter.js', win);
  const restore = vi.fn(() => true), abandon = vi.fn(), isCurrent = vi.fn(() => true);
  expect(win.VildaHomeEncounter.consumeChoice({source: 'pick', patientId}, () => false, restore, isCurrent, abandon)).toBe(true);
  return {win, restore, abandon, isCurrent};
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('honors a current native selection when a slow synchronous load delayed the first runnable task', () => {
  const {restore, abandon} = nativeChoice();
  vi.setSystemTime(Date.now() + 18_000);
  vi.runOnlyPendingTimers();
  expect(restore).toHaveBeenCalledTimes(1);
  expect(abandon).not.toHaveBeenCalled();
});

it('abandons a stale presentation without restoring, even when the main thread eventually becomes available', () => {
  const {restore, abandon, isCurrent} = nativeChoice();
  isCurrent.mockReturnValue(false);
  vi.setSystemTime(Date.now() + 18_000);
  vi.runOnlyPendingTimers();
  expect(restore).not.toHaveBeenCalled();
  expect(abandon).toHaveBeenCalledTimes(1);
});

it('bounds the wait for an unfinished native restore and never applies its clinical data', () => {
  const {win, restore, abandon} = nativeChoice();
  win.VildaDobAge.restorePending = () => true;
  vi.advanceTimersByTime(12_100);
  expect(restore).not.toHaveBeenCalled();
  expect(abandon).toHaveBeenCalledTimes(1);
});
