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
//   - Wylogowanie w powłoce po przywróceniu sesji w panelu albo w trakcie przywracania, ale po imporcie klucza (sejf
//     panelu już odblokowany) — przeładowanie panelu (raz).
//   - Przywrócenie, które kończy się odrzuceniem — przeładowanie raz (sygnał czekający w trakcie nie uruchamia drugiej
//     próby); stan „przywracanie w toku” wyczyszczony: kolejny sygnał powłoki zaczyna nowe przywrócenie.
//   - ZNANE OGRANICZENIE (FS2): wylogowanie w powłoce w trakcie przywracania w panelu, zanim panel zaimportuje klucz.
//     Sygnały wylogowania zastają panel [bez klucza, zablokowany] — FS tylko powiadamia. Przywrócenie odczytało zapis
//     sesji przed wylogowaniem i kończy się odblokowaniem; na końcu zapisuje sesję ponownie (Ae() w tryRestoreSession)
//     we wspólnym sessionStorage, więc ponowne sprawdzenie stanu po przywróceniu widzi [klucz, odblokowany] i kończy się
//     samym powiadomieniem — panel zostaje odblokowany bez przeładowania, a zapis sesji wylogowanej powłoki wraca.
//     Przypadek przypina obecne zachowanie; po poprawce (np. sejf sprawdza zapis sesji przed jego ponownym zapisem)
//     oczekiwanie ma się zmienić na przeładowanie panelu i brak zapisu sesji.
//
// PRZYPADKI (FS1–FS3)
//   FS1      jedno logowanie, oba sygnały w trakcie przywracania (import klucza w panelu wstrzymany).
//   FS1b     jedno logowanie bez wstrzymania: ping po zegarze 150 ms, BroadcastChannel i storage w kolejnych zadaniach.
//   FS2      znane ograniczenie: wylogowanie w powłoce w trakcie przywracania (obecne zachowanie).
//   FS2b     wylogowanie w powłoce po przywróceniu — przeładowanie panelu.
//   FS2c     wylogowanie w powłoce w trakcie przywracania, po imporcie klucza (odszyfrowanie wstrzymane) — przeładowanie.
//   FS3      przywrócenie odrzucone (błąd importu klucza w prawdziwym sejfie), sygnał czekający w trakcie; potem nowy sygnał.
//   FSB1–FSB4  przywrócenie czeka na start modułu konta panelu (opis przy drugim bloku describe): start przywraca sam
//            (FSB1), skrypt modułu jeszcze się nie wykonał (FSB2), start się nie kończy — 5 s (FSB3), skrypt się nie
//            wykonał albo go nie ma na stronie (FSB4).
//   FSB5–FSB7  dynamiczne ładowanie przed dołączeniem skryptu konta, wylogowanie i błąd pobierania.
//   FSB8–FSB9  jawne ponowienie po błędzie własnego skryptu mostka i ochrona zastanego znacznika.
// Na vilda_frame_sync.js sprzed poprawki (origin/audyt 3aea9273) czerwone są FS1, FS1b, FS2, FS3 i FSB1–FSB4 (dwa
// tryRestoreSession, dwa onUnlock 'restore' w FS1 i FS1b); FS2b i FS2c — zielone strażniki zachowania, które poprawka
// zachowuje. Na pierwszej wersji poprawki (jedno przywrócenie naraz, bez czekania na start modułu konta) czerwone są FSB1–FSB4.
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

  it('FS2 (znane ograniczenie): wylogowanie w powłoce w trakcie przywracania w panelu — jedno przywrócenie i ponowne sprawdzenie po nim, ale przywrócenie zapisuje sesję ponownie: panel odblokowany bez przeładowania, zapis sesji wraca', async () => {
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
    // zablokowanym panelu [brak klucza, zablokowany] — tylko powiadomienia; po przywróceniu [klucz, odblokowany].
    expect({
      wTrakcie, odczyty: u.odczyty,
      po: { ...u.stan(), powloka: u.P.v.isUnlocked(), zapisSesji: Boolean(u.P.win.sessionStorage.getItem(SESJA)) },
    }).toEqual({
      wTrakcie: { proby: 1, odbl: [], powiadomienia: 2, reload: 0, panel: false },
      odczyty: [[true, false], [true, false], [false, false], [false, false], [true, true]],
      po: { proby: 1, odbl: ['restore'], powiadomienia: 3, reload: 0, panel: true, powloka: false, zapisSesji: true },
    });
  }, 30_000);

  it('FS2b: wylogowanie w powłoce po przywróceniu sesji w panelu — przeładowanie panelu raz', async () => {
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
    const { proby, odbl, reload } = u.stan();
    expect({ proby, odbl, reload }).toEqual({ proby: 1, odbl: ['restore'], reload: 1 });
  }, 30_000);

  it('FS2c: wylogowanie w powłoce w trakcie przywracania, ale po imporcie klucza (sejf panelu już odblokowany, przywrócenie stoi na odszyfrowaniu) — przeładowanie panelu raz, od razu', async () => {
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
      wTrakcie: 1,
      po: { proby: 1, odbl: ['restore'], powiadomienia: 2, reload: 1, panel: true },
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

  // Mostek już zaczął pobierać zależności, ale skryptu konta jeszcze nie ma w DOM.
  // Prawdziwy łańcuch ensureAuthLoaded, bez sieci. Wstrzymujemy pierwszy zasób,
  // pozostałym wystarcza load. Liczniki sygnałów i odczytów pozostają jak w FS1.
  async function wstrzymajPobieranie() {
    const dokument = dokumentPanelu({ skryptKonta: false });
    const u = await powlokaIPanel({ dokument });
    let zasob;
    dokument.createElement = () => new EventTarget();
    dokument.head = { appendChild(node) {
      if (!zasob) zasob = node;
      else queueMicrotask(() => node.dispatchEvent(new Event('load')));
    } };
    loadBrowserScript('vilda_session_bridge.js', u.U.win);
    const mostek = Object.assign(u.U.win.VildaSession, u.sU);
    const pobieranie = mostek.ensureAuthLoaded();
    await zalogujPowloke(u);
    await storagePowloki(u);
    await u.U.spokoj();
    const zakoncz = async typ => {
      zasob.dispatchEvent(new Event(typ));
      await doczekaj(pobieranie, 'koniec pobierania modułu konta');
      expect(mostek.getPendingAuthLoad()).toBeNull();
    };
    return { u, mostek, pobieranie, zakoncz };
  }

  it('FSB5: oba sygnały czekają na dołączenie skryptu konta, a sesję przywraca tylko moduł konta', async () => {
    const { u, mostek, pobieranie, zakoncz } = await wstrzymajPobieranie();
    expect(u.stan().proby).toBe(0);
    expect(mostek.getPendingAuthLoad()).toBe(pobieranie);
    const start = startKonta(u);
    u.U.win.VildaAuthUI = start.konto;
    const h = wstrzymajKrypto(u.U, { metoda: 'importKey' });
    const boot = u.U.win.VildaVault.tryRestoreSession();
    await doczekaj(h.osiagnieta, 'import klucza przez moduł konta');
    await zakoncz('load');
    expect(u.stan().proby).toBe(1);
    h.zwolnij();
    expect(await doczekaj(boot, 'przywrócenie przez moduł konta')).toBe(true);
    start.zakoncz();
    await u.U.cisza();
    expect(u.stan()).toEqual({ proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true });
    expect(u.U.v.getCurrentUser().userId).toBe(u.P.A.userId);
  }, 30_000);

  it('FSB6: po wylogowaniu podczas pobierania modułu konta oczekujący sygnał nie odtwarza wygasłej sesji', async () => {
    const { u, zakoncz } = await wstrzymajPobieranie();
    u.P.zablokuj('manual');
    await pingPowloki(u);
    await storagePowloki(u);
    await zakoncz('load');
    await u.U.cisza();
    expect(u.stan()).toMatchObject({ proby: 0, odbl: [], reload: 0, panel: false });
    expect(u.P.win.sessionStorage.getItem(SESJA)).toBeNull();
  }, 30_000);

  it('FSB7: błąd pobierania zwalnia oba sygnały do jednego ponownego sprawdzenia sesji', async () => {
    const { u, zakoncz } = await wstrzymajPobieranie();
    expect(u.stan().proby).toBe(0);
    await zakoncz('error');
    await u.koniecPrzywrocen();
    await u.U.cisza();
    expect(u.stan()).toEqual({ proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true });
    expect(u.odczyty).toEqual([[true, false], [true, false], [true, false]]);
  }, 30_000);

  // Po błędzie sieci tag nadal istnieje w DOM. Kolejny nasłuch na nim nie dostanie już load ani error.
  async function mostekZeSkryptem(zastany = null) {
    const dokument = dokumentPanelu({ stan: 'loading', skryptKonta: false });
    const u = await powlokaIPanel({ dokument });
    const pobrane = [];
    let tag = zastany;
    dokument.querySelector = selector => selector === 'script[src*="vilda_care_plans.js"]' ? tag : null;
    dokument.createElement = () => new EventTarget();
    dokument.head = { appendChild(node) {
      if (node.src?.split('?')[0] === 'vilda_care_plans.js') {
        tag = node;
        node.remove = () => { if (node === tag) tag = null; };
        pobrane.push(node);
      } else queueMicrotask(() => node.dispatchEvent(new Event('load')));
    } };
    loadBrowserScript('vilda_session_bridge.js', u.U.win);
    const mostek = Object.assign(u.U.win.VildaSession, u.sU);
    const pierwsza = mostek.ensureAuthLoaded();
    await makrozadanie();
    tag.dispatchEvent(new Event('error'));
    await doczekaj(pierwsza, 'błąd pobierania zależności konta');
    expect(mostek.getPendingAuthLoad()).toBeNull();
    return { u, mostek, pobrane };
  }

  it('FSB8: dopiero jawne ponowienie pobiera nowy skrypt, a oba sygnały czekają na jedno przywrócenie', async () => {
    const { u, mostek, pobrane } = await mostekZeSkryptem();
    expect(pobrane).toHaveLength(1);
    const druga = mostek.ensureAuthLoaded();
    expect(mostek.ensureAuthLoaded()).toBe(druga);
    await zalogujPowloke(u);
    await storagePowloki(u);
    expect(pobrane).toHaveLength(2);
    expect(pobrane[1]).not.toBe(pobrane[0]);
    expect(mostek.getPendingAuthLoad()).toBe(druga);
    expect(u.stan().proby).toBe(0);
    const start = startKonta(u);
    u.U.win.VildaAuthUI = start.konto;
    pobrane[1].dispatchEvent(new Event('load'));
    await doczekaj(druga, 'ponowne pobranie modułu konta');
    expect(mostek.getPendingAuthLoad()).toBeNull();
    expect(await u.U.v.tryRestoreSession()).toBe(true);
    start.zakoncz();
    await u.U.cisza();
    expect(u.stan()).toEqual({ proby: 1, odbl: ['restore'], powiadomienia: 1, reload: 0, panel: true });
    expect(u.U.v.getCurrentUser().userId).toBe(u.P.A.userId);
  }, 30_000);

  it('FSB9: mostek nie usuwa zastanego skryptu po błędzie', async () => {
    const zastany = new EventTarget();
    zastany.remove = vi.fn();
    const { pobrane } = await mostekZeSkryptem(zastany);
    expect(zastany.remove).not.toHaveBeenCalled();
    expect(pobrane).toHaveLength(0);
  });
});
