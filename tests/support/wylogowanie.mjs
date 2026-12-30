import { expect } from '@playwright/test';
import { fictionalPatient } from './centile-live-fixture.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { openPatientOverview, runCardAction } from './gabinet-visit-navigation.mjs';

// P-WYLOGUJ-PYTANIE (docs/clinical/ALGORITHMS.md): pytanie o niezapisane zmiany po kliknięciu „Wyloguj się”.
// Okno stoi zawsze w głównym dokumencie karty przeglądarki, także gdy formularz jest w panelu powłoki.
export const signOutQuestion = page => page.locator('[data-vilda-sign-out]').getByRole('dialog');

// Kliknięcie lekarza w widoczne „Wyloguj się”: menu boczne na komputerze, szuflada menu na telefonie.
export async function clickSignOut(page) {
  const button = page.locator('button.chrome-menu-logout:visible').first();
  if (!await button.isVisible()) await visibleChromeMenu(page);
  await button.click();
}

// Wylogowanie, przed którym w karcie jest niezapisana praca: pytanie pojawia się i lekarz ją odrzuca.
export async function signOutDiscarding(page) {
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: /wyloguj się$|bez zapisu$|mimo to$/i }).last().click();
}

// Fikcyjna pacjentka z zapisaną wizytą. `change` dopisuje do rekordu dane potrzebne w danym teście.
export const SAVED = 29.5;
export async function addPatient(frame, weight = SAVED, change = null) {
  return frame.evaluate(async record => {
    record.visit = window.VildaVisitContext.create({ clinicalDateISO: record.user.measuredAtISO });
    return (await window.VildaVault.savePatient(record, { dedup: false })).patientId;
  }, (() => {
    const record = fictionalPatient({ firstName: 'Lena', sex: 'F', age: 11, height: 138, weight });
    delete record.chartCreator;
    record.advanced.data.measurements = [{ ageMonths: 96, height: 126, weight: 24 }, { ageMonths: 120, height: 134, weight: 27.5 }];
    change?.(record);
    return record;
  })());
}
// Gabinet: otwarta zapisana wizyta w korekcie.
export async function openSavedVisit(frame, weight = SAVED, change = null) {
  const id = await addPatient(frame, weight, change);
  await openPatientOverview(frame, id);
  await runCardAction(frame, 'edit');
  // Karta wczytuje korektę w tle. Dopiero potem formularz i znacznik zapisu dotyczą otwartej wizyty.
  await expect.poll(() => frame.evaluate(patientId => { const now = window.VildaHomeEncounter.state(patientId); return !now.busy && now.mode; }, id), { timeout: 20_000 }).toBe('edit');
  await expect(frame.locator('#weight')).toHaveValue(String(weight));
  await expect.poll(() => frame.evaluate(() => { const now = window.VildaSaveStatusIndicator.getCurrentDecision(); return now.ready && now.state; })).toBe('saved');
  return { frame, id };
}
export const unlocked = page => page.evaluate(() => window.VildaVault?.isUnlocked() === true);
export async function expectSignedOut(page) {
  await expect(page.locator('.vilda-auth-login:visible, .vilda-auth-screen:visible').first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => unlocked(page).catch(() => null)).toBe(false);
  // Żadnych danych pacjentki w pamięci przeglądarki: ani jawnych, ani odłożonych na później.
  // Dwukropek przed „31.5” to sekundy w znaczniku czasu, a nie masa.
  expect(await page.evaluate(() => [sessionStorage, localStorage].flatMap(store => Object.keys(store)
    .filter(key => /Fikcyjny|Lena|(?<![\d:])31[.,]5(?!\d)/.test(store.getItem(key)) || /vildaCurrentPatientId|vildaMainSessionV1|vilda-save-ref-v1/.test(key) && store.getItem(key))))).toEqual([]);
}
export async function expectEditorQuestion(page) {
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Wylogować się bez zapisania?');
  await expect(question).toContainText('zmiany w otwartym oknie edycji');
  await question.getByRole('button', { name: 'Wróć', exact: true }).click();
  await expect(question).toBeHidden();
  expect(await unlocked(page)).toBe(true);
}
// Sprawdza, że „Wyloguj się” idzie prosto do wylogowania. Sejf zostaje otwarty, więc jeden test może obejrzeć kilka okien.
export async function expectNoQuestion(page) {
  await page.evaluate(() => {
    const vault = window.VildaVault;
    if (!vault.e2eLock) { vault.e2eLock = vault.lock; vault.lock = () => { window.e2eLocks = (window.e2eLocks || 0) + 1; }; }
    window.e2eLocks = 0;
  });
  await clickSignOut(page);
  await expect.poll(() => page.evaluate(() => [window.e2eLocks > 0, !!document.querySelector('[data-vilda-sign-out]:not([hidden])')])).toEqual([true, false]);
  await page.evaluate(() => { const vault = window.VildaVault; vault.lock = vault.e2eLock; delete vault.e2eLock; window.__vildaSignOutAccepted = 0; });
}
