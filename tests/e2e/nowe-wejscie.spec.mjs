import { expect, test } from '@playwright/test';
import { atrapaSynchronizacji } from '../support/atrapa-synchronizacji.mjs';

// P-NOWE-WEJSCIE: nowe ekrany wejścia, domyślnie włączone. Regulamin akceptuje się przy zakładaniu konta albo przed wejściem
// bez konta, a każda inna droga do aplikacji bez zapisanej akceptacji kończy się dotychczasowym oknem. Dane fikcyjne.
const HASLO = 'Kawa-Drzewo-7-las!';
const REGULAMIN = 'vilda-terms-accepted-v1';
const bramka = page => page.locator('#vilda-terms-gate');
const przycisk = (page, name) => page.getByRole('button', { name, exact: true });
const akceptacja = page => page.evaluate(k => localStorage.getItem(k), REGULAMIN);

async function otworz(page, context, adres = '/index.html') {
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await page.goto(adres, { waitUntil: 'domcontentloaded' });
}
async function krok1(page) {
  await przycisk(page, 'Załóż konto').click();
  await page.getByPlaceholder('Twoje imię (np. dr Kowalska)').fill('dr Testowa');
  await page.getByPlaceholder('Hasło (min. 12 znaków, 3 z 4 typów)').fill(HASLO);
  await page.getByPlaceholder('Powtórz hasło').fill(HASLO);
}
async function zalozKonto(page, wybor) {
  await krok1(page);
  await page.locator('#vilda-wejscie-zgoda').check();
  await przycisk(page, 'Dalej').click();
  await page.locator('.vilda-auth-checkbox-row input').check();
  await przycisk(page, 'Dalej').click();
  await expect(page.locator('.vilda-auth-step')).toHaveText('Krok 3 z 4', { timeout: 30_000 });
  await expect(bramka(page)).toHaveCount(0);
  await page.locator('.vilda-wejscie-wybor').filter({ hasText: wybor }).click();
  await expect(page.locator('.vilda-auth-step')).toHaveText('Krok 4 z 4');
}

for (const adres of ['/index.html', '/app.html#/start']) {
  test(`${adres}: start bez okna regulaminu, konto dopiero po akceptacji`, async ({ page, context }) => {
    await context.addInitScript(() => {
      new MutationObserver(() => { if (document.getElementById('vilda-terms-gate')) window.__byloOkno = true; })
        .observe(document, { childList: true, subtree: true });
    });
    await otworz(page, context, adres);
    await expect(przycisk(page, 'Mam już konto')).toBeVisible({ timeout: 15_000 });
    await krok1(page);
    await przycisk(page, 'Dalej').click();
    await expect(page.locator('.vilda-auth-error')).toHaveText('Aby założyć konto, zaakceptuj regulamin.');
    expect(await akceptacja(page)).toBeNull();
    await page.locator('#vilda-wejscie-zgoda').check();
    await expect(page.locator('.vilda-auth-error')).toBeHidden();
    await przycisk(page, 'Dalej').click();
    await expect(page.locator('.vilda-auth-step')).toHaveText('Krok 2 z 4');
    expect(JSON.parse(await akceptacja(page)).version).toBe(1);
    expect(await page.evaluate(() => window.__byloOkno === true), 'okno regulaminu nie mignęło').toBe(false);
  });
}

test('wejście bez konta: „Wstecz” niczego nie zapisuje, zgoda wpuszcza i jest pamiętana', async ({ page, context }) => {
  await otworz(page, context);
  await przycisk(page, 'Korzystaj bez logowania').click();
  await przycisk(page, 'Przejdź do narzędzi').click();
  await expect(page.locator('.vilda-auth-error')).toHaveText('Aby przejść dalej, zaakceptuj regulamin.');
  await przycisk(page, 'Wstecz').click();
  expect(await akceptacja(page)).toBeNull();
  expect(await page.evaluate(() => window.VildaAuthUI.isGuestMode())).toBe(false);
  await przycisk(page, 'Korzystaj bez logowania').click();
  await page.locator('#vilda-wejscie-zgoda').check();
  await przycisk(page, 'Przejdź do narzędzi').click();
  await expect(page.locator('#vilda-auth-ui-root')).toBeHidden();
  expect(await page.evaluate(() => window.VildaAuthUI.isGuestMode())).toBe(true);
  await expect(bramka(page)).toHaveCount(0);
});

test('bez zapisanej akceptacji: gość po przeładowaniu, sesja po przeładowaniu i logowanie hasłem trafiają na okno', async ({ page, context }) => {
  test.setTimeout(120_000);
  await otworz(page, context);
  await zalozKonto(page, 'Tylko na tym urządzeniu');
  await przycisk(page, 'Przejdź do aplikacji').click();
  await expect(bramka(page)).toHaveCount(0);

  const skasuj = () => page.evaluate(k => localStorage.removeItem(k), REGULAMIN);
  await skasuj();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(bramka(page), 'przywrócona sesja').toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => document.getElementById('vilda-terms-gate').contains(document.activeElement)), 'fokus w oknie').toBe(true);
  expect(await page.evaluate(() => [...document.body.children].filter(x => x.id !== 'vilda-terms-gate').every(x => x.inert)), 'tło nieaktywne').toBe(true);

  await page.evaluate(() => window.VildaAuthUI.lockAndShowLogin());
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.vilda-auth-user-card').click();
  await expect(bramka(page), 'ekran hasła bez okna').toHaveCount(0);
  await page.locator('input[type=password]').fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  await expect(bramka(page), 'po haśle').toBeVisible({ timeout: 30_000 });
  await page.locator('#vtg-chk').check();
  await page.locator('#vtg-go').click();
  await expect(bramka(page)).toHaveCount(0);
  expect(await page.evaluate(() => [...document.body.children].some(x => x.inert && x.id !== 'vilda-auth-ui-root')), 'tło znów aktywne').toBe(false);

  await skasuj();
  await page.goto('/ustawienia.html', { waitUntil: 'domcontentloaded' });
  await expect(bramka(page), 'strona bez własnego okna regulaminu').toBeVisible({ timeout: 15_000 });
});

test('zapamiętany gość bez zapisanej akceptacji dostaje okno po przeładowaniu', async ({ page, context }) => {
  await otworz(page, context);
  await przycisk(page, 'Korzystaj bez logowania').click();
  await page.locator('#vilda-wejscie-zgoda').check();
  await przycisk(page, 'Przejdź do narzędzi').click();
  await page.evaluate(k => localStorage.removeItem(k), REGULAMIN);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(bramka(page)).toBeVisible({ timeout: 15_000 });
});

test('kopia na serwerze: bez PRO synchronizacja wyłączona, włącza ją dopiero ważny plan', async ({ page, context }) => {
  await otworz(page, context);
  await zalozKonto(page, 'Na serwerze i na tym urządzeniu');
  await expect(page.locator('.vilda-auth-subtitle')).toContainText('Kopia na serwerze jeszcze nie działa');
  await expect(przycisk(page, 'Przejdź do aktywacji PRO')).toBeVisible();
  const stan = () => page.evaluate(() => ({
    sync: window.VildaSyncIntegration.isSyncEnabled(),
    zyczenie: Object.keys(localStorage).some(k => k.startsWith('vilda-chce-kopii-v1:'))
  }));
  expect(await stan()).toEqual({ sync: false, zyczenie: true });
  const plan = detail => page.evaluate(x => document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: x })), detail);
  await plan({ plan: 'pro', validUntil: '2020-01-01T00:00:00Z' });
  await plan({ plan: 'pro', validUntil: null });
  await plan({ plan: null, validUntil: null });
  expect(await stan(), 'wygasły albo nieznany plan').toEqual({ sync: false, zyczenie: true });
  await plan({ plan: 'pro', validUntil: new Date(Date.now() + 864e5).toISOString() });
  expect(await stan()).toEqual({ sync: true, zyczenie: false });
});

for (const [opis, wolno] of [['gotowa ramka', false], ['ramka jeszcze startuje', true]]) {
  test(`aplikacja: wejście bez konta obejmuje od razu panel Start (${opis})`, async ({ page, context }) => {
    // Powłoka ładuje się od razu, moduł logowania w ramce z opóźnieniem.
    if (wolno) await context.route(/vilda_auth_ui\.js/, async r => { if (r.request().frame().parentFrame()) await new Promise(k => { setTimeout(k, 3000); }); await r.continue(); });
    await otworz(page, context, '/app.html#/start');
    const start = page.frameLocator('iframe.app-pane[title="Start"]');
    await przycisk(page, 'Korzystaj bez logowania').click();
    await page.locator('#vilda-wejscie-zgoda').check();
    if (!wolno) await expect(start.locator('.vilda-auth-startup')).toBeAttached({ timeout: 20_000 });
    await przycisk(page, 'Przejdź do narzędzi').click();
    await expect.poll(() => start.locator('html').evaluate(() => window.VildaAuthUI?.isBootReady?.() === true && window.VildaAuthUI.isGuestMode()), { timeout: 20_000 }).toBe(true);
    await expect(start.locator('#vilda-auth-ui-root')).toBeHidden();
  });
}

test('wybór ekranów z adresu działa też na stronie bez własnego logowania', async ({ page, context }) => {
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await page.goto('/kontakt.html?nowe-wejscie=0', { waitUntil: 'domcontentloaded' });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(bramka(page)).toBeVisible({ timeout: 15_000 });
  await page.goto('/kontakt.html?nowe-wejscie=1', { waitUntil: 'domcontentloaded' });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(przycisk(page, 'Mam już konto')).toBeVisible({ timeout: 15_000 });
});

test('telefon: baner drugiej karty nie zasłania żadnego przycisku wejścia', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await otworz(page, context);
  const druga = await context.newPage();
  await druga.setViewportSize({ width: 320, height: 640 });
  await druga.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(druga.locator('#ww-tab-guard-banner')).toBeVisible({ timeout: 15_000 });
  await expect(przycisk(druga, 'Załóż konto')).toBeVisible({ timeout: 15_000 });
  // Próbne kliknięcie sprawdza, że po przewinięciu nic nie leży na przycisku.
  for (const nazwa of ['Załóż konto', 'Mam już konto', 'Korzystaj bez logowania']) await przycisk(druga, nazwa).click({ trial: true, timeout: 5_000 });
  await druga.locator('.vilda-wejscie-stopka a').last().click({ trial: true, timeout: 5_000 });
});

test('niewczytana ilustracja znika razem z podpisem', async ({ page, context }) => {
  await context.route(/\/wejscie\//, r => r.abort());
  await otworz(page, context);
  await krok1(page);
  await expect(page.locator('.vilda-wejscie-obraz')).toBeAttached();
  await expect(page.locator('.vilda-wejscie-obraz *')).toHaveCount(0);
});

test('powrót do poprzednich ekranów z adresu jest pamiętany i odwracalny', async ({ page, context }) => {
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await page.goto('/index.html?nowe-wejscie=0', { waitUntil: 'domcontentloaded' });
  await expect(bramka(page)).toBeVisible({ timeout: 15_000 });
  expect(new URL(page.url()).search).toBe('');
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(bramka(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('html')).not.toHaveClass(/vilda-nowe-wejscie/);
  await expect(przycisk(page, 'Mam już konto')).toHaveCount(0);
  await page.goto('/index.html?nowe-wejscie=1', { waitUntil: 'domcontentloaded' });
  await expect(przycisk(page, 'Mam już konto')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => localStorage.getItem('vilda-nowe-wejscie'))).toBeNull();
});

test('awaria plików: bez modułu logowania okno od razu, bez okna regulaminu blokada', async ({ page, context }) => {
  await context.route(/vilda_auth_ui\.js/, r => r.abort());
  await otworz(page, context);
  await expect(bramka(page), 'brak vilda_auth_ui.js').toBeVisible({ timeout: 8_000 });
  await context.unroute(/vilda_auth_ui\.js/);
  await context.route(/vilda_terms_gate\.js/, r => r.abort());
  await page.goto('/ustawienia.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.vilda-wejscie-przerwa')).toBeVisible({ timeout: 8_000 });
});

for (const adres of ['/homa-ir.html', '/ustawienia.html']) {
  test(`${adres}: nowy ekran startu bez okna regulaminu także przy wolnym module logowania`, async ({ page, context }) => {
    await context.route(/vilda_auth_ui\.js/, async r => { await new Promise(k => { setTimeout(k, 1200); }); await r.continue(); });
    await otworz(page, context, adres);
    if (adres === '/homa-ir.html') await page.locator('[data-menu-account]').first().dispatchEvent('click'); // na telefonie przycisk jest w zamkniętym menu
    await expect(przycisk(page, 'Mam już konto')).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => Boolean(window.VildaTermsGate))).toBe(true);
    await page.waitForTimeout(500);
    await expect(bramka(page)).toHaveCount(0);
    await przycisk(page, 'Korzystaj bez logowania').click();
    await expect(page.getByText('wyłącznie dla lekarzy')).toBeVisible();
  });
}

test('regulamin da się przeczytać bez akceptacji, a okno dołożone po bramce jest nieaktywne', async ({ page, context }) => {
  await otworz(page, context);
  await zalozKonto(page, 'Tylko na tym urządzeniu');
  await przycisk(page, 'Przejdź do aplikacji').click();
  await page.evaluate(k => localStorage.removeItem(k), REGULAMIN);
  await page.goto('/regulamin.html', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await expect(bramka(page)).toHaveCount(0);
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(bramka(page)).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => { const x = document.createElement('div'); x.id = 'pozne-okno'; document.body.append(x); });
  await expect.poll(() => page.evaluate(() => document.getElementById('pozne-okno').inert)).toBe(true);
  await page.locator('#vtg-chk').check();
  await page.locator('#vtg-go').click();
  await expect.poll(() => page.evaluate(() => document.getElementById('pozne-okno').inert)).toBe(false);
});

test('wybór serwera dopuszcza kontakt z serwerem, wybór urządzenia nie; pierwsza wysyłka od razu po aktywacji', async ({ page, context }) => {
  await otworz(page, context);
  await zalozKonto(page, 'Na serwerze i na tym urządzeniu');
  const kontakt = () => page.evaluate(() => window.VildaSyncIntegration.serverContactAllowed());
  expect(await kontakt()).toBe(true);
  // Licznik czytany w tym samym kroku co zdarzenie: ok. 0,4 s później rusza osobna,
  // pierwsza synchronizacja konta, więc późniejszy odczyt zależałby od szybkości maszyny.
  expect(await page.evaluate(() => {
    window.__wysylki = 0;
    const pelna = window.VildaSync.syncFull;
    window.VildaSync.syncFull = (...a) => { window.__wysylki += 1; return pelna.apply(window.VildaSync, a); };
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro', validUntil: new Date(Date.now() + 864e5).toISOString() } }));
    return window.__wysylki;
  })).toBe(1);
});

test('wybór „tylko na tym urządzeniu” nie dopuszcza kontaktu z serwerem', async ({ page, context }) => {
  await otworz(page, context);
  await zalozKonto(page, 'Tylko na tym urządzeniu');
  expect(await page.evaluate(() => window.VildaSyncIntegration.serverContactAllowed())).toBe(false);
});

test('telefon 320 px: kroki od góry z fokusem na tytule, długie nazwisko się mieści, bez pobierania grafik', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const grafiki = [];
  page.on('request', r => { if (/\/wejscie\//.test(r.url())) grafiki.push(r.url()); });
  await otworz(page, context);
  await krok1(page);
  await page.getByPlaceholder('Twoje imię (np. dr Kowalska)').fill('Maksymilianowska-Brzęczyszczykiewicz');
  await page.locator('#vilda-wejscie-zgoda').check();
  const uGory = async krok => {
    await expect(page.locator('.vilda-auth-step')).toHaveText(krok, { timeout: 30_000 });
    expect(await page.evaluate(() => [document.getElementById('vilda-auth-ui-root').scrollTop, document.activeElement?.className])).toEqual([0, 'vilda-auth-title']);
  };
  await przycisk(page, 'Dalej').click();
  await uGory('Krok 2 z 4');
  await page.locator('.vilda-auth-checkbox-row input').check();
  await przycisk(page, 'Dalej').click();
  await uGory('Krok 3 z 4');
  await page.locator('.vilda-wejscie-wybor').last().click();
  await uGory('Krok 4 z 4');
  await przycisk(page, 'Przejdź do aplikacji').click();
  await page.evaluate(() => window.VildaAuthUI.lockAndShowLogin());
  await page.locator('.vilda-auth-user-card').click();
  await expect(page.locator('input[type=password]')).toBeVisible();
  expect(await page.evaluate(() => { const r = document.getElementById('vilda-auth-ui-root'); return r.scrollWidth <= r.clientWidth; })).toBe(true);
  expect(grafiki).toEqual([]);
});
