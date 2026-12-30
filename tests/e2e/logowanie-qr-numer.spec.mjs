import { expect, test } from '../support/test-czas.mjs';
import { ADRES_SERWERA, atrapaSynchronizacji, odrzucZgodeAnalityki, zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Logowanie kodem QR na dwóch urządzeniach: ten sam numer na obu ekranach, ten sam nazwany wybór i ostrzeżenie przed
// cudzym komputerem na koncie ze starszym rodzajem synchronizacji. Przekaźnik kodu jest atrapą, dane są fikcyjne.
test.use({ serviceWorkers: 'block' });

const HASLO = 'Haslo-Testowe-123';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };

function przekaznik() {
  const stan = { nr: 0, prosby: new Map(), wyslane: 0 };
  stan.podlacz = (context) => context.route(`${ADRES_SERWERA}/v3/transfer**`, async (route) => {
    const z = route.request(), metoda = z.method(), token = new URL(z.url()).pathname.split('/')[3];
    const json = (cialo) => route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(cialo) }).catch(() => {});
    if (metoda === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (metoda === 'POST') {
      const nowy = String.fromCharCode(65 + stan.nr++).repeat(43), expiresAt = Date.now() + 120_000;
      stan.prosby.set(nowy, { prosba: z.postDataJSON(), expiresAt });
      return json({ transferToken: nowy, expiresAt, payloadVersion: 3 });
    }
    const p = stan.prosby.get(token);
    if (metoda === 'DELETE' || !p) return json({ ok: true });
    if (metoda === 'PUT') { p.odpowiedz = z.postDataJSON(); stan.wyslane += 1; return json({ ok: true, payloadVersion: 3 }); }
    return json(p.odpowiedz
      ? { status: 'ready', payloadVersion: 3, expiresAt: p.expiresAt, encryptedPayload: p.odpowiedz, accountLabel: p.odpowiedz.accountLabel }
      : { status: 'pending', ...p.prosba, expiresAt: p.expiresAt });
  });
  return stan;
}

async function urzadzenie(browser, baseURL, p, opcje) {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block', locale: 'pl-PL', ...opcje });
  await zaakceptujRegulamin(context);
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await p.podlacz(context);
  const page = await context.newPage();
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady?.());
  return page;
}

async function telefonZKontem(browser, baseURL, p, nowaSynchronizacja) {
  const page = await urzadzenie(browser, baseURL, p, { viewport: { width: 390, height: 844 } });
  await page.evaluate((h) => window.VildaVault.createUser(h, { iterations: 1, label: 'Fikcyjna Lekarka' }), HASLO);
  await page.goto('/ustawienia.html#settings-section-login', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
  if (nowaSynchronizacja) {
    await page.evaluate(() => { window.VildaVault.getSyncEpochStatus = async () => ({ active: true }); });
    expect(await page.evaluate(async () => (await window.VildaVault.getSyncEpochStatus()).active)).toBe(true);
  }
  await page.evaluate(() => { document.getElementById('settings-section-login').open = true; });
  await odrzucZgodeAnalityki(page);
  await page.locator('#syncQRScanBtn').click();
  return page;
}

async function kodNaKomputerze(page, jednorazowo) {
  await page.evaluate((e) => window.VildaAuthUI.showStartupScreen?.() ?? e, jednorazowo);
  await page.getByRole('button', { name: 'Mam już konto' }).click();
  if (jednorazowo) {
    await page.locator('[data-method="ephemeral"]').click();
    // Chromium bez klucza na telefonie: ekran proponuje kod QR.
    await page.evaluate(() => { window.VildaVault.unlockWithPasskeyEphemeral = async () => { throw new Error('brak klucza'); }; });
    await page.locator('#vilda-passkey-zgoda').check();
    await page.getByRole('button', { name: /Zaloguj telefonem/ }).click();
    await page.getByRole('button', { name: 'Nie działa? Zaloguj kodem QR' }).click();
  } else {
    await page.locator('[data-method="qr"]').click();
    await page.locator('[data-mode="local"]').click();
  }
  await expect(page.locator('.vilda-qr-numer-cyfry')).toHaveText(/^\d{3} \d{3}$/);
  return { kod: await page.getByText(/^vsc4e?-qr:/).textContent(), numer: await page.locator('.vilda-qr-numer-cyfry').textContent() };
}

test('własne urządzenie: ten sam numer i ta sama nazwa wyboru, bez ostrzeżenia; po zgodzie profil zostaje', async ({ browser, baseURL }) => {
  const p = przekaznik();
  const telefon = await telefonZKontem(browser, baseURL, p, false), komputer = await urzadzenie(browser, baseURL, p);
  const { kod, numer } = await kodNaKomputerze(komputer, false);
  await expect(komputer.getByRole('heading', { name: 'Zapamiętaj mój profil' })).toBeVisible();

  await telefon.locator('#syncQRTokenInput').fill(kod);
  await expect(telefon.locator('#syncQRNumber .vilda-qr-numer-cyfry')).toHaveText(numer);
  await expect(telefon.locator('#syncQRApproveBtn')).toHaveText('Zatwierdź: Zapamiętaj mój profil');
  await expect(telefon.locator('#syncQRRisk')).toBeHidden();
  await telefon.locator('#syncQRPwInput').fill(HASLO);
  await telefon.locator('#syncQRApproveBtn').click();

  await komputer.getByPlaceholder('Twoje hasło').fill(HASLO);
  await komputer.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await komputer.waitForFunction(() => window.VildaVault.isUnlocked());
  expect(await komputer.evaluate(async () => (await window.VildaVault.listUsers()).length)).toBe(1);
});

test('cudzy komputer i starsza synchronizacja: bez zaznaczenia zgody nic nie jest wysyłane; inny kod cofa zgodę i zmienia numer', async ({ browser, baseURL }) => {
  const p = przekaznik();
  const telefon = await telefonZKontem(browser, baseURL, p, false), komputer = await urzadzenie(browser, baseURL, p);
  const { kod, numer } = await kodNaKomputerze(komputer, true);
  await expect(komputer.getByRole('heading', { name: 'Zaloguj jednorazowo' })).toBeVisible();

  await telefon.locator('#syncQRTokenInput').fill(kod);
  await expect(telefon.locator('#syncQRNumber .vilda-qr-numer-cyfry')).toHaveText(numer);
  await expect(telefon.locator('#syncQRApproveBtn')).toHaveText('Zatwierdź: Zaloguj jednorazowo');
  await expect(telefon.locator('#syncQRRisk')).toContainText('nie da się odebrać tylko jemu');
  await telefon.locator('#syncQRPwInput').fill(HASLO);
  await telefon.locator('#syncQRApproveBtn').click();
  await expect(telefon.locator('#syncQRStatus')).toContainText('przeczytaj ostrzeżenie');
  await expect(telefon.locator('#syncQRRiskAccept')).toBeFocused();
  await expect(telefon.locator('#syncQRRiskAccept')).toHaveAccessibleDescription(/starszy rodzaj synchronizacji/);
  expect(p.wyslane).toBe(0);

  await telefon.locator('#syncQRRiskAccept').check();
  await telefon.locator('#syncQRTokenInput').fill(kod.replace(/.$/, (z) => (z === 'A' ? 'E' : 'A')));
  await expect(telefon.locator('#syncQRNumber .vilda-qr-numer-cyfry')).not.toHaveText(numer);
  await expect(telefon.locator('#syncQRRisk')).toBeVisible();
  await expect(telefon.locator('#syncQRRiskAccept')).not.toBeChecked();

  await telefon.locator('#syncQRTokenInput').fill(kod);
  await expect(telefon.locator('#syncQRRisk')).toBeVisible();
  await telefon.locator('#syncQRRiskAccept').check();
  await telefon.locator('#syncQRApproveBtn').click();
  await expect(komputer.getByText('Profil i kartoteka nie zostaną zapisane na tym komputerze.')).toBeVisible();
  await komputer.getByRole('button', { name: 'Zaloguj (ta sesja)' }).click();
  await komputer.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaVault.isEphemeralMode());
});

test('nowa synchronizacja: sesja jednorazowa bez ostrzeżenia, a kod spoza aplikacji nie dostaje numeru', async ({ browser, baseURL }) => {
  const p = przekaznik();
  const telefon = await telefonZKontem(browser, baseURL, p, true), komputer = await urzadzenie(browser, baseURL, p);
  const { kod, numer } = await kodNaKomputerze(komputer, true);
  await telefon.locator('#syncQRTokenInput').fill(kod);
  await expect(telefon.locator('#syncQRNumber .vilda-qr-numer-cyfry')).toHaveText(numer);
  await telefon.locator('#syncQRPwInput').fill('zle-haslo-testowe');
  await telefon.locator('#syncQRApproveBtn').click();
  // Dalej niż ostrzeżenie: dopiero hasło zatrzymuje zgodę.
  await expect(telefon.locator('#syncQRStatus')).toContainText('Nieprawidłowe hasło');
  await expect(telefon.locator('#syncQRRisk')).toBeHidden();
  await telefon.locator('#syncQRTokenInput').fill('przypadkowy tekst');
  await expect(telefon.locator('#syncQRNumber')).toBeHidden();
  await expect(telefon.locator('#syncQRApproveBtn')).toHaveText('Sprawdź kod QR');
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`cudzy komputer, klucz na telefonie (${viewport.width} px): bez zgody pod ostrzeżeniem logowanie się nie zaczyna`, async ({ browser, baseURL }) => {
    const page = await urzadzenie(browser, baseURL, przekaznik(), { viewport });
    await page.evaluate(() => {
      window.VildaAuthUI.showStartupScreen?.();
      window.proby = 0;
      window.VildaVault.unlockWithPasskeyEphemeral = async () => { window.proby += 1; throw new Error('brak klucza'); };
    });
    const proby = () => page.evaluate(() => window.proby);
    await page.getByRole('button', { name: 'Mam już konto' }).click();
    await page.locator('[data-method="ephemeral"]').click();
    const zaloguj = page.getByRole('button', { name: /Zaloguj telefonem/ });
    const zgoda = page.getByRole('checkbox', { name: 'Rozumiem i mimo to loguję się na tym komputerze' });
    await expect(zgoda).not.toBeChecked();
    await expect(zgoda).toHaveAccessibleDescription(/nie da się odebrać tylko jemu/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await zaloguj.click();
    await expect(page.getByText('Zaznacz zgodę pod ostrzeżeniem, aby się zalogować.')).toBeVisible();
    await expect(zgoda).toBeFocused();
    expect(await proby()).toBe(0);

    await page.keyboard.press('Space');
    await zaloguj.click();
    await expect(page.getByRole('button', { name: 'Nie działa? Zaloguj kodem QR' })).toBeVisible();
    expect(await proby()).toBe(1);

    await zgoda.uncheck();
    await zaloguj.click();
    await expect(zgoda).toBeFocused();
    expect(await proby()).toBe(1);
  });
}
