import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// Decyzje właściciela 2026-12-12, telefon. Dane wyłącznie FIKCYJNE.
// P-OKIENKO-POZA: dotknięcie poza okienkiem pacjenta zamyka je także wtedy, gdy trafia w treść
// karty (ramka panelu), a nie tylko w nagłówek; samo dotknięcie dociera do karty jak dotąd.
// P-MENU-WYJSCIE: menu boczne chowa się tym samym ruchem, którym się pokazuje; strona pod nim
// odzyskuje dotyk i fokus od razu, a przy ograniczonym ruchu menu znika natychmiast.
test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });
test.setTimeout(180_000);

const MENU = '[data-vilda-chrome-drawer]';
const TRIGGER = '[data-vilda-chrome-menu-btn]';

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

async function openMenu(page) {
  await page.locator(TRIGGER).click();
  await expect(page.locator(MENU)).toHaveAttribute('aria-hidden', 'false');
  await page.waitForFunction(() => [...document.querySelectorAll('.chrome-drawer-panel,.chrome-drawer-backdrop')]
    .every((el) => el.getAnimations().every((animation) => animation.playState === 'finished')));
}

// Zamknięcie przyciskiem ✕ i odczyt stanu w tym samym zadaniu, bez czekania na klatkę.
const closeAndRead = (page) => page.evaluate(() => {
  const menu = document.querySelector('[data-vilda-chrome-drawer]');
  menu.querySelector('.chrome-drawer-panel [data-vilda-chrome-drawer-close]').click();
  const parts = [...menu.querySelectorAll('.chrome-drawer-panel,.chrome-drawer-backdrop')];
  const width = innerWidth, height = innerHeight;
  const hit = document.elementFromPoint(width - 12, Math.round(height / 2));
  return {
    hidden: menu.hidden, ariaHidden: menu.getAttribute('aria-hidden'), closing: menu.classList.contains('is-closing'),
    bodyOpen: document.body.classList.contains('chrome-drawer-open'),
    expanded: document.querySelector('[data-vilda-chrome-menu-btn]').getAttribute('aria-expanded'),
    hitInsideMenu: !!hit && menu.contains(hit),
    animations: parts.flatMap((el) => el.getAnimations().map((animation) => ({
      name: animation.animationName, duration: animation.effect.getTiming().duration,
      easing: animation.effect.getComputedTiming().easing,
    }))),
  };
});

test('menu boczne: wyjeżdża tym samym ruchem, strona pod nim działa od razu, ograniczony ruch bez animacji', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const menu = page.locator(MENU);

  await openMenu(page);
  const openRight = await page.locator('.chrome-drawer-panel').evaluate((el) => el.getBoundingClientRect().right);
  const closing = await closeAndRead(page);
  expect(closing).toMatchObject({ hidden: false, ariaHidden: 'true', closing: true, bodyOpen: false, expanded: 'false', hitInsideMenu: false });
  expect(closing.animations).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'chrome-drawer-leave', duration: 560 }),
    expect.objectContaining({ name: 'chrome-drawer-backdrop-leave', duration: 440 }),
  ]));
  // Przeglądarka naprawdę interpoluje wyjazd: w połowie panel i tło są w ruchu.
  const middle = await page.evaluate(async () => {
    const menu = document.querySelector('[data-vilda-chrome-drawer]');
    const panel = menu.querySelector('.chrome-drawer-panel'), backdrop = menu.querySelector('.chrome-drawer-backdrop');
    const animations = [panel, backdrop].flatMap((el) => el.getAnimations());
    animations.forEach((animation) => animation.pause());
    await Promise.all(animations.map((animation) => animation.ready));
    animations.forEach((animation) => { animation.currentTime = 140; });
    const sample = { right: panel.getBoundingClientRect().right, backdrop: Number(getComputedStyle(backdrop).opacity), hidden: menu.hidden };
    animations.forEach((animation) => animation.play());
    return sample;
  });
  expect(middle.hidden).toBe(false);
  expect(middle.right).toBeGreaterThan(1);
  expect(middle.right).toBeLessThan(openRight - 1);
  expect(middle.backdrop).toBeGreaterThan(0);
  expect(middle.backdrop).toBeLessThan(1);
  await expect(menu).toHaveAttribute('hidden', '');
  await expect(menu).not.toHaveClass(/\bis-closing\b/u);
  await expect(page.locator(TRIGGER)).toBeFocused();

  // Ponowne otwarcie w trakcie wyjazdu: menu zostaje otwarte także po czasie starej animacji.
  await openMenu(page);
  await closeAndRead(page);
  await page.locator(TRIGGER).click();
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  await expect(menu).not.toHaveClass(/\bis-closing\b/u);
  await page.waitForTimeout(1200);
  await expect(menu).not.toHaveAttribute('hidden', '');
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  await page.waitForFunction(() => [...document.querySelectorAll('.chrome-drawer-panel,.chrome-drawer-backdrop')]
    .every((el) => el.getAnimations().every((animation) => animation.playState === 'finished')));

  // Wybór pozycji menu: nawigacja startuje od razu, menu wyjeżdża nad nową stroną.
  await page.locator('.chrome-drawer-panel').getByRole('link', { name: 'Jednostki lab.', exact: true }).tap();
  await expect(menu).toHaveAttribute('aria-hidden', 'true');
  await expect(menu).toHaveAttribute('hidden', '');
  await expect(page.locator('iframe.app-pane:not([hidden])')).toHaveAttribute('title', /Jednostki|Lab/u);

  // Ograniczony ruch: bez animacji wejścia i wyjścia, menu znika w tym samym zadaniu.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator(TRIGGER).click();
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  const reduced = await closeAndRead(page);
  expect(reduced).toMatchObject({ hidden: true, ariaHidden: 'true', closing: false, bodyOpen: false, expanded: 'false' });
  expect(reduced.animations).toEqual([]);
});
