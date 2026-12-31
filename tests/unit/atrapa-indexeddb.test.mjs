// Samotest atrapy IndexedDB (tests/support/atrapa-indexeddb.mjs) — narzędzie testów magazynu kolejki, zielone niezależnie
// od kodu produktu.
//   A1  scenariusze p1–p34 (tests/support/atrapa-indexeddb-scenariusze.mjs) na atrapie = literał SLAD_CHROMIUM nagrany
//       w prawdziwym Chromium; ten sam scenariusz sprawdza e2e w Chromium z CI (atrapa-indexeddb-zgodnosc.spec.mjs).
//   A2  prawdziwy sejf (adapter IndexedDB sejfu) na atrapie: konto, dwie wersje karty, kosz, „Przywróć”, notatka, lista,
//       eksport, blokada, odblokowanie.
// Dane wyłącznie fikcyjne.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtrapaIDBKeyRange, utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';
import { SLAD_CHROMIUM, scenariuszeIDB } from '../support/atrapa-indexeddb-scenariusze.mjs';
import { HASLO_A, naglowek, okno } from './sesja-zapisu-uprzaz.mjs';

afterEach(() => { vi.unstubAllGlobals(); });

// JSON z kluczami obiektów w stałej kolejności (porównanie bez względu na kolejność przypisań pól).
const kanon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((n) => [n, x[n]])) : x));

describe('atrapa IndexedDB — samotest', () => {
  it('A1: scenariusze p1–p34 na atrapie dają literał nagrany w prawdziwym Chromium', async () => {
    const idb = utworzIndexedDB();
    const wynik = await scenariuszeIDB(idb, AtrapaIDBKeyRange);
    expect(Object.keys(wynik)).toEqual(Object.keys(SLAD_CHROMIUM));
    const rozne = Object.keys(SLAD_CHROMIUM).filter((k) => kanon(wynik[k]) !== kanon(SLAD_CHROMIUM[k]));
    expect(rozne, 'przypadki p różne od Chromium').toEqual([]);
    expect(wynik).toEqual(SLAD_CHROMIUM);
    expect(idb.__atrapa.wToku()).toBe(0);
    expect(idb.__atrapa.wyjatki).toEqual(['celowo (scenariusz p22)']);
  }, 60_000);

  it('A2: prawdziwy sejf na atrapie (adapter IndexedDB): konto, wersje, kosz, przywrócenie, notatka, eksport, blokada', async () => {
    const idb = utworzIndexedDB();
    vi.stubGlobal('IDBKeyRange', AtrapaIDBKeyRange);
    const { win } = okno({ dodatki: { indexedDB: idb } });
    const v = win.VildaVault;
    const u = await v.createUser(HASLO_A, { iterations: 1000, label: 'Fikcyjna Lekarka Atrapa' });
    const k = await v.savePatient(naglowek(1), { dedup: false });
    await v.savePatient(naglowek(1, { masa: 23 }), { dedup: false, patientId: k.patientId });
    let karta = await v.getPatient(k.patientId);
    expect(karta.snapshots).toHaveLength(2);
    const sid = karta.snapshots[0].snapshotId;
    await v.moveSnapshotToTrash(k.patientId, sid);
    expect((await v.getPatient(k.patientId)).snapshots).toHaveLength(1);
    expect((await v.listTrashedSnapshots()).map((e) => e.snapshotId)).toEqual([sid]);
    await v.restoreTrashedSnapshot(k.patientId, sid);
    expect(await v.listTrashedSnapshots()).toEqual([]);
    await v.savePatientNote({ patientId: k.patientId, title: 'Fikcyjna notatka', body: 'Fikcyjna treść.', category: 'inne' });
    expect((await v.listPatients()).map((p) => p.patientId)).toEqual([k.patientId]);
    const ladunek = await v.exportSyncPayload();
    expect(ladunek.patients).toHaveLength(1);
    v.lock('manual');
    expect(v.isUnlocked()).toBe(false);
    await v.unlockUser(u.userId, HASLO_A);
    karta = await v.getPatient(k.patientId);
    expect(karta.snapshots.map((s) => s.snapshotId)).toContain(sid);
    expect(karta.snapshots).toHaveLength(2);
    expect((await v.listPatientNotesForPatient(k.patientId)).map((n) => n.title)).toEqual(['Fikcyjna notatka']);
    v.lock('manual');
    // Po odblokowaniu sejf czyta czasem w tle (bez czekania na wynik, np. sklep patientNotes): najpierw koniec transakcji
    // w atrapie, potem asercje — transakcja zawieszona na zawsze i tak zaczerwieni test.
    for (let i = 0; i < 1000 && idb.__atrapa.wToku(); i += 1) await new Promise((ok) => { setImmediate(ok); });

    const maska = (x) => (typeof x === 'string' ? x.split(u.userId).join('<uid>') : x);
    const bazy = idb.__atrapa.bazy();
    expect(Object.keys(bazy).map(maska)).toEqual(['vilda_registry', 'vilda_user_<uid>']);
    expect(bazy.vilda_registry.version).toBe(1);
    expect(bazy['vilda_user_' + u.userId].version).toBe(6);
    expect(bazy['vilda_user_' + u.userId].sklepy).toHaveProperty('patientRecordHistory');
    expect(bazy['vilda_user_' + u.userId].sklepy.snapshots.indeksy).toEqual({ byPatient: { keyPath: 'patientId', unique: false } });
    const otwarcia = {};
    for (const w of idb.__atrapa.log) if (w[0] === 'open') otwarcia[maska(w[1]) + '@' + w[2]] = (otwarcia[maska(w[1]) + '@' + w[2]] || 0) + 1;
    expect(otwarcia).toEqual({ 'vilda_registry@1': 7, 'vilda_user_<uid>@6': 1 });
    expect(idb.__atrapa.log.filter((w) => w[0] === 'tx' && w[4] === 'abort')).toEqual([]);
    expect(idb.__atrapa.wToku()).toBe(0);
    expect(idb.__atrapa.wyjatki).toEqual([]);
  }, 30_000);
});
