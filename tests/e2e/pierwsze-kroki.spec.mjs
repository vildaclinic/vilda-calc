import { expect, test } from '@playwright/test';
import { createFictionalAccount, fixturePreferences, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { planPro } from '../support/nazwa-produktu.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(120_000);
test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
});

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
const pomoc = page => page.locator('[data-ww-help-open]:visible');

async function otworz(page, tytul) {
  // W powłoce to jeden przewodnik nad aktywną ramką, bez wchodzenia do niej.
  const okno = page.locator('#ww-guide');
  await expect(pomoc(page)).toHaveAccessibleName('Pomoc');
  await pomoc(page).click();
  await expect(okno).toBeVisible();
  await expect(okno).toHaveAccessibleName('Pierwsze kroki');
  await expect(okno.getByRole('heading', { name: tytul, exact: true })).toBeVisible();
  await expect(przycisk(okno, 'Pomiń przewodnik')).toBeVisible();
  await expect(przycisk(okno, 'Wstecz')).toBeHidden();
  return okno;
}

async function krok(okno, etykieta, tytul) {
  await expect(okno.locator('[aria-current="step"]')).toHaveAccessibleName(etykieta);
  await expect(okno.getByRole('heading', { name: tytul, exact: true })).toBeVisible();
}

async function gosc(page, shell) {
  await fixturePreferences(page, { pro: false });
  await page.goto(shell ? '/app.html#/start' : '/index.html');
  await expect(przycisk(page, 'Korzystaj bez logowania')).toBeVisible();
  await expect(pomoc(page)).toHaveCount(0);
  await przycisk(page, 'Korzystaj bez logowania').click();
  const start = shell ? await shellFrame(page) : page;
  await start.waitForFunction(() => window.VildaGuestMode === true && window.VildaGrowthMode?.free()
    && !window.__vildaPersistRestoring && window.VildaDataImportExport
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused() && !window.VildaPersistence.isAutosaveSuppressed());
  return start;
}

for (const shell of [true, false]) {
  test.describe(shell ? 'Pomoc w powłoce' : 'Pomoc na samodzielnych stronach', () => {
    test('gość przechodzi przez kroki bez utraty pomiaru, Esc oddaje fokus', async ({ page }) => {
      const start = await gosc(page, shell);
      await start.locator('#weight').fill('47');
      const okno = await otworz(page, 'Zacznij bez konta');
      await expect(okno).toContainText('Nie wpisuj imienia ani nazwiska');
      await przycisk(okno, 'Dalej').click();
      await krok(okno, 'Krok 2 z 3. Wyniki', 'Sprawdź wyniki');
      await expect(okno).toContainText('Centyle i BMI');
      await przycisk(okno, 'Dalej').click();
      await krok(okno, 'Krok 3 z 3. Koniec', 'Wyczyść formularz');
      await expect(okno).toContainText('Wyczyść wszystkie pola');
      await page.keyboard.press('Escape');
      await expect(okno).toBeHidden();
      await expect(pomoc(page)).toBeFocused();
      await expect(start.locator('#weight')).toHaveValue('47');
      await otworz(page, 'Zacznij bez konta');
      await przycisk(okno, 'Pomiń przewodnik').click();
      await expect(okno).toBeHidden();
      await expect(start.locator('#weight')).toHaveValue('47');
    });

    test('konto bez PRO otrzymuje instrukcję lokalnego zapisu i otwierania karty', async ({ page }) => {
      const start = await createFictionalAccount(page, { shell, pro: false, waitForAccountReadyBeforeReload: true });
      await start.locator('#height').fill('161');
      const okno = await otworz(page, 'Zacznij od pomiarów');
      await przycisk(okno, 'Krok 3 z 3. Powrót').click();
      await krok(okno, 'Krok 3 z 3. Powrót', 'Otwórz zapisaną kartę');
      await expect(okno).toContainText('Baza pacjentów');
      await expect(okno).toContainText('Kopie zapasowe pacjentów');
      await przycisk(okno, 'Wstecz').click();
      await krok(okno, 'Krok 2 z 3. Zapis', 'Zapisz dane pacjenta');
      await expect(okno).toContainText('Zapis w tej przeglądarce');
      await expect(okno).toContainText('W menu po lewej');
      await page.setViewportSize({width: 820, height: 900});
      await expect(okno).toContainText('Otwórz menu w lewym górnym rogu');
      await krok(okno, 'Krok 2 z 3. Zapis', 'Zapisz dane pacjenta');
      await przycisk(okno, 'Zamknij pomoc').click();
      await expect(okno).toBeHidden();
      await expect(start.locator('#height')).toHaveValue('161');
    });

    test('PRO przechodzi od Gabinetu do osobnej pomocy w zatwierdzonym DocPro', async ({ page }) => {
      const start = await createFictionalAccount(page, { shell, waitForAccountReadyBeforeReload: true });
      const gabinet = start.locator('#vhomeGabinetStart [data-entry="office"]');
      await expect(gabinet).toBeVisible();
      const okno = await otworz(page, 'Zacznij od pacjenta');
      await expect(okno).toContainText('Dodaj pacjenta');
      await przycisk(okno, 'Dalej').click();
      await krok(okno, 'Krok 2 z 3. Wizyta', 'Zapisz przebieg wizyty');
      await expect(okno).toContainText('W nagłówku karty');
      await expect(okno).toContainText('Zapisz zmiany');
      await przycisk(okno, 'Dalej').click();
      await krok(okno, 'Krok 3 z 3. Kontrola', 'Przygotuj się do kontroli');
      await expect(okno).toContainText('Historia wizyt');
      await expect(okno).toContainText('Rozpocznij nową wizytę');
      await przycisk(okno, 'Gotowe').click();
      await expect(okno).toBeHidden();
      await expect(gabinet).toBeVisible();

      if (shell) {
        const menu = await visibleChromeMenu(page);
        await menu.getByRole('link', { name: 'DocPro', exact: true }).click();
        await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
      } else {
        await page.goto('/docpro.html');
      }
      const doc = shell ? await shellFrame(page, 'DocPro') : page;
      await useSavedFixturePlan(doc);
      await expect(doc.locator('#professionalConfirmBtn')).toBeVisible();
      await expect(doc.locator('#professionalConfirmBtn')).toHaveAccessibleName('Potwierdzam');
      await expect(pomoc(page)).toHaveCount(0);
      await doc.locator('#professionalConfirmBtn').click();
      await expect(doc.locator('#professionalOverlay')).toBeHidden();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const przewodnik = await otworz(page, 'Poznaj DocPro');
        const instrukcjaZapisuLubFormularza = /zapis|wizyt|formularz|kart[ęay] pacjenta|nazwisk/iu;
        await krok(przewodnik, 'Krok 1 z 3. Moduł', 'Poznaj DocPro');
        await expect(przewodnik).toContainText(planPro);
        await expect(przewodnik).toContainText('Na ekranie Start wybierz Gabinet');
        await expect(przewodnik).not.toContainText(instrukcjaZapisuLubFormularza);
        await przycisk(przewodnik, 'Dalej').click();
        await krok(przewodnik, 'Krok 2 z 3. Wiedza', 'Sprawdź znaczenie skrótu');
        await expect(przewodnik).toContainText('Słownik pojęć');
        await expect(przewodnik).toContainText('pTNM');
        await expect(przewodnik).not.toContainText(instrukcjaZapisuLubFormularza);
        await przycisk(przewodnik, 'Dalej').click();
        await krok(przewodnik, 'Krok 3 z 3. Obliczenia', 'Wypróbuj kalkulator');
        await expect(przewodnik).toContainText('Kalkulator Z‑score');
        await expect(przewodnik).toContainText('Przykładowy plik OLAF (XLSX)');
        await expect(przewodnik).not.toContainText(instrukcjaZapisuLubFormularza);
        await przycisk(przewodnik, 'Gotowe').click();
        await expect(przewodnik).toBeHidden();
        await expect(pomoc(page)).toBeFocused();
      }
      await expect(doc.locator('#professionalOverlay')).toBeHidden();
      await expect(doc.locator('#toggleThyroidCancerKids')).toBeVisible();
      await expect(doc.locator('#toggleZscore')).toBeVisible();
    });
  });
}

test('okno bezpieczeństwa ma pierwszeństwo przed Pomocą w powłoce', async ({ page }) => {
  const start = await gosc(page, true);
  await expect(pomoc(page)).toBeVisible();
  await start.evaluate(() => window.VildaDataSafety.open());
  const ochrona = start.getByRole('dialog', { name: 'Jak chronimy dane' });
  await expect(ochrona).toBeVisible();
  await expect(pomoc(page)).toHaveCount(0);
  await start.evaluate(() => window.VildaDataSafety.close());

  const okno = await otworz(page, 'Zacznij bez konta');
  await start.evaluate(() => window.VildaDataSafety.open());
  await expect(okno).toBeHidden();
  await expect(ochrona).toBeVisible();
  await start.evaluate(() => window.VildaDataSafety.close());
  await expect(pomoc(page)).toBeVisible();
});
