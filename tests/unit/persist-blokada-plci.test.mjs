import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Kopia robocza zapamiętuje blokadę pola płci (sexLocked) tylko wtedy, gdy pole zablokował sam formularz. Blokada
// na czas podglądu wizyty w DocPro (vilda_docpro_visit_guard.js) nie jest stanem pacjenta. Dane fikcyjne.
const source = file => fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const storage = () => {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)),
    removeItem: key => items.delete(key), key: i => [...items.keys()][i] ?? null, get length() { return items.size; } };
};

function saveAfterEdit({ disabled, guard }) {
  const listeners = {}, fields = {}, swallowed = [];
  const document = { readyState: 'complete', hidden: false,
    addEventListener(type, listener) { (listeners[type] ||= []).push(listener); },
    dispatchEvent(event) { for (const listener of listeners[event.type] || []) listener(event); return true; },
    getElementById: id => fields[id] || null, getElementsByName: () => [], querySelectorAll: () => [] };
  for (const [id, value] of Object.entries({ age: '9', ageMonths: '0', weight: '30', height: '135', sex: 'M' })) {
    fields[id] = { id, tagName: 'INPUT', type: 'number', value, dataset: {}, disabled: false, closest: () => null };
  }
  fields.sex.disabled = disabled;
  const win = Object.assign(new EventTarget(), { document, sessionStorage: storage(), localStorage: storage(), vildaAppOnReady() {},
    setTimeout, clearTimeout, CustomEvent, Event, vildaLogSwallowedCatch: (_file, error) => { swallowed.push(String(error)); },
    VildaVault: { isUnlocked: () => true }, VildaPanelPacjent: { nieaktualny: () => false } });
  if (guard) win.VildaDocproVisitGuard = guard;
  win.sessionStorage.setItem('vildaCurrentPatientId', 'fikcyjny-pacjent-plec');
  for (const file of ['vilda_persistence_adapter.js', 'vilda_persist_runtime.js']) {
    new Function('window', 'globalThis', 'document', source(file))(win, win, document);
  }
  win.VildaPersistRuntime.init();
  fields.weight.value = '31';
  document.dispatchEvent({ type: 'input', target: fields.weight, isTrusted: true });
  win.vildaPersistFlushNow({ force: true });
  return { saved: win.VildaPersistence.readShared(), swallowed };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('kopia robocza a blokada pola płci', () => {
  it.each([
    ['pole zablokowane przez formularz', { disabled: true }, true],
    ['pole edytowalne', { disabled: false }, undefined],
    ['pole zablokowane tylko na czas podglądu w DocPro', { disabled: true, guard: { nativeDisabled: () => false } }, undefined],
    ['podgląd w DocPro nad polem zablokowanym przez formularz', { disabled: true, guard: { nativeDisabled: () => true } }, true],
  ])('%s', (_name, options, locked) => {
    const { saved, swallowed } = saveAfterEdit(options);
    expect(saved.sexLocked).toBe(locked);
    expect(saved.weight ?? saved._vildaPersist.byId.weight).toBe('31');
    expect(swallowed).toEqual([]);
  });
});
