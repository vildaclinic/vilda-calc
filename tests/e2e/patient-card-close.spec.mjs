import { test, expect } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientPopover, runCardAction } from '../support/gabinet-visit-navigation.mjs';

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
    // Options. P-NAGLOWKI-TELEFON-A: a phone closes the card from the patient popover
    // of the app header, its last action, and Options keeps the record's items.
    await expect(header.locator('.gb-person-line').getByRole('button')).toHaveCount(0);
    if (shell) {
      await expect(header.locator('.gb-card-actions > [data-close-patient]')).toBeHidden();
      await options.click();
      await expect(menuClose).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(options).toBeFocused();
      const popover = await openPatientPopover(frame);
      const popoverClose = popover.locator('[data-vsp-action="close"]');
      await expect(popoverClose).toContainText('Zamknij kartę pacjenta');
      const layout = await popoverClose.evaluate(node => ({
        overflow: document.documentElement.scrollWidth - innerWidth, targetHeight: node.getBoundingClientRect().height,
        last: [...node.closest('[role="dialog"]').querySelectorAll('[data-vsp-action]')].at(-1) === node,
      }));
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.targetHeight).toBeGreaterThanOrEqual(44);
      expect(layout.last).toBe(true);
      await page.keyboard.press('Escape');
      await expect(popover).toBeHidden();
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
    await runCardAction(frame, 'start');
    await header.getByRole('tab', {name:'Analiza', exact:true}).click();
    const close = header.getByRole('button', {name:'Zamknij kartę pacjenta', exact:true});
    await expect(frame.locator('#clearAllDataBtn')).toHaveAccessibleName('Zamknij kartę pacjenta');
    await frame.locator('#height').fill('154');
    await frame.locator('#weight').fill('47');
    await header.getByRole('tab', {name:'Historia wizyt', exact:true}).click();
    await expect(frame.locator('#vhomeVisitHistory')).toBeVisible();
    const menu = await visibleChromeMenu(page);
    const clear = menu.getByRole('button', { name: 'Wyczyść', exact: true });
    await expect(clear).toHaveAttribute('data-clear-mode', 'patient');
    await clear.click();
    const guard = frame.getByRole('dialog', {name:'Zamknąć kartę pacjenta?'});
    await expect(guard.getByRole('button', {name:'Zapisz i zamknij',exact:true})).toBeVisible();
    await guard.getByRole('button', {name:'Wróć do wizyty',exact:true}).click();
    if (shell) await expect(options).toBeFocused();
    await expect(frame.locator('#vhomeVisitHistory')).toBeVisible();
    expect(await patientId()).toBe(ids.a);
    expect(await visits()).toEqual(initial);
    if (shell) {
      // The popover closes before asking; a cancelled close keeps the visit.
      await runCardAction(frame, 'close');
      await expect(page.getByRole('dialog', {name:'Pacjent i wizyta', exact:true})).toBeHidden();
      await guard.getByRole('button', {name:'Wróć do wizyty',exact:true}).click();
      await expect(guard).toBeHidden();
      expect(await patientId()).toBe(ids.a);
      await runCardAction(frame, 'close');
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
