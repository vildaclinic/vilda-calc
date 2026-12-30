import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WPIS-PRZED-BAZA: po wczytaniu karty wskaźnik ustala bazę porównania dopiero po chwili.
// Wartość wpisana wcześniej nie może stać się „zapisana”. Prawdziwy wskaźnik, fikcyjne dane.
const clone = value => JSON.parse(JSON.stringify(value));
const PATIENT = 'fikcyjna-karta-wpisu';
const payloadOf = () => ({
  name: 'Testowa Wpis',
  user: { sex: 'F', age: 11, ageMonths: 0, height: 138, weight: 29.5 },
  advanced: { data: { measurements: [{ ageMonths: 120, height: 134, weight: 27.5 }] } },
});

function environment() {
  const storage = new Map([['vildaCurrentPatientId', PATIENT]]), listeners = {};
  let form = payloadOf(), session = null, sequence = 1, dobPending = false;
  const win = {
    VildaGrowthMode: { free: () => false },
    setTimeout, clearTimeout, setInterval, clearInterval,
    console: { debug() {} }, addEventListener() {},
    document: {
      readyState: 'complete', getElementById: () => null,
      addEventListener(type, callback) { (listeners[type] ||= []).push(callback); },
    },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    VildaVault: { isUnlocked: () => true, onPatientSaved() {} },
    VildaDobAge: { restorePending: () => dobPending },
    VildaDataImportExport: {
      getApplyLoadedDataSequence: () => sequence,
      captureCurrentUserDataReadOnly: () => clone(form),
    },
    VildaPersistence: { readMainSession: () => session && clone(session) },
    collectUserData: () => clone(form),
    hasMeaningfulMainSessionData: value => Boolean(value?.name),
    saveMainSessionNow: vi.fn(() => { session = clone(form); return true; }),
  };
  loadBrowserScript('vilda_save_status_indicator.js', win);
  const indicator = win.VildaSaveStatusIndicator;
  const emit = (type, event = {}) => { for (const callback of listeners[type] || []) callback({ type, ...event }); };
  const trusted = (type, target) => emit(type, { isTrusted: true, target });
  const state = () => ({ label: indicator.getState(), decision: indicator.getCurrentDecision().state });
  return {
    win, indicator, emit, trusted, state,
    load: () => emit('vilda:patient-loaded', { detail: { patientId: PATIENT, applySequence: sequence, name: form.name } }),
    restore: () => emit('vilda:state-restored', { detail: { source: 'restoreLoadedState' } }),
    // Kolejność zdarzeń przeglądarki: zapowiedź zmiany, nowa wartość, zdarzenie input.
    type(weight, before = 'keydown') { if (before) trusted(before); form.user.weight = weight; trusted('input'); },
    form: () => form,
    nextLoad() { sequence += 1; },
    setDobPending(value) { dobPending = value; },
    savedWeight: () => JSON.parse(indicator.getReferenceFingerprint()).core.user?.weight,
    sharedReference: () => JSON.parse(storage.get('vilda-save-ref-v1')),
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-23T12:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('P-WPIS-PRZED-BAZA — wpis przed ustaleniem bazy porównania', () => {
  for (const opening of ['load', 'restore']) for (const before of ['pointerdown', 'keydown', 'beforeinput']) {
    it(`${opening}, ${before}: nowa masa to „Niezapisane zmiany”, a baza ma masę z wizyty`, () => {
      const env = environment();
      env[opening]();
      vi.advanceTimersByTime(60);
      env.type(31.5, before);
      vi.advanceTimersByTime(1000);
      expect(env.state()).toEqual({ label: 'dirty', decision: 'dirty' });
      expect(env.savedWeight()).toBe(29.5);
      expect(env.sharedReference()).toMatchObject({ dirty: true });
    });
  }

  it('zaraz po ustaleniu bazy, przed opóźnionym porównaniem wpisu, stan już ostrzega', () => {
    const env = environment();
    env.restore();
    vi.advanceTimersByTime(100);
    env.type(31.5);
    vi.advanceTimersByTime(51);
    expect(env.state()).toEqual({ label: 'dirty', decision: 'dirty' });
  });

  it('powrót do wartości z wizyty daje „Zapisano”', () => {
    const env = environment();
    env.restore();
    env.type(3); env.type(29.5);
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'saved', decision: 'saved' });
    env.type(31.5); vi.advanceTimersByTime(1000);
    expect(env.state().label).toBe('dirty');
    env.type(29.5); vi.advanceTimersByTime(1000);
    expect(env.state().label).toBe('saved');
  });

  it('samo kliknięcie lub klawisz bez zmiany nie tworzy fałszywych „Niezapisanych zmian”', () => {
    const env = environment();
    env.restore();
    env.trusted('pointerdown'); env.trusted('keydown');
    // Aplikacja dokańcza odtwarzanie po kliknięciu, bez udziału lekarza.
    env.form().advanced.data.measurements.push({ ageMonths: 108, height: 130, weight: 26 });
    env.emit('change', { isTrusted: false });
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'saved', decision: 'saved' });
  });

  it('wpis w wyszukiwarce pacjentów nie zmienia stanu zapisu, także przy trwającym odtwarzaniu', () => {
    const env = environment();
    env.setDobPending(true);
    env.restore();
    const query = { closest: selector => (selector.includes('.vilda-patient-database') ? {} : null) };
    env.trusted('keydown', query); env.trusted('input', query);
    vi.advanceTimersByTime(150);
    env.setDobPending(false);
    env.emit('vilda:dob-restored');
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'saved', decision: 'saved' });
  });

  it('zaznaczenie pomiaru w oknie Karty zaraz po otwarciu wizyty to nie zmiana formularza', () => {
    const env = environment();
    env.setDobPending(true);
    env.restore();
    const box = { closest: selector => (selector.includes('#gbGrowthReview') ? {} : null) };
    env.trusted('pointerdown', box); env.trusted('input', box); env.trusted('change', box);
    vi.advanceTimersByTime(150);
    env.setDobPending(false);
    env.emit('vilda:dob-restored');
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'saved', decision: 'saved' });
  });

  it('wpis, przed którym nie dało się odczytać formularza, ostrzega zamiast „Zapisano”', () => {
    const env = environment();
    env.setDobPending(true);
    env.restore();
    env.type(31.5);
    vi.advanceTimersByTime(150);
    expect(env.indicator.getState()).toBe('dirty');
    env.setDobPending(false);
    env.emit('vilda:dob-restored');
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'dirty', decision: 'dirty' });
  });

  it('kolejne wczytanie zapomina wpis z poprzedniego', () => {
    const env = environment();
    env.restore();
    env.type(31.5);
    env.form().user.weight = 29.5;
    env.nextLoad(); env.load();
    vi.advanceTimersByTime(1000);
    expect(env.state()).toEqual({ label: 'saved', decision: 'saved' });
    expect(env.savedWeight()).toBe(29.5);
  });

  it('po ustaleniu bazy klawisze nie zapisują sesji dodatkowo', () => {
    const env = environment();
    env.restore();
    vi.advanceTimersByTime(200);
    env.win.saveMainSessionNow.mockClear();
    env.trusted('pointerdown'); env.trusted('keydown'); env.trusted('beforeinput');
    expect(env.win.saveMainSessionNow).not.toHaveBeenCalled();
  });
});
