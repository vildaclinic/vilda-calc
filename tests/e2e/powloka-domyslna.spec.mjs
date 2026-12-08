import { expect, test } from '@playwright/test';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { createFictionalAccount, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { blockOtherHosts, optInStartShell, START_SHELL_KEY, START_SHELL_BOOT } from '../support/powloka-domyslna.mjs';

// P-POWLOKA-DOMYSLNA — decyzja właściciela z 2026-12-05: każdy, kto otwiera stronę główną (adres katalogu albo
// index.html), pracuje w powłoce app.html#/start. Przeglądarka sterowana testem zostaje na index.html, dopóki
// test sam nie włączy tej zmiany (optInStartShell, TESTING.md). Wyłącznie fikcyjne konto i fikcyjna pacjentka.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(120_000);
test.beforeEach(async ({ context }) => { await blockOtherHosts(context); });

// Main-frame document requests: the redirect costs exactly one extra document, never a loop.
function mainDocuments(page) {
  const paths = [];
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) paths.push(new URL(request.url()).pathname);
  });
  return paths;
}

test.describe('bez zgody testu automat zostaje na samodzielnej stronie', () => {
  test('świeże wejście na index.html pod automatem przeglądarki nie przechodzi do powłoki', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_BOOT)).toBeNull();
  });
});

// Decyzja właściciela z 2026-12-07 (wariant a): wyszukiwarki zostają na kanonicznej stronie głównej, nawet gdy
// test włączył zmianę. app.html nie ma opisu, adresu kanonicznego ani robots.
test.describe('robot wyszukiwarki zostaje na index.html', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.7390.122 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' });

  test('Googlebot na index.html widzi samodzielną stronę z adresem kanonicznym', async ({ page }) => {
    await optInStartShell(page);
    const documents = mainDocuments(page);
    await page.goto('/index.html', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    expect(documents).toEqual(['/index.html']);
    expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_BOOT)).toBeNull();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://wagaiwzrost.pl/');
  });
});

test.describe('strona główna otwiera się w powłoce', () => {
  test.beforeEach(async ({ page }) => { await optInStartShell(page); });

  for (const address of ['/', '/index.html']) {
    test(`wejście na ${address} kończy w app.html#/start jednym dodatkowym dokumentem; „Wstecz” wraca na poprzednią stronę`, async ({ page }) => {
      const documents = mainDocuments(page);
      await page.goto(address, { waitUntil: 'load' });
      await expect(page).toHaveURL(/\/app\.html#\/start$/);
      await page.waitForFunction(() => window.VildaShell?.getCurrentRoute() === 'start');
      expect(documents).toEqual([address, '/app.html']);
      // The shell booted, so the circuit breaker is released for the next visit.
      expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_BOOT)).toBeNull();
      // The Start pane is index.html in a frame, and it stays there.
      const start = await shellFrame(page);
      expect(new URL(start.url()).pathname).toBe('/index.html');
      expect(new URL(start.url()).searchParams.get('embedded')).toBe('1');
      // replace(): no index.html entry is left between the shell and the previous page.
      await page.goBack({ waitUntil: 'load' });
      expect(new URL(page.url()).pathname).toBe('/manifest.json');
    });
  }

  test('zostaje na index.html: ?standalone=1 (także przy kolejnym wejściu w tej karcie), kotwica i wyłączona powłoka', async ({ page }) => {
    await page.goto('/index.html?standalone=1', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_KEY)).toBe('off');
    await page.goto('/index.html', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    await page.evaluate(key => sessionStorage.removeItem(key), START_SHELL_KEY);

    // From another document, so the anchor address is a real page load and the redirect script runs again.
    await page.goto('/manifest.json', { waitUntil: 'load' });
    const documents = mainDocuments(page);
    await page.goto('/index.html#gabinet', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    expect(documents).toEqual(['/index.html']);

    await page.evaluate(() => localStorage.setItem('vilda-spa-shell-v1', 'off'));
    await page.goto('/index.html', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
  });

  test('przeładowanie samodzielnej strony głównej zostaje na niej', async ({ page }) => {
    await page.goto('/index.html?standalone=1', { waitUntil: 'load' });
    // Now a bare, stateless index.html entry that a fresh visit would redirect; only the reload keeps it.
    await page.evaluate(key => { sessionStorage.removeItem(key); history.replaceState(null, '', 'index.html'); }, START_SHELL_KEY);
    const documents = mainDocuments(page);
    await page.reload({ waitUntil: 'load' });
    expect(documents).toEqual(['/index.html']);
    expect(new URL(page.url()).pathname).toBe('/index.html');
  });

  test('bezpiecznik: gdy powłoka nie wystartuje, następne wejście w tej karcie zostaje na index.html', async ({ page }) => {
    // One predicate for route() and unroute(): Playwright removes a route only by the same matcher.
    const shellScript = url => url.pathname === '/vilda_shell.js';
    await page.route(shellScript, route => route.abort());
    await page.goto('/index.html', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/app\.html#\/start$/);
    expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_BOOT)).toBe('1');

    await page.unroute(shellScript);
    const documents = mainDocuments(page);
    await page.goto('/index.html', { waitUntil: 'load' });
    expect(new URL(page.url()).pathname).toBe('/index.html');
    expect(documents).toEqual(['/index.html']);
  });
});

test('przełącznik w Ustawieniach wyłącza przejście do powłoki na tym urządzeniu', async ({ context }) => {
  // Settings sit behind the account screen, so the fictional account comes first (straight in the shell).
  const first = await context.newPage();
  await createFictionalAccount(first, { shell: true });
  await optInStartShell(first);
  await first.goto('/ustawienia.html', { waitUntil: 'load' });
  // Pełna nawigacja kończy sesję dokumentu: to samo fikcyjne konto loguje się ponownie (#1217).
  await signIn(first);
  await first.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  // Switch on (the default): „Start” in the side menu of a standalone page opens the shell.
  await first.locator('.sidebar-nav a[href="index.html"]').first().click();
  await expect(first).toHaveURL(/\/app\.html#\/start$/);
  // Chrome Headless Shell 149 (CI) stops painting a tab for good after a link navigation with a cross-document
  // view transition (style.css), so a later click there never becomes stable. Settings continue in a new tab of the
  // same context (same device storage); a new tab has no vault session, so the doctor signs in there first.
  const page = await context.newPage();
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await signIn(page);
  await expect(page.locator('.settings-subnav-link[data-target="settings-section-mobile"]')).toHaveText('Nawigacja');
  const section = page.locator('#settings-section-mobile');
  await section.locator('summary').click();
  await expect(section.locator('.settings-accordion-title')).toHaveText('Nawigacja');
  const toggle = section.locator('#startInShellSetting');
  await expect(section.getByText('Otwieraj stronę główną w powłoce aplikacji', { exact: true })).toBeVisible();
  await expect(section.getByText('Szybki dock (wersja testowa)')).toHaveCount(0);
  await expect(toggle).toBeChecked();
  await section.locator('#startInShellSetting + .slider').click();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(key => localStorage.getItem(key), START_SHELL_KEY)).toBe('off');

  // Switch off: „Start” in the side menu opens the standalone main page. This path does not depend on the
  // automation gate in index.html (the menu handoff runs before it), so it proves the 'off' value is honoured.
  const documents = mainDocuments(page);
  await page.locator('.sidebar-nav a[href="index.html"]').first().click();
  await page.waitForURL(url => url.pathname === '/index.html', { waitUntil: 'load' });
  expect(documents).toEqual(['/index.html']);
  // Typed addresses stay standalone too (the index.html script itself is covered by tests/unit/powloka-domyslna.test.mjs).
  await page.goto('/', { waitUntil: 'load' });
  expect(new URL(page.url()).pathname).toBe('/');
  await page.goto('/index.html', { waitUntil: 'load' });
  expect(new URL(page.url()).pathname).toBe('/index.html');
});

test('właściciel: nowa karta, strona główna, logowanie — Szybka ścieżka w powłoce ma „Dodaj wyniki badań”', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await prepareGabinet(page);
  await optInStartShell(page);

  // A new tab has no vault session, so the doctor signs in, as after opening the bookmarked main page.
  const tab = await context.newPage();
  await tab.setViewportSize({ width: 1440, height: 1000 });
  await tab.goto('/index.html', { waitUntil: 'load' });
  await expect(tab).toHaveURL(/\/app\.html#\/start$/);
  await signIn(tab);
  expect(new URL(tab.url()).pathname).toBe('/app.html');

  const frame = await shellFrame(tab);
  await useSavedFixturePlan(tab, frame);
  const rapid = frame.locator('#vhomeGabinetStart [data-entry="rapid"]');
  await expect(rapid).toBeVisible({ timeout: 30_000 });
  await rapid.click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  for (const [id, value] of Object.entries({ firstName: 'Zofia', lastName: 'Fikcyjna', age: '5', ageMonths: '1', weight: '18', height: '108' })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption('F');
  await frame.locator('[data-rapid-save]').click();
  const receipt = frame.locator('[data-rapid-receipt]');
  await expect(receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await frame.evaluate(() => window.frameElement?.classList.contains('app-pane'))).toBe(true);
});

// Flows that navigate to a bare index.html now end in the shell too. The patient picker on a standalone page
// writes the encrypted load intent and assigns index.html; the Start pane (index.html?embedded=1) must consume it.
test('wybór pacjenta z „Pacjenci” na samodzielnej stronie kończy w powłoce, a panel Start wczytuje tego pacjenta', async ({ page }) => {
  const A = { version: 1, name: 'Fikcyjny Przejscie A', user: { lastName: 'Fikcyjny', firstName: 'Przejscie A', age: 8, ageMonths: 0, sex: 'M', height: 126, weight: 25 } };
  const B = { version: 1, name: 'Fikcyjna Przejscie B', user: { lastName: 'Fikcyjna', firstName: 'Przejscie B', age: 11, ageMonths: 0, sex: 'F', height: 141, weight: 36 } };
  const ready = owner => owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.VildaVault);
  await page.evaluate(() => window.VildaVault.createUser('Fikcyjne#Przejscie!2026', { label: 'Fikcyjne konto przejścia', iterations: 10000, deferServerContact: true }));
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  // Każda pełna nawigacja kończy sesję dokumentu: to samo fikcyjne konto loguje się ponownie (#1217).
  await navigateAsFictionalAccount(page, 'Fikcyjne#Przejscie!2026', () => page.reload({ waitUntil: 'load' }));
  await ready(page);
  const ids = await page.evaluate(async ([a, b]) => {
    const savedA = await window.VildaVault.savePatient(a, { dedup: false });
    const savedB = await window.VildaVault.savePatient(b, { dedup: false });
    const api = window.VildaDataImportExport;
    await api.whenInitialMainSessionRestoreSettled();
    const record = await window.VildaVault.getPatient(savedA.patientId);
    const token = api.captureAcceptedPatientLoad({ patientId: savedA.patientId });
    if (!token || !api.runAcceptedPatientLoad(token, record.snapshots[0].payload, {
      apply: payload => window.applyLoadedData(payload),
      publish: detail => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: savedA.patientId, source: 'pick', skipLoadChoice: true, ...detail } })),
    })) throw new Error('Fictional A load refused');
    return { a: savedA.patientId, b: savedB.patientId };
  }, [A, B]);
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.name)).toBe(A.name);
  const before = await page.evaluate(async ids => ({ a: await window.VildaVault.getPatient(ids.a), b: await window.VildaVault.getPatient(ids.b) }), ids);

  await navigateAsFictionalAccount(page, 'Fikcyjne#Przejscie!2026', () => page.goto('/notatki.html', { waitUntil: 'load' }));
  await ready(page);
  await page.evaluate(key => localStorage.setItem(key, 'on'), START_SHELL_KEY);
  expect(await page.evaluate(() => ({ apply: typeof window.applyLoadedData, shell: !!window.VildaShell })))
    .toEqual({ apply: 'undefined', shell: false });
  const documents = mainDocuments(page);
  await page.locator('#patientsListBtnSidebar').click();
  const list = page.locator('.vilda-auth-patients');
  await expect(list).toBeVisible();
  await list.locator('.pt-row', { hasText: B.name }).locator('.pt-row-open').click();
  await expect(page.locator('.vilda-auth-patient-card')).toBeVisible();
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta', exact: true }).click();

  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  expect(documents).toEqual(['/index.html', '/app.html']);
  await unlockFictionalAccount(page, 'Fikcyjne#Przejscie!2026', userId);
  const start = await shellFrame(page);
  await ready(start);
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  await expect.poll(() => start.evaluate(() => window.lastLoadedData?.name)).toBe(B.name);
  await expect.poll(() => start.evaluate(() => window.VildaPersistence.readMainSession()?.name)).toBe(B.name);
  await expect(start.locator('#name')).toHaveValue(B.name);
  expect(await start.evaluate(() => sessionStorage.getItem('vilda:pendingPatientLoad'))).toBeNull();
  const after = await start.evaluate(async ids => ({ a: await window.VildaVault.getPatient(ids.a), b: await window.VildaVault.getPatient(ids.b) }), ids);
  expect(after.a.snapshots).toEqual(before.a.snapshots);
  expect(after.b.snapshots).toEqual(before.b.snapshots);
});
