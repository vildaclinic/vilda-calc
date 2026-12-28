import { expect, test } from '@playwright/test';
import { naDrugimProfilu } from '../support/synchronizacja-profili.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// P-SYNC-WLASCICIEL. Wspólny punkt wyjścia to stan IndexedDB. Potem dwa
// fikcyjne profile wykonują własne zapisy. Po eksporcie nie podmieniamy
// kart ani wersji w podpisanym ładunku, z wyjątkiem jawnych prób odmowy.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SyncWlasciciel!26aa';

async function otworzSejf(page, userId) {
  await page.route('https://**', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('vilda-sync-enabled-v1', 'false');
    localStorage.setItem('vildaRetention', '0');
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(({ id, pw }) => id
    ? window.VildaVault.unlockUser(id, pw)
    : window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), { id: userId, pw: HASLO });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  expect(await page.evaluate(() => typeof navigator.locks?.request)).toBe('function');
}

// X, Y i Z to duplikaty Jana. W jest osobną, niezmienną kartą kontrolną.
async function przygotuj(page) {
  await otworzSejf(page);
  return page.evaluate(async () => {
    const V = window.VildaVault;
    const rekord = (wieki, imie = 'Jan') => ({
      name: 'Testowy ' + imie,
      user: { lastName: 'Testowy', firstName: imie, sex: 'M', age: 5, ageMonths: 6, height: 110, weight: 19 },
      advanced: { data: { measurements: wieki.map(m => ({
        uid: 'm-' + m, ageMonths: m, ageYears: m / 12, height: 90 + m / 2, weight: 12 + m / 6,
      })) } },
    });
    const dwieWersje = async m => {
      const first = await V.savePatient(rekord([m]), { dedup: false });
      const second = await V.savePatient(rekord([m, m + 6]), { patientId: first.patientId, dedup: false });
      return [first.patientId, first.snapshotId, second.snapshotId];
    };
    const [X, x1, x2] = await dwieWersje(60);
    const [Y, y1, y2] = await dwieWersje(72);
    const [Z, z1, z2] = await dwieWersje(84);
    const { patientId: W } = await V.savePatient(rekord([49], 'Wanda'), { dedup: false });
    return { X, x1, x2, Y, y1, y2, Z, z1, z2, W, userId: V.getCurrentUser().userId };
  });
}

const stan = page => page.evaluate(async () => {
  const V = window.VildaVault, karty = {};
  for (const { patientId, snapshotCount } of await V.listPatients({ strict: true })) {
    const { snapshots } = await V.getPatient(patientId);
    karty[patientId] = {
      licznik: snapshotCount,
      wersje: snapshots.map(s => s.snapshotId).sort(),
      pierwsza: snapshots[0].snapshotId,
      glowa: (await V.getLatestSnapshot(patientId)).snapshotId,
      historia: Object.fromEntries(snapshots.map(s => [s.snapshotId, {
        imie: s.payload.user.firstName, data: s.savedAtISO, rev: s.rev || 0,
        przypieta: Boolean(s.payload._pinned),
        pomiary: s.payload.advanced.data.measurements.map(m => [m.ageMonths, m.height]),
      }])),
    };
  }
  return karty;
});

function sprawdzWersje(karta, wersje) {
  expect(karta.licznik).toBe(wersje.length);
  expect(karta.wersje).toHaveLength(wersje.length);
  expect(karta.wersje).toEqual([...wersje].sort());
  for (const w of Object.values(karta.historia)) expect(w.imie).toBe('Jan');
}

const scal = (page, z, doId) => page.evaluate(async ([a, b]) =>
  (await window.VildaVault.mergePatients(a, b)).snapshotId, [z, doId]);

const eksport = page => page.evaluate(() => window.VildaVault.exportSyncPayload());
const zastosuj = (page, dane) => page.evaluate(p => window.VildaVault.mergeSyncPayload(p), dane);

async function delta(page, id, nagrobek = false) {
  const d = await page.evaluate(async ({ id, nagrobek }) => {
    const V = window.VildaVault;
    const pakiet = nagrobek ? await V.buildTombstoneDelta(id) : await V.buildPatientDelta(id);
    const tresc = await V.decryptPayloadForCurrentUser(pakiet.iv, pakiet.data);
    return { pakiet, tresc };
  }, { id, nagrobek });
  expect(d.tresc.patientRecordProof).toMatchObject({ version: 1, kind: 'delta' });
  return d;
}

const przyjmij = (page, { pakiet }) => page.evaluate(async packet => {
  const V = window.VildaVault, { slotId } = await V.getSyncMaterial();
  return V.applyEncryptedDelta(packet, { slotId, epoch: 0, eid: packet.eid });
}, pakiet);

const popraw = (page, id, wersja, pomiary) => page.evaluate(async ({ id, wersja, pomiary }) => {
  const V = window.VildaVault;
  const { snapshots } = await V.getPatient(id);
  const { payload } = snapshots.find(s => s.snapshotId === wersja);
  payload.advanced.data.measurements = pomiary.map(([m, h]) =>
    ({ uid: 'm-' + m, ageMonths: m, ageYears: m / 12, height: h, weight: 12 + m / 6 }));
  await V.updateSnapshotPayload(id, wersja, payload, { preserveSavedAt: false });
}, { id, wersja, pomiary });

test('scalanie synchronizacji nie zabiera wersji spod innej karty bez porównania (IndexedDB, Web Locks)', async ({ page }) => {
  const { X, Y, W, x1, x2, y1, y2 } = await przygotuj(page);
  const przed = await stan(page);
  await naDrugimProfilu(page, HASLO, async drugi => {
    expect(await stan(drugi)).toEqual(przed);
    const ym = await scal(page, X, Y);
    const polaczone = await stan(page);
    expect(polaczone[X]).toBeUndefined();
    const x3 = await drugi.evaluate(async id => {
      const V = window.VildaVault;
      const { payload } = await V.getLatestSnapshot(id);
      payload.advanced.data.measurements.push({ uid: 'm-72', ageMonths: 72, ageYears: 6, height: 126, weight: 24 });
      return (await V.savePatient(payload, { patientId: id, dedup: false })).snapshotId;
    }, X);
    const dane = await eksport(drugi);
    expect(dane.patientRecordProof.kind).toBe('full');
    for (const kod of ['PATIENT_RECORD_INVALID', 'PATIENT_RECORD_UPDATE_REQUIRED']) {
      const proba = structuredClone(dane);
      if (kod === 'PATIENT_RECORD_INVALID') proba.patients.find(p => p.patientId === X).snapshots[0].payload.user.weight = 37;
      else delete proba.patientRecordProof;
      const odmowa = await page.evaluate(p => window.VildaVault.mergeSyncPayload(p).then(() => null, e => e.code), proba);
      expect(odmowa).toBe(kod);
      expect(await stan(page)).toEqual(polaczone);
    }
    await zastosuj(page, dane);
    const po1 = await stan(page);
    sprawdzWersje(po1[X], [x3]);
    sprawdzWersje(po1[Y], [x1, x2, y1, y2, ym]);
    expect(po1[W]).toEqual(przed[W]);

    // Pięć faktycznych korekt podnosi rewizję, ale nie datę przypisania.
    // Nowsza treść trafia do x1 w Y, a wcześniejszy właściciel jej nie przejmuje.
    for (const m of [62, 63, 64, 65, 61]) await popraw(drugi, X, x1, [[m, 90 + m / 2]]);
    expect((await stan(drugi))[X].historia[x1].rev).toBe(5);
    for (const [od, doProfilu] of [[drugi, page], [page, drugi], [drugi, page]]) {
      await zastosuj(doProfilu, await eksport(od));
      const po2 = await stan(doProfilu);
      sprawdzWersje(po2[X], [x3]);
      sprawdzWersje(po2[Y], [x1, x2, y1, y2, ym]);
      expect(po2[Y].historia[x1].pomiary).toEqual([[61, 120.5]]);
      expect(po2[Y].historia[x1].data).toBe(przed[X].historia[x1].data);
      expect(po2[W]).toEqual(przed[W]);
    }
  });
});

async function przeslijScalenie(page, przypnij) {
  const { X, Y, Z, W, x1, x2, y1, y2 } = await przygotuj(page);
  const przed = await stan(page);
  const { ym, karta, nagrobek } = await naDrugimProfilu(page, HASLO, async drugi => {
    const ym = await scal(drugi, X, Y);
    return { ym, karta: await delta(drugi, Y), nagrobek: await delta(drugi, X, true) };
  });
  if (przypnij) await page.evaluate(({ X, x2 }) => window.VildaVault.setSnapshotPinned(X, x2, true), { X, x2 });
  expect(karta.tresc.patients.map(p => p.patientId)).toEqual([Y]);
  expect(nagrobek.tresc.patients.map(p => p.patientId)).toEqual([Y]);
  expect(nagrobek.tresc.tombstones.map(t => t.patientId)).toEqual([X]);
  // Obydwie delty zawierają kartę Y, po której X staje się pusta.
  // W obu kolejnościach X znika dokładnie raz, a ponowienie nie może
  // usunąć ani zmienić przypisania którejkolwiek wersji.
  const sprawdzKolejnosc = async (odbiorca, pierwsza, druga) => {
    for (const [pakiet, usuniete] of [[pierwsza, 1], [druga, 0]]) {
      const wynik = await przyjmij(odbiorca, pakiet);
      expect(wynik.deletedPatientCount).toBe(usuniete);
      const po = await stan(odbiorca);
      expect(po[X]).toBeUndefined();
      sprawdzWersje(po[Y], [x1, x2, y1, y2, ym]);
      expect(po[Y].historia[x2].przypieta).toBe(przypnij);
      expect(po[W]).toEqual(przed[W]);
      expect(po[Z]).toEqual(przed[Z]);
      const wKoszu = await odbiorca.evaluate(async id =>
        (await window.VildaVault.listTrashedSnapshots()).some(s => s.snapshotId === id), x2);
      expect(wKoszu).toBe(false);
    }
  };
  await naDrugimProfilu(page, HASLO, drugi => sprawdzKolejnosc(drugi, nagrobek, karta));
  await sprawdzKolejnosc(page, karta, nagrobek);
}

test('delta karty celu „Scal pacjentów”, potem osobna delta nagrobka: żadna wersja scalonej karty nie ginie (IndexedDB)', async ({ page }) => {
  await przeslijScalenie(page, false);
});

test('przypięta x2 w X, delta Y, potem delta nagrobka X z kartą Y: x2 pod Y z przypięciem; nadawca dołącza kartę celu (IndexedDB)', async ({ page }) => {
  await przeslijScalenie(page, true);
});

async function sprawdzKorekte(page, biezacy) {
  const { X, Y, Z, W, x1, x2, y1, y2, z1, z2 } = await przygotuj(page);
  const przed = await stan(page);
  const wersja = biezacy ? x2 : x1;
  const zmiana = biezacy ? [[60, 120], [66, 124]] : [[61, 120.5]];
  await naDrugimProfilu(page, HASLO, async drugi => {
    const ym = await scal(page, X, Y);
    const zm = await scal(page, Y, Z);
    const glowa = (await stan(page))[Z].historia[zm];
    expect(glowa.pomiary).toEqual([[60, 120], [66, 123], [72, 126], [78, 129], [84, 132], [90, 135]]);
    await popraw(drugi, X, wersja, zmiana);
    const wynik = await przyjmij(page, await delta(drugi, X));
    const po = await stan(page);
    expect(wynik.addedPatientCount).toBe(0);
    expect(po[X]).toBeUndefined();
    expect(po[Y]).toBeUndefined();
    sprawdzWersje(po[Z], [x1, x2, y1, y2, ym, z1, z2, zm]);
    expect(po[Z].historia[wersja].pomiary).toEqual(zmiana);
    expect(po[Z].historia[wersja].rev).toBe(2);
    expect(po[Z].historia[wersja].data).toBe(przed[X].historia[wersja].data);
    expect(po[Z].glowa).toBe(zm);
    expect(po[Z].pierwsza).toBe(zm);
    expect(po[Z].historia[zm]).toEqual(glowa);
    expect(po[W]).toEqual(przed[W]);
  });
}

test('łańcuch „Scal pacjentów” X → Y → Z, poprawka x1 w X z drugiego urządzenia: x1 pod Z z poprawką (IndexedDB)', async ({ page }) => {
  await sprawdzKorekte(page, false);
});

test('łańcuch „Scal pacjentów” X → Y → Z, poprawka bieżącego pomiaru X z drugiego urządzenia: bieżąca wersja Z = głowa scalenia (IndexedDB)', async ({ page }) => {
  await sprawdzKorekte(page, true);
});

// Uwaga recenzji gałęzi 44ba49f7 (U2): po „Scal pacjentów” X → Y integracja wysyła prawie jednocześnie dwie delty przez
// navigator.sendBeacon — kartę Y (onPatientSaved) i nagrobek X (onPatientDeleted), który od P-SYNC-WLASCICIEL niesie
// też kartę Y (Bsw_deltaNagrobka), więc ma rozmiar delty Y. Chromium ogranicza ŁĄCZNY rozmiar ciał żądań keepalive
// w locie do 64 KiB: przy delcie Y ok. 30–60 tys. znaków i serwerze odpowiadającym z opóźnieniem drugi sendBeacon
// zwraca false, a integracja wyniku nie sprawdzała — nagrobek X nie wychodził na żywo, a zapis z otwartej karty X na
// innym urządzeniu wskrzeszał duplikat. [CZERWONY na 44ba49f7: serwer dostawał 1 deltę, drugi beacon false]. Po
// poprawce odrzucona delta idzie tym samym ciałem zwykłym fetch (strona żyje — to chwila zaraz po scaleniu).
// Lokalny serwer ogłasza /events. Wyłączenie pobierania stronami wybiera bezpośrednią wysyłkę pojedynczych
// zdarzeń. Każde ma ten sam identyfikator w żądaniu i w zaszyfrowanej treści. Dane i konto są fikcyjne.
test('„Scal pacjentów” z deltą Y 30–60 tys. znaków: serwer dostaje i deltę Y, i deltę nagrobka X z kartą Y (limit sendBeacon)', async ({ page }) => {
  test.setTimeout(120_000);
  const delty = [];
  const stareZadania = [];
  await page.route(/\/__e2e_sync\//, async (r) => {
    const req = r.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/health')) return r.fulfill({ json: { status: 'ok', api: 37, sqlite: true, features: ['events', 'changes-paged'] } });
    if (path.endsWith('/delta')) stareZadania.push(path);
    if (path.endsWith('/events') && req.method() === 'POST') {
      const body = req.postDataJSON();
      delty.push({ slot: path.split('/').at(-2), body });
      const seq = delty.length;
      await new Promise(resolve => { setTimeout(resolve, 400); });
      return r.fulfill({ json: { accepted: [{ eid: body.events[0].eid, seq }], rejected: [], headSeq: seq, ts: Date.now() } });
    }
    return r.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(() => {
    window.VILDA_SYNC_WORKER_URL = `${location.origin}/__e2e_sync`;
    localStorage.setItem('vilda-sync-paged-v1', '0');
    window.__beacony = [];
    const oryg = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u, d) {
      const r = oryg(u, d);
      window.__beacony.push({ rozmiar: d && (d.size || d.length), wynik: r });
      return r;
    };
  });
  await otworzSejf(page);
  const wynik = await page.evaluate(async () => {
    const V = window.VildaVault;
    const czekaj = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const rekord = (n) => ({
      name: 'Testowy Jan',
      user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 5, height: 110, weight: 19 },
      advanced: { data: { measurements: Array.from({ length: n }, (_, i) => ({ uid: `m-${i}`, ageMonths: 12 + i, ageYears: (12 + i) / 12, height: 70 + i / 2, weight: 9 + i / 6, note: 'pomiar kontrolny fikcyjny' })) } },
    });
    const x = await V.savePatient(rekord(2), { dedup: false });
    let y = null;
    for (let i = 0; i < 14; i += 1) { y = await V.savePatient(rekord(6 + i), y ? { patientId: y.patientId, dedup: false } : { dedup: false }); await czekaj(3); }
    const dY = await V.buildPatientDelta(y.patientId);
    const { slotId } = await V.getSyncMaterial();
    // Synchronizacja włączona dopiero teraz: zapisy wyżej nie wysyłały delt.
    window.__beacony.length = 0;
    window.localStorage.setItem('vilda-sync-enabled-v1', 'true');
    await V.mergePatients(x.patientId, y.patientId);
    await czekaj(3000);
    return { X: x.patientId, Y: y.patientId, slotId, dY: dY.data.length, beacony: window.__beacony.slice() };
  });
  expect(wynik.dY, 'delta Y w paśmie 30–60 tys. znaków (poniżej limitu delty karty integracji)').toBeGreaterThan(30_000);
  expect(wynik.dY).toBeLessThanOrEqual(60_000);
  await expect.poll(() => delty.length, { timeout: 10_000 }).toBe(2);
  // Kontrola: przypadek trafia w limit (drugi beacon odrzucony) — delta doszła drogą zapasową, a nie dzięki temu, że oba beacony się zmieściły.
  expect(wynik.beacony.map((b) => b.wynik).sort(), `beacony: ${JSON.stringify(wynik.beacony)}`).toEqual([false, true]);
  // Treść obu delt: odszyfrowana na tej stronie (ten sam klucz konta).
  expect(stareZadania).toEqual([]);
  expect(delty.map(d => d.slot)).toEqual([wynik.slotId, wynik.slotId]);
  for (const d of delty) expect(d.body.events).toHaveLength(1);
  const events = delty.map(d => d.body.events[0]);
  expect(new Set(events.map(e => e.eid)).size).toBe(2);
  const ladunki = await page.evaluate(async (wiersze) => Promise.all(wiersze.map(async (event) => {
    const p = await window.VildaVault.decryptPayloadForCurrentUser(event.iv, event.data);
    return { binding: p.eventBinding, karty: (p.patients || []).map((k) => k.patientId), nagrobki: (p.tombstones || []).map((t) => t.patientId) };
  })), events);
  for (const [i, payload] of ladunki.entries()) expect(payload.binding).toMatchObject({ version: 1, epoch: 0, slotId: wynik.slotId, eid: events[i].eid });
  const nagrobek = ladunki.find((l) => l.nagrobki.includes(wynik.X));
  expect(nagrobek, `delta nagrobka X doszła do serwera (beacony: ${JSON.stringify(wynik.beacony)})`).toBeTruthy();
  expect(nagrobek.karty, 'delta nagrobka niesie kartę Y').toEqual([wynik.Y]);
  expect(ladunki.filter((l) => !l.nagrobki.length && l.karty.includes(wynik.Y)), 'delta karty Y doszła do serwera').toHaveLength(1);
});

// PR #689. Dwa dokumenty jednego profilu, dodatkowo niezależne urządzenie
// nadawcy. Bramki synchronizujemy z Web Locks, a nie z nazwą szyfratora.
async function dwieKarty(page, context) {
  const dane = await przygotuj(page);
  const { X, Y, userId } = dane;
  const przed = await stan(page);
  const { ym, ladunek } = await naDrugimProfilu(page, HASLO, async drugi => {
    const ym = await scal(drugi, X, Y);
    return { ym, ladunek: (await delta(drugi, X, true)).tresc };
  });
  expect(ladunek.tombstones.map(row => row.patientId)).toEqual([X]);
  expect(ladunek.patients.map(row => row.patientId)).toEqual([Y]);
  const b = await context.newPage();
  await otworzSejf(b, userId);
  expect(await stan(b)).toEqual(przed);
  return { ...dane, b, ym, ladunek, przed };
}

async function rozpocznijScalanie(page, ladunek, przedPrzeniesieniem) {
  // Podczas przenoszenia z X do Y najpierw wykonywany jest krok Y.
  // W drugim teście kolejna próba zdobycia blokady X lub Y zatrzyma
  // synchronizację przed fazą przeniesień, już po zwolnieniu blokady Y.
  await page.evaluate(({ dane, zatrzymaj }) => {
    const X = 'vilda-save-pat:' + dane.tombstones[0].patientId;
    const Y = 'vilda-save-pat:' + dane.patients[0].patientId;
    const locks = navigator.locks, request = locks.request.bind(locks);
    let krokY = false, gotowe;
    const punkt = new Promise(resolve => { gotowe = resolve; });
    if (zatrzymaj) {
      const pauza = new Promise(resolve => { window.__wznow = resolve; });
      locks.request = async (name, ...args) => {
        if (krokY && (name === X || name === Y)) {
          locks.request = request;
          gotowe();
          await pauza;
        }
        if (name === Y) krokY = true;
        return request(name, ...args);
      };
    }
    const opcje = zatrzymaj ? {} : { onLockWait: () => { window.__czeka = true; gotowe(); } };
    window.__sync = window.VildaVault.mergeSyncPayload(dane, opcje);
    // Odmowa lub zbyt wczesne zakończenie ma od razu trafić do testu.
    return Promise.race([punkt, window.__sync.then(() => { throw Error('Scalanie nie czekało na blokadę'); })]);
  }, { dane: ladunek, zatrzymaj: przedPrzeniesieniem });
}

test('„zabierz” czeka na poprawkę x1 w drugiej karcie (blokada X): x1 pod Y z poprawką, nic nie ginie (IndexedDB, Web Locks, dwie karty)', async ({ page, context }) => {
  test.setTimeout(90_000);
  const { b, ladunek, przed, X, x1, x2, Y, y1, y2, ym, Z, W } = await dwieKarty(page, context);
  await b.evaluate(async ({ X, x1 }) => {
    const V = window.VildaVault;
    const { payload } = (await V.getPatient(X)).snapshots.find(s => s.snapshotId === x1);
    payload.advanced.data.measurements = [{ uid: 'm-61', ageMonths: 61, ageYears: 61 / 12, height: 120.5, weight: 12 + 61 / 6 }];
    const locks = navigator.locks, request = locks.request.bind(locks);
    let gotowe;
    const punkt = new Promise(resolve => { gotowe = resolve; });
    const pauza = new Promise(resolve => { window.__wznow = resolve; });
    locks.request = (name, ...args) => {
      if (name !== 'vilda-save-pat:' + X) return request(name, ...args);
      locks.request = request;
      const wykonaj = args.pop();
      return request(name, ...args, async lock => {
        if (!lock) throw Error('Brak blokady X');
        gotowe();
        await pauza;
        return wykonaj(lock);
      });
    };
    window.__poprawka = V.updateSnapshotPayload(X, x1, payload, { preserveSavedAt: true });
    return Promise.race([punkt, window.__poprawka.then(() => { throw Error('Zapis ominął blokadę X'); })]);
  }, { X, x1 });
  try {
    expect(await page.evaluate(async id => (await navigator.locks.query()).held
      .some(lock => lock.name === 'vilda-save-pat:' + id), X)).toBe(true);
    await rozpocznijScalanie(page, ladunek, false);
    expect(await page.evaluate(() => window.__czeka)).toBe(true);
    const przeniesiona = await page.evaluate(async ({ Y, x1 }) =>
      (await window.VildaVault.getPatient(Y)).snapshots.some(s => s.snapshotId === x1), { Y, x1 });
    expect(przeniesiona, 'x1 pozostaje w X do czasu zapisu poprawki').toBe(false);
  } finally {
    await b.evaluate(async () => { window.__wznow(); await window.__poprawka; });
  }
  expect(await page.evaluate(() => window.__sync)).toMatchObject({ addedSnapshotCount: 3, deletedPatientCount: 1 });
  const po = await stan(page);
  expect(await stan(b)).toEqual(po);
  expect(po[X]).toBeUndefined();
  expect((await eksport(page)).tombstones.map(t => t.patientId)).toContain(X);
  sprawdzWersje(po[Y], [x1, x2, y1, y2, ym]);
  expect(po[Y].historia[x1].pomiary).toEqual([[61, 120.5]]);
  expect(po[Z]).toEqual(przed[Z]);
  expect(po[W]).toEqual(przed[W]);
});

test('„Scal pacjentów” Y → Z w drugiej karcie w trakcie synchronizacji z „zabierz”: x1 i x2 pod Z, nic nie ginie (IndexedDB, Web Locks, dwie karty)', async ({ page, context }) => {
  test.setTimeout(90_000);
  const { b, ladunek, przed, X, x1, x2, Y, y1, y2, ym, Z, z1, z2, W } = await dwieKarty(page, context);
  await rozpocznijScalanie(page, ladunek, true);
  let zm;
  try {
    zm = await scal(b, Y, Z);
    expect(zm).toBeTruthy();
  } finally {
    await page.evaluate(() => window.__wznow());
  }
  expect(await page.evaluate(() => window.__sync)).toMatchObject({ addedSnapshotCount: 3, deletedPatientCount: 1 });
  const po = await stan(page);
  expect(await stan(b)).toEqual(po);
  expect([po[X], po[Y]]).toEqual([undefined, undefined]);
  expect((await eksport(page)).tombstones.map(t => t.patientId)).toEqual(expect.arrayContaining([X, Y]));
  sprawdzWersje(po[Z], [x1, x2, y1, y2, ym, z1, z2, zm]);
  expect(po[Z].historia[x1].pomiary).toEqual([[60, 120]]);
  expect(po[W]).toEqual(przed[W]);
});
