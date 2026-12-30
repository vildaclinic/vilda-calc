import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';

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
