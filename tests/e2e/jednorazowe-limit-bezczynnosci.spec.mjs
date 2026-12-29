import { expect, test } from '../support/test-czas.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Sesja jednorazowa działa na cudzym komputerze, więc zawsze kończy się po 20 minutach bezczynności, także gdy
// ktoś wcześniej oznaczył tę przeglądarkę jako zaufaną (limit 7 dni dotyczy tylko zwykłego konta). Dane fikcyjne.
test.use({ serviceWorkers: 'block' });
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

const MIN = 60_000;

async function wejdz(page, { jednorazowo, zaufana }) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady?.());
  await page.evaluate(async ([eph, zauf]) => {
    if (zauf) localStorage.setItem('vilda-trust-device-v1', '1');
    if (eph) window.VildaVault.setEphemeralMode(true);
    await window.VildaVault.createUser('Haslo-Testowe-123', { iterations: 1, label: 'Fikcyjna Lekarka' });
  }, [jednorazowo, zaufana]);
  await page.waitForFunction(() => window.VildaVault.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
}

const limity = (page) => page.evaluate(() => ({
  bezczynnosc: window.VildaAuthUI.effectiveIdleMs(),
  zapis: Date.parse(JSON.parse(sessionStorage.getItem('vilda-vault-session-v2')).expiresAtISO) - Date.now(),
}));

test('sesja jednorazowa w zaufanej przeglądarce: 20 minut, także po odświeżeniu i po ponownym zaznaczeniu zaufania', async ({ page }) => {
  await wejdz(page, { jednorazowo: true, zaufana: true });
  let l = await limity(page);
  expect(l.bezczynnosc).toBe(20 * MIN);
  expect(l.zapis).toBeLessThanOrEqual(20 * MIN);

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady?.());
  l = await limity(page);
  expect(l.bezczynnosc).toBe(20 * MIN);
  expect(l.zapis).toBeLessThanOrEqual(20 * MIN);

  await page.evaluate(() => window.VildaAuthUI.setTrustedDevice(true));
  l = await limity(page);
  expect(l.bezczynnosc).toBe(20 * MIN);
  expect(l.zapis).toBeLessThanOrEqual(20 * MIN);
});

test('zwykłe konto bez zmian: 7 dni w zaufanej przeglądarce, 20 minut w pozostałych', async ({ page }) => {
  await wejdz(page, { jednorazowo: false, zaufana: true });
  expect((await limity(page)).bezczynnosc).toBe(7 * 24 * 60 * MIN);
  await page.evaluate(() => window.VildaAuthUI.setTrustedDevice(false));
  expect((await limity(page)).bezczynnosc).toBe(20 * MIN);
});
