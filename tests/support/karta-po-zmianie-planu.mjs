import { vi } from 'vitest';
import { atrapaDokumentu } from './atrapa-dom-lekka.mjs';
import { loadBrowserScript } from './load-browser-script.mjs';

// Otwarta karta przeglądarki, w której zmienia się plan albo konto (P-PRO-HISTORY).
// Prawdziwe są moduły szkicu, wczytywania, stanu zapisu i okna niezapisanych zmian.
// Strona, sejf i plan to atrapy. Wszystkie dane są fikcyjne.

export const PACJENT = 'fikcyjny-pacjent-wybrany';
export const POPRZEDNI = 'fikcyjny-pacjent-poprzedni';
export const SZKIC = 'vildaMainSessionV1';
export const KARTA = 'vildaCurrentPatientId';

const MODULY = ['vilda_persistence_adapter.js', 'vilda_panel_pacjent.js', 'vilda_data_import_export.js',
  'vilda_save_status_indicator.js', 'vilda_unsaved_guard.js'];

export function magazyn() {
  const dane = new Map();
  return {
    getItem: klucz => dane.get(klucz) ?? null,
    setItem: (klucz, wartosc) => dane.set(klucz, String(wartosc)),
    removeItem: klucz => dane.delete(klucz),
    key: numer => [...dane.keys()][numer] ?? null,
    get length() { return dane.size; },
  };
}

function nasluch() {
  const lista = new Map();
  return {
    dodaj(typ, funkcja) { if (!lista.has(typ)) lista.set(typ, new Set()); lista.get(typ).add(funkcja); },
    usun(typ, funkcja) { lista.get(typ)?.delete(funkcja); },
    // Zatrzymane zdarzenie nie dochodzi do następnych funkcji, jak po stopImmediatePropagation().
    zglos(zdarzenie) { for (const funkcja of [...(lista.get(zdarzenie.type) || [])]) { funkcja(zdarzenie); if (zdarzenie.zatrzymane) break; } return true; },
  };
}

// Panele powłoki mają wspólny magazyn sesji, ale każdy ma własny formularz.
export function kartaPoZmianiePlanu({ plan = 'free', pacjent = null, klirens = false, session = magazyn(), moduly = MODULY } = {}) {
  let tryb = plan, konto = 'fikcyjne-konto', sesja = 1;
  const doc = atrapaDokumentu(), naDokumencie = nasluch(), naOknie = nasluch();
  doc.head = doc.documentElement.insertBefore(doc.createElement('head'), doc.body);
  doc.createTextNode = tekst => Object.assign(doc.createElement('span'), { textContent: tekst });
  doc.addEventListener = naDokumencie.dodaj;
  doc.removeEventListener = naDokumencie.usun;
  doc.dispatchEvent = naDokumencie.zglos;
  doc.querySelectorAll = selektor => doc.documentElement.querySelectorAll(selektor);
  doc.querySelector = selektor => doc.documentElement.querySelector(selektor);

  const pole = id => {
    const element = Object.assign(doc.createElement('input'), { id, value: '', type: 'text' });
    return doc.body.appendChild(element);
  };
  const pola = Object.fromEntries(['name', 'age', 'ageMonths', 'weight', 'height'].map(id => [id, pole(id)]));
  if (klirens) doc.body.appendChild(Object.assign(doc.createElement('form'), { id: 'clcrForm' }));
  const przyciskWyczysc = doc.body.appendChild(Object.assign(doc.createElement('button'), { id: klirens ? 'clearBtn' : 'clearAllDataBtn' }));

  if (pacjent) session.setItem(KARTA, pacjent);
  const vault = {
    isUnlocked: () => true,
    getCurrentUser: () => ({ userId: konto }),
    normalizePatientName: nazwa => String(nazwa || '').toLowerCase(),
    captureSyncOperationSession: () => Object.freeze({ konto, sesja }),
    assertSyncOperationSession(bilet) { if (bilet.konto !== konto || bilet.sesja !== sesja) throw new Error('zmiana konta'); return true; },
  };
  const win = {
    document: doc, sessionStorage: session, localStorage: magazyn(), VildaVault: vault, alert: vi.fn(), setTimeout, clearTimeout,
    location: { pathname: '/index.html', href: 'https://fikcyjne.example/index.html' },
    addEventListener: naOknie.dodaj, removeEventListener: naOknie.usun, dispatchEvent: naOknie.zglos,
    Event: class { constructor(typ) { this.type = typ; } },
    CustomEvent: class { constructor(typ, opcje) { this.type = typ; this.detail = opcje?.detail; } },
    MouseEvent: class { constructor(typ) { this.type = typ; } },
    VildaAuthUI: { isBootReady: () => true },
    VildaGrowthHistory: { project: wartosc => wartosc, clean: () => true },
    VildaGrowthMode: { free: () => tryb === 'free', pro: () => tryb === 'pro', pending: () => tryb === 'pending' },
  };
  win.parent = win;
  doc.defaultView = win;
  for (const modul of moduly) loadBrowserScript(modul, win);

  const api = win.VildaDataImportExport;
  // Pusty formularz Klirensu ma wartości domyślne, więc ogólne sprawdzenie zawsze widzi w nim dane.
  const opcje = { syncSharedUserDataFromLoadedData() {}, anyDataEntered: () => klirens || Object.values(pola).some(element => element.value !== '') };
  api.initMainSessionPersistence?.(opcje);
  const wyczysc = vi.fn(() => {
    for (const element of Object.values(pola)) element.value = '';
    session.removeItem(KARTA);
    api.clearAllData(opcje);
  });
  // Zdarzenie programowe przechodzi najpierw przez okno niezapisanych zmian, jak na stronie.
  function klikWyczysc(zdarzenie = {}) {
    const event = { target: przyciskWyczysc, isTrusted: false, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), ...zdarzenie };
    win.VildaUnsavedGuard?._onClearCaptureClick(event);
    if (!event.preventDefault.mock.calls.length) wyczysc();
    return event;
  }
  przyciskWyczysc.click = () => { klikWyczysc(); };
  przyciskWyczysc.dispatchEvent = zdarzenie => { klikWyczysc({ clcrClearPatient: zdarzenie.clcrClearPatient }); return true; };

  const okno = () => doc.body.querySelector('[role="dialog"]');
  return {
    win, doc, session, pola, pole, api, opcje, wyczysc, klikWyczysc, przyciskWyczysc,
    zapisy: win.VildaPersistence, panel: win.VildaPanelPacjent, stan: win.VildaSaveStatusIndicator, straznik: win.VildaUnsavedGuard,
    zmienPlan(nowy) { tryb = nowy; doc.dispatchEvent({ type: 'vilda:growth-mode-changed' }); },
    zmienKonto(nowe) { konto = nowe; sesja += 1; },
    // Wpis lekarza i jego kopia robocza w sesji karty.
    wpisz(dane = { version: 1, name: 'Fikcyjna Ewa', user: { age: 9, weight: 30, height: 135 } }) {
      pola.weight.value = '30';
      return win.VildaPersistence.writeMainSession(dane);
    },
    szkicWSesji(dane) { session.setItem(SZKIC, typeof dane === 'string' ? dane : JSON.stringify(dane)); },
    blokada: () => win.VildaPersistence.isGrowthSessionBlocked(),
    okno,
    przyciski: () => okno().querySelectorAll('button').filter(element => !element.hidden).map(element => element.textContent),
    nacisnij: tekst => doc.body.querySelectorAll('button').find(element => element.textContent === tekst && !element.hidden).click(),
    wybierz: (id = PACJENT) => api.captureAcceptedPatientLoad({ patientId: id }),
    wczytaj: (bilet, id = PACJENT) => api.runAcceptedPatientLoad(bilet, { version: 1, name: 'Fikcyjny Jan', user: { age: 10, weight: 40 } }, {
      apply: dane => api.applyLoadedData(dane, opcje),
      publish(szczegoly) {
        session.setItem(KARTA, id);
        doc.dispatchEvent({ type: 'vilda:patient-loaded', detail: { patientId: id, ...szczegoly } });
      },
    }),
  };
}

// Odroczone kroki czyszczenia i wczytania kończą się po zerowych timerach. Taki krok może zaplanować
// następny, więc jedno stałe czekanie na zajętym komputerze czasem kończyło się przed nim.
export const chwila = async () => { for (let krok = 0; krok < 4; krok++) await new Promise(gotowe => { setTimeout(gotowe, 5); }); };
