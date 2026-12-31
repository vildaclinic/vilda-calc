import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { wczytajHistorieGh } from '../support/gabinet-gh-wzrost.mjs';
import { expect, test } from '../support/test-czas.mjs';

// P-ODTWORZ (zgłoszenie właściciela 2026-09-27): po wczytaniu pacjenta i „Odtwórz zapis” pod „Wyczyść wszystkie
// pola” „nie raz” wracał przycisk „Odtwórz zapisany stan”, który po kliknięciu nic nie robił. Wyścig: mostek
// punktów terapii GH startuje w applyLoadedData z przyciskiem widocznym i kończy się asynchronicznie; gdy kończy
// się PO kliknięciu „Odtwórz zapis”, przywracał przycisk. Tu wymuszamy najgorszy przypadek — import punktów trwa
// 1,5 s — na PRAWDZIWEJ stronie i sprawdzamy, że po dokonanym wyborze przycisk zostaje schowany. Dane FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const PUNKT_GH = { id: 'gh-e2e-odtw', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45, type: 'gh' };

test('Gabinet: późny import GH i dwa odświeżenia zachowują źródło, punkt terapii i wybór edycji', async ({ page }) => {
  test.slow(true, 'Dwa odtworzenia sesji i rzeczywiste odszyfrowanie danych wizyty.');
  await createFictionalVault(page);
  await page.evaluate(() => {
    const importuj = window.importTherapyPointsToAdvancedGrowth;
    window.__zakonczoneImportyGH = 0;
    window.importTherapyPointsToAdvancedGrowth = async function (...args) {
      await new Promise(resolve => { setTimeout(resolve, 1500); });
      const wynik = await importuj.apply(this, args);
      window.__zakonczoneImportyGH++;
      return wynik;
    };
  });
  const pid = await wczytajHistorieGh(page,
    { lastName:'Probna', firstName:'Alicja', sex:'F', age:14, ageMonths:0, height:148.5, weight:50.5 },
    [{ ageMonths:132, ageYears:11, height:123.9, weight:35 }], [PUNKT_GH]);
  await expect.poll(() => page.evaluate(() => window.__zakonczoneImportyGH)).toBeGreaterThan(0);
  const przed = await page.evaluate(async id => ({
    snapshots:(await window.VildaVault.getPatient(id)).snapshots, visitId:window.VildaHomeEncounter.state(id).visitId,
  }), pid);
  expect(przed.visitId).toBeTruthy();
  for (let odczyt = 0; odczyt <= 2; odczyt++) {
    if (odczyt) {
      await page.reload({waitUntil:'load'});
      await readyForPatient(page);
      await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    }
    await expect.poll(() => page.evaluate(id => ({
      pid:sessionStorage.getItem('vildaCurrentPatientId'), visitId:window.VildaHomeEncounter.state(id).visitId,
      gap:Number(window.advancedGrowthData?.growthVelocityGapM),
      rows:[...document.querySelectorAll('#advMeasurements .measure-row')].map(row => row.querySelector('.adv-height')?.value),
    }), pid), {timeout:30000}).toEqual({pid, visitId:przed.visitId, gap:11, rows:['123.9', '139.9']});
    await expect(page.locator('#height')).toHaveValue('148.5');
    await expect(page.locator('#restoreStateBtn')).toBeHidden();
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, pid)).toEqual(przed.snapshots);
  }
});
