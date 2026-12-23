// P-WPIS-PRZED-BAZA — masa wpisana zaraz po otwarciu wizyty nie może uchodzić za zapisaną. Dane fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, runCardAction } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  // Wolny komputer: ustalenie bazy porównania (publishStatusLater) czeka, aż test je zwolni.
  // Wstrzymujemy tylko to jedno odliczanie. Kolejność nie zależy więc od szybkości maszyny.
  await page.addInitScript(() => {
    const original = window.setTimeout, held = [];
    window.setTimeout = function (callback, delay, ...rest) {
      if (window.__wstrzymajBaze && delay === 150 && /publishStatusLater/.test(new Error().stack)) {
        held.push(callback);
        return 0;
      }
      return original.call(this, callback, delay, ...rest);
    };
    window.__ustalBaze = () => {
      window.__wstrzymajBaze = false;
      return held.splice(0).map(callback => callback()).length;
    };
  });
});

const patient = (firstName, weight = 29.5) => {
  const data = fictionalPatient({ firstName, sex: 'F', age: 11, height: 138, weight });
  Object.assign(data.advanced.data, { currentAgeMonths: 132, currentHeight: 138, currentWeight: weight });
  data.advanced.data.measurements = [
    { ageMonths: 108, height: 130, weight: 26 }, { ageMonths: 120, height: 134, weight: 27.5 },
  ];
  delete data.chartCreator;
  return data;
};
const add = (frame, data) => frame.evaluate(async value =>
  (await window.VildaVault.savePatient(value, { dedup: false })).patientId, data);
const savedWeights = (frame, id) => frame.evaluate(async key =>
  (await window.VildaVault.getPatient(key)).snapshots.map(row => row.payload.user.weight), id);
const decision = frame => frame.evaluate(() => {
  const { ready, state } = window.VildaSaveStatusIndicator.getCurrentDecision();
  return { ready, state };
});
const label = frame => frame.evaluate(() => window.VildaSaveStatusIndicator.getState());

async function openForEdit(frame, id) {
  await openPatientOverview(frame, id);
  await expect.poll(() => decision(frame)).toMatchObject({ ready: true });
  await frame.evaluate(() => { window.__wstrzymajBaze = true; });
  await runCardAction(frame, 'edit');
  await expect(frame.locator('#weight')).toBeEditable();
  await expect(frame.locator('#weight')).toHaveValue('29.5');
}
async function restoreSaved(page, id) {
  await page.evaluate(key => {
    window.__wstrzymajBaze = true;
    window.VildaAuthUI.showPatientCard(key, result => { if (result) window.applyLoadedData(result); }, null);
  }, id);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await page.locator('#vildaLcmRestore').click();
  await expect(page.locator('#weight')).toHaveValue('29.5');
}
// Zwolnienie co najmniej jednego wstrzymanego odliczania dowodzi, że wpis był przed ustaleniem bazy.
async function establishReference(frame) {
  expect(await decision(frame)).toMatchObject({ ready: false });
  expect(await frame.evaluate(() => window.__ustalBaze())).toBeGreaterThan(0);
}
async function typeBeforeReference(page, frame, value) {
  await frame.locator('#weight').click({ clickCount: 3 });
  await page.keyboard.type(value);
  await page.keyboard.press('Tab');
  await establishReference(frame);
}

test('Gabinet: masa wpisana przed ustaleniem bazy ostrzega przy zmianie pacjenta i daje się zapisać', async ({ page }) => {
  const frame = await createFictionalAccount(page, { shell: true });
  const other = await add(frame, patient('Druga', 31));
  const id = await add(frame, patient('Wczesna'));
  await openForEdit(frame, id);
  await typeBeforeReference(page, frame, '31.5');

  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'dirty' });
  expect(await label(frame)).toBe('dirty');
  expect(await savedWeights(frame, id)).toEqual([29.5]);

  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await frame.locator(`.vilda-patient-database .pt-row[data-patient-id="${other}"] .pt-row-open`).click();
  const question = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
  await question.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true }).click();
  await expect.poll(() => savedWeights(frame, id)).toEqual([31.5]);
});

test('Konto Free: masa wpisana przed ustaleniem bazy nie znika przy zamykaniu karty bez pytania', async ({ page }) => {
  await createFictionalAccount(page, { pro: false });
  const id = await add(page, patient('Podstawowa'));
  await restoreSaved(page, id);
  await typeBeforeReference(page, page, '31.5');

  await expect.poll(() => decision(page)).toEqual({ ready: true, state: 'dirty' });
  await page.locator('[data-menu-clear]:visible').first().click();
  const question = page.locator('.vug-backdrop');
  await expect(question).toContainText('Niezapisane zmiany', { ignoreCase: true });
  await question.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(page.locator('#weight')).toHaveValue('31.5');
  expect(await savedWeights(page, id)).toEqual([29.5]);
});

test('Gabinet: kliknięcie w pole i Tab bez zmiany masy nadal dają „Zapisano”', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await add(frame, patient('Bezzmian'));
  await openForEdit(frame, id);
  await frame.locator('#weight').click();
  await page.keyboard.press('Tab');
  await establishReference(frame);
  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'saved' });
  expect(await label(frame)).toBe('saved');
});
