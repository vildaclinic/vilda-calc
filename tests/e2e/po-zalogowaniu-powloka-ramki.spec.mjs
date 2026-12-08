import { expect, test } from '@playwright/test';
import {
  createFictionalVault, FICTIONAL_VAULT_PASSWORD, fictionalPatient, loadPatient, readyForPatient, shellFrame,
} from '../support/centile-live-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { exposeFictionalPlan, prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';

// Ramki powłoki (app.html) po #1217 — PRAWDZIWA powłoka, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. F5 powłoki zaczyna nowy dokument ZABLOKOWANY
// i bez pacjenta; po zalogowaniu lekarza powłoka odtwarza pracę karty, a każda ramka dostaje jedno powiadomienie
// vilda:tab-work-restored, gdy dołączy do zalogowanej sesji. Ten plik przypina zachowanie z audyt w trzech drogach,
// w których ramka dołącza w trakcie własnego startu:
//
//   1. Start: powłoka loguje się, zanim ramka Start wykona swoje późniejsze skrypty (wolne łącze; tu: wstrzymany
//      vilda_home_encounter.js). Na audyt formularz ramki odtwarza się po jej skryptach startowych
//      (DOMContentLoaded), więc moduły wizyty i Gabinetu dostają vilda:main-session-restored, a Gabinet otwiera
//      pacjenta karty. Gdy odtworzenie szło od razu, przed tymi skryptami, Gabinet zostawał na „Rozpocznij pracę”.
//   2. DocPro otwarte po zalogowaniu: ramka dołącza do sesji z opóźnieniem (tu: wstrzymane odtworzenie sesji
//      ramki), a w tym czasie próbuje zapisać własny układ kart, zanim formularz ma dane z sesji. Ten własny zapis
//      nie jest pracą do wznowienia: karta SGA ma ocenę urodzeniową z sesji głównej, jak na audyt. Gdy powiadomienie
//      odtwarzało ten zapis, karta SGA traciła ocenę.
//   3. DocPro w powłoce przy F5: ramka startuje zablokowana razem z powłoką i dołącza do sesji z opóźnieniem po
//      zalogowaniu. Do tej chwili nie publikuje swojego stanu bez pacjenta, więc kopia wspólna karty zachowuje bazę
//      porównania wczytanej wizyty, a wynik ma „Automatyczną analizę trajektorii”, jak na audyt. Gdy ramka zapisywała
//      kopię wspólną przed dołączeniem, baza znikała, a wynik tracił analizę trajektorii.
//
// Żadna z dróg niczego nie zapisuje w sejfie, nie oznacza danych jako zmienionych i nie otwiera okien.
test.beforeEach(prepareFictionalPlan);
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(240_000);

const ZABLOKOWANY_MS = 4000;
const PERINATAL = { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650,
  birthLengthCm: 41, birthHeadCircCm: 29, gravidity: 2, parity: 1, retainedMetadata: 'fictional-retained' };

// Wstrzymanie pobrania skryptu wyłącznie w ramce (nie w samej powłoce).
async function wstrzymajWRamce(page, wzorzec) {
  let zwolnij;
  const brama = new Promise(resolve => { zwolnij = resolve; });
  let wstrzymano = false;
  await page.route(wzorzec, async route => {
    if (route.request().frame().parentFrame()) { wstrzymano = true; await brama; }
    await route.fallback();
  });
  return { zwolnij: () => zwolnij(), wstrzymano: () => wstrzymano };
}

function ramka(page, sciezka) {
  return page.frames().find(frame => frame.parentFrame() && new URL(frame.url()).pathname === sciezka) || null;
}

// Fikcyjny plan PRO w każdym dokumencie od startu modułu dostępu, także w ramce wczytanej po F5 powłoki
// (jak w centile-live-reveal.spec.mjs): Gabinet ramki Start działa od początku, tak jak u lekarza z PRO.
async function fikcyjnyPlanOdStartu(page) {
  await page.route(/\/vilda_pro_access\.js(?:\?|$)/u, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\n;(${exposeFictionalPlan.toString()})();\n;(${function () {
      const grant = () => {
        window.useFictionalPlan(window.VildaProAccess);
        window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
      };
      document.addEventListener('vilda:session-changed', grant);
      grant();
    }.toString()})();` });
  });
}

async function dolaczylaDoSesji(page, sciezka, userId) {
  await expect.poll(async () => {
    try { return await ramka(page, sciezka)?.evaluate(() => window.VildaVault?.getCurrentUser()?.userId ?? null); }
    catch { return null; }
  }, { timeout: 60_000 }).toBe(userId);
}

test('Start w powłoce: logowanie przed późniejszymi skryptami ramki — Gabinet otwiera pacjenta karty z odtworzonym pomiarem, jak na audyt', async ({ page }) => {
  const okna = [];
  page.on('dialog', dialog => {
    okna.push(`${dialog.type()}:${dialog.message()}`);
    // Pytanie przy opuszczaniu strony z niezapisanym pomiarem przepuszczamy, żeby F5 doszło do skutku (jak na audyt).
    (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()).catch(() => {});
  });
  await fikcyjnyPlanOdStartu(page);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const userId = await start.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await loadPatient(start, ids.a, 'new');
  await start.locator('#height').fill('159');
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await expect.poll(() => start.evaluate(() => window.vildaSession.saveNow({ force: true }))).toBe(true);
  await start.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  const zapisy = await start.evaluate(id => window.VildaVault.getPatient(id).then(record => record.snapshotCount), ids.a);

  const brama = await wstrzymajWRamce(page, /\/vilda_home_encounter\.js(?:\?|$)/u);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'commit' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  });
  // Ramka Start dołączyła do zalogowanej sesji, a jej skrypty od vilda_home_encounter.js czekają.
  await dolaczylaDoSesji(page, '/index.html', userId);
  expect(brama.wstrzymano(), 'scenariusz rzeczywiście wstrzymał późniejszy skrypt ramki').toBe(true);
  await page.waitForTimeout(1500);
  expect(await ramka(page, '/index.html').evaluate(() => Boolean(window.VildaHomeEncounter || window.VildaHomeGabinet))).toBe(false);
  okna.length = 0;
  brama.zwolnij();

  const owner = await shellFrame(page, 'Start');
  await expect(owner.locator('#vhomeGabinetHeader')).toContainText('Antoni', { timeout: 30_000 });
  await expect(owner.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'overview');
  await showRestoredAnalysis(owner);
  await expect(owner.locator('#height')).toHaveValue('159');
  await expect(owner.locator('#weight')).toHaveValue('47');
  expect(await owner.evaluate(() => [sessionStorage.getItem('vildaCurrentPatientId'), sessionStorage.getItem('vildaLoadChoiceV1')]))
    .toEqual([ids.a, 'new']);
  // Odtworzenie niczego nie zapisało w sejfie.
  expect(await owner.evaluate(id => window.VildaVault.getPatient(id).then(record => record.snapshotCount), ids.a)).toBe(zapisy);
  expect(okna).toEqual([]);
});

// Ramka DocPro w testach poniżej: najbliższe odtworzenie sesji ramki (tryRestoreSession) po ustawieniu
// __e2eDocproJoinHoldMs czeka zadany czas, a licznik notuje próby zapisu układu kart przed dołączeniem
// do sesji. Bez znacznika ramka działa bez zmian; kod produkcyjny nie jest zmieniany.
function wstrzymajDolaczenieDocPro() {
  if (location.pathname !== '/docpro.html') return;
  window.__e2eDocproZapisyPrzedSesja = 0;
  let api;
  Object.defineProperty(window, 'VildaVault', {
    configurable: true,
    get() { return api; },
    set(value) {
      api = { ...value, tryRestoreSession(...args) {
        const ms = Number(sessionStorage.getItem('__e2eDocproJoinHoldMs') || 0);
        if (!ms) return value.tryRestoreSession.apply(value, args);
        sessionStorage.removeItem('__e2eDocproJoinHoldMs');
        window.__e2eDocproJoinHeld = true;
        return new Promise(resolve => { setTimeout(resolve, ms); }).then(() => value.tryRestoreSession.apply(value, args));
      } };
    },
  });
  document.addEventListener('DOMContentLoaded', () => {
    const persistence = window.VildaPersistence, write = persistence?.writeDocproUi;
    if (typeof write !== 'function') return;
    Object.defineProperty(window, 'VildaPersistence', { configurable: true, value: { ...persistence, writeDocproUi(...args) {
      if (!window.VildaVault?.isUnlocked()) window.__e2eDocproZapisyPrzedSesja++;
      return write.apply(this, args);
    } } });
  }, { once: true, capture: true });
}

async function wstrzymujDolaczenieDocPro(page) {
  await page.route(/\/vilda_vault\.js(?:\?|$)/u, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `;(${wstrzymajDolaczenieDocPro.toString()})();\n${await response.text()}` });
  });
}

test('DocPro otwarte po zalogowaniu: ramka dołącza z opóźnieniem — karta SGA zachowuje ocenę urodzeniową z sesji, jak na audyt', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.fallback() : route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: { ...fictionalPatient(), perinatal: PERINATAL }, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await loadPatient(frame, ids.a, 'restore');
  await frame.waitForFunction(() => !window.__vildaPersistRestoring && !window.VildaDataImportExport.isMainSessionRestorePending()
    && window.VildaPerinatalSource.zKartyPacjenta()?.weight === '1650');
  // Ocena urodzeniowa z jawnego zapisu okna „Dane okołoporodowe” (trzy źródła).
  await frame.locator('#vhomePerinatalButton').click();
  const dialog = frame.getByRole('dialog', { name: 'Dane okołoporodowe', exact: true });
  await expect(dialog).toBeVisible();
  for (const source of ['intergrowth', 'malewski']) await dialog.locator(`[data-home-birth-source][value="${source}"]`).check();
  await expect(dialog.locator('.sga-birth-compare-table')).toHaveCount(4);
  await dialog.locator('[data-home-birth-field="weight"]').fill('1700');
  await dialog.getByRole('button', { name: 'Zapisz dane i zamknij', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readMainSession()?.birth?.weight)).toBe('1700');
  const oczekiwana = await frame.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly().birth.assessment);
  expect(oczekiwana.requestedSourceKeys).toEqual(['niklasson', 'intergrowth', 'malewski']);

  await wstrzymujDolaczenieDocPro(page);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  });
  const main = await shellFrame(page);
  await readyForPatient(main);
  await expect.poll(() => main.evaluate(() => window.vildaBirthData?.assessment)).toEqual(oczekiwana);

  await page.evaluate(() => sessionStorage.setItem('__e2eDocproJoinHoldMs', '4000'));
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  expect(await docpro.evaluate(() => window.__e2eDocproJoinHeld), 'ramka dołączyła do sesji z opóźnieniem').toBe(true);
  expect(await docpro.evaluate(() => window.__e2eDocproZapisyPrzedSesja), 'ramka próbowała zapisać układ kart przed dołączeniem do sesji')
    .toBeGreaterThan(0);
  await expect.poll(() => docpro.evaluate(() => window.vildaSgaBirthPersistApi?.captureStateReadOnly().assessment), { timeout: 15_000 })
    .toEqual(oczekiwana);
  // Stan stały: późniejsze przebiegi odtwarzania układu nie zabierają oceny.
  await docpro.waitForTimeout(3000);
  expect(await docpro.evaluate(() => window.vildaSgaBirthPersistApi.captureStateReadOnly().assessment)).toEqual(oczekiwana);
  expect(await docpro.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
});

test('DocPro w powłoce: F5, zalogowanie, ramka dołącza z opóźnieniem — kopia wspólna karty zachowuje bazę porównania i wraca analiza trajektorii, jak na audyt', async ({ page }) => {
  await fikcyjnyPlanOdStartu(page);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const userId = await start.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  let docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdz = docpro.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  await loadPatient(docpro, ids.a, 'new');
  await docpro.locator('#height').fill('159');
  await docpro.locator('#weight').fill('47');
  await docpro.locator('#weight').blur();
  await expect.poll(() => docpro.evaluate(() => window.vildaSession.saveNow({ force: true }))).toBe(true);
  await docpro.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  const bazaWKopii = frame => frame.evaluate(() => window.VildaPersistence.readShared({ ensurePersist: false })
    ?._vildaPersist?.globals?.loadedComparisonData?.visit?.patientId ?? null);
  expect(await bazaWKopii(docpro), 'kopia wspólna karty ma bazę porównania wczytanej wizyty').toBe(ids.a);
  const trajektoria = frame => frame.evaluate(() => {
    window.vildaSession.restore();
    return Boolean(document.querySelector('#advResults .vtap-main'));
  });
  await expect.poll(() => trajektoria(docpro), { message: 'przed F5: „Automatyczna analiza trajektorii”' }).toBe(true);

  await wstrzymujDolaczenieDocPro(page);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    // Ramka DocPro wystartowała zablokowana; po zalogowaniu powłoki dołączy do sesji 4 s później.
    await page.evaluate(() => sessionStorage.setItem('__e2eDocproJoinHoldMs', '4000'));
  });
  docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(id => window.VildaVault?.isUnlocked() && window.VildaVault.isUnlockSettled?.() !== false
    && sessionStorage.getItem('vildaCurrentPatientId') === id && !window.__vildaPersistRestoring
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.() && !document.documentElement.classList.contains('vilda-auth-locked'), ids.a);
  expect(await docpro.evaluate(() => window.__e2eDocproJoinHeld), 'ramka dołączyła do sesji z opóźnieniem').toBe(true);
  await expect(docpro.locator('#height')).toHaveValue('159');
  await expect(docpro.locator('#weight')).toHaveValue('47');
  expect(await bazaWKopii(docpro), 'po dołączeniu ramki kopia wspólna nadal ma bazę porównania').toBe(ids.a);
  await expect.poll(() => docpro.evaluate(() => window.lastLoadedData?.visit?.patientId ?? null)).toBe(ids.a);
  // Jawne odtworzenie tej samej sesji (jak w startup-restore-batching.spec.mjs) rysuje wynik z analizą trajektorii.
  await expect.poll(() => trajektoria(docpro), { message: 'po F5: „Automatyczna analiza trajektorii”' }).toBe(true);
  expect(await page.evaluate(() => window.VildaVault.getCurrentUser()?.userId)).toBe(userId);
});
