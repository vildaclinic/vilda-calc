import { VAULT_RECORD_MODULES } from '../support/vault-record-modules.mjs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';

test.use({ timezoneId: 'Europe/Warsaw' });
test.beforeEach(prepareFictionalPlan);

test('Cloud-only keeps an unpaid change in this tab and downloads a recoverable encrypted backup only on request', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tests/fixtures/service-worker-runner.html');
  const origin = new URL(page.url()).origin;
  const billing = 'https://atrapa-workera.invalid';
  const password = 'Wyłącznie#Fikcyjne27!';
  const worker = utworzAtrapeWorkera({ tryb: 'v37a', eventsEnabled: true, originy: [origin] });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await podlaczAtrapeDoKontekstu(context, worker, { adres: billing });

  let paid = false, concurrentEdit = false;
  await context.route(billing + '/**/snapshot-commit?*', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    if (paid) {
      if (concurrentEdit) {
        concurrentEdit = false;
        await page.evaluate(() => window.VildaVault.savePatient({
          name: 'Druga Fikcyjna Karta', user: { firstName: 'Druga', lastName: 'Fikcyjna', age: 9, sex: 'F', weight: 34 },
        }));
      }
      return route.fallback();
    }
    await route.fulfill({ status: 402, headers: { 'Access-Control-Allow-Origin': origin }, json: { error: { code: 'pro_required' } } });
  });

  await page.evaluate(base => {
    window.VILDA_SYNC_WORKER_URL = base;
    localStorage.setItem('vilda-sync-enabled-v1', 'false');
  }, billing);
  for (const name of ['vilda_init.js', 'vilda_crypto.js', 'vilda_sync_epoch.js', ...VAULT_RECORD_MODULES,
    'vilda_epoch_sync.js', 'vilda_sync.js', 'vilda_sync_integration.js']) {
    await page.addScriptTag({ url: '/' + name });
  }
  await page.addStyleTag({ url: '/style.css' });
  await page.addStyleTag({ url: '/vilda_auth_ui.css' });
  const downloads = [];
  page.on('download', download => downloads.push(download));
  const result = await page.evaluate(async password => {
    const vault = window.VildaVault;
    const user = await vault.createUser(password, { label: 'Fikcyjna lekarka', iterations: 100000, deferServerContact: true });
    window.useFictionalPlan().setPlan('pro', new Date(Date.now() + 3600000).toISOString());
    await vault.setStorageMode(user.userId, 'cloud-only');
    vault.lock('manual');
    await vault.unlockUser(user.userId, password);
    const visit = await vault.savePatient({
      name: 'Wyłącznie Fikcyjna', user: { firstName: 'Wyłącznie', lastName: 'Fikcyjna', age: 8, sex: 'F', weight: 31 },
    });
    const error = await window.VildaSync.syncPush().then(() => null, err => err.code);
    return { memory: vault.isCloudOnlyAdapterActive(), error, visit: visit.snapshotId };
  }, password);
  expect(result.memory).toBe(true);
  expect(result.error).toBe('PRO_REQUIRED');
  const banner = page.getByRole('region', { name: 'Zapis w chmurze' });
  await expect(banner.getByRole('alert')).toContainText('Przed zamknięciem karty');
  const guarded = () => page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  expect(await guarded()).toBe(true);
  expect(downloads).toHaveLength(0);
  await page.clock.setFixedTime(new Date('2026-07-14T22:30:00Z')); // 15 July on the doctor's device.
  const started = page.waitForEvent('download');
  const downloadButton = banner.getByRole('button', { name: 'Pobierz zaszyfrowaną kopię' });
  await expect(banner).toHaveCSS('position', 'fixed');
  await expect(downloadButton).toBeInViewport();
  await downloadButton.click();
  const download = await started;
  expect(download.suggestedFilename()).toBe('kopia_sesji_2026-07-15.wiw');
  await page.clock.setSystemTime(new Date());
  const bytes = await readFile(await download.path(), 'utf8');
  expect(bytes).not.toContain('Wyłącznie');
  expect(bytes).not.toContain(result.visit);

  paid = true;
  concurrentEdit = true;
  const syncPush = () => page.evaluate(() => window.VildaSync.syncPush());
  expect((await syncPush()).action).toBe('registered');
  expect(await guarded()).toBe(true);
  await page.evaluate(() => window.VildaSync.syncPull());
  expect((await syncPush()).action).toBe('uploaded');
  await expect(banner).toHaveCount(0);
  expect(await guarded()).toBe(false);

  await page.evaluate(() => window.VildaVault.lock('manual'));
  const weight = await page.evaluate(async ({ envelope, password, visit }) => {
    const vault = window.VildaVault;
    await vault.restoreVaultBackup(envelope, password, { label: 'Odtworzona fikcyjna kopia' });
    const patients = await vault.listPatients();
    const card = await vault.getPatient(patients[0].patientId);
    return card.snapshots.find(row => row.snapshotId === visit)?.payload?.user?.weight;
  }, { envelope: JSON.parse(bytes), password, visit: result.visit });
  expect(weight).toBe(31);
});
