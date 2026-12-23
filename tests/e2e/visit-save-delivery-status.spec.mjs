import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { visibleChromeMenu, closeChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.setTimeout(180_000);

test('nowa wizyta jest szkicem do chwili utrwalenia. Offline zachowuje osobny stan wysyłki', async ({ page, context }) => {
  const cloud = fictionalCareCloud();
  await cloud.attach(context);
  const { frame, ids } = await createFictionalVault(page, { shell:true, waitForAccountReadyBeforeReload:true });
  await loadPatient(frame, ids.a, 'new', {clear:true});
  const menu = await visibleChromeMenu(page);
  const status = menu.locator('[data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state','draft');
  await expect(status).toHaveText('Szkic wizyty');
  const date=await frame.evaluate(id=>window.VildaHomeEncounter.state(id).date,ids.a);
  await expect(menu.locator('[data-menu-visit-caption]')).toHaveText('Wizyta · '+date.split('-').reverse().join('.')+' ↗');
  await status.click();
  const popover=page.getByRole('dialog',{name:'Status zapisu danych pacjenta'});
  await expect(popover.locator('.vsp-hero-sub')).toContainText('pierwszy zapis');
  await expect(popover.locator('[data-visit-sync-detail]')).toHaveAttribute('data-sync-state','disabled');
  await page.keyboard.press('Escape');
  await closeChromeMenu(page);
  await page.setViewportSize({width:390,height:844});
  // P-WIZYTA-ZMIANA-PACJENTA: the phone header names the patient, then the visit state.
  await expect(page.locator('#vildaHeaderSaveStatus')).toHaveAttribute('aria-label',/Fikcyjny.* Szkic wizyty \d{2}\.\d{2}\. Pokaż szczegóły$/);
  const mobileMenu=await visibleChromeMenu(page);
  await expect(mobileMenu.locator('[data-menu-visit-caption]')).toHaveText('Wizyta · '+date.split('-').reverse().join('.')+' ↗');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await closeChromeMenu(page);
  const before=await frame.evaluate(async id=>(await window.VildaVault.getPatient(id)).snapshots.length,ids.a);
  await context.setOffline(true);
  await page.evaluate(()=>window.VildaSyncIntegration.setSyncEnabled(true));
  await frame.locator('#weight').fill('41.5');
  await frame.locator('#weight').blur();
  const actions=await visibleChromeMenu(page);
  await expect(actions.locator('[data-menu-save-status]')).toHaveText('Niezapisane zmiany');
  await actions.locator('.chrome-menu-save').click();
  await expect.poll(()=>frame.evaluate(async id=>(await window.VildaVault.getPatient(id)).snapshots.length,ids.a)).toBe(before+1);
  const saved=(await visibleChromeMenu(page)).locator('[data-menu-save-status]');
  await expect(saved).toHaveText('Zapisano na urządzeniu');
  await saved.click();
  await expect(popover.locator('.vsp-hero-title')).toHaveText('Zapisano na urządzeniu');
  await expect(popover.locator('[data-visit-sync-detail]')).toHaveAttribute('data-sync-state','offline');
});

test('samodzielny Start rozpoznaje wyłącznie potwierdzoną wysyłkę aktualnej wersji', async ({ page, context }) => {
  const cloud=fictionalCareCloud({preserveSyncPreference:true});
  await cloud.attach(context);
  const password='E2E#FikcyjnaWysylka!2026';
  await page.goto('/index.html',{waitUntil:'load'});
  await page.waitForFunction(()=>!!window.VildaVault&&!!window.VildaSyncIntegration);
  const {userId}=await page.evaluate(password=>
    window.VildaVault.createUser(password,{label:'Fikcyjne konto potwierdzeń wysyłki',iterations:10000}),password);
  // Fikcyjny serwer przyznaje kontu podpisany plan PRO. Sejf przyjmuje zapis pacjenta dopiero
  // po jego potwierdzeniu; wcześniej formularz bywa chwilowo w trybie Free (P-PRO-HISTORY, #1362).
  await page.waitForFunction(()=>window.VildaGrowthMode?.pro());
  const {patientId}=await page.evaluate(payload=>window.VildaVault.savePatient(payload),
    fictionalPatient({firstName:'Test',weight:42,height:152}));
  const other=await context.newPage();
  await other.goto('/terminarz.html',{waitUntil:'load'});
  await other.waitForFunction(()=>!!window.VildaVault&&!!window.VildaSync);
  await other.evaluate(async ({userId,password})=>{
    if(!window.VildaVault.isUnlocked())await window.VildaVault.unlockUser(userId,password);
  },{userId,password});
  // Zapis z drugiego dokumentu również czeka na potwierdzony plan tego konta.
  await other.waitForFunction(()=>window.VildaGrowthMode?.pro());
  await page.evaluate(()=>window.VildaSyncIntegration.setSyncEnabled(true));
  const menu=await visibleChromeMenu(page), sync=menu.locator('[data-menu-sync]');
  // Starting another unlocked tab can register the slot before our first push.
  // The real transport requires this tab to read the current remote version.
  await page.evaluate(()=>window.VildaSync.syncPull());
  await page.evaluate(()=>window.VildaSync.syncPush());
  await expect(sync).toHaveAttribute('data-sync-state','ok');
  expect(cloud.revision).toBeGreaterThan(0);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('vilda:user-state-cleared')));
  await expect(sync).toHaveAttribute('data-sync-state','ok');
  // Legacy upload needs an up-to-date remote baseline after first registration.
  await page.evaluate(()=>window.VildaSync.syncPull());
  await expect(sync).toHaveAttribute('data-sync-state','ok');
  cloud.pauseUploads();
  try{
    await page.evaluate(()=>{window.__fictionalTransfer=window.VildaSync.syncPush()});
    await expect.poll(()=>cloud.pendingUploads,{timeout:30000}).toBeGreaterThan(0);
    // A different document commits another clinical entry during this upload.
    await other.evaluate(async id=>{
      const record=await window.VildaVault.getPatient(id);
      const updated=structuredClone(record.snapshots[0].payload);
      updated.user.weight=46.2;
      await window.VildaVault.savePatient(updated,{patientId:id});
    },patientId);
    await expect(sync).toHaveAttribute('data-sync-state','pending');
    cloud.resumeUploads();
    await page.evaluate(()=>window.__fictionalTransfer);
    await expect(sync).toHaveAttribute('data-sync-state','pending');
  }finally{cloud.resumeUploads();await other.close()}
  await page.evaluate(()=>window.VildaSync.syncPush());
  await expect(sync).toHaveAttribute('data-sync-state','ok');
  cloud.pauseUploads();
  try{
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>window.VildaVault?.isUnlocked()&&window.VildaSyncIntegration?.isSyncEnabled());
    const fresh=(await visibleChromeMenu(page)).locator('[data-menu-sync]');
    // The startup pull can report success while the new document has no upload receipt.
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('vilda:sync-status-changed',
      {detail:{state:'ok',result:{operation:'pull',result:{action:'up-to-date'}}}})));
    await expect(fresh).toBeVisible();
    await expect(fresh).toHaveAttribute('data-sync-state',/^(idle|pending|syncing)$/);
  }finally{cloud.resumeUploads()}

});
