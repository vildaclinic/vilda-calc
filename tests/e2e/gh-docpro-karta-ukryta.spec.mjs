import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { otworzPomiaryWzrostu, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';

// P-GH-DOCPRO (2026-09-30). Karta „Zaawansowane obliczenia wzrostowe” na DocPro jest ukryta, ale żyje:
// dostaje wiersze ręczne ze wspólnego stanu pacjenta i wiersze punktów terapii z monitora GH.
//
// ZMIERZONE przed zmianą (audyt przepływu GH, U3):
// - Stan kart DocPro (docpro_state_persist.js) zapisywał pola bez id po POZYCJI w DOM i przy powrocie
//   na DocPro odtwarzał je z wysłaniem change. Po usunięciu wiersza ręcznego na Start wiersz punktu GH
//   dostawał wartości usuniętego wiersza, a zapis zwrotny monitora zmieniał sam PUNKT (wzrost, masa i dawka
//   w mg/d). Po dodaniu wiersza ręcznego nowy wiersz dostawał wartości punktu i prawdziwy pomiar znikał.
// - Zapis zwrotny wiersz → punkt przeliczał dawkę w mg/d przy zmianie masy.
// - Po usunięciu OSTATNIEGO punktu jego wiersz zostawał w ukrytej karcie do przeładowania.
// - Monitor kopiował listę punktów do IndexedDB ghTherapyDB, której po P-GH-ZRODLO nikt nie czyta.
//
// Test woła prawdziwe moduły strony. Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#GhDocpro!2026a';
// Dziewczynka 14 lat, 148,5 cm. Punkt terapii 13 l. 1 mies. / 139,9 cm / 45 kg, dawka 0,033 mg/kg/d = 1,49 mg/d.
const PUNKT = {
  id: 'gh-e2e-docpro', type: 'continue', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45,
  dose: 0.033, doseUnit: 'mg/kg/d', doseAbs: 1.49, drug: 'Omnitrope 5 mg', program: 'SNP',
};
const W11 = ['11', '123.9', '35'];
const W12 = ['12', '131.3', '40.3'];
// Odtworzenie stanu DocPro biegnie w przebiegach do 1,5 s po starcie strony (+350 ms na zapis).

const wiersze = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
  .map((r) => ({
    y: r.querySelector('.adv-age-years')?.value, h: r.querySelector('.adv-height')?.value,
    w: r.querySelector('.adv-weight')?.value, gh: r.getAttribute('data-gh-id') || '',
  }))
  .filter((r) => r.h !== ''));
const punkty = (page) => page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []));
const bazyIdb = (page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));

async function otworz(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await naStartGotowy(page);
}

async function naStartGotowy(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(window.VildaProAccess));
  // Na Start karta wymaga trybu profesjonalnego także po powrocie z DocPro.
  // Samo disabled=false otwierało ją tylko do następnego update. Jak w testach
  // GH poprawionych w #530: dostęp fikcyjny, bez zależności od zewnętrznego triala.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

async function naDocPro(page) {
  await navigateAsFictionalAccount(page, HASLO, () => page.goto('/docpro.html', { waitUntil: 'load' }));
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function', null, { timeout: 60000 });
  await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready
    && !window.VildaDobAge.restorePending());
}

async function naStart(page) {
  await navigateAsFictionalAccount(page, HASLO, () => page.goto('/index.html', { waitUntil: 'load' }));
  await naStartGotowy(page);
  await showRestoredAnalysis(page);
  await page.waitForFunction((id) => Boolean(document.querySelector(`#advMeasurements .measure-row[data-gh-id="${id}"]`)), PUNKT.id);
}

async function dodajWierszRecznyNaStart(page, [lata, cm, kg]) {
  const dialog = await otworzPomiaryWzrostu(page);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [index, value] of [lata, '0', cm, kg].entries()) {
    await row.locator(`[data-growth-history-field="${index}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function pacjentkaZPunktem(page, reczne) {
  const name = 'Probna Alicja';
  const measurements = reczne.map(([years, height, weight]) => ({
    ageMonths: Number(years) * 12, height: Number(height), weight: Number(weight),
  }));
  await wczytajWizyteWzrostowa(page, {
    name, user: { lastName: 'Probna', firstName: 'Alicja', sex: 'F', age: 14, ageMonths: 0, height: 148.5, weight: 50.5, measuredAtISO: '2026-06-17' },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 168, currentHeight: 148.5, currentWeight: 50.5, measurements } },
    ghTherapyPoints: [PUNKT],
  });
  await expect.poll(() => punkty(page)).toEqual([PUNKT]);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator(`#advMeasurements [data-gh-id="${PUNKT.id}"]`)).toHaveCount(1);
  const dialog = await otworzPomiaryWzrostu(page);
  const index = await page.locator('#advMeasurements .measure-row').evaluateAll((rows, id) =>
    rows.findIndex(row => row.getAttribute('data-gh-id') === id), PUNKT.id);
  const punkt = dialog.locator(`[data-growth-source-index="${index}"] [data-growth-history-field="2"]`);
  await expect(punkt).toHaveValue('139.9');
  await expect(punkt).toBeDisabled();
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
}

function punktBezZmian(lista) {
  expect(lista).toHaveLength(1);
  const [p] = lista;
  expect(p.id).toBe(PUNKT.id);
  expect({ h: p.height, w: p.weight, dose: p.dose, doseAbs: p.doseAbs, y: p.ageYears, m: p.ageMonths })
    .toEqual({ h: 139.9, w: 45, dose: 0.033, doseAbs: 1.49, y: 13, m: 1 });
}

test('A: usunięcie wiersza ręcznego na Start między wizytami w DocPro nie zmienia punktu GH ani jego wiersza', async ({ page }) => {
  test.setTimeout(240_000);
  await otworz(page);
  await pacjentkaZPunktem(page, [W11, W12]);
  await naDocPro(page);
  expect(await wiersze(page)).toEqual([
    { y: '11', h: '123.9', w: '35', gh: '' },
    { y: '12', h: '131.3', w: '40.3', gh: '' },
    { y: '13', h: '139.9', w: '45', gh: PUNKT.id },
  ]);

  await naStart(page);
  const dialog = await otworzPomiaryWzrostu(page);
  const reczny = dialog.locator('[data-growth-source-index="1"]');
  await expect(reczny.locator('[data-growth-history-field="0"]')).toHaveValue('12');
  await expect(reczny.locator('[data-growth-history-field="2"]')).toHaveValue('131.3');
  await reczny.getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => wiersze(page)).toEqual([
    { y: '11', h: '123.9', w: '35', gh: '' },
    { y: '13', h: '139.9', w: '45', gh: PUNKT.id },
  ]);

  await naDocPro(page);
  expect(await wiersze(page)).toEqual([
    { y: '11', h: '123.9', w: '35', gh: '' },
    { y: '13', h: '139.9', w: '45', gh: PUNKT.id },
  ]);
  punktBezZmian(await punkty(page));
});

test('B: wiersz ręczny dodany na Start zachowuje swoje wartości po wizycie w DocPro', async ({ page }) => {
  test.setTimeout(240_000);
  await otworz(page);
  await pacjentkaZPunktem(page, [W11]);
  await naDocPro(page);
  expect(await wiersze(page)).toEqual([
    { y: '11', h: '123.9', w: '35', gh: '' },
    { y: '13', h: '139.9', w: '45', gh: PUNKT.id },
  ]);

  await naStart(page);
  await dodajWierszRecznyNaStart(page, W12);
  await naDocPro(page);
  const naDocProPo = await wiersze(page);
  expect(naDocProPo).toContainEqual({ y: '12', h: '131.3', w: '40.3', gh: '' });
  expect(naDocProPo.filter((r) => r.h === '139.9')).toEqual([{ y: '13', h: '139.9', w: '45', gh: PUNKT.id }]);

  await naStart(page);
  await page.waitForTimeout(1500);
  const naStartPo = await wiersze(page);
  expect(naStartPo).toContainEqual({ y: '12', h: '131.3', w: '40.3', gh: '' });
  expect(naStartPo.filter((r) => r.h === '139.9')).toEqual([{ y: '13', h: '139.9', w: '45', gh: PUNKT.id }]);
  punktBezZmian(await punkty(page));
});

test('C: zmiana w wierszu punktu w ukrytej karcie zaawansowanej DocPro nie zmienia punktu ani dawki', async ({ page }) => {
  test.setTimeout(240_000);
  await otworz(page);
  await pacjentkaZPunktem(page, [W11]);
  await naDocPro(page);
  await page.evaluate((id) => {
    const r = document.querySelector(`#advMeasurements .measure-row[data-gh-id="${id}"]`);
    const set = (sel, v) => {
      const e = r.querySelector(sel);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('.adv-weight', '47.1'); set('.adv-height', '141');
  }, PUNKT.id);
  await page.waitForTimeout(500);
  punktBezZmian(await punkty(page));
  punktBezZmian(await page.evaluate(() => window.ghTherapyPoints));
});

test('D: usunięcie ostatniego punktu w monitorze usuwa jego wiersz z ukrytej karty zaawansowanej DocPro', async ({ page }) => {
  test.setTimeout(240_000);
  await otworz(page);
  await pacjentkaZPunktem(page, [W11]);
  await naDocPro(page);
  const wysokosci = () => page.evaluate(() => JSON.stringify(window.advancedGrowthData || null));
  expect(await wysokosci(page)).toContain('139.9');

  await page.evaluate((id) => document.querySelector(`.delete-gh-pt-btn[data-id="${id}"]`).click(), PUNKT.id);
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('#ghDeleteOverlay button')).find((x) => x.textContent === 'Usuń');
    b.click();
  });
  await expect.poll(() => punkty(page)).toEqual([]);
  await expect.poll(() => wiersze(page)).toEqual([{ y: '11', h: '123.9', w: '35', gh: '' }]);
  expect(await wysokosci(page)).not.toContain('139.9');
});

test('E: dawna kopia punktów w IndexedDB znika przy starcie monitora i nie wraca po zmianie punktów', async ({ page }) => {
  test.setTimeout(120_000);
  await otworz(page);
  await pacjentkaZPunktem(page, [W11]);
  // Kopia pozostawiona przez poprzednią wersję monitora (ta sama nazwa bazy, magazynu i klucza).
  await page.evaluate((p) => new Promise((ok, zle) => {
    const r = indexedDB.open('ghTherapyDB', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ghTherapyPoints', { keyPath: 'id' });
    r.onsuccess = () => {
      const tx = r.result.transaction('ghTherapyPoints', 'readwrite');
      tx.objectStore('ghTherapyPoints').put(p);
      tx.oncomplete = () => { r.result.close(); ok(); };
      tx.onerror = () => zle(tx.error);
    };
    r.onerror = () => zle(r.error);
  }), PUNKT);
  expect(await bazyIdb(page)).toContain('ghTherapyDB');

  await naDocPro(page);
  await expect.poll(() => bazyIdb(page)).not.toContain('ghTherapyDB');

  // Zmiana listy w monitorze (usunięcie punktu) nie tworzy kopii na nowo.
  await page.evaluate((id) => document.querySelector(`.delete-gh-pt-btn[data-id="${id}"]`).click(), PUNKT.id);
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('#ghDeleteOverlay button')).find((x) => x.textContent === 'Usuń');
    b.click();
  });
  await expect.poll(() => punkty(page)).toEqual([]);
  await page.waitForTimeout(500);
  expect(await bazyIdb(page)).not.toContain('ghTherapyDB');
});

test('czyszczenie dawnej listy GH zachowuje istniejący magazyn i nie tworzy usuniętej bazy', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'load' });
  const result = await page.evaluate(async () => {
    const name = 'ghTherapyDB', store = 'ghTherapyPoints';
    const request = operation => new Promise((resolve, reject) => {
      operation.onsuccess = () => resolve(operation.result);
      operation.onerror = () => reject(operation.error);
    });
    await request(indexedDB.deleteDatabase(name));
    const clearedMissing = await window.clearTherapyPointsInDB();
    const absent = !(await indexedDB.databases()).some(database => database.name === name);
    const db = await window.openGHTherapyDB();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(store, 'readwrite');
      transaction.objectStore(store).put({ id: 'fikcyjny-punkt' });
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    const clearedExisting = await window.clearTherapyPointsInDB();
    const kept = (await indexedDB.databases()).some(database => database.name === name);
    const checked = await window.openGHTherapyDB(true);
    const count = await request(checked.transaction(store).objectStore(store).count());
    checked.close();
    return { clearedMissing, absent, clearedExisting, kept, count };
  });
  expect(result).toEqual({ clearedMissing: true, absent: true, clearedExisting: true, kept: true, count: 0 });
});
