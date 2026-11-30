import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const skryptDiety = fileURLToPath(new URL('../../vilda_home_diet.js', import.meta.url));
const budzetGotowosci = 4000;

async function uruchomDiete(page) {
  await page.clock.install();
  await page.route('**/test-diet-shell.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<iframe class="app-pane" name="start" title="Start" src="/test-diet-start.html"></iframe>',
  }));
  await page.route('**/test-diet-start.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<main id="analiza">
      <h1 id="vhomeAnalysisHeading">Analiza</h1>
      <div id="vhomeMainCards"></div>
      <section id="metabolicSummarySection">
        <button id="dietRecommendationsBtn">Zalecenia</button>
        <div id="dietRecommendationsContent"></div>
      </section>
      <section id="planCard">
        <div id="planResults">
          <div class="plan2-hero"><span class="plan2-n">1600</span> <span class="plan2-u">kcal</span></div>
        </div>
      </section>
    </main>`,
  }));
  await page.goto('/test-diet-shell.html');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const start = page.frame({ name: 'start' });
  await start.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.VildaHomeWorkspace = {};
    window.VildaVault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne-konto' }) };
    window.VildaAuthUI = { isBootReady: () => true };
    window.VildaProAccess = { hasAccess: () => true };
    window.VildaPersistence = { readPreferenceJSON: () => ({}), isAutosaveSuppressed: () => false };
    window.probaDiety = { odczyty: 0, czekaNaOdtworzenie: true };
    window.VildaDataImportExport = {
      getApplyLoadedDataSequence: () => 1,
      isMainSessionRestorePending() {
        window.probaDiety.odczyty += 1;
        return window.probaDiety.czekaNaOdtworzenie;
      },
    };
  });
  await start.addScriptTag({ path: skryptDiety });
  await page.clock.runFor(32);
  return start;
}

function liczbaOdczytow(start) {
  return start.evaluate(() => window.probaDiety.odczyty);
}

async function zakonczOdtworzenie(page, start) {
  await start.evaluate(() => {
    window.probaDiety.czekaNaOdtworzenie = false;
    document.dispatchEvent(new Event('vilda:initial-main-session-restore-settled'));
  });
  await page.clock.runFor(64);
  await expect(start.getByRole('button', { name: 'Otwórz plan żywieniowy' })).toBeEnabled();
  await expect(start.getByRole('button', { name: 'Kopiowanie i raport PDF' })).toBeEnabled();
}

test('dieta kończy próby gotowości po czterech sekundach i zachowuje identyczny widok', async ({ page }) => {
  const start = await uruchomDiete(page);
  const podsumowanie = start.locator('#vhomeDietHomeSummary');
  const plan = start.getByRole('button', { name: 'Otwórz plan żywieniowy' });
  await expect(plan).toBeDisabled();
  await expect(podsumowanie.locator(':scope > *')).toHaveCount(1);
  const trescOczekiwania = await podsumowanie.evaluateHandle(node => node.firstElementChild);
  const odczytyNaStarcie = await liczbaOdczytow(start);

  await page.clock.runFor(1000);
  expect(await liczbaOdczytow(start)).toBeGreaterThan(odczytyNaStarcie);
  expect(await trescOczekiwania.evaluate(node => node.isConnected)).toBe(true);

  await page.clock.runFor(budzetGotowosci - 1000 + 128);
  const odczytyPoBudzecie = await liczbaOdczytow(start);
  await page.clock.runFor(5000);
  expect(await liczbaOdczytow(start)).toBe(odczytyPoBudzecie);
  expect(await trescOczekiwania.evaluate(node => node.isConnected)).toBe(true);
  await expect(plan).toBeDisabled();

  await zakonczOdtworzenie(page, start);
  await expect(podsumowanie).toContainText('1600');
  const gotowyWynik = await podsumowanie.evaluateHandle(node => node.firstElementChild);
  await start.evaluate(() => document.dispatchEvent(new Event('vilda:professional-summary-updated')));
  await page.clock.runFor(64);
  expect(await gotowyWynik.evaluate(node => node.isConnected)).toBe(true);
});

for (const miejsce of ['ramki Start', 'przodka karty']) {
  test(`dieta wstrzymuje sprawdzanie gotowości po ukryciu ${miejsce}`, async ({ page }) => {
    const start = await uruchomDiete(page);
    await page.clock.runFor(350);
    const odczytyPrzedUkryciem = await liczbaOdczytow(start);
    expect(odczytyPrzedUkryciem).toBeGreaterThan(0);

    const ukrywany = miejsce === 'ramki Start' ? page.locator('iframe.app-pane') : start.locator('#analiza');
    await ukrywany.evaluate(node => { node.hidden = true; });
    await expect(start.locator('#vhomeDietCard')).toBeHidden();
    await start.evaluate(() => document.dispatchEvent(new Event('vilda:professional-summary-updated')));
    await page.clock.runFor(1000);
    expect(await liczbaOdczytow(start)).toBe(odczytyPrzedUkryciem);

    await ukrywany.evaluate(node => { node.hidden = false; });
    await zakonczOdtworzenie(page, start);
    await expect(start.locator('#vhomeDietCard')).toBeVisible();
  });
}
