import { expect, test } from '@playwright/test';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { sekcjaBadan } from '../support/karta-czekanie.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

test('Gabinet: wybór osoby i odnośnik przy jej zapisanym TSH otwierają właściwe badanie, bez nowego wpisu', async ({ page }) => {
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const wynik = await frame.evaluate(async patientId => (await window.VildaVault.savePatientNote({
    patientId, title: 'Fikcyjne oznaczenie TSH', body: '', category: 'wynik-badania', clinicalDateISO: '2026-06-02',
    labResult: { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '2,1 mIU/L', valueNum: 2.1, unit: 'mIU/L' },
  })).id, ids.b);
  const kartoteki = () => frame.evaluate(async ids => Promise.all(Object.values(ids).map(async id => ({
    visits: await window.VildaVault.getPatientVisits(id), notes: await window.VildaVault.listPatientNotesForPatient(id),
  }))), ids);
  const przed = await kartoteki();

  await choosePatient(frame, 'Beata');
  const przeglad = frame.locator('#vhomePatientOverview');
  await przeglad.getByRole('tab', { name: 'Badania', exact: true }).click();
  const badania = sekcjaBadan(przeglad);
  await expect(badania.locator(`.vilda-lab-hist-result-row[data-note-id="${wynik}"]`)).toContainText('2,1');
  await badania.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await badania.locator('.vilda-lab-hist-card[data-series="tsh"]').getByRole('link', { name: /Nowy wynik TSH/ }).click();

  await expect(page).toHaveURL(/\/app\.html#\/lab/);
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  // Nowy dokument Lab udostępnia osobę konta PRO dopiero po potwierdzeniu
  // planu w tym dokumencie (P-PRO-HISTORY, #1362).
  await useSavedFixturePlan(lab);
  await expect(lab.locator('#labSubstance')).toHaveValue('TSH (tyreotropina)');
  await expect(lab.locator('#labValue')).toHaveValue('');
  await expect.poll(() => lab.evaluate(() => ({
    id: sessionStorage.getItem('vildaCurrentPatientId'), pacjent: window.VildaSession.getPatient(),
  }))).toMatchObject({
    id: ids.b, pacjent: { name: 'Fikcyjny Beata', age: 12, sex: 'F' },
  });
  expect(await kartoteki()).toEqual(przed);
});
