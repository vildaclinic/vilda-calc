import { test, expect } from '@playwright/test';
import { createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

for (const shell of [true, false]) {
  test(`${shell ? 'mobile shell' : 'standalone desktop'}: Gabinet retains the patient, explicit close from History protects the visit`, async ({page}) => {
    if (shell) await page.setViewportSize({width: 320, height: 693});
    const {frame, ids} = await createFictionalVault(page, {shell, waitForAccountReadyBeforeReload: true});
    const header = frame.locator('#vhomeGabinetHeader');
    const patientId = () => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
    const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
    await choosePatient(frame, 'Antoni');
    const options = header.getByRole('button', {name:'Opcje', exact:true});
    const optionsMenu = header.locator('#gbVisitActions');
    const menuClose = optionsMenu.getByRole('button', {name:'Zamknij kartę pacjenta', exact:true});
    // The name leads the identity line; closing is a quiet card action before
    // Options, and on a phone the last Options item.
    await expect(header.locator('.gb-person-line').getByRole('button')).toHaveCount(0);
    if (shell) {
      await expect(header.locator('.gb-card-actions > [data-close-patient]')).toBeHidden();
      await options.click();
      await expect(menuClose).toBeVisible();
      const layout = await header.evaluate(node => {
        const menu = node.querySelector('#gbVisitActions'), item = node.querySelector('[data-close-patient-menu]');
        const target = item.getBoundingClientRect();
        return {overflow: node.ownerDocument.documentElement.scrollWidth - innerWidth,
          targetHeight: target.height, last: menu.lastElementChild.contains(item)};
      });
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.targetHeight).toBeGreaterThanOrEqual(44);
      expect(layout.last).toBe(true);
      await page.keyboard.press('Escape');
      await expect(options).toBeFocused();
    } else {
      const quiet = header.locator('.gb-card-actions > [data-close-patient]');
      await expect(quiet).toBeVisible();
      expect(await quiet.evaluate(node => node === node.parentElement.firstElementChild &&
        node.nextElementSibling.matches('.gb-visit-actions'))).toBe(true);
      await expect(quiet).toHaveText('Zamknij kartę');
      await expect(quiet).toHaveAccessibleName('Zamknij kartę pacjenta');
      await expect(quiet).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(quiet).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
      await expect(quiet).toHaveCSS('height', '44px');
      await options.click();
      await expect(optionsMenu.getByRole('button', {name:'Edytuj pacjenta', exact:true})).toBeVisible();
      await expect(menuClose).toBeHidden();
      await page.keyboard.press('Escape');
    }
    const initial = await visits();
    await header.locator('[data-start]').click();
    await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
    expect(await patientId()).toBe(ids.a);
    await choosePatient(frame, 'Antoni');
    await header.getByRole('button', {name:'Nowa wizyta', exact:true}).click();
    await header.getByRole('tab', {name:'Analiza', exact:true}).click();
    const close = header.getByRole('button', {name:'Zamknij kartę pacjenta', exact:true});
    await expect(frame.locator('#clearAllDataBtn')).toHaveAccessibleName('Zamknij kartę pacjenta');
    await frame.locator('#height').fill('154');
    await frame.locator('#weight').fill('47');
    await header.getByRole('tab', {name:'Historia wizyt', exact:true}).click();
    await expect(frame.locator('#vhomeVisitHistory')).toBeVisible();
    const menu = await visibleChromeMenu(page);
    await menu.getByRole('button', {name:'Zamknij kartę pacjenta',exact:true}).click();
    const guard = frame.getByRole('dialog', {name:'Zamknąć kartę pacjenta?'});
    await expect(guard.getByRole('button', {name:'Zapisz i zamknij',exact:true})).toBeVisible();
    await guard.getByRole('button', {name:'Wróć do wizyty',exact:true}).click();
    if (shell) await expect(options).toBeFocused();
    await expect(frame.locator('#vhomeVisitHistory')).toBeVisible();
    expect(await patientId()).toBe(ids.a);
    expect(await visits()).toEqual(initial);
    if (shell) {
      // The menu item closes Options before asking; a cancelled close returns to Options.
      await options.click();
      await menuClose.click();
      await expect(optionsMenu).toBeHidden();
      await guard.getByRole('button', {name:'Wróć do wizyty',exact:true}).click();
      await expect(options).toBeFocused();
      expect(await patientId()).toBe(ids.a);
      await options.click();
      await menuClose.click();
      await guard.getByRole('button', {name:'Odrzuć niezapisane zmiany i zamknij',exact:true}).click();
    } else {
      await close.click();
      // Fail one actual vault write. The real save, receipt and guard still run.
      const draft = () => frame.evaluate(id => {
        const encounter = window.VildaHomeEncounter.state(id);
        return {account:window.VildaVault.getCurrentUser()?.userId, patientId:sessionStorage.getItem('vildaCurrentPatientId'),
          visitId:encounter.visitId, revision:encounter.revision, mode:encounter.mode,
          live:window.VildaSaveStatusIndicator.getCurrentDecision().state,
          height:document.getElementById('height').value, weight:document.getElementById('weight').value};
      }, ids.a);
      const before = await draft();
      expect(before).toMatchObject({patientId:ids.a, mode:'new', live:'dirty', height:'154', weight:'47'});
      await frame.evaluate(() => {
        const vault = window.VildaVault, original = vault.savePatient;
        vault.savePatient = async function () {
          vault.savePatient = original;
          throw new Error('Fikcyjny błąd zapisu wizyty.');
        };
      });
      const save = guard.getByRole('button', {name:'Zapisz i zamknij',exact:true});
      await save.click();
      await expect(guard.getByRole('alert')).not.toBeEmpty();
      await expect(save).toBeEnabled();
      await expect.poll(draft).toEqual(before);
      expect(await visits()).toEqual(initial);
      await save.click();
    }
    await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
    expect(await patientId()).toBeNull();
    const after = await visits();
    if (shell) expect(after).toEqual(initial);
    else {
      expect(after).toHaveLength(initial.length + 1);
      expect(after[0].payload.user).toMatchObject({height:154, weight:47});
    }
  });
}

// WebKit (Safari, the iPhone app) keeps the non-standard onfocusout handler
// property and does not focus a pressed button: focus moves to nothing, so a
// tap on an Options item reports focusout with relatedTarget null.
function emulateWebKitButtonFocus() {
  const handlers = new WeakMap();
  Object.defineProperty(HTMLElement.prototype, 'onfocusout', {configurable: true,
    get() { return handlers.get(this) || null; },
    set(handler) {
      if (handlers.has(this)) this.removeEventListener('focusout', handlers.get(this));
      handlers.delete(this);
      if (typeof handler === 'function') { handlers.set(this, handler); this.addEventListener('focusout', handler); }
    }});
  addEventListener('mousedown', event => {
    if (!event.isTrusted || !event.target.closest?.('button')) return;
    event.preventDefault();
    document.activeElement?.blur();
  }, true);
}

test('phone with WebKit focus rules: Options items act on a tap and keyboard focus leaving closes the menu', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.addInitScript(emulateWebKitButtonFocus);
  const {frame, ids} = await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
  const header = frame.locator('#vhomeGabinetHeader');
  await choosePatient(frame, 'Antoni');
  const options = header.getByRole('button', {name:'Opcje', exact:true});
  const optionsMenu = header.locator('#gbVisitActions');
  await options.click();
  await expect(optionsMenu).toBeVisible();
  // Focus leaving the menu by keyboard still closes it; moving within it does not.
  await page.keyboard.press('Shift+Tab');
  await expect(options).toBeFocused();
  await expect(optionsMenu).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(optionsMenu).toBeHidden();
  // A tap that moves focus to nothing keeps the menu until the item's own click.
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
  expect(ids.a).toBeTruthy();
});

// P-WYCZYSC-START: a reload that cannot reopen the visit (an app update, the
// iPhone app reopened) leaves Start above the session's unsaved patient.
for (const width of [390, 1440]) {
  test(`${width}px: after a reload that lands on Start, the menu closes the unsaved patient through the card's question`, async ({page}) => {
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
    await frame.evaluate(() => window.VildaUiIntents.clear('open-encounter'));
    await page.reload({waitUntil: 'load'});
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
