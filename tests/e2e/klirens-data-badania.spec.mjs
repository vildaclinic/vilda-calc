import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';

// P-KLIRENS-DATA-BADANIA. Prawdziwa powłoka, panele i sejf; zegar testowy: 17.06.2026; dane fikcyjne.
test.beforeEach(prepareFictionalPlan);
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const DZIS = '2026-06-17';
const szkic = panel => panel.evaluate(() => {
  const { user, visit } = window.VildaPersistence.readMainSession() || {};
  return { data: user?.measuredAtISO ?? null, ocena: user?.pubertyAssessment?.observations?.G?.observedAtISO ?? null,
    masa: user?.weight, wizyta: visit?.visitId };
});
async function pokaz(page, trasa, tytul) {
  await page.evaluate(cel => window.VildaShell.navigate(cel), trasa);
  await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
  const panel = await shellFrame(page, tytul);
  await readyForPatient(panel);
  const potwierdz = panel.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  await panel.waitForFunction(() => window.VildaVault.isUnlocked() && !window.VildaDataImportExport.isMainSessionRestorePending());
  return panel;
}
async function wpisz(panel, pola) {
  for (const [id, wartosc] of Object.entries(pola)) { await panel.locator('#' + id).fill(wartosc); await panel.locator('#' + id).blur(); }
}
async function klirensZachowujeDate(page, panel, trasa, tytul) {
  const przed = await szkic(panel);
  const klirens = await pokaz(page, 'klirens', 'Kalkulator klirensu');
  await expect(klirens.locator('#weight')).toHaveValue('76');
  // Badanie i poprawka masy wymuszają zapis szkicu z Klirensu. Pola pokazuje dopiero wybrany wzór.
  await klirens.evaluate(() => {
    for (const [id, wartosc] of [['formulaPicker', 'egfr'], ['Scr', '0.6'], ['weight', '77']]) {
      const pole = document.getElementById(id);
      pole.value = wartosc;
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    }
  });
  await expect.poll(() => szkic(klirens)).toEqual({ ...przed, masa: 77 });
  const powrot = await pokaz(page, trasa, tytul);
  await expect(powrot.locator('#weight')).toHaveValue('77');
  expect(await szkic(powrot)).toEqual({ ...przed, masa: 77 });
}

test('nowy pacjent z datą urodzenia i oceną G3: Klirens nie usuwa daty badania ani daty oceny', async ({ page }) => {
  await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const docpro = await pokaz(page, 'docpro', 'DocPro');
  await wpisz(docpro, { lastName: 'Fikcyjny', firstName: 'Kontrolny', dobInput: '10-08-2013', height: '168', weight: '76' });
  await docpro.locator('#sex').selectOption('M');
  await docpro.evaluate(() => window.VildaPubertyAssessmentState.editObservation('G', 3));
  await expect.poll(() => szkic(docpro)).toMatchObject({ data: DZIS, ocena: DZIS, masa: 76 });
  await klirensZachowujeDate(page, docpro, 'docpro', 'DocPro');
});

test('nowa wizyta pacjenta z kartoteki: Klirens nie usuwa daty badania', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await loadPatient(start, ids.a, 'new');
  await wpisz(start, { height: '168', weight: '76' });
  await expect.poll(() => szkic(start)).toMatchObject({ data: DZIS, masa: 76 });
  await klirensZachowujeDate(page, start, 'start', 'Start');
});
