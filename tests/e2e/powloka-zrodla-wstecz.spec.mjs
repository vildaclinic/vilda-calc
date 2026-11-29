import { expect, test } from '../support/test-czas.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

// P-ZRODLA-PRZEJECIE (2026-10-06, uwaga Codex P1 do #491): źródła pacjenta w panelu DocPro nadążają za pacjentem
// przejętym z sesji karty.
//
// Panel powłoki przejmuje pacjenta wczytanego na Start w vildaPersistRestoreAll (P-POWLOKA-ID) — bez
// `vilda:patient-loaded`, które dostaje tylko ramka wczytująca. Źródła rozpoznania DS (`vilda_ds_source.js`) i danych
// okołoporodowych (`vilda_perinatal_source.js`) przeładowywały się tylko na patient-loaded oraz przy okazji
// zamknięcia panelu konta (`vilda:auth-hidden`), które powłoka robi przy przejściu z menu. Przy powrocie przyciskiem
// „Wstecz” tego zamknięcia nie ma. Zmierzone na `audyt` `db8f26c`: DocPro z A (zespół Downa, 34+2 tc, 1650 g) → Start,
// wczytanie C (bez rozpoznania i bez danych okołoporodowych) → „Wstecz”: formularz C, a `VildaPopulacjaPacjenta()` =
// 'DS' i ściąga B.64 dla C z kryterium 1 „SPEŁNIONE” (masa −3,13 SD; długość −3,48 SD; 34+2 tc) — liczby A.
// Stan trwał do przypadkowego zdarzenia synchronizacji albo przeładowania ramki.
//
// Źródło dojrzewania (`vilda_puberty_source.js`) robiło to dobrze już wcześniej — zostaje jako strażnik.
//
// Od P-POWLOKA-OBCY (2026-10-06) DocPro z formularzem A nie przejmuje C w tle: jest nieaktualny i przy „Wstecz”
// przeładowuje się (bez wpisu w historii); świeży dokument czyta źródła dla C. Stan końcowy sprawdzany jak dotąd.
//
// Dane wyłącznie fikcyjne, własne konto sejfu w efemerycznym profilu przeglądarki.
test.use({ serviceWorkers: 'block' });

async function przygotujStrone(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch { /* brak storage — pomiń */ }
    // Schowek ściągi B.64 — w każdej ramce osobno (init script działa też w ramkach powłoki).
    try {
      const writeText = (t) => { window.__schowek = t; return Promise.resolve(); };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    } catch { /* brak schowka — pomiń */ }
  });
}

const zalozPacjenta = (ctx, d) => ctx.evaluate(async (dane) => {
  const payload = {
    name: `${dane.lastName} ${dane.firstName}`,
    user: {
      lastName: dane.lastName, firstName: dane.firstName, sex: 'M',
      age: dane.age, ageMonths: 0, height: dane.height, weight: dane.weight,
    },
  };
  for (const k of ['clinical', 'perinatal', 'puberty']) if (dane[k]) payload[k] = dane[k];
  const w = await window.VildaVault.savePatient(payload, { dedup: false });
  return w.patientId;
}, d);

/* To, co w panelu czytają silnik BMI (populacja), opis pacjenta i ściąga B.64 (dane urodzeniowe) oraz panel
   dojrzewania — przez publiczne API źródeł. */
const zrodla = (ctx) => ctx.evaluate(() => {
  const id = window.sessionStorage.getItem('vildaCurrentPatientId');
  const ur = window.VildaPerinatalSource.zKartyPacjenta();
  const dojrz = window.VildaPubertySource.kontekstPacjenta(id);
  return {
    populacja: window.VildaPopulacjaPacjenta(),
    urodzenie: ur ? `${ur.weeks}+${ur.days} tc, ${ur.weight} g` : null,
    urodzenieDlaKonsumentow: Boolean(window.VildaPerinatalSource.biezace()),
    dojrzewanie: dojrz.status === 'ready' && dojrz.puberty ? dojrz.puberty.wiekStartuPokwitaniaLat : null,
  };
});

/* Klik w prawdziwy przycisk „Kopiuj ściągę B.64" (wzorzec z powloka-zmiana-pacjenta.spec.mjs); pierwsza linia
   kryterium 1 z uzasadnieniem. */
async function b64Kryterium1(ctx) {
  await ctx.evaluate(() => { window.__schowek = null; document.getElementById('copyB64ChecklistBtn').click(); });
  await ctx.waitForFunction(() => typeof window.__schowek === 'string' && window.__schowek.length > 0);
  const t = await ctx.evaluate(() => window.__schowek);
  const linie = t.split('\n');
  const i = linie.findIndex((l) => /^1\./.test(l));
  return `${linie[i]} | ${(linie[i + 1] || '').trim()}`;
}

test('powłoka: DocPro z A → Start, wczytanie C → „Wstecz” — populacja DS, dane urodzeniowe i B.64 należą do C', async ({ page }) => {
  test.setTimeout(240_000);
  await przygotujStrone(page);
  let { frame: start } = await prepareGabinet(page);

  const idA = await zalozPacjenta(start, {
    lastName: 'Testowy', firstName: 'Adam', age: 12, height: 140, weight: 40,
    clinical: { downSyndrome: true },
    perinatal: { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650, birthLengthCm: 41, birthHeadCircCm: 29 },
    puberty: { onsetAgeYears: 11 },
  });
  const idC = await zalozPacjenta(start, { lastName: 'Probny', firstName: 'Cezary', age: 12, height: 150, weight: 42 });
  await choosePatient(start, 'Adam');

  // Kontrola pozytywna: DocPro (przejście z menu) zna A — inaczej reszta testu niczego by nie dowodziła.
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaVault.isUnlocked() && Boolean(window.VildaPerinatalSource)
    && Boolean(window.VildaPubertySource) && typeof window.VildaPopulacjaPacjenta === 'function');
  await readyForPatient(docpro);
  const consent = docpro.locator('#professionalConfirmBtn');
  if (await consent.isVisible()) await consent.click();
  await expect.poll(() => zrodla(docpro), { timeout: 15000 })
    .toEqual({ populacja: 'DS', urodzenie: '34+2 tc, 1650 g', urodzenieDlaKonsumentow: true, dojrzewanie: 11 });
  // Karta SGA (pierwszeństwo przed rekordem) wypełniona z „Danych okołoporodowych” razem z dniami ciąży (P-SGA-DNI).
  expect(await b64Kryterium1(docpro)).toMatch(/SPEŁNIONE \| .*; 34\+2 tc;/);


  await menu.locator('a[href="index.html"]').click();
  start = await shellFrame(page, 'Start');
  await openPatientOverview(start, idC);

  // P-POWLOKA-OBCY (2026-10-06): DocPro w tle trzyma formularz A, więc po wczytaniu C na Start jest nieaktualny
  // i bezczynny — nie przejmuje C w odświeżaniu paneli w tle (dotąd: vildaPersistRestoreAll na ping
  // vilda:sharedLoadSeq). Pacjenta C dostaje przy pokazaniu, jako świeży dokument (location.reload()).
  await expect.poll(() => docpro.evaluate(() => window.VildaPanelPacjent.nieaktualny()), { timeout: 15000 }).toBe(true);
  await page.waitForTimeout(3000); // dłużej niż ping vilda:sharedLoadSeq i odświeżenie paneli w tle
  expect(await docpro.evaluate(() => [window._vildaCurrentPatientId, document.getElementById('lastName').value]),
    'DocPro w tle nie przejmuje C').toEqual([idA, 'Testowy']);
  await docpro.evaluate(() => { window.__e2eDokument = 'docpro-a'; });

  // Powrót przyciskiem „Wstecz” (popstate) — bez zamykania panelu konta w ramce DocPro.
  // A card opened in an iframe has its own same-document history. Go back
  // through actual browser entries, including iframe entries which dispatch
  // no popstate in the top document.
  const browserHistory = await page.context().newCDPSession(page);
  try {
    const { entries, currentIndex } = await browserHistory.send('Page.getNavigationHistory');
    const previousDocPro = entries.slice(0, currentIndex).findLastIndex(entry => new URL(entry.url).hash === '#/docpro');
    expect(previousDocPro, 'DocPro pacjenta A jest w historii przeglądarki').toBeGreaterThanOrEqual(0);
    for (let index = currentIndex - 1; index >= previousDocPro; index--) {
      await browserHistory.send('Page.navigateToHistoryEntry', { entryId: entries[index].id });
      await expect.poll(async () => (await browserHistory.send('Page.getNavigationHistory')).currentIndex)
        .toBe(index);
    }
  } finally {
    await browserHistory.detach();
  }
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/docpro');
  await expect(docpro.locator('#lastName'), 'DocPro po „Wstecz” pokazuje C').toHaveValue('Probny', { timeout: 15000 });
  expect(await docpro.evaluate(() => window.__e2eDokument || null), 'DocPro przeładowany przy pokazaniu').toBe(null);
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId)).toBe(idC);
  await page.waitForTimeout(3000); // dłużej niż odczyt rekordu z sejfu — stan ma być trwały, nie chwilowy
  await readyForPatient(docpro);
  if (await consent.isVisible()) await consent.click();
  expect(await zrodla(docpro), 'DocPro po „Wstecz”: populacja, dane urodzeniowe i dojrzewanie C')
    .toEqual({ populacja: 'OGOLNA', urodzenie: null, urodzenieDlaKonsumentow: false, dojrzewanie: null });
  const kryterium1 = await b64Kryterium1(docpro);
  expect(kryterium1, 'ściąga B.64 dla C bez danych urodzeniowych A').not.toMatch(/SPEŁNIONE|34(\+\d)? tc/);
  expect(kryterium1).toMatch(/BRAK DANYCH/);
});
