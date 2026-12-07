// P-START-PUSTY — vilda_frame_sync.js (prawdziwy plik): jedno przywrócenie sesji naraz w panelu powłoki.
//
// Po zimnym starcie PWA i zalogowaniu w powłoce (app.html) zablokowany panel Start (index.html w ramce) dostawał sygnał
// tego samego logowania dwa razy — przez BroadcastChannel 'vilda-auth' i przez zdarzenie storage klucza
// 'vilda-auth-ping-v1' — i dwa razy wołał VildaVault.tryRestoreSession(). Oba wywołania przechodziły sprawdzenie T()
// przed pierwszym await, więc sejf panelu odblokowywał się dwa razy (dwa onUnlock 'restore'); drugie odblokowanie
// unieważniało tokeny sesji pobrane między nimi, ekran startowy Gabinetu zamontowany w tej chwili tracił ważność i po
// przejściu do DocPro znikał — Start był pusty do przeładowania.
//
// Powłoka P i panel U to dwa okna uprzęży tests/support/okno-magazynu.mjs na tej samej atrapie IndexedDB, z prawdziwym
// sejfem (moduły punktu odzyskiwania jak na stronie) i prawdziwym vilda_frame_sync.js (FS) w każdym oknie. Wspólny
// sessionStorage (ramka tej samej karty), osobne widoki localStorage z rozsyłaniem zapisów i zdarzeniem storage
// (o.propaguj()), wspólna szyna BroadcastChannel; location.reload() tylko liczone. VildaSession to atrapa: klucz sesji =
// zapis 'vilda-vault-session-v2' we wspólnym sessionStorage (jak hasSessionKey w vilda_session_bridge.js), każdy odczyt
// klucza przez FS zapisuje parę [klucz, sejf panelu odblokowany]. Zegar 150 ms pingu FS powłoki odpala test.
// Dane WYŁĄCZNIE FIKCYJNE (konto testowe uprzęży, bez pacjentów).
//
// WYMAGANIA
//   - Jedno logowanie w powłoce (oba sygnały: BroadcastChannel i storage) — panel przywraca sesję raz: jedno
//     tryRestoreSession, jedno onUnlock 'restore', jedno powiadomienie vilda:session-changed (po przywróceniu), bez
//     przeładowania. Sygnał w trakcie przywracania nie startuje drugiego przywrócenia ani nie powiadamia; po zakończeniu
//     FS sprawdza stan jeszcze raz.
//   - Wylogowanie w powłoce blokuje panel i unieważnia przywracanie rozpoczęte przed wylogowaniem.
//   - Przywrócenie, które kończy się odrzuceniem — przeładowanie raz (sygnał czekający w trakcie nie uruchamia drugiej
//     próby); stan „przywracanie w toku” wyczyszczony: kolejny sygnał powłoki zaczyna nowe przywrócenie.

// PRZYPADKI (FS1–FS3)
//   FS1      jedno logowanie, oba sygnały w trakcie przywracania (import klucza w panelu wstrzymany).
//   FS1b     jedno logowanie bez wstrzymania: ping po zegarze 150 ms, BroadcastChannel i storage w kolejnych zadaniach.
//   FS2      wylogowanie podczas importu klucza; sesja pozostaje zablokowana.
//   FS2b     wylogowanie w powłoce po przywróceniu natychmiast blokuje panel.
//   FS2c     wylogowanie w powłoce w trakcie przywracania, po imporcie klucza (odszyfrowanie wstrzymane) — panel pozostaje zablokowany.
//   FS3      przywrócenie odrzucone (błąd importu klucza w prawdziwym sejfie), sygnał czekający w trakcie; potem nowy sygnał.
//   FSB1–FSB4  przywrócenie czeka na start modułu konta panelu (opis przy drugim bloku describe): start przywraca sam
//            (FSB1), skrypt modułu jeszcze się nie wykonał (FSB2), start się nie kończy — 5 s (FSB3), skrypt się nie
//            wykonał albo go nie ma na stronie (FSB4).
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SKRYPTY_PUNKTU, drugieOkno, oknoMagazynu, przechwycZadaniaWTle } from '../support/okno-magazynu.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const SESJA = 'vilda-vault-session-v2';
const LIMIT_OCZEKIWANIA_MS = 8000;
const realnySetTimeout = globalThis.setTimeout;
const makrozadanie = () => new Promise((r) => { setImmediate(r); });

// ── Higiena ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const OKNA = [];
const UCHWYTY = [];
beforeEach(() => { przechwycZadaniaWTle(); });
afterEach(async () => {
  for (const u of UCHWYTY.splice(0)) u.zwolnij();
  for (const o of OKNA.splice(0)) {
    o.krypto.rozbroj();
    if (o.locks) await o.locks.zwolnijWszystkie();
    o.timery.wyczysc();
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Czekanie ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function doczekaj(obietnica, opis, ms = LIMIT_OCZEKIWANIA_MS) {
  let zegar;
  const limit = new Promise((_, zle) => { zegar = realnySetTimeout(() => zle(new Error(`nie doczekano: ${opis}`)), ms); });
  return Promise.race([Promise.resolve(obietnica), limit]).finally(() => clearTimeout(zegar));
}
async function czekajNa(warunek, opis, ms = LIMIT_OCZEKIWANIA_MS) {
  const koniec = performance.now() + ms;
  while (performance.now() < koniec) {
    if (warunek()) return;
    await makrozadanie();
  }
  throw new Error(`nie doczekano: ${opis}`);
}
const wstrzymajKrypto = (o, dop) => { const h = o.krypto.wstrzymaj(dop); UCHWYTY.push(h); return h; };

// ── Powłoka i panel ──────────────────────────────────────────────────────────────────────────────────────────────────
// Atrapa VildaSession okna i FS załadowany po sejfie (prawdziwy plik z repozytorium).
function zFs(o, klucz, odczyty) {
  const s = {
    hasSessionKey: vi.fn(() => {
      const k = klucz();
      if (odczyty) odczyty.push([k, o.win.VildaVault.isUnlocked()]);
      return k;
    }),
    notifySessionChanged: vi.fn(),
  };
  o.win.VildaSession = s;
  loadBrowserScript('vilda_frame_sync.js', o.win);
  return s;
}
// Dokument panelu z prawdziwym celem zdarzeń: stan wczytywania i <script> modułu konta (vilda_auth_ui.js) na stronie.
function dokumentPanelu({ stan = 'interactive', skryptKonta = true } = {}) {
  const d = new EventTarget();
  d.readyState = stan;
  d.hidden = false;
  d.querySelector = (selektor) => (skryptKonta && selektor.includes('vilda_auth_ui.js') ? {} : null);
  return d;
}
// P — powłoka z kontem A, zablokowana; U — panel (ramka tej samej karty: wspólny sessionStorage), zablokowany.
// Opcje: dokument (dokument panelu przed załadowaniem FS), konto (VildaAuthUI panelu przed załadowaniem FS).
async function powlokaIPanel({ dokument, konto } = {}) {
  const P = await oknoMagazynu({ skrypty: SKRYPTY_PUNKTU, konta: 'A', bramka: false, localStorage: 'osobny', zaloguj: null });
  OKNA.push(P);
  const U = await drugieOkno(P, { bramka: false, localStorage: 'osobny', sesja: P.win.sessionStorage, zaloguj: null });
  OKNA.push(U);
  if (dokument) U.win.document = dokument;
  if (konto) U.win.VildaAuthUI = konto;
  const klucz = () => Boolean(P.win.sessionStorage.getItem(SESJA));
  const odczyty = [];
  zFs(P, klucz);
  const sU = zFs(U, klucz, odczyty);
  const odbl = [];
  U.v.onUnlock((x) => odbl.push(x && x.trigger));
  // tryRestoreSession sejfu panelu z rejestrem obietnic (koniec wszystkich przywróceń — także na pliku sprzed poprawki).
  const przywrocenia = [];
  const sejf = U.win.VildaVault;
  const przywroc = sejf.tryRestoreSession;
  const proby = vi.spyOn(sejf, 'tryRestoreSession').mockImplementation(function (...a) {
    const p = przywroc.apply(this, a);
    przywrocenia.push(p);
    return p;
  });
  const koniecPrzywrocen = () => doczekaj(Promise.allSettled(przywrocenia), 'koniec przywróceń sesji w panelu U');
  const stan = () => ({
    proby: proby.mock.calls.length, odbl: [...odbl], powiadomienia: sU.notifySessionChanged.mock.calls.length,
    reload: U.przeladowania(), panel: U.v.isUnlocked(),
  });
  return { P, U, sU, odczyty, odbl, proby, stan, koniecPrzywrocen };
}
// Ping FS powłoki po zmianie sesji: zegar 150 ms (zlecony przez onUnlock 'login' albo onLock) odpalony przez test;
// komunikat BroadcastChannel obsłużony w panelu. Zapis 'vilda-auth-ping-v1' czeka w kolejce rozsyłania powłoki
// (zdarzenie storage w panelu dopiero po P.propaguj()).
async function pingPowloki({ P, sU }) {
  const ile = sU.hasSessionKey.mock.calls.length;
  await doczekaj(P.timery.czekajNa((t) => t.ms === 150), 'zegar 150 ms pingu w powłoce P');
  P.timery.odpal((t) => t.ms === 150);
  await czekajNa(() => sU.hasSessionKey.mock.calls.length > ile, 'komunikat BroadcastChannel powłoki w panelu U');
}
// Zdarzenie storage pingu powłoki w panelu (drugi sygnał tej samej zmiany).
async function storagePowloki({ P, sU }) {
  const ile = sU.hasSessionKey.mock.calls.length;
  await P.propaguj();
  await czekajNa(() => sU.hasSessionKey.mock.calls.length > ile, 'zdarzenie storage pingu powłoki w panelu U');
}
// Logowanie w powłoce (hasło konta A uprzęży) z pingiem FS; sesja zapisana we wspólnym sessionStorage przed pingiem.
async function zalogujPowloke(u) {
  const logowanie = u.P.v.unlockUser(u.P.A.userId, u.P.A.haslo);
  await pingPowloki(u);
  await doczekaj(logowanie, 'logowanie w powłoce P');
}

describe('vilda_frame_sync.js (prawdziwy plik): jedno przywrócenie sesji w panelu (P-START-PUSTY)', () => {
  it('FS1: jedno logowanie w powłoce, oba sygnały (BroadcastChannel, storage) w trakcie przywracania w panelu — jedno tryRestoreSession, jedno onUnlock restore, jedno powiadomienie po przywróceniu, bez przeładowania', async () => {
    const u = await powlokaIPanel();
    const h = wstrzymajKrypto(u.U, { metoda: 'importKey' });
    await zalogujPowloke(u);
    await doczekaj(h.osiagnieta, 'import klucza w panelu U');
    await storagePowloki(u);
    const wTrakcie = u.stan();
    h.zwolnij();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    // Odczyty stanu przez FS: sygnał BroadcastChannel (przywrócenie), storage (czeka), ponowne sprawdzenie po przywróceniu.
    expect({ wTrakcie, po: u.stan(), odczyty: u.odczyty }).toEqual({
      wTrakcie: { proby: 1, odbl: [], powiadomienia: 0, reload: 0, panel: false },
      po: { proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true },
      odczyty: [[true, false], [true, false], [true, true]],
    });
    expect(u.U.v.getCurrentUser().userId).toBe(u.P.A.userId);
  }, 30_000);

  it('FS1b: jedno logowanie bez wstrzymania — ping po zegarze 150 ms, BroadcastChannel i storage w kolejnych zadaniach: jedno tryRestoreSession, jedno onUnlock restore, bez przeładowania', async () => {
    const u = await powlokaIPanel();
    const logowanie = u.P.v.unlockUser(u.P.A.userId, u.P.A.haslo);
    await pingPowloki(u);
    await storagePowloki(u);
    await doczekaj(logowanie, 'logowanie w powłoce P');
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    const { proby, odbl, reload, panel } = u.stan();
    expect({ proby, odbl, reload, panel }).toEqual({ proby: 1, odbl: ['restore'], reload: 0, panel: true });
  }, 30_000);

  it('nie przeładowuje dokumentu po sygnale innej ramki między przyjęciem hasła a opublikowaniem sesji', async () => {
    const { P, U } = await powlokaIPanel();
    const gate = wstrzymajKrypto(P, { metoda: 'decrypt', gdy: () => P.v.isUnlocked() });
    const login = P.v.unlockUser(P.A.userId, P.A.haslo);
    await doczekaj(gate.osiagnieta, 'odszyfrowanie po instalacji klucza, przed zapisaniem wskazówki');
    expect(P.v.isUnlockSettled()).toBe(false);
    expect(P.win.sessionStorage.getItem(SESJA)).toBeNull();

    const chan = new U.win.BroadcastChannel('vilda-auth');
    const session = P.win.VildaSession;
    async function signal() {
      const before = session.hasSessionKey.mock.calls.length;
      chan.postMessage({ type: 'auth-changed', sender: 'inna-fikcyjna-ramka' });
      await czekajNa(() => session.hasSessionKey.mock.calls.length > before, 'sygnał odebrany przez powłokę');
    }
    await signal();
    await signal();
    expect(P.przeladowania()).toBe(0);
    const checks = session.hasSessionKey.mock.calls.length;
    gate.zwolnij();
    await doczekaj(login, 'poprawne hasło w tym samym dokumencie');
    expect(session.hasSessionKey.mock.calls.length).toBeGreaterThan(checks);
    expect(P.v.getCurrentUser().userId).toBe(P.A.userId);
    expect(P.v.isUnlockSettled()).toBe(true);
    expect(P.przeladowania()).toBe(0);

    // Once authentication is settled, a genuinely removed tab session still
    // takes the existing reload path. No new authority can come from a ping.
    P.win.sessionStorage.removeItem(SESJA);
    await signal();
    expect(P.przeladowania()).toBe(1);
    chan.close();
  }, 30_000);

  it('zablokowanie tej karty wygrywa z nieukończonym logowaniem i oczekującym powiadomieniem ramki', async () => {
    const { P } = await powlokaIPanel();
    const gate = wstrzymajKrypto(P, { metoda: 'decrypt', gdy: () => P.v.isUnlocked() });
    const login = P.v.unlockUser(P.A.userId, P.A.haslo);
    await doczekaj(gate.osiagnieta, 'logowanie oczekuje na odszyfrowanie w tej karcie');
    P.win.VildaFrameSync.resync();
    expect(P.przeladowania()).toBe(0);
    P.zablokuj('manual');
    const rejected = expect(login).rejects.toThrow();
    gate.zwolnij();
    await rejected;
    expect(P.v.isUnlocked()).toBe(false);
    expect(P.v.getCurrentUser()).toBeNull();
    expect(P.win.sessionStorage.getItem(SESJA)).toBeNull();
    expect(P.przeladowania()).toBe(0);
  }, 30_000);

  it('wznawia roboczą wizytę dopiero po zakończeniu wszystkich kroków odblokowania panelu', async () => {
    const u = await powlokaIPanel();
    const panel = u.U.v;
    const decrypt = wstrzymajKrypto(u.U, { metoda: 'decrypt' });
    const observed = [];
    panel.onUnlock(() => observed.push(panel.isUnlockSettled()));

    await zalogujPowloke(u);
    await doczekaj(decrypt.osiagnieta, 'odczyt tożsamości synchronizacji po instalacji klucza panelu');
    expect(panel.isUnlocked()).toBe(true);
    expect(panel.isUnlockSettled()).toBe(false);
    const early = panel.captureSyncOperationSession();

    decrypt.zwolnij();
    await u.koniecPrzywrocen();
    expect(observed).toEqual([false]);
    expect(panel.isUnlockSettled()).toBe(true);
    expect(() => panel.assertSyncOperationSession(early)).toThrow();
    const ready = panel.captureSyncOperationSession();
    expect(panel.assertSyncOperationSession(ready)).toBe(true);

    u.P.zablokuj('manual');
    expect(panel.isUnlockSettled()).toBe(false);
    expect(() => panel.assertSyncOperationSession(ready)).toThrow();
  }, 30_000);

  it('FS2: wylogowanie przed importem klucza unieważnia rozpoczęte przywracanie i usuwa zapis sesji', async () => {
    const u = await powlokaIPanel();
    const h = wstrzymajKrypto(u.U, { metoda: 'importKey' });
    await zalogujPowloke(u);
    await doczekaj(h.osiagnieta, 'import klucza w panelu U');
    await storagePowloki(u);
    await u.P.spokoj();
    u.P.zablokuj('manual');
    expect(u.P.win.sessionStorage.getItem(SESJA), 'zapis sesji po wylogowaniu powłoki').toBeNull();
    await pingPowloki(u);
    await storagePowloki(u);
    const wTrakcie = u.stan();
    h.zwolnij();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    // Logowanie: BroadcastChannel (przywrócenie), storage (czeka); wylogowanie: BroadcastChannel i storage przy
    // zablokowanym panelu [brak klucza, zablokowany] — tylko powiadomienia; po zakończeniu próby panel nadal zablokowany.
    expect({
      wTrakcie, odczyty: u.odczyty,
      po: { ...u.stan(), powloka: u.P.v.isUnlocked(), zapisSesji: Boolean(u.P.win.sessionStorage.getItem(SESJA)) },
    }).toEqual({
      wTrakcie: { proby: 1, odbl: [], powiadomienia: 2, reload: 0, panel: false },
      odczyty: [[true, false], [true, false], [false, false], [false, false], [false, false]],
      po: { proby: 1, odbl: [], powiadomienia: 3, reload: 0, panel: false, powloka: false, zapisSesji: false },
    });
  }, 30_000);

  it('FS2b: wylogowanie w powłoce po przywróceniu sesji w panelu natychmiast blokuje panel', async () => {
    const u = await powlokaIPanel();
    await zalogujPowloke(u);
    await storagePowloki(u);
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    expect(u.U.v.isUnlocked(), 'panel U odblokowany przed wylogowaniem powłoki').toBe(true);
    u.P.zablokuj('manual');
    await pingPowloki(u);
    await storagePowloki(u);
    await u.U.cisza();
    await u.P.cisza();
    const { proby, odbl, reload, panel } = u.stan();
    expect({ proby, odbl, reload, panel }).toEqual({ proby: 1, odbl: ['restore'], reload: 0, panel: false });
  }, 30_000);

  it('FS2c: wylogowanie w powłoce w trakcie przywracania, ale po imporcie klucza (sejf panelu już odblokowany, przywrócenie stoi na odszyfrowaniu) — panel pozostaje zablokowany', async () => {
    const u = await powlokaIPanel();
    const h = wstrzymajKrypto(u.U, { metoda: 'decrypt' });
    await zalogujPowloke(u);
    await doczekaj(h.osiagnieta, 'odszyfrowanie po imporcie klucza w panelu U');
    expect(u.U.v.isUnlocked(), 'sejf panelu U odblokowany przed końcem przywrócenia').toBe(true);
    await storagePowloki(u);
    await u.P.spokoj();
    u.P.zablokuj('manual');
    await pingPowloki(u);
    await storagePowloki(u);
    const wTrakcie = u.stan();
    h.zwolnij();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    expect({ wTrakcie: wTrakcie.reload, po: u.stan() }).toEqual({
      wTrakcie: 0,
      po: { proby: 1, odbl: [], powiadomienia: 4, reload: 0, panel: false },
    });
  }, 30_000);

  it('FS3: przywrócenie odrzucone (błąd importu klucza w sejfie panelu), sygnał storage czeka w trakcie — przeładowanie raz, bez drugiej próby i bez odblokowania; kolejny sygnał powłoki zaczyna nowe przywrócenie', async () => {
    const u = await powlokaIPanel();
    // Kod błędu, który tryRestoreSession przepuszcza dalej (PatientClinicalRethrow) — odrzucenie zamiast false.
    u.U.krypto.blad({ metoda: 'importKey' }, { kod: 'PATIENT_AUTHORITY_UNAVAILABLE', komunikat: 'Fikcyjny błąd importu klucza.' });
    const h = wstrzymajKrypto(u.U, { metoda: 'importKey' });
    await zalogujPowloke(u);
    await doczekaj(h.osiagnieta, 'import klucza w panelu U');
    await storagePowloki(u);
    h.zwolnij();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    const poOdrzuceniu = u.stan();
    // Ping powłoki bez rozsyłania zapisu (tylko BroadcastChannel): jeden sygnał po odrzuceniu.
    const ile = u.sU.hasSessionKey.mock.calls.length;
    u.P.win.VildaFrameSync.ping();
    await czekajNa(() => u.sU.hasSessionKey.mock.calls.length > ile, 'komunikat BroadcastChannel powłoki w panelu U');
    await u.koniecPrzywrocen();
    await u.U.cisza();
    expect({ poOdrzuceniu, po: u.stan() }).toEqual({
      poOdrzuceniu: { proby: 1, odbl: [], powiadomienia: 0, reload: 1, panel: false },
      po: { proby: 2, odbl: ['restore'], powiadomienia: 1, reload: 1, panel: true },
    });
  }, 30_000);
});

// Druga część P-START-PUSTY: start modułu konta panelu (VildaAuthUI, Ei w vilda_auth_ui.js) sam przywraca sesję karty,
// gdy zapis sesji już jest. Przywrócenie z FS w tym czasie odblokowywało sejf drugi raz (FSB1), a gdy FS zdążył przed
// modułem konta, start modułu dostawał false (sejf już odblokowany) i pokazywał ekran wyboru konta nad odblokowanym
// panelem (FSB2). FS czeka na koniec startu (vilda:auth-boot-settled, albo load okna, gdy skrypt modułu się nie wykonał;
// najwyżej 5 s) i sprawdza stan ponownie.
describe('vilda_frame_sync.js (prawdziwy plik): przywrócenie sesji czeka na start modułu konta panelu (P-START-PUSTY)', () => {
  // Start modułu konta panelu (jak Ei): przywraca sesję sam, a na końcu ogłasza gotowość.
  function startKonta(u) {
    let gotowy = false;
    const konto = { isBootReady: () => gotowy };
    const zakoncz = () => { gotowy = true; u.U.win.document.dispatchEvent(new Event('vilda:auth-boot-settled')); };
    return { konto, zakoncz };
  }

  it('FSB1: start modułu konta panelu przywraca sesję, a sygnały logowania powłoki przychodzą w trakcie — FS nie przywraca drugi raz; po starcie jedno powiadomienie', async () => {
    let start;
    const u = await powlokaIPanel({ dokument: dokumentPanelu(), konto: { isBootReady: () => start.konto.isBootReady() } });
    start = startKonta(u);
    await doczekaj(u.P.v.unlockUser(u.P.A.userId, u.P.A.haslo), 'logowanie w powłoce P');
    const h = wstrzymajKrypto(u.U, { metoda: 'importKey' });
    const boot = u.U.win.VildaVault.tryRestoreSession();
    await doczekaj(h.osiagnieta, 'import klucza w panelu U (start modułu konta)');
    await pingPowloki(u);
    await storagePowloki(u);
    const wTrakcie = u.stan();
    h.zwolnij();
    expect(await doczekaj(boot, 'przywrócenie w starcie modułu konta'), 'start modułu konta przywrócił sesję').toBe(true);
    start.zakoncz();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    await u.P.cisza();
    expect({ wTrakcie, po: u.stan() }).toEqual({
      wTrakcie: { proby: 1, odbl: [], powiadomienia: 0, reload: 0, panel: false },
      po: { proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true },
    });
  }, 30_000);

  it('FSB2: sygnał logowania przed wykonaniem skryptu modułu konta (strona się wczytuje, <script> vilda_auth_ui.js jest) — FS czeka; start modułu przywraca sesję sam (true, nie ekran wyboru konta)', async () => {
    const u = await powlokaIPanel({ dokument: dokumentPanelu() });
    await doczekaj(u.P.v.unlockUser(u.P.A.userId, u.P.A.haslo), 'logowanie w powłoce P');
    await pingPowloki(u);
    await storagePowloki(u);
    await u.U.spokoj();
    const przedStartem = u.stan();
    const start = startKonta(u);
    u.U.win.VildaAuthUI = start.konto;
    const boot = await doczekaj(u.U.win.VildaVault.tryRestoreSession(), 'przywrócenie w starcie modułu konta');
    start.zakoncz();
    await u.koniecPrzywrocen();
    await u.U.cisza();
    expect({ przedStartem, boot, po: u.stan() }).toEqual({
      przedStartem: { proby: 0, odbl: [], powiadomienia: 0, reload: 0, panel: false },
      boot: true,
      po: { proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true },
    });
  }, 30_000);

  it('FSB3: start modułu konta panelu nie kończy się — po 5 s FS przywraca sesję sam (jedno przywrócenie)', async () => {
    const u = await powlokaIPanel({ dokument: dokumentPanelu(), konto: { isBootReady: () => false } });
    await zalogujPowloke(u);
    await storagePowloki(u);
    await u.U.spokoj();
    const przed = u.stan();
    await doczekaj(u.U.timery.czekajNa((t) => t.ms === 5000), 'zegar 5 s czekania na start modułu konta');
    u.U.timery.odpal((t) => t.ms === 5000);
    await u.koniecPrzywrocen();
    await u.U.cisza();
    expect({ przed, po: u.stan() }).toEqual({
      przed: { proby: 0, odbl: [], powiadomienia: 0, reload: 0, panel: false },
      po: { proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true },
    });
  }, 30_000);

  it('FSB4: skrypt modułu konta się nie wykonał (load okna bez VildaAuthUI) — FS przywraca sesję po load; strona bez skryptu modułu konta przywraca od razu', async () => {
    const u = await powlokaIPanel({ dokument: dokumentPanelu() });
    await zalogujPowloke(u);
    await u.U.spokoj();
    const przedLoad = u.stan();
    u.U.win.document.readyState = 'complete';
    u.U.win.dispatchEvent(new Event('load'));
    await u.koniecPrzywrocen();
    await u.U.cisza();
    const poLoad = u.stan();
    const bez = await powlokaIPanel({ dokument: dokumentPanelu({ skryptKonta: false }) });
    await zalogujPowloke(bez);
    await bez.koniecPrzywrocen();
    await bez.U.cisza();
    const { proby, odbl } = bez.stan();
    expect({ przedLoad, poLoad, bezSkryptu: { proby, odbl } }).toEqual({
      przedLoad: { proby: 0, odbl: [], powiadomienia: 0, reload: 0, panel: false },
      poLoad: { proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true },
      bezSkryptu: { proby: 1, odbl: ['restore'] },
    });
  }, 30_000);
});

function panelZLeniwymSejfem() {
  const host = {document:{}, VildaShell:{protokolPanelu:1}, VildaVault:{
    isUnlockSettled:() => true, getCurrentUser:() => ({userId:'konto-fikcyjne'}),
  }};
  const win = {top:host, parent:host, document:{readyState:'complete', addEventListener(){}}, addEventListener(){},
    setInterval(){}, clearInterval(){}, location:{reload:vi.fn()}};
  const frame = win.frameElement = {matches:selector => selector === 'iframe.app-pane', ownerDocument:host.document,
    contentWindow:win, isConnected:true, hidden:false, getAttribute:() => null};
  const gate = Promise.withResolvers();
  const session = win.VildaSession = {hasSessionKey:vi.fn(() => true), notifySessionChanged:vi.fn(),
    ensureAuthLoaded:vi.fn(async () => { await gate.promise; win.VildaVault = {isUnlocked:() => true}; })};
  return {host, win, frame, gate, session};
}

it.each(['przelicznik-jednostek.html', 'homa-ir.html', 'steroidy.html', 'cukrzyca.html', 'materialy-edukacyjne.html'])(
  '%s dołącza do odblokowanej powłoki podczas dwóch sygnałów bez utraty dokumentu', async page => {
    const {win, gate, session} = panelZLeniwymSejfem();
    const html = readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8');
    const script = html.match(/<script\b[^>]*\bsrc="(vilda_frame_sync\.js)(?:\?[^"]*)?"[^>]*>/i)?.[1];
    expect(script, 'strona ładuje synchronizator sesji ramki').toBeTruthy();
    loadBrowserScript(script, win);
    win.VildaFrameSync.resync();
    win.VildaFrameSync.resync();
    await Promise.resolve();
    expect(session.ensureAuthLoaded).toHaveBeenCalledTimes(1);
    expect(win.location.reload).not.toHaveBeenCalled();
    gate.resolve();
    await czekajNa(() => session.notifySessionChanged.mock.calls.length > 0, 'odblokowanie tego dokumentu');
    expect(win.VildaVault.isUnlocked()).toBe(true);
    expect(win.location.reload).not.toHaveBeenCalled();
  });

it.each(['zablokowany właściciel','nieaktywny panel','inny dokument','osobna karta'])(
  'sam wpis pamięci sesji nie dołącza dokumentu do konta — %s', async state => {
    const {host, win, frame, session} = panelZLeniwymSejfem();
    if (state === 'zablokowany właściciel') host.VildaVault.isUnlockSettled = () => false;
    if (state === 'nieaktywny panel') frame.hidden = true;
    if (state === 'inny dokument') frame.contentWindow = {};
    if (state === 'osobna karta') win.top = win.parent = win;
    loadBrowserScript('vilda_frame_sync.js', win);
    win.VildaFrameSync.resync();
    await Promise.resolve();
    expect(session.ensureAuthLoaded).not.toHaveBeenCalled();
  });
