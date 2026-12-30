import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OKNA-ZNACZNIK: prawdziwy wskaźnik zapisu i fikcyjne dane. Okna Startu wysyłają
// zdarzenia programowe; formularz odczytujemy ponownie po kliknięciu „Zastosuj”.
function environment({ free = false } = {}) {
  const listeners = {};
  const storage = new Map([['vildaCurrentPatientId', 'fictional-first']]);
  let payload = { name: 'Fikcyjna Pierwsza', user: { sex: 'M', age: 12, height: 150, weight: 40 } };
  const emit = (type, event = {}) => { for (const listener of listeners[type] || []) listener({ type, ...event }); };
  const win = {
    setTimeout, clearTimeout, setInterval, clearInterval, console: { debug() {} },
    addEventListener() {}, removeEventListener() {},
    document: {
      readyState: 'complete', hidden: false, removeEventListener() {},
      addEventListener(type, listener) { (listeners[type] ||= []).push(listener); },
      dispatchEvent: () => true, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { pathname: '/index.html' },
    VildaVault: { isUnlocked: () => true, onPatientSaved() {} },
    VildaGrowthMode: { free: () => free, pending: () => false },
    VildaPersistence: { readMainSession: () => payload, isClearInProgress: () => false },
    VildaDataImportExport: {
      captureCurrentUserDataReadOnly: () => structuredClone(payload),
      getApplyLoadedDataSequence: () => 1,
    },
    collectUserData: () => payload,
    hasMeaningfulMainSessionData: value => Boolean(value?.name),
  };
  loadBrowserScript('vilda_save_status_indicator.js', win);
  win.VildaSaveStatusIndicator._onUnlock();
  emit('vilda:patient-loaded', { detail: { patientId: 'fictional-first', name: payload.name, applySequence: 1 } });
  vi.advanceTimersByTime(1000);

  const dialog = {};
  const button = { closest: selector => selector === 'dialog' ? dialog : selector === '.vhome-detail-dialog .vhome-dialog-apply' ? button : null };
  return {
    state: () => win.VildaSaveStatusIndicator.getState(),
    write(rate) {
      payload = { ...payload, respiratory: rate ? { rate } : undefined };
      emit('input', { isTrusted: false });
    },
    apply: (isTrusted = true) => emit('click', { isTrusted, target: button }),
    clickElsewhere: () => emit('click', { isTrusted: true, target: { closest: () => null } }),
    restoring(value) { win.__vildaPersistRestoring = value; },
    close: (target = dialog) => emit('close', { target }),
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-29T12:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('znacznik zapisu po „Zastosuj” w oknie Startu', () => {
  it('pokazuje niezapisane zmiany, a po powrocie do zapisanej wartości stan zapisany', () => {
    const env = environment();
    expect(env.state()).toBe('saved');
    env.apply(); env.write('18');
    vi.advanceTimersByTime(500);
    expect(env.state()).toBe('dirty');
    env.apply(); env.write('');
    vi.advanceTimersByTime(500);
    expect(env.state()).toBe('saved');
  });

  it('odczytuje dane zastosowane asynchronicznie dopiero przed zamknięciem okna', () => {
    const env = environment();
    env.apply();
    vi.advanceTimersByTime(1000);
    env.write('18');
    env.close({});
    vi.advanceTimersByTime(500);
    expect(env.state()).toBe('saved');
    env.close();
    vi.advanceTimersByTime(500);
    expect(env.state()).toBe('dirty');
  });

  it('ponawia odczyt, gdy formularz nie był jeszcze gotowy, i kończy po limicie', () => {
    const env = environment();
    env.restoring(true); env.apply(); env.write('18'); env.close();
    vi.advanceTimersByTime(3000);
    expect(env.state()).toBe('saved');
    env.restoring(false);
    vi.advanceTimersByTime(300);
    expect(env.state()).toBe('dirty');

    const late = environment();
    late.restoring(true); late.apply(); late.write('18'); late.close();
    vi.advanceTimersByTime(9000);
    late.restoring(false);
    vi.advanceTimersByTime(1000);
    expect(late.state()).toBe('saved');
  });

  it('nie zmienia stanu bez zmiany wartości', () => {
    const env = environment();
    env.apply(); env.close();
    vi.advanceTimersByTime(500);
    expect(env.state()).toBe('saved');
  });

  it('nadal pomija same zdarzenia programowe, obce kliknięcia i zamknięcie bez „Zastosuj”', () => {
    const env = environment();
    env.write('18'); env.apply(false); env.clickElsewhere(); env.close();
    vi.advanceTimersByTime(1000);
    expect(env.state()).toBe('saved');
  });

  it('w planie Free zostawia dotychczasowe zachowanie', () => {
    const env = environment({ free: true });
    env.apply(); env.write('18'); env.close();
    vi.advanceTimersByTime(1000);
    expect(env.state()).toBe('saved');
  });
});
