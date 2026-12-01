import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// P-GH-DAWKA-DOMYSLNA (2026-12-01). Karta „Leczenie hormonem wzrostu / IGF-1”, wstrzykiwacze dobowe (Omnitrope,
// Genotropin). Reguły (decyzje właściciela):
// 1. Dopóki lekarz nie wpisał dawki (kotwica data-vilda-dawka „kg”), propozycja to dawka programu na kg × BIEŻĄCA masa,
//    zaokrąglona do kroku wstrzykiwacza — niezależnie od tego, jak wpisano masę (cyfra po cyfrze, poprawki)
//    i ile razy karta przeliczyła wynik.
// 2. mg/kg wpisane przy znanej masie ustala dawkę podawaną (mg/d); zmiana masy zostawia mg/d (P-GH-DAWKA-PODAWANA,
//    2026-10-05). Wpisana dawka podawana zostaje.
// 3. Zapis stanu karty niesie dawkę podawaną tylko po wpisie lekarza: odtworzona propozycja programu dalej idzie za masą,
//    a odtworzony wpis lekarza (także stan zapisany przed zmianą, z dawką podawaną) zostaje.
// 4. Wyczyszczenie pola dawki cofa wpis lekarza: karta wraca do propozycji programu dla bieżącej masy.
// Test wykonuje PRAWDZIWE pliki: vilda_gh_dawka_dane.js, vilda_gh_dawka.js i gh_igf_therapy.js (kolejność jak na stronie)
// w atrapie DOM. Dawkę programu na kg test bierze z karty (placeholder pola mg/kg ustawiany przy wyborze programu), krok
// i zaokrąglenie — z danych i silnika wstrzykiwaczy; liczb klinicznych nie przepisuje. Dane wyłącznie FIKCYJNE.

const plik = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const ZRODLA = ['vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'gh_igf_therapy.js'].map(plik);
const PROGRAMY_GH = ['SNP', 'PNN', 'ZT', 'PWS', 'SGA'];

// Atrapa DOM: getElementById tworzy brakujące pola (szablonu karty nie parsujemy); karta montuje się po kliknięciu
// przełącznika jak na stronie. Zdarzenia z klawiatury lekarza mają isTrusted: true (karta odrzuca syntetyczne).
function strona({ zrodla = ZRODLA } = {}) {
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
    wpisz(id, tekst) {
      const el = $(id);
      zaufane(el, 'focus');
      el.value = '';
      for (const znak of tekst) { el.value += znak; zaufane(el, 'input'); }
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
function karta({ masa = '', program = 'SNP', lek = 'Omnitrope 10 mg', zrodla } = {}) {
  const h = strona({ zrodla });
  if (masa !== '') h.$('weight').value = masa;
  h.otworz();
  if (h.$('therProg').value !== program) h.wybierz('therProg', program);
  if (lek && h.$('therDrug').value !== lek) h.wybierz('therDrug', lek);
  expect(h.$('therDrug').value).toBe(lek);
  return h;
}

const silnik = strona().okno;
const E = silnik.VildaGhDawka;
const D = silnik.VildaGhDawkaDane;
const DOBOWE = Object.keys(D.PREPARATY).filter((lek) => D.PREPARATY[lek].schemat === 'dobowy');
// Dawka programu na kg — z karty (pe() ustawia ją jako placeholder pola mg/kg; przeliczenia tego nie zmieniają).
const dawkaProgramu = (h) => Number(h.$('therDailyDose').placeholder);
// Propozycja liczona od nowa: dawka na kg × masa, zaokrąglona do najbliższego kroku wstrzykiwacza (silnik i dane karty).
const propozycja = (lek, naKg, masa) => E.zaokraglij(lek, naKg * Number(masa)).mg;
const rowne = (a, b) => a != null && b != null && Math.abs(Number(a) - Number(b)) < 1e-9;
// Masy z ułamkiem i bez, małe i duże: każda przechodzi przy wpisywaniu przez masy pośrednie (np. 1 → 11 → 119 → 119.5).
const MASY = ['8.5', '12', '17.3', '20', '25', '33', '45', '53.5', '60', '85', '107', '119.5'];

describe('Propozycja programu liczy się z bieżącej masy, niezależnie od sposobu jej wpisania', () => {
  it('preparaty dobowe w karcie to Omnitrope i Genotropin (z danych wstrzykiwaczy)', () => {
    expect(DOBOWE.sort()).toEqual(['Genotropin 12 mg', 'Genotropin 5,3 mg', 'Omnitrope 10 mg', 'Omnitrope 5 mg']);
  });

  const siatka = [];
  for (const program of PROGRAMY_GH) for (const lek of ['Omnitrope 5 mg', 'Omnitrope 10 mg', 'Genotropin 5,3 mg', 'Genotropin 12 mg']) siatka.push([program, lek]);

  it.each(siatka)('%s, %s: masa wpisana cyfra po cyfrze = propozycja dla tej masy; kolejne przeliczenia jej nie zmieniają', (program, lek) => {
    const rozne = [];
    for (const masa of MASY) {
      const h = karta({ program, lek });
      const naKg = dawkaProgramu(h);
      expect(naKg > 0).toBe(true);
      h.wpisz('weight', masa);
      const oczekiwana = propozycja(lek, naKg, masa);
      const s = h.stan();
      h.przelicz();
      h.przelicz();
      const s2 = h.stan();
      if (!rowne(s.mgNaDobe, oczekiwana) || !rowne(s.podawana, oczekiwana) || s.kotwica !== 'kg'
        || !rowne(s2.mgNaDobe, oczekiwana) || !rowne(s2.podawana, oczekiwana)) {
        rozne.push({ masa, oczekiwana, mgNaDobe: s.mgNaDobe, pole: s.podawana, kotwica: s.kotwica, poPrzeliczeniu: s2.podawana });
      }
      // Ta sama masa obecna przed otwarciem karty (świeża strona) daje to samo.
      const swieza = karta({ masa, program, lek }).stan();
      if (!rowne(swieza.podawana, oczekiwana)) rozne.push({ masa, oczekiwana, swieza: swieza.podawana });
    }
    expect(rozne).toEqual([]);
  });

  it('SNP, Omnitrope 10 mg: „3”, potem „33” → 0,8 mg/d jak przy masie 33 kg od początku; po kolejnych wpisach „34”, „3”, „33” — to samo', () => {
    const h = karta();
    const oczekiwana = propozycja('Omnitrope 10 mg', dawkaProgramu(h), 33);
    h.wpisz('weight', '33');
    expect(h.stan()).toMatchObject({ kotwica: 'kg' });
    expect(Number(h.stan().podawana)).toBe(oczekiwana);
    const p = karta();
    p.wpisz('weight', '34');
    p.wpisz('weight', '3');
    p.wpisz('weight', '33');
    expect(Number(p.stan().podawana)).toBe(oczekiwana);
    expect(rowne(p.stan().mgNaDobe, oczekiwana)).toBe(true);
  });

  it('SGA, Omnitrope 5 mg, 53,5 kg: wielokrotne przeliczenie przy tej samej masie nie przesuwa propozycji o krok', () => {
    const h = karta({ masa: '53.5', program: 'SGA', lek: 'Omnitrope 5 mg' });
    const oczekiwana = propozycja('Omnitrope 5 mg', dawkaProgramu(h), 53.5);
    const pola = [];
    for (let i = 0; i < 4; i += 1) { pola.push(Number(h.stan().podawana)); h.przelicz(); }
    pola.push(Number(h.stan().podawana));
    expect(pola).toEqual(Array(5).fill(oczekiwana));
  });

  it('pole mg/kg nadal pokazuje przelicznik dawki podawanej (po zaokrągleniu), nie dawkę programu', () => {
    const h = karta();
    h.wpisz('weight', '33');
    const s = h.stan();
    expect(s.naKg).toBe((Number(s.podawana) / 33).toFixed(3));
  });
});

describe('Wpis lekarza (kontrola: bez zmian wobec P-GH-DAWKA-PODAWANA)', () => {
  it('mg/kg wpisane przy znanej masie ustala mg/d; zmiana masy zostawia mg/d i przelicza mg/kg', () => {
    const h = karta({ masa: '35' });
    h.wpisz('therDailyDose', '0.033');
    const mg = propozycja('Omnitrope 10 mg', 0.033, 35);
    expect(h.stan()).toMatchObject({ kotwica: 'podawana' });
    expect(Number(h.stan().podawana)).toBe(mg);
    h.wpisz('weight', '38');
    const s = h.stan();
    expect(s.kotwica).toBe('podawana');
    expect(Number(s.podawana)).toBe(mg);
    expect(rowne(s.mgNaDobe, mg)).toBe(true);
    expect(s.naKg).toBe((mg / 38).toFixed(3));
  });

  it('wpisana dawka podawana zostaje po zmianie masy wpisanej cyfra po cyfrze', () => {
    const h = karta({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '1.2');
    h.wpisz('weight', '40');
    const s = h.stan();
    expect(s.kotwica).toBe('podawana');
    expect(Number(s.podawana)).toBe(1.2);
    expect(rowne(s.mgNaDobe, 1.2)).toBe(true);
  });
});

describe('Zapis i odtworzenie stanu karty (F5, DocPro)', () => {
  it('nietknięta propozycja: zapis bez dawki podawanej; po odtworzeniu dalej idzie za masą', () => {
    const h = karta({ masa: '33' });
    const naKg = dawkaProgramu(h);
    const zapis = h.api().captureState();
    expect(zapis).toMatchObject({ program: 'SNP', drug: 'Omnitrope 10 mg', dailyDoseAbs: '' });
    const r = karta({ masa: '33' });
    r.api().restoreState(zapis);
    expect(r.stan().kotwica).toBe('kg');
    expect(Number(r.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKg, 33));
    r.wpisz('weight', '40');
    expect(r.stan().kotwica).toBe('kg');
    expect(Number(r.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKg, 40));
  });

  it('wpis lekarza: zapis niesie dawkę podawaną; po odtworzeniu zmiana masy jej nie zmienia', () => {
    const h = karta({ masa: '33' });
    h.wpisz('therDailyDoseAbs', '1.2');
    const zapis = h.api().captureState();
    expect(Number(zapis.dailyDoseAbs)).toBe(1.2);
    const r = karta({ masa: '33' });
    r.api().restoreState(zapis);
    r.wpisz('weight', '40');
    expect(r.stan().kotwica).toBe('podawana');
    expect(Number(r.stan().podawana)).toBe(1.2);
  });

  it('stan zapisany przed zmianą (z dawką podawaną propozycji) odtwarza się jak dotąd: dawka podawana zostaje', () => {
    const r = karta({ masa: '33' });
    r.api().restoreState({ program: 'SNP', drug: 'Omnitrope 10 mg', dailyDose: '0.024', dailyDoseAbs: '0.8', customDays: '', manualControlDate: '' });
    expect(r.stan().kotwica).toBe('podawana');
    r.wpisz('weight', '40');
    expect(Number(r.stan().podawana)).toBe(0.8);
  });
});

describe('Stary zapis karty tylko z mg/kg (bez dawki podawanej) odtwarza się jak dotąd', () => {
  // Jak tests/e2e/gh-dawka-podawana.spec.mjs, test J: stary zapis Increlex 0,24 mg/kg/d bez dawki podawanej.
  it('Increlex 0,24 mg/kg/d przy 20 kg: dawka na podanie z zapisanego mg/kg; przy 13 kg — limit na kg', () => {
    const lek = 'Increlex 40 mg';
    const r = karta({ masa: '20', program: 'IGF-1', lek });
    r.api().restoreState({ program: 'IGF-1', drug: lek, dailyDose: '0.24', dailyDoseAbs: '', customDays: '', manualControlDate: '' });
    expect(Number(r.stan().podawana)).toBe(E.dawkaNaPodanie(lek, 0.24 * 20 / 2, 20).mg);
    r.wpisz('weight', '13');
    expect(Number(r.stan().podawana)).toBe(E.dawkaNaPodanie(lek, 0.24 * 13 / 2, 13).mg);
  });

  it('Omnitrope 10 mg 0,033 mg/kg/d przy 33 kg: dawka z zapisanego mg/kg', () => {
    const r = karta({ masa: '33' });
    r.api().restoreState({ program: 'SNP', drug: 'Omnitrope 10 mg', dailyDose: '0.033', dailyDoseAbs: '', customDays: '', manualControlDate: '' });
    expect(r.stan().kotwica).toBe('kg');
    expect(Number(r.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.033, 33));
  });
});

describe('Wyczyszczenie pola dawki cofa wpis lekarza', () => {
  it('pole dawki podawanej: powrót do propozycji programu, a zmiana masy ją przelicza', () => {
    const h = karta({ masa: '33' });
    const naKg = dawkaProgramu(h);
    h.wpisz('therDailyDoseAbs', '1.2');
    expect(h.stan().kotwica).toBe('podawana');
    h.wyczysc('therDailyDoseAbs');
    expect(h.stan().kotwica).toBe('kg');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKg, 33));
    h.wpisz('weight', '40');
    expect(h.stan().kotwica).toBe('kg');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKg, 40));
  });

  it('pole mg/kg: powrót do propozycji programu, a zmiana masy ją przelicza', () => {
    const h = karta({ masa: '33', lek: 'Genotropin 12 mg' });
    const naKg = dawkaProgramu(h);
    h.wpisz('therDailyDose', '0.03');
    expect(h.stan().kotwica).toBe('podawana');
    h.wyczysc('therDailyDose');
    expect(h.stan().kotwica).toBe('kg');
    expect(Number(h.stan().podawana)).toBe(propozycja('Genotropin 12 mg', naKg, 33));
    h.wpisz('weight', '85');
    expect(Number(h.stan().podawana)).toBe(propozycja('Genotropin 12 mg', naKg, 85));
  });
});

describe('Wyczyszczenie dawki podawanej: karta jak świeża propozycja programu (także pole na kg)', () => {
  it.each([
    ['Omnitrope 10 mg', 'SNP', '1.2'], ['Genotropin 12 mg', 'PWS', '2.1'], ['Ngenla 24 mg', 'SNP', '22'], ['Ngenla 60 mg', 'SGA', '30'],
    ['Increlex 40 mg', 'IGF-1', '1.5'],
  ])('%s (%s), 40 kg: wpis %s, wyczyszczenie → stan jak przed wpisem', (lek, program, wpis) => {
    const h = karta({ masa: '40', program, lek });
    const przed = h.stan();
    h.wpisz('therDailyDoseAbs', wpis);
    expect(h.stan().kotwica).toBe('podawana');
    h.wyczysc('therDailyDoseAbs');
    expect(h.stan()).toEqual(przed);
  });
});

describe('mg/kg wpisane bez masy', () => {
  it('Omnitrope 10 mg: 0,03 mg/kg/d, potem masa cyfra po cyfrze → 0,03 × masa po zaokrągleniu', () => {
    const h = karta();
    h.wpisz('therDailyDose', '0.03');
    expect(h.stan().kotwica).toBe('kg');
    h.wpisz('weight', '33');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.03, 33));
    h.wpisz('weight', '40');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.03, 40));
  });

  it('Omnitrope 10 mg: 0,03 mg/kg/d bez masy przechodzi przez zapis stanu karty (F5) jako wpis lekarza', () => {
    const h = karta();
    h.wpisz('therDailyDose', '0.03');
    const zapis = h.api().captureState();
    expect(zapis).toMatchObject({ dailyDose: '0.03', dailyDoseAbs: '' });
    const r = karta();
    r.api().restoreState(zapis);
    r.wpisz('weight', '33');
    expect(Number(r.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.03, 33));
    r.wpisz('weight', '40');
    expect(Number(r.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.03, 40));
  });

  it('Increlex: mg/kg na podanie bez masy, potem „40” cyfra po cyfrze → dawka na podanie dla 40 kg', () => {
    const lek = 'Increlex 40 mg';
    const h = karta({ program: 'IGF-1', lek });
    h.wpisz('therDoseKgPod', '0.08');
    h.wpisz('weight', '40');
    const mg = E.dawkaNaPodanie(lek, 0.08 * 40, 40).mg;
    expect(Number(h.stan().podawana)).toBe(mg);
    expect(rowne(h.stan().mgNaDobe, mg * 2)).toBe(true);
  });
});

describe('Preparaty spoza zmiany: domyślne Ngenla i Increlex', () => {
  it.each([['Ngenla 24 mg', '40'], ['Ngenla 60 mg', '43'], ['Ngenla 60 mg', '119.5']])('%s, masa „%s” cyfra po cyfrze', (lek, masa) => {
    const h = karta({ lek });
    const naKgTydz = dawkaProgramu(h);
    h.wpisz('weight', masa);
    const mg = propozycja(lek, naKgTydz, masa);
    expect(Number(h.stan().podawana)).toBe(mg);
    expect(rowne(h.stan().mgNaTydzien, mg)).toBe(true);
    expect(h.stan().naKg).toBe(String(naKgTydz));
  });

  it('Increlex 40 mg, masa „40” cyfra po cyfrze → dawka domyślna na podanie dla 40 kg', () => {
    const lek = 'Increlex 40 mg';
    const h = karta({ program: 'IGF-1', lek });
    const naKgDobe = dawkaProgramu(h);
    h.wpisz('weight', '40');
    expect(Number(h.stan().podawana)).toBe(E.dawkaNaPodanie(lek, naKgDobe * 40 / 2, 40).mg);
  });
});

// Uzupełnienie z 2026-12-01 (po scaleniu pierwszej części). Monitor leczenia w DocPro ustawia pole „Program” na program
// kursu pacjenta BEZ zdarzenia (gh_therapy_monitor.js, F()) i woła przeliczenie karty (ghRecalcTherapy) — tak jak przed
// utworzeniem punktu „Kontynuacja leczenia”. Propozycja i notka mają odpowiadać programowi w polu (decyzja 1), więc to,
// co widać, i to, co trafia do punktu, jest tym samym. Wpis lekarza zostaje (decyzja 2), a jego wyczyszczenie wraca do
// propozycji programu z pola (decyzja 4).
const cichoProgram = (h, program) => { h.$('therProg').value = program; };
const notka = (h) => h.$('therDoseNote').textContent;

describe('Program kursu ustawiony przez monitor bez zdarzenia', () => {
  const pary = [
    ['SNP', 'SGA', 'Omnitrope 10 mg', '41'], ['SNP', 'SGA', 'Genotropin 5,3 mg', '41'], ['SGA', 'SNP', 'Omnitrope 5 mg', '27.5'],
    ['PNN', 'ZT', 'Genotropin 12 mg', '33'], ['SNP', 'PWS', 'Omnitrope 10 mg', '60'], ['ZT', 'PNN', 'Omnitrope 5 mg', '18'],
  ];

  it.each(pary)('%s → %s (%s, %s kg): po przeliczeniu propozycja, pole mg/kg i notka jak w karcie z tym programem od początku', (z, na, lek, masa) => {
    const h = karta({ masa, program: z, lek });
    const wzor = karta({ masa, program: na, lek });
    expect(dawkaProgramu(h)).not.toBe(dawkaProgramu(wzor));
    cichoProgram(h, na);
    h.przelicz();
    expect(h.stan()).toEqual(wzor.stan());
    expect(Number(h.stan().podawana)).toBe(propozycja(lek, dawkaProgramu(wzor), masa));
    expect(notka(h)).toBe(notka(wzor));
    expect(h.stan().kotwica).toBe('kg');
  });

  it('SNP → SGA, 41 kg, Omnitrope 10 mg: 1,5 mg/d (dawka SGA), nie 1,0 mg/d (dawka SNP); kolejne przeliczenia i zmiana masy idą za SGA', () => {
    const h = karta({ masa: '41' });
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', dawkaProgramu(h), 41));
    cichoProgram(h, 'SGA');
    h.przelicz();
    const naKgSga = dawkaProgramu(karta({ program: 'SGA' }));
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKgSga, 41));
    expect(Number(h.stan().podawana)).toBe(1.5);
    h.przelicz();
    expect(Number(h.stan().podawana)).toBe(1.5);
    h.wpisz('weight', '53.5');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', naKgSga, 53.5));
  });

  it('bez przeliczenia z monitora: najbliższe przeliczenie karty (np. wpis masy) też bierze program z pola', () => {
    const h = karta({ masa: '41' });
    cichoProgram(h, 'SGA');
    h.wpisz('weight', '44');
    expect(h.stan()).toEqual(karta({ masa: '44', program: 'SGA' }).stan());
  });

  it('wpisana dawka podawana zostaje; po jej wyczyszczeniu wraca propozycja programu z pola', () => {
    const h = karta({ masa: '41' });
    h.wpisz('therDailyDoseAbs', '1.2');
    cichoProgram(h, 'SGA');
    h.przelicz();
    expect(h.stan()).toMatchObject({ podawana: '1.2', kotwica: 'podawana' });
    expect(rowne(h.stan().mgNaDobe, 1.2)).toBe(true);
    h.wyczysc('therDailyDoseAbs');
    const wzor = karta({ masa: '41', program: 'SGA' });
    expect(h.stan()).toEqual(wzor.stan());
    expect(notka(h)).toBe(notka(wzor));
  });

  it('mg/kg wpisane przy znanej masie (dawka podawana) zostaje', () => {
    const h = karta({ masa: '41' });
    h.wpisz('therDailyDose', '0.03');
    const przed = h.stan();
    expect(przed.kotwica).toBe('podawana');
    cichoProgram(h, 'SGA');
    h.przelicz();
    expect(h.stan()).toEqual(przed);
  });

  it('mg/kg wpisane bez masy zostaje: po wpisaniu masy 0,03 × masa, nie dawka programu kursu', () => {
    const h = karta();
    h.wpisz('therDailyDose', '0.03');
    cichoProgram(h, 'SGA');
    h.przelicz();
    h.wpisz('weight', '41');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.03, 41));
  });

  it('Ngenla: zmiana programu nie zmienia dawki tygodniowej (0,66 mg/kg/tydz niezależnie od programu)', () => {
    const h = karta({ masa: '41', lek: 'Ngenla 24 mg' });
    const przed = h.stan();
    cichoProgram(h, 'SGA');
    h.przelicz();
    expect(h.stan()).toEqual(przed);
  });

  it('zapis stanu karty po przeliczeniu: propozycja (bez dawki podawanej), program kursu; odtworzenie daje to samo', () => {
    const h = karta({ masa: '41' });
    cichoProgram(h, 'SGA');
    h.przelicz();
    const zapis = h.api().captureState();
    expect(zapis).toMatchObject({ program: 'SGA', dailyDose: '', dailyDoseAbs: '' });
    const o = karta({ masa: '41' });
    o.api().restoreState(zapis);
    o.przelicz();
    expect(o.stan()).toEqual(h.stan());
  });
});

describe('Program kursu ustawiony bez zdarzenia, potem wpis lekarza w pole na kg', () => {
  // Wpis lekarza (dawka podawana) → monitor ustawia program kursu bez zdarzenia i przelicza kartę → lekarz wpisuje mg/kg.
  // Przeliczenie propozycji dla programu pola nie może nadpisać pola, w które lekarz właśnie pisze (pierwszy znak „0”
  // daje chwilowo tryb „kg” bez wpisu): wynik to mg/kg lekarza × masa, nie dawka programu kursu.
  it.each([['Omnitrope 10 mg', '0.04'], ['Genotropin 12 mg', '0.04'], ['Ngenla 24 mg', '0.5']])('%s, 41 kg: wpis %s mg/kg po cichej zmianie SNP → SGA', (lek, naKg) => {
    const h = karta({ masa: '41', lek });
    h.wpisz('therDailyDoseAbs', lek.startsWith('Ngenla') ? '22' : '1.2');
    cichoProgram(h, 'SGA');
    h.przelicz();
    h.wpisz('therDailyDose', naKg);
    expect(h.stan()).toMatchObject({ kotwica: 'podawana' });
    expect(Number(h.stan().podawana)).toBe(propozycja(lek, Number(naKg), 41));
  });

  it('bez masy: 0,03 mg/kg, cicha zmiana programu, poprawka na 0,04 mg/kg → zapis niesie 0,04; przy 41 kg 0,04 × 41', () => {
    const h = karta();
    h.wpisz('therDailyDose', '0.03');
    cichoProgram(h, 'SGA');
    h.przelicz();
    h.wpisz('therDailyDose', '0.04');
    expect(h.api().captureState()).toMatchObject({ dailyDose: '0.04', dailyDoseAbs: '' });
    h.wpisz('weight', '41');
    expect(Number(h.stan().podawana)).toBe(propozycja('Omnitrope 10 mg', 0.04, 41));
  });

  it('po wyjściu z pola z pustą wartością (wyczyszczenie) wraca propozycja programu kursu z notką', () => {
    const h = karta({ masa: '41' });
    h.wpisz('therDailyDoseAbs', '1.2');
    cichoProgram(h, 'SGA');
    h.przelicz();
    h.wyczysc('therDailyDose');
    const wzor = karta({ masa: '41', program: 'SGA' });
    expect(h.stan()).toEqual(wzor.stan());
    expect(notka(h)).toBe(notka(wzor));
  });
});

describe('Wyczyszczenie dawki po cichej zmianie preparatu (edycja punktu w monitorze)', () => {
  // Straż kalkulatora karty. Dawniej monitor przy otwarciu edycji punktu wpisywał do karty preparat i dawkę punktu bez
  // zdarzenia (tryb „podawana”); od P-GH-EDYCJA-KARTA (2026-12-01) edycja wpisuje tylko program punktu, więc monitor tego
  // stanu już nie tworzy. Karta może go jednak dostać inaczej: stan karty zapisany przed tą zmianą (z dawką edytowanego
  // punktu i kotwicą „podawana”, nie do odróżnienia od wpisu lekarza) albo inny cichy zapis pól. Test zostaje: wyczyszczenie
  // dawki podawanej nie może wpisać do pola na kg dawki domyślnej poprzedniego preparatu.
  it('Omnitrope 10 mg → Ngenla 24 mg bez zdarzenia, 40 kg: po wyczyszczeniu pole na kg nie pokazuje 0,025', () => {
    const h = karta({ masa: '40' });
    const lek = h.$('therDrug');
    if (!lek.options.some((o) => o.value === 'Ngenla 24 mg')) lek.options.push({ value: 'Ngenla 24 mg' });
    lek.value = 'Ngenla 24 mg';
    h.$('therDailyDose').value = '0.627';
    h.$('therDailyDoseAbs').value = '25.08';
    h.$('therDailyDoseAbs').dataset.vildaDawka = 'podawana';
    h.wyczysc('therDailyDoseAbs');
    expect(h.stan().naKg).not.toBe('0.025');
    expect(h.stan().kotwica).toBe('kg');
  });
});

describe('Bez modułu dawki (VildaGhDawka): zapis stanu karty niesie pole mg/kg jak dotąd', () => {
  const sama = [plik('gh_igf_therapy.js')];
  it('mg/kg wpisane przy 33 kg wraca po odtworzeniu', () => {
    const h = karta({ masa: '33', zrodla: sama });
    expect(h.okno.VildaGhDawka).toBeUndefined();
    h.wpisz('therDailyDose', '0.03');
    const przed = h.stan();
    const zapis = h.api().captureState();
    expect(Number(zapis.dailyDose)).toBe(0.03);
    const o = karta({ masa: '33', zrodla: sama });
    o.api().restoreState(zapis);
    o.przelicz();
    expect(Number(o.stan().naKg)).toBe(0.03);
    expect(o.stan().podawana).toBe(przed.podawana);
  });
});
