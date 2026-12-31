import { expect, test } from '@playwright/test';
import { GLOBAL_QUERY, SEARCH_WORKSPACE, globalSearchFixture, openGlobalSearch, queryGlobal, resultFor } from '../support/global-search-fixture.mjs';
import { LONG_QUERY, RETURN_TO_SEARCH, actualGhControl, assertSearchContext, contextAtAction, openLongResult, persistedSearchFingerprint, searchNote, searchReturnFixture } from '../support/search-return-browser-fixture.mjs';

test.setTimeout(180000);

test.describe('desktop 1440', () => {
  test.use({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15000, navigationTimeout: 30000 });

  test('patient return preserves the 81st result, both scroll positions, filters and subsequent list return', async ({ page }) => {
    const created = await searchReturnFixture(page);
    const persistedBefore = await persistedSearchFingerprint(created.frame, created.ids.a);
    const { search } = await openLongResult(page, created);
    const action = search.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true });
    const before = await contextAtAction(search, action);
    expect(before.detailScroll, 'a real long preview was scrolled').toBeGreaterThan(1000);
    await action.click();
    const card = page.locator('.vilda-auth-patient-card');
    await expect(card).toBeVisible();
    await expect(card.locator(`[data-note-id="${created.longNotes[80]}"]`)).toBeVisible();
    await card.getByRole('button', { name: RETURN_TO_SEARCH, exact: true }).click();
    await assertSearchContext(page, before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(await persistedSearchFingerprint(created.frame, created.ids.a)).toBe(persistedBefore);
  });

  test('a patient header opens a real default tab and an external patient returns to its own result', async ({ page }) => {
    const created = await globalSearchFixture(page);
    let search = await openGlobalSearch(page);
    await queryGlobal(search, 'Bez Wpisów');
    await resultFor(search, 'patient', created.noMatters).click();
    let action = search.getByRole('button', { name: 'Otwórz kartę pacjenta ↗', exact: true });
    const headerContext = await contextAtAction(search, action);
    await action.click();
    let card = page.locator('.vilda-auth-patient-card');
    await expect(card).toBeVisible();
    await expect(card.locator('button[data-tab="antro"]')).toHaveClass(/active|selected/);
    await expect(card.locator('[data-tab="status"]')).toHaveCount(0);
    await card.getByRole('button', { name: RETURN_TO_SEARCH, exact: true }).click();
    search = await assertSearchContext(page, headerContext);
    await queryGlobal(search, 'konsultacja zewnętrzna');
    await resultFor(search, 'note', created.notes.external).click();
    action = search.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true });
    const externalContext = await contextAtAction(search, action);
    await action.click();
    const returnButton = page.getByRole('button', { name: RETURN_TO_SEARCH, exact: true });
    await expect(returnButton).toBeVisible();
    await expect(page.locator('.vilda-auth-overlay')).toContainText('Fikcyjny Zewnętrzny');
    await returnButton.click();
    await assertSearchContext(page, externalContext);
  });

  test('lock invalidates the patient return ticket and unlocking cannot resurrect the old query', async ({ page }) => {
    const created = await globalSearchFixture(page);
    const search = await searchNote(page, created.notes.biopsy, 'badanie ambulatoryjne');
    await search.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true }).click();
    const card = page.locator('.vilda-auth-patient-card');
    const auth = page.locator('#vilda-auth-ui-root');
    await expect(card).toBeVisible();
    // The loading placeholder is also a patient card. Finish opening the
    // requested note before testing invalidation of its established return.
    await expect(card.locator(`[data-note-id="${created.notes.biopsy}"]`)).toBeVisible();
    await expect(auth).not.toHaveAttribute('data-busy', '1');
    await page.evaluate(() => window.VildaVault.lock('manual'));
    await expect(page.locator('.vgs')).toHaveCount(0);
    await expect(page.getByRole('button', { name: RETURN_TO_SEARCH, exact: true })).toHaveCount(0);
    await auth.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
    await auth.locator('input[type=password]').fill('E2e#SiatkaNowyPomiar!2026');
    await auth.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
      && !document.documentElement.classList.contains('vilda-auth-locked'));
    await page.keyboard.press('Escape');
    await expect(page.locator('.vgs')).toHaveCount(0);
    const fresh = await openGlobalSearch(page);
    await expect(fresh.getByRole('searchbox', { name: GLOBAL_QUERY, exact: true })).toHaveValue('');
    await expect(fresh.locator('.vgs-row')).toHaveCount(0);
  });

  test('a real DocPro control opens its exact saved note and can return to Search', async ({ page }) => {
    test.setTimeout(300_000);
    const created = await globalSearchFixture(page);
    const { point, note } = await actualGhControl(page, created);
    let search = await searchNote(page, note.id, 'leczenie rhGH');
    const action = search.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true });
    const before = await contextAtAction(search, action);
    const savedBefore = await page.evaluate(id => window.VildaVault.getPatientNote(id), note.id);
    expect(savedBefore.ghPointId).toBe(String(point.id));
    expect(savedBefore.patientId).toBe(created.ids.a);
    await action.click();
    // The restored office may keep its own patient card behind Search.
    // Only the dialog opened from this result owns the return action.
    const card = page.locator('#vilda-auth-ui-root .vilda-auth-patient-card');
    await expect(card).toBeVisible();
    await expect(card.locator(`[data-note-id="${note.id}"]`)).toBeVisible();
    await expect(card.locator(`[data-note-id="${note.id}"]`)).toContainText(note.body);
    await expect(page.locator(`.vilda-auth-patient-card [data-note-id="${note.id}"]:visible`)).toHaveCount(1);
    for (const id of await page.locator('.vilda-auth-patient-card[data-home-patient-id]')
      .evaluateAll(cards => cards.map(el => el.dataset.homePatientId))) expect(id).toBe(created.ids.a);
    await expect(card.locator(`[data-note-id="${note.id}"]`).getByRole('button', { name: /^(Edytuj|Usuń)$/ })).toHaveCount(0);
    await card.getByRole('button', { name: RETURN_TO_SEARCH, exact: true }).click();
    search = await assertSearchContext(page, before);
    await expect(search.locator('.vb22-body')).toContainText('Kontrola leczenia hormonem wzrostu');
    expect(await page.evaluate(id => window.VildaVault.getPatientNote(id), note.id)).toEqual(savedBefore);
  });

  test('shell Search retains the 81st row through current header Search and a patient roundtrip', async ({ page }) => {
    const created = await searchReturnFixture(page, { shell: true });
    const { listScroll } = await openLongResult(page, created);
    let search = page.locator(`${SEARCH_WORKSPACE} .vgs`);
    await expect(search.locator('.vgs-row')).toHaveCount(96);
    await expect(search.locator('.vgs-title')).toHaveText(`${LONG_QUERY} 081`);
    expect(await search.locator('.vgs-list').evaluate(node => node.scrollTop)).toBeCloseTo(listScroll, 0);
    const action = search.getByRole('button', { name: 'Otwórz w karcie pacjenta ↗', exact: true });
    const before = await contextAtAction(search, action);
    await action.click();
    const card = page.locator('.vilda-auth-patient-card');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: RETURN_TO_SEARCH, exact: true }).click();
    search = await assertSearchContext(page, before);
    await expect(resultFor(search, 'note', created.longNotes[80])).toHaveAttribute('aria-current', 'true');
  });
});
