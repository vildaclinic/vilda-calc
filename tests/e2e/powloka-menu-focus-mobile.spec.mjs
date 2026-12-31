import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// P-POWLOKA-MENU: rzeczywiste kliknięcia i klawiatura w hoście oraz standalone.
// Wyłącznie fikcyjny sejf; bez zmian handlerów, atrap modali i testowania trybu gościa.
test.use({ serviceWorkers: 'block' });

const MENU = '[data-vilda-chrome-drawer]';
const TRIGGER = '[data-vilda-chrome-menu-btn]';
const HASLO = 'E2e#FikcyjneMenuFocus!26';

async function przygotuj(page, { host = true, width = 393, reduce = false } = {}) {
  await page.setViewportSize({ width, height: 852 });
  await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol)
      ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1',
      JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('vilda-spa-shell-v1', 'off'); // kontrola prawdziwych stron standalone
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (haslo) => window.VildaVault.createUser(haslo,
    { label: 'Fikcyjne konto testu menu', iterations: 10000 }), HASLO);
  await page.goto(host ? '/app.html#/homa' : '/index.html', { waitUntil: 'load' });
  await expect(page.locator(TRIGGER)).toBeVisible();
  const baner = page.locator('#consent-decline');
  if (await baner.isVisible()) await baner.click();
  if (host) await expect(page.locator('iframe.app-pane[title="HOMA-IR"]')).toBeVisible();
  else await page.waitForFunction(() => window.VildaVault?.isUnlocked());
}

async function otworz(page, keyboard = false) {
  if (keyboard) {
    await page.locator(TRIGGER).focus();
    await page.keyboard.press('Enter');
  } else await page.locator(TRIGGER).click();
  await expect(page.locator(MENU)).toBeVisible();
  await expect(page.locator(MENU)).toHaveAttribute('aria-hidden', 'false');
}

async function zamkniete(page) {
  await expect(page.locator(MENU)).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator(MENU)).toHaveAttribute('hidden', '');
  await expect(page.locator('body')).not.toHaveClass(/chrome-drawer-open/);
  await expect(page.locator(TRIGGER)).toHaveAttribute('aria-expanded', 'false');
}

async function szerokosc(page) {
  const pomiar = await page.evaluate(() => {
    const iframe = [...document.querySelectorAll('iframe.app-pane')].find((el) => !el.hidden);
    return { host: document.documentElement.scrollWidth, viewport: innerWidth,
      panel: iframe?.contentDocument?.documentElement.scrollWidth,
      panelViewport: iframe?.contentWindow?.innerWidth };
  });
  expect(pomiar.host, 'brak poziomego przewijania strony/menu').toBeLessThanOrEqual(pomiar.viewport + 1);
  if (pomiar.panel !== undefined) expect(pomiar.panel, 'brak poziomego przewijania aktywnej ramki')
    .toBeLessThanOrEqual(pomiar.panelViewport + 1);
}

test('host 393 px: wybór nowej i aktualnej trasy zamyka menu, focus oddaje panelowi i zachowuje HOMA', async ({ page }) => {
  await przygotuj(page);
  const homa = page.frameLocator('iframe.app-pane[title="HOMA-IR"]');
  await homa.locator('#glucose').fill('90');
  await homa.locator('#insulin').fill('12');
  for (const [key, file, title] of [
    ['ustawienia', 'ustawienia.html', 'Ustawienia'],
    ['lab', 'przelicznik-jednostek.html', 'Jednostki laboratoryjne'],
    ['lab', 'przelicznik-jednostek.html', 'Jednostki laboratoryjne'],
    ['homa', 'homa-ir.html', 'HOMA-IR'],
  ]) {
    await otworz(page);
    const link = page.locator(`${MENU} a[href="${file}"]`);
    if (!(await link.isVisible())) {
      const calculators = page.locator(`${MENU} .chrome-menu-calculators-toggle`);
      await calculators.click();
      await expect(calculators).toHaveAttribute('aria-expanded', 'true');
    }
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#/${key}$`));
    await expect(page.locator('iframe.app-pane:not([hidden])')).toHaveAttribute('title', title);
    await zamkniete(page);
    // Route/title are set before the frame loads; focus is handed over on load.
    await page.locator('#appShellSkeleton').waitFor({ state: 'hidden' });
    await expect.poll(() => page.evaluate(() => {
      const iframe = document.querySelector('iframe.app-pane:not([hidden])');
      return document.activeElement === iframe;
    }), { message: 'focus przechodzi do widocznej ramki, nie zostaje w ukrytym menu' }).toBe(true);
    await szerokosc(page);
  }
  await expect(homa.locator('#glucose')).toHaveValue('90');
  await expect(homa.locator('#insulin')).toHaveValue('12');
  await homa.locator('#glucose').fill('91');
  await expect(homa.locator('#glucose')).toHaveValue('91'); // tło znów przyjmuje rzeczywistą edycję
});

test('standalone 320 px reduced motion: blokada Dokumentów zostawia menu, Karta prowadzi do edytora notatki bez utraty fokusu', async ({ page }) => {
  await przygotuj(page, { host: false, width: 320, reduce: true });
  await otworz(page);
  const documents = page.locator(`${MENU} [data-drawer-btn="patientDocumentsBtnSidebar"]`);
  await expect(documents).toHaveAttribute('aria-disabled', 'true');
  // aria-disabled nadal przyjmuje rzeczywisty dotyk i ma wyjaśnić blokadę.
  await documents.click({ force: true });
  await expect(page.locator('.menu-tooltip, .vilda-tip').first()).toBeVisible();
  await expect(page.locator(MENU)).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('.vilda-patient-note-editor-overlay')).toHaveCount(0);
  await szerokosc(page);
  await page.getByRole('button', { name: 'Zamknij menu', exact: true }).click();
  await zamkniete(page);
  await czekajNaPlanKonta(page);
  await page.evaluate(async () => {
    const zapis = await window.VildaVault.savePatient({
      name: 'Fikcyjna Pacjentka Menu', sex: 'K', age: 5.5, height: 110, weight: 19,
    });
    window._vildaCurrentPatientId = zapis.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', zapis.patientId);
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: zapis.patientId } }));
  });
  await page.locator('#age').fill('5.5');
  await page.locator('#height').fill('110');
  await page.locator('#weight').fill('19');
  await otworz(page);
  await page.locator(`${MENU} .chrome-menu-patient-open`).click();
  const card = page.locator('.vilda-auth-patient-card');
  await expect(card.locator('.vilda-patient-hero-name')).toHaveText('Fikcyjna Pacjentka Menu');
  await zamkniete(page);
  await card.locator('button[data-tab="notes"]').click();
  await card.locator('.vilda-patient-notes-header button').click();
  const modal = page.locator('.vilda-patient-note-editor-overlay .vilda-pne');
  await expect(modal).toBeVisible();
  await zamkniete(page);
  await expect.poll(() => modal.evaluate((el) => el.contains(document.activeElement)),
    { message: 'zamknięcie drawer nie odbiera focus managerowi istniejącego modala' }).toBe(true);
  await modal.locator('textarea').first().fill('Fikcyjna notatka testu fokusowania');
  await page.keyboard.press('Tab');
  expect(await modal.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await szerokosc(page);
  const potwierdzenie = page.waitForEvent('dialog');
  page.once('dialog', (dialog) => dialog.accept());
  await modal.getByRole('button', { name: 'Anuluj', exact: true }).click();
  const dialog = await potwierdzenie;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toBe('Odrzucić niezapisaną notatkę?');
  await expect(page.locator('.vilda-patient-note-editor-overlay')).toHaveCount(0);
  expect(await page.evaluate(async () => (await window.VildaVault.listAllPatientNotes()).length)).toBe(0);
});

