import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// #1217 — układ i stan kart DocPro po zalogowaniu w zimnym dokumencie (P-PRZERWANA-PRACA, uzupełnienie 2026-12-08).
//
// Pełna nawigacja (F5 powłoki) startuje dokument zablokowany, bez pacjenta. Po zalogowaniu praca karty wraca do
// sessionStorage w innym dokumencie tej karty: identyfikator pacjenta razem ze stanem kart DocPro z jego znacznikiem.
// Zdarzenie storage przychodzi do ramki DocPro, zanim ta dostanie `vilda:tab-work-restored`. Reguła:
//   1. nadanie identyfikatora dokumentowi bez pacjenta, gdy zapisany stan kart ma znacznik tego samego pacjenta,
//      a dokument jeszcze nie dołączył do zalogowanej sesji (sejf tego dokumentu zablokowany albo odblokowanie jeszcze
//      nieustalone — `isUnlockSettled`) i nie ma pracy w formularzu albo właśnie odtwarza potwierdzony stan tego
//      pacjenta, nie resetuje kart i niczego nie zapisuje; stan kart wraca po `vilda:tab-work-restored`,
//   2. zmiana pacjenta w innej ramce (P-TOZSAMOSC-RAMEK) działa jak dotąd: w zalogowanym dokumencie, przy stanie kart
//      z innym znacznikiem albo bez niego i przy zmianie z jednego pacjenta na innego karty są resetowane, a stan
//      zapisany ze znacznikiem nowego pacjenta.
// Atrapa DOM i sterowane zegary, PRAWDZIWY docpro_state_persist.js (wzór: docpro-state-persistence-ready.test.mjs,
// docpro-karty-zmiana-pacjenta.test.mjs). Przepływ w przeglądarce: tests/e2e/po-zalogowaniu-docpro-uklad.spec.mjs.
// Dane wyłącznie FIKCYJNE.

const source = fs.readFileSync(new URL('../../docpro_state_persist.js', import.meta.url), 'utf8');

const PACJENT_A = 'fikcyjny-docpro-pacjent-a';
const PACJENT_B = 'fikcyjny-docpro-pacjent-b';
const KONTO = 'fikcyjne-konto-docpro';
// Kontroler kończy odtwarzanie 1850 ms po starcie przebiegów (ostatni przebieg układu 1400 ms, modułów 1500 ms).
const KONIEC_ODTWARZANIA_MS = 1850;
const MODULY = [
  ['ghTherapy', 'vildaGhIgfPersistApi'],
  ['antibiotic', 'vildaAbxPersistApi'],
  ['sgaBirth', 'vildaSgaBirthPersistApi'],
  ['ghMonitor', 'vildaGhTherapyMonitorPersistApi'],
];

// Stan kart zapisany przy pacjencie: otwarta karta kalkulatora GH/IGF-1 i wartości wpisane w kalkulatorze.
function stanKart(patientId) {
  return {
    version: 2, savedAt: 1, patientId, controls: {}, details: {}, buttonStates: {},
    ui: { igfTherapyOpen: true, hypertensionOpen: true },
    moduleStates: { ghTherapy: { program: 'ZT', drug: 'Omnitrope 5 mg', dailyDose: '', dailyDoseAbs: '1.9', customDays: '37', manualControlDate: '' } },
  };
}

function harness({ pid = null, saved = null, zalogowany = false, anyData = false } = {}) {
  const tasks = [], writes = [], wywolania = [], readyCallbacks = [], docL = {}, winL = {};
  let now = 0, nextId = 1, stored = saved, currentPid = pid, unlocked = zalogowany, settled = zalogowany, rewizja = 1;
  const schedule = (callback, delay = 0) => {
    const task = { id: nextId++, at: now + delay, callback, cancelled: false };
    tasks.push(task);
    return task.id;
  };
  const cancel = id => { const task = tasks.find(item => item.id === id); if (task) task.cancelled = true; };
  const doc = {
    body: {}, readyState: 'complete', visibilityState: 'visible',
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, callback) => { (docL[type] ||= []).push(callback); },
    removeEventListener: (type, callback) => { docL[type] = (docL[type] || []).filter(item => item !== callback); },
    dispatchEvent: zdarzenie => { (docL[zdarzenie.type] || []).slice().forEach(callback => callback(zdarzenie)); return true; },
  };
  const sessionStorage = { getItem: key => (key === 'vildaCurrentPatientId' ? currentPid : null) };
  const win = {
    document: doc, sessionStorage, __vildaPersistRestoring: false,
    VildaAuthUI: { isBootReady: () => true },
    getComputedStyle: () => ({ display: 'none', visibility: 'visible' }),
    addEventListener: (type, callback) => { (winL[type] ||= []).push(callback); },
    setTimeout: schedule,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    vildaOnReady: (_name, callback) => readyCallbacks.push(callback),
    VildaDataImportExport: { anyDataEntered: () => anyData },
    VildaVault: {
      isUnlocked: () => unlocked,
      isUnlockSettled: () => unlocked && settled,
      getCurrentUser: () => (unlocked ? { userId: KONTO } : null),
      captureSyncOperationSession: () => rewizja,
      assertSyncOperationSession: value => { if (value !== rewizja) throw Error('inna sesja'); },
    },
    VildaPersistence: {
      readDocproUi: () => (stored ? structuredClone(stored) : stored),
      writeDocproUi: value => { writes.push({ at: now, value: structuredClone(value) }); stored = structuredClone(value); },
      clearDocproUi: () => { stored = null; },
      clearLegacyDocproState() {},
    },
  };
  const zapisz = (modul, fn) => (...args) => { wywolania.push({ at: now, modul, fn, arg: args[0] }); return true; };
  for (const [modul, api] of MODULY) {
    win[api] = { captureState: () => null, restoreState: zapisz(modul, 'restoreState'), resetState: zapisz(modul, 'resetState') };
  }
  Object.assign(win.vildaSgaBirthPersistApi, {
    captureUiState: () => null, captureUiRestoreScope: () => null, restoreUiState: zapisz('sgaBirth', 'restoreUiState'),
  });
  class Observer { observe() {} disconnect() {} }
  class ClockDate extends Date { static now() { return now; } }
  class Zdarzenie { constructor(type) { this.type = type; } }
  new Function('window', 'document', 'MutationObserver', 'setTimeout', 'clearTimeout', 'Date', 'Event', 'MouseEvent', source)(
    win, doc, Observer, schedule, cancel, ClockDate, Zdarzenie, Zdarzenie,
  );
  function advanceTo(target) {
    for (;;) {
      const task = tasks.filter(item => !item.cancelled && item.at <= target)
        .sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!task) break;
      task.cancelled = true;
      now = task.at;
      task.callback();
    }
    now = target;
  }
  return {
    win, writes, wywolania, advanceTo,
    start: () => readyCallbacks[0](),
    teraz: () => now,
    // Odblokowanie sejfu w tym dokumencie; `ustalone: false` — klucz już jest, słuchacze odblokowania jeszcze trwają.
    zaloguj: ({ ustalone = true } = {}) => { unlocked = true; settled = ustalone; },
    zapisanyStan: () => stored,
    // Inny dokument tej karty przeglądarki zapisuje stan kart i identyfikator pacjenta; zdarzenie storage przychodzi tu.
    przywrocWInnymDokumencie(id, stan) {
      if (stan !== undefined) stored = structuredClone(stan);
      currentPid = id;
    },
    storage(stary, nowy) {
      (winL.storage || []).slice().forEach(callback => callback({
        type: 'storage', storageArea: sessionStorage, key: 'vildaCurrentPatientId', oldValue: stary, newValue: nowy,
      }));
    },
    // Reset przy zalogowaniu (vilda_auth_ui.js qa): zdarzenie na window.
    wyczyscPrzyLogowaniu: () => (winL['vilda:user-state-cleared'] || []).slice().forEach(callback => callback({ type: 'vilda:user-state-cleared' })),
    pracaKartyWrocila: () => doc.dispatchEvent({ type: 'vilda:tab-work-restored', detail: { userId: KONTO } }),
  };
}

// Resety modułów od podanego wywołania (reset przy samym zalogowaniu zamyka kartę antybiotyku — to nie jest skutek storage).
const resety = (h, od = 0) => h.wywolania.slice(od).filter(wywolanie => wywolanie.fn === 'resetState').map(wywolanie => wywolanie.modul);
const odtworzeniaGh = h => h.wywolania.filter(wywolanie => wywolanie.modul === 'ghTherapy' && wywolanie.fn === 'restoreState');

describe('1. zimny dokument: identyfikator pacjenta przychodzi razem ze stanem kart tego pacjenta', () => {
  it('dokument jeszcze niezalogowany: bez resetu kart i bez zapisu; stan kart wraca po vilda:tab-work-restored', () => {
    const h = harness();
    h.start();
    expect(h.writes).toEqual([]);
    h.przywrocWInnymDokumencie(PACJENT_A, stanKart(PACJENT_A));
    h.storage(null, PACJENT_A);
    h.storage(null, PACJENT_A); // to samo zdarzenie drugi raz: nadal bez skutków
    h.advanceTo(1000);
    expect(resety(h), 'reset kart przy nadaniu identyfikatora').toEqual([]);
    expect(h.writes, 'zapis stanu kart przed odtworzeniem').toEqual([]);
    expect(h.zapisanyStan()).toEqual(stanKart(PACJENT_A));

    h.zaloguj();
    h.wyczyscPrzyLogowaniu();
    const start = h.teraz(), od = h.wywolania.length;
    h.pracaKartyWrocila();
    h.advanceTo(start + KONIEC_ODTWARZANIA_MS);
    expect(odtworzeniaGh(h).map(wywolanie => wywolanie.arg), 'kalkulator GH odtworzony z wartościami pacjenta')
      .toContainEqual(stanKart(PACJENT_A).moduleStates.ghTherapy);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value.patientId).toBe(PACJENT_A);
    expect(resety(h, od), 'reset modułów po zalogowaniu').toEqual([]);
  });

  it('sejf dokumentu już odblokowany, ale odblokowanie jeszcze nieustalone: bez resetu kart i bez zapisu', () => {
    const h = harness();
    h.start();
    h.zaloguj({ ustalone: false });
    h.przywrocWInnymDokumencie(PACJENT_A, stanKart(PACJENT_A));
    h.storage(null, PACJENT_A);
    h.advanceTo(1000);
    expect(resety(h)).toEqual([]);
    expect(h.writes).toEqual([]);
    expect(h.zapisanyStan()).toEqual(stanKart(PACJENT_A));
    h.zaloguj();
    const start = h.teraz(), od = h.wywolania.length;
    h.pracaKartyWrocila();
    h.advanceTo(start + KONIEC_ODTWARZANIA_MS);
    expect(odtworzeniaGh(h).map(wywolanie => wywolanie.arg)).toContainEqual(stanKart(PACJENT_A).moduleStates.ghTherapy);
    expect(resety(h, od)).toEqual([]);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value.patientId).toBe(PACJENT_A);
  });

  it('dokument już odtwarza potwierdzony stan tego pacjenta, gdy przychodzi zdarzenie storage: bez resetu kart, zapis dopiero na końcu odtwarzania', () => {
    const h = harness();
    h.start();
    h.zaloguj();
    h.wyczyscPrzyLogowaniu();
    h.przywrocWInnymDokumencie(PACJENT_A, stanKart(PACJENT_A));
    const start = h.teraz(), od = h.wywolania.length;
    h.pracaKartyWrocila();
    h.advanceTo(start + 100);
    expect(odtworzeniaGh(h)).toHaveLength(1);
    h.storage(null, PACJENT_A);
    h.storage(null, PACJENT_A);
    expect(resety(h, od), 'reset modułów po ich odtworzeniu').toEqual([]);
    h.advanceTo(start + KONIEC_ODTWARZANIA_MS - 1);
    expect(h.writes).toEqual([]);
    h.advanceTo(start + KONIEC_ODTWARZANIA_MS);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value.patientId).toBe(PACJENT_A);
  });
});

describe('2. P-TOZSAMOSC-RAMEK bez zmian: zmiana pacjenta w innej ramce resetuje karty i zapisuje stan nowego pacjenta', () => {
  it('zalogowany dokument bez pacjenta, stan kart ze znacznikiem nowego pacjenta: reset i zapis jak dotąd', () => {
    const h = harness({ zalogowany: true });
    h.start();
    h.przywrocWInnymDokumencie(PACJENT_A, stanKart(PACJENT_A));
    h.storage(null, PACJENT_A);
    expect(resety(h)).toEqual(expect.arrayContaining(['sgaBirth', 'ghTherapy']));
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value.patientId).toBe(PACJENT_A);
    expect(h.writes[0].value.ui.igfTherapyOpen).toBe(false);
  });

  it('niezalogowany dokument, stan kart bez znacznika tego pacjenta: reset i zapis jak dotąd', () => {
    for (const stan of [null, stanKart(null), stanKart(PACJENT_B)]) {
      const h = harness({ saved: stan });
      h.start();
      h.advanceTo(KONIEC_ODTWARZANIA_MS + 10); // stan bez pacjenta odtworzony przy starcie i zapisany jak dotąd
      const przed = h.writes.length, od = h.wywolania.length;
      h.przywrocWInnymDokumencie(PACJENT_A);
      h.storage(null, PACJENT_A);
      expect(resety(h, od)).toEqual(expect.arrayContaining(['sgaBirth', 'ghTherapy']));
      expect(h.writes.length - przed).toBe(1);
      expect(h.writes.at(-1).value.patientId).toBe(PACJENT_A);
    }
  });

  it('zmiana z jednego pacjenta na innego: reset i zapis jak dotąd, także w niezalogowanym dokumencie', () => {
    const h = harness({ pid: PACJENT_A });
    h.start();
    h.przywrocWInnymDokumencie(PACJENT_B, stanKart(PACJENT_B));
    h.storage(PACJENT_A, PACJENT_B);
    expect(resety(h)).toEqual(expect.arrayContaining(['sgaBirth', 'ghTherapy']));
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value.patientId).toBe(PACJENT_B);
  });

  it('niezalogowany dokument z danymi w formularzu: jak dotąd bez resetu pól i układu, ale z zapisem stanu', () => {
    const h = harness({ anyData: true });
    h.start();
    h.przywrocWInnymDokumencie(PACJENT_A, stanKart(PACJENT_A));
    h.storage(null, PACJENT_A);
    expect(resety(h)).toEqual(expect.arrayContaining(['sgaBirth', 'ghTherapy']));
    expect(h.writes).toHaveLength(1);
  });
});
