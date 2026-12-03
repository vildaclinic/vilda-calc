import { expect } from '@playwright/test';
import { shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';

// P-BLOKADA-POWLOKI: po zalogowaniu w powłoce zapis Szybkiej ścieżki i widoczne akcje pokwitowania.
// „Dodaj wyniki badań” jest tylko w powłoce, więc ta lista pokazuje, czy Gabinet działa w app.html.
// Dane wyłącznie fikcyjne.
export async function rapidReceiptActions(page) {
  const frame = await shellFrame(page);
  // Po przeładowaniu powłoki skrypt fikstury trafia w panelu Start tylko do początkowego about:blank, więc fikcyjny
  // plan PRO trzeba wybrać ponownie, gdy sejf jest już otwarty (jak po każdym nowym dokumencie w testach).
  await useSavedFixturePlan(page, frame);
  const rapid = frame.locator('#vhomeGabinetStart [data-entry="rapid"]');
  await expect(rapid).toBeVisible({ timeout: 30_000 });
  await rapid.click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  // Clearing the form for a new intake briefly quarantines edits.
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  for (const [id, value] of Object.entries({ firstName: 'Zofia', lastName: 'Fikcyjna', age: '5', ageMonths: '1', weight: '18', height: '108' })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption('F');
  await frame.locator('[data-rapid-save]').click();
  const receipt = frame.locator('[data-rapid-receipt]');
  await expect(receipt.getByRole('button', { name: 'Następny pacjent', exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await frame.evaluate(() => window.frameElement?.classList.contains('app-pane'))).toBe(true);
  return frame.evaluate(() => [...document.querySelectorAll('[data-rapid-receipt] .gb-receipt-actions > button')]
    .filter(button => button.getClientRects().length).map(button => button.textContent.trim()));
}
