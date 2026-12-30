import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-KARTY-PRZEKAZYWANIE: prawdziwy vilda_persistence_adapter.js na atrapie okna. Klucze przekazywania pól
// (custom-fixes.js) nie są stanem aplikacji: znikają przy starcie strony i przy czyszczeniu stanu użytkownika.
const RELAY = { 'vilda-form-mirror-ping-v1': '{"key":"weight","value":"31"}', 'vilda-form-bulk-ping-v1': '{"type":"bulk"}' };
const OTHERS = { 'vilda-form-mirror': 'a', 'vilda-form-mirror-ping-v2': 'b', 'vilda-auth-ping-v1': 'c', 'vilda-note-changed-ping-v1': 'd',
  'vilda-terms-accepted-v1': 'e', 'fikcyjny-klucz': 'f' };

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key),
    key: index => [...map.keys()][index] ?? null, get length() { return map.size; }, dump: () => Object.fromEntries(map) };
}
function page(local, session = {}) {
  const win = {
    name: '', crypto: globalThis.crypto, localStorage: local, sessionStorage: storage(session),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, removeEventListener() {},
    document: { documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, addEventListener() {}, removeEventListener() {} },
  };
  win.window = win.self = win.top = win;
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win;
}

describe('klucze przekazywania pól między kartami', () => {
  it.each([['bez sesji', {}], ['z sesją karty', { 'vilda-vault-session-v2': '{"userId":"fikcyjny"}' }]])(
    'start strony %s usuwa oba klucze i żadnego innego', (_, session) => {
      const local = storage({ ...RELAY, ...OTHERS });
      page(local, session);
      expect(local.dump()).toMatchObject(OTHERS);
      expect(Object.keys(RELAY).filter(key => local.getItem(key) !== null)).toEqual([]);
    });

  it('czyszczenie stanu użytkownika usuwa oba klucze i żadnego innego', () => {
    const local = storage(OTHERS), win = page(local), before = local.dump();
    for (const [key, value] of Object.entries(RELAY)) local.setItem(key, value);
    win.VildaPersistence.clearUserState({ includeSessions: true, source: 'test', dispatchEvent: false });
    expect(local.dump()).toEqual(before);
  });

  it('niedostępny localStorage nie zatrzymuje startu', () => {
    const blocked = { get length() { throw new Error('brak'); }, getItem() { throw new Error('brak'); }, setItem() { throw new Error('brak'); },
      removeItem() { throw new Error('brak'); }, key() { throw new Error('brak'); } };
    expect(page(blocked).VildaPersistence).toBeTruthy();
  });
});
