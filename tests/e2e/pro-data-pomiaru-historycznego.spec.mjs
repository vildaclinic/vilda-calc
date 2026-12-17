import { expect, test } from '@playwright/test';
import { createFictionalAccount, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';

test.use({ reducedMotion: 'reduce' });
test.setTimeout(120_000);

const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const field = (row, index) => row.locator('[data-growth-history-field="' + index + '"]');
const day = (dialog, date) => dialog.locator('[data-growth-day="' + date + '"]');
const measurements = frame => frame.evaluate(() =>
  window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.data.measurements);

test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

test('Kalendarz przy wieku. Pierwszy wiersz, ponowne otwarcie, zmiana samej daty, powrót do wieku i drugi identyczny pomiar', async ({ page }) => {
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await frame.locator('#vhomeGabinetStart [data-entry="new"]').click();
  const form = frame.locator('#vhomeGabinetRegistration').getByRole('form', { name: 'Formularz dodawania pacjenta' });
  await form.getByLabel('Nazwisko', { exact: true }).fill('Fikcyjna');
  await form.getByLabel('Imię', { exact: true }).fill('Maria');
  await form.getByLabel('Pełna data urodzenia', { exact: true }).fill('07-08-2012');
  await expect(button(form, 'Żeńska')).toHaveAttribute('aria-pressed', 'true');
  await button(form, 'Dodaj pacjenta').click();
  await expect(frame.locator('#vhomeGabinetHeader')).toContainText('Maria');
  await openVisitAnalysis(frame, 'new');
  const dialog = await otworzPomiaryWzrostu(frame);
  const row = dialog.locator('[data-growth-row]').first();
  const open = row.locator('[data-growth-calendar]');
  const popup = dialog.getByRole('dialog', { name: 'Data pomiaru' });
  const apply = button(dialog, 'Zastosuj dane');
  for (const [i, val] of ['11', '1', '146', '38'].entries()) await field(row, i).fill(val);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await dialog.locator('.vhome-dialog-body').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await open.click();
    await expect(popup).toBeVisible();
    expect(await popup.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await expect(day(dialog, '2023-09-11')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(open).toBeFocused();
    await expect(field(row, 1)).toBeEditable();
  }
  await open.click();
  await popup.getByLabel('Rok pomiaru').selectOption('2012');
  await popup.getByLabel('Miesiąc pomiaru').selectOption('8');
  await expect(day(dialog, '2012-08-06')).toBeDisabled();
  await expect(day(dialog, '2012-08-07')).toBeEnabled();
  await button(popup, 'Anuluj wybór daty').click();
  await open.click();
  await day(dialog, '2023-09-06').click();
  await expect(field(row, 1)).toHaveValue('0');
  await expect(field(row, 0)).not.toBeEditable();
  await expect(row.getByRole('status')).toContainText('Wiek zmienił się');
  await open.click();
  await day(dialog, '2023-09-07').click();
  await expect(field(row, 1)).toHaveValue('1');
  await expect(row).toContainText('07.09.2023');
  expect(await measurements(frame)).toHaveLength(0);
  await apply.click();
  await expect(dialog).toBeHidden();
  const [first] = await measurements(frame);
  expect(first).toMatchObject({ uid: expect.stringMatching(/^m-.+/), dateISO: '2023-09-07', ageMonths: 133, height: 146, weight: 38 });
  await expect(frame.locator('#height')).toHaveValue('');
  await expect(frame.locator('#weight')).toHaveValue('');
  await otworzPomiaryWzrostu(frame);
  await expect(apply).toBeDisabled();
  await open.click();
  await expect(day(dialog, '2023-09-07')).toHaveAttribute('aria-pressed', 'true');
  await day(dialog, '2023-09-11').click();
  await apply.click();
  await expect(dialog).toBeHidden();
  expect(await measurements(frame)).toEqual([expect.objectContaining({ uid: first.uid, dateISO: '2023-09-11', ageMonths: 133 })]);
  await otworzPomiaryWzrostu(frame);
  await open.click();
  await button(popup, 'Usuń datę').click();
  await expect(field(row, 1)).toBeEditable();
  await expect(field(row, 1)).toHaveValue('1');
  await apply.click();
  await expect(dialog).toBeHidden();
  const [ageOnly] = await measurements(frame);
  expect(ageOnly).toMatchObject({ uid: first.uid, ageMonths: 133 });
  expect(ageOnly).not.toHaveProperty('dateISO');
  await otworzPomiaryWzrostu(frame);
  await button(dialog, '+ Dodaj pomiar').click();
  for (const [i, val] of ['11', '1', '146', '38'].entries()) await field(row, i).fill(val);
  await apply.click();
  await expect(dialog).toBeHidden();
  const both = await measurements(frame);
  expect(both).toHaveLength(2);
  for (const point of both) expect(point).toMatchObject({ uid: expect.stringMatching(/^m-.+/), ageMonths: 133, height: 146, weight: 38 });
  expect(new Set(both.map(point => point.uid)).size).toBe(2);
  expect(both.map(point => point.uid)).toContain(first.uid);
  await otworzPomiaryWzrostu(frame);
  await open.click();
  await day(dialog, '2023-09-11').click();
  await apply.click();
  await expect(dialog).toBeHidden();
  const identity = rows => rows.map(({ uid, dateISO }) => [uid, dateISO ?? null]).sort();
  const original = identity(await measurements(frame));
  expect(original.map(([, date]) => date)).toEqual(expect.arrayContaining([null, '2023-09-11']));
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readMainSession()?.advanced?.data?.measurements)
    .then(rows => identity(rows || []))).toEqual(original);
  await page.reload({ waitUntil: 'load' });
  const restored = await shellFrame(page);
  await readyForPatient(restored);
  await showRestoredAnalysis(restored);
  const reopened = await otworzPomiaryWzrostu(restored);
  await expect(reopened.locator('[data-growth-row]')).toHaveCount(2);
  await expect(reopened.locator('.vhome-growth-day').filter({ hasText: '11.09.2023' })).toHaveCount(1);
  expect(identity(await measurements(restored))).toEqual(original);
});

test('Kalendarz w starszej wizycie bez daty urodzenia pozostawia wpisany wiek i blokuje przyszłość', async ({ page }) => {
  const frame = await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true });
  const name = 'Fikcyjna Julia', date = '2023-12-17';
  const visit = await frame.evaluate(clinicalDateISO => window.VildaVisitContext.create({ clinicalDateISO }), date);
  await wczytajWizyteWzrostowa(frame, { name, visit,
    user: { firstName: 'Julia', lastName: 'Fikcyjna', age: 11, ageMonths: 4, sex: 'F', height: 148, weight: 39, measuredAtISO: date },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 136, currentHeight: 148, currentWeight: 39,
      measurements: [{ ageMonths: 133, weight: 38, height: 146, uid: 'm-local-fixture' }] } } });
  const dialog = await otworzPomiaryWzrostu(frame), row = dialog.locator('[data-growth-row]').first();
  await row.locator('[data-growth-calendar]').click();
  await expect(day(dialog, '2023-12-18')).toBeDisabled();
  await dialog.getByLabel('Miesiąc pomiaru').selectOption('9');
  await day(dialog, '2023-09-11').click();
  await expect(field(row, 0)).toBeEditable();
  await expect(field(row, 0)).toHaveValue('11');
  await expect(field(row, 1)).toHaveValue('1');
  await button(dialog, 'Zastosuj dane').click();
  await expect(dialog).toBeHidden();
  expect(await measurements(frame)).toEqual([expect.objectContaining({ uid: 'm-local-fixture', dateISO: '2023-09-11', ageMonths: 133 })]);
});
