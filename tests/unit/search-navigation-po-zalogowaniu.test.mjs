import { loadVaultPanel } from '../support/vault-panel.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// #1217: a full navigation starts its document locked and the clinician signs in again. When the same
// account continues this tab's sealed work (VildaPrzerwanaPraca.continuesTabWork), the encrypted Search
// handoff of the production vilda_search_navigation.js survives that first sign-in, as it survived the
// resumed session ('restore') before. Every other boundary still clears it. Fictional accounts only.
const devices = [], password = 'Fictional#SearchSignIn!2026', otherPassword = 'Fictional#SearchOther!2026';
const KEY = 'vilda-search-navigation-v1', SESSION = 'vilda-search-navigation-session-v1';
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; }, values };
};
const ticket = (id = 'search-return-fictional-sign-in') => ({ id,
  context: { version: 1, query: 'Fikcyjne badanie ambulatoryjne', time: 'future', status: 'open', id: 'note:fictional-event',
    limit: 50, mode: 'detail', listScrollTop: 120, detailScrollTop: 40, focus: 'open-calendar', origin: null },
  parent: null, sourcePath: 'index.html', sourceRoute: null, targetNoteId: 'fictional-event', targetPatientId: 'fictional-patient' });

function realm({ session = storage(), local = storage(), adapter, path = 'index.html', sealedFor = null } = {}) {
  const documentEvents = new EventTarget(), windowEvents = new EventTarget();
  const doc = { hidden: false, readyState: 'loading', addEventListener: documentEvents.addEventListener.bind(documentEvents),
    removeEventListener: documentEvents.removeEventListener.bind(documentEvents), dispatchEvent: documentEvents.dispatchEvent.bind(documentEvents) };
  const win = { crypto, TextEncoder, TextDecoder, btoa, atob, URL, Event, CustomEvent,
    location: new URL('https://fictional.invalid/vilda-calc/' + path), document: doc,
    localStorage: local, sessionStorage: session, setTimeout, clearTimeout,
    addEventListener: windowEvents.addEventListener.bind(windowEvents), removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    dispatchEvent: windowEvents.dispatchEvent.bind(windowEvents) };
  win.window = win; win.self = win; win.top = win;
  win.VildaProAccess = { ensureEntitled: async billingSlot => /^[a-f0-9]{64}$/.test(billingSlot), hasAccess: () => Boolean(win.VildaVault?.isUnlocked()) };
  // The page's cold tab-work module: this tab holds sealed work of exactly `sealedFor` (read-only).
  if (sealedFor !== null) win.VildaPrzerwanaPraca = { continuesTabWork: userId => !!userId && userId === sealedFor.userId };
  for (const file of ['vilda_persistence_adapter.js', 'vilda_crypto.js', 'vilda_vault.js']) {
    if (file === 'vilda_vault.js') loadVaultPanel(win, () => loadBrowserScript(file, win), { withinShell: true });
    else loadBrowserScript(file, win);
  }
  if (adapter) win.VildaVault.setStorageAdapter(adapter);
  loadBrowserScript('vilda_search_navigation.js', win);
  devices.push(win.VildaVault);
  return { win, vault: win.VildaVault, session, local, doc, adapter,
    get api() { return win.VildaSearchNavigation; },
    get store() { return win.VildaPersistence.getStorage('session'); } };
}
async function source() {
  const e = realm(), adapter = e.vault.createInMemoryAdapter(); e.vault.setStorageAdapter(adapter);
  await e.vault.createUser(password, { iterations: 1000, label: 'Fikcyjny sejf logowania', deferServerContact: true, storageMode: 'local' });
  const userId = e.vault.getCurrentUser().userId;
  expect(await e.api.prepare(ticket())).toEqual({ id: ticket().id });
  e.win.dispatchEvent(new Event('pagehide'));
  return { ...e, adapter, userId, raw: e.store.getItem(KEY), marker: e.session.getItem(SESSION) };
}
// The next document of this tab loads locked, its auth boot settles, and the clinician waits before signing in.
function coldDocument(e, sealedFor, path = 'terminarz.html') {
  const next = realm({ session: e.session, local: e.local, adapter: e.adapter, path, sealedFor });
  next.doc.dispatchEvent(new CustomEvent('vilda:auth-boot-settled', { detail: { ready: true } }));
  return next;
}
// AuthUI resets the session synchronously inside the unlock notification of a fresh sign-in (qa('fresh-login')).
function signInReset(next) {
  next.vault.onUnlock(detail => {
    if (detail?.trigger !== 'restore') next.win.VildaPersistence.dispatchUserStateCleared({ source: 'fictional-sign-in-reset' });
  });
}
afterEach(() => { devices.splice(0).forEach(vault => vault.lock('fictional-search-sign-in-finished')); });

describe('Search handoff across the sign-in after a full navigation (#1217)', () => {
  it('a locked boot of a page with sealed tab work leaves the handoff for the first sign-in', async () => {
    const e = await source(), next = coldDocument(e, { userId: e.userId });
    expect(next.vault.isUnlocked()).toBe(false);
    expect(next.session.getItem(KEY)).toBe(e.raw);
    expect(next.session.getItem(SESSION)).toBe(e.marker);
  });

  it('the same account continuing this tab keeps the handoff through its sign-in and sign-in reset', async () => {
    const e = await source(), next = coldDocument(e, { userId: e.userId });
    signInReset(next);
    await next.vault.unlockUser(e.userId, password);
    expect(next.store.getItem(KEY)).toBe(e.raw);
    expect(next.session.getItem(SESSION)).toBe(e.marker);
    expect(await next.api.read(ticket().id)).toEqual({ ...ticket(), expiresAt: expect.any(Number) });
    // The return page of the same tab signs in again and consumes it once.
    next.win.dispatchEvent(new Event('pagehide'));
    const back = coldDocument(e, { userId: e.userId }, 'index.html');
    signInReset(back);
    await back.vault.unlockUser(e.userId, password);
    expect(await back.api.read(ticket().id, { consume: true })).toEqual({ ...ticket(), expiresAt: expect.any(Number) });
    expect(back.store.getItem(KEY)).toBeNull();
  });

  it('a sign-in of an account without this tab\'s sealed work clears the handoff', async () => {
    const e = await source();
    // A second fictional account of this device, created in another tab.
    const elsewhere = realm({ local: e.local, adapter: e.adapter });
    await elsewhere.vault.createUser(otherPassword, { iterations: 1000, label: 'Fikcyjne drugie konto', deferServerContact: true, storageMode: 'local' });
    const otherId = elsewhere.vault.getCurrentUser().userId;
    elsewhere.vault.lock('fictional-other-tab-finished');
    expect(e.session.getItem(KEY)).toBe(e.raw);
    const next = coldDocument(e, { userId: e.userId });
    signInReset(next);
    await next.vault.unlockUser(otherId, otherPassword);
    expect(next.store.getItem(KEY)).toBeNull();
    expect(next.session.getItem(SESSION)).not.toBe(e.marker);
    expect(await next.api.read(ticket().id)).toBeNull();
  });

  it('a sign-in whose tab holds no sealed work for that account clears the handoff', async () => {
    const e = await source(), next = coldDocument(e, { userId: 'fictional-other-account' });
    await next.vault.unlockUser(e.userId, password);
    expect(next.store.getItem(KEY)).toBeNull();
    expect(await next.api.read(ticket().id)).toBeNull();
  });

  it.each(['later-user-clear', 'lock', 'second-sign-in', 'guest'])('after the continuing sign-in, %s still clears the handoff', async boundary => {
    const e = await source(), next = coldDocument(e, { userId: e.userId });
    await next.vault.unlockUser(e.userId, password);
    expect(next.store.getItem(KEY)).toBe(e.raw);
    await Promise.resolve();
    if (boundary === 'later-user-clear') expect(next.win.VildaPersistence.dispatchUserStateCleared({ source: 'fictional-clear-patient' })).toBe(true);
    if (boundary === 'lock') next.vault.lock('fictional-lock');
    if (boundary === 'second-sign-in') await next.vault.unlockUser(e.userId, password);
    if (boundary === 'guest') { next.win.VildaAuthUI = { isGuestMode: () => true }; next.doc.dispatchEvent(new CustomEvent('vilda:guest-mode-changed', { detail: { guest: true } })); }
    expect(next.store.getItem(KEY)).toBeNull();
    expect(await next.api.read(ticket().id)).toBeNull();
  });

  it('a page without the sealed tab-work module still clears on a locked boot', async () => {
    const e = await source(), next = coldDocument(e, null);
    expect(next.session.getItem(KEY)).toBeNull(); expect(next.session.getItem(SESSION)).toBeNull();
  });
});
