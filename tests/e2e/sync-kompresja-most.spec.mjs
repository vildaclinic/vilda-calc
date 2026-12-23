import { expect, test } from '@playwright/test';
import { naDrugimProfilu, serwerSynchronizacji } from '../support/synchronizacja-profili.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// P-SYNC-MOST (decyzja właściciela 2026-10-07) — gzip przed szyfrowaniem pełnej wysyłki i czytelnik gzip,
// na prawdziwej przeglądarce: prawdziwy sejf, prawdziwe vilda_sync.js, natywne CompressionStream /
// DecompressionStream / Response; serwer synchronizacji to atrapa (route), bo w repozytorium go nie ma.
//
// W chmurze leży blob skompresowany gzipem (tak jak wyśle go nowy klient) z pacjentką z innego urządzenia.
// Karta nie ma stanu slotu. Klient potwierdza wersję, pobiera i scala blob (czytelnik gzip),
// potem wysyła scalony stan (zapis gzip — próg obniżony do 0 B na potrzeby testu, w produkcji 4 MiB).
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
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => Boolean(window.VildaSync));
  await page.waitForTimeout(1200); // kaskady odtwarzania po starcie strony
}

test('P-SYNC-MOST — czytelnik i zapis gzip na prawdziwym sejfie: blob skompresowany scalony, wysyłka skompresowana', async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const srv = await serwerSynchronizacji(context, baseURL);

  await regulamin(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);

  const patientId = await page.evaluate(async () => {
    const rekord = {
      name: 'Testowy Jan',
      user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 6, ageMonths: 2, height: 127, weight: 24 },
      advanced: { data: { measurements: [{ uid: 'm-60', ageMonths: 60, ageYears: 5, height: 120, weight: 22 }] } },
    };
    return (await window.VildaVault.savePatient(rekord, { dedup: false })).patientId;
  });

  // Blob „w chmurze”: stan konta + pacjentka z innego urządzenia, gzip, potem AES-GCM kluczem synchronizacji.
  const { pacjentka, bajty, slotId, token } = await naDrugimProfilu(page, HASLO, (druga) => druga.evaluate(async () => {
    const V = window.VildaVault;
    const { patientId: pacjentka } = await V.savePatient({
      name: 'Testowa Ewa',
      user: { lastName: 'Testowa', firstName: 'Ewa', sex: 'F', age: 6, ageMonths: 2, height: 127, weight: 24 },
    }, { dedup: false });
    const p = await V.exportSyncPayload();
    const jawne = new TextEncoder().encode(JSON.stringify(p));
    const gz = new Uint8Array(await new Response(new Blob([jawne]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const { slotId, authToken: token, syncEncKey } = await V.getSyncMaterial();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, syncEncKey, gz));
    return { pacjentka, bajty: [...iv, ...ct], slotId, token };
  }));
  const { etag } = await srv.zasiejSlot({ slotId, token, blob: bajty });
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => p.patientId))).toEqual([patientId]);
  const start = srv.zadania.length;

  const wynik = await page.evaluate(async () => {
    window.VILDA_SYNC_GZIP_MIN_BYTES = 0; // test: kompresja także dla małego sejfu
    await window.VildaSync.clearSyncState();
    window.sessionStorage.setItem('vilda-sync-pulled-v1', '1');
    try { return { wynik: await window.VildaSync.syncPush() }; } catch (e) { return { code: e.code, message: e.message }; }
  });
  expect(wynik.code, wynik.message).toBeUndefined();
  expect(wynik.wynik.action).toBe('uploaded');
  const zadania = srv.zadania.slice(start);
  const zapisy = zadania.filter((z) => z.trasa === 'snapshot-commit');
  expect(zapisy).toHaveLength(1);
  expect(zapisy[0]).toMatchObject({ metoda: 'POST', status: 200 });
  expect(wynik.wynik.bytes, 'rozmiar wysłanego bloba w wyniku').toBe(zapisy[0].rozmiar);
  expect(new URLSearchParams(zapisy[0].zapytanie).get('previous'), 'ETag scalonej treści').toBe(etag);
  const odczyty = zadania.filter((z) => z.trasa === 'blob');
  expect(odczyty).toHaveLength(1);
  expect(odczyty[0].nr).toBeLessThan(zapisy[0].nr);
  expect(zadania.some((z) => z.trasa === 'snapshot' && z.status === 200 && z.nr < odczyty[0].nr)).toBe(true);

  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => p.patientId).sort()),
    'pacjentka z bloba gzip scalona lokalnie').toEqual([patientId, pacjentka].sort());

  const wChmurze = await page.evaluate(async (b) => {
    const { syncEncKey } = await window.VildaVault.getSyncMaterial();
    const a = new Uint8Array(b);
    const jawne = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, syncEncKey, a.slice(12)));
    const magic = [jawne[0], jawne[1]];
    const json = await new Response(new Blob([jawne]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return { magic, pacjenci: JSON.parse(json).patients.map((x) => x.patientId).sort() };
  }, Array.from(srv.slot(slotId).blob));
  expect(wChmurze.magic, 'wysłany blob to gzip pod szyfrowaniem').toEqual([0x1f, 0x8b]);
  expect(wChmurze.pacjenci).toEqual([patientId, pacjentka].sort());
});
