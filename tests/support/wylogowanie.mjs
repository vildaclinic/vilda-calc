import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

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
