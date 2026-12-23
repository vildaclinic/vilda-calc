import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-DOCPRO-PACJENT — stan i układ kart DocPro należą do pacjenta, którego dokument pokazuje.
//
// Reguły pilnowane na PRAWDZIWYM docpro_state_persist.js (sterowane zegary, atrapa DOM; wzór:
// docpro-state-persistence-ready.test.mjs):
//   1. stan zapisany dla innego pacjenta albo bez znacznika pacjenta nie jest odtwarzany i jego zapis znika;
//      stan tego samego pacjenta (także „bez pacjenta”) wraca jak dotąd,
//   2. przebiegi odtwarzania ustają, gdy pacjent zmieni się w ich trakcie,
//   3. wczytanie innego pacjenta w tym dokumencie („vilda:patient-loaded”) przywraca domyślny układ strony,
//   4. „Wyczyść” / zamknięcie karty pacjenta („vilda:user-state-cleared”) przywraca domyślny układ strony,
//   5. zmiana pacjenta w innej ramce (zdarzenie storage) przywraca pola kart i układ,
//   6. resetFields() przywraca polom kart wartości ze znaczników strony,
//   7. przełącznik zablokowany w chwili resetu wraca przy najbliższym kliknięciu — tylko on,
//   8. przy pustym stylu obliczonym o otwarciu karty decyduje styl wpisany w element.
// Reset tożsamości we wspólnej kopii roboczej: tests/unit/docpro-karty-reset-tozsamosci.test.mjs.
// Przepływ w przeglądarce: tests/e2e/docpro-karty-zmiana-pacjenta.spec.mjs. Dane wyłącznie FIKCYJNE.

const source = fs.readFileSync(new URL('../../docpro_state_persist.js', import.meta.url), 'utf8');

const PACJENT_A = 'fictional-docpro-patient-a';
const PACJENT_B = 'fictional-docpro-patient-b';
// Moduł w `moduleStates` → globalne API modułu (kolejność z docpro_state_persist.js).
const MODULY = [
  ['ghTherapy', 'vildaGhIgfPersistApi'],
  ['antibiotic', 'vildaAbxPersistApi'],
  ['sgaBirth', 'vildaSgaBirthPersistApi'],
  ['ghMonitor', 'vildaGhTherapyMonitorPersistApi'],
];
// Kontroler kończy odtwarzanie 1850 ms po starcie (ostatni przebieg układu 1400 ms, modułów 1500 ms).
const KONIEC_ODTWARZANIA_MS = 1850;
const KARTY = {
  fluCard: 'toggleFluTherapy', obesityCard: 'toggleObesityTherapy', hypertensionCard: 'toggleHypertensionTherapy',
  thyroidCancerKidsCard: 'toggleThyroidCancerKids', bisphosCard: 'toggleBisphos', zscoreCard: 'toggleZscore',
};

// Atrapa strony DocPro: karty z przyciskami, przełączniki, pola kart, <details>. Bez kopii algorytmu kontrolera.
function harness({
  saved = null, pid = PACJENT_A, otwarte = [], przelaczniki = {}, pola = [], anyData = false, stylObliczonyPusty = false,
  modulOdtwarza = true, bezApiModulow = false,
} = {}) {
  const tasks = [], writes = [], clears = [], readyCallbacks = [], observers = [], docL = {}, winL = {}, klikniecia = [], wywolania = [];
  let now = 0, nextId = 1, stored = saved, currentPid = pid;
  const schedule = (callback, delay = 0) => {
    const task = { id: nextId++, at: now + delay, callback, cancelled: false };
    tasks.push(task);
    return task.id;
  };
  const cancel = id => { const task = tasks.find(item => item.id === id); if (task) task.cancelled = true; };
  const els = {};
  const element = (id, opcje = {}) => {
    const klasy = new Set(opcje.klasy || []);
    const atrybuty = { ...(opcje.atrybuty || {}) };
    const el = {
      id, hidden: false, disabled: !!opcje.disabled, style: { display: opcje.display || '' }, dataset: { ...(opcje.dataset || {}) },
      tagName: (opcje.tag || 'div').toUpperCase(), type: opcje.type || '', zdarzenia: [], kontener: opcje.kontener || null,
      classList: { contains: klasa => klasy.has(klasa), add: klasa => klasy.add(klasa), remove: klasa => klasy.delete(klasa) },
      getAttribute: nazwa => (nazwa in atrybuty ? atrybuty[nazwa] : null),
      setAttribute: (nazwa, wartosc) => { atrybuty[nazwa] = String(wartosc); },
      removeAttribute: nazwa => { delete atrybuty[nazwa]; },
      hasAttribute: nazwa => nazwa in atrybuty,
      click() { klikniecia.push(id); if (opcje.poKliknieciu) opcje.poKliknieciu(el, els); },
      dispatchEvent(zdarzenie) { el.zdarzenia.push(zdarzenie.type); return true; },
      remove() { delete els[id]; },
      closest: () => null,
    };
    Object.assign(el, opcje.wlasnosci || {});
    els[id] = el;
    return el;
  };
  for (const [karta, przycisk] of Object.entries(KARTY)) {
    const wezel = element(karta, { display: otwarte.includes(karta) ? 'block' : 'none' });
    element(przycisk, { tag: 'button', poKliknieciu: () => { wezel.style.display = wezel.style.display === 'none' ? 'block' : 'none'; } });
  }
  for (const [id, opcje] of Object.entries(przelaczniki)) element(id, { tag: 'button', ...opcje });
  for (const pole of pola) element(pole.id, pole);
  const details = { id: '', open: true };
  // Selektory, których używa kontroler: lista <details>, przyciski z id, pola bez id oraz „#kontener znacznik”.
  const querySelectorAll = selektor => {
    if (selektor === 'details') return [details];
    if (selektor.startsWith('button[id]')) return Object.values(els).filter(el => el.tagName === 'BUTTON');
    if (selektor === 'input, select, textarea') return [];
    const czesci = selektor.split(',').map(czesc => czesc.trim().match(/^#([\w-]+)\s+(input|select|textarea)$/));
    if (czesci.some(czesc => !czesc)) return [];
    return Object.values(els).filter(el => czesci.some(([, kontener, znacznik]) => el.kontener === kontener && el.tagName === znacznik.toUpperCase()));
  };
  const doc = {
    body: {}, readyState: 'complete', visibilityState: 'visible',
    getElementById: id => els[id] || null, querySelectorAll,
    addEventListener: (type, callback) => { (docL[type] ||= []).push(callback); },
    removeEventListener: (type, callback) => { docL[type] = (docL[type] || []).filter(item => item !== callback); },
    dispatchEvent: zdarzenie => { (docL[zdarzenie.type] || []).slice().forEach(callback => callback(zdarzenie)); return true; },
  };
  const sessionStorage = { getItem: key => (key === 'vildaCurrentPatientId' ? currentPid : null) };
  const win = {
    document: doc, sessionStorage, __vildaPersistRestoring: false,
    VildaAuthUI: { isBootReady: () => true },
    getComputedStyle: el => (stylObliczonyPusty
      ? { display: '', visibility: '' }
      : { display: el.style.display === 'none' ? 'none' : 'block', visibility: 'visible' }),
    addEventListener: (type, callback) => { (winL[type] ||= []).push(callback); },
    setTimeout: schedule,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    vildaOnReady: (_name, callback) => readyCallbacks.push(callback),
    VildaDataImportExport: { anyDataEntered: () => anyData },
    VildaPersistence: {
      readDocproUi: () => (stored ? structuredClone(stored) : stored),
      writeDocproUi: value => { writes.push({ at: now, value: structuredClone(value) }); stored = structuredClone(value); },
      clearDocproUi: opcje => { clears.push(opcje); stored = null; },
      clearLegacyDocproState() {},
    },
  };
  // Każde API modułu zapisuje wywołania; `modulOdtwarza` = wynik odtworzenia (false: moduł prosi o ponowienie).
  const zapisz = (modul, fn, wynik) => (...args) => { wywolania.push({ at: now, modul, fn, arg: args[0] }); return wynik; };
  if (!bezApiModulow) {
    for (const [modul, api] of MODULY) {
      win[api] = {
        captureState: () => null,
        restoreState: zapisz(modul, 'restoreState', modulOdtwarza),
        resetState: zapisz(modul, 'resetState', true),
      };
    }
    // Karta SGA ma osobną drogę odtwarzania interfejsu (restoreUiState) i to ją woła kontroler.
    Object.assign(win.vildaSgaBirthPersistApi, {
      captureUiState: () => null,
      captureUiRestoreScope: () => ({ fictionalScope: true }),
      restoreUiState: zapisz('sgaBirth', 'restoreUiState', modulOdtwarza),
    });
  }
  win.ghCancelRetroForm = () => { wywolania.push({ at: now, modul: 'ghMonitor', fn: 'ghCancelRetroForm' }); };
  // Monitor otyłości: przy wywołaniu zapisuje, co stoi wtedy w polach (kolejność: najpierw pola, potem koniec edycji).
  win.obesityTherapyMonitorZakonczEdycje = () => {
    wywolania.push({ at: now, modul: 'obesityMonitor', fn: 'zakonczEdycje', arg: els.obesityDose ? els.obesityDose.value : undefined });
  };
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
    disconnect() {}
  }
  class ClockDate extends Date { static now() { return now; } }
  class Zdarzenie { constructor(type) { this.type = type; } }
  new Function('window', 'document', 'MutationObserver', 'setTimeout', 'clearTimeout', 'Date', 'Event', 'MouseEvent', source)(
    win, doc, Observer, schedule, cancel, ClockDate, Zdarzenie, Zdarzenie,
  );
  function advanceTo(target) {
    for (;;) {
      const task = tasks.filter(item => !item.cancelled && item.at <= target)
        .sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!task) break;
      task.cancelled = true;
      now = task.at;
      task.callback();
    }
    now = target;
  }
  const wezel = { closest: () => null };
  return {
    win, els, details, tasks, writes, clears, klikniecia, wywolania, advanceTo,
    api: win.VildaDocproStatePersistence,
    karty: () => win.vildaDocproKartyApi,
    start: () => readyCallbacks[0](),
    ustawPacjenta: id => { currentPid = id; },
    // Wczytanie pacjenta w tym dokumencie: identyfikator w sessionStorage i zdarzenie na document.
    wczytaj(id, source = 'pick') { currentPid = id; doc.dispatchEvent({ type: 'vilda:patient-loaded', detail: { patientId: id, source } }); },
    // „Wyczyść” / „Zamknij kartę pacjenta”: identyfikator znika, zdarzenie przychodzi na window.
    wyczysc() { currentPid = null; (winL['vilda:user-state-cleared'] || []).slice().forEach(callback => callback({ type: 'vilda:user-state-cleared' })); },
    // Zmiana identyfikatora pacjenta w innej ramce tej samej karty przeglądarki.
    storage(stary, nowy) {
      currentPid = nowy;
      (winL.storage || []).slice().forEach(callback => callback({
        type: 'storage', storageArea: sessionStorage, key: 'vildaCurrentPatientId', oldValue: stary, newValue: nowy,
      }));
    },
    // Kliknięcie lekarza: najpierw nasłuch dokumentu (faza capture), potem obsługa przycisku.
    klik(id) {
      (docL.click || []).slice().forEach(callback => callback({ type: 'click', target: wezel }));
      if (id) els[id].click();
    },
    otwarta: karta => els[karta].style.display !== 'none',
    wlaczony: id => els[id].classList.contains('active-toggle'),
    mutate: () => observers.forEach(observer => observer.callback()),
  };
}

// Stan zapisany przy pacjencie: otwarta karta infekcji, zamknięte <details> i stany modułów.
function zapisanyStan(patientId) {
  const stan = {
    version: 2, savedAt: 1, controls: {}, details: { 'details:0': false }, buttonStates: {},
    ui: { fluOpen: true },
    moduleStates: {
      ghTherapy: { program: 'ZT', drug: 'Omnitrope 5 mg', dailyDose: '0.041', dailyDoseAbs: '1.90', customDays: '37', manualControlDate: '' },
      antibiotic: { fictionalAntibioticState: 'a' },
      sgaBirth: { sex: 'M', weeks: '34', days: '2', weight: '1650', length: '41', head: '29', hasComputed: false },
      ghMonitor: { currentEditingId: 'fictional-gh-point-a', fields: {} },
    },
  };
  if (patientId !== undefined) stan.patientId = patientId;
  return stan;
}

const odtworzenia = h => h.wywolania.filter(wywolanie => wywolanie.fn === 'restoreState' || wywolanie.fn === 'restoreUiState');
const przelacznik = (wlaczany, wylaczany) => (_el, els) => {
  els[wlaczany].classList.add('active-toggle');
  els[wylaczany].classList.remove('active-toggle');
};
// Przełączniki z wartością domyślną przy starcie strony: zakładka „Guzki” karty tarczycy i źródło Z-score „OLAF”.
const przelacznikiStrony = () => ({
  thyTabNodules: { klasy: ['active-toggle'], poKliknieciu: przelacznik('thyTabNodules', 'thyTabCancer') },
  thyTabCancer: { poKliknieciu: przelacznik('thyTabCancer', 'thyTabNodules') },
  btnZscoreOlaf: { klasy: ['active-toggle'], poKliknieciu: przelacznik('btnZscoreOlaf', 'btnZscorePalczewska') },
  btnZscorePalczewska: { poKliknieciu: przelacznik('btnZscorePalczewska', 'btnZscoreOlaf') },
});

describe('1. stan zapisany dla innego pacjenta albo bez znacznika pacjenta nie jest odtwarzany', () => {
  it.each([
    ['znacznik innego pacjenta', zapisanyStan(PACJENT_A), PACJENT_B],
    ['brak znacznika pacjenta', zapisanyStan(), PACJENT_B],
    ['znacznik pacjenta, dokument bez pacjenta', zapisanyStan(PACJENT_A), null],
    ['znacznik „bez pacjenta”, dokument z pacjentem', zapisanyStan(null), PACJENT_B],
  ])('%s: bez przebiegu odtwarzania, zapis usunięty raz, gotowość od razu', (_opis, saved, pid) => {
    const h = harness({ saved, pid });
    h.start();
    expect(h.api.isRestoring()).toBe(false);
    expect(h.api.isReady(), 'strona startuje jak bez zapisanego stanu').toBe(true);
    expect(h.clears, 'usunięcie zapisu stanu DocPro').toEqual([{ includeLegacy: false }]);
    expect(h.tasks, 'zaplanowane przebiegi odtwarzania').toHaveLength(0);
    h.advanceTo(KONIEC_ODTWARZANIA_MS);
    expect(odtworzenia(h), 'wywołania odtwarzania modułów').toEqual([]);
    expect(h.klikniecia, 'kliknięcia przycisków kart').toEqual([]);
    expect(h.otwarta('fluCard')).toBe(false);
    expect(h.details.open, '<details> zostaje jak przy starcie strony').toBe(true);
    expect(h.writes).toEqual([]);
  });

  it.each([
    ['ten sam pacjent', PACJENT_B],
    ['dokument bez pacjenta i stan ze znacznikiem „bez pacjenta”', null],
  ])('%s: stan wraca jak dotąd — karta, <details> i każdy moduł raz z własnym stanem', (_opis, pid) => {
    const saved = zapisanyStan(pid);
    const h = harness({ saved, pid });
    h.start();
    expect(h.api.isRestoring()).toBe(true);
    expect(h.api.isReady()).toBe(false);
    h.advanceTo(KONIEC_ODTWARZANIA_MS - 1);
    expect(h.api.isReady()).toBe(false);
    h.advanceTo(KONIEC_ODTWARZANIA_MS);
    expect(h.api.isReady()).toBe(true);
    expect(h.clears).toEqual([]);
    expect(h.klikniecia, 'karta infekcji otwarta raz własnym przyciskiem').toEqual(['toggleFluTherapy']);
    expect(h.otwarta('fluCard')).toBe(true);
    expect(h.details.open).toBe(false);
    expect(odtworzenia(h).map(({ modul, fn, arg }) => ({ modul, fn, arg }))).toEqual([
      { modul: 'ghTherapy', fn: 'restoreState', arg: saved.moduleStates.ghTherapy },
      { modul: 'antibiotic', fn: 'restoreState', arg: saved.moduleStates.antibiotic },
      { modul: 'sgaBirth', fn: 'restoreUiState', arg: saved.moduleStates.sgaBirth },
      { modul: 'ghMonitor', fn: 'restoreState', arg: saved.moduleStates.ghMonitor },
    ]);
    expect(h.writes.map(zapis => zapis.value.patientId), 'zapis po odtworzeniu niesie znacznik tego samego pacjenta').toEqual([pid]);
  });
});

describe('2. zmiana pacjenta w trakcie odtwarzania stanu', () => {
  it('po wczytaniu innego pacjenta przebiegi nie wołają modułów i nie otwierają kart; gotowość przychodzi w zwykłym czasie', () => {
    // Moduły proszą o ponowienie (false), więc każdy przebieg modułów woła je ponownie.
    const h = harness({ saved: zapisanyStan(PACJENT_A), pid: PACJENT_A, modulOdtwarza: false });
    h.start();
    h.advanceTo(500);
    expect(h.otwarta('fluCard'), 'przed zmianą: karta pacjenta A otwarta z jego stanu').toBe(true);
    expect(odtworzenia(h).length, 'przed zmianą: moduły wołane ze stanem pacjenta A').toBeGreaterThan(0);
    const przedZmiana = { odtworzenia: odtworzenia(h).length, klikniecia: h.klikniecia.length };

    h.wczytaj(PACJENT_B);
    expect(h.otwarta('fluCard'), 'wczytanie pacjenta B zamyka kartę od razu').toBe(false);
    h.details.open = false;
    h.mutate();
    h.advanceTo(KONIEC_ODTWARZANIA_MS);

    expect(odtworzenia(h).slice(przedZmiana.odtworzenia), 'wywołania modułów po wczytaniu pacjenta B').toEqual([]);
    expect(h.klikniecia.slice(przedZmiana.klikniecia), 'po zmianie tylko zamknięcie karty').toEqual(['toggleFluTherapy']);
    expect(h.otwarta('fluCard')).toBe(false);
    expect(h.details.open, '<details> pacjenta B nie dostaje stanu pacjenta A').toBe(false);
    expect(h.api.isRestoring()).toBe(false);
    expect(h.api.isReady()).toBe(true);
    expect(h.writes.at(-1).value).toMatchObject({ patientId: PACJENT_B, ui: { fluOpen: false } });
  });

  it('po „Wyczyść” w trakcie odtwarzania stanu pracy bez pacjenta przebiegi nie otwierają kart ponownie i nie wołają modułów', () => {
    // Praca bez pacjenta ma przed czyszczeniem i po nim ten sam, pusty znacznik — o końcu odtwarzania decyduje samo czyszczenie.
    const h = harness({ saved: zapisanyStan(null), pid: null, modulOdtwarza: false });
    h.start();
    h.advanceTo(500);
    expect(h.otwarta('fluCard'), 'przed czyszczeniem: karta otwarta ze stanu').toBe(true);
    const przedCzyszczeniem = { odtworzenia: odtworzenia(h).length, klikniecia: h.klikniecia.length };

    h.wyczysc();
    expect(h.otwarta('fluCard'), '„Wyczyść” zamyka kartę od razu').toBe(false);
    h.advanceTo(KONIEC_ODTWARZANIA_MS);

    expect(odtworzenia(h).slice(przedCzyszczeniem.odtworzenia), 'wywołania modułów po „Wyczyść”').toEqual([]);
    expect(h.klikniecia.slice(przedCzyszczeniem.klikniecia), 'po czyszczeniu tylko zamknięcie karty').toEqual(['toggleFluTherapy']);
    expect(h.otwarta('fluCard')).toBe(false);
    expect(h.api.isReady()).toBe(true);
  });
});

describe('3. wczytanie pacjenta w żyjącym dokumencie („vilda:patient-loaded”)', () => {
  it('inny pacjent: otwarta karta zamknięta raz własnym przyciskiem, <details> i przełączniki jak przy starcie strony', () => {
    const h = harness({ otwarte: ['hypertensionCard'], przelaczniki: przelacznikiStrony() });
    h.start();
    h.els.thyTabCancer.click();
    h.details.open = false;
    h.klikniecia.length = 0;

    h.wczytaj(PACJENT_B);

    expect(h.klikniecia.filter(id => id === 'toggleHypertensionTherapy')).toHaveLength(1);
    expect(h.otwarta('hypertensionCard')).toBe(false);
    expect(h.klikniecia.filter(id => Object.values(KARTY).includes(id)), 'zamknięte karty nie dostają kliknięcia')
      .toEqual(['toggleHypertensionTherapy']);
    expect(h.details.open).toBe(true);
    expect(h.wlaczony('thyTabNodules'), 'zakładka wraca do stanu z chwili startu strony').toBe(true);
    expect(h.wlaczony('thyTabCancer')).toBe(false);
    expect(h.wywolania.filter(w => w.modul === 'antibiotic' && w.fn === 'resetState').map(w => w.arg), 'karta antybiotyku schowana')
      .toEqual([{ hideCard: true }]);
  });

  it('inny pacjent: zakładka i rozwinięte podsekcje kart wracają do stanu domyślnego własnymi przyciskami; zwinięta nie dostaje kliknięcia', () => {
    const zwin = sekcja => (_el, els) => { els[sekcja].style.display = 'none'; };
    const h = harness({
      przelaczniki: {
        obesityTabRecBtn: { poKliknieciu: zwin('obesityTabMonPanel') },
        htnShowInfo: { poKliknieciu: zwin('htnInfoSection') },
        fluShowDosing: { poKliknieciu: zwin('fluDoseSection') },
        varShowSources: { poKliknieciu: zwin('varSourcesSection') },
        obesityShowExtras: { poKliknieciu: zwin('obesityInfoSection') },
        thyShowSources: { poKliknieciu: zwin('thySourcesSection') },
      },
      pola: [
        { id: 'obesityTabMonPanel', display: 'block' },
        { id: 'htnInfoSection', display: 'block' },
        { id: 'fluDoseSection', display: 'block' },
        { id: 'varSourcesSection', display: 'block' },
        { id: 'obesityInfoSection', display: 'block' },
        { id: 'thySourcesSection', display: 'none' },
      ],
    });
    h.start();

    h.wczytaj(PACJENT_B);

    expect(h.klikniecia.slice().sort()).toEqual(['fluShowDosing', 'htnShowInfo', 'obesityShowExtras', 'obesityTabRecBtn', 'varShowSources']);
    for (const sekcja of ['obesityTabMonPanel', 'htnInfoSection', 'fluDoseSection', 'varSourcesSection', 'obesityInfoSection', 'thySourcesSection']) {
      expect(h.els[sekcja].style.display, sekcja).toBe('none');
    }
  });

  it('ten sam pacjent: układ zostaje', () => {
    const h = harness({ otwarte: ['hypertensionCard'] });
    h.start();
    h.details.open = false;
    h.wczytaj(PACJENT_A);
    expect(h.klikniecia).toEqual([]);
    expect(h.otwarta('hypertensionCard')).toBe(true);
    expect(h.details.open).toBe(false);
  });

  it('własny zapis (source „save”) z nowym identyfikatorem: układ zostaje, stan zapisuje się z nowym znacznikiem', () => {
    const h = harness({ pid: null, otwarte: ['hypertensionCard'] });
    h.start();
    h.wczytaj(PACJENT_B, 'save');
    expect(h.klikniecia).toEqual([]);
    expect(h.otwarta('hypertensionCard')).toBe(true);
    h.advanceTo(0);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].value).toMatchObject({ patientId: PACJENT_B, ui: { hypertensionOpen: true } });
  });

  it('po „Wyczyść” wczytanie tego samego rekordu jest zmianą pacjenta dokumentu', () => {
    const h = harness({ przelaczniki: przelacznikiStrony() });
    h.start();
    h.wyczysc();
    // Praca bez pacjenta: lekarz otwiera kartę.
    h.els.toggleObesityTherapy.click();
    expect(h.otwarta('obesityCard')).toBe(true);
    h.klikniecia.length = 0;

    h.wczytaj(PACJENT_A);

    expect(h.klikniecia).toEqual(['toggleObesityTherapy']);
    expect(h.otwarta('obesityCard')).toBe(false);
  });
});

describe('4. „Wyczyść” w żyjącym dokumencie („vilda:user-state-cleared”)', () => {
  it('otwarte karty zamknięte, <details> jak przy starcie strony', () => {
    const h = harness({ otwarte: ['fluCard', 'bisphosCard'] });
    h.start();
    h.details.open = false;
    h.wyczysc();
    expect(h.klikniecia).toEqual(['toggleFluTherapy', 'toggleBisphos']);
    expect(h.otwarta('fluCard')).toBe(false);
    expect(h.otwarta('bisphosCard')).toBe(false);
    expect(h.details.open).toBe(true);
  });
});

// Pole karty nadciśnienia ze znacznikiem domyślnym pustym i pole wyboru domyślnie odznaczone.
const polaKart = () => [
  { id: 'htnSbp', tag: 'input', type: 'number', kontener: 'hypertensionCard', wlasnosci: { value: '142', defaultValue: '' } },
  { id: 'htnHighRisk', tag: 'input', type: 'checkbox', kontener: 'hypertensionCard', wlasnosci: { checked: true, defaultChecked: false } },
  { id: 'htnDbp', tag: 'input', type: 'number', kontener: 'hypertensionCard', wlasnosci: { value: '', defaultValue: '' } },
  { id: 'obesityDose', tag: 'input', type: 'text', kontener: 'obesityCard', wlasnosci: { value: '2,4', defaultValue: '' } },
  {
    id: 'fluRisk', tag: 'select', kontener: 'fluCard',
    wlasnosci: { value: 'high', options: [{ value: 'none', defaultSelected: false }, { value: 'high', defaultSelected: false }] },
  },
  { id: 'ghRetroWeight', tag: 'input', type: 'number', kontener: 'ghTherapyRetroContainer', wlasnosci: { value: '31', defaultValue: '' } },
  {
    id: 'ghRetroType', tag: 'select', kontener: 'ghTherapyRetroContainer',
    wlasnosci: { value: 'continue', options: [{ value: 'start', defaultSelected: true }, { value: 'continue', defaultSelected: false }] },
  },
  // Pole spoza kart objętych resetem — reset pól kart go nie dotyka.
  { id: 'fikcyjnePoleFormularza', tag: 'input', type: 'number', kontener: 'fikcyjnyFormularz', wlasnosci: { value: '46', defaultValue: '' } },
];
const wartosciPol = h => Object.fromEntries(['htnSbp', 'htnDbp', 'obesityDose', 'fluRisk', 'ghRetroWeight', 'ghRetroType', 'fikcyjnePoleFormularza']
  .map(id => [id, h.els[id].value]));

describe('5. zmiana pacjenta w innej ramce (zdarzenie storage)', () => {
  it('identyfikator pacjenta zmieniony gdzie indziej: pola kart i układ wracają do domyślnych', () => {
    const h = harness({ otwarte: ['hypertensionCard'], pola: polaKart() });
    h.start();
    h.storage(PACJENT_A, PACJENT_B);
    expect(wartosciPol(h)).toEqual({
      htnSbp: '', htnDbp: '', obesityDose: '', fluRisk: 'none', ghRetroWeight: '', ghRetroType: 'start', fikcyjnePoleFormularza: '46',
    });
    expect(h.els.htnHighRisk.checked).toBe(false);
    expect(h.klikniecia).toEqual(['toggleHypertensionTherapy']);
    expect(h.otwarta('hypertensionCard')).toBe(false);
  });

  it('identyfikator nadany dokumentowi bez pacjenta, który ma dane w formularzu głównym: karty zostają', () => {
    const h = harness({ pid: null, otwarte: ['hypertensionCard'], pola: polaKart(), anyData: true });
    h.start();
    h.storage(null, PACJENT_B);
    expect(wartosciPol(h)).toMatchObject({ htnSbp: '142', obesityDose: '2,4', fluRisk: 'high', ghRetroWeight: '31' });
    expect(h.klikniecia).toEqual([]);
    expect(h.otwarta('hypertensionCard')).toBe(true);
  });

  it('identyfikator nadany dokumentowi bez pacjenta i bez danych w formularzu: pola kart i układ wracają do domyślnych', () => {
    const h = harness({ pid: null, otwarte: ['hypertensionCard'], pola: polaKart(), anyData: false });
    h.start();
    h.storage(null, PACJENT_B);
    expect(wartosciPol(h)).toMatchObject({ htnSbp: '', obesityDose: '', fluRisk: 'none', ghRetroWeight: '' });
    expect(h.otwarta('hypertensionCard')).toBe(false);
  });
});

describe('6. reset pól kart (vildaDocproKartyApi.resetFields)', () => {
  it('API jest zamrożone i wystawia reset pól, reset układu oraz odczyt „czy coś wpisano”', () => {
    const h = harness();
    expect(Object.isFrozen(h.karty())).toBe(true);
    expect(Object.keys(h.karty()).sort()).toEqual(['hasEntries', 'resetFields', 'resetLayout']);
  });

  it('odczyt „czy coś wpisano” widzi te same pola, które czyści reset, i niczego nie zmienia', () => {
    const h = harness({ pola: polaKart() });
    h.start();
    const przed = wartosciPol(h);
    expect(h.karty().hasEntries()).toBe(true);
    expect(wartosciPol(h)).toEqual(przed);
    h.karty().resetFields();
    // Pole spoza kart nadal ma wartość; nie należy do tego odczytu.
    expect(h.els.fikcyjnePoleFormularza.value).toBe('46');
    expect(h.karty().hasEntries()).toBe(false);
    h.els.ghRetroType.value = 'continue';
    expect(h.karty().hasEntries()).toBe(true);
  });

  it('pole karty wraca do wartości ze znacznika strony; input i change dostaje tylko pole, którego wartość się zmieniła', () => {
    const h = harness({ pola: polaKart() });
    h.start();
    h.karty().resetFields();
    expect(wartosciPol(h)).toEqual({
      htnSbp: '', htnDbp: '', obesityDose: '', fluRisk: 'none', ghRetroWeight: '', ghRetroType: 'start', fikcyjnePoleFormularza: '46',
    });
    expect(h.els.htnHighRisk.checked).toBe(false);
    expect(h.els.htnSbp.zdarzenia).toEqual(['input', 'change']);
    expect(h.els.htnHighRisk.zdarzenia).toEqual(['input', 'change']);
    expect(h.els.fluRisk.zdarzenia).toEqual(['input', 'change']);
    expect(h.els.htnDbp.zdarzenia, 'pole z wartością domyślną nie dostaje zdarzeń').toEqual([]);
    expect(h.els.fikcyjnePoleFormularza.zdarzenia, 'pole spoza kart nie dostaje zdarzeń').toEqual([]);

    // Drugi reset niczego już nie zmienia, więc nie wysyła zdarzeń.
    h.karty().resetFields();
    expect(h.els.htnSbp.zdarzenia).toEqual(['input', 'change']);
    expect(h.els.fluRisk.zdarzenia).toEqual(['input', 'change']);
  });

  it('formularz „Wsteczny punkt” monitora GH: pola wracają do domyślnych, formularz jest zamykany', () => {
    const h = harness({ pola: polaKart() });
    h.start();
    h.karty().resetFields();
    expect(h.els.ghRetroWeight.value).toBe('');
    expect(h.els.ghRetroType.value).toBe('start');
    expect(h.els.ghRetroWeight.zdarzenia).toEqual(['input', 'change']);
    expect(h.wywolania.filter(w => w.fn === 'ghCancelRetroForm')).toHaveLength(1);
  });

  // P-OTYLOSC-FORMULARZ-PACJENT: trwająca edycja punktu przy pustych już polach nadpisywała ten punkt nową wizytą.
  it('monitor leczenia otyłości: edycja punktu kończy się razem z resetem pól, po ich wyczyszczeniu', () => {
    const h = harness({ pola: polaKart() });
    h.start();
    expect(h.els.obesityDose.value).not.toBe('');
    h.karty().resetFields();
    expect(h.wywolania.filter(w => w.modul === 'obesityMonitor')).toEqual([{ at: expect.any(Number), modul: 'obesityMonitor', fn: 'zakonczEdycje', arg: '' }]);
  });

  it('karta antybiotyku: reset modułu z ukryciem karty, sekcja gotowych zaleceń usunięta, suwak dawki bez zakresu poprzedniego leku', () => {
    const h = harness({
      pola: [
        { id: 'abxRecSection', tag: 'div' },
        {
          id: 'abxDoseSlider', tag: 'input', type: 'range', kontener: 'antibioticTherapyCard',
          atrybuty: { min: '25', max: '90', step: '5' }, wlasnosci: { value: '60', defaultValue: '' },
        },
      ],
    });
    h.start();
    h.karty().resetFields();
    expect(h.wywolania.filter(w => w.modul === 'antibiotic' && w.fn === 'resetState').map(w => w.arg)).toEqual([{ hideCard: true }]);
    expect(h.els.abxRecSection, 'sekcja gotowych zaleceń').toBeUndefined();
    expect(['min', 'max', 'step'].filter(nazwa => h.els.abxDoseSlider.hasAttribute(nazwa))).toEqual([]);
    expect(h.els.abxDoseSlider.value).toBe('');
  });

  it('karta nadciśnienia: w zamkniętej karcie tekst wyniku i tekst zaleceń do skopiowania są usuwane; otwartą przelicza moduł', () => {
    const wynik = () => [
      { id: 'htnResult', tag: 'div', wlasnosci: { textContent: 'fikcyjny wynik policzony wcześniej' } },
      { id: 'htnCopyRec', tag: 'button', dataset: { copyText: 'fikcyjne zalecenia policzone wcześniej' } },
    ];
    const zamknieta = harness({ pola: wynik() });
    zamknieta.start();
    zamknieta.karty().resetFields();
    expect(zamknieta.els.htnResult.textContent).toBe('');
    expect(Object.hasOwn(zamknieta.els.htnCopyRec.dataset, 'copyText')).toBe(false);

    // Otwarta karta: pola dostają zdarzenia, a wynik i tekst zaleceń wymienia sam moduł — reset ich nie rusza.
    const otwarta = harness({ otwarte: ['hypertensionCard'], pola: wynik() });
    otwarta.start();
    otwarta.karty().resetFields();
    expect(otwarta.els.htnResult.textContent).toBe('fikcyjny wynik policzony wcześniej');
    expect(otwarta.els.htnCopyRec.dataset.copyText).toBe('fikcyjne zalecenia policzone wcześniej');
  });

  it('znacznik ręcznego wyboru preparatu (varPreparation) jest zdejmowany', () => {
    const h = harness({
      pola: [{
        id: 'varPreparation', tag: 'select', kontener: 'fluCard', dataset: { userChoice: '1' },
        wlasnosci: { value: 'fikcyjny-preparat', options: [{ value: '', defaultSelected: false }, { value: 'fikcyjny-preparat', defaultSelected: false }] },
      }],
    });
    h.start();
    h.karty().resetFields();
    expect(Object.hasOwn(h.els.varPreparation.dataset, 'userChoice')).toBe(false);
    expect(h.els.varPreparation.value).toBe('');
  });

  it('reset pól nie klika przycisków kart i nie rusza <details>', () => {
    const h = harness({ otwarte: ['hypertensionCard'], pola: polaKart() });
    h.start();
    h.details.open = false;
    h.karty().resetFields();
    expect(h.klikniecia).toEqual([]);
    expect(h.otwarta('hypertensionCard')).toBe(true);
    expect(h.details.open).toBe(false);
  });

  it('strona bez API modułów: reset pól i układu przebiega bez błędu', () => {
    const h = harness({ otwarte: ['fluCard'], pola: polaKart(), bezApiModulow: true });
    h.start();
    expect(() => { h.karty().resetFields(); h.karty().resetLayout(); }).not.toThrow();
    expect(h.els.htnSbp.value).toBe('');
    expect(h.otwarta('fluCard')).toBe(false);
  });
});

describe('7. przełącznik zablokowany w chwili resetu układu', () => {
  it('wraca przy najbliższym kliknięciu po odblokowaniu — tylko on; wybór zrobiony w międzyczasie zostaje', () => {
    const h = harness({ przelaczniki: przelacznikiStrony() });
    h.start();
    // Pacjent A: źródło Z-score „Palczewska” i zakładka „Rak”.
    h.els.btnZscorePalczewska.click();
    h.els.thyTabCancer.click();
    // Dokument w podglądzie wizyty: źródło Z-score zablokowane.
    h.els.btnZscoreOlaf.disabled = true;
    h.els.btnZscorePalczewska.disabled = true;

    h.wczytaj(PACJENT_B);
    expect(h.wlaczony('thyTabNodules'), 'niezablokowany przełącznik wraca od razu').toBe(true);
    expect(h.wlaczony('btnZscoreOlaf'), 'zablokowany przełącznik czeka').toBe(false);

    // Pacjent B: lekarz wybiera zakładkę „Rak”; źródło Z-score nadal zablokowane.
    h.klik('thyTabCancer');
    expect(h.wlaczony('thyTabCancer')).toBe(true);
    expect(h.wlaczony('btnZscoreOlaf')).toBe(false);

    // Odblokowanie (wizyta w edycji) i kolejne kliknięcie gdziekolwiek w dokumencie.
    h.els.btnZscoreOlaf.disabled = false;
    h.els.btnZscorePalczewska.disabled = false;
    h.klikniecia.length = 0;
    h.klik();
    expect(h.klikniecia, 'ponowienie dotyczy tylko odroczonego przełącznika').toEqual(['btnZscoreOlaf']);
    expect(h.wlaczony('btnZscoreOlaf')).toBe(true);
    expect(h.wlaczony('thyTabCancer'), 'bieżący wybór lekarza zostaje').toBe(true);

    // Później lekarz zmienia źródło: kolejne kliknięcia niczego nie cofają.
    h.klik('btnZscorePalczewska');
    h.klikniecia.length = 0;
    h.klik();
    expect(h.klikniecia).toEqual([]);
    expect(h.wlaczony('btnZscorePalczewska')).toBe(true);
  });
});

describe('8. dokument, dla którego styl obliczony jest pusty (ramka nierenderowana)', () => {
  it('reset układu nie klika przycisku karty schowanej stylem wpisanym w element; otwartą zamyka', () => {
    const h = harness({ otwarte: ['bisphosCard'], stylObliczonyPusty: true });
    h.start();
    h.karty().resetLayout();
    expect(h.klikniecia).toEqual(['toggleBisphos']);
    expect(h.otwarta('bisphosCard')).toBe(false);
    for (const karta of Object.keys(KARTY)) expect(h.otwarta(karta), karta).toBe(false);
  });
});
