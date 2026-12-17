import { expect, test } from '@playwright/test';
import { atrapaSynchronizacji, zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';
import { fixturePreferences, FICTIONAL_VAULT_PASSWORD } from '../support/centile-live-fixture.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 45_000 });

// Poprzedni kontroler zna numery wersji, ale jeszcze nie obsługuje VILDA_UPDATE_CHECK.
// Nowy worker ma pełny precache i wszystkie produkcyjne kontrole aktywacji.
const previousWorker = `
  const SW_VERSION = 'previous';
  self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
  self.addEventListener('message', event => {
    if (event.data.type === 'VILDA_WERSJA') event.ports[0].postMessage({type: 'VILDA_WERSJA', wersja: SW_VERSION});
  });
`;

test('po zalogowaniu powłoka wykrywa instalację rozpoczętą przed podpięciem nasłuchu i aktualizuje z Ustawień', async ({ context, page: first }) => {
  test.setTimeout(240_000);
  const site = await startPwaUpdateServer({ initialWorker: previousWorker });
  try {
    await zaakceptujRegulamin(context);
    await atrapaSynchronizacji(context, { slotNaSerwerze: false });
    await fixturePreferences(first, { pro: false });
    await first.goto(site.origin + '/index.html');
    await first.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady() && navigator.serviceWorker.controller);
    await first.evaluate(password => window.VildaVault.createUser(password, {
      label: 'Fikcyjny sejf testu aktualizacji', iterations: 10000,
    }), FICTIONAL_VAULT_PASSWORD);

    // Nowa karta bez sesji pierwszej strony. Rejestrację oddajemy powłoce
    // dopiero po prawdziwym updatefound, tak jak przy trwającym wdrożeniu.
    const page = await context.newPage();
    await first.close();
    await fixturePreferences(page, { pro: false });
    await page.addInitScript(() => {
      if (window !== window.top || location.hash !== '#/start') return;
      const sw = navigator.serviceWorker, register = sw.register.bind(sw);
      sw.register = async (url, options) => {
        const registration = await register(url, options);
        await new Promise(resolve => { window.__beginInstallation = resolve; });
        const started = new Promise(resolve => {
          registration.addEventListener('updatefound', resolve, { once: true });
        });
        await registration.update();
        await started;
        window.__installationAtLogin = registration.installing?.state;
        return registration;
      };
    });
    await page.goto(site.origin + '/app.html#/start');
    const login = page.locator('#vilda-auth-ui-root');
    await login.getByRole('button', { name: /Fikcyjny sejf testu aktualizacji/u }).click();
    await page.waitForFunction(() => !!window.__beginInstallation);
    const next = site.deployNextVersion().replace('pwa-kalorii-shell-v', '');
    await page.evaluate(() => window.__beginInstallation());
    await page.waitForFunction(() => window.__installationAtLogin === 'installing', null, { timeout: 45_000 });
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state),
      { timeout: 120_000 }).toBe('installed');
    await expect(page.locator('#sw-update-banner')).toBeHidden();
    await login.locator('input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
    await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
    await expect(page.locator('#sw-refresh')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => window.__vildaServiceWorkerClientLifecycle.waitingPromptCount)).toBe(1);

    await page.evaluate(() => { location.hash = '#/ustawienia'; });
    const section = page.frameLocator('iframe[title="Ustawienia"]').locator('#settings-section-update');
    await expect(section).toBeVisible({ timeout: 30_000 });
    if (await section.getAttribute('open') === null) await section.locator('summary').click();
    const apply = section.locator('#appUpdateApplyBtn');
    await expect(apply).toBeEnabled({ timeout: 30_000 });
    await expect(section.locator('#appUpdateTitle')).toHaveText(`Nowa wersja ${next} jest gotowa`);
    await Promise.all([page.waitForEvent('load', { timeout: 90_000 }), apply.click()]);
    await expect(section.locator('#appUpdateVersion')).toHaveText(next, { timeout: 60_000 });
  } finally { await site.close(); }
});
