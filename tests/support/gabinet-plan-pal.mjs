import { expect } from '@playwright/test';
import { createFictionalAccount, loadPatient } from './centile-live-fixture.mjs';

export async function otworzWizyteZPlanem(page, user, clinical = {}) {
  await createFictionalAccount(page);
  const measuredAtISO = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  const patientId = await page.evaluate(async ({ user, measuredAtISO, clinical }) => {
    const record = await window.VildaVault.savePatient({ version: 1, name: 'Testowy Fikcyjny', clinical,
      user: { firstName: 'Fikcyjny', lastName: 'Testowy', ...user, measuredAtISO } }, { dedup: false });
    return record.patientId;
  }, { user, measuredAtISO, clinical });
  await loadPatient(page, patientId, 'restore');
}

export async function wybierzPalWPlanie(page, user, value) {
  await otworzWizyteZPlanem(page, user);
  await page.getByRole('button', { name: 'Otwórz plan żywieniowy', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await dialog.locator('[data-home-diet-field="palFactor"]').selectOption(value);
  await dialog.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ }).click();
  await expect(page.locator('#palFactor')).toHaveValue(value);
  await dialog.getByRole('button', { name: 'Zamknij zalecenia dietetyczne', exact: true }).click();
  await expect(dialog).toBeHidden();
}
