import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSrc, oknoZSilnikiem, zrodlo } from '../support/silnik-bmi.mjs';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

// P-SPOZYCIE-F5-PAL (docs/clinical/ALGORITHMS.md): PAL wybrany przez lekarza u pacjenta bez karty w bazie wraca po F5,
// a PAL domyślny dalej idzie za wiekiem i masą. Prawdziwy magazyn stanu wspólnego (vilda_persistence_adapter.js,
// vilda_persist_runtime.js), prawdziwe listy PAL i reguły ich wyboru (vilda_diet_plan_ui.js, vilda_update_prep.js,
// app.js); udawane są tylko pola formularza i pamięć karty przeglądarki. Dane wyłącznie fikcyjne.

/** Reguła karty „Szacowane spożycie energii” wycięta z app.js: kiedy PAL jest wybrany, a kiedy domyślny. */
function regulaKarty() {
  const od = appSrc.indexOf('const u=document.getElementById("intakePal");if(u){const f=parseFloat');
  const koniec = 'intakeUpdatePalDesc()}', dokad = appSrc.indexOf(koniec, od);
  if (od < 0 || dokad < 0) throw new Error('app.js nie ma reguły PAL karty „Szacowane spożycie”');
  return appSrc.slice(od, dokad + koniec.length);
}
const KARTA = regulaKarty();

function pamiec() {
  const w = new Map();
  return { getItem: k => w.get(k) ?? null, setItem: (k, v) => w.set(k, String(v)), removeItem: k => w.delete(k),
    key: i => [...w.keys()][i] ?? null, get length() { return w.size; } };
}

function pole(id, value = '') {
  return { id, tagName: 'INPUT', type: 'number', value, dataset: {}, style: {}, disabled: false, closest: () => null,
    addEventListener() {}, dispatchEvent: () => true };
}
function lista(id, wartosci = []) {
  let opcje = wartosci, wybrana = '', html = '';
  const el = { ...pole(id), tagName: 'SELECT', type: 'select-one' };
  Object.defineProperties(el, {
    value: { get: () => wybrana, set: v => { wybrana = opcje.includes(String(v)) ? String(v) : ''; } },
    innerHTML: { get: () => html, set: v => { html = String(v); opcje = [...html.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]); wybrana = opcje[0] || ''; } },
  });
  return el;
}

/** Jedno wczytanie strony: nowe okno i puste pola, ta sama pamięć karty. */
function strona({ sesja, lokalna }, { bezPol = [], pacjent = null } = {}) {
  const pola = Object.fromEntries(['age', 'ageMonths', 'weight', 'height'].map(id => [id, pole(id)]));
  pola.sex = lista('sex', ['', 'M', 'F']);
  pola.bmrInfo = pole('bmrInfo');
  pola.intakePal = lista('intakePal', ['1.2', '1.4', '1.6', '1.8', '2.0']);
  // Po F5 lista PAL planu jest pusta do pierwszego przeliczenia.
  pola.palFactor = lista('palFactor');
  for (const id of bezPol) delete pola[id];
  const nasluch = { input: [], change: [] };
  const document = { readyState: 'complete', hidden: false, removeEventListener() {},
    addEventListener(typ, f) { nasluch[typ]?.push(f); },
    dispatchEvent: () => true, getElementById: id => pola[id] || null, getElementsByName: () => [],
    querySelector: () => null, querySelectorAll: () => [] };
  if (pacjent) sesja.setItem('vildaCurrentPatientId', pacjent);
  const win = oknoZSilnikiem({ document, sessionStorage: sesja, localStorage: lokalna, setTimeout, clearTimeout, Event, CustomEvent,
    removeEventListener() {}, dispatchEvent: () => true, vildaAppOnReady() {}, updatePalDescription() {},
    vildaAppSetTrustedHtml(el, html) { el.innerHTML = html; }, vildaAppClearHtml(el) { el.innerHTML = ''; } });
  const okno = vm.createContext(win);
  for (const plik of ['vilda_diet_plan_ui.js', 'vilda_update_prep.js', 'vilda_persistence_adapter.js', 'vilda_persist_runtime.js']) {
    vm.runInContext(zrodlo(plik), okno, { filename: plik });
  }
  win.VildaPersistRuntime.init();
  const karta = new Function('window', 'document', 'd', 'energyPopulateIntakePalSelect', 'intakeUpdatePalDesc', KARTA);
  return { win, pola,
    /** Zmiana pola przez lekarza (`change`); samo `input` bez niej to wartość wstawiona przez aplikację. */
    wpisz(wartosci, typy = ['input', 'change']) {
      for (const [id, v] of Object.entries(wartosci)) {
        pola[id].value = v;
        for (const type of typy) for (const f of nasluch[type]) f({ type, target: pola[id], isTrusted: typy.length > 1 });
      }
    },
    /** Kolejność z app.js: najpierw PAL planu, potem karta. */
    przelicz() {
      win.VildaUpdatePrep.prepareCurrentAutomaticPlanPal();
      karta(win, document, { ageDec: Number(pola.age.value) + Number(pola.ageMonths.value || 0) / 12 }, win.energyPopulateIntakePalSelect, () => {});
    },
    /** Prawdziwe kliknięcie PAL w „Drodze do normy” (vilda_bmi_journey.js): ustawia pole bez zdarzenia input ani change. */
    drogaDoNormy(pal) {
      const guzik = { disabled: false, getAttribute: a => ({ 'data-journey': 'pal', 'data-key': pal })[a] ?? null };
      new Function('w', 'd', `${wytnijFunkcje(zrodlo('vilda_bmi_journey.js'), 'onClick')}; return onClick;`)(win, document)({ target: { closest: () => guzik } });
    },
    zapisz() { win.vildaPersistFlushNow({ force: true }); return win.VildaPersistence.readShared()?._vildaPersist?.globals?.wybranePal; },
    odtworz() { win.vildaPersistRestoreAll(); win.vildaPersistRestoreFinishNow(); vi.advanceTimersByTime(1000); },
    get karta() { return pola.intakePal.value; }, get plan() { return pola.palFactor.value; },
  };
}

const DZIECKO = { age: '13', ageMonths: '0', sex: 'M', height: '158', weight: '46' };
/** Pierwsza strona z wpisanym pacjentem i, jeśli podano, PAL wybranym przez lekarza. */
function wpis(pamieci, { pacjent = DZIECKO, karta = null, plan = null, droga = null, ...opcje } = {}) {
  const s = strona(pamieci, opcje);
  s.odtworz(); s.wpisz(pacjent); s.przelicz();
  // Wartości domyślne też trafiają do zapisanego formularza; od wybranych odróżnia je tylko ślad wyboru.
  s.wpisz({ palFactor: s.plan, intakePal: s.karta }, ['input']);
  if (karta) s.wpisz({ intakePal: karta });
  if (plan) s.wpisz({ palFactor: plan });
  // Najpierw zapis, żeby kopia pól miała jeszcze PAL domyślny.
  if (droga) { s.zapisz(); s.drogaDoNormy(droga); s.przelicz(); }
  s.slad = s.zapisz();
  return s;
}
function f5(pamieci, opcje) { const s = strona(pamieci, opcje); s.odtworz(); s.odtworzone = { karta: s.karta, plan: s.plan }; s.przelicz(); return s; }

let pamieci;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-17T13:00:00Z')); pamieci = { sesja: pamiec(), lokalna: pamiec() }; });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('P-SPOZYCIE-F5-PAL • PAL wybrany przez lekarza u pacjenta bez karty', () => {
  it('PAL 1,8 w „Szacowanym spożyciu” zostaje po dwóch F5, a PAL planu dalej jest domyślny', () => {
    expect(wpis(pamieci, { karta: '1.8' }).slad).toEqual({ intakePal: '1.8' });
    for (const _ of [1, 2]) {
      const po = f5(pamieci);
      expect([po.karta, po.plan]).toEqual(['1.8', '1.6']);
      expect(po.win.__vildaPlanPalTouched).not.toBe(true);
      expect(po.zapisz()).toEqual({ intakePal: '1.8' });
    }
  });

  it('PAL 1,8 w „Zaleceniach dietetycznych” zostaje po F5 i prowadzi kartę', () => {
    expect(wpis(pamieci, { plan: '1.8' }).slad).toEqual({ palFactor: '1.8' });
    const po = f5(pamieci);
    expect([po.karta, po.plan]).toEqual(['1.8', '1.8']);
    expect(po.win.__vildaPlanPalTouched).toBe(true);
  });

  it('PAL 1,8 z „Drogi do normy” (konto Free, gość) zostaje po dwóch F5 i prowadzi kartę', () => {
    const s = wpis(pamieci, { pacjent: { ...DZIECKO, height: '168', weight: '76' }, droga: '1.8' });
    expect([s.karta, s.plan]).toEqual(['1.8', '1.8']);
    expect(s.slad).toEqual({ palFactor: '1.8' });
    for (const _ of [1, 2]) {
      const po = f5(pamieci);
      expect([po.karta, po.plan]).toEqual(['1.8', '1.8']);
      expect(po.zapisz()).toEqual({ palFactor: '1.8' });
    }
  });

  it('PAL karty ograniczony listą dla nowego wieku wraca po F5 taki, jaki był na ekranie', () => {
    const s = wpis(pamieci, { karta: '2.0' });
    s.wpisz({ age: '5', height: '110', weight: '19' }); s.przelicz();
    const przed = s.karta;
    expect(['2.0', s.plan]).not.toContain(przed);
    expect(s.zapisz()).toEqual({ intakePal: przed });
    expect(f5(pamieci).karta).toBe(przed);
  });

  it('wybrany PAL zostaje także po zmianie masy po F5', () => {
    wpis(pamieci, { karta: '1.8' });
    const po = f5(pamieci);
    po.wpisz({ height: '168', weight: '76' }); po.przelicz();
    expect([po.karta, po.plan]).toEqual(['1.8', '1.4']);
  });

  it.each([
    ['dziecko 13 lat', DZIECKO, '1.6'],
    ['dziecko 13 lat z nadmiarem masy', { ...DZIECKO, height: '168', weight: '76' }, '1.4'],
    ['dorosły 35 lat', { age: '35', ageMonths: '0', sex: 'M', height: '180', weight: '95' }, '1.6'],
  ])('PAL domyślny nie staje się wybrany (%s)', (_, pacjent, domyslny) => {
    expect(wpis(pamieci, { pacjent }).slad).toBeUndefined();
    const po = f5(pamieci);
    expect([po.karta, po.plan]).toEqual([domyslny, domyslny]);
    expect(po.zapisz()).toBeUndefined();
  });

  it('PAL domyślny po F5 dalej idzie za masą', () => {
    wpis(pamieci);
    const po = f5(pamieci);
    po.wpisz({ height: '168', weight: '76' }); po.przelicz();
    expect([po.karta, po.plan]).toEqual(['1.4', '1.4']);
  });

  it('strona bez pól PAL (np. DocPro) nie gubi wyboru', () => {
    wpis(pamieci, { karta: '1.8' });
    const docpro = strona(pamieci, { bezPol: ['intakePal', 'palFactor'] });
    docpro.odtworz();
    expect(docpro.zapisz()).toEqual({ intakePal: '1.8' });
    expect(f5(pamieci).karta).toBe('1.8');
  });

  it('pacjent z kartą w bazie: ślad znika, a jego PAL domyślny zostaje domyślny', () => {
    wpis(pamieci, { karta: '1.8' });
    const inny = strona(pamieci, { pacjent: 'fikcyjny-pacjent-z-karta' });
    inny.odtworz();
    expect(inny.win.__vildaIntakePalTouched).not.toBe(true);
    inny.wpisz(DZIECKO); inny.przelicz();
    expect(inny.zapisz()).toBeUndefined();
    inny.wpisz({ intakePal: '2.0' });
    expect(inny.zapisz()).toBeUndefined();
  });

  it('PAL domyślny z wczytanych danych kasuje dawny ślad wyboru', () => {
    const s = wpis(pamieci, { karta: '1.8' });
    // Znaczniki po wczytaniu danych bez wyboru lekarza (vildaPalPoWczytaniu).
    s.win.__vildaIntakePalTouched = false; s.win.__vildaIntakePalDefault = null;
    s.przelicz();
    expect(s.karta).toBe('1.6');
    expect(s.zapisz()).toBeUndefined();
  });

  it.each([['karty', 'karta', 'intakePal', '__vildaIntakePalTouched'], ['planu', 'plan', 'palFactor', '__vildaPlanPalTouched']])(
    'ślad PAL %s bez tej samej wartości w zapisanym formularzu nie działa', (_, gdzie, id, znacznik) => {
      wpis(pamieci, { [gdzie]: '1.8' });
      const stan = JSON.parse(pamieci.sesja.getItem('sharedUserData') ?? pamieci.lokalna.getItem('sharedUserData'));
      stan._vildaPersist.byId[id] = '1.6';
      const s = strona(pamieci);
      s.win.VildaPersistence.writeShared(stan, { force: true });
      const po = f5(pamieci);
      expect(po[gdzie]).toBe('1.6');
      expect(po.win[znacznik]).not.toBe(true);
    });
});

describe('P-SPOZYCIE-F5-PAL • porównanie szkicu, zanim plan wypełni listę diety', () => {
  const dane = zrodlo('vilda_data_import_export.js');
  const pola = { dietLevel: { id: 'dietLevel' } };
  const tenSam = (widoczny, sesja, f = id => pola[id] || null) => new Function('de', 'f',
    `${wytnijFunkcje(dane, 'sameFormFacts')}; ${wytnijFunkcje(dane, 'keptVisitFormFacts')}; ${wytnijFunkcje(dane, 'sameKeptVisitForm')}; return sameKeptVisitForm;`)(structuredClone, f)(widoczny, sesja, false);
  const szkic = plan => ({ name: 'Fikcyjny Anonim', user: { sex: 'M', age: 13, ageMonths: 0, height: 168, weight: 76 },
    advanced: { data: { measurements: [] } }, intake: { pal: '1.8', history: null, estKcalPerDay: null },
    plan: { palFactor: 1.4, palWybrany: false, dietLevel: 'light', dietaWybrana: false, ...plan } });

  it('brak diety domyślnej tuż po F5 nie jest różnicą', () => {
    expect(tenSam(szkic({ dietLevel: null }), szkic())).toBe(true);
  });
  it('strona bez pola diety (DocPro) nie dostaje tej ulgi', () => {
    expect(tenSam(szkic({ dietLevel: null }), szkic(), () => null)).toBe(false);
  });
  it.each([
    ['dieta wybrana przez lekarza', szkic({ dietLevel: null }), szkic({ dietaWybrana: true })],
    ['inna dieta w formularzu', szkic({ dietLevel: 'moderate' }), szkic()],
    ['inny PAL planu', szkic({ dietLevel: null, palFactor: 1.6 }), szkic()],
    ['inny PAL karty', { ...szkic({ dietLevel: null }), intake: { pal: '1.4', history: null, estKcalPerDay: null } }, szkic()],
  ])('nadal odróżnia szkice: %s', (_, widoczny, sesja) => {
    expect(tenSam(widoczny, sesja)).toBe(false);
  });
});
