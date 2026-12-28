// Formularz wzrastania PRO bez przeglądarki: prawdziwe moduły wieku kostnego, tempa, sejfu, importu i karty wzrastania nad
// minimalnym DOM. Dane wyłącznie fikcyjne.
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { loadBrowserScript } from './load-browser-script.mjs';
import { funkcjaZ } from './silnik-bmi.mjs';

const app = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
const POLA = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age', '.adv-arrow-enable', '.adv-arrow-comment'];

export const kopia = wartosc => wartosc == null ? wartosc : JSON.parse(JSON.stringify(wartosc));
export const kontekst = (current = null, last = null) => ({ version: 1, current, last });
export const badanie = (years, atAgeMonths, source = 'measured', dateISO = null) => ({ years, atAgeMonths, dateISO, source });
export const wiersz = (ageMonths, boneAgeYears = null, inne = {}) => ({ uid: 'm-' + ageMonths, ageMonths, ageYears: ageMonths / 12,
  height: 100 + ageMonths / 4, weight: 26.5, ...(boneAgeYears == null ? {} : { boneAgeYears }), ...inne });
export const punkt = (id, ageMonths, boneAge, inne = {}) => ({ id, type: 'continue', ageYears: Math.floor(ageMonths / 12), ageMonths: ageMonths % 12,
  height: 100 + ageMonths / 4, weight: 26.5, boneAge, ...inne });

function cel(dodatki = {}) {
  const sluchacze = new Map();
  return Object.assign({
    addEventListener(typ, funkcja) { (sluchacze.get(typ) || sluchacze.set(typ, []).get(typ)).push(funkcja); },
    removeEventListener() {},
    dispatchEvent(zdarzenie) { (sluchacze.get(zdarzenie.type) || []).forEach(funkcja => funkcja(zdarzenie)); return true; }
  }, dodatki);
}

function magazyn() {
  const dane = new Map();
  return { getItem: klucz => dane.get(klucz) ?? null, setItem: (klucz, v) => dane.set(klucz, String(v)), removeItem: klucz => dane.delete(klucz) };
}

function wierszTabeli(pomiar) {
  const wartosci = [Math.floor(pomiar.ageMonths / 12), pomiar.ageMonths % 12, pomiar.height, pomiar.weight, pomiar.boneAgeYears, '', ''];
  const atrybuty = { 'data-measurement-uid': pomiar.uid ?? null, 'data-measurement-date': pomiar.dateISO ?? null,
    'data-gh-id': pomiar.ghId ?? null, 'data-gh-sync': pomiar.ghId ? 'true' : null };
  const element = {
    dataset: {}, getAttribute: nazwa => atrybuty[nazwa] ?? null, setAttribute(nazwa, v) { atrybuty[nazwa] = v; },
    removeAttribute(nazwa) { delete atrybuty[nazwa]; }, closest: selektor => selektor.includes('.measure-row') ? element : null
  };
  const pola = Object.fromEntries(POLA.map((selektor, i) => [selektor, { value: wartosci[i] == null ? '' : String(wartosci[i]), checked: false,
    closest: selektorRodzica => element.closest(selektorRodzica) }]));
  element.querySelector = selektor => pola[selektor] ?? null;
  return element;
}

export function formularz({ free = false, bezReguly = false, silniki = false, pola: poczatkowe = {}, punkty } = {}) {
  const pola = new Map();
  let wiersze = [];
  const doc = cel({
    readyState: 'complete', activeElement: null, querySelector: () => null, getElementById: id => pola.get(id) || null,
    querySelectorAll: selektor => selektor.startsWith('#advMeasurements') && selektor.endsWith('.measure-row') ? wiersze.slice() : []
  });
  function pole(id, wartosc = '') {
    const element = cel({ id, value: String(wartosc), checked: false, hidden: false, textContent: '', innerHTML: '', dataset: {}, style: {}, children: [],
      classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, appendChild: v => v, removeChild() {}, focus() {}, replaceChildren() {} });
    if (id) pola.set(id, element);
    return element;
  }
  doc.createElement = () => pole();
  doc.body = pole();
  doc.documentElement = pole();
  Object.entries({ age: 11, ageMonths: 6, height: 138, weight: 29.5, sex: 'F', name: 'Testowa Kostka', advName: 'Testowa Kostka', advBoneAge: '',
    advMotherHeight: 165, advFatherHeight: 178, advBoneAgeLastInfo: '', advResults: '', ...poczatkowe }).forEach(([id, v]) => pole(id, v));

  const win = cel({
    document: doc, localStorage: magazyn(), sessionStorage: magazyn(), location: { pathname: '/index.html', hash: '' }, console, crypto: webcrypto,
    confirm: () => true, setTimeout: () => 1, clearTimeout() {}, vildaOnReady: (_nazwa, funkcja) => funkcja(), advancedGrowthData: {},
    Event: class { constructor(type) { this.type = type; } }, CustomEvent: class { constructor(type, opcje) { this.type = type; this.detail = opcje?.detail; } },
    VildaPersistence: { readModuleJSON: (_klucz, zastepcza) => zastepcza, writeModuleJSON: () => true, patientScopedStorageType: () => 'session' },
    VildaGrowthMode: { pro: () => !free, free: () => free, pending: () => false }
  });
  win.window = win.self = win.globalThis = win.parent = win.top = win;
  win.getAgeDecimal = () => (Number(pola.get('age').value) || 0) + (Number(pola.get('ageMonths').value) || 0) / 12;
  const pliki = ['vilda_bone_age.js', 'vilda_tempo_wzrastania.js', 'vilda_vault.js', 'vilda_data_import_export.js', 'vilda_advanced_growth.js'];
  if (silniki) {
    win.bmiSource = 'OLAF';
    win.advHistoryResolveMetric = (_parametr, _wartosc, _plec, _wiek, source) => ({ result: { percentile: 50, sd: 0 }, source, reason: '' });
    pliki.push('bayley_pinneau_data.js', 'rwt_data.js', 'tw2_data.js', 'vilda_tw2_prediction.js', 'advanced_growth_kowd.js', 'vilda_pubertal_status.js',
      'vilda_puberty_profile.js', 'vilda_trajectory_analysis.js', 'vilda_growth_card_c.js');
  }
  pliki.filter(plik => !(bezReguly && plik === 'vilda_tempo_wzrastania.js')).forEach(plik => loadBrowserScript(plik, win));
  win.collectAdvancedMeasurements = new Function('document', 'globalThis', `return ${funkcjaZ(app, 'collectAdvancedMeasurements')}`)(doc, win);
  if (punkty) win.ghTherapyPoints = punkty;

  function wOknie(funkcja) {
    const nazwy = ['window', 'document', 'getAgeDecimal', 'collectAdvancedMeasurements'], poprzednie = nazwy.map(nazwa => Object.getOwnPropertyDescriptor(globalThis, nazwa));
    nazwy.forEach(nazwa => { Object.defineProperty(globalThis, nazwa, { value: win[nazwa], configurable: true, writable: true }); });
    try { return funkcja(); } finally {
      nazwy.forEach((nazwa, i) => { if (poprzednie[i]) Object.defineProperty(globalThis, nazwa, poprzednie[i]); else delete globalThis[nazwa]; });
    }
  }
  const h = {
    win, doc, pola, wOknie, kosc: win.VildaBoneAge,
    get wiersze() { return wiersze; },
    set wiersze(lista) { wiersze = lista; },
    tabela(...pomiary) { wiersze = pomiary.map(wierszTabeli); return wiersze; },
    wczytaj(ctx, pomiary = [], opcje) {
      win.VildaBoneAge.load({ user: { age: win.getAgeDecimal() }, advanced: { boneAgeContext: ctx, data: { measurements: kopia(pomiary) } } }, opcje);
      h.tabela(...pomiary);
      return h;
    },
    // Poprawka lekarza: wartość i zdarzenie z pola.
    wpisz(id, wartosc) {
      pola.get(id).value = String(wartosc);
      doc.dispatchEvent({ type: 'input', target: pola.get(id), isTrusted: true });
    },
    popraw(element, zmiany) {
      Object.entries(zmiany).forEach(([selektor, wartosc]) => {
        element.querySelector(selektor).value = String(wartosc);
        doc.dispatchEvent({ type: 'input', target: element.querySelector(selektor), isTrusted: true });
      });
    },
    licz() {
      wOknie(() => win.VildaAdvancedGrowth.calculateGrowthAdvanced({ global: win, document: doc, getAgeDecimal: win.getAgeDecimal,
        collectAdvancedMeasurements: win.collectAdvancedMeasurements, professionalMode: true, calcPercentileStats: () => ({ percentile: 50, sd: 0 }),
        vildaAppSetTrustedHtml: (_element, html) => { h.html = html; }, vildaAppClearHtml() {} }));
      return win.advancedGrowthData;
    },
    aktualne: () => wOknie(() => win.advGrowthPredictionsMatchCurrentInput()),
    napis: () => pola.get('advBoneAgeLastInfo').textContent
  };
  return h;
}
