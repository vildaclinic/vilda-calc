import { devices, expect, test } from '@playwright/test';
import { nazwa } from '../support/nazwa-produktu.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

const biuro = 'biuro@vildaclinic.pl';
const inspektor = 'szymanski@stlegal.pl';
const sprawy = [
  ['general', biuro, nazwa + ' – pytanie o aplikację'],
  ['tech', biuro, nazwa + ' – problem techniczny'],
  ['clinic', biuro, nazwa + ' – uwaga merytoryczna'],
  ['idea', biuro, nazwa + ' – pomysł na rozwój'],
  ['partner', biuro, nazwa + ' – propozycja współpracy'],
  ['privacy', inspektor, nazwa + ' – ochrona danych osobowych'],
  ['security', biuro, '[BEZPIECZEŃSTWO vilda-calc]'],
  ['formal', 'kontakt@vildaclinic.pl', nazwa + ' – reklamacje i rozliczenia'],
];

async function otworz(page, hash = '') {
  await page.addInitScript(() => {
    localStorage.setItem('analyticsConsent', 'denied');
    window.skopiowano = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async tekst => { window.skopiowano.push(tekst); } },
    });
  });
  await page.route('https://**/*', route => route.abort());
  await page.goto('/kontakt.html' + hash);
  const main = page.locator('#contact-page');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Kontakt z zespołem');
  await page.evaluate(async () => { await document.fonts.ready; });
  await expect(main).toContainText('Nie przesyłaj danych pacjentów');
  await expect(main.locator('form, textarea, #name, #fullName, #weight, #height')).toHaveCount(0);
  return main;
}

async function bezPrzepelnienia(page) {
  await expect.poll(() => page.evaluate(() => {
    const elementy = document.querySelectorAll('html, #contact-page, details[open], dialog[open], #recipient, #subject');
    return [...elementy].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.id || el.tagName, el.scrollWidth, el.clientWidth]);
  })).toEqual([]);
}

for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
  test.describe(`Kontakt · ${width} px`, () => {
    test.use({
      viewport: { width, height }, screen: { width, height },
      ...(width < 992 ? { isMobile: true, hasTouch: true, userAgent: devices['iPhone 15 Pro'].userAgent } : {}),
    });

    test('każda sprawa przekazuje do poczty wyłącznie adresata i właściwy temat', async ({ page }) => {
      const main = await otworz(page);
      await expect(page.locator(width < 992 ? '#mobileBottomDock' : '.sidebar')).toBeVisible();
      await expect(main.locator('a[href^="https://vildaclinic.pl"]')).toHaveAttribute('rel', /noopener/);
      await bezPrzepelnienia(page);
      const podglad = page.locator('#draft');
      for (const [sprawa, adres, temat] of sprawy) {
        const przycisk = main.locator(`[data-draft="${sprawa}"]`);
        const sekcja = main.locator('details').filter({ has: page.locator(`[data-draft="${sprawa}"]`) });
        if (await sekcja.count()) {
          await sekcja.locator('summary').click();
          await expect(main.locator('details[open]')).toHaveCount(1);
        }
        await przycisk.click();
        await expect(podglad).toBeVisible();
        await expect(podglad.locator('#recipient')).toHaveText(adres);
        await expect(podglad.locator('#subject')).toHaveText(temat);
        await expect(podglad.locator('#advice')).not.toBeEmpty();
        await expect(podglad.locator('.warn')).toContainText('danych pacjentów');
        // Sprawdzamy adres bez uruchamiania programu pocztowego. Zakazane są m.in. body, cc i bcc.
        const link = podglad.locator('a.primary[href^="mailto:"]');
        await expect(link).toBeVisible();
        const url = new URL(await link.getAttribute('href'));
        expect(decodeURIComponent(url.pathname)).toBe(adres);
        expect([...url.searchParams]).toEqual([['subject', temat]]);
        expect(url.hash).toBe('');
        await bezPrzepelnienia(page);
        await podglad.locator('.x').click();
        await expect(podglad).toBeHidden();
        await expect(przycisk).toBeFocused();
      }
    });

    test('przed logowaniem działa kopiowanie i ręczne zaznaczenie po odmowie schowka', async ({ page }) => {
      const main = await otworz(page, '#dokument');
      const powrot = page.locator('.vilda-dokument-pasek').getByRole('button', { name: 'Wróć' });
      await expect(powrot).toBeInViewport();
      await expect(page.locator('.sidebar:visible, #mobileBottomDock:visible')).toHaveCount(0);
      await main.locator(`[data-copy="${biuro}"]`).click();
      await main.locator('details').filter({ hasText: 'Ochrona danych osobowych' }).locator('summary').press('Enter');
      const przycisk = main.locator('[data-draft="privacy"]');
      await przycisk.press('Enter');
      const podglad = page.locator('#draft');
      await podglad.locator(`[data-copy="${inspektor}"]`).click();
      await expect.poll(() => page.evaluate(() => window.skopiowano)).toEqual([biuro, inspektor]);

      await page.evaluate(() => {
        navigator.clipboard.writeText = async () => { throw new DOMException('Odmowa', 'NotAllowedError'); };
      });
      await podglad.getByRole('button', { name: 'Kopiuj temat' }).click();
      const pole = page.locator('#manual #copytext');
      await expect(pole).toBeVisible();
      await expect(pole).toHaveValue(nazwa + ' – ochrona danych osobowych');
      await expect(pole).toHaveJSProperty('readOnly', true);
      expect(await pole.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([0, (await pole.inputValue()).length]);
      await bezPrzepelnienia(page);
      await page.keyboard.press('Escape');
      await expect(pole).toBeHidden();
      await expect(podglad).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(przycisk).toBeFocused();
      await expect(powrot).toBeInViewport();
      await expect(page).toHaveURL(/kontakt\.html#dokument$/);
    });
  });
}

test('dokument na tablecie zachowuje przyciski obok siebie i dostęp do powrotu', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 870 });
  const main = await otworz(page, '#dokument');
  const akcje = main.locator('.actions button');
  await expect(akcje).toHaveCount(2);
  for (const width of [681, 720, 760]) {
    await page.setViewportSize({ width, height: 870 });
    const [napisz, kopiuj] = await akcje.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    expect(Math.abs(napisz - kopiuj)).toBeLessThan(1);
    await bezPrzepelnienia(page);
  }
  await main.locator('#reklamacje summary').click();
  await expect(main.locator('#operator-address')).toBeInViewport();
  await expect(page.locator('.vilda-dokument-pasek').getByRole('button', { name: 'Wróć' })).toBeInViewport();
});

test('karty reagują na zmianę kontrastu, szkła i tła bez przeładowania', async ({ page }) => {
  const main = await otworz(page);
  const odczytaj = async (glass, contrast, background) => main.evaluate((element, values) => {
    const body = document.body;
    for (const prefix of ['glass-level-', 'high-contrast-level-', 'dark-bg-level-']) {
      for (const name of [...body.classList]) if (name.startsWith(prefix)) body.classList.remove(name);
    }
    body.classList.add('glass-level-' + values.glass, 'high-contrast-level-' + values.contrast,
      'dark-bg-level-' + values.background);
    const group = getComputedStyle(element.querySelector('.topics .group'));
    return {
      border: group.borderTopColor, shadow: group.boxShadow,
      text: getComputedStyle(element.querySelector('.topics small')).color,
      background: getComputedStyle(element).backgroundColor,
    };
  }, { glass, contrast, background });
  const zwykly = await odczytaj(0, 0, 0);
  const kontrasty = [zwykly];
  for (const poziom of [1, 2, 3]) kontrasty.push(await odczytaj(0, poziom, 0));
  expect(new Set(kontrasty.map(styl => styl.border)).size).toBe(4);
  expect(new Set(kontrasty.map(styl => styl.text)).size).toBe(4);
  expect((await odczytaj(4, 0, 0)).shadow).not.toBe(zwykly.shadow);
  expect((await odczytaj(0, 0, 2)).background).not.toBe(zwykly.background);
  expect(await odczytaj(0, 0, 0)).toEqual(zwykly);
});

test('otwarcie danych inspektora nie przesuwa przycisku w trakcie kliknięcia', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const main = await otworz(page, '#dokument');
  const sekcja = main.locator('#ochrona');
  // Aplikacja domyślnie przewija płynnie. Otwieramy panel przy dolnej krawędzi okna.
  const pomiar = await sekcja.evaluate(async panel => {
    const naglowek = panel.querySelector('summary');
    const przycisk = panel.querySelector('[data-draft="privacy"]');
    const pasek = document.querySelector('.vilda-dokument-pasek');
    window.scrollBy({ top: naglowek.getBoundingClientRect().top - 475, behavior: 'instant' });
    const gotowe = new Promise(resolve => {
      panel.addEventListener('toggle', resolve, { once: true });
    });
    naglowek.click();
    await gotowe;
    const pozycje = [];
    for (let i = 0; i < 8; i++) {
      await new Promise(resolve => { requestAnimationFrame(resolve); });
      pozycje.push(przycisk.getBoundingClientRect().top);
    }
    return {
      ruch: Math.max(...pozycje) - Math.min(...pozycje),
      odstep: naglowek.getBoundingClientRect().top - pasek.getBoundingClientRect().bottom,
    };
  });
  expect(pomiar.ruch).toBeLessThan(1);
  expect(pomiar.odstep).toBeGreaterThanOrEqual(0);
  const przycisk = sekcja.locator('[data-draft="privacy"]');
  await expect(przycisk).toBeInViewport({ ratio: 1 });
  await przycisk.click();
  await expect(page.locator('#draft #recipient')).toHaveText(inspektor);
});
