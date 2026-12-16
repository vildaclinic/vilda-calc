import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-RETENCJA-NAGROBKI (decyzja właściciela 2026-09-30). Retencja przerzedza starsze wersje karty (od 10 wersji:
// ostatnie 24 h, ostatnia wersja z dnia do 30 dni, potem z miesiąca). Dotąd przycinała tylko na jednym urządzeniu,
// a synchronizacja przywracała przycięte wersje. Teraz stawia nagrobek bez treści (nie trafia do kosza).
// Testy zachowaniowe: prawdziwy vilda_vault.js i vilda_retention.js, dwa urządzenia wymieniające ładunek
// exportSyncPayload → mergeSyncPayload (to samo, co robi vilda_sync.js). Dane fikcyjne.

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DZIEN = 864e5;
const GODZINA = 36e5;

function makeStorage() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

let licznik = 0;
const okna = new WeakMap();
const adaptery = new WeakMap();

// Retencja startuje sama po zapisie (od 10 wersji). Na czas budowania historii ją wyłączamy, żeby test
// przycinał jawnie, w wybranej chwili; `automat: true` zostawia ją włączoną.
async function urzadzenie({ automat = false } = {}) {
  licznik += 1;
  const win = {
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    setTimeout: setTimeout.bind(globalThis),
    clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  if (!automat) win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_retention.js', win);
  loadBrowserScript('vilda_vault.js', win);
  const v = win.VildaVault;
  const pamiec = v.createInMemoryAdapter();
  v.setStorageAdapter(pamiec);
  okna.set(v, win);
  adaptery.set(v, pamiec);
  await profilTegoSamegoKonta(win,`Retencja#Nagrobki!2026${licznik}aa`, { label: `dev${licznik}`, iterations: 10000 });
  return v;
}

let zegar;
function sztucznyZegar() {
  zegar = Date.parse('2026-09-01T08:00:00Z');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(zegar);
}
function ustawZegar(ms) {
  zegar = ms;
  vi.setSystemTime(zegar);
}
function przesunZegar(ms) {
  ustawZegar(zegar + ms);
}

afterEach(() => { vi.useRealTimers(); });

const ZOFIA = {
  name: 'Testowa Zofia',
  user: { lastName: 'Testowa', firstName: 'Zofia', dobISO: '2015-04-20', sex: 'F', height: 128, weight: 26 },
};

// Historia karty: dni 1–3 po trzy zapisy (8:00, 9:00, 10:00), dzień 4 dwa zapisy — razem 11 wersji.
// Dziesięć dni później retencja zostawia ostatni zapis każdego dnia (4 wersje) i przycina 7.
async function kartaZHistoria(v) {
  const start = Date.parse('2026-09-01T08:00:00Z');
  const ids = [];
  let patientId = null;
  const plan = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1]];
  for (const [dzien, godzina] of plan) {
    ustawZegar(start + dzien * DZIEN + godzina * GODZINA);
    const z = await v.savePatient(ZOFIA, { dedup: false, ...(patientId ? { patientId } : {}) });
    patientId = z.patientId;
    ids.push(z.snapshotId);
  }
  const zostaja = [ids[2], ids[5], ids[8], ids[10]];
  const przyciete = ids.filter((id) => !zostaja.includes(id));
  return { patientId, ids, zostaja, przyciete };
}

const DZIEN_PRZYCIECIA = Date.parse('2026-09-11T12:00:00Z');
const idWersji = async (v, pid) => (await v.getPatient(pid)).snapshots.map((s) => s.snapshotId).sort();
const posortowane = (a) => a.slice().sort();

describe('retencja stawia nagrobki bez treści', () => {
  it('przycięte wersje: nagrobki z powodem „retencja”, bez treści, poza koszem, w ładunku synchronizacji', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);

    ustawZegar(DZIEN_PRZYCIECIA);
    const wynik = await A.pruneSnapshotsForPatient(patientId);
    expect(wynik.prunedCount).toBe(7);
    expect(posortowane(wynik.prunedIds)).toEqual(posortowane(przyciete));
    expect(await idWersji(A, patientId)).toEqual(posortowane(zostaja));
    expect((await A.getPatient(patientId)).snapshotCount, 'nagłówek karty zna nową liczbę wersji').toBe(4);

    expect(await A.listTrashedSnapshots(), 'retencja nie zapełnia kosza').toEqual([]);
    const nagrobki = (await A.exportSyncPayload()).snapshotTombstones;
    expect(posortowane(nagrobki.map((n) => n.snapshotId))).toEqual(posortowane(przyciete));
    nagrobki.forEach((n) => {
      expect(n).toMatchObject({ patientId, powod: 'retencja', deletedAtISO: new Date(DZIEN_PRZYCIECIA).toISOString() });
      expect(n.payload, 'bez treści').toBeUndefined();
    });
  });

  it('automatyczna retencja po zapisie też stawia nagrobki', async () => {
    sztucznyZegar();
    const A = await urzadzenie({ automat: true });
    okna.get(A).localStorage.setItem('vildaRetention', '0');
    const { patientId, przyciete } = await kartaZHistoria(A);
    okna.get(A).localStorage.removeItem('vildaRetention');

    ustawZegar(DZIEN_PRZYCIECIA);
    await A.savePatient(ZOFIA, { dedup: false, patientId }); // 12. wersja uruchamia retencję w tle
    // Retencja biegnie w tle; nagrobki powstają przed usunięciem, więc czekamy na oba skutki.
    let nagrobki = [];
    let liczbaWersji = 12;
    for (let i = 0; i < 400 && (nagrobki.length < przyciete.length || liczbaWersji > 5); i += 1) {
      await new Promise((r) => { setTimeout(r, 5); });
      nagrobki = (await A.exportSyncPayload()).snapshotTombstones;
      liczbaWersji = (await A.getPatient(patientId)).snapshots.length;
    }
    expect(posortowane(nagrobki.map((n) => n.snapshotId))).toEqual(posortowane(przyciete));
    expect(nagrobki.every((n) => n.powod === 'retencja')).toBe(true);
    expect(liczbaWersji).toBe(5);
  });

  it('wersja przypięta między planem a usunięciem zostaje (plan poza blokadą, sprawdzenie pod nią)', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);
    const przypieta = przyciete[2];
    const pamiec = adaptery.get(A);
    const oryginal = pamiec.listSnapshotsForUser;
    let wywolania = 0;
    let wTrakcie = false;
    // 1. odczyt: plan (getPatient); 2. odczyt: już pod blokadą pacjenta. Między nimi ktoś przypina wersję z planu.
    // Przypięcie bierze tę samą blokadę pacjenta (P-BLOKADA-ZAPISU-WERSJI), więc zdąży tylko przed nią: plan dostaje
    // odczyt sprzed przypięcia, a przypięcie kończy się, zanim retencja wejdzie pod blokadę.
    pamiec.listSnapshotsForUser = async function (...x) {
      if (wTrakcie) return oryginal.apply(this, x);
      wywolania += 1;
      const odczyt = await oryginal.apply(this, x);
      if (wywolania === 1) {
        wTrakcie = true;
        await A.setSnapshotPinned(patientId, przypieta, true);
        wTrakcie = false;
      }
      return odczyt;
    };
    ustawZegar(DZIEN_PRZYCIECIA);
    let wynik;
    try {
      wynik = await A.pruneSnapshotsForPatient(patientId);
    } finally {
      pamiec.listSnapshotsForUser = oryginal;
    }
    expect(wynik.prunedCount).toBe(6);
    expect(wynik.prunedIds).not.toContain(przypieta);
    const karta = await A.getPatient(patientId);
    expect(karta.snapshots.map((s) => s.snapshotId).sort()).toEqual(posortowane([...zostaja, przypieta]));
    expect(karta.snapshots.find((s) => s.snapshotId === przypieta).pinned).toBe(true);
    expect((await A.exportSyncPayload()).snapshotTombstones.map((n) => n.snapshotId)).not.toContain(przypieta);
  });

  it('konflikt z identyczną rewizją i datą powstały po odczycie planu nie trafia do retencji', async () => {
    sztucznyZegar();
    const A = await urzadzenie(), B = await urzadzenie();
    const { patientId, snapshotId } = await A.savePatient(ZOFIA, {dedup:false});
    przesunZegar(GODZINA);
    await A.savePatient(ZOFIA, {patientId, dedup:false});
    await B.mergeSyncPayload(await A.exportSyncPayload());
    przesunZegar(GODZINA);
    const correct = (vault, fields) => vault.updateSnapshotPayload(patientId, snapshotId,
      {...ZOFIA, user:{...ZOFIA.user, ...fields}}, {preserveSavedAt:true});
    await correct(A, {weight:41});
    await correct(B, {height:147});
    const remote = await B.exportSyncPayload();
    const store = adaptery.get(A), original = store.listSnapshotsForUser;
    let first = true;
    store.listSnapshotsForUser = async function (...args) {
      const reading = await original.apply(this, args);
      if (first) {
        first = false;
        await A.mergeSyncPayload(remote);
      }
      return reading;
    };
    ustawZegar(DZIEN_PRZYCIECIA);
    try {
      const result = await A.pruneSnapshotsForPatient(patientId, {cap:1, recentHours:0});
      expect(result.prunedCount).toBe(0);
    } finally { store.listSnapshotsForUser = original; }
    const [head] = await A.getPatientVisits(patientId);
    expect(head.earlierCorrections).toHaveLength(1);
    const {payload} = head.earlierCorrections[0];
    const copies = [payload, ...payload._visitCorrection.alternatives.map(item => item.payload)];
    expect(copies.map(item => [item.user.weight, item.user.height]).sort()).toEqual([[26,147],[41,128]]);
    expect((await A.exportSyncPayload()).snapshotTombstones.map(row => row.snapshotId)).not.toContain(snapshotId);
  });

  it('gdy między planem a usunięciem zniknęła wersja, którą plan zostawia, retencja nic nie usuwa', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, ids, zostaja } = await kartaZHistoria(A);
    const pamiec = adaptery.get(A);
    const oryginal = pamiec.listSnapshotsForUser;
    let wywolania = 0;
    // Jak scalanie z nagrobkiem z innego urządzenia: ostatnia wersja dnia 1 znika bez blokady pacjenta — prosto
    // z magazynu, jak w scalaniu (deleteSnapshot bierze już blokadę pacjenta, P-BLOKADA-ZAPISU-WERSJI).
    pamiec.listSnapshotsForUser = async function (...x) {
      wywolania += 1;
      if (wywolania === 2) await pamiec.removeSnapshotForUser(x[0], zostaja[0]);
      return oryginal.apply(this, x);
    };
    ustawZegar(DZIEN_PRZYCIECIA);
    let wynik;
    try {
      wynik = await A.pruneSnapshotsForPatient(patientId);
    } finally {
      pamiec.listSnapshotsForUser = oryginal;
    }
    expect(wynik).toMatchObject({ prunedCount: 0, skipped: 'plan-nieaktualny' });
    expect(await idWersji(A, patientId)).toEqual(posortowane(ids.filter((id) => id !== zostaja[0])));
    expect((await A.exportSyncPayload()).snapshotTombstones).toEqual([]);
  });

  it('wersja usunięta w trakcie przez scalanie (bez blokady pacjenta): jej nagrobek zostaje', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, ids, zostaja, przyciete } = await kartaZHistoria(A);
    const pierwsza = ids[9]; // retencja usuwa od najnowszej: dzień 4, 8:00
    const pamiec = adaptery.get(A);
    const oryginal = pamiec.listSnapshotsForUser;
    let wywolania = 0;
    // 1. odczyt: plan; 2.: pod blokadą; 3.: usunięcie pierwszej wersji — tuż przed nim wersję usuwa „scalanie”,
    // prosto z magazynu, bez blokady pacjenta.
    pamiec.listSnapshotsForUser = async function (...x) {
      wywolania += 1;
      if (wywolania === 3) await pamiec.removeSnapshotForUser(x[0], pierwsza);
      return oryginal.apply(this, x);
    };
    ustawZegar(DZIEN_PRZYCIECIA);
    let wynik;
    try {
      wynik = await A.pruneSnapshotsForPatient(patientId);
    } finally {
      pamiec.listSnapshotsForUser = oryginal;
    }
    expect(wynik.prunedCount).toBe(6);
    expect(wynik.prunedIds).not.toContain(pierwsza);
    expect(await idWersji(A, patientId)).toEqual(posortowane(zostaja));
    expect(posortowane((await A.exportSyncPayload()).snapshotTombstones.map((n) => n.snapshotId)), 'nagrobek usuniętej wersji zostaje')
      .toEqual(posortowane(przyciete));
  });

  it('scalanie wpisuje nowszą wersję po zapisie nagrobków, przed usunięciem: ta wersja zostaje, bez nagrobka (P-KOSZ-POPRAWKI)', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);
    const nowsza = przyciete[3];
    const pamiec = adaptery.get(A);
    const oryginal = pamiec.putUserMeta;
    let raz = false;
    // Scalanie nie bierze blokady pacjenta: tuż po zapisie nagrobków wpisuje nowszą wersję jednego z zapisów planu
    // (np. poprawioną na innym urządzeniu po przycięciu).
    pamiec.putUserMeta = async function (...x) {
      const wynik = await oryginal.apply(this, x);
      const lista = x[1] && x[1].snapshotTombstones;
      if (!raz && Array.isArray(lista) && lista.some((n) => n.snapshotId === nowsza)) {
        raz = true;
        const rekord = (await pamiec.listSnapshotsForUser(x[0], patientId)).find((s) => s.snapshotId === nowsza);
        await pamiec.putSnapshotForUser(x[0], { ...rekord, rev: (rekord.rev || 0) + 1, updatedAtISO: new Date(Date.now() + 1000).toISOString() });
      }
      return wynik;
    };
    ustawZegar(DZIEN_PRZYCIECIA);
    let wynik;
    try {
      wynik = await A.pruneSnapshotsForPatient(patientId);
    } finally {
      pamiec.putUserMeta = oryginal;
    }
    expect(wynik.prunedCount).toBe(6);
    expect(wynik.prunedIds).not.toContain(nowsza);
    expect(await idWersji(A, patientId)).toEqual(posortowane([...zostaja, nowsza]));
    expect((await A.exportSyncPayload()).snapshotTombstones.map((n) => n.snapshotId), 'nagrobek nowszej wersji zdjęty').not.toContain(nowsza);
  });

  it('dwa równoległe przycięcia: każda wersja usunięta raz, żaden nagrobek nie ginie', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);
    ustawZegar(DZIEN_PRZYCIECIA);
    const [w1, w2] = await Promise.all([A.pruneSnapshotsForPatient(patientId), A.pruneSnapshotsForPatient(patientId)]);
    expect(w1.prunedCount + w2.prunedCount).toBe(7);
    expect(posortowane([...w1.prunedIds, ...w2.prunedIds])).toEqual(posortowane(przyciete));
    expect(await idWersji(A, patientId)).toEqual(posortowane(zostaja));
    expect(posortowane((await A.exportSyncPayload()).snapshotTombstones.map((n) => n.snapshotId))).toEqual(posortowane(przyciete));
  });

  it('bez zapisanych nagrobków retencja niczego nie usuwa (spróbuje przy następnym zapisie)', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const { patientId, ids } = await kartaZHistoria(A);
    const pamiec = adaptery.get(A);
    const oryginal = pamiec.putUserMeta;
    pamiec.putUserMeta = async () => { throw new Error('Fikcyjna awaria zapisu metadanych'); };
    ustawZegar(DZIEN_PRZYCIECIA);
    try {
      const wynik = await A.pruneSnapshotsForPatient(patientId);
      expect(wynik).toMatchObject({ prunedCount: 0, skipped: 'nagrobki' });
    } finally {
      pamiec.putUserMeta = oryginal;
    }
    expect(await idWersji(A, patientId)).toEqual(posortowane(ids));
  });
});

describe('retencja w synchronizacji (dwa urządzenia)', () => {
  it('A przycina: stary ładunek B nie wskrzesza wersji na A, a B usuwa te same wersje, choć sam retencję ma wyłączoną', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const B = await urzadzenie(); // vildaRetention="0" — B sam nie przycina
    const { patientId, ids, zostaja } = await kartaZHistoria(A);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    expect(await idWersji(B, patientId)).toEqual(posortowane(ids));
    const staryLadunekB = await B.exportSyncPayload();

    ustawZegar(DZIEN_PRZYCIECIA);
    await A.pruneSnapshotsForPatient(patientId);
    await A.mergeSyncPayload(staryLadunekB);
    expect(await idWersji(A, patientId), 'A: przycięte nie wracają').toEqual(posortowane(zostaja));

    przesunZegar(GODZINA);
    const wynik = await B.mergeSyncPayload(await A.exportSyncPayload());
    expect(wynik.prunedSnapshotCount).toBe(7);
    expect(wynik.trashedSnapshotCount, 'to nie jest kosz').toBe(0);
    expect(await idWersji(B, patientId), 'B: te same wersje co A').toEqual(posortowane(zostaja));
    expect((await B.getPatient(patientId)).snapshotCount).toBe(4);
    expect(await B.listTrashedSnapshots(), 'B: nagrobek retencji nie wciąga treści do kosza').toEqual([]);
  });

  // P-KOSZ-POLKRATA (S4 krok 1, decyzja właściciela D9 = a, A3a): nagrobek retencji przegrany z wersją przypiętą
  // zostaje (365 dni) — bez niego późniejsza zmiana bez gwiazdki z urządzenia, które o gwiazdce nie wie, omijałaby
  // retencję (S6, K10). Wersji przypiętej nie usuwa (krok 1, tryb B2: przypięta chroniona jak dotąd). Dotąd: znikał.
  it('wersja przypięta na B, zanim A ją przyciął, zostaje na obu urządzeniach (nagrobek retencji zostaje)', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const B = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    const przypieta = przyciete[0];

    ustawZegar(DZIEN_PRZYCIECIA - GODZINA);
    await B.setSnapshotPinned(patientId, przypieta, true); // A jeszcze o tym nie wie
    ustawZegar(DZIEN_PRZYCIECIA);
    await A.pruneSnapshotsForPatient(patientId);

    przesunZegar(GODZINA);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    expect(await idWersji(B, patientId), 'B: przypięta zostaje, reszta przycięta').toEqual(posortowane([...zostaja, przypieta]));

    await A.mergeSyncPayload(await B.exportSyncPayload());
    const kartaA = await A.getPatient(patientId);
    expect(kartaA.snapshots.map((s) => s.snapshotId).sort(), 'A: przypięta wraca').toEqual(posortowane([...zostaja, przypieta]));
    expect(kartaA.snapshots.find((s) => s.snapshotId === przypieta).pinned).toBe(true);
    for (const v of [A, B]) {
      const nagrobki = (await v.exportSyncPayload()).snapshotTombstones.map((n) => n.snapshotId);
      expect(nagrobki, 'nagrobek retencji przypiętej zostaje (P-KOSZ-POLKRATA)').toContain(przypieta);
      expect(nagrobki).toHaveLength(7);
      const n = (await v.exportSyncPayload()).snapshotTombstones.find((x) => x.snapshotId === przypieta);
      expect(n.powod, 'sam nagrobek retencji, nie kosz').toBe('retencja');
      expect(await v.listTrashedSnapshots(), 'kosz pusty').toEqual([]);
    }
  });

  it('wersja zmieniona po przycięciu (poprawka na B) wygrywa z nagrobkiem retencji', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const B = await urzadzenie();
    const { patientId, zostaja, przyciete } = await kartaZHistoria(A);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    const poprawiona = przyciete[1];

    ustawZegar(DZIEN_PRZYCIECIA);
    await A.pruneSnapshotsForPatient(patientId);
    przesunZegar(GODZINA);
    const tresc = (await B.getPatient(patientId)).snapshots.find((s) => s.snapshotId === poprawiona).payload;
    await B.updateSnapshotPayload(patientId, poprawiona, { ...tresc, user: { ...tresc.user, weight: 26.4 } }, { preserveSavedAt: true });

    przesunZegar(GODZINA);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    expect(await idWersji(B, patientId)).toEqual(posortowane([...zostaja, poprawiona]));
    await A.mergeSyncPayload(await B.exportSyncPayload());
    expect(await idWersji(A, patientId), 'A: poprawiona wraca').toEqual(posortowane([...zostaja, poprawiona]));
  });

  it('ta sama wersja w koszu na A i przycięta później na B: wpis z treścią zostaje w koszu na obu', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const B = await urzadzenie();
    const { patientId, przyciete } = await kartaZHistoria(A);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    const wersja = przyciete[0];

    ustawZegar(DZIEN_PRZYCIECIA);
    await A.moveSnapshotToTrash(patientId, wersja);
    przesunZegar(GODZINA);
    await B.pruneSnapshotsForPatient(patientId); // późniejsze usunięcie, bez treści

    przesunZegar(GODZINA);
    await A.mergeSyncPayload(await B.exportSyncPayload());
    await B.mergeSyncPayload(await A.exportSyncPayload());
    for (const v of [A, B]) {
      const kosz = await v.listTrashedSnapshots();
      expect(kosz.map((k) => k.snapshotId)).toEqual([wersja]);
      expect(kosz[0].payload.name).toBe('Testowa Zofia');
      const nagrobek = (await v.exportSyncPayload()).snapshotTombstones.find((n) => n.snapshotId === wersja);
      expect(nagrobek.powod, 'wpis z treścią to kosz, nie retencja').toBeUndefined();
    }
  });

  it('stara treść z kosza nie łączy się z późniejszym przycięciem innej wersji (przywrócona i poprawiona)', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const C = await urzadzenie();
    const { patientId, przyciete } = await kartaZHistoria(A);
    await C.mergeSyncPayload(await A.exportSyncPayload());
    const wersja = przyciete[0];

    ustawZegar(DZIEN_PRZYCIECIA - 3 * GODZINA);
    await A.moveSnapshotToTrash(patientId, wersja);
    przesunZegar(GODZINA / 2);
    await C.mergeSyncPayload(await A.exportSyncPayload()); // C: wersja w koszu, stara treść
    expect((await C.listTrashedSnapshots()).map((k) => k.snapshotId)).toEqual([wersja]);

    przesunZegar(GODZINA / 2);
    await A.restoreTrashedSnapshot(patientId, wersja);
    przesunZegar(GODZINA / 2);
    const tresc = (await A.getPatient(patientId)).snapshots.find((s) => s.snapshotId === wersja).payload;
    await A.updateSnapshotPayload(patientId, wersja, { ...tresc, user: { ...tresc.user, weight: 26.8 } }, { preserveSavedAt: true });
    ustawZegar(DZIEN_PRZYCIECIA);
    await A.pruneSnapshotsForPatient(patientId); // C jest offline i nic o tym nie wie

    przesunZegar(GODZINA);
    await C.mergeSyncPayload(await A.exportSyncPayload());
    expect(await C.listTrashedSnapshots(), 'C: nieaktualna treść nie wraca do kosza').toEqual([]);
    const nagrobek = (await C.exportSyncPayload()).snapshotTombstones.find((n) => n.snapshotId === wersja);
    expect(nagrobek).toMatchObject({ powod: 'retencja' });
    expect(nagrobek.payload).toBeUndefined();
  });

  it('jawny import karty sprzed przycięcia przywraca wersje, a nagrobki z innego urządzenia ich nie usuwają', async () => {
    sztucznyZegar();
    const A = await urzadzenie();
    const B = await urzadzenie();
    const { patientId, ids } = await kartaZHistoria(A);
    await B.mergeSyncPayload(await A.exportSyncPayload());
    const plik = await A.exportPatientEnvelope(patientId);

    ustawZegar(DZIEN_PRZYCIECIA);
    await A.pruneSnapshotsForPatient(patientId);
    await B.mergeSyncPayload(await A.exportSyncPayload()); // B też ma nagrobki

    przesunZegar(GODZINA);
    const imp = await A.importPatientFromEnvelope(plik);
    expect(imp.addedSnapshots).toBe(7);
    expect(await idWersji(A, patientId)).toEqual(posortowane(ids));
    expect((await A.exportSyncPayload()).snapshotTombstones).toEqual([]);

    await A.mergeSyncPayload(await B.exportSyncPayload());
    expect(await idWersji(A, patientId), 'import wygrywa z nagrobkami sprzed importu').toEqual(posortowane(ids));
  });
});

describe('strażniki źródła', () => {
  const src = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');
  const blok = src.slice(src.indexOf('async function Bkz_przytnij('), src.indexOf('function yr('));

  it('plan poza blokadą; sprawdzenie planu, nagrobki i usuwanie pod blokadą pacjenta, nagrobki przed usunięciem', () => {
    expect(blok).toContain("return Ap('pat:' + patientId, async function () {");
    expect(blok.indexOf('await ct(patientId,')).toBeGreaterThan(0);
    expect(blok.indexOf('await ct(patientId,'), 'odczyt wszystkich wersji przed blokadą').toBeLessThan(blok.indexOf("return Ap('pat:'"));
    expect(blok.indexOf('!bezZmian(s)'), 'sprawdzenie planu pod blokadą').toBeGreaterThan(blok.indexOf("return Ap('pat:'"));
    expect(blok.indexOf('await Bkz_zmienListe(nagrobki, [])')).toBeGreaterThan(0);
    // Pod blokadą — wariant usuwania bez blokady (P-BLOKADA-ZAPISU-WERSJI: Web Locks nie są wielobieżne), od
    // P-KOSZ-POPRAWKI przez ostatnie sprawdzenie wersji tuż przed usunięciem (scalanie idzie bez blokady).
    const usuwanie = 'await Bkz_usunJesliBezZmian(patientId, id, nagrobki[i])';
    expect(blok.indexOf(usuwanie)).toBeGreaterThan(0);
    expect(blok.indexOf('await Bkz_zmienListe(nagrobki, [])')).toBeLessThan(blok.indexOf(usuwanie));
    const pomocnik = src.slice(src.indexOf('async function Bkz_usunJesliBezZmian('), src.indexOf('async function Bkz_usunJesliBezZmian(') + 600);
    expect(pomocnik).toContain('return Bzw_usunWersje(patientId, snapshotId, zmianaISO);');
    expect(src).toContain('async function wr(t,e){return Bkz_przytnij(t,e)}');
  });

  it('reguły, które zostają bez zmian: próg 10 wersji i wyłącznik vildaRetention="0"', () => {
    expect(src).toContain('function oo(t,e,n){if(!n&&typeof e=="number"&&e>=10){try{if(v&&v.localStorage&&v.localStorage.getItem("vildaRetention")==="0")return}');
  });
});

describe('opis retencji w historii wersji', () => {
  it('zgadza się z regułami vilda_retention.js i progiem sejfu (już nie „dojdzie w kolejnym etapie”)', () => {
    const ui = readFileSync(path.join(repoRoot, 'vilda_version_history_ui.js'), 'utf8');
    const m = ui.match(/text:"(Automatyczne porządkowanie[^"]*)"/);
    expect(m, 'opis retencji pod listą wersji').not.toBeNull();
    const opis = JSON.parse(`"${m[1]}"`);
    expect(opis).toContain('najnowszy zapis każdej wizyty');
    expect(opis).toContain('wszystkie wersje przypięte');
    expect(opis).toContain('limit 40 wersji nie usuwa chronionych wizyt ani przypiętych zapisów');
    expect(ui).not.toContain('dojdzie w kolejnym etapie');

    const win = {}; loadBrowserScript('vilda_retention.js', win);
    const now = Date.parse('2026-11-14T14:00:00Z');
    const rows = (hours) => hours.map((hour, index) => ({ snapshotId: String(index),
      savedAtISO: new Date(now - hour * GODZINA).toISOString(), payload: { visit: { visitId: 'same-visit' } } }));
    const recent = rows(Array.from({ length: 50 }, (_, index) => index / 60));
    expect(win.VildaRetention.computeRetention(recent, new Date(now).toISOString()).keptCount, 'domyślny limit dodatkowych rewizji').toBe(40);
    expect(win.VildaRetention.computeRetention(recent, new Date(now).toISOString(), { cap: 100 }).keptCount).toBe(50);
    const daily = rows([23, 24, 25, 26]);
    expect(win.VildaRetention.computeRetention(daily, new Date(now).toISOString()).keep).toEqual(['0', '1', '2']);
    expect(win.VildaRetention.computeRetention(daily, new Date(now).toISOString(), { recentHours: 0 }).keep).toEqual(['0']);
    const older = rows([29 * 24, 30 * 24, 31 * 24, 32 * 24]);
    expect(win.VildaRetention.computeRetention(older, new Date(now).toISOString()).keep).toEqual(['0', '1', '2']);
    expect(win.VildaRetention.computeRetention(older, new Date(now).toISOString(), { dailyDays: 60 }).keep).toHaveLength(4);
    const vault = readFileSync(path.join(repoRoot, 'vilda_vault.js'), 'utf8');
    expect(vault, 'próg 10 wersji').toContain('typeof e=="number"&&e>=10');
  });
});
