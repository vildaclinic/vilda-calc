import { expect, test } from '@playwright/test';
import { mutatePlan } from '../support/care-plans-fixture.mjs';
import { openGlobalSearch, queryGlobal, resultFor } from '../support/global-search-fixture.mjs';
import { SEARCH_READ_ERROR, assertMissingSearch, changeNote, corruptFictionalCipher,
  lifecycleFixture, renameExternal, renamePrimary, restoreFictionalCipher, storedFingerprint, strictReadCounter } from '../support/search-lifecycle-browser-fixture.mjs';

test.use({ launchOptions: {
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--disable-features=BackForwardCache', '--no-sandbox'],
} });

async function choose(search, kind, id) {
  await expect(resultFor(search, kind, id)).toHaveCount(1);
  if (await search.evaluate(node => node.classList.contains('vgs-show-detail')) && await search.locator('.vgs-back').isVisible()) {
    await search.getByRole('button', { name: '← Wyniki wyszukiwania', exact: true }).click();
  }
  await resultFor(search, kind, id).click();
}

test.describe('desktop 1440', () => {
  test.use({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15000, navigationTimeout: 30000 });
  test.setTimeout(240000);
  test.afterEach(async ({ page }) => {
    for (const frame of page.frames()) {
      const geometry = await frame.evaluate(() => {
        if (window.frameElement?.hidden) return null;
        return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth };
      });
      if (geometry) expect(geometry.scrollWidth, 'the visible desktop/mobile document has no horizontal overflow').toBeLessThanOrEqual(geometry.width + 1);
    }
  });

  test('one local write loads one fresh generation, and another window updates status and deletion without stale results', async ({ page }) => {
    const created = await lifecycleFixture(page);
    const reads = await strictReadCounter(page);
    const search = await openGlobalSearch(page);
    await queryGlobal(search, 'badanie ambulatoryjne');
    await choose(search, 'note', created.notes.biopsy);
    const originalReads = await reads();
    const updated = await changeNote(page, created.notes.biopsy, { body: 'Fikcyjny nowy lokalny znacznik wyszukiwarki.' });
    const afterLocalWrite = await storedFingerprint(created.writer);
    await expect(search.locator('.vb22-body')).toHaveText(updated.body);
    // Local hooks, AuthUI.changed and the native BC/storage transports all
    // announce the same production write. They must share one index load.
    await page.waitForTimeout(350);
    expect(await reads() - originalReads).toBe(1);
    await queryGlobal(search, 'nowy lokalny znacznik');
    await expect(resultFor(search, 'note', created.notes.biopsy)).toHaveCount(1);
    expect(await reads() - originalReads).toBe(1);
    expect(await storedFingerprint(page)).toBe(afterLocalWrite);

    await search.getByRole('combobox', { name: 'Stan spraw', exact: true }).selectOption('open');
    await choose(search, 'note', created.notes.biopsy);
    await created.writer.evaluate(id => window.VildaVault.completePatientNote(id), created.notes.biopsy);
    await assertMissingSearch(search, { query: 'nowy lokalny znacznik', time: 'all', status: 'open', count: 0 });
    await search.getByRole('combobox', { name: 'Stan spraw', exact: true }).selectOption('completed');
    await choose(search, 'note', created.notes.biopsy);
    await expect(search.locator('.vgs-status')).toContainText('Zakończone');
    await expect(search.locator('.vb22-body')).toHaveText(updated.body);
    await created.writer.evaluate(id => window.VildaVault.removePatientNote(id), created.notes.biopsy);
    const afterDelete = await storedFingerprint(created.writer);
    await assertMissingSearch(search, { query: 'nowy lokalny znacznik', time: 'all', status: 'completed', count: 0 });
    expect(await storedFingerprint(page)).toBe(afterDelete);
  });

  test('another window renames primary and external patients, edits the real plan and removes both records from the index', async ({ page }) => {
    const created = await lifecycleFixture(page);
    await renamePrimary(created.writer, created.ids.a, 'PierwotnyIndeks');
    await renameExternal(created.writer, created.external, 'ZewnętrznyPierwotny');
    const search = await openGlobalSearch(page);
    await queryGlobal(search, 'PierwotnyIndeks');
    await choose(search, 'patient', created.ids.a);
    await renamePrimary(created.writer, created.ids.a, 'NowyIndeks');
    await expect(search.locator('.vgs-row')).toHaveCount(0);
    await queryGlobal(search, 'NowyIndeks');
    await choose(search, 'patient', created.ids.a);
    await expect(search.locator('.vb22-patient-link')).toContainText('NowyIndeks');

    await queryGlobal(search, 'ZewnętrznyPierwotny');
    await choose(search, 'patient', created.external);
    await renameExternal(created.writer, created.external, 'ZewnętrznyAktualny');
    await expect(search.locator('.vgs-row')).toHaveCount(0);
    await queryGlobal(search, 'ZewnętrznyAktualny');
    await choose(search, 'patient', created.external);
    await expect(search.locator('.vb22-patient-link')).toContainText('ZewnętrznyAktualny');

    await queryGlobal(search, 'plan dalszego postępowania');
    await choose(search, 'plan', created.planId);
    await mutatePlan(created.writer, created.ids.a, created.planId, 'edit', {
      title: 'Fikcyjny aktualny plan indeksu', goal: 'Fikcyjny nowy znacznik planu po zmianie w drugim oknie.',
    });
    await expect(search.locator('.vgs-row')).toHaveCount(0);
    await queryGlobal(search, 'nowy znacznik planu');
    await choose(search, 'plan', created.planId);
    await expect(search.locator('.vgs-title')).toHaveText('Fikcyjny aktualny plan indeksu');
    await created.writer.evaluate(id => window.VildaVault.removePatient(id), created.ids.a);
    await assertMissingSearch(search, { query: 'nowy znacznik planu', time: 'all', status: 'all', count: 0 });
    await queryGlobal(search, 'NowyIndeks');
    await expect(search.locator('.vgs-row')).toHaveCount(0);

    await queryGlobal(search, 'ZewnętrznyAktualny');
    await choose(search, 'patient', created.external);
    await created.writer.evaluate(id => window.VildaVault.removePatient(id), created.external);
    const afterDelete = await storedFingerprint(created.writer);
    await assertMissingSearch(search, { query: 'ZewnętrznyAktualny', time: 'all', status: 'all', count: 0 });
    expect(await storedFingerprint(page)).toBe(afterDelete);
  });

  test('a real corrupt encrypted note rejects the complete index and retry rereads the restored ciphertext', async ({ page }) => {
    const created = await lifecycleFixture(page);
    const before = await storedFingerprint(created.writer);
    await corruptFictionalCipher(created.writer, created.notes.biopsy);
    const search = await openGlobalSearch(page);
    await queryGlobal(search, 'Fikcyjny');
    await expect(search.getByRole('alert')).toContainText(SEARCH_READ_ERROR);
    await expect(search.locator('.vgs-row')).toHaveCount(0);
    await restoreFictionalCipher(created.writer);
    await search.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
    await expect(search.getByRole('alert')).toHaveCount(0);
    await choose(search, 'note', created.notes.biopsy);
    await expect(search.locator('.vb22-body')).toHaveText('Fikcyjna przyszła procedura do organizacji.');
    expect(await storedFingerprint(page)).toBe(before);
  });
});
