import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// Decyzje właściciela 2026-12-12, telefon. Dane wyłącznie FIKCYJNE.
// P-OKIENKO-POZA: dotknięcie poza okienkiem pacjenta zamyka je także wtedy, gdy trafia w treść
// karty (ramka panelu), a nie tylko w nagłówek; samo dotknięcie dociera do karty jak dotąd.
// P-MENU-WYJSCIE: menu boczne chowa się tym samym ruchem, którym się pokazuje; strona pod nim
// odzyskuje dotyk i fokus od razu, a przy ograniczonym ruchu menu znika natychmiast.
test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });
test.setTimeout(180_000);

async function harmlessCardPoint(page, frame, belowY) {
  const point = await frame.evaluate((below) => {
    const top = window.frameElement.getBoundingClientRect().top;
    for (let y = Math.ceil(below - top + 24); y < innerHeight - 90; y += 12) {
      for (const x of [24, 60, 120, 200]) {
        const el = document.elementFromPoint(x, y);
        if (!el || el.closest('a,button,input,select,textarea,label,summary,[role="button"],[role="tab"],[role="link"],[tabindex],canvas,svg')) continue;
        return { x, y, top };
      }
    }
    return null;
  }, belowY);
  expect(point, 'nieaktywny punkt treści karty pod okienkiem').toBeTruthy();
  const box = await page.locator('iframe.app-pane:not([hidden])').boundingBox();
  return { x: box.x + point.x, y: point.top + point.y };
}

test('okienko pacjenta: dotknięcie treści karty zamyka okienko, a dotknięcie dociera do karty', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const pill = page.locator('#vildaHeaderSaveStatus');
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });

  await pill.click();
  await expect(popover).toBeVisible();
  const box = await popover.boundingBox();
  const point = await harmlessCardPoint(page, frame, box.y + box.height);
  await frame.evaluate(() => {
    window.__cardClicks = 0;
    // Kopia automatyczna klika w tym czasie własny odnośnik do pliku, więc liczą się tylko dotknięcia.
    document.addEventListener('click', event => { if (event.isTrusted) window.__cardClicks += 1; });
  });
  await page.touchscreen.tap(point.x, point.y);
  await expect(popover).toBeHidden();
  await expect(pill).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => frame.evaluate(() => window.__cardClicks)).toBe(1);

  // Ponowne otwarcie działa, a dotknięcie nagłówka nadal zamyka okienko jak dotąd.
  await pill.click();
  await expect(popover).toBeVisible();
  const strip = await page.locator('.chrome-strip').first().boundingBox();
  await page.touchscreen.tap(strip.x + strip.width / 2, strip.y + 4);
  await expect(popover).toBeHidden();

  // Zamknięte okienko nie reaguje już na dotknięcia karty: nic się nie otwiera ani nie przełącza.
  await page.touchscreen.tap(point.x, point.y);
  await expect(popover).toBeHidden();
  await expect(pill).toHaveAttribute('aria-expanded', 'false');
});

