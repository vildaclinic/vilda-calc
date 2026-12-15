import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { closePatientDocuments, DOCUMENTS_COPY, openPatientDescription } from '../support/patient-documents-ui.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

async function withPatientTabs(page, context, run) {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const [other] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => { window.open('/app.html#/start', '_blank'); }),
  ]);
  try {
    const second = await shellFrame(other);
    await readyForPatient(second);
    const otherTab = await second.evaluate(() => window.VildaPersistence.getTabId());
    expect(otherTab).toBeTruthy();
    expect(await frame.evaluate(() => window.VildaPersistence.getTabId())).not.toBe(otherTab);
    for (const host of [page, other]) {
      const banner = host.locator('#ww-tab-guard-dismiss');
      if (await banner.isVisible()) await banner.click();
    }

    await loadPatient(frame, ids.a, 'restore');
    // Check delivery in the actual consumer (shell for menu, Start for documents).
    async function loadOtherPatient(observer) {
      await observer.evaluate(tab => {
        window.addEventListener('storage', event => {
          if (event.storageArea === localStorage && event.key === 'vilda:sharedLoadSeq' && event.newValue?.startsWith(tab + ':')) {
            window.__otherTabLoaded = true;
          }
        });
      }, otherTab);
      await loadPatient(second, ids.b, 'restore');
      await expect(second.locator('#weight')).toHaveValue('41');
      await expect.poll(() => observer.evaluate(() => window.__otherTabLoaded)).toBe(true);
      await page.bringToFront();
    }
    await run({ first: frame, second, ids, loadOtherPatient });
  } finally {
    await other.close();
  }
}

test('Terminarz zachowuje zapis i powrót do wizyty A po wczytaniu B w innej karcie', async ({ page, context }) => {
  await withPatientTabs(page, context, async ({ first: frame, second, ids, loadOtherPatient }) => {
    const rows = () => frame.evaluate(async ids => ({
      a: await window.VildaVault.getPatientVisits(ids.a),
      b: await window.VildaVault.getPatientVisits(ids.b),
    }), ids);
    const before = await rows();
    const { snapshotId, visitId, rev } = before.a[0];
    const menu = page.locator('aside.sidebar-v2');
    const save = menu.locator('#saveDataBtnSidebar');
    const status = menu.locator('[data-menu-save-status]');
    const back = menu.locator('[data-menu-visit-return]');
    await frame.locator('#height').fill('162');
    await frame.locator('#height').blur();
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    await menu.locator('a[href="terminarz.html"]').click();
    const calendar = await shellFrame(page, 'Terminarz');
    await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible();
    await calendar.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked());
    await expect(save).toBeEnabled();
    await expect(back).toHaveAccessibleName(/Wróć do wizyty .*Antoni/);
    await loadOtherPatient(page);
    await expect(save).toBeEnabled();
    await expect(back).toHaveAccessibleName(/Wróć do wizyty .*Antoni/);
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    await save.click();
    await expect(status).toHaveAttribute('data-save-state', 'saved');
    await expect(page).toHaveURL(/#\/terminarz$/);
    const after = await rows();
    expect(after.b).toEqual(before.b);
    expect(after.a).toHaveLength(1);
    expect(after.a[0]).toMatchObject({
      patientId: ids.a, snapshotId, visitId, rev: rev + 1,
      payload: { user: { firstName: 'Antoni', height: 162, weight: 46 } },
    });
    await back.click();
    await expect(page).toHaveURL(/#\/start$/);
    await expect(frame.locator('#height')).toHaveValue('162');
    expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
    expect(await second.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  });
});

test('Dokumenty zachowują opis pierwszej osoby po wczytaniu drugiej w innej karcie przeglądarki', async ({ page, context }) => {
  await withPatientTabs(page, context, async ({ first, ids, loadOtherPatient }) => {
    const dialog = await openPatientDescription(page);
    const preview = dialog.getByLabel('Opis pacjenta do skopiowania');
    await expect(preview).toHaveValue(/\b46(?:[,.]0)?\s*kg\b/);
    const original = await preview.inputValue();
    // Odbieramy treść przekazaną do schowka bez zmiany schowka systemowego.
    await first.evaluate(() => {
      window.__documentCopies = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        async writeText(text) { window.__documentCopies.push(text); },
      } });
    });
    await loadOtherPatient(first);
    await expect(dialog).toBeVisible();
    await expect(preview).toHaveValue(original);
    expect(await first.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
    const expected = await first.evaluate(text => window.VildaSchowek.dlaSystemuSzpitalnego(text), original);
    await page.locator(DOCUMENTS_COPY).click();
    await expect.poll(() => first.evaluate(() => window.__documentCopies)).toEqual([expected]);

    await closePatientDocuments(page);
    await loadPatient(first, ids.b, 'restore');
    await openPatientDescription(page);
    await expect(preview).toHaveValue(/\b41(?:[,.]0)?\s*kg\b/);
    await expect(preview).not.toHaveValue(original);
    await page.locator(DOCUMENTS_COPY).click();
    await expect.poll(() => first.evaluate(() => window.__documentCopies)).toEqual([expected, expect.stringMatching(/\b41(?:[,.]0)?\s*kg\b/)]);
  });
});
