// P-KOPIA-DO-POTWIERDZENIA na prawdziwych stronach: synchronizacja jest włączona, ale serwer odmawia (brak PRO).
// Zapis pacjenta ma dać plik kopii mimo świeżego pliku sprzed doby, a Ustawienia mają mówić prawdę o chmurze.
import { expect, test } from '@playwright/test';
import { createFictionalAccount, FICTIONAL_VAULT_PASSWORD } from '../support/centile-live-fixture.mjs';

test.use({ timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });

test('kopia po zapisie i opis w Ustawieniach: odmowa serwera', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await createFictionalAccount(page);
  const files = []; page.on('download', d => files.push(d.suggestedFilename()));
  await page.evaluate(async () => {
    const id = window.VildaVault.getCurrentUser().userId, now = Date.now(), dayAgo = new Date(now - 86400000).toISOString();
    localStorage.setItem('vilda-sync-enabled-v1', 'true');
    localStorage.setItem('vilda-cloud-copy-v1:' + id, JSON.stringify({ c: now - 25 * 3600000, d: now - 3600000, r: now - 3600000 }));
    // Dawna reguła „raz na 7 dni”: świeże lastSyncAt i plik sprzed doby wstrzymywały kopię.
    window.VildaSync.getSyncStatus = async () => ({ registered: true, lastSyncAt: new Date().toISOString() });
    let prefs = { autoBackupEnabled: true, autoBackupIntervalMin: 5, lastVaultBackupAtISO: dayAgo, lastSafeguardBackupAtISO: dayAgo };
    window.VildaFileExport.setStorageAdapter({ getPrefs: async () => prefs, putPrefs: async (_, next) => { prefs = next; }, getFolderHandle: async () => null });
    await window.VildaVault.savePatient({ name: 'Fikcyjna Karta Kopii', user: { firstName: 'Fikcyjna', lastName: 'Karta', age: 9, sex: 'F', weight: 30 } });
  });
  await expect.poll(() => files.length, { timeout: 20000 }).toBe(1);

  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  const status = page.locator('#autoBackupStatus');
  await expect(status).toContainText('Chmura:');
  await expect(status).toContainText('serwer nie przyjął zmian (sprawdź plan PRO)');
  await expect(status).toContainText('ostatnie potwierdzone wysłanie 1 dzień temu');
  await expect(status).toContainText('powstaje kopia plikowa');
});

// Prawdziwy sejf zmienia sesję w chwili odblokowania, dlatego ten przypadek wymaga prawdziwej strony.
// Czas ponownego sprawdzenia (2 minuty) skraca tylko test.
test('niepotwierdzona zmiana dostaje plik po ponownym otwarciu: blokada i odblokowanie', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = (callback, delay, ...rest) => real(callback, delay === 120000 ? 3000 : delay, ...rest);
  });
  await createFictionalAccount(page);
  const files = []; page.on('download', d => files.push(d.suggestedFilename()));
  await page.evaluate(() => {
    const id = window.VildaVault.getCurrentUser().userId, old = Date.now() - 20 * 60000;
    localStorage.setItem('vilda-sync-enabled-v1', 'true');
    localStorage.setItem('vilda-cloud-copy-v1:' + id, JSON.stringify({ c: old - 1000, s: old - 1000, d: old, l: old }));
  });
  await page.evaluate(async haslo => {
    const vault = window.VildaVault, id = vault.getCurrentUser().userId;
    vault.lock('manual'); await vault.unlockUser(id, haslo);
  }, FICTIONAL_VAULT_PASSWORD);
  await expect.poll(() => files.length, { timeout: 25000 }).toBe(1);
  expect(await page.evaluate(() => window.VildaSyncIntegration.getCloudCopyStatus().uncopied)).toBe(false);
});
