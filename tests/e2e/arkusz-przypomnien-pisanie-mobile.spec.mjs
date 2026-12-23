import { expect, test } from '../support/test-czas.mjs';

// P-PRZYPOMNIENIA-RECZNIE (2026-10-28): zastępuje P-ARKUSZ-PISANIE. Okno nie otwiera się samo.
// P-ARKUSZ-PISANIE (wcześniejsza decyzja 2026-10-18, wariant A): arkusz „Przypomnienia” nie
// przerywa pisania. Zgłoszenie: pierwsze uruchomienie aplikacji, lekarz od razu dotyka Nazwiska
// i wpisuje — otwiera się podpowiedź zapisanych pacjentów, a w trakcie wchodzi pełnoekranowy
// arkusz, przez który na iPhonie przebija lista podpowiedzi.
//
// Zmierzone przed zmianą (ta sama emulacja telefonu, powłoka app.html): Nazwisko 0,1 s, lista po
// „Fik” 0,5 s, arkusz w powłoce 2,4 s; pole zostaje z fokusem, lista otwarta pod arkuszem,
// kolejne znaki trafiają do zakrytego pola. Własne, fikcyjne konto sejfu; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 852 } });

const HASLO = 'E2e#ArkuszPisanie!26';
const ARKUSZ = '.vilda-reminders-modal-overlay';

async function ramkaStart(page) {
  await page.waitForFunction(() => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === 'Start');
    return Boolean(f && f.contentWindow && f.contentWindow.VildaVault && f.contentDocument.readyState === 'complete');
  }, null, { timeout: 30000 });
  return (await page.$('iframe.app-pane[title="Start"]')).contentFrame();
}

// Konto z dwiema fikcyjnymi pacjentkami i jedną zaległą kontrolą. Przy każdym wczytaniu strony znaczniki
// „pokazano/zamknięto dziś” są ustawione, więc zegar arkusza (3 s po odblokowaniu) sam go nie pokaże —
// test nie ściga się z nim pod obciążeniem. Nowy dzień zaczyna `nowyDzien()`: od tej chwili znaczniki
// nie wracają, także w otwartym wcześniej Terminarzu.
async function przygotuj(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      if (window.sessionStorage.getItem('__e2eNowyDzien') === '1') return;
      const d = new Date(); const p = (n) => String(n).padStart(2, '0');
      const dzis = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      window.localStorage.setItem('vilda-reminders-shown-v1', `${dzis}|${Date.now()}`);
      window.localStorage.setItem('vilda-reminders-closed-v1', `${dzis}|${Date.now()}`);
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.route('**/*', (route) => {
    const u = route.request().url();
    return (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) ? route.continue() : route.abort();
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramkaStart(page);
  await start.evaluate(async (pw) => {
    await window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 });
  }, HASLO);
  // Tuż po rejestracji plan wzrastania jest jeszcze nierozstrzygnięty, a sejf odrzuca wtedy
  // zapis pacjenta (P-PRO-HISTORY, #1362). Konto testu jest Free.
  await start.waitForFunction(() => window.VildaGrowthMode?.free());
  await start.evaluate(async () => {
    const p = (n) => String(n).padStart(2, '0'); const d = new Date(); d.setDate(d.getDate() - 1);
    const wczoraj = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const anna = (await window.VildaVault.savePatient({ name: 'Fikcyjna Anna', user: { age: 8, sex: 'F' } })).patientId;
    await window.VildaVault.savePatient({ name: 'Fikcyjna Beata', user: { age: 10, sex: 'F' } });
    await window.VildaVault.savePatientNote({ patientId: anna, title: 'Kontrola wyników', body: 'Fikcyjna notatka', category: 'followup', dueDateISO: wczoraj, dueTime: null });
  });
  await page.reload({ waitUntil: 'load' });
  start = await ramkaStart(page);
  await start.waitForFunction(() => window.VildaVault.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'), null, { timeout: 30000 });
  const zgoda = page.locator('#consent-decline');
  if (await zgoda.isVisible().catch(() => false)) await zgoda.click();
  return start;
}

// Pierwsze uruchomienie dnia, tak jak po zegarze: znaczniki dnia znikają, a każda instancja modułu
// (powłoka i wszystkie panele, także ukryty Terminarz) dostaje niewymuszone wywołanie — tę samą
// ścieżkę tn(), którą woła zegar po odblokowaniu i `vilda:sync-merged`.
const nowyDzien = (page) => page.evaluate(() => {
  window.sessionStorage.setItem('__e2eNowyDzien', '1');
  window.localStorage.removeItem('vilda-reminders-shown-v1');
  window.localStorage.removeItem('vilda-reminders-closed-v1');
  const okna = [window, ...[...document.querySelectorAll('iframe')].map((f) => f.contentWindow)];
  let wywolane = 0;
  okna.forEach((w) => { try { if (w && w.VildaAuthUI && w.VildaAuthUI.maybeShowReminders) { w.VildaAuthUI.maybeShowReminders(); wywolane += 1; } } catch (_) { /* inna domena */ } });
  return wywolane;
});

// Arkusze w powłoce i we wszystkich ramkach, w tym w ukrytym Terminarzu.
const arkusze = (page) => page.evaluate((sel) => {
  const wynik = [];
  if (document.querySelector(sel)) wynik.push('powłoka');
  document.querySelectorAll('iframe').forEach((f) => {
    try { if (f.contentDocument && f.contentDocument.querySelector(sel)) wynik.push((f.title || f.src) + (f.hidden ? ' (ukryta)' : '')); } catch (_) { /* inna domena */ }
  });
  return wynik;
}, ARKUSZ);

const stanPola = (start) => start.evaluate(() => ({
  fokus: document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement.id : 'poza polem',
  lista: (document.querySelector('.vilda-ac-dd') || {}).style?.display || 'brak',
  nazwisko: document.getElementById('lastName').value
}));

async function dotknijNazwiska(start) {
  // Po odblokowaniu sejfu formularz ma już wymiary, ale Start może go
  // jeszcze zasłaniać. Dotykamy widocznego pola we właściwej ramce.
  await start.locator('#lastName').tap();
  await expect.poll(() => start.evaluate(() => document.activeElement && document.activeElement.id)).toBe('lastName');
}

test('pierwsze uruchomienie dnia: arkusz nie otwiera się po pisaniu; dzwonek otwiera jeden arkusz w powłoce', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await przygotuj(page);
  // Otwórz Terminarz i zostaw go w tle, bo to jego ukryta ramka pokazywała arkusz.
  await page.evaluate(() => window.VildaShell.navigate('terminarz'));
  await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some((f) => !f.hidden && f.title === 'Terminarz'
    && typeof f.contentWindow?.VildaAuthUI?.maybeShowReminders === 'function' && f.contentWindow?.VildaVault?.isUnlocked()), null, { timeout: 30000 });
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Terminarz"][hidden]')).toBeAttached();
  await dotknijNazwiska(start);
  await page.keyboard.type('Fik');
  await expect.poll(async () => (await stanPola(start)).lista).toBe('block');
  // Arkusz próbuje wejść w trakcie pisania — przed zmianą wchodził od razu.
  expect(await nowyDzien(page), 'powłoka, Start i ukryty Terminarz').toBeGreaterThanOrEqual(3);

  // Lekarz pisze dalej przez 7 s.
  for (const znak of 'cyjna') {
    await page.waitForTimeout(1400);
    expect(await arkusze(page), 'arkusz nie wchodzi w trakcie pisania').toEqual([]);
    await page.keyboard.type(znak);
  }
  expect(await stanPola(start)).toEqual({ fokus: 'lastName', lista: 'block', nazwisko: 'Fikcyjna' });

  // Nowa decyzja: po wyjściu z pola okno nie otwiera się już automatycznie.
  await start.evaluate(() => document.activeElement.blur());
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:sync-merged')));
  await page.waitForTimeout(4000);
  expect(await arkusze(page), 'bez okna także po przerwie i synchronizacji').toEqual([]);
  await page.locator('#vildaRemindersBtn').click();
  await expect(page.locator(ARKUSZ)).toBeVisible();

  // Jeden arkusz, w powłoce (jak dotąd pełnoekranowy) — żaden w ukrytym panelu.
  await page.waitForTimeout(1500);
  expect(await arkusze(page)).toEqual(['powłoka']);
  await expect(page.locator(ARKUSZ)).toBeVisible();
  expect((await stanPola(start)).nazwisko, 'wpisane nazwisko zostało').toBe('Fikcyjna');
});

test('arkusz otwarty w trakcie pisania (dzwoneczek, wywołanie wymuszone) zamyka podpowiedź i zdejmuje fokus z pola', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await przygotuj(page);
  await dotknijNazwiska(start);
  await page.keyboard.type('Fik');
  await expect.poll(async () => (await stanPola(start)).lista).toBe('block');

  // Wymuszone otwarcie omija bramkę pisania (świadome kliknięcie), ale nie może zostawić listy
  // ani fokusu pod arkuszem: przed zmianą lista zostawała otwarta, a znaki szły do zakrytego pola.
  await page.evaluate(() => window.VildaAuthUI.maybeShowReminders({ force: true }));
  await expect(page.locator(ARKUSZ)).toBeVisible();
  await expect.poll(() => stanPola(start)).toEqual({ fokus: 'poza polem', lista: 'none', nazwisko: 'Fik' });
  await page.keyboard.type('xyz');
  expect((await stanPola(start)).nazwisko, 'znaki nie trafiają do zakrytego pola').toBe('Fik');
});
