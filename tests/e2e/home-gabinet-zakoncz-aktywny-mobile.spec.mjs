// P-ZAKONCZ-AKTYWNY (decyzja właściciela B, 2026-12-13; makieta, plansza „Telefon”) na telefonie, w powłoce app.html
// z dolnym menu: w czasie zapisu wizyty przez Kartę GH po punkcie „Zakończ wizytę” zostaje aktywne, „⋯” (dawne „Opcje”)
// wyłączone; dotknięcie kończy wizytę po zapisie, z punktem. Od P-NAGLOWKI-TELEFON-A (#1273) na telefonie „Zakończ wizytę”
// nie ma w nagłówku karty, jest w okienku pacjenta (P-OKIENKO-PACJENTA-A) — tam zostaje aktywne (P-ZAKONCZ-OKIENKO). Zapis wstrzymany
// w sejfie, żeby sprawdzić stan w trakcie (w aplikacji 0,2–0,5 s). Wszystkie osoby i punkty leczenia są fikcyjne; sejf
// efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, quiet, measure, fill, openRetro, showGhBlock, encounter, visitRow
} from '../support/gh-punkty-karta-r3.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-zt-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-zt-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-zt-3', 'continue', 11, 3, 33, 142, 1.0)];

test('telefon: w czasie zapisu wizyty przez Kartę „Zakończ wizytę” jest aktywne; jedno dotknięcie kończy wizytę po zapisie, z punktem', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Zakoncz-Aktywny-Tel', shell: true });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  const visitId = (await encounter(frame, id)).visitId;
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  await showGhBlock(frame, 'Punkty leczenia');
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '12', miesiace: '1', wzrost: '150,1', masa: '39,5', dawka: '1,1' });
  await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.savePatient;
    let open; const gate = new Promise(resolve => { open = resolve; });
    window.__ztW = { paused: 0, release: () => { vault.savePatient = original; open(); } };
    vault.savePatient = function (...args) {
      window.__ztW.paused += 1; vault.savePatient = original;
      return gate.then(() => original.apply(vault, args));
    };
  });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => frame.evaluate(() => window.__ztW.paused), { timeout: 20_000 }).toBe(1);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisywanie wizyty…');
  await frame.evaluate(() => new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
  // Nagłówek karty na telefonie: przycisk wizyty schowany (jest w okienku pacjenta), „⋯” wyłączone; stan przycisku
  // w nagłówku jest tym samym stanem, który czyta okienko.
  const button = frame.locator(`${HEADER} [data-home-encounter]`);
  await expect(button).toBeHidden();
  await expect(button).toHaveText('Zakończ wizytę');
  await expect(button).toBeEnabled();
  await expect(frame.locator(`${HEADER} [data-visit-actions]`)).toBeDisabled();
  await page.locator('#vildaHeaderSaveStatus').tap();
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
  await expect(popover).toBeVisible();
  const finish = popover.locator('[data-vsp-action="finish"]');
  await expect(finish).toContainText('Zakończ wizytę');
  await expect(finish).toBeEnabled();
  await expect(popover).not.toContainText('Poczekaj na zakończenie bieżącej operacji.');
  await finish.tap();
  await expect(popover).toBeHidden();
  // Zakończenie czeka na ten zapis: drugie dotknięcie nic już nie uruchamia.
  await expect(button).toBeDisabled();
  await frame.evaluate(() => window.__ztW.release());
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('browse');
  await expect(button).toHaveText('Nowa wizyta');
  const row = await visitRow(frame, id, visitId);
  expect(row.points).toHaveLength(4);
  expect(row.points.at(-1)).toMatchObject({ age: [12, 1], weight: 39.5, height: 150.1, doseAbs: 1.1 });
  const overflow = await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
