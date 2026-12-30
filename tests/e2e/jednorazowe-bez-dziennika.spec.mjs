import { expect, test } from '@playwright/test';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Sesja jednorazowa nie zostawia na cudzym komputerze dziennika dostępu, a dzienniki pozostawione przez wcześniejsze
// wersje znikają. Dziennik zwykłego konta zostaje nietknięty. Dane fikcyjne.
test.use({ serviceWorkers: 'block' });
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

async function gotowa(page, adres = '/index.html') {
  await page.goto(adres, { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaAuditLog && window.VildaAuthUI?.isBootReady?.());
}
const zaloz = (page, jednorazowo) => page.evaluate(async (eph) => {
  if (eph) window.VildaVault.setEphemeralMode(true);
  await window.VildaVault.createUser('Haslo-Testowe-123', { iterations: 1, label: 'Fikcyjna Lekarka' });
  await window.VildaAuditLog.log('patient.view', { patientId: 'fikcyjny-1' });
}, jednorazowo);
const dzienniki = (page) => page.evaluate(async () => (await indexedDB.databases()).map((b) => b.name).filter((n) => n.startsWith('vilda_audit_v1_')).sort());

test('sesja jednorazowa: brak dziennika po wpisie, odświeżeniu i wylogowaniu; Ustawienia mówią to wprost', async ({ page }) => {
  await gotowa(page);
  await zaloz(page, true);
  expect(await dzienniki(page)).toEqual([]);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuditLog);
  await page.evaluate(() => window.VildaAuditLog.log('patient.view', { patientId: 'fikcyjny-2' }));
  expect(await dzienniki(page)).toEqual([]);

  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await expect(page.locator('#auditLogList')).toHaveText('Sesja jednorazowa nie zapisuje dziennika na tym komputerze.');
  await expect(page.locator('#auditLogExportBtn')).toBeDisabled();
  // Wylogowanie sesji jednorazowej przeładowuje stronę.
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { setTimeout(() => window.VildaVault.lock(), 0); })]);
  await page.waitForFunction(() => window.VildaVault && window.VildaAuditLog && !window.VildaVault.isUnlocked());
  expect(await dzienniki(page)).toEqual([]);
});

test('stary dziennik jednorazowy znika także przy karcie, która trzyma go otwartego; dziennik konta i podobne nazwy zostają', async ({ page, context }) => {
  await gotowa(page);
  await zaloz(page, false);
  const konto = (await dzienniki(page))[0];
  expect(konto).toMatch(/^vilda_audit_v1_/);
  const wpisy = () => page.evaluate(async () => (await window.VildaAuditLog.list()).map((w) => w.action));
  const przed = await wpisy();
  expect(przed).toContain('patient.view');
  await page.evaluate(() => Promise.all(['eph-qr:stary1', 'eph:stary2', 'ephemeryda'].map((id) => new Promise((ok, blad) => {
    const o = indexedDB.open('vilda_audit_v1_' + id, 1);
    o.onupgradeneeded = () => o.result.createObjectStore('entries', { keyPath: 'seq' });
    // Jak stara wersja modułu: połączenie zamyka się samo, gdy inna karta usuwa bazę.
    o.onsuccess = () => { o.result.onversionchange = () => o.result.close(); ok(); };
    o.onerror = () => blad(o.error);
  }))));
  const druga = await context.newPage();
  await gotowa(druga);
  await expect.poll(() => dzienniki(page)).toEqual([konto, 'vilda_audit_v1_ephemeryda'].sort());
  expect(await wpisy()).toEqual(przed);
});
