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
//   1. Wybór „Kortyzol” i jednostek innych niż domyślne, pełna nawigacja na Start i z powrotem (za każdym razem
//      logowanie tego samego konta) → pole „Substancja” pokazuje „Kortyzol”, jednostki zostają, a klucze
//      LAB_CONV_SUBSTANCE i LAB_CONV_UNIT:* zostają także na Starcie, gdzie pełny reset formularza (clearAllData)
//      usuwa klucze wszystkich modułów.
//   2. To samo po F5 na przeliczniku, razem z wybranymi jednostkami (inne niż domyślne jednostka wyniku
//      i jednostka docelowa): pola i klucze LAB_CONV_UNIT:<badanie> / LAB_CONV_UNIT:target:<badanie> zostają.
//   3. Logowanie, które nie kontynuuje zapieczętowanej pracy tej karty (kopia karty należy do innego konta),
//      czyści zapamiętany wybór: pole puste, brak kluczy LAB_CONV_*. Na audyt takie logowanie następowało
//      dopiero po wylogowaniu, które czyści wybór.
//   4. Powłoka (app.html#/lab), F5 powłoki, logowanie tego samego konta → ramka przelicznika, wczytana jeszcze
//      w zablokowanej powłoce, pokazuje to samo badanie i te same jednostki, jak na audyt.
//   5. Powłoka, F5 powłoki, logowanie bez kontynuacji pracy tej karty → reset logowania obejmuje także ramkę
//      przelicznika tej karty: pole puste, brak kluczy LAB_CONV_*, jak na audyt po wylogowaniu i zalogowaniu.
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
const KOPIA_KARTY = 'vilda-cold-tab-work-v1';

function sledzLogowanie() {
  window.__labWybor = { odtworzona: 0, zalogowany: 0 };
  document.addEventListener('vilda:tab-work-restored', () => { window.__labWybor.odtworzona += 1; });
  document.addEventListener('vilda:session-changed', event => {
    if (event.detail?.loggedIn === true) window.__labWybor.zalogowany += 1;
  });
}

// Dwa fikcyjne konta w jednym profilu przeglądarki; zalogowane konto A na Starcie.
async function kontaFikcyjne(page) {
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
  return page.evaluate(async ([a, b]) => {
    const V = window.VildaVault;
    const kontoB = await V.createUser(b.haslo, { label: b.label, iterations: 10000 });
    V.lock('manual');
    const kontoA = await V.createUser(a.haslo, { label: a.label, iterations: 10000 });
    return { a: kontoA.userId, b: kontoB.userId };
  }, [KONTO_A, KONTO_B]);
}

// Dwa fikcyjne konta; zalogowane konto A na przeliczniku.
async function dwaKonta(page) {
  const konta = await kontaFikcyjne(page);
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
const wartosciLab = page => page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
  .filter(klucz => klucz.startsWith('LAB_CONV')).sort().map(klucz => [klucz, localStorage.getItem(klucz)])));

async function wybierzKortyzol(page) {
  await page.waitForFunction(() => typeof window.LabUnitConverter?.find === 'function');
  await wybierzBadanie(page, 'cortisol', 'Kortyzol');
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  await expect.poll(() => zapamietane(page)).toBe('cortisol');
}

// Jednostka wyniku i jednostka docelowa inne niż domyślne dla wybranego badania. Zwraca wybrane wartości.
async function wybierzInneJednostki(page) {
  const [jednostka, cel] = await page.evaluate(() => ['labUnit', 'labUnitTarget'].map(id => {
    const pole = document.getElementById(id);
    return [...pole.options].map(opcja => opcja.value).find(wartosc => wartosc && wartosc !== pole.value) || null;
  }));
  expect(jednostka, 'inna jednostka wyniku').toBeTruthy();
  expect(cel, 'inna jednostka docelowa').toBeTruthy();
  await page.locator('#labUnit').selectOption(jednostka);
  await page.locator('#labUnitTarget').selectOption(cel);
  const oczekiwane = {
    LAB_CONV_SUBSTANCE: 'cortisol',
    'LAB_CONV_UNIT:cortisol': jednostka,
    'LAB_CONV_UNIT:target:cortisol': cel,
  };
  await expect.poll(() => wartosciLab(page)).toEqual(oczekiwane);
  return { jednostka, cel, oczekiwane };
}

test('Przelicznik po przejściu na Start i z powrotem pamięta wybrane badanie i jednostki, jak na audyt', async ({ page }) => {
  await dwaKonta(page);
  await wybierzKortyzol(page);
  const { jednostka, cel, oczekiwane } = await wybierzInneJednostki(page);

  // Start ma pełny reset formularza (clearAllData), który usuwa także klucze jednostek.
  await przejdzJakoA(page, () => page.goto('/index.html', { waitUntil: 'load' }));
  expect(await zapamietane(page), 'Start po zalogowaniu').toBe('cortisol');
  expect(await wartosciLab(page), 'klucze badania i jednostek na Starcie').toEqual(oczekiwane);

  await przejdzJakoA(page, () => page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' }));
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  expect(await zapamietane(page)).toBe('cortisol');
  await expect(page.locator('#labSubstanceClear')).toBeVisible();
  await expect(page.locator('#labUnit')).toHaveValue(jednostka);
  await expect(page.locator('#labUnitTarget')).toHaveValue(cel);
  expect(await wartosciLab(page)).toEqual(oczekiwane);
});

test('Przelicznik po F5 pamięta wybrane badanie i jednostki, jak na audyt', async ({ page }) => {
  await dwaKonta(page);
  await wybierzKortyzol(page);
  const { jednostka, cel, oczekiwane } = await wybierzInneJednostki(page);

  await przejdzJakoA(page, () => page.reload({ waitUntil: 'load' }));
  await expect(page.locator('#labSubstance')).toHaveValue('Kortyzol');
  expect(await zapamietane(page)).toBe('cortisol');
  await expect(page.locator('#labUnit')).toHaveValue(jednostka);
  await expect(page.locator('#labUnitTarget')).toHaveValue(cel);
  expect(await wartosciLab(page), 'klucze badania i jednostek po F5').toEqual(oczekiwane);
});

test('Logowanie bez kontynuacji pracy tej karty czyści zapamiętane badanie przelicznika', async ({ page }) => {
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
  expect(await page.evaluate(() => window.__labWybor.odtworzona), 'praca karty nie jest odtwarzana').toBe(0);
});

// ── Powłoka aplikacji: ramka przelicznika (app.html#/lab) ─────────────────────────────────────────────

const RAMKA_LAB = /\/przelicznik-jednostek\.html/u;

async function ramkaLab(page) {
  await expect.poll(() => Boolean(page.frame({ url: RAMKA_LAB }))).toBe(true);
  const ramka = page.frame({ url: RAMKA_LAB });
  await ramka.waitForFunction(() => typeof window.LabUnitConverter?.find === 'function', null, { polling: 100 });
  return ramka;
}

// Ramka przyłączona do sesji karty zalogowanego konta.
async function ramkaKonta(page, userId) {
  const ramka = await ramkaLab(page);
  await ramka.waitForFunction(id => window.VildaVault?.getCurrentUser?.()?.userId === id, userId, { polling: 100 });
  return ramka;
}

// Konto A w powłoce wybiera „Kortyzol” i inne niż domyślne jednostki; kopia pracy karty jest zapieczętowana.
// Potem F5 powłoki: ramka przelicznika wczytuje się jeszcze w zablokowanej powłoce i pokazuje ostatni wybór.
async function powlokaPoF5(page) {
  const konta = await kontaFikcyjne(page);
  await wejdz(page, () => page.goto('/app.html#/lab', { waitUntil: 'load' }));
  await unlockFictionalAccount(page, KONTO_A.haslo, konta.a);
  await page.waitForTimeout(PO_ZALOGOWANIU_MS);
  let ramka = await ramkaKonta(page, konta.a);
  await wybierzKortyzol(ramka);
  const jednostki = await wybierzInneJednostki(ramka);
  await expect.poll(() => page.evaluate(klucz => Boolean(sessionStorage.getItem(klucz)), KOPIA_KARTY),
    'kopia pracy karty zapieczętowana').toBe(true);

  await wejdz(page, () => page.reload({ waitUntil: 'load' }));
  ramka = await ramkaLab(page);
  await expect(ramka.locator('#labSubstance'), 'ramka w zablokowanej powłoce').toHaveValue('Kortyzol');
  return { konta, ...jednostki };
}

test('Powłoka: po F5 i zalogowaniu tego samego konta ramka przelicznika pamięta badanie i jednostki, jak na audyt', async ({ page }) => {
  const { konta, jednostka, cel, oczekiwane } = await powlokaPoF5(page);

  await unlockFictionalAccount(page, KONTO_A.haslo, konta.a);
  await page.waitForFunction(() => window.__labWybor.odtworzona > 0, null, { polling: 100 });
  const ramka = await ramkaKonta(page, konta.a);
  await page.waitForTimeout(PO_ZALOGOWANIU_MS);

  await expect(ramka.locator('#labSubstance')).toHaveValue('Kortyzol');
  await expect(ramka.locator('#labUnit')).toHaveValue(jednostka);
  await expect(ramka.locator('#labUnitTarget')).toHaveValue(cel);
  expect(await wartosciLab(ramka)).toEqual(oczekiwane);
});

test('Powłoka: reset logowania bez kontynuacji pracy karty obejmuje ramkę przelicznika', async ({ page }) => {
  const { konta } = await powlokaPoF5(page);

  await unlockFictionalAccount(page, KONTO_B.haslo, konta.b);
  const ramka = await ramkaKonta(page, konta.b);
  await page.waitForTimeout(PO_ZALOGOWANIU_MS);

  await expect(ramka.locator('#labSubstance')).toHaveValue('');
  await expect(ramka.locator('#labSubstanceClear')).toBeHidden();
  expect(await zapamietane(ramka)).toBe('');
  expect(await zapamietane(page)).toBe('');
  expect(await kluczeLab(ramka)).toEqual([]);
  expect(await page.evaluate(() => window.__labWybor.odtworzona), 'praca karty nie jest odtwarzana').toBe(0);
  expect(await ramka.evaluate(() => window.__labWybor.odtworzona), 'praca karty nie jest odtwarzana w ramce').toBe(0);
});
