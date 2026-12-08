import { expect, test } from '../support/test-czas.mjs';
import { bezBaneraZgody, wybierzBadanie } from '../support/lab-historia-dane.mjs';
import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Zapamiętane badanie przelicznika jednostek po zimnym dokumencie (#1217) — PRAWDZIWE strony, konta FIKCYJNE.
//
// Przelicznik (przelicznik-jednostek.html) pamięta ostatnio wybrane badanie i jednostki w obrębie sesji
// (LAB_CONV_SUBSTANCE, LAB_CONV_UNIT:*, magazyn lokalny). Komentarz strony: „w trakcie sesji pamięta ostatni
// wybór przy nawigacji”. Logowanie i wylogowanie je czyszczą (vilda_auth_ui.js, qa: reset sesji aplikacji).
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja (F5, przejście na
// stronę) zaczyna nowy dokument ZABLOKOWANY, a po zalogowaniu tego samego lekarza aplikacja odtwarza pracę
// karty z zaszyfrowanej kopii tej karty (VildaPrzerwanaPraca). To logowanie szło dotąd ścieżką świeżego
// logowania (qa('fresh-login')): czyściło zapamiętane badanie i przelicznik wracał z pustym polem po każdym
// przejściu na Start i z powrotem oraz po F5. Na audyt sesja wznawiała się bez logowania, nic się nie czyściło
// i pole „Substancja” pokazywało ostatnie badanie.
//
// Ten plik przypina zachowanie z audyt:
//
//   1. Wybór „Kortyzol”, pełna nawigacja na Start i z powrotem (za każdym razem logowanie tego samego konta)
//      → pole „Substancja” pokazuje „Kortyzol”, a LAB_CONV_SUBSTANCE zostaje 'cortisol' także na Starcie.
//   2. To samo po F5 na przeliczniku.
//   3. Inne konto zalogowane w tej samej karcie (zablokowany dokument po nawigacji, kopia pracy karty należy
//      do pierwszego konta) NIE widzi wyboru poprzedniego konta: pole puste, brak kluczy LAB_CONV_*.
//      Na audyt inne konto loguje się dopiero po wylogowaniu, które czyści wybór.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część błędów
// kolejności zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie. Po zalogowaniu
// test czeka na odtworzenie pracy karty (vilda:tab-work-restored) i vilda:session-changed {loggedIn:true},
// a potem jeszcze chwilę, żeby późniejszy reset nie umknął.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 4000;
const PO_ZALOGOWANIU_MS = 1500;
const KONTO_A = { label: 'Fikcyjna Lekarka Przelicznik A', haslo: 'Fikcyjne#LabWyborA!26aa' };
const KONTO_B = { label: 'Fikcyjny Lekarz Przelicznik B', haslo: 'Fikcyjne#LabWyborB!26bb' };

function sledzLogowanie() {
  window.__labWybor = { odtworzona: 0, zalogowany: 0 };
  document.addEventListener('vilda:tab-work-restored', () => { window.__labWybor.odtworzona += 1; });
  document.addEventListener('vilda:session-changed', event => {
    if (event.detail?.loggedIn === true) window.__labWybor.zalogowany += 1;
  });
}

// Dwa fikcyjne konta w jednym profilu przeglądarki; zalogowane konto A na przeliczniku.
async function dwaKonta(page) {
  await bezBaneraZgody(page);
  // Konta nie mają serwera: tylko zasoby aplikacji.
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:')
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
  });
  await page.addInitScript(sledzLogowanie);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  const konta = await page.evaluate(async ([a, b]) => {
    const V = window.VildaVault;
    const kontoB = await V.createUser(b.haslo, { label: b.label, iterations: 10000 });
    V.lock('manual');
    const kontoA = await V.createUser(a.haslo, { label: a.label, iterations: 10000 });
    return { a: kontoA.userId, b: kontoB.userId };
  }, [KONTO_A, KONTO_B]);
  // Konto założone na Starcie nie zostawiło jeszcze kopii pracy karty: pierwsze logowanie niczego nie odtwarza.
  await wejdz(page, () => page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' }));
  await unlockFictionalAccount(page, KONTO_A.haslo, konta.a);
  await poZalogowaniu(page, { odtworzona: false });
  return konta;
}

// Pełna nawigacja i kilka sekund na zablokowanym dokumencie.
async function wejdz(page, nawigacja) {
  await nawigacja();
  await page.waitForTimeout(ZABLOKOWANY_MS);
  expect(await page.evaluate(() => document.documentElement.classList.contains('vilda-auth-locked')), 'dokument zablokowany').toBe(true);
}

// Logowanie bez kopii pracy tej karty (pierwsze logowanie, inne konto) nie odtwarza niczego i nie ogłasza
// vilda:session-changed {loggedIn:true} na przeliczniku; wtedy zostaje samo odczekanie.
async function poZalogowaniu(page, { odtworzona = true } = {}) {
  if (odtworzona) {
    await page.waitForFunction(() => window.__labWybor.odtworzona > 0 && window.__labWybor.zalogowany > 0, null, { polling: 100 });
  }
  await page.waitForTimeout(PO_ZALOGOWANIU_MS);
}

async function przejdzJakoA(page, nawigacja) {
  await navigateAsFictionalAccount(page, KONTO_A.haslo, () => wejdz(page, nawigacja));
  await poZalogowaniu(page);
}

const zapamietane = page => page.evaluate(() => window.VildaPersistence.readPreferenceRaw('LAB_CONV_SUBSTANCE') || '');
const kluczeLab = page => page.evaluate(() => Object.keys(localStorage).filter(klucz => klucz.startsWith('LAB_CONV')).sort());

async function wybierzKortyzol(page) {
  await page.waitForFunction(() => typeof window.LabUnitConverter?.find === 'function');
  await wybierzBadanie(page, 'cortisol', 'Kortyzol');
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  await expect.poll(() => zapamietane(page)).toBe('cortisol');
}

test('Przelicznik po przejściu na Start i z powrotem pamięta wybrane badanie, jak na audyt', async ({ page }) => {
  await dwaKonta(page);
  await wybierzKortyzol(page);

  await przejdzJakoA(page, () => page.goto('/index.html', { waitUntil: 'load' }));
  expect(await zapamietane(page), 'Start po zalogowaniu').toBe('cortisol');

  await przejdzJakoA(page, () => page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' }));
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  expect(await zapamietane(page)).toBe('cortisol');
  await expect(page.locator('#labSubstanceClear')).toBeVisible();
});

test('Przelicznik po F5 pamięta wybrane badanie, jak na audyt', async ({ page }) => {
  await dwaKonta(page);
  await wybierzKortyzol(page);

  await przejdzJakoA(page, () => page.reload({ waitUntil: 'load' }));
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  expect(await zapamietane(page)).toBe('cortisol');
});

test('Inne konto zalogowane w tej samej karcie nie widzi badania wybranego przez poprzednie konto', async ({ page }) => {
  const konta = await dwaKonta(page);
  await wybierzKortyzol(page);

  // Pełna nawigacja: kopia pracy tej karty należy do konta A, loguje się konto B.
  await wejdz(page, () => page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' }));
  await unlockFictionalAccount(page, KONTO_B.haslo, konta.b);
  await poZalogowaniu(page, { odtworzona: false });
  expect(await page.evaluate(() => window.VildaVault.getCurrentUser().userId)).toBe(konta.b);
  await expect(page.locator('#labSubstance')).toHaveValue('');
  expect(await zapamietane(page)).toBe('');
  expect(await kluczeLab(page)).toEqual([]);
  expect(await page.evaluate(() => window.__labWybor.odtworzona), 'praca karty konta A nie wraca dla konta B').toBe(0);
});
