import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect } from 'vitest';

// Atrapa strony z kartą „Leczenie hormonem wzrostu / IGF-1” (gh_igf_therapy.js) dla testów jednostkowych kalkulatora
// karty: tests/unit/gh-dawka-domyslna.test.mjs (P-GH-DAWKA-DOMYSLNA) i tests/unit/gh-increlex-masa.test.mjs
// (P-GH-INCRELEX-MASA). Przeniesiona bez zmian z gh-dawka-domyslna.test.mjs; doszedł tylko opcjonalny argument poZnaku
// w wpisz() (bez niego wpisywanie działa jak dotąd).
// Atrapa wykonuje PRAWDZIWE pliki: vilda_gh_dawka_dane.js, vilda_gh_dawka.js, vilda_gh_programy_dane.js i gh_igf_therapy.js (kolejność jak na
// stronie) w vm, na atrapie DOM. Nie ładuje vilda_html.js: kontrolowany HTML karty (np. panel komunikatu pod polem
// dawki, #therPenNote) trafia do textContent jako tekst znacznika.

export const plik = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
// Od P-GH-DO-KARTY etap 2 krok 3 karta czyta tabelę programów z vilda_gh_programy_dane.js (na docpro.html przed kartą).
// Od kroku 3 karta czyta też zawartość sztuki leku z vilda_gh_opakowania_dane.js (sam plik danych, bez licznika opakowań).
export const ZRODLA = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_programy_dane.js',
  'gh_igf_therapy.js'].map(plik);

// Atrapa DOM: getElementById tworzy brakujące pola (szablonu karty nie parsujemy); karta montuje się po kliknięciu
// przełącznika jak na stronie. Zdarzenia z klawiatury lekarza mają isTrusted: true (karta odrzuca syntetyczne).
export function strona({ zrodla = ZRODLA } = {}) {
  const poId = new Map();
  class El {
    constructor(tag, id) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.id = id || '';
      this.value = '';
      this.dataset = {};
      this.style = {};
      this.hidden = false;
      this.placeholder = '';
      this.options = [];
      this.children = [];
      this.sluchacze = {};
      this.parentNode = null;
      this.disabled = false;
      this.tekst = '';
      const klasy = new Set();
      this.classList = {
        add: (c) => klasy.add(c), remove: (c) => klasy.delete(c), contains: (c) => klasy.has(c),
        toggle: (c, f) => { const on = f === undefined ? !klasy.has(c) : Boolean(f); if (on) klasy.add(c); else klasy.delete(c); return on; },
      };
    }
    get textContent() { return this.tekst; }
    set textContent(v) { this.tekst = String(v); if (this.tagName === 'SELECT' && v === '') this.options = []; }
    setAttribute(k, v) { this['attr_' + k] = String(v); if (k === 'placeholder') this.placeholder = String(v); }
    getAttribute(k) { return k === 'placeholder' ? this.placeholder : (this['attr_' + k] ?? null); }
    removeAttribute(k) { delete this['attr_' + k]; }
    appendChild(c) {
      if (this.tagName === 'SELECT') { this.options.push(c); if (this.options.length === 1) this.value = c.value; } else this.children.push(c);
      c.parentNode = this;
      return c;
    }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; }
    get firstChild() { return this.children[0] || null; }
    insertBefore(n) { n.parentNode = this; if (n.id) poId.set(n.id, n); return n; }
    querySelector(sel) { return sel && sel[0] === '#' ? dokument.getElementById(sel.slice(1)) : null; }
    querySelectorAll() { return []; }
    closest() { return null; }
    addEventListener(t, fn) { (this.sluchacze[t] ||= []).push(fn); }
    removeEventListener(t, fn) { this.sluchacze[t] = (this.sluchacze[t] || []).filter((f) => f !== fn); }
    dispatchEvent(ev) { for (const fn of this.sluchacze[ev.type] || []) fn.call(this, ev); return true; }
    focus() {}
    blur() {}
    getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
  }
  const dokument = {
    readyState: 'complete',
    body: new El('body'),
    sluchacze: {},
    getElementById(id) {
      if (poId.has(id)) return poId.get(id);
      if (id === 'ghIgfTherapyCard' || id === 'ghTherapyMonitorCard') return null;
      const el = new El(id === 'therProg' || id === 'therDrug' ? 'select' : 'input', id);
      if (id === 'igfButtonWrapper') el.parentNode = new El('div');
      poId.set(id, el);
      return el;
    },
    createElement: (tag) => new El(tag),
    addEventListener(t, fn) { (dokument.sluchacze[t] ||= []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) { for (const fn of dokument.sluchacze[ev.type] || []) fn(ev); return true; },
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  class Zdarzenie { constructor(type, o = {}) { this.type = type; this.bubbles = Boolean(o.bubbles); this.isTrusted = false; } }
  const okno = {
    document: dokument, Event: Zdarzenie, CustomEvent: Zdarzenie,
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    requestAnimationFrame: (f) => f(), setTimeout, clearTimeout,
    MutationObserver: class { observe() {} disconnect() {} },
    console,
  };
  okno.window = okno;
  const kontekst = vm.createContext(okno);
  for (const s of zrodla) vm.runInContext(s, kontekst);
  const $ = (id) => dokument.getElementById(id);
  const zaufane = (el, type) => el.dispatchEvent({ type, isTrusted: true, target: el });
  const h = {
    okno, $,
    otworz() { $('toggleIgfTests').dispatchEvent({ type: 'click', stopPropagation() {}, stopImmediatePropagation() {} }); },
    wybierz(id, v) { const el = $(id); el.value = v; zaufane(el, 'change'); },
    // Lekarz wpisuje wartość z klawiatury: fokus, zaznaczenie całości, zdarzenie input po każdym znaku, wyjście z pola.
    // poZnaku (opcjonalnie) — wołane po zdarzeniu input każdego znaku z bieżącą wartością pola (stan karty w trakcie
    // wpisywania, np. przy masie pośredniej).
    wpisz(id, tekst, poZnaku) {
      const el = $(id);
      zaufane(el, 'focus');
      el.value = '';
      for (const znak of tekst) { el.value += znak; zaufane(el, 'input'); if (poZnaku) poZnaku(el.value); }
      zaufane(el, 'change');
      zaufane(el, 'blur');
    },
    // Zaznaczenie całości i Backspace: jedno zdarzenie input z pustą wartością.
    wyczysc(id) {
      const el = $(id);
      zaufane(el, 'focus');
      el.value = '';
      zaufane(el, 'input');
      zaufane(el, 'change');
      zaufane(el, 'blur');
    },
    przelicz() { okno.ghRecalcTherapy(); },
    api: () => okno.vildaGhIgfPersistApi,
    stan() {
      const c = okno.ghTherapyCalc;
      return {
        podawana: $('therDailyDoseAbs').value, naKg: $('therDailyDose').value, naPodanieKg: $('therDoseKgPod').value,
        kotwica: $('therDailyDoseAbs').dataset.vildaDawka || '',
        mgNaDobe: c ? c.perDayMg : null, mgNaTydzien: c ? c.perWeekMg : null,
      };
    },
  };
  return h;
}

// Karta otwarta (masa nieznana albo już w formularzu), program i preparat wybrane jak z listy.
export function karta({ masa = '', program = 'SNP', lek = 'Omnitrope 10 mg', zrodla } = {}) {
  const h = strona({ zrodla });
  if (masa !== '') h.$('weight').value = masa;
  h.otworz();
  if (h.$('therProg').value !== program) h.wybierz('therProg', program);
  if (lek && h.$('therDrug').value !== lek) h.wybierz('therDrug', lek);
  expect(h.$('therDrug').value).toBe(lek);
  return h;
}
