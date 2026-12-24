import { expect, test } from '../support/test-czas.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';
import { bezStarychDanych, gosc, gotowaOdpowiedz, kartoteka, konto, lista, odpowiedz, odrzuc, otworzBaze, panel, planPoOdswiezeniu, pytanie, sprawdzOkno, stan, SZKIC, ustawPlanPowloki, wpisz, zaloguj } from '../support/zmiana-planu-okno.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): po otwarciu strony niezapisany szkic z innego
// planu lub sprzed zalogowania pyta sam: „Odrzuć szkic” albo „Zostaw”. Blokada bez żadnych danych
// znika bez pytania. Własne, fikcyjne konto sejfu w efemerycznym profilu; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(240_000);

const NOWY = { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' };
const PUSTE = { lastName: '', firstName: '', age: '', height: '', weight: '' };
const pamiec = strona => strona.evaluate(() => ['vildaMainSessionV1', 'sharedUserData'].map(klucz => sessionStorage.getItem(klucz)));
// Okno nie pokazuje danych osoby i ma dwa przyciski. Fokus ma samo okno, więc klawisz wciśnięty w trakcie
// pisania niczego nie wybiera. Pierwszy Tab prowadzi do bezpiecznego przycisku.
async function sprawdzPytanie(strona, skad) {
  await expect(pytanie(strona)).toBeVisible({ timeout: 30_000 });
  await expect(pytanie(strona).locator('.vug-kicker')).toHaveText('Niezapisany szkic ' + skad);
  await expect(pytanie(strona).getByRole('button').filter({ visible: true })).toHaveText(['Odrzuć szkic', 'Zostaw']);
  await expect(pytanie(strona)).toBeFocused();
  await expect(pytanie(strona)).not.toContainText(/Testowa|Ewa|135/);
}
// Strona skończyła start, a okna nadal nie ma. Pytanie pojawia się zwykle w pierwszej sekundzie.
async function bezPytania(page, strona = page) {
  await strona.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaGrowthMode?.pending() === false &&
    window.VildaDataImportExport?.isMainSessionRestorePending() === false && !window.__vildaPersistRestoring);
  await page.waitForTimeout(3000);
  for (const dokument of page.frames()) await expect(dokument.locator('.vug-backdrop')).toHaveCount(0);
}
async function otworz(page, adres) { await page.goto(adres, { waitUntil: 'load' }); }
async function szkicZPro(page, na = 'free') {
  const wynik = await konto(page, 'pro');
  await openAnonymousForm(page);
  await wpisz(page);
  await planPoOdswiezeniu(page, na);
  return wynik;
}

test('PRO wygasło: „Zostaw” zachowuje szkic, pyta raz w tej karcie, a po odnowieniu PRO szkic wraca bez nowych danych', async ({ page }) => {
  const { komunikaty } = await szkicZPro(page);
  const zapisane = await kartoteka(page);
  await page.reload({ waitUntil: 'load' });
  await sprawdzPytanie(page, 'z planu PRO');
  const szkic = await pamiec(page);
  expect(szkic[0]).toContain('Testowa');
  await gotowaOdpowiedz(page);
  await page.keyboard.press('Tab');
  await expect(pytanie(page).getByRole('button', { name: 'Zostaw', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(pytanie(page)).toHaveCount(0);
  expect(await pamiec(page)).toEqual(szkic);

  // Drugi raz nie pyta: ani po odświeżeniu, ani na innych stronach.
  for (const adres of ['/index.html', '/docpro.html', '/kalkulator-klirens.html', '/index.html']) {
    await otworz(page, adres);
    await bezPytania(page);
    expect((await stan(page)).blokada).toBe(true);
  }
  // Nowych danych nie da się zapisać i nie trafiają do szkicu. Komunikat mówi, dlaczego.
  for (const [id, wartosc] of Object.entries(NOWY)) await page.locator('#' + id).fill(wartosc);
  await page.locator('#weight').blur();
  await page.locator('#saveDataBtnSidebar').click();
  await expect(page.getByText('W tej karcie przeglądarki czeka niezapisany szkic. Nowych danych nie można zapisać, dopóki go nie odrzucisz. ' +
    'Wyczyść formularz, aby go odrzucić i pracować dalej.').filter({ visible: true }).first()).toBeVisible();
  expect(await pamiec(page)).toEqual(szkic);
  expect(await kartoteka(page)).toEqual(zapisane);

  await planPoOdswiezeniu(page, 'pro');
  await page.reload({ waitUntil: 'load' });
  await expect.poll(async () => { const { blokada, gotowe, pola } = await stan(page); return { blokada, gotowe, pola }; }, { timeout: 30_000 })
    .toEqual({ blokada: false, gotowe: true, pola: { lastName: 'Testowa', firstName: 'Ewa', age: '9', height: '135', weight: '30' } });
  await bezPytania(page);
  expect(komunikaty).toEqual([]);
});

test('PRO wygasło: „Odrzuć szkic” na telefonie zdejmuje blokadę, a nowy pacjent zapisuje się w Free', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const { komunikaty } = await szkicZPro(page);
  const zapisane = await kartoteka(page);
  await page.reload({ waitUntil: 'load' });
  await sprawdzPytanie(page, 'z planu PRO');
  expect(await pytanie(page).evaluate(element => {
    const ramka = element.getBoundingClientRect(), strona = document.scrollingElement;
    return { lewa: ramka.left >= 0, prawa: ramka.right <= innerWidth, gora: ramka.top >= 0, dol: ramka.bottom <= innerHeight,
      poziomo: strona.scrollWidth <= strona.clientWidth && element.scrollWidth <= element.clientWidth };
  })).toEqual({ lewa: true, prawa: true, gora: true, dol: true, poziomo: true });
  await odpowiedz(page, 'Odrzuć szkic');
  await expect.poll(async () => { const { blokada, pola } = await stan(page); return { blokada, pola }; }).toEqual({ blokada: false, pola: PUSTE });
  expect(JSON.stringify(await pamiec(page))).not.toMatch(/Testowa|Ewa|"pro"/);
  expect(await kartoteka(page)).toEqual(zapisane);

  await page.setViewportSize({ width: 1280, height: 900 });
  await wpisz(page, NOWY);
  expect(JSON.parse((await pamiec(page))[0])._vildaGrowthPlan).toBe('free');
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await kartoteka(page)).map(karta => karta.snapshots[0].payload.user.firstName).sort(), { timeout: 30_000 }).toEqual(['Antoni', 'Beata', 'Zofia']);
  expect(JSON.stringify(await kartoteka(page))).not.toContain('Testowa');
  expect(komunikaty).toEqual([]);
});

test.describe('ekran dotykowy', () => {
  test.use({ hasTouch: true });
  test('podwójne stuknięcie, które otworzyło okno, nie usuwa szkicu', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await szkicZPro(page);
    await page.reload({ waitUntil: 'load' });
    await expect(pytanie(page)).toBeVisible({ timeout: 30_000 });
    const szkic = await pamiec(page);
    const miejsce = await pytanie(page).getByRole('button', { name: 'Odrzuć szkic', exact: true }).boundingBox();
    const stuknij = () => page.touchscreen.tap(miejsce.x + miejsce.width / 2, miejsce.y + miejsce.height / 2);
    await odpowiedz(page, 'Zostaw');
    // Pytanie jeszcze nie padło, a lekarz stuka dokładnie tam, gdzie pojawi się „Odrzuć szkic”.
    // Każde następne stuknięcie zaczęte przed końcem sekundy spokoju też nie jest odpowiedzią.
    await page.evaluate(() => sessionStorage.removeItem('vilda:planDraftKept'));
    for (const przerwa of [300, 450, 600, 200]) { await stuknij(); await page.waitForTimeout(przerwa); }
    await expect(pytanie(page)).toBeVisible();
    expect(await pamiec(page)).toEqual(szkic);
    // Stuknięcie w widoczny, czynny przycisk jest odpowiedzią.
    await gotowaOdpowiedz(page);
    await stuknij();
    await expect(pytanie(page)).toHaveCount(0);
    await expect.poll(async () => (await stan(page)).blokada).toBe(false);
  });
});

// Po odświeżeniu plan konta potwierdza się dopiero po odpowiedzi usługi. Lekarz już pisze następnego pacjenta.
async function planCzeka(page) {
  await page.addInitScript(() => {
    let ustaw = window.useFictionalPlan;
    const czeka = dostep => {
      const plan = ustaw(dostep), zwykly = plan.getDisplayState;
      plan.getDisplayState = () => window.__planPotwierdzony ? zwykly() : 'unknown';
      return plan;
    };
    Object.defineProperty(window, 'useFictionalPlan', { configurable: true, get: () => ustaw && czeka, set: funkcja => { ustaw = funkcja; } });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaGrowthMode?.pending() &&
    window.VildaDataImportExport.isMainSessionRestorePending() === false && !window.__vildaPersistRestoring);
}
const potwierdzPlan = (page, plan) => page.evaluate(nazwa => {
  setTimeout(() => { window.__planPotwierdzony = true; window.VildaProAccess.setPlan(nazwa); }, 60);
}, plan);

for (const [opis, pole, poczatek, dalej] of [
  ['nazwisko, Tab i imię ze spacją', '#lastName', ['Pr', 'obna'], ['Tab', 'Anna Maria']],
  ['nazwisko, Tab, imię i Enter', '#lastName', ['Pr', 'obna'], ['Tab', 'Ewa', 'Enter']],
  ['masa, Tab, wzrost i Enter', '#weight', ['31', '.5'], ['Tab', '137', 'Enter']],
]) test(`plan potwierdza się w trakcie pisania (${opis}): okno czeka na przerwę, a szkic i wpis zostają`, async ({ page }) => {
  await szkicZPro(page);
  await planCzeka(page);
  const szkic = await pamiec(page);
  await page.locator(pole).click();
  const pisz = async tekst => { await (['Tab', 'Enter'].includes(tekst) ? page.keyboard.press(tekst, { delay: 60 }) : page.keyboard.type(tekst, { delay: 120 })); };
  await pisz(poczatek[0]);
  await potwierdzPlan(page, 'free');
  await pisz(poczatek[1]);
  for (const tekst of dalej) await pisz(tekst);
  expect(await pamiec(page)).toEqual(szkic);
  const wpis = Object.fromEntries(Object.entries((await stan(page)).pola).filter(([, wartosc]) => wartosc));
  expect(wpis).toEqual(pole === '#weight' ? { weight: '31.5', height: '137' } : { lastName: 'Probna', firstName: dalej[1] });
  // Po przerwie strona pyta i mówi też o świeżym wpisie. Pisanie bez patrzenia na okno niczego nie wybiera.
  await sprawdzPytanie(page, 'z planu PRO');
  await expect(pytanie(page).locator('.vug-body').first()).toContainText('„Odrzuć szkic” usunie je i wszystko, co jest teraz w formularzu.');
  for (const tekst of ['Tab', 'Ewa Maria', 'Tab', '137', 'Enter']) await pisz(tekst);
  await expect(pytanie(page)).toBeVisible();
  await expect(pytanie(page)).toBeFocused();
  expect(await pamiec(page)).toEqual(szkic);
  await odpowiedz(page, 'Zostaw');
  expect(await pamiec(page)).toEqual(szkic);
  expect((await stan(page)).pola).toMatchObject(wpis);
});

// Drugi wariant: po zdjęciu blokady nie ma już żadnego znaku, więc szkic musi zapisać się sam.
for (const [kiedy, przed, po] of [['zaczęty', 'Fikc', 'yjna'], ['skończony', 'Fikcyjna', '']]) {
  test(`pusty szkic z PRO i wpis ${kiedy} przed potwierdzeniem planu: bez pytania, a wpis zapisuje się w Free`, async ({ page }) => {
    const { komunikaty } = await konto(page, 'pro');
    await openAnonymousForm(page);
    // Szkic z PRO ma same ustawienia. Zapisany wprost, bo nietknięty formularz nie zapisuje szkicu.
    await page.evaluate(() => sessionStorage.setItem('vildaMainSessionV1', JSON.stringify({ version: 1, name: '', user: { sex: 'F' }, _vildaGrowthPlan: 'pro' })));
    await planPoOdswiezeniu(page, 'free');
    await planCzeka(page);
    await page.locator('#lastName').click();
    await page.keyboard.type(przed, { delay: 120 });
    await potwierdzPlan(page, 'free');
    if (po) await page.keyboard.type(po, { delay: 120 });
    await expect.poll(async () => (await stan(page)).blokada, { timeout: 20_000 }).toBe(false);
    await bezPytania(page);
    await expect(page.locator('#lastName')).toHaveValue('Fikcyjna');
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaMainSessionV1') || '')).toContain('Fikcyjna');
    expect(JSON.parse((await pamiec(page))[0])._vildaGrowthPlan).toBe('free');
    for (const [id, wartosc] of Object.entries(NOWY)) await page.locator('#' + id).fill(wartosc);
    await page.locator('#weight').blur();
    await page.locator('#saveDataBtnSidebar').click();
    await expect.poll(async () => (await kartoteka(page)).map(karta => karta.snapshots[0].payload.user.firstName).sort(), { timeout: 30_000 }).toEqual(['Antoni', 'Beata', 'Zofia']);
    expect(komunikaty).toEqual([]);
  });
}

for (const [nazwa, adres] of [['DocPro', '/docpro.html'], ['Klirens', '/kalkulator-klirens.html']]) {
  test(`${nazwa} otwarty po zmianie planu: pytanie czeka na odsłonięcie strony, a odrzucenie działa`, async ({ page }) => {
    const { komunikaty } = await konto(page, 'free');
    await wpisz(page);
    await planPoOdswiezeniu(page, 'pro');
    await otworz(page, adres);
    if (nazwa === 'DocPro') {
      const zasloniete = page.locator('#professionalOverlay');
      await expect(zasloniete).toBeVisible();
      await bezPytania(page);
      await zasloniete.getByRole('button', { name: 'Potwierdzam', exact: true }).click();
    }
    await sprawdzPytanie(page, 'z planu bezpłatnego');
    await odpowiedz(page, 'Odrzuć szkic');
    await expect.poll(async () => (await stan(page)).blokada).toBe(false);
    expect(JSON.stringify(await pamiec(page))).not.toMatch(/Testowa|"_vildaGrowthPlan":"free"/);
    await otworz(page, '/index.html');
    await bezPytania(page);
    expect(await stan(page)).toMatchObject({ blokada: false, pola: PUSTE });
    expect(komunikaty).toEqual([]);
  });
}

test('powłoka: pyta tylko widoczny panel, a „Zostaw” obowiązuje we wszystkich panelach i po odświeżeniu', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  await openAnonymousForm(start);
  await wpisz(start);
  await planPoOdswiezeniu(page, 'free');
  await page.reload({ waitUntil: 'load' });
  let ramka = await shellFrame(page);
  await sprawdzPytanie(ramka, 'z planu PRO');
  const szkic = await pamiec(page);
  await odpowiedz(ramka, 'Zostaw');
  for (const klucz of ['klirens', 'docpro', 'start']) await bezPytania(page, await panel(page, klucz));
  await page.reload({ waitUntil: 'load' });
  ramka = await shellFrame(page);
  await bezPytania(page, ramka);
  expect(await pamiec(page)).toEqual(szkic);

  // Zmiana planu daje nowe pytanie, a powrót PRO oddaje szkic.
  await planPoOdswiezeniu(page, 'pro');
  await page.reload({ waitUntil: 'load' });
  ramka = await shellFrame(page);
  await ustawPlanPowloki(page, 'pro');
  await expect.poll(async () => (await stan(ramka).catch(() => ({}))).pola?.lastName, { timeout: 30_000 }).toBe('Testowa');
  await bezPytania(page, ramka);
  expect(komunikaty).toEqual([]);
});

test('powłoka: odpowiedź w innym panelu zamyka pytanie na Starcie, a wpisy w innych kalkulatorach nie znikają bez ostrzeżenia', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  await openAnonymousForm(start);
  await wpisz(start);
  await planPoOdswiezeniu(page, 'free');
  await page.reload({ waitUntil: 'load' });
  let ramka = await shellFrame(page);
  await sprawdzPytanie(ramka, 'z planu PRO');
  const szkic = await pamiec(page);
  // Lekarz nie odpowiada na Starcie, tylko w Klirensie.
  const klirens = await panel(page, 'klirens');
  await sprawdzPytanie(klirens, 'z planu PRO');
  await expect(pytanie(ramka)).toHaveCount(0);
  await odpowiedz(klirens, 'Zostaw');
  await bezPytania(page, ramka = await panel(page, 'start'));

  // Nowe pytanie, gdy w Free wpisano już dane w innych kalkulatorach.
  const steroidy = await panel(page, 'steroidy');
  await steroidy.locator('#weight').fill('44');
  const lab = await panel(page, 'lab');
  await lab.locator('#labSubstance').fill('Prolaktyna');
  await lab.locator('#labSubstanceDropdown [data-id="prolactin"]').click();
  await lab.locator('#labValue').fill('77');
  await page.evaluate(() => sessionStorage.removeItem('vilda:planDraftKept'));
  ramka = await panel(page, 'start');
  await sprawdzPytanie(ramka, 'z planu PRO');
  await expect(pytanie(ramka).locator('.vug-body').first()).toContainText('Usunie też dane wpisane w innych kalkulatorach.');
  await gotowaOdpowiedz(ramka);
  await pytanie(ramka).getByRole('button', { name: 'Odrzuć szkic', exact: true }).click();
  await expect(pytanie(ramka).locator('.vug-err')).toHaveText('W Jednostkach lab. są niezapisane wyniki. Zapisz je lub wyczyść pola badania.');
  await expect(lab.locator('#labValue')).toHaveValue('77');
  await expect(steroidy.locator('#weight')).toHaveValue('44');
  expect(await pamiec(page)).toEqual(szkic);

  await (await panel(page, 'lab')).locator('#labClearBtn').click();
  await expect(lab.locator('#labValue')).toHaveValue('');
  ramka = await panel(page, 'start');
  await odpowiedz(ramka, 'Odrzuć szkic');
  await expect.poll(async () => (await stan(ramka).catch(() => ({}))).blokada, { timeout: 30_000 }).toBe(false);
  await expect.poll(async () => (await shellFrame(page, 'Steroidy')).locator('#weight').inputValue()).toBe('');
  await bezPytania(page, await panel(page, 'start'));
  expect(komunikaty).toEqual([]);
});

// Cukrzyca zapisuje przeliczniki osobno, przy tej samej wizycie co szkic. Po odświeżeniu strony jej panel
// nie jest otwarty, a tabela czeka w pamięci karty przeglądarki.
const PRZELICZNIK = { calcDdi: '40', calcCarbs: '50', calcInsulinDose: '5', calcGlucoseBefore: '120', calcGlucoseAfter: '140' };
const TABELA = '#calcResultsBody', TEZ = 'Usunie też dane wpisane w innych kalkulatorach.';
async function wpiszPrzelicznik(ramka) {
  await ramka.locator('#calculatorLauncherBtn').click();
  await ramka.locator('#calcMealType').selectOption('śniadanie');
  for (const [id, wartosc] of Object.entries(PRZELICZNIK)) await ramka.locator('#' + id).fill(wartosc);
}
async function zapiszPrzelicznik(page) {
  const ramka = await panel(page, 'cukrzyca');
  await wpiszPrzelicznik(ramka);
  await ramka.locator('#calcSaveBtn').click();
  await expect(ramka.locator(TABELA)).toContainText('Śniadanie');
}

test('powłoka: przelicznik zapisany w Cukrzycy nie znika po odświeżeniu bez ostrzeżenia', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  await openAnonymousForm(start);
  await wpisz(start);
  await planPoOdswiezeniu(page, 'free');
  await page.reload({ waitUntil: 'load' });
  let ramka = await shellFrame(page);
  await sprawdzPytanie(ramka, 'z planu PRO');
  await expect(pytanie(ramka).locator('.vug-body').first()).not.toContainText(TEZ);
  // Lekarz nie odpowiada, tylko liczy przelicznik i odświeża stronę na Starcie.
  await zapiszPrzelicznik(page);
  await panel(page, 'start');
  await page.reload({ waitUntil: 'load' });
  ramka = await shellFrame(page);
  await sprawdzPytanie(ramka, 'z planu PRO');
  await expect(page.locator('iframe.app-pane[title="Cukrzyca"]')).toHaveCount(0);
  await expect(pytanie(ramka).locator('.vug-body').first()).toContainText(TEZ);
  await odpowiedz(ramka, 'Zostaw');
  // „Zostaw” nie rusza tabeli. Pola wypełnione w tym panelu też znikną dopiero po ostrzeżeniu.
  let cukrzyca = await panel(page, 'cukrzyca');
  await expect(cukrzyca.locator(TABELA)).toContainText('Śniadanie');
  await wpiszPrzelicznik(cukrzyca);
  ramka = await panel(page, 'start');
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await expect(await sprawdzOkno(ramka, 'wyczyscSzkic')).toContainText(TEZ);
  await odrzuc(ramka, 'wyczyscSzkic');
  await bezStarychDanych(ramka);
  cukrzyca = await panel(page, 'cukrzyca');
  await expect.poll(() => cukrzyca.evaluate(ids => ids.map(id => document.getElementById(id)?.value), Object.keys(PRZELICZNIK)), { timeout: 30_000 }).toEqual(['', '', '', '', '']);
  await expect(cukrzyca.locator(TABELA)).not.toContainText('Śniadanie');
  await bezPytania(page, await panel(page, 'start'));
  expect(komunikaty).toEqual([]);
});

test('powłoka: pusty szkic i przelicznik w Cukrzycy: blokada nie znika sama, a tabela zostaje do odpowiedzi', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'free', { powloka: true });
  await wpisz(start);
  await zapiszPrzelicznik(page);
  // Szkic tej samej wizyty z samymi ustawieniami. Zapisany wprost i poza aplikacją, żeby otwarty formularz
  // nie wpisał do niego danych. Zostaje tylko tabela w Cukrzycy.
  await planPoOdswiezeniu(page, 'pro');
  await page.goto('/robots.txt');
  expect(await page.evaluate(() => {
    const { visit } = JSON.parse(sessionStorage.getItem('vildaMainSessionV1'));
    sessionStorage.setItem('vildaMainSessionV1', JSON.stringify({ version: 1, name: '', user: { sex: 'F' }, visit, _vildaGrowthPlan: 'free' }));
    sessionStorage.removeItem('sharedUserData');
    return visit.visitId;
  })).toBeTruthy();
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  const ramka = await shellFrame(page);
  await ustawPlanPowloki(page, 'pro');
  await expect(pytanie(ramka)).toBeVisible({ timeout: 30_000 });
  await expect(pytanie(ramka).locator('.vug-kicker')).toHaveText('Niezapisany szkic');
  await expect(pytanie(ramka).locator('.vug-body').first()).toHaveText('W kalkulatorach są niezapisane dane. Mogą pochodzić z planu bezpłatnego. ' +
    '„Odrzuć szkic” usunie je i wyczyści formularz. Zapisane karty pacjentów się nie zmienią.');
  await odpowiedz(ramka, 'Zostaw');
  await expect((await panel(page, 'cukrzyca')).locator(TABELA)).toContainText('Śniadanie');
  await page.evaluate(() => sessionStorage.removeItem('vilda:planDraftKept'));
  await odpowiedz(await panel(page, 'start'), 'Odrzuć szkic');
  await expect.poll(async () => (await stan(await shellFrame(page)).catch(() => ({}))).blokada, { timeout: 30_000 }).toBe(false);
  await expect((await panel(page, 'cukrzyca')).locator(TABELA)).not.toContainText('Śniadanie');
  expect(komunikaty).toEqual([]);
});

test('dane gościa po zalogowaniu na konto Free i odświeżeniu nie wchodzą na konto, a okno nie mówi, czyje są', async ({ page }) => {
  const { start, komunikaty } = await gosc(page, 'free');
  await wpisz(start);
  expect(JSON.parse((await pamiec(page))[0])._vildaGrowthPlan).toBe('guest');
  await zaloguj(page, 'free');
  await planPoOdswiezeniu(page, 'free');
  await page.reload({ waitUntil: 'load' });
  const ramka = await shellFrame(page);
  await sprawdzPytanie(ramka, 'sprzed zalogowania');
  const zapisane = await kartoteka(ramka);
  expect(await stan(ramka)).toMatchObject({ blokada: true, pola: PUSTE });
  await odpowiedz(ramka, 'Odrzuć szkic');
  await expect.poll(async () => (await stan(ramka)).blokada).toBe(false);
  expect(JSON.stringify(await pamiec(page))).not.toMatch(/Testowa|guest/);
  expect(await kartoteka(ramka)).toEqual(zapisane);
  await wpisz(ramka, NOWY);
  await expect.poll(() => ramka.evaluate(() => window.VildaDataImportExport.getSaveReadiness())).toEqual({ ready: true, reason: null });
  expect(komunikaty).toEqual([]);
});

test('PRO wygasło przy pustych panelach: blokada znika sama, a wpis z Free zapisuje się bez pytania', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  // Same otwarte panele zapisują wartości domyślne, np. jednostki Klirensu. Narzędzia nie mają własnego
  // odczytu danych, a Cukrzyca, kalkulator GH i Ustawienia same wypełniają niektóre pola.
  for (const klucz of ['steroidy', 'homa', 'lab', 'gh', 'cukrzyca', 'ustawienia', 'docpro', 'klirens', 'start']) {
    const dokument = await panel(page, klucz);
    if (!['docpro', 'klirens', 'start'].includes(klucz)) continue;
    await ustawPlanPowloki(page, 'pro');
    await bezPytania(page, dokument);
    await dokument.evaluate(() => window.vildaPersistFlushNow?.({ force: true }));
  }
  expect((await pamiec(page)).join()).toContain('"_vildaGrowthPlan":"pro"');
  await ustawPlanPowloki(page, 'free');
  const formularz = await shellFrame(page);
  await expect.poll(async () => (await stan(formularz).catch(() => ({}))).blokada, { timeout: 30_000 }).toBe(false);
  // Powłoka i wszystkie otwarte panele, także te ukryte.
  await expect.poll(() => Promise.all(page.frames().map(dokument => dokument.evaluate(() =>
    window.VildaPersistence?.isGrowthSessionBlocked?.() ?? false).catch(() => true))), { timeout: 30_000 }).not.toContain(true);
  await bezPytania(page, formularz);
  // Start otwiera od razu zwykły formularz, bez informacji o danych z PRO.
  await expect(formularz.getByRole('button', { name: 'Otwórz kalkulator podstawowy', exact: true })).toHaveCount(0);
  await wpisz(formularz, NOWY);
  expect(JSON.parse((await pamiec(page))[0])._vildaGrowthPlan).toBe('free');
  await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await kartoteka(formularz)).map(karta => karta.snapshots[0].payload.user.firstName).sort(), { timeout: 30_000 }).toEqual(['Antoni', 'Beata', 'Zofia']);
  await bezPytania(page, formularz);
  expect(komunikaty).toEqual([]);
});

// Zdjęcie pustej blokady odświeża Start. Lekarz ma wtedy na ekranie formularz „Dodaj pacjenta” otwarty z Bazy.
test('PRO wygasło przy wypełnionym „Dodaj pacjenta”: formularz zostaje, a pacjent zapisuje się w Free', async ({ page }) => {
  const { strona: start, komunikaty } = await konto(page, 'pro', { powloka: true });
  await start.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  expect((await pamiec(page)).join()).toContain('"_vildaGrowthPlan":"pro"');
  await otworzBaze(page, start);
  await lista(start).locator('.pt-add').click();
  const formularz = start.locator('#vilda-auth-ui-root .vilda-edit2');
  await formularz.getByPlaceholder('Nazwisko', { exact: true }).fill('Fikcyjna');
  await formularz.getByPlaceholder('Imię', { exact: true }).fill('Zofia');
  await formularz.getByPlaceholder('DD-MM-RRRR').fill('04-05-2017');
  // Ostatni krok to kliknięcie, więc kursor nie stoi już w polu tekstowym.
  await formularz.getByText('dziewczynka', { exact: false }).first().click();
  await start.evaluate(() => { window.__e2eTenSam = true; });
  await ustawPlanPowloki(page, 'free');
  // Po czasie, w którym Start bez tej ochrony wczytywał się od nowa.
  await start.evaluate(() => new Promise(gotowe => { setTimeout(gotowe, 3000); }));
  expect(await start.evaluate(() => window.__e2eTenSam)).toBe(true);
  await expect(formularz.getByPlaceholder('Nazwisko', { exact: true })).toHaveValue('Fikcyjna');
  await formularz.getByRole('button', { name: 'Dodaj pacjenta' }).click();
  await expect.poll(async () => (await kartoteka(await shellFrame(page)).catch(() => [])).length, { timeout: 30_000 }).toBe(3);
  await bezPytania(page, await shellFrame(page));
  expect(komunikaty).toEqual([]);
});
