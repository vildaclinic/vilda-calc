import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
const nazwisko = 'PróbaTestowa';

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: i => [...values.keys()][i] ?? null, get length() { return values.size; } };
}

// Actual adapter, runtime and userData code in a fresh renal page. Start saves
// the name under "name" only; the renal page shows it in "fullName".
function klirens({ marker = 'free', dane = { name: nazwisko }, byId = {}, pole = 'fullName', korzen = dane, zalogowany = true } = {}) {
  let plan = 'pending';
  const fields = {}, listeners = {};
  const add = (map, type, callback) => { (map[type] ||= []).push(callback); };
  const document = {
    readyState: 'complete', hidden: false,
    addEventListener: (type, callback) => add(listeners, type, callback),
    removeEventListener: (type, callback) => { listeners[type] = (listeners[type] || []).filter(x => x !== callback); },
    dispatchEvent(event) { for (const callback of [...(listeners[event.type] || [])]) callback(event); return true; },
    getElementById: id => fields[id] || null, getElementsByName: () => [], querySelectorAll: () => [],
  };
  for (const id of [pole, 'age', 'ageMonths', 'weight', 'height', 'sex']) {
    fields[id] = { id, tagName: id === 'sex' ? 'SELECT' : 'INPUT', type: id === pole ? 'text' : 'number', value: '',
      dataset: {}, disabled: false, listeners: {}, closest: () => null,
      addEventListener(type, callback) { add(this.listeners, type, callback); },
      dispatchEvent(event) {
        const e = { type: event.type, target: this, isTrusted: !!event.trusted };
        for (const callback of this.listeners[e.type] || []) callback(e);
        return document.dispatchEvent(e);
      } };
  }
  const win = new EventTarget();
  Object.assign(win, { document, sessionStorage: storage(), localStorage: storage(), setTimeout, clearTimeout, Event, CustomEvent,
    vildaAppOnReady() {}, VildaPanelPacjent: { nieaktualny: () => false },
    VildaVault: { isUnlocked: () => zalogowany, getCurrentUser: () => ({ userId: 'fikcyjne-konto' }) },
    VildaGrowthMode: { pending: () => plan === 'pending', free: () => plan === 'free', pro: () => plan === 'pro' },
    VildaGrowthHistory: { project: value => value, clean: () => true } });
  const osoba = { age: '9', ageMonths: '0', weight: '40', height: '135', sex: 'M' };
  const zapis = JSON.stringify({ ...osoba, ...korzen, _vildaGrowthPlan: marker,
    _vildaPersist: { v: 1, byId: { ...osoba, ...dane, ...byId }, byName: {}, radio: {}, datasetById: {}, globals: {} } });
  for (const area of [win.sessionStorage, win.localStorage]) area.setItem('sharedUserData', zapis);
  for (const file of ['vilda_persistence_adapter.js', 'vilda_persist_runtime.js', 'userData.js']) {
    new Function('window', 'globalThis', 'document', source(file))(win, win, document);
    if (file === 'vilda_persist_runtime.js') win.VildaPersistRuntime.init();
  }
  win.vildaPersistRestoreAll();
  return { win, fields, wartosc: () => fields[pole].value,
    async ustalPlan(value) {
      plan = value;
      document.dispatchEvent(new CustomEvent('vilda:growth-mode-changed', { detail: { mode: value } }));
      win.vildaPersistRestoreFinishNow?.();
      await vi.advanceTimersByTimeAsync(1500);
    },
    wspolne: () => JSON.parse(win.sessionStorage.getItem('sharedUserData') || win.localStorage.getItem('sharedUserData')) };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-17T13:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('nazwisko ze Startu w Klirensie otwartym przed ustaleniem planu', () => {
  it('trafia do #fullName po potwierdzeniu planu, razem z wiekiem i pomiarami', async () => {
    const k = klirens();
    expect([k.wartosc(), k.fields.weight.value]).toEqual(['', '']);
    await k.ustalPlan('free');
    expect([k.wartosc(), k.fields.age.value, k.fields.weight.value]).toEqual([nazwisko, '9', '40']);
  });

  it('nie jest pokazywane, dopóki plan jest nieustalony', async () => {
    const k = klirens();
    await k.ustalPlan('pending');
    expect(k.wartosc()).toBe('');
  });

  it('nie przechodzi ze szkicu innego planu', async () => {
    const k = klirens({ marker: 'free' });
    await k.ustalPlan('pro');
    expect([k.wartosc(), k.fields.weight.value]).toEqual(['', '']);
  });

  it('wizyta bez nazwiska pozostaje bez nazwiska', async () => {
    const k = klirens({ dane: {} });
    await k.ustalPlan('free');
    expect([k.wartosc(), k.fields.weight.value]).toEqual(['', '40']);
  });

  it('własny wpis Klirensu ma pierwszeństwo przed nazwą ze wspólnego korzenia', async () => {
    const k = klirens({ byId: { fullName: 'Inny Zapis Klirensu' } });
    await k.ustalPlan('free');
    expect(k.wartosc()).toBe('Inny Zapis Klirensu');
  });

  it('poprawa masy w Klirensie nie kasuje nazwiska we wspólnych danych', async () => {
    const k = klirens();
    await k.ustalPlan('free');
    k.fields.weight.value = '41';
    k.fields.weight.dispatchEvent({ type: 'input', trusted: true });
    expect([k.wspolne().name, k.wspolne().weight]).toEqual([nazwisko, '41']);
  });

  // Karta przeglądarki w tle przed odblokowaniem sejfu w ramce usuwa nazwę z korzenia (clearLockedNameInShared).
  it('wraca z zapisanego pola nazwy, gdy korzeń stracił ją w tle przy starcie ramki', async () => {
    const k = klirens({ korzen: {} });
    await k.ustalPlan('free');
    expect(k.wartosc()).toBe(nazwisko);
  });

  it('bez zalogowanego konta nie wraca z pola, gdy korzeń jest z niej oczyszczony', async () => {
    const k = klirens({ korzen: {}, zalogowany: false });
    await k.ustalPlan('free');
    expect(k.wartosc()).toBe('');
  });

  // Główna część wspólnych danych zapisuje nazwę od razu, pole ze Startu dopiero po chwili.
  it('nowsza nazwa z korzenia ma pierwszeństwo przed starszym zapisem pola', async () => {
    const k = klirens({ dane: { name: 'Starszy Zapis Pola' }, korzen: { name: nazwisko } });
    await k.ustalPlan('free');
    expect(k.wartosc()).toBe(nazwisko);
  });

  it('nazwa wyczyszczona w korzeniu nie wraca ze starszego zapisu pola', async () => {
    const k = klirens({ dane: { name: 'Starszy Zapis Pola' }, korzen: { name: '' } });
    await k.ustalPlan('free');
    expect([k.wartosc(), k.fields.weight.value]).toEqual(['', '40']);
  });

  // Wiek i pomiary wracają ze szkicu także po wcześniejszym wpisie, więc nazwisko musi być tej samej osoby.
  it('wpis sprzed ustalenia planu nie łączy się z pomiarami osoby ze szkicu', async () => {
    const k = klirens();
    k.fields.fullName.value = 'InnaOsoba Testowa';
    k.fields.fullName.dispatchEvent({ type: 'input', trusted: true });
    await k.ustalPlan('free');
    expect([k.wartosc(), k.fields.age.value, k.fields.weight.value]).toEqual([nazwisko, '9', '40']);
    k.fields.weight.value = '41';
    k.fields.weight.dispatchEvent({ type: 'input', trusted: true });
    expect([k.wspolne().name, k.wspolne().weight]).toEqual([nazwisko, '41']);
  });
});

// Klirens odtwarza własną kopię na końcu, po odtworzeniu wspólnych danych. Pusta kopia
// (Klirens otwarty wcześniej bez wpisu) nie może wtedy wyczyścić nazwiska ze Startu.
function kopiaKlirensu(wspolne, { zalogowany = true, kopia = '', scr = '' } = {}) {
  const zdarzenia = cel => Object.assign(cel, { addEventListener(typ, fn) { ((this.sluchacze ||= {})[typ] ||= []).push(fn); }, dispatchEvent: () => true });
  const pola = Object.fromEntries([['fullName', nazwisko], ['age', '9'], ['weight', '40'], ['Scr', '']].map(([id, value]) =>
    [id, zdarzenia({ id, type: 'text', tagName: 'INPUT', value, dataset: {} })]));
  const form = zdarzenia({ querySelectorAll: () => Object.values(pola), classList: { add() {}, remove() {} } });
  const document = zdarzenia({ visibilityState: 'visible', querySelector: () => null, querySelectorAll: () => [],
    getElementById: id => id === 'clcrForm' ? form : pola[id] || null });
  const window = zdarzenia({ currentVersion: 'basic', VildaVault: { isUnlocked: () => zalogowany },
    VildaPersistence: { isAutosaveSuppressed: () => false, writeClcrSession: () => true, readShared: () => wspolne,
      readClcrSession: () => ({ version: 2, currentVersion: 'basic', selectedFormula: '',
        inputs: { fullName: kopia, age: '', weight: '', Scr: scr }, preservedInputs: {} }) } });
  vm.runInContext(source('inline_kalkulator_klirens_07.js'), vm.createContext({ window, document, setTimeout, clearTimeout, Date, Event }));
  return { window, pola: () => [pola.fullName.value, pola.age.value, pola.weight.value, pola.Scr.value] };
}

describe('własna kopia Klirensu odtwarzana po danych ze Startu', () => {
  const byId = { name: nazwisko, age: '9', weight: '40' }, osoba = { age: '9', weight: '40' };
  it.each([
    ['nazwisko jest w danych wspólnych', { ...osoba, name: nazwisko, _vildaPersist: { byId } }, {}, nazwisko],
    ['karta w tle usunęła nazwisko z danych wspólnych', { ...osoba, _vildaPersist: { byId } }, {}, nazwisko],
    ['pole Klirensu ma pierwszeństwo przed polem Startu', { ...osoba, _vildaPersist: { byId: { ...byId, fullName: 'Inny Zapis Klirensu' } } }, {}, 'Inny Zapis Klirensu'],
    ['nazwisko wyczyszczone na Starcie nie wraca z pola', { ...osoba, name: '', _vildaPersist: { byId } }, {}, ''],
    ['bez zalogowanego konta nazwisko nie wraca z pola', { ...osoba, _vildaPersist: { byId } }, { zalogowany: false }, ''],
    ['wizyta bez nazwiska', { ...osoba, _vildaPersist: { byId: osoba } }, {}, ''],
    ['brak zapisanych pól', osoba, {}, ''],
  ])('%s', (_opis, wspolne, opcje, oczekiwane) => {
    const k = kopiaKlirensu(wspolne, { ...opcje, scr: '1' });
    expect(k.window.restoreClcrSession()).toBe(true);
    expect(k.pola()).toEqual([oczekiwane, '9', '40', '1']);
  });

  it('po wczytaniu innej osoby bez nazwiska poprzednie nazwisko znika', () => {
    const k = kopiaKlirensu({ age: '32', weight: '72', name: '', _vildaPersist: { byId: { name: '', age: '32' } } });
    expect(k.window.__vildaClcrRehydrate()).toBe(true);
    expect(k.pola().slice(0, 3)).toEqual(['', '32', '72']);
  });
});
