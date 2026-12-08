import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

// #1217: zapamiętany wybór przelicznika jednostek po zalogowaniu w zimnym dokumencie. Prawdziwe
// vilda_persistence_adapter.js, vilda_przerwana_praca.js i funkcje qa / vildaTabPeers z vilda_auth_ui.js
// w atrapie okna; konta, karta i wartości są FIKCYJNE, „szyfrowanie” atrapy sejfu nie występuje (koperta
// nie jest otwierana).
//
// 1. VildaPrzerwanaPraca.continuesTabWork(userId) — tylko odczyt: czy to logowanie kontynuuje zapieczętowaną
//    pracę tej karty (koperta vilda-cold-tab-work-v1 tego konta i tej karty, przed terminem, w sesji, której
//    praca karty jest pieczętowana). Nic nie odszyfrowuje i niczego nie zużywa.
// 2. Reset sesji przy świeżym logowaniu (qa('fresh-login')): kontynuacja tego samego konta zachowuje
//    LAB_CONV_SUBSTANCE i LAB_CONV_UNIT:* (także za pełnym resetem formularza); logowanie bez kontynuacji je
//    czyści, a w powłoce aplikacji ten sam reset obejmuje też ramkę przelicznika tej karty.

const NOW = new Date('2026-12-08T10:00:00.000Z');
const KOPERTA = 'vilda-cold-tab-work-v1';
const KARTA = 'vildaTabIdV1';
const LAB = {
  LAB_CONV_SUBSTANCE: 'cortisol',
  'LAB_CONV_UNIT:cortisol': 'FICTIONAL-UNIT-NMOL',
  'LAB_CONV_UNIT:target:cortisol': 'FICTIONAL-UNIT-UMOL',
};
const authSource = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');

afterEach(() => { vi.useRealTimers(); });

function magazyn() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem: k => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: k => { m.delete(String(k)); },
    clear: () => { throw new Error('Reset nie czyści całego magazynu'); },
  };
}

// Okno jednego dokumentu karty: własne zdarzenia, wspólne magazyny karty.
function okno({ local = magazyn(), session = magazyn() } = {}) {
  const sluchacze = {};
  const win = {
    localStorage: local, sessionStorage: session, navigator: {}, name: '', frames: { length: 0 },
    zdarzenia: [],
    addEventListener: (typ, fn) => { (sluchacze[typ] ||= []).push(fn); },
    removeEventListener: (typ, fn) => { sluchacze[typ] = (sluchacze[typ] || []).filter(f => f !== fn); },
    dispatchEvent: event => { win.zdarzenia.push(event); (sluchacze[event.type] || []).forEach(fn => fn(event)); return true; },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    setTimeout: (f, t) => setTimeout(f, t), clearTimeout: id => clearTimeout(id),
    setInterval: () => 0, clearInterval() {},
    location: { pathname: '/app.html', search: '', hash: '' },
  };
  win.document = { readyState: 'complete', addEventListener() {}, removeEventListener() {},
    getElementById: () => null, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
  win.window = win; win.self = win; win.top = win;
  return win;
}

// Atrapa sejfu: zalogowane konto i tryb sesji jednorazowej; odszyfrowanie jest zakazane.
function sejf(win, { konto = null, jednorazowa = false } = {}) {
  const stan = { konto, jednorazowa };
  win.VildaVault = {
    onUnlock() {}, onLock() {},
    isUnlocked: () => !!stan.konto,
    isUnlockSettled: () => true,
    isEphemeralMode: () => stan.jednorazowa,
    isCloudOnlyMode: () => false,
    getCurrentUser: () => (stan.konto ? { userId: stan.konto } : null),
    decryptPayloadForCurrentUser: vi.fn(async () => { throw new Error('continuesTabWork nie odszyfrowuje koperty'); }),
    encryptPayloadForCurrentUser: vi.fn(async () => { throw new Error('test nie pieczętuje pracy karty'); }),
    captureSyncOperationSession: () => ({}),
    assertSyncOperationSession: () => {},
    getCurrentStorageModeSync: () => 'local',
  };
  return stan;
}

function koperta(win, { userId = 'konto-a', tabId, ttlMs = 60_000 } = {}) {
  const row = JSON.stringify({ v: 1, userId, tabId: tabId ?? win.VildaPersistence.getTabId(),
    expiresAtISO: new Date(Date.now() + ttlMs).toISOString(), iv: 'FICTIONAL-IV', data: 'FICTIONAL-SEALED' });
  win.sessionStorage.setItem(KOPERTA, row);
  return row;
}

function modul(opcje = {}) {
  vi.useFakeTimers({ now: NOW });
  const win = okno();
  win.sessionStorage.setItem(KARTA, 'karta-fikcyjna');
  loadBrowserScript('vilda_persistence_adapter.js', win);
  const stan = sejf(win, opcje);
  loadBrowserScript('vilda_przerwana_praca.js', win);
  return { win, stan, api: win.VildaPrzerwanaPraca };
}

describe('VildaPrzerwanaPraca.continuesTabWork', () => {
  it('true dla koperty tego konta i tej karty przed terminem; niczego nie odszyfrowuje ani nie zużywa', () => {
    const { win, api } = modul({ konto: 'konto-a' });
    const row = koperta(win);
    const przed = JSON.stringify([...Array(win.sessionStorage.length)].map((_, i) => win.sessionStorage.key(i)));
    expect(api.continuesTabWork('konto-a')).toBe(true);
    expect(api.continuesTabWork('konto-a')).toBe(true);
    expect(win.sessionStorage.getItem(KOPERTA)).toBe(row);
    expect(JSON.stringify([...Array(win.sessionStorage.length)].map((_, i) => win.sessionStorage.key(i)))).toBe(przed);
    expect(win.VildaVault.decryptPayloadForCurrentUser).not.toHaveBeenCalled();
  });

  it('false dla innego konta (koperta należy do poprzedniego konta karty)', () => {
    const { win, api } = modul({ konto: 'konto-b' });
    koperta(win, { userId: 'konto-a' });
    expect(api.continuesTabWork('konto-b')).toBe(false);
  });

  it('false po terminie koperty', () => {
    const { win, api } = modul({ konto: 'konto-a' });
    koperta(win, { ttlMs: 60_000 });
    expect(api.continuesTabWork('konto-a')).toBe(true);
    vi.setSystemTime(new Date(NOW.getTime() + 60_001));
    expect(api.continuesTabWork('konto-a')).toBe(false);
  });

  it('false bez koperty, dla koperty innej karty i bez konta', () => {
    const { win, api } = modul({ konto: 'konto-a' });
    expect(api.continuesTabWork('konto-a')).toBe(false);
    koperta(win, { tabId: 'karta-inna' });
    expect(api.continuesTabWork('konto-a')).toBe(false);
    koperta(win);
    for (const brak of [undefined, null, '']) expect(api.continuesTabWork(brak)).toBe(false);
  });

  it('false w sesji jednorazowej, także gdy karta ma kopertę tego konta z wcześniejszej sesji', () => {
    const { win, stan, api } = modul({ konto: 'konto-a', jednorazowa: true });
    koperta(win);
    expect(api.continuesTabWork('konto-a')).toBe(false);
    // Ta sama koperta w zwykłej sesji tego konta: kontynuacja.
    stan.jednorazowa = false;
    expect(api.continuesTabWork('konto-a')).toBe(true);
    // Adapter w trybie sesji jednorazowej (bez trybu sejfu) też nie kontynuuje pracy karty.
    win.VildaPersistence.setEphemeralMode(true);
    expect(api.continuesTabWork('konto-a')).toBe(false);
  });

  it('false, gdy sejf nie jest odblokowany dla tego konta', () => {
    const { win, stan, api } = modul({ konto: null });
    koperta(win);
    expect(api.continuesTabWork('konto-a')).toBe(false);
    stan.konto = 'konto-b';
    expect(api.continuesTabWork('konto-a')).toBe(false);
  });
});

// Prawdziwe qa (reset sesji aplikacji) i vildaTabPeers z vilda_auth_ui.js w domknięciu jak w pliku. holdFreshLoginForm
// (blokada formularza głównego w oknie czyszczenia) nie dotyczy przelicznika: w atrapie nie ma formularza.
function resetAutoryzacji(win) {
  const duplicateState = authSource.match(/^var BscEpoch = [^\n]+;$/m)?.[0];
  if (!duplicateState) throw new Error('Brak deklaracji stanu preferencji w vilda_auth_ui.js');
  return new Function('i', 'Ot', [duplicateState, 'function holdFreshLoginForm() {}',
    wytnijFunkcje(authSource, 'BscReset'), wytnijFunkcje(authSource, 'vildaTabPeers'), wytnijFunkcje(authSource, 'qa'),
    'return qa;'].join('\n'))(win, () => {});
}

const zdarzeniaLab = win => win.zdarzenia.filter(e => e.type === 'vilda:user-state-cleared' && e.detail?.moduleScope === 'lab');
const kluczeLab = win => Object.fromEntries([...Array(win.localStorage.length)].map((_, i) => win.localStorage.key(i))
  .filter(k => k.startsWith('LAB_CONV')).sort().map(k => [k, win.localStorage.getItem(k)]));

// Powłoka (dokument nadrzędny) z dwiema ramkami tej karty: przelicznik jednostek i inny panel bez przelicznika.
// Wszystkie dokumenty dzielą magazyny karty. Kontynuację pracy karty rozstrzyga prawdziwy continuesTabWork.
function powloka({ glownyReset = false, kontoKoperty = 'konto-a', konto = 'konto-a' } = {}) {
  vi.useFakeTimers({ now: NOW });
  const host = okno();
  host.sessionStorage.setItem(KARTA, 'karta-fikcyjna');
  loadBrowserScript('vilda_persistence_adapter.js', host);
  sejf(host, { konto });
  loadBrowserScript('vilda_przerwana_praca.js', host);
  const ramka = przelicznik => {
    const win = okno({ local: host.localStorage, session: host.sessionStorage });
    win.top = host;
    loadBrowserScript('vilda_persistence_adapter.js', win);
    if (przelicznik) win.VildaLabConverterRuntime = { getSubstanceId: () => 'cortisol' };
    return win;
  };
  const lab = ramka(true), inny = ramka(false);
  host.frames = { 0: lab, 1: inny, length: 2 };
  if (glownyReset) host.clearAllData = () => host.VildaPersistence.clearUserState({ dispatchEvent: false });
  Object.entries(LAB).forEach(([k, v]) => expect(host.VildaPersistence.writePreferenceRaw(k, v)).toBe(true));
  if (kontoKoperty) koperta(host, { userId: kontoKoperty });
  return { host, lab, inny, qa: resetAutoryzacji(host) };
}

describe.each([false, true])('qa("fresh-login") a wybór przelicznika (pełny reset formularza: %s)', glownyReset => {
  it('to samo konto kontynuuje pracę karty: badanie i jednostki zostają, bez zdarzenia resetu przelicznika', () => {
    const { host, lab, inny, qa } = powloka({ glownyReset });
    qa('fresh-login', 'konto-a');
    expect(kluczeLab(host)).toEqual(LAB);
    expect(zdarzeniaLab(host)).toEqual([]);
    expect(zdarzeniaLab(lab)).toEqual([]);
    expect(zdarzeniaLab(inny)).toEqual([]);
    // Drugie wywołanie (zdarzenie dwa razy) daje ten sam stan.
    qa('fresh-login', 'konto-a');
    expect(kluczeLab(host)).toEqual(LAB);
    expect(zdarzeniaLab(lab)).toEqual([]);
  });

  it('logowanie bez kontynuacji pracy karty czyści wybór; reset obejmuje ramkę przelicznika tej karty', () => {
    const { host, lab, inny, qa } = powloka({ glownyReset, konto: 'konto-b' });
    qa('fresh-login', 'konto-b');
    expect(kluczeLab(host)).toEqual({});
    expect(zdarzeniaLab(host)).toHaveLength(glownyReset ? 0 : 1);
    expect(zdarzeniaLab(lab)).toHaveLength(1);
    expect(zdarzeniaLab(lab)[0].detail.source).toBe('auth.resetAppSessionState');
    expect(zdarzeniaLab(inny)).toEqual([]);
  });

  it('pierwsze logowanie w karcie (bez koperty) czyści wybór także w ramce przelicznika', () => {
    const { host, lab, inny, qa } = powloka({ glownyReset, kontoKoperty: null });
    qa('fresh-login', 'konto-a');
    expect(kluczeLab(host)).toEqual({});
    expect(zdarzeniaLab(lab)).toHaveLength(1);
    expect(zdarzeniaLab(inny)).toEqual([]);
  });
});

describe('qa: zasięg resetu ramek', () => {
  it('blokada (on-lock) w powłoce nie wysyła resetu do ramek: każda ramka blokuje się własną ścieżką', () => {
    const { host, lab, qa } = powloka({ konto: 'konto-b' });
    qa('on-lock');
    expect(kluczeLab(host)).toEqual({});
    expect(zdarzeniaLab(lab)).toEqual([]);
  });

  it('reset w ramce (dokument podrzędny) nie wysyła zdarzeń do powłoki ani do innych ramek', () => {
    const { host, lab, inny } = powloka({ konto: 'konto-b', kontoKoperty: null });
    sejf(inny, { konto: 'konto-b' });
    loadBrowserScript('vilda_przerwana_praca.js', inny);
    resetAutoryzacji(inny)('fresh-login', 'konto-b');
    expect(zdarzeniaLab(inny)).toHaveLength(1);
    expect(zdarzeniaLab(host)).toEqual([]);
    expect(zdarzeniaLab(lab)).toEqual([]);
  });
});
