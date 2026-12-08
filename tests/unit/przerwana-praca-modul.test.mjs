import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PRZERWANA-PRACA: prawdziwy vilda_przerwana_praca.js w atrapie okna aplikacji z ekranu
// początkowego (sejf, adapter, magazyny, minimalny DOM i sztuczny zegar). Sprawdza cykl życia
// pytania po zalogowaniu, którego test e2e nie dotknie w rozsądnym czasie: czyje koperty usuwa
// wylogowanie, flaga przywracania po nieudanej próbie i czekanie dłuższe niż 120 s.
// Wszystkie dane są fikcyjne; „szyfrowanie” atrapy sejfu to tylko JSON.

const PREFIX = 'vilda-przerwana-praca-v1::';
const REKORD = 'vilda-vault-session-v2';
const NOW = new Date('2026-12-02T10:00:00.000Z');

function magazyn() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    klucze: () => [...m.keys()],
  };
}

class Element {
  constructor(tag, doc) {
    Object.assign(this, { tagName: tag.toUpperCase(), ownerDocument: doc, children: [], parentNode: null, atrybuty: {},
      className: '', textContent: '', hidden: false, disabled: false, sluchacze: {} });
  }
  get classList() {
    const el = this, lista = () => el.className.split(/\s+/).filter(Boolean);
    return {
      add: (...c) => { el.className = [...new Set([...lista(), ...c])].join(' '); },
      remove: (...c) => { el.className = lista().filter(x => !c.includes(x)).join(' '); },
      contains: c => lista().includes(c),
    };
  }
  setAttribute(k, v) { this.atrybuty[k] = String(v); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return k in this.atrybuty ? this.atrybuty[k] : null; }
  removeAttribute(k) { delete this.atrybuty[k]; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
  addEventListener(t, f) { (this.sluchacze[t] ||= []).push(f); }
  removeEventListener(t, f) { this.sluchacze[t] = (this.sluchacze[t] || []).filter(x => x !== f); }
  click() { if (!this.disabled) for (const f of this.sluchacze.click || []) f({ type: 'click' }); }
  focus() { this.ownerDocument.activeElement = this; }
  getClientRects() { return this.ownerDocument.body.contains(this) ? [{}] : []; }
  potomkowie() { const out = []; const idz = e => e.children.forEach(c => { out.push(c); idz(c); }); idz(this); return out; }
  matches(sel) {
    if (sel.startsWith('#')) return this.id === sel.slice(1);
    const attr = /^\[([\w-]+)="([^"]*)"\]$/.exec(sel);
    if (attr) return this.getAttribute(attr[1]) === attr[2];
    if (sel.startsWith('.')) return sel.slice(1).split('.').every(c => this.classList.contains(c));
    return this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) { const czesci = sel.split(',').map(s => s.trim()); return this.potomkowie().filter(e => czesci.some(p => e.matches(p))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function dokument() {
  const doc = { readyState: 'complete', visibilityState: 'visible', hidden: false, activeElement: null, sluchacze: {} };
  doc.documentElement = new Element('html', doc);
  doc.body = new Element('body', doc);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = tag => new Element(tag, doc);
  doc.addEventListener = (t, f) => { (doc.sluchacze[t] ||= []).push(f); };
  doc.removeEventListener = (t, f) => { doc.sluchacze[t] = (doc.sluchacze[t] || []).filter(x => x !== f); };
  doc.querySelectorAll = sel => doc.documentElement.querySelectorAll(sel);
  doc.querySelector = sel => doc.documentElement.querySelector(sel);
  return doc;
}

function atrapa() {
  const ls = magazyn(), ss = magazyn(), doc = dokument();
  const sluchaczeOdbl = [], sluchaczeBlok = [];
  const pacjenci = new Map([['fikcyjny-p1', { patientId: 'fikcyjny-p1', header: { firstName: 'Antoni', lastName: 'Fikcyjny' } }]]);
  const sejf = { konto: null, chmura: false };
  const vault = {
    onUnlock: f => sluchaczeOdbl.push(f),
    onLock: f => sluchaczeBlok.push(f),
    isUnlocked: () => !!sejf.konto,
    isCloudOnlyMode: () => sejf.chmura,
    isEphemeralMode: () => false,
    getCurrentUser: () => (sejf.konto ? { userId: sejf.konto } : null),
    encryptPayloadForCurrentUser: async obj => ({ iv: 'iv', data: JSON.stringify({ konto: sejf.konto, obj }) }),
    decryptPayloadForCurrentUser: async (iv, data) => {
      const p = JSON.parse(data);
      if (p.konto !== sejf.konto) throw new Error('inne konto');
      return p.obj;
    },
    captureSyncOperationSession: () => ({}),
    assertSyncOperationSession: () => {},
    getPatient: async id => pacjenci.get(id) || null,
    getCurrentStorageModeSync: () => 'local',
  };
  const win = {
    localStorage: ls, sessionStorage: ss, document: doc, frames: { length: 0 },
    VildaVault: vault,
    VildaPersistence: {
      TAB_WORK_KEYS: { session: ['vildaCurrentPatientId'], scoped: ['wagaiwzrost_shared_user_data_v1'], purgeOnly: [] },
      DRAFT_KEYS: { envelopePrefix: PREFIX, restoreKey: 'vilda-przerwana-praca-odtworz-v1', contextKey: 'vilda-przerwana-praca-kontekst-v1',
        sessionRecordKey: REKORD, restoreMaxAgeMs: 120000 },
      getTabId: () => 'karta-teraz', isIosStandalonePwa: () => true,
      patientScopedStorageType: () => (sejf.chmura ? 'session' : 'local'), isMemoryPersistenceActive: () => false,
    },
    addEventListener() {}, removeEventListener() {},
    setTimeout: (f, t) => setTimeout(f, t), clearTimeout: id => clearTimeout(id),
    setInterval: (f, t) => setInterval(f, t), clearInterval: id => clearInterval(id),
    location: { pathname: '/app.html', search: '', hash: '#/start', reload: vi.fn() },
    history: { replaceState: vi.fn() },
  };
  win.self = win; win.top = win; win.window = win;

  async function koperta(konto, karta, { pacjent = 'fikcyjny-p1' } = {}) {
    const tresc = { namespace: 'vilda-przerwana-praca', version: 1, accountId: konto, patientId: pacjent, storageMode: 'local',
      clinicalDateISO: null, session: { vildaCurrentPatientId: pacjent }, scoped: {}, intent: null };
    const zapisano = new Date(Date.now() - 60_000).toISOString();
    const e = { v: 1, userId: konto, sourceTabId: karta, capturedAtISO: zapisano,
      expiresAtISO: new Date(Date.now() + 3600_000).toISOString(), iv: 'iv',
      data: JSON.stringify({ konto, obj: { capturedAtISO: zapisano, ...tresc } }) };
    ls.setItem(PREFIX + konto + '::' + karta, JSON.stringify(e));
  }
  function zaloguj(konto, { chmura = false } = {}) {
    sejf.konto = konto; sejf.chmura = chmura;
    ss.setItem(REKORD, JSON.stringify({ v: 2, userId: konto, expiresAtISO: new Date(Date.now() + 3600_000).toISOString() }));
    sluchaczeOdbl.forEach(f => f({ userId: konto, trigger: 'login' }));
  }
  function zablokuj(powod) {
    sejf.konto = null; sejf.chmura = false;
    ss.removeItem(REKORD);
    sluchaczeBlok.forEach(f => f(powod));
  }
  const koperty = konto => ls.klucze().filter(k => k.startsWith(PREFIX + konto + '::'));
  const okno = () => doc.body.querySelector('.vilda-auth-overlay-sheet');
  const przycisk = tekst => okno()?.querySelectorAll('button').find(b => b.textContent === tekst) || null;
  return { win, ls, ss, pacjenci, koperta, zaloguj, zablokuj, koperty, okno, przycisk };
}

function zaladuj(a) {
  loadBrowserScript('vilda_przerwana_praca.js', a.win);
  return a.win.VildaPrzerwanaPraca;
}

afterEach(() => { vi.useRealTimers(); });

describe('P-PRZERWANA-PRACA: moduł pytania po zalogowaniu (atrapa okna)', () => {
  it('kontrola: pytanie pokazuje się po zalogowaniu tego konta; jego „Wyloguj się” usuwa koperty konta', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    await a.koperta('konto-a', 'karta-dawna');
    const api = zaladuj(a);
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(1000);
    expect(a.okno()).not.toBeNull();
    expect(a.okno().textContent + a.okno().potomkowie().map(e => e.textContent).join(' ')).toContain('Antoni Fikcyjny');
    expect(api.czyAktywne()).toBe(true);
    a.zablokuj('manual');
    expect(a.okno()).toBeNull();
    expect(a.koperty('konto-a')).toEqual([]);
  });

  it('„Wyloguj się — ustawię hasło później” (blokada "user") też usuwa wszystkie koperty konta', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    await a.koperta('konto-a', 'karta-dawna');
    await a.koperta('konto-b', 'karta-innego');
    zaladuj(a);
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(1000);
    expect(a.okno()).not.toBeNull();
    a.zablokuj('user');
    expect(a.okno()).toBeNull();
    expect(a.koperty('konto-a')).toEqual([]);
    expect(a.koperty('konto-b')).toHaveLength(1);
  });

  it('wylogowanie sesji bez kopert (tylko w chmurze) po blokadzie konta A nie usuwa kopert A', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    await a.koperta('konto-a', 'karta-dawna');
    zaladuj(a);
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(1000);
    a.zablokuj('idle');
    expect(a.koperty('konto-a')).toHaveLength(1);
    // Inna osoba loguje się na tej samej stronie kontem w trybie „tylko w chmurze” i wylogowuje.
    a.zaloguj('konto-b', { chmura: true });
    await vi.advanceTimersByTimeAsync(1000);
    a.zablokuj('manual');
    expect(a.koperty('konto-a')).toHaveLength(1);
    // Kopia czeka na A.
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(1000);
    expect(a.okno()).not.toBeNull();
  });

  it('nieudane „Przywróć” (pacjent usunięty w trakcie pytania) nie zostawia flagi przywracania', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    await a.koperta('konto-a', 'karta-dawna');
    const api = zaladuj(a);
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(1000);
    expect(a.okno()).not.toBeNull();
    a.pacjenci.delete('fikcyjny-p1');
    a.przycisk('Przywróć').click();
    await vi.advanceTimersByTimeAsync(100);
    expect(a.okno().querySelector('.vilda-przerwana-praca-blad').hidden).toBe(false);
    expect(api.stan().przywracanie).toBe(false);
    expect(a.win.location.reload).not.toHaveBeenCalled();
    a.przycisk('Odrzuć').click();
    expect(a.okno()).toBeNull();
    expect(api.czyAktywne()).toBe(false);
    expect(a.koperty('konto-a')).toEqual([]);
  });

  it('pytanie czeka dłużej niż 120 s, gdy lekarz otworzył kartę przed pytaniem, i pokazuje się po jej zamknięciu', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    await a.koperta('konto-a', 'karta-dawna');
    zaladuj(a);
    a.ss.setItem('vildaCurrentPatientId', 'fikcyjny-p2');
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(150_000);
    expect(a.okno()).toBeNull();
    a.ss.removeItem('vildaCurrentPatientId');
    await vi.advanceTimersByTimeAsync(3000);
    expect(a.okno()).not.toBeNull();
  });

  it('po 120 s bez kopert innej karty czekanie się kończy (bez stałego odpytywania)', async () => {
    vi.useFakeTimers({ now: NOW });
    const a = atrapa();
    zaladuj(a);
    a.ss.setItem('vildaCurrentPatientId', 'fikcyjny-p2');
    a.zaloguj('konto-a');
    await vi.advanceTimersByTimeAsync(125_000);
    const przed = vi.getTimerCount();
    await vi.advanceTimersByTimeAsync(10_000);
    // Zostaje tylko stały odstęp zapisu (setInterval); pętla pytania nie planuje kolejnych sprawdzeń.
    expect(vi.getTimerCount()).toBeLessThanOrEqual(przed);
    expect(vi.getTimerCount()).toBe(1);
    a.ss.removeItem('vildaCurrentPatientId');
    await a.koperta('konto-a', 'karta-dawna');
    await vi.advanceTimersByTimeAsync(5000);
    expect(a.okno()).toBeNull();
  });
});


it('cofa częściowy zapis roboczy i ponawia odtworzenie z tej samej koperty', async () => {
  const a = atrapa(), p = a.win.VildaPersistence, vault = a.win.VildaVault;
  const restoredEvent = vi.fn();
  a.win.CustomEvent = globalThis.CustomEvent;
  a.win.document.dispatchEvent = restoredEvent;
  const key = 'vilda-cold-tab-work-v1', tabId = p.getTabId(), userId = 'fikcyjny-lekarz';
  const patientId = 'fikcyjny-p1', expires = Date.now() + 60000;
  p.COLD_WORK_KEYS = {markers:['vildaCurrentPatientId','vildaLoadChoiceV1'], forms:['vildaMainSessionV1']};
  p.getStorage = scope => scope === 'patient-scoped' ? a.ls : a.ss;
  a.zaloguj(userId);
  const saved = {vildaCurrentPatientId:patientId, vildaLoadChoiceV1:'restore', vildaMainSessionV1:'fikcyjna sesja'};
  const box = await vault.encryptPayloadForCurrentUser({namespace:key, version:1, userId, tabId, expires, mode:'local', session:saved, scoped:{}});
  const raw = JSON.stringify({v:1, userId, tabId, expiresAtISO:new Date(expires).toISOString(), ...box});
  a.ss.setItem(key, raw);
  a.ss.setItem('vildaLoadChoiceV1', 'new');
  zaladuj(a);
  const set = a.ss.setItem;
  a.ss.setItem = (name, value) => {
    if (name === 'vildaMainSessionV1') throw new Error('Fikcyjny brak miejsca');
    set(name, value);
  };
  expect(await a.win.VildaPrzerwanaPraca.restoreTabAfterUnlock()).toBe(false);
  expect(a.ss.getItem('vildaCurrentPatientId')).toBeNull();
  expect(a.ss.getItem('vildaLoadChoiceV1')).toBe('new');
  expect(a.ss.getItem(key)).toBe(raw);
  expect(restoredEvent).not.toHaveBeenCalled();
  a.ss.setItem = set;
  expect(await a.win.VildaPrzerwanaPraca.restoreTabAfterUnlock()).toBe(true);
  expect(restoredEvent).toHaveBeenCalledOnce();
  for (const [name, value] of Object.entries(saved)) expect(a.ss.getItem(name)).toBe(value);
});

it('potwierdza tylko odtworzony formularz, żywy dokument i nieprzerwaną sesję właściciela', async () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), { VildaPersistence: p, VildaVault: vault, document: doc } = a.win;
  const key = 'vilda-cold-tab-work-v1', userId = 'fikcyjny-lekarz', tabId = p.getTabId();
  const record = { version: 1, timestampISO: new Date(NOW).toISOString(), visit: { visitId: 'fikcyjna-wizyta' } };
  const expires = NOW.getTime() + 60000;
  doc.defaultView = a.win;
  doc.dispatchEvent = vi.fn();
  a.win.CustomEvent = globalThis.CustomEvent;
  vault.isUnlockSettled = vault.isUnlocked;
  p.COLD_WORK_KEYS = { markers: [], forms: ['vildaMainSessionV1'] };
  p.getStorage = () => a.ss;
  p.KEYS = { MAIN_SESSION: 'vildaMainSessionV1' };
  a.zaloguj(userId);
  const box = await vault.encryptPayloadForCurrentUser({ namespace: key, version: 1, userId, tabId,
    expires, mode: 'local', session: { vildaMainSessionV1: JSON.stringify(record) }, scoped: {} });
  a.ss.setItem(key, JSON.stringify({ v: 1, userId, tabId, expiresAtISO: new Date(expires).toISOString(), ...box }));
  zaladuj(a);
  const module = a.win.VildaPrzerwanaPraca;
  expect(module.matchesRestoredMainSession(doc, record)).toBe(false);
  expect(await module.restoreTabAfterUnlock()).toBe(true);
  expect(module.matchesRestoredMainSession(doc, record)).toBe(true);
  expect(module.matchesRestoredMainSession({}, record)).toBe(false);
  expect(module.matchesRestoredMainSession(doc, { ...record, visit: { visitId: 'inna-wizyta' } })).toBe(false);
  expect(module.matchesRestoredMainSession(doc, { ...record, timestampISO: 'inny-czas' })).toBe(false);
  vault.assertSyncOperationSession = () => { throw new Error('Fikcyjne zakończenie sesji'); };
  expect(module.matchesRestoredMainSession(doc, record)).toBe(false);
  vault.assertSyncOperationSession = () => {};
  vi.setSystemTime(NOW.getTime() + 120001);
  expect(module.matchesRestoredMainSession(doc, record)).toBe(false);
});

it('utrwala lokalny formularz po zatwierdzeniu pola pomiaru przez odblokowanego użytkownika', () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), doc = a.win.document, saveNow = vi.fn();
  a.win.VildaPersistence.COLD_WORK_KEYS = { markers: [], forms: [] };
  a.win.vildaSession = { saveNow };
  const fullForm = doc.createElement('div');
  fullForm.id = 'advMeasurements';
  doc.body.appendChild(fullForm);
  doc.getElementById = id => doc.body.querySelector('#' + id);
  zaladuj(a);
  function change(id, isTrusted) {
    const event = { isTrusted, target: { matches: selectors => selectors.split(', ').includes('#' + id) } };
    for (const callback of doc.sluchacze.change) callback(event);
  }
  change('weight', true);
  a.zaloguj('fikcyjny-lekarz');
  change('weight', false);
  change('unrelated', true);
  expect(saveNow).not.toHaveBeenCalled();
  change('height', true);
  expect(saveNow).toHaveBeenCalledOnce();
  a.zablokuj('manual');
  change('dobInput', true);
  expect(saveNow).toHaveBeenCalledOnce();
});

it('nawigacja czeka na najnowszy zaszyfrowany szkic i odmawia przy błędzie zapisu lub zmianie konta', async () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), p = a.win.VildaPersistence, vault = a.win.VildaVault;
  const key = 'vilda-cold-tab-work-v1';
  let ticket = 'pierwsza-rezerwacja';
  p.COLD_WORK_KEYS = {markers:['vilda:ui-intent:docpro-visit:v1'], forms:[]};
  p.readColdTabWork = () => ({session:{'vilda:ui-intent:docpro-visit:v1':ticket}, scoped:{}});
  a.zaloguj('fikcyjny-lekarz');
  const api = zaladuj(a), encrypt = vault.encryptPayloadForCurrentUser;
  const started = Promise.withResolvers(), gate = Promise.withResolvers();
  vault.encryptPayloadForCurrentUser = async payload => {
    started.resolve();
    await gate.promise;
    return encrypt(payload);
  };
  api.tabWorkWritten();
  await started.promise;
  ticket = 'rezerwacja-po-edycji';
  api.tabWorkWritten();
  const sameOwner = () => vault.getCurrentUser()?.userId === 'fikcyjny-lekarz';
  const ready = api.sealTabBeforeNavigation(sameOwner);
  expect(a.ss.getItem(key)).toBeNull();
  gate.resolve();
  expect(await ready).toBe(true);
  const committed = a.ss.getItem(key), box = JSON.parse(committed);
  const payload = await vault.decryptPayloadForCurrentUser(box.iv, box.data);
  expect(payload.session['vilda:ui-intent:docpro-visit:v1']).toBe(ticket);

  const set = a.ss.setItem;
  a.ss.setItem = (name, value) => {
    if (name === key) throw new Error('Fikcyjny brak miejsca');
    set(name, value);
  };
  expect(await api.sealTabBeforeNavigation(sameOwner)).toBe(false);
  expect(a.ss.getItem(key)).toBe(committed);
  a.ss.setItem = set;
  const lastGate = Promise.withResolvers();
  vault.encryptPayloadForCurrentUser = async payload => { await lastGate.promise; return encrypt(payload); };
  const stale = api.sealTabBeforeNavigation(sameOwner);
  a.zablokuj('user');
  a.zaloguj('inny-fikcyjny-lekarz');
  lastGate.resolve();
  expect(await stale).toBe(false);
  expect(a.ss.getItem(key)).toBeNull();
});


it('potwierdzony zapis utrwala ostatnią zmianę pola przed opóźnionym autosave tej wizyty', async () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), p = a.win.VildaPersistence, vault = a.win.VildaVault;
  const key = 'vilda-cold-tab-work-v1';
  let main = 150;
  p.COLD_WORK_KEYS = { markers: [], forms: ['vildaMainSessionV1'] };
  p.readColdTabWork = () => ({ session: { vildaMainSessionV1: String(main) }, scoped: {} });
  const saveNow = vi.fn(() => { main = 151; return true; });
  a.win.vildaSession = { saveNow };
  const api = zaladuj(a), sameOwner = () => vault.getCurrentUser()?.userId === 'fikcyjny-lekarz';
  expect(await api.sealAfterPatientSave(sameOwner)).toBe(false);
  a.zaloguj('fikcyjny-lekarz');
  expect(await api.sealAfterPatientSave(() => false)).toBe(false);
  expect(saveNow).not.toHaveBeenCalled();
  expect(await api.sealAfterPatientSave(sameOwner)).toBe(true);
  expect(saveNow).toHaveBeenCalledOnce();
  const box = JSON.parse(a.ss.getItem(key));
  const saved = await vault.decryptPayloadForCurrentUser(box.iv, box.data);
  expect(saved.session.vildaMainSessionV1).toBe('151');
});

it('wyczyszczenie formularza usuwa od razu zapieczętowaną kopię karty; zapis sprzed wyczyszczenia jej nie wskrzesza', async () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), p = a.win.VildaPersistence, vault = a.win.VildaVault;
  const key = 'vilda-cold-tab-work-v1', sluchacze = {};
  a.win.addEventListener = (t, f) => { (sluchacze[t] ||= []).push(f); };
  const wyczysc = () => (sluchacze['vilda:user-state-cleared'] || []).forEach(f => f({}));
  let pacjent = 'fikcyjny-p1';
  p.COLD_WORK_KEYS = { markers: ['vildaCurrentPatientId'], forms: [] };
  p.readColdTabWork = () => ({ session: { vildaCurrentPatientId: pacjent }, scoped: {} });
  a.zaloguj('fikcyjny-lekarz');
  const api = zaladuj(a);
  const sameOwner = () => vault.getCurrentUser()?.userId === 'fikcyjny-lekarz';
  const odczyt = async () => {
    const box = JSON.parse(a.ss.getItem(key));
    return (await vault.decryptPayloadForCurrentUser(box.iv, box.data)).session.vildaCurrentPatientId ?? null;
  };
  expect(await api.sealTabBeforeNavigation(sameOwner)).toBe(true);
  expect(await odczyt()).toBe('fikcyjny-p1');

  // Szyfrowanie rozpoczęte przed wyczyszczeniem kończy się po nim i nie zapisuje kopii.
  const encrypt = vault.encryptPayloadForCurrentUser, gate = Promise.withResolvers(), started = Promise.withResolvers();
  vault.encryptPayloadForCurrentUser = async payload => { started.resolve(); await gate.promise; return encrypt(payload); };
  pacjent = 'fikcyjny-p1-zmieniony';
  api.tabWorkWritten();
  await started.promise;
  pacjent = null;
  wyczysc();
  expect(a.ss.getItem(key)).toBeNull();
  gate.resolve();
  vault.encryptPayloadForCurrentUser = encrypt;
  expect(await api.sealTabBeforeNavigation(sameOwner)).toBe(true);
  expect(await odczyt()).toBeNull();
});

it('kopia karty czekająca na odtworzenie po zalogowaniu nie znika przy czyszczeniu formularza przy logowaniu', async () => {
  vi.useFakeTimers({ now: NOW });
  const a = atrapa(), p = a.win.VildaPersistence;
  const key = 'vilda-cold-tab-work-v1', sluchacze = {};
  a.win.addEventListener = (t, f) => { (sluchacze[t] ||= []).push(f); };
  p.COLD_WORK_KEYS = { markers: ['vildaCurrentPatientId'], forms: [] };
  p.readColdTabWork = () => ({ session: { vildaCurrentPatientId: null }, scoped: {} });
  const czekajaca = JSON.stringify({ v: 1, userId: 'fikcyjny-lekarz', tabId: 'karta-teraz',
    expiresAtISO: new Date(NOW.getTime() + 600000).toISOString(), iv: 'iv', data: '{}' });
  a.ss.setItem(key, czekajaca);
  a.zaloguj('fikcyjny-lekarz');
  zaladuj(a);
  (sluchacze['vilda:user-state-cleared'] || []).forEach(f => f({}));
  expect(a.ss.getItem(key)).toBe(czekajaca);
});
