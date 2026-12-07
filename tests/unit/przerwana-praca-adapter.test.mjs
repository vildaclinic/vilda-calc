import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PRZERWANA-PRACA (decyzja właściciela 2026-12-02: „Zapytać po zalogowaniu”). iOS zamyka aplikację z ekranu
// początkowego w tle; sessionStorage znika, a stan formularza w localStorage zostawał bez swojej karty.
// Prawdziwy vilda_persistence_adapter.js na atrapie okna: pierwszy dokument
// nowego kontekstu usuwa te kopie, F5 i ramki niczego nie usuwają, jednorazowe odtworzenie po „Przywróć” wraca
// tylko do tej samej karty i konta, a wygasłe koperty znikają. Pełna ścieżka: tests/e2e/home-gabinet-przerwana-praca.spec.mjs.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REKORD = 'vilda-vault-session-v2';
const ZNACZNIK = 'vilda-przerwana-praca-kontekst-v1';
const ODTWORZ = 'vilda-przerwana-praca-odtworz-v1';
const KOPERTA = 'vilda-przerwana-praca-v1::';
const KARTA = 'vildaTabIdV1';

function magazyn(poczatek = {}) {
  const m = Object.assign(Object.create(null), poczatek);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    clear: () => { for (const k of Object.keys(m)) delete m[k]; },
    key: (i) => Object.keys(m)[i] ?? null,
    get length() { return Object.keys(m).length; },
    // Bez technicznych znaczników migracji samego adaptera.
    zrzut: () => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith('__vilda_'))),
  };
}

// Fikcyjne kopie pacjenta, które aplikacja z ekranu początkowego trzyma w localStorage.
const KOPIE = {
  sharedUserData: JSON.stringify({ name: 'Fikcyjny Antoni', height: '154' }),
  'wagaiwzrost:docproUi:v2': JSON.stringify({ patientId: 'p-fikcyjny' }),
  'wagaiwzrost:docproState:v1': '{"x":1}',
  ghTherapyPoints: '[{"id":"g1"}]',
  wagaiwzrost_cukrzyca_macro_bt_draft_v1: '{"d":1}',
};
// Dane lokalne, które nie identyfikują pacjenta i zostają.
const INNE = { LAB_CONV_SUBSTANCE: 'glukoza', 'LAB_CONV_UNIT:glukoza': 'mmol/L', wagaiwzrost_state: '{"schemaVersion":1}' };

function rekord(userId = 'u-a', zaMs = 10 * 60 * 1000) {
  return JSON.stringify({ v: 3, userId, label: 'Fikcyjne konto', savedAtISO: new Date().toISOString(),
    expiresAtISO: new Date(Date.now() + zaMs).toISOString() });
}

function koperta(userId, tabId, { zaMs = 10 * 60 * 1000, capturedAtISO = new Date().toISOString(), ...reszta } = {}) {
  return JSON.stringify({ v: 1, userId, sourceTabId: tabId, capturedAtISO,
    expiresAtISO: new Date(Date.now() + zaMs).toISOString(), iv: 'aXY=', data: 'ZGFuZQ==', ...reszta });
}

/** Ładuje dokument: nowe okno z podanymi magazynami, potem adapter. */
function zaladuj({ lokalne = {}, sesja = {}, standalone = true, ramka = false, nazwa = '' } = {}) {
  const win = {
    navigator: standalone ? { standalone: true } : {},
    crypto: globalThis.crypto,
    localStorage: magazyn(lokalne), sessionStorage: magazyn(sesja),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    document: { documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, addEventListener() {}, removeEventListener() {} },
  };
  win.window = win; win.self = win; win.name = nazwa;
  win.top = ramka ? { fikcyjnaPowloka: true } : win;
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win;
}

describe('P-PRZERWANA-PRACA: nowy kontekst w aplikacji z ekranu początkowego', () => {
  it('ponowne uruchomienie bez rekordu sesji: stan formularza pacjenta znika, reszta i koperty zostają', () => {
    const k = KOPERTA + 'u-a::t-stara';
    const lok = { ...KOPIE, ...INNE, [k]: koperta('u-a', 't-stara') };
    const win = zaladuj({ lokalne: lok });
    const po = win.localStorage.zrzut();
    for (const klucz of Object.keys(KOPIE)) expect(po).not.toHaveProperty([klucz]);
    expect(po).toMatchObject({ ...INNE, [k]: lok[k] });
    expect(win.sessionStorage.getItem(ZNACZNIK)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(win.VildaPersistence.readShared()).not.toHaveProperty('name');
  });

  it('wszystkie klucze pacjenta z rejestru adaptera są w inwentarzu, a eksport jest zamrożony', () => {
    const win = zaladuj();
    const { TAB_WORK_KEYS: k, DRAFT_KEYS: n, MODULE_KEY_META: meta, KEYS } = win.VildaPersistence;
    const zRejestru = Object.keys(meta).filter((x) => meta[x].storage === 'patient-scoped');
    expect(zRejestru.length).toBeGreaterThanOrEqual(7);
    expect(k.scoped).toEqual(expect.arrayContaining([KEYS.SHARED_USER_DATA, KEYS.DOCPRO_UI, ...zRejestru]));
    expect(k.purgeOnly).toEqual([KEYS.DOCPRO_LEGACY_STATE]);
    expect(k.session).toEqual(expect.arrayContaining([KEYS.MAIN_SESSION, KEYS.CLCR_SESSION, KEYS.STEROID_SESSION]));
    expect(n).toMatchObject({ envelopePrefix: KOPERTA, restoreKey: ODTWORZ, contextKey: ZNACZNIK, sessionRecordKey: REKORD });
    expect(Object.isFrozen(k) && Object.isFrozen(k.session) && Object.isFrozen(k.scoped) && Object.isFrozen(n)).toBe(true);
  });

  it('stan karty, który czyści koniec sesji (vildaClearTabWorkState), jest w kopii sesji', () => {
    const zrodlo = fs.readFileSync(path.join(ROOT, 'vilda_auth_ui.js'), 'utf8');
    const funkcja = zrodlo.slice(zrodlo.indexOf('function vildaClearTabWorkState(){'), zrodlo.indexOf('function vildaEndTabSession('));
    const znaczniki = JSON.parse(funkcja.match(/\[("vildaCurrentPatientId"[^\]]*)\]/)[0]);
    expect(znaczniki.length).toBeGreaterThanOrEqual(6);
    const { session } = zaladuj().VildaPersistence.TAB_WORK_KEYS;
    expect(session).toEqual(expect.arrayContaining([...znaczniki, 'vildaHomaIdentityRefV1']));
    expect(session).not.toContain(REKORD);
    expect(session).not.toContain(KARTA);
  });

  it('F5, aktualizacja i kolejne ramki (znacznik jest): nic nie znika', () => {
    const win = zaladuj({ lokalne: { ...KOPIE }, sesja: { [ZNACZNIK]: '2026-12-02T10:00:00.000Z' } });
    expect(win.localStorage.zrzut()).toEqual(KOPIE);
  });

  it('zimna karta ze wskazaniem konta izoluje stare pola przed uruchomieniem formularza', () => {
    const win = zaladuj({ lokalne: { ...KOPIE }, sesja: { [REKORD]: rekord() } });
    expect(win.localStorage.zrzut()).toEqual({});
    expect(win.sessionStorage.getItem(ZNACZNIK)).not.toBeNull();
  });

  it('tryb gościa w karcie: nic nie znika', () => {
    const win = zaladuj({ lokalne: { ...KOPIE }, sesja: { VildaGuestMode: '1' } });
    expect(win.localStorage.zrzut()).toEqual(KOPIE);
  });

  it('„Zaloguj jednorazowo” i „Komputer w pracy” (pamięć karty): adapter nie dotyka magazynów, także kopert', () => {
    // Koperta wygasła i koperta tej karty bez rekordu sesji: w zwykłym trybie sejfu obie by zniknęły.
    const lok = { ...KOPIE, [KOPERTA + 'u-a::t-stara']: koperta('u-a', 't-stara', { zaMs: -1000 }),
      [KOPERTA + 'u-a::t-moja']: koperta('u-a', 't-moja') };
    const tryby = {
      // „Zaloguj jednorazowo” trwa tylko z żywym znacznikiem tej karty (window.name i świeży sygnał życia).
      'vilda-ephemeral-session-v1': { sesja: { 'vilda-eph-tab-v1': 'e-1', 'vilda-eph-alive-v1': String(Date.now()) }, nazwa: 'vilda-eph:e-1' },
      'vilda-cloud-only-session-v1': { sesja: {}, nazwa: '' },
    };
    for (const [flaga, { sesja, nazwa }] of Object.entries(tryby)) {
      const win = zaladuj({ lokalne: { ...lok }, sesja: { ...sesja, [flaga]: '1', [KARTA]: 't-moja' }, nazwa });
      expect(win.sessionStorage.getItem(flaga), flaga).toBe('1');
      expect(win.localStorage.zrzut(), flaga).toEqual(lok);
      expect(win.sessionStorage.getItem(ZNACZNIK), flaga).toBeNull();
    }
  });

  it('zwykła karta przeglądarki (nie standalone): jak dotąd — bez znacznika, bez usuwania, koperty nietknięte', () => {
    const k = KOPERTA + 'u-a::t-stara';
    const lok = { ...INNE, [k]: koperta('u-a', 't-stara', { zaMs: -1000 }) };
    const win = zaladuj({ lokalne: lok, standalone: false });
    expect(win.localStorage.zrzut()).toEqual(lok);
    expect(win.sessionStorage.getItem(ZNACZNIK)).toBeNull();
    expect(win.VildaPersistence.patientScopedStorageType()).toBe('session');
  });
});

describe('P-PRZERWANA-PRACA: jednorazowe odtworzenie po „Przywróć”', () => {
  const KLUCZ = KOPERTA + 'u-a::t-stara';
  const ZAPISANO = '2026-12-02T10:00:00.000Z';
  function sesjaPrzywrocenia(zmiany = {}) {
    const odtworz = { v: 1, userId: 'u-a', tabId: 't-nowa', patientId: 'p-fikcyjny', envelopeKey: KLUCZ,
      envelopeCapturedAtISO: ZAPISANO, createdAtISO: new Date().toISOString(),
      session: { vildaCurrentPatientId: 'p-fikcyjny', vildaMainSessionV1: '{"version":1}', vildaHomeHistoricalEdit: null },
      scoped: { sharedUserData: KOPIE.sharedUserData, ghTherapyPoints: null }, ...zmiany };
    return { [KARTA]: 't-nowa', [ZNACZNIK]: ZAPISANO, [REKORD]: rekord('u-a'), [ODTWORZ]: JSON.stringify(odtworz),
      vildaHomeHistoricalEdit: '1' };
  }
  const lokalnePrzed = () => ({ [KLUCZ]: koperta('u-a', 't-stara', { capturedAtISO: ZAPISANO }), ghTherapyPoints: '[]',
    'wagaiwzrost:docproState:v1': '{"stary":1}' });

  function confirmed(win, session, account = 'u-a') {
    win.VildaVault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: account }) };
    return win.VildaPersistence.applyConfirmedInterruptedWork(JSON.parse(session[ODTWORZ]));
  }

  it('starszy jawny zapis jest usuwany przed zalogowaniem; potwierdzenie innego właściciela nie przywraca formularza', () => {
    const session = sesjaPrzywrocenia();
    const stored = lokalnePrzed();
    const win = zaladuj({ lokalne: stored, sesja: session });
    expect(win.sessionStorage.getItem(ODTWORZ)).toBeNull();
    expect(win.VildaPersistence.applyConfirmedInterruptedWork(JSON.parse(session[ODTWORZ]))).toBe(false);
    expect(confirmed(win, session, 'u-b')).toBe(false);
    expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBeNull();
    expect(win.localStorage.getItem(KLUCZ)).toBe(stored[KLUCZ]);
  });

  it('ta sama karta, konto i ważny rekord: po potwierdzeniu klucze wracają dokładnie i koperta znika', () => {
    const session = sesjaPrzywrocenia();
    const win = zaladuj({ lokalne: lokalnePrzed(), sesja: session });
    expect(confirmed(win, session)).toBe(true);
    expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBe('p-fikcyjny');
    expect(win.sessionStorage.getItem('vildaMainSessionV1')).toBe('{"version":1}');
    expect(win.sessionStorage.getItem('vildaHomeHistoricalEdit')).toBeNull();
    expect(win.sessionStorage.getItem(ODTWORZ)).toBeNull();
    const lokalne = win.localStorage.zrzut();
    expect(Object.keys(lokalne)).toEqual(['sharedUserData']);
    // Karta kopii roboczej (2026-12-07): przejęta kopia dostaje znacznik bieżącej karty i jej numer uruchomienia.
    expect(JSON.parse(lokalne.sharedUserData)).toEqual({ ...JSON.parse(KOPIE.sharedUserData),
      _vildaKarta: { t: 't-nowa', n: Number.parseInt(win.sessionStorage.getItem('vilda-przerwana-praca-uruchomienie-v1'), 10) } });
  });

  for (const [opis, zmiany, rekordKonta] of [
    ['inna karta', { tabId: 't-inna' }, undefined],
    ['inne konto', { userId: 'u-b' }, undefined],
    ['wygasły rekord sesji', {}, rekord('u-a', -1000)],
    ['starsze niż 120 s', { createdAtISO: new Date(Date.now() - 121000).toISOString() }, undefined],
    ['koperta zmieniona po pytaniu', { envelopeCapturedAtISO: '2026-12-02T09:00:00.000Z' }, undefined],
    ['klucz koperty innego konta', { envelopeKey: KOPERTA + 'u-b::t-stara' }, undefined],
  ]) {
    it(`odrzucone (${opis}): usuwa tylko klucz odtworzenia, koperta czeka`, () => {
      const sesja = sesjaPrzywrocenia(zmiany);
      if (rekordKonta) sesja[REKORD] = rekordKonta;
      const lok = lokalnePrzed();
      const win = zaladuj({ lokalne: lok, sesja });
      // A safe refusal must preserve fields already entered in the authenticated document.
      win.localStorage.setItem('ghTherapyPoints', '[]');
      expect(confirmed(win, sesja)).toBe(false);
      expect(win.sessionStorage.getItem(ODTWORZ)).toBeNull();
      expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBeNull();
      expect(win.localStorage.getItem(KLUCZ)).toBe(lok[KLUCZ]);
      expect(win.localStorage.getItem('ghTherapyPoints')).toBe('[]');
    });
  }

  it('w ramce panelu nic nie jest odtwarzane', () => {
    const win = zaladuj({ lokalne: lokalnePrzed(), sesja: sesjaPrzywrocenia(), ramka: true });
    expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBeNull();
    expect(confirmed(win, sesjaPrzywrocenia())).toBe(false);
    expect(win.sessionStorage.getItem(ODTWORZ)).not.toBeNull();
  });

  it('błąd zapisu w połowie: zapisane klucze są cofane, koperta zostaje', () => {
    const lok = lokalnePrzed();
    const sesja = sesjaPrzywrocenia();
    const win = {
      navigator: { standalone: true }, crypto: globalThis.crypto,
      localStorage: magazyn(lok), sessionStorage: magazyn(sesja),
      setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, removeEventListener() {},
      document: { documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, addEventListener() {}, removeEventListener() {} },
    };
    win.window = win; win.self = win; win.top = win;
    const zapis = win.localStorage.setItem;
    win.localStorage.setItem = (k, v) => { if (k === 'sharedUserData') throw new Error('QuotaExceededError'); zapis(k, v); };
    loadBrowserScript('vilda_persistence_adapter.js', win);
    win.sessionStorage.setItem('vildaHomeHistoricalEdit', '1');
    expect(confirmed(win, sesja)).toBe(false);
    expect(win.sessionStorage.getItem('vildaHomeHistoricalEdit')).toBe('1');
    expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBeNull();
    expect(win.localStorage.getItem(KLUCZ)).toBe(lok[KLUCZ]);
  });
});

describe('P-PRZERWANA-PRACA: sprzątanie kopert', () => {
  it('usuwa wygasłe, uszkodzone, innej wersji i z niezgodnym kluczem; zostawia ważne', () => {
    const lok = {
      [KOPERTA + 'u-a::t-1']: koperta('u-a', 't-1'),
      [KOPERTA + 'u-b::t-2']: koperta('u-b', 't-2'),
      [KOPERTA + 'u-a::t-3']: koperta('u-a', 't-3', { zaMs: -1 }),
      [KOPERTA + 'u-a::t-4']: '{uszkodzona',
      [KOPERTA + 'u-a::t-5']: koperta('u-a', 't-5', { v: 2 }),
      [KOPERTA + 'u-a::t-6']: koperta('u-b', 't-6'),
      [KOPERTA + 'u-a::t-7']: koperta('u-a', 't-inna'),
    };
    const win = zaladuj({ lokalne: lok, sesja: { [ZNACZNIK]: 'x' } });
    expect(Object.keys(win.localStorage.zrzut()).sort()).toEqual([KOPERTA + 'u-a::t-1', KOPERTA + 'u-b::t-2']);
  });

  it('koperta tej karty po końcu jej sesji znika; z rekordem sesji zostaje', () => {
    const k = KOPERTA + 'u-a::t-ta';
    const bez = zaladuj({ lokalne: { [k]: koperta('u-a', 't-ta') }, sesja: { [ZNACZNIK]: 'x', [KARTA]: 't-ta' } });
    expect(bez.localStorage.getItem(k)).toBeNull();
    const z = zaladuj({ lokalne: { [k]: koperta('u-a', 't-ta') }, sesja: { [ZNACZNIK]: 'x', [KARTA]: 't-ta', [REKORD]: rekord() } });
    expect(z.localStorage.getItem(k)).not.toBeNull();
  });
});

describe('Zablokowany dokument przed załadowaniem sejfu i formularzy', () => {
  const hint = { v: 3, userId: 'test-profile', expiresAtISO: new Date(Date.now() + 60000).toISOString() };
  const fields = { vildaCurrentPatientId: 'test-patient', vildaMainSessionV1: '{"fictional":true}', sharedUserData: '{"fictional":true}' };
  const envelope = '{"iv":"fixture","data":"fixture"}';
  const key = 'vilda-cold-tab-work-v1';

  it('pełna nawigacja od razu izoluje pola pacjenta i zachowuje kopertę tej karty', () => {
    const session = { ...fields, [REKORD]: JSON.stringify(hint), [key]: envelope };
    const locked = zaladuj({ standalone:false, sesja:session });
    for (const field of Object.keys(fields)) expect(locked.sessionStorage.getItem(field)).toBeNull();
    expect(locked.sessionStorage.getItem(key)).toBe(envelope);
    const child = zaladuj({ standalone:false, ramka:true, sesja:session });
    for (const [field, value] of Object.entries(fields)) expect(child.sessionStorage.getItem(field)).toBe(value);
  });

  it('stary jawny materiał klucza znika również ze strony z modułem konta doładowywanym na żądanie', () => {
    const legacy = {v:2, userId:'test-profile', keyB64:'fictional-key', qrSyncIdentityB64:'fictional-seed'};
    const win = zaladuj({ standalone:false, sesja:{...fields, [REKORD]:JSON.stringify(legacy)} });
    const bytes = JSON.stringify(win.sessionStorage.zrzut());
    expect(bytes).not.toMatch(/fictional-key|fictional-seed|test-patient/);
    expect(JSON.parse(win.sessionStorage.getItem(REKORD))).toEqual({v:2});
  });

  it('usuwa robocze pola trybu chmurowego, zachowując jego zaszyfrowaną kolejkę', () => {
    const cloud = { [REKORD]:JSON.stringify(hint), 'vilda-cloud-only-session-v1':'1',
      'veph:cloud-only:per-user-v1':'sealed fixture', 'veph:s:vildaMainSessionV1':fields.vildaMainSessionV1,
      'veph:s:sharedUserData':fields.sharedUserData, vildaCurrentPatientId:fields.vildaCurrentPatientId };
    const win = zaladuj({ standalone:false, sesja:cloud });
    expect(win.sessionStorage.getItem('veph:cloud-only:per-user-v1')).toBe('sealed fixture');
    expect(win.sessionStorage.getItem('veph:s:sharedUserData')).toBeNull();
    expect(win.sessionStorage.getItem('veph:s:vildaMainSessionV1')).toBeNull();
    expect(win.sessionStorage.getItem('vildaCurrentPatientId')).toBeNull();
  });
});
