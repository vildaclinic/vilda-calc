// Diagnoza: kierunki przejść przy zwykłych ustawieniach i nasłuchu „unload”. Dane fikcyjne.
import { test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
const WK = process.env.TR.includes('safari');
test.use({ serviceWorkers: 'block', ...(WK ? {} : { channel: 'chromium', launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } }) });
test.setTimeout(90_000);
for (const [skad, cel] of [['/app.html', '/instrukcja.html'], ['/instrukcja.html', '/app.html'], ['/index.html', '/app.html'], ['/index.html', '/instrukcja.html'], ['/docpro.html', '/instrukcja.html'], ['/terminarz.html', '/app.html'], ['/app.html', '/app.html?x=1'], ['/instrukcja.html', '/index.html'], ['/notatki.html', '/instrukcja.html'], ['/app.html', '/index.html']])
  test(`${skad} ${cel}`, async ({ page }) => {
    page.on('dialog', d => d.accept().catch(() => {}));
    await createFictionalVault(page, { shell: true });
    if (skad !== '/app.html') { await page.goto(skad); await page.waitForFunction(() => window.VildaVault?.isUnlocked(), null, { polling: 100 }); }
    await page.waitForTimeout(5000);
    await page.evaluate(() => { addEventListener('unload', () => {}); });
    await page.evaluate(c => { location.href = c; }, cel);
    await page.waitForURL(u => u.pathname + u.search === cel);
    const r = await page.evaluate(() => new Promise(ok => { const t = performance.now(); requestAnimationFrame(() => { requestAnimationFrame(() => ok(Math.round(performance.now() - t))); }); setTimeout(() => ok('NIE'), 20000); }));
    console.log('PROBE kier', process.env.TR, skad, cel, 'raf', r);
  });
