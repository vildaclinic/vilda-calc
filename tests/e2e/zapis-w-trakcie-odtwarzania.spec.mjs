import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// Powód wyłączonego „Zapisz dane” od wejścia na stronę do końca odtwarzania. Tylko fikcyjny pacjent.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

async function recordTips(page) {
  await page.addInitScript(() => {
    window.__tips = [];
    const read = () => {
      const tip = document.getElementById('saveDataBtnSidebar')?.getAttribute('data-tip');
      if (document.getElementById('saveDataBtnSidebar')?._cfBound && window.__tips.at(-1) !== tip) window.__tips.push(tip);
    };
    new MutationObserver(read).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tip'] });
  });
}

test('po odświeżeniu zalogowana osoba widzi przywracanie danych, a nie brak danych ani logowania', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true, autoBackup: false });
  await loadPatient(page, ids.a, 'restore');
  await recordTips(page);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await expect(page.locator('#weight')).toHaveValue('46');
  await expect(page.locator('#saveDataBtnSidebar')).not.toHaveAttribute('data-tip');
  const tips = await page.evaluate(() => window.__tips);
  expect(tips.filter(Boolean).length).toBeGreaterThan(0);
  expect(tips.filter(tip => tip && !tip.startsWith('Trwa przywracanie danych pacjenta'))).toEqual([]);
});

test('gdy plik logowania się nie wczyta, „Zapisz dane” nie czeka bez końca', async ({ page }) => {
  await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true, autoBackup: false });
  await page.route(/vilda_auth_ui\.js/, route => route.abort());
  await page.reload({ waitUntil: 'load' });
  expect(await page.evaluate(() => window.VildaSession.hasSessionKey() && !window.VildaAuthUI)).toBe(true);
  await expect(page.locator('#saveDataBtnSidebar')).toHaveAttribute('data-tip', 'Zaloguj się, aby zapisywać dane pacjentów.');
});

for (const path of ['index.html', 'terminarz.html']) test(`${path}: osoba niezalogowana nadal widzi prośbę o logowanie`, async ({ page }) => {
  await recordTips(page);
  await page.goto('/' + path, { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.());
  expect(await page.evaluate(() => window.VildaSession.isRestoringLogin())).toBe(false);
  if (path === 'index.html') {
    const tips = await page.evaluate(() => window.__tips);
    expect(tips[0]).toBe('Zaloguj się, aby zapisywać dane pacjentów.');
    expect(tips.filter(tip => tip?.startsWith('Trwa przywracanie'))).toEqual([]);
  }
  await page.evaluate(() => document.getElementById('saveDataBtnSidebar').click());
  await expect(page.getByText('Zapisywanie danych jest zarezerwowane dla zalogowanych użytkowników.', { exact: true })).toHaveCount(1);
});

test('strona bez formularza: w trakcie odtwarzania logowania „Zapisz dane” mówi o przywracaniu', async ({ page }) => {
  await page.goto('/terminarz.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.());
  // Trwające odtwarzanie: karta ma zapis sesji, sejf jest jeszcze zamknięty, a start logowania się nie skończył.
  await page.evaluate(() => {
    sessionStorage.setItem('vilda-vault-session-v2', JSON.stringify({ v: 2, loginId: 'fikcyjne-logowanie' }));
    window.VildaAuthUI.isBootReady = () => false;
    document.getElementById('saveDataBtnSidebar').click();
  });
  await expect(page.getByText('Trwa przywracanie danych pacjenta. Poczekaj chwilę i zapisz ponownie.', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Zapisywanie danych jest zarezerwowane dla zalogowanych użytkowników.', { exact: true })).toHaveCount(0);
});
