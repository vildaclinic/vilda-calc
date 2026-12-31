import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

async function otworz(page, hash = '') {
  await page.addInitScript(() => localStorage.setItem('analyticsConsent', 'denied'));
  await page.route('https://**/*', route => route.abort());
  await page.goto('/o-aplikacji.html' + hash);
  await page.evaluate(async () => { await document.fonts.ready; });
  return page.locator('main');
}

// Sam dokument może się mieścić, choć długa pozycja bibliografii jest obcięta w karcie.
async function bezPrzepelnienia(main) {
  await expect.poll(() => main.evaluate(element => {
    const wezly = [document.documentElement, element, ...element.querySelectorAll(
      '[role="tabpanel"], #about-values, #about-restrictions, #sourceList, #sourceList > li',
    )];
    return wezly.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.id || el.tagName, el.value, el.clientWidth, el.scrollWidth]);
  }), { message: 'Treść mieści się w oknie i w kontenerach bez przewijania w poziomie' }).toEqual([]);
}

async function pelnaBibliografia(main) {
  await expect(main.locator('#about-all')).toHaveAttribute('aria-expanded', 'true');
  const pozycje = main.locator('#sourceList > li');
  const razem = await pozycje.count();
  expect(razem).toBeGreaterThanOrEqual(35);
  await expect(main.locator('#sourceList > li:visible')).toHaveCount(razem);
  await expect(main.locator('#about-found')).toContainText(String(razem));
  await bezPrzepelnienia(main);
}

test.describe('O aplikacji · 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 }, screen: { width: 1440, height: 900 } });

  test('wejście bez menu rozwija źródła i zastrzeżenia również po ponownym użyciu linku', async ({ page }) => {
    const main = await otworz(page, '#dokument-zrodla');
    const powrot = page.locator('.vilda-dokument-pasek').getByRole('button', { name: 'Wróć' });
    await expect(powrot).toBeInViewport();
    await expect(page.locator('.sidebar:visible, #mobileBottomDock:visible')).toHaveCount(0);
    await pelnaBibliografia(main);
    await expect(main.locator('#zrodla')).toBeInViewport();
    await main.locator('#about-all').click();
    await expect(main.locator('#sourceList')).toBeHidden();
    await main.locator('.secondary').click();
    await expect(page).toHaveURL(/#dokument-zrodla$/);
    await pelnaBibliografia(main);
    await expect(main.locator('#zrodla')).toBeInViewport();
    await main.getByRole('link', { name: 'Przeznaczenie i zastrzeżenia', exact: true }).click();
    await expect(page).toHaveURL(/#dokument-zastrzezenie$/);
    await expect(main.locator('#about-restrictions')).toHaveJSProperty('open', true);
    await page.goto('/o-aplikacji.html#dokument-rozwoj');
    await expect(main.locator('#rozwoj')).toHaveJSProperty('open', true);
    await expect(main.locator('#rozwoj')).toBeInViewport();
    await expect(powrot).toBeInViewport();
    await bezPrzepelnienia(main);
  });

  test('link z regulaminu otwiera źródła, filtry można łączyć i wyczyścić', async ({ page }) => {
    const main = await otworz(page, '#zrodla');
    await expect(main.locator('#zrodla h2')).toBeInViewport();
    await pelnaBibliografia(main);
    const wyniki = main.locator('#sourceList > li:visible');
    const szukaj = main.locator('#about-q');
    const temat = main.locator('#about-theme');
    await szukaj.fill('Zemel');
    await expect(wyniki).toHaveCount(1);
    await expect(wyniki).toContainText('Zemel');
    await temat.selectOption({ label: 'Badania i nerki' });
    await expect(wyniki).toHaveCount(0);
    await expect(main.locator('#about-none')).toBeVisible();
    await expect(main.locator('#about-found')).toContainText('0 z ');
    await szukaj.fill('eGFR');
    await expect(wyniki).toHaveCount(1);
    await expect(wyniki).toContainText('KDIGO');
    await expect(main.locator('#about-none')).toBeHidden();
    await main.locator('#about-reset').click();
    await expect(szukaj).toBeFocused();
    await expect(szukaj).toHaveValue('');
    await expect(temat).toHaveValue('0');
    await pelnaBibliografia(main);
    await main.locator('#about-all').click();
    await expect(main.locator('#about-all')).toHaveAttribute('aria-expanded', 'false');
    await expect(wyniki).toHaveCount(0);
    await main.locator('#about-all').click();
    await pelnaBibliografia(main);
  });
});
