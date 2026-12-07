import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';

// P-SYNC-STRONY-DOMYSLNIE: prywatny profil Chromium z fikcyjnym kontem i 250 notatkami w dzienniku.
// Pierwszy zapis potwierdza pełną kopię. Wiersz rozruchowy pochodzi z tego samego dziennika co dwie dalsze strony.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SyncStrony!26bb';
const HEAD = 251;

async function kursor(page, slot) {
  return page.evaluate(id => window.VildaSync.getChangesCursor(id), slot);
}

function zadania(srv, od) {
  return srv.zadania.slice(od).filter(z => z.metoda === 'GET' && ['changes', 'health'].includes(z.trasa))
    .map(z => `${z.trasa}${z.zapytanie} ${z.naglowki.autoryzacja}`);
}

function pobierz(page) {
  return page.evaluate(() => window.VildaSync.syncPull({ czekajNaDrenaz: true }));
}

async function tresci(page) {
  return page.evaluate(async () => (await window.VildaVault.listNotes()).map(row => row.body).sort());
}

function oczekiwane(doSeq) {
  return Array.from({ length: doSeq }, (_, i) => `Fikcyjna treść ${i + 1}`).sort();
}

async function przygotuj(page, context, flaga) {
  const srv = utworzAtrapeWorkera({ tryb: 'v37a', originy: [new URL(test.info().project.use.baseURL).origin], zegar: Date.now });
  await podlaczAtrapeDoKontekstu(context, srv);
  await page.addInitScript(f => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    // Pobrania wywołuje test. Zwykła biblioteka i trwały kursor pozostają własnością sesji sejfu.
    localStorage.setItem('vilda-sync-enabled-v1', 'false');
    if (f !== null) localStorage.setItem('vilda-sync-paged-v1', f);
  }, flaga);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(pw => window.VildaVault.createUser(pw, { label: 'Fikcyjny profil', iterations: 10000 }), HASLO);
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaSync?.getDrainStatus);
  const { slotId, wiersze, push } = await page.evaluate(async head => {
    const v = window.VildaVault, log = v._eventLog;
    await v.savePatient({
      name: 'Testowy Jan',
      user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 6, height: 127, weight: 24 },
    }, { dedup: false });
    const push = (await window.VildaSync.syncPush()).action;
    const { slotId } = await v.getSyncMaterial();
    const wiersze = [];
    for (let seq = 1; seq <= head + 1; seq++) {
      const id = crypto.randomUUID(), eid = crypto.randomUUID();
      const atISO = new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString();
      const note = { id, title: `Fikcyjna notatka ${seq}`, body: `Fikcyjna treść ${seq}`, category: 'inne', createdAtISO: atISO, updatedAtISO: atISO };
      const event = { schemaVersion: 2, event: { kind: 'note', key: id, atISO, dev: null, full: null }, notes: [note] };
      const { env } = await log.encryptEvent(event, { version: 1, slotId, epoch: 0, eid });
      wiersze.push({ src: 'ev', eid, payload: env });
    }
    return { slotId, wiersze, push };
  }, HEAD);
  expect(push).toBe('registered');
  expect(new Set(wiersze.map(r => r.eid)).size).toBe(HEAD + 1);
  expect(await tresci(page)).toEqual([]);
  expect(srv.dopisz(wiersze[0]).seq).toBe(1);
  await pobierz(page);
  await expect.poll(() => kursor(page, slotId)).toBe(1);
  expect(await tresci(page)).toEqual(oczekiwane(1));
  expect(srv.zadania.filter(z => z.trasa === 'snapshot').at(-1)).toMatchObject({ status: 200, naglowki: { autoryzacja: 'bearer' } });
  const od = srv.zadania.length;
  for (const w of wiersze.slice(1, HEAD)) srv.dopisz(w);
  return { srv, slotId, od, zaLuka: wiersze[HEAD] };
}

test('E2-PR1b: bez klucza vilda-sync-paged-v1 — health bez tokenu, dwie strony i 250 zastosowanych notatek; luka zatrzymuje kursor', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { srv, slotId, od, zaLuka } = await przygotuj(page, context, null);
  // Ten przypadek dotyczy dwóch stron przed upływem budżetu 20 s. D27/D27b sprawdzają jego wyczerpanie.
  // Stały Date zostawia rzeczywiste zegary sieci, IndexedDB i Web Crypto również na obciążonym runnerze.
  await page.clock.setFixedTime(new Date());
  const w = await pobierz(page);
  expect(w.action).toBe('up-to-date');
  expect(zadania(srv, od)).toEqual([
    'health brak',
    'changes?since=1&limit=200 bearer',
    'changes?since=201&limit=200 bearer',
  ]);
  expect(w.drain).toMatchObject({
    tryb: 'strony', stop: 'head', od: 1, do: HEAD, stron: 2,
    wierszy: 250, zastosowane: 250, zaslepki: 0, headSeq: HEAD,
  });
  expect(await kursor(page, slotId)).toBe(HEAD);
  expect(await tresci(page)).toEqual(oczekiwane(HEAD));
  expect(await page.evaluate(id => window.VildaSync.getDrainStatus(id), slotId)).toMatchObject({ tryb: 'strony', stop: 'head', trwa: false });
  expect(await page.evaluate(() => window.VildaSync.isPagedActive())).toBe(true);

  expect(srv.dopiszZaslepke().seq).toBe(HEAD + 1);
  expect(srv.dopisz(zaLuka).seq).toBe(HEAD + 2);
  const luka = await pobierz(page);
  expect(luka.drain).toMatchObject({ stop: 'zaslepka', od: HEAD, do: HEAD, zaslepki: 1, zastosowane: 0 });
  expect(await kursor(page, slotId)).toBe(HEAD);
  expect(await tresci(page)).toEqual(oczekiwane(HEAD));
});

test("E2-PR1b: vilda-sync-paged-v1 = '0' — jedno żądanie z identyfikatorami, bez health; następne pobranie kończy zaległości", async ({ page, context }) => {
  test.setTimeout(180_000);
  const { srv, slotId, od } = await przygotuj(page, context, '0');
  const w = await pobierz(page);
  expect(w.action).toBe('up-to-date');
  expect(w.drain).toBeNull();
  await expect.poll(() => kursor(page, slotId), { timeout: 90_000 }).toBe(201);
  expect(zadania(srv, od)).toEqual(['changes?since=1&limit=200 bearer']);
  expect(await tresci(page)).toEqual(oczekiwane(201));
  expect(await page.evaluate(id => window.VildaSync.getDrainStatus(id), slotId)).toBeNull();
  expect(await page.evaluate(() => window.VildaSync.isPagedActive())).toBe(false);
  await pobierz(page);
  await expect.poll(() => kursor(page, slotId), { timeout: 90_000 }).toBe(HEAD);
  expect(zadania(srv, od)).toEqual(['changes?since=1&limit=200 bearer', 'changes?since=201&limit=200 bearer']);
  expect(await tresci(page)).toEqual(oczekiwane(HEAD));
});
