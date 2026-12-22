// P-PRO-HISTORY: pomiary z dzieciństwa zachowane w wizycie osoby dorosłej nie są „Niezapisaną zmianą”.
// Prawdziwy moduł stanu zapisu. Dane wyłącznie fikcyjne.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v)), PID = 'fikcyjny-dorosly';
const ROWS = [{ uid: 'm-1', ageMonths: 84, ageYears: 7, height: 123.6, weight: 23.9 }, { uid: 'm-2', ageMonths: 120, ageYears: 10, height: 141, weight: 33, boneAgeYears: 9.5 }];
const visit = { version: 1, visitId: '4f0c1f7e-1111-4222-8333-444455556666', patientId: PID, clinicalDateISO: '2026-12-22', origin: 'explicit', createdAtISO: '2026-12-22T10:00:00.000Z' };
const payload = (user, data = { measurements: clone(ROWS), growthVelocity: 4.2, calculationFingerprint: 'dawny' }) => ({ version: 1, name: 'Joanna Fikcyjny', visit, user: { sex: 'F', height: 165, weight: 58, ...user }, advanced: { name: '', data }, intake: { history: null } });
function karta(record, form, mode = 'pro') {
  const storage = new Map([['vildaCurrentPatientId', PID]]), listeners = {};
  let session = clone(form);
  const win = { setTimeout, clearTimeout, setInterval, clearInterval, console: { debug() {} }, addEventListener() {},
    document: { readyState: 'complete', getElementById: () => null, addEventListener(t, c) { (listeners[t] ||= []).push(c); } },
    sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    VildaVault: { isUnlocked: () => true, onPatientSaved() {}, getPatient: async () => null }, VildaGrowthMode: { pro: () => mode === 'pro', free: () => mode === 'free', pending: () => mode === 'pending' },
    VildaDataImportExport: { getApplyLoadedDataSequence: () => 1 }, VildaPersistence: { readMainSession: () => clone(session) },
    collectUserData: () => clone(form), hasMeaningfulMainSessionData: v => Boolean(v?.name), saveMainSessionNow: vi.fn(), lastLoadedData: clone(record) };
  loadBrowserScript('vilda_save_status_indicator.js', win);
  const api = win.VildaSaveStatusIndicator, emit = (t, d) => { for (const c of listeners[t] || []) c({ type: t, detail: d }); };
  return { api, win, storage, loaded() { emit('vilda:patient-loaded', { patientId: PID, applySequence: 1, name: record.name, savedAtISO: '2026-12-22T10:00:00.000Z', snapshotCount: 1 }); vi.advanceTimersByTime(200); return api.getState(); },
    set(next) { form = clone(next); session = clone(next); api.notifyExternalChange(); vi.advanceTimersByTime(400); return api.getState(); } };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-22T12:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
const A18 = { age: 18, ageMonths: 6 }, rows = { measurements: clone(ROWS) };
describe('znacznik u dorosłego', () => {
  it('formularz z przeniesionymi wierszami: zapisano; zmiana masy i cofnięcie', () => {
    const rec = payload(A18), k = karta(rec, payload(A18, rows)); expect(k.loaded()).toBe('saved');
    expect(k.set(payload({ ...A18, weight: 61 }, rows))).toBe('dirty'); expect(k.set(payload(A18, rows))).toBe('saved');
  });
  it('po zapisie sejf dopisał wiersze, a formularz odczytano przed ich przyjęciem: bez zmiany', () => {
    const rec = payload(A18), k = karta(rec, payload(A18, null)); expect(k.loaded()).toBe('saved'); expect(k.set(payload(A18, rows))).toBe('saved'); expect(k.set(payload(A18, null))).toBe('saved');
  });
  it('usunięta kopia w „Spożyciu” jest zmianą', () => {
    const own = ROWS.map(({ boneAgeYears, ...r }) => r), base = { ...payload(A18), intake: { history: own } }, k = karta(base, { ...payload(A18, rows), intake: { history: own } });
    expect(k.loaded()).toBe('saved'); expect(k.set({ ...payload(A18, { measurements: [ROWS[1]] }), intake: { history: [own[1]] } })).toBe('dirty');
  });
  it('przejście przez 18 lat jest zmianą w obie strony', () => {
    const k = karta(payload(A18), payload(A18, rows)); expect(k.loaded()).toBe('saved'); expect(k.set(payload({ age: 17, ageMonths: 11 }, rows))).toBe('dirty');
    const c = karta(payload({ age: 17, ageMonths: 11 }), payload({ age: 17, ageMonths: 11 })); expect(c.loaded()).toBe('saved'); expect(c.set(payload({ age: 18, ageMonths: 0 }, rows))).toBe('dirty');
  });
  it('dziecko: zmiana wiersza w tabeli nadal jest zmianą', () => {
    const u = { age: 12, ageMonths: 6, height: 155, weight: 42 }, c = karta(payload(u), payload(u)); expect(c.loaded()).toBe('saved');
    expect(c.set(payload(u, { measurements: [ROWS[0], { ...ROWS[1], height: 142 }] }))).toBe('dirty');
  });
  it('zapis bez wieku, z samą datą urodzenia: po wczytaniu „zapisane”', () => {
    const rec = payload({ dobISO: '2008-06-17' }), k = karta(rec, payload({ dobISO: '2008-06-17', ...A18 }, rows)); expect(k.loaded()).toBe('saved');
    const e = karta(rec, payload({ dobISO: '2008-06-17', ...A18 }, null)); expect(e.loaded()).toBe('saved');
  });
  it('plan nieustalony i Free: po wczytaniu „zapisane”', () => {
    const p = karta(payload(A18), payload(A18, rows), 'pending'); expect(p.loaded()).toBe('saved');
    const f = karta(payload(A18), payload(A18, null), 'free'); expect(f.loaded()).toBe('saved');
  });
});
