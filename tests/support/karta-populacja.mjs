import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { atrapaDokumentu } from './atrapa-dom-lekka.mjs';

// P-KARTA-POPULACJA: PRODUKCYJNE pliki strony (silniki, tablice i cały app.js, w kolejności z index.html) w jednym kontekście `vm`
// oraz PRODUKCYJNE funkcje Karty wycięte z vilda_auth_ui.js. Atrapą jest tylko DOM. Strona ma własnego pacjenta wczytanego
// (`strona.populacja`), więc test widzi, czyja populacja trafiła do wyniku.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8');

// app.js przy wczytaniu dotyka formularza strony: atrapa przyjmuje każdy odczyt i każde wywołanie.
const element = () => new Proxy(function atrapa() {}, {
  get(cel, k) {
    if (k === Symbol.toPrimitive) return () => '';
    if (k === Symbol.iterator) return function* pusty() {};
    if (k === 'length') return 0;
    if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
    if (k === 'checked') return false;
    if (k === 'then') return undefined;
    if (k === 'forEach' || k === 'map' || k === 'filter') return () => [];
    return cel[k] ?? element();
  },
  set: () => true,
  apply: () => element(),
});

export function stronaZKarta() {
  const strona = { populacja: 'OGOLNA', pytania: 0 };
  const magazyn = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const okno = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} }, navigator: { userAgent: '' },
    location: { pathname: '/', search: '', hash: '', href: '' }, localStorage: magazyn(), sessionStorage: magazyn(),
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, dispatchEvent() {}, createElement: element, body: element(), documentElement: element(), head: element() },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    addEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    MutationObserver: class { observe() {} disconnect() {} }, CustomEvent: class {}, Event: class {}, Intl, URL, performance: { now: () => 0 },
  };
  okno.window = okno;
  vm.createContext(okno);
  const wczytaj = (plik) => vm.runInContext(zrodlo(plik), okno, { filename: plik });
  const kolejnosc = [...zrodlo('index.html').matchAll(/<script[^>]+src="([^"?]+)/g)].map((m) => m[1]).filter((p) => p.endsWith('.js') && !/^http/.test(p));
  const doApp = kolejnosc.slice(0, kolejnosc.indexOf('app.js') + 1).filter((p) => !/auth_ui|inline_index|lucide|qrcode|vault|sync|realtime|chrome|ios26/.test(p));
  for (const plik of doApp) {
    try { wczytaj(plik); } catch (blad) { if (!/^(TypeError|ReferenceError)/.test(String(blad))) throw blad; } // część interfejsu bez prawdziwej strony
  }
  for (const plik of ['vilda_ds_source.js', 'vilda_patient_summary_copy.js', 'vilda_growth_prediction_validation_model.js', 'vilda_patients_list.js', 'vilda_gh_wskazniki.js', 'bp_module.js']) {
    if (!doApp.includes(plik)) wczytaj(plik);
  }
  vm.runInContext('bmiSource = "OLAF"; window.bmiSource = "OLAF";', okno);
  okno.VildaPopulacjaPacjenta = () => { strona.pytania += 1; return strona.populacja; };

  const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  doc.createTextNode = (tekst) => { const w = doc.createElement('#text'); w.textContent = tekst; return w; };
  doc.createElementNS = (_ns, nazwa) => doc.createElement(nazwa);
  doc.head = doc.documentElement;
  okno.document = doc;

  const AUTH = zrodlo('vilda_auth_ui.js');
  const fragment = (od, doTekstu) => {
    const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
    if (i < 0 || j < 0) throw new Error(`vilda_auth_ui.js: nie znaleziono ${i < 0 ? od : doTekstu}`);
    return AUTH.slice(i, j);
  };
  okno.__bledy = [];
  const kod = [fragment('function e(t,a,n){', 'function un('), fragment('function Zo(', 'function vildaSiatkaCrosshair('), fragment('function yn(t,a,n', 'function Ps('),
    fragment('function et(ct){', 'var Wt="";'), fragment('function Tt(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'), fragment('function bi(', 'function ro(')].join('\n');
  const Karta = vm.runInContext(`(function(i,jt,Ot,oe){${kod}
    return { En, ci, kl, yn, Kw_policz, Kw_opis, Sp_kafelki, Sp_model: typeof Sp_model == "function" ? Sp_model : null, Ob_populacja, Sp_bezBmi, Kl_leczenie };})`, okno)(
    okno, () => null, (gdzie, blad) => okno.__bledy.push(`${gdzie}: ${blad && blad.message}`), () => {});
  return { okno, strona, Karta, AUTH };
}
