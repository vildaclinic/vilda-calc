import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-FORMULARZ-KOPIA — formularz „Dodaj punkt” monitora leczenia otyłości a kopia robocza karty przeglądarki.
// Monitor czyścił pola z kodu, bez zdarzeń, więc kopia robocza trzymała wartości właśnie dodanej wizyty i F5 wpisywało je
// z powrotem. Prawdziwe są: monitor, moduł cykli i dziennika, adapter i kopia robocza (vilda_persist_runtime.js); atrapą
// jest tylko DOM i magazyn przeglądarki. F5 to nowa strona na tym samym magazynie. Dane wyłącznie FIKCYJNE.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');
const PID = 'fikcyjna-pacjentka-kopii';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const POLA = ['obesityAge', 'obesityAgeMonths', 'obesityWeight', 'obesityHeight', 'obesityDate', 'obesityDose', 'obesityMonDrug'];
const WPIS = ['13', '7', '74,3', '163,4', '2026-06-16', '2,4 mg / tydz.', 'wegovy'];
const P = (id, type, dateISO, ageMonths, weight, height) => ({ id, type, dateISO, ageYears: 12, ageMonths, weight, height,
  bmi: height ? +(weight / (height / 100) ** 2).toFixed(1) : null, drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.' });
// Kontynuacja z marca jest bez wzrostu (przy Kontynuacji wzrost jest opcjonalny).
const PUNKTY = [P('p-start', 'start', '2026-01-14', 6, 80, 156), P('p-mar', 'continue', '2026-03-14', 8, 78, null), P('p-maj', 'continue', '2026-05-14', 10, 76, 157)];

function magazyn() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}

/** Samodzielna strona DocPro na podanych magazynach karty. Nowa strona na tych samych magazynach = F5. */
function strona(sesja, trwaly) {
  const elementy = new Map(), nasluchy = {};
  const dodaj = (gdzie, typ, f) => { (gdzie[typ] ||= []).push(f); };
  const element = (id = '', tag = 'DIV') => {
    const e = { id, tagName: tag, type: tag === 'INPUT' ? 'text' : '', value: '', dataset: {}, style: {}, hidden: false, disabled: false, className: '',
      options: [], textContent: '', innerHTML: '', nasluchy: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener: (typ, f) => dodaj(e.nasluchy, typ, f), removeEventListener() {}, appendChild: (d) => d, insertBefore: (d) => d, removeChild: (d) => d,
      setAttribute(n, v) { e[`@${n}`] = String(v); }, getAttribute: (n) => e[`@${n}`] ?? null, removeAttribute(n) { delete e[`@${n}`]; }, hasAttribute: (n) => `@${n}` in e,
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, scrollIntoView() {}, focus() {},
      // Zdarzenie idzie jak w przeglądarce: najpierw nasłuch dokumentu (przechwytujący), potem samego pola.
      dispatchEvent: (z) => { zdarzenie(e, z.type, false); return true; } };
    return e;
  };
  const zdarzenie = (cel, type, isTrusted) => {
    const z = { type, target: cel, isTrusted };
    for (const f of [...(nasluchy[type] || []), ...(cel.nasluchy[type] || [])]) f(z);
  };
  for (const id of POLA) elementy.set(id, element(id, id === 'obesityMonDrug' ? 'SELECT' : 'INPUT'));
  const lek = elementy.get('obesityMonDrug');
  lek.options = [{ value: '', text: '– wybierz –' }, { value: 'wegovy', text: WEGOVY }].map((o) => ({ ...o, getAttribute: () => null }));
  Object.defineProperty(lek, 'value', { get: () => lek.options[lek.selectedIndex]?.value ?? '', set: (v) => { lek.selectedIndex = lek.options.findIndex((o) => o.value === String(v)); } });
  lek.selectedIndex = 0;
  for (const id of ['obesityTherapyTableWrap', 'obesityTherapyActionMsg', 'obesityEditBar', 'obesityDoseHints', 'obesityTherapyAssign']) elementy.set(id, element(id));
  const document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: element('', 'HTML'), body: element('', 'BODY'),
    addEventListener: (typ, f) => dodaj(nasluchy, typ, f), removeEventListener() {},
    dispatchEvent: (z) => { for (const f of nasluchy[z.type] || []) f(z); return true; },
    getElementById: (id) => elementy.get(id) || null, getElementsByName: () => [], querySelector: () => null, querySelectorAll: () => [],
    createElement: (t) => element('', t.toUpperCase()), createTextNode: () => element('', '#TEXT') };
  const window = new EventTarget();
  Object.assign(window, { document, sessionStorage: sesja, localStorage: trwaly, setTimeout, clearTimeout, Event, CustomEvent, confirm: () => true, alert() {},
    vildaAppOnReady() {}, VildaPanelPacjent: { nieaktualny: () => false }, _vildaCurrentPatientId: null, getComputedStyle: () => ({ display: 'block' }) });
  Object.assign(window, { window, self: window, top: window, parent: window });
  sesja.setItem('vildaCurrentPatientId', PID);
  const wczytaj = (plik) => new Function('window', 'globalThis', 'document', 'getComputedStyle', zrodlo(plik))(window, window, document, window.getComputedStyle);
  wczytaj('vilda_persistence_adapter.js');
  wczytaj('vilda_persist_runtime.js');
  window.VildaPersistRuntime.init();
  loadBrowserScript('vilda_cykle_leczenia.js', window);
  wczytaj('obesity_therapy_monitor.js');
  const pola = () => POLA.map((id) => elementy.get(id).value);
  return {
    window, pola,
    wpisz(id, wartosc) { elementy.get(id).value = wartosc; zdarzenie(elementy.get(id), id === 'obesityMonDrug' ? 'change' : 'input', true); },
    wpisCaly() { WPIS.forEach((v, i) => this.wpisz(POLA[i], v)); expect(pola()).toEqual(WPIS); },
    kopia() { const byId = window.VildaPersistence.readSharedPersist({ ensurePersist: false })?.byId || {}; return POLA.map((id) => byId[id] ?? ''); },
    lista: () => window.obesityTherapyPoints.map((p) => `${p.type} ${p.dateISO} ${p.weight}`),
  };
}

const minie = (ms) => vi.advanceTimersByTimeAsync(ms);

/** Pacjentka wczytana, strona spokojna. */
async function start() {
  const sesja = magazyn(), trwaly = magazyn();
  const h = strona(sesja, trwaly);
  // Bez danych pacjentki kopia robocza uznałaby kartę przeglądarki za pustą i niczego by nie trzymała.
  h.window.VildaPersistence.writeShared({ name: 'Fikcyjna Pacjentka Kopii', age: '12', weight: '76', height: '157', _vildaPersist: { byId: {} } }, { force: true });
  h.window.obesityTherapyMonitorSetPoints(structuredClone(PUNKTY));
  await minie(5000);
  expect(h.window.VildaPersistence.isAutosaveSuppressed()).toBe(false);
  return { h, f5: async () => {
    h.window.vildaPersistFlushNow({ force: true }); // tak jak przy opuszczaniu strony (pagehide)
    const n = strona(sesja, trwaly);
    n.window.vildaPersistRestoreAll(); n.window.vildaPersistRestoreFinishNow();
    await minie(5000);
    return n;
  } };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-17T10:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('P-OTYLOSC-FORMULARZ-KOPIA — F5 nie przywraca wyczyszczonych pól formularza', () => {
  it('po dodaniu punktu masa, wzrost i data zostają puste, reszta jest taka jak przed F5', async () => {
    const { h, f5 } = await start();
    h.wpisCaly(); await minie(1000);
    expect(h.kopia()).toEqual(WPIS);
    h.window.obesityAddTherapyPoint('continue');
    const poDodaniu = ['13', '7', '', '', '', '2,4 mg / tydz.', 'wegovy'];
    expect(h.pola()).toEqual(poDodaniu);
    expect(h.lista().at(-1)).toBe('continue 2026-06-16 74.3');
    const n = await f5(); // od razu, bez czekania na autozapis
    expect(n.pola()).toEqual(poDodaniu);
    const przed = n.lista();
    n.window.obesityAddTherapyPoint('continue');
    expect(n.lista(), 'ta sama wizyta nie dodaje się drugi raz').toEqual(przed);
  });

  it('po zapisie edycji', async () => {
    const { h, f5 } = await start();
    h.window.obesityEditTherapyPoint('p-maj');
    [['obesityWeight', '75,5'], ['obesityHeight', '157,5'], ['obesityDate', '2026-05-15'], ['obesityDose', '1,7 mg / tydz.']].forEach(([id, v]) => h.wpisz(id, v));
    await minie(1000);
    expect(h.kopia().slice(2, 6)).toEqual(['75,5', '157,5', '2026-05-15', '1,7 mg / tydz.']);
    h.window.obesitySaveTherapyPointEdit('continue');
    expect(h.lista().at(-1)).toBe('continue 2026-05-15 75.5');
    expect((await f5()).pola()).toEqual(['12', '10', '', '', '', '', 'wegovy']);
  });

  it('po „Anuluj edycję” — także wzrost wpisany wcześniej, gdy edytowany punkt był bez wzrostu', async () => {
    const { h, f5 } = await start();
    h.wpisCaly(); await minie(1000);
    h.window.obesityEditTherapyPoint('p-mar'); // edycja zastępuje niedodany wpis; pole wzrostu jest już puste przed anulowaniem
    expect(h.pola()[3]).toBe('');
    h.window.obesityCancelTherapyPointEdit();
    expect((await f5()).pola()).toEqual(['12', '8', '', '', '', '', 'wegovy']);
  });

  it('wpisany, jeszcze niedodany punkt dalej wraca po F5 (FP-7)', async () => {
    const { h, f5 } = await start();
    h.wpisCaly(); await minie(1000);
    expect((await f5()).pola()).toEqual(WPIS);
  });

  it('nowy wpis po dodaniu punktu też wraca po F5', async () => {
    const { h, f5 } = await start();
    h.wpisCaly(); await minie(1000);
    h.window.obesityAddTherapyPoint('continue');
    h.wpisz('obesityWeight', '73,1'); h.wpisz('obesityDate', '2026-06-17');
    await minie(5000);
    expect((await f5()).pola()).toEqual(['13', '7', '73,1', '', '2026-06-17', '2,4 mg / tydz.', 'wegovy']);
  });
});

describe('P-OTYLOSC-FORMULARZ-KOPIA — wstrzymany autozapis (tuż po starcie strony albo po wczytaniu pacjenta)', () => {
  it('punkt dodany w czasie przerwy: kopia przyjmuje czyszczenie, gdy przerwa minie', async () => {
    const { h, f5 } = await start();
    h.window.VildaPersistence.pauseAutosave(2500);
    h.wpisCaly(); // wpis użytkownika kopia przyjmuje także w przerwie
    h.window.obesityAddTherapyPoint('continue');
    await minie(2000);
    expect(h.window.VildaPersistence.isAutosaveSuppressed()).toBe(true);
    await minie(3000);
    expect(h.kopia().slice(2, 5)).toEqual(['', '', '']);
    expect((await f5()).pola().slice(2, 5)).toEqual(['', '', '']);
  });

  it('ponowienie nie rusza pól znowu wypełnionych: dane edytowanego punktu nie trafiają do kopii', async () => {
    const { h, f5 } = await start();
    h.window.VildaPersistence.pauseAutosave(2500);
    h.window.obesityEditTherapyPoint('p-mar'); h.window.obesityCancelTherapyPointEdit();
    h.window.obesityEditTherapyPoint('p-maj');
    await minie(9000);
    expect(h.pola().slice(2, 5)).toEqual(['76', '157', '2026-05-14']);
    expect(h.kopia().slice(2, 6)).toEqual(['', '', '', '']);
    expect((await f5()).pola().slice(2, 6), 'F5 kończy edycję, więc jej wartości nie mogą wyglądać jak nowa wizyta').toEqual(['', '', '', '']);
  });

  it('bez kopii roboczej (brak modułu) dodawanie działa jak dotąd i niczego nie ponawia', async () => {
    const { h } = await start();
    h.window.VildaPersistence = { ...h.window.VildaPersistence, readSharedPersist: undefined };
    h.wpisCaly(); h.window.obesityAddTherapyPoint('continue');
    await minie(9000);
    expect(h.lista().at(-1)).toBe('continue 2026-06-16 74.3');
    expect(h.pola().slice(2, 5)).toEqual(['', '', '']);
  });
});
