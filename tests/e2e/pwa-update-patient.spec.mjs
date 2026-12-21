import { expect, test as base } from '@playwright/test';
import { createFictionalVault, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';
import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- osobny serwer wdrożenia nie wymaga innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});
test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 45_000 });

// Powłoka zastępuje dokumenty ramek, także w drugim oknie i w tle.
// Ich pierwsze nasłuchiwanie DOMContentLoaded nie zawsze przeżywa tę zmianę.
// Wybieramy dostawcę z fixture w chwili publikacji API. Sprawdzi on zapisany
// plan odblokowanego konta także offline i nie zmieni zasobów service workera.
test.beforeEach(async ({ context }) => {
  await registerFictionalPlan(context);
  await context.addInitScript(() => {
    Object.defineProperty(window, 'VildaProAccess', {
      configurable: true,
      set(access) {
        Object.defineProperty(window, 'VildaProAccess', { value: access, configurable: true, writable: true, enumerable: true });
        window.useFictionalPlan(access);
      },
    });
  });
});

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
  await useSavedFixturePlan(other);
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

async function openPwa(page) {
  await page.goto('/app.html#/start');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 120_000 });
  return createFictionalVault(page, { shell: true, pro: true, waitForAccountReadyBeforeReload: true });
}

async function openUpdates(page) {
  await page.evaluate(() => { location.hash = '#/ustawienia'; });
  await expect(page.locator('iframe.app-pane[title="Ustawienia"]')).toBeVisible({ timeout: 30_000 });
  const section = page.frameLocator('iframe[src*="ustawienia.html"]').locator('#settings-section-update');
  await expect(section).toBeVisible({ timeout: 30_000 });
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  await expect(section).toHaveAttribute('open', '');
  return section;
}

async function downloadUpdate(page, updateServer) {
  const section = await openUpdates(page);
  const version = () => updateServer.cacheName().replace('pwa-kalorii-shell-v', '');
  await expect(section.locator('#appUpdateVersion')).toHaveText(version(), { timeout: 30_000 });
  updateServer.deployNextVersion();
  await section.locator('#appUpdateCheckBtn').click();
  await expect(section.locator('#appUpdateTitle')).toHaveText(`Nowa wersja ${version()} jest gotowa`, { timeout: 120_000 });
  await expect(section.locator('#appUpdateApplyBtn')).toBeEnabled({ timeout: 30_000 });
  return { section, next: version() };
}

test('DocPro z A w tle po wyborze i zamknięciu B nie blokuje aktualizacji z Ustawień ani nie zmienia wizyt', async ({ page, updateServer }) => {
  test.setTimeout(300_000);
  const { frame, ids } = await openPwa(page);
  const before = await records(frame, ids);
  await choosePatient(frame, 'Antoni');
  await page.evaluate(() => { location.hash = '#/docpro'; });
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible({ timeout: 30_000 });
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(id => window._vildaCurrentPatientId === id && window.VildaSaveStatusIndicator?.getState() === 'saved' &&
    window.document.documentElement.dataset.docproVisitMode === 'browse' &&
    window.VildaSaveStatusIndicator.getCurrentDecision()?.state === 'saved' &&
    !window.VildaDataImportExport?.isMainSessionRestorePending(), ids.a, { timeout: 45_000 });
  await expect(docpro.locator('#firstName')).toHaveValue('Antoni');

  await page.evaluate(() => { location.hash = '#/start'; });
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 30_000 });
  const start = await shellFrame(page);
  const back = start.locator('#vhomeGabinetHeader [data-start]');
  if (await back.isVisible()) await back.click();
  expect(await current(page)).toBe(ids.a);
  await choosePatient(start, 'Beata');
  expect(await current(page)).toBe(ids.b);
  await closeCard(page, start);
  expect(await records(start, ids)).toEqual(before);

  expect(await docpro.evaluate(() => [window.VildaPanelPacjent.isPatientOwnershipStale(),
    window._vildaCurrentPatientId, window.VildaSaveStatusIndicator.getState()])).toEqual([true, ids.a, 'saved']);

  // Bez ponownego otwierania DocPro. Wersję po przeładowaniu odczytujemy z nowego kontrolera.
  const { section, next } = await downloadUpdate(page, updateServer);
  expect(docpro.isDetached()).toBe(true);
  await Promise.all([page.waitForEvent('load', { timeout: 90_000 }), section.locator('#appUpdateApplyBtn').click()]);
  await expect(section.locator('#appUpdateVersion')).toHaveText(next, { timeout: 60_000 });
  await page.evaluate(() => { location.hash = '#/start'; });
  const updated = await shellFrame(page);
  await readyForPatient(updated);
  expect(await current(page)).toBeNull();
  expect(await records(updated, ids)).toEqual(before);
});

test('TSH bez pacjenta wstrzymuje aktualizację w Ustawieniach do wycofania wpisu w Jednostkach lab.', async ({ page, updateServer }) => {
  test.setTimeout(300_000);
  await openPwa(page);
  const { section } = await downloadUpdate(page, updateServer);
  await page.evaluate(() => { location.hash = '#/lab'; });
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.locator('#labSubstance').fill('TSH');
  await lab.locator('#labSubstanceDropdown .lab-substance-option[data-id="tsh"]').click();
  await lab.locator('#labUnit').selectOption('mIU/L');
  const value = lab.locator('#labValue');
  await value.fill('6,8');
  await value.blur();
  await expect.poll(() => lab.evaluate(() => window.VildaLabClearState.read())).toBe('pending');
  await page.locator('aside.sidebar-v2 [data-menu-account]').click();
  await expect(page).toHaveURL(/#\/ustawienia$/);
  await openUpdates(page);
  expect(await current(page)).toBeNull();
  await expect(section.locator('#appUpdateSub')).toContainText(/Jednostki lab/i, { timeout: 15_000 });
  await expect(section.locator('#appUpdateApplyBtn')).toBeVisible();
  await expect(section.locator('#appUpdateApplyBtn')).toBeDisabled();
  await expect(refresh(page)).toBeHidden();

  await page.evaluate(() => { location.hash = '#/lab'; });
  await expect(value).toBeVisible();
  await expect(value).toHaveValue('6,8');
  await value.fill('');
  await value.blur();
  await expect.poll(() => lab.evaluate(() => window.VildaLabClearState.read())).toBe('ready');
  await openUpdates(page);
  await expect(section.locator('#appUpdateStatus')).toHaveAttribute('data-stan', 'gotowa', { timeout: 30_000 });
  await expect(section.locator('#appUpdateApplyBtn')).toBeEnabled();
  expect(await current(page)).toBeNull();
});
