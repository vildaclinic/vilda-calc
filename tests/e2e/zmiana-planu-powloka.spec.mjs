import { expect, test } from '../support/test-czas.mjs';
import { expectShellSignIn, shellDocument, signIn } from '../support/bezczynnosc-karta.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { anuluj, bezStarychDanych, kartaOtwarta, kartoteka, konto, odrzuc, otworzBaze, sprawdzOkno, stan, stanPoWczytaniu, SZKIC,
  ustawPlanPowloki, wpisz, wybierzZBazy } from '../support/zmiana-planu-okno.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): zmiana planu albo konta przy otwartej powłoce.
// Każdy panel trzyma własny formularz, a szkic jest wspólny. Lekarz odpowiada raz, w panelu,
// w którym pracuje; po odrzuceniu ukryte panele też nie mają danych z poprzedniego planu.
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(300_000);

const PANELE = { start: 'Start', docpro: 'DocPro', klirens: 'Kalkulator klirensu', lab: 'Jednostki laboratoryjne' };
const KLIRENS = 'Odrzucenie usunie też niezapisane oznaczenia i wynik Klirensu.';

async function panel(page, klucz) {
  await page.evaluate(trasa => window.VildaShell.navigate(trasa), klucz);
  await expect(page.locator(`iframe.app-pane[title="${PANELE[klucz]}"]`)).toBeVisible({ timeout: 30_000 });
  const ramka = await shellFrame(page, PANELE[klucz]);
  await ramka.waitForFunction(() => window.VildaAuthUI?.isBootReady() && !document.documentElement.classList.contains('vilda-auth-locked'));
  return ramka;
}

// Konto istnieje, ale karta przeglądarki pracuje bez logowania.
async function gosc(page, plan) {
  const { ids, komunikaty } = await konto(page, plan, { powloka: true });
  const dokument = await shellDocument(page);
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await expectShellSignIn(page, dokument);
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await page.waitForFunction(() => window.VildaGuestMode === true && !document.documentElement.classList.contains('vilda-auth-locked'));
  const start = await shellFrame(page);
  await start.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  const wRamce = start.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await wRamce.isVisible()) await wRamce.click();
  await start.waitForFunction(() => window.VildaGrowthMode.free() && typeof window.collectUserData === 'function' &&
    !document.documentElement.classList.contains('vilda-auth-locked') && !window.__vildaPersistRestoring &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDataImportExport.isMainSessionAutosavePaused() &&
    !window.VildaPersistence.isAutosaveSuppressed());
  return { start, ids, komunikaty };
}
async function zaloguj(page, plan) {
  await page.locator('button.chrome-menu-logout:visible').first().click();
  await expect(page.locator('#vilda-auth-ui-root')).toBeVisible();
  await signIn(page);
  await page.waitForFunction(() => [...document.querySelectorAll('iframe.app-pane')].every(ramka =>
    !ramka.contentWindow?.VildaVault || ramka.contentWindow.VildaVault.isUnlocked()));
  await ustawPlanPowloki(page, plan);
}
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
  await anuluj(docpro, 'dalej', przed);
  await wybierzZBazy(docpro, ids.b);
  await odrzuc(docpro, 'dalej');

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

// Szkic z PRO ma same ustawienia, więc nie ma w nim czego odrzucać. Zapisany wprost, bo nowe
// konto przechodzi w teście przez plan Free i aplikacja może wtedy odmówić zapisu szkicu.
async function pustySzkic(start) {
  await start.evaluate(() => sessionStorage.setItem('vildaMainSessionV1',
    JSON.stringify({ version: 1, name: '', user: { sex: 'F' }, _vildaGrowthPlan: 'pro' })));
}

test('wygaśnięcie PRO przy pustych formularzach: „Wyczyść” w Klirensie o nic nie pyta', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  const docpro = await panel(page, 'docpro'), klirens = await panel(page, 'klirens');
  await pustySzkic(start);
  await ustawPlanPowloki(page, 'free');
  for (const dokument of [start, docpro, klirens]) {
    await expect.poll(() => dokument.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().planConflict)).toBe('empty');
  }
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  for (const dokument of [klirens, start, docpro]) await bezStarychDanych(dokument);
  await bezPytan(page);
  expect(komunikaty).toEqual([]);
});

test('wygaśnięcie PRO: „Wyczyść” w Klirensie pyta o dane wpisane potem tylko w Starcie', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  await pustySzkic(start);
  await ustawPlanPowloki(page, 'free');
  for (const [id, wartosc] of Object.entries(SZKIC)) await start.locator('#' + id).fill(wartosc);
  await start.locator('#weight').blur();
  const przedStart = await stan(start);
  expect(przedStart).toMatchObject({ blokada: true, pacjent: null, pola: { lastName: 'Testowa', height: '135', weight: '30' } });
  expect(przedStart.szkic).not.toContain('Testowa');

  // Klirens otwarty dopiero teraz nie dostał tych danych: w blokadzie nie trafiają do szkicu.
  const klirens = await panel(page, 'klirens');
  const przed = await stan(klirens);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null, pola: { height: '', weight: '' } });
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await anuluj(klirens, 'wyczysc', przed);
  expect(await stan(start)).toEqual(przedStart);
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await odrzuc(klirens, 'wyczysc');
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
