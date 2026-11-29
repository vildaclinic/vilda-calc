import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { openReminders } from '../support/reminders-header-fixture.mjs';

test.use({
  serviceWorkers: 'block', reducedMotion: 'reduce',
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(120_000);
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, route => route.abort());
});

function trail(owner) {
  return owner.getByRole('navigation', { name: 'Ścieżka nawigacji', exact: true });
}

async function position(locator) {
  const box = await locator.boundingBox();
  return box && { x: Math.round(box.x), y: Math.round(box.y) };
}

for (const [name, width, height, touch] of [
  ['komputer', 1440, 900, false],
  ['tablet w pionie', 820, 1180, true],
  ['tablet w poziomie', 1180, 820, true],
]) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    test('ścieżka ma tę samą pozycję w Gabinecie i Terminarzu, także po przewinięciu', async ({ page }) => {
      const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
      await start.locator('[data-entry="office"]').click();
      const local = trail(start);
      await expect(local.locator('[aria-current="page"]')).toHaveText('Gabinet');
      await expect(trail(page)).toHaveCount(0);
      const anchor = await position(local);
      expect(anchor).not.toBeNull();

      await start.getByRole('button', { name: 'Dzisiejsze wizyty', exact: true }).click();
      const calendar = page.frameLocator('iframe.app-pane[title="Terminarz"]:visible');
      const global = trail(page);
      await expect(global.locator('[aria-current="page"]')).toHaveText('Terminarz');
      await expect(trail(calendar)).toHaveCount(0);
      await expect.poll(() => position(global)).toEqual(anchor);
      await expect(calendar.locator('.tz-title')).toBeVisible();
      await expect.poll(() => calendar.locator('html').evaluate(el => {
        const win = el.ownerDocument.defaultView;
        win.scrollTo({ top: 400, behavior: 'instant' });
        return win.scrollY;
      })).toBeGreaterThan(0);
      await expect.poll(() => position(global)).toEqual(anchor);

      if (!touch) {
        const dialog = await openReminders(page);
        await expect(trail(dialog)).toHaveCount(0);
        const obstruction = await page.evaluate(({ x, y }) =>
          Boolean(document.elementFromPoint(x, y)?.closest('nav[aria-label="Ścieżka nawigacji"]')),
        { x: anchor.x + 12, y: anchor.y + 16 });
        expect(obstruction).toBe(false);
        await dialog.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
        await expect(dialog).toBeHidden();
      }

      await global.getByRole('link', { name: 'Start', exact: true }).click();
      await expect(start.locator('[data-entry="office"]')).toBeVisible();
      await expect(trail(page)).toHaveCount(0);
    });
  });
}

test('film otwarty bezpośrednio pokazuje jedną ścieżkę z działającym powrotem do Wiedzy', async ({ page }) => {
  await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true });
  await page.goto('/omnitrope-instrukcja.html');
  const navigation = trail(page);
  const current = navigation.locator('[aria-current="page"]');
  const knowledgeLink = navigation.getByRole('link', { name: 'Wiedza', exact: true });
  const returnLink = navigation.getByRole('link', { name: 'Start', exact: true });
  const knowledgeHeading = page.getByRole('heading', { name: 'Baza wiedzy', exact: true });
  const startTiles = page.locator('#vhomeGabinetStart [data-entry]');

  async function expectKnowledge() {
    await expect(page).toHaveURL(/\/materialy-edukacyjne\.html$/);
    await expect(current).toHaveText('Wiedza');
    await expect(knowledgeHeading).toBeVisible();
    await returnLink.click({ trial: true, timeout: 15_000 });
  }
  async function expectStart() {
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(startTiles).toHaveCount(4, { timeout: 15_000 });
    await startTiles.first().click({ trial: true, timeout: 15_000 });
  }

  await expect(page.getByRole('navigation', { name: /Ścieżka nawigac/ })).toHaveCount(1);
  await expect(current).toHaveText('Omnitrope – instrukcja podawania');
  await knowledgeLink.click();
  await expectKnowledge();
  await returnLink.focus();
  await expect(returnLink).toBeFocused();
  await returnLink.click({ timeout: 15_000 });
  await expectStart();

  await page.goBack({ waitUntil: 'commit' });
  await expectKnowledge();
  await page.goBack({ waitUntil: 'commit' });
  await expect(page).toHaveURL(/\/omnitrope-instrukcja\.html$/);
  await expect(current).toHaveText('Omnitrope – instrukcja podawania');
  await expect(page.getByRole('heading', { name: 'Omnitrope – instrukcja podawania', exact: true })).toBeVisible();
  await knowledgeLink.click({ trial: true, timeout: 15_000 });
  await page.goForward({ waitUntil: 'commit' });
  await expectKnowledge();
  await page.goForward({ waitUntil: 'commit' });
  await expectStart();
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('zachowuje nawigację Gabinetu i nie dodaje paska nad Terminarzem', async ({ page }) => {
    const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    await start.locator('[data-entry="office"]').click();
    await expect(trail(start).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
    await start.getByRole('button', { name: 'Dzisiejsze wizyty', exact: true }).click();
    await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible();
    await expect(trail(page)).toHaveCount(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('html')).toHaveClass(/vilda-phone-landscape/);
    await expect(trail(page)).toHaveCount(0);
  });
});
