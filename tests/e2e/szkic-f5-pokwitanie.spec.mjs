import { expect, test } from '../support/test-czas.mjs';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';
import { ustawOcenePokwitania } from '../support/gabinet-ocena-pokwitania.mjs';

// P-SZKIC-F5-POKWITANIE (docs/clinical/ALGORITHMS.md): wpis „Szybkiej ścieżki” nowego pacjenta z oceną pokwitania wraca
// po F5 razem z oceną i tą samą wizytą. Dane wyłącznie fikcyjne.
test.beforeEach(prepareFictionalPlan);
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
const gotowy = page => page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
const stan = page => page.evaluate(() => {
  const obserwacje = window.VildaPubertyAssessmentState.read().assessment?.observations || {};
  return { wizyta: window.VildaVisitContext.capture(null, { patientId: null, readOnly: true })?.visitId ?? null,
    ocena: Object.fromEntries(['G', 'Th', 'P'].filter(os => obserwacje[os]).map(os => [os, obserwacje[os].stage])) };
});
async function wpisz(page, plec, nazwisko, imie) {
  for (const [id, value] of Object.entries({ lastName: nazwisko, firstName: imie, age: '13', ageMonths: '0', height: '168', weight: '76' }))
    await page.locator('#' + id).fill(value);
  await page.locator('#sex').selectOption(plec);
  await page.locator('#weight').blur();
}
async function odswiez(page) {
  await gotowy(page);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
}

for (const [plec, opis, ocena] of [['M', 'chłopiec G3', { G: 3 }], ['F', 'dziewczynka Th1', { Th: 1 }]]) {
  test(`${opis}: wpis i ocena wracają po dwóch F5 i zapisują się; następny pacjent nie ma tej oceny`, async ({ page }) => {
    await createFictionalVault(page);
    await openAnonymousForm(page);
    await wpisz(page, plec, 'Fikcyjny', 'Kontrolny');
    await ustawOcenePokwitania(page, ocena);
    const przed = await stan(page);
    expect(przed).toEqual({ wizyta: expect.any(String), ocena });

    for (const _ of [1, 2]) {
      await odswiez(page);
      await expect(page.locator('#gbRapidTitle')).toBeVisible();
      await expect(page.locator('#weight')).toHaveValue('76');
      expect(await stan(page)).toEqual(przed);
    }
    await gotowy(page);
    await przycisk(page.locator('#vhomeGabinetAnalysis'), 'Zapisz pacjenta').click();
    await expect(przycisk(page, 'Następny pacjent')).toBeVisible();
    const zapisane = await page.evaluate(async () => {
      const [{ patientId }] = await window.VildaVault.listPatients();
      return (await window.VildaVault.getPatientVisits(patientId)).map(({ visitId, payload }) => ({ visitId, masa: payload.user.weight,
        ocena: Object.fromEntries(Object.entries(payload.user.pubertyAssessment.observations).filter(([, o]) => o).map(([os, o]) => [os, o.stage])) }));
    });
    expect(zapisane).toEqual([{ visitId: przed.wizyta, masa: 76, ocena }]);

    await przycisk(page, 'Następny pacjent').click();
    await expect(page.locator('#gbRapidTitle')).toBeVisible();
    await expect(page.locator('#weight')).toHaveValue('');
    await page.waitForFunction(() => window.VildaPubertyAssessmentState?.canEdit() && !window.VildaDataImportExport.isMainSessionAutosavePaused());
    await wpisz(page, plec, 'Probny', 'Drugi');
    await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.user?.weight)).toBe(76);
    for (const _ of [1, 2]) {
      const nastepny = await stan(page);
      expect(nastepny.ocena).toEqual({});
      expect(nastepny.wizyta).toEqual(expect.any(String));
      expect(nastepny.wizyta).not.toBe(przed.wizyta);
      if (_ === 1) await odswiez(page);
    }
    await expect(page.locator('#gbRapidTitle')).toBeVisible();
  });
}
