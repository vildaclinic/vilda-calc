// P-GH-WSKAZNIKI, etap 4c-3 na telefonie (decyzja właściciela 2026-12-10, 6; makieta etapu 4c: S6), w powłoce app.html:
// preparat i wiek kostny punktu w trzeciej linii wiersza „Punktów leczenia” (wiek kostny pod pomiarem ukryty);
// po zapisie punktu z tej wizyty tabela wskaźników zaznacza wiersz „ta wizyta”. Komputer: home-gabinet-gh-karta-od-razu.spec.mjs.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { BLOCK, DIALOG, GH, HEADER, NATIVE, chooseGhTab, measure, point, quiet, setup, showGhBlock }
  from '../support/gh-punkty-karta-r3.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(300_000);

const G = 'Genotropin 12 mg';
const KURS = [
  point('fikc-odt-1', 'start', 9, 5, 27.0, 131.0, 0.8, { boneAge: 8 }),
  point('fikc-odt-2', 'continue', 9, 11, 28.5, 134.4, 0.85),
  point('fikc-odt-3', 'continue', 10, 5, 30.2, 137.6, 0.9),
  point('fikc-odt-4', 'continue', 10, 11, 32.0, 140.6, 0.95, { drug: G }),
  point('fikc-odt-5', 'continue', 11, 5, 34.0, 143.4, 1.0, { drug: G, boneAge: 12 }),
];

test('telefon: preparat i wiek kostny w trzeciej linii wiersza; wiersz „ta wizyta” po zapisie punktu', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const { frame, id } = await setup(page, { points: KURS, firstName: 'Od-Razu-Telefon', shell: true, age: 12, height: 143.4, weight: 34.0 });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '146.0', '36.0');
  await quiet(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  const wybor = frame.locator(`${NATIVE} .vhome-b1-mobile-select`);
  if (await wybor.isVisible()) await wybor.selectOption('treatment');
  else await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await showGhBlock(frame, 'Punkty leczenia');

  const wiersz = pointId => frame.locator(`${BLOCK} tbody tr[data-gh-point-id="${pointId}"]`);
  const preparat = wiersz('fikc-odt-5').locator('.vpt-ghp-c-preparat');
  await expect(preparat).toBeVisible();
  await expect(preparat).toContainText(G, { useInnerText: true });
  await expect(preparat.locator('.vpt-ghp-c-dop:visible')).toHaveText('wiek kostny 12,0 l.');
  expect(await preparat.locator('.vpt-ghp-c-dop').evaluate(el => getComputedStyle(el, '::before').content)).toContain('·');
  await expect(wiersz('fikc-odt-4').locator('.vpt-ghp-c-preparat')).toHaveText(G);
  await expect(wiersz('fikc-odt-3').locator('.vpt-ghp-c-preparat')).toHaveText('Omnitrope 10 mg');
  await expect(wiersz('fikc-odt-5').locator('.vpt-ghp-c-pomiar .vpt-ghp-dop')).toBeHidden();
  // Trzecia linia pod dwiema pierwszymi, bez przewijania w bok.
  const [linia2, linia3] = await Promise.all([wiersz('fikc-odt-5').locator('.vpt-ghp-c-pomiar').boundingBox(), preparat.boundingBox()]);
  expect(linia3.y).toBeGreaterThan(linia2.y);
  expect(await frame.locator(BLOCK).evaluate(n => n.scrollWidth <= n.clientWidth + 1)).toBe(true);

  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill('1,1');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Wskaźniki przeliczone.', { timeout: 30_000 });
  await chooseGhTab(frame, 'Analiza');
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr.is-this-visit`)).toHaveCount(1);
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`).first()).toHaveClass('is-this-visit');
  expect(errors).toEqual([]);
});
