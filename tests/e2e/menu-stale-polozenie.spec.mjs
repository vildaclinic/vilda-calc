import { devices, expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ reducedMotion: 'reduce' });
test.setTimeout(150_000);

// Kolor, wypełnienie i typografia aktywnego przycisku sprzed zmiany układu.
async function expectSaveStyle(button) {
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();
  await expect(button).toHaveText('Zapisz zmiany');
  const style = await button.evaluate(node => {
    const { color, backgroundImage, fontFamily, fontSize, fontWeight, lineHeight } = getComputedStyle(node);
    return { color, backgroundImage, fontFamily, fontSize, fontWeight, lineHeight };
  });
  expect(style).toEqual({
    color: 'rgb(255, 255, 255)',
    backgroundImage: 'linear-gradient(135deg, rgb(0, 131, 141), rgb(0, 176, 166))',
    fontFamily: expect.stringMatching(/^Inter,/), fontSize: '14px', fontWeight: '600', lineHeight: '19.6px'
  });
}

async function measureMenu(page, name, { visit = false, returning = false } = {}) {
  const menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-patient-name]')).toHaveText(name);
  await expect(menu.locator('.chrome-menu-save')).toHaveAccessibleName('Zapisz zmiany');
  if (visit) await expectSaveStyle(menu.locator('.chrome-menu-save'));
  const back = menu.locator('[data-menu-visit-return]');
  if (returning) {
    await expect(back).toBeVisible();
    await expect(back).toHaveAccessibleName(/Wróć do wizyty .*Antoni Julian/);
  } else await expect(back).toBeHidden();
  await expect(menu.locator('[data-menu-clear-label]')).toHaveText('Wyczyść');
  await expect(menu.locator('.chrome-menu-office')).toBeVisible();
  // Po zamknięciu Bazy pacjentów cały widok może jeszcze zjeżdżać na ekran.
  // Porównujemy końcowe położenie menu po zakończeniu ruchu.
  await expect(menu.locator('.chrome-menu-save')).toBeInViewport({ ratio: 1 });
  await menu.evaluate(async root => {
    for (let node = root; node; node = node.parentElement) {
      await Promise.allSettled(node.getAnimations().filter(animation =>
        animation.effect.getComputedTiming().iterations !== Infinity).map(animation => animation.finished));
    }
  });
  const boxes = await menu.evaluate(root => {
    const rect = selector => {
      const node = root.querySelector(selector);
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height, clipped: node.scrollWidth > node.clientWidth };
    };
    return {
      status: rect('.chrome-menu-save-status'), save: rect('.chrome-menu-save'),
      documents: rect('.chrome-menu-documents'), clear: rect('[data-menu-clear]'),
      firstGroup: rect('.chrome-menu-office'), start: rect('a[href="index.html"]')
    };
  });
  const { save, documents, clear } = boxes;
  expect(save.y + save.height).toBeLessThanOrEqual(documents.y);
  expect(save.x).toBe(documents.x);
  expect(save.x + save.width).toBe(clear.x + clear.width);
  expect(documents.y).toBe(clear.y);
  for (const box of Object.values(boxes)) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.clipped).toBe(false);
  }
  await closeChromeMenu(page);
  return boxes;
}

for (const mobile of [false, true]) {
  test.describe(mobile ? 'Telefon' : 'Komputer', () => {
    if (mobile) test.use({ userAgent: devices['iPhone 15 Pro'].userAgent, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

    test('Karta, otwarta wizyta i powrót z laboratorium zachowują pozycję menu i styl zapisu', async ({ page }) => {
      const { frame, ids } = await prepareGabinet(page);
      await page.evaluate(() => document.fonts.ready);
      const shortcut = page.locator('[data-header-menu-save]');
      await expect(shortcut).toBeDisabled();
      await expect(shortcut).toBeHidden();
      const empty = await measureMenu(page, 'Wybierz pacjenta');

      await openPatientOverview(frame, ids.a);
      await expect(shortcut).toBeVisible({ visible: mobile });
      await expect(shortcut).toBeDisabled();
      expect(await measureMenu(page, /Antoni/)).toEqual(empty);

      const { id, name, birthday } = await frame.evaluate(async () => {
        const today = new Date();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const dobISO = [today.getFullYear() - 13, month, '01'].join('-');
        const day = [today.getFullYear(), month, String(today.getDate()).padStart(2, '0')].join('-');
        const firstName = 'Antoni Julian', lastName = 'Fikcyjny-Dwuczłonowy Przykładowy';
        const payload = {
          name: lastName + ' ' + firstName, timestampISO: today.toISOString(),
          user: { firstName, lastName, sex: 'M', dobISO, age: 13, ageMonths: 0, height: 158, weight: 46, measuredAtISO: day },
          visit: { version: 1, origin: 'explicit', visitId: crypto.randomUUID(), clinicalDateISO: day, createdAtISO: today.toISOString() }
        };
        const { patientId } = await window.VildaVault.savePatient(payload, { dedup: false });
        return { id: patientId, name: payload.name, birthday: 'ur. ' + dobISO.split('-').reverse().join('.') };
      });
      await openPatientOverview(frame, id);
      await openVisitAnalysis(frame, 'restore');
      expect(await measureMenu(page, name, { visit: true })).toEqual(empty);
      if (mobile) {
        await expectSaveStyle(shortcut);
        await expect(page.locator('[data-header-birth]')).toHaveText(birthday);
        await expect(page.locator('[data-header-birth]')).toBeVisible();
      }

      await page.evaluate(() => window.VildaShell.navigate('lab'));
      await page.waitForFunction(() => window.VildaShell.getCurrentRoute() === 'lab');
      const lab = await shellFrame(page, 'Jednostki laboratoryjne');
      await lab.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked());
      expect(await measureMenu(page, name, { visit: true, returning: true })).toEqual(empty);
      if (mobile) await expectSaveStyle(shortcut);
      await (await visibleChromeMenu(page)).locator('[data-menu-visit-return]').click();
      await page.waitForFunction(() => window.VildaShell.getCurrentRoute() === 'start');
      await expect(frame.locator('#height')).toBeVisible({ timeout: 30_000 });
      expect(await measureMenu(page, name, { visit: true })).toEqual(empty);
    });
  });
}
