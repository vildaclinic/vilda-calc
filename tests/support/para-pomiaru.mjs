// P-PARA-POMIARU: prawdziwe funkcje z vilda_data_import_export.js, odsłonięte do testów (wzór: docpro-tozsamosc-historii.test.mjs).
import fs from 'node:fs';

export function funkcjeFormularza(names, more = {}) {
  const win = {
    document: { readyState: 'loading', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, dispatchEvent() { return true; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, dispatchEvent() { return true; }, setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/index.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false }, ...more,
  };
  let source = fs.readFileSync('vilda_data_import_export.js', 'utf8');
  for (const name of names) {
    if (source.split(`function ${name}(`).length !== 2) throw new Error('Brak funkcji ' + name);
    source = source.replace(`function ${name}(`, `window.${name}=${name};function ${name}(`);
  }
  new Function('window', 'globalThis', 'setTimeout', 'clearTimeout', source)(win, win, win.setTimeout, win.clearTimeout);
  return win;
}

// Decyzja sejfu o kopii w „Spożyciu” (BpaKopie) bez zapisu: zmienia ładunek i dopisuje do przyjętych pomiarów pole `kopia`.
export function kopieSejfu(plan = 'pro') {
  const win = {VildaGrowthMode: {pro: () => plan === 'pro', free: () => plan === 'free', pending: () => false}}, znak = 'function BpaKopie(';
  const source = fs.readFileSync('vilda_vault.js', 'utf8');
  if (source.split(znak).length !== 2) throw new Error('Brak funkcji BpaKopie');
  new Function('window', 'globalThis', source.replace(znak, 'window.BpaKopie=BpaKopie;' + znak))(win, win);
  return win.BpaKopie;
}
