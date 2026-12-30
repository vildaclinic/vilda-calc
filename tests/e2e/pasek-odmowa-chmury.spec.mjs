import { expect, test } from '@playwright/test';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';
import { createFictionalAccount, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

// Pasek „Chmura nie przyjęła zmian…” po wygaśnięciu PRO nie może leżeć na żadnym przycisku.
// Wyłącznie fikcyjne konto; serwer synchronizacji to atrapa.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(150_000);

async function odmowa(page, context, info) {
  const worker = utworzAtrapeWorkera({ tryb: 'v37a', eventsEnabled: false,
    originy: [new URL(info.project.use.baseURL).origin], zegar: () => Date.now(), nieznanaTrasa: 'odpowiedz' });
  await podlaczAtrapeDoKontekstu(context, worker);
  let frame = await createFictionalAccount(page, { shell: true, pro: true });
  await frame.evaluate(async () => {
    await window.VildaVault.setStorageMode(window.VildaVault.getCurrentUser().userId, 'cloud-only');
    window.VildaVault.lock('manual');
  });
  await signIn(page);
  frame = await shellFrame(page);
  await readyForPatient(frame);
  return frame;
}
async function pokaz(target) {
  expect(await target.evaluate(() => window.VildaSyncIntegration.warnCloudPublicationRefused())).toBe(true);
}
// Kontrolki, na których w którymś z pięciu punktów leży pasek, oraz obszary stałe, w które pasek wchodzi.
const zasloniete = page => page.evaluate(() => {
  const panel = document.querySelector('.vilda-cloud-publication-warning'), bar = panel.getBoundingClientRect(), found = [];
  const shown = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const docs = [[document, 0, 0]];
  for (const frame of document.querySelectorAll('iframe')) if (shown(frame)) {
    const box = frame.getBoundingClientRect(); docs.push([frame.contentDocument, box.left, box.top]);
  }
  for (const [doc, left, top] of docs) for (const node of doc.querySelectorAll('button,a[href],input,select,textarea,summary,[role=button]')) {
    if (panel.contains(node) || !shown(node)) continue;
    const box = node.getBoundingClientRect();
    const points = [[.5, .5], [.1, .5], [.9, .5], [.5, .1], [.5, .9]].map(([x, y]) => [left + box.left + box.width * x, top + box.top + box.height * y]);
    if (points.some(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && panel.contains(document.elementFromPoint(x, y))))
      found.push(node.getAttribute('aria-label') || node.id || node.textContent.trim().slice(0, 40));
  }
  for (const node of document.querySelectorAll('#appPanes > iframe, .sidebar-inner, #mobileBottomDock, .chrome-strip')) {
    if (!shown(node) || !node.getBoundingClientRect().height) continue;
    const box = node.getBoundingClientRect();
    if (Math.min(box.bottom, bar.bottom) - Math.max(box.top, bar.top) > 1 && Math.min(box.right, bar.right) - Math.max(box.left, bar.left) > 1)
      found.push('obszar ' + (node.id || node.className));
    if (box.bottom > innerHeight + 1) found.push('poza ekranem ' + (node.id || node.className));
  }
  if (document.documentElement.scrollWidth > innerWidth) found.push('przewijanie w poziomie');
  return found;
});
const pasek = page => page.getByRole('region', { name: 'Zapis w chmurze' });

for (const [nazwa, width, height] of [['komputer', 1440, 1000], ['mały laptop', 1024, 700]]) {
  test(`${nazwa}: pasek nie zasłania „Wyloguj się” ani innych przycisków`, async ({ page, context }, info) => {
    await page.setViewportSize({ width, height });
    const frame = await odmowa(page, context, info);
    // Odmowa przychodzi w tle, także wtedy, gdy lekarz pisze w polu.
    await page.evaluate(() => window.VildaShell.navigate('lab'));
    const lab = await shellFrame(page, 'Jednostki laboratoryjne');
    await lab.locator('#labSubstance').click();
    await pokaz(frame);
    await expect(pasek(page).getByRole('button', { name: 'Pobierz zaszyfrowaną kopię' })).toBeInViewport({ ratio: 1 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
    // Zwykłe kliknięcie Playwrighta odmówi, gdy przycisk zasłania inny element.
    await page.locator('aside .chrome-menu-logout').click({ trial: true });
    for (const [adres, tytul] of [['terminarz', 'Terminarz'], ['lab', 'Jednostki laboratoryjne'], ['docpro', 'DocPro'], ['start', 'Start']]) {
      await page.evaluate(key => window.VildaShell.navigate(key), adres);
      await shellFrame(page, tytul);
      await expect.poll(() => zasloniete(page), { message: tytul }).toEqual([]);
    }
    // „Baza pacjentów” ma własną pełną warstwę pod nagłówkiem.
    await page.locator('aside').getByRole('link', { name: 'Baza pacjentów' }).or(page.locator('aside').getByRole('button', { name: 'Baza pacjentów' })).first().click();
    await expect.poll(() => page.evaluate(() => [document, ...[...document.querySelectorAll('iframe')].map(node => node.contentDocument)]
      .some(doc => doc.querySelector('.vilda-auth-root.vilda-auth-database')?.getClientRects().length > 0))).toBe(true);
    await expect.poll(() => zasloniete(page)).toEqual([]);
    // Po przyjęciu zmian przez chmurę pasek znika, a układ wraca do poprzedniego.
    await frame.evaluate(() => window.VildaSyncIntegration.beginCloudPublication()());
    await expect(pasek(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => {
      const pane = document.querySelector('.app-shell-main').getBoundingClientRect(), header = document.querySelector('body > header').getBoundingClientRect();
      return header.height < 70 && innerHeight - pane.bottom < 20;
    })).toBe(true);
  });
}

test('samodzielna strona Start: pasek w nagłówku, menu pod nim', async ({ page, context }, info) => {
  await odmowa(page, context, info);
  await page.goto('/index.html');
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await pokaz(page);
  await expect.poll(() => zasloniete(page)).toEqual([]);
  await page.locator('aside .chrome-menu-logout').click({ trial: true });
  // Strona bez widocznego nagłówka: pasek i tak się pokazuje, a kopię da się pobrać.
  await page.evaluate(() => { window.VildaSyncIntegration.beginCloudPublication()(); document.querySelector('body > header').hidden = true; });
  await page.addStyleTag({ content: 'body > header[hidden] { display: none !important; }' });
  await expect(pasek(page)).toHaveCount(0);
  // Mysz została nad „Wyloguj się”, czyli tam, gdzie zaraz pojawi się przycisk. Powiększony pod kursorem ma ułamkowe wymiary.
  await page.mouse.move(720, 400);
  await pokaz(page);
  const kopia = pasek(page).getByRole('button', { name: 'Pobierz zaszyfrowaną kopię' });
  await expect(kopia).toBeInViewport({ ratio: 1 });
  const [plik] = await Promise.all([page.waitForEvent('download'), kopia.click()]);
  expect(plik.suggestedFilename()).toMatch(/\.wiw$/);
});

test('pisanie w otwartej wizycie: pasek zmniejsza panel, więc jego dół zostaje na ekranie', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const frame = await odmowa(page, context, info);
  await openAnonymousForm(frame);
  await frame.locator('#weight').click();
  await expect(frame.locator('#weight')).toBeFocused();
  await pokaz(frame);
  await expect(pasek(page)).toBeVisible();
  await expect.poll(() => zasloniete(page)).toEqual([]);
  await expect(frame.locator('#weight')).toBeFocused();
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('pionowo i poziomo: pasek nie zasłania nagłówka, treści ani dolnego menu', async ({ page, context }, info) => {
    const frame = await odmowa(page, context, info);
    await pokaz(frame);
    const kopia = pasek(page).getByRole('button', { name: 'Pobierz zaszyfrowaną kopię' });
    await expect(kopia).toBeInViewport({ ratio: 1 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(kopia).toBeInViewport({ ratio: 1 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
    // Mały telefon poziomo: panel mieści się na ekranie, a wynik pobierania widać także po przewinięciu treści paska.
    await page.setViewportSize({ width: 667, height: 375 });
    await expect(kopia).toBeInViewport({ ratio: 1 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
    await pasek(page).evaluate(node => { node.scrollTop = node.scrollHeight; });
    await kopia.evaluate(node => node.click());
    await expect(pasek(page).getByRole('status')).toHaveText('Sprawdź, czy plik został pobrany. Po kolejnych zmianach pobierz nową kopię.');
    await expect(pasek(page).getByRole('status')).toBeInViewport({ ratio: 1 });
    await expect(kopia).toBeInViewport({ ratio: 1 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => zasloniete(page)).toEqual([]);
  });
});
