import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// #1217 — układ i stan kart DocPro po F5 powłoki i zalogowaniu (P-PRZERWANA-PRACA, uzupełnienie 2026-12-08).
//
// Pełna nawigacja startuje dokument zablokowany, bez pacjenta. Po zalogowaniu praca karty wraca do sessionStorage
// w powłoce: identyfikator pacjenta razem ze stanem kart DocPro z jego znacznikiem. Ramka DocPro dostaje najpierw
// zdarzenie storage, a dopiero potem `vilda:tab-work-restored`. Na `audyt` (sesja wracała bez logowania) otwarte karty
// i wartości kalkulatora GH tego samego pacjenta wracały po F5 — tu ma być tak samo. Lekarz loguje się po kilku
// sekundach, jak w gabinecie: natychmiastowe logowanie programowe ukrywało tę kolejność.
// Test jednostkowy reguły: tests/unit/docpro-uklad-po-zalogowaniu.test.mjs. Strażnik zmiany pacjenta w innej ramce
// (P-TOZSAMOSC-RAMEK): powloka-zmiana-pacjenta.spec.mjs, gh-kalkulator-zmiana-pacjenta.spec.mjs (K1–K5, K7),
// docpro-karty-zmiana-pacjenta.spec.mjs (D1, D2).
//
// Dane wyłącznie FIKCYJNE (tests/support/centile-live-fixture.mjs), własny sejf w efemerycznym profilu,
// wpisy prawdziwymi zdarzeniami przeglądarki. Wartość „Inne dni” jest znacznikiem testu, nie zaleceniem.
test.use({ serviceWorkers: 'block' });

const MASA_A = '46';
const INNE_DNI = '37';
const MODUL_GH = 'Leczenie hormonem wzrostu / IGF-1';
const KARTY_MODULOW = ['ghIgfTherapyCard', 'ghTherapyMonitorCard', 'antibioticTherapyCard', 'fluCard', 'obesityCard', 'hypertensionCard',
  'thyroidCancerKidsCard', 'bisphosCard', 'zscoreCard', 'sgaBirthCard'];

const otwarteKarty = ctx => ctx.evaluate(ids => ids.filter(id => {
  const karta = document.getElementById(id);
  return !!karta && karta.getClientRects().length > 0;
}), KARTY_MODULOW);
const zapisanyUklad = ctx => ctx.evaluate(() => {
  const stan = window.VildaPersistence.readDocproUi();
  return {
    patientId: stan?.patientId ?? null,
    igfTherapyOpen: stan?.ui?.igfTherapyOpen ?? null,
    hypertensionOpen: stan?.ui?.hypertensionOpen ?? null,
    inneDni: stan?.moduleStates?.ghTherapy?.customDays ?? null,
  };
});

async function docproGotowe(ctx, patientId) {
  await ctx.waitForFunction(id => document.readyState === 'complete'
    && sessionStorage.getItem('vildaCurrentPatientId') === id
    && !window.VildaPanelPacjent?.nieaktualny()
    && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, patientId, { timeout: 60_000 });
  await useSavedFixturePlan(ctx);
  const potwierdzenie = ctx.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(ctx.locator('#weight')).toHaveValue(MASA_A);
}

test('F5 powłoki na DocPro i zalogowanie po kilku sekundach: otwarte karty i wartości kalkulatora GH tego samego pacjenta wracają', async ({ page }) => {
  test.setTimeout(240_000);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: fictionalPatient(),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' }),
  });
  await useSavedFixturePlan(start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.locator('#weight').fill(MASA_A);
  await start.locator('#height').fill('158');
  await start.locator('#height').blur();

  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docA = await shellFrame(page, 'DocPro');
  await docproGotowe(docA, ids.a);
  await expect(docA.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
  await docA.getByRole('button', { name: MODUL_GH, exact: true }).click();
  await expect(docA.locator('#therProg')).toBeVisible();
  await docA.locator('#therCustomDays').fill(INNE_DNI);
  await docA.locator('#therCustomDays').press('Tab');
  await docA.locator('#toggleHypertensionTherapy').click();
  await expect(docA.locator('#hypertensionCard')).toBeVisible();
  // Układ i kalkulator trafiają do zapisanego stanu kart ze znacznikiem pacjenta A.
  await expect.poll(() => zapisanyUklad(docA), { timeout: 10_000 })
    .toEqual({ patientId: ids.a, igfTherapyOpen: true, hypertensionOpen: true, inneDni: INNE_DNI });
  const przedF5 = (await otwarteKarty(docA)).sort();
  expect(przedF5).toEqual(['ghIgfTherapyCard', 'hypertensionCard']);
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);

  await page.reload({ waitUntil: 'load' });
  // Lekarz loguje się po kilku sekundach; to samo fikcyjne konto (na audyt sesja wraca bez logowania).
  await page.waitForTimeout(4_000);
  await unlockFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, userId);
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, ids.a);
  // Przedmiotem testu jest układ i stan kart; tryb wizyty DocPro po F5 sprawdza K6 w gh-kalkulator-zmiana-pacjenta.spec.mjs.
  await expect(doc.locator('#therProg'), 'karta GH tego samego pacjenta wraca otwarta').toBeVisible();
  await expect.poll(async () => (await otwarteKarty(doc)).sort(), { message: 'otwarte karty tego samego pacjenta wracają', timeout: 10_000 })
    .toEqual(przedF5);
  await expect(doc.locator('#therCustomDays'), 'wartość kalkulatora GH tego samego pacjenta wraca').toHaveValue(INNE_DNI);
  // Po końcu odtwarzania (ok. 1,85 s) zapisany stan kart nadal ma układ i kalkulator tego pacjenta.
  await doc.waitForTimeout(2_500);
  expect(await zapisanyUklad(doc), 'zapisany stan kart po odtworzeniu')
    .toEqual({ patientId: ids.a, igfTherapyOpen: true, hypertensionOpen: true, inneDni: INNE_DNI });
  expect((await otwarteKarty(doc)).sort(), 'karty zostają otwarte po końcu odtwarzania').toEqual(przedF5);
});
