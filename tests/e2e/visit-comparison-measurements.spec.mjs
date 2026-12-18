import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

test.use({ reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(150_000);

const button = (root, name) => root.getByRole('button', { name, exact: true });

async function setup(page, tied = false) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const id = await frame.evaluate(tied => {
    const patientId = crypto.randomUUID();
    const name = 'Hanna Fikcyjna';
    const history = [
      { uid: 'm-test-a', ageMonths: 129, height: 143, weight: 37 },
      { uid: 'm-test-b', ageMonths: 129, height: 143.5, weight: 37.2 },
    ];
    if (!tied) history.push(
      { uid: 'm-test-11', ageMonths: 133, dateISO: '2025-09-11', height: 146, weight: 38 },
      { uid: 'm-test-24', ageMonths: 133, dateISO: '2025-09-24', height: 147, weight: 38.5 },
    );
    function save(day, age, ageMonths, height, weight, measurements, visitDay = day) {
      return window.VildaVault.savePatient({
        version: 1, name,
        user: { firstName: 'Hanna', lastName: 'Fikcyjna', sex: 'F', dobISO: '2014-08-07',
          age, ageMonths, measuredAtISO: day, height, weight },
        visit: window.VildaVisitContext.create({ patientId, clinicalDateISO: visitDay }),
        zscore: { resultsMode: true, dataSource: 'OLAF' },
        advanced: { name, data: { name, sex: 'F', currentAgeMonths: age * 12 + ageMonths,
          currentHeight: height, currentWeight: weight, measurements } },
      }, { patientId, dedup: false });
    }
    return save('2025-03-16', 10, 7, 141, 36, [], '2025-03-17')
      .then(() => save('2025-12-18', 11, 4, 149, 40, history)).then(() => patientId);
  }, tied);
  await openPatientOverview(frame, id);
  const analysis = frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await analysis.click();
  const card = frame.locator('#vhomeVisitComparison');
  const picker = frame.getByRole('dialog', { name: 'Wybierz pomiar', exact: true });
  const previous = button(card, 'Poprzednia wizyta');
  const latest = button(card, 'Ostatni pomiar');
  const other = button(card, 'Inny pomiar');
  const delta = key => card.locator('[data-comparison-metric="' + key + '"] .vcomp-delta');
  const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, id);
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  return { frame, card, previous, latest, other, picker, delta, snapshots };
}

async function fits(element) {
  await expect.poll(() => element.evaluate(root => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
}

test('Poprzednia wizyta, ostatni i inny pomiar z historii. Przełączanie wyłącznie w porównaniu', async ({ page }) => {
  const { frame, card, previous, latest, other, picker, delta, snapshots } = await setup(page);
  const saved = await snapshots();
  const comparison = card.locator('.vcomp-velocity');
  const actual = () => frame.evaluate(() => {
    const form = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    delete form.timestampISO; // generated anew by every capture
    return form;
  });
  const form = await actual();
  await expect(card).toContainText('Odstęp wizyt · 276 dni');
  await expect(card).toContainText('Odstęp pomiarów · 277 dni');
  await expect(card).toContainText('Pomiar · 16.03.2025');
  await expect(delta('height')).toHaveText('+8 cm');
  await expect(delta('weight')).toHaveText('+4 kg');
  await expect(comparison).toContainText('10,5 cm/rok');

  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await latest.click();
    await expect(latest).toHaveAttribute('aria-pressed', 'true');
    await expect(card).toContainText('Zmiana od ostatniego pomiaru');
    await expect(card).toContainText('24.09.2025');
    await expect(card).toContainText('Odstęp pomiarów · 85 dni');
    await expect(delta('height')).toHaveText('+2 cm');
    await expect(delta('weight')).toHaveText('+1,5 kg');
    await expect(comparison).toContainText('poniżej 6 mies.');
    await expect(comparison).not.toContainText('cm/rok');
    await fits(card);
    await other.click();
    await expect(picker).toBeVisible();
    await expect(picker.locator('.vcomp-option')).toHaveCount(5);
    await expect(picker.locator('.vcomp-option[aria-pressed=true]')).toContainText('24.09.2025');
    await fits(picker.locator('.vhome-dialog-body'));
    await picker.getByRole('button', { name: /11\.09\.2025/ }).click();
    await expect(other).toHaveAttribute('aria-pressed', 'true');
    await expect(other).toBeFocused();
    await expect(delta('height')).toHaveText('+3 cm');
    await expect(card).toContainText('Odstęp pomiarów · 98 dni');
    await other.press('Enter');
    await page.keyboard.press('Escape');
    await expect(other).toBeFocused();
    await expect(delta('height')).toHaveText('+3 cm');
    await other.click();
    await picker.getByRole('button', { name: /Bez daty · B/ }).click();
    await expect(card).toContainText('10 lat 9 mies.');
    await expect(card).toContainText('Bez daty · B');
    await expect(delta('height')).toHaveText('+5,5 cm');
    await expect(delta('weight')).toHaveText('+2,8 kg');
    await expect(comparison).toContainText('Brak daty pomiaru');
    await expect(card).not.toContainText(/\d+ dni|cm\/rok/);
    await fits(card);
    await button(card, 'Szczegóły porównania').click();
    const detail = frame.locator('#vhomeVisitComparisonDialog');
    await expect(detail).toContainText('Bez daty · B');
    await expect(detail.getByRole('row', { name: /Wzrost/ }).getByRole('cell')).toHaveText(['143,5', '149', '+5,5']);
    await page.keyboard.press('Escape');
    await previous.click();
    await expect(previous).toHaveAttribute('aria-pressed', 'true');
    await expect(comparison).toContainText('10,5 cm/rok');
    await fits(card);
  }
  expect(await snapshots()).toEqual(saved);
  expect(await actual()).toEqual(form);
});

test('Remis bez daty nie wybiera za lekarza. Brak antropometrii na nowej wizycie nie przenosi pomiaru z historii', async ({ page }) => {
  const { frame, card, previous, latest, picker, delta, snapshots } = await setup(page, true);
  const saved = await snapshots();
  await expect(picker).toBeHidden();
  await latest.click();
  await expect(picker).toContainText('Nie można ustalić kolejności pomiarów');
  await page.keyboard.press('Escape');
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await expect(latest).toBeFocused();
  await latest.click();
  await picker.getByRole('button', { name: /Bez daty · A/ }).click();
  await expect(delta('height')).toHaveText('+6 cm');
  await expect(card).not.toContainText('cm/rok');
  expect(await snapshots()).toEqual(saved);

  await openVisitAnalysis(frame, 'new');
  await expect(card).toContainText('Wpisz pomiar, aby zobaczyć zmianę.');
  await expect(latest).toBeHidden();
  await expect(card.locator('[data-comparison-metric]')).toHaveCount(0);
  await frame.locator('#weight').fill('41');
  await frame.locator('#weight').blur();
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await expect(delta('weight')).toHaveText('+1 kg');
  await expect(delta('height')).toHaveCount(0);
  await expect(card).not.toContainText('cm/rok');
});

test('Korekta daty wybranego pomiaru w otwartej wizycie wymaga ponownego wyboru', async ({ page }) => {
  const { frame, card, previous, latest, other, picker, snapshots } = await setup(page);
  const saved = await snapshots();
  await openVisitAnalysis(frame, 'restore');
  await latest.click();
  await expect(card).toContainText('Odstęp pomiarów · 85 dni');
  const dialog = await otworzPomiaryWzrostu(frame);
  const september = dialog.locator('[data-growth-row]').filter({ hasText: '24.09.2025' });
  await september.locator('[data-growth-calendar]').click();
  await dialog.locator('[data-growth-day="2025-09-25"]').click();
  await button(dialog, 'Zastosuj dane').click();
  await expect(dialog).toBeHidden();
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toContainText('Wybrany pomiar zmienił się lub jest niedostępny');
  await expect(card).toContainText('277 dni');
  await latest.click();
  await expect(card).toContainText('Odstęp pomiarów · 84 dni');
  await expect(card).not.toContainText('Wybrany pomiar zmienił się');
  await other.click();
  await expect(picker).not.toContainText('24.09.2025');
  await expect(picker.locator('.vcomp-option[aria-pressed=true]')).toBeFocused();
  await page.keyboard.press('End');
  await expect(picker.locator('.vcomp-option').last()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(picker.getByRole('button', { name: /Bez daty · A/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(other).toBeFocused();
  expect(await snapshots()).toEqual(saved);
});
