import { expect, test } from '@playwright/test';
import { expectOnTop, openVisitAndOtherCard, record, selected } from '../support/okno-nad-karta-fixture.mjs';

// Telefon 390 px: pytanie jest arkuszem od dołu, nad Kartą otwartą z „Szukaj” i nad dolnym menu.
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);

test('telefon: pytanie jest nad Kartą, „Anuluj” zostawia Kartę, a „Wróć do wizyty” pokazuje wizytę', async ({ page }) => {
  const { start, ids, card, dialog } = await openVisitAndOtherCard(page, { shell: true });
  const before = [await record(start, ids.a), await record(start, ids.b)];
  await card.click();
  await expectOnTop(page, dialog);
  const box = await dialog.boundingBox();
  expect(Math.round(box.x)).toBe(0);
  expect(Math.round(box.width)).toBe(390);
  expect(Math.round(box.y + box.height)).toBe(844);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeVisible();

  await card.click();
  await expectOnTop(page, dialog);
  await dialog.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#vilda-auth-ui-root')).toBeHidden();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
  await start.locator('#weight').click();
  await expect(start.locator('#weight')).toHaveValue('47');
  expect(await selected(page)).toBe(ids.a);
  expect([await record(start, ids.a), await record(start, ids.b)]).toEqual(before);
});
