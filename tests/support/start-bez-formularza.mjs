// P-START-BEZ-FORMULARZA: Start z Gabinetem nie maluje pierwotnego formularza, zanim Gabinet wybierze ekran.
// Próbnik w każdej klatce okna głównego patrzy na dokument Startu (ramka powłoki albo samodzielny index.html).
// Klatka, w której nieprzezroczysty szkielet powłoki zasłania ramkę, się nie liczy. Wyłącznie fikcyjne dane.
import { expect } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalAccount, shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';

export async function blockForeignOrigins(context, baseURL) {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
}

export async function watchNativeForm(page) {
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const probe = window.__startBezFormularza = { observed: 0, exposed: [], screens: [] };
    const t0 = performance.now();
    function startDocument() {
      const pane = document.querySelector('iframe.app-pane[title="Start"]');
      if (!pane) return document.getElementById('calcForm') ? window : null;
      if (pane.hidden) return null;
      const skeleton = document.getElementById('appShellSkeleton');
      if (skeleton && !skeleton.hidden && getComputedStyle(skeleton).display !== 'none') return null;
      try { return pane.contentWindow; } catch { return null; }
    }
    function sample() {
      const win = startDocument(), doc = win?.document;
      const main = doc?.querySelector('.main-content'), form = doc?.getElementById('calcForm');
      if (main && form) {
        const screen = main.dataset.vhomeScreen || null;
        if (screen) {
          if (probe.screens.at(-1) !== screen) probe.screens.push(screen);
        } else {
          probe.observed++;
          const painted = win.getComputedStyle(main).visibility === 'visible' && form.getClientRects().length > 0 &&
            !doc.documentElement.classList.contains('vilda-auth-locked');
          if (painted && probe.exposed.length < 20) {
            probe.exposed.push(`${Math.round(performance.now() - t0)} ms, ${doc.readyState}` +
              (doc.documentElement.classList.contains('vilda-home-workspace') ? ', układ Gabinetu' : ''));
          }
        }
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
}

export function readProbe(page) {
  return page.evaluate(() => ({ ...window.__startBezFormularza }));
}

// In the shell the fixture grants the fictional plan only when the test asks for it.
// Until then the reloaded Start pane is still checking its subscription, uncovered by
// the shell: the window in which a cold reload used to paint the native form.
async function waitInCheck(page) {
  await expect.poll(async () => (await readProbe(page)).observed, { timeout: 30_000 }).toBeGreaterThan(2);
}

async function expectStartWithoutForm(page, start, heading) {
  await useSavedFixturePlan(start);
  await expect(heading).toBeVisible({ timeout: 30_000 });
  const result = await readProbe(page);
  expect(result.observed, 'odsłonięte klatki przed ekranem Gabinetu').toBeGreaterThan(0);
  expect(result.exposed, 'klatki z pierwotnym formularzem').toEqual([]);
  expect(result.screens[0]).toBe('start');
  expect(await start.evaluate(() => document.documentElement.classList.contains('vhome-booting'))).toBe(false);
}

export async function reloadShellStart(page) {
  await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await watchNativeForm(page);
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await waitInCheck(page);
  await expectStartWithoutForm(page, start,
    page.frameLocator('iframe.app-pane[title="Start"]').getByRole('heading', { name: 'Rozpocznij pracę' }));
}

export async function reloadStandaloneStart(page) {
  await createFictionalAccount(page);
  await watchNativeForm(page);
  await page.reload({ waitUntil: 'load' });
  await expectStartWithoutForm(page, page, page.getByRole('heading', { name: 'Rozpocznij pracę' }));
}

export async function signInToStandaloneStart(page) {
  await createFictionalAccount(page);
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.evaluate(() => window.VildaVault.lock('user'));
  await watchNativeForm(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() &&
    document.documentElement.classList.contains('vilda-auth-locked'));
  await page.evaluate(({ id, password }) => window.VildaVault.unlockUser(id, password),
    { id: userId, password: FICTIONAL_VAULT_PASSWORD });
  await expectStartWithoutForm(page, page, page.getByRole('heading', { name: 'Rozpocznij pracę' }));
}

// Without a Gabinet screen the native form is the page itself.
export async function expectNativeFormShown(page) {
  await expect(page.locator('#calcForm #firstName')).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => [
    document.documentElement.classList.contains('vhome-booting'),
    getComputedStyle(document.querySelector('.main-content')).visibility,
    document.querySelector('.main-content').dataset.vhomeScreen || null,
  ])).toEqual([false, 'visible', null]);
}
