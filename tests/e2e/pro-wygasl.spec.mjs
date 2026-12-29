import { expect, test } from '@playwright/test';
import { ADRES_SERWERA, atrapaSynchronizacji } from '../support/atrapa-synchronizacji.mjs';

// P-NOWE-WEJSCIE, ekran „Plan PRO wygasł”, i P-SUBSKRYPCJA-PROBA. Ekran wymaga potwierdzenia serwera ORAZ śladu
// wcześniejszego PRO; strona subskrypcji proponuje darmowe 30 dni tylko kontu, które może je włączyć. Dane fikcyjne.
const HASLO = 'Kawa-Drzewo-7-las!';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
const DAWNO = '2026-10-01T08:00:00.000Z';
const ekran = page => page.locator('.vilda-wejscie-pro');
const nakladka = page => page.locator('#vilda-auth-ui-root');

async function przygotuj(page, context, serwer, { wlacznik = true } = {}) {
  const zadania = await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  const odpowiedz = (route, [status, cialo], opoznienie = 0) => new Promise(r => { setTimeout(r, opoznienie); })
    .then(() => route.fulfill({ status, headers: CORS, body: JSON.stringify(cialo) })).catch(() => {});
  await context.route(`${ADRES_SERWERA}/**/trial`, route => {
    const metoda = route.request().method();
    if (metoda === 'OPTIONS') return route.fallback();
    zadania.push(metoda + ' trial');
    return odpowiedz(route, metoda === 'POST' ? serwer.aktywacja : serwer.trial, serwer.trialPo);
  });
  await context.route(`${ADRES_SERWERA}/**/entitlement`, route => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    zadania.push('GET entitlement');
    return odpowiedz(route, serwer.plan || [200, { ok: true, plan: 'free' }], serwer.planPo);
  });
  await context.addInitScript(wlacznik => {
    if (wlacznik) localStorage.setItem('vilda-nowe-wejscie', '1');
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: '2026-10-01T08:00:00.000Z' }));
  }, wlacznik);
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.());
  await page.evaluate(haslo => window.VildaVault.createUser(haslo, { label: 'dr Testowa', iterations: 100000 }), HASLO);
  await wyloguj(page);
  zadania.length = 0;
  return zadania;
}
async function wyloguj(page) {
  await page.evaluate(() => window.VildaVault.lock('manual'));
  // Nowy dokument: aplikacja nie pyta serwera o próbę drugi raz w ciągu 30 s w tym samym oknie.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.() && !window.VildaVault.isUnlocked());
}
async function zaloguj(page) {
  const haslo = page.locator('#vilda-auth-ui-root input[type="password"]');
  if (!await haslo.isVisible().catch(() => false)) await page.locator('#vilda-auth-ui-root').getByText('dr Testowa').first().click();
  await haslo.fill(HASLO);
  await haslo.press('Enter');
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
}
const PO_TERMINIE = [200, { ok: true, plan: 'pro', validUntil: DAWNO, activatedAt: '2026-09-01T08:00:00.000Z' }];
const NIGDY = [404, { error: { code: 'trial_not_found' } }];

for (const [opis, opoznienia] of [['najpierw próba', { planPo: 700 }], ['najpierw plan', { trialPo: 700 }]]) {
  test(`wygasły PRO, ${opis}: ekran raz, potem już nie`, async ({ page, context }) => {
    await przygotuj(page, context, { trial: PO_TERMINIE, ...opoznienia });
    await zaloguj(page);
    await expect(ekran(page)).toContainText('Plan PRO wygasł', { timeout: 10_000 });
    await expect(ekran(page)).toContainText('Kartoteka na tym urządzeniuDostępna');
    await expect(ekran(page)).not.toContainText('Kopia na serwerze');
    await page.getByRole('button', { name: 'Przejdź do aplikacji' }).click();
    await expect(nakladka(page)).toBeHidden();
    expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(true);
    await wyloguj(page);
    await zaloguj(page);
    await expect(nakladka(page)).toBeHidden();
    await page.waitForTimeout(2500);
    await expect(ekran(page)).toHaveCount(0);
  });
}

test('opłacony kiedyś plan bez okresu próbnego: wystarcza ślad zapisany, gdy PRO działało', async ({ page, context }) => {
  await przygotuj(page, context, { trial: NIGDY });
  await page.evaluate(() => window.VildaVault.onUnlock(user => localStorage.setItem('vilda-mial-pro-v1:' + user.userId, '1')));
  await zaloguj(page);
  await expect(ekran(page)).toBeVisible({ timeout: 10_000 });
});

test('synchronizacja i tryb chmury mają własne, mocniejsze teksty; chmura ostrzega przy każdym logowaniu', async ({ page, context }) => {
  test.setTimeout(90_000);
  await przygotuj(page, context, { trial: PO_TERMINIE });
  await page.evaluate(() => localStorage.setItem('vilda-sync-enabled-v1', 'true'));
  await zaloguj(page);
  await expect(ekran(page)).toContainText('Wysyłanie nowych zmianWstrzymane', { timeout: 10_000 });
  await page.getByRole('button', { name: 'Przejdź do aplikacji' }).click();
  for (let i = 0; i < 2; i++) {
    await wyloguj(page);
    await page.evaluate(() => { window.VildaVault.isCloudOnlyAdapterActive = () => true; });
    await zaloguj(page);
    await expect(ekran(page)).toContainText('zniknie po wylogowaniu, także automatycznym', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Rozumiem, przejdź dalej' }).click();
    await expect(nakladka(page)).toBeHidden();
  }
});

for (const [opis, serwer, slad] of [
  ['konto nigdy nie miało PRO', { trial: NIGDY }, false],
  ['serwer nie odpowiada', { trial: [503, {}], plan: [503, {}] }, true],
  ['wyłącznik wyłączony', { trial: PO_TERMINIE }, true]
]) {
  test(`bez ekranu: ${opis}`, async ({ page, context }) => {
    const wlacznik = opis !== 'wyłącznik wyłączony';
    await przygotuj(page, context, serwer, { wlacznik });
    if (slad) await page.evaluate(() => {
      window.VildaVault.onUnlock(user => localStorage.setItem('vilda-mial-pro-v1:' + user.userId, '1'));
    });
    await zaloguj(page);
    if (slad) await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some(k => /^vilda-mial-pro-v1:.+/.test(k)))).toBe(true);
    await expect(nakladka(page)).toBeHidden();
    await page.waitForTimeout(6000);
    await expect(ekran(page)).toHaveCount(0);
    if (!wlacznik) expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('vilda-pro-wygasl')))).toEqual([]);
  });
}

async function subskrypcja(page) {
  await zaloguj(page);
  await expect(nakladka(page)).toBeHidden();
  await page.goto('/subskrypcja.html', { waitUntil: 'domcontentloaded' });
}
test('subskrypcja: wykorzystana próba nie jest proponowana ponownie, zostaje zakup', async ({ page, context }) => {
  await przygotuj(page, context, { trial: PO_TERMINIE }, { wlacznik: false });
  await subskrypcja(page);
  await expect(page.locator('#subTrialStatus')).toContainText('Darmowy okres próbny PRO zakończył się', { timeout: 15_000 });
  await expect(page.locator('#subTrialBtn')).toBeHidden();
  await expect(page.locator('#subBuyBtn')).toBeVisible();
});
test('subskrypcja: konto bez próby widzi ofertę, a data z przeszłości nie jest ogłaszana jako sukces', async ({ page, context }) => {
  const zadania = await przygotuj(page, context, { trial: NIGDY, aktywacja: PO_TERMINIE }, { wlacznik: false });
  await subskrypcja(page);
  const przycisk = page.locator('#subTrialBtn');
  await expect(przycisk).toHaveText('Odblokuj 30 dni PRO za darmo →', { timeout: 15_000 });
  await expect(przycisk).toBeEnabled();
  await przycisk.click();
  await expect(page.locator('#subTrialStatus')).toContainText('zakończył się');
  await expect(przycisk).toBeHidden();
  expect(zadania.filter(x => x === 'POST trial')).toHaveLength(1);
});
