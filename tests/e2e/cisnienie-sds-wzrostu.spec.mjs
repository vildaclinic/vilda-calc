import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// P-RR-CDC (decyzja właściciela 2026-12-30) zmienia zasadę P-SDS-4. Normy ciśnienia NHBPEP wymagają SDS wzrostu z siatek
// CDC 2000, dla których powstał ich model. Siatka wybrana do oceny wzrastania i rozpoznany zespół Downa nie mają już wpływu
// na centyl ciśnienia, a hSDS na karcie zostaje z siatki aplikacji. Osoby w teście są fikcyjne.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-11-24T10:00:00Z' });
test.setTimeout(180_000);

const DANE = { ageYears: 10, sex: 'F', heightCm: 132, sbp: 116, dbp: 65 };
const CENTYL_CDC = 93.4085; // osobny program: plik statage.csv i współczynniki tabeli B-1 raportu
const ZRODLA = ['sourceOlaf', 'sourceWho', 'sourcePalczewska'];

const ustaw = (okno, id, value) => okno.evaluate(([i, v]) => {
  const el = document.getElementById(i);
  el.disabled = false;
  if (typeof v === 'boolean') el.checked = v; else el.value = v;
  for (const typ of ['input', 'change']) el.dispatchEvent(new Event(typ, { bubbles: true }));
}, [id, value]);

const policz = (okno) => okno.evaluate((dane) => {
  const api = window.bpModuleApi, k = window.calcPercentileStats(dane.heightCm, dane.sex, dane.ageYears, 'HT');
  const nhbpep = { ...dane, datasetChoice: 'NHBPEP' };
  const podglad = api.buildPressurePreview({ ...api.readPreviewContext(), sbpRaw: '116', dbpRaw: '65', reference: 'NHBPEP' });
  const ekran = document.createElement('div');
  ekran.innerHTML = podglad.html;
  return {
    siatka: k.siatka, karta: k.sd,
    nhbpep: [api.computePediatricBp(nhbpep), api.getPediatricBpReference(nhbpep), ekran.textContent],
    ekran: document.getElementById('bpResult').textContent,
    globalne: [window.percSbp, window.percDbp, window.zSbp, window.zDbp],
    olaf: api.computePediatricBp({ ...dane, datasetChoice: 'OLAF' }).percSbp,
  };
}, DANE);

/** Wynik NHBPEP przy kolejnych siatkach aplikacji; `siatki` to siatka, z której karta bierze wtedy hSDS. */
async function przezSiatki(okno, siatki) {
  await ustaw(okno, 'bpSystolic', '116');
  await ustaw(okno, 'bpDiastolic', '65');
  // Pierwsza zmiana przełącznika tylko oznacza wybór ręczny (dotychczasowe zachowanie), druga wybiera NHBPEP.
  await ustaw(okno, 'bpDataToggle', true);
  await ustaw(okno, 'bpDataToggle', true);
  const wyniki = [];
  for (const id of ZRODLA.slice(0, siatki.length)) {
    await ustaw(okno, id, true);
    await expect(okno.locator('#bpResult')).toContainText('Ciśnienie skurczowe: 116 mm Hg – 93. centyl');
    await expect(okno.locator('#bpResult')).toContainText('siatki CDC 2000');
    wyniki.push(await policz(okno));
  }
  expect(wyniki.map((w) => w.siatka)).toEqual(siatki);
  for (const w of wyniki) {
    expect(w.nhbpep[0].percSbp).toBeCloseTo(CENTYL_CDC, 3);
    expect(w.nhbpep).toEqual(wyniki[0].nhbpep);
    expect(w.globalne).toEqual(wyniki[0].globalne);
    expect(w.ekran).toBe(wyniki[0].ekran);
    expect(w.olaf).toBe(wyniki[0].olaf);
  }
  return wyniki;
}

// Palczewska jest dostępna w interfejsie tylko w PRO; sprawdza ją drugi test.
test('bez wczytanego pacjenta: przełączanie siatek zmienia hSDS karty, a nie centyl ciśnienia NHBPEP', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaSdsWzrostu) && typeof window.calcPercentileStats === 'function'
    && typeof window.bpModuleApi?.computePediatricBp === 'function');
  for (const [id, v] of [['sex', 'F'], ['age', '10'], ['ageMonths', '0'], ['height', '132']]) await ustaw(page, id, v);
  const wyniki = await przezSiatki(page, ['OLAF', 'WHO']);
  expect(Math.abs(wyniki[0].karta - wyniki[1].karta)).toBeGreaterThan(0.01);
  // Młodsze niż 7 lat: zawsze NHBPEP, także bez przełącznika.
  for (const [id, v] of [['sex', 'M'], ['age', '5'], ['height', '100'], ['bpSystolic', '106'], ['bpDiastolic', '64']]) await ustaw(page, id, v);
  for (const id of ZRODLA.slice(0, 2)) {
    await ustaw(page, id, true);
    await expect(page.locator('#bpResult')).toContainText('Ciśnienie skurczowe: 106 mm Hg – 94. centyl');
    await expect(page.locator('#bpResult')).toContainText('Ciśnienie wysokie prawidłowe');
  }
});

async function bezSieci(page) {
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
}

const pacjentka = (firstName, clinical, user = {}) => {
  const name = `Fikcyjna ${firstName}`;
  return { version: 1, name, user: { lastName: 'Fikcyjna', firstName, sex: 'F', age: 10, ageMonths: 0, height: 132, weight: 35,
    dobISO: '2016-11-24', measuredAtISO: '2026-11-24', ...user }, zscore: { resultsMode: true, dataSource: 'OLAF' }, ...(clinical && { clinical }) };
};
const DOWN = { growthReferenceIcd10: 'Q90.9' };
const populacja = (okno) => okno.evaluate(() => window.VildaPopulacjaPacjenta());

/** „Leczenie nadciśnienia” na samodzielnym docpro.html z wczytaną pacjentką. */
async function docproNadcisnienie(page, sbp, dbp) {
  await page.goto('/docpro.html');
  await readyForPatient(page);
  await page.locator('#professionalConfirmBtn').click();
  return async () => {
    await page.locator('#toggleHypertensionTherapy').click();
    await page.locator('#htnSbp').fill(sbp);
    await page.locator('#htnDbp').fill(dbp);
    return page.locator('#htnResult');
  };
}

test('zespół Downa: Start i DocPro liczą ciśnienie z CDC 2000, a hSDS karty zostaje z siatki Zemel', async ({ page }) => {
  await bezSieci(page);
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: pacjentka('Ada-Down', DOWN), b: pacjentka('Beata-Bez') });
  await loadPatient(frame, ids.b, 'restore');
  await readyForPatient(frame);
  await expect.poll(() => populacja(frame)).toBe('OGOLNA');
  const bezZespolu = await przezSiatki(frame, ['OLAF', 'WHO', 'PALCZEWSKA']);
  expect(new Set(bezZespolu.map((w) => w.karta)).size).toBe(3);

  await loadPatient(frame, ids.a, 'restore', { clear: true });
  await readyForPatient(frame);
  await expect.poll(() => populacja(frame)).toBe('DS');
  const start = await przezSiatki(frame, ['DS', 'DS', 'DS']);

  expect(start[0].nhbpep).toEqual(bezZespolu[0].nhbpep);

  const nadcisnienie = await docproNadcisnienie(page, '116', '65');
  await expect.poll(() => populacja(page)).toBe('DS');
  await expect(page.locator('#height')).toHaveValue('132');
  const docpro = await przezSiatki(page, ['DS', 'DS', 'DS']);
  expect(docpro[0].nhbpep).toEqual(start[0].nhbpep);
  expect(docpro[0].karta - docpro[0].nhbpep[0].zht).toBeGreaterThan(1); // Zemel wyraźnie inny niż CDC

  // „Leczenie nadciśnienia”: centyl ten sam, hSDS w danych pacjenta dalej z siatki Zemel.
  const zemel = await page.evaluate((z) => window.VildaSdsWzrostu.fmtSds(z), docpro[0].karta);
  const wynik = await nadcisnienie();
  await expect(wynik).toContainText('SBP ~93. centyl');
  await expect(wynik).toContainText(`hSDS ${zemel}`);
});

// Poniżej 3 lat karta ciśnienia nie ma norm, a „Leczenie nadciśnienia” bierze progi z tabeli B-1 raportu. SDS wzrostu: od 1 roku do 2 lat z tablicy
// długości ciała CDC 2000, od 2 lat z tablicy wzrostu. Oczekiwane wiersze policzył osobny program (Python) z plików CDC i tabeli B-1.
for (const [opis, user, wiersz] of [
  ['1 rok 6 mies.', { age: 1, ageMonths: 6, height: 76, weight: 10, dobISO: '2025-05-24' }, 'SBP ~92. centyl (P90≈99, P95≈102, P99≈109 mm Hg).'],
  ['1 rok 11 mies.', { age: 1, ageMonths: 11, height: 80, weight: 11, dobISO: '2024-12-24' }, 'SBP ~92. centyl (P90≈99, P95≈103, P99≈110 mm Hg).'],
  ['2 lata', { age: 2, ageMonths: 0, height: 81, weight: 11, dobISO: '2024-11-24' }, 'SBP ~91. centyl (P90≈100, P95≈103, P99≈111 mm Hg).'],
  ['2 lata 6 mies.', { age: 2, ageMonths: 6, height: 84, weight: 12, dobISO: '2024-05-24' }, 'SBP ~91. centyl (P90≈100, P95≈103, P99≈111 mm Hg).'],
]) {
  test(`„Leczenie nadciśnienia”, zespół Downa, ${opis}: progi z SDS CDC, takie same jak bez rozpoznania`, async ({ page }) => {
    await bezSieci(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
      { a: pacjentka('Celina-Down', DOWN, user), b: pacjentka('Dorota-Bez', null, user) });
    await loadPatient(frame, ids.a, 'restore');
    const otworz = await docproNadcisnienie(page, '100', '58');
    await expect.poll(() => populacja(page)).toBe('DS');
    const wynik = await otworz();
    const sbp = wynik.locator('li').filter({ hasText: /^SBP ~/ }), dane = wynik.locator('li').filter({ hasText: 'hSDS' });
    await expect(sbp).toHaveText(wiersz);
    await expect(wynik).toContainText('Wysokie prawidłowe / podwyższone (90.–<95. centyl)');
    await expect(wynik).toContainText('Szybka ścieżka');
    await expect(wynik).not.toContainText('Nie policzono SDS');
    const kartaDown = await dane.textContent();
    // Ta sama strona bez rozpoznania: hSDS karty zmienia siatkę, progi ciśnienia zostają.
    await page.evaluate(() => { window.VildaPopulacjaPacjenta = () => 'OGOLNA'; });
    await page.locator('#htnSbp').fill('99');
    await page.locator('#htnSbp').fill('100');
    await expect(dane).not.toHaveText(kartaDown);
    await expect(sbp).toHaveText(wiersz);
  });
}

for (const [opis, user, teksty, brak] of [
  ['chłopiec 1 rok 6 mies.: centyl, ocena i zalecenia', { sex: 'M', age: 1, ageMonths: 6, height: 80, weight: 11, dobISO: '2025-05-24' },
    ['SBP ~100. centyl (P90≈99, P95≈103, P99≈111 mm Hg).', 'DBP ~100. centyl (P90≈54, P95≈58, P99≈66 mm Hg).', 'Nadciśnienie (II stopień)', 'Szybka ścieżka'], 'Nie policzono SDS'],
  ['chłopiec 11 mies.: jawny brak centyla, oceny i zaleceń', { sex: 'M', age: 0, ageMonths: 11, height: 75, weight: 9.5, dobISO: '2025-12-24' },
    ['normy ciśnienia zaczynają się od ukończenia 1. roku życia', 'bez centyli moduł nie podaje oceny (np. stopnia nadciśnienia) ani zaleceń'], 'Szybka ścieżka'],
]) {
  test(`„Leczenie nadciśnienia”, bez rozpoznania, ${opis}`, async ({ page }) => {
    await bezSieci(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
      { a: pacjentka('Edward-Bez', null, user), b: pacjentka('Filip-Bez', null, user) });
    await loadPatient(frame, ids.a, 'restore');
    const wynik = await (await docproNadcisnienie(page, '125', '80'))();
    for (const tekst of teksty) await expect(wynik).toContainText(tekst);
    await expect(wynik).not.toContainText(brak);
  });
}
