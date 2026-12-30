import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { clickSignOut, signOutQuestion } from '../support/wylogowanie.mjs';

// P-WYLOGUJ-PYTANIE na telefonie: „Wyloguj się” jest w szufladzie menu, a okno zakrywa dolne menu.
// Wyłącznie fikcyjne konto i fikcyjna pacjentka.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(120_000);

test('telefon: okno zakrywa dolne menu, „Wróć” zachowuje wpis i oddaje fokus menu', async ({ page }) => {
  const frame = await createFictionalAccount(page, { shell: true, pro: true });
  const id = await frame.evaluate(async record => {
    record.visit = window.VildaVisitContext.create({ clinicalDateISO: record.user.measuredAtISO });
    return (await window.VildaVault.savePatient(record, { dedup: false })).patientId;
  }, fictionalPatient({ firstName: 'Lena', sex: 'F', age: 11, height: 138, weight: 29.5 }));
  await openPatientOverview(frame, id);
  await runCardAction(frame, 'edit');
  await expect(frame.locator('#weight')).toHaveValue('29.5');
  await expect.poll(() => frame.evaluate(() => { const now = window.VildaSaveStatusIndicator.getCurrentDecision(); return now.ready && now.state; })).toBe('saved');
  await frame.locator('#weight').fill('31.5');
  await frame.locator('#weight').press('Tab');
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  await clickSignOut(page);
  const question = signOutQuestion(page);
  for (const name of ['Zapisz i wyloguj się', 'Odrzuć zmiany i wyloguj się', 'Wróć']) await expect(question.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  // Dotknięcie w miejscu dolnego menu trafia w okno, a nie w przełącznik paneli.
  expect(await page.evaluate(() => {
    const dock = document.getElementById('mobileBottomDock').getBoundingClientRect();
    return [0.15, 0.5, 0.85].map(part => !!document.elementFromPoint(dock.left + dock.width * part, dock.top + dock.height / 2)?.closest('[data-vilda-sign-out]'));
  })).toEqual([true, true, true]);
  await question.getByRole('button', { name: 'Wróć' }).click();
  await expect(question).toHaveCount(0);
  await expect(page.locator('[data-vilda-chrome-menu-btn]:visible').first()).toBeFocused();
  await expect(frame.locator('#weight')).toHaveValue('31.5');
  expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(true);
});
