import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

async function openMonitor(page, mode) {
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const a = fictionalPatient({ firstName: 'TestMonitora', weight: 77, age: 13, height: 159 });
  a.ghTherapyPoints = [{
    id: 'fikcyjny-start', type: 'start', ageYears: 9, ageMonths: 3, weight: 26, height: 130,
    dose: 0.8 / 26, doseAbs: 0.8, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP',
  }];
  const { frame: start, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  }, { a, b: fictionalPatient({ firstName: 'TestB' }) });
  const shell = page.mainFrame();
  for (const owner of [shell, start]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientOverview(start, ids.a);
  if (mode === 'edit') await openVisitAnalysis(start, 'restore');
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const doc = await shellFrame(page, 'DocPro');
  await readyForPatient(doc);
  await doc.waitForFunction(() => window.VildaInit.isInitialized('app:professional-module') && window.VildaProAccess.hasAccess());
  const confirm = doc.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', mode, { timeout: 20_000 });
  const calculation = doc.locator('#ghTabRecBtn');
  if (!await calculation.isVisible()) await doc.locator('#toggleIgfTests').click();
  await calculation.click();
  await expect(doc.locator('#therDailyDoseAbs')).toHaveValue(/\d/);
  await expect(doc.locator('#therSummary')).toHaveText(/\d/);
  return { shell, start, doc, id: ids.a };
}

// Fikcyjna chmura podpisuje nowy dowód. W pozostałych dokumentach opóźniamy
// wyłącznie lokalny odczyt slotu, bez podmiany wyniku kontroli dostępu.
async function duringRenewal(sender, readers, check) {
  for (const frame of readers) await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    const pending = new Promise(resolve => {
      window.finishCheck = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      window.waitingForSlot = true;
      await pending;
      return slot;
    };
  });
  try {
    expect(await sender.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
    for (const frame of readers) await frame.waitForFunction(() =>
      window.waitingForSlot && window.VildaProAccess.isRenewing() && !window.VildaProAccess.hasAccess(),
    null, { polling: 50, timeout: 15_000 });
    await check();
  } finally {
    for (const frame of readers) await frame.evaluate(() => window.finishCheck());
  }
  for (const frame of readers) expect(await frame.evaluate(() => window.VildaProAccess.ensureEntitled())).toBe(true);
}

for (const mode of ['browse', 'edit']) {
  test(`DocPro chroni dawkę GH przy odnowieniu PRO i przywraca tryb ${mode}`, async ({ page }) => {
    test.setTimeout(150_000);
    const { shell, start, doc, id } = await openMonitor(page, mode);
    const html = doc.locator('html'), dose = doc.locator('#therDailyDoseAbs');
    const field = await dose.elementHandle();
    const values = () => doc.evaluate(() => [
      document.querySelector('#therDailyDoseAbs').value, document.querySelector('#therDailyDose').value,
      document.querySelector('#therSummary').innerText, document.querySelector('#ther90').innerText,
    ]);
    const read = () => doc.evaluate(async id => [
      await window.VildaVault.getPatient(id), await window.VildaVault.getPatientVisits(id),
    ], id);
    const before = await read(), initial = await values();
    const checkView = async () => {
      await expect(html).toHaveClass(/\bvilda-pro-active\b/);
      await expect(html).toHaveAttribute('data-docpro-visit-mode', mode);
      await expect(doc.locator('#clearAllDataBtn')).toHaveAttribute('data-close-patient', '');
      await expect(doc.locator('[data-docpro-clear-label]')).toHaveText('Zamknij kartę pacjenta');
      await expect(dose).toBeVisible();
      await expect(dose).toHaveJSProperty('readOnly', mode === 'browse');
      expect(await field.evaluate(node => node.isConnected)).toBe(true);
      expect(await values()).toEqual(initial);
    };
    await checkView();
    if (mode === 'edit') await doc.evaluate(() => {
      window.previousWriter = window.parent.VildaShell.captureHomeVisitWriter(window);
    });
    await duringRenewal(doc, [shell, start], async () => {
      expect(await doc.evaluate(() => window.VildaDataImportExport.getHomeVisitSaveAction()?.reason)).toBeTruthy();
      if (mode === 'edit') expect(await doc.evaluate(() => [
        window.previousWriter.isCurrent(), window.previousWriter.receiptCurrent(),
      ])).toEqual([false, true]);
      await doc.evaluate(() => { document.body.appendChild(document.createComment('zmiana poza formularzem')); });
      await dose.press('Control+a');
      await dose.press('1');
      expect(await html.getAttribute('data-docpro-visit-mode')).toBe('browse');
      expect(await dose.evaluate(node => node.readOnly)).toBe(true);
      expect(await values()).toEqual(initial);
    });
    await checkView();
    if (mode === 'browse') {
      await duringRenewal(shell, [doc], async () => {
        await doc.evaluate(() => {
          document.addEventListener('vilda:session-changed', () => { window.sessionSeen = true; }, { once: true });
        });
        await start.evaluate(() => window.VildaFrameSync.ping());
        await doc.waitForFunction(() => window.sessionSeen, null, { timeout: 10_000 });
        expect(await doc.evaluate(() => window.VildaProAccess.isRenewing())).toBe(true);
      });
      await checkView();
    }
    expect(await read()).toEqual(before);
    if (mode === 'edit') {
      await dose.fill('1');
      await expect(dose).toHaveValue('1');
    }
  });
}
