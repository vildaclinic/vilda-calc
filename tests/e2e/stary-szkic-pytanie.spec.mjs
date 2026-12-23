import { expect, test } from '../support/test-czas.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';
import { gosc, kartoteka, konto, odpowiedz, panel, planPoOdswiezeniu, pytanie, stan, SZKIC, ustawPlanPowloki, wpisz, zaloguj } from '../support/zmiana-planu-okno.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): po otwarciu strony niezapisany szkic z innego
// planu lub sprzed zalogowania pyta sam: „Odrzuć szkic” albo „Zostaw”. Blokada bez żadnych danych
// znika bez pytania. Własne, fikcyjne konto sejfu w efemerycznym profilu; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(240_000);

const NOWY = { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' };
const PUSTE = { lastName: '', firstName: '', age: '', height: '', weight: '' };
const pamiec = strona => strona.evaluate(() => ['vildaMainSessionV1', 'sharedUserData'].map(klucz => sessionStorage.getItem(klucz)));
// Okno nie pokazuje danych osoby i ma dwa przyciski. Bezpieczny ma fokus.
async function sprawdzPytanie(strona, skad) {
  await expect(pytanie(strona)).toBeVisible({ timeout: 30_000 });
  await expect(pytanie(strona).locator('.vug-kicker')).toHaveText('Niezapisany szkic ' + skad);
  await expect(pytanie(strona).getByRole('button').filter({ visible: true })).toHaveText(['Odrzuć szkic', 'Zostaw']);
  await expect(pytanie(strona).getByRole('button', { name: 'Zostaw', exact: true })).toBeFocused();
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
  await expect.poll(async () => (await kartoteka(page)).map(karta => karta.snapshots[0].payload.user.firstName).sort()).toEqual(['Antoni', 'Beata', 'Zofia']);
  expect(JSON.stringify(await kartoteka(page))).not.toContain('Testowa');
  expect(komunikaty).toEqual([]);
});

test.describe('ekran dotykowy', () => {
  test.use({ hasTouch: true });
  test('stuknięcie, które otworzyło okno, nie usuwa szkicu', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await szkicZPro(page);
    await page.reload({ waitUntil: 'load' });
    await expect(pytanie(page)).toBeVisible({ timeout: 30_000 });
    const szkic = await pamiec(page);
    const miejsce = await pytanie(page).getByRole('button', { name: 'Odrzuć szkic', exact: true }).boundingBox();
    const stuknij = () => page.touchscreen.tap(miejsce.x + miejsce.width / 2, miejsce.y + miejsce.height / 2);
    await odpowiedz(page, 'Zostaw');
    // Pytanie jeszcze nie padło, a lekarz stuka dokładnie tam, gdzie pojawi się „Odrzuć szkic”.
    await page.evaluate(() => sessionStorage.removeItem('vilda:planDraftKept'));
    await stuknij();
    await page.waitForTimeout(700);
    await expect(pytanie(page)).toBeVisible();
    expect(await pamiec(page)).toEqual(szkic);
    // Stuknięcie w widoczny przycisk jest odpowiedzią.
    await stuknij();
    await expect(pytanie(page)).toHaveCount(0);
    await expect.poll(async () => (await stan(page)).blokada).toBe(false);
  });
});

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
  // Same otwarte panele zapisują wartości domyślne, np. jednostki Klirensu. Steroidy, Cukrzyca i Ustawienia
  // nie mają własnego odczytu danych, a dwa ostatnie same wypełniają niektóre pola.
  for (const klucz of ['steroidy', 'cukrzyca', 'ustawienia', 'docpro', 'klirens', 'start']) {
    const dokument = await panel(page, klucz);
    if (['steroidy', 'cukrzyca', 'ustawienia'].includes(klucz)) continue;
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
  await expect.poll(async () => (await kartoteka(formularz)).map(karta => karta.snapshots[0].payload.user.firstName).sort()).toEqual(['Antoni', 'Beata', 'Zofia']);
  await bezPytania(page, formularz);
  expect(komunikaty).toEqual([]);
});
