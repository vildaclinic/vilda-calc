import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';
import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';

// P-SYNC-MOST (decyzja właściciela 2026-10-07) — gzip przed szyfrowaniem pełnej wysyłki i czytelnik gzip,
// na prawdziwej przeglądarce: prawdziwy sejf, prawdziwe vilda_sync.js, natywne CompressionStream /
// DecompressionStream / Response; serwer synchronizacji to atrapa (route), bo w repozytorium go nie ma.
//
// W chmurze leży blob skompresowany gzipem (tak jak wyśle go nowy klient) z pacjentką z innego urządzenia.
// Karta bez lokalnego stanu potwierdza już zarejestrowany slot. Pobiera i scala blob (czytelnik gzip),
// potem publikuje scalony stan względem potwierdzonego ETag (zapis gzip z progiem 0 B w teście).
//
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SyncMost!26aa';

async function regulamin(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      // P-NOWE-URZADZENIE etap 2: atrapa zawsze zgłasza slot w chmurze, więc na „Komputerze prywatnym” po
      // zalogowaniu ruszyłoby samo pierwsze pobranie (vilda_nowe_urzadzenie.js) — równolegle z wywołaniami
      // VildaSync z testu. Synchronizacja wyłączona celowo daje stan sprzed etapu 2: okno tylko pyta, nic się nie
      // pobiera, a integracja w tle i tak nic nie robi (synchronizacja nie jest włączona, jak dotąd).
      window.localStorage.setItem('vilda-sync-enabled-v1', 'false');
    } catch (_) { /* brak storage — pomiń */ }
  });
}

async function gotowa(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(window.VildaSync));
  await page.waitForTimeout(1200); // kaskady odtwarzania po starcie strony
}

async function zasiejPacjentkeNaDrugimUrzadzeniu(browser, context, url, server) {
  const storageState = await context.storageState({ indexedDB: true });
  const device = await browser.newContext({ storageState, serviceWorkers: 'block' });
  try {
    await podlaczAtrapeDoKontekstu(device, server);
    const remote = await device.newPage();
    await regulamin(remote);
    await remote.goto(url);
    await unlockFictionalAccount(remote, HASLO);
    const seed = await remote.evaluate(async () => {
      const vault = window.VildaVault;
      const { patientId } = await vault.savePatient({
        name: 'Testowa Ewa',
        user: { lastName: 'Testowa', firstName: 'Ewa', sex: 'F', age: 8, height: 128, weight: 25 },
      }, { dedup: false });
      const payload = await vault.exportSyncPayload();
      const gz = await new Response(new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      const { syncEncKey, slotId, authToken } = await vault.getSyncMaterial();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, syncEncKey, gz);
      return { patientId, slotId, token: authToken, blob: [...iv, ...new Uint8Array(ciphertext)] };
    });
    const { etag } = await server.zasiejSlot(seed);
    return { patientId: seed.patientId, slotId: seed.slotId, etag };
  } finally {
    await device.close();
  }
}

test('P-SYNC-MOST — czytelnik i zapis gzip na prawdziwym sejfie: blob skompresowany scalony, wysyłka skompresowana', async ({ browser, page, context, baseURL }) => {
  test.setTimeout(150_000);
  const srv = utworzAtrapeWorkera({ tryb: 'v37a', eventsEnabled: true, originy: [new URL(baseURL).origin] });
  await podlaczAtrapeDoKontekstu(context, srv);

  await regulamin(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await gotowa(page);

  const patientId = await page.evaluate(async () => {
    const rekord = {
      name: 'Testowy Jan',
      user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 6, ageMonths: 2, height: 127, weight: 24 },
      advanced: { data: { measurements: [{ uid: 'm-60', ageMonths: 60, ageYears: 5, height: 120, weight: 22 }] } },
    };
    return (await window.VildaVault.savePatient(rekord, { dedup: false })).patientId;
  });

  const remote = await zasiejPacjentkeNaDrugimUrzadzeniu(browser, context, page.url(), srv);
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId))).toEqual([patientId]);

  const wynik = await page.evaluate(async () => {
    window.VILDA_SYNC_GZIP_MIN_BYTES = 0; // test: kompresja także dla małego sejfu
    await window.VildaSync.clearSyncState();
    window.sessionStorage.setItem('vilda-sync-pulled-v1', '1');
    try { return { wynik: await window.VildaSync.syncPush() }; } catch (e) { return { code: e.code, message: e.message }; }
  });
  expect(wynik.code, wynik.message).toBeUndefined();
  expect(wynik.wynik.action).toBe('uploaded');
  const writes = srv.zadania.filter(r => r.trasa === 'snapshot-commit' && r.status === 200);
  expect(writes).toHaveLength(1);
  expect(wynik.wynik.bytes, 'rozmiar wysłanego bloba w wyniku').toBe(writes[0].rozmiar);

  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => p.patientId).sort()),
    'pacjentka z bloba gzip scalona lokalnie').toEqual([patientId, remote.patientId].sort());

  expect(new URLSearchParams(writes[0].zapytanie).get('previous'), 'zapis względem ETag scalonej treści').toBe(remote.etag);
  const wChmurze = await page.evaluate(async (b) => {
    const { syncEncKey } = await window.VildaVault.getSyncMaterial();
    const a = new Uint8Array(b);
    const jawne = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, syncEncKey, a.slice(12)));
    const magic = [jawne[0], jawne[1]];
    const json = await new Response(new Blob([jawne]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return { magic, pacjenci: JSON.parse(json).patients.map((x) => x.patientId).sort() };
  }, Array.from(srv.slot(remote.slotId).blob));
  expect(wChmurze.magic, 'wysłany blob to gzip pod szyfrowaniem').toEqual([0x1f, 0x8b]);
  expect(wChmurze.pacjenci).toEqual([patientId, remote.patientId].sort());
});
