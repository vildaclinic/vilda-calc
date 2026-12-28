// „Dawka GH / IGF-1” w menu „Narzędzia kliniczne” → „Pozostałe kalkulatory” (kalkulator-gh.html, P-GH-DO-KARTY etap 5b,
// decyzje właściciela 5B 1–3 z 2026-12-22, plansze 5B-2–5B-5). Kalkulator dawki bez pacjenta: nie bierze danych z otwartej
// karty, niczego nie zapisuje, a wpisane wartości zostają po przejściu na inny ekran i znikają po „Wyczyść pola”, po
// otwarciu, zmianie i zamknięciu karty pacjenta. Konto bez planu PRO widzi kartę planu, a pola kalkulatora nie powstają.
// Wszystkie osoby są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, createFictionalVault, fictionalPatient, fixturePreferences, shellFrame } from '../support/centile-live-fixture.mjs';
import { openMenuPatient, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { blokujSiec, czysty, linia, pole, wpisz } from '../support/kalkulator-gh.mjs';
import { planPro } from '../support/nazwa-produktu.mjs';

// Krok, który nie może się wykonać, pada po 30 s w swoim miejscu, a nie po limicie całego testu.
test.use({ serviceWorkers: 'block', actionTimeout: 30_000, contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-22T10:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Dawka GH / IGF-1';
const ZALECENIA = '1. Omnitrope - 1 mg na dobę w codziennych wstrzyknięciach podskórnych.\n'
  + '2. Aktualna dawka hormonu wzrostu to 0,025 mg/kg/d (0,174 mg/kg/tydz)\n'
  + '3. Wydano lek na 90 dni (9 wkładów preparatu Omnitrope a 10 mg)\n'
  + '4. Kontrola za 3 miesiące w dniu 22.03.2027 r.';

async function przygotuj(page) {
  await blokujSiec(page);
  await page.addInitScript(() => {
    window.__schowek = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: text => { window.__schowek.push(String(text)); return Promise.resolve(); } } });
  });
}
const PANEL = `iframe.app-pane[title="${TYTUL}"]`;
async function wybierzZMenu(page) {
  const menu = await visibleChromeMenu(page), grupa = menu.locator('.chrome-menu-calculators-toggle');
  if (await grupa.getAttribute('aria-expanded') !== 'true') await grupa.click();
  await menu.locator('a[href="kalkulator-gh.html"]').click();
  await expect(page.locator(PANEL)).toBeVisible();
}
async function zMenu(page) {
  await wybierzZMenu(page);
  return shellFrame(page, TYTUL);
}
async function ekran(page, klucz) {
  const tytul = await page.evaluate(key => {
    if (key === 'start') window.VildaShell.openStart(); else window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, klucz);
  await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
  return shellFrame(page, tytul);
}
// Wszystko, co kalkulator mógłby zapisać: rekordy i wizyty pacjentów, Terminarz oraz pamięć strony.
const zapisane = (start, ids) => start.evaluate(async lista => {
  const V = window.VildaVault, pacjenci = [];
  for (const id of lista) pacjenci.push([await V.getPatient(id), await V.getPatientVisits(id), await V.listPatientNotesForPatient(id)]);
  // Po powrocie na swój ekran Start zapisuje sesję od nowa, także gdy kalkulatora nikt nie otwierał: nowy czas, nowy losowy
  // numer kopii szkicu i „restored” zamiast „loaded” przy pustej ocenie pokwitania w kluczu obliczeń. Reszta ma być ta sama.
  const sesja = structuredClone(window.VildaPersistence.readMainSession()), wzrastanie = sesja.advanced.data;
  delete sesja.timestampISO;
  delete sesja._vildaVisitDraft.copy;
  wzrastanie.calculationFingerprint = wzrastanie.calculationFingerprint
    .replace(/("assessmentContext":\{"status":"absent","assessment":null,"legacy":null,"mode":)"(?:loaded|restored)"/, '$1"…"');
  return { pacjenci, sesja, klucze: Object.keys(localStorage).sort() };
}, Object.values(ids));
// Klucze pamięci strony i karty przeglądarki, w których jest wpisana masa 40,2 kg.
const zWpisanaMasa = page => page.evaluate(() => [localStorage, sessionStorage]
  .flatMap(pamiec => Object.entries(pamiec)).filter(([, wartosc]) => /40[.,]2/.test(wartosc)).map(([klucz]) => klucz));

test('Pozycja w menu: obliczenie bez danych otwartego pacjenta, zalecenia, nic nie zapisane; zmiana karty czyści pola', async ({ page }) => {
  await przygotuj(page);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient({ firstName: 'Dawka-A', weight: 46 }), b: fictionalPatient({ firstName: 'Dawka-B', weight: 38 }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');

  const menu = await visibleChromeMenu(page);
  await menu.locator('.chrome-menu-calculators-toggle').click();
  await expect(menu.locator('.chrome-menu-calculators li a')).toHaveText([TYTUL, 'HOMA-IR', 'Klirens', 'Steroidy']);
  const panel = await zMenu(page);
  await expect(panel.locator('h1:visible')).toHaveText('Kalkulator dawki GH / IGF-1');
  await expect(panel.locator('.gh-kalk-head p')).toHaveText('Nie bierze danych z karty pacjenta i niczego w niej nie zapisuje.');
  await czysty(panel);
  const przed = await zapisane(start, ids);

  await wpisz(panel, 'masa', '40,2');
  await expect(pole(panel, 'podawana')).toHaveValue('1,0');
  await expect(linia(panel)).toHaveText('= 0,174 mg/kg/tydz (0,52 IU/kg/tydz) · 7 mg/tydz');
  await expect(panel.locator('#ghKalkulator .vpt-gw-supply')).toHaveText('≈ 90 mg → wkładów: 9; opakowań: 2 (po 5 wkładów)');
  await expect(panel.locator('#ghKalkulator .vpt-gw-control')).toHaveText('Proponowana data kontroli: 22.03.2027');
  await expect(panel.locator('#ghKalkulator .vpt-gw-last-point'), 'bez pacjenta nie ma ostatniego punktu').toHaveCount(0);
  await expect(panel.getByRole('button', { name: /Zaplanuj/ })).toHaveCount(0);
  await pole(panel, 'kopiuj').click();
  await expect(panel.locator('#ghKalkulator .vpt-gw-status')).toHaveText('Zalecenia zostały skopiowane do schowka.');
  expect(await panel.evaluate(() => window.__schowek)).toEqual([ZALECENIA]);
  await wpisz(panel, 'podawana', '1,4');
  await expect(pole(panel, 'kg')).toHaveValue('0,035');
  expect(await zWpisanaMasa(page)).toEqual([]);

  // Inny ekran i powrót: wartości zostają, a w wizycie i w pamięci strony nic nie przybyło.
  await ekran(page, 'homa');
  await ekran(page, 'start');
  const powrot = await zMenu(page);
  await expect(pole(powrot, 'masa')).toHaveValue('40,2');
  await expect(pole(powrot, 'podawana')).toHaveValue('1,4');
  expect(await zapisane(start, ids)).toEqual(przed);
  expect(await zWpisanaMasa(page)).toEqual([]);

  // Karta innego pacjenta: pola od nowa, bez masy żadnego z pacjentów.
  await ekran(page, 'start');
  await openPatientOverview(start, ids.b);
  const inny = await zMenu(page);
  await czysty(inny);
  await wpisz(inny, 'masa', '32');
  await expect(pole(inny, 'podawana')).toHaveValue('0,8');

  // Zamknięcie karty też czyści.
  await openMenuPatient(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await start.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zamknij kartę pacjenta', exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await czysty(await zMenu(page));
});

test('Bez karty pacjenta: „Wyczyść pola” i „Wyczyść” w menu; nowy pomiar bez karty czyści obliczenie', async ({ page }) => {
  await przygotuj(page);
  const { frame: start } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const homa = await ekran(page, 'homa');
  await homa.locator('#glucose').fill('98');
  const panel = await zMenu(page);
  await wpisz(panel, 'masa', '33');
  await wpisz(panel, 'podawana', '1,2');
  // Masa zmieniona po wpisaniu dawki: mg zostają, linia mówi, dla jakiej masy je ustalono.
  await wpisz(panel, 'masa', '40,2');
  await expect(pole(panel, 'podawana')).toHaveValue('1,2');
  await expect(panel.locator('#ghKalkulator')).toContainText('Dawka 1,2 mg/d była ustalona dla masy 33 kg. Jeśli liczysz dla innego pacjenta, kliknij „Wyczyść pola”.');
  await panel.getByRole('button', { name: 'Wyczyść pola' }).click();
  await expect(pole(panel, 'masa')).toBeFocused();
  await czysty(panel);
  // „Wyczyść pola” dotyczy tylko tego kalkulatora.
  await expect((await ekran(page, 'homa')).locator('#glucose')).toHaveValue('98');
  await zMenu(page);

  await wpisz(panel, 'masa', '40,2');
  const wyczysc = (await visibleChromeMenu(page)).locator('[data-menu-clear]');
  await expect(wyczysc).toHaveAttribute('data-clear-mode', 'local');
  await expect(wyczysc).toHaveAttribute('data-clear-key', 'ghKalkWyczysc');
  const pytanie = page.waitForEvent('dialog').then(async okno => { const tekst = okno.message(); await okno.accept(); return tekst; });
  await wyczysc.click();
  expect(await pytanie).toContain('kalkulatora dawki GH / IGF-1');
  await czysty(panel);

  await wpisz(panel, 'masa', '40,2');
  await ekran(page, 'start');
  await startAnonymousMeasurement(start);
  await czysty(await zMenu(page));
});

test('Plan PRO: konto bez planu widzi kartę planu bez pól; potwierdzenie, odnowienie i utrata planu bez przeładowania', async ({ page }) => {
  await przygotuj(page);
  await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: false });
  // Pozycję w menu widzi każde konto.
  const panel = await zMenu(page);
  const karta = panel.locator('#ghKalkPlan');
  await expect(karta).toBeVisible();
  await expect(panel.locator('h1:visible')).toHaveText(`Kalkulator dawki GH / IGF-1 wymaga planu ${planPro}`);
  await expect(karta).toContainText(`Dawka hormonu wzrostu i IGF-1, liczba wkładów i opakowań oraz zalecenia do skopiowania dostępne są w planie ${planPro}.`);
  await expect(karta.getByRole('link', { name: `Odblokuj ${planPro}` })).toHaveAttribute('href', 'subskrypcja.html');
  await expect(karta).toContainText('Pierwszy miesiąc bezpłatnie — bez karty kredytowej');
  await expect(panel.locator('#ghKalkKarta')).toBeHidden();
  await expect(panel.locator('#ghKalkulator [data-gw]')).toHaveCount(0);

  // Plan potwierdza powłoka; kalkulator pyta ją, nie własne konto.
  const stan = async (dostep, odnowienie, zdarzenie) => page.evaluate(([dostep, odnowienie, zdarzenie]) => {
    Object.assign(window.VildaProAccess, { hasAccess: () => dostep, isRenewing: () => odnowienie,
      getDisplayState: () => dostep ? 'pro' : odnowienie ? 'unknown' : 'free' });
    document.dispatchEvent(new CustomEvent(zdarzenie));
  }, [dostep, odnowienie, zdarzenie]);
  await stan(true, false, 'vildaProAccessChanged');
  await czysty(panel);
  await expect(karta).toBeHidden();
  await wpisz(panel, 'masa', '40,2');
  await wpisz(panel, 'podawana', '1,4');
  // Odnowienie w trakcie pisania: pole, fokus i wpis zostają.
  await pole(panel, 'podawana').click();
  await stan(false, true, 'vildaProRenewalChanged');
  await expect(pole(panel, 'podawana')).toBeFocused();
  await pole(panel, 'podawana').fill('1,2');
  await stan(true, false, 'vildaProRenewalChanged');
  await expect(pole(panel, 'podawana')).toBeFocused();
  await expect(pole(panel, 'kg')).toHaveValue('0,030');
  // Utrata planu usuwa pola razem z wartościami.
  await stan(false, false, 'vildaProAccessChanged');
  await expect(karta).toBeVisible();
  await expect(panel.locator('#ghKalkulator [data-gw]')).toHaveCount(0);
  await stan(true, false, 'vildaProAccessChanged');
  await czysty(panel);
  // Plany otwierają się w całym oknie, nie w panelu.
  await stan(false, false, 'vildaProAccessChanged');
  await karta.getByRole('link', { name: `Odblokuj ${planPro}` }).click();
  await page.waitForURL(/\/subskrypcja\.html$/);
});

// Strona błędu przeglądarki w panelu jest dla powłoki obcym oknem; nie może zatrzymać lekarza na tym ekranie.
test('Kalkulator, który się nie wczytał (brak sieci), nie blokuje powrotu do wizyty', async ({ page }) => {
  await przygotuj(page);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient({ firstName: 'Dawka-A', weight: 46 }), b: fictionalPatient({ firstName: 'Dawka-B', weight: 38 }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.locator('#weight').fill('47.5');
  await page.route('**/kalkulator-gh.html*', route => route.abort());
  await wybierzZMenu(page);
  const ponow = page.getByRole('button', { name: 'Spróbuj ponownie', exact: true });
  // Powłoka czeka na panel ok. 10 s, zanim pokaże komunikat.
  await expect(ponow).toBeVisible({ timeout: 30_000 });
  // DocPro i Klirens powłoka otwiera przy karcie pacjenta po pytaniu o dane bieżącego ekranu.
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').first().click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await wybierzZMenu(page);
  await expect(ponow).toBeVisible({ timeout: 30_000 });
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(page.locator(PANEL)).toBeHidden();
  await expect(start.locator('#weight')).toHaveValue('47.5');
  // Po powrocie sieci kalkulator otwiera się z tego samego miejsca.
  await page.unroute('**/kalkulator-gh.html*');
  await wybierzZMenu(page);
  await ponow.click();
  await czysty(page.frameLocator(PANEL));
});

test('Gość w aplikacji widzi od razu kartę planu PRO', async ({ page }) => {
  await przygotuj(page);
  await fixturePreferences(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).first().click();
  const wGoscia = strona => strona.waitForFunction(() => window.VildaGuestMode === true && !document.documentElement.classList.contains('vilda-auth-locked'));
  await wGoscia(page);
  // Panel Startu pyta o to samo w swoim oknie.
  const start = await shellFrame(page);
  await start.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await wGoscia(start);
  await wybierzZMenu(page);
  // Panel gościa nie wczytuje sejfu, więc nie ma na co czekać poza samą stroną.
  const panel = page.frameLocator(PANEL);
  await expect(panel.locator('#ghKalkPlan')).toBeVisible();
  await expect(panel.locator('#ghKalkWczytywanie')).toBeHidden();
  await expect(panel.locator('#ghKalkulator [data-gw]')).toHaveCount(0);
});

test('Strona otwarta osobno: gość widzi kartę planu PRO, a konto z planem kalkulator', async ({ page }) => {
  await przygotuj(page);
  await page.goto('/kalkulator-gh.html');
  await expect(page.locator('#ghKalkPlan')).toBeVisible();
  await expect(page.locator('#ghKalkulator [data-gw]')).toHaveCount(0);
  await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true });
  await page.goto('/kalkulator-gh.html');
  await czysty(page);
  await wpisz(page, 'masa', '40,2');
  await expect(pole(page, 'podawana')).toHaveValue('1,0');
});
