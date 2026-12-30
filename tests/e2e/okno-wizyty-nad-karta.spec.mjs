import { expect, test } from '@playwright/test';
import { expectOnTop, openVisitAndOtherCard, record, selected } from '../support/okno-nad-karta-fixture.mjs';

// Karta innej osoby otwarta z „Szukaj” leży w dokumencie powłoki, nad ramką Start. Pytanie o otwartą
// wizytę musi być nad nią widoczne. Tylko fikcyjni pacjenci.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

for (const shell of [true, false]) {
  const place = shell ? 'powłoka' : 'samodzielny Start';
  test(`${place}: pytanie jest nad Kartą, a Escape i „Wróć do wizyty” zostawiają właściwy ekran`, async ({ page }) => {
    const { start, ids, card, dialog } = await openVisitAndOtherCard(page, { shell });
    const before = [await record(start, ids.a), await record(start, ids.b)];
    await card.click();
    await expectOnTop(page, dialog);

    // Escape zostawia lekarza na Karcie, z której przyszedł.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(card).toBeVisible();
    if (shell) await expect(card).toBeFocused();
    expect(await selected(page)).toBe(ids.a);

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
}

test('powłoka: odrzucenie zmian nad Kartą otwiera wybraną osobę', async ({ page }) => {
  const { start, ids, card, dialog } = await openVisitAndOtherCard(page, { shell: true });
  const before = await record(start, ids.a);
  await card.click();
  await expectOnTop(page, dialog);
  await dialog.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true }).click();
  await expect(start.locator('#vhomeGabinetHeader').getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#vilda-auth-ui-root')).toBeHidden();
  expect(await selected(page)).toBe(ids.b);
  expect(await record(start, ids.a)).toEqual(before);
});

test('powłoka: zapis z pytania nad Kartą zapisuje wizytę i otwiera wybraną osobę', async ({ page }) => {
  const { start, ids, card, dialog } = await openVisitAndOtherCard(page, { shell: true });
  const before = (await record(start, ids.a)).length;
  await card.click();
  await expectOnTop(page, dialog);
  await dialog.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true }).click();
  await expect(start.locator('#vhomeGabinetHeader').getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#vilda-auth-ui-root')).toBeHidden();
  const after = await record(start, ids.a);
  expect(after.length).toBe(before + 1);
  expect(after[0].payload.user).toMatchObject({ height: 160, weight: 47 });
});

test('powłoka: Karta odświeżona w tle przez synchronizację nie zasłania pytania', async ({ page }) => {
  const { ids, card, dialog } = await openVisitAndOtherCard(page, { shell: true });
  await card.click();
  await expectOnTop(page, dialog);
  const root = page.locator('#vilda-auth-ui-root');
  await root.evaluate(own => { own.firstElementChild.dataset.przed = '1'; });
  await page.evaluate(async id => {
    await window.VildaVault.savePatientNote({ patientId: id, title: 'Fikcyjna notatka z innego komputera', body: 'Fikcyjna treść.', category: 'treatment' });
    document.dispatchEvent(new CustomEvent('vilda:sync-merged', { detail: { patientIds: [id] } }));
  }, ids.b);
  // Karta naprawdę została zbudowana od nowa.
  await expect(root.locator('[data-przed]')).toHaveCount(0, { timeout: 15_000 });
  await expectOnTop(page, dialog);
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
});

test('powłoka: blokada sejfu przy pytaniu pokazuje ekran logowania', async ({ page }) => {
  const { start, card, dialog } = await openVisitAndOtherCard(page, { shell: true });
  await card.click();
  await expectOnTop(page, dialog);
  await start.evaluate(() => window.parent.VildaAuthUI.lockAndShowLogin());
  await expect(page.locator('#vilda-auth-ui-root').getByRole('heading', { name: 'Wybierz profil' })).toBeVisible({ timeout: 15_000 });
});

test('DocPro w powłoce: pytanie jest nad Kartą, a „Wróć do wizyty” odsłania wizytę', async ({ page }) => {
  const { owner, ids, card, dialog } = await openVisitAndOtherCard(page, { shell: true, docpro: true });
  await card.click();
  await expectOnTop(page, dialog);
  await dialog.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(page.locator('#vilda-auth-ui-root')).toBeHidden();
  // W DocPro otwarta wizyta jest w formularzu DocPro, więc „Wróć” odsłania właśnie jego.
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await owner.locator('#weight').click();
  await expect(owner.locator('#weight')).toHaveValue('47');
  expect(await selected(page)).toBe(ids.a);
});
