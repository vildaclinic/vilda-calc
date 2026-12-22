import { vi } from 'vitest';
import { loadBrowserScript } from './load-browser-script.mjs';
import { profilTegoSamegoKonta } from './profil-tego-samego-konta.mjs';
import { zaladuj221, zaladuj276, zaladujRetencjeV1 } from './starsza-aplikacja.mjs';

// Dziennik leczenia otyłości na kilku urządzeniach jednego fikcyjnego konta: PRAWDZIWY sejf (vilda_crypto.js +
// vilda_vault.js) na adapterze pamięciowym i PRODUKCYJNY moduł dziennika. Dane wyłącznie FIKCYJNE.

function magazyn() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null, get length() { return Object.keys(m).length; },
  };
}

function okno(starsza) {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win);
  if (starsza) { zaladujRetencjeV1(win); (starsza === '221' ? zaladuj221 : zaladuj276)(win); } else loadBrowserScript('vilda_vault.js', win);
  loadBrowserScript('vilda_cykle_leczenia.js', win);
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  return { win, vault, D: win.VildaDziennikOtylosci };
}

let licznik = 0;
/** Urządzenie zalogowane na to samo konto; `starsza` — '221' albo '276' (sejf wcześniejszej wersji aplikacji). */
export async function urzadzenie(nazwa, starsza = null) {
  licznik += 1;
  const u = okno(starsza);
  u.haslo = `Fikcyjne#Dziennik!${licznik}`;
  await profilTegoSamegoKonta(u.win, u.haslo, { label: `Fikcyjny ${nazwa} ${licznik}`, iterations: 10000 });
  u.nazwa = nazwa;
  return u;
}

let teraz = Date.parse('2026-11-18T08:00:00.000Z');
/** Zegar floty: `ustawZegar` w beforeEach (z powrotem vi.useRealTimers w afterEach), `krok` między działaniami. */
export function ustawZegar() { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(teraz); }
export function krok(ms = 60e3) { teraz += ms; vi.setSystemTime(teraz); }

export async function wyslij(zrodlo, cel) {
  const ladunek = JSON.parse(JSON.stringify(await zrodlo.vault.exportSyncPayload()));
  krok(1000);
  return cel.vault.mergeSyncPayload(ladunek);
}
export async function wymiana(urz) { for (const X of urz) for (const Y of urz) if (X !== Y) await wyslij(X, Y); }

/** Dziennik pacjenta na urządzeniu (nowa aplikacja): notatki z sejfu i lista punktów z zapisu wizyty. */
export async function dziennik(U, patientId, lista = []) {
  return U.D.zloz(await U.vault.listPatientNotesForPatient(patientId), lista);
}
