import { test, expect } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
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
    if (shell) {
      const layout = await header.evaluate(node => {
        const bounds = element => element.getBoundingClientRect();
        const heading = bounds(node.querySelector('h1')), close = bounds(node.querySelector('[data-close-patient]'));
        return {overflow: node.ownerDocument.documentElement.scrollWidth - innerWidth,
          targetWidth: close.width, targetHeight: close.height, besideName: close.left >= heading.right};
      });
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.targetWidth).toBeGreaterThanOrEqual(44);
      expect(layout.targetHeight).toBeGreaterThanOrEqual(44);
      expect(layout.besideName).toBe(true);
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
    if (shell) await expect(close).toBeFocused();
    await expect(frame.locator('#vhomeVisitHistory')).toBeVisible();
    expect(await patientId()).toBe(ids.a);
    expect(await visits()).toEqual(initial);
    await close.click();
    if (shell) await guard.getByRole('button', {name:'Odrzuć niezapisane zmiany i zamknij',exact:true}).click();
    else {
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
