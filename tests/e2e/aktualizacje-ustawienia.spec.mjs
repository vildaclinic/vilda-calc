import { expect, test as base } from '@playwright/test';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

// P-AKTUALIZACJE-USTAWIENIA (makieta zaakceptowana przez właściciela 2026-12-10): sekcja „Aktualizacje aplikacji”
// w Ustawieniach. Prawdziwy service worker z pełnym precache (serwer aktualizacji jak w wersja-aplikacji.spec.mjs);
// „wdrożenie” = nowy SW_VERSION pod tym samym adresem. Gość, bez konta i bez danych pacjentów.
//   (1) ustawienia.html: numer = wersja SW; „Sprawdź aktualizacje” bez nowej wersji → „Masz najnowszą wersję”;
//       po wdrożeniu → „Nowa wersja … jest gotowa” (znacznik „Nowa wersja”); przed wyborem gościa (ekran logowania)
//       „Zaktualizuj teraz” nieaktywne z powodem; po „Zaktualizuj teraz” strona wczytuje się z nową wersją;
//       bez sieci → „Nie udało się sprawdzić”, a obecna wersja zostaje.
//   (2) powłoka app.html#/ustawienia: „Zaktualizuj teraz” w ramce Ustawień przeładowuje całą powłokę (tą samą drogą
//       co baner), a ramka po przeładowaniu pokazuje nowy numer.

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- samodzielny serwer nie potrzebuje innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 30_000 });
test.setTimeout(240_000);

const wersjaZ = (cacheName) => cacheName.replace('pwa-kalorii-shell-v', '');

async function regulamin(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
}

// Ekran logowania pokazuje się chwilę po „load”; wybór „bez logowania” żyje w sesji karty, więc po przeładowaniu
// zwykle go nie ma. Czekamy na jedno z dwóch: odblokowaną stronę albo widoczny przycisk gościa.
async function goscJesliBramka(page) {
  const przycisk = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).first();
  await expect.poll(async () => {
    if (await przycisk.isVisible().catch(() => false)) return 'przycisk';
    const zablokowana = await page.evaluate(() => document.documentElement.classList.contains('vilda-auth-locked'));
    return zablokowana ? 'czekam' : 'odblokowana';
  }, { timeout: 30_000 }).not.toBe('czekam');
  if (await przycisk.isVisible().catch(() => false)) await przycisk.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
}

function sekcja(owner) {
  return {
    root: owner.locator('#settings-section-update'),
    summary: owner.locator('#settings-section-update summary'),
    wersja: owner.locator('#appUpdateVersion'),
    chip: owner.locator('#appUpdateChip'),
    status: owner.locator('#appUpdateStatus'),
    tytul: owner.locator('#appUpdateTitle'),
    opis: owner.locator('#appUpdateSub'),
    sprawdz: owner.locator('#appUpdateCheckBtn'),
    zastosuj: owner.locator('#appUpdateApplyBtn'),
  };
}

async function otworzSekcje(s) {
  if ((await s.root.getAttribute('open')) === null) await s.summary.click();
  await expect(s.root).toHaveAttribute('open', '');
}

test('(1) ustawienia.html: aktualna → nowa wersja gotowa → blokada przy logowaniu → „Zaktualizuj teraz” → bez sieci', async ({ page, context, updateServer }) => {
  await regulamin(page);
  const v1 = wersjaZ(updateServer.cacheName());
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 120_000 });
  await page.reload({ waitUntil: 'load' });
  await goscJesliBramka(page);
  const s = sekcja(page);
  await expect(s.wersja).toHaveText(v1, { timeout: 30_000 });
  await expect(page.locator('#settingsAppVersionValue'), 'linia na dole zostaje').toHaveText(v1);
  await expect(s.chip).toBeHidden();
  await expect(s.status).toHaveAttribute('data-stan', 'start');
  await expect(page.locator('.settings-subnav-link[data-target="settings-section-update"]')).toHaveCount(1);

  await otworzSekcje(s);
  await expect(s.tytul).toHaveText('Sprawdź, czy jest nowa wersja');
  await expect(s.zastosuj).toBeHidden();
  await s.sprawdz.click();
  await expect(s.tytul).toHaveText('Masz najnowszą wersję', { timeout: 60_000 });
  await expect(s.opis).toHaveText(/^Sprawdzono dziś o \d{2}:\d{2}\.$/);
  await expect(s.chip).toHaveText('Aktualna');
  await expect(s.chip).toHaveAttribute('data-ton', 'ok');
  await expect(s.sprawdz).toBeEnabled();

  const v2 = wersjaZ(updateServer.deployNextVersion());
  await s.sprawdz.click();
  await expect(s.tytul).toHaveText(`Nowa wersja ${v2} jest gotowa`, { timeout: 120_000 });
  await expect(s.status).toHaveAttribute('data-stan', 'gotowa');
  await expect(s.chip).toHaveText('Nowa wersja');
  await expect(s.chip).toHaveAttribute('data-ton', 'nowa');
  await expect(s.zastosuj).toBeVisible();
  await expect(s.zastosuj).toBeEnabled();
  await expect(s.sprawdz).toBeHidden();
  await expect(s.wersja, 'przed aktualizacją działa stara wersja').toHaveText(v1);

  // Blokada jak przy banerze: ekran logowania (powód „logowanie”) → przycisk nieaktywny z wyjaśnieniem.
  await page.evaluate(() => document.documentElement.classList.add('vilda-auth-locked'));
  await expect(s.status).toHaveAttribute('data-stan', 'wstrzymana', { timeout: 5_000 });
  await expect(s.tytul).toHaveText(`Aktualizacja ${v2} wstrzymana`);
  await expect(page.locator('#settingsAppVersionValue')).toHaveText(`${v1} · pobrana aktualizacja ${v2}`);
  await expect(s.opis).toHaveText('Zaktualizujesz ją po zalogowaniu.');
  await expect(s.zastosuj).toBeDisabled();
  await page.evaluate(() => document.documentElement.classList.remove('vilda-auth-locked'));
  await expect(s.status).toHaveAttribute('data-stan', 'gotowa', { timeout: 5_000 });
  await expect(s.zastosuj).toBeEnabled();

  const zaladowana = page.waitForEvent('load', { timeout: 60_000 });
  await s.zastosuj.click();
  await zaladowana;
  await goscJesliBramka(page);
  const po = sekcja(page);
  await expect(po.wersja).toHaveText(v2, { timeout: 30_000 });
  await expect(page.locator('#settingsAppVersionValue')).toHaveText(v2);
  await expect(po.status).toHaveAttribute('data-stan', 'start');
  await expect(po.chip).toBeHidden();

  await context.setOffline(true);
  try {
    await otworzSekcje(po);
    await po.sprawdz.click();
    await expect(po.tytul).toHaveText('Nie udało się sprawdzić', { timeout: 30_000 });
    await expect(po.opis).toHaveText('Brak połączenia z internetem. Spróbuj ponownie, gdy będziesz online. Obecna wersja działa dalej.');
    await expect(po.chip).toHaveText('Nie sprawdzono');
    await expect(po.sprawdz).toHaveText('Spróbuj ponownie');
    await expect(po.sprawdz).toBeEnabled();
    await expect(po.wersja).toHaveText(v2);
  } finally {
    await context.setOffline(false);
  }
});

test('(2) powłoka: „Zaktualizuj teraz” w ramce Ustawień przeładowuje powłokę z nową wersją', async ({ page, updateServer }) => {
  await regulamin(page);
  await page.goto('/app.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 120_000 });
  await page.reload({ waitUntil: 'load' });
  await goscJesliBramka(page);
  await page.evaluate(() => { location.hash = '#/ustawienia'; });
  const ramka = page.frameLocator('iframe[src*="ustawienia.html"]');
  const s = sekcja(ramka);
  const v1 = wersjaZ(updateServer.cacheName());
  await expect(s.wersja).toHaveText(v1, { timeout: 60_000 });

  const v2 = wersjaZ(updateServer.deployNextVersion());
  await s.root.scrollIntoViewIfNeeded();
  await otworzSekcje(s);
  await s.sprawdz.click();
  await expect(s.tytul).toHaveText(`Nowa wersja ${v2} jest gotowa`, { timeout: 120_000 });

  const zaladowana = page.waitForEvent('load', { timeout: 60_000 });
  await s.zastosuj.click();
  await zaladowana;
  await goscJesliBramka(page);
  await page.evaluate(() => { location.hash = '#/ustawienia'; });
  await expect(sekcja(page.frameLocator('iframe[src*="ustawienia.html"]')).wersja).toHaveText(v2, { timeout: 60_000 });
  expect(await page.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL)).toContain('service-worker-kalorii.js');
});
