import { expect, test } from '@playwright/test';

// P-DOCPRO-PRO-LADOWANIE (zgłoszenie właściciela 2026-12-10): przy pierwszym wejściu do DocPro po
// uruchomieniu aplikacji subskrybent PRO widział przez chwilę baner „DocPro wymaga planu Vilda PRO”,
// zanim plan został potwierdzony. Skrypt startowy szukał sesji sejfu w localStorage, a sejf zapisuje
// ją w sessionStorage karty. Zmierzone przed poprawką: baner od ok. 0,14 s do potwierdzenia planu.
// Test używa prawdziwej sesji sejfu i zapisuje dla niej podpowiedź PRO; potwierdzenie podpisu tokenu
// symuluje 0,6 s po DOMContentLoaded (prawdziwego tokenu PRO nie da się tu podpisać).
//
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#DocproProLadowanie!26';

async function przygotuj(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && url.hostname !== 'localhost'
    && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
    // Dziennik bramki PRO od pierwszej klatki dokumentu: zapisuje każdą zmianę widoczności.
    const t0 = performance.now(), log = window.__bramkaPro = [];
    let last = '';
    const widoczny = el => Boolean(el) && getComputedStyle(el).display !== 'none';
    const zapisz = () => {
      if (!document.documentElement) return;
      const wiersz = {
        baner: widoczny(document.getElementById('proGateBanner')),
        ladowanie: widoczny(document.getElementById('proGateLoading')),
        tresc: widoczny(document.querySelector('.main-content > .container')),
        jest: Boolean(document.getElementById('proGateBanner')),
      };
      const key = JSON.stringify(wiersz);
      if (key !== last) { last = key; log.push({ t: Math.round(performance.now() - t0), ...wiersz }); }
    };
    new MutationObserver(zapisz).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const klatka = () => { zapisz(); if (performance.now() - t0 < 6000) requestAnimationFrame(klatka); };
    requestAnimationFrame(klatka);
    if (sessionStorage.getItem('e2e-potwierdz-pro') !== '1') return;
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => {
      const access = window.VildaProAccess;
      access.hasAccess = () => true;
      access.getDisplayState = () => 'pro';
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { state: 'pro' } }));
    }, 600), { once: true });
  });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async pw => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  // Sesja sejfu leży w sessionStorage tej karty, tak jak w powłoce aplikacji.
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('vilda-vault-session-v2') || 'null')?.userId || null);
}

test('plan PRO zapamiętany na urządzeniu: ekran ładowania zamiast banera, potem DocPro', async ({ page }) => {
  const uid = await przygotuj(page);
  expect(uid).toBeTruthy();
  await page.evaluate(user => {
    localStorage.setItem('vilda-pro-ui-hint-v1:' + user, JSON.stringify({ pro: true, until: Date.now() + 864e5 }));
    sessionStorage.setItem('e2e-potwierdz-pro', '1');
  }, uid);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveClass(/vilda-pro-active/, { timeout: 15_000 });
  const log = await page.evaluate(() => window.__bramkaPro);
  const odBody = log.filter(row => row.jest);
  expect(odBody.length).toBeGreaterThan(0);
  expect(odBody.filter(row => row.baner), JSON.stringify(log)).toEqual([]);
  expect(odBody[0], JSON.stringify(log)).toMatchObject({ ladowanie: true, tresc: false });
  expect(odBody.at(-1), JSON.stringify(log)).toMatchObject({ baner: false, ladowanie: false, tresc: true });
  await expect(page.locator('#proGateLoading')).toBeHidden();
  await expect(page.locator('#proGateBanner')).toBeHidden();
  await expect(page.locator('#proGateLoading')).toHaveAttribute('role', 'status');
});

test('bez planu PRO na urządzeniu: baner od pierwszej klatki, bez ekranu ładowania', async ({ page }) => {
  expect(await przygotuj(page)).toBeTruthy();
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('html')).toHaveClass(/vilda-pro-inactive/);
  await expect(page.locator('#proGateBanner')).toBeVisible();
  await page.waitForTimeout(1500);
  const log = await page.evaluate(() => window.__bramkaPro);
  const odBody = log.filter(row => row.jest);
  expect(odBody.filter(row => row.ladowanie), JSON.stringify(log)).toEqual([]);
  expect(odBody.filter(row => row.tresc), JSON.stringify(log)).toEqual([]);
  expect(odBody.at(-1), JSON.stringify(log)).toMatchObject({ baner: true });
  await expect(page.locator('html')).not.toHaveClass(/vilda-pro-pending/);
});
