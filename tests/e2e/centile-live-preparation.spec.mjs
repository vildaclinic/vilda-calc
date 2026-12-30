import { expect, test } from '@playwright/test';
import { selectAnalysisChart, createFictionalVault, loadPatient } from '../support/centile-live-fixture.mjs';

// Natywne klatki i zadania przeglądarki, bez zamrożonego zegara. Wszyscy pacjenci pochodzą z fikcyjnego sejfu fixture.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(120_000);

const CARD = '.vilda-centile-live-card';
const DIALOG = '.vilda-centile-live-dialog';

async function ready(page, patientId) {
  await selectAnalysisChart(page);
  await expect.poll(() => page.evaluate(() => window.VildaCentileLivePanel?.getState()), { timeout: 30_000 })
    .toMatchObject({ status: 'ready', patientId });
  await expect(page.locator(`${CARD} svg.vilda-centile-live-preview`)).toBeVisible();
}

async function frames(page, count = 4) {
  await page.evaluate(count => new Promise(resolve => {
    function next() { if (--count <= 0) resolve(); else requestAnimationFrame(next); }
    requestAnimationFrame(next);
  }), count);
}

// Wstrzymujemy jedynie dostarczenie wyniku rzeczywistego preparera. Dzięki temu
// kliknięcie przed końcem i późne zakończenie po blokadzie są deterministyczne.
async function holdPreparation(page) {
  await page.evaluate(() => {
    const api = window.VildaCentileLiveRender;
    const prepare = api.prepareContentBounds;
    window.__heldCentilePreparations = [];
    let release;
    // Po zwolnieniu przepuszczamy także kolejne odświeżenia: mogą zastąpić
    // poprzedni wynik już po jednorazowym wywołaniu release w teście.
    const gate = new Promise(resolve => { release = resolve; });
    api.prepareContentBounds = function (...args) {
      const actual = prepare.apply(this, args);
      const item = { actual, cancelled: 0, prioritized: 0, release, outcome: null };
      window.__heldCentilePreparations.push(item);
      return {
        promise: actual.promise.then(async result => { item.outcome = result.status; await gate; return result; }),
        cancel() { item.cancelled += 1; actual.cancel(); },
        prioritize() { item.prioritized += 1; actual.prioritize(); },
      };
    };
  });
}

async function waitPreparation(page) {
  await expect.poll(() => page.evaluate(() => window.__heldCentilePreparations.length)).toBeGreaterThan(0);
}

test('oczekujące powiększenie jest anulowane przez clear i późny wynik nie pokazuje poprzedniego pacjenta', async ({ page }) => {
  const { ids } = await createFictionalVault(page);
  await holdPreparation(page);
  await loadPatient(page, ids.a);
  await ready(page, ids.a);
  expect(await page.evaluate(() => window.__heldCentilePreparations.length)).toBe(0);
  await page.locator('.vilda-centile-live-expand').click();
  await waitPreparation(page);
  await expect.poll(() => page.evaluate(() => window.__heldCentilePreparations.some(item => item.prioritized > 0))).toBe(true);
  await page.evaluate(() => { window.clearAllData(); });
  await expect(page.locator(CARD)).toHaveCount(0);
  const cancelled = await page.evaluate(() => window.__heldCentilePreparations.some(item => item.cancelled > 0));
  expect(cancelled).toBe(true);
  await page.evaluate(() => { for (const item of window.__heldCentilePreparations) item.release(); });
  await frames(page);
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await expect(page.locator(CARD)).toHaveCount(0);
});

test('blur i natychmiastowe powiększenie pokazują ostatnią zatwierdzoną wartość', async ({ page }) => {
  const { ids } = await createFictionalVault(page);
  await loadPatient(page, ids.a);
  await ready(page, ids.a);
  await page.locator('#height').fill('171');
  // Jedno zadanie przeglądarki: kliknięcie poprzedza debounce i odczyt sejfu.
  await page.evaluate(() => {
    document.getElementById('height').blur();
    document.querySelector('.vilda-centile-live-expand').click();
  });
  await expect(page.locator(DIALOG)).toBeVisible();
  const interaction = page.locator(`${DIALOG} .vilda-centile-live-interaction`).first();
  await interaction.focus();
  await interaction.press('End');
  await expect(page.locator(`${DIALOG} .vilda-centile-live-tooltip-reading`).first()).toContainText('171 cm');
  await page.locator(`${DIALOG} .vilda-centile-live-close`).click();
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await expect(page.locator(`${CARD} .vilda-centile-live-preview-point[data-value="171"]`)).toBeVisible();
});
