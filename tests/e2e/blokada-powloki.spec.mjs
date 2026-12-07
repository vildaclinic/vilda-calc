import { expect, test } from '@playwright/test';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expectShellSignIn, shellDocument, signIn } from '../support/bezczynnosc-karta.mjs';
import { rapidReceiptActions } from '../support/blokada-powloki.mjs';

// P-BLOKADA-POWLOKI — decyzja właściciela z 2026-12-03. Blokada z bezczynności i „Wyloguj się” w powłoce
// przenosiły całą kartę na samodzielny index.html. Ekran logowania wyglądał tak samo, więc po zalogowaniu lekarz
// pracował bez powłoki i w pokwitowaniu Szybkiej ścieżki nie było „Dodaj wyniki badań”. Teraz powłoka przeładowuje
// się na swoim adresie, na Starcie z ekranem logowania. Samodzielne strony nadal przechodzą na index.html.
// Prawdziwa powłoka, prawdziwy sejf; wyłącznie fikcyjne konto i fikcyjni pacjenci.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

function documentNavigations(page) {
  const paths = [];
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) paths.push(new URL(frame.url()).pathname); });
  return paths;
}

test('bezczynność przy otwartych Jednostkach lab.: karta zostaje w app.html, wraca na logowanie Startu, a po zalogowaniu Szybka ścieżka ma „Dodaj wyniki badań”', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await prepareGabinet(page);
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.VildaVault?.isUnlocked());
  const before = await shellDocument(page);
  const paths = documentNavigations(page);
  // Blokada z licznika bezczynności panelu obejmuje całą kartę (P-BEZCZYNNOSC-KARTA).
  await lab.evaluate(() => window.VildaVault.lock('idle'));
  await expectShellSignIn(page, before);
  expect(paths.filter(path => path !== '/app.html')).toEqual([]);

  await signIn(page);
  expect(new URL(page.url()).pathname).toBe('/app.html');
  expect(await rapidReceiptActions(page)).toEqual([
    'Następny pacjent', 'Skopiuj podsumowanie wyników', 'Dodaj wyniki badań', 'Otwórz kartę pacjenta',
  ]);
});

test('„Wyloguj się” w powłoce: karta zostaje w app.html na ekranie logowania Startu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await prepareGabinet(page);
  const before = await shellDocument(page);
  const paths = documentNavigations(page);
  await page.locator('button.chrome-menu-logout:visible').first().click();
  await expectShellSignIn(page, before);
  expect(paths.filter(path => path !== '/app.html')).toEqual([]);
});

test('samodzielna strona: blokada z bezczynności nadal prowadzi na ekran logowania index.html', async ({ page }) => {
  await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  // Pełna nawigacja kończy sesję dokumentu; na notatki.html to samo fikcyjne konto loguje się ponownie (#1217).
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.goto('/notatki.html', { waitUntil: 'load' }));
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await Promise.all([
    page.waitForURL(url => url.pathname === '/index.html', { waitUntil: 'load' }),
    page.evaluate(() => window.VildaVault.lock('idle')),
  ]);
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && !window.VildaVault.isUnlocked());
  await expect(page.locator('#vilda-auth-ui-root').getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ })).toBeVisible();
});
