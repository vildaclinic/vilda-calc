import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// Punkt 8: prawdziwe kliknięcia przeglądarki, bez zastępowania routingu.
// Konto i dane są fikcyjne; każdy przypadek korzysta z nowego kontekstu.
test.use({ serviceWorkers: 'block' });

async function odrzucCookies(ctx) {
  const przycisk = ctx.locator('#consent-decline');
  if (await przycisk.isVisible()) await przycisk.click();
}

async function fikcyjneKonto(page) {
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1',
      JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#NoweKarty!26',
    { label: 'Fikcyjne konto testu nowych kart', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await gotowyStart(page);
  await odrzucCookies(page);
}

async function gotowyStart(ctx) {
  await ctx.waitForFunction(() => window.VildaVault?.isUnlocked()
    && typeof window.collectUserData === 'function'
    && Boolean(window.VildaChrome)
    && !document.documentElement.classList.contains('vilda-auth-locked'));
}

async function ramka(page, tytul) {
  const iframe = page.locator(`iframe.app-pane[title="${tytul}"]`);
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForLoadState('load');
  await frame.waitForFunction(() => Boolean(window.VildaChrome));
  await odrzucCookies(frame);
  return frame;
}

async function wypelnijHoma(ctx) {
  await ctx.locator('#glucoseUnit').selectOption('mg');
  await ctx.locator('#glucose').fill('90');
  await ctx.locator('#insulin').fill('12');
  await ctx.locator('#insulin').blur();
  await expect(ctx.locator('#wynik')).toContainText('Twój wskaźnik HOMA');
  await ctx.evaluate(() => { window.__e2eNoweKartyDocument = 'roboczy-homa'; });
  return ctx.locator('#wynik').innerText();
}

async function cieplaPowloka(page) {
  await fikcyjneKonto(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  await odrzucCookies(page);
  const start = await ramka(page, 'Start');
  await gotowyStart(start);
  await rozwinKalkulatory(page);
  await page.locator('.sidebar-nav a[href="homa-ir.html"]').click();
  const homa = await ramka(page, 'HOMA-IR');
  const wynik = await wypelnijHoma(homa);
  await page.locator('.sidebar-nav a[href="index.html"]').click();
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  return { homa, wynik };
}

async function rozwinKalkulatory(page) {
  const toggle = page.locator('.sidebar-inner .chrome-menu-calculators-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function stanDokumentu(page) {
  return page.evaluate(() => ({ url: location.href, historia: history.length }));
}

async function sprawdzHoma(ctx, wynik) {
  expect.soft(await ctx.evaluate(() => window.__e2eNoweKartyDocument),
    'kliknięcie zachowuje dokument z roboczym formularzem HOMA').toBe('roboczy-homa');
  await expect.soft(ctx.locator('#glucose')).toHaveValue('90');
  await expect.soft(ctx.locator('#glucoseUnit')).toHaveValue('mg');
  await expect.soft(ctx.locator('#insulin')).toHaveValue('12');
  await expect.soft(ctx.locator('#wynik')).toHaveText(wynik);
}

async function otworzNowaKarte(context, link) {
  // Obsługa kliknięcia i otwarcie karty pozostają produkcyjne/natywne.
  const href = await link.evaluate((a) => a.href);
  const nowaKarta = context.waitForEvent('page', { timeout: 10_000 }).catch(() => null);
  await link.click({ modifiers: ['Control'] });
  return { popup: await nowaKarta, href };
}

async function sprawdzNowaKarte(popup, href, kliniczne = false) {
  expect(popup, 'przeglądarka otwiera nową kartę dla pełnego href').not.toBeNull();
  try {
    await expect(popup).toHaveURL(href);
    await popup.waitForLoadState('load');
    if (kliniczne) {
      await expect(popup.locator('#labClinicalIndication')).toHaveValue('obesity_kids');
      await expect(popup.locator('#labSuggestResultsTitle')).toContainText('Otyłość u dzieci i młodzieży');
    }
  } finally {
    await popup.close();
  }
}

test('host: Ctrl+klik otwiera nową kartę i zachowuje powłokę oraz HOMA', async ({ page, context }) => {
  const { homa, wynik } = await cieplaPowloka(page);
  const przed = await stanDokumentu(page);
  await rozwinKalkulatory(page);
  const { popup, href } = await otworzNowaKarte(context,
    page.locator('.sidebar-nav a[href="homa-ir.html"]'));
  expect.soft(await stanDokumentu(page), 'adres i długość historii starej karty pozostają bez zmian').toEqual(przed);
  await expect.soft(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect.soft(page.locator('iframe.app-pane[title="HOMA-IR"]')).not.toBeVisible();
  await sprawdzHoma(homa, wynik);
  await sprawdzNowaKarte(popup, href);
});

test('Gabinet: Ctrl+klik otwiera wskazanie z modułu Cole w nowej karcie i pozostawia wizytę na ekranie', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { ids, frame } = await createFictionalVault(page, { shell: true });
  await openPatientOverview(frame, ids.a);
  await openVisitAnalysis(frame, 'new');
  await frame.locator('#height').fill('150');
  await frame.locator('#weight').fill('90');
  await frame.locator('#weight').blur();
  const toggle = frame.locator('#vhomeOtherToolsToggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await frame.locator('[data-home-tool="wfh"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  const link = dialog.frameLocator('iframe[data-home-tool-draft]').getByRole('link', { name: 'Otwórz panel diagnostyczny', exact: true });
  await expect(link).toHaveAttribute('href', /przelicznik-jednostek\.html\?wskazanie=obesity_kids$/);
  const przed = await stanDokumentu(page);
  const wizyta = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a);
  const historiaWizyt = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  const zapisane = await historiaWizyt();
  expect(zapisane.length).toBeGreaterThan(0);
  const { popup, href } = await otworzNowaKarte(context, link);
  await sprawdzNowaKarte(popup, href, true);
  expect(await stanDokumentu(page)).toEqual(przed);
  await expect(dialog).toBeVisible();
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a)).toBe(wizyta);
  await expect(frame.locator('#weight')).toHaveValue('90');
  await expect(frame.locator('#height')).toHaveValue('150');
  await link.evaluate(a => { a.removeAttribute('target'); });
  await link.click();
  // Zwykłe wejście do Lab przekazuje kontekst szkicu. Samo otwarcie panelu
  // diagnostycznego nie zapisuje kolejnej wizyty.
  await page.waitForURL(/#\/lab(?:\?|$)/);
  const lab = await ramka(page, 'Jednostki laboratoryjne');
  await expect(lab.locator('#labClinicalIndication')).toHaveValue('obesity_kids');
  await expect(lab.locator('#labSuggestResultsTitle')).toContainText('Otyłość u dzieci i młodzieży');
  expect(await lab.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  expect(await historiaWizyt()).toEqual(zapisane);
  await page.goBack();
  await expect(page).toHaveURL(przed.url);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a)).toBe(wizyta);
  await expect(frame.locator('#weight')).toHaveValue('90');
  await expect(frame.locator('#height')).toHaveValue('150');
  expect(await historiaWizyt()).toEqual(zapisane);
});
