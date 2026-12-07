import { expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const marker = 'vilda-vault-session-v2';
const envelope = 'vilda-cold-tab-work-v1';
const key = Uint8Array.from({length:32}, (_, index) => index);
const fiction = '{"version":1,"user":{"firstName":"FikcyjnyPacjent"}}';

function store(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: name => items.get(name) ?? null,
    setItem: (name, value) => items.set(name, String(value)),
    removeItem: name => items.delete(name),
    clear: () => items.clear(),
  };
}

function upgrade(extra = {}, opener = null) {
  const now = Date.now();
  const localStorage = store(), sessionStorage = store({
    [marker]:JSON.stringify({v:2,userId:'konto-testowe',label:'Test',
      keyB64:Buffer.from(key).toString('base64'),savedAtISO:new Date(now).toISOString(),
      expiresAtISO:new Date(now+60000).toISOString()}),
    vildaTabIdV1:'karta-testowa', vildaMainSessionV1:fiction, ...extra,
  });
  const win = {crypto:globalThis.crypto,atob,btoa,localStorage,sessionStorage,opener,
    document:{documentElement:{classList:{add(){}}},addEventListener(){}},
    addEventListener(){},setInterval(){},navigator:{}};
  win.self = win.top = win;
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win;
}

it('early migration produces only authenticated ciphertext and leaves the page locked', async () => {
  const win = upgrade(), store = win.sessionStorage;
  expect(store.getItem(marker)).not.toContain('keyB64');
  expect(win.VildaVault).toBeUndefined();
  expect(store.getItem('vildaMainSessionV1')).toBeNull();
  await win.VildaPersistence.awaitLegacyTabSeal();
  const cipher = JSON.parse(store.getItem(envelope));
  expect(JSON.stringify(cipher)).not.toContain('FikcyjnyPacjent');
  const open = async raw => {
    const handle = await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    return crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(cipher.iv,'base64')},handle,Buffer.from(cipher.data,'base64'));
  };
  const work = JSON.parse(new TextDecoder().decode(await open(key)));
  expect(work).toMatchObject({namespace:envelope,userId:'konto-testowe',tabId:'karta-testowa',mode:'local',
    expires:Date.parse(cipher.expiresAtISO),session:{vildaMainSessionV1:fiction}});
  await expect(open(new Uint8Array(32))).rejects.toThrow();
});

it('a delayed encryption cannot recreate a discarded reservation or replace a newer session', async () => {
  const win = upgrade();
  win.sessionStorage.setItem(envelope, 'newer');
  await win.VildaPersistence.awaitLegacyTabSeal();
  expect(win.sessionStorage.getItem(envelope)).toBe('newer');
});

it('does not migrate a guest or an opener-cloned tab into a fresh identity', async () => {
  const guest = upgrade({VildaGuestMode:'1'});
  const child = upgrade({}, {closed:false,sessionStorage:store({vildaTabIdV1:'karta-testowa'})});
  for (const win of [guest, child]) {
    expect(win.VildaPersistence.awaitLegacyTabSeal()).toBeNull();
    expect(win.sessionStorage.getItem(marker)).not.toContain('keyB64');
    expect(win.sessionStorage.getItem(envelope)).toBeNull();
    expect(win.sessionStorage.getItem('vildaMainSessionV1')).toBeNull();
  }
});

it('purges a damaged legacy row on a calculator before lazy login is loaded', () => {
  const win = upgrade({[marker]:'{"broken":'});
  expect(win.sessionStorage.getItem(marker)).toBeNull();
  expect(win.sessionStorage.getItem('vildaMainSessionV1')).toBeNull();
  expect(win.VildaPersistence.awaitLegacyTabSeal()).toBeNull();
});
