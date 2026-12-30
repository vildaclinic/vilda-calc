import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, kliknij } from '../support/uklad-czekanie.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

// P-KLIRENS-ETYKIETY (2026-10-01) — kliknięcie w nazwę pola nie może otwierać dymku „i".
//
// `decorateField` (clcr_ui_workflow.js) buduje z etykiety pola nagłówek: nazwa, plakietka
// statusu i przycisk „i" — wstawiony do `<label>` PRZED samym polem. Etykieta bez atrybutu
// `for` wskazuje pierwszy etykietowalny element w swoim wnętrzu, a tym stał się przycisk.
// Zmierzone przed poprawką (P-BRAMKI-5, 2026-09-30): `label.control` = `BUTTON.clcr-info-button`
// dla `collectionStartVoidDiscarded`, `stoneTwoCollectionsConfirmed`, `age`, `V24`; klik
// w nazwę pola zbiórki nie zaznaczał pola, tylko otwierał dymek pomocy.
//
// Reguła po poprawce: etykieta wskazuje AKTYWNĄ kontrolkę pola. Zwykle to samo pole; gdy pole
// wyboru dostało listę odpowiedzi („Tak — potwierdzam / Nie / Nie wiem", `#ui_<id>_answer`),
// etykieta wskazuje listę — klik w nazwę daje jej fokus i NICZEGO nie potwierdza. Ukryte pole
// wyboru pod listą nie może się przełączyć kliknięciem w tekst.

async function otworzKalkulator(page, { tryb }) {
  await page.route(
    /^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.sheetjs\.com|cdn\.jsdelivr\.net)\//,
    (route) => route.abort(),
  );
  if (tryb === 'zgodnosci') {
    await page.addInitScript(() => {
      window.__CLCR_TEST_LEGACY_BROAD = true;
    });
  }
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'domcontentloaded' });
  const gosc = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  await gosc.waitFor({ state: 'visible' });
  await gosc.evaluate((przycisk) => przycisk.click());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => (
    Boolean(window.ClcrUiWorkflow)
    && typeof window.applyVersion === 'function'
    && document.documentElement.classList.contains('clcr-workflow-ready')
  ));
  if (tryb === 'zgodnosci') {
    await page.evaluate(() => window.applyVersion('pro'));
    await page.waitForFunction(() => window.currentVersion === 'pro');
  } else {
    await page.evaluate((id) => window.ClcrUiWorkflow.selectFormula(id), tryb);
    await page.waitForFunction((id) => (
      window.ClcrUiWorkflow?.state?.activeFormulaId === id
      && document.getElementById('formulaPicker')?.value === id
    ), tryb);
  }
  await czekajNaUstabilizowanyUklad(page);
}

const nazwa = (page, id) => page.locator(`#clcr-label-${id}`);
const dymek = (page, id) => page.locator(`#clcr-help-${id}`);
const info = (page, id) => page.locator(`.clcr-field[data-clcr-field-id="${id}"] .clcr-info-button`);

test.describe('etykiety pól Klirensu wskazują pole, nie przycisk „i"', () => {

  test('klik w nazwę pola wyboru przełącza pole, a „i" tylko otwiera pomoc', async ({ page }) => {
    await otworzKalkulator(page, { tryb: 'zgodnosci' });
    const pole = page.locator('#collectionStartVoidDiscarded');
    await expect(pole).not.toBeChecked();

    await kliknij(nazwa(page, 'collectionStartVoidDiscarded'));
    await expect(pole, 'klik w nazwę zaznacza pole').toBeChecked();
    await expect(dymek(page, 'collectionStartVoidDiscarded'), 'klik w nazwę nie otwiera pomocy').toBeHidden();

    await kliknij(nazwa(page, 'collectionStartVoidDiscarded'));
    await expect(pole, 'drugi klik odznacza — zwykłe zachowanie etykiety').not.toBeChecked();

    await kliknij(info(page, 'collectionStartVoidDiscarded'));
    await expect(dymek(page, 'collectionStartVoidDiscarded'), '„i" nadal otwiera pomoc').toBeVisible();
    await expect(pole, 'klik w „i" wewnątrz etykiety nie przełącza pola').not.toBeChecked();
  });

});

test.describe('ekran telefonu', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

});
