import { test, expect } from '@playwright/test';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// The card's Options menu and the side menu's Clear, as used on a phone. The
// tagged cases also run in WebKit (playwright.lab-chart-webkit.config.mjs).
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

// Safari and the iPhone app do not focus a pressed button: focus moves to
// nothing, so a tap on an Options item reports focusout with relatedTarget
// null. WebKit also keeps the non-standard onfocusout handler property, which
// Chromium lacks; add it only where the engine has none.
function emulateIPhoneButtonFocus() {
  if (!('onfocusout' in HTMLElement.prototype)) {
    const handlers = new WeakMap();
    Object.defineProperty(HTMLElement.prototype, 'onfocusout', {configurable: true,
      get() { return handlers.get(this) || null; },
      set(handler) {
        if (handlers.has(this)) this.removeEventListener('focusout', handlers.get(this));
        handlers.delete(this);
        if (typeof handler === 'function') { handlers.set(this, handler); this.addEventListener('focusout', handler); }
      }});
  }
  addEventListener('mousedown', event => {
    if (!event.isTrusted || !event.target.closest?.('button')) return;
    event.preventDefault();
    document.activeElement?.blur();
  }, true);
}

test('phone: Options items act on a tap, and focus moving out of the menu closes it', {tag: '@gabinet-webkit'}, async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.addInitScript(emulateIPhoneButtonFocus);
  const {frame} = await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
  const header = frame.locator('#vhomeGabinetHeader');
  await choosePatient(frame, 'Antoni');
  const options = header.getByRole('button', {name:'Opcje', exact:true});
  const optionsMenu = header.locator('#gbVisitActions');
  await options.click();
  await expect(optionsMenu).toBeVisible();
  // Focus moving within the menu keeps it; focus moving out closes it.
  await options.evaluate(node => node.focus());
  await expect(optionsMenu).toBeVisible();
  await header.locator('[data-start]').evaluate(node => node.focus());
  await expect(optionsMenu).toBeHidden();
  // A tap moves focus to nothing; the menu stays until the item's own click.
  await options.click();
  await optionsMenu.getByRole('button', {name:'Historia wersji', exact:true}).click();
  await expect(optionsMenu).toBeHidden();
  const versions = frame.getByRole('heading', {name:'Historia wersji — Fikcyjny Antoni', exact:true});
  await expect(versions).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(versions).toBeHidden();
  await options.click();
  await optionsMenu.getByRole('button', {name:'Zamknij kartę pacjenta', exact:true}).click();
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
});

// P-WYCZYSC-START: a reload that cannot reopen the visit (an app update, the
// iPhone app reopened) leaves Start above the session's unsaved patient.
for (const width of [390, 1440]) {
  const details = width === 390 ? {tag: '@gabinet-webkit'} : {};
  test(`${width}px: after a reload that lands on Start, the menu closes the unsaved patient through the card's question`, details, async ({page}) => {
    await page.setViewportSize({width, height: 900});
    const {frame, ids} = await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
    const header = frame.locator('#vhomeGabinetHeader');
    const visits = owner => owner.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
    await choosePatient(frame, 'Antoni');
    const initial = await visits(frame);
    await header.getByRole('button', {name:'Nowa wizyta', exact:true}).click();
    await header.getByRole('tab', {name:'Analiza', exact:true}).click();
    await frame.locator('#height').fill('154');
    await frame.locator('#height').blur();
    await frame.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
    // The visit's encrypted resume intent did not survive; the form session did.
    expect(await frame.evaluate(() => window.VildaUiIntents.clear('open-encounter'))).toBe(true);
    await expect.poll(() => frame.evaluate(async () => {
      const box = JSON.parse(sessionStorage.getItem('vilda-cold-tab-work-v1'));
      if (!box) return null;
      const copy = await VildaVault.decryptPayloadForCurrentUser(box.iv, box.data);
      const form = JSON.parse(copy.session[VildaPersistence.KEYS.MAIN_SESSION]);
      return { patient: copy.session.vildaCurrentPatientId, height: form?.user?.height,
        resume: copy.session['vilda:openEncounter'] };
    })).toEqual({ patient: ids.a, height: 154, resume: null });
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({waitUntil: 'load'}));
    const start = await shellFrame(page, 'Start');
    await useSavedFixturePlan(page, start);
    await expect(start.locator('[data-vhome-screen="start"]')).toBeVisible();
    expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
    await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
    let menu = await visibleChromeMenu(page);
    const clear = menu.locator('[data-menu-clear]');
    await expect(clear).toBeEnabled();
    await expect(clear).toHaveText('Zamknij kartę pacjenta');
    await clear.click();
    const guard = start.getByRole('dialog', {name:'Zamknąć kartę pacjenta?'});
    await expect(guard).toBeVisible();
    await expect(guard).toContainText('Antoni');
    await expect(start.locator('#vhomeGabinetHeader')).toContainText('Antoni');
    // Back keeps the patient and the unsaved form in the reopened card.
    await guard.getByRole('button', {name:'Wróć do wizyty', exact:true}).click();
    await expect(guard).toBeHidden();
    expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
    await expect(start.locator('#height')).toHaveValue('154');
    menu = await visibleChromeMenu(page);
    await menu.getByRole('button', {name:'Zamknij kartę pacjenta', exact:true}).click();
    await guard.getByRole('button', {name:'Odrzuć niezapisane zmiany i zamknij', exact:true}).click();
    await expect(start.locator('[data-vhome-screen="office"]')).toBeVisible();
    await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('hidden');
    expect(await visits(start)).toEqual(initial);
  });
}
