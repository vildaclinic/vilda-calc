// P-AKTUALIZACJE-USTAWIENIA (makieta zaakceptowana przez właściciela 2026-12-10; decyzje: sekcja na końcu listy
// w grupie „Aplikacja”, linia „Wersja aplikacji” zostaje, blokady jak przy banerze, bez „Co nowego”) — sekcja
// „Aktualizacje aplikacji” w Ustawieniach. Blok w istniejącym inline_ustawienia_07.js, przed blokiem wersji.
// Test wykonuje CAŁY prawdziwy plik w vm (kontekst = atrapa okna z elementami sekcji); numer wersji czyta prawdziwy
// blok P-WERSJA-APLIKACJI z tego samego pliku. Dane fikcyjne (numery wersji wymyślone).
//
// Przypadki:
//   A1  start: numer z kontrolera, stan „start”, znacznik ukryty, „Sprawdź” aktywne, „Zaktualizuj teraz” ukryte.
//   A2  sprawdzenie bez nowej wersji → „Masz najnowszą wersję”, „Sprawdzono dziś o HH:MM.”, znacznik „Aktualna”;
//       w trakcie „Sprawdzam…” i przycisk nieaktywny (najkrócej Bau_MIN_MS).
//   A3  nowa wersja: update() → instalowany SW → „Pobieranie nowej wersji X…” → installed → „Nowa wersja X jest gotowa”.
//   A4  instalacja nieudana (redundant) po własnym sprawdzeniu → „Nie udało się pobrać nowej wersji”;
//       po instalacji z automatycznego sprawdzenia → powrót do „start” bez błędu.
//   A4b błąd instalacji zapamiętany od chwili wykrycia aktualizacji: nieudana w pierwszych 500 ms („Sprawdzam…”),
//       nieudana przed odpowiedzią update(), nieudana w chwili oddania sprawdzenia odczytowi oraz worker, który jest już
//       „redundant”, choć rejestracja jeszcze go pokazuje — zawsze „Nie udało się pobrać nowej wersji”, nigdy „Masz najnowszą”.
//   A5  update() odrzuca → „Serwer nie odpowiedział…”; bez sieci (onLine false) → „Brak połączenia…”, bez update().
//   A6  update() wisi → po 30 s „Serwer nie odpowiedział…”.     A7  podwójne kliknięcie → jedno update().
//   A8  blokady z powłoki (top.VildaServiceWorkerClientLifecycle.updateBannerGateReasons): „wstrzymana”, przycisk
//       nieaktywny, tekst powodu; po zniknięciu powodu (takt 1 s) „gotowa”; zastosuj przy powodzie nie wysyła SKIP_WAITING.
//   A9  „Zaktualizuj teraz”: SKIP_WAITING do oczekującego, „Uruchamiam ponownie…”; po controllerchange i 3 s
//       zapasowe przeładowanie przez powłokę (raz); bez powłoki location.reload().
//   A10 bez controllerchange przez 30 s → „Nie udało się uruchomić nowej wersji”, bez przeładowania.
//   A11 bez navigator.serviceWorker → „Sprawdzanie aktualizacji jest niedostępne”, „Sprawdź” nieaktywne.
//   A12 oczekujący SW z automatycznego sprawdzenia → od razu znacznik „Nowa wersja” (bez klikania).
//   A13 okno bez document/navigator i strona bez sekcji → bez wyjątku, bez pytań SW.
//   S1  strażniki źródła: blok między kolejką a wersją; cały plik ASCII; bez innerHTML/.style/magazynów/fetch/caches;
//       bez gołego document/navigator.  S2 ustawienia.html: sekcja po „Konto i bezpieczeństwo”, poza kłódką, w menu.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (p) => fs.readFileSync(path.join(KORZEN, p), 'utf8');
const PLIK = 'inline_ustawienia_07.js';

afterEach(() => { vi.useRealTimers(); });

function atrapaKanalu() {
  return class MessageChannel {
    constructor() {
      const port1 = { onmessage: null, zamkniety: false, close() { port1.zamkniety = true; } };
      const port2 = {
        postMessage(data) {
          Promise.resolve().then(() => { if (!port1.zamkniety && typeof port1.onmessage === 'function') port1.onmessage({ data }); });
        },
      };
      this.port1 = port1;
      this.port2 = port2;
    }
  };
}
function worker(wersja, stan = 'installed') {
  const et = new EventTarget();
  const w = {
    state: stan, wiadomosci: [],
    postMessage(msg, porty) {
      w.wiadomosci.push(msg && msg.type);
      if (msg && msg.type === 'VILDA_WERSJA' && wersja !== undefined) porty[0].postMessage({ type: 'VILDA_WERSJA', wersja });
    },
    addEventListener: (...a) => et.addEventListener(...a),
    zmienStan(s) { w.state = s; et.dispatchEvent(new Event('statechange')); },
  };
  return w;
}
function element(id, { tekst = '', ukryty = false } = {}) {
  const atr = new Map();
  if (ukryty) atr.set('hidden', '');
  const et = new EventTarget();
  const e = {
    id, disabled: false, dzieci: [], zapisyTekstu: 0,
    getAttribute: (n) => (atr.has(n) ? atr.get(n) : null),
    setAttribute: (n, v) => { atr.set(n, String(v)); },
    hasAttribute: (n) => atr.has(n),
    removeAttribute: (n) => { atr.delete(n); },
    querySelectorAll: (sel) => (sel === '[data-ikona]' ? e.dzieci : []),
    addEventListener: (...a) => et.addEventListener(...a),
    click: () => et.dispatchEvent(new Event('click')),
    get ukryty() { return atr.has('hidden'); },
  };
  let t = tekst;
  Object.defineProperty(e, 'textContent', { get: () => t, set: (v) => { e.zapisyTekstu += 1; t = String(v); } });
  Object.defineProperty(e, 'innerHTML', { get() { throw new Error('innerHTML niedozwolone'); }, set() { throw new Error('innerHTML niedozwolone'); } });
  Object.defineProperty(e, 'style', { get() { throw new Error('style niedozwolone'); } });
  return e;
}
function sekcja() {
  const el = {
    appUpdateStatus: element('appUpdateStatus'), appUpdateChip: element('appUpdateChip', { ukryty: true }),
    appUpdateIcon: element('appUpdateIcon'), appUpdateTitle: element('appUpdateTitle', { tekst: 'Sprawdź, czy jest nowa wersja' }),
    appUpdateSub: element('appUpdateSub'), appUpdateVersion: element('appUpdateVersion', { tekst: 'sprawdzam…' }),
    appUpdateCheckBtn: element('appUpdateCheckBtn', { tekst: 'Sprawdź aktualizacje' }),
    appUpdateApplyBtn: element('appUpdateApplyBtn', { tekst: 'Zaktualizuj teraz', ukryty: true }),
    settingsAppVersionValue: element('settingsAppVersionValue', { tekst: 'sprawdzam…' }),
  };
  for (const ik of ['start', 'ok', 'nowa', 'pauza', 'blad', 'krecioly']) {
    const i = element(`ikona-${ik}`, { ukryty: ik !== 'start' });
    i.setAttribute('data-ikona', ik);
    el.appUpdateIcon.dzieci.push(i);
  }
  return el;
}
function rejestracja({ waiting = null, installing = null, update } = {}) {
  const et = new EventTarget();
  const reg = {
    active: null, waiting, installing, aktualizacje: 0,
    addEventListener: (...a) => et.addEventListener(...a),
    dispatchEvent: (e) => et.dispatchEvent(e),
    update: vi.fn(async () => { reg.aktualizacje += 1; if (update) return update(reg); return reg; }),
  };
  return reg;
}
function okno({ sw = true, reg = null, controller = worker('1.0.0', 'activated'), sekcjaJest = true, onLine = true, top = null, parent = null } = {}) {
  const el = sekcjaJest ? sekcja() : {};
  const dok = new EventTarget();
  const strefa = { style: { display: '' } };
  const document = {
    readyState: 'interactive', visibilityState: 'visible', documentElement: { classList: { contains: () => false } },
    getElementById: (id) => el[id] || null,
    querySelector: (sel) => (sel === '.settings-danger-zone' ? strefa : null),
    addEventListener: (...a) => dok.addEventListener(...a),
  };
  const swEt = new EventTarget();
  const stan = { reg, controller };
  const serviceWorker = sw ? {
    get controller() { return stan.controller; },
    getRegistration: vi.fn(async () => stan.reg || undefined),
    ready: new Promise(() => {}),
    addEventListener: (...a) => swEt.addEventListener(...a),
    dispatchEvent: (e) => swEt.dispatchEvent(e),
  } : undefined;
  const location = { reload: vi.fn() };
  const win = {
    document, navigator: sw ? { serviceWorker, onLine } : { onLine }, MessageChannel: atrapaKanalu(), location,
    setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),
    setInterval: (...a) => setInterval(...a), clearInterval: (...a) => clearInterval(...a),
    Date, Promise,
    localStorage: { setItem: vi.fn(), getItem: vi.fn(() => null), removeItem: vi.fn() },
    sessionStorage: { setItem: vi.fn(), getItem: vi.fn(() => null) },
    fetch: vi.fn(() => Promise.reject(new Error('sieć niedozwolona'))),
  };
  win.VildaServiceWorkerClientLifecycle = {
    updateBannerGateReasons: () => [],
    canReloadForUpdate: () => true,
    requestAppUpdate: vi.fn(async registration => {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      return true;
    }),
  };
  win.window = win;
  win.top = top || win;
  win.parent = parent || win;
  return { win, el, stan, serviceWorker, location };
}
function zaladuj(o) {
  vm.createContext(o.win);
  vm.runInContext(czytaj(PLIK), o.win, { filename: PLIK });
  return o.win.VildaAktualizacjeUstawien;
}
const tury = async (n = 30) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
const ikona = (o) => o.el.appUpdateIcon.dzieci.filter((i) => !i.ukryty).map((i) => i.getAttribute('data-ikona'));
const widok = (o) => ({
  stan: o.el.appUpdateStatus.getAttribute('data-stan'), tytul: o.el.appUpdateTitle.textContent, opis: o.el.appUpdateSub.textContent,
  wersja: o.el.appUpdateVersion.textContent, chip: o.el.appUpdateChip.ukryty ? null : o.el.appUpdateChip.textContent,
  ton: o.el.appUpdateChip.getAttribute('data-ton'), ikona: ikona(o),
  sprawdz: o.el.appUpdateCheckBtn.ukryty ? null : { tekst: o.el.appUpdateCheckBtn.textContent, aktywny: !o.el.appUpdateCheckBtn.disabled },
  zastosuj: o.el.appUpdateApplyBtn.ukryty ? null : { tekst: o.el.appUpdateApplyBtn.textContent, aktywny: !o.el.appUpdateApplyBtn.disabled },
});
async function start(o) {
  const api = zaladuj(o);
  await tury();
  await vi.advanceTimersByTimeAsync(0);
  await tury();
  return api;
}

describe('P-AKTUALIZACJE-USTAWIENIA: sekcja „Aktualizacje aplikacji”', () => {
  it('A1: start — numer z kontrolera, stan „start”, znacznik ukryty, „Zaktualizuj teraz” ukryte', async () => {
    vi.useFakeTimers();
    const o = okno({ reg: rejestracja() });
    await start(o);
    expect(widok(o)).toEqual({
      stan: 'start', tytul: 'Sprawdź, czy jest nowa wersja', opis: '', wersja: '1.0.0', chip: null, ton: 'neutralny',
      ikona: ['start'], sprawdz: { tekst: 'Sprawdź aktualizacje', aktywny: true }, zastosuj: null,
    });
    expect(o.el.settingsAppVersionValue.textContent, 'linia na dole działa jak dotąd').toBe('1.0.0');
  });

  it('A2: sprawdzenie bez nowej wersji — „Masz najnowszą wersję” z godziną; w trakcie „Sprawdzam…”', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 10, 9, 5, 0) });
    const reg = rejestracja();
    const o = okno({ reg });
    const api = await start(o);
    o.el.appUpdateCheckBtn.click();
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'sprawdzam', tytul: 'Sprawdzam, czy jest nowa wersja…', chip: 'Sprawdzam…', ikona: ['krecioly'],
      sprawdz: { tekst: 'Sprawdzam…', aktywny: false } });
    await vi.advanceTimersByTimeAsync(499);
    expect(widok(o).stan, 'najkrócej 500 ms, żeby stan nie mignął').toBe('sprawdzam');
    await vi.advanceTimersByTimeAsync(1);
    await tury();
    expect(widok(o)).toEqual({
      stan: 'aktualna', tytul: 'Masz najnowszą wersję', opis: 'Sprawdzono dziś o 09:05.', wersja: '1.0.0', chip: 'Aktualna', ton: 'ok',
      ikona: ['ok'], sprawdz: { tekst: 'Sprawdź aktualizacje', aktywny: true }, zastosuj: null,
    });
    expect(reg.update).toHaveBeenCalledTimes(1);
    expect(api.stan().stan).toBe('aktualna');
  });

  it('A3: nowa wersja — pobieranie z numerem, po instalacji „gotowa” z przyciskiem', async () => {
    vi.useFakeTimers();
    const nowy = worker('1.0.1', 'installing');
    const reg = rejestracja({ update: (r) => { r.installing = nowy; return r; } });
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'pobieranie', tytul: 'Pobieranie nowej wersji 1.0.1…', chip: 'Pobieranie…', ikona: ['krecioly'],
      opis: 'Możesz dalej pracować. Gdy pobieranie się skończy, pojawi się przycisk „Zaktualizuj teraz”.',
      sprawdz: { tekst: 'Sprawdź aktualizacje', aktywny: false }, zastosuj: null });
    reg.installing = null;
    reg.waiting = nowy;
    nowy.zmienStan('installed');
    await tury();
    await vi.advanceTimersByTimeAsync(0);
    await tury();
    expect(widok(o)).toEqual({
      stan: 'gotowa', tytul: 'Nowa wersja 1.0.1 jest gotowa', wersja: '1.0.0', chip: 'Nowa wersja', ton: 'nowa', ikona: ['nowa'],
      opis: 'Aplikacja uruchomi się ponownie, tak jak po „Aktualizuj” w banerze. Trwa to kilka sekund.',
      sprawdz: null, zastosuj: { tekst: 'Zaktualizuj teraz', aktywny: true },
    });
    expect(nowy.wiadomosci).not.toContain('SKIP_WAITING');
  });

  it('A4: instalacja nieudana po własnym sprawdzeniu — błąd; po automatycznym — powrót do „start”', async () => {
    vi.useFakeTimers();
    const nowy = worker('1.0.1', 'installing');
    const reg = rejestracja({ update: (r) => { r.installing = nowy; return r; } });
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    reg.installing = null;
    nowy.zmienStan('redundant');
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się pobrać nowej wersji', chip: 'Nie sprawdzono', ton: 'blad',
      opis: 'Spróbuj ponownie za chwilę. Obecna wersja działa dalej.', sprawdz: { tekst: 'Spróbuj ponownie', aktywny: true } });

    const auto = worker('1.0.2', 'installing');
    const reg2 = rejestracja({ installing: auto });
    const o2 = okno({ reg: reg2 });
    await start(o2);
    expect(widok(o2)).toMatchObject({ stan: 'pobieranie', tytul: 'Pobieranie nowej wersji 1.0.2…' });
    reg2.installing = null;
    auto.zmienStan('redundant');
    await tury();
    expect(widok(o2)).toMatchObject({ stan: 'start', chip: null });
  });

  it('A4b: instalacja nieudana w trakcie „Sprawdzam…” — błąd pobierania, nie „Masz najnowszą wersję”', async () => {
    vi.useFakeTimers();
    // (1) nieudana 100 ms po kliknięciu, jeszcze w czasie najkrótszego „Sprawdzam…”
    const nowy = worker('1.0.1', 'installing');
    const reg = rejestracja({ update: (r) => { r.installing = nowy; r.dispatchEvent(new Event('updatefound')); return r; } });
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(100);
    await tury();
    expect(widok(o).stan).toBe('sprawdzam');
    nowy.zmienStan('redundant');
    reg.installing = null;
    await vi.advanceTimersByTimeAsync(400);
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się pobrać nowej wersji', ton: 'blad',
      sprawdz: { tekst: 'Spróbuj ponownie', aktywny: true } });
    // ponowne sprawdzenie bez nowej wersji nie dziedziczy starego błędu
    reg.update.mockImplementation(async () => reg);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(widok(o).stan).toBe('aktualna');

    // (2) nieudana zanim update() odpowie: rejestracja zgłasza updatefound, instalacja pada, dopiero potem odpowiedź
    const n2 = worker('1.0.2', 'installing');
    let odpowiedz;
    const reg2 = rejestracja({ update: (r) => { r.installing = n2; r.dispatchEvent(new Event('updatefound')); return new Promise((ok) => { odpowiedz = () => ok(r); }); } });
    const o2 = okno({ reg: reg2 });
    await start(o2);
    o2.el.appUpdateCheckBtn.click();
    await tury();
    n2.zmienStan('redundant');
    reg2.installing = null;
    odpowiedz();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(widok(o2)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się pobrać nowej wersji' });

    // (3) worker już „redundant”, zanim sekcja go zobaczyła, a rejestracja jeszcze pokazuje go jako instalowany
    //     (przeglądarka zmienia stan workera i rejestrację w osobnych zadaniach; statechange minęło przed nasłuchem)
    const n3 = worker('1.0.3', 'redundant');
    const reg3 = rejestracja({ update: (r) => { r.installing = n3; return r; } });
    const o3 = okno({ reg: reg3 });
    await start(o3);
    o3.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(widok(o3)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się pobrać nowej wersji' });

    // (4) nieudana tuż po oddaniu sprawdzenia odczytowi (stan „start” na chwilę przed „Pobieranie…”)
    const n4 = worker('1.0.4', 'installing');
    const reg4 = rejestracja({ update: (r) => { r.installing = n4; return r; } });
    const o4 = okno({ reg: reg4 });
    await start(o4);
    o4.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    reg4.installing = null;
    n4.zmienStan('redundant');
    await tury();
    await vi.advanceTimersByTimeAsync(0);
    await tury();
    expect(widok(o4)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się pobrać nowej wersji' });
  });

  it('A5: update() odrzuca — „Serwer nie odpowiedział…”; bez sieci — „Brak połączenia…” bez update()', async () => {
    vi.useFakeTimers();
    const reg = rejestracja({ update: () => { throw new TypeError('Failed to update a ServiceWorker'); } });
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się sprawdzić', chip: 'Nie sprawdzono', ikona: ['blad'],
      opis: 'Serwer nie odpowiedział. Spróbuj ponownie za chwilę. Obecna wersja działa dalej.', sprawdz: { tekst: 'Spróbuj ponownie', aktywny: true } });

    const reg2 = rejestracja();
    const o2 = okno({ reg: reg2, onLine: false });
    await start(o2);
    o2.el.appUpdateCheckBtn.click();
    await tury();
    expect(widok(o2)).toMatchObject({ stan: 'blad',
      opis: 'Brak połączenia z internetem. Spróbuj ponownie, gdy będziesz online. Obecna wersja działa dalej.' });
    expect(reg2.update).not.toHaveBeenCalled();
  });

  it('A6: update() wisi — po 30 s „Serwer nie odpowiedział…”', async () => {
    vi.useFakeTimers();
    const reg = rejestracja({ update: () => new Promise(() => {}) });
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(widok(o).stan).toBe('sprawdzam');
    await vi.advanceTimersByTimeAsync(1);
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'blad', opis: 'Serwer nie odpowiedział. Spróbuj ponownie za chwilę. Obecna wersja działa dalej.' });
  });

  it('A7: podwójne kliknięcie — jedno update()', async () => {
    vi.useFakeTimers();
    const reg = rejestracja();
    const o = okno({ reg });
    await start(o);
    o.el.appUpdateCheckBtn.click();
    o.el.appUpdateCheckBtn.click();
    await tury();
    o.el.appUpdateCheckBtn.click();
    await vi.advanceTimersByTimeAsync(500);
    await tury();
    expect(reg.update).toHaveBeenCalledTimes(1);
  });

  it('A8: blokady z powłoki — „wstrzymana” z powodem; po zniknięciu powodu „gotowa”; zastosuj przy powodzie bez SKIP_WAITING', async () => {
    vi.useFakeTimers();
    let powody = ['start-synchronizacji'];
    const top = { VildaServiceWorkerClientLifecycle: { updateBannerGateReasons: () => powody } };
    const czeka = worker('1.0.1');
    const o = okno({ reg: rejestracja({ waiting: czeka }), top });
    const api = await start(o);
    expect(widok(o)).toMatchObject({ stan: 'wstrzymana', chip: 'Nowa wersja', ikona: ['pauza'], tytul: 'Aktualizacja 1.0.1 wstrzymana',
      opis: 'Zaktualizujesz ją po zakończeniu synchronizacji. Ponowne uruchomienie teraz przerwałoby pobieranie danych.',
      sprawdz: null, zastosuj: { aktywny: false } });
    await api.zastosuj();
    expect(czeka.wiadomosci).not.toContain('SKIP_WAITING');
    powody = ['logowanie'];
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o).opis).toBe('Zaktualizujesz ją po zalogowaniu.');
    for (const [powod, opis] of [
      ['wczytywanie', /Trwa wczytywanie/],
      ['sprawdzanie-okien', /Sprawdzam/],
      ['limit-czasu', /nie odpowiedziało na czas/],
      ['brak-odpowiedzi', /Brak odpowiedzi podczas sprawdzania/],
      ['inne-okno', /Sprawdź pozostałe karty/],
    ]) {
      powody = [powod];
      await vi.advanceTimersByTimeAsync(1000);
      expect(widok(o)).toMatchObject({ stan: 'wstrzymana', opis: expect.stringMatching(opis), zastosuj: { aktywny: false } });
      expect(widok(o).tytul).not.toContain('jest gotowa');
    }
    powody = ['cos-nowego'];
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o).opis).toBe('Zaktualizujesz ją, gdy skończy się trwająca operacja.');
    powody = [];
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o)).toMatchObject({ stan: 'gotowa', zastosuj: { aktywny: true } });
    // Między gotową a wstrzymaną powód sprawdzany jest też w chwili kliknięcia.
    powody = ['nowe-urzadzenie'];
    o.el.appUpdateApplyBtn.click();
    await tury();
    expect(czeka.wiadomosci).not.toContain('SKIP_WAITING');
    expect(widok(o)).toMatchObject({ stan: 'wstrzymana', opis: 'Zaktualizujesz ją po zakończeniu przenoszenia danych na to urządzenie.' });
  });

  it('ramka przekazuje powłoce jej własny obiekt oczekującej aktualizacji', async () => {
    vi.useFakeTimers();
    const hostWorker = worker('1.0.1');
    const paneWorker = worker('1.0.1');
    const host = okno({ reg: rejestracja({ waiting: hostWorker }) });
    const pane = okno({ reg: rejestracja({ waiting: paneWorker }), top: host.win, parent: host.win });
    const api = await start(pane);
    await api.zastosuj();
    expect(hostWorker.wiadomosci).toContain('SKIP_WAITING');
    expect(paneWorker.wiadomosci).not.toContain('SKIP_WAITING');
    expect(pane.win.VildaServiceWorkerClientLifecycle.requestAppUpdate).not.toHaveBeenCalled();
  });

  it('A9: „Zaktualizuj teraz” — SKIP_WAITING; po controllerchange i 3 s zapasowe przeładowanie przez powłokę (raz) albo location.reload()', async () => {
    vi.useFakeTimers();
    const reload = vi.fn(() => true);
    const parent = { VildaShell: { reloadForAppUpdate: reload } };
    const czeka = worker('1.0.1');
    const o = okno({ reg: rejestracja({ waiting: czeka }), parent });
    await start(o);
    o.el.appUpdateApplyBtn.click();
    await tury();
    expect(czeka.wiadomosci.filter((m) => m === 'SKIP_WAITING')).toHaveLength(1);
    expect(widok(o)).toMatchObject({ stan: 'aktualizuje', tytul: 'Uruchamiam ponownie z nową wersją…', zastosuj: { aktywny: false } });
    o.serviceWorker.dispatchEvent(new Event('controllerchange'));
    o.serviceWorker.dispatchEvent(new Event('controllerchange'));
    await vi.advanceTimersByTimeAsync(2999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith('ustawienia-aktualizacje');
    expect(o.location.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(widok(o).stan, 'po controllerchange bez komunikatu błędu').toBe('aktualizuje');

    const czeka2 = worker('1.0.1');
    const o2 = okno({ reg: rejestracja({ waiting: czeka2 }) });
    await start(o2);
    o2.el.appUpdateApplyBtn.click();
    await tury();
    o2.serviceWorker.dispatchEvent(new Event('controllerchange'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(o2.location.reload).toHaveBeenCalledTimes(1);
  });

  it('zakończenie odczytu rejestracji ponownie sprawdza pacjenta i nie wysyła żądania', async () => {
    vi.useFakeTimers();
    const czeka = worker('1.0.1'), reg = rejestracja({ waiting: czeka });
    const o = okno({ reg });
    await start(o);
    const lc = o.win.VildaServiceWorkerClientLifecycle;
    o.serviceWorker.getRegistration.mockImplementationOnce(async () => {
      lc.updateBannerGateReasons = () => ['praca'];
      return reg;
    });
    o.el.appUpdateApplyBtn.click();
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'wstrzymana', zastosuj: { aktywny: false } });
    expect(lc.requestAppUpdate).not.toHaveBeenCalled();
    expect(czeka.wiadomosci).not.toContain('SKIP_WAITING');
    delete o.win.VildaServiceWorkerClientLifecycle;
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o)).toMatchObject({ stan: 'wstrzymana', zastosuj: { aktywny: false } });
  });

  it('Ustawienia zauważają odmowę z banera między kolejnymi sprawdzeniami gotowości', async () => {
    vi.useFakeTimers();
    const o = okno({ reg: rejestracja({ waiting: worker('1.0.1') }) });
    await start(o);
    const lc = o.win.VildaServiceWorkerClientLifecycle;
    expect(widok(o).zastosuj.tekst).toBe('Zaktualizuj teraz');
    lc.updateRetryMessage = () => 'Sprawdź otwarte okna.';
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o).zastosuj.tekst).toBe('Spróbuj ponownie');
    lc.updateRetryMessage = () => '';
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o).zastosuj.tekst).toBe('Zaktualizuj teraz');
    expect(lc.requestAppUpdate).not.toHaveBeenCalled();
  });

  it('odmowa innego okna i opóźniona kontrola po controllerchange chronią rozpoczętą pracę', async () => {
    vi.useFakeTimers();
    const czeka = worker('1.0.1');
    const o = okno({ reg: rejestracja({ waiting: czeka }) });
    await start(o);
    const lc = o.win.VildaServiceWorkerClientLifecycle;
    lc.requestAppUpdate.mockImplementationOnce(async () => {
      lc.updateBannerGateReasons = () => ['inne-okno'];
      return false;
    });
    o.el.appUpdateApplyBtn.click();
    await tury();
    expect(widok(o)).toMatchObject({ stan: 'wstrzymana', zastosuj: { aktywny: false } });
    expect(czeka.wiadomosci).not.toContain('SKIP_WAITING');
    lc.updateRetryMessage = () => 'Sprawdź pozostałe okna aplikacji.';
    lc.updateBannerGateReasons = () => [];
    await vi.advanceTimersByTimeAsync(1000);
    expect(widok(o)).toMatchObject({
      stan: 'gotowa', tytul: 'Aktualizacja wstrzymana', wersja: '1.0.0',
      opis: 'Pobrano aktualizację 1.0.1. Sprawdź pozostałe okna aplikacji.',
      zastosuj: { tekst: 'Spróbuj ponownie', aktywny: true },
    });
    expect(lc.requestAppUpdate).toHaveBeenCalledTimes(1);
    o.el.appUpdateApplyBtn.click();
    await tury();
    o.serviceWorker.dispatchEvent(new Event('controllerchange'));
    lc.canReloadForUpdate = () => false;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(o.location.reload).not.toHaveBeenCalled();
  });

  it('A10: bez controllerchange przez 30 s — „Nie udało się uruchomić nowej wersji”, bez przeładowania', async () => {
    vi.useFakeTimers();
    const czeka = worker('1.0.1');
    const o = okno({ reg: rejestracja({ waiting: czeka }) });
    await start(o);
    o.el.appUpdateApplyBtn.click();
    await tury();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(widok(o)).toMatchObject({ stan: 'blad', tytul: 'Nie udało się uruchomić nowej wersji',
      opis: 'Zamknij wszystkie karty aplikacji i otwórz ją ponownie. Obecna wersja działa dalej.' });
    expect(o.location.reload).not.toHaveBeenCalled();
  });

  it('A11: bez navigator.serviceWorker — „niedostępne”, „Sprawdź” nieaktywne', async () => {
    vi.useFakeTimers();
    const o = okno({ sw: false });
    await start(o);
    expect(widok(o)).toMatchObject({ stan: 'brak', tytul: 'Sprawdzanie aktualizacji jest niedostępne', wersja: 'nieustalona', chip: null,
      sprawdz: { tekst: 'Sprawdź aktualizacje', aktywny: false } });
    const o2 = okno({ reg: null, controller: null });
    await start(o2);
    o2.el.appUpdateCheckBtn.click();
    await tury();
    expect(widok(o2).stan, 'bez rejestracji (pierwsza wizyta, SW zablokowany)').toBe('brak');
  });

  it('A12: oczekujący SW z automatycznego sprawdzenia — od razu „Nowa wersja”', async () => {
    vi.useFakeTimers();
    const o = okno({ reg: rejestracja({ waiting: worker('1.0.1') }) });
    await start(o);
    expect(widok(o)).toMatchObject({ stan: 'gotowa', chip: 'Nowa wersja', ton: 'nowa', tytul: 'Nowa wersja 1.0.1 jest gotowa' });
  });

  it('A13: okno bez document/navigator i strona bez sekcji — bez wyjątku i bez pytań SW', async () => {
    // Jak W21 w wersja-aplikacji.test.mjs: kod kłódki dostaje globalny document, a okno (window) nie ma document
    // ani navigator (powloka-ustawienia-konto uruchamia plik w takim vm).
    const timery = [];
    const window = { setTimeout: (f) => timery.push(f), setInterval: (f) => timery.push(f), addEventListener() {} };
    const zdarzenia = new Map();
    const document = {
      readyState: 'loading',
      addEventListener: (n, l) => { (zdarzenia.get(n) || zdarzenia.set(n, []).get(n)).push(l); },
      querySelectorAll: () => [], getElementById: () => null, querySelector: () => null,
      createElement: () => ({ classList: { add() {}, remove() {} } }),
    };
    const ctx = vm.createContext({ window, document, URL, decodeURIComponent, setTimeout: window.setTimeout, clearTimeout() {} });
    expect(() => vm.runInContext(czytaj(PLIK), ctx)).not.toThrow();
    await tury();
    expect(() => (zdarzenia.get('DOMContentLoaded') || []).forEach((l) => l())).not.toThrow();
    expect(timery).toHaveLength(0);
    expect(typeof window.VildaAktualizacjeUstawien.sprawdz).toBe('function');
    vi.useFakeTimers();
    const o = okno({ sekcjaJest: false, reg: rejestracja() });
    zaladuj(o);
    await tury();
    // Bez sekcji pyta tylko blok wersji (linia na dole), a nie sekcja aktualizacji: brak update() i nasłuchów.
    expect(o.stan.reg.update).not.toHaveBeenCalled();
  });
});

describe('P-AKTUALIZACJE-USTAWIENIA: strażniki źródła', () => {
  const zrodlo = czytaj(PLIK);
  const START = '/* P-AKTUALIZACJE-USTAWIENIA';
  const KONIEC = '/* /P-AKTUALIZACJE-USTAWIENIA */';
  const blok = zrodlo.slice(zrodlo.indexOf(START), zrodlo.indexOf(KONIEC) + KONIEC.length);
  const bezKomentarzy = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');

  it('S1: blok między kolejką a wersją; cały plik ASCII; tylko textContent i atrybuty; bez magazynów i sieci poza update()', () => {
    expect(zrodlo.split(START).length).toBe(2);
    expect(zrodlo.indexOf(START)).toBeGreaterThan(zrodlo.indexOf('/* /P-SYNC-WIDOK-KOLEJKI */'));
    expect(zrodlo.indexOf(KONIEC)).toBeLessThan(zrodlo.indexOf('/* P-WERSJA-APLIKACJI ('));
    expect(zrodlo).toMatch(/^[\x00-\x7F]*$/); // eslint-disable-line no-control-regex -- strażnik ASCII
    const kod = bezKomentarzy(blok);
    expect(kod).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\bfetch\(|localStorage|sessionStorage|\bcaches\b|\.style\b|cssText|setProperty/);
    expect(kod).not.toMatch(/(^|[^.\w])(document|navigator)\b/);
    expect(kod).not.toMatch(/\d+\.\d+\.\d+/);
    expect(kod.match(/postMessage\(\{ type: '[A-Z_]+' \}/g)).toEqual(["postMessage({ type: 'VILDA_WERSJA' }"]);
    expect(kod).toMatch(/\(window\);\s*$/);
  });

  it('S2: ustawienia.html — sekcja po „Konto i bezpieczeństwo”, przed strefą niebezpieczną, poza kłódką, z pozycją w menu', () => {
    const html = czytaj('ustawienia.html');
    const sek = html.indexOf('<details class="settings-accordion" id="settings-section-update">');
    expect(sek).toBeGreaterThan(html.indexOf('id="settings-section-account"'));
    expect(sek).toBeLessThan(html.indexOf('class="settings-danger-zone"'));
    expect(html.slice(html.lastIndexOf('settings-group-label', sek), sek)).toContain('>Aplikacja</div>');
    expect(html).toContain('<a class="settings-subnav-link" data-target="settings-section-update" href="#settings-section-update">');
    const f = zrodlo.match(/var f=\[([^\]]*)\]/)[1];
    expect(f).not.toContain('settings-section-update');
    for (const id of ['appUpdateStatus', 'appUpdateChip', 'appUpdateIcon', 'appUpdateTitle', 'appUpdateSub', 'appUpdateVersion', 'appUpdateCheckBtn', 'appUpdateApplyBtn']) {
      expect(html.split(`id="${id}"`).length, id).toBe(2);
    }
    const czesc = html.slice(sek, html.indexOf('</details>', sek));
    expect(czesc).not.toContain('style=');
    expect(czesc).toMatch(/id="appUpdateStatus"[^>]*role="status"[^>]*aria-live="polite"/);
  });
});
