import { describe, expect, it, vi } from 'vitest';
import { rebuildTestBackup } from '../support/rebuild-test-backup.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { oknoMagazynu, SKRYPTY_PUNKTU } from '../support/okno-magazynu.mjs';

// P-BLOKADA-IMPORT (zlecenie właściciela 2026-10-07: przegląd „co dalej po #518”, punkt 4, część 2: A3, A5, A6, A9).
//
// Import karty z pliku (importPatientFromEnvelope), scalanie kopii konta (mergeVaultBackup), odtworzenie kopii konta
// (restoreVaultBackup) i migracja nazwisk (migratePatientNamesSplit) zmieniały rekord pacjenta bez blokady, którą biorą
// zapis, kosz, poprawki, usunięcie i scalanie synchronizacji. Mierzone na `audyt` 7ea4b54 (każdy przypadek niżej wtedy
// nie przechodził):
//   - import do istniejącej karty i zapis w innej karcie: licznik wersji o jeden za mały, „ostatni zapis” cofnięty (A3, E6);
//   - import wersji leżącej w koszu i scalanie synchronizacji w tym czasie: wersji nie było ani w karcie, ani w koszu,
//     a import zgłaszał jej dodanie (A3, E11);
//   - import przy otwartym pytaniu bramy w karcie INNEGO pacjenta (z wpisem w koszu): import stał 30 s, a notatki
//     z pliku przepadały po cichu (A3, E10);
//   - scalanie kopii konta i karta dochodząca w tym czasie z synchronizacji: licznik wersji nadpisany wartością z kopii
//     (A5); wersja z kopii leżąca w koszu znikała jak w E11 (A5);
//   - odtworzenie kopii konta: synchronizacja startowała (słuchacze odblokowania), zanim kopia była zapisana (A6);
//   - migracja nazwisk nadpisywała kartę zapisaną w trakcie rekordem sprzed zapisu (A9, E7).
//
// Prawdziwy vilda_vault.js na magazynie w pamięci z „pułapkami”; dwa tryby jak w blokada-usuwania-scalania.test.mjs
// (dwie karty na wspólnej atrapie Web Locks oraz jedna karta z kolejką strony). Dane wyłącznie FIKCYJNE.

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

/* Atrapa Web Locks: jedna blokada wyłączna na nazwę, kolejka FIFO, `ifAvailable` i `signal` (jak w
   tests/unit/scalanie-blokada.test.mjs). */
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

/* Pułapka wstrzymuje `ktore`-te wywołanie metody magazynu spełniające warunek (przed wykonaniem). */
function zPulapkami(adapter) {
  const pulapki = [];
  const owiniety = new Proxy(adapter, {
    get(cel, klucz) {
      const f = cel[klucz];
      if (typeof f !== 'function') return f;
      return async function (...args) {
        for (const p of pulapki) {
          if (p.zuzyta || p.metoda !== klucz || !p.warunek(...args)) continue;
          p.trafienia += 1;
          if (p.trafienia < p.ktore) continue;
          p.zuzyta = true;
          p.osiagnieta.rozwiaz();
          await p.zwolnienie.obietnica;
        }
        return f.apply(cel, args);
      };
    },
  });
  function pulapka(metoda, warunek = () => true, ktore = 1) {
    const p = { metoda, warunek, ktore, trafienia: 0, zuzyta: false, osiagnieta: odroczone(), zwolnienie: odroczone() };
    pulapki.push(p);
    return { osiagnieta: p.osiagnieta.obietnica, zwolnij: () => p.zwolnienie.rozwiaz() };
  }
  return { owiniety, pulapka };
}

function okno(locks, dodatkowe = {}) {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
    AbortController, ...dodatkowe,
  };
  if (locks) win.navigator = { locks };
  win.window = win; win.self = win; win.top = win;
  win.localStorage.setItem('vildaRetention', '0'); // retencja wyłączona: testy liczą wersje same
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  return win;
}

let licznik = 0;
/* Urządzenie: karta A i karta B. Tryb „dwie karty”: dwa okna na wspólnym magazynie i wspólnych Web Locks.
   Tryb „kolejka strony”: jedno okno bez Web Locks (B to ta sama karta co A). Pułapki stawiamy w magazynie karty A. */
async function urzadzenie(dwieKarty, dodatkowe = {}) {
  licznik += 1;
  const locks = dwieKarty ? atrapaLocks() : null;
  const haslo = `Blokada#Importu!2026${licznik}aa`;
  const win = okno(locks, dodatkowe), A = win.VildaVault;
  const baza = A.createInMemoryAdapter();
  const wA = zPulapkami(baza);
  A.setStorageAdapter(wA.owiniety);
  await A.createUser(haslo, { label: `dev${licznik}`, iterations: 10000 });
  let B = A;
  if (dwieKarty) {
    B = okno(locks).VildaVault;
    B.setStorageAdapter(baza);
    const [u] = await B.listUsers();
    await B.unlockUser(u.userId, haslo);
  }
  const [u] = await A.listUsers();
  return { A, B, win, pulapka: wA.pulapka, baza, uid: u.userId, locks, haslo };
}

/* Inne urządzenie (inne konto): własny magazyn i hasło — jego kopię konta scala się hasłem tamtego konta. */
async function inneUrzadzenie(blizniak) {
  licznik += 1;
  const v = okno(null).VildaVault;
  v.setStorageAdapter(v.createInMemoryAdapter());
  const haslo = blizniak?.haslo ?? `Blokada#Inne!2026${licznik}bb`;
  const options = {label:`inne${licznik}`,iterations:10000};
  if (blizniak) await v.importSyncCode(await blizniak.A.exportSyncCode(haslo),haslo,options);
  else await v.createUser(haslo, options);
  return { v, haslo };
}

// Przypadki A9 dotyczą dawnej TREŚCI nagłówka na istniejącej, prawidłowo przypisanej karcie.
async function starszeNazwiska(d, rows) {
  const codec = d.win.VildaCrypto, file = await d.A.exportVaultBackup();
  const key = await codec.deriveKey(d.haslo,file.kdf.salt,file.kdf.iterations);
  const bytes = await codec.decryptBytes(key,file.wrappedMasterKey.iv,file.wrappedMasterKey.data);
  const records = await d.win.VildaPatientRecordCrypto.forAccount(bytes,()=>{});
  bytes.fill(0);
  for(const [id,name] of rows){
    const row=await d.baza.getPatientForUser(d.uid,id);
    expect(row.patientId).toBe(id);
    const headerCipher=await records.sealHeader(id,{name,sex:'M'});
    await d.baza.putPatientForUser(d.uid,{...row,headerCipher});
  }
}

const pomiar = (ageMonths) => ({
  uid: `m-${ageMonths}`, ageMonths, ageYears: ageMonths / 12, height: 90 + ageMonths / 2, weight: 12 + ageMonths / 6,
});
const payload = (wieki, imie = 'Jan') => ({
  name: `Testowy ${imie}`,
  user: { lastName: 'Testowy', firstName: imie, sex: 'M', age: 5, ageMonths: 6, height: 110, weight: 19 },
  advanced: { data: { measurements: wieki.map(pomiar) } },
});

async function karta(v, kolejne, imie = 'Jan') {
  const a = await v.savePatient(payload(kolejne[0], imie), { dedup: false });
  for (const w of kolejne.slice(1)) {
    await chwila(5);
    await v.savePatient(payload(w, imie), { patientId: a.patientId, dedup: false });
  }
  return a.patientId;
}

function obserwuj(p) {
  const o = { koniec: false, wynik: undefined, blad: undefined };
  o.obietnica = p.then((w) => { o.koniec = true; o.wynik = w; return w; }, (e) => { o.koniec = true; o.blad = e; return null; });
  return o;
}

const idWersji = async (v, pid) => (await v.getPatient(pid)).snapshots.map((s) => s.snapshotId);
const wKoszu = async (v) => (await v.listTrashedSnapshots()).map((e) => e.snapshotId);

/* Pełna kopia konta zapisuje wersję i osobno usuwa jej nagrobek. */
function przedUsunieciemNagrobka(d) {
  let wpisana = false;
  d.pulapka('putSnapshotForUser', (_u, rek) => { if (rek && rek.snapshotId === d.S) wpisana = true; return false; });
  return d.pulapka('getUserMeta', () => wpisana);
}
/* Wersja z kosza wraca z kopii. Druga karta w tym czasie stosuje nagrobki z chmury. */
async function koszIScalanie(d, p, importuj) {
  const imp = obserwuj(importuj());
  await p.osiagnieta;
  const scal = obserwuj(d.B.mergeSyncPayload({ schemaVersion: 1, patients: [], tombstones: [] }));
  await chwila(30);
  const scalCzekalo = !scal.koniec;
  p.zwolnij();
  await Promise.all([imp.obietnica, scal.obietnica]);
  return { imp, scal, scalCzekalo };
}

for (const [tryb, dwieKarty] of [['dwie karty, Web Locks', true], ['jedna karta, kolejka strony', false]]) {
  describe(`Import i kopie konta pod blokadą pacjenta — ${tryb}`, () => {
    it('import do istniejącej karty i zapis w innej karcie: zapis czeka, licznik wersji i ostatni zapis się zgadzają (A3)', async () => {
      const d = await urzadzenie(dwieKarty);
      const pid = await karta(d.A, [[60], [60, 66]]);
      const plik = await d.A.exportPatientEnvelope(pid);
      await chwila(5);
      await d.A.savePatient(payload([60, 66, 70]), { patientId: pid, dedup: false });

      // Import ma gotowy plan i nadal trzyma blokadę pacjenta.
      const p = d.pulapka('commitPatientImportForUser');
      const imp = obserwuj(d.A.importPatientFromEnvelope(plik, d.haslo));
      await p.osiagnieta;
      await chwila(5);
      const zapis = obserwuj(d.B.savePatient(payload([60, 66, 70, 80]), { patientId: pid, dedup: false }));
      await chwila(30);
      expect(zapis.koniec, 'zapis czeka na koniec importu tej karty').toBe(false);

      p.zwolnij();
      await Promise.all([imp.obietnica, zapis.obietnica]);
      expect(imp.blad).toBeUndefined();
      expect(zapis.blad).toBeUndefined();
      const rek = await d.A.getPatient(pid);
      expect(rek.snapshots).toHaveLength(4);
      expect(rek.snapshotCount, 'licznik wersji w nagłówku').toBe(4);
      expect(rek.lastSavedAtISO, 'ostatni zapis to zapis z drugiej karty').toBe(zapis.wynik.savedAtISO);
      expect(rek.snapshots[0].snapshotId).toBe(zapis.wynik.snapshotId);
    });

    it('import wersji leżącej w koszu: scalanie w tym czasie czeka, a wersja zostaje w karcie i znika z kosza (A3)', async () => {
      const d = await urzadzenie(dwieKarty);
      const pid = await karta(d.A, [[60], [60, 66], [60, 66, 72]]);
      d.S = (await d.A.getPatient(pid)).snapshots[1].snapshotId;
      const plik = await d.A.exportPatientEnvelope(pid);
      await chwila(5);
      await d.A.moveSnapshotToTrash(pid, d.S);

      const commit = d.pulapka('commitPatientImportForUser');
      const { imp, scal, scalCzekalo } = await koszIScalanie(d, commit, () => d.A.importPatientFromEnvelope(plik, d.haslo));
      expect(scalCzekalo, 'scalanie czeka na koniec importu tej karty').toBe(true);
      expect(imp.blad).toBeUndefined();
      expect(scal.blad).toBeUndefined();
      expect(imp.wynik.addedSnapshots).toBe(1);
      expect(await idWersji(d.A, pid), 'wersja z pliku jest w karcie').toContain(d.S);
      expect(await wKoszu(d.A), 'i nie ma jej w koszu').not.toContain(d.S);
    });

    it('scalanie kopii konta i karta dochodząca w tym czasie z synchronizacji: synchronizacja czeka, licznik wersji się zgadza (A5)', async () => {
      const d = await urzadzenie(dwieKarty);
      const inne = await inneUrzadzenie(d);
      const pid = await karta(inne.v, [[60], [60, 66]]);
      const kopia = await inne.v.exportVaultBackup();
      await chwila(5);
      await inne.v.savePatient(payload([60, 66, 72]), { patientId: pid, dedup: false });
      const ladunek = await inne.v.exportSyncPayload();

      // Scalanie kopii wpisuje nową dla tego urządzenia kartę i stoi przed zapisem jej rekordu.
      const p = d.pulapka('putPatientForUser', (_u, rek) => rek && rek.patientId === pid);
      const scalKopie = obserwuj(d.A.mergeVaultBackup(kopia, inne.haslo));
      await p.osiagnieta;
      const sync = obserwuj(d.B.mergeSyncPayload(ladunek));
      await chwila(30);
      expect(sync.koniec, 'synchronizacja czeka na koniec zapisu tej karty z kopii').toBe(false);

      p.zwolnij();
      await Promise.all([scalKopie.obietnica, sync.obietnica]);
      expect(scalKopie.blad).toBeUndefined();
      expect(sync.blad).toBeUndefined();
      expect(scalKopie.wynik.addedPatientCount).toBe(1);
      const rek = await d.A.getPatient(pid);
      expect(rek.snapshots).toHaveLength(3);
      expect(rek.snapshotCount, 'licznik wersji w nagłówku').toBe(3);
    });

    it('scalanie kopii konta z wersją leżącą w koszu: scalanie synchronizacji czeka, a wersja zostaje w karcie (A5)', async () => {
      const d = await urzadzenie(dwieKarty);
      const pid = await karta(d.A, [[60], [60, 66], [60, 66, 72]]);
      d.S = (await d.A.getPatient(pid)).snapshots[1].snapshotId;
      const kopia = await d.A.exportVaultBackup();
      await chwila(5);
      await d.A.moveSnapshotToTrash(pid, d.S);

      const { imp, scal, scalCzekalo } = await koszIScalanie(d, przedUsunieciemNagrobka(d), () => d.A.mergeVaultBackup(kopia, d.haslo));
      expect(scalCzekalo, 'scalanie czeka na koniec zapisu tej karty z kopii').toBe(true);
      expect(imp.blad).toBeUndefined();
      expect(scal.blad).toBeUndefined();
      expect(imp.wynik.addedSnapshotCount).toBe(1);
      expect(await idWersji(d.A, pid), 'wersja z kopii jest w karcie').toContain(d.S);
      expect(await wKoszu(d.A)).not.toContain(d.S);
    });

    it('migracja nazwisk nie nadpisuje karty zapisanej w trakcie: zapis czeka, licznik i ostatni zapis się zgadzają (A9)', async () => {
      const d = await urzadzenie(dwieKarty);
      const pid = await karta(d.A, [[60]], 'Legat');
      // Nagłówek sprzed podziału nazwiska (stary format: samo „name”).
      await starszeNazwiska(d,[[pid,'Testowy Legat']]);

      const p = d.pulapka('putPatientForUser', (_u, rek) => rek && rek.patientId === pid);
      const mig = obserwuj(d.A.migratePatientNamesSplit());
      await p.osiagnieta;
      const zapis = obserwuj(d.B.savePatient(payload([60, 66], 'Legat'), { patientId: pid, dedup: false }));
      await chwila(30);
      expect(zapis.koniec, 'zapis czeka na koniec migracji tej karty').toBe(false);

      p.zwolnij();
      await Promise.all([mig.obietnica, zapis.obietnica]);
      expect(mig.blad).toBeUndefined();
      expect(zapis.blad).toBeUndefined();
      expect(mig.wynik.migrated).toBe(1);
      const rek = await d.A.getPatient(pid);
      expect(rek.snapshots).toHaveLength(2);
      expect(rek.snapshotCount, 'licznik wersji w nagłówku').toBe(2);
      expect(rek.lastSavedAtISO, 'ostatni zapis to zapis z drugiej karty').toBe(zapis.wynik.savedAtISO);
      expect([rek.header.lastName, rek.header.firstName]).toEqual(['Testowy', 'Legat']);
    });
  });
}

describe('Import, kopie konta i blokady innych pacjentów (Web Locks)', () => {
  it('import przy otwartym pytaniu bramy innego pacjenta (z wpisem w koszu) kończy się od razu i przywraca notatkę (A3)', async () => {
    const d = await urzadzenie(true);
    const odpowiedz = odroczone();
    d.B.setSaveConflictResolver(() => odpowiedz.obietnica);
    const q = await karta(d.A, [[60, 66], [60, 66, 80], [60, 66, 80, 90]], 'Kuba');
    await d.A.moveSnapshotToTrash(q, (await d.A.getPatient(q)).snapshots[2].snapshotId);
    const pid = await karta(d.A, [[60]], 'Piotr');
    await d.A.savePatientNote({ patientId: pid, title: 'Morfologia', body: 'Bez odchyleń.', category: 'badanie' });
    const plik = await d.A.exportPatientEnvelope(pid);
    await d.A.removePatient(pid);

    // Karta B zapisuje Kubę i czeka na odpowiedź lekarza w pytaniu bramy — trzyma blokadę Kuby.
    const zapisB = obserwuj(d.B.savePatient(payload([60, 66, 74], 'Kuba'), {
      patientId: q, dedup: false, baselinePayload: payload([60, 66], 'Kuba'),
    }));
    await chwila(30);
    expect(zapisB.koniec, 'kontrola: karta B czeka na odpowiedź').toBe(false);

    const imp = obserwuj(d.A.importPatientFromEnvelope(plik, d.haslo));
    await Promise.race([imp.obietnica, chwila(3000)]);
    expect(imp.koniec, 'import nie czeka na blokadę innego pacjenta').toBe(true);
    expect(imp.blad).toBeUndefined();
    expect(imp.wynik.importedPatientNotes, 'notatka z pliku przywrócona').toBe(1);
    expect((await d.A.listPatientNotesForPatient(pid)).map((n) => n.title)).toEqual(['Morfologia']);

    odpowiedz.rozwiaz('scal');
    await zapisB.obietnica;
    expect(zapisB.blad).toBeUndefined();
  });

  it('import przy zajętej blokadzie tej karty: sygnał czekania, po limicie błąd vildaSaveBusy, karta bez zmian', async () => {
    const d = await urzadzenie(true);
    const pid = await karta(d.A, [[60], [60, 66]]);
    const plik = await d.A.exportPatientEnvelope(pid);
    await d.A.savePatient(payload([60, 66, 72]), { patientId: pid, dedup: false });
    const przed = await d.A.getPatient(pid);
    const zwolnij = odroczone();
    d.locks.request(`vilda-save-pat:${pid}`, () => zwolnij.obietnica);

    let czekal = 0;
    const imp = obserwuj(d.B.importPatientFromEnvelope(plik, d.haslo, { onLockWait: () => { czekal += 1; }, lockTimeoutMs: 60 }));
    await imp.obietnica;
    expect(czekal, 'sygnał „Czekam…”').toBe(1);
    expect(imp.blad && imp.blad.vildaSaveBusy, 'błąd zajętej blokady').toBe(true);
    const po = await d.A.getPatient(pid);
    expect(po.snapshots.map((s) => s.snapshotId)).toEqual(przed.snapshots.map((s) => s.snapshotId));
    expect(po.lastSavedAtISO).toBe(przed.lastSavedAtISO);
    zwolnij.rozwiaz();
  });

  it('migracja nazwisk przy zajętej blokadzie: pomija tę kartę i kończy się błędem (UI powtórzy ją przy następnym odblokowaniu), resztę migruje (A9)', async () => {
    const d = await urzadzenie(true);
    const zajety = await karta(d.A, [[60]], 'Legat');
    const wolny = await karta(d.A, [[30]], 'Olek');
    const drugiWolny = await karta(d.A, [[40]], 'Ola');
    await starszeNazwiska(d,[[zajety,'Testowy Legat'],[wolny,'Probny Olek'],[drugiWolny,'Probny Ola']]);
    const zwolnij = odroczone();
    d.locks.request(`vilda-save-pat:${zajety}`, () => zwolnij.obietnica);

    const zmiany = vi.fn();
    d.B.onPatientDirectoryChanged(zmiany);
    const mig = obserwuj(d.B.migratePatientNamesSplit({ lockTimeoutMs: 60 }));
    await mig.obietnica;
    expect(mig.blad && mig.blad.vildaSaveBusy, 'migracja zgłasza pominiętą kartę').toBe(true);
    expect((await d.A.getPatient(wolny)).header.lastName, 'wolna karta zmigrowana').toBe('Probny');
    expect((await d.A.getPatient(zajety)).header.lastName, 'zajęta karta jeszcze nie').toBeUndefined();
    expect((await d.A.getPatient(drugiWolny)).header.lastName).toBe('Probny');
    expect(zmiany).toHaveBeenCalledTimes(1); // Dwa zapisy w jednej częściowo ukończonej migracji.
    await expect(d.B.migratePatientNamesSplit({ lockTimeoutMs: 60 })).rejects.toMatchObject({ vildaSaveBusy: true });
    expect(zmiany).toHaveBeenCalledTimes(1); // Została tylko zajęta karta, bez nowego zapisu.


    zwolnij.rozwiaz();
    await chwila(5);
    expect(await d.B.migratePatientNamesSplit()).toMatchObject({ migrated: 1 });
    expect((await d.A.getPatient(zajety)).header.lastName, 'ponowienie migruje zajętą wcześniej kartę').toBe('Testowy');
    expect(zmiany).toHaveBeenCalledTimes(2);
    expect(await d.B.migratePatientNamesSplit()).toMatchObject({ migrated: 0 });
    expect(zmiany).toHaveBeenCalledTimes(2);
  });

  it('import zgłasza jedną anonimową zmianę dopiero po zatwierdzeniu, również przy ponowieniu', async () => {
    const kanal = [], ping = [], zapisane = magazyn();
    const zapisz = zapisane.setItem;
    zapisane.setItem = (key, value) => {
      zapisz(key, value);
      if (key === 'vilda-note-changed-ping-v1') ping.push(JSON.parse(value));
    };
    const d = await urzadzenie(false, {
      localStorage: zapisane,
      BroadcastChannel: class {
        constructor(name) { this.name = name; }
        postMessage(signal) { if (this.name === 'vilda-notes') kanal.push(signal); }
        close() {}
      },
    });
    const inne = await inneUrzadzenie();
    const pid = await karta(inne.v, [[58], [60]]);
    const plik = await inne.v.exportPatientEnvelope(pid);
    const zmiany = [], zapisy = vi.fn(), notatki = vi.fn();
    d.A.onPatientDirectoryChanged(signal => zmiany.push(signal));
    d.A.onPatientSaved(zapisy);
    d.A.onPatientNoteChanged(notatki);

    await expect(d.A.importPatientFromEnvelope(plik, 'FikcyjneBledne!123')).rejects.toThrow();
    expect(zmiany).toEqual([]);

    expect(await d.A.importPatientFromEnvelope(plik, inne.haslo)).toMatchObject({ isNew: true, addedSnapshots: 2 });
    expect(zmiany).toHaveLength(1);
    const dodatkowy = await inne.v.savePatient(payload([60, 66]), { patientId: pid, dedup: false });
    const nowszy = await inne.v.exportPatientEnvelope(pid);
    const przed = await d.A.getPatient(pid);
    vi.spyOn(d.baza, 'commitPatientImportForUser').mockRejectedValueOnce(new Error('FIKCYJNY_BLAD_ZAPISU'));
    await expect(d.A.importPatientFromEnvelope(nowszy, inne.haslo)).rejects.toThrow('FIKCYJNY_BLAD_ZAPISU');
    expect(await d.A.getPatient(pid)).toEqual(przed);
    expect(zmiany).toHaveLength(1);
    expect(await d.A.importPatientFromEnvelope(nowszy, inne.haslo)).toMatchObject({ isNew: false, addedSnapshots: 1 });
    expect(await idWersji(d.A, pid)).toContain(dodatkowy.snapshotId);
    expect(zmiany).toHaveLength(2);
    for (const signal of zmiany) {
      expect(signal).toEqual({ type: 'note-changed', action: 'directory-changed', sender: expect.any(String),
        changeId: expect.any(String), ts: expect.any(Number) });
    }
    expect(zmiany[0].changeId).not.toBe(zmiany[1].changeId);
    expect(kanal.filter(s => s.action === 'directory-changed')).toEqual(zmiany);
    expect(ping.filter(s => s.action === 'directory-changed')).toEqual(zmiany);
    expect(zapisy).not.toHaveBeenCalled();
    expect(notatki).not.toHaveBeenCalled();
  });

  it.each(['write-error', 'cancel'])('nie publikuje częściowej kopii i zachowuje aktywne konto o tej samej nazwie (%s)', async (mode) => {
    const source = await inneUrzadzenie();
    await karta(source.v, [[60], [60, 66]], 'Źródło');
    const backup = await source.v.exportVaultBackup();
    const vault = okno(null).VildaVault, store = vault.createInMemoryAdapter();
    let restoring = false, writes = 0, stagedId;
    const controller = new AbortController();
    const adapter = new Proxy(store, { get(target, key) {
      if (key !== 'putSnapshotForUser') return target[key];
      return async (id, value) => {
        if (restoring && ++writes === 2) {
          stagedId = id;
          if (mode === 'cancel') controller.abort();
          else throw new Error('FIKCYJNY_BLAD_ZAPISU_KOPII');
        }
        return target.putSnapshotForUser(id, value);
      };
    } });
    vault.setStorageAdapter(adapter);
    await vault.createUser('Fikcyjne#Konto2026!', { label: 'Ta sama nazwa', iterations: 10000 });
    const [active] = await vault.listUsers();
    await karta(vault, [[60]], 'Obecna karta');
    const before = await store.listPatientsForUser(active.userId);
    const unlock = vi.fn();
    vault.onUnlock(unlock);
    restoring = true;
    await expect(vault.restoreVaultBackup(backup, source.haslo, { label: active.label, signal: controller.signal }))
      .rejects.toThrow(mode === 'cancel' ? /anulowano/i : /FIKCYJNY_BLAD_ZAPISU_KOPII/);
    expect(stagedId).toBeTruthy();
    expect((await vault.listUsers()).map(user => user.userId)).toEqual([active.userId]);
    expect(vault.getCurrentUser()).toMatchObject({ userId: active.userId, label: active.label });
    expect(await store.listPatientsForUser(active.userId)).toEqual(before);
    expect(await store.getUserMeta(stagedId)).toBeFalsy();
    expect(unlock).not.toHaveBeenCalled();
  });

  it('odtworzenie kopii konta: słuchacze odblokowania (start synchronizacji) ruszają dopiero po zapisie całej kopii (A6)', async () => {
    const d = await urzadzenie(false);
    await karta(d.A, [[60], [60, 66]], 'Jan');
    await karta(d.A, [[30]], 'Ola');
    const kopia = await d.A.exportVaultBackup();

    const R = okno(null).VildaVault;
    const bazaR = R.createInMemoryAdapter();
    R.setStorageAdapter(bazaR);
    const widziane = [];
    // Odczyt magazynu w chwili wywołania słuchacza — to, co zobaczyłoby scalanie synchronizacji.
    R.onUnlock((ev) => { widziane.push(bazaR.listPatientsForUser(ev.userId)); });
    const w = await R.restoreVaultBackup(kopia, d.haslo);
    expect(w.patientCount).toBe(2);
    expect(widziane, 'słuchacze wywołani raz').toHaveLength(1);
    expect((await widziane[0]).length, 'w chwili startu synchronizacji obie karty są w magazynie').toBe(2);
  });
});

describe('Strażnik: pominięcie końca scalania kosza tylko w imporcie', () => {
  it('znacznik Bpb_IMPORT jest prywatny dla importu karty, odtworzenia konta i scalenia kopii', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8');
    expect(src).toContain('const Bpb_IMPORT=Object.freeze({});');
    // Znacznik ogranicza scalanie do notatek importowanej karty. Obie ścieżki kopii całego konta używają go w pełnym scalaniu.
    expect(src.match(/\},Bpb_IMPORT\)/g)).toHaveLength(2);
    const prepare = src.slice(src.indexOf('async function preparePatientFileImport('), src.indexOf('async function ns('));
    const restore = src.slice(src.indexOf('async function prepareAccountBackup('), src.indexOf('async function os('));
    const ss = src.slice(src.indexOf('async function ss('));
    expect(restore).toContain('},Bpb_IMPORT)');
    expect(prepare).toContain('{Bpb_imp:Bpb_IMPORT,Bses_s:session.Bses_s,importNoteSource:adapter}');
    expect(ss.slice(0, ss.indexOf('mergedPatientCount'))).toContain('},Bpb_IMPORT)');
    // Jedyna opcja zawierająca ten prywatny obiekt powstaje wewnątrz przygotowania importu karty.
    expect(src.match(/:\s*Bpb_IMPORT\s*[,}]/g)).toEqual([':Bpb_IMPORT,']);
    expect(src.match(/Bpb_imp:Bpb_IMPORT/g)).toHaveLength(1);
  });
});

describe('Tożsamość w kopii pacjenta', () => {
  it('zaakceptowanie utworzenia osobnej karty nie pozwala zastąpić karty założonej w czasie pytania', async () => {
    const source = await inneUrzadzenie(), target = await urzadzenie(true);
    const id = await karta(source.v, [[60], [62]], 'Alfa');
    const similar = await karta(target.A, [[52]], 'Alfa');
    const envelope = await source.v.exportPatientEnvelope(id);
    const question = odroczone(), answer = odroczone();
    const incoming = obserwuj(target.A.importPatientFromEnvelope(envelope, source.haslo, {
      confirmSeparatePatient(review) { question.rozwiaz(review); return answer.obietnica; },
    }));
    try {
      expect(await question.obietnica).toMatchObject({ patientId: id });
      const local = await target.B.savePatient(payload([47], 'Beta'), { patientId: id, dedup: false });
      answer.rozwiaz(true);
      await incoming.obietnica;
      expect(incoming.blad?.message).toMatch(/zmieniła|ponownie/);
      expect(await idWersji(target.A, id)).toEqual([local.snapshotId]);
      expect((await target.A.getPatient(id)).header.name).toBe('Testowy Beta');
      expect(await idWersji(target.A, similar)).toHaveLength(1);
    } finally { answer.rozwiaz(false); }
  });

  it('potwierdzenie z poprzedniej sesji nie zapisuje danych po ponownym odblokowaniu tego samego konta', async () => {
    const source = await inneUrzadzenie(), target = await urzadzenie(false);
    const id = await karta(source.v, [[60]], 'Alfa');
    await target.A.savePatient(payload([50], 'Beta'), { patientId: id, dedup: false });
    const before = await target.A.getPatient(id), envelope = await source.v.exportPatientEnvelope(id);
    const question = odroczone(), answer = odroczone(), directory = vi.fn();
    const incoming = obserwuj(target.A.importPatientFromEnvelope(envelope, source.haslo, {
      confirmPatientIdentity(review) { question.rozwiaz(review); return answer.obietnica; },
    }));
    try {
      expect(await question.obietnica).toMatchObject({ patientId: id, target: { name: 'Testowy Beta' } });
      target.A.lock();
      await target.A.unlockUser(target.uid, target.haslo);
      target.A.onPatientDirectoryChanged(directory);
      answer.rozwiaz(true);
      await incoming.obietnica;
      expect(incoming.blad).toMatchObject({ code: 'SESSION_CHANGED' });
      expect(await target.A.getPatient(id)).toEqual(before);
      expect(directory).not.toHaveBeenCalled();
    } finally { answer.rozwiaz(false); }
  });

  it('chroni notatkę innej karty dopisaną między podglądem a zatwierdzeniem w drugiej karcie bez Web Locks', async () => {
    const source = await inneUrzadzenie(), target = await urzadzenie(false);
    const id = await karta(source.v, [[60]], 'Alfa');
    const note = await source.v.savePatientNote({ patientId: id, title: 'Źródło fikcyjne', body: 'Pierwszy opis.', category: 'inne' });
    const envelope = await source.v.exportPatientEnvelope(id);
    const otherId = await karta(target.A, [[45]], 'Beta');
    const otherTab = okno(null).VildaVault;
    otherTab.setStorageAdapter(target.baza);
    await otherTab.unlockUser(target.uid, target.haslo);
    const beforeCommit = target.pulapka('commitPatientImportForUser');
    const incoming = obserwuj(target.A.importPatientFromEnvelope(envelope, source.haslo));
    try {
      await beforeCommit.osiagnieta;
      const local = await otherTab.savePatientNote({
        id: note.id, patientId: otherId, title: 'Wpis z drugiej karty', body: 'Niezależna treść fikcyjna.', category: 'inne',
      });
      expect(local.id).toBe(note.id);
    } finally { beforeCommit.zwolnij(); }
    await incoming.obietnica;
    expect(incoming.blad).toMatchObject({ code: 'PATIENT_IMPORT_CHANGED' });
    expect(await target.A.getPatient(id)).toBeNull();
    const preserved = await otherTab.listPatientNotesForPatient(otherId);
    expect(preserved).toMatchObject([{ id: note.id, title: 'Wpis z drugiej karty' }]);
    const confirmMovedVisits = vi.fn(review => review.keepNotes === 1 && review.otherPatients.includes(otherId));
    expect(await target.A.importPatientFromEnvelope(envelope, source.haslo, { confirmMovedVisits })).toMatchObject({
      patientId: id, isNew: true, addedSnapshots: 1, importedPatientNotes: 0, skippedPatientNotes: 1,
    });
    expect(confirmMovedVisits).toHaveBeenCalledOnce();
    expect(await target.A.listPatientNotesForPatient(id)).toEqual([]);
    expect(await otherTab.listPatientNotesForPatient(otherId)).toEqual(preserved);
  });

  it.each(['błąd zapisu notatki', 'anulowanie po zapisie wizyty'])('%s w IndexedDB zachowuje kartotekę i kolejkę synchronizacji, ponowienie odtwarza całą kartę', async (cause) => {
    const d = await oknoMagazynu({ konta: 'A', emisja: true, skrypty: SKRYPTY_PUNKTU });
    try {
      const id = await karta(d.v, [[60], [62]], 'Fikcyjny');
      const snapshots = await idWersji(d.v, id);
      const note = await d.v.savePatientNote({ patientId: id, title: 'Fikcyjna notatka', body: 'Fikcyjny wpis.', category: 'inne' });
      const envelope = await d.v.exportPatientEnvelope(id);
      await d.v.removePatient(id);
      await d.ev.emissionsSettled();
      const db = 'vilda_user_' + d.A.userId;
      const before = d.idb.__atrapa.bazy()[db].sklepy, outbox = d.kolejka();
      const batch = vi.fn(), directory = vi.fn(), notes = vi.fn();
      d.ev.onBulkChange(batch);
      d.v.onPatientDirectoryChanged(directory);
      d.v.onPatientNoteChanged(notes);
      if (cause === 'błąd zapisu notatki') {
        const fault = d.idb.__atrapa.usterka({ przy: 'put', baza: db, sklep: 'patientNotes', blad: 'QuotaExceededError' });
        await expect(d.v.importPatientFromEnvelope(envelope, d.A.haslo)).rejects.toMatchObject({ name: 'QuotaExceededError' });
        expect(fault.uzyta).toBe(1);
      } else {
        const cancel = new AbortController();
        const firstWrite = d.idb.__atrapa.hak({ przy: 'success', baza: db, sklep: 'snapshots', metoda: 'put', tryb: 'readwrite' }, () => cancel.abort());
        await expect(d.v.importPatientFromEnvelope(envelope, d.A.haslo, { signal: cancel.signal })).rejects.toMatchObject({ name: 'AbortError' });
        expect(firstWrite.wywolany).toBe(1);
      }
      await d.ev.emissionsSettled();
      expect(d.idb.__atrapa.bazy()[db].sklepy).toEqual(before);
      expect(d.kolejka()).toEqual(outbox);
      expect(batch).not.toHaveBeenCalled();
      expect(directory).not.toHaveBeenCalled();
      expect(notes).not.toHaveBeenCalled();

      expect(await d.v.importPatientFromEnvelope(envelope, d.A.haslo)).toMatchObject({
        patientId: id, isNew: true, addedSnapshots: 2, skippedSnapshots: 0, importedPatientNotes: 1,
      });
      await d.ev.emissionsSettled();
      expect(await idWersji(d.v, id)).toEqual(snapshots);
      expect((await d.v.listPatientNotesForPatient(id)).map(n => n.id)).toEqual([note.id]);
      expect(directory).toHaveBeenCalledTimes(1);
      expect(batch).toHaveBeenCalledExactlyOnceWith({ reason: 'importPatientFromEnvelope', count: 3 });
      const additions = d.kolejka().filter(row => row.seqLocal > (outbox.at(-1)?.seqLocal || 0));
      expect(additions.map(row => [row.kind, row.entityKey]).sort()).toEqual([
        ...snapshots.map(snapshot => ['snap', id + '/' + snapshot]), ['pnote', note.id],
      ].sort());
    } finally { d.v.lock(); vi.unstubAllGlobals(); }
  });

  it('podgląd i zapis wymagają zgodnego identyfikatora, a anulowanie pozostawia obie karty bez zmian', async () => {
    const source = await inneUrzadzenie(), target = await inneUrzadzenie();
    const sourceId = await karta(source.v, [[60]], 'Przykład');
    const targetId = await karta(target.v, [[56]], 'Przykład');
    const original = await source.v.exportPatientEnvelope(sourceId);
    const parsed = typeof original === 'string' ? JSON.parse(original) : original;
    const changedMetadata = { ...parsed, metadata: { ...parsed.metadata, patientId: targetId } };
    const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob };
    win.window = win;
    loadBrowserScript('vilda_crypto.js', win);
    const inconsistent = await rebuildTestBackup(win.VildaCrypto, original, source.haslo, body => { body.patientId = targetId; });
    const before = await idWersji(target.v, targetId);
    await expect(target.v.previewPatientEnvelope(changedMetadata, source.haslo)).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
    await expect(target.v.importPatientFromEnvelope(changedMetadata, source.haslo)).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
    await expect(target.v.previewPatientEnvelope(inconsistent, source.haslo)).rejects.toThrow(/tożsamość/);
    await expect(target.v.importPatientFromEnvelope(inconsistent, source.haslo)).rejects.toThrow(/tożsamość/);
    await expect(target.v.importPatientFromEnvelope(original, source.haslo, { confirmSeparatePatient: () => false })).rejects.toThrow(/anulowany/);
    expect(await idWersji(target.v, targetId)).toEqual(before);
    expect(await target.v.getPatient(sourceId)).toBeNull();

    const decide = vi.fn(() => true);
    expect(await target.v.previewPatientEnvelope(original, source.haslo)).toMatchObject({patientId:sourceId,snapshotCount:1});
    expect(await target.v.importPatientFromEnvelope(original, source.haslo, {confirmSeparatePatient:decide})).toMatchObject({patientId:sourceId,isNew:true});
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({patientId:sourceId,snapshots:1}));
    expect(await idWersji(target.v, targetId)).toEqual(before);
    expect(await idWersji(target.v, sourceId)).toHaveLength(1);
  });

  it('wymaga decyzji przy innym opisie tożsamości pod tym samym identyfikatorem', async () => {
    const source=await inneUrzadzenie(), target=await inneUrzadzenie();
    const id=await karta(source.v,[[60]],'Alfa');
    await target.v.savePatient(payload([56],'Beta'),{patientId:id,dedup:false});
    const envelope=await source.v.exportPatientEnvelope(id),before=await idWersji(target.v,id);
    await expect(target.v.importPatientFromEnvelope(envelope,source.haslo)).rejects.toThrow(/potwierdzenia/);
    expect(await idWersji(target.v,id)).toEqual(before);
    const decide=vi.fn(()=>true);
    expect(await target.v.importPatientFromEnvelope(envelope,source.haslo,{confirmPatientIdentity:decide})).toMatchObject({patientId:id,isNew:false});
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({patientId:id,source:expect.objectContaining({name:'Testowy Alfa'}),target:expect.objectContaining({name:'Testowy Beta'})}));
  });

  it('odrzuca zbyt duży plik lub zestaw przed odczytem i zbyt głęboki JSON przed parsowaniem', () => {
    const win={crypto:globalThis.crypto,TextEncoder,TextDecoder};
    win.window=win;
    loadBrowserScript('vilda_crypto.js',win);
    const api=win.VildaCrypto, file={size:41*1024*1024};
    expect(()=>api.checkBackupFiles([file])).not.toThrow();
    expect(()=>api.checkBackupFiles([file,file])).toThrow(/limit/);
    expect(()=>api.checkBackupFiles([{size:81*1024*1024}])).toThrow(/limit/);
    expect(()=>api.checkImportJson(JSON.stringify({name:'Test "[]:"'}))).not.toThrow();
    expect(()=>api.checkImportJson('['.repeat(97)+'0'+']'.repeat(97))).toThrow(/limit/);
  });
});
