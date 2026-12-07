import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalAccount, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu, wczytajHistorieGh } from '../support/gabinet-gh-wzrost.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

// P-GH-TOZSAMOSC rata 2 (decyzja właściciela 2026-09-28, opcja (a) w dwóch ratach).
//
// Rata 1 nauczyła przebudowę tabeli zaawansowanej nie kasować wierszy punktów terapii GH. Rata 2 domyka
// drugą stronę: (1) po „Wyczyść wszystkie pola" flagi zawieszenia synchronizacji opadają w następnym
// ticku (dotąd martwe wywołanie `scheduleTimeout` zostawiało je do przeładowania — w świeżej karcie
// parowanie zaawansowane↔spożycie w ogóle nie działało); (2) lustro punktu terapii w tabeli „Szacowane
// spożycie energii" niesie tożsamość punktu (data-gh-id), parowanie łączy oba wiersze po identyfikatorze,
// a lustro bez punktu jest usuwane, nie awansowane na pomiar ręczny; (3) na ścieżce wczytania pacjenta
// import punktów ma pierwszeństwo przed parowaniem.
//
// Prawdziwa strona, sejf i F5. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const PUNKT_GH = { id: 'gh-e2e-lustro', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45, type: 'gh' };

const wierszeAdv = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row')).map((r) => ({
  y: r.querySelector('.adv-age-years')?.value, m: r.querySelector('.adv-age-months')?.value,
  h: r.querySelector('.adv-height')?.value, gh: r.getAttribute('data-gh-sync') === 'true', id: r.getAttribute('data-gh-id') || '',
})));
const wierszeSpozycia = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#intakeMeasurements .measure-row-intake')).map((r) => ({
  y: r.querySelector('.intake-ageY')?.value, m: r.querySelector('.intake-ageM')?.value,
  h: r.querySelector('.intake-ht')?.value, gh: r.getAttribute('data-gh-sync') === 'true', id: r.getAttribute('data-gh-id') || '',
  locked: r.dataset.locked === 'true',
})));
const flagi = (page) => page.evaluate(() => [
  !!window.__vildaSuspendAdvIntakeSync, !!window.__vildaSuspendGrowthHistoryCrossSync, !!window.__vildaSuspendIntakeUserReset,
]);

const RECZNY_ADV = { y: '11', m: '0', h: '123.9', gh: false, id: '' };
const PUNKT_ADV = { y: '13', m: '1', h: '139.9', gh: true, id: 'gh-e2e-lustro' };
const RECZNY_SPOZ = { y: '11', m: '0', h: '123.9', gh: false, id: '', locked: false };
const LUSTRO_SPOZ = { y: '13', m: '1', h: '139.9', gh: true, id: 'gh-e2e-lustro', locked: false };


const PACJENTKA = { lastName: 'Probna', firstName: 'Alicja', age: 14, ageMonths: 0, sex: 'F', height: 148.5, weight: 50.5 };

async function wpiszPodstawy(page) {
  await openAnonymousForm(page);
  await page.locator('#sex').selectOption(PACJENTKA.sex);
  for (const id of ['lastName', 'firstName', 'age', 'ageMonths', 'height', 'weight']) {
    await page.locator('#' + id).fill(String(PACJENTKA[id]));
  }
  await page.locator('#weight').blur();
}

// Pomiary są edytowane w widocznym formularzu lekarza. Jego zapis sam
// uruchamia synchronizację historii i spożycia.
async function wpiszWierszReczny(page) {
  const dialog = await otworzPomiaryWzrostu(page);
  await dialog.locator('[data-growth-add]').click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [index, value] of ['11', '0', '123.9', '35'].entries()) {
    await row.locator(`[data-growth-history-field="${index}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
}

async function wpiszPunktTerapii(page, punkty) {
  await page.evaluate((p) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', p, { force: true });
    window.ghTherapyPoints = p;
  }, punkty);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
}

test('po „Wyczyść wszystkie pola" flagi zawieszenia opadają, a nowy wiersz zaawansowany od razu ma lustro w tabeli spożycia', async ({ page }) => {
  await createFictionalAccount(page);
  // Świeża karta po zalogowaniu: czyszczenie startowe też przechodzi przez ten sam krok.
  await expect.poll(() => flagi(page), { message: 'po starcie karty flagi nie wiszą' }).toEqual([false, false, false]);
  await wpiszPodstawy(page);
  const wTrakcie = await page.evaluate(() => {
    window.clearAllData();
    return [!!window.__vildaSuspendAdvIntakeSync, !!window.__vildaSuspendGrowthHistoryCrossSync, !!window.__vildaSuspendIntakeUserReset];
  });
  expect(wTrakcie, 'w trakcie czyszczenia synchronizacja stoi (synchronicznie)').toEqual([true, true, true]);
  // Ten test używa zainstalowanego zegara Playwright. W CI poprawna
  // odpowiedź po następnym ticku docierała po rzeczywistym limicie oczekiwania.
  // Przesuń zegar o 1 ms; brak resetu nadal oblewa te same asercje.
  await page.clock.runFor(1);
  await expect.poll(() => flagi(page), { timeout: 1000, message: 'zdjęte w następnym ticku, nie po przeładowaniu' }).toEqual([false, false, false]);

  await wpiszPodstawy(page);
  await wpiszWierszReczny(page);
  // Parowanie „na żywo" działa w świeżej karcie: wiersz ręczny ma lustro w tabeli spożycia (bez znacznika GH).
  await expect.poll(() => wierszeSpozycia(page).then((w) => w.filter((r) => !r.locked)), { timeout: 5000 }).toEqual([RECZNY_SPOZ]);
});

test('lustro punktu terapii niesie tożsamość: po F5 zostaje ze znacznikiem, po usunięciu punktu znika bez wiersza-ducha', async ({ page }) => {
  test.setTimeout(120_000);
  await createFictionalAccount(page);
  const patientId = await wczytajHistorieGh(page, PACJENTKA, [], []);
  await wpiszWierszReczny(page);
  await wpiszPunktTerapii(page, [PUNKT_GH]);
  await page.waitForFunction(() => Number(window.advancedGrowthData && window.advancedGrowthData.growthVelocityGapM) === 11);

  // (1) lustro punktu w tabeli spożycia od razu po imporcie, z tożsamością punktu; lustro wiersza ręcznego bez niej
  await expect.poll(() => wierszeAdv(page)).toEqual([RECZNY_ADV, PUNKT_ADV]);
  await expect.poll(() => wierszeSpozycia(page).then((w) => w.filter((r) => !r.locked)), { timeout: 5000 }).toEqual([RECZNY_SPOZ, LUSTRO_SPOZ]);

  // (2) zapis do sejfu i F5 — lustro wraca ze swoją tożsamością, punkt ze znacznikiem, żadnych bliźniaków
  const saved = await saveVisit(page, page, patientId);
  expect(saved.payload.ghTherapyPoints).toEqual([PUNKT_GH]);
  expect(saved.payload.intake.history.map(({ ageMonths, height, weight }) => [ageMonths, height, weight])).toEqual([
    [132, 123.9, 35], [157, 139.9, 45], [168, 148.5, 50.5],
  ]);
  await expect.poll(() => page.evaluate(async () => (await window.VildaVault.listPatients()).length), { message: 'sejf ma zapisanego pacjenta' }).toBe(1);
  await page.waitForTimeout(2500);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  await readyForPatient(page);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await expect(page.locator('#height'), 'F5 odtwarza ostatni pomiar').toHaveValue('148.5', { timeout: 15000 });
  await page.waitForTimeout(3000);
  expect(await wierszeAdv(page), 'po F5: wiersz ręczny i JEDEN punkt ze znacznikiem').toEqual([RECZNY_ADV, PUNKT_ADV]);
  expect((await wierszeSpozycia(page)).filter((r) => !r.locked), 'po F5: lustro ze znacznikiem, bez dubli').toEqual([RECZNY_SPOZ, LUSTRO_SPOZ]);
  expect(await flagi(page), 'po odtworzeniu stanu flagi opadły').toEqual([false, false, false]);

  // The visible intake calculator must identify the same rows after a reload.
  await showResumedVisitAnalysis(page, 'restore');
  const tools = page.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await page.locator('[data-home-tool="intake"]').click();
  const calculator = page.locator('#vhomeToolDialog').frameLocator('iframe[data-home-tool-draft]');
  const manualHeight = calculator.getByRole('group', { name: 'Pomiar historyczny', exact: true }).locator('.intake-ht');
  const ghHeight = calculator.getByRole('group', { name: 'Pomiar z leczenia GH', exact: true }).locator('.intake-ht');
  await expect(manualHeight).toHaveValue('123.9');
  await expect(manualHeight).toBeEditable();
  await expect(ghHeight).toHaveValue('139.9');
  await expect(ghHeight).toBeDisabled();
  await page.locator('#vhomeToolDialog .vhome-dialog-cancel').click();

  // (3) punkt usunięty w monitorze terapii: znika z tabeli zaawansowanej BEZ wiersza-ducha 139,9
  //     (dotąd parowanie dorabiało go z lustra jako wiersz „ręczny"), a lustro znika razem z nim
  await wpiszPunktTerapii(page, []);
  await expect.poll(() => wierszeAdv(page), { timeout: 5000, message: 'bez punktu i bez ducha' }).toEqual([RECZNY_ADV]);
  await expect.poll(() => wierszeSpozycia(page).then((w) => w.filter((r) => !r.locked)), { timeout: 5000, message: 'lustro usunięte razem z punktem' }).toEqual([RECZNY_SPOZ]);
});
