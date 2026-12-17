import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({ reducedMotion: 'reduce', actionTimeout: 25_000 });

test('DocPro po odnowieniu PRO i sygnale sesji wraca do edytowanego pola oraz miejsca w formularzu', async ({ page }) => {
  test.setTimeout(150_000);
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const a = fictionalPatient({ firstName: 'TestMonitora', weight: 77, age: 13, height: 159 });
  a.obesityTherapyPoints = [{
    id: 'fikcyjny-start', type: 'start', dateISO: '2026-01-08', ageYears: 12, ageMonths: 7,
    weight: 82, height: 156, bmi: 33.69, drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '0,25 mg / tydz.',
  }];
  const { frame: start, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  }, { a, b: fictionalPatient({ firstName: 'TestB' }) });
  for (const owner of [page, start]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'restore');
  const link = (await visibleChromeMenu(page)).locator('a[href="docpro.html"]');
  await link.click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const doc = await shellFrame(page, 'DocPro');
  await readyForPatient(doc);
  await doc.waitForFunction(() => window.VildaInit.isInitialized('app:professional-module') && window.VildaProAccess.hasAccess());
  const confirm = doc.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  const html = doc.locator('html'), field = doc.locator('#obesityWeight');
  await expect(html).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 20_000 });
  const monitor = doc.locator('#obesityTabMonBtn');
  if (!await monitor.isVisible()) await doc.locator('#toggleObesityTherapy').click();
  await monitor.click();
  await doc.locator('#obesityTherapyTableWrap .obm-edit').first().click();
  const read = () => doc.evaluate(id => Promise.all([
    window.VildaVault.getPatient(id), window.VildaVault.getPatientVisits(id),
  ]), ids.a);
  const before = await read();
  await field.fill('76.3');
  await expect(field).toBeFocused();
  const top = await field.evaluate(node => {
    window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top - 180, behavior: 'instant' });
    return window.scrollY;
  });
  expect(top).toBeGreaterThan(0);

  // Każdy dokument sam sprawdza podpis. Opóźniamy odczyt tylko w DocPro.
  await doc.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    const wait = new Promise(resolve => {
      window.releaseSlot = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      if (window.VildaProAccess.isRenewing()) { window.waitingForSlot = true; await wait; }
      return slot;
    };
  });
  try {
    expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
    await doc.waitForFunction(() => window.waitingForSlot && !window.VildaProAccess.hasAccess());
    await start.evaluate(() => window.VildaFrameSync.ping());
    await expect(html).toHaveClass(/\bvilda-pro-pending\b/);
    await expect(field).toHaveJSProperty('readOnly', true);
    await expect(field).toBeHidden();
    await expect(field).not.toBeFocused();
  } finally {
    await doc.evaluate(() => window.releaseSlot());
  }
  await expect(html).toHaveAttribute('data-docpro-visit-mode', 'edit');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('76.3');
  await expect.poll(() => doc.evaluate(() => window.scrollY)).toBe(top);
  await expect(field).toBeInViewport();
  // Klawisz ma trafić do pola bez ponownego ustawienia fokusu przez Playwright.
  await page.keyboard.press('End');
  await page.keyboard.press('2');
  await expect(field).toHaveValue('76.32');
  expect(await read()).toEqual(before);
});
