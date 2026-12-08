import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// P-WIZYTA-ZMIANA-PACJENTA (decyzje właściciela 2026-12-07, makiety T3/T4/T6): on a phone
// the header names the open patient (first name, surname initial, age) and the visit
// state; the popover holds the full data and the open visit. Switching patients with a
// visit open shows one bottom sheet above the dock. Only fictional patients are used.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('phone header, popover and the end-visit sheet', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const p = await start.evaluate(() => {
    const value = window.VildaHomeGabinet.getHeaderPatient();
    return { short: value.firstName + ' ' + value.lastName[0] + '. · ' + value.ageShort, first: value.firstName, ageLabel: value.ageLabel };
  });
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill).toBeVisible();
  await expect(pill.locator('[data-header-patient-line]')).toHaveText(p.short);
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Tylko odczyt');
  await expect(pill).toHaveAttribute('data-header-kind', 'read');
  await expect(pill).toHaveAttribute('aria-label', new RegExp(`${p.ageLabel.replace('.', '\\.')}.*Tylko odczyt\\. Pokaż szczegóły$`));

  const header = start.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Szkic wizyty \d{2}\.\d{2}$/);
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Niezapisane zmiany');
  await expect(pill.locator('[data-header-patient-line]')).toHaveText(p.short);

  await pill.click();
  const popover = page.locator('.vilda-save-popover');
  await expect(popover).toBeVisible();
  await expect(popover.locator('.vsp-identity-name')).toContainText(p.first);
  await expect(popover.locator('.vsp-visit-title')).toHaveText(/^Nowa wizyta \d{2}\.\d{2}\.\d{4}$/);
  await expect(popover.locator('.vsp-visit-sub')).toHaveText(/^Otwarta od \d{2}:\d{2}$/);
  await expect(popover.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeEnabled();
  // Already on the visit screen: no separate return.
  await expect(popover.getByRole('button', { name: 'Wróć do wizyty', exact: true })).toBeHidden();
  expect(await popover.evaluate(node => {
    const r = node.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth;
  })).toBe(true);
  await pill.click();
  await expect(popover).toBeHidden();

  // Another patient: one bottom sheet, the dock hidden underneath.
  await start.locator('#vhomeGabinetHeader [data-start]').click();
  const office = start.locator('#vhomeGabinetStart');
  const entry = office.locator('[data-entry="office"]');
  const search = office.getByRole('searchbox');
  await expect(entry.or(search).filter({ visible: true })).toBeVisible();
  if (await entry.isVisible()) await entry.click();
  await search.fill('Beata');
  await office.locator('#vgs-results').getByRole('button', { name: /Beata/ }).click();
  const sheet = start.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect(sheet.locator('.vug-pill')).toHaveText('Niezapisane zmiany');
  await expect(sheet.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true })).toBeVisible();
  await expect(page.locator('#mobileBottomDock')).toBeHidden();
  const box = await sheet.boundingBox();
  const viewport = page.viewportSize();
  expect(box.y + box.height).toBeGreaterThanOrEqual(viewport.height - 2);
  await sheet.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  expect(await start.evaluate(() => window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode)).toBe('new');
});
