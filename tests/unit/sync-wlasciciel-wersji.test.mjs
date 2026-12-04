import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedTestEvent } from '../support/bound-legacy-event.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { publishedWiwV1Source } from '../support/wiw-v1-published-writer.mjs';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';
import { POPRAWKA_PO_KOSZU_W_KARCIE_SCALONEJ } from '../support/czesci-wydania.mjs';

// P-SYNC-WLASCICIEL — „kradzież wersji” w scalaniu synchronizacji (Bsl_scalPacjenta).
//
// Klucz wersji (snapshotId) jest wspólny dla całego konta, a scalanie sprawdzało „nowość” wersji tylko w karcie
// z ładunku. Typowy przebieg: urządzenie A robi „Scal pacjentów” X → Y, a urządzenie B (jeszcze o tym nie wie) zapisuje
// nową wersję X. Nagrobek X przegrywa z tym zapisem, X wraca — i dotąd zabierał spod Y swoje dawne wersje (albo Y
// zabierał je spod X), bez porównania rekordów i bez korekty licznika drugiej karty.
//
// Zmierzone na `audyt` 2df41a8 (każdy przypadek oznaczony [CZERWONY na audyt] wtedy nie przechodził; [ZIELONY na
// audyt] — kontrola, która przechodziła i musi przechodzić dalej):
//   - wynik zależny od kolejności synchronizacji: chmura B→A — A: X 3/3, Y licznik 5 przy 3 wersjach; chmura A→B —
//     B: X licznik 3 przy 1 wersji;
//   - wymiana krzyżowa: „ping-pong” właściciela bez końca (16 zmian w 4 rundach; A: X 5/1, Y 9/5);
//   - poprawka pomiaru zrobiona po scaleniu na drugim urządzeniu ginęła pod starszą treścią (61 → 60 mies.);
//   - wyścig z zapisem w innej karcie: licznik X 4 przy 2 wersjach;
//   - licznik rozjechany raz zostawał rozjechany na zawsze (gałąź istniejącej karty liczyła przyrostowo).
// Ten plik (240 testów) na `audyt` 2df41a8: 191 czerwonych; na trzeciej wersji tej zmiany (dd21d11): 34; na czwartej
// (69e41d1): 17 — uwagi przeglądu końcowego do 69e41d1: przeniesiona wersja brała chwilę zapisu z treścią, więc
// poprawka bieżącego pomiaru starej karty (okno „Edytuj pomiar”, nowa chwila zapisu) stawała się po synchronizacji
// bieżącą wersją karty scalonej — bez pomiarów pozostałych kart; decyzja „treść” w gałęzi istniejącej karty nie miała
// testu.
// Po recenzji zintegrowanej gałęzi (44ba49f7) 246 testów: +6 — odrzucony sendBeacon po „Scal pacjentów” (3, dwa
// [CZERWONE na 44ba49f7]), strażnik źródła integracji, ładunek bez savedAtISO (zabezpieczenie bez testu) i retencja
// a poprawka przeniesiona do dawnej wersji (znane ograniczenie, test przypinający; jedyny z retencją włączoną).
// Po uwadze Codex P1 do #689 (decyzja „zabierz” bez blokady karty-źródła) 263 testy: +17 — 16 wyścigów „zabierz”
// z poprawką wersji w innej karcie przeglądarki (wszystkie [CZERWONE na 32b6557]) i strażnik źródła.
// Po uwagach recenzentów do tej poprawki (P-SYNC-WLASCICIEL-2) 303 testy: +40 — „Scal pacjentów”, „Usuń pacjenta”,
// kosz i zapis karty w innej karcie przeglądarki między decyzją „zabierz” a fazą przeniesień; na 57dd05a 28 czerwonych,
// na 32b6557 8 (kosz i „Scal pacjentów” X → W — tam inny, też poprawny wynik; opis przy bloku).
// Po uwagach recenzentów do eb81091 323 testy: +20 — zmiana x2 na B (poprawka pomiaru, przypięcie) i „Usuń pacjenta” X
// w oknie (16) oraz „Scal pacjentów” X → Y z koszem x1 spod Y w innej karcie (4); na eb81091 czerwone wszystkie 20, na
// 32b6557 8 (okno V2 zmiany x2 — tam „Usuń pacjenta” X wchodzi między zapisy x1 i x2 w pętli, a decyzja dla x2 zapada
// już po usunięciu X: x2 z treścią z ładunku).
// Po przeglądzie poprawki P1 D-21 (F2) 329 testów: +4 — „Usuń pacjenta” w innej karcie przeglądarki, gdy scalanie
// czeka na blokadę karty z nagrobkiem z ładunku (dwa tryby blokad, oba [CZERWONE na ab8ead6]), kontrola starszego
// lokalnego nagrobka i strażnik źródła Bsl_usunPacjenta (na ab8ead6 czerwony).
// Od E2-PR3c2 (decyzja 4 właściciela z 2026-11-10) 362 testy: +33 — poprawka, gwiazdka albo edycja wiersza wizyty
// w starej karcie na urządzeniu, które o „Scal pacjentów” nie wiedziało, trafia do tej wizyty w karcie scalonej na
// urządzeniu, które scaliło karty (KS1–KS9); na 816282da czerwone 27 (KS1–KS5 i strażnik źródła KS9), kontrole KS6–KS8
// zielone.
// Od E3-PR0e1 (decyzja 1 właściciela z 2026-11-23) 384 testy: +22 — karta opróżniona w fazie przeniesień znika ze
// znanym nagrobkiem „Scal pacjentów” (pełna kopia, delta nagrobka z kartą docelową, błąd zapisu nagrobka, granica 365 dni
// i wizyta nieznana urządzeniu scalającemu, zapisana w starej karcie na trzecim urządzeniu, w chmurze w dwóch
// kolejnościach — czerwone, oraz kontrole: delta karty przed deltą nagrobka, pozostała wersja, trzecie urządzenie
// z nową wizytą po scaleniu, późniejszy tutejszy nagrobek, błąd usunięcia karty, „zabierz”) i strażnik źródła importu;
// na a7b2920b czerwone 9. Strażnik źródła fazy przeniesień przepisany razem z kodem (dotąd przypinał brak zapisu
// nagrobka w Bsw_poOddaniu).
// Od E3-PR0e2a (decyzja 3 właściciela z 2026-11-23) liczba testów bez zmian: strażnik źródła „zabierz” przepisany razem
// z kodem — w Bsl_scalPacjenta 6 zapisów wersji (szósty: sama późniejsza chwila przypisania wersji tej samej karty).
// Przypadki chwili przypisania wersji do karty — tests/unit/sync-chwila-przypisania.test.mjs.
// Od E3-PR0e3 (decyzja 1 właściciela z 2026-11-23) 387 testów: +3 — strażnik źródła: wpis Kosza pomija wersję z karty
// z N tylko wtedy, gdy z nią wygrywa (decyzja do karty wpisu po wyszukaniu wersji tutaj; na d2f1eded czerwony); strażnik
// Bkz_wygrywa, Bkz_zmiana i Bgw_stan bajt w bajt (zielony z natury); blokada karty wpisu zajęta w drugiej karcie
// przeglądarki — wizyta nie wraca, wpis zostaje, następne scalanie ją oddaje (na d2f1eded czerwony). Pozostałe przypadki
// zmiany wizyty po Koszu — tests/unit/sync-odsylanie.test.mjs i tests/unit/kosz-po-kluczu-sesja.test.mjs.
// Od E3-PR0e2b (decyzje właściciela 2a i 3a z 2026-11-23: „Scal pacjentów” zapisuje chwilę przypisania wersji do karty)
// liczba testów bez zmian (387), przepisane literały: poprawka albo gwiazdka wizyty przeniesionej, zrobiona w starej
// karcie na urządzeniu bez wiedzy o scaleniu, zostaje w karcie scalonej, a stara karta nie wraca (dotąd wracała, D-4 A);
// dwa niezależne „Scal pacjentów” tej samej karty — karta późniejszego scalenia według zegarów (dotąd mniejszy
// identyfikator); strażnik źródła odłożenia decyzji z decyzją „do karty wpisu” (reguła z decyzji właściciela 2b
// z 2026-11-25); poprawka z delty starej karty liczy się jako zmieniona wersja i odświeża listę. Na bazie 30008d8f
// czerwone 84. Przypadki pola — tests/unit/sync-chwila-przypisania.test.mjs, reguły Kosza —
// tests/unit/kosz-poprawka-po-scaleniu.test.mjs.
// Wcześniejsze stany pliku: 233 testy — na `audyt` 184, na dd21d11 29 (po łańcuchu „Scal pacjentów” X → Y → Z zmiana
// wersji w starej karcie na urządzeniu, które o scaleniach nie wiedziało, ginęła pod dawną treścią z wyższą rev; z dwóch
// współbieżnych poprawek pod różnymi kartami wygrywała ta z urządzenia scalającego, nie późniejsza); 203 testy — na
// `audyt` 155, na 88f558c 66, na 4270ca1 40 (zmieniona bez nowego zapisu
// wersja starej karty ginęła, gdy delta karty celu przychodziła przed osobną deltą nagrobka; trzy urządzenia
// rozjeżdżały się na stałe; karty z fazy przeniesień nie liczyły się w wyniku scalania); 130 testów — na `audyt` 96,
// na 88f558c 20; 55 testów — na `audyt` 43, na wariancie badacza W2e 14, na szkicu krytyka W2f 7.
//
// Prawdziwy vilda_vault.js i vilda_crypto.js, dwa „urządzenia” = dwa sejfy z osobnymi magazynami w pamięci, prawdziwe
// exportSyncPayload → mergeSyncPayload. Modele synchronizacji jak vilda_sync.js: „chmura” (pobierz, scal, wyślij pełny
// eksport; ETag szereguje wysyłki), „krzyżowa” (oba urządzenia eksportują, potem każde scala cudzy ładunek — jak
// mijające się delty) i „delty+chmura” (runda 1: prawdziwe buildPatientDelta karty i osobno buildTombstoneDelta
// nagrobków, jak zdarzenia vilda_sync_integration; dalej chmura); część scenariuszy na trzech urządzeniach i na
// prawdziwym vilda_sync_integration.js (odświeżenie listy pacjentów). Scenariusze idą w obu kolejnościach identyfikatorów
// X i Y (remis rozstrzyga mniejszy patientId), więc wynik nie zależy od losowania. Retencja wyłączona.
// Dane wyłącznie FIKCYJNE („Testowy Jan”).

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function magazyn() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

/* Atrapa Web Locks (jak w scalanie-blokada.test.mjs): jedna blokada wyłączna na nazwę, kolejka FIFO, `ifAvailable`
   i `signal`. */
function atrapaLocks() {
  const stan = new Map();
  const nazwa = (n) => { if (!stan.has(n)) stan.set(n, { zajeta: false, kolejka: [] }); return stan.get(n); };
  function uruchom(n, cb) {
    const s = nazwa(n);
    s.zajeta = true;
    const wynik = Promise.resolve().then(() => cb({ name: n }));
    wynik.then(zwolnij, zwolnij);
    function zwolnij() {
      s.zajeta = false;
      const nast = s.kolejka.shift();
      if (nast) nast.start();
    }
    return wynik;
  }
  return {
    request(n, opcje, cb) {
      if (typeof opcje === 'function') { cb = opcje; opcje = {}; }
      const s = nazwa(n);
      if (opcje.ifAvailable) return s.zajeta ? Promise.resolve().then(() => cb(null)) : uruchom(n, cb);
      if (!s.zajeta) return uruchom(n, cb);
      return new Promise((resolve, reject) => {
        const wpis = { start: () => uruchom(n, cb).then(resolve, reject) };
        s.kolejka.push(wpis);
        if (opcje.signal) {
          opcje.signal.addEventListener('abort', () => {
            const i = s.kolejka.indexOf(wpis);
            if (i >= 0) { s.kolejka.splice(i, 1); reject(Object.assign(new Error('przerwano'), { name: 'AbortError' })); }
          });
        }
      });
    },
  };
}

function odroczone() {
  let rozwiaz;
  const obietnica = new Promise((r) => { rozwiaz = r; });
  return { obietnica, rozwiaz };
}
const chwila = (ms) => new Promise((r) => { setTimeout(r, ms); });

/* Magazyn w pamięci owinięty: liczy wywołania metod (licz) i ma pułapki — pulapka(metoda, warunek) wstrzymuje pierwsze
   wywołanie spełniające warunek (przed wykonaniem), aż test je zwolni. */
function owin(adapter) {
  const licz = Object.create(null);
  const pulapki = [];
  const owiniety = new Proxy(adapter, {
    get(cel, klucz) {
      const f = cel[klucz];
      if (typeof f !== 'function') return f;
      return async function (...args) {
        licz[klucz] = (licz[klucz] || 0) + 1;
        for (const p of pulapki) {
          if (p.zuzyta || p.metoda !== klucz || !p.warunek(...args)) continue;
          p.zuzyta = true;
          p.osiagnieta.rozwiaz();
          await p.zwolnienie.obietnica;
        }
        return f.apply(cel, args);
      };
    },
  });
  function pulapka(metoda, warunek) {
    const p = { metoda, warunek, zuzyta: false, osiagnieta: odroczone(), zwolnienie: odroczone() };
    pulapki.push(p);
    return { osiagnieta: p.osiagnieta.obietnica, zwolnij: () => p.zwolnienie.rozwiaz() };
  }
  const zeruj = () => { Object.keys(licz).forEach((k) => { delete licz[k]; }); };
  return { owiniety, licz, pulapka, zeruj };
}

let opublikowaneModuly;
let licznik = 0;
async function urzadzenie(nazwa, opcje = {}) {
  licznik += 1;
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
    AbortController,
  };
  if (opcje.locks) win.navigator = { locks: opcje.locks };
  win.window = win; win.self = win; win.top = win;
  // Retencja wyłączona: testy liczą wersje same. opcje.retencja — prawdziwy vilda_retention.js i retencja domyślna
  // (włączona), tylko w teście znanego ograniczenia „retencja a poprawka przeniesiona do dawnej wersji”.
  if (!opcje.retencja) win.localStorage.setItem('vildaRetention', '0');
  if (opcje.retencja) loadBrowserScript('vilda_retention.js', win);
  if (opcje.archiwalna) {
    loadBrowserScript('vilda_init.js', win);
    loadBrowserScript('vilda_sync_epoch.js', win);
    opublikowaneModuly ??= ['vilda_crypto.js', 'vilda_vault.js'].map(file => new Function('window', 'globalThis', publishedWiwV1Source(file)));
    for (const zaladuj of opublikowaneModuly) zaladuj(win, win);
  } else {
    loadBrowserScript('vilda_crypto.js', win);
    loadBrowserScript('vilda_vault.js', win);
  }
  const v = win.VildaVault;
  const disk = opcje.archiwalna ? {
    state: null,
    readState() { return structuredClone(this.state); },
    writeState(_, state) { this.state = structuredClone(state); },
  } : null;
  const config = disk ? { persistKey: 'fixture-ownership', durableKey: 'history', durableBackend: disk } : undefined;
  const baza = v.createInMemoryAdapter(config);
  await baza.whenHydrated;
  // Magazyn bez odczytu wersji po kluczu (obcy adapter) — droga zapasowa.
  if (opcje.bezOdczytuPoKluczu) delete baza.getSnapshotForUser;
  const w = owin(baza);
  v.setStorageAdapter(w.owiniety);
  const haslo = opcje.zKodu?.haslo || `Sync#Wlasciciel!2026${licznik}aa`;
  const label = `${nazwa}${licznik}`;
  if (opcje.zKodu) {
    const kod = await opcje.zKodu.v.exportSyncCode(haslo);
    await v.importSyncCode(kod, haslo, { label });
  } else {
    await profilTegoSamegoKonta(win, haslo, { label, iterations: 10000 });
  }
  const [u] = await v.listUsers();
  return { nazwa, v, baza, haslo, win, config, uid: u.userId, licz: w.licz, zeruj: w.zeruj, pulapka: w.pulapka };
}

async function aktualizujHistorycznyMagazyn(d) {
  d.v.lock('manual');
  d.baza.flushPersist();
  await chwila(0);
  const win = { ...d.win };
  win.window = win; win.self = win; win.top = win;
  delete win.VildaVault;
  delete win.VildaCrypto;
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  const v = win.VildaVault, baza = v.createInMemoryAdapter(d.config);
  await baza.whenHydrated;
  const w = owin(baza);
  v.setStorageAdapter(w.owiniety);
  await v.unlockUser(d.uid, d.haslo);
  Object.assign(d, { win, v, baza, licz: w.licz, zeruj: w.zeruj, pulapka: w.pulapka });
}

// Urządzenia mają osobne lokalne hasła do tego samego fikcyjnego konta; pole credential nie należy do danych pacjenta.
const kopia = (x) => { const y = JSON.parse(JSON.stringify(x)); if (y && typeof y === 'object') delete y.credential; return y; };

const pomiar = (m) => ({ uid: `m-${m}`, ageMonths: m, ageYears: m / 12, height: 90 + m / 2, weight: 12 + m / 6 });
const zapis = (wieki) => ({
  name: 'Testowy Jan',
  user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 5, ageMonths: 6, height: 110, weight: 19 },
  advanced: { data: { measurements: wieki.map(pomiar) } },
});
const pomiaryZ = (p) => ((((p || {}).advanced || {}).data || {}).measurements || []).map((m) => `${m.ageMonths}:${m.height}`).join(',');

/* Karta „Testowy Jan” z dwiema wersjami (60, potem 60+66). */
async function karta(v) {
  const a = await v.savePatient(zapis([60]), { dedup: false });
  await chwila(4);
  await v.savePatient(zapis([60, 66]), { patientId: a.patientId, dedup: false });
  return a.patientId;
}

/* Identyfikator w kształcie UUID, większy (wiekszy = true) albo mniejszy w porządku napisów niż `inny`, za jednym
   razem: pierwsza cyfra `inny` (poza myślnikami), która nie jest skrajna (f przy „większy”, 0 przy „mniejszy”), dostaje
   losową cyfrę po właściwej stronie, wcześniejsze zostają, dalsze są losowe. */
function idWzgledem(inny, wiekszy) {
  const hex = '0123456789abcdef';
  const los = (od, doW) => hex[od + Math.floor(Math.random() * (doW - od + 1))];
  for (let i = 0; i < inny.length; i += 1) {
    const c = hex.indexOf(inny[i]);
    if (c < 0 || (wiekszy ? c === 15 : c === 0)) continue;
    const reszta = inny.slice(i + 1).replace(/[0-9a-f]/g, () => los(0, 15));
    return inny.slice(0, i) + (wiekszy ? los(c + 1, 15) : los(0, c - 1)) + reszta;
  }
  return wiekszy ? `${inny}0` : inny.slice(0, -1); // same skrajne cyfry: przedłużenie albo skrócenie napisu
}

/* Karta jak wyżej, o identyfikatorze większym (wiekszy = true) albo mniejszym niż `inny`. Remis właściciela rozstrzyga
   mniejszy patientId (losowy UUID), więc scenariusze idą w obu kolejnościach identyfikatorów: wynik testów i liczba
   czerwonych przy mutacjach nie zależą od losowania (uwaga recenzenta do 88f558c: M1 dawało 7–13 czerwonych).
   Identyfikator nadajemy jawnie (savePatient z patientId zakłada nieznaną kartę pod tym id). Dotąd karty zakładane
   do skutku, aż wypadnie właściwa kolejność: przy `inny` blisko końca zakresu szansa na próbę spadała do ok. 1/3600,
   ogon liczby prób P(N > n) = 1/(n + 1), a ok. 4% przebiegów pliku przekraczało limit 30 s (uwaga recenzenta do
   dd21d11). */
async function kartaWzgledem(d, inny, wiekszy) {
  const id = idWzgledem(inny, wiekszy);
  const a = await d.v.savePatient(zapis([60]), { patientId: id, dedup: false });
  expect(a.patientId).toBe(id);
  await chwila(4);
  await d.v.savePatient(zapis([60, 66]), { patientId: id, dedup: false });
  return id;
}
const KOLEJNOSCI = ['X<Y', 'X>Y'];

/* Delty jak z vilda_sync_integration: po zapisie karty buildPatientDelta (onPatientSaved; nagrobków w niej nie ma),
   po usunięciu albo „Scal pacjentów” osobno buildTombstoneDelta (onPatientDeleted) — w tej kolejności, jak zdarzenia
   w mergePatients (najpierw zapis celu, potem usunięcie źródła). Prawdziwe funkcje sejfu nadawcy; treść odszyfrowuje
   nadawca, odbiorca sprawdza dowód rekordu i scala tę samą treść. */
async function delty(d, pacjenci) {
  const wynik = [];
  const odszyfruj = async (z) => kopia(await d.v.decryptPayloadForCurrentUser(z.iv, z.data));
  for (const pid of pacjenci) {
    const z = await d.v.buildPatientDelta(pid);
    if (z) wynik.push(await odszyfruj(z));
  }
  for (const t of await d.baza.listTombstonesForUser(d.uid)) {
    wynik.push(await odszyfruj(await d.v.buildTombstoneDelta(t.patientId, t.deletedAtISO)));
  }
  return wynik;
}
// Po otwarciu konta w nowej karcie sejf odtwarza usunięcie ze swojego
// magazynu, bez pamięci o celu wcześniej zakończonego „Scal pacjentów”.
async function samNagrobek(d, id) {
  const drugi = await urzadzenie('Druga karta', { zKodu: d });
  await drugi.v.mergeSyncPayload(kopia(await d.v.exportSyncPayload()));
  const [delta] = (await delty(drugi, [])).filter(p => p.tombstones.some(t => t.patientId === id));
  expect(delta.patients).toEqual([]);
  return delta;
}

// W momencie wysyłania odbiorca jeszcze nie zna docelowej karty F.
// Na urządzeniu autora obie zachowane wizyty rzeczywiście przeniesiono X → F.
async function deltaDoNowejKarty(d, X, F) {
  const autor = await urzadzenie('Autor scalenia', { zKodu: d });
  await autor.v.mergeSyncPayload(kopia(await d.v.exportSyncPayload()));
  const pierwsza = await autor.v.savePatient(zapis([60]), { patientId: F, dedup: false });
  const scalona = await autor.v.mergePatients(X, F);
  await autor.v.deleteSnapshot(F, pierwsza.snapshotId);
  await autor.v.deleteSnapshot(F, scalona.snapshotId);
  const [delta] = await delty(autor, []);
  expect(delta.patients[0].snapshots).toHaveLength(2);
  return delta;
}
const zapiszWersje = (d, patientId, wieki) => d.v.savePatient(zapis(wieki), { patientId, dedup: false });

/* Chmura jak vilda_sync.js: urządzenie pobiera blob, scala go i wysyła swój pełny eksport. wyslij — sama wysyłka
   (stan chmury po ostatniej wysyłce danego urządzenia). */
function chmura() {
  let blob = null;
  const sync = async function (d) {
    if (blob) await d.v.mergeSyncPayload(kopia(blob));
    blob = kopia(await d.v.exportSyncPayload());
  };
  sync.wyslij = async function (d) { blob = kopia(await d.v.exportSyncPayload()); };
  return sync;
}

/* Etykiety: patientId → nazwa karty, snapshotId → nazwa wersji (x1, x2 — po kolejności zapisu). */
async function etykiety(d, karty, et = {}) {
  for (const [nazwa, pid] of Object.entries(karty)) {
    et[pid] = nazwa;
    const w = (await d.baza.listSnapshotsForUser(d.uid, pid)).sort((a, b) => (a.savedAtISO < b.savedAtISO ? -1 : 1));
    w.forEach((s, i) => { if (!et[s.snapshotId]) et[s.snapshotId] = `${nazwa.toLowerCase()}${i + 1}`; });
  }
  return et;
}

/* Stan magazynu wprost z adaptera: karty (licznik, wersje), właściciel każdej wersji, nagrobki pacjentów, kosz,
   liczba wersji w magazynie (wersja bez karty = sierota). */
async function stan(d, et) {
  const n = (id) => et[id] || `?${String(id).slice(0, 6)}`;
  const karty = {}, wlasciciel = {};
  let wKartach = 0;
  for (const k of await d.baza.listPatientsForUser(d.uid)) {
    const wersje = await d.baza.listSnapshotsForUser(d.uid, k.patientId);
    wKartach += wersje.length;
    wersje.forEach((w) => { wlasciciel[n(w.snapshotId)] = n(k.patientId); });
    karty[n(k.patientId)] = { licznik: k.snapshotCount, wersje: wersje.map((w) => n(w.snapshotId)).sort() };
  }
  const podglad = d.baza._peek().userDbs.find((u) => u[0] === d.uid);
  const wMagazynie = podglad ? podglad[1].snapshotCount : 0;
  const nagrobki = (await d.baza.listTombstonesForUser(d.uid)).map((t) => n(t.patientId)).sort();
  const kosz = (await d.v.listTrashedSnapshots()).map((e) => n(e.snapshotId)).sort();
  return { karty, wlasciciel, nagrobki, kosz, sieroty: wMagazynie - wKartach };
}
const posortowane = (karty) => Object.keys(karty).sort().map((k) => [k, karty[k]]);
const zgodne = (a, b) => JSON.stringify([posortowane(a.karty), a.nagrobki]) === JSON.stringify([posortowane(b.karty), b.nagrobki]);

/* Przebieg: X i Y na A (po 2 wersje; kolejnosc — porządek ich identyfikatorów), pełna synchronizacja, akcje(ctx), rundy
   synchronizacji wg modelu. Zwraca log stanów obu urządzeń po każdym kroku. */
async function przebieg({ model, akcje, rundy = 4, poRundach, opcjeUrzadzen = {}, kolejnosc = 'X<Y' }) {
  const A = await urzadzenie('A', opcjeUrzadzen), B = await urzadzenie('B', opcjeUrzadzen);
  const X = await karta(A.v);
  await chwila(4);
  const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
  const karty = { X, Y };
  const sync = chmura();
  await sync(A); await sync(B);
  const et = await etykiety(A, karty);
  const ctx = { A, B, X, Y, et, karty, sync, kolejnosc, delta: { A: 'Y', B: 'X' } };
  await akcje(ctx);
  await etykiety(A, ctx.karty, et);
  const log = [];
  const zrzut = async (krok) => {
    const a = await stan(A, et), b = await stan(B, et);
    log.push({ krok, A: a, B: b, zbiezne: zgodne(a, b) });
  };
  await zrzut('po akcjach');
  const runda = async (i) => {
    if (model === 'krzyzowa') {
      const pa = kopia(await A.v.exportSyncPayload()), pb = kopia(await B.v.exportSyncPayload());
      await A.v.mergeSyncPayload(pb);
      await B.v.mergeSyncPayload(pa);
      await zrzut(`runda ${i}`);
    } else if (model === 'delty+chmura' && i === 1) {
      // Mijające się delty na żywo: karta zmieniona na danym urządzeniu, potem osobno jego nagrobki pacjentów (model
      // do 88f558c doklejał nagrobki do delty karty, a produkcyjna buildPatientDelta ma `tombstones: []`).
      const da = await delty(A, [ctx.karty[ctx.delta.A]]), db = await delty(B, [ctx.karty[ctx.delta.B]]);
      for (const d of db) await A.v.mergeSyncPayload(d);
      for (const d of da) await B.v.mergeSyncPayload(d);
      await zrzut(`runda ${i}`);
    } else {
      const [p, q] = model === 'chmura-BA' ? [B, A] : [A, B];
      await sync(p); await zrzut(`runda ${i}a (${p.nazwa})`);
      await sync(q); await zrzut(`runda ${i}b (${q.nazwa})`);
    }
  };
  for (let i = 1; i <= rundy; i += 1) await runda(i);
  if (poRundach) {
    await poRundach(ctx);
    await etykiety(A, ctx.karty, et);
    await zrzut('po drugich akcjach');
    for (let i = 1; i <= rundy; i += 1) await runda(rundy + i);
  }
  return { log, ctx, koniec: log[log.length - 1] };
}

/* Wersje widziane po akcjach, których na końcu nie ma na danym urządzeniu (ani w karcie, ani w koszu). */
function utracone(log) {
  const widziane = new Set();
  log.forEach((z) => ['A', 'B'].forEach((d) => Object.keys(z[d].wlasciciel).forEach((s) => widziane.add(s))));
  const kon = log[log.length - 1], wynik = [];
  for (const d of ['A', 'B']) {
    widziane.forEach((s) => { if (!(s in kon[d].wlasciciel) && !kon[d].kosz.includes(s)) wynik.push(`${d}:${s}`); });
  }
  return wynik;
}
/* Liczniki niezgodne z liczbą wersji (oraz wersje bez karty) — na końcu, na obu urządzeniach. */
function rozjazdy(z) {
  const wynik = [];
  for (const d of ['A', 'B']) {
    for (const [p, c] of Object.entries(z[d].karty)) if (c.licznik !== c.wersje.length) wynik.push(`${d}:${p} ${c.licznik}/${c.wersje.length}`);
    if (z[d].sieroty) wynik.push(`${d}: ${z[d].sieroty} wersji bez karty`);
  }
  return wynik;
}
/* Zmiany właściciela wersji między kolejnymi krokami logu od indeksu `od`. */
function zmianyWlasciciela(log, od) {
  let n = 0;
  for (const d of ['A', 'B']) {
    for (let i = Math.max(1, od); i < log.length; i += 1) {
      const a = log[i - 1][d].wlasciciel, b = log[i][d].wlasciciel;
      Object.keys(b).forEach((s) => { if (a[s] && a[s] !== b[s]) n += 1; });
    }
  }
  return n;
}
const karta2 = (licznik, wersje) => ({ licznik, wersje: [...wersje].sort() });
function oczekujNaObu(koniec, karty, nagrobki = []) {
  for (const d of ['A', 'B']) {
    expect(koniec[d].karty, `urządzenie ${d}`).toEqual(karty);
    expect(koniec[d].nagrobki, `nagrobki ${d}`).toEqual(nagrobki);
    expect(koniec[d].sieroty, `wersje bez karty ${d}`).toBe(0);
  }
}
async function trescWersji(d, patientId, snapshotId) {
  const p = await d.v.getPatient(patientId);
  const s = p && p.snapshots.find((q) => q.snapshotId === snapshotId);
  return s ? pomiaryZ(s.payload) : null;
}
const idPo = (et, nazwa) => Object.keys(et).find((k) => et[k] === nazwa);

/* Akcje scenariuszy. */
const AKCJE = {
  // A scala X → Y; B (jeszcze nie wie) zapisuje nową wersję X.
  async XdoY(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
    await chwila(5);
    const e = await zapiszWersje(c.B, c.X, [60, 66, 72]); c.et[e.snapshotId] = 'x3';
  },
  // B scala Y → X; A zapisuje nową wersję Y.
  async YdoX(c) {
    await chwila(5);
    const r = await c.B.v.mergePatients(c.Y, c.X); c.et[r.snapshotId] = 'xm';
    await chwila(5);
    const e = await zapiszWersje(c.A, c.Y, [60, 66, 72]); c.et[e.snapshotId] = 'y3';
    c.delta = { A: 'Y', B: 'X' };
  },
  // Kontrola: bez scalania; A nowa wersja X, B nowa wersja Y i X.
  async bez(c) {
    await chwila(5);
    c.et[(await zapiszWersje(c.A, c.X, [60, 66, 72])).snapshotId] = 'x3';
    await chwila(5);
    c.et[(await zapiszWersje(c.B, c.Y, [60, 66, 78])).snapshotId] = 'y3';
    await chwila(5);
    c.et[(await zapiszWersje(c.B, c.X, [60, 66, 72, 84])).snapshotId] = 'x4';
  },
  // Kontrola: A scala X → Y, B nic nie robi.
  async bezEdycji(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
  },
  // A scala X → Y; B poprawia treść x1 (61 mies. zamiast 60) bez zmiany chwili zapisu — nagrobek X wygrywa.
  async korekta(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
    await chwila(5);
    await c.B.v.updateSnapshotPayload(c.X, idPo(c.et, 'x1'), zapis([61]), { preserveSavedAt: true });
  },
  // A scala X → Y; B poprawia x1 i zapisuje nową wersję X.
  async korektaEdycja(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
    await chwila(5);
    await c.B.v.updateSnapshotPayload(c.X, idPo(c.et, 'x1'), zapis([61]), { preserveSavedAt: false });
    await chwila(5);
    c.et[(await zapiszWersje(c.B, c.X, [60, 66, 72])).snapshotId] = 'x3';
  },
  // A scala X → Y; B poprawia x1 w X (preserveSavedAt: false — chwila zapisu X = teraz, nagrobek X przegrywa), bez
  // nowego zapisu. Scenariusz recenzenta „korektaBezZapisu”: karta X wraca na A dopiero w fazie przeniesień.
  async korektaBezZapisu(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
    await chwila(5);
    await c.B.v.updateSnapshotPayload(c.X, idPo(c.et, 'x1'), zapis([61]), { preserveSavedAt: false });
  },
  // A scala X → Y i poprawia x1 już pod Y (62 mies.; rev 2 = podbicie przy scaleniu + poprawka); później B poprawia x1
  // w starej X (61 mies.; rev 1, chwila zapisu X = teraz). Scenariusz recenzenta „dwiePoprawki”: dwie współbieżne
  // poprawki tej samej wersji pod różnymi kartami — wygrywa późniejsza (61).
  async dwiePoprawki(c) {
    await chwila(5);
    const r = await c.A.v.mergePatients(c.X, c.Y); c.et[r.snapshotId] = 'ym';
    await chwila(5);
    await c.A.v.updateSnapshotPayload(c.Y, idPo(c.et, 'x1'), zapis([62]), { preserveSavedAt: true });
    await chwila(5);
    await c.B.v.updateSnapshotPayload(c.X, idPo(c.et, 'x1'), zapis([61]), { preserveSavedAt: false });
  },
};

const MODELE = ['chmura-AB', 'chmura-BA', 'krzyzowa', 'delty+chmura'];
// Każdy model w obu kolejnościach identyfikatorów X i Y (kartaWzgledem).
const PRZYPADKI = MODELE.flatMap((m) => KOLEJNOSCI.map((k) => [m, k]));
const CZAS = 30_000;

describe('P-SYNC-WLASCICIEL — „Scal pacjentów” na jednym urządzeniu, nowy zapis starej karty na drugim', () => {
  // [CZERWONY na audyt — wszystkie 8] chmura-BA: A X 3/3 [x1 x2 x3], Y licznik 5 przy 3 wersjach; chmura-AB: B X licznik
  // 3 przy 1 wersji; krzyżowa: ping-pong (16 zmian właściciela w 4 rundach); delty+chmura: rozjechane liczniki.
  it.each(PRZYPADKI)('X → Y (%s, %s): oba urządzenia X [x3], Y [x1 x2 y1 y2 ym], liczniki zgodne, nic nie ginie', async (model, kolejnosc) => {
    const { log, koniec } = await przebieg({ model, kolejnosc, akcje: AKCJE.XdoY });
    oczekujNaObu(koniec, {
      X: karta2(1, ['x3']),
      Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']),
    });
    expect(utracone(log)).toEqual([]);
    const iR1 = log.findIndex((z) => z.krok.startsWith('runda 1'));
    if (model === 'krzyzowa') {
      // zbieżne od rundy 1, potem bez zmian właściciela (dotąd „ping-pong”)
      expect(log.slice(iR1).every((z) => z.zbiezne)).toBe(true);
      expect(zmianyWlasciciela(log, iR1 + 1)).toBe(0);
    }
  }, CZAS);

  // [CZERWONY na audyt — wszystkie 8] kierunek odwrotny (B scala Y → X, A zapisuje Y): rozjazdy 3/1 i 5/3, ping-pong
  // w krzyżowej.
  it.each(PRZYPADKI)('Y → X (%s, %s): oba urządzenia X [x1 x2 xm y1 y2], Y [y3]', async (model, kolejnosc) => {
    const { log, koniec } = await przebieg({ model, kolejnosc, akcje: AKCJE.YdoX });
    oczekujNaObu(koniec, {
      X: karta2(5, ['x1', 'x2', 'xm', 'y1', 'y2']),
      Y: karta2(1, ['y3']),
    });
    expect(utracone(log)).toEqual([]);
  }, CZAS);

  // [CZERWONY na audyt] poprawka x1 na B (bez zmiany chwili zapisu): dotąd nagrobek X wygrywał, a x1 kończył z treścią
  // 60:120 na obu urządzeniach (poprawka utracona). Od P-ZMIANA-W-KARCIE (D-4 A) poprawka podnosi chwilę zapisu X ponad
  // nagrobek scalenia, więc X wracała jako duplikat z poprawioną x1 na obu (pełne ładunki: chmura, krzyżowa). Od
  // E3-PR0e2b x1 ma chwilę przypisania zapisaną przez „Scal pacjentów”: poprawka idzie do x1 w karcie scalonej Y,
  // X nie wraca (decyzja właściciela 2a z 2026-11-23; D-4 A dla poprawek i gwiazdek wizyt przeniesionych scaleniem).
  it.each(PRZYPADKI.filter(([m]) => m !== 'delty+chmura'))('poprawka pomiaru w X po scaleniu (%s, %s): poprawiona x1 w karcie scalonej Y na obu, X nie wraca', async (model, kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({ model, kolejnosc, akcje: AKCJE.korekta });
    oczekujNaObu(koniec, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    expect(utracone(log)).toEqual([]);
    const x1 = idPo(ctx.et, 'x1');
    expect(await trescWersji(ctx.A, ctx.Y, x1)).toBe('61:120.5');
    expect(await trescWersji(ctx.B, ctx.Y, x1)).toBe('61:120.5');
  }, CZAS);

  // [CZERWONY na audyt i na 4270ca1 — x1 = 60:120 na obu, treść poprawki z B ginęła] Ten sam scenariusz, gdy delta
  // karty Y i delta nagrobka X przychodzą osobno (delty na żywo). Od P-ZMIANA-W-KARCIE (D-4 A) poprawka podnosi chwilę
  // zapisu X ponad nagrobek scalenia: X wracała jako duplikat z poprawioną x1 na obu, także po deltach. Od E3-PR0e2b —
  // poprawiona x1 w karcie scalonej Y, X nie wraca (chwila przypisania z „Scal pacjentów”, decyzja 2a).
  it.each(KOLEJNOSCI)('poprawka pomiaru w X po scaleniu, delty osobno (delty+chmura, %s): poprawiona x1 w karcie scalonej Y na obu, X nie wraca', async (kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({ model: 'delty+chmura', kolejnosc, akcje: AKCJE.korekta });
    oczekujNaObu(koniec, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    expect(koniec.zbiezne).toBe(true);
    expect(utracone(log)).toEqual([]);
    const x1 = idPo(ctx.et, 'x1');
    expect(await trescWersji(ctx.A, ctx.Y, x1)).toBe('61:120.5');
    expect(await trescWersji(ctx.B, ctx.Y, x1)).toBe('61:120.5');
  }, CZAS);

  // [CZERWONY na audyt — wszystkie 8] poprawka x1 i nowy zapis X na B: dotąd chmura-AB 60:120 na obu (poprawka
  // utracona), krzyżowa — treść rozjechana (A Y:60:120, B X:61:120.5) i liczniki rozjechane. Teraz poprawiona x1 (nowsza
  // rewizja) wracała pod X, x2 zostawała pod Y — zbieżnie, bez utraty. Od E3-PR0e2b poprawiona x1 zostaje w karcie
  // scalonej Y (chwila przypisania z „Scal pacjentów”), a X wraca tylko z nową wersją x3 (decyzja właściciela 2a).
  it.each(PRZYPADKI)('poprawka i nowy zapis X po scaleniu (%s, %s): poprawiona x1 w karcie scalonej Y, X wraca z nową wersją x3, zbieżnie', async (model, kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({ model, kolejnosc, akcje: AKCJE.korektaEdycja });
    oczekujNaObu(koniec, {
      X: karta2(1, ['x3']),
      Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']),
    });
    expect(utracone(log)).toEqual([]);
    const x1 = idPo(ctx.et, 'x1');
    expect(await trescWersji(ctx.A, ctx.Y, x1)).toBe('61:120.5');
    expect(await trescWersji(ctx.B, ctx.Y, x1)).toBe('61:120.5');
  }, CZAS);

  // [CZERWONY na audyt — wszystkie 8; ZIELONY na 88f558c] Uwaga recenzenta do 88f558c (scenariusz
  // „korektaBezZapisu”): karta X powstaje na A dopiero w fazie przeniesień (gałąź „czekają” w Bsl_scalPacjenta
  // i zakładanie brakującej karty w Bsw_przenies). Mutanty R2 i R9 (przeżywały wszystkie 55 testów) dawały: A Y 5/5
  // z x1 = 60:120, B X 1/1 [x1] 61:120.5 — poprawka z B ginęła na A, urządzenia rozjeżdżały się na stałe. Do
  // E3-PR0e2b: X [x1] z poprawką, Y [x2 y1 y2 ym]; od E3-PR0e2b poprawiona x1 w karcie scalonej Y (chwila przypisania
  // z „Scal pacjentów”), X nie wraca (decyzja właściciela 2a).
  it.each(PRZYPADKI)('poprawka x1 w X po scaleniu, bez nowego zapisu (%s, %s): Y [x1 x2 y1 y2 ym] z poprawioną x1, nagrobek X', async (model, kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({ model, kolejnosc, akcje: AKCJE.korektaBezZapisu });
    oczekujNaObu(koniec, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    expect(koniec.zbiezne).toBe(true);
    expect(utracone(log)).toEqual([]);
    const x1 = idPo(ctx.et, 'x1');
    expect(await trescWersji(ctx.A, ctx.Y, x1)).toBe('61:120.5');
    expect(await trescWersji(ctx.B, ctx.Y, x1)).toBe('61:120.5');
    // bieżąca wersja Y — głowa scalenia
    for (const d of [ctx.A, ctx.B]) {
      expect((await d.v.getLatestSnapshot(ctx.Y)).snapshotId, `bieżąca wersja Y na ${d.nazwa}`).toBe(idPo(ctx.et, 'ym'));
    }
  }, CZAS);

  // [CZERWONY na audyt i na 88f558c — wszystkie 8] Uwaga recenzenta do 88f558c (scenariusz „dwiePoprawki”). Na 88f558c
  // we wszystkich modelach: A Y 5/5 bez X i bez nagrobka X, B X 1/1 [x2] + Y 4/4 — urządzenia trwale rozjechane
  // (x2 była ostatnią wersją X, więc nie przechodziła; nagrobek scalenia na A znikał, bo X tam nie powstała); mutant
  // R1 (bez wczesnego powrotu w gałęzi nowej karty) zakładał na A pustą X 0/0. Na audyt dodatkowo rozjechane liczniki.
  // Teraz x2 przechodzi pod Y także na B (pusta X znika), a nagrobek scalenia zostaje na A — zbieżnie, nic nie ginie.
  // Treść x1: [CZERWONY na dd21d11 — wszystkie 8: x1 = 62:121, bo rev 2 (podbicie przy scaleniu + poprawka) wygrywała
  // z późniejszą poprawką w starej karcie (rev 1)] Treść wersji wspólnej dwom kartom wybiera teraz późniejsza chwila
  // zmiany (uwagi recenzentów do dd21d11): wygrywa późniejsza poprawka z B, także w kolejnych rundach (rev wyniku =
  // wyższa z dwóch, więc reguła tej samej karty jej nie cofa). Do akceptacji właściciela (zmiana względem dd21d11).
  // Bieżąca wersja Y: [CZERWONY na 69e41d1 — x1 z chwilą zapisu poprawki B (późniejszą niż ym) była bieżącą wersją Y
  // na obu urządzeniach; uwaga przeglądu końcowego do 69e41d1] Chwila zapisu wersji — ze strony, która wygrała
  // przypisanie karty (Y), więc bieżącą wersją Y zostaje głowa scalenia.
  it.each(PRZYPADKI)('dwie poprawki x1 — pod Y na A i w starej X na B (%s, %s): Y [x1 x2 y1 y2 ym] na obu, nagrobek X, x1 z późniejszą poprawką (B), bieżąca wersja Y = ym', async (model, kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({ model, kolejnosc, akcje: AKCJE.dwiePoprawki });
    oczekujNaObu(koniec, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    expect(koniec.zbiezne).toBe(true);
    expect(utracone(log)).toEqual([]);
    const x1 = idPo(ctx.et, 'x1');
    expect(await trescWersji(ctx.A, ctx.Y, x1)).toBe('61:120.5');
    expect(await trescWersji(ctx.B, ctx.Y, x1)).toBe('61:120.5');
    for (const d of [ctx.A, ctx.B]) {
      expect((await d.v.getLatestSnapshot(ctx.Y)).snapshotId, `bieżąca wersja Y na ${d.nazwa}`).toBe(idPo(ctx.et, 'ym'));
    }
  }, CZAS);

  // [CZERWONY na audyt — wszystkie 8] dwa równoległe scalenia tej samej karty z różnymi celami (A: X → Y, B: X → Z):
  // dotąd rozjazd liczników i ping-pong. Teraz x1 i x2 pod jedną kartą na obu; remis (ta sama rewizja i chwila zmiany)
  // rozstrzygał deterministycznie mniejszy patientId. Od E3-PR0e2b wersje mają chwilę przypisania z obu scaleń, więc
  // wygrywa późniejsze scalenie według zegara (B: X → Z) — w obu kolejnościach identyfikatorów.
  it.each(PRZYPADKI)('dwa równoległe scalenia X → Y i X → Z (%s, %s): x1, x2 pod kartą późniejszego scalenia (Z) na obu', async (model, kolejnosc) => {
    const { ctx, koniec, log } = await przebieg({
      model,
      kolejnosc,
      akcje: async (c) => {
        // Z: trzecia karta, założona na A i zsynchronizowana przed scaleniami; X<Y: Z > Y (wygrywa Y), X>Y: Z < Y.
        const sync = chmura();
        c.Z = await kartaWzgledem(c.A, c.Y, c.kolejnosc === 'X<Y');
        c.karty.Z = c.Z;
        await sync(c.A); await sync(c.B);
        await etykiety(c.A, { Z: c.Z }, c.et);
        await chwila(5);
        c.et[(await c.A.v.mergePatients(c.X, c.Y)).snapshotId] = 'ym';
        await chwila(5);
        c.et[(await c.B.v.mergePatients(c.X, c.Z)).snapshotId] = 'zm';
        c.delta = { A: 'Y', B: 'Z' };
      },
    });
    const cel = 'Z', inny = 'Y';
    expect(ctx.Y < ctx.Z, 'kontrola: kolejność identyfikatorów').toBe(kolejnosc === 'X<Y');
    const wlasne = (k) => [`${k.toLowerCase()}1`, `${k.toLowerCase()}2`, `${k.toLowerCase()}m`];
    oczekujNaObu(koniec, {
      [cel]: karta2(5, [...wlasne(cel), 'x1', 'x2']),
      [inny]: karta2(3, wlasne(inny)),
    }, ['X']);
    expect(utracone(log)).toEqual([]);
  }, CZAS);

  // Ponowne „Scal pacjentów” X → Y po wskrzeszeniu X domyka duplikat: [CZERWONY na audyt] w krzyżowej (B: Y 9/7)
  // i w delty+chmura; chmura — kontrola [ZIELONY na audyt].
  it.each(PRZYPADKI)('ponowne scalenie X → Y po wskrzeszeniu X (%s, %s): Y [x1 x2 x3 y1 y2 ym ym2], nagrobek X', async (model, kolejnosc) => {
    const { koniec, log } = await przebieg({
      model,
      kolejnosc,
      rundy: 2,
      akcje: AKCJE.XdoY,
      poRundach: async (c) => {
        await chwila(5);
        c.et[(await c.A.v.mergePatients(c.X, c.Y)).snapshotId] = 'ym2';
      },
    });
    oczekujNaObu(koniec, { Y: karta2(7, ['x1', 'x2', 'x3', 'y1', 'y2', 'ym', 'ym2']) }, ['X']);
    expect(utracone(log)).toEqual([]);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — kontrole zwykłej synchronizacji i zwykłego scalenia', () => {
  // [ZIELONY na audyt] bez scalania: nowe wersje obu kart z obu urządzeń dochodzą, nikt nie zmienia właściciela.
  it.each(PRZYPADKI)('bez scalania (%s, %s): X [x1 x2 x3 x4], Y [y1 y2 y3], 0 zmian właściciela', async (model, kolejnosc) => {
    const { log, koniec } = await przebieg({ model, kolejnosc, akcje: AKCJE.bez });
    oczekujNaObu(koniec, {
      X: karta2(4, ['x1', 'x2', 'x3', 'x4']),
      Y: karta2(3, ['y1', 'y2', 'y3']),
    });
    expect(zmianyWlasciciela(log, 1)).toBe(0);
    expect(utracone(log)).toEqual([]);
  }, CZAS);

  // [ZIELONY na audyt; CZERWONY na 88f558c w delty+chmura] zwykłe scalenie bez edycji na drugim urządzeniu. Pilnuje
  // wyjątku dla karty z wygrywającym nagrobkiem (strażnik bez niego zostawiał x1 i x2 przy X i usuwał je razem z X)
  // oraz drogi delt na żywo: delta karty Y przed osobną deltą nagrobka X — na 88f558c ostatnia wersja X zostawała przy
  // X i ginęła z nią (B: Y 4/4 [x1 y1 y2 ym] po rundzie 1; uwaga recenzenta).
  it.each(PRZYPADKI)('zwykłe scalenie X → Y bez edycji (%s, %s): Y [x1 x2 y1 y2 ym] na obu, nagrobek X', async (model, kolejnosc) => {
    const { log, koniec } = await przebieg({ model, kolejnosc, akcje: AKCJE.bezEdycji });
    oczekujNaObu(koniec, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    expect(utracone(log)).toEqual([]);
    // Po pierwszym scaleniu ładunku A urządzenie B ma już Y z x1 i x2 (nie zostawia ich przy usuwanej X). W chmura-BA
    // B pobiera w rundzie 1 jeszcze swój stary stan, a ładunek A dopiero w rundzie 2.
    const krokB = { 'chmura-AB': 'runda 1b', 'chmura-BA': 'runda 2a', krzyzowa: 'runda 1', 'delty+chmura': 'runda 1' }[model];
    const pierwszeB = log.find((z) => z.krok.startsWith(krokB));
    expect(pierwszeB.B.karty.Y).toEqual(karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']));
  }, CZAS);

  // [CZERWONY na audyt] „Scal pacjentów” przepina wersję jako nową rewizję rekordu (dotąd rev 0 → 0, więc rekordy
  // „x1 pod X” i „x1 pod Y” były nierozróżnialne). Treść kliniczna i chwile bez zmian; zaszyfrowany właściciel
  // trwałej wizyty oraz odcisk tej samej treści z nowym właścicielem wymagają ponownego szyfrowania.
  it('„Scal pacjentów” podbija rev, zachowuje całą treść kliniczną i chwile, wiąże tę samą wizytę z celem', async () => {
    const A = await urzadzenie('A');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await karta(A.v);
    const przed = await A.baza.listSnapshotsForUser(A.uid, X);
    const kartaX = await A.v.getPatient(X);
    await A.v.mergePatients(X, Y);
    const po = await A.baza.listSnapshotsForUser(A.uid, Y);
    const kartaY = await A.v.getPatient(Y);
    for (const w of przed) {
      const nowy = po.find((s) => s.snapshotId === w.snapshotId);
      expect(nowy.patientId).toBe(Y);
      expect(nowy.rev).toBe((w.rev || 0) + 1);
      expect(nowy.updatedAtISO ?? null).toBe(w.updatedAtISO ?? null);
      expect(nowy.savedAtISO).toBe(w.savedAtISO);
      const przedPayload = kartaX.snapshots.find(s => s.snapshotId === w.snapshotId).payload;
      const poPayload = kartaY.snapshots.find(s => s.snapshotId === w.snapshotId).payload;
      expect(poPayload.visit).toEqual({ ...przedPayload.visit, patientId: Y });
      expect(poPayload._pinnedState.h).toEqual(expect.any(String));
      expect(poPayload._pinnedState.h).not.toBe(przedPayload._pinnedState.h);
      expect(poPayload).toEqual({ ...przedPayload, visit: { ...przedPayload.visit, patientId: Y },
        _pinnedState: { ...przedPayload._pinnedState, h: poPayload._pinnedState.h } });
      expect(nowy.payloadCipher).not.toEqual(w.payloadCipher);
    }
  });
});

describe('P-SYNC-WLASCICIEL — zwykłe scalenie, delty na żywo w osobnych ładunkach', () => {
  /* Uwaga recenzenta do 88f558c. A robi „Scal pacjentów” X → Y; vilda_sync_integration wysyła dwie osobne delty:
     buildPatientDelta(Y) (onPatientSaved, `tombstones: []`) i buildTombstoneDelta(X) (onPatientDeleted). Urządzenie B
     stosuje je osobno (applyEncryptedDelta → mergeSyncPayload), w dowolnej kolejności. Potem B synchronizuje się
     z chmurą, w której A nie zdążył zapisać pełnego stanu (stan sprzed scalenia), a nowe urządzenie C pobiera chmurę.
     [ZIELONY na audyt] — wersje przepinane bez porównania. [CZERWONY na 88f558c] w kolejności „Y, potem nagrobek X”:
     ostatnia (najnowsza) wersja X zostawała przy X, a nagrobek X usuwał ją razem z kartą — B: Y 4/4 [x1 y1 y2 ym]
     (X z jedną wersją: Y 3/3), kosz pusty; po synchronizacji B z chmurą to samo w chmurze i na C.
     Od poprawek do 4270ca1 delta nagrobka X z urządzenia scalającego niesie też kartę Y; wariant „sam nagrobek” (delta
     ponad limit sygnału albo nadawca sprzed zmiany) pilnuje dalej drogi bez karty Y (ostatnia wersja X w fazie
     przeniesień). */
  async function kartaN(v, n) {
    const a = await v.savePatient(zapis([60]), { dedup: false });
    for (let i = 1; i < n; i += 1) { await chwila(4); await v.savePatient(zapis([60, 60 + 6 * i]), { patientId: a.patientId, dedup: false }); }
    return a.patientId;
  }
  const WARIANTY = ['Y, potem nagrobek X', 'nagrobek X, potem Y'].flatMap((k) => [2, 1].flatMap((n) => KOLEJNOSCI.flatMap((id) => ['nagrobek z kartą Y', 'sam nagrobek'].map((t) => [k, n, id, t]))));
  it.each(WARIANTY)('%s, X z %i wersjami (%s, %s): Y z wszystkimi wersjami X na B, w chmurze i na C', async (kolejnosc, nX, kolejnoscId, rodzaj) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await kartaN(A.v, nX);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B); // w chmurze stan sprzed scalenia
    const et = await etykiety(A, { X, Y });
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    const [dY, zCelem, ...reszta] = await delty(A, [Y]);
    const dX = rodzaj === 'sam nagrobek' ? await samNagrobek(A, X) : zCelem;
    expect(reszta).toEqual([]);
    expect(dY.patients.map((q) => q.patientId)).toEqual([Y]);
    expect(dY.tombstones).toEqual([]);
    expect(dX.tombstones.map((t) => t.patientId)).toEqual([X]);
    for (const d of kolejnosc.startsWith('Y') ? [dY, dX] : [dX, dY]) await B.v.mergeSyncPayload(d);
    const wersjeX = Array.from({ length: nX }, (_, i) => `x${i + 1}`);
    const oczekiwane = { Y: karta2(nX + 3, [...wersjeX, 'y1', 'y2', 'ym']) };
    const sB = await stan(B, et);
    expect(sB.karty).toEqual(oczekiwane);
    expect(sB.nagrobki).toEqual(['X']);
    expect(sB.kosz).toEqual([]);
    expect(sB.sieroty).toBe(0);
    // B: pobierz nieaktualną chmurę, scal, wyślij; C: pierwsze pobranie.
    await sync(B);
    await sync(C);
    for (const d of [B, C]) {
      const s = await stan(d, et);
      expect(s.karty, `urządzenie ${d.nazwa}`).toEqual(oczekiwane);
      expect(s.nagrobki, `nagrobki ${d.nazwa}`).toEqual(['X']);
      expect(s.sieroty).toBe(0);
    }
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — zmiana wersji starej karty bez nowego zapisu a delty na żywo po „Scal pacjentów”', () => {
  /* Uwaga recenzenta do 4270ca1 (waga wysoka). A robi „Scal pacjentów” X → Y i wysyła delty jak vilda_sync_integration:
     kartę Y (buildPatientDelta), potem nagrobek X (buildTombstoneDelta). Na B użytkownik — przed scaleniem na A albo po
     nim, bez synchronizacji — wykonuje na X zwykłą operację Karty, która podbija rev i chwilę zmiany wersji, ale nie
     chwilę zapisu karty: edycja albo usunięcie wiersza pomiaru (updateMeasurementRow, deleteMeasurementRow — bieżąca
     wersja x2), przypięcie x2 (setSnapshotPinned), korekta x1 z zachowaną chwilą zapisu (updateSnapshotPayload,
     preserveSavedAt). Nagrobek X wygrywa (chwila zapisu X sprzed scalenia). Potem B synchronizuje się z chmurą, w której
     jest jeszcze stan sprzed scalenia, a nowe urządzenie C pobiera chmurę.
     [CZERWONY na 4270ca1] kolejność „Y, potem nagrobek X”: zmieniona wersja była na B nowszym rekordem, więc zostawała
     przy X, a delta nagrobka usuwała ją razem z X — B, chmura i C: Y 4/4 bez niej, kosz pusty (rk-ogon5, rk-ogon4).
     [CZERWONY na audyt] treść zmiany ginęła (Y 5/5, ale x2 bez przypięcia i z dawnym wierszem, x1 = 60:120); na
     4270ca1 w kolejności „nagrobek X, potem Y” tak samo.
     P-SYNC-WLASCICIEL: delta nagrobka X z urządzenia scalającego niesie też kartę Y, więc zmiana sprzed scalenia
     przechodzi pod Y z nowszą treścią (wyjątek „zabierz”) w obu kolejnościach delt. P-ZMIANA-W-KARCIE (D-4 A): zmiana
     PO scaleniu podnosi chwilę zapisu X ponad nagrobek scalenia, więc X wraca jako duplikat z tą zmianą. */
  const OPERACJE = {
    'edycja wiersza': { wersja: 'x2', zrob: (B, X) => B.v.updateMeasurementRow(X, { uid: 'm-66' }, { height: 124 }) },
    'usunięcie wiersza': { wersja: 'x2', zrob: (B, X) => B.v.deleteMeasurementRow(X, { uid: 'm-60' }) },
    'przypięcie': { wersja: 'x2', zrob: (B, X, sid) => B.v.setSnapshotPinned(X, sid, true) },
    'korekta z zachowaną chwilą zapisu': { wersja: 'x1', zrob: (B, X, sid) => B.v.updateSnapshotPayload(X, sid, zapis([61]), { preserveSavedAt: true }) },
  };
  // Treść wersji, którą zmienia operacja: pomiary (wiek:wzrost) i przypięcie.
  async function sygnatura(d, patientId, snapshotId) {
    const p = await d.v.getPatient(patientId);
    const s = p && p.snapshots.find((q) => q.snapshotId === snapshotId);
    return s ? `${pomiaryZ(s.payload)}${s.payload && s.payload._pinned ? ' przypięta' : ''}` : null;
  }
  async function przebiegOperacji(oper, kiedy, kolejnoscId) {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B); // w chmurze stan sprzed scalenia
    const et = await etykiety(A, { X, Y });
    const op = OPERACJE[oper], sid = idPo(et, op.wersja);
    const przed = await sygnatura(B, X, sid);
    await chwila(5);
    if (kiedy === 'przed scaleniem') { await op.zrob(B, X, sid); await chwila(5); }
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    if (kiedy === 'po scaleniu') { await chwila(5); await op.zrob(B, X, sid); }
    const zmieniona = await sygnatura(B, X, sid);
    expect(zmieniona, 'operacja zmieniła treść wersji').not.toBe(przed);
    const nagrobekX = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === X).deletedAtISO;
    expect((await B.baza.getPatientForUser(B.uid, X)).lastSavedAtISO < nagrobekX, 'nagrobek X wygrywa tylko przy zmianie przed scaleniem (D-4 A)').toBe(kiedy === 'przed scaleniem');
    const [dY, dX, ...reszta] = await delty(A, [Y]);
    expect(reszta).toEqual([]);
    return { A, B, C, X, Y, et, sid, sync, dY, dX, zmieniona };
  }
  const oczekiwane = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) };

  const WARIANTY = Object.keys(OPERACJE).flatMap((o) => ['po scaleniu', 'przed scaleniem'].flatMap((k) => KOLEJNOSCI.map((id) => [o, k, 'Y, potem nagrobek X', id])))
    .concat(Object.keys(OPERACJE).flatMap((o) => KOLEJNOSCI.map((id) => [o, 'po scaleniu', 'nagrobek X, potem Y', id])));
  // E3-PR0e2b: zmiana PO scaleniu nie zwraca już X — wersja ma chwilę przypisania zapisaną przez „Scal pacjentów”, więc
  // zmiana idzie do niej w karcie scalonej Y (decyzja właściciela 2a z 2026-11-23); wynik jak przy zmianie przed scaleniem.
  it.each(WARIANTY)('%s w X (%s), delty %s (%s): Y 5/5 ze zmienioną wersją, nagrobek X; nic nie ginie', async (oper, kiedy, kolejnoscDelt, kolejnoscId) => {
    const p = await przebiegOperacji(oper, kiedy, kolejnoscId);
    const po = kiedy === 'po scaleniu';
    const oczekiwane = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) };
    const nagr = ['X'];
    const kartaZm = p.Y;
    for (const d of kolejnoscDelt.startsWith('Y') ? [p.dY, p.dX] : [p.dX, p.dY]) await p.B.v.mergeSyncPayload(d);
    const sB = await stan(p.B, p.et);
    expect(sB.karty).toEqual(oczekiwane);
    expect(sB.nagrobki).toEqual(nagr);
    expect(sB.kosz).toEqual([]);
    expect(sB.sieroty).toBe(0);
    expect(await sygnatura(p.B, kartaZm, p.sid), 'zmiana z B zachowana').toBe(p.zmieniona);
    // B: pobierz nieaktualną chmurę, scal, wyślij; C: pierwsze pobranie.
    await p.sync(p.B);
    await p.sync(p.C);
    for (const d of [p.B, p.C]) {
      const s = await stan(d, p.et);
      expect(s.karty, `urządzenie ${d.nazwa}`).toEqual(oczekiwane);
      expect(s.nagrobki, `nagrobki ${d.nazwa}`).toEqual(nagr);
      expect(s.sieroty).toBe(0);
      expect(await sygnatura(d, kartaZm, p.sid), `treść na ${d.nazwa}`).toBe(p.zmieniona);
    }
    // A po pobraniu chmury też ma zmianę z B (ta sama wersja, nowsza treść).
    await p.sync(p.A);
    expect((await stan(p.A, p.et)).karty).toEqual(oczekiwane);
    expect(await sygnatura(p.A, kartaZm, p.sid)).toBe(p.zmieniona);
    if (po) { expect((await stan(p.A, p.et)).nagrobki, 'nagrobki A').toEqual(['X']); }
  }, CZAS);

  // Delta nagrobka bez karty Y po delcie Y (nadawca sprzed zmiany albo delta Y ponad limit), przypięcie x2 PO scaleniu.
  // Do P-ZMIANA-W-KARCIE przypięta x2 zostawała na B przy X i ginęła z nią do pełnej synchronizacji A (znane
  // ograniczenie). Przypięcie PRZED scaleniem działa jak dotąd — patrz „Ograniczenia” wpisu P-ZMIANA-W-KARCIE.
  // E3-PR0e2b: delta Y niesie x2 z chwilą przypisania zapisaną przez „Scal pacjentów”, więc przypięta x2 przechodzi pod Y
  // już przy delcie Y (decyzja właściciela 2a), a sam nagrobek usuwa pustą X; dotąd (D-4 A) X wracała z przypiętą x2.
  it.each(KOLEJNOSCI)('sam nagrobek X po delcie Y, przypięcie x2 po scaleniu (%s): przypięta x2 w karcie scalonej Y od razu, nagrobek X, nic nie znika', async (kolejnoscId) => {
    const p = await przebiegOperacji('przypięcie', 'po scaleniu', kolejnoscId);
    p.dX = await samNagrobek(p.A, p.X);
    await p.B.v.mergeSyncPayload(p.dY);
    await p.B.v.mergeSyncPayload(p.dX);
    const zY = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) };
    expect((await stan(p.B, p.et)).karty).toEqual(zY);
    expect((await stan(p.B, p.et)).nagrobki).toEqual(['X']);
    await p.sync(p.B); await p.sync(p.C); await p.sync(p.A); await p.sync(p.B); await p.sync(p.C);
    for (const d of [p.A, p.B, p.C]) {
      expect((await stan(d, p.et)).karty, `urządzenie ${d.nazwa}`).toEqual(zY);
      expect((await stan(d, p.et)).nagrobki, `nagrobki ${d.nazwa}`).toEqual(['X']);
      expect(await sygnatura(d, p.Y, p.sid), `x2 przypięta pod Y na ${d.nazwa}`).toBe('60:120,66:123 przypięta');
    }
  }, CZAS);

  // [CZERWONY na audyt i na 4270ca1 — delta nagrobka zawsze bez kart] Format delty nagrobka: po „Scal pacjentów” X → Y
  // na tym urządzeniu — karta Y (ta sama co w buildPatientDelta(Y)) i nagrobek X; zwykłe usunięcie karty — sam nagrobek;
  // karta Y, z którą delta przekroczyłaby limit sygnału (60 000 znaków szyfrogramu, jak dla delty karty w integracji) —
  // sam nagrobek.
  it('delta nagrobka po „Scal pacjentów” niesie kartę docelową; zwykłe usunięcie i delta ponad limit — sam nagrobek', async () => {
    const A = await urzadzenie('A');
    const odszyfruj = async (z) => kopia(await A.v.decryptPayloadForCurrentUser(z.iv, z.data));
    const X = await karta(A.v), Y = await karta(A.v), Z = await karta(A.v);
    await A.v.mergePatients(X, Y);
    const tX = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === X);
    const dX = await odszyfruj(await A.v.buildTombstoneDelta(X, tX.deletedAtISO));
    const dY = await odszyfruj(await A.v.buildPatientDelta(Y));
    expect(dX.tombstones).toEqual([{ patientId: X, deletedAtISO: tX.deletedAtISO }]);
    expect(dX.patients).toEqual(dY.patients);
    expect(dX.patients[0].snapshots).toHaveLength(5);
    // zwykłe usunięcie karty — sam nagrobek, jak dotąd
    await A.v.removePatient(Z);
    const tZ = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === Z);
    const dZ = await odszyfruj(await A.v.buildTombstoneDelta(Z, tZ.deletedAtISO));
    expect(dZ.patients).toEqual([]);
    expect(dZ.tombstones).toEqual([{ patientId: Z, deletedAtISO: tZ.deletedAtISO }]);
    // karta docelowa ponad limit: wersja z długim opisem (dane fikcyjne)
    const P = await karta(A.v), Q = await karta(A.v);
    const duzy = Object.assign(zapis([60, 66, 72]), { notatkaTestowa: 'Testowy opis '.repeat(5000) });
    await A.v.savePatient(duzy, { patientId: Q, dedup: false });
    await A.v.mergePatients(P, Q);
    const zQ = await A.v.buildPatientDelta(Q);
    expect(zQ.data.length, 'delta karty Q ponad limit (integracja jej nie wysyła)').toBeGreaterThan(6e4);
    const tP = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === P);
    const zP = await A.v.buildTombstoneDelta(P, tP.deletedAtISO);
    expect(zP.data.length).toBeLessThanOrEqual(6e4);
    expect((await odszyfruj(zP)).patients).toEqual([]);
    // Karta docelowa, której delta mieści się w limicie, a razem z nagrobkiem już nie: delta nagrobka i tak niesie kartę
    // (to samo kryterium co dla delty karty w integracji — nie ma okna „delta Y poszła, a nagrobek bez karty Y”).
    const R = await karta(A.v), S = await karta(A.v);
    await A.v.mergePatients(R, S);
    const glowaS = (await A.v.getPatient(S)).snapshots[0].snapshotId;
    let dlugosc = 40000, rozmiar = 0;
    for (let i = 0; i < 8; i += 1) {
      await A.v.updateSnapshotPayload(S, glowaS, Object.assign(zapis([60, 66, 72]), { notatkaTestowa: 'x'.repeat(dlugosc) }), { preserveSavedAt: true });
      rozmiar = (await A.v.buildPatientDelta(S)).data.length;
      if (rozmiar <= 6e4 && rozmiar > 6e4 - 40) break;
      dlugosc += Math.floor((6e4 - 20 - rozmiar) * 3 / 4);
    }
    expect(rozmiar, 'delta karty S tuż pod limitem').toBeGreaterThan(6e4 - 40);
    expect(rozmiar).toBeLessThanOrEqual(6e4);
    const tR = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === R);
    const zR = await A.v.buildTombstoneDelta(R, tR.deletedAtISO);
    expect(zR.data.length, 'z nagrobkiem ponad 60 000 znaków').toBeGreaterThan(6e4);
    expect(zR.data.length, 'poniżej limitu sygnału 64 KiB').toBeLessThan(65536 - 1000);
    expect((await odszyfruj(zR)).patients.map((q) => q.patientId)).toEqual([S]);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — trzy urządzenia przez chmurę', () => {
  /* Uwaga recenzenta do 4270ca1 (waga średnia). Trzy urządzenia po pełnej synchronizacji; A scala X → Y, B poprawia x1
     w X z nową chwilą zapisu karty (preserveSavedAt: false), C nic nie robi. Synchronizacja przez chmurę w stałej
     kolejce, 4 rundy. Dotąd C przyjmowało poprawkę x1 jako zmianę wersji bez podniesienia chwili zapisu karty X i
     odsyłało X z chwilą sprzed nagrobka scalenia; A pomijało ją (nagrobek wygrywał) i nigdy nie dostawało ani poprawki,
     ani X. [CZERWONY na 4270ca1] w kolejkach, w których C synchronizuje się tuż przed A (ABC, BCA, CAB): A — Y 5/5
     z x1 = 60:120 i nagrobek X; B i C — X 1/1 [x1] = 61:120,5 i Y 4/4, trwale. [CZERWONY na audyt] B i C — pusta X 2/0.
     Teraz przyjęta z ładunku poprawka wersji podnosi chwilę zapisu karty do późniejszej z dwóch (Bsw_bezNowych). */
  const KOLEJKI = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'];
  async function trzy(akcja, kolejka, kolejnosc, rundy = 4) {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    const ctx = { A, B, X, Y, et, karty: { X, Y } };
    await akcja(ctx);
    const U = { A, B, C };
    for (let r = 0; r < rundy; r += 1) for (const n of kolejka) await sync(U[n]);
    const stany = {};
    for (const n of 'ABC') stany[n] = await stan(U[n], et);
    return { ...ctx, C, U, stany };
  }
  function oczekujNaTrzech(stany, karty, nagrobki = []) {
    for (const n of 'ABC') {
      expect(stany[n].karty, `urządzenie ${n}`).toEqual(karty);
      expect(stany[n].nagrobki, `nagrobki ${n}`).toEqual(nagrobki);
      expect(stany[n].sieroty, `wersje bez karty ${n}`).toBe(0);
    }
  }

  // E3-PR0e2b: poprawiona x1 w karcie scalonej Y (chwila przypisania z „Scal pacjentów”, decyzja właściciela 2a);
  // dotąd wszędzie X [x1] 61:120,5 i Y [x2 y1 y2 ym].
  it.each(KOLEJKI.flatMap((k) => KOLEJNOSCI.map((id) => [k, id])))('poprawka x1 w X bez nowego zapisu, kolejka %s (%s): wszędzie Y [x1 x2 y1 y2 ym] z x1 61:120,5, nagrobek X', async (kolejka, kolejnosc) => {
    const r = await trzy(AKCJE.korektaBezZapisu, kolejka, kolejnosc);
    oczekujNaTrzech(r.stany, { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, ['X']);
    const x1 = idPo(r.et, 'x1');
    for (const n of 'ABC') expect(await trescWersji(r.U[n], r.Y, x1), `x1 na ${n}`).toBe('61:120.5');
  }, 60_000);

  // [ZIELONY na 4270ca1 (pomiar recenzenta); CZERWONY na audyt] pozostałe scenariusze w kolejkach z C tuż przed A —
  // te same wyniki co przy dwóch urządzeniach. dwiePoprawki: [CZERWONY na dd21d11 — x1 = 62:121 na A, B i C] późniejsza
  // poprawka (61) na wszystkich trzech.
  const INNE = {
    XdoY: { karty: { X: karta2(1, ['x3']), Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, nagrobki: [] },
    // E3-PR0e2b: poprawiona x1 w karcie scalonej Y (decyzja właściciela 2a); dotąd X [x1] (korekta) i X [x1 x3]
    // (korektaEdycja) — X wraca teraz tylko z nową wersją x3.
    korekta: { karty: { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, nagrobki: ['X'], x1: ['Y', '61:120.5'] },
    korektaEdycja: { karty: { X: karta2(1, ['x3']), Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, nagrobki: [], x1: ['Y', '61:120.5'] },
    dwiePoprawki: { karty: { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) }, nagrobki: ['X'], x1: ['Y', '61:120.5'] },
  };
  it.each(Object.keys(INNE).flatMap((s) => ['CAB', 'BCA'].flatMap((k) => KOLEJNOSCI.map((id) => [s, k, id]))))('%s, kolejka %s (%s): zbieżnie na trzech', async (scen, kolejka, kolejnosc) => {
    const r = await trzy(AKCJE[scen], kolejka, kolejnosc);
    oczekujNaTrzech(r.stany, INNE[scen].karty, INNE[scen].nagrobki);
    if (INNE[scen].x1) {
      const [gdzie, tresc] = INNE[scen].x1;
      for (const n of 'ABC') expect(await trescWersji(r.U[n], r[gdzie], idPo(r.et, 'x1')), `x1 na ${n}`).toBe(tresc);
    }
  }, 60_000);
});

describe('P-SYNC-WLASCICIEL — wynik scalania i odświeżenie listy pacjentów (prawdziwy vilda_sync_integration.js)', () => {
  /* Uwaga recenzenta do 4270ca1 (waga niska). Faza przeniesień usuwa pustą kartę albo zakłada brakującą, a wynik
     scalania tego nie liczył. Integracja (applyDelta) odświeża listę pacjentów (vilda:sync-merged) tylko przy
     addedPatientCount albo deletedPatientCount (oraz licznikach notatek), więc po „Scal pacjentów” na innym urządzeniu
     lista na B dalej pokazywała nieistniejącą kartę X, a karta X założona w fazie przeniesień nie pojawiała się.
     [CZERWONY na 4270ca1 — kolejność „Y, potem nagrobek X” (X znika już po delcie Y, 0 zdarzeń) i założenie X (0
     zdarzeń, addedPatientCount 0)] [ZIELONY na audyt — tam X znikała dopiero z deltą nagrobka (deletedPatientCount 1),
     a X powstawała w pętli pacjentów (addedPatientCount 1)]. */
  function oknoIntegracji(vault) {
    const zdarzenia = [];
    class CustomEvent { constructor(type, init) { this.type = type; this.detail = init ? init.detail : undefined; } }
    let ostatnie, scalone, seq = 0;
    const sejf = {...vault, _eventLog:{...vault._eventLog, async applyEncryptedEvent(...args) {
      const row = await vault._eventLog.applyEncryptedEvent(...args);
      scalone = row.result;
      return row;
    }}};
    const win = {
      CustomEvent, localStorage: magazyn(), sessionStorage: magazyn(), navigator: { sendBeacon: () => true },
      setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a), setInterval: () => 0, clearInterval: () => {},
      addEventListener() {}, removeEventListener() {},
      document: { addEventListener() {}, removeEventListener() {}, dispatchEvent(ev) { zdarzenia.push(ev.type); return true; }, hidden: false },
      VildaVault: sejf, crypto: globalThis.crypto, AbortController, TextEncoder, TextDecoder,
      VILDA_SYNC_WORKER_URL: 'https://journal.test.invalid',
    };
    win.window = win; win.self = win; win.top = win;
    loadBrowserScript('vilda_sync.js', win);
    const apply = win.VildaSync.applyRealtimeFrame;
    win.VildaSync.applyRealtimeFrame = frame => (ostatnie = apply(frame));
    loadBrowserScript('vilda_sync_integration.js', win);
    return {
      odswiezenia: () => zdarzenia.filter((t) => t === 'vilda:sync-merged').length,
      async zastosuj({env, expected}) {
        const row = {seq:++seq, eid:expected.eid, payload:env};
        const transport = vi.spyOn(globalThis,'fetch').mockImplementation(async url => {
          const path = new URL(url).pathname;
          if (path === '/v1/health') return Response.json({api:37,sqlite:true,features:['events','changes-paged']});
          if (path === '/v1/slots/'+expected.slotId+'/changes') return Response.json({format:'sql',oldestSeq:1,headSeq:row.seq,nextSince:row.seq,deltas:[row]});
          throw new Error('Nieoczekiwane żądanie: '+path);
        });
        try {
          await win.VildaSync.detectApi();
          win.VildaSyncIntegration.applyDelta(env,row);
          expect(await ostatnie).toMatchObject({ok:true,kursor:true});
          await chwila(5);
          return scalone;
        } finally { transport.mockRestore(); }
      },
    };
  }
  const listaKart = async (d, nazwy) => (await d.baza.listPatientsForUser(d.uid)).map((k) => nazwy[k.patientId] || '?').sort();

  it.each(KOLEJNOSCI.flatMap((id) => ['Y, potem nagrobek X', 'nagrobek X, potem Y'].map((k) => [k, id])))('„Scal pacjentów” X → Y na A, delty na B (%s, %s): każda zmiana listy kart odświeża listę', async (kolejnoscDelt, kolejnoscId) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B', { zKodu: A });
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B);
    await chwila(5);
    await A.v.mergePatients(X, Y);
    const wersjeY = await A.v.buildPatientDelta(Y);
    const nagrobek = (await A.baza.listTombstonesForUser(A.uid)).find(t => t.patientId === X);
    const usuniecie = await A.v.buildTombstoneDelta(X, nagrobek.deletedAtISO);
    const okno = oknoIntegracji(B.v);
    const nazwy = { [X]: 'X', [Y]: 'Y' };
    const delta = { Y: { env: wersjeY, expected: await expectedTestEvent(A.v, wersjeY.eid) },
      X: { env: usuniecie, expected: await expectedTestEvent(A.v, usuniecie.eid) } };
    let usuniete = 0;
    for (const k of kolejnoscDelt.startsWith('Y') ? ['Y', 'X'] : ['X', 'Y']) {
      const przed = await listaKart(B, nazwy), zdarzenPrzed = okno.odswiezenia();
      const wynik = await okno.zastosuj(delta[k]);
      usuniete += wynik.deletedPatientCount;
      const po = await listaKart(B, nazwy);
      if (JSON.stringify(po) !== JSON.stringify(przed)) {
        expect(okno.odswiezenia(), `delta ${k} zmieniła listę kart ${przed} → ${po}`).toBeGreaterThan(zdarzenPrzed);
      }
    }
    expect(await listaKart(B, nazwy)).toEqual(['Y']);
    expect(usuniete, 'karta X policzona jako usunięta').toBe(1);
    expect(okno.odswiezenia()).toBeGreaterThanOrEqual(1);
  }, CZAS);

  // E3-PR0e2b: x1 ma na A chwilę przypisania zapisaną przez „Scal pacjentów”, więc poprawka z delty X idzie do x1 pod Y,
  // a X nie powstaje (decyzja właściciela 2a); dotąd X zakładana w fazie przeniesień liczyła się jako dodana. Poprawka
  // x1 pod Y liczy się jak zmieniona wersja, więc integracja odświeża listę i otwartą kartę raz (bez tego licznika delta
  // nie dawała żadnego odświeżenia).
  it.each(KOLEJNOSCI)('poprawka x1 w starej X na B, delta X na A (%s): poprawka w x1 pod Y, X nie powstaje — lista bez X, bez dodanej karty', async (kolejnoscId) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B', { zKodu: A });
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B);
    const et = await etykiety(A, { X, Y });
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    await B.v.updateSnapshotPayload(X, idPo(et, 'x1'), zapis([61]), { preserveSavedAt: false });
    const pX = await B.v.buildPatientDelta(X);
    const okno = oknoIntegracji(A.v);
    const wynik = await okno.zastosuj({ env: pX, expected: await expectedTestEvent(B.v, pX.eid) });
    expect(await listaKart(A, { [X]: 'X', [Y]: 'Y' })).toEqual(['Y']);
    expect(wynik.addedPatientCount).toBe(0);
    expect(await trescWersji(A, Y, idPo(et, 'x1')), 'x1 pod Y z poprawką z B').toBe('61:120.5');
    expect([wynik.updatedSnapshotCount, okno.odswiezenia()], 'poprawka x1 pod Y: zmieniona wersja, jedno odświeżenie').toEqual([1, 1]);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — faza przeniesień: chwila zapisu i nagrobek karty docelowej', () => {
  // [ZIELONY na audyt (Y nie traciła chwili zapisu); mutant K1 recenzenta (chwila zapisu F z samego ładunku) — B traci Y
  // z 6 wersjami] A scala X → Y, C usuwa Y, B zapisuje yB w Y później niż to usunięcie. B dostaje deltę Y z A (faza
  // przeniesień przenosi x1 i x2 pod Y), potem nagrobek Y z C. Faza przeniesień nie może cofnąć chwili zapisu Y do
  // chwili z ładunku: zapis yB jest późniejszy niż usunięcie na C, więc Y zostaje ze wszystkimi wersjami.
  it.each(KOLEJNOSCI)('nagrobek Y z trzeciego urządzenia po fazie przeniesień, późniejszy zapis Y na B (%s): Y zostaje 6/6', async (kolejnoscId) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    const [dY] = await delty(A, [Y]);
    await chwila(5);
    await C.v.removePatient(Y);
    const tY = (await delty(C, [])).find((d) => d.tombstones.some((t) => t.patientId === Y));
    await chwila(5);
    et[(await zapiszWersje(B, Y, [60, 66, 78])).snapshotId] = 'yB';
    const zapisYPrzed = (await B.baza.getPatientForUser(B.uid, Y)).lastSavedAtISO;
    await B.v.mergeSyncPayload(kopia(dY));
    expect((await B.baza.getPatientForUser(B.uid, Y)).lastSavedAtISO, 'chwila zapisu Y bez cofnięcia').toBe(zapisYPrzed);
    await B.v.mergeSyncPayload(kopia(tY));
    const s = await stan(B, et);
    expect(s.karty.Y).toEqual(karta2(6, ['x1', 'x2', 'y1', 'y2', 'yB', 'ym']));
    expect(s.nagrobki).not.toContain('Y');
  }, CZAS);

  // [CZERWONY na audyt — bez fazy przeniesień: x1 i x2 przechodziły pod X od razu, X powstawała; mutant K2 recenzenta
  // (bez sprawdzenia nagrobka F w fazie) — X powstaje od nowa mimo nowszego nagrobka] A scaliło X → Y; B poprawia x1 w X z nową chwilą zapisu.
  // Delta X z B: x1 czeka na fazę przeniesień (X tu nie ma, jej nagrobek przegrywa z zapisem z ładunku). Zanim faza
  // przeczyta stan (w realnym przebiegu: zanim weźmie blokady — np. delta nagrobka X z czwartego urządzenia w innej
  // karcie przeglądarki), zapisuje się tu nagrobek X późniejszy niż zapis z ładunku. Faza nie zakłada wtedy X od nowa,
  // x1 zostaje pod Y.
  it.each(KOLEJNOSCI)('nagrobek karty F zapisany między decyzją a fazą przeniesień (%s): F nie powstaje, wersja zostaje pod G', async (kolejnoscId) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: false });
    const [dX] = await delty(B, [X]);
    // Pierwszy odczyt wersji karty Y w tym scalaniu to świeży odczyt fazy przeniesień (delta niesie tylko X).
    const p = A.pulapka('listSnapshotsForUser', (uid, pid) => pid === Y);
    const scalanie = A.v.mergeSyncPayload(dX);
    const krok = await Promise.race([p.osiagnieta.then(() => 'faza przeniesień'), scalanie.then(() => 'koniec scalania')]);
    await chwila(5);
    const pozniej = new Date().toISOString();
    expect(pozniej > dX.patients[0].lastSavedAtISO).toBe(true);
    await A.baza.putTombstoneForUser(A.uid, { patientId: X, deletedAtISO: pozniej });
    p.zwolnij();
    const wynik = await scalanie;
    expect(await A.baza.getPatientForUser(A.uid, X), 'X nie powstaje od nowa').toBeFalsy();
    expect(await A.baza.listSnapshotsForUser(A.uid, X)).toEqual([]);
    const wY = (await A.baza.listSnapshotsForUser(A.uid, Y)).map((s) => s.snapshotId);
    expect(wY).toContain(x1);
    expect(wY).toHaveLength(5);
    expect((await A.baza.getPatientForUser(A.uid, Y)).snapshotCount).toBe(5);
    expect((await A.baza.listTombstonesForUser(A.uid)).filter((t) => t.patientId === X).map((t) => t.deletedAtISO)).toEqual([pozniej]);
    expect(wynik.addedPatientCount).toBe(0);
    expect(krok, 'x1 czekała na fazę przeniesień').toBe('faza przeniesień');
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — stan zastany po kodzie sprzed zmiany', () => {
  // Stany zmierzone na `audyt` 2df41a8 po akcji i 2 rundach synchronizacji (skrypt krytyka e2-stan-zastany): liczniki
  // rozjechane, w modelu krzyżowym także różni właściciele na obu urządzeniach; wersje przeniesione bez podbicia rev.
  // Odtwarzamy je wprost w magazynie (kod sprzed zmiany nie jest dostępny w CI): po zwykłej synchronizacji, w której
  // każde urządzenie ma wszystkie wersje, ustawiamy właściciela i licznik każdej karty jak w tabeli.
  // [CZERWONY na audyt] (i na wariancie badacza W2e) — licznik przyrostowy nie naprawiał się nigdy.
  const STANY = {
    'X → Y, chmura-AB': {
      model: 'chmura-AB', kier: 'XdoY',
      A: { X: [1, ['x3']], Y: [5, ['x1', 'x2', 'y1', 'y2', 'ym']] },
      B: { X: [3, ['x3']], Y: [5, ['x1', 'x2', 'y1', 'y2', 'ym']] },
    },
    'X → Y, chmura-BA': {
      model: 'chmura-BA', kier: 'XdoY',
      A: { X: [3, ['x1', 'x2', 'x3']], Y: [5, ['y1', 'y2', 'ym']] },
      B: { X: [3, ['x1', 'x2', 'x3']], Y: [3, ['y1', 'y2', 'ym']] },
    },
    'X → Y, krzyżowa': {
      model: 'krzyzowa', kier: 'XdoY',
      A: { X: [3, ['x3']], Y: [7, ['x1', 'x2', 'y1', 'y2', 'ym']] },
      B: { X: [5, ['x1', 'x2', 'x3']], Y: [5, ['y1', 'y2', 'ym']] },
    },
    'Y → X, chmura-AB': {
      model: 'chmura-AB', kier: 'YdoX',
      A: { X: [3, ['x1', 'x2', 'xm']], Y: [3, ['y1', 'y2', 'y3']] },
      B: { X: [5, ['x1', 'x2', 'xm']], Y: [3, ['y1', 'y2', 'y3']] },
    },
    'Y → X, chmura-BA': {
      model: 'chmura-BA', kier: 'YdoX',
      A: { X: [5, ['x1', 'x2', 'xm', 'y1', 'y2']], Y: [3, ['y3']] },
      B: { X: [5, ['x1', 'x2', 'xm', 'y1', 'y2']], Y: [1, ['y3']] },
    },
    'Y → X, krzyżowa': {
      model: 'krzyzowa', kier: 'YdoX',
      A: { X: [5, ['x1', 'x2', 'xm']], Y: [5, ['y1', 'y2', 'y3']] },
      B: { X: [7, ['x1', 'x2', 'xm', 'y1', 'y2']], Y: [3, ['y3']] },
    },
  };

  async function ustawStan(d, karty, et, tabela) {
    const id = (nazwa) => idPo(et, nazwa);
    for (const [nazwaKarty, [licznikKarty, wersje]] of Object.entries(tabela)) {
      const pid = karty[nazwaKarty];
      for (const nazwa of wersje) {
        const sid = id(nazwa);
        let rekord = null;
        for (const p of Object.values(karty)) {
          rekord = (await d.baza.listSnapshotsForUser(d.uid, p)).find((s) => s.snapshotId === sid) || rekord;
        }
        expect(rekord, `${d.nazwa}: wersja ${nazwa} jest w magazynie`).toBeTruthy();
        // Przeniesienie jak na starym kodzie: inny właściciel, rev bez zmian.
        await d.baza.putSnapshotForUser(d.uid, Object.assign({}, rekord, { patientId: pid }));
      }
      const rek = await d.baza.getPatientForUser(d.uid, pid);
      await d.baza.putPatientForUser(d.uid, Object.assign({}, rek, { snapshotCount: licznikKarty }));
    }
    for (const t of await d.baza.listTombstonesForUser(d.uid)) await d.baza.removeTombstoneForUser(d.uid, t.patientId);
  }

  it.each(Object.keys(STANY).flatMap((n) => KOLEJNOSCI.map((k) => [n, k])))('%s (%s): po 4 rundach na nowym kodzie liczniki = liczba wersji, A = B, nic nie ginie', async (nazwa, kolejnosc) => {
    const s = STANY[nazwa];
    const { log, koniec, ctx } = await przebieg({
      model: s.model,
      opcjeUrzadzen: { archiwalna: true },
      kolejnosc,
      rundy: 4,
      akcje: async (c) => {
        // Wersje jak po scaleniu na starym kodzie, ale zapisane zwykle (ym / xm to wersje karty docelowej), potem
        // zwykła synchronizacja, aż każde urządzenie ma wszystkie wersje.
        const sync = chmura();
        if (s.kier === 'XdoY') {
          c.et[(await zapiszWersje(c.A, c.Y, [60, 66, 70])).snapshotId] = 'ym';
          await chwila(5);
          c.et[(await zapiszWersje(c.B, c.X, [60, 66, 72])).snapshotId] = 'x3';
        } else {
          c.et[(await zapiszWersje(c.B, c.X, [60, 66, 70])).snapshotId] = 'xm';
          await chwila(5);
          c.et[(await zapiszWersje(c.A, c.Y, [60, 66, 72])).snapshotId] = 'y3';
        }
        await sync(c.A); await sync(c.B); await sync(c.A);
        await ustawStan(c.A, c.karty, c.et, s.A);
        await ustawStan(c.B, c.karty, c.et, s.B);
        await aktualizujHistorycznyMagazyn(c.A);
        await aktualizujHistorycznyMagazyn(c.B);
        // W chmurze stan urządzenia, które wysyłało ostatnie (chmura-AB: B, chmura-BA: A).
        await c.sync.wyslij(s.model === 'chmura-BA' ? c.A : c.B);
      },
    });
    const start = log[0];
    expect(rozjazdy(start).length, 'stan zastany ma rozjechane liczniki').toBeGreaterThan(0);
    expect(rozjazdy(koniec)).toEqual([]);
    expect(koniec.zbiezne).toBe(true);
    expect(utracone(log)).toEqual([]);
    // Właściciel wersji przeniesionych „po staremu”: tam, gdzie urządzenia się zgadzały — bez zmian; gdzie się różniły
    // (krzyżowa) — remis (ta sama rev i chwila zmiany) rozstrzyga mniejszy patientId, tak samo na obu.
    const przeniesione = s.kier === 'XdoY' ? ['x1', 'x2'] : ['y1', 'y2'];
    const wlA = przeniesione.map((w) => koniec.A.wlasciciel[w]);
    if (s.model === 'krzyzowa') expect(wlA).toEqual(przeniesione.map(() => (ctx.X < ctx.Y ? 'X' : 'Y')));
    else expect(wlA).toEqual(przeniesione.map((w) => Object.keys(s.A).find((k) => s.A[k][1].includes(w))));
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — wyścig z zapisem tej karty w innej karcie przeglądarki', () => {
  // Na B zapis nowej wersji X (savePatient, blokada X) stoi tuż przed zapisem rekordu karty X, a w tym czasie
  // synchronizacja scala ładunek A po „Scal pacjentów” X → Y.
  //   przeniesienie: B zapisał x3 PO scaleniu na A — nagrobek X przegrywa, x1 i x2 przechodzą pod Y w fazie przeniesień
  //                  (blokady X i Y), więc synchronizacja czeka na zapis X;
  //   cofnięte usunięcie: B zapisał x3 PRZED scaleniem — na starcie nagrobek X wygrywa, x1 i x2 przechodzą pod Y od razu,
  //                  a usunięcie X czeka na blokadę i widzi świeży zapis x4: karta zostaje.
  // [CZERWONY na audyt] oba tryby: X licznik 4 przy 2 wersjach.
  const TRYBY_BLOKAD = { 'kolejka strony': () => null, 'atrapa Web Locks': () => atrapaLocks() };
  for (const [nazwaBlokad, locks] of Object.entries(TRYBY_BLOKAD)) {
    it.each([['przeniesienie', 'X<Y'], ['przeniesienie', 'X>Y'], ['cofnięte usunięcie', 'X<Y'], ['cofnięte usunięcie', 'X>Y']])(`%s (${nazwaBlokad}, %s): X [x3 x4] licznik 2, Y 5/5`, async (tryb, kolejnosc) => {
      const A = await urzadzenie('A');
      const B = await urzadzenie('B', { locks: locks() });
      const X = await karta(A.v);
      await chwila(4);
      const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
      await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
      await chwila(5);
      if (tryb === 'cofnięte usunięcie') { await zapiszWersje(B, X, [60, 66, 72]); await chwila(5); }
      await A.v.mergePatients(X, Y);
      if (tryb === 'przeniesienie') { await chwila(5); await zapiszWersje(B, X, [60, 66, 72]); }
      const ladunekA = kopia(await A.v.exportSyncPayload());
      await chwila(5);
      const p = B.pulapka('putPatientForUser', (uid, rek) => rek && rek.patientId === X);
      const zapisX = zapiszWersje(B, X, [60, 66, 72, 78]);
      await p.osiagnieta;
      let koniecSync = false;
      const sync = B.v.mergeSyncPayload(ladunekA).then(() => { koniecSync = true; });
      await chwila(30);
      const czekala = !koniecSync;
      p.zwolnij();
      await zapisX;
      await sync;
      const rekX = await B.baza.getPatientForUser(B.uid, X);
      const wX = await B.baza.listSnapshotsForUser(B.uid, X);
      expect(wX.length).toBe(2);
      expect(rekX.snapshotCount, 'licznik X = liczba wersji').toBe(2);
      const rekY = await B.baza.getPatientForUser(B.uid, Y);
      const wY = await B.baza.listSnapshotsForUser(B.uid, Y);
      expect([rekY.snapshotCount, wY.length]).toEqual([5, 5]);
      expect(czekala, 'synchronizacja czekała na blokadę X').toBe(true);
    }, CZAS);

    // [CZERWONY na audyt — x1 i x2 przechodziły pod Y od razu, bez porównania i bez blokady X, a zapis poprawki
    // wpisywał x1 z powrotem pod X: licznik X 3 przy 2 wersjach] Poprawka x1 w X (inna karta przeglądarki) stoi tuż przed
    // zapisem, trzymając blokadę X; w tym czasie synchronizacja decyduje (x1 w rev 0, ładunek A ma rev 1 → przenieść)
    // i czeka w fazie przeniesień na blokadę X. Po zapisie poprawki x1 ma rev 1 i późniejszą chwilę zmiany — jest
    // nowszy niż rekord z ładunku, więc faza przeniesień (świeży odczyt) go nie przenosi; x2 przechodzi.
    it.each(KOLEJNOSCI)(`poprawka x1 w trakcie scalania (${nazwaBlokad}, %s): x1 zostaje pod X z poprawką, x2 przechodzi pod Y`, async (kolejnosc) => {
      const A = await urzadzenie('A');
      const B = await urzadzenie('B', { locks: locks() });
      const X = await karta(A.v);
      await chwila(4);
      const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
      await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
      const et = await etykiety(B, { X, Y });
      const x1 = idPo(et, 'x1'), x2 = idPo(et, 'x2');
      await chwila(5);
      await A.v.mergePatients(X, Y);
      await chwila(5);
      await zapiszWersje(B, X, [60, 66, 72]);
      const ladunekA = kopia(await A.v.exportSyncPayload());
      await chwila(5);
      const p = B.pulapka('putSnapshotForUser', (uid, rek) => rek && rek.snapshotId === x1 && rek.patientId === X);
      const poprawka = B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true });
      await p.osiagnieta;
      const sync = B.v.mergeSyncPayload(ladunekA);
      await chwila(30);
      p.zwolnij();
      await poprawka;
      await sync;
      const wX = (await B.baza.listSnapshotsForUser(B.uid, X)).map((s) => s.snapshotId);
      const wY = (await B.baza.listSnapshotsForUser(B.uid, Y)).map((s) => s.snapshotId);
      expect(wX).toContain(x1);
      expect(wY).toContain(x2);
      expect(wY).not.toContain(x1);
      expect(await trescWersji(B, X, x1)).toBe('61:120.5');
      expect((await B.baza.getPatientForUser(B.uid, X)).snapshotCount).toBe(wX.length);
      expect((await B.baza.getPatientForUser(B.uid, Y)).snapshotCount).toBe(wY.length);
    }, CZAS);
  }
});

describe('P-SYNC-WLASCICIEL — „zabierz” a poprawka wersji w innej karcie przeglądarki (uwaga Codex P1 do #689)', () => {
  // A scala X → Y; B (inna karta przeglądarki) poprawia x1 w X. Ładunek A ma x1 pod Y i nagrobek X, który na B wygrywa
  // (X w zbiorze N), więc decyzja dla x1 to „zabierz”. Do tej poprawki „zabierz” zapisywało x1 pod Y od razu, pod samą
  // blokadą Y: poprawka odczytana przed przeniesieniem i zapisana po nim (blokada X) wpisywała x1 z powrotem pod X,
  // a usunięcie X (nagrobek) kasowało x1 razem z kartą — Y licznik 5 przy 4 wersjach, x1 nigdzie. Poprawka zapisana
  // między decyzją a przeniesieniem znikała pod treścią z ładunku (decyzja na odczycie sprzed poprawki). Teraz
  // „zabierz” idzie fazą przeniesień: blokady X i Y w kolejności rosnących id, świeży odczyt x1, treść nowsza z dwóch
  // (późniejsza chwila zmiany), a wersja przechodzi zawsze — X i tak znika.
  // [CZERWONE na 32b6557 — wszystkie 16: x1 nigdzie (Y 5/4, F 2/1) albo x1 pod Y z 60.] Wada starsza niż #689: na
  // 2df41a8 (stan sprzed #689, ten sam scenariusz na tamtym sejfie; testy wyżej używają getSnapshotForUser magazynu
  // w pamięci, którego tam nie było) x1 ginie tak samo; poprawka zapisana „między decyzją a przeniesieniem” — tam bez
  // decyzji, wersja szła pod Y od razu z treścią z ładunku — czekała na blokadę usunięcia X i kończyła się odmową
  // PATIENT_DELETED, x1 pod Y z 60.
  const BLOKADY = { 'kolejka strony': () => null, 'atrapa Web Locks': () => atrapaLocks() };

  async function przygotuj(kolejnosc, locks) {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B', { locks });
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    const et = await etykiety(B, { X, Y });
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    await chwila(5);
    return { A, B, X, Y, et, x1: idPo(et, 'x1') };
  }
  async function czekajNa(warunek, maxMs) {
    const koniec = Date.now() + maxMs;
    while (Date.now() < koniec) {
      if (await warunek()) return true;
      await chwila(5);
    }
    return false;
  }
  const gdzie = async (c, snapshotId) => ((await c.B.baza.getSnapshotForUser(c.B.uid, snapshotId)) || {}).patientId || null;
  // Wynik scalania jak przed poprawką (zmierzone na 32b6557): ym dopisana, x1 i x2 zabrane spod X — 3 dodane wersje,
  // y1 i y2 pominięte, Y scalona, X usunięta (w fazie przeniesień albo nagrobkiem).
  async function sprawdzKoniec(c, wynik, tresc) {
    expect([wynik.addedSnapshotCount, wynik.skippedSnapshotCount, wynik.updatedSnapshotCount], 'wersje: dodane, pominięte, zmienione').toEqual([3, 2, 0]);
    expect([wynik.mergedPatientCount, wynik.addedPatientCount, wynik.deletedPatientCount], 'karty: scalone, dodane, usunięte').toEqual([1, 0, 1]);
    const s = await stan(c.B, c.et);
    expect(s.karty.Y, 'Y ze wszystkimi wersjami, licznik = liczba wersji').toEqual(karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']));
    expect(s.karty.X, 'X znika (nagrobek wygrywa)').toBeUndefined();
    expect(s.nagrobki).toEqual(['X']);
    expect(s.sieroty, 'wersje bez karty').toBe(0);
    expect(await trescWersji(c.B, c.Y, c.x1), 'treść x1 — późniejsza zmiana').toBe(tresc);
  }

  for (const [nazwaBlokad, locks] of Object.entries(BLOKADY)) {
    // Poprawka x1 na B odczytała x1 pod X i stoi tuż przed zapisem, trzymając blokadę X; w tym czasie B scala ładunek A.
    // Zwalniamy ją, gdy scalanie czeka na blokadę X (atrapa Web Locks to zgłasza) albo gdy x1 już przeszła pod Y (kod
    // sprzed poprawki), najpóźniej po 500 ms. Do zwolnienia x1 musi leżeć pod X: przeniesienie wymaga blokady X.
    it.each(KOLEJNOSCI)(`poprawka x1 w X odczytana przed przeniesieniem, zapisana po nim (${nazwaBlokad}, %s): x1 pod Y z poprawką, nic nie ginie`, async (kolejnosc) => {
      const c = await przygotuj(kolejnosc, locks());
      const ladunekA = kopia(await c.A.v.exportSyncPayload());
      const p = c.B.pulapka('putSnapshotForUser', (uid, rek) => rek && rek.snapshotId === c.x1 && rek.patientId === c.X);
      const poprawka = c.B.v.updateSnapshotPayload(c.X, c.x1, zapis([61]), { preserveSavedAt: true });
      await p.osiagnieta;
      let czeka = false;
      const sync = c.B.v.mergeSyncPayload(ladunekA, { onLockWait: () => { czeka = true; } });
      await czekajNa(async () => czeka || (await gdzie(c, c.x1)) === c.Y, 500);
      const x1PrzedZwolnieniem = await gdzie(c, c.x1);
      p.zwolnij();
      await poprawka;
      const wynik = await sync;
      expect(x1PrzedZwolnieniem, 'x1 nie przechodzi pod Y, dopóki inna karta trzyma blokadę X').toBe(c.X);
      await sprawdzKoniec(c, wynik, '61:120.5');
    }, CZAS);

    // Decyzja dla x1 przeczytała x1 pod X (rev 0, treść 60) i stoi przed odczytem rekordu karty X; w tym czasie poprawka
    // x1 w X kończy się w całości (blokada X wolna — scalanie trzyma tylko Y). Przeniesienie musi przeczytać x1 świeżo:
    // poprawka (61) jest późniejsza niż treść z ładunku.
    it.each(KOLEJNOSCI)(`poprawka x1 w X zapisana między decyzją a przeniesieniem (${nazwaBlokad}, %s): świeży odczyt — x1 pod Y z poprawką`, async (kolejnosc) => {
      const c = await przygotuj(kolejnosc, locks());
      const ladunekA = kopia(await c.A.v.exportSyncPayload());
      expect(ladunekA.patients.find((q) => q.patientId === c.Y).snapshots[0].snapshotId, 'x1 pierwsza w ładunku').toBe(c.x1);
      const p = c.B.pulapka('getPatientForUser', (uid, pid) => pid === c.X);
      const sync = c.B.v.mergeSyncPayload(ladunekA);
      const krok = await Promise.race([p.osiagnieta.then(() => 'decyzja'), sync.then(() => 'koniec')]);
      const poprawka = c.B.v.updateSnapshotPayload(c.X, c.x1, zapis([61]), { preserveSavedAt: true })
        .then(() => 'zapisana', (er) => (er && er.code) || String(er));
      await Promise.race([poprawka, chwila(500)]);
      p.zwolnij();
      const wynik = await sync;
      expect(krok, 'decyzja dla x1 czyta rekord karty X').toBe('decyzja');
      expect(await poprawka).toBe('zapisana');
      await sprawdzKoniec(c, wynik, '61:120.5');
    }, CZAS);

    // Jak pierwszy przypadek, ale A poprawia x1 pod Y PÓŹNIEJ niż B w X (chwila zmiany poprawki B jest ustalona przed jej
    // wstrzymaniem). Reguła treści: późniejsza chwila zmiany — wygrywa 62 z ładunku; x1 nie ginie.
    it.each(KOLEJNOSCI)(`poprawka x1 pod Y na A późniejsza niż wstrzymana poprawka w X na B (${nazwaBlokad}, %s): wygrywa późniejsza, nic nie ginie`, async (kolejnosc) => {
      const c = await przygotuj(kolejnosc, locks());
      const p = c.B.pulapka('putSnapshotForUser', (uid, rek) => rek && rek.snapshotId === c.x1 && rek.patientId === c.X);
      const poprawka = c.B.v.updateSnapshotPayload(c.X, c.x1, zapis([61]), { preserveSavedAt: true });
      await p.osiagnieta;
      await chwila(5);
      await c.A.v.updateSnapshotPayload(c.Y, c.x1, zapis([62]), { preserveSavedAt: true });
      const ladunekA = kopia(await c.A.v.exportSyncPayload());
      let czeka = false;
      const sync = c.B.v.mergeSyncPayload(ladunekA, { onLockWait: () => { czeka = true; } });
      await czekajNa(async () => czeka || (await gdzie(c, c.x1)) === c.Y, 500);
      p.zwolnij();
      await poprawka;
      const wynik = await sync;
      await sprawdzKoniec(c, wynik, '62:121');
    }, CZAS);

    // Karty F z ładunku tu nie ma, a wszystkie jej wersje leżą pod X ze zbioru N (ładunek jak delta nagrobka X z kartą
    // celu, którą to urządzenie widzi pierwszy raz). F powstaje w fazie przeniesień — jak dotąd liczona jako dodana karta —
    // z x1 z poprawką wstrzymaną w trakcie scalania. [CZERWONY na 32b6557: F 2/1, x1 skasowana razem z X]
    it.each(['<F', '>F'])(`karta F, której tu nie ma, zabiera x1 i x2 spod X; poprawka x1 wstrzymana (${nazwaBlokad}, X%s): F założona w fazie przeniesień z poprawką`, async (kolejnosc) => {
      const B = await urzadzenie('B', { locks: locks() });
      const X = await karta(B.v);
      const p0 = kopia(await B.v.exportSyncPayload());
      const kX = p0.patients.find((q) => q.patientId === X);
      const [x1, x2] = kX.snapshots.map((q) => q.snapshotId);
      const F = idWzgledem(X, kolejnosc === '<F');
      await chwila(5);
      const ladunek = await deltaDoNowejKarty(B, X, F);
      await chwila(5);
      const p = B.pulapka('putSnapshotForUser', (uid, rek) => rek && rek.snapshotId === x1 && rek.patientId === X);
      const poprawka = B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true });
      await p.osiagnieta;
      let czeka = false;
      const sync = B.v.mergeSyncPayload(ladunek, { onLockWait: () => { czeka = true; } });
      const polozenie = async () => ((await B.baza.getSnapshotForUser(B.uid, x1)) || {}).patientId || null;
      await czekajNa(async () => czeka || (await polozenie()) === F, 500);
      const x1PrzedZwolnieniem = await polozenie();
      p.zwolnij();
      await poprawka;
      const wynik = await sync;
      expect(x1PrzedZwolnieniem, 'x1 nie przechodzi pod F, dopóki inna karta trzyma blokadę X').toBe(X);
      const et = { [X]: 'X', [F]: 'F', [x1]: 'x1', [x2]: 'x2' };
      const s = await stan(B, et);
      expect(s.karty).toEqual({ F: karta2(2, ['x1', 'x2']) });
      expect(s.nagrobki).toEqual(['X']);
      expect(s.sieroty).toBe(0);
      expect(await trescWersji(B, F, x1)).toBe('61:120.5');
      expect([wynik.addedSnapshotCount, wynik.mergedPatientCount, wynik.addedPatientCount, wynik.deletedPatientCount]).toEqual([2, 0, 1, 1]);
    }, CZAS);
  }
});

describe('P-SYNC-WLASCICIEL-2 — inna karta przeglądarki zmienia Y albo X między decyzją „zabierz” a fazą przeniesień (uwagi recenzentów do poprawki uwagi Codex P1)', () => {
  // Poprawka uwagi Codex P1 (blok wyżej) przeniosła „zabierz” do fazy przeniesień. Między decyzją (krok karty Y w pętli
  // pacjentów) a fazą inna karta przeglądarki może zmienić Y albo X. Na 32b6557 x1 i x2 leżały wtedy już pod Y i dzieliły
  // jej los. Na pierwszej wersji poprawki (57dd05a):
  //   - „Scal pacjentów” Y → W: faza widziała nagrobek Y i zostawiała x1 pod X, a usunięcie X kasowało ją razem z kartą —
  //     x1 i x2 znikały na B, w chmurze, na C i (po scaleniu eksportu B) na A; scalenie wpuszczone przez kolejkę blokad
  //     między wpisy fazy — tak samo x2;
  //   - „Usuń pacjenta” X (bez wpisów kosza): faza nie znajdowała x1 pod X i niczego nie zapisywała — Y bez x1 i x2 na B,
  //     w chmurze i na C aż do kolejnej synchronizacji A;
  //   - zapis Y (imię, data urodzenia): faza wpisywała starszy nagłówek z ładunku z nowszą chwilą zapisu karty.
  // Teraz faza odtwarza wynik z 32b6557: wersja idzie za pozostałymi wersjami Y (Bsw_nastepca, rev + 1 jak przy
  // „Scal pacjentów”), wersja, której nie ma tu nigdzie ani w koszu (pod żadną kartą), trafia pod Y z nowszą z dwóch
  // treści z odczytu w chwili decyzji (Bsw_bezSladu, Bsw_odloz — uwagi recenzentów do eb81091), a nagłówek z ładunku
  // wchodzi tylko wtedy, gdy zapis z ładunku nie jest starszy niż tutejszy. Okno V1: pułapka na kroku karty Z (po kroku Y,
  // przed fazą), akcja kończy się w oknie; okno V2: pułapka na zapisie x1 pod Y w fazie, akcja czeka w kolejce blokad
  // i wchodzi między wpisy x1 i x2. [Na 57dd05a czerwone 28 z 40 — oznaczone; na 32b6557 czerwone tylko testy kosza
  // i „Scal pacjentów” X → W (8) — tam x1 leży w oknie już pod Y, więc kosz w X odmawia, a scalenie X → W jej nie bierze.]
  // Dane FIKCYJNE.
  const BLOKADY = { 'kolejka strony': () => null, 'atrapa Web Locks': () => atrapaLocks() };
  const OKNA = ['V1', 'V2'];
  const jestGdzies = (s, nazwa) => Object.values(s.karty).some((k) => k.wersje.includes(nazwa));

  // A: X [x1 x2], Y [y1 y2], W [w1 w2]; pełna synchronizacja A → B → C. A scala X → Y (ym), zakłada Z [z1 z2] i scala
  // stan chmury. Ładunek A z kartą Y na początku (bezYm — bez nowej wersji Y, jak delta karty Y, której B ma już głowę):
  // B decyduje „zabierz” dla x1 i x2 w kroku Y. akcja(c) — inna karta przeglądarki na B, w oknie V1 albo V2. Potem B
  // wysyła pełny eksport, a C, A, B i C kolejno pobierają, scalają i wysyłają (chmura jak vilda_sync.js).
  // przed(c) — zmiana na B po pełnej synchronizacji, a przed „Scal pacjentów” X → Y na A (A i C jej nie znają).
  async function wyscig({ kolejnosc, locks, okno, akcja, bezOdczytuPoKluczu = false, bezYm = false, przed = null }) {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B', { locks, bezOdczytuPoKluczu });
    const C = await urzadzenie('C');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
    await chwila(4);
    // W — inny pacjent (Wiktor): nagłówek karty-następcy nie może przyjąć nagłówka Y z ładunku
    const zW = (wieki) => { const z = zapis(wieki); z.name = 'Testowy Wiktor'; z.user.firstName = 'Wiktor'; return z; };
    const W = (await A.v.savePatient(zW([50]), { dedup: false })).patientId;
    await chwila(4);
    await A.v.savePatient(zW([50, 56]), { patientId: W, dedup: false });
    let blob = kopia(await A.v.exportSyncPayload());
    for (const d of [B, C]) { await d.v.mergeSyncPayload(kopia(blob)); blob = kopia(await d.v.exportSyncPayload()); }
    const et = await etykiety(A, { X, Y, W });
    if (przed) await przed({ A, B, C, X, Y, W, et, x1: idPo(et, 'x1'), x2: idPo(et, 'x2') });
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    await chwila(5);
    const Z = await karta(A.v);
    await etykiety(A, { Z }, et);
    await A.v.mergeSyncPayload(kopia(blob));
    const wysylka = await urzadzenie('Nadawca', { zKodu: A });
    await wysylka.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    if (bezYm) await wysylka.v.deleteSnapshot(Y, idPo(et, 'ym'));
    // Kolejność enumeracji bazy nadawcy wyznacza kontrolowane okno wyścigu Y, następnie Z.
    // Sam eksport odczytuje i sprawdza każdą kartę, a jego podpis i treść trafiają do B w całości.
    const lista = wysylka.baza.listPatientsForUser.bind(wysylka.baza);
    wysylka.baza.listPatientsForUser = async uid => {
      const rows = await lista(uid);
      return [...rows.filter(row => row.patientId === Y), ...rows.filter(row => row.patientId !== Y)];
    };
    blob = await wysylka.v.exportSyncPayload();
    expect(blob.patients[0].patientId).toBe(Y);
    const c = { A, B, C, X, Y, Z, W, et, x1: idPo(et, 'x1'), x2: idPo(et, 'x2') };
    const p = okno === 'V1' ? B.pulapka('getPatientForUser', (uid, pid) => pid === Z)
      : B.pulapka('putSnapshotForUser', (uid, r) => r && r.snapshotId === c.x1 && r.patientId === Y);
    const sync = B.v.mergeSyncPayload(kopia(blob));
    await p.osiagnieta;
    const akcjaW = Promise.resolve().then(() => akcja(c)).then(() => 'ok', (er) => (er && (er.code || er.message)) || 'blad');
    if (okno === 'V1') await akcjaW;
    else await chwila(30);
    p.zwolnij();
    const w = await sync;
    const log = {
      akcja: await akcjaW,
      wynik: [w.addedSnapshotCount, w.skippedSnapshotCount, w.mergedPatientCount, w.addedPatientCount, w.deletedPatientCount],
      B1: await stan(B, et),
    };
    blob = kopia(await B.v.exportSyncPayload());
    await C.v.mergeSyncPayload(kopia(blob)); blob = kopia(await C.v.exportSyncPayload());
    log.C1 = await stan(C, et);
    for (const d of [A, B, C]) { await d.v.mergeSyncPayload(kopia(blob)); blob = kopia(await d.v.exportSyncPayload()); }
    log.A2 = await stan(A, et);
    log.B2 = await stan(B, et);
    log.C2 = await stan(C, et);
    return { c, log };
  }
  const scalYdoW = async (c) => { c.et[(await c.B.v.mergePatients(c.Y, c.W)).snapshotId] = 'wmB'; };
  const usunX = (c) => c.B.v.removePatient(c.X);
  // Zmiana x2 w X na B, zanim B dowie się o „Scal pacjentów” X → Y na A: poprawka pomiaru (66 → 71 mies.) albo przypięcie.
  // Treść x2 z ładunku A: 60, 66, bez przypięcia.
  const ZMIANY_X2 = [
    ['poprawka pomiaru', (q) => q.B.v.updateSnapshotPayload(q.X, q.x2, zapis([60, 71]), { preserveSavedAt: true }), '60:120,71:125.5'],
    ['przypięcie', (q) => q.B.v.setSnapshotPinned(q.X, q.x2, true), '60:120,66:123 przypięta'],
  ];
  const opisWersji = async (d, patientId, snapshotId) => {
    const p = await d.v.getPatient(patientId);
    const s = p && p.snapshots.find((q) => q.snapshotId === snapshotId);
    return s ? pomiaryZ(s.payload) + (s.payload && s.payload._pinned ? ' przypięta' : '') : null;
  };
  const rev = async (d, patientId, snapshotId) => mt((await d.baza.listSnapshotsForUser(d.uid, patientId)).find((q) => q.snapshotId === snapshotId));
  const mt = (s) => (s && typeof s.rev === 'number' ? s.rev : null);

  for (const [nazwaBlokad, locks] of Object.entries(BLOKADY)) {
    for (const okno of OKNA) {
      // [CZERWONY na 57dd05a: V1 — x1 i x2 nigdzie na B, C i A (W 6/6); V2 — x2 nigdzie (W 7/7)]
      it.each(KOLEJNOSCI)(`„Scal pacjentów” Y → W w innej karcie (${okno}, ${nazwaBlokad}, %s): x1 i x2 pod W na B, C i A, jak na 32b6557`, async (kolejnosc) => {
        const { c, log } = await wyscig({ kolejnosc, locks: locks(), okno, akcja: scalYdoW });
        expect(log.akcja).toBe('ok');
        const oczekiwane = { W: karta2(8, ['w1', 'w2', 'wmB', 'x1', 'x2', 'y1', 'y2', 'ym']), Z: karta2(2, ['z1', 'z2']) };
        for (const d of ['B1', 'C1', 'A2', 'B2', 'C2']) {
          expect(log[d].karty, d).toEqual(oczekiwane);
          expect(log[d].nagrobki, `nagrobki ${d}`).toEqual(['X', 'Y']);
          expect(log[d].sieroty, `wersje bez karty ${d}`).toBe(0);
        }
        // wynik scalania jak na 32b6557: ym, x1, x2, z1, z2 dodane; y1, y2, w1, w2 pominięte; Y i W scalone, Z dodana,
        // X usunięta
        expect(log.wynik).toEqual([5, 4, 2, 1, 1]);
        // rev jak po „Scal pacjentów” Y → W na 32b6557: 1 (scalenie X → Y na A) + 1 (Y → W na B)
        expect([await rev(c.B, c.W, c.x1), await rev(c.B, c.W, c.x2)]).toEqual([2, 2]);
        // nagłówek W z „Scal pacjentów” Y → W, nie z ładunku Y
        const eW = (await c.B.v.listPatients()).find((q) => q.patientId === c.W);
        expect(eW.header.firstName).toBe('Wiktor');
      }, CZAS);

      // [CZERWONY na 57dd05a: V1 — Y 3/3 na B i na C, x1 i x2 wracają dopiero po synchronizacji A]
      it.each(KOLEJNOSCI)(`„Usuń pacjenta” X w innej karcie (${okno}, ${nazwaBlokad}, %s): x1 i x2 pod Y od razu na B i w chmurze`, async (kolejnosc) => {
        const { log } = await wyscig({ kolejnosc, locks: locks(), okno, akcja: usunX });
        expect(log.akcja).toBe('ok');
        const oczekiwane = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']), W: karta2(2, ['w1', 'w2']), Z: karta2(2, ['z1', 'z2']) };
        for (const d of ['B1', 'C1', 'A2', 'B2', 'C2']) {
          expect(log[d].karty, d).toEqual(oczekiwane);
          expect(log[d].nagrobki, `nagrobki ${d}`).toEqual(['X']);
          expect(log[d].sieroty, `wersje bez karty ${d}`).toBe(0);
        }
        expect(log.wynik).toEqual([5, 4, 2, 1, 0]);
      }, CZAS);

      // [CZERWONE na eb81091: x2 pod Y z treścią z ładunku (60, 66, bez przypięcia) na B, C i A — zmiana znika na
      // wszystkich urządzeniach, liczniki zgodne (Y 5/5)] B zmienia x2 w X przed synchronizacją, a w oknie „Usuń
      // pacjenta” X zabiera x2 razem z kartą (x2 leży jeszcze pod X — przeniesienie czeka na fazę). Na 32b6557 x2 leżała
      // w tym oknie już pod Y z nowszą z dwóch treści z odczytu w chwili decyzji; faza zapisuje ją tak samo (treść z chwili
      // decyzji, Bsw_odloz) — zmiana B zostaje na B, C i A.
      for (const [nazwaZmiany, zmiana, oczekiwana] of ZMIANY_X2) {
        it.each(KOLEJNOSCI)(`„Usuń pacjenta” X w innej karcie po zmianie x2 na B — ${nazwaZmiany} (${okno}, ${nazwaBlokad}, %s): x2 pod Y z tą zmianą na B, C i A`, async (kolejnosc) => {
          const { c, log } = await wyscig({ kolejnosc, locks: locks(), okno, akcja: usunX, przed: zmiana });
          expect(log.akcja).toBe('ok');
          const oczekiwane = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']), W: karta2(2, ['w1', 'w2']), Z: karta2(2, ['z1', 'z2']) };
          for (const d of ['B1', 'C1', 'A2', 'B2', 'C2']) {
            expect(log[d].karty, d).toEqual(oczekiwane);
            expect(log[d].sieroty, `wersje bez karty ${d}`).toBe(0);
          }
          for (const d of [c.B, c.C, c.A]) expect(await opisWersji(d, c.Y, c.x2), `x2 na ${d.nazwa}`).toBe(oczekiwana);
        }, CZAS);
      }
    }

    // Kontrola: „Usuń pacjenta” Y w oknie V1 — x1 i x2 znikają razem z Y (zamiar użytkownika), jak na 32b6557: faza nie
    // zakłada Y od nowa i nie zostawia wersji bez karty.
    it.each(KOLEJNOSCI)(`kontrola: „Usuń pacjenta” Y w innej karcie (V1, ${nazwaBlokad}, %s): x1 i x2 znikają z Y, Y nie wraca`, async (kolejnosc) => {
      const { c, log } = await wyscig({ kolejnosc, locks: locks(), okno: 'V1', akcja: (q) => q.B.v.removePatient(q.Y) });
      expect(log.akcja).toBe('ok');
      expect(log.B1.karty).toEqual({ W: karta2(2, ['w1', 'w2']), Z: karta2(2, ['z1', 'z2']) });
      expect(log.B1.nagrobki).toEqual(['X', 'Y']);
      expect(log.B1.sieroty).toBe(0);
      expect([jestGdzies(log.C2, 'x1'), jestGdzies(log.C2, 'x2'), c.et[c.Y]]).toEqual([false, false, 'Y']);
    }, CZAS);

    // x1 w koszu w oknie V1 (moveSnapshotToTrash w X, nagrobek wersji zapisany po starcie scalania): faza jej nie wskrzesza —
    // wynik jak przy koszu przed synchronizacją.
    it.each(KOLEJNOSCI)(`x1 do kosza w X w innej karcie (V1, ${nazwaBlokad}, %s): x1 zostaje w koszu, x2 pod Y`, async (kolejnosc) => {
      const { log } = await wyscig({ kolejnosc, locks: locks(), okno: 'V1', akcja: (q) => q.B.v.moveSnapshotToTrash(q.X, q.x1) });
      expect(log.akcja).toBe('ok');
      for (const d of ['B1', 'C2']) {
        expect(log[d].karty, d).toEqual({ Y: karta2(4, ['x2', 'y1', 'y2', 'ym']), W: karta2(2, ['w1', 'w2']), Z: karta2(2, ['z1', 'z2']) });
        expect(log[d].kosz, `kosz ${d}`).toEqual(['x1']);
        expect(log[d].sieroty).toBe(0);
      }
      // Bez utraty na żadnym urządzeniu: x1 w karcie albo w koszu. Znane ograniczenie (uwaga recenzenta do eb81091,
      // przyczyna starsza; ALGORITHMS.md, P-SYNC-WLASCICIEL-2, „Ograniczenia” (d)): nagrobek x1 niesie kartę X, a na A x1
      // leży już pod Y, więc A zostaje z x1 w Y i jednocześnie w koszu — na 32b6557 tak samo przy koszu x1 w X przed
      // synchronizacją B.
      for (const d of ['C1', 'A2', 'B2', 'C2']) expect(jestGdzies(log[d], 'x1') || log[d].kosz.includes('x1'), `x1 nie ginie ${d}`).toBe(true);
    }, CZAS);

    // [CZERWONY na eb81091: B1 — x1 pod Y i jednocześnie w koszu] „Scal pacjentów” X → Y w innej karcie B (to samo co
    // na A) i x1 do kosza z Y w oknie V1. Faza nie znajduje x1 pod X, a nagrobek x1 niesie kartę Y: faza sprawdza nagrobki
    // tej wersji niezależnie od karty (Bsw_bezSladu) i x1 nie wraca pod Y. Tak samo na 32b6557 (x1 tylko w koszu).
    it.each(KOLEJNOSCI)(`„Scal pacjentów” X → Y i x1 do kosza z Y w innej karcie (V1, ${nazwaBlokad}, %s): x1 tylko w koszu`, async (kolejnosc) => {
      const { log } = await wyscig({
        kolejnosc, locks: locks(), okno: 'V1',
        akcja: async (q) => {
          q.et[(await q.B.v.mergePatients(q.X, q.Y)).snapshotId] = 'ymB';
          await q.B.v.moveSnapshotToTrash(q.Y, q.x1);
        },
      });
      expect(log.akcja).toBe('ok');
      for (const d of ['B1', 'C1', 'A2', 'B2', 'C2']) {
        expect(jestGdzies(log[d], 'x1'), `x1 w karcie ${d}`).toBe(false);
        expect(log[d].kosz, `kosz ${d}`).toEqual(['x1']);
        expect(log[d].sieroty, `wersje bez karty ${d}`).toBe(0);
        expect(Object.values(log[d].karty).every((k) => k.licznik === k.wersje.length), `liczniki ${d}`).toBe(true);
      }
      expect(log.B1.karty.Y).toEqual(karta2(5, ['x2', 'y1', 'y2', 'ym', 'ymB']));
    }, CZAS);

    // „Scal pacjentów” X → W w oknie V1: x1 i x2 przeszły pod W (wybór użytkownika na B, jak przy scaleniu przed
    // synchronizacją) — faza ich nie zabiera i niczego nie dubluje. Dalej o właścicielu decyduje reguła wersji wspólnej
    // dwom kartom (P-SYNC-WLASCICIEL), jednakowo na wszystkich urządzeniach. [Na 32b6557 inny, też poprawny wynik: x1 i x2
    // leżały już pod Y, więc scalenie X → W ich nie brało.]
    it.each(KOLEJNOSCI)(`„Scal pacjentów” X → W w innej karcie (V1, ${nazwaBlokad}, %s): x1 i x2 zostają pod W, nic nie ginie`, async (kolejnosc) => {
      const { log } = await wyscig({ kolejnosc, locks: locks(), okno: 'V1', akcja: async (q) => { q.et[(await q.B.v.mergePatients(q.X, q.W)).snapshotId] = 'wmB'; } });
      expect(log.akcja).toBe('ok');
      expect(log.B1.karty).toEqual({ Y: karta2(3, ['y1', 'y2', 'ym']), W: karta2(5, ['w1', 'w2', 'wmB', 'x1', 'x2']), Z: karta2(2, ['z1', 'z2']) });
      expect(log.B1.nagrobki).toEqual(['X']);
      expect(log.B1.sieroty).toBe(0);
      const zrzut = (q) => JSON.stringify([Object.keys(q.karty).sort().map((k) => [k, q.karty[k]]), q.nagrobki, q.sieroty]);
      expect(zrzut(log.B2), 'B i C zgodne').toBe(zrzut(log.C2));
      for (const d of ['C1', 'A2', 'B2', 'C2']) {
        expect([jestGdzies(log[d], 'x1'), jestGdzies(log[d], 'x2')], d).toEqual([true, true]);
        expect(Object.values(log[d].karty).every((k) => k.licznik === k.wersje.length), `liczniki ${d}`).toBe(true);
      }
    }, CZAS);

    // [CZERWONY na 57dd05a: lista pacjentów — „Jan”, bez daty urodzenia] Zapis Y w oknie V1 (imię i data urodzenia):
    // nagłówek Y z tego zapisu, a nie starszy z ładunku.
    it.each(KOLEJNOSCI)(`zapis Y w innej karcie (V1, ${nazwaBlokad}, %s): nagłówek z nowszego zapisu, x1 i x2 pod Y`, async (kolejnosc) => {
      const { c, log } = await wyscig({
        kolejnosc, locks: locks(), okno: 'V1',
        akcja: async (q) => {
          const z = zapis([60, 66, 72]);
          z.name = 'Testowy Janusz'; z.user.firstName = 'Janusz'; z.user.dobISO = '2020-02-02';
          q.et[(await q.B.v.savePatient(z, { patientId: q.Y, dedup: false })).snapshotId] = 'y3';
        },
      });
      expect(log.akcja).toBe('ok');
      expect(log.B1.karty.Y).toEqual(karta2(6, ['x1', 'x2', 'y1', 'y2', 'y3', 'ym']));
      const eY = (await c.B.v.listPatients()).find((q) => q.patientId === c.Y);
      expect([eY.header.firstName, eY.header.dobISO]).toEqual(['Janusz', '2020-02-02']);
    }, CZAS);
  }

  // Ładunek bez nowej wersji Y: pod Y leżą tylko jej tutejsze wersje — po nich faza znajduje kartę W. Magazyn bez odczytu
  // wersji po kluczu (mapa właścicieli zbudowana przy decyzji, nieaktualna po scaleniu Y → W) — ta sama karta.
  // [CZERWONE na 57dd05a]
  for (const [nazwa, opcje] of Object.entries({ 'ładunek bez nowej wersji Y': { bezYm: true }, 'magazyn bez odczytu po kluczu': { bezOdczytuPoKluczu: true } })) {
    it.each(KOLEJNOSCI)(`„Scal pacjentów” Y → W w innej karcie (V1, ${nazwa}, %s): x1 i x2 pod W na B`, async (kolejnosc) => {
      const { log } = await wyscig({ kolejnosc, locks: atrapaLocks(), okno: 'V1', akcja: scalYdoW, ...opcje });
      expect(log.akcja).toBe('ok');
      const wersjeW = ['w1', 'w2', 'wmB', 'x1', 'x2', 'y1', 'y2'].concat(opcje.bezYm ? [] : ['ym']);
      expect(log.B1.karty).toEqual({ W: karta2(wersjeW.length, wersjeW), Z: karta2(2, ['z1', 'z2']) });
      expect(log.B1.nagrobki).toEqual(['X', 'Y']);
      expect(log.B1.sieroty).toBe(0);
    }, CZAS);
  }

  // Karta F, której B nie ma, zabiera x1 i x2 spod X (ładunek jak delta nagrobka X z kartą celu); F powstaje w fazie przy
  // x1, a „Scal pacjentów” F → W wchodzi między wpisy x1 i x2. Po F zostaje tylko x1 przeniesiona w tej fazie — po niej
  // faza znajduje W. [CZERWONY na 57dd05a: x2 nigdzie, W 4/4]
  for (const [nazwaBlokad, locks] of Object.entries(BLOKADY)) {
    it.each(['<F', '>F'])(`karta F, której tu nie ma, i „Scal pacjentów” F → W między wpisami fazy (${nazwaBlokad}, X%s): x1 i x2 pod W`, async (kolejnosc) => {
      const B = await urzadzenie('B', { locks: locks() });
      const X = await karta(B.v);
      await chwila(4);
      const W = await karta(B.v);
      const p0 = kopia(await B.v.exportSyncPayload());
      const et = await etykiety(B, { X, W });
      const kX = p0.patients.find((q) => q.patientId === X);
      const F = idWzgledem(X, kolejnosc === '<F');
      et[F] = 'F';
      await chwila(5);
      const ladunek = await deltaDoNowejKarty(B, X, F);
      await chwila(5);
      const pierwsza = kX.snapshots[0].snapshotId;
      const p = B.pulapka('putSnapshotForUser', (uid, rek) => rek && rek.snapshotId === pierwsza && rek.patientId === F);
      const sync = B.v.mergeSyncPayload(ladunek);
      await p.osiagnieta;
      const scal = B.v.mergePatients(F, W).then((r) => { et[r.snapshotId] = 'wm'; return 'ok'; }, (er) => (er && (er.code || er.message)) || 'blad');
      await chwila(30);
      p.zwolnij();
      const wynik = await sync;
      expect(await scal).toBe('ok');
      const s = await stan(B, et);
      expect(s.karty).toEqual({ W: karta2(5, ['w1', 'w2', 'wm', 'x1', 'x2']) });
      expect(s.nagrobki).toEqual(['F', 'X']);
      expect(s.sieroty).toBe(0);
      expect([wynik.addedSnapshotCount, wynik.addedPatientCount, wynik.deletedPatientCount]).toEqual([2, 1, 1]);
    }, CZAS);
  }
});

describe('P-SYNC-WLASCICIEL — liczniki i przypadki brzegowe', () => {
  // [CZERWONY na audyt — licznik 6 przy 3 wersjach] Licznik karty rozjechany wcześniej (tu: 5 przy 2 wersjach), a ta
  // sama synchronizacja dopisuje nową wersję: licznik = liczba wersji od razu, nie „dawny licznik + nowe”.
  it('licznik rozjechany i nowa wersja w tej samej synchronizacji: licznik = liczba wersji', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v);
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    const rek = await B.baza.getPatientForUser(B.uid, X);
    await B.baza.putPatientForUser(B.uid, Object.assign({}, rek, { snapshotCount: 5 }));
    await chwila(5);
    await zapiszWersje(A, X, [60, 66, 72]);
    const wynik = await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    expect(wynik.addedSnapshotCount).toBe(1);
    expect((await B.baza.listSnapshotsForUser(B.uid, X)).length).toBe(3);
    expect((await B.baza.getPatientForUser(B.uid, X)).snapshotCount).toBe(3);
  }, CZAS);

  // [CZERWONY na audyt — x1 przechodził pod Y, X zostawała z licznikiem 1 bez żadnej wersji; CZERWONY na 88f558c —
  // ostatnia wersja zostawała przy X] Ostatnia wersja karty przechodzi pod kartę z nowszym rekordem tak jak pozostałe,
  // a karta bez wersji znika — bez nagrobka (karty nie usunął użytkownik; inne urządzenia opróżniają ją tą samą regułą;
  // od E3-PR0e1 z nagrobkiem tylko wtedy, gdy scalanie go zna — blok E3-PR0e1 niżej).
  // Tu X ma jedną wersję, A scala X → Y, a ładunek A nie niesie nagrobka X (delta karty Y bez nagrobków albo nagrobek
  // przycięty po 365 dniach). Dotąd X zostawała z x1 na B (rozbieżność), a nagrobek X z osobnej delty usuwał ją potem
  // razem z x1.
  it.each(KOLEJNOSCI)('ostatnia wersja karty przechodzi pod kartę z nowszym rekordem, pusta karta znika bez nagrobka (%s)', async (kolejnosc) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const x = await A.v.savePatient(zapis([60]), { dedup: false });
    const X = x.patientId;
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnosc === 'X<Y');
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    await chwila(5);
    await A.v.mergePatients(X, Y);
    const [ladunek] = await delty(A, [Y]);
    expect(ladunek.tombstones).toEqual([]);
    const wynik = await B.v.mergeSyncPayload(ladunek);
    expect(await B.baza.getPatientForUser(B.uid, X), 'karta X bez wersji znika').toBeFalsy();
    expect(await B.baza.listSnapshotsForUser(B.uid, X)).toEqual([]);
    expect((await B.baza.listTombstonesForUser(B.uid)).map((t) => t.patientId), 'bez nagrobka X').toEqual([]);
    const wY = (await B.baza.listSnapshotsForUser(B.uid, Y)).map((s) => s.snapshotId);
    expect(wY).toContain(x.snapshotId);
    expect(wY).toHaveLength(4);
    expect((await B.baza.getPatientForUser(B.uid, Y)).snapshotCount).toBe(4);
    expect(wynik.mergedPatientCount, 'karta Y scalona').toBe(1);
    // Potem przychodzi nagrobek X (osobna delta albo pełny ładunek A): nic do usunięcia, nagrobek zapisany, Y bez zmian.
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    expect((await B.baza.listTombstonesForUser(B.uid)).map((t) => t.patientId)).toEqual([X]);
    expect((await B.baza.listSnapshotsForUser(B.uid, Y)).map((s) => s.snapshotId).sort()).toEqual([...wY].sort());
  }, CZAS);

  // [CZERWONY na audyt — x1 przepinany pod Y bez porównania, licznik Z rozjechany] Scalanie stoi po zapisie karty P
  // z ładunku (magazyn bez odczytu po kluczu: mapa właścicieli już zbudowana przy nowej wersji P); w tym czasie
  // „Scal pacjentów” X → Z w innej karcie przeglądarki przenosi x1, x2, x3 pod Z. Scalanie Y czyta x1 po kluczu albo
  // szuka jej tam, gdzie wskazuje mapa (X), nie znajduje i buduje mapę od nowa — decyzja na świeżym rekordzie spod Z.
  // Dotąd remis (ta sama rev i chwila zmiany) rozstrzygał mniejszy patientId; od E3-PR0e2b x1 i x2 mają chwilę
  // przypisania z obu scaleń i wygrywa późniejsze (X → Z w drugiej karcie) w obu kolejnościach Y i Z; liczniki zgodne,
  // nic nie ginie.
  it.each([[false, 'Y<Z'], [false, 'Y>Z'], [true, 'Y<Z'], [true, 'Y>Z']])('wersja przeniesiona w innej karcie w trakcie scalania (magazyn bez odczytu po kluczu: %s, %s)', async (bezKlucza, kolejnosc) => {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B', { bezOdczytuPoKluczu: bezKlucza });
    const P = await karta(A.v);
    await chwila(4);
    const X = await karta(A.v);
    await chwila(4);
    const Y = await karta(A.v);
    await chwila(4);
    const Z = await kartaWzgledem(A, Y, kolejnosc === 'Y<Z');
    expect(Y < Z).toBe(kolejnosc === 'Y<Z');
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    await zapiszWersje(A, P, [60, 66, 72]);
    await zapiszWersje(B, X, [60, 66, 74]);
    const ladunek = kopia(await A.v.exportSyncPayload());
    // karta P (z nową wersją — ona buduje mapę) idzie w ładunku przed Y
    ladunek.patients.sort((a, b) => (a.patientId === P ? -1 : b.patientId === P ? 1 : 0));
    const p = B.pulapka('putPatientForUser', (uid, rek) => rek && rek.patientId === P);
    const sync = B.v.mergeSyncPayload(ladunek);
    await p.osiagnieta;
    await B.v.mergePatients(X, Z);
    p.zwolnij();
    await sync;
    let wszystkie = 0;
    for (const k of await B.baza.listPatientsForUser(B.uid)) {
      const w = await B.baza.listSnapshotsForUser(B.uid, k.patientId);
      wszystkie += w.length;
      expect(k.snapshotCount, `licznik karty ${k.patientId === Y ? 'Y' : k.patientId === Z ? 'Z' : k.patientId === P ? 'P' : '?'}`).toBe(w.length);
    }
    // P 3, Y 2 + ym, Z 2 + x1 x2 x3 + zm — każda wersja jest w jakiejś karcie
    expect(wszystkie).toBe(3 + 3 + 6);
    expect((await B.baza.listSnapshotsForUser(B.uid, Z)).length, 'x1 i x2 pod kartą późniejszego scalenia (Z)').toBe(6);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — wersja bez karty', () => {
  // [CZERWONY na audyt — licznik X 3 przy 2 wersjach (licznik przyrostowy); ZIELONY na 88f558c] Wersja, która leży tu
  // pod kartą, której już nie ma (sierota — np. po przerwanym usunięciu karty), nie jest „pod inną istniejącą kartą”:
  // ładunek zapisuje ją pod swoją kartą jak nową. Pilnuje gałęzi „karta wersji nie istnieje” w Bsw_decyzja (mutant
  // recenzenta R12 — „pomiń” — przeżywał wszystkie testy).
  it('wersja-sierota wraca pod kartę z ładunku, licznik = liczba wersji', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v);
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    const [w1] = (await B.baza.listSnapshotsForUser(B.uid, X)).sort((a, b) => (a.savedAtISO < b.savedAtISO ? -1 : 1));
    await B.baza.putSnapshotForUser(B.uid, Object.assign({}, w1, { patientId: 'karta-usunieta-testowa' }));
    expect((await B.baza.listSnapshotsForUser(B.uid, X)).length).toBe(1);
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    const wX = (await B.baza.listSnapshotsForUser(B.uid, X)).map((s) => s.snapshotId);
    expect(wX).toContain(w1.snapshotId);
    expect(wX).toHaveLength(2);
    expect((await B.baza.getPatientForUser(B.uid, X)).snapshotCount).toBe(2);
    expect(await B.baza.listSnapshotsForUser(B.uid, 'karta-usunieta-testowa')).toEqual([]);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — koszt odczytów', () => {
  async function zrodlo(karty, wersji) {
    const Z = await urzadzenie('Z');
    for (let p = 0; p < karty; p += 1) {
      const a = await Z.v.savePatient(zapis([60]), { dedup: false });
      for (let k = 1; k < wersji; k += 1) await Z.v.savePatient(zapis([60 + k]), { patientId: a.patientId, dedup: false });
    }
    return kopia(await Z.v.exportSyncPayload());
  }

  // [ZIELONY na audyt] Pierwsze pobranie na puste urządzenie: żadnego odczytu wersji po kluczu ani przeglądu kart
  // (sito: wersji tu nie ma). Wariant badacza bez sita robił jeden odczyt na wersję (480 przy 480 wersjach), a bez
  // metody adaptera — przegląd wszystkich kart przy każdej wersji (14160 list wersji).
  it.each([false, true])('pierwsze pobranie 12 kart × 4 wersje (magazyn bez odczytu po kluczu: %s): 0 dodatkowych odczytów', async (bezKlucza) => {
    const ladunek = await zrodlo(12, 4);
    const D = await urzadzenie('D', { bezOdczytuPoKluczu: bezKlucza });
    D.zeruj();
    const w1 = await D.v.mergeSyncPayload(kopia(ladunek));
    expect(w1.addedSnapshotCount).toBe(48);
    expect(D.licz.getSnapshotForUser || 0, 'odczyty po kluczu').toBe(0);
    expect(D.licz.listSnapshotsForUser || 0, 'listy wersji').toBe(0);
    expect(D.licz.listPatientsForUser || 0, 'listy kart').toBeLessThanOrEqual(2);
    expect(D.licz.putSnapshotForUser).toBe(48);
    // Ponowne pobranie bez zmian: tyle co dotąd (lista wersji każdej karty z ładunku), bez mapy i odczytów po kluczu.
    D.zeruj();
    await D.v.mergeSyncPayload(kopia(ladunek));
    expect(D.licz.getSnapshotForUser || 0).toBe(0);
    expect(D.licz.listSnapshotsForUser || 0).toBe(12);
    expect(D.licz.listPatientsForUser || 0).toBe(1);
    expect(D.licz.putSnapshotForUser || 0).toBe(0);
    expect(D.licz.putPatientForUser || 0, 'w stanie zgodnym nic się nie zapisuje').toBe(0);
  }, CZAS);

  // [CZERWONY na audyt — X_i zabierała dawne wersje spod Y_i (X_i 3 wersje zamiast 1)] Wersje leżące tu pod innymi
  // kartami (6 par scalonych tutaj X_i → Y_i, każda X_i z nowym zapisem na drugim urządzeniu): jeden odczyt po kluczu na
  // wersję z ładunku, której karta z ładunku tu nie ma (12 dawnych wersji X_i i 6 nowych), bez mapy właścicieli;
  // magazyn bez odczytu po kluczu — mapa raz na scalanie.
  it.each([false, true])('6 scalonych par, 12 wersji pod innymi kartami (magazyn bez odczytu po kluczu: %s): koszt liniowy', async (bezKlucza) => {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B', { bezOdczytuPoKluczu: bezKlucza });
    const pary = [];
    for (let i = 0; i < 6; i += 1) pary.push([await karta(A.v), await karta(A.v)]);
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    await chwila(5);
    for (const [x, y] of pary) await B.v.mergePatients(x, y);
    await chwila(5);
    for (const [x] of pary) await zapiszWersje(A, x, [60, 66, 72]);
    B.zeruj();
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    // każda X_i wraca z nowym zapisem; jej dawne wersje zostają pod Y_i (tam nowsza rewizja)
    for (const [x, y] of pary) {
      expect((await B.baza.listSnapshotsForUser(B.uid, x)).length).toBe(1);
      expect((await B.baza.getPatientForUser(B.uid, x)).snapshotCount).toBe(1);
      expect((await B.baza.listSnapshotsForUser(B.uid, y)).length).toBe(5);
    }
    if (bezKlucza) {
      expect(B.licz.listPatientsForUser || 0, 'mapa właścicieli raz na scalanie').toBeLessThanOrEqual(2);
      // 6 kart Y z ładunku + mapa (najwyżej 12 kart) + 12 odczytów karty wskazanej przez mapę; wariant badacza:
      // przegląd kart przy każdej wersji (13 list kart).
      expect(B.licz.listSnapshotsForUser || 0).toBeLessThanOrEqual(6 + 12 + 12);
    } else {
      expect(B.licz.listPatientsForUser || 0, 'bez mapy właścicieli').toBe(1);
      expect(B.licz.getSnapshotForUser || 0, 'odczyt po kluczu: 12 dawnych wersji X_i + 6 nowych').toBe(18);
      expect(B.licz.listSnapshotsForUser || 0, 'listy wersji tylko kart Y_i z ładunku').toBe(6);
    }
  }, CZAS);

  // [ZIELONY na audyt (bez sprawdzania właściciela); CZERWONY na 88f558c — 41 list wersji na jedną deltę] Uwaga
  // recenzenta do 88f558c: najczęstsza delta (zapis jednej karty na innym urządzeniu) budowała mapę właścicieli z wersji
  // wszystkich kart konta, pod blokadą karty z delty (200 kart: 201 list wersji, 264 KB szyfrogramów zamiast 1,3 KB;
  // w Chromium na IndexedDB przy 1600 kartach ok. 1,3–1,9 s zamiast 25–36 ms). Teraz: odczyt po kluczu tylko nowej
  // wersji, lista wersji tylko karty z delty — koszt nie zależy od liczby kart.
  it.each([false, true])('delta na żywo jednej karty z jedną nową wersją, konto 40 kart (magazyn bez odczytu po kluczu: %s): koszt niezależny od liczby kart', async (bezKlucza) => {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B', { bezOdczytuPoKluczu: bezKlucza });
    const ids = [];
    for (let i = 0; i < 40; i += 1) {
      const a = await A.v.savePatient(zapis([60]), { dedup: false });
      await A.v.savePatient(zapis([60, 66]), { patientId: a.patientId, dedup: false });
      ids.push(a.patientId);
    }
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    await chwila(5);
    await zapiszWersje(A, ids[7], [60, 66, 72]);
    const d = await delty(A, [ids[7]]);
    expect(d).toHaveLength(1);
    B.zeruj();
    const w = await B.v.mergeSyncPayload(d[0]);
    expect(w.addedSnapshotCount).toBe(1);
    expect((await B.baza.listSnapshotsForUser(B.uid, ids[7])).length).toBe(3);
    if (bezKlucza) {
      // droga zapasowa dla obcego magazynu: mapa właścicieli (przegląd kart) najwyżej raz na scalanie
      expect(B.licz.listPatientsForUser || 0).toBeLessThanOrEqual(2);
      expect(B.licz.listSnapshotsForUser || 0).toBeLessThanOrEqual(1 + 40);
    } else {
      expect(B.licz.listPatientsForUser || 0, 'lista kart raz (start scalania), bez mapy właścicieli').toBe(1);
      expect(B.licz.listSnapshotsForUser || 0, 'tylko lista wersji karty z delty').toBe(1);
      expect(B.licz.getSnapshotForUser || 0, 'odczyt po kluczu tylko nowej wersji').toBeLessThanOrEqual(1);
    }
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — łańcuch „Scal pacjentów” a późniejsza zmiana wersji w starej karcie', () => {
  /* Uwagi recenzentów do dd21d11 (dwie, waga wysoka). A: „Scal pacjentów” X → Y, potem Y → Z (łańcuch duplikatów).
     B nie wie o scaleniach i zmienia x1 w X: korekta z zachowaną chwilą zapisu, korekta z nową chwilą zapisu albo
     przypięcie (rev 1, późniejsza chwila zmiany). Każde „Scal pacjentów” podbija rev bez zmiany treści, więc na dd21d11
     x1 pod Z miała rev 2 i wygrywała regułą „najpierw rev”: zmiana z B przepadała na obu urządzeniach, choć urządzenie
     scalające niczego w x1 nie zmieniało. Treść wersji wspólnej dwom kartom wybiera teraz późniejsza chwila zmiany
     (Bsw_nowszaTresc) — scalenie jej nie rusza; rev wyniku = wyższa z dwóch (Bsw_rekord). Karta, pod którą kończy x1,
     bez zmian (nowszy rekord: po dwóch scaleniach Z; po jednym — od P-ZMIANA-W-KARCIE (D-4 A) X wraca z x1, bo zmiana
     podnosi chwilę zapisu X ponad nagrobek scalenia).
     Pomiar na dd21d11: dwa scalenia — 9 z 9 czerwonych (x1 = 60:120 bez przypięcia na obu), jedno scalenie — 9 z 9
     zielonych (kontrola). Na audyt 2df41a8: dwa scalenia — 8 z 9 czerwonych (zielony: korekta z nową chwilą zapisu,
     chmura-BA — regres dd21d11), jedno — 8 z 9 czerwonych. */
  const ZMIANY = {
    'korekta z zachowaną chwilą zapisu': { zrob: (B, X, s) => B.v.updateSnapshotPayload(X, s, zapis([61]), { preserveSavedAt: true }), tresc: '61:120.5' },
    'korekta z nową chwilą zapisu': { zrob: (B, X, s) => B.v.updateSnapshotPayload(X, s, zapis([61]), { preserveSavedAt: false }), tresc: '61:120.5' },
    'przypięcie': { zrob: (B, X, s) => B.v.setSnapshotPinned(X, s, true), tresc: '60:120 przypięta' },
  };
  // Treść wersji (pomiary i przypięcie) i karta, pod którą leży — albo null.
  async function wersjaNa(d, snapshotId, et) {
    for (const k of await d.baza.listPatientsForUser(d.uid)) {
      const p = await d.v.getPatient(k.patientId);
      const s = p && p.snapshots.find((q) => q.snapshotId === snapshotId);
      if (s) return { karta: et[k.patientId], tresc: `${pomiaryZ(s.payload)}${s.payload && s.payload._pinned ? ' przypięta' : ''}` };
    }
    return null;
  }
  async function trzyKarty(urz) {
    const [A] = urz;
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v); await chwila(4);
    const Z = await karta(A.v);
    const sync = chmura();
    for (const d of urz) await sync(d);
    const et = await etykiety(A, { X, Y, Z });
    return { X, Y, Z, sync, et, x1: idPo(et, 'x1') };
  }
  async function rundy(model, A, B, sync, n = 4) {
    for (let i = 0; i < n; i += 1) {
      if (model === 'krzyzowa') {
        const pa = kopia(await A.v.exportSyncPayload()), pb = kopia(await B.v.exportSyncPayload());
        await A.v.mergeSyncPayload(pb);
        await B.v.mergeSyncPayload(pa);
      } else {
        const [p, q] = model === 'chmura-BA' ? [B, A] : [A, B];
        await sync(p); await sync(q);
      }
    }
  }
  // Wersje widziane na starcie, których na końcu nie ma na urządzeniu (ani w karcie, ani w koszu), i liczniki niezgodne
  // z liczbą wersji.
  async function bezStrat(d, et, wersje) {
    const s = await stan(d, et);
    expect(wersje.filter((w) => !(w in s.wlasciciel) && !s.kosz.includes(w)), `utracone na ${d.nazwa}`).toEqual([]);
    expect(Object.entries(s.karty).filter(([, c]) => c.licznik !== c.wersje.length), `liczniki na ${d.nazwa}`).toEqual([]);
    expect(s.sieroty).toBe(0);
    return s;
  }
  const WSZYSTKIE = ['x1', 'x2', 'y1', 'y2', 'z1', 'z2'];

  const PRZYPADKI_LANCUCHA = [2, 1].flatMap((n) => Object.keys(ZMIANY).flatMap((z) => ['chmura-AB', 'chmura-BA', 'krzyzowa'].map((m) => [n, z, m])));
  it.each(PRZYPADKI_LANCUCHA)('%i × „Scal pacjentów”, potem %s x1 w X na B (%s): zmiana z B na obu, ta sama karta, nic nie ginie', async (scalen, zmiana, model) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const { X, Y, Z, sync, et, x1 } = await trzyKarty([A, B]);
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    if (scalen === 2) { await chwila(5); et[(await A.v.mergePatients(Y, Z)).snapshotId] = 'zm'; }
    await chwila(5);
    await ZMIANY[zmiana].zrob(B, X, x1);
    await rundy(model, A, B, sync);
    const naA = await wersjaNa(A, x1, et), naB = await wersjaNa(B, x1, et);
    // E3-PR0e2b: po jednym scaleniu x1 zostaje w karcie scalonej Y (chwila przypisania z „Scal pacjentów”, decyzja
    // właściciela 2a); dotąd X wracała z x1.
    const cel = scalen === 2 ? 'Z' : 'Y';
    expect(naA, 'x1 na A').toEqual({ karta: cel, tresc: ZMIANY[zmiana].tresc });
    expect(naB, 'x1 na B').toEqual({ karta: cel, tresc: ZMIANY[zmiana].tresc });
    const wersje = [...WSZYSTKIE, 'ym', ...(scalen === 2 ? ['zm'] : [])];
    const sA = await bezStrat(A, et, wersje), sB = await bezStrat(B, et, wersje);
    expect(zgodne(sA, sB), 'A = B').toBe(true);
    // Bieżąca wersja karty scalonej = głowa ostatniego scalenia [CZERWONY na 69e41d1 przy korekcie z nową chwilą zapisu
    // po dwóch scaleniach: bieżąca wersja Z = x1 „61:120.5”; uwaga przeglądu końcowego do 69e41d1].
    const [kartaScalona, glowa] = scalen === 2 ? [Z, 'zm'] : [Y, 'ym'];
    for (const d of [A, B]) {
      expect((await d.v.getLatestSnapshot(kartaScalona)).snapshotId, `bieżąca wersja karty scalonej na ${d.nazwa}`).toBe(idPo(et, glowa));
    }
  }, CZAS);

  // [CZERWONY na dd21d11 i na audyt — x1 = 60:120 na A, B i C; na 69e41d1 przy preserveSavedAt: false — bieżąca wersja
  // Z = x1] Scalenia na dwóch różnych urządzeniach: A scala X → Y, C (po synchronizacji) scala Y → Z, B offline poprawia
  // x1 w X. Synchronizacja przez chmurę w kolejce C, B, A.
  it.each([true, false])('X → Y na A, Y → Z na C, poprawka x1 w X na B (preserveSavedAt: %s): 61 na A, B i C', async (zachowaj) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const { X, Y, Z, sync, et, x1 } = await trzyKarty([A, B, C]);
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    await chwila(5);
    await sync(A); await sync(C);
    await chwila(5);
    et[(await C.v.mergePatients(Y, Z)).snapshotId] = 'zm';
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: zachowaj });
    for (let i = 0; i < 4; i += 1) { await sync(C); await sync(B); await sync(A); }
    const stany = [];
    for (const d of [A, B, C]) {
      expect(await wersjaNa(d, x1, et), `x1 na ${d.nazwa}`).toEqual({ karta: 'Z', tresc: '61:120.5' });
      expect((await d.v.getLatestSnapshot(Z)).snapshotId, `bieżąca wersja Z na ${d.nazwa}`).toBe(idPo(et, 'zm'));
      stany.push(await bezStrat(d, et, [...WSZYSTKIE, 'ym', 'zm']));
    }
    expect(zgodne(stany[0], stany[1]) && zgodne(stany[1], stany[2]), 'A = B = C').toBe(true);
  }, CZAS);

  // [CZERWONY na dd21d11 i na audyt — 62:121 na obu] A poprawia x1 (62) PRZED „Scal pacjentów” X → Y (rev 1, potem 2),
  // B — nie wiedząc o niczym — poprawia x1 w X później (61, rev 1). Dwie współbieżne poprawki: wygrywa późniejsza, jak
  // bez scalenia (ta sama karta: rev 1 i rev 1, późniejsza chwila zmiany). Do akceptacji właściciela.
  it.each(['chmura-AB', 'chmura-BA', 'krzyzowa'])('poprawka na A przed scaleniem, późniejsza poprawka na B (%s): 61 na obu', async (model) => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const { X, Y, sync, et, x1 } = await trzyKarty([A, B]);
    await chwila(5);
    await A.v.updateSnapshotPayload(X, x1, zapis([62]), { preserveSavedAt: true });
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true });
    await rundy(model, A, B, sync);
    for (const d of [A, B]) {
      expect(await wersjaNa(d, x1, et), `x1 na ${d.nazwa}`).toEqual({ karta: 'Y', tresc: '61:120.5' });
      expect((await d.v.getLatestSnapshot(Y)).snapshotId, `bieżąca wersja Y na ${d.nazwa}`).toBe(idPo(et, 'ym'));
    }
  }, CZAS);

  // [CZERWONY na dd21d11 i na audyt — A: x1 = 60:120] Decyzja 'tresc': tutejszy rekord x1 (pod Z, rev 2) jest nowszy, więc
  // x1 zostaje pod Z, ale treść z ładunku (poprawka z B, późniejsza) przechodzi od razu — przy jednym scaleniu ładunku B,
  // także gdy B już się nie zsynchronizuje (dotąd poprawka czekała na pełną synchronizację B z nowym stanem A, a do
  // tego czasu wysyłka A zastępowała ją w chmurze). Karta X na A nie powstaje (nagrobek zostaje), liczniki zgodne.
  // Chwila zapisu x1 pod Z bez zmian, bieżąca wersja Z = zm [CZERWONY na 69e41d1: x1 dostawała chwilę zapisu poprawki
  // B i stawała się bieżącą wersją Z; uwaga przeglądu końcowego do 69e41d1].
  it('poprawka x1 w X z nową chwilą zapisu po dwóch scaleniach: jedno scalenie ładunku B przenosi treść do x1 pod Z', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const { X, Y, Z, et, x1 } = await trzyKarty([A, B]);
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    const zm = (await A.v.mergePatients(Y, Z)).snapshotId;
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: false });
    const przed = (await A.baza.listSnapshotsForUser(A.uid, Z)).find((s) => s.snapshotId === x1);
    const wynik = await A.v.mergeSyncPayload(kopia(await B.v.exportSyncPayload()));
    const po = (await A.baza.listSnapshotsForUser(A.uid, Z)).find((s) => s.snapshotId === x1);
    expect(await wersjaNa(A, x1, et)).toEqual({ karta: 'Z', tresc: '61:120.5' });
    expect(po.rev, 'rev bez zmian (wyższa z dwóch)').toBe(przed.rev);
    expect(po.updatedAtISO > przed.updatedAtISO, 'chwila zmiany poprawki').toBe(true);
    expect(po.savedAtISO, 'chwila zapisu (miejsce w historii Z) bez zmian').toBe(przed.savedAtISO);
    expect((await A.v.getLatestSnapshot(Z)).snapshotId, 'bieżąca wersja Z').toBe(zm);
    expect(await A.baza.getPatientForUser(A.uid, X), 'X nie wraca').toBeFalsy();
    expect((await A.baza.listTombstonesForUser(A.uid)).map((t) => t.patientId)).toContain(X);
    expect((await A.baza.getPatientForUser(A.uid, Z)).snapshotCount).toBe((await A.baza.listSnapshotsForUser(A.uid, Z)).length);
    expect(wynik.addedPatientCount).toBe(0);
  }, CZAS);

  // [CZERWONY na dd21d11 i na audyt — decyzji 'tresc' nie było (x1 = 60:120); mutant „Bsw_poprawTresc bez obu
  // zabezpieczeń świeżego odczytu” (bez warunku „treść z ładunku nadal późniejsza” i bez Bsw_rekord na świeżym
  // rekordzie) — czerwony] Decyzja 'tresc' zapada pod blokadą karty z ładunku; zanim faza przeniesień przeczyta x1 pod
  // Z (w realnym przebiegu: zanim weźmie blokady — np. poprawka x1 pod Z w innej karcie przeglądarki), zapisuje się tu
  // nowsza zmiana x1: prawdziwa poprawka na A (updateSnapshotPayload, z chwilą treści S4), zrobiona po poprawce B;
  // rekord sprzed niej wraca do magazynu przed scaleniem, a poprawiony wpisujemy w pułapce fazy przeniesień. Faza na
  // świeżym odczycie widzi późniejszą treść tutejszą i nie nadpisuje jej treścią z ładunku. Od P-KOSZ-PO-KLUCZU (W3
  // między kartami, Bsw_rekordW3) treść wybiera chwila treści S4, a nie chwila zmiany rekordu — dawny zapis wprost
  // (szyfr x2 z nową chwilą zmiany i rev 3, bez nowej chwili treści) nie jest już „nowszą zmianą”.
  it('decyzja „treść” a zmiana x1 pod Z między decyzją a fazą przeniesień: nowsza zmiana zostaje', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const { X, Y, Z, et, x1 } = await trzyKarty([A, B]);
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    await A.v.mergePatients(Y, Z);
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: false });
    const [dX] = await delty(B, [X]);
    // „Nowsza zmiana” x1 pod Z: poprawka na A na treść 60, 66 (później niż poprawka z B); do scalenia — rekord sprzed niej.
    const przedA = (await A.baza.listSnapshotsForUser(A.uid, Z)).find((s) => s.snapshotId === x1);
    await chwila(5);
    await A.v.updateSnapshotPayload(Z, x1, zapis([60, 66]), { preserveSavedAt: true });
    const poA = (await A.baza.listSnapshotsForUser(A.uid, Z)).find((s) => s.snapshotId === x1);
    await A.baza.putSnapshotForUser(A.uid, przedA);
    // Pierwszy odczyt wersji karty Z w tym scalaniu to świeży odczyt fazy przeniesień (delta niesie tylko X).
    const p = A.pulapka('listSnapshotsForUser', (uid, pid) => pid === Z);
    const scalanie = A.v.mergeSyncPayload(dX);
    const krok = await Promise.race([p.osiagnieta.then(() => 'faza przeniesień'), scalanie.then(() => 'koniec scalania')]);
    await A.baza.putSnapshotForUser(A.uid, poA);
    p.zwolnij();
    await scalanie;
    expect(krok, 'x1 czekała na fazę przeniesień').toBe('faza przeniesień');
    expect(await wersjaNa(A, x1, et)).toEqual({ karta: 'Z', tresc: '60:120,66:123' });
    expect((await A.baza.listSnapshotsForUser(A.uid, Z)).find((s) => s.snapshotId === x1).rev, 'rekord poprawki A bez zmian').toBe(poA.rev);
  }, CZAS);

  /* Uwaga przeglądu końcowego do 69e41d1 (waga wysoka): bieżąca wersja karty scalonej. Trzy duplikaty „Testowy Jan”:
     X [60, 66], Y [72, 78], Z [84, 90]; A: „Scal pacjentów” X → Y, potem Y → Z — głowa Z (zm) ma 6 pomiarów. B nie wie
     o scaleniach i w oknie „Edytuj pomiar” poprawia bieżący pomiar X (66 mies.: 123 → 124 cm); dla głowy karty okno
     woła updateSnapshotPayload z preserveSavedAt: false (vilda_auth_ui.js), więc chwila zapisu x2 = teraz. Rekord x2
     pod Z jest nowszy (rev 2), więc x2 zostaje pod Z, a treść bierze późniejszą zmianę (B). Na 69e41d1 x2 brała też
     chwilę zapisu poprawki — późniejszą niż zm — i stawała się bieżącą wersją Z na obu urządzeniach: lekarz widział
     stan sprzed scalenia jednego duplikatu (bez pomiarów 72–90 mies.), a kolejny zapis formularza budowałby się na nim.
     Chwila zapisu wersji (miejsce w historii karty) pochodzi teraz ze strony, która wygrała przypisanie karty (Z).
     [CZERWONY na 69e41d1 — 3/3: bieżąca wersja Z = x2 „60:120,66:124”; CZERWONY na dd21d11 — 3/3: bieżąca wersja zm,
     ale poprawka B ginie (x2 = 60:120,66:123); CZERWONY na audyt 2df41a8 — 3/3: poprawka ginie (chmura-AB, krzyżowa)
     albo x2 wraca pod X (chmura-BA)] */
  async function kartaPomiary(d, a, b) {
    const p = await d.v.savePatient(zapis([a]), { dedup: false });
    await chwila(4);
    const q = await d.v.savePatient(zapis([a, b]), { patientId: p.patientId, dedup: false });
    await chwila(4);
    return { id: p.patientId, w2: q.snapshotId };
  }
  // Trzy (albo dwie) karty na A z różnymi pomiarami, synchronizacja z B, „Scal pacjentów” na A, potem B poprawia bieżący
  // pomiar X tak jak okno „Edytuj pomiar” (nowa chwila zapisu głowy). Zwraca karty, etykiety i chwilę zapisu x2 przed
  // scaleniami.
  async function edycjaGlowyPoScaleniach(scalen) {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const x = await kartaPomiary(A, 60, 66), y = await kartaPomiary(A, 72, 78);
    const z = scalen === 2 ? await kartaPomiary(A, 84, 90) : null;
    const sync = chmura(); await sync(A); await sync(B);
    const et = await etykiety(A, Object.assign({ X: x.id, Y: y.id }, z ? { Z: z.id } : {}));
    const zapisX2 = (await A.baza.listSnapshotsForUser(A.uid, x.id)).find((q) => q.snapshotId === x.w2).savedAtISO;
    await chwila(5);
    et[(await A.v.mergePatients(x.id, y.id)).snapshotId] = 'ym';
    if (z) { await chwila(5); et[(await A.v.mergePatients(y.id, z.id)).snapshotId] = 'zm'; }
    const cel = z ? z.id : y.id;
    const glowa = await A.v.getLatestSnapshot(cel);
    await chwila(5);
    const glowaX = await B.v.getLatestSnapshot(x.id);
    expect(glowaX.snapshotId).toBe(x.w2);
    const nowy = JSON.parse(JSON.stringify(glowaX.payload));
    nowy.advanced.data.measurements[1].height = 124; // 66 mies.: 123 → 124 cm
    await B.v.updateSnapshotPayload(x.id, x.w2, nowy, { preserveSavedAt: false });
    return { A, B, sync, et, x, cel, glowa, zapisX2 };
  }

  it.each(['chmura-AB', 'chmura-BA', 'krzyzowa'])('X → Y → Z na A, B poprawia bieżący pomiar X z nową chwilą zapisu (%s): bieżąca wersja Z = głowa scalenia z 6 pomiarami, x2 pod Z z poprawką i dawnym miejscem w historii', async (model) => {
    const { A, B, sync, et, x, cel, glowa, zapisX2 } = await edycjaGlowyPoScaleniach(2);
    expect(pomiaryZ(glowa.payload)).toBe('60:120,66:123,72:126,78:129,84:132,90:135');
    await rundy(model, A, B, sync);
    const stany = [];
    for (const d of [A, B]) {
      const g = await d.v.getLatestSnapshot(cel);
      expect(g.snapshotId, `bieżąca wersja Z na ${d.nazwa}`).toBe(glowa.snapshotId);
      expect(pomiaryZ(g.payload), `bieżące pomiary Z na ${d.nazwa}`).toBe(pomiaryZ(glowa.payload));
      expect((await d.v.getPatient(cel)).snapshots[0].snapshotId).toBe(glowa.snapshotId);
      expect(await wersjaNa(d, x.w2, et), `x2 na ${d.nazwa}`).toEqual({ karta: 'Z', tresc: '60:120,66:124' });
      const r = (await d.baza.listSnapshotsForUser(d.uid, cel)).find((q) => q.snapshotId === x.w2);
      expect(r.savedAtISO, `chwila zapisu x2 na ${d.nazwa} — miejsce w historii sprzed scaleń`).toBe(zapisX2);
      expect((await d.baza.getPatientForUser(d.uid, cel)).lastSavedAtISO >= g.savedAtISO, 'chwila zapisu karty Z').toBe(true);
      stany.push(await bezStrat(d, et, [...WSZYSTKIE, 'ym', 'zm']));
    }
    expect(zgodne(stany[0], stany[1]), 'A = B').toBe(true);
    expect(Object.keys(stany[0].karty)).toEqual(['Z']);
  }, CZAS);

  // [ZIELONY na 69e41d1 i na dd21d11 — kontrola; CZERWONY na audyt 2df41a8 — 3/3: X na A bez wersji (chmura-AB,
  // krzyżowa) albo licznik Y rozjechany (chmura-BA)]
  // Jedno scalenie X → Y: dotąd rekord x2 z B był nowszy niż pod Y (ta sama rev 1, późniejsza chwila zmiany), więc X
  // wracała z x2 jako bieżącą wersją. Od E3-PR0e2b x2 pod Y ma chwilę przypisania zapisaną przez „Scal pacjentów”, więc
  // poprawka B idzie do x2 pod Y (decyzja właściciela 2a), X nie wraca, bieżącą wersją Y zostaje ym.
  it.each(['chmura-AB', 'chmura-BA', 'krzyzowa'])('X → Y na A, B poprawia bieżący pomiar X z nową chwilą zapisu (%s): x2 z poprawką pod Y, X nie wraca, bieżąca wersja Y = ym', async (model) => {
    const { A, B, sync, et, x, cel, glowa } = await edycjaGlowyPoScaleniach(1);
    expect(pomiaryZ(glowa.payload)).toBe('60:120,66:123,72:126,78:129');
    await rundy(model, A, B, sync);
    const stany = [];
    for (const d of [A, B]) {
      expect((await d.v.getLatestSnapshot(cel)).snapshotId, `bieżąca wersja Y na ${d.nazwa}`).toBe(glowa.snapshotId);
      expect(await d.v.getPatient(x.id), `X nie wraca na ${d.nazwa}`).toBeFalsy();
      const p = await d.v.getPatient(cel);
      expect(pomiaryZ(p.snapshots.find((q) => q.snapshotId === x.w2).payload), `x2 pod Y z poprawką na ${d.nazwa}`).toBe('60:120,66:124');
      stany.push(await bezStrat(d, et, ['x1', 'x2', 'y1', 'y2', 'ym']));
    }
    expect(zgodne(stany[0], stany[1]), 'A = B').toBe(true);
    expect(stany[0].karty).toEqual({ Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) });
  }, CZAS);

  /* Uwaga przeglądu końcowego do 69e41d1 (waga średnia): decyzja 'tresc' w gałęzi ISTNIEJĄCEJ karty z ładunku
     (Bsl_scalPacjenta, karta X jest już na A) nie miała testu — mutant bez niej (MK2) przeżywał cały plik, a gubi
     poprawkę z urządzenia, które potem znika. A: X → Y → Z; B zapisuje x3 w X i A scala ładunek B (X wraca na A z samą
     x3); B poprawia x1 w X (61 mies., zachowana chwila zapisu); A scala jeden ładunek B; B znika, a nowe urządzenie C
     pobiera stan A.
     [CZERWONY na dd21d11 i na mutancie MK2 — x1 pod Z = 60:120 na A i C (poprawka zostaje tylko na B); CZERWONY na
     audyt 2df41a8 — x1 przechodzi pod X (kradzież wersji)] */
  it('decyzja „treść” w gałęzi istniejącej karty: poprawka x1 z B dochodzi do x1 pod Z po jednym scaleniu, nowe urządzenie C ją dostaje', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const { X, Y, Z, et, x1 } = await trzyKarty([A, B]);
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    const zm = (await A.v.mergePatients(Y, Z)).snapshotId;
    await chwila(5);
    et[(await zapiszWersje(B, X, [60, 66, 72])).snapshotId] = 'x3';
    await A.v.mergeSyncPayload(kopia(await B.v.exportSyncPayload())); // X wraca na A z samą x3
    expect(await A.baza.getPatientForUser(A.uid, X), 'X istnieje na A').toBeTruthy();
    expect(await wersjaNa(A, x1, et)).toEqual({ karta: 'Z', tresc: '60:120' });
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true });
    const wynik = await A.v.mergeSyncPayload(kopia(await B.v.exportSyncPayload()));
    await C.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload())); // B znika; C pobiera stan A
    for (const d of [A, C]) {
      expect(await wersjaNa(d, x1, et), `x1 na ${d.nazwa}`).toEqual({ karta: 'Z', tresc: '61:120.5' });
      expect((await d.baza.listSnapshotsForUser(d.uid, Z)).find((q) => q.snapshotId === x1).rev, `rev x1 na ${d.nazwa}`).toBe(2);
      expect((await d.v.getLatestSnapshot(Z)).snapshotId, `bieżąca wersja Z na ${d.nazwa}`).toBe(zm);
      const s = await stan(d, et);
      expect(s.karty.X, `X na ${d.nazwa}`).toEqual(karta2(1, ['x3']));
      expect(s.karty.Z.licznik).toBe(s.karty.Z.wersje.length);
    }
    expect(wynik.addedPatientCount).toBe(0);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — treść, chwila zmiany i chwila zapisu wersji z tej samej strony (Bsw_rekord)', () => {
  /* Uwaga recenzenta do dd21d11 (waga średnia): mutanty MR2 (rev z ładunku przy treści tutejszej) i MR3 (chwila zapisu
     z ładunku przy treści tutejszej) przeżywały 203 testy. Scenariusze recenzenta S2 i S3 (dane fikcyjne).
     [CZERWONY na audyt 2df41a8 — S2: 65:122.5, S3: x1 = 60:120; ZIELONY na dd21d11; mutant MR2 — czerwony]
     Chwila zapisu w S3 — zmiana oczekiwania po przeglądzie końcowym 69e41d1 (do akceptacji właściciela): chwila zapisu
     wersji (miejsce w historii karty) pochodzi ze strony, która wygrała przypisanie karty, a nie z tej, której treść
     wygrała — dotąd szła z treścią, więc poprawka dawnej głowy starej karty po „Scal pacjentów” wyprzedzała głowę
     scalenia (testy „bieżąca wersja karty scalonej” wyżej). Dawny MR3 jest teraz regułą; jego odwrotność (chwila zapisu
     z treścią) jest czerwona w S3 i w testach bieżącej wersji. [CZERWONY na 69e41d1: chwila zapisu poprawki B] */
  it('S2: A scala X → Y i poprawia x1 dwa razy, B poprawia x1 w starej X trzy razy (ostatnia najpóźniejsza) → na obu ostatnia poprawka B', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B);
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5);
    await A.v.mergePatients(X, Y); // x1 pod Y, rev 1
    await chwila(5);
    await A.v.updateSnapshotPayload(Y, x1, zapis([62]), { preserveSavedAt: true }); // A: rev 2
    const pA = kopia(await A.v.exportSyncPayload()); // ładunek A (x1 rev 2, nagrobek X)
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([63]), { preserveSavedAt: true }); // B: rev 1
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([64]), { preserveSavedAt: true }); // B: rev 2
    await chwila(5);
    await A.v.updateSnapshotPayload(Y, x1, zapis([65]), { preserveSavedAt: true }); // A: rev 3
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([66]), { preserveSavedAt: true }); // B: rev 3, najpóźniejsza
    // E3-PR0e2b: x1 z ładunku A ma chwilę przypisania zapisaną przez „Scal pacjentów”, więc u B przechodzi pod Y
    // z najpóźniejszą treścią B (dotąd, D-4 A: poprawki B podnosiły chwilę zapisu X ponad nagrobek — X zostawała z x1)
    await B.v.mergeSyncPayload(pA);
    expect([await B.v.getPatient(X) ? 'X' : null, await trescWersji(B, Y, x1)], 'B: x1 pod Y z poprawką B, bez X').toEqual([null, '66:123']);
    const pa = kopia(await A.v.exportSyncPayload()), pb = kopia(await B.v.exportSyncPayload());
    await A.v.mergeSyncPayload(pb); await B.v.mergeSyncPayload(pa);
    expect(await trescWersji(A, Y, x1)).toBe('66:123');
    expect(await trescWersji(B, Y, x1)).toBe('66:123');
  }, CZAS);

  it('S3: B poprawia x1 w X z nową chwilą zapisu, potem A scala X → Y → x1 pod Y z treścią poprawki i chwilą zapisu sprzed scalenia (Y wygrała przypisanie) na obu', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B);
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5);
    await B.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: false }); // B: rev 1, chwila zapisu = teraz
    const zapisB = (await B.baza.listSnapshotsForUser(B.uid, X)).find((s) => s.snapshotId === x1).savedAtISO;
    const zapisA = (await A.baza.listSnapshotsForUser(A.uid, X)).find((s) => s.snapshotId === x1).savedAtISO;
    expect(zapisB > zapisA).toBe(true);
    await chwila(5);
    const ym = (await A.v.mergePatients(X, Y)).snapshotId; // nagrobek X późniejszy niż zapis X na B
    await sync(A); await sync(B); await sync(A);
    for (const d of [A, B]) {
      const s = (await d.baza.listSnapshotsForUser(d.uid, Y)).find((q) => q.snapshotId === x1);
      expect(await trescWersji(d, Y, x1), `treść na ${d.nazwa}`).toBe('61:120.5');
      expect(s.savedAtISO, `chwila zapisu na ${d.nazwa} — z Y, która wygrała przypisanie`).toBe(zapisA);
      expect((await d.v.getLatestSnapshot(Y)).snapshotId, `bieżąca wersja Y na ${d.nazwa}`).toBe(ym);
    }
  }, CZAS);

  /* Uwaga przeglądu końcowego 2 (napraw2/30, uwaga 2): zabezpieczenie „ładunek bez chwili zapisu wersji — tutejsza,
     a nie »teraz«” w Bsw_rekord nie miało testu. Ładunek (uszkodzony albo spreparowany) niesie kartę Y z x2 (rev 1) bez
     savedAtISO i nagrobek X — X jest w zbiorze N, x2 przechodzi tu spod X pod Y. Bez zabezpieczenia x2 dostaje chwilę
     „teraz” i staje się bieżącą wersją Y (ten sam objaw, który P-SYNC-WLASCICIEL naprawiał dla głowy karty scalonej).
     [ZIELONY na 44ba49f7; CZERWONY na mutacji: warunek zawężony do tutejszaKarta — chwila zapisu x2 = „teraz”,
     bieżąca Y = x2] */
  it.each([true, false])('ładunek z wersją bez savedAtISO: wydanie historyczne %s, zachowanie wizyty i jej chwili zapisu', async (archiwalna) => {
    const A = await urzadzenie('A', { archiwalna });
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v); await chwila(4);
    const p0 = kopia(await A.v.exportSyncPayload());
    const kX = p0.patients.find((p) => p.patientId === X), kY = kopia(p0.patients.find((p) => p.patientId === Y));
    const x2 = kX.snapshots.find((q) => pomiaryZ(q.payload) === '60:120,66:123');
    expect(x2, 'kontrola: x2 w ładunku X').toBeTruthy();
    const glowaY = (await A.v.getLatestSnapshot(Y)).snapshotId;
    const bezChwili = Object.assign({}, kopia(x2), { rev: 1 });
    delete bezChwili.savedAtISO;
    kY.snapshots.push(bezChwili);
    await chwila(5);
    const stary = { schemaVersion: p0.schemaVersion, patients: [kY], tombstones: [{ patientId: X, deletedAtISO: new Date().toISOString() }] };
    if (archiwalna) {
      await A.v.mergeSyncPayload(stary);
    } else {
      await expect(A.v.mergeSyncPayload(stary)).rejects.toMatchObject({ code: 'PATIENT_RECORD_UPDATE_REQUIRED' });
      expect((await A.baza.getSnapshotForUser(A.uid, x2.snapshotId)).patientId).toBe(X);
      expect((await A.v.getLatestSnapshot(Y)).snapshotId).toBe(glowaY);
      const autor = await urzadzenie('Autor scalenia', { zKodu: A });
      await autor.v.mergeSyncPayload(p0);
      const scalona = await autor.v.mergePatients(X, Y);
      await autor.v.deleteSnapshot(Y, scalona.snapshotId);
      await A.v.mergeSyncPayload(await autor.v.exportSyncPayload());
    }
    const rek = (await A.baza.listSnapshotsForUser(A.uid, Y)).find((q) => q.snapshotId === x2.snapshotId);
    expect(rek, 'x2 przeszła pod Y').toBeTruthy();
    expect(rek.savedAtISO, 'chwila zapisu x2 — tutejsza, nie „teraz”').toBe(x2.savedAtISO);
    expect((await A.v.getLatestSnapshot(Y)).snapshotId, 'bieżąca wersja Y bez zmian').toBe(glowaY);
    expect((await A.v.listPatients()).some((p) => p.patientId === X), 'X usunięta (nagrobek)').toBe(false);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — poprawka albo gwiazdka wizyty starej karty na urządzeniu, które scaliło karty (E2-PR3c2)', () => {
  /* E2-PR3c2 (decyzja 4 właściciela z 2026-11-10). A robi „Scal pacjentów” X → Y (albo X → Y → Z), a B — jeszcze bez
     wiedzy o scaleniu — poprawia x1 z zachowaną chwilą zapisu, przypina x2 albo edytuje wiersz pomiaru x2 w starej X.
     Chwila zapisu X na B zostaje sprzed scalenia, więc nagrobek X wygrywa na A (X w zbiorze N). Dotąd A pomijało całą
     kartę X z ładunku B: zmiana docierała do A dopiero wtedy, gdy B samo scaliło kopię A i odesłało wynik (decyzja
     „zabierz” na B), a gdy B już nie scalało — nie docierała wcale (po włączeniu dziennika zdarzeń ginęła na obu
     urządzeniach). Teraz wersja z ładunku, która leży na A pod inną istniejącą kartą spoza N, oddaje tutejszemu rekordowi
     późniejszą treść albo późniejszy rejestr gwiazdki, jak decyzja „treść” (Bsw_zKartyZNagrobkiem → Bsw_poprawTresc).
     KS1–KS5 [CZERWONE na bazie 816282da]: A dotąd nie przyjmowało zmiany. KS6–KS8 [kontrola]: zielone na bazie
     strażniki reguły (późniejsza zmiana tutejsza, wpis kosza, wersji tu nie ma). KS9 — strażnik źródła. */
  const ZMIANY = {
    'korekta x1 z zachowaną chwilą zapisu': { wersja: 'x1', zrob: (B, X, s) => B.v.updateSnapshotPayload(X, s, zapis([61]), { preserveSavedAt: true }), tresc: '61:120.5' },
    'przypięcie x2': { wersja: 'x2', zrob: (B, X, s) => B.v.setSnapshotPinned(X, s, true), tresc: '60:120,66:123 przypięta' },
    'edycja wiersza x2': { wersja: 'x2', zrob: (B, X) => B.v.updateMeasurementRow(X, { uid: 'm-66' }, { height: 124 }), tresc: '60:120,66:124' },
  };
  const WARIANTY = Object.keys(ZMIANY).flatMap((z) => KOLEJNOSCI.map((k) => [z, k]));
  // Treść wersji (pomiary i przypięcie) pod kartą albo null.
  async function tresc(d, patientId, snapshotId) {
    const p = await d.v.getPatient(patientId);
    const s = p && p.snapshots.find((q) => q.snapshotId === snapshotId);
    return s ? `${pomiaryZ(s.payload)}${s.payload && s.payload._pinned ? ' przypięta' : ''}` : null;
  }
  const rekord = async (d, patientId, snapshotId) => (await d.baza.listSnapshotsForUser(d.uid, patientId)).find((s) => s.snapshotId === snapshotId);
  // Bieżąca wersja karty (najpóźniejsza chwila zapisu) — etykieta.
  async function biezaca(d, patientId, et) {
    const w = (await d.baza.listSnapshotsForUser(d.uid, patientId)).sort((a, b) => (a.savedAtISO < b.savedAtISO ? 1 : -1));
    return w.length ? et[w[0].snapshotId] : null;
  }
  // A: X (x1, x2) i Y (y1, y2), pełna synchronizacja z B; B zmienia wersję w X bez wiedzy o scaleniu; potem A robi
  // „Scal pacjentów” X → Y (głowa scalenia ym), a przy dwa = true jeszcze Y → Z (głowa zm).
  async function przygotuj(zmiana, kolejnoscId, dwa = false) {
    const A = await urzadzenie('A'), B = await urzadzenie('B');
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    let Z = null;
    if (dwa) { await chwila(4); Z = await kartaWzgledem(A, Y, kolejnoscId === 'X<Y'); }
    const sync = chmura();
    await sync(A); await sync(B);
    const karty = dwa ? { X, Y, Z } : { X, Y };
    const et = await etykiety(A, karty);
    const z = ZMIANY[zmiana], sid = idPo(et, z.wersja);
    await chwila(5);
    await z.zrob(B, X, sid);
    expect(await tresc(B, X, sid), 'B zmieniło wersję w X').toBe(z.tresc);
    await chwila(5);
    et[(await A.v.mergePatients(X, Y)).snapshotId] = 'ym';
    if (dwa) { await chwila(5); et[(await A.v.mergePatients(Y, Z)).snapshotId] = 'zm'; }
    const nagrobekX = (await A.baza.listTombstonesForUser(A.uid)).find((t) => t.patientId === X).deletedAtISO;
    expect((await B.baza.getPatientForUser(B.uid, X)).lastSavedAtISO < nagrobekX, 'nagrobek X wygrywa na A (X w zbiorze N)').toBe(true);
    return { A, B, X, Y, Z, et, sid, sync, z, cel: dwa ? Z : Y };
  }
  const SCALONA = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) };
  const pelnaKopia = async (od, do_) => do_.v.mergeSyncPayload(kopia(await od.v.exportSyncPayload()));
  async function oczekuj(d, p, karty, nagrobki, opis) {
    const s = await stan(d, p.et);
    expect(s.karty, `karty ${opis}`).toEqual(karty);
    expect(s.nagrobki, `nagrobki ${opis}`).toEqual(nagrobki);
    expect(s.kosz, `kosz ${opis}`).toEqual([]);
    expect(s.sieroty, `wersje bez karty ${opis}`).toBe(0);
  }

  it.each(WARIANTY)('KS1 [CZERWONY na bazie] %s w X na B, A scala pełną kopię B, B nie scala A (%s): zmiana od razu w tej wizycie pod Y na A, bieżąca wersja Y bez zmian', async (zmiana, kolejnoscId) => {
    const p = await przygotuj(zmiana, kolejnoscId);
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await tresc(p.A, p.Y, p.sid), 'zmiana z B na A').toBe(p.z.tresc);
    expect(await biezaca(p.A, p.Y, p.et), 'bieżąca wersja Y — głowa scalenia').toBe('ym');
  }, CZAS);

  it.each(WARIANTY)('KS2 [CZERWONY na bazie] %s w X na B, A scala kopię B, potem B scala kopię A (%s): zmiana na obu po jednej wymianie, stan zbieżny', async (zmiana, kolejnoscId) => {
    const p = await przygotuj(zmiana, kolejnoscId);
    await pelnaKopia(p.B, p.A);
    await pelnaKopia(p.A, p.B);
    for (const d of [p.A, p.B]) {
      await oczekuj(d, p, SCALONA, ['X'], d.nazwa);
      expect(await tresc(d, p.Y, p.sid), `zmiana z B na ${d.nazwa}`).toBe(p.z.tresc);
      expect(await biezaca(d, p.Y, p.et), `bieżąca wersja Y na ${d.nazwa}`).toBe('ym');
    }
    // Kolejna wymiana niczego nie zmienia.
    const przed = JSON.stringify([await stan(p.A, p.et), await stan(p.B, p.et)]);
    await pelnaKopia(p.B, p.A);
    await pelnaKopia(p.A, p.B);
    expect(JSON.stringify([await stan(p.A, p.et), await stan(p.B, p.et)])).toBe(przed);
  }, CZAS);

  it.each(WARIANTY)('KS3 [CZERWONY na bazie] %s w X na B, delty na żywo (%s): A dostaje deltę karty X z B — zmiana pod Y; B dostaje delty Y i nagrobka X — ta sama treść', async (zmiana, kolejnoscId) => {
    const p = await przygotuj(zmiana, kolejnoscId);
    for (const d of await delty(p.B, [p.X])) await p.A.v.mergeSyncPayload(d);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await tresc(p.A, p.Y, p.sid), 'zmiana z B na A po delcie').toBe(p.z.tresc);
    for (const d of await delty(p.A, [p.Y])) await p.B.v.mergeSyncPayload(d);
    await oczekuj(p.B, p, SCALONA, ['X'], 'B');
    expect(await tresc(p.B, p.Y, p.sid), 'zmiana z B na B').toBe(p.z.tresc);
  }, CZAS);

  it.each(KOLEJNOSCI)('KS4 [CZERWONY na bazie] korekta x1 na B, gwiazdka x1 pod Y na A po scaleniu (%s): rekord złożony — treść z B, gwiazdka z A, rev = wyższa + 1, na obu', async (kolejnoscId) => {
    const p = await przygotuj('korekta x1 z zachowaną chwilą zapisu', kolejnoscId);
    await chwila(5);
    await p.A.v.setSnapshotPinned(p.Y, p.sid, true);
    const revA = (await rekord(p.A, p.Y, p.sid)).rev || 0, revB = (await rekord(p.B, p.X, p.sid)).rev || 0;
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await tresc(p.A, p.Y, p.sid), 'treść z B i gwiazdka z A').toBe('61:120.5 przypięta');
    expect((await rekord(p.A, p.Y, p.sid)).rev, 'rev rekordu złożonego').toBe(Math.max(revA, revB) + 1);
    await pelnaKopia(p.A, p.B);
    await oczekuj(p.B, p, SCALONA, ['X'], 'B');
    expect(await tresc(p.B, p.Y, p.sid), 'B ma ten sam rekord').toBe('61:120.5 przypięta');
    expect((await rekord(p.B, p.Y, p.sid)).rev).toBe(Math.max(revA, revB) + 1);
  }, CZAS);

  it.each(WARIANTY)('KS5 [CZERWONY na bazie] %s w X na B, A scala X → Y → Z, potem scala pełną kopię B (%s): zmiana w tej wizycie pod Z', async (zmiana, kolejnoscId) => {
    const p = await przygotuj(zmiana, kolejnoscId, true);
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, { Z: karta2(8, ['x1', 'x2', 'y1', 'y2', 'ym', 'z1', 'z2', 'zm']) }, ['X', 'Y'], 'A');
    expect(await tresc(p.A, p.Z, p.sid), 'zmiana z B pod Z').toBe(p.z.tresc);
    expect(await biezaca(p.A, p.Z, p.et), 'bieżąca wersja Z — głowa drugiego scalenia').toBe('zm');
  }, CZAS);

  it.each(KOLEJNOSCI)('KS6 [kontrola] korekta x1 na B, późniejsza korekta x1 pod Y na A (%s): zostaje późniejsza korekta A', async (kolejnoscId) => {
    const p = await przygotuj('korekta x1 z zachowaną chwilą zapisu', kolejnoscId);
    await chwila(5);
    await p.A.v.updateSnapshotPayload(p.Y, p.sid, zapis([62]), { preserveSavedAt: true });
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await tresc(p.A, p.Y, p.sid), 'późniejsza korekta A').toBe('62:121');
  }, CZAS);

  it.each(KOLEJNOSCI)('KS7 [kontrola] korekta x1 na B, x1 w Koszu A po scaleniu (%s): decyduje kosz — x1 zostaje w Koszu, Y bez x1', async (kolejnoscId) => {
    const p = await przygotuj('korekta x1 z zachowaną chwilą zapisu', kolejnoscId);
    await chwila(5);
    await p.A.v.moveSnapshotToTrash(p.Y, p.sid);
    await pelnaKopia(p.B, p.A);
    const s = await stan(p.A, p.et);
    expect(s.karty).toEqual({ Y: karta2(4, ['x2', 'y1', 'y2', 'ym']) });
    expect(s.nagrobki).toEqual(['X']);
    expect(s.kosz).toEqual(['x1']);
    expect(s.sieroty).toBe(0);
  }, CZAS);

  it.each(KOLEJNOSCI)('KS8 [kontrola] korekta x1 na B, „Usuń pacjenta” Y na A po scaleniu (%s): stara karta nie wraca, wizyty nie przybywa', async (kolejnoscId) => {
    const p = await przygotuj('korekta x1 z zachowaną chwilą zapisu', kolejnoscId);
    await chwila(5);
    await p.A.v.removePatient(p.Y);
    await pelnaKopia(p.B, p.A);
    const s = await stan(p.A, p.et);
    expect(s.karty).toEqual({});
    expect(s.nagrobki).toEqual(['X', 'Y']);
    expect(s.sieroty).toBe(0);
  }, CZAS);

  it('KS9 strażnik źródła: Le woła regułę po decyzji kosza karty z N i tylko poza importem; reguła odkłada decyzję „treść” do fazy przeniesień', () => {
    const src = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');
    expect(src).toContain('if(N.has(F.patientId)){Bsl_koszZLadunku(Bkz_S,F);if(!Bses_imp)await Bsw_zKartyZNagrobkiem(Bkz_S,F,e);continue}');
    const a = src.indexOf('async function Bsw_zKartyZNagrobkiem(');
    expect(a).toBeGreaterThan(0);
    const fn = src.slice(a, src.indexOf('\n}\n', a));
    for (const s of ['ctx.mapa.get(S.snapshotId)', 'Bsw_wersjaLokalna(ctx, S.snapshotId)', 'g.patientId === F.patientId', 'ctx.Bsw_N.has(g.patientId)', 'getPatientForUser(b, g.patientId)', 'Bsw_wklad(S, g)', "{ co: 'tresc', g: g }"]) expect(fn, s).toContain(s);
    // Każdy odczyt i odłożenie decyzji po sprawdzeniu sesji (P-CHMURA-OPIS).
    expect(fn.indexOf('Bses_pilnuj(opcje)')).toBeLessThan(fn.indexOf('Bsw_wersjaLokalna('));
    expect(fn.lastIndexOf('Bses_pilnuj(opcje)')).toBeLessThan(fn.indexOf('Bsw_odloz('));
    expect(fn.lastIndexOf('Bses_pilnuj(opcje)')).toBeGreaterThan(fn.indexOf('await V(S.payload)'));
  });

  it('KS10 strażnik źródła (E3-PR0e3): wpis Kosza pomija wersję z karty z N tylko wtedy, gdy z nią wygrywa (Bkz_wygrywa, bez zmiany reguły); wersja, której tu nie ma pod żadną kartą — decyzja do karty wpisu (Bsw_doWpisu) po wyszukaniu w sesji scalania', () => {
    const src = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');
    const a = src.indexOf('async function Bsw_zKartyZNagrobkiem(');
    expect(a).toBeGreaterThan(0);
    const fn = src.slice(a, src.indexOf('\n}\n', a));
    expect(fn, 'dawny warunek „każdy wpis pomija wersję” zniknął').not.toContain('if (ctx.mapa && ctx.mapa.get(S.snapshotId)) continue;');
    expect(fn, 'wpis pomija wersję, z którą wygrywa').toContain('if (e && Bkz_wygrywa(e, Bkz_zmiana(S), Bgw_stan(S, S.payload))) continue;');
    const iDecyzji = fn.indexOf('Bsw_doWpisu(ctx, F, S, e, opcje)');
    expect(iDecyzji, 'decyzja do karty wpisu').toBeGreaterThan(0);
    expect(fn.indexOf('Bsw_wersjaLokalna(ctx, S.snapshotId)'), 'najpierw wyszukanie wersji tutaj (wersja pod żywą kartą — decyzja „treść”)').toBeLessThan(iDecyzji);
    expect(fn.indexOf('Bses_pilnuj(opcje)'), 'sprawdzenie sesji przed wyszukaniem').toBeLessThan(fn.indexOf('Bsw_wersjaLokalna('));
  });

  it('KS11 strażnik źródła (E3-PR0e3, zielony z natury): reguła wygranej Kosza, chwila zmiany wersji i stan W3 bez zmian — Bkz_wygrywa, Bkz_zmiana i Bgw_stan bajt w bajt (skrót SHA-256 tekstu funkcji; ta sama reguła w Bsl_koszZLadunku, Bkz_scalKoniec i w wyroczni testów)', () => {
    const src = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');
    const tekst = (f, jednaLinia) => { const i = src.indexOf(f); return i < 0 ? null : src.slice(i, jednaLinia ? src.indexOf('\n', i) : src.indexOf('\n}\n', i) + 2); };
    const skrot = (x) => (x == null ? null : createHash('sha256').update(x).digest('hex'));
    expect({
      Bkz_wygrywa: skrot(tekst('function Bkz_wygrywa(')), Bkz_zmiana: skrot(tekst('function Bkz_zmiana(', true)), Bgw_stan: skrot(tekst('function Bgw_stan(')),
    }).toEqual({
      Bkz_wygrywa: '02cab63cf1092f0e0884e262bb623b0a986599cf155f4dd6b8a97932c30026bd',
      Bkz_zmiana: '4f49535d70585224777da722daf61d2a3ff6bd1f66c04e50f6a0fd05ffc715e0',
      Bgw_stan: 'f1d5bdba2e1b2e341c856f78263f0acd7d0a5bb588ea2ff7eb637b96c33826aa',
    });
  });
});

describe('P-SYNC-WLASCICIEL — rev wyniku bez nadmuchania i pętla scaleń', () => {
  /* Fuzz różnicowy do tej poprawki (400 przebiegów, trzy urządzenia): pierwsza wersja poprawki dawała wynikowi
     rozstrzygnięcia między kartami rev o 1 wyższą niż obie (propozycja recenzenta), także gdy treść obu rekordów była
     ta sama (ta sama chwila zmiany). Rev rosła bez zmiany treści, a później regułą tej samej karty („najpierw rev”)
     wygrywała z późniejszą poprawką tej wersji — w 4 przebiegach gubiło to poprawki, które zostawały na dd21d11.
     Scenariusz z przebiegu 50: B scala X → Y, C (później) scala Y → X, A poprawia x1 w X; B dostaje ładunek C — Y jest
     w zbiorze N, x1 wraca pod X („zabierz”, treść ta sama). Potem poprawka A ma przetrwać na wszystkich.
     [ZIELONY na dd21d11; CZERWONY na wariancie „max + 1” — x1 = 60:120 na A, B i C] */
  it('wynik „zabierz” z tą samą treścią nie dostaje wyższej rev: późniejsza poprawka tej samej karty przetrwa', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5);
    await B.v.mergePatients(X, Y); // B: x1 pod Y, rev 1
    await chwila(5);
    await C.v.mergePatients(Y, X); // C: nagrobek Y późniejszy; x1 zostaje pod X (rev 0)
    await chwila(5);
    await A.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true }); // A: rev 1, najpóźniejsza zmiana
    const pb = kopia(await B.v.exportSyncPayload()), pc = kopia(await C.v.exportSyncPayload());
    await B.v.mergeSyncPayload(pc); await C.v.mergeSyncPayload(pb);
    const wB = (await B.baza.listSnapshotsForUser(B.uid, X)).find((s) => s.snapshotId === x1);
    for (let i = 0; i < 3; i += 1) { await sync(A); await sync(B); await sync(C); }
    for (const d of [A, B, C]) expect(await trescWersji(d, X, x1), `x1 na ${d.nazwa}`).toBe('61:120.5');
    expect(wB && wB.rev, 'x1 wróciła pod X na B z rev 1 (wyższa z dwóch), nie 2').toBe(1);
  }, CZAS);

  /* Pętla scaleń na dwóch urządzeniach (przebieg 332 fuzzu): A scala X → Y; B ma nowy zapis X (X zostaje), przyjmuje
     scalenie A (x1 pod Y, rev 1), a potem sam scala Y → X — x1 wraca pod X z rev 2 bez zmiany treści. C (bez
     synchronizacji od początku) poprawia x1 w X (rev 1, najpóźniejsza zmiana). Obie wersje leżą pod tą samą kartą,
     więc rozstrzyga reguła tej samej karty. Do P-POZNIEJSZA-POPRAWKA (D-7 wariant 2) liczyła najpierw rev: wygrywała
     rev 2 (dwa przeniesienia) i poprawka C ginęła na B i C (60:120, „znane ograniczenie”). Teraz wygrywa późniejsza
     zmiana: poprawka C zostaje na A, B i C, z rev 2 = wyższa z dwóch (P-REV-MAX, PD-6 c: jak starsze aplikacje). */
  it('pętla scaleń X → Y (A) i Y → X (B), poprawka x1 w X na C: późniejsza poprawka wygrywa z rev 2 z przeniesień (D-7 wariant 2)', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5);
    await A.v.mergePatients(X, Y);
    await chwila(5);
    await zapiszWersje(B, X, [60, 66, 72]); // X na B zapisana po scaleniu na A — zostaje
    await sync(A); await sync(B); // B: x1, x2 pod Y (rev 1), X z nową wersją
    await chwila(5);
    await B.v.mergePatients(Y, X); // B: x1 z powrotem pod X, rev 2
    expect((await B.baza.listSnapshotsForUser(B.uid, X)).find((s) => s.snapshotId === x1).rev).toBe(2);
    await chwila(5);
    await C.v.updateSnapshotPayload(X, x1, zapis([61]), { preserveSavedAt: true }); // C: rev 1, najpóźniejsza
    const pb = kopia(await B.v.exportSyncPayload()), pc = kopia(await C.v.exportSyncPayload());
    await B.v.mergeSyncPayload(pc); await C.v.mergeSyncPayload(pb);
    expect(await trescWersji(B, X, x1), 'B przyjmuje późniejszą poprawkę C').toBe('61:120.5');
    expect(await trescWersji(C, X, x1), 'C zostaje przy swojej poprawce').toBe('61:120.5');
    expect((await B.baza.listSnapshotsForUser(B.uid, X)).find((s) => s.snapshotId === x1).rev, 'rev = wyższa z dwóch (P-REV-MAX), nie rev zdalna').toBe(2);
    for (let i = 0; i < 3; i += 1) { await sync(A); await sync(B); await sync(C); }
    for (const d of [A, B, C]) expect(await trescWersji(d, X, x1), `x1 na ${d.nazwa} po rundach`).toBe('61:120.5');
    for (const d of [A, B, C]) expect((await d.baza.listSnapshotsForUser(d.uid, X)).find((s) => s.snapshotId === x1).rev, `rev x1 na ${d.nazwa} po rundach`).toBe(2);
  }, CZAS);

  /* T7 (D-7 wariant 2, kontrola): ta sama pętla bez poprawki na C. x1 pod X na B (rev 2 z dwóch przeniesień) i pod X
     na C (rev 0) mają tę samą chwilę zmiany (scalenie jej nie rusza), więc decyduje rev: znacznik przeniesień rozchodzi
     się w tej samej karcie jak dotąd, treść bez zmian. */
  it('T7 pętla scaleń bez poprawki: równa chwila zmiany, decyduje rev — x1 na C dostaje rev 2, treść ta sama', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    const x1 = idPo(et, 'x1');
    await chwila(5); await A.v.mergePatients(X, Y);
    await chwila(5); await zapiszWersje(B, X, [60, 66, 72]);
    await sync(A); await sync(B);
    await chwila(5); await B.v.mergePatients(Y, X);
    const pb = kopia(await B.v.exportSyncPayload()), pc = kopia(await C.v.exportSyncPayload());
    await B.v.mergeSyncPayload(pc); await C.v.mergeSyncPayload(pb);
    const naC = (await C.baza.listSnapshotsForUser(C.uid, X)).find((s) => s.snapshotId === x1);
    expect(naC && naC.rev, 'C: znacznik przeniesień (rev 2)').toBe(2);
    for (const d of [B, C]) expect(await trescWersji(d, X, x1), `x1 na ${d.nazwa}`).toBe('60:120');
  }, CZAS);

  /* T9 (D-7 wariant 2, znane ograniczenie, PD-10): ta sama pętla, ale C edytuje bieżący pomiar starej X (x2) w oknie
     „Edytuj pomiar” — nowa chwila zapisu wersji (preserveSavedAt: false). Poprawka przetrwa (dotąd ginęła pod rev 2),
     a jej chwila zapisu idzie z treścią, więc x2 zostaje bieżącą wersją scalonej X na A, B i C: dawna głowa X bez
     wersji x3 i bez scalenia. Przy jednym scaleniu Y → X dzieje się tak już przed D-7. */
  it('T9 pętla scaleń, C edytuje bieżący pomiar starej X (nowa chwila zapisu): poprawka przetrwa, x2 bieżącą wersją X na trzech', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = await urzadzenie('C');
    const X = await karta(A.v); await chwila(4);
    const Y = await karta(A.v);
    const sync = chmura(); await sync(A); await sync(B); await sync(C);
    const et = await etykiety(A, { X, Y });
    const x2 = idPo(et, 'x2');
    await chwila(5); await A.v.mergePatients(X, Y);
    await chwila(5); await zapiszWersje(B, X, [60, 66, 72]);
    await sync(A); await sync(B);
    await chwila(5); await B.v.mergePatients(Y, X);
    await chwila(5);
    await C.v.updateSnapshotPayload(X, x2, zapis([60, 67]), { preserveSavedAt: false });
    const pb = kopia(await B.v.exportSyncPayload()), pc = kopia(await C.v.exportSyncPayload());
    await B.v.mergeSyncPayload(pc); await C.v.mergeSyncPayload(pb);
    for (let i = 0; i < 3; i += 1) { await sync(A); await sync(B); await sync(C); }
    for (const d of [A, B, C]) {
      expect(await trescWersji(d, X, x2), `x2 na ${d.nazwa}: poprawka C`).toBe('60:120,67:123.5');
      expect((await d.v.getLatestSnapshot(X)).snapshotId, `${d.nazwa}: bieżąca wersja X = x2`).toBe(x2);
    }
  }, CZAS);
});

/* Regresja dawnej utraty poprawki (przegląd końcowy 2, napraw2/30 uwaga 1): po „Scal pacjentów” X → Y → Z poprawka bieżącego
   pomiaru X z urządzenia, które o scaleniach nie wiedziało (okno „Edytuj pomiar”, nowa chwila zapisu), trafia pod Z
   do dawnej wersji x2 — z jej chwilą zapisu sprzed scaleń (reguła P-SYNC-WLASCICIEL: bieżącą wersją Z zostaje głowa
   scalenia). Dawna retencja przycinała x2 do ostatniej wersji miesiąca i usuwała poprawkę z obu urządzeń.
   Trwałe wizyty chronią ostatnią wersję KAŻDEJ wizyty, także po przeniesieniu między kartami: x2 pozostaje
   kanonicznym stanem swojej wizyty, a bieżąca głowa Z nie zostaje nadpisana. Prawdziwy vilda_retention.js,
   zegar Date podmieniony (vi.useFakeTimers). */
describe('P-SYNC-WLASCICIEL — retencja zachowuje poprawkę przeniesionej wizyty po scaleniu kart', () => {
  async function gdziePoprawka(d) {
    const wynik = [];
    for (const k of await d.baza.listPatientsForUser(d.uid)) {
      const p = await d.v.getPatient(k.patientId);
      for (const q of p.snapshots) if (/66:124/.test(pomiaryZ(q.payload))) wynik.push(`${k.patientId}/${q.snapshotId}`);
    }
    for (const e of await d.v.listTrashedSnapshots()) wynik.push(`kosz:${e.snapshotId}`);
    return wynik;
  }
  it('łańcuch X → Y → Z (Z ma 10 wersji), poprawka pomiaru X na B i nowa wizyta w Z na A: retencja zachowuje x2 z poprawką na obu urządzeniach', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let t = 0;
    const ustaw = (iso) => { t = Date.parse(iso); vi.setSystemTime(new Date(t)); };
    const krok = (ms = 1000) => { t += ms; vi.setSystemTime(new Date(t)); };
    try {
      ustaw('2026-03-02T10:00:00.000Z');
      const A = await urzadzenie('A', { retencja: true }), B = await urzadzenie('B', { retencja: true });
      const zap = async (wieki, pid) => { const r = await A.v.savePatient(zapis(wieki), pid ? { patientId: pid, dedup: false } : { dedup: false }); krok(); return r; };
      const X = (await zap([60])).patientId; krok(300000); const x2 = (await zap([60, 66], X)).snapshotId;
      const originalVisitId = (await A.v.getLatestSnapshot(X)).payload.visit.visitId;
      ustaw('2026-03-20T10:00:00.000Z'); const Y = (await zap([72])).patientId; await zap([72, 78], Y);
      ustaw('2026-03-25T10:00:00.000Z'); const Z = (await zap([84])).patientId; await zap([84, 90], Z);
      ustaw('2026-03-26T10:00:00.000Z'); await zap([84, 90], Z);
      ustaw('2026-03-27T10:00:00.000Z'); await zap([84, 90], Z);
      const sync = chmura(); await sync(A); krok(); await sync(B); krok();
      ustaw('2026-06-01T10:00:00.000Z');
      await A.v.mergePatients(X, Y); krok();
      const zm = (await A.v.mergePatients(Y, Z)).snapshotId; krok();
      await chwila(50);
      expect((await A.v.getPatient(Z)).snapshots.length, 'kontrola: Z ma 10 wersji (próg retencji)').toBe(10);
      ustaw('2026-06-01T11:00:00.000Z');
      const gx = await B.v.getLatestSnapshot(X);
      expect(gx.snapshotId, 'kontrola: B nie wie o scaleniach, głowa X = x2').toBe(x2);
      const poprawiony = JSON.parse(JSON.stringify(gx.payload)); poprawiony.advanced.data.measurements[1].height = 124;
      await B.v.updateSnapshotPayload(X, x2, poprawiony, { preserveSavedAt: false }); krok();
      for (let i = 0; i < 4; i += 1) { await sync(A); krok(); await sync(B); krok(); }
      // Reguła P-SYNC-WLASCICIEL: poprawka w historii karty scalonej (x2 pod Z), bieżąca wersja Z = głowa scalenia.
      for (const d of [A, B]) expect(await gdziePoprawka(d), `poprawka x2 pod Z na ${d.nazwa}`).toEqual([`${Z}/${x2}`]);
      const glowaZ = await A.v.getLatestSnapshot(Z);
      expect(glowaZ.snapshotId).toBe(zm);
      expect(pomiaryZ(glowaZ.payload), 'bieżąca wersja Z bez poprawki').toBe('60:120,66:123,72:126,78:129,84:132,90:135');
      // Nowa wizyta w Z na A (formularz z bieżącej wersji + 96 mies.) — zapis uruchamia retencję.
      ustaw('2026-06-01T12:00:00.000Z');
      const wizyta = JSON.parse(JSON.stringify(glowaZ.payload));
      wizyta.advanced.data.measurements.push(pomiar(96));
      wizyta.visit = { version: 1, visitId: globalThis.crypto.randomUUID(), patientId: Z,
        clinicalDateISO: '2026-06-01', createdAtISO: new Date().toISOString(), origin: 'explicit' };
      await A.v.savePatient(wizyta, { patientId: Z, dedup: false }); krok();
      await chwila(100); // retencja po zapisie (asynchronicznie)
      for (let i = 0; i < 4; i += 1) { await sync(A); krok(); await sync(B); krok(); }
      await chwila(50);
      for (const d of [A, B]) {
        expect(await gdziePoprawka(d), `poprawka po retencji na ${d.nazwa}`).toEqual([`${Z}/${x2}`]);
        const canonical = (await d.v.getPatientVisits(Z)).find(row => row.visitId === originalVisitId);
        expect(canonical, `ta sama przeniesiona wizyta na ${d.nazwa}`).toMatchObject({ patientId: Z, snapshotId: x2 });
        expect(pomiaryZ(canonical.payload), `zachowana poprawka w kanonicznym stanie na ${d.nazwa}`).toBe('60:120,66:124');
      }
      const nagrobki = ((await A.baza.getUserMeta(A.uid)).snapshotTombstones || []).filter((e) => e.snapshotId === x2);
      expect(nagrobki, 'ostatni stan wizyty x2 nie dostaje nagrobka retencji').toEqual([]);
      expect(pomiaryZ((await A.v.getLatestSnapshot(Z)).payload)).toBe('60:120,66:123,72:126,78:129,84:132,90:135,96:138');
    } finally { vi.useRealTimers(); }
  }, 120_000);
});

describe('P-SYNC-WLASCICIEL — pomocnik testów kartaWzgledem', () => {
  // [CZERWONY na dd21d11 — pętla „do skutku” przy skrajnym identyfikatorze przekracza limit] Uwaga recenzenta do
  // dd21d11 (waga średnia): identyfikator po właściwej stronie za jednym razem, także przy `inny` na końcu zakresu.
  it('karta po właściwej stronie także przy skrajnym identyfikatorze, bez losowania do skutku', async () => {
    const A = await urzadzenie('A');
    // Skrajny mały identyfikator składany w czasie wykonania: jego jedenaście zer wpisanych w źródle kontrola polityki
    // repozytorium (npm test → test:repo) bierze za numer o poprawnej sumie PESEL. Wartość ta sama.
    const PRZYPADKI_ID = [
      ['ffffffff-ffff-4fff-bfff-fffffffffff0', true], ['ffee0000-0000-4000-8000-000000000000', true],
      [`00000000-0000-4000-8000-${'0'.repeat(11)}f`, false], ['0045ffff-ffff-4fff-bfff-ffffffffffff', false],
      [globalThis.crypto.randomUUID(), true], [globalThis.crypto.randomUUID(), false],
    ];
    for (const [inny, wiekszy] of PRZYPADKI_ID) {
      const id = await kartaWzgledem(A, inny, wiekszy);
      expect(id > inny, `${id} względem ${inny}`).toBe(wiekszy);
      expect((await A.baza.listSnapshotsForUser(A.uid, id)).length).toBe(2);
    }
  }, 10_000);
});

// [CZERWONY na audyt — tych funkcji i wywołań nie było]
/* Uwaga recenzji gałęzi 44ba49f7 (U2): po „Scal pacjentów” X → Y integracja wysyła prawie jednocześnie deltę karty Y
   (gt, onPatientSaved) i deltę nagrobka X, która niesie też kartę Y (At, onPatientDeleted; Bsw_deltaNagrobka). Chromium
   ogranicza łączny rozmiar ciał żądań keepalive w locie do 64 KiB, więc przy delcie Y ok. 30–60 tys. znaków drugi
   sendBeacon zwraca false. Integracja wyniku nie sprawdzała: delta przepadała bez śladu [CZERWONE na 44ba49f7 —
   fetch nie był wołany, serwer dostawał jedną deltę]. Po poprawce odrzucona delta idzie tym samym ciałem zwykłym fetch.
   Prawdziwy vilda_sync_integration.js i prawdziwy sejf; navigator.sendBeacon i fetch to atrapy, które zapisują wysyłki.
   Model limitu jak w Chromium (bajty ciał w locie ≤ 65 536; beacon „w locie”, dopóki serwer nie odpowie). */
describe('P-SYNC-WLASCICIEL — delty po „Scal pacjentów” a odrzucony sendBeacon (prawdziwy vilda_sync_integration.js)', () => {
  const ADRES = 'https://sync.test.invalid';
  function integracja(vault, beacon) {
    const wysylki = [];
    const sejf = Object.assign(Object.create(vault), { getSyncMaterial: async () => ({ ...(await vault.getSyncMaterial()), authToken: 'test-token' }) });
    const win = {
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init ? init.detail : undefined; } },
      localStorage: magazyn(), sessionStorage: magazyn(),
      navigator: {
        sendBeacon(u, d) {
          const r = beacon(u, d);
          wysylki.push({ droga: 'beacon', u: String(u), cialo: String(d), przyjety: r });
          return r;
        },
      },
      fetch: async (u, o) => { wysylki.push({ droga: 'fetch', u: String(u), cialo: String(o && o.body), opcje: o }); return { ok: false, status: 503 }; },
      setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a), setInterval: () => 0, clearInterval: () => {},
      addEventListener() {}, removeEventListener() {},
      document: { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, hidden: false },
      VildaVault: sejf, VILDA_SYNC_WORKER_URL: ADRES,
      VildaSync: { detectApi: async () => ({features:['events']}), syncPush: () => Promise.resolve(), syncPull: () => Promise.resolve(), onSyncStart() {}, onSyncComplete() {}, onSyncError() {} },
    };
    win.window = win; win.self = win; win.top = win;
    win.localStorage.setItem('vilda-sync-enabled-v1', 'true');
    loadBrowserScript('vilda_sync_integration.js', win);
    return wysylki;
  }
  // Delty na adres delty; treść odszyfrowana kluczem nadawcy.
  const delt = (wysylki) => wysylki.filter((w) => w.u.startsWith(ADRES + '/v1/slots/') && w.u.endsWith('/events'));
  async function tresc(v, w) {
    const {token, events} = JSON.parse(w.cialo);
    expect(events).toHaveLength(1);
    const [payload] = events;
    const p = await v.decryptPayloadForCurrentUser(payload.iv, payload.data);
    const {slotId} = await v.getSyncMaterial();
    expect(w.u).toBe(ADRES + '/v1/slots/' + slotId + '/events');
    expect(p.eventBinding).toEqual({version:1, slotId, epoch:0, eid:payload.eid});
    return { token, karty: (p.patients || []).map((k) => k.patientId), nagrobki: (p.tombstones || []).map((t) => t.patientId) };
  }
  async function czekajNa(warunek, ms = 5000) {
    const koniec = Date.now() + ms;
    while (!warunek()) { if (Date.now() > koniec) return; await chwila(10); }
  }
  // Karta Y z `n` wersjami o rosnącej liczbie pomiarów: delta Y rośnie z n (n = 14 → ok. 35 tys. znaków).
  async function scalDuze(A, n) {
    const rekord = (k) => ({ name: 'Testowy Jan', user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 5, height: 110, weight: 19 },
      advanced: { data: { measurements: Array.from({ length: k }, (_, i) => ({ uid: `m-${i}`, ageMonths: 12 + i, ageYears: (12 + i) / 12, height: 70 + i / 2, weight: 9 + i / 6, note: 'pomiar kontrolny fikcyjny' })) } } });
    const X = (await A.v.savePatient(rekord(2), { dedup: false })).patientId;
    let Y = null;
    for (let i = 0; i < n; i += 1) Y = (await A.v.savePatient(rekord(6 + i), Y ? { patientId: Y, dedup: false } : { dedup: false })).patientId;
    const dY = (await A.v.buildPatientDelta(Y)).data.length;
    return { X, Y, dY };
  }
  // Limit Chromium: suma bajtów ciał w locie ≤ 64 KiB; beacon jest w locie przez `lot` ms.
  function limitChromium(lot = 200) {
    let wLocie = 0;
    return (u, d) => {
      const n = Buffer.byteLength(String(d));
      if (wLocie + n > 65536) return false;
      wLocie += n;
      setTimeout(() => { wLocie -= n; }, lot);
      return true;
    };
  }

  it('[CZERWONY na 44ba49f7] delta Y 30–60 tys. znaków, limit 64 KiB: drugi beacon odrzucony, ta sama delta idzie fetch — serwer dostaje obie', async () => {
    const A = await urzadzenie('A');
    const { X, Y, dY } = await scalDuze(A, 14);
    expect(dY, 'delta Y w paśmie 30–60 tys. znaków').toBeGreaterThan(30_000);
    expect(dY).toBeLessThanOrEqual(60_000);
    const wysylki = integracja(A.v, limitChromium());
    await A.v.mergePatients(X, Y);
    await czekajNa(() => delt(wysylki).filter((w) => w.droga === 'fetch' || w.przyjety).length >= 2);
    const odrzucone = delt(wysylki).filter((w) => w.droga === 'beacon' && !w.przyjety);
    expect(odrzucone, 'kontrola: przypadek trafia w limit').toHaveLength(1);
    const doszly = delt(wysylki).filter((w) => w.droga === 'fetch' || w.przyjety);
    expect(doszly.map((w) => w.droga).sort()).toEqual(['beacon', 'fetch']);
    const fetchem = doszly.find((w) => w.droga === 'fetch');
    expect(fetchem.cialo, 'fetch niesie to samo ciało, które odrzucił beacon').toBe(odrzucone[0].cialo);
    expect(fetchem.opcje).toMatchObject({ method: 'POST' });
    expect(fetchem.opcje.keepalive, 'bez keepalive — inaczej ten sam limit').toBeFalsy();
    const t = await Promise.all(doszly.map((w) => tresc(A.v, w)));
    expect(t.every((x) => x.token === 'test-token')).toBe(true);
    expect(t.find((x) => x.nagrobki.includes(X)), 'delta nagrobka X z kartą Y').toMatchObject({ karty: [Y], nagrobki: [X] });
    expect(t.filter((x) => !x.nagrobki.length && x.karty.includes(Y)), 'delta karty Y').toHaveLength(1);
  }, CZAS);

  it('[CZERWONY na 44ba49f7] sendBeacon zawsze false albo rzuca: obie delty idą fetch, każda raz', async () => {
    for (const beacon of [() => false, () => { throw new TypeError('beacon niedostępny'); }]) {
      const A = await urzadzenie('A');
      const X = await karta(A.v);
      const Y = await karta(A.v);
      const wysylki = integracja(A.v, beacon);
      await A.v.mergePatients(X, Y);
      await czekajNa(() => delt(wysylki).filter((w) => w.droga === 'fetch').length >= 2);
      await chwila(50);
      const f = delt(wysylki).filter((w) => w.droga === 'fetch');
      expect(f).toHaveLength(2);
      const t = await Promise.all(f.map((w) => tresc(A.v, w)));
      expect(t.map((x) => x.nagrobki.join(',')).sort()).toEqual(['', X]);
    }
  }, CZAS);

  it('[kontrola] beacon przyjęty: bez fetch (droga jak dotąd); delta nagrobka zwykłego usunięcia bez karty', async () => {
    const A = await urzadzenie('A');
    const X = await karta(A.v);
    const Y = await karta(A.v);
    const Z = await karta(A.v);
    const wysylki = integracja(A.v, () => true);
    await A.v.mergePatients(X, Y);
    await A.v.removePatient(Z);
    await czekajNa(() => delt(wysylki).length >= 3);
    await chwila(50);
    expect(delt(wysylki).map((w) => w.droga)).toEqual(['beacon', 'beacon', 'beacon']);
    const t = await Promise.all(delt(wysylki).map((w) => tresc(A.v, w)));
    expect(t.find((x) => x.nagrobki.includes(Z)), 'zwykłe usunięcie: sam nagrobek').toMatchObject({ karty: [], nagrobki: [Z] });
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — „Usuń pacjenta” w innej karcie przeglądarki a usunięcie karty w scalaniu (przegląd poprawki P1 D-21, F2)', () => {
  // Bsl_usunPacjenta czytało pod blokadą świeżo kartę, ale nie nagrobek karty, i zawsze wpisywało nagrobek z chwilą
  // z decyzji na starcie scalania. A: X [x1 x2], pełna synchronizacja A → B → C; B usuwa X (eB), C (nie wie o tym)
  // zapisuje nową wersję X po eB. Na A „Usuń pacjenta” X (chwila e, późniejsza niż zapis C) stoi pod blokadą X tuż przed
  // zdjęciem karty, a scalanie ładunku B decyduje na starcie (nagrobek eB z ładunku, karta X tu sprzed eB, lokalnego
  // nagrobka jeszcze nie ma) i czeka na blokadę X. [CZERWONY na ab8ead6 — nagrobek X na A = eB, a pełny ładunek C
  // przywraca X na A; wysyłka A niesie X dalej.] Teraz zostaje późniejszy z nagrobków: z decyzji i lokalny. Kontrola:
  // lokalny nagrobek starszy niż nagrobek z ładunku nie cofa chwili. Dane FIKCYJNE.
  const BLOKADY = { 'kolejka strony': () => null, 'atrapa Web Locks': () => atrapaLocks() };
  const nagrobekX = async (d, X) => ((await d.baza.listTombstonesForUser(d.uid)).find((t) => t.patientId === X) || {}).deletedAtISO || null;

  for (const [nazwaBlokad, locks] of Object.entries(BLOKADY)) {
    it(`[CZERWONY na ab8ead6] scalanie czeka na blokadę X trzymaną przez „Usuń pacjenta” (${nazwaBlokad}): nagrobek X na A = e, pełne ładunki C i A nie przywracają X`, async () => {
      const A = await urzadzenie('A', { locks: locks() });
      const B = await urzadzenie('B');
      const C = await urzadzenie('C');
      const X = await karta(A.v);
      const sync = chmura();
      await sync(A); await sync(B); await sync(C);
      await chwila(5);
      await B.v.removePatient(X);
      const eB = await nagrobekX(B, X);
      await chwila(5);
      await zapiszWersje(C, X, [60, 66, 72]);
      const tC = (await C.baza.getPatientForUser(C.uid, X)).lastSavedAtISO;
      const ladunekB = kopia(await B.v.exportSyncPayload());
      await chwila(5);
      let e = null;
      A.v.onPatientDeleted((z) => { if (z && z.patientId === X) e = z.deletedAtISO; });
      // „Usuń pacjenta” na A: blokada X wzięta, karta jeszcze nie zdjęta, chwila e jeszcze nie wyznaczona
      const p = A.pulapka('removePatientForUser', (uid, pid) => pid === X);
      const usun = A.v.removePatient(X);
      await p.osiagnieta;
      let koniecSync = false;
      const scal = A.v.mergeSyncPayload(ladunekB).then(() => { koniecSync = true; });
      await chwila(30);
      const czekala = !koniecSync;
      p.zwolnij();
      await usun;
      await scal;
      expect(czekala, 'scalanie czekało na blokadę X').toBe(true);
      expect(eB < tC && tC < e, `eB ${eB} < zapis C ${tC} < e ${e}`).toBe(true);
      expect(await A.baza.getPatientForUser(A.uid, X)).toBeFalsy();
      expect(await nagrobekX(A, X), 'nagrobek X na A: e, nie cofnięty do eB').toBe(e);
      await A.v.mergeSyncPayload(kopia(await C.v.exportSyncPayload()));
      expect(await A.baza.getPatientForUser(A.uid, X), 'pełny ładunek C nie przywraca X na A').toBeFalsy();
      expect(await nagrobekX(A, X)).toBe(e);
      const ladunekA = kopia(await A.v.exportSyncPayload());
      for (const d of [B, C]) {
        await d.v.mergeSyncPayload(kopia(ladunekA));
        expect(await d.baza.getPatientForUser(d.uid, X), d.nazwa).toBeFalsy();
        expect(await d.baza.listSnapshotsForUser(d.uid, X), d.nazwa).toEqual([]);
        expect(await nagrobekX(d, X), d.nazwa).toBe(e);
      }
    }, CZAS);
  }

  it('[kontrola] lokalny nagrobek X starszy niż nagrobek z ładunku: zostaje nowszy z ładunku', async () => {
    const A = await urzadzenie('A');
    const B = await urzadzenie('B');
    const X = await karta(A.v);
    await B.v.mergeSyncPayload(kopia(await A.v.exportSyncPayload()));
    await chwila(5);
    await A.v.removePatient(X);
    const e1 = await nagrobekX(A, X);
    await chwila(5);
    await B.v.removePatient(X);
    const eB = await nagrobekX(B, X);
    expect(e1 < eB).toBe(true);
    await A.v.mergeSyncPayload(kopia(await B.v.exportSyncPayload()));
    expect(await nagrobekX(A, X)).toBe(eB);
  }, CZAS);
});

describe('P-SYNC-WLASCICIEL — karta opróżniona w fazie przeniesień znika ze znanym nagrobkiem „Scal pacjentów” (E3-PR0e1)', () => {
  /* E3-PR0e1 (decyzja 1 właściciela z 2026-11-23). A i B: X [x1 x2] i Y [y1 y2], pełna synchronizacja. B robi „Scal
     pacjentów” X → Y (nagrobek X z chwilą T) i poprawia x2 już pod Y (rev 2); A — bez wiedzy o scaleniu — poprawia x2
     w starej X (rev 1, po T), więc chwila zapisu X na A jest późniejsza niż T i X nie jest w zbiorze N. W scalaniu
     ładunku B na A x1 i x2 wygrywają przypisanie dla Y (wyższa rev), faza przeniesień zabiera X ostatnią wersję i X
     znika. Dotąd znikała bez nagrobka: A nie pamiętała, że X to stara karta scalona z Y (druga wymiana dopisywała
     nagrobek — bez punktu stałego po jednej wymianie). Teraz, gdy scalaniu znany jest nagrobek X (z ładunku albo
     tutejszy), X znika razem z nim — z tym samym, który wysłało urządzenie scalające; zapis tylko, gdy tutejszego nie
     ma albo jest wcześniejszy, po usunięciu karty, w sesji scalania. Bez znanego nagrobka (delta karty Y przed deltą
     nagrobka X) — jak dotąd bez nagrobka; przy decyzji „zabierz” (X w N) nagrobek stawia jak dotąd Bsl_usunPacjenta.
     [CZERWONY na bazie] — X znika bez nagrobka; [kontrola] — strażniki reguły, zielone na bazie. */
  const nagrobek = async (d, P) => ((await d.baza.listTombstonesForUser(d.uid)).find((t) => t.patientId === P) || {}).deletedAtISO || null;
  const pelnaKopia = async (od, do_) => do_.v.mergeSyncPayload(kopia(await od.v.exportSyncPayload()));
  // A, B (i C przy trzecie = true): X [x1 x2], Y [y1 y2], pełna synchronizacja; B: „Scal pacjentów” X → Y (ym, nagrobek
  // X z chwilą T), potem poprawka x2 pod Y z zachowaną chwilą zapisu (rev 2).
  async function przygotuj(kolejnoscId, { trzecie = false, przedScaleniem = null } = {}) {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), C = trzecie ? await urzadzenie('C') : null;
    const X = await karta(A.v);
    await chwila(4);
    const Y = await kartaWzgledem(A, X, kolejnoscId === 'X<Y');
    const sync = chmura();
    await sync(A); await sync(B);
    if (C) await sync(C);
    const et = await etykiety(A, { X, Y });
    const x2 = idPo(et, 'x2');
    if (przedScaleniem) await przedScaleniem({ A, B, C, X, Y, et });
    await chwila(5);
    et[(await B.v.mergePatients(X, Y)).snapshotId] = 'ym';
    const T = await nagrobek(B, X);
    await chwila(5);
    await B.v.updateSnapshotPayload(Y, x2, zapis([60, 67]), { preserveSavedAt: true });
    return { A, B, C, X, Y, et, x2, T, sync };
  }
  // A, bez wiedzy o scaleniu, poprawia x2 w X po T (rev 1): chwila zapisu X na A późniejsza niż T — X poza zbiorem N.
  async function poprawkaA(p) {
    await chwila(5);
    await p.A.v.updateSnapshotPayload(p.X, p.x2, zapis([60, 68]), { preserveSavedAt: true });
    expect((await p.A.baza.getPatientForUser(p.A.uid, p.X)).lastSavedAtISO > p.T, 'X poza zbiorem N na A').toBe(true);
  }
  const SCALONA = { Y: karta2(5, ['x1', 'x2', 'y1', 'y2', 'ym']) };
  const Z_NOWA = { X: karta2(1, ['n']), Y: SCALONA.Y };
  async function oczekuj(d, p, karty, nagrobki, opis) {
    const s = await stan(d, p.et);
    expect(s.karty, `karty ${opis}`).toEqual(karty);
    if (nagrobki) expect(s.nagrobki, `nagrobki ${opis}`).toEqual(nagrobki);
    expect(s.kosz, `kosz ${opis}`).toEqual([]);
    expect(s.sieroty, `wersje bez karty ${opis}`).toBe(0);
  }
  const zrzut = async (p, ...urz) => JSON.stringify(await Promise.all(urz.flatMap((d) => [stan(d, p.et), nagrobek(d, p.X)])));
  // Pierwszy zapis magazynu `metoda` dla karty X rzuca (fikcyjny błąd), dalsze idą zwykłą drogą.
  function bladRaz(d, metoda, X, tekst) {
    const oryg = d.baza[metoda];
    const st = { bledy: 0 };
    d.baza[metoda] = async function (uid, arg) {
      const pid = arg && typeof arg === 'object' ? arg.patientId : arg;
      if (pid === X && !st.bledy) { st.bledy += 1; throw new Error(tekst); }
      return oryg.call(this, uid, arg);
    };
    return st;
  }

  it.each(KOLEJNOSCI)('[CZERWONY na bazie] pełna kopia urządzenia, które scaliło X → Y i poprawiło x2 pod Y, na urządzeniu, które bez wiedzy o scaleniu poprawiło x2 w X (%s): X znika z nagrobkiem z chwilą scalenia, druga wymiana niczego nie zmienia', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await nagrobek(p.A, p.X), 'nagrobek X na A — ten z ładunku').toBe(p.T);
    // A odsyła wynik: B ma ten sam stan i tę samą treść x2; następna wymiana niczego nie zmienia (punkt stały).
    await pelnaKopia(p.A, p.B);
    await oczekuj(p.B, p, SCALONA, ['X'], 'B');
    expect(await trescWersji(p.B, p.Y, p.x2), 'x2 pod Y na B jak na A').toBe(await trescWersji(p.A, p.Y, p.x2));
    const przed = await zrzut(p, p.A, p.B);
    await pelnaKopia(p.B, p.A);
    await pelnaKopia(p.A, p.B);
    expect(await zrzut(p, p.A, p.B), 'punkt stały po jednej wymianie').toBe(przed);
  }, CZAS);

  it.each(KOLEJNOSCI)('[CZERWONY na bazie] delta nagrobka X z kartą Y z urządzenia, które scaliło (zbudowana po poprawce x2 pod Y, jak ponowna wysyłka), przed deltą karty Y (%s): X znika z nagrobkiem, delta karty Y potem niczego nie zmienia', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    const odszyfruj = async (z) => kopia(await p.B.v.decryptPayloadForCurrentUser(z.iv, z.data));
    const dX = await odszyfruj(await p.B.v.buildTombstoneDelta(p.X, p.T));
    expect(dX.patients.map((q) => q.patientId), 'delta nagrobka niesie kartę Y').toEqual([p.Y]);
    await p.A.v.mergeSyncPayload(dX);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A po delcie nagrobka');
    expect(await nagrobek(p.A, p.X)).toBe(p.T);
    const przed = await zrzut(p, p.A);
    await p.A.v.mergeSyncPayload(await odszyfruj(await p.B.v.buildPatientDelta(p.Y)));
    expect(await zrzut(p, p.A), 'delta karty Y po delcie nagrobka').toBe(przed);
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] delta karty Y, potem delta nagrobka X — kolejność zdarzeń urządzenia scalającego (%s): po delcie karty X znika bez nagrobka (scalanie go nie zna), delta nagrobka zapisuje go z chwilą scalenia', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    const [dY, dX, ...reszta] = await delty(p.B, [p.Y]);
    expect(reszta).toEqual([]);
    await p.A.v.mergeSyncPayload(dY);
    await oczekuj(p.A, p, SCALONA, [], 'A po delcie karty Y');
    await p.A.v.mergeSyncPayload(dX);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A po delcie nagrobka');
    expect(await nagrobek(p.A, p.X)).toBe(p.T);
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] A zapisało w X nową wizytę po scaleniu (D-4 A) (%s): x1 i x2 przechodzą pod Y, X zostaje z nową wizytą bez nagrobka — na A, na trzecim urządzeniu i na B po pełnej kopii A', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId, { trzecie: true });
    await poprawkaA(p);
    await chwila(5);
    p.et[(await zapiszWersje(p.A, p.X, [60, 66, 72])).snapshotId] = 'n';
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, Z_NOWA, [], 'A');
    await pelnaKopia(p.A, p.C);
    await pelnaKopia(p.A, p.B);
    for (const d of [p.C, p.B]) await oczekuj(d, p, Z_NOWA, [], d.nazwa);
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] trzecie urządzenie zapisało w X nową wizytę po scaleniu, a przed poprawką A (%s): pełna kopia A zostawia tam X z tą wizytą, a po jego kopii X wraca bez nagrobka na A i na urządzeniu, które scaliło', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId, { trzecie: true });
    await chwila(5);
    p.et[(await zapiszWersje(p.C, p.X, [60, 66, 72])).snapshotId] = 'n';
    await poprawkaA(p);
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, null, 'A');
    await pelnaKopia(p.A, p.C);
    await oczekuj(p.C, p, Z_NOWA, [], 'C po kopii A');
    await pelnaKopia(p.C, p.A);
    await pelnaKopia(p.C, p.B);
    for (const d of [p.A, p.B]) await oczekuj(d, p, Z_NOWA, [], `${d.nazwa} po kopii C`);
  }, CZAS);

  // Wizyta nieznana urządzeniu scalającemu (C zapisał ją w X bez połączenia jeszcze przed „Scal pacjentów” na B), chmura
  // jak vilda_sync.js, B wysyła raz i więcej się nie synchronizuje. Przed E3-PR0e1 w kolejności B, A, C ta wizyta
  // przeżywała w X na C i na A (zwrócony duplikat), ale tylko dlatego, że A gubiło nagrobek X przy opróżnieniu karty,
  // a jego pełny eksport zastępował w chmurze ładunek B; w kolejności B, C, A (albo gdy B zsynchronizuje się jeszcze
  // raz) ginęła także wtedy. Teraz A przekazuje dalej ten sam nagrobek, który wysłało B, więc wynik nie zależy od
  // kolejności: wizyta ginie tak, jak zginęłaby od nagrobka B (znana usterka wizyty nieznanej scalającemu, do E3-PR0f).
  it.each(KOLEJNOSCI)('[CZERWONY na bazie] wizyta zapisana na trzecim urządzeniu w X przed scaleniem, nieznana urządzeniu, które scaliło (%s): w chmurze w kolejności B, A, C i B, C, A ten sam wynik — X znika z tą wizytą i z nagrobkiem z chwilą scalenia na wszystkich trzech (znana usterka do E3-PR0f)', async (kolejnoscId) => {
    const wynik = {};
    for (const [opis, kolejnosc] of [['B, A, C', ['B', 'A', 'C', 'A', 'C']], ['B, C, A', ['B', 'C', 'A', 'C', 'A']]]) {
      const p = await przygotuj(kolejnoscId, {
        trzecie: true,
        przedScaleniem: async (q) => { await chwila(5); q.et[(await zapiszWersje(q.C, q.X, [60, 66, 72])).snapshotId] = 'c'; },
      });
      await poprawkaA(p);
      for (const k of kolejnosc) await p.sync(p[k]);
      wynik[opis] = {};
      for (const d of [p.A, p.B, p.C]) {
        const s = await stan(d, p.et);
        wynik[opis][d.nazwa] = { karty: s.karty, nagrobki: s.nagrobki, kosz: s.kosz, sieroty: s.sieroty, nagrobekX: (await nagrobek(d, p.X)) === p.T };
      }
    }
    // Każde urządzenie: tylko Y z wersjami sprzed scalenia, nagrobek X z chwilą scalenia, bez wpisu w Koszu (wizyta c
    // ginie bez śladu — jak od nagrobka B przed zmianą). Przed E3-PR0e1 w kolejności B, A, C: A i C z X [c], bez nagrobka.
    const wszedzie = { karty: SCALONA, nagrobki: ['X'], kosz: [], sieroty: 0, nagrobekX: true };
    expect(wynik['B, A, C'], 'kolejność B, A, C').toEqual({ A: wszedzie, B: wszedzie, C: wszedzie });
    expect(wynik['B, C, A'], 'kolejność B, C, A — ten sam wynik').toEqual(wynik['B, A, C']);
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] późniejszy tutejszy nagrobek X zapisany w trakcie fazy przeniesień, jak „Usuń pacjenta” w innej karcie przeglądarki (%s): zostaje późniejszy', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    const pozniej = new Date(Date.parse(p.T) + 10 * 60_000).toISOString();
    const pul = p.A.pulapka('removePatientForUser', (uid, pid) => pid === p.X);
    const scalanie = pelnaKopia(p.B, p.A);
    await pul.osiagnieta;
    await p.A.baza.putTombstoneForUser(p.A.uid, { patientId: p.X, deletedAtISO: pozniej });
    pul.zwolnij();
    await scalanie;
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await nagrobek(p.A, p.X), 'późniejszy tutejszy nagrobek').toBe(pozniej);
  }, CZAS);

  it('[CZERWONY na bazie] nagrobek z chwilą scalenia tuż przed granicą 365 dni: tuż przed granicą eksport A niesie nagrobek X z chwilą scalenia, a po jej przekroczeniu już go nie niesie — tak samo jak eksport urządzenia, które scaliło', async () => {
    const p = await przygotuj('X<Y');
    await poprawkaA(p);
    const nagrobkiEksportu = async (d) => (kopia(await d.v.exportSyncPayload()).tombstones || []).filter((t) => t.patientId === p.X).map((t) => t.deletedAtISO);
    const t0 = Date.parse(p.T);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(t0 + 364 * 864e5 + 23 * 36e5);
      expect(await nagrobkiEksportu(p.B), 'B tuż przed granicą').toEqual([p.T]);
      await pelnaKopia(p.B, p.A);
      await oczekuj(p.A, p, SCALONA, null, 'A');
      // Bez tego sprawdzenia przypadek przechodził także wtedy, gdy A nie miało nagrobka wcale (przed E3-PR0e1).
      expect(await nagrobkiEksportu(p.A), 'A tuż przed granicą — nagrobek z chwilą scalenia, jak B').toEqual([p.T]);
      vi.setSystemTime(t0 + 365 * 864e5 + 2 * 36e5);
      expect(await nagrobkiEksportu(p.B), 'B po granicy').toEqual([]);
      expect(await nagrobkiEksportu(p.A), 'A po granicy — tak samo jak B').toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  }, CZAS);

  it.each(KOLEJNOSCI)('[CZERWONY na bazie] błąd zapisu nagrobka X w fazie przeniesień (%s): scalanie zgłasza błąd jak przy innych zapisach fazy, X już usunięta, wersje pod Y; ponowienie tego samego ładunku kończy się nagrobkiem z chwilą scalenia', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    const ladunek = kopia(await p.B.v.exportSyncPayload());
    const st = bladRaz(p.A, 'putTombstoneForUser', p.X, 'Fikcyjny błąd zapisu nagrobka');
    await expect(p.A.v.mergeSyncPayload(kopia(ladunek)), 'scalanie z błędem zapisu nagrobka').rejects.toThrow('Fikcyjny błąd zapisu nagrobka');
    expect(st.bledy).toBe(1);
    await oczekuj(p.A, p, SCALONA, [], 'A po błędzie');
    await p.A.v.mergeSyncPayload(kopia(ladunek));
    await oczekuj(p.A, p, SCALONA, ['X'], 'A po ponowieniu');
    expect(await nagrobek(p.A, p.X)).toBe(p.T);
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] błąd usunięcia opróżnionej karty X w fazie przeniesień (%s): scalanie zgłasza błąd, nagrobka X nie ma; ponowienie tego samego ładunku zostawia X pustą kartą bez nagrobka — znane ograniczenie, tak samo przed E3-PR0e1', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    await poprawkaA(p);
    const ladunek = kopia(await p.B.v.exportSyncPayload());
    const st = bladRaz(p.A, 'removePatientForUser', p.X, 'Fikcyjny błąd usunięcia karty');
    await expect(p.A.v.mergeSyncPayload(kopia(ladunek)), 'scalanie z błędem usunięcia karty').rejects.toThrow('Fikcyjny błąd usunięcia karty');
    expect(st.bledy).toBe(1);
    expect(await nagrobek(p.A, p.X), 'bez nagrobka X po błędzie usunięcia').toBe(null);
    // Wersje X leżą już pod Y, a X (zapis po scaleniu) nie przegrywa z nagrobkiem, więc ponowienie nie wchodzi ani do
    // fazy przeniesień, ani do zbioru N: X zostaje bez wersji z dawnym licznikiem — jak przed E3-PR0e1 (błąd usunięcia
    // karty w tej fazie nie jest naprawiany ponowieniem; błąd zapisu samego nagrobka jest — przypadek wyżej).
    await p.A.v.mergeSyncPayload(kopia(ladunek));
    await oczekuj(p.A, p, { X: karta2(1, []), Y: SCALONA.Y }, [], 'A po ponowieniu');
  }, CZAS);

  it.each(KOLEJNOSCI)('[kontrola] decyzja „zabierz” — A bez poprawki, X w zbiorze N (%s): wynik jak dotąd, nagrobek X z chwilą scalenia zapisany raz (Bsl_usunPacjenta)', async (kolejnoscId) => {
    const p = await przygotuj(kolejnoscId);
    p.A.zeruj();
    await pelnaKopia(p.B, p.A);
    await oczekuj(p.A, p, SCALONA, ['X'], 'A');
    expect(await nagrobek(p.A, p.X)).toBe(p.T);
    expect(p.A.licz.putTombstoneForUser, 'zapisy nagrobka w scalaniu').toBe(1);
  }, CZAS);
});

describe('strażniki źródła (P-SYNC-WLASCICIEL)', () => {
  const src = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');

  it('faza przeniesień bierze blokady obu kart (Bsl_podBlokada) w kolejności rosnących id', () => {
    const f = src.slice(src.indexOf('async function Bsl_przeniesWersje('), src.indexOf('async function Bsw_przenies('));
    expect(f.length).toBeGreaterThan(100);
    expect(f).toContain('const para = F < G ? [F, G] : [G, F];');
    const i0 = f.indexOf('Bsl_podBlokada(para[0],'), i1 = f.indexOf('Bsl_podBlokada(para[1],'), ip = f.indexOf('Bsw_przenies(p, teraz, ctx, opcje)');
    expect(i0).toBeGreaterThan(0);
    expect(i1).toBeGreaterThan(i0);
    expect(ip).toBeGreaterThan(i1);
    // zapisy przeniesienia (Bsw_przenies) i poprawki treści pod kartą G (Bsw_poprawTresc, decyzja 'tresc') wołane
    // wyłącznie z wnętrza obu blokad
    expect(f).toContain('return p.tylkoTresc ? Bsw_poprawTresc(p, teraz, opcje) : Bsw_przenies(p, teraz, ctx, opcje);');
    expect(f.indexOf('Bsw_poprawTresc(p, teraz, opcje)')).toBeGreaterThan(i1);
    expect(src.match(/Bsw_przenies\(/g)).toHaveLength(2);
    expect(src.match(/Bsw_poprawTresc\(/g)).toHaveLength(2);
    // karta oddająca wersję (licznik albo usunięcie pustej karty) — tylko z Bsw_przenies i z Bsw_przeniesPrzezyta
    // (np-ret-A1: wersja karty ze zbioru N, która wygrywa z wpisem retencji), w obu pod blokadami obu kart
    expect(src.match(/Bsw_poOddaniu\(/g)).toHaveLength(3);
    const fr = src.slice(src.indexOf('async function Bsw_przeniesPrzezyta('), src.indexOf('// Decyzja \'tresc\' (Bsw_decyzja), pod blokadami obu kart'));
    expect(fr).toContain('const X = k.X, H = k.H, para = X < H ? [X, H] : [H, X];');
    // Obie blokady obejmują zmianę właściciela, ponowną kontrolę sesji i zapis zaszyfrowanej wersji pod H.
    const ZAPIS_POD_H = /const moved=await Bvisit_moved\(g,H\); Bses_pilnuj\(opcje\);\s*await I\(\)\.putSnapshotForUser\(b, PatientClinicalWriteValue\(b,Object\.assign\(Bm1\(g\),moved,Bsw_przypisanie\(g, k\.e && k\.e\.patientId === H \? k\.e : null\)\)\)\);/;
    const r0 = fr.indexOf('Bsl_podBlokada(para[0],'), r1 = fr.indexOf('Bsl_podBlokada(para[1],'), rz = fr.search(ZAPIS_POD_H);
    expect(r0).toBeGreaterThan(0);
    expect(r1).toBeGreaterThan(r0);
    expect(rz).toBeGreaterThan(r1);
    expect(fr.indexOf('Bsw_poOddaniu(X, rekX, pozostale.length, pozostale, opcje)')).toBeGreaterThan(rz);
    // E3-PR0e1 (decyzja 1 właściciela z 2026-11-23 — zmiana zasady łączenia danych synchronizacji): strażnik przypinał
    // dotąd „karta opróżniona w fazie przeniesień znika bez nagrobka” (brak putTombstoneForUser w Bsw_poOddaniu; powód
    // w komentarzu nad Bsw_przenies: nagrobek z datą karty mógłby wygrać na trzecim urządzeniu). Właściciel przyjął
    // zmianę: karta znika razem z nagrobkiem znanym temu scalaniu. Strażnik przypina teraz zasady nowego zachowania:
    // znany nagrobek tylko z ctx.Bsw_m (w imporcie null — strażnik importu w bloku E3-PR0e1) i tylko poza decyzją
    // „zabierz” (tam nagrobek zapisuje zaraz Bsl_usunPacjenta); Bsw_przeniesPrzezyta woła bez szóstego argumentu (wyżej);
    // w Bsw_poOddaniu karta z pozostałymi wersjami bez nagrobka, a przy pustej — najpierw usunięcie karty, potem odczyt
    // tutejszego nagrobka i jeden warunkowy zapis znanego (tylko gdy tutejszego nie ma albo jest wcześniejszy), oba tuż
    // po Bses_pilnuj, bez Bem_/Bob_ (bez wiersza kolejki zdarzeń w chwili scalania).
    const fp = src.slice(src.indexOf('async function Bsw_przenies('), src.indexOf('async function Bsw_poOddaniu('));
    expect(fp).toContain('usunieta: await Bsw_poOddaniu(G, rekG, wersjeG.length - 1, wersjeG.filter(function (s) { return s && s.snapshotId !== p.S.snapshotId; }), opcje, !p.zabierz && ctx.Bsw_m ? ctx.Bsw_m[G] : null) };');
    const fo = src.slice(src.indexOf('async function Bsw_poOddaniu('), src.indexOf('// Najnowszy lokalny nagrobek pacjenta'));
    expect(fo.startsWith('async function Bsw_poOddaniu(G, rekG, zostalo, pozostale, opcje, nagrobekISO) {')).toBe(true);
    expect(fo).toContain('else await I().removePatientForUser(b, PatientClinicalWriteValue(b,G));');
    // P-KOSZ-PO-KLUCZU (P-CHMURA-OPIS): karta G po oddaniu wersji — zapis albo usunięcie tylko w sesji scalania, bez await przed nim
    expect(fo).toMatch(/Bses_pilnuj\(opcje\);[^\n]*\n {2}if \(zostalo > 0\) await I\(\)\.putPatientForUser/);
    expect(fo.match(/putTombstoneForUser/g), 'jeden zapis nagrobka karty opróżnionej').toHaveLength(1);
    const iUs = fo.indexOf('else await I().removePatientForUser(');
    const iZost = fo.indexOf('if (zostalo > 0) return PatientClinicalWriteValue(PatientClinicalOperationAccount,0);');
    const iZnany = fo.indexOf('if (nagrobekISO) {');
    const iOdczyt = fo.indexOf('const Bsw_lok = await Bpu_nagrobek(G);');
    const iZapis = fo.indexOf('if (!Bsw_lok || Bsw_lok.deletedAtISO < nagrobekISO) await I().putTombstoneForUser(b, PatientClinicalWriteValue(b,{ patientId: G, deletedAtISO: nagrobekISO }));');
    expect(iUs).toBeGreaterThan(0);
    expect(iZost, 'karta z pozostałymi wersjami wraca bez nagrobka').toBeGreaterThan(iUs);
    expect(iZnany, 'nagrobek tylko znany scalaniu').toBeGreaterThan(iZost);
    expect(iOdczyt, 'odczyt tutejszego nagrobka po usunięciu karty').toBeGreaterThan(iZnany);
    expect(iZapis, 'zapis po odczycie, tylko gdy tutejszego nie ma albo jest wcześniejszy').toBeGreaterThan(iOdczyt);
    expect(fo).toMatch(/Bses_pilnuj\(opcje\);[^\n]*\n {4}const Bsw_lok = await Bpu_nagrobek\(G\);/);
    expect(fo).toMatch(/Bses_pilnuj\(opcje\);[^\n]*\n {4}if \(!Bsw_lok \|\| Bsw_lok\.deletedAtISO < nagrobekISO\) await I\(\)\.putTombstoneForUser/);
    expect(fo).not.toMatch(/\b(?:Bem|Bob)_/);
  });

  it('Bsl_usunPacjenta (przegląd poprawki P1 D-21, F2): pod blokadą pacjenta najpierw lokalny nagrobek karty (późniejsza chwila wygrywa), potem świeży rekord', () => {
    const f = src.slice(src.indexOf('async function Bsl_usunPacjenta('), src.indexOf('function yr(t,e){'));
    expect(f.length).toBeGreaterThan(100);
    const iBlok = f.indexOf('return PatientClinicalWriteValue(PatientClinicalOperationAccount,Bsl_podBlokada(patientId, async function () {');
    const iNag = f.indexOf('const Bsl_lok = await Bpu_nagrobek(patientId);');
    const iMax = f.indexOf('if (Bsl_lok && Bsl_lok.deletedAtISO > deletedAtISO) deletedAtISO = Bsl_lok.deletedAtISO;');
    const iRek = f.indexOf('const rekord = await I().getPatientForUser(b, patientId);');
    expect(iBlok).toBeGreaterThan(0);
    expect(iNag).toBeGreaterThan(iBlok);
    expect(iMax).toBeGreaterThan(iNag);
    expect(iRek).toBeGreaterThan(iMax);
    expect(f).toContain('await I().putTombstoneForUser(b, PatientClinicalWriteValue(b,{ patientId: patientId, deletedAtISO: deletedAtISO }));');
  });

  it('Le: N w kontekście, faza przeniesień po pętli pacjentów, przed usuwaniem kart i końcem scalania kosza', () => {
    const le = src.slice(src.indexOf('async function Le(t,e){'), src.indexOf('prunedSnapshotCount:Bkz_S.przyciete||0}'));
    expect(le).toContain('(!F||m[P]>=F)&&N.add(P)});Bkz_S.Bsw_N=N;');
    // np-ret-A1: chwile nagrobków kart dla Bsw_przezyteRetencji tylko z magazynem nagrobków i poza importem
    expect(le).toContain('*/Bkz_S.Bsw_m=O&&!Bses_imp?m:null;Bkz_S.Bsw_pusto=!a.length;for(let P=0;P<o.length;P++){');
    // `a` w Le to lista kart konta na starcie scalania (konto bez kart: pierwsze pobranie, bez odczytów po kluczu)
    expect(le).toContain(',a=await I().listPatientsForUser(b);const Bkz_S=await Bkz_scalStart(t);');
    const iPetla = le.indexOf('const Bsl_w=await Bsl_scalPacjenta(F,j,H,R,Bkz_S,i,e);');
    const iPrzen = le.indexOf('await Bsl_przeniesWersje(Bkz_S,i,e);');
    // karty założone i usunięte w fazie przeniesień w wyniku scalania (addedPatientCount `l`, deletedPatientCount `w`)
    expect(le).toContain('const Bsw_f=await Bsl_przeniesWersje(Bkz_S,i,e);l+=Bsw_f.dodane,w+=Bsw_f.usuniete;');
    expect(le).toContain('mergedPatientCount:c,addedPatientCount:l,');
    expect(le).toContain(',deletedPatientCount:w,');
    // P-KOSZ-USUWANEJ-KARTY (E4a): usuwanie kart dostaje kontekst kosza scalania (decyzja kosza wersji usuwanej karty),
    // scalanie importu — bez niego (kosza nie scala).
    const iUsun = le.indexOf('w+=await Bsl_usunPacjenta(j,m[j],e,Bses_imp?null:Bkz_S)');
    const iKosz = le.indexOf('await Bkz_scalKoniec(Bkz_S,e)');
    expect(iPetla).toBeGreaterThan(0);
    expect(iPrzen).toBeGreaterThan(iPetla);
    expect(iUsun).toBeGreaterThan(iPrzen);
    expect(iKosz).toBeGreaterThan(iUsun);
  });

  it('[kontrola] import (E3-PR0e1): pełne kopie nie przenoszą kart przez Le, a plik pojedynczej karty zmienia tylko jej nagłówek i nagrobek', () => {
    for (const nazwa of ['ss', 'prepareAccountBackup']) {
      const kopia = wytnijFunkcje(src, nazwa);
      expect(kopia.match(/await Le\(/g), nazwa).toHaveLength(1);
      expect(kopia, nazwa).toMatch(/await Le\(\{schemaVersion:[^,]*,patients:\[\],tombstones:\[\],/);
    }
    const le = wytnijFunkcje(src, 'Le');
    expect(le).toContain('Bkz_S.Bsw_m=O&&!Bses_imp?m:null;');

    const jedna = wytnijFunkcje(src, 'ns');
    const przygotuj = wytnijFunkcje(src, 'preparePatientFileImport');
    const notatki = wytnijFunkcje(src, 'prepareWaitingPatientNotes');
    expect(jedna).toContain('preparePatientFileImport(s,i,a,u,acceptedTarget,Bpb_o,Bpi_s,state)');
    for (const krok of [jedna, przygotuj, notatki]) {
      expect(krok).not.toMatch(/\b(?:Le|Bsw_poOddaniu|Bsl_usunPacjenta|removePatientForUser)\s*\(/);
    }
    expect(przygotuj.match(/rows\.push\(\{store:'(?:patients|tombstones)'.*?\}\)/g)).toEqual([
      "rows.push({store:'patients',key:id,before:patient,after:record})",
      "rows.push({store:'tombstones',key:id,before:cardTombs.find(row=>row.patientId===id),after:null})",
    ]);
    expect(notatki).not.toMatch(/store:\s*['"](?:patients|tombstones)['"]/);
    expect(przygotuj).toContain('await adapter.commitPatientImportForUser(account,{rows,lists,assertCurrent:check,signal:options?.signal});');
  });

  it('„zabierz” (uwaga Codex P1 do #689): pętla pacjentów zapisuje tylko wersję „nowa”, reszta przez fazę przeniesień; zabrane liczą się w wyniku', () => {
    const f = src.slice(src.indexOf('async function Bsl_scalPacjenta('), src.indexOf('function Bsw_bezNowych('));
    expect(f.length).toBeGreaterThan(100);
    // obie gałęzie (karta istnieje / nowa karta): odłożenie decyzji 'zabierz' i zapis pod F tylko dla 'nowa'
    // E3-PR0e2b, reguła z decyzji właściciela 2b z 2026-11-25 (POPRAWKA_PO_KOSZU_W_KARCIE_SCALONEJ): także decyzja
    // 'doWpisu' (wersja z Kosza karty scalonej wraca pod nią w fazie przeniesień) — odłożona tak samo
    const odloz = POPRAWKA_PO_KOSZU_W_KARCIE_SCALONEJ
      ? "if (d.co === 'tresc' || d.co === 'przenies' || d.co === 'zabierz' || d.co === 'doWpisu') Bsw_odloz(ctx, F, naglowek, S, szyfry[k], d);"
      : "if (d.co === 'tresc' || d.co === 'przenies' || d.co === 'zabierz') Bsw_odloz(ctx, F, naglowek, S, szyfry[k], d);";
    expect(f.split(odloz).length - 1).toBe(2);
    // D-3 A (P-NAGLOWEK-NAJNOWSZEJ): zapisany rekord trafia też do listy wersji po zapisie (Bng_dopisz) — nagłówek z najnowszej.
    expect(f).toContain("if (d.co !== 'nowa') continue;\n        await I().putSnapshotForUser(b, PatientClinicalWriteValue(b,Bng_dopisz(Bng_zap, Bng_j, Object.assign(Bsw_rekord(F, S, szyfry[k], teraz, d.g), Bm1(S)), S.payload || {}, szyfry[k])));");
    expect(f).toContain("if (d.co !== 'nowa') { czekaja += 1; continue; }\n      await I().putSnapshotForUser(b, PatientClinicalWriteValue(b,Bng_dopisz(Bng_zap, Bng_j, Object.assign(Bsw_rekord(F, S, szyfry[k], teraz, d.g), Bm1(S)), S.payload || {}, szyfry[k])));");
    // P-REV-MAX: czwarty zapis to podniesienie rev wersji tej samej karty przy odrzuceniu (gałąź ids.has), nie wersja spod innej karty.
    // P-PRZYPIETA-POLKRATA (S4 krok 2, W3): piąty — rekord złożony wersji tej samej karty (gałąź ids.has, Bgw_scal).
    // E3-PR0e2a (P-SYNC-WLASCICIEL, przepisane razem z kodem): szósty — zapis samej późniejszej chwili przypisania wersji
    // do karty z ładunku, gdy tutejsza treść zostaje, a rev zdalna nie jest wyższa (gałąź ids.has; tutejszy rekord bez
    // innej zmiany). Wersja spod innej karty dalej tylko w fazie przeniesień.
    expect(f.match(/putSnapshotForUser\(/g), 'zapis wersji spod innej karty tylko w fazie przeniesień (+1: podniesienie rev, P-REV-MAX; +1: rekord złożony W3; +1: sama chwila przypisania wersji tej samej karty, E3-PR0e2a)').toHaveLength(6);
    expect(f).toContain('await I().putSnapshotForUser(b, PatientClinicalWriteValue(b,Bng_dopisz(Bng_zap, Bng_j, Object.assign(Bgw_w.rekord, Bm1(g, S)), Bgw_w.tresc, Bgw_w.rekord.payloadCipher)));');
    expect(f).toContain('await I().putSnapshotForUser(b, PatientClinicalWriteValue(b,Bng_dopisz(Bng_zap, Bng_j, Object.assign({}, g, { rev: mt(S) }, Bm1(g, S)), null, g.payloadCipher)));');
    expect(f).toContain('} else if (Bsw_pole) {\n              await I().putSnapshotForUser(b, PatientClinicalWriteValue(b,Bng_dopisz(Bng_zap, Bng_j, Object.assign({}, g, Bm1(g, S)), null, g.payloadCipher)));');
    // faza przeniesień: 'zabierz' nie sprawdza rewizji z chwili decyzji, ale czyta wersję świeżo pod obiema blokadami
    const fp = src.slice(src.indexOf('async function Bsw_przenies('), src.indexOf('async function Bsw_poOddaniu('));
    expect(fp).toContain('const wersjeG = await I().listSnapshotsForUser(b, G);');
    expect(fp).toContain('if (!g || !p.zabierz && (mt(g) !== p.rev || Bsw_zmiana(g) !== p.zmiana)) return null;');
    // P-KOSZ-PO-KLUCZU (A4): rekord wersji wspólnej dwóm kartom wg W3; straż sesji tuż przed zapisem (bez await między nimi).
    expect(fp).toContain('const rek = await Bsw_rekordW3(p.F, p.S, p.szyfr, teraz, g);');
    expect(fp).toMatch(/Bses_pilnuj\(opcje\);[^\n]*\n {2}await I\(\)\.putSnapshotForUser\(b, PatientClinicalWriteValue\(b,Object\.assign\(rek, Bm1\(p\.S\)\)\)\);/);
    const ft = src.slice(src.indexOf('async function Bsw_poprawTresc('), src.indexOf('async function Bsw_przenies('));
    expect(ft).toContain('const Bsw_r3 = await Bsw_rekordW3({ patientId: p.G }, p.S, p.szyfr, teraz, g, true);');
    expect(ft).toMatch(/Bses_pilnuj\(opcje\);[^\n]*\n {2}await I\(\)\.putSnapshotForUser\(b, PatientClinicalWriteValue\(b,Bng_dopisz\(Bng_zap, Bng_j, Object\.assign\(Bsw_r3,/);
    expect(src).toContain("tylkoTresc: d.co === 'tresc', zabierz: d.co === 'zabierz',");
    const le = src.slice(src.indexOf('async function Le(t,e){'), src.indexOf('prunedSnapshotCount:Bkz_S.przyciete||0}'));
    expect(le).toContain('l+=Bsw_f.dodane,w+=Bsw_f.usuniete;y+=Bsw_f.zabrane;');
  });

  it('integracja: sześć rodzajów zmiany używa /events i wspólnego fallbacku odrzuconego beaconu', () => {
    const integ = readFileSync(path.join(repoRoot, 'vilda_sync_integration.js'), 'utf8');
    for (const f of ['At', 'gt', 'Bt', 'Ut', 'Qv0', 'Qv1']) {
      const sender = wytnijFunkcje(integ, f);
      expect(sender, f).toContain('return publishDirectEvent(i,o,current);');
      expect(sender, f).not.toContain('n.navigator.sendBeacon(');
    }
    const publish = wytnijFunkcje(integ, 'publishDirectEvent');
    expect(publish).toContain("Bsb_wyslij(A() + '/v1/slots/' + material.slotId + '/events', body, current)");
    expect(integ).toContain('function Bsb_wyslij(u,l,current){if(current&&!current()||!PatientClinicalLegacyAllowed("direct-delta"))return!1;var ok=!1;try{ok=n.navigator.sendBeacon(u,l)===!0}catch{}if(ok||typeof n.fetch!="function")return ok;');
  });

  it('„Scal pacjentów” zapisuje przeniesioną wersję przez Bsw_poScaleniu; adaptery mają odczyt wersji po kluczu', () => {
    const f = wytnijFunkcje(src, 'Bsc_podBlokada');
    expect(f).toContain('Bpz_pilnuj(session)');
    expect(f).toMatch(/const moved=await Bvisit_moved\(record,targetId,[^;]+;\s*check\(\);\s*const after=Object.assign\(\{\},moved,Bsw_poScaleniu\(record,targetId\),Bm1\(record\)\);\s*snapshotChanges.set\(record.snapshotId,\{store:'snapshots',key:record.snapshotId,before:record,after\}\)/);
    // Dopiero zatwierdzenie wszystkich przeniesionych wersji, usunięcia X i jej nagrobka pozwala opublikować cel scalenia.
    expect(f).toContain("{store:'patients',key:sourceId,before:source,after:null}");
    expect(f).toContain("{store:'tombstones',key:sourceId,before:sourceTomb,after:deleted}");
    expect(f).toContain('...snapshotChanges.values()');
    expect(f).toMatch(/await adapter\.commitPatientImportForUser\(account,plan\);\s*check\(\);(?:\s*\/\/[^\n]*\n)?\s*for\(const record of sourceRows\)Bem_zmiana\('snap'/);
    expect(f).toMatch(/try\s*\{\s*saved=await Bpz_zapis\(combined.payload,saveOptions,true,session\);\s*\}\s*catch\(error\)\{\s*check\(\);[^}]*?PATIENT_IMPORT_CHANGED[\s\S]*?throw error;\s*\}\s*check\(\);\s*Bzu_zapamietaj\(sourceId,sourceRows\.map\(row=>row.snapshotId\)\);\s*Bsw_zapamietajCel\(sourceId,targetId\);\s*Bpc_usunieta\(sourceId\);\s*await ancillary.publish\(\);[\s\S]*?check\(\);\s*ws\(deleted\)/);
    const deltaNagrobka = wytnijFunkcje(src, 'us');
    expect(deltaNagrobka).toContain('tomb=await Bpu_nagrobek(t);check();if (!tomb || tomb.patientId!==t || !tomb.deletedAtISO) return null;const n=tomb.deletedAtISO;return await Bsw_deltaNagrobka(t,{schemaVersion:at,patients:[],tombstones:[{patientId:t,deletedAtISO:n}],');
    expect(src).toContain('async getSnapshotForUser(o,a){const i=(await r(o)).transaction(It,"readonly").objectStore(It);return await t(i.get(a))||null}');
    expect(src).toContain('getSnapshotForUser:function(n,r){return e.getSnapshotForUser(n,r)}');
  });
});

// ── E3-PR0e3: zapis wersji wracającej do karty wpisu tylko pod blokadą tej karty ─────────────────────────────────────
// A: karta P „Testowy Jan” [x1, x2] i karta Q [q]; B (osobne konto, kopia A). A scala P → Q i daje x1 do Kosza pod Q;
// B stawia x1 gwiazdkę w starej P. Ładunek B z samą kartą P z zapisem sprzed scalenia: P przegrywa z nagrobkiem
// scalenia, wpis Kosza x1 pod żywą Q przegrywa z gwiazdką B — x1 wraca do Q, zapis w fazie przeniesień pod blokadą Q.
// Druga karta przeglądarki trzyma blokadę Q (atrapa Web Locks): scalanie czeka, po limicie przerywa — x1 nie leży pod
// Q, wpis Kosza zostaje; po zwolnieniu blokady następne scalanie oddaje x1 do Q z gwiazdką, wpis zdjęty.
describe('E3-PR0e3: wersja wracająca do karty wpisu — zapis tylko pod blokadą karty wpisu', () => {
  it('blokada karty wpisu zajęta w drugiej karcie przeglądarki: x1 nie wraca pod Q, wpis Kosza zostaje; po zwolnieniu następne scalanie oddaje x1 do Q z gwiazdką', async () => {
    const locks = atrapaLocks();
    const A = await urzadzenie('A', { locks });
    const B = await urzadzenie('B'), C = await urzadzenie('C');
    const P = await karta(A.v);
    await chwila(4);
    const Q = (await A.v.savePatient(zapis([70]), { dedup: false })).patientId;
    const poczatek = kopia(await A.v.exportSyncPayload());
    await B.v.mergeSyncPayload(poczatek);
    await C.v.mergeSyncPayload(poczatek);
    const x1 = (await A.baza.listSnapshotsForUser(A.uid, P)).sort((a, b) => (a.savedAtISO < b.savedAtISO ? -1 : 1))[0].snapshotId;
    await chwila(5); await A.v.mergePatients(P, Q);
    await chwila(5); await A.v.moveSnapshotToTrash(Q, x1);
    await chwila(5); await B.v.setSnapshotPinned(P, x1, true);
    // P pozostaje usunięty nowszą operacją niż przypięcie na B. Delta B zachowuje
    // identyfikator oraz chwile zapisane przez autora, a wpis Kosza Q jest starszy.
    await chwila(5); await C.v.removePatient(P);
    const [usuniecie] = await delty(C, []);
    await A.v.mergeSyncPayload(usuniecie);
    const [lad] = await delty(B, [P]);
    const nagrobekP = (await A.baza.listTombstonesForUser(A.uid)).find(t => t.patientId === P);
    expect(lad.patients[0].lastSavedAtISO < nagrobekP.deletedAtISO).toBe(true);
    const wynik = async () => {
      const w = (await A.baza.listSnapshotsForUser(A.uid, Q)).find((s) => s.snapshotId === x1) || null;
      const s = w ? (await A.v.getPatient(Q)).snapshots.find((y) => y.snapshotId === x1) : null;
      return { podQ: !!w, gwiazdka: !!(s && s.payload._pinned), kosz: (await A.v.listTrashedSnapshots()).some((e) => e.snapshotId === x1) };
    };
    const zwolnij = odroczone();
    locks.request(`vilda-save-pat:${Q}`, () => zwolnij.obietnica);
    let blad = null;
    try { await A.v.mergeSyncPayload(kopia(lad), { lockTimeoutMs: 150 }); } catch (e) { blad = e; }
    expect(await wynik(), `blokada Q zajęta (błąd scalania: ${blad && (blad.code || blad.message)})`).toEqual({ podQ: false, gwiazdka: false, kosz: true });
    zwolnij.rozwiaz();
    await chwila(5);
    await A.v.mergeSyncPayload(kopia(lad));
    expect(await wynik(), 'po zwolnieniu blokady').toEqual({ podQ: true, gwiazdka: true, kosz: false });
  }, 30_000);
});
