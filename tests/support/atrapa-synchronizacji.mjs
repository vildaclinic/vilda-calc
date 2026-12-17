import { fictionalSnapshotHead, fictionalSnapshotResponse } from './fictional-snapshot.mjs';
import { naDrugimProfilu, serwerSynchronizacji } from './synchronizacja-profili.mjs';
import { exposeFictionalPlan } from './fictional-pro-fixture.mjs';

// Atrapa serwera synchronizacji dla testów e2e okna „Pobierz dane z serwera” i pierwszego pobrania
// (P-NOWE-URZADZENIE, etapy 1 i 2).
//
// Serwera nie ma w repozytorium. Trasy HTTP przechwytuje Playwright, WebSocket (vilda_realtime.js łączy się,
// gdy synchronizacja jest włączona) jest zamykany — żaden test nie dotyka produkcyjnego workera. Slot, ETag
// i daty są fikcyjne. W testach samego pytania slot jest pusty. Pełne pobranie
// korzysta z tej samej atrapy workera co testy zapisu i odświeżania.

export const ADRES_SERWERA = 'https://sync.vildasync.com';
export const DATA_W_CHMURZE = '2026-10-11T08:00:00.000Z';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'access-control-expose-headers': 'ETag',
};

/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {{
 *   slotNaSerwerze?: boolean,
 *   wstrzymajBlob?: () => Promise<void>,
 *   wstrzymajStatus?: () => Promise<void>,
 * }} [opcje] Slot bez kopii (GET /blob 404, „no-remote-blob”) lub brak slotu.
 * @returns {Promise<string[]>} lista obsłużonych żądań „METODA /ścieżka” (slot zastąpiony <slot>)
 */
export async function atrapaSynchronizacji(context, opcje = {}) {
  const zadania = [];
  await context.route(`${ADRES_SERWERA}/**`, async (route) => {
    const zadanie = route.request();
    const metoda = zadanie.method();
    if (metoda === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS }).catch(() => {});
    const sciezka = new URL(zadanie.url()).pathname.replace(/slots\/[^/]+/, 'slots/<slot>');
    zadania.push(`${metoda} ${sciezka}`);
    const json = (status, cialo) => route.fulfill({
      status,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(cialo),
    }).catch(() => {});
    if (sciezka.endsWith('/snapshot') && metoda === 'GET') {
      const url = new URL(zadanie.url());
      const head = fictionalSnapshotHead(url.pathname.split('/')[3], null, { registered: opcje.slotNaSerwerze !== false });
      return json(200, await fictionalSnapshotResponse(url, head).json());
    }
    if (sciezka.endsWith('/status')) {
      if (typeof opcje.wstrzymajStatus === 'function') await opcje.wstrzymajStatus();
      return opcje.slotNaSerwerze !== false
        ? json(200, { size: 0, lastModified: DATA_W_CHMURZE })
        : json(404, {});
    }
    if (sciezka.endsWith('/entitlement')) return json(200, { plan: 'free' });
    if (sciezka.endsWith('/blob') && metoda === 'GET') {
      if (typeof opcje.wstrzymajBlob === 'function') await opcje.wstrzymajBlob();
      return json(404, {});
    }
    if (sciezka.endsWith('/register') && metoda === 'POST') return json(409, {});
    if (sciezka.endsWith('/delta')) return json(204, {});
    if (/\/changes$/.test(sciezka)) return json(200, { deltas: [], headSeq: 0 });
    return json(404, {});
  });
  await context.routeWebSocket(/vilda-sync\.maciej-4b9\.workers\.dev|sync\.vildasync\.com/, (ws) => { ws.close(); });
  return zadania;
}

/**
 * Baner zgody na analitykę (pierwsza wizyta, dół ekranu, z-index nad przypomnieniem po „Pobierz później”, pod
 * oknem pobierania) — odrzucenie, jeśli jest widoczny (wzór: chip-kopia-zapasowa.spec.mjs).
 */
export async function odrzucZgodeAnalityki(page) {
  const przycisk = page.locator('#consent-decline');
  if (await przycisk.isVisible()) await przycisk.click();
}

/** Akceptacja regulaminu przed startem strony — bez niej ekran zgody zasłania aplikację. */
export async function zaakceptujRegulamin(context) {
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
}

/**
 * Fikcyjne konto lokalne, potem przeładowanie: sesja sejfu wraca sama (tryRestoreSession), a ekran logowania jest
 * zdjęty — jak po zalogowaniu kodem QR na „Komputerze prywatnym” (nowe konto lokalne, sejf pusty, w chmurze dane).
 * Wzór: blokada-usuwania.spec.mjs (createUser odblokowuje sejf; przeładowanie odtwarza sesję).
 */
export async function zalozKontoIZaloguj(page) {
  const userId = await zalozKonto(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await czekajNaOdtworzenieSesji(page);
  return userId;
}

/** Samo założenie fikcyjnego konta: createUser odblokowuje sejf w bieżącym dokumencie (start synchronizacji rusza). */
export async function zalozKonto(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaSyncIntegration && window.VildaNoweUrzadzenie));
  return page.evaluate(async () => {
    const konto = await window.VildaVault.createUser('Haslo-Testowe-123', { iterations: 1, label: 'Fikcyjna Lekarka' });
    return konto.userId;
  });
}

/** Po przeładowaniu: sesja sejfu wraca sama — czekamy na odblokowanie i zdjęcie ekranu logowania. */
export async function czekajNaOdtworzenieSesji(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaVault.isUnlocked && window.VildaVault.isUnlocked()), null, { timeout: 20_000 });
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'), null, { timeout: 20_000 });
}

/**
 * Kopię tworzymy na drugim urządzeniu. Sejf podpisuje cały eksport, w tym
 * identyfikatory kart i wizyt. Na urządzeniu odbiorcy nie ma jeszcze żadnej karty.
 */
export async function zaszyfrowanyBlob(page, { pacjenci = 3, notatki = 2, haslo = 'Haslo-Testowe-123' } = {}) {
  return naDrugimProfilu(page, haslo, async (druga) => {
    if (notatki) await druga.evaluate(exposeFictionalPlan);
    const bajty = await druga.evaluate(async ({ pacjenci: ileP, notatki: ileN }) => {
      const V = window.VildaVault;
      for (let i = 1; i <= ileP; i += 1) {
        const firstName = i === 1 ? 'Jan' : 'Pacjent' + i;
        await V.savePatient({
          name: 'Testowy ' + firstName,
          user: { lastName: 'Testowy', firstName, sex: 'M', age: 6, ageMonths: 2, height: 127, weight: 24 },
          advanced: { data: { measurements: [{ uid: 'm-60-' + i, ageMonths: 60, ageYears: 5, height: 120, weight: 22 }] } },
        }, { dedup: false });
      }
      for (let i = 1; i <= ileN; i += 1) {
        await window.saveFictionalLibraryNote({ title: 'Fikcyjna notatka ' + i, category: 'badanie', body: 'treść testowa' });
      }
      const jawne = new TextEncoder().encode(JSON.stringify(await V.exportSyncPayload()));
      const { syncEncKey } = await V.getSyncMaterial();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const szyfr = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, syncEncKey, jawne));
      return [...iv, ...szyfr];
    }, { pacjenci, notatki });
    return Buffer.from(bajty);
  });
}

// Zanim powstanie kopia, sonda dostaje 404. Potem żądania trafiają
// do atrapy v4. Zmieniamy wyłącznie warunki sieci opisane w teście.
export async function atrapaPierwszegoPobrania(context, baseURL, opcje) {
  const serwer = await serwerSynchronizacji(context, baseURL, () => Date.parse(DATA_W_CHMURZE));
  const zadania = [];
  let gotowa = false;
  await context.route(`${ADRES_SERWERA}/**`, async (route) => {
    const req = route.request();
    const sciezka = new URL(req.url()).pathname.replace(/slots\/[^/]+/, 'slots/<slot>');
    const metoda = req.method();
    if (metoda === 'OPTIONS') return route.fallback();
    zadania.push(`${metoda} ${sciezka}`);
    if (metoda === 'GET' && sciezka.endsWith('/status') && !gotowa) {
      return route.fulfill({ status: 404, headers: CORS, json: {} });
    }
    if (metoda === 'GET' && sciezka.endsWith('/blob')) {
      if (opcje.wstrzymajBlob) await opcje.wstrzymajBlob();
      if (opcje.statusBloba) return route.fulfill({ status: opcje.statusBloba, headers: CORS, json: {} });
    }
    return route.fallback();
  });
  async function udostepnijKopie(page, dane) {
    const konto = await page.evaluate(async () => {
      const { slotId, authToken: token } = await window.VildaVault.getSyncMaterial();
      return { slotId, token };
    });
    await serwer.zasiejSlot({ ...konto, blob: await zaszyfrowanyBlob(page, dane) });
    gotowa = true;
  }
  return { zadania, udostepnijKopie };
}
