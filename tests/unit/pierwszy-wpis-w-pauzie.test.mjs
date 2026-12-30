import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// P-PIERWSZY-WPIS: wartości wyliczone przez kod z prawdziwego wpisu lekarza w pauzie autozapisu.
// Prawdziwe: runtime, adapter, userData.js i vilda_dob_age.js. Dane wyłącznie fikcyjne.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
const storage = () => {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)),
    removeItem: key => items.delete(key), key: i => [...items.keys()][i] ?? null, get length() { return items.size; } };
};
const POLA = ['name', 'firstName', 'lastName', 'dobInput', 'age', 'ageMonths', 'weight', 'height', 'sex'];

function harness({ patientId = null } = {}) {
  const events = {}, own = {};
  const add = (bag, type, listener) => (bag[type] ||= []).push(listener);
  // Jak w przeglądarce: przechwycenie w dokumencie, potem cel; eventPhase jest zerem dopiero po obsłużeniu zdarzenia.
  const send = (target, type, isTrusted) => {
    const event = { type, target, isTrusted, eventPhase: 1 };
    for (const listener of events[type] || []) listener(event);
    event.eventPhase = 2;
    for (const listener of own[target.id]?.[type] || []) listener(event);
    event.eventPhase = 0;
    return true;
  };
  const document = { readyState: 'complete', hidden: false,
    addEventListener: (type, listener) => add(events, type, listener), removeEventListener() {},
    dispatchEvent: event => { for (const listener of events[event.type] || []) listener(event); return true; },
    getElementById: id => fields[id] || null, getElementsByName: () => [], querySelectorAll: () => [], querySelector: () => null };
  const fields = Object.fromEntries(POLA.map(id => [id, {
    id, tagName: 'INPUT', type: 'text', value: '', dataset: {}, disabled: false, closest: () => null, focus() {},
    setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, toggle() {} },
    addEventListener: (type, listener) => add(own[id] ||= {}, type, listener),
    dispatchEvent(event) { return send(this, event.type, false); },
  }]));
  const win = new EventTarget();
  Object.assign(win, { document, sessionStorage: storage(), localStorage: storage(), vildaAppOnReady() {},
    setTimeout, clearTimeout, CustomEvent, Event, VildaPanelPacjent: { nieaktualny: () => false } });
  if (patientId) win.sessionStorage.setItem('vildaCurrentPatientId', patientId);
  const load = file => new Function('window', 'globalThis', 'document', source(file))(win, win, document);
  load('vilda_dob_age.js'); load('vilda_persistence_adapter.js'); load('vilda_persist_runtime.js');
  win.VildaPersistRuntime.init();
  const seed = (dane = { name: 'Fikcyjny Adam', age: '35', ageMonths: '0', weight: '95', height: '180' }) =>
    win.VildaPersistence.writeShared({ ...dane, _vildaPersist: { byId: { ...dane } } }, { force: true });
  seed();
  load('userData.js');
  win.vildaPersistRestoreAll();
  // index.html: nazwisko i imię → ukryte #name.
  for (const id of ['firstName', 'lastName']) fields[id].addEventListener('input', () => {
    fields.name.value = [fields.lastName.value, fields.firstName.value].filter(Boolean).join(' ');
    fields.name.dispatchEvent({ type: 'input' });
  });
  fields.lastName.value = 'Fikcyjny'; fields.firstName.value = 'Adam';
  const wpisz = (id, value, type = 'input') => { fields[id].value = value; send(fields[id], type, true); };
  const zapis = () => {
    const state = win.VildaPersistence.readShared(), byId = state._vildaPersist?.byId || {};
    return Object.fromEntries(['name', 'age', 'weight'].map(id => [id, [state[id], byId[id]]]));
  };
  return { win, fields, send, wpisz, seed, zapis };
}
const razy2 = dane => Object.fromEntries(Object.entries(dane).map(([id, value]) => [id, [value, value]]));
const STARE = razy2({ name: 'Fikcyjny Adam', age: '35', weight: '95' });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-17T10:00:00Z')); });
afterEach(() => vi.useRealTimers());

describe('P-PIERWSZY-WPIS — pierwszy wpis w pauzie autozapisu', () => {
  for (const chwila of [0, 200, 500, 850]) for (const koniec of ['po pauzie', 'od razu'])
    it(`${chwila} ms, zapis ${koniec}: wiek z daty urodzenia i nazwisko trafiają do pól wspólnych`, async () => {
      const h = harness();
      h.win.VildaPersistence.pauseAutosave(900);
      await vi.advanceTimersByTimeAsync(chwila);
      h.wpisz('dobInput', '01-01-1966');
      h.wpisz('lastName', 'Zmyślony');
      expect(h.fields.age.value).toBe('60');
      expect(h.zapis(), 'pauza nadal wstrzymuje zwykły zapis').toEqual(STARE);
      if (koniec === 'od razu') h.win.vildaPersistFlushNow({ force: true });
      else await vi.advanceTimersByTimeAsync(1200);
      expect(h.zapis()).toEqual(razy2({ name: 'Zmyślony Adam', age: '60', weight: '95' }));
    });

  it('usunięcie daty przyciskiem: data nie wraca z pól wspólnych', async () => {
    const h = harness();
    h.wpisz('dobInput', '01-01-1966');
    await vi.advanceTimersByTimeAsync(1000);
    h.win.VildaPersistence.pauseAutosave(900);
    h.fields.dobInput.addEventListener('click', () => h.win.VildaDobAge.clear());
    h.send(h.fields.dobInput, 'click', true);
    h.wpisz('age', '35');
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.win.VildaPersistence.readShared()._vildaPersist.byId.dobInput).toBe('');
    expect(h.zapis().age).toEqual(['35', '35']);
  });

  it('data zatwierdzona samym zdarzeniem change: wyliczony wiek też należy do wpisu', async () => {
    const h = harness();
    h.win.VildaPersistence.pauseAutosave(900);
    h.wpisz('dobInput', '01-01-1966', 'change');
    expect(h.fields.age.value).toBe('60');
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.zapis().age).toEqual(['60', '60']);
  });

  it('wartość, którą kod w trakcie wpisu zgłasza samym change, należy do wpisu', async () => {
    const h = harness();
    h.win.VildaPersistence.pauseAutosave(900);
    h.fields.height.addEventListener('input', () => {
      h.fields.weight.value = '70';
      h.fields.weight.dispatchEvent({ type: 'change' });
    });
    h.wpisz('height', '160');
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.zapis().weight).toEqual(['70', '70']);
  });

  it('wartość wpisana przez kod po obsłużeniu wpisu nadal nie jest wpisem lekarza', async () => {
    const h = harness();
    h.win.VildaPersistence.pauseAutosave(900);
    h.wpisz('weight', '70');
    h.fields.age.value = '8';
    h.send(h.fields.age, 'input', false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.zapis()).toEqual(razy2({ name: 'Fikcyjny Adam', age: '35', weight: '70' }));
  });

  it.each(['restoring', 'mirror', 'stale-panel'])('%s: wartości wyliczone w trakcie wpisu są pomijane jak sam wpis', async guard => {
    const h = harness();
    h.win.VildaPersistence.pauseAutosave(900);
    if (guard === 'restoring') h.win.__vildaPersistRestoring = true;
    if (guard === 'mirror') h.win.__vildaLustroWpis = true;
    if (guard === 'stale-panel') h.win.VildaPanelPacjent.nieaktualny = () => true;
    h.wpisz('dobInput', '01-01-1966');
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.zapis()).toEqual(STARE);
  });

  it('zmiana osoby przed końcem pauzy odrzuca także wartości wyliczone', async () => {
    const h = harness({ patientId: 'fictional-a' });
    h.win.VildaPersistence.pauseAutosave(900);
    h.wpisz('dobInput', '01-01-1966');
    h.win.sessionStorage.setItem('vildaCurrentPatientId', 'fictional-b');
    h.seed({ name: 'Zmyślona Ewa', age: '8', ageMonths: '0', weight: '26', height: '128' });
    h.win.vildaPersistFlushNow({ force: true });
    await vi.advanceTimersByTimeAsync(1200);
    expect(h.zapis()).toEqual(razy2({ name: 'Zmyślona Ewa', age: '8', weight: '26' }));
  });

  it('bez wpisu pauza niczego nie kolejkuje ani nie zapisuje', async () => {
    const h = harness();
    const zapisy = vi.spyOn(h.win.sessionStorage, 'setItem');
    h.win.VildaPersistence.pauseAutosave(900);
    h.send(h.fields.age, 'input', false);
    h.send(h.fields.weight, 'click', true);
    expect(h.win.vildaGetPersistAutosaveCoalescingSnapshot().hasPendingSaveTimer).toBe(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(zapisy).not.toHaveBeenCalled();
    expect(h.zapis()).toEqual(STARE);
  });
});

describe('P-PIERWSZY-WPIS — wpis zaraz po „Wyczyść”', () => {
  const wyczyszczony = () => {
    const h = harness();
    h.win.VildaPersistence.clearUserState({ durationMs: 2500 });
    for (const pole of Object.values(h.fields)) pole.value = '';
    return h;
  };
  it.each(['po pauzie', 'od razu'])('nowa osoba trafia do pól wspólnych: zapis %s', async koniec => {
    const h = wyczyszczony();
    await vi.advanceTimersByTimeAsync(300);
    h.wpisz('lastName', 'Zmyślony');
    h.wpisz('dobInput', '01-01-1966');
    h.wpisz('weight', '70');
    expect(h.win.VildaPersistence.isClearInProgress()).toBe(false);
    expect(h.win.VildaPersistence.isAutosaveSuppressed(), 'pauza trwa dalej').toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.zapis().age[0]).toBeUndefined();
    if (koniec === 'od razu') h.win.vildaPersistFlushNow({ force: true });
    else await vi.advanceTimersByTimeAsync(2000);
    expect(h.zapis()).toEqual(razy2({ name: 'Zmyślony', age: '60', weight: '70' }));
  });

  it('wpis przed końcem czyszczenia nie kończy ochrony', () => {
    const h = harness();
    h.win.VildaPersistence.markClearInProgress(2500);
    h.wpisz('age', '60');
    h.win.vildaPersistFlushNow({ force: true });
    expect(h.win.VildaPersistence.isClearInProgress()).toBe(true);
    expect(h.zapis()).toEqual(STARE);
  });

  it('ochrona dłuższa niż pauza: po wpisie pauza trwa do jej końca i odrzuca spóźnione wpisy z kodu', async () => {
    const h = wyczyszczony();
    h.win.VildaPersistence.markClearInProgress(6000);
    await vi.advanceTimersByTimeAsync(3000);
    h.wpisz('weight', '70');
    h.fields.age.value = '35';
    h.send(h.fields.age, 'input', false);
    expect(h.win.VildaPersistence.isAutosaveSuppressed()).toBe(true);
    await vi.advanceTimersByTimeAsync(4000);
    expect(h.zapis().weight).toEqual(['70', '70']);
    expect(h.zapis().age[0]).toBeUndefined();
  });

  it('jedno „Wyczyść” kończy ochronę raz: następne rozpoczęte czyszczenie jest znowu chronione', () => {
    const h = wyczyszczony();
    h.wpisz('weight', '70');
    expect(h.win.VildaPersistence.isClearInProgress()).toBe(false);
    h.win.VildaPersistence.markClearInProgress(2500);
    h.wpisz('age', '35');
    expect(h.win.VildaPersistence.isClearInProgress()).toBe(true);
  });

  it.each([
    ['wartość wpisana przez kod', h => { h.fields.age.value = '35'; h.send(h.fields.age, 'input', false); }],
    ['kliknięcie', h => h.send(h.fields.age, 'click', true)],
    ['wpis poza polami pacjenta', h => h.send({ id: 'fikcyjneHaslo', tagName: 'INPUT', type: 'password', value: 'x', dataset: {}, closest: () => null }, 'input', true)],
    ['wpis przy wybranej osobie', h => { h.win.sessionStorage.setItem('vildaCurrentPatientId', 'fictional-a'); h.wpisz('age', '35'); }],
    ['wpis w trakcie odtwarzania', h => { h.win.__vildaPersistRestoring = true; h.wpisz('age', '35'); }],
    ['wpis przenoszony z innej ramki', h => { h.win.__vildaLustroWpis = true; h.wpisz('age', '35'); }],
    ['wpis w nieaktualnym panelu', h => { h.win.VildaPanelPacjent.nieaktualny = () => true; h.wpisz('age', '35'); }],
  ])('%s nie kończy ochrony wyczyszczonych danych', async (_nazwa, zdarzenie) => {
    const h = wyczyszczony();
    zdarzenie(h);
    expect(h.win.VildaPersistence.isClearInProgress()).toBe(true);
    h.win.vildaPersistFlushNow({ force: true });
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.zapis().age[0]).toBeUndefined();
  });
});
