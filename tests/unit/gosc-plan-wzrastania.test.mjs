import fs from 'node:fs';
import { webcrypto } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { nasluchy } from '../support/powloka-harness.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Tryb gościa po rozdzieleniu wzrastania Free i PRO. Działają produkcyjne
// moduły; atrapy dotyczą tylko magazynu, zdarzeń i logowania. Dane fikcyjne.
const source = file => fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));

function store() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: key => { values.delete(key); },
  };
}

function plan(initial) {
  let mode = initial;
  return { set: next => { mode = next; },
    api: { free: () => mode === 'free', pro: () => mode === 'pro', pending: () => mode === 'pending' } };
}

// Jeden dokument tej samej karty: wspólne sessionStorage i localStorage.
function page(tab, { growth = null, account = null } = {}) {
  const win = nasluchy({ sessionStorage: tab.session, localStorage: tab.local, navigator: {}, crypto: webcrypto,
    location: { pathname: '/index.html' } });
  win.window = win; win.top = win; win.parent = win;
  win.document = nasluchy({ readyState: 'complete', getElementById: () => null,
    querySelector: () => null, querySelectorAll: () => [] });
  win.CustomEvent = class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } };
  if (growth) win.VildaGrowthMode = growth.api;
  if (account) tab.session.setItem('vilda-vault-session-v2', JSON.stringify({ userId: account }));
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return { win, adapter: win.VildaPersistence };
}

const tab = () => ({ session: store(), local: store() });
const examination = { version: 1, sex: 'F', observations: {
  G: null, Th: { stage: 3, observedAtISO: null, ageMonths: 144, source: 'clinician-entry' }, P: null } };
const draft = () => ({ version: 1, name: '', user: { sex: 'F', age: 12, ageMonths: 0, pubertyAssessment: copy(examination) } });
const marker = (t, key) => JSON.parse(t.session.getItem(key))._vildaGrowthPlan;

describe('Jednostki lab. gościa czytają i zapisują szkic Free ze Startu', () => {
  it('strona bez edytora wzrastania i bez konta czyta szkic Free i zachowuje jego znacznik', () => {
    const t = tab(), start = page(t, { growth: plan('free') });
    expect(start.adapter.writeMainSession(draft())).toBe(true);
    expect(start.adapter.writeShared({ _vildaPersist: { byId: { sex: 'F', age: '12' } } }, { force: true })).toBe(true);
    const main = start.adapter.KEYS.MAIN_SESSION;
    expect(marker(t, main)).toBe('guest');

    const lab = page(t);
    expect(lab.win.VildaGrowthMode).toBeUndefined();
    expect(lab.adapter.readMainSession()).toEqual(draft());
    expect(lab.adapter.readSharedPersist().byId).toMatchObject({ sex: 'F', age: '12' });

    const corrected = draft(); corrected.user.pubertyAssessment.observations.Th.stage = 4;
    expect(lab.adapter.writeMainSession(corrected)).toBe(true);
    expect(marker(t, main)).toBe('guest');
    expect(lab.adapter.updateShared(root => { root._vildaPersist.byId.age = '13'; }, { force: true })).toBeTruthy();
    expect(lab.adapter.readSharedPersist().byId.age).toBe('13');
    // Start w tym samym planie widzi korektę z Lab bez konfliktu planu.
    const again = page(t, { growth: plan('free') });
    expect(again.adapter.readMainSession()).toEqual(corrected);
    expect(again.adapter.isGrowthSessionBlocked()).toBe(false);
  });

  it('szkic gościa nie jest szkicem konta Free, a gość czyta też swój szkic ze starszej wersji', () => {
    const t = tab(), start = page(t, { growth: plan('free') });
    expect(start.adapter.writeMainSession(draft())).toBe(true);
    const main = start.adapter.KEYS.MAIN_SESSION, raw = t.session.getItem(main);
    const konto = page(t, { growth: plan('free') });
    konto.win.VildaVault = { getCurrentUser: () => ({ userId: 'fikcyjne-konto' }) };
    expect(konto.adapter.readMainSession()).toBeNull();
    expect(konto.adapter.isGrowthSessionBlocked()).toBe(true);
    expect(konto.adapter.writeMainSession(draft())).toBe(false);
    expect(t.session.getItem(main)).toBe(raw);
    expect(konto.adapter.keptGrowthDraft()).toMatchObject({ from: 'guest', returned: false });

    t.session.setItem(main, raw.replace('"guest"', '"free"'));
    const dawny = page(t, { growth: plan('free') });
    expect(dawny.adapter.readMainSession()).toEqual(draft());
    expect(dawny.adapter.writeMainSession(draft())).toBe(true);
    expect(marker(t, main)).toBe('guest');
  });

  it('szkic PRO i szkic przy sesji konta pozostają niedostępne dla strony bez planu', () => {
    const pro = tab(), editor = page(pro, { growth: plan('pro') });
    editor.win.VildaGrowthHistory = { project: value => value, clean: () => true };
    expect(editor.adapter.writeMainSession(draft())).toBe(true);
    const raw = pro.session.getItem(editor.adapter.KEYS.MAIN_SESSION);
    const lab = page(pro);
    expect(lab.adapter.readMainSession()).toBeNull();
    expect(lab.adapter.writeMainSession(draft())).toBe(false);
    expect(pro.session.getItem(editor.adapter.KEYS.MAIN_SESSION)).toBe(raw);

    const signed = tab(), free = page(signed, { growth: plan('free') });
    expect(free.adapter.writeMainSession(draft())).toBe(true);
    const account = page(signed, { account: 'fictional-account' });
    expect(account.adapter.readMainSession()).toBeNull();
    expect(account.adapter.writeMainSession(draft())).toBe(false);
  });
});

describe('Start gościa po F5 odtwarza ocenę pokwitania po ustaleniu planu', () => {
  function reload(t, growth) {
    const p = page(t, { growth });
    for (const file of ['vilda_dob_age.js', 'vilda_puberty_assessment.js', 'vilda_puberty_assessment_state.js']) {
      new Function('window', 'globalThis', 'document', source(file))(p.win, p.win, p.win.document);
    }
    return { ...p, state: p.win.VildaPubertyAssessmentState };
  }
  function saved() {
    const t = tab();
    expect(page(t, { growth: plan('free') }).adapter.writeMainSession(draft())).toBe(true);
    return t;
  }

  it('migawka startowa powstaje przy pierwszym planie, jeśli szkic się nie zmienił', () => {
    const t = saved(), growth = plan('pending'), p = reload(t, growth);
    expect(p.adapter.readMainSession()).toBeNull();
    growth.set('free');
    p.win.document.dispatchEvent({ type: 'vilda:growth-mode-changed' });
    expect(p.state.restoreSessionIfUninitialized(p.adapter.readMainSession())).toBe(true);
    expect(p.state.capture()).toMatchObject({ present: true, raw: examination });
  });

  it.each(['changed', 'input', 'cleared'])('nie odtwarza po zdarzeniu %s przed ustaleniem planu', kind => {
    const t = saved(), growth = plan('pending'), p = reload(t, growth);
    const key = p.adapter.KEYS.MAIN_SESSION, stored = JSON.parse(t.session.getItem(key));
    if (kind === 'changed') t.session.setItem(key, JSON.stringify({ ...stored, user: { ...stored.user, age: 13 } }));
    if (kind === 'input') p.win.document.dispatchEvent({ type: 'input', isTrusted: true, target: { id: 'height' } });
    if (kind === 'cleared') p.win.document.dispatchEvent({ type: 'vilda:user-state-cleared' });
    growth.set('free');
    p.win.document.dispatchEvent({ type: 'vilda:growth-mode-changed' });
    expect(p.state.restoreSessionIfUninitialized(p.adapter.readMainSession())).toBe(false);
    expect(p.state.capture().present).toBe(false);
  });
});

describe('Wybór gościa po starcie strony nie blokuje kolejnych zapisów sesji', () => {
  // Ekran logowania Startu: sejf zablokowany, rozruch zakończony, plan nieustalony.
  function start() {
    const doc = nasluchy({ readyState: 'complete', getElementById: id => id === 'intakePal' ? { value: '' } : null,
      querySelector: () => null, querySelectorAll: () => [] });
    const frames = [], writes = [], growth = plan('pending');
    let session = { version: 1, name: '', user: { sex: 'M', age: 11, weight: 30 } };
    const win = nasluchy({ document: doc, location: { pathname: '/index.html' },
      sessionStorage: store(), localStorage: store(),
      requestAnimationFrame: callback => frames.push(callback), cancelAnimationFrame() {},
      setTimeout: () => 0, clearTimeout() {},
      Event: class { constructor(type) { this.type = type; } },
      CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
      VildaVault: { isUnlocked: () => false, onUnlock() {}, onLock() {} },
      VildaAuthUI: { isBootReady: () => true, isGuestMode: () => false },
      VildaGrowthMode: growth.api,
      VildaPersistence: {
        KEYS: { MAIN_SESSION: 'vildaMainSessionV1' }, getStorage: () => ({}), getTabId: () => 'fictional-tab',
        readRaw: (_type, key) => key === 'vildaMainSessionV1' && session ? JSON.stringify(session) : null,
        readMainSession: () => growth.api.pending() ? null : session && copy(session),
        writeMainSession: value => { writes.push(copy(value)); session = copy(value); return true; },
        clearMainSession: () => { session = null; return true; },
      },
    });
    new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source('vilda_data_import_export.js'))(win, win, win.setTimeout, win.clearTimeout);
    const form = { weight: 40 };
    win.VildaDataImportExport.initMainSessionPersistence({
      vildaAppOnReady: (_name, callback) => callback(),
      anyDataEntered: () => false,
      collectUserData: () => ({ version: 1, name: '', user: { sex: 'F', age: 12, weight: form.weight } }),
      applyLoadedData: () => true,
    });
    const frame = () => { while (frames.length) frames.shift()(); };
    frame(); frame();
    // Każdy zapis po kolejnej zmianie formularza.
    const save = () => { form.weight += 1; return win.vildaSession.saveNow({ force: true }); };
    return { win, doc, growth, writes, frame, save, session: () => session, api: win.VildaDataImportExport };
  }
  function guest(h) {
    // „Korzystaj bez logowania” czyści dane karty, potem ustala plan Free.
    h.win.VildaPersistence.clearMainSession();
    h.win.dispatchEvent({ type: 'vilda:user-state-cleared' });
    h.growth.set('free');
    h.doc.dispatchEvent({ type: 'vilda:growth-mode-changed' });
    h.frame();
  }

  it('po wyborze gościa każdy kolejny zapis sesji trafia do magazynu', () => {
    const h = start();
    expect(h.api.isMainSessionRestorePending()).toBe(true);
    guest(h);
    expect(h.api.isMainSessionRestorePending()).toBe(false);
    expect(h.save()).toBe(true);
    expect(h.save()).toBe(true);
    expect(h.session().user.weight).toBe(42);
  });

  it('jawne wyczyszczenie sesji przed ustaleniem planu też kończy blokadę', () => {
    const h = start();
    h.win.vildaSession.clear();
    h.growth.set('free');
    h.doc.dispatchEvent({ type: 'vilda:growth-mode-changed' });
    expect(h.save()).toBe(true);
    expect(h.save()).toBe(true);
    expect(h.session().user.weight).toBe(42);
  });

  it('czyszczenie, które zostawia zapisany szkic, nadal go chroni przed nadpisaniem', () => {
    const h = start(), before = h.session();
    h.win.dispatchEvent({ type: 'vilda:user-state-cleared' });
    h.growth.set('free');
    h.doc.dispatchEvent({ type: 'vilda:growth-mode-changed' });
    expect(h.save()).toBe(false);
    expect(h.session()).toEqual(before);
    expect(h.writes).toEqual([]);
  });
});

describe('Ramka uruchomiona przed wyborem gościa w powłoce', () => {
  function pane({ unlocked = false, top = {}, token = false } = {}) {
    const scripts = [], modes = [];
    const markerTemplate = {
      dataset: { src: 'growth-basic-module.js?v=1' },
      content: { firstElementChild: { cloneNode: () => ({ remove: vi.fn() }) } },
      after: vi.fn(),
    };
    const doc = Object.assign(new EventTarget(), {
      getElementById: id => id === 'vildaGrowthFree' ? markerTemplate : null,
      createElement: () => ({ remove: vi.fn() }), head: { appendChild: node => scripts.push(node) },
    });
    const store = new Map(token ? [['vilda-pro-token-v1:fictional-account', 'fictional-unverified']] : []);
    const win = Object.assign(new EventTarget(), {
      document: doc, crypto: webcrypto, atob, btoa, top, repositionSingleColumnResults: vi.fn(),
      setTimeout: vi.fn(() => 7), clearTimeout: vi.fn(), fetch: vi.fn(),
      localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
        get length() { return store.size; }, key: () => null },
      // Własna flaga ramki ustalona przy jej starcie: nie gość.
      VildaAuthUI: { isGuestMode: () => false, isBootReady: () => true },
      VildaVault: { isUnlocked: () => unlocked, getCurrentUser: () => unlocked ? { userId: 'fictional-account' } : null,
        captureSyncOperationSession: () => 1, assertSyncOperationSession: () => true, onLock() {}, onUnlock() {} },
      VildaSyncIntegration: { serverContactAllowed: () => false },
    });
    doc.addEventListener('vilda:growth-mode-changed', event => modes.push(event.detail.mode));
    new Function('window', source('vilda_pro_access.js'))(win);
    const run = script => {
      doc.currentScript = script;
      new Function('window', 'document', source('growth-basic-module.js'))(win, doc);
      doc.currentScript = null;
    };
    return { win, top, api: win.VildaGrowthMode, scripts, modes, run };
  }
  const guestChosen = p => {
    p.top.VildaGuestMode = true;
    p.win.dispatchEvent(Object.assign(new Event('storage'), { key: 'VildaGuestMode' }));
  };

  it('po wyborze gościa w powłoce otwiera obliczenia Free', () => {
    const p = pane();
    expect(p.api.pending()).toBe(true);
    guestChosen(p);
    expect(p.scripts).toHaveLength(1);
    p.run(p.scripts[0]);
    expect(p.api.free()).toBe(true);
    expect(p.modes.at(-1)).toBe('free');
  });

  it('po wyjściu powłoki z trybu gościa ramka znów czeka na plan', () => {
    const p = pane();
    guestChosen(p);
    p.run(p.scripts[0]);
    expect(p.api.free()).toBe(true);
    p.top.VildaGuestMode = false;
    expect(p.api.pending()).toBe(true);
    p.win.dispatchEvent(Object.assign(new Event('storage'), { key: 'VildaGuestMode' }));
    expect(p.api.free()).toBe(false);
    expect(p.modes.at(-1)).toBe('pending');
  });

  it('bez wyboru gościa w powłoce ramka z zablokowanym sejfem nadal czeka', () => {
    const p = pane();
    p.win.dispatchEvent(Object.assign(new Event('storage'), { key: 'VildaGuestMode' }));
    expect(p.api.pending()).toBe(true);
    expect(p.scripts).toEqual([]);
  });

  it('ramka z odblokowanym kontem i niepotwierdzonym PRO nie przechodzi na Free gościa powłoki', () => {
    const p = pane({ unlocked: true, token: true });
    guestChosen(p);
    expect(p.api.pending()).toBe(true);
    expect(p.scripts).toEqual([]);
  });
});
