import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tekst = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8').replace(/\s+/g, ' ');

function magazyn() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
    klucze: () => Object.keys(m),
  };
}

function urzadzenie() {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
    AbortController,
  };
  win.window = win; win.self = win; win.top = win;
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  win.VildaVault.setStorageAdapter(win.VildaVault.createInMemoryAdapter());
  return win;
}

describe('P-KLUCZ-SESJI-OPIS: klucz sesji w kodzie', () => {
  it('pamięć karty zawiera wyłącznie identyfikację sesji i termin; wylogowanie usuwa wpis', async () => {
    const win = urzadzenie();
    const sejf = win.VildaVault;
    expect(sejf.DEFAULT_IDLE_LOCK_MS, 'domyślna blokada: 20 minut').toBe(20 * 60 * 1000);
    expect(sejf.CLOUD_ONLY_IDLE_LOCK_MS, 'tryb chmurowy: 10 minut').toBe(10 * 60 * 1000);

    const known = Uint8Array.from({length:32}, (_, index) => index + 1);
    win.VildaCrypto = { ...win.VildaCrypto, generateMasterKeyBytes: () => known.slice() };
    const teraz = Date.now();
    await sejf.createUser('Haslo-Testowe-123', { iterations: 1, label: 'Fikcyjna Lekarka' });
    const sesja = JSON.parse(win.sessionStorage.getItem('vilda-vault-session-v2'));
    expect(Object.keys(sesja).sort()).toEqual(['expiresAtISO','label','savedAtISO','userId','v']);
    expect(sesja.v).toBe(3);
    expect(Date.parse(sesja.expiresAtISO) - teraz).toBeGreaterThan(19 * 60 * 1000);
    expect(Date.parse(sesja.expiresAtISO) - teraz).toBeLessThanOrEqual(21 * 60 * 1000);
    for (const storage of [win.localStorage, win.sessionStorage]) {
      for (const k of storage.klucze()) {
        expect(storage.getItem(k)).not.toMatch(/keyB64|qrSyncIdentityB64/);
        expect(storage.getItem(k)).not.toContain(Buffer.from(known).toString('base64'));
      }
    }

    sejf.lock('manual');
    expect(win.sessionStorage.getItem('vilda-vault-session-v2'), 'wylogowanie usuwa klucz sesji').toBeNull();
  });

  it('„zaufane urządzenie” i najdłuższy wybór trybu chmurowego to 7 dni', () => {
    const auth = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');
    expect(auth).toMatch(/Ti=7\*24\*60\*60\*1e3/);
    expect(auth).toMatch(/TRUSTED_DEVICE_IDLE_MS:Ti/);
    expect(auth).toMatch(/Si=\[[^\]]*,7\*24\*60\*60\*1e3\]/); // ostatni element CLOUD_ONLY_IDLE_CHOICES_MS
  });
});

describe('P-KLUCZ-SESJI-OPIS: teksty dla użytkownika', () => {
  const polityka = tekst('polityka-prywatnosci.html');
  const ustawienia = tekst('ustawienia.html');

  it('bez obietnic, których kod nie spełnia', () => {
    for (const [plik, t] of [['polityka-prywatnosci.html', polityka], ['ustawienia.html', ustawienia]]) {
      expect(t, plik).not.toContain('nigdy nie jest zapisywany na urządzeniu');
      expect(t, plik).not.toContain('istnieje wyłącznie w pamięci');
      expect(t, plik).not.toContain('nigdy nie jest zapisywany na dysku');
      expect(t, plik).not.toContain('Zamknięcie przeglądarki i tak Cię wyloguje');
    }
  });

  it('polityka i ustawienia opisują odblokowanie po przeładowaniu', () => {
    expect(polityka).toContain('Klucz sejfu jest dostępny w pamięci działającej strony.');
    expect(polityka).toContain('przywrócenie karty wymaga ponownego odblokowania');
    expect(ustawienia).toContain('Odświeżenie całej strony lub przywrócenie karty wymaga ponownego odblokowania');
  });
});
