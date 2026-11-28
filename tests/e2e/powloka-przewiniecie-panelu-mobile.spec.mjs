import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { najdalej, otworzPowloke, pacjentNaStart, powrotNaStart, przewin } from '../support/powloka-przewiniecie.mjs';

// P-PANEL-PRZEWINIECIE na widoku telefonu (projekt mobile-chromium): panel powłoki wraca tam, gdzie go zostawiono.
// Zmierzone przed zmianą: ramka Start 513 → 0 po Start → DocPro → Start. Desktop, cel nawigacji i lista pacjentów:
// powloka-przewiniecie-panelu.spec.mjs. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PanelPrzewinMobile!26';

test('telefon: powrót na Start stoi tam, gdzie go zostawiono, od pierwszej widocznej klatki — także pod przebudowaną kartą i na dole strony', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await otworzPowloke(page, HASLO);
  await pacjentNaStart(start);
  // Pierwszy powrót po wpisaniu pacjenta zawsze odtwarza sesję w Start (Gp_p), a ta przebudowuje kartę szacowanego
  // spożycia: na czas odtworzenia bez wiersza historii (−252 px; od P-SPOZYCIE-POWROT wiersz wraca przed pierwszą
  // klatką). Okno tuż pod kartą: odtworzenie przewinięcia musi wyprzedzić tę przebudowę — ustawione po niej trafiało
  // w skrócony dokument i cały widok stał 252 px dalej, także po oknie powrotu.
  const podKarta = await start.evaluate(() => {
    const karta = document.getElementById('intakeSection').getBoundingClientRect();
    return Math.round(karta.bottom + window.scrollY + 40);
  });
  await powrotNaStart(page, start, podKarta, 'telefon, tuż pod kartą szacowanego spożycia');
  await powrotNaStart(page, start, 513, 'telefon, 513 px jak w pomiarze');
  // Odtworzenie przewija ramkę w dół; dock powłoki nie może przy tym zniknąć.
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  await expect(page.locator('#mobileBottomDock')).not.toHaveClass(/is-hidden/);
  expect(await start.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'bez poziomego przewijania').toBe(true);
  await powrotNaStart(page, start, await najdalej(start), 'telefon, sam dół strony');
});

test('telefon: przewinięta Analiza pacjenta wraca na tę samą wysokość po sprawdzeniu sejfu', async ({ page }) => {
  test.setTimeout(150_000);
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await choosePatient(frame, 'Antoni');
  await showRestoredAnalysis(frame);
  await expect(frame.locator('#weight')).toHaveValue('46');
  expect(await przewin(frame, 513)).toBe(513);
  const link = async href => (await visibleChromeMenu(page)).locator('a[href="' + href + '"]').click();
  await link('docpro.html');
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaVault?.isUnlocked());
  await link('index.html');
  await frame.waitForFunction(id => window.VildaDataImportExport &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring &&
    sessionStorage.getItem('vildaCurrentPatientId') === id &&
    document.querySelector('.main-content').dataset.vhomeScreen === 'analysis' &&
    !document.documentElement.classList.contains('vilda-panel-powrot'), ids.a);
  await expect(frame.locator('#weight')).toHaveValue('46');
  expect(await frame.evaluate(() => window.scrollY)).toBe(513);
});
