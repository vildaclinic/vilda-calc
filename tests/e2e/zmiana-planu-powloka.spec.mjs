import { expect, test } from '../support/test-czas.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';
import { anuluj, bezStarychDanych, gosc, kartaOtwarta, kartoteka, konto, odpowiedz, odrzuc, otworzBaze, panel, planPoOdswiezeniu, sprawdzOkno, stan, stanPoWczytaniu, SZKIC,
  ustawPlanPowloki, wpisz, wybierzZBazy, zaloguj } from '../support/zmiana-planu-okno.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): zmiana planu albo konta przy otwartej powłoce.
// Każdy panel trzyma własny formularz, a szkic jest wspólny. Lekarz odpowiada raz, w panelu,
// w którym pracuje; po odrzuceniu ukryte panele też nie mają danych z poprzedniego planu.
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(300_000);

const KLIRENS = 'Odrzucenie usunie też niezapisane oznaczenia i wynik Klirensu.';

async function bezPytan(page) {
  for (const dokument of page.frames()) await expect(dokument.locator('.vug-backdrop')).toHaveCount(0);
}

test('gość po zalogowaniu na konto PRO: wybór pacjenta z Klirensu pyta raz i czyści wszystkie panele', async ({ page }) => {
  const { start, ids, komunikaty } = await gosc(page, 'pro');
  await wpisz(start);
  let klirens = await panel(page, 'klirens');
  await klirens.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
  await klirens.locator('#Scr').fill('0.6');
  await klirens.locator('#Scr').blur();
  await zaloguj(page, 'pro');
  klirens = await panel(page, 'klirens');
  const zapisane = await kartoteka(klirens);
  const przed = await stan(klirens);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null });

  await otworzBaze(page, klirens);
  await wybierzZBazy(klirens, ids.a);
  await expect(await sprawdzOkno(klirens, 'dalej')).toContainText(KLIRENS);
  await anuluj(klirens, 'dalej', przed);
  await expect(klirens.locator('#Scr')).toHaveValue('0.6');
  await wybierzZBazy(klirens, ids.a);
  await odrzuc(klirens, 'dalej');

  const gabinet = await shellFrame(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 60_000 });
  await kartaOtwarta(gabinet, ids.a, 'Antoni');
  await bezPytan(page);
  await bezStarychDanych(gabinet);
  await bezStarychDanych(klirens);
  await expect(klirens.locator('#Scr')).toHaveValue('');
  expect(await kartoteka(gabinet)).toEqual(zapisane);
  expect(komunikaty).toEqual([]);
});

test('gość po zalogowaniu na konto PRO: wybór pacjenta z DocPro pyta raz, a Start pokazuje jego kartę', async ({ page }) => {
  const { start, ids, komunikaty } = await gosc(page, 'pro');
  await wpisz(start);
  await zaloguj(page, 'pro');
  const docpro = await panel(page, 'docpro');
  await ustawPlanPowloki(page, 'pro');
  const zapisane = await kartoteka(docpro);
  const przed = await stan(docpro);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null });
  await otworzBaze(page, docpro);
  await wybierzZBazy(docpro, ids.b);
  await anuluj(docpro, 'dalejSzkic', przed);
  await wybierzZBazy(docpro, ids.b);
  await odrzuc(docpro, 'dalejSzkic');

  const gabinet = await shellFrame(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 60_000 });
  await kartaOtwarta(gabinet, ids.b, 'Beata');
  await bezPytan(page);
  await bezStarychDanych(gabinet);
  await bezStarychDanych(docpro);
  expect(await kartoteka(gabinet)).toEqual(zapisane);
  expect(komunikaty).toEqual([]);
});

test('gość po zalogowaniu na konto Free: „Wyczyść” usuwa dane gościa ze wszystkich paneli, a wpis i zapis działają', async ({ page }) => {
  const { start, komunikaty } = await gosc(page, 'free');
  await wpisz(start);
  await panel(page, 'klirens');
  await panel(page, 'start');
  await zaloguj(page, 'free');
  const formularz = await panel(page, 'start');
  await ustawPlanPowloki(page, 'free');
  const przed = await stan(formularz);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null, pola: { lastName: 'Testowa', weight: '30' } });
  await formularz.locator('#clearAllDataBtn').click();
  await anuluj(formularz, 'wyczysc', przed);
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await odrzuc(formularz, 'wyczysc');
  await bezPytan(page);
  await bezStarychDanych(formularz);
  await expect.poll(async () => (await stanPoWczytaniu(formularz)).pola).toEqual({ lastName: '', firstName: '', age: '', height: '', weight: '' });
  const klirens = await panel(page, 'klirens');
  await bezStarychDanych(klirens);
  expect((await stan(klirens)).pola).toMatchObject({ height: '', weight: '' });

  const pusty = await panel(page, 'start');
  await wpisz(pusty, { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' });
  await expect.poll(() => pusty.evaluate(() => window.VildaDataImportExport.getSaveReadiness())).toEqual({ ready: true, reason: null });
  expect(komunikaty).toEqual([]);
});

test('po „Zostaw”: „Wyczyść” w Klirensie pyta o szkic i o dane wpisane potem tylko w Starcie', async ({ page }) => {
  const { strona, komunikaty } = await konto(page, 'pro', { powloka: true });
  await openAnonymousForm(strona);
  await wpisz(strona);
  await planPoOdswiezeniu(page, 'free');
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await odpowiedz(start, 'Zostaw');
  for (const [id, wartosc] of Object.entries({ ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' })) await start.locator('#' + id).fill(wartosc);
  await start.locator('#weight').blur();
  const przedStart = await stan(start);
  expect(przedStart).toMatchObject({ blokada: true, pacjent: null, pola: { lastName: 'Fikcyjna', height: '135', weight: '31' } });
  expect(przedStart.szkic).toContain('Testowa');
  expect(przedStart.szkic).not.toContain('Fikcyjna');

  // Klirens nie dostał tych danych: w blokadzie nie trafiają do szkicu. Pytanie mówi, że znikną także one.
  const klirens = await panel(page, 'klirens');
  const przed = await stan(klirens);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null, pola: { height: '', weight: '' } });
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await expect(await sprawdzOkno(klirens, 'wyczyscSzkic')).toContainText('Usunie też dane wpisane w innych kalkulatorach.');
  await anuluj(klirens, 'wyczyscSzkic', przed);
  expect(await stan(start)).toEqual(przedStart);
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await odrzuc(klirens, 'wyczyscSzkic');
  await expect.poll(async () => (await stanPoWczytaniu(start)).pola, { timeout: 30_000 })
    .toEqual({ lastName: '', firstName: '', age: '', height: '', weight: '' });
  await bezPytan(page);
  await bezStarychDanych(start);
  await bezStarychDanych(klirens);
  expect(komunikaty).toEqual([]);
});

test('Jednostki laboratoryjne otwarte przed zakupem PRO biorą wiek wczytanego dziecka bez przeładowania strony', async ({ page }) => {
  const { strona: start, ids, komunikaty } = await konto(page, 'free', { powloka: true });
  await wpisz(start);
  const lab = await panel(page, 'lab');
  const dokument = await lab.evaluate(() => (window.__e2eLab ||= crypto.randomUUID()));
  await panel(page, 'start');
  await ustawPlanPowloki(page, 'pro');
  await otworzBaze(page, start);
  await wybierzZBazy(start, ids.a);
  await odrzuc(start, 'dalej');
  await kartaOtwarta(start, ids.a, 'Antoni');

  await panel(page, 'lab');
  await expect.poll(() => lab.evaluate(() => window.VildaSession.getPatient()?.name)).toContain('Antoni');
  await lab.locator('#labSubstance').fill('Prolaktyna');
  await lab.locator('#labSubstanceDropdown [data-id="prolactin"]').click();
  await lab.locator('#labUnit').selectOption('ng/mL');
  await lab.locator('#labUnitTarget').selectOption('ng/mL');
  await lab.locator('#labValue').fill('35');
  await expect(lab.locator('#labResultStatus .lab-range-status')).toHaveText('zakres ogólny — bez oceny dla dziecka');
  expect(await lab.evaluate(() => window.__e2eLab)).toBe(dokument);
  expect(komunikaty).toEqual([]);
});
