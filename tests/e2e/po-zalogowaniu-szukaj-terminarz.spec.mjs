import { devices, expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD } from '../support/centile-live-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { globalSearchFixture } from '../support/global-search-fixture.mjs';
import { RETURN_TO_SEARCH, assertSearchContext, contextAtAction, searchNote } from '../support/search-return-browser-fixture.mjs';

// #1217: every full navigation starts its document locked, and the same fictional account signs in again.
// Search → „Otwórz w Terminarzu ↗” on a standalone page must still open the exact event with its return
// to Search, and that return (button or Browser Back) must restore the Search context, as when the session
// resumed without a login. The clinician first sees the locked page; an instant sign-in hides ordering defects.
const launchOptions = {
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--disable-features=BackForwardCache', '--no-sandbox'],
};
test.use({ launchOptions });
const profiles = [
  ['desktop 1440', { viewport: { width: 1440, height: 1000 } }],
  ['phone 390', { viewport: { width: 390, height: 852 }, isMobile: true, hasTouch: true,
    userAgent: devices['iPhone 15 Pro'].userAgent, deviceScaleFactor: devices['iPhone 15 Pro'].deviceScaleFactor }],
];

async function fingerprint(page, patientId) {
  return page.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    const notes = (await window.VildaVault.listAllPatientNotes()).sort((left, right) => left.id.localeCompare(right.id));
    const bytes = new TextEncoder().encode(JSON.stringify({ patient, notes }));
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }, patientId);
}

async function signInAfterReading(page, userId) {
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady(), null, { polling: 100 });
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => window.VildaVault.isUnlocked()), 'the new document starts locked').toBe(false);
  await unlockFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, userId);
}

for (const [profile, settings] of profiles) test.describe(profile, () => {
  test.use({ ...settings, serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15000, navigationTimeout: 30000 });
  test.setTimeout(240000);

  test('Szukaj → Terminarz po zalogowaniu otwiera wydarzenie i wraca do kontekstu wyszukiwania (przycisk i Wstecz)', async ({ page }) => {
    const created = await globalSearchFixture(page);
    const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
    const saved = await fingerprint(page, created.ids.a);
    let search = await searchNote(page, created.notes.biopsy, 'badanie ambulatoryjne');
    for (const exit of ['button', 'browser']) {
      const action = search.getByRole('button', { name: 'Otwórz w Terminarzu ↗', exact: true });
      const before = await contextAtAction(search, action);
      expect(before).toMatchObject({ query: 'badanie ambulatoryjne', detail: true, selected: 'note:' + created.notes.biopsy });
      await action.click();
      await expect(page).toHaveURL(/\/terminarz\.html#vilda-event=/);
      await signInAfterReading(page, userId);

      const root = page.locator('#terminarzRoot');
      const target = root.locator(`[data-note-id="${created.notes.biopsy}"][aria-current="true"]`);
      await expect(target).toHaveCount(1);
      await expect(target).toHaveClass(/tz-event-selected/);
      await expect(root.locator('[data-view="day"]')).toHaveClass(/is-active/);
      await expect(root.locator(`[data-tz-selected-summary="${created.notes.biopsy}"] strong`)).toHaveText('Fikcyjne badanie ambulatoryjne');
      await expect(root).not.toContainText('Nie można otworzyć tego wydarzenia z wyszukiwania');
      const back = page.getByRole('button', { name: RETURN_TO_SEARCH, exact: true });
      await expect(back).toBeVisible();
      expect(await fingerprint(page, created.ids.a)).toBe(saved);

      if (exit === 'button') await back.click();
      else await page.goBack();
      await page.waitForURL(url => url.pathname.endsWith('/index.html'));
      await signInAfterReading(page, userId);
      search = await assertSearchContext(page, before);
      expect(await page.evaluate(() => history.state?.vildaSearchCalendarSource ?? null)).toBeNull();
      expect(await fingerprint(page, created.ids.a)).toBe(saved);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
  });
});
