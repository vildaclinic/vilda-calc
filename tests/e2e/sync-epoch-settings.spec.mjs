import { expect, test } from '@playwright/test';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

const password = 'Fikcyjne!Test-Kartoteki-2026';

test('przygotowanie zabezpieczenia wymaga zachowanego kodu, a blokada usuwa go z ekranu', async ({ context, page }) => {
  const transfers = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/v4/')) transfers.push(url.pathname);
    if (url.hostname === '127.0.0.1') return route.continue();
    return route.abort();
  });
  await context.routeWebSocket(/^wss:/, socket => socket.close());
  await page.goto('/ustawienia.html');
  await page.evaluate(async pw => {
    await window.VildaVault.createUser(pw, { label: 'Fikcyjne konto', iterations: 10000 });
    const overlay = document.getElementById('vilda-auth-ui-root');
    if (overlay) overlay.style.display = 'none';
    document.getElementById('settings-section-sync').open = true;
  }, password);
  const panel = page.locator('#syncEpochSettings');
  await expect(panel).not.toHaveAttribute('hidden', '');
  await panel.locator('summary').click();
  await expect(panel.locator('#syncEpochVerification')).toBeHidden();
  await expect(panel.locator('#syncEpochReview')).toBeHidden();
  await expect(panel.getByRole('button', { name: 'Włącz zabezpieczenie' })).toHaveCount(0);
  await panel.getByLabel('Hasło do konta', { exact: true }).fill(password);
  await panel.locator('#syncEpochPrepare').click();
  await expect(panel.locator('#syncEpochCode')).toHaveValue(/^vsr4\./);
  await expect(panel.locator('#syncEpochPrepare')).toBeHidden();
  await expect(panel.getByRole('button', { name: 'Przygotuj kod odzyskiwania' })).toHaveCount(0);
  await expect(panel.locator('#syncEpochKeepPasskeysRow')).toBeHidden();
  await panel.locator('#syncEpochConfirm').fill('fikcyjna-błędna-kopia');
  await panel.locator('#syncEpochActivate').click();
  await expect(panel.getByRole('status')).toContainText('dokładną kopię');
  expect(transfers).toEqual([]);
  await page.evaluate(() => window.VildaVault.lock('user'));
  await expect(panel).toBeHidden();
  await expect(panel.locator('#syncEpochCode')).toHaveValue('');
  await expect(panel.locator('#syncEpochPassword')).toHaveValue('');
  await expect(panel.locator('#syncEpochConfirm')).toHaveValue('');
});
