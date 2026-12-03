import { expect, test } from '@playwright/test';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { expectShellSignIn, shellDocument, signIn } from '../support/bezczynnosc-karta.mjs';
import { rapidReceiptActions } from '../support/blokada-powloki.mjs';

// P-BLOKADA-POWLOKI na telefonie (decyzja właściciela z 2026-12-03): blokada z bezczynności w trakcie Szybkiej
// ścieżki zostawia kartę w app.html, na ekranie logowania Startu; po zalogowaniu pokwitowanie ma „Dodaj wyniki
// badań”. Komputer: tests/e2e/blokada-powloki.spec.mjs. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

test('telefon: bezczynność w Szybkiej ścieżce — karta zostaje w app.html, a po zalogowaniu jest „Dodaj wyniki badań”', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  const before = await shellDocument(page);
  // Licznik bezczynności dokumentu powłoki.
  await page.evaluate(() => window.VildaVault.lock('idle'));
  await expectShellSignIn(page, before);
  await signIn(page);
  expect(await rapidReceiptActions(page)).toEqual([
    'Następny pacjent', 'Skopiuj podsumowanie wyników', 'Dodaj wyniki badań', 'Otwórz kartę pacjenta',
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
