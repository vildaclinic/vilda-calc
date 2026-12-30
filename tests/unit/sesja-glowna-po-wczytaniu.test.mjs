import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-POWLOKA-PANELE (zgłoszenie właściciela 2026-09-28): w powłoce app.html po wczytaniu pacjenta na Start
// i przejściu na DocPro formularz główny DocPro był pusty albo częściowy. Przełączenie paneli nie wywołuje
// pagehide, a sesja główna (jedyny kanał niosący cały rekord) była zapisywana wyłącznie z zdarzeń
// input/change z debounce 300 ms — i pomijana, gdy timer trafiał w okno zawieszenia po wczytaniu
// (`__vildaPersistPauseUntil`, odtwarzanie w toku). Zmierzone: pierwszy zapis ~3,9 s po „Odtwórz zapis”.
//
// Test woła PRAWDZIWY moduł vilda_data_import_export.js na atrapie okna z atrapą VildaPersistence:
//   1. `vildaSession.saveNow({force:true})` zapisuje mimo okna zawieszenia; bez force — nie (jak dotąd);
//   2. zapis z input/change w oknie zawieszenia jest pomijany JAK DOTĄD (nie ponawiany): pierwsza wersja
//      naprawy ponawiała go po zdjęciu okna, a po F5 odtworzenie wspólnego stanu odpala input/change na
//      częściowym formularzu (bez nazwiska) zanim strona odtworzy sesję główną — ponowiony zapis
//      nadpisywał pełną sesję połowicznym formularzem (czerwony „E2E odłamek 3/3” w CI);
//   3. żaden zapis, także wymuszony, nie nadpisuje istniejącej sesji, zanim strona nie spróbowała jej
//      odtworzyć (`Gp_k`, latka `Ke`); po próbie odtworzenia zapis działa;
//   4. wymuszony zapis nie kasuje sesji przy pustym formularzu i jest pomijany w trakcie odtwarzania;
//   5. pagehide zapisuje z force (jak flush persist);
//   5b. po zakończeniu odtwarzania sesji (finalizacja po klatce i ticku) karta „Podsumowanie wyników” jest
//      odświeżana (`Gp_o`) — applyLoadedData renderuje ją przed przeliczeniem głównego formularza
//      (requestAnimationFrame), a dla dziecka nic jej potem nie odświeżało (czerwony „E2E odłamek 2/3” w CI:
//      komplet pól w panelu DocPro, podsumowanie bez BMI);
//   6. strażnicy źródła: wymuszony zapis na końcu applyLoadedData i restoreLoadedState przed pingiem
//      vilda:sharedLoadSeq, pomijany przy odtwarzaniu sesji; `Pe` identyczne z audyt; powłoka zapisuje
//      panel źródłowy przed przełączeniem i odtwarza docelowy po zmianie odcisku sesji.
// Kontrola negatywna: bez `Gp_k` wymuszony zapis nadpisuje sesję przed jej odtworzeniem. Dane FIKCYJNE.

const REKORD = () => ({ version: 1, name: 'Fikcyjna Ewa', user: { age: 9, ageMonths: 4, sex: 'K', height: 134, weight: 30.2 } });
const CZESCIOWY = () => ({ version: 1, name: '', user: { age: 9, ageMonths: 4, height: 135, weight: 30.8 } });

function atrapaOkna(sesjaStart) {
  const nasluchy = { doc: {}, win: {} };
  const zapisy = [];
  let sesja = sesjaStart || null;
  let odswiezenia = 0;
  const win = {
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    requestAnimationFrame: (f) => setTimeout(f, 0),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { pathname: '/index.html', href: 'http://localhost/index.html' },
    Event: class Event { constructor(type) { this.type = type; } },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = (init || {}).detail; } },
    addEventListener(n, f) { (nasluchy.win[n] = nasluchy.win[n] || []).push(f); },
    removeEventListener() {}, dispatchEvent() { return true; },
    document: {
      readyState: 'complete', hidden: false, visibilityState: 'visible',
      addEventListener(n, f) { (nasluchy.doc[n] = nasluchy.doc[n] || []).push(f); },
      removeEventListener() {}, dispatchEvent() { return true; },
      // jak index.html: pole #intakePal istnieje, więc oe nie scala pustych pól z poprzednią sesją
      getElementById: (id) => (id === 'intakePal' ? { value: '' } : null), querySelector: () => null, querySelectorAll: () => [],
    },
    VildaPersistence: {
      getStorage: (k) => (k === 'session' ? {} : null),
      readMainSession: () => sesja,
      writeMainSession: (p) => { zapisy.push(p); sesja = p; return true; },
      clearMainSession: () => { sesja = null; },
    },
  };
  win.updateProfessionalSummaryCard = () => { odswiezenia += 1; };
  win.window = win; win.self = win; win.top = win; win.parent = win;
  return { win, nasluchy, zapisy, sesja: () => sesja, odswiezenia: () => odswiezenia };
}

const czekaj = (ms) => new Promise((r) => { setTimeout(r, ms); });
const zdarzenie = (typ) => ({ type: typ, target: { matches: () => true } });

/* Ładuje moduł i inicjuje sesję główną. Domyślnie czeka, aż strona wykona swoją próbę odtworzenia sesji
   (jak po starcie strony); `przedOdtworzeniem` zwraca od razu — do testu zapisu PRZED tą próbą. */
async function uruchom(src, opcje) {
  const o = opcje || {};
  const env = atrapaOkna(o.sesja || null);
  if (src) new Function('window', 'globalThis', src)(env.win, env.win); else loadBrowserScript('vilda_data_import_export.js', env.win);
  const api = env.win.VildaDataImportExport;
  expect(typeof api.initMainSessionPersistence).toBe('function');
  // kolektor jest podmienialny: test „pustego formularza” przełącza go na pusty rekord
  env.rekord = REKORD();
  const init = { collectUserData: () => env.rekord };
  if (typeof o.applyLoadedData === 'function') init.applyLoadedData = o.applyLoadedData;
  expect(api.initMainSessionPersistence(init)).toBe(true);
  expect(env.win.vildaSession && typeof env.win.vildaSession.saveNow, 'moduł wystawia vildaSession').toBe('function');
  if (!o.przedOdtworzeniem) await czekaj(30);
  return env;
}

describe('P-POWLOKA-PANELE — sesja główna po wczytaniu nie czeka na zdarzenia z pól', () => {
  it('saveNow({force:true}) zapisuje w oknie zawieszenia; saveNow() bez force nadal nie', async () => {
    const { win, zapisy } = await uruchom();
    win.__vildaPersistPauseUntil = Date.now() + 5000;
    expect(win.vildaSession.saveNow()).toBe(false);
    expect(zapisy, 'bez force zapis czeka (dotychczasowe zachowanie)').toHaveLength(0);
    expect(win.vildaSession.saveNow({ force: true })).toBe(true);
    expect(zapisy).toHaveLength(1);
    expect(zapisy[0].name).toBe('Fikcyjna Ewa');
    expect(zapisy[0].user.height).toBe(134);
  });

  it('zapis z input w oknie zawieszenia jest pomijany jak dotąd (nie ponawiany) — zdarzenia programowe odtwarzania nie mogą nadpisać sesji', async () => {
    const { win, nasluchy, zapisy } = await uruchom();
    win.__vildaPersistPauseUntil = Date.now() + 500;
    nasluchy.doc.input.forEach((f) => f(zdarzenie('input')));
    await czekaj(1300);
    expect(zapisy, 'zapis zaplanowany w oknie zawieszenia przepada').toHaveLength(0);
    win.__vildaPersistPauseUntil = 0;
    nasluchy.doc.input.forEach((f) => f(zdarzenie('input')));
    await czekaj(450);
    expect(zapisy, 'poza oknem zapis z input działa').toHaveLength(1);
  });

  it('adapter odmawia zapisu w oknie po czyszczeniu — wymuszony zapis czeka i wykonuje się po jego końcu', async () => {
    const { win, zapisy } = await uruchom();
    // atrapa adaptera odmawia jak prawdziwy VildaPersistence w oknie __vildaPersistClearUntil
    const pisz = win.VildaPersistence.writeMainSession;
    win.VildaPersistence.writeMainSession = (p) => (Number(win.__vildaPersistClearUntil || 0) > Date.now() ? false : pisz(p));
    win.__vildaPersistClearUntil = Date.now() + 400;
    expect(win.vildaSession.saveNow({ force: true }), 'w oknie blokady nawet force nie zapisuje (tak działa adapter)').toBe(false);
    expect(zapisy).toHaveLength(0);
    await czekaj(500);
    expect(win.vildaSession.saveNow({ force: true })).toBe(true);
    expect(zapisy).toHaveLength(1);
  });

  it('przed własną próbą odtworzenia sesji strona nie nadpisuje istniejącej sesji — nawet z force; po próbie zapisuje', async () => {
    const env = await uruchom(null, { przedOdtworzeniem: true, sesja: REKORD() });
    env.rekord = CZESCIOWY(); // formularz po odtworzeniu wspólnego stanu: pomiary bez nazwiska
    expect(env.win.vildaSession.saveNow({ force: true }), 'force przed odtworzeniem: odmowa').toBe(false);
    expect(env.win.vildaSession.saveNow(), 'bez force przed odtworzeniem: odmowa').toBe(false);
    expect(env.zapisy).toHaveLength(0);
    expect(env.sesja().name, 'sesja z nazwiskiem nietknięta').toBe('Fikcyjna Ewa');
    // Gotowość pochodzi z końca finalizacji rAF + tick, nie z upływu 30 ms.
    // Nie ponawiamy saveNow w poll: każdy zapis ma pozostać pojedynczą operacją.
    await expect.poll(() => env.odswiezenia(), { timeout: 2000 }).toBeGreaterThanOrEqual(1);
    expect(env.win.__vildaPersistRestoring).toBe(false);
    expect(env.win.vildaSession.saveNow({ force: true })).toBe(true);
    expect(env.zapisy).toHaveLength(1);
  });

  it('zapis z force przy PUSTYM formularzu nie kasuje istniejącej sesji (pusty zrzut przy pagehide, np. po zablokowaniu sejfu w tle)', async () => {
    const env = await uruchom();
    const { win, zapisy } = env;
    expect(win.vildaSession.saveNow({ force: true })).toBe(true);
    expect(zapisy).toHaveLength(1);
    let skasowano = 0;
    win.VildaPersistence.clearMainSession = () => { skasowano += 1; };
    // od tej chwili "formularz" jest pusty: kolektor oddaje pusty rekord
    env.rekord = { version: 1, name: '', user: {} };
    expect(win.vildaSession.saveNow({ force: true }), 'force na pustym formularzu: nic nie zapisuje').toBe(false);
    expect(skasowano, 'i nic nie kasuje').toBe(0);
    expect(zapisy).toHaveLength(1);
    // bez force pusty formularz nadal czyści sesję (dotychczasowe zachowanie przy „Wyczyść”)
    expect(win.vildaSession.saveNow()).toBe(false);
    expect(skasowano, 'zwykły zapis pustego formularza kasuje sesję jak dotąd').toBe(1);
  });

  it('zapis z force w trakcie odtwarzania stanu (__vildaPersistRestoring) jest pomijany — nie nadpisuje sesji pół-odtworzonym formularzem', async () => {
    const { win, zapisy } = await uruchom();
    win.__vildaPersistRestoring = true;
    expect(win.vildaSession.saveNow({ force: true })).toBe(false);
    expect(zapisy).toHaveLength(0);
    win.__vildaPersistRestoring = false;
    expect(win.vildaSession.saveNow({ force: true })).toBe(true);
    expect(zapisy).toHaveLength(1);
  });

  it('po odtworzeniu sesji karta podsumowania jest odświeżana po klatce i ticku — nie tylko synchronicznie w applyLoadedData', async () => {
    const zastosowane = [];
    const env = await uruchom(null, { przedOdtworzeniem: true, sesja: REKORD(), applyLoadedData: (p, o) => { zastosowane.push({ name: p.name, sesja: !!(o && o.isSessionRestore) }); } });
    expect(env.odswiezenia(), 'przed odtworzeniem nic').toBe(0);
    await expect.poll(() => env.odswiezenia(), { timeout: 2000 }).toBeGreaterThanOrEqual(1);
    expect(zastosowane, 'odtworzenie sesji weszło przez applyLoadedData z isSessionRestore').toEqual([{ name: 'Fikcyjna Ewa', sesja: true }]);
    expect(env.odswiezenia(), 'po finalizacji odtworzenia karta odświeżona').toBeGreaterThanOrEqual(1);
    expect(env.win.__vildaPersistRestoring, 'flaga odtwarzania zdjęta').toBe(false);
  });

  it('pagehide zapisuje z force, także w oknie zawieszenia', async () => {
    const { win, nasluchy, zapisy } = await uruchom();
    win.__vildaPersistPauseUntil = Date.now() + 5000;
    expect(nasluchy.win.pagehide, 'moduł nasłuchuje pagehide').toBeTruthy();
    nasluchy.win.pagehide.forEach((f) => f({ type: 'pagehide' }));
    expect(zapisy).toHaveLength(1);
  });

});
