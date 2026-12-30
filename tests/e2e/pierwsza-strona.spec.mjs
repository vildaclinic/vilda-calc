import { expect, test } from '@playwright/test';
import { atrapaSynchronizacji } from '../support/atrapa-synchronizacji.mjs';

// P-PIERWSZA-STRONA: zakładki u góry startu, przykład z trzema zakładkami oraz dokumenty otwierane bez menu aplikacji.
const start = page => page.locator('.vilda-wejscie-start');
const RAMA = 'body > header, .sidebar, #mobileBottomDock, #consent-banner, .site-footer';

test.beforeEach(async ({ page, context }) => {
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(start(page)).toBeVisible();
});

async function otworzDokument(page, odnosnik) {
  const [karta] = await Promise.all([page.context().waitForEvent('page'), odnosnik.click()]);
  await expect(karta.locator('.vilda-dokument-pasek')).toBeVisible();
  return karta;
}
const ramaWidoczna = karta => karta.locator(RAMA).evaluateAll(w => w.filter(x => x.getClientRects().length).map(x => x.id || x.className || x.tagName));

test('przykład: zakładki myszą i klawiaturą, etapy wizyty wybierają zakładkę', async ({ page }) => {
  const zakladka = name => page.getByRole('tab', { name, exact: true });
  await expect(zakladka('Wzrastanie')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await zakladka('Badania').click();
  await expect(page.getByRole('tabpanel')).toContainText('TSH (mIU/l)');
  await page.keyboard.press('ArrowRight');
  await expect(zakladka('Plan opieki')).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('Sprawdź wyniki badań');
  await page.getByRole('button', { name: /^Przed wizytą/ }).click();
  await expect(page.getByRole('tabpanel')).toContainText('132,4 cm');
  await expect(page.getByText('Przykład. Dane fikcyjne.')).toBeVisible();
});

test('zakładki u góry: okna Bezpieczeństwo i Pomoc oraz wejście do narzędzi', async ({ page }) => {
  await page.getByRole('button', { name: 'Bezpieczeństwo', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Bezpieczeństwo' })).toContainText('Gdy włączysz synchronizację');
  await page.keyboard.press('Escape');
  await expect(page.locator('.vilda-wejscie-okno')).toHaveCount(0);
  await expect(start(page), 'Escape zamyka tylko okno').toBeVisible();
  await page.getByRole('button', { name: 'Pomoc', exact: true }).click();
  await page.getByRole('button', { name: /^Nie mogę się zalogować/ }).click();
  await expect(start(page)).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Narzędzia kliniczne', exact: true }).click();
  await expect(start(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(1);
});

for (const [nazwa, rozmiar] of [['komputer', { width: 1366, height: 850 }], ['telefon', { width: 390, height: 844 }]]) {
  test(`${nazwa}: dokumenty ze stopki bez menu aplikacji, „Wróć" zamyka kartę`, async ({ page }) => {
    await page.setViewportSize(rozmiar);
    for (const nazwaOdnosnika of ['Regulamin', 'Prywatność', 'Źródła i metodologia', 'Pomoc']) {
      const karta = await otworzDokument(page, page.locator('.vilda-wejscie-stopka').getByRole('link', { name: nazwaOdnosnika, exact: true }));
      await expect(karta.locator('.main-content').first()).toBeVisible();
      expect(await ramaWidoczna(karta), nazwaOdnosnika).toEqual([]);
      const zamkniecie = karta.waitForEvent('close');
      await karta.getByRole('button', { name: 'Wróć', exact: true }).click().catch(() => {});
      await zamkniecie;
    }
  });
}

test('odnośnik między dokumentami zostaje w prostym widoku i trafia do właściwego miejsca', async ({ page }) => {
  const karta = await otworzDokument(page, page.locator('.vilda-wejscie-stopka').getByRole('link', { name: 'Regulamin', exact: true }));
  await karta.addInitScript(() => window.addEventListener('pagereveal', e => { window.__e2ePrzejscie = !!e.viewTransition; }));
  await karta.locator('main a[href*="o-aplikacji.html#dokument-zrodla"]').first().click();
  await expect(karta).toHaveURL(/o-aplikacji\.html#dokument-zrodla$/);
  await expect(karta.locator('.vilda-dokument-pasek')).toBeVisible();
  await expect(karta.locator('#zrodla')).toBeInViewport();
  expect(await karta.evaluate(() => window.__e2ePrzejscie), 'bez animacji przejścia').toBe(false);
  expect(await ramaWidoczna(karta)).toEqual([]);
});

test('ten sam dokument otwarty zwyczajnie ma menu aplikacji jak dotąd', async ({ page }) => {
  await page.goto('/regulamin.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.sidebar').first()).toBeVisible();
  await expect(page.locator('.vilda-dokument-pasek')).toHaveCount(0);
});

for (const width of [320, 360, 380, 381, 390]) {
  test(`telefon ${width} px: nazwa nie zachodzi na zakładki, nic nie wystaje w bok`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    const wynik = await page.evaluate(() => {
      const zakres = document.createRange(), o = document.querySelector('.vilda-auth-overlay');
      zakres.selectNodeContents(document.querySelector('.vilda-auth-brand-name'));
      return { odstep: document.querySelector('.vilda-wejscie-gorne').getBoundingClientRect().left - zakres.getBoundingClientRect().right, wBok: o.scrollWidth - o.clientWidth };
    });
    expect(wynik.odstep).toBeGreaterThanOrEqual(0);
    expect(wynik.wBok).toBe(0);
  });
}
