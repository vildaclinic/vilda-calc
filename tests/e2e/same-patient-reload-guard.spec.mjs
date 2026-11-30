import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient } from '../support/centile-live-fixture.mjs';

test('ponowne wczytanie z karty sprawdza bieżące pola przed odświeżeniem wskaźnika', async ({ page }) => {
  test.setTimeout(180_000);
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await loadPatient(page, ids.a, 'restore', { clear: true });
  const state = () => page.evaluate(() => {
    const status = window.VildaSaveStatusIndicator, live = status.getCurrentDecision();
    return { ready: live.ready, live: live.state, cached: status.getState() };
  });
  await expect.poll(state).toEqual({ ready: true, live: 'saved', cached: 'saved' });
  const weight = page.locator('#weight');
  const initial = await weight.inputValue();
  const snapshots = () => page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.length, ids.a);
  const before = await snapshots();
  const openCard = () => page.evaluate(id => window.VildaAuthUI.showPatientCard(id, record => {
    if (record) window.applyLoadedData(record);
  }, null), ids.a);
  const load = page.getByRole('button', { name: 'Wczytaj tego pacjenta' });
  const ordinary = page.getByRole('dialog', { name: 'Ten pacjent jest już wczytany' });
  const unsaved = page.getByRole('dialog', { name: 'Zapisać zmiany przed wczytaniem?' });

  // Defer the 400 ms UI update so the click happens in the same pre-debounce
  // window even on slow CI. The input, decision, card, guard and vault are real.
  await page.evaluate(() => {
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = (callback, delay, ...args) => schedule(callback, delay === 400 ? 60_000 : delay, ...args);
  });
  await weight.fill('48.7');
  await openCard();
  await expect(load).toBeVisible();
  expect(await state()).toEqual({ ready: true, live: 'dirty', cached: 'saved' });
  await load.click();
  await expect(unsaved.getByRole('button', { name: 'Zapisz i wczytaj' })).toBeVisible();
  await unsaved.getByRole('button', { name: 'Anuluj' }).click();
  await expect(load).toBeVisible();
  await expect(weight).toHaveValue('48.7');
  expect(await snapshots()).toBe(before);

  // The unchanged form still asks for explicit reload via the same card.
  await page.evaluate(() => window.VildaAuthUI.hide());
  await expect(load).toHaveCount(0);
  await weight.fill(initial);
  await openCard();
  await load.click();
  await expect(ordinary.getByRole('button', { name: 'Wczytaj ponownie' })).toBeVisible();
  await ordinary.getByRole('button', { name: 'Wczytaj ponownie' }).click();
  await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible();
});
