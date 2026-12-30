import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zrodlo } from '../support/silnik-bmi.mjs';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

// P-SPOZYCIE-F5-DIETA (docs/clinical/ALGORITHMS.md): dieta i strategia wybrane przez lekarza u pacjenta bez karty w bazie
// wracają po F5, a domyślne dalej idą za danymi. Prawdziwy magazyn stanu wspólnego, prawdziwe odtwarzanie diety
// (vilda_data_import_export.js) i prawdziwe reguły wyboru diety i strategii, wycięte z planu i z „Zaleceń
// dietetycznych”; udawane są tylko pola formularza, lista diet i pamięć karty przeglądarki. Dane wyłącznie fikcyjne.

const wytnij = (plik, od, koniec) => {
  const src = zrodlo(plik), a = src.indexOf(od), b = src.indexOf(koniec, a);
  if (a < 0 || b < 0) throw new Error(`${plik}: nie ma fragmentu ${od}`);
  return src.slice(a, b + koniec.length);
};
/** Plan: dieta wybrana zostaje, gdy jest na nowej liście; inaczej domyślna. */
const REGULA_DIETY = wytnij('vilda_diet_plan_ui.js', 'const E=document.getElementById("dietLevel"),I=E?', '(E.value=I);');
/** „Zalecenia dietetyczne”: bez wyboru lekarza przełączniki dostają strategię domyślną. */
const REGULA_STRATEGII = wytnij('vilda_diet_recommendations.js', 'if(d&&r&&!y&&window.__vildaDietStrategyTouched!==!0)', ':(d.checked=!0,r.checked=!1)}');
const ZNACZNIK_STRATEGII = wytnij('vilda_diet_recommendations.js', 'window.document.addEventListener("change",function(e){var t=e&&e.target;t&&(t.id==="reduceToggle"', '},!0)');

function pamiec() {
  const w = new Map();
  return { getItem: k => w.get(k) ?? null, setItem: (k, v) => w.set(k, String(v)), removeItem: k => w.delete(k),
    key: i => [...w.keys()][i] ?? null, get length() { return w.size; } };
}

/** Jedno wczytanie strony: puste pola i pusta lista diet, ta sama pamięć karty. */
function strona({ sesja, lokalna }, { bezPol = [], pacjent = null, wizyta = null } = {}) {
  const nasluch = { input: [], change: [], 'vilda:home-encounter-resumed': [] };
  const wyslij = (type, target, isTrusted = false) => nasluch[type]?.forEach(f => f({ type, target, isTrusted }));
  const pole = (id, reszta = {}) => ({ id, tagName: 'INPUT', type: 'number', value: '', dataset: {}, style: {}, disabled: false,
    closest: () => null, addEventListener() {}, dispatchEvent(e) { wyslij(e.type, this); return true; }, ...reszta });
  const pola = Object.fromEntries(['age', 'ageMonths', 'weight', 'height'].map(id => [id, pole(id)]));
  for (const id of ['reduceToggle', 'stabilizationToggle']) pola[id] = pole(id, { type: 'checkbox', checked: false, value: 'on' });
  let opcje = [], dieta = '';
  pola.dietLevel = Object.defineProperties(pole('dietLevel', { tagName: 'SELECT', type: 'select-one' }), {
    value: { get: () => dieta, set: v => { dieta = opcje.includes(String(v)) ? String(v) : ''; } },
    options: { get: () => opcje.map(value => ({ value })) },
  });
  for (const id of bezPol) delete pola[id];
  const document = { readyState: 'complete', hidden: false, removeEventListener() {}, dispatchEvent: () => true,
    addEventListener(typ, f) { nasluch[typ]?.push(f); }, getElementById: id => pola[id] || null, getElementsByName: () => [],
    querySelector: () => null, querySelectorAll: () => [], documentElement: { classList: { contains: () => false, add() {}, remove() {} } } };
  if (pacjent) sesja.setItem('vildaCurrentPatientId', pacjent);
  const win = { document, sessionStorage: sesja, localStorage: lokalna, setTimeout, clearTimeout, Event, CustomEvent, console,
    location: { pathname: '/index.html' }, navigator: {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    vildaAppOnReady() {}, vildaLogSwallowedCatch() {} };
  // Gabinet: tryb i identyfikator wizyty tak jak VildaHomeEncounter.state; po F5 wznawia ją dopiero wznow().
  let otwarta = wizyta;
  win.VildaHomeEncounter = { state: id => ({ mode: 'browse', visitId: null, ...(id === pacjent ? otwarta : null) }) };
  win.window = win; win.self = win; win.parent = win; win.top = win; document.defaultView = win;
  const okno = vm.createContext(win);
  for (const plik of ['vilda_persistence_adapter.js', 'vilda_data_import_export.js', 'vilda_persist_runtime.js']) {
    vm.runInContext(zrodlo(plik), okno, { filename: plik });
  }
  win.VildaPersistRuntime.init();
  // Moduł „Zaleceń dietetycznych” startuje po odtworzeniu formularza, więc zdarzeń odtwarzania nie słyszy.
  let zalecenia = false;
  return { win, pola,
    wpisz(wartosci) { for (const [id, v] of Object.entries(wartosci)) { pola[id].value = v; wyslij('input', pola[id], true); wyslij('change', pola[id], true); } },
    /** „Zalecenia dietetyczne” → „Zastosuj”: oba przełączniki i zdarzenia dla obu. */
    strategia(ktora) {
      pola.reduceToggle.checked = ktora === 'reduction'; pola.stabilizationToggle.checked = ktora === 'stabilization';
      for (const id of ['reduceToggle', 'stabilizationToggle']) { wyslij('input', pola[id]); wyslij('change', pola[id]); }
    },
    /** „Droga do normy” ustawia pole bez zdarzenia; znacznik wyboru stawia dopiero plan. */
    dieta(ktora, plan) { pola.dietLevel.value = ktora; this.przelicz(plan); },
    /** Jedno przeliczenie planu: lista diet, dieta domyślna i strategia domyślna dla tych danych. */
    przelicz({ diety = ['light', 'moderate', 'intense'], dieta: domyslna = 'moderate', strategia: s = 'stabilization' } = {}) {
      if (!zalecenia) { zalecenia = true; new Function('window', ZNACZNIK_STRATEGII)(win); }
      // Bez planu diet (np. masa w normie) plan czyści listę i nie rusza znacznika wyboru.
      if (pola.dietLevel && !diety.length) { opcje = []; dieta = ''; }
      else if (pola.dietLevel) new Function('document', 'a', 'h', 'Ce', REGULA_DIETY)(document, win, diety.map(key => ({ key })), () => { opcje = diety; dieta = domyslna; });
      if (pola.reduceToggle) new Function('window', 'd', 'r', 'y', 'dietDefaultStrategyFromDom', REGULA_STRATEGII)(win, pola.reduceToggle, pola.stabilizationToggle, false, () => s);
    },
    plan: () => win.VildaDataImportExport.captureCurrentUserDataReadOnly().plan,
    zapisz() { win.vildaPersistFlushNow({ force: true }); return win.VildaPersistence.readShared()?._vildaPersist?.globals?.wybranaDieta; },
    odtworz() { win.vildaPersistRestoreAll(); win.vildaPersistRestoreFinishNow(); vi.advanceTimersByTime(1000); },
    sladWizyty: () => win.VildaPersistence.readShared()?._vildaPersist?.globals?.strategiaWizyty,
    wznow(stan, refused) {
      otwarta = stan; win.debouncedUpdate = vi.fn();
      nasluch['vilda:home-encounter-resumed'].forEach(f => f({ detail: { patientId: pacjent, refused } }));
    },
    get stan() { return { dieta: pola.dietLevel?.value, strategia: pola.stabilizationToggle?.checked ? 'stabilization' : pola.reduceToggle?.checked ? 'reduction' : null }; },
  };
}

const DZIECKO = { age: '13', ageMonths: '0', height: '168', weight: '76' };
function wpis(pamieci, { dieta = null, strategia = null, plan, ...opcje } = {}) {
  const s = strona(pamieci, opcje);
  s.odtworz(); s.wpisz(DZIECKO); s.przelicz(plan);
  if (strategia) { s.strategia(strategia); s.przelicz(plan); }
  // Najpierw zapis, żeby kopia pól miała jeszcze dietę domyślną.
  if (dieta) { s.zapisz(); s.dieta(dieta, plan); }
  s.slad = s.zapisz();
  return s;
}
/** F5: odtworzenie, a potem pierwsze przeliczenie planu. */
function f5(pamieci, { plan, ...opcje } = {}) {
  const s = strona(pamieci, opcje);
  s.odtworz(); s.tuzPo = s.plan(); s.przelicz(plan);
  return s;
}

let pamieci;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-17T13:00:00Z')); pamieci = { sesja: pamiec(), lokalna: pamiec() }; });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('P-SPOZYCIE-F5-DIETA • dieta i strategia wybrane przez lekarza u pacjenta bez karty', () => {
  it('„Redukcja masy” zostaje po dwóch F5, choć domyślna jest stabilizacja', () => {
    expect(wpis(pamieci, { strategia: 'reduction' }).slad).toEqual({ strategia: 'reduction' });
    for (const _ of [1, 2]) {
      const po = f5(pamieci);
      expect(po.stan.strategia).toBe('reduction');
      expect(po.win.__vildaDietStrategyTouched).toBe(true);
      expect(po.zapisz()).toEqual({ strategia: 'reduction' });
    }
  });

  it('„Stabilizacja masy” zostaje po F5, choć domyślna jest redukcja', () => {
    const plan = { strategia: 'reduction' };
    expect(wpis(pamieci, { strategia: 'stabilization', plan }).slad).toEqual({ strategia: 'stabilization' });
    expect(f5(pamieci, { plan }).stan.strategia).toBe('stabilization');
  });

  it('zmiana wyboru w „Zaleceniach dietetycznych” na Starcie (zdarzenie tylko dla zaznaczonego pola): zostaje ostatni', () => {
    const s = wpis(pamieci);
    for (const [tak, nie] of [['reduceToggle', 'stabilizationToggle'], ['stabilizationToggle', 'reduceToggle']]) {
      s.pola[nie].checked = false; s.pola[tak].checked = true; s.pola[tak].dispatchEvent(new Event('change')); s.zapisz();
    }
    expect(f5(pamieci, { plan: { strategia: 'reduction' } }).stan.strategia).toBe('stabilization');
  });

  it('dieta z „Drogi do normy” (bez zdarzenia) zostaje po dwóch F5 i od razu jest w porównywanym formularzu', () => {
    expect(wpis(pamieci, { dieta: 'light' }).slad).toEqual({ dietLevel: 'light' });
    for (const _ of [1, 2]) {
      const po = f5(pamieci);
      expect(po.tuzPo).toMatchObject({ dietLevel: 'light', dietaWybrana: true });
      expect(po.stan.dieta).toBe('light');
      expect(po.zapisz()).toEqual({ dietLevel: 'light' });
    }
  });

  it('zapis przed pierwszym przeliczeniem planu nie gubi wybranej diety', () => {
    wpis(pamieci, { dieta: 'light', strategia: 'reduction' });
    const po = strona(pamieci);
    po.odtworz();
    expect(po.zapisz()).toEqual({ dietLevel: 'light', strategia: 'reduction' });
    expect(f5(pamieci).stan).toEqual({ dieta: 'light', strategia: 'reduction' });
  });

  it('po poprawieniu masy na taką bez planu diet szkic i formularz po F5 nadal są zgodne', () => {
    const s = wpis(pamieci, { dieta: 'light' }), bezPlanu = { diety: [] };
    s.przelicz(bezPlanu); s.zapisz();
    const przed = s.plan(), po = f5(pamieci, { plan: bezPlanu });
    expect(przed).toMatchObject({ dietLevel: null, dietaWybrana: true });
    expect(po.tuzPo).toEqual(przed);
    expect(po.plan()).toEqual(przed);
  });

  it('dieta i strategia domyślne nie stają się wybrane i dalej idą za danymi', () => {
    expect(wpis(pamieci).slad).toBeUndefined();
    const po = f5(pamieci);
    expect(po.tuzPo).toMatchObject({ dietaWybrana: false });
    expect(po.stan).toEqual({ dieta: 'moderate', strategia: 'stabilization' });
    po.przelicz({ dieta: 'light', strategia: 'reduction' });
    expect(po.stan).toEqual({ dieta: 'light', strategia: 'reduction' });
    expect(po.zapisz()).toBeUndefined();
  });

  it('gdy wybranej diety nie ma na liście dla obecnych danych, zostaje domyślna, a nie inna podstawiona', () => {
    wpis(pamieci, { dieta: 'intense' });
    const po = f5(pamieci, { plan: { diety: ['light', 'moderate'], dieta: 'light' } });
    expect(po.stan.dieta).toBe('light');
    expect(po.zapisz()?.dietLevel).not.toBe('intense');
  });

  it('strona bez pól diety i strategii (np. DocPro) nie gubi wyboru', () => {
    wpis(pamieci, { dieta: 'light', strategia: 'reduction' });
    const docpro = strona(pamieci, { bezPol: ['dietLevel', 'reduceToggle', 'stabilizationToggle'] });
    docpro.odtworz();
    expect(docpro.zapisz()).toEqual({ dietLevel: 'light', strategia: 'reduction' });
    expect(f5(pamieci).stan).toEqual({ dieta: 'light', strategia: 'reduction' });
  });

  it('pacjent z kartą w bazie nie dostaje wyboru poprzedniej osoby, a ślad znika', () => {
    wpis(pamieci, { dieta: 'light', strategia: 'reduction' });
    const inny = strona(pamieci, { pacjent: 'fikcyjny-pacjent-z-karta' });
    inny.odtworz();
    expect(inny.plan()).toMatchObject({ dietaWybrana: false });
    inny.wpisz(DZIECKO); inny.przelicz();
    expect(inny.stan.dieta).toBe('moderate');
    expect(inny.zapisz()).toBeUndefined();
  });

  it.each([['dieta', { dieta: 'light' }, { dietLevel: 'moderate' }, 'moderate'],
    ['strategia', { strategia: 'reduction' }, { reduceToggle: false, stabilizationToggle: true }, 'reduction', { strategia: 'reduction' }]])(
    'ślad bez tej samej wartości w zapisanym formularzu nie działa, zostaje domyślna: %s', (co, wybor, byId, wynik, plan) => {
      wpis(pamieci, wybor);
      const stan = JSON.parse(pamieci.sesja.getItem('sharedUserData') ?? pamieci.lokalna.getItem('sharedUserData'));
      Object.assign(stan._vildaPersist.byId, byId);
      strona(pamieci).win.VildaPersistence.writeShared(stan, { force: true });
      expect(f5(pamieci, { plan }).stan[co]).toBe(wynik);
    });
});

describe('P-STRATEGIA-F5-WIZYTA • strategia wybrana w otwartej wizycie pacjenta z kartą', () => {
  const pacjent = 'fikcyjny-pacjent-z-karta', wizyta = { mode: 'new', visitId: 'fikcyjna-wizyta-1' };
  const SLAD = { patientId: pacjent, visitId: wizyta.visitId, strategia: 'reduction' };
  const wybor = (opcje = {}) => wpis(pamieci, { pacjent, wizyta, strategia: 'reduction', ...opcje });

  it.each(['new', 'edit'])('wraca po dwóch F5 dopiero po wznowieniu tej samej wizyty (%s)', mode => {
    // Dietę i PAL oddaje sesja wizyty, więc ślad ma tylko strategię.
    expect(wybor({ wizyta: { ...wizyta, mode }, dieta: 'light' }).slad).toBeUndefined();
    for (const _ of [1, 2]) {
      const po = f5(pamieci, { pacjent });
      expect(po.stan.strategia).toBe('stabilization');
      // Autozapis przed wznowieniem nie gubi śladu.
      po.zapisz();
      po.wznow({ ...wizyta, mode });
      expect(po.win.debouncedUpdate).toHaveBeenCalledTimes(1);
      po.przelicz();
      expect(po.stan.strategia).toBe('reduction');
      po.zapisz();
      expect(po.sladWizyty()).toEqual(SLAD);
    }
  });

  it('„Stabilizacja masy” też wraca', () => {
    const plan = { strategia: 'reduction' };
    wybor({ strategia: 'stabilization', plan });
    const po = f5(pamieci, { pacjent, plan });
    po.wznow(wizyta); po.przelicz(plan);
    expect(po.stan.strategia).toBe('stabilization');
  });

  it.each([
    ['inna wizyta tej osoby', pacjent, { mode: 'new', visitId: 'fikcyjna-wizyta-2' }, false],
    ['inna osoba', 'fikcyjny-pacjent-drugi', wizyta, false],
    ['wizyta tylko do odczytu', pacjent, { mode: 'browse', visitId: wizyta.visitId }, true],
  ])('nie przechodzi: %s', (_, kto, otwarta, refused) => {
    wybor();
    const po = f5(pamieci, { pacjent: kto });
    po.wznow(otwarta, refused); po.przelicz();
    expect(po.stan.strategia).toBe('stabilization');
    expect(po.win.debouncedUpdate).not.toHaveBeenCalled();
    po.zapisz();
    if (!refused) expect(po.sladWizyty()).toBeUndefined();
  });

  it('strategia domyślna, wizyta zamknięta i pacjent bez karty nie zostawiają śladu wizyty', () => {
    for (const opcje of [{ strategia: null }, { wizyta: { ...wizyta, mode: 'browse' } }, { pacjent: null, wizyta: null }]) {
      pamieci = { sesja: pamiec(), lokalna: pamiec() };
      expect(wybor(opcje).sladWizyty()).toBeUndefined();
    }
  });

  it('wybór zrobiony po F5, jeszcze przed wznowieniem, jest ważniejszy niż ślad', () => {
    wybor();
    const po = f5(pamieci, { pacjent });
    po.strategia('stabilization'); po.wznow(wizyta); po.przelicz({ strategia: 'reduction' });
    expect(po.stan.strategia).toBe('stabilization');
  });

  it('niedostępna stabilizacja nie jest przywracana', () => {
    wybor({ strategia: 'stabilization', plan: { strategia: 'reduction' } });
    const po = f5(pamieci, { pacjent, plan: { strategia: 'reduction' } });
    po.pola.stabilizationToggle.disabled = true; po.wznow(wizyta);
    expect(po.stan.strategia).toBe('reduction');
    expect(po.win.__vildaDietStrategyTouched).not.toBe(true);
  });

  it('strona bez Gabinetu i pól strategii (DocPro, Klirens) zostawia ślad', () => {
    wybor();
    const docpro = strona(pamieci, { pacjent, bezPol: ['dietLevel', 'reduceToggle', 'stabilizationToggle'] });
    docpro.odtworz(); docpro.zapisz();
    expect(docpro.sladWizyty()).toEqual(SLAD);
  });
});

describe('P-SPOZYCIE-F5-DIETA • nazwisko wpisane po pomiarach', () => {
  const dane = zrodlo('vilda_data_import_export.js');
  const kopia = (advName, wyniki) => {
    const s = strona(pamieci);
    s.pola.name = { ...s.pola.age, id: 'name', type: 'text', value: advName };
    if (advName !== null) s.pola.advName = { ...s.pola.name, id: 'advName' };
    s.win.advancedGrowthData = wyniki;
    return s.win.VildaDataImportExport.collectUserData().advanced;
  };

  it.each([['wpisane', '', 'Fikcyjny Nowy'], ['poprawione', 'Fikcyjny Dawny', 'Fikcyjny Nowy'], ['skasowane', 'Fikcyjny Dawny', '']])(
    'szkic i zapis mają w wynikach wzrastania obecne nazwisko (%s)', (_, dawne, obecne) => {
    const wyniki = { name: dawne, measurements: [{ ageMonths: 144, height: 160, weight: 60 }] };
    const zapis = kopia(obecne, wyniki);
    expect(zapis).toMatchObject({ name: obecne, data: { name: obecne, measurements: [{ ageMonths: 144, height: 160, weight: 60 }] } });
    // Odczyt nie zmienia wyników w pamięci strony.
    expect(wyniki.name).toBe(dawne);
  });

  it('strona bez pola nazwiska z wyników (np. Klirens) zostawia kopię bez zmian', () => {
    expect(kopia(null, { name: 'Fikcyjny Dawny', measurements: [] }).data.name).toBe('Fikcyjny Dawny');
  });

  it('bez obliczonych wyników wzrastania zapis nie dostaje nowego pola', () => {
    expect(kopia('Fikcyjny Nowy', { measurements: [] }).data).toEqual({ measurements: [] });
  });

  it('inne nazwisko dalej oznacza inny szkic', () => {
    const tenSam = new Function('de', 'f', `${wytnijFunkcje(dane, 'sameFormFacts')}; ${wytnijFunkcje(dane, 'keptVisitFormFacts')}; ${wytnijFunkcje(dane, 'sameKeptVisitForm')}; return sameKeptVisitForm;`)(structuredClone, () => null);
    const szkic = name => ({ name, user: { age: 13 }, advanced: { name, data: { name, measurements: [] } } });
    expect(tenSam(szkic('Fikcyjny Nowy'), szkic('Fikcyjny Nowy'), false)).toBe(true);
    expect(tenSam(szkic('Fikcyjny Nowy'), szkic('Fikcyjny Dawny'), false)).toBe(false);
  });
});
