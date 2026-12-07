import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { fictionalSnapshotHead, fictionalSnapshotResponse, fictionalSnapshotCommit } from '../support/fictional-snapshot.mjs';
import { expect, test } from '@playwright/test';

// P-SYNC-STRAZNIK (decyzja właściciela 2026-10-05) — wysyłka nie nadpisuje chmury bez scalenia, na prawdziwej
// przeglądarce: prawdziwy sejf, prawdziwe Web Locks w dwóch kartach, prawdziwe vilda_sync.js; serwer
// synchronizacji to atrapa (route), bo w repozytorium go nie ma.
//
// Karta A zapisuje pacjenta i sejf pyta „Ktoś inny zmienił ten rekord”; lekarz jeszcze nie odpowiedział, więc
// zapis A trzyma blokadę pacjenta. Karta B nie ma stanu synchronizacji (jak po „Zresetuj stan synchronizacji”),
// a w chmurze jest blob z dodatkowym pacjentem z innego urządzenia. Wysyłka z B trafia w gałąź 409 (slot istnieje):
//   - przed zmianą scalenie szło w catch{}, a PUT z ETagiem z /status nadpisywał chmurę — pacjent z innego
//     urządzenia znikał z chmury;
//   - teraz wysyłka najpierw pobiera i scala; scalenie czeka na blokadę, kończy się MERGE_BUSY i wysyłka się
//     przerywa bez PUT. Po odpowiedzi w A ta sama wysyłka scala i wysyła — pacjent z innego urządzenia zostaje.
//
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SyncStraznik!26aa';
const WORKER = 'https://sync.vildasync.com';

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
  await page.waitForFunction(() => typeof window.VildaVault.setSaveConflictResolver === 'function'
    && Boolean(window.VildaSync));
  await page.waitForTimeout(1200); // kaskady odtwarzania po starcie strony
}

async function pierwszaKarta(page) {
  await regulamin(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  const { userId } = await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await gotowa(page);
  return userId;
}

async function kolejnaKarta(context, userId) {
  const page = await context.newPage();
  await regulamin(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (a) => window.VildaVault.unlockUser(a.userId, a.pw), { userId, pw: HASLO });
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await gotowa(page);
  return page;
}

/* Atrapa serwera synchronizacji: slot istnieje (rejestracja → 409), blob z ETagiem, If-Match/If-None-Match. */
function atrapaSerwera() {
  const srv = { blob: null, head: null, puty: [] };
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-expose-headers': 'ETag',
  };
  srv.obsluz = async (route) => {
    const req = route.request();
    const metoda = req.method();
    if (metoda === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const url = new URL(req.url());
    const sciezka = url.pathname.replace(/^\/v1\/slots\/[^/]+\/?/, '');
    const nagl = req.headers();
    const json = (status, cialo) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(cialo) });
    const snapshot = url.pathname.match(/^\/v4\/slots\/([0-9a-f]{64})\/(snapshot(?:-commit)?)$/);
    if (snapshot) {
      if (!srv.head) srv.head = fictionalSnapshotHead(snapshot[1]);
      if (snapshot[2] === 'snapshot') return json(200, await fictionalSnapshotResponse(req.url(), srv.head).json());
      if (metoda !== 'POST') return json(405, {});
      const bytes = req.postDataBuffer(), next = fictionalSnapshotCommit(req.url(), bytes, srv.head);
      if (!next) return json(412, {});
      srv.puty.push({ poprzedni: srv.head.etag, param: url.searchParams.get('previous') });
      const status = srv.head.registered ? 200 : 201;
      srv.blob = bytes; srv.head = next;
      return json(status, { etag: next.etag });
    }
    if (sciezka === 'register') return json(409, {});
    if (sciezka === 'status') return json(200, { etag: srv.head?.etag ?? 'none', size: srv.blob ? srv.blob.length : 0 });
    if (sciezka === 'blob' && metoda === 'GET') {
      if (nagl['if-none-match'] === `"${srv.head?.etag ?? 'none'}"`) return route.fulfill({ status: 304, headers: cors });
      return route.fulfill({ status: 200, headers: { ...cors, etag: `"${srv.head?.etag ?? 'none'}"`, 'content-type': 'application/octet-stream' }, body: srv.blob });
    }
    if (sciezka.startsWith('changes')) return json(200, { deltas: [], headSeq: 0 });
    if (sciezka === 'deltas') return json(200, { deltas: [] });
    return json(200, {});
  };
  return srv;
}

const nowaKarta = (page) => page.evaluate(async () => {
  const V = window.VildaVault;
  const pomiar = (m) => ({ uid: `m-${m}`, ageMonths: m, ageYears: m / 12, height: 90 + m / 2, weight: 12 + m / 6 });
  const rekord = (wieki) => ({
    name: 'Testowy Jan',
    user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 6, ageMonths: 2, height: 127, weight: 24 },
    advanced: { data: { measurements: wieki.map(pomiar) } },
  });
  const a = await V.savePatient(rekord([60, 66]), { dedup: false });
  await new Promise((r) => { setTimeout(r, 5); });
  await V.savePatient(rekord([60, 66, 80]), { patientId: a.patientId, dedup: false });
  return a.patientId;
});

async function zapisACzekaNaPytanie(page, patientId) {
  await page.evaluate((id) => {
    const V = window.VildaVault;
    const pomiar = (m) => ({ uid: `m-${m}`, ageMonths: m, ageYears: m / 12, height: 90 + m / 2, weight: 12 + m / 6 });
    const rekord = (wieki) => ({
      name: 'Testowy Jan',
      user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 6, ageMonths: 2, height: 127, weight: 24 },
      advanced: { data: { measurements: wieki.map(pomiar) } },
    });
    window.__odpowiedz = null;
    V.setSaveConflictResolver(() => new Promise((r) => { window.__odpowiedz = r; }));
    window.__zapisA = V.savePatient(rekord([60, 66, 74]), { patientId: id, dedup: false, baselinePayload: rekord([60, 66]) });
  }, patientId);
  await page.waitForFunction(() => typeof window.__odpowiedz === 'function');
}

// Trzeci profil paruje się prawdziwym kodem tego konta, pobiera kartę A i publikuje własną pacjentkę.
async function dopiszNaInnymUrzadzeniu(browser, baseURL, page, srv, patientId) {
  const kod = await page.evaluate((pw) => window.VildaVault.exportSyncCode(pw), HASLO);
  const remote = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await remote.route(`${WORKER}/**`, srv.obsluz);
    const other = await remote.newPage();
    await regulamin(other);
    await other.goto('/index.html', { waitUntil: 'load' });
    await other.waitForFunction(() => !!window.VildaVault && !!window.VildaSync);
    await other.evaluate(({ kod, pw }) => window.VildaVault.importSyncCode(kod, pw, { label:'Inne fikcyjne urządzenie' }), { kod, pw:HASLO });
    await other.evaluate(() => window.VildaSync.syncPull());
    const przyjete = await other.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId));
    expect(przyjete).toEqual([patientId]);
    const id = await other.evaluate(async () => {
      const wpis = await window.VildaVault.savePatient({
        name:'Testowa Ewa', user:{lastName:'Testowa',firstName:'Ewa',sex:'F',age:5,height:110,weight:19},
      }, {dedup:false});
      return wpis.patientId;
    });
    expect(await other.evaluate(async () => (await window.VildaSync.syncPush()).action)).toBe('uploaded');
    return id;
  } finally { await remote.close(); }
}

const pacjenciWChmurze = (page, bajty) => page.evaluate(async (b) => {
  const { syncEncKey } = await window.VildaVault.getSyncMaterial();
  const a = new Uint8Array(b);
  const jawne = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, syncEncKey, a.slice(12));
  return JSON.parse(new TextDecoder().decode(jawne)).patients.map((x) => x.patientId);
}, bajty);

test('P-SYNC-STRAZNIK — wysyłka bez stanu slotu nie nadpisuje chmury, gdy scalenie czeka na blokadę pacjenta', async ({ browser, baseURL, page, context }) => {
  test.setTimeout(150_000);
  const srv = atrapaSerwera();
  await context.route(`${WORKER}/**`, srv.obsluz);

  const userId = await pierwszaKarta(page);
  const b = await kolejnaKarta(context, userId);
  const patientId = await nowaKarta(page);
  expect(await page.evaluate(async () => (await window.VildaSync.syncPush()).action)).toBe('registered');
  const remoteId = await dopiszNaInnymUrzadzeniu(browser, baseURL, page, srv, patientId);
  const opublikowane = [...srv.puty];
  const blobPrzed = srv.blob;
  expect(await b.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId))).toEqual([patientId]);
  await zapisACzekaNaPytanie(page, patientId);

  // Jak po „Zresetuj stan synchronizacji” w karcie, która w tej sesji już pobierała.
  await b.evaluate(async () => {
    await window.VildaSync.clearSyncState();
    window.sessionStorage.setItem('vilda-sync-pulled-v1', '1');
  });

  const pierwsza = await b.evaluate(async () => {
    try { return { wynik: await window.VildaSync.syncPush() }; } catch (e) { return { code: e.code, message: e.message }; }
  });
  expect(pierwsza.code, 'wysyłka przerwana razem ze scaleniem').toBe('MERGE_BUSY');
  expect(srv.puty, 'chmura nienadpisana').toEqual(opublikowane);
  expect(srv.blob).toEqual(blobPrzed);
  expect(await pacjenciWChmurze(b, Array.from(srv.blob)), 'pacjentka z innego urządzenia jest w chmurze')
    .toContain(remoteId);

  await page.evaluate(async () => { window.__odpowiedz('scal'); await window.__zapisA; });

  const etagScalenia = srv.head.etag;
  const druga = await b.evaluate(async () => (await window.VildaSync.syncPush()).action);
  expect(druga).toBe('uploaded');
  expect(srv.puty.slice(opublikowane.length)).toHaveLength(1);
  expect(srv.puty[opublikowane.length], 'opublikowano na podstawie ETagu scalonej treści').toEqual({
    poprzedni: etagScalenia, param: etagScalenia,
  });
  const wChmurze = await pacjenciWChmurze(b, Array.from(srv.blob));
  expect(wChmurze, 'pacjentka z innego urządzenia przetrwała').toContain(remoteId);
  expect(wChmurze, 'karta z tego konta też').toContain(patientId);
  expect(await b.evaluate(async () => (await window.VildaVault.listPatients()).length), 'scalona lokalnie').toBe(2);
});
