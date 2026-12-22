// P-PRO-HISTORY: pomiary z dzieciństwa zachowane w wizycie osoby dorosłej nie są „Niezapisaną zmianą”.
// Prawdziwy moduł stanu zapisu. Dane wyłącznie fikcyjne.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v)), PID = 'fikcyjny-dorosly';
const ROWS = [{ uid: 'm-1', ageMonths: 84, ageYears: 7, height: 123.6, weight: 23.9 }, { uid: 'm-2', ageMonths: 120, ageYears: 10, height: 141, weight: 33, boneAgeYears: 9.5 }];
const visit = { version: 1, visitId: '4f0c1f7e-1111-4222-8333-444455556666', patientId: PID, clinicalDateISO: '2026-12-22', origin: 'explicit', createdAtISO: '2026-12-22T10:00:00.000Z' };
const payload = (user, data = { measurements: clone(ROWS), growthVelocity: 4.2, calculationFingerprint: 'dawny' }) => ({ version: 1, name: 'Joanna Fikcyjny', visit, user: { sex: 'F', height: 165, weight: 58, ...user }, advanced: { name: '', data }, intake: { history: null } });
function karta(record, form, mode = 'pro', { storage = new Map([['vildaCurrentPatientId', PID]]), odczyt = false } = {}) {
  const listeners = {};
  let session = clone(form);
  const win = { setTimeout, clearTimeout, setInterval, clearInterval, console: { debug() {} }, addEventListener() {},
    document: { readyState: 'complete', getElementById: () => null, addEventListener(t, c) { (listeners[t] ||= []).push(c); } },
    sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    VildaVault: { isUnlocked: () => true, onPatientSaved() {}, getPatient: async () => null }, VildaGrowthMode: { pro: () => mode === 'pro', free: () => mode === 'free', pending: () => mode === 'pending' },
    VildaDataImportExport: { getApplyLoadedDataSequence: () => 1 }, VildaPersistence: { readMainSession: () => clone(session) },
    collectUserData: () => clone(form), hasMeaningfulMainSessionData: v => Boolean(v?.name), saveMainSessionNow: vi.fn(), lastLoadedData: clone(record) };
  // Porównanie zachowanych wierszy z prawdziwego modułu formularza; reszta modułu jest atrapą.
  const dix = { VildaGrowthMode: win.VildaGrowthMode, addEventListener() {}, document: { readyState: 'loading', getElementById: () => null, querySelectorAll: () => [], addEventListener() {} }, get lastLoadedData() { return win.lastLoadedData; } };
  loadBrowserScript('vilda_data_import_export.js', dix);
  const { keptGrowthKey, keptGrowthChanged } = dix.VildaDataImportExport;
  Object.assign(win.VildaDataImportExport, { keptGrowthKey, keptGrowthChanged }, odczyt && { captureCurrentUserDataReadOnly: () => clone(form) });
  loadBrowserScript('vilda_save_status_indicator.js', win);
  const api = win.VildaSaveStatusIndicator, emit = (t, d) => { for (const c of listeners[t] || []) c({ type: t, detail: d }); };
  return { api, win, storage, zapis(stored) {
    win.VildaDataImportExport.getCommittedSaveWitness = () => ({ patientId: PID, sourcePatientId: PID, snapshotId: 's-2', applySequence: 1, payload: clone(stored) });
    emit('vilda:patient-loaded', { source: 'save', patientId: PID, snapshotId: 's-2', applySequence: 1, name: record.name, savedAtISO: '2026-12-22T11:00:00.000Z', snapshotCount: 1 }); vi.advanceTimersByTime(400); return api.getState(); }, f5() { emit('vilda:main-session-restored'); vi.advanceTimersByTime(400); return api.getState(); }, loaded() { emit('vilda:patient-loaded', { patientId: PID, applySequence: 1, name: record.name, savedAtISO: '2026-12-22T10:00:00.000Z', snapshotCount: 1 }); vi.advanceTimersByTime(200); return api.getState(); },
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
  // Wiersz „Spożycia” bez identyfikatora może mieć te same liczby co pomiar we „Wzrastaniu” (zapisy sprzed 16.12.2026).
  it('usunięty i poprawiony wiersz „Spożycia” bez identyfikatora jest zmianą, także gdy ten sam pomiar jest we „Wzrastaniu”', () => {
    const own = ROWS.map(({ boneAgeYears, uid, ...r }) => r), stan = list => ({ ...payload(A18, rows), intake: { history: clone(list) } });
    for (const record of [{ ...payload(A18), intake: { history: own } }, { ...payload(A18, null), intake: { history: own } }]) {
      const k = karta(record, stan(own)); expect(k.loaded()).toBe('saved');
      for (const list of [[own[1]], [], [own[0], { ...own[1], weight: 34 }]]) { expect(k.set(stan(list))).toBe('dirty'); expect(k.set(stan(own))).toBe('saved'); }
      expect(k.set(stan([own[1]]))).toBe('dirty');
      const n = karta(record, stan([own[1]]), 'pro', { storage: k.storage }); expect(n.f5()).toBe('dirty');
    }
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
it('zapis tej wizyty w innym panelu ustala nowy punkt odniesienia także dla zachowanych wierszy', () => {
  const stan = list => payload(A18, { measurements: clone(list) }), k = karta(stan(ROWS), stan(ROWS), 'pro', { odczyt: true }); expect(k.loaded()).toBe('saved');
  expect(k.set(stan([ROWS[1]]))).toBe('dirty'); expect(k.zapis(stan([ROWS[1]]))).toBe('saved'); expect(k.set(stan([]))).toBe('dirty');
});
// Historia „Spożycia” pomija wiersz z pustym polem. Zmianę w nim widać tylko w zachowanych wierszach wizyty.
describe('zmiana w wierszu bez masy', () => {
  const BEZ = [{ ...ROWS[0], weight: null }, ROWS[1]], stan = list => payload(A18, { measurements: clone(list) });
  for (const [nazwa, odczyt] of [['z zapisanej sesji', false], ['z żywego formularza', true]]) describe('odczyt ' + nazwa, () => {
    it('usunięcie i poprawka są niezapisaną zmianą, cofnięcie ją zdejmuje; po F5 zmiana nadal jest niezapisana', () => {
      const k = karta(stan(BEZ), stan(BEZ), 'pro', { odczyt }); expect(k.loaded()).toBe('saved');
      for (const list of [[ROWS[1]], [], [{ ...BEZ[0], height: 124 }, ROWS[1]], [{ ...BEZ[0], ageMonths: 86 }, ROWS[1]]]) {
        expect(k.set(stan(list))).toBe('dirty'); expect(k.set(stan(BEZ))).toBe('saved');
      }
      expect(k.set(stan([ROWS[1]]))).toBe('dirty');
      const n = karta(stan(BEZ), stan([ROWS[1]]), 'pro', { odczyt, storage: k.storage }); expect(n.f5()).toBe('dirty'); expect(n.set(stan(BEZ))).toBe('saved');
    });
    it('korekta w Karcie zmienia wizytę i formularz razem; punkt odniesienia ze starszej wersji nie zna wierszy', () => {
      const k = karta(stan(BEZ), stan(BEZ), 'pro', { odczyt }); expect(k.loaded()).toBe('saved');
      const po = stan([{ ...BEZ[0], height: 125 }, ROWS[1]]); k.win.lastLoadedData = clone(po); expect(k.set(po)).toBe('saved'); expect(k.set(stan([ROWS[1]]))).toBe('dirty');
      const { growth, ...stary } = JSON.parse(k.storage.get('vilda-save-ref-v1')); expect(growth).toContain('m-2'); k.storage.set('vilda-save-ref-v1', JSON.stringify(stary));
      const n = karta(stan(BEZ), stan([ROWS[1]]), 'pro', { odczyt, storage: k.storage }); expect(n.f5()).toBe('saved');
    });
  });
});
