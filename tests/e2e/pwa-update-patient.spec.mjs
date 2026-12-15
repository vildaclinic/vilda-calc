import { expect, test as base } from '@playwright/test';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- osobny serwer wdrożenia nie wymaga innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});
test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 45_000 });

const refresh = page => page.locator('#sw-update-banner #sw-refresh');
const current = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const records = (frame, ids) => frame.evaluate(({ a, b }) =>
  Promise.all([a, b].map(id => window.VildaVault.getPatientVisits(id))), ids);

async function closeCard(page, frame) {
  await frame.locator('#vhomeGabinetHeader .gb-card-actions > [data-close-patient]').click();
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await current(page)).toBeNull();
}

// Jedna rejestracja i dwie otwarte powłoki z osobnymi sesjami. Druga karta
// przeglądarki powstaje przed wyborem pacjenta, aby jej Start pozostał pusty.
test('aktualizacja PWA czeka na zamknięcie karty pacjenta także w drugim oknie, po czym działa offline', async ({ page, context, updateServer }) => {
  test.setTimeout(300_000);
  await page.goto('/app.html#/start');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 120_000 });
  const { frame, ids } = await createFictionalVault(page, { shell: true, pro: true, waitForAccountReadyBeforeReload: true });
  const before = await records(frame, ids);
  const [other] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => { window.open('/app.html#/start', '_blank'); }),
  ]);
  await readyForPatient(await shellFrame(other));
  for (const host of [page, other]) {
    const dismiss = host.locator('#ww-tab-guard-dismiss');
    if (await dismiss.isVisible()) await dismiss.click();
  }
  await page.bringToFront();
  await choosePatient(frame, 'Antoni');
  expect(await current(page)).toBe(ids.a);
  expect(await current(other)).toBeNull();
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a))
    .toMatchObject({ mode: 'browse', visitId: before[0][0].visitId });
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  const start = await page.evaluate(() => performance.timeOrigin);
  const previous = updateServer.cacheName();
  const next = updateServer.deployNextVersion();
  await other.bringToFront();
  await other.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  for (const host of [other, page]) {
    await host.waitForFunction(() => window.__vildaServiceWorkerClientLifecycle?.waitingPromptCount > 0,
      null, { timeout: 120_000 });
    await expect.poll(() => host.evaluate(() => window.__vildaServiceWorkerClientLifecycle.updateBannerDeferReasons),
      { timeout: 15_000 }).toContain(host === other ? 'inne-okno' : 'praca');
    await expect(refresh(host)).toBeHidden();
    expect(await host.evaluate(() => window.__vildaServiceWorkerClientLifecycle.updateBannerShowCount)).toBe(0);
  }
  // Bezpośrednia prośba o aktywację z pustego okna także musi być odrzucona.
  const decision = await other.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const { port1, port2 } = new MessageChannel();
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Brak potwierdzenia aktualizacji')), 15_000);
      port1.onmessage = event => {
        clearTimeout(timeout);
        port1.close();
        resolve(event.data);
      };
      registration.waiting.postMessage({ type: 'SKIP_WAITING' }, [port2]);
    });
  });
  expect(decision).toMatchObject({ type: 'VILDA_UPDATE_RESULT', allowed: false });
  await other.close();
  await page.bringToFront();
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  expect(await current(page)).toBe(ids.a);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(start);
  expect(await records(frame, ids)).toEqual(before);
  await closeCard(page, frame);
  await expect(refresh(page)).toBeVisible({ timeout: 30_000 });

  // Rozpoczęcie pracy, gdy baner był już widoczny, ponownie wstrzymuje aktualizację.
  await choosePatient(frame, 'Beata');
  expect(await current(page)).toBe(ids.b);
  await expect(refresh(page)).toBeHidden({ timeout: 15_000 });
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state)).toBe('installed');
  await closeCard(page, frame);
  await expect(refresh(page)).toBeVisible({ timeout: 30_000 });
  await Promise.all([page.waitForEvent('load', { timeout: 90_000 }), refresh(page).click()]);
  await expect.poll(() => page.evaluate(async ({ previous, next }) => {
    const keys = await caches.keys();
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      newCache: keys.includes(next), oldCache: keys.includes(previous),
      controller: navigator.serviceWorker.controller?.state,
      active: registration?.active?.state,
      waiting: registration?.waiting ?? null,
      installing: registration?.installing ?? null,
    };
  }, { previous, next }), { timeout: 60_000 }).toEqual({
    newCache: true, oldCache: false, controller: 'activated', active: 'activated',
    waiting: null, installing: null,
  });
  const updated = await shellFrame(page);
  await readyForPatient(updated);
  expect(await current(page)).toBeNull();
  expect(await records(updated, ids)).toEqual(before);
  await context.setOffline(true);
  const response = await page.reload({ waitUntil: 'load' });
  expect(response.fromServiceWorker()).toBe(true);
  const offline = await shellFrame(page);
  await readyForPatient(offline);
  expect(await current(page)).toBeNull();
  expect(await records(offline, ids)).toEqual(before);
});
