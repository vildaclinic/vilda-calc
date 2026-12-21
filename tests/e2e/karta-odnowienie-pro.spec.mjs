import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { openPatientDocuments } from '../support/patient-documents-ui.mjs';

// Starsza ramka nie koordynuje wymiany z powłoką. Oba dokumenty
// nadal weryfikują rzeczywiste podpisy z fikcyjnego serwera.
// Po przeładowaniu sejfu tylko powłoka dostanie kolejny podpis, już po otwarciu widoku.
async function openCard(page) {
  const context = page.context();
  await fictionalCareCloud({ independentDocuments: true }).attach(context);
  let loads = 0, release;
  const ready = new Promise(resolve => { release = resolve; });
  page.on('request', request => {
    if (request.isNavigationRequest() && new URL(request.url()).pathname === '/app.html') loads++;
  });
  await context.route('**/entitlement', async route => {
    const request = route.request();
    if (loads > 1 && request.method() === 'GET') {
      if (request.frame() !== page.mainFrame()) return route.abort();
      await ready;
    }
    await route.fallback();
  });
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientOverview(frame, ids.a);
  const tab = frame.locator('#vhomePatientOverview .vhome-b1-nav [data-tab="treatment"]');
  await expect(tab).toBeVisible({ timeout: 20_000 });
  return { frame, tab, id: ids.a, release };
}

for (const [view, rate, revoke] of [
  ['Epikryza', 4, false], ['Leczenie', 6, false], ['Rozpoznanie', 1, false],
  ['Notatki', 1, false], ['Epikryza', 1, true],
]) {
  test(`${view} przy odnowieniu PRO z powłoki (${rate}×) — ${revoke ? 'cofnięcie dostępu' : 'ten sam widok i dane'}`, async ({ page }) => {
    test.setTimeout(120_000);
    const { frame, tab, id, release } = await openCard(page);
    const status = frame.locator('#vhomeGabinetAccessStatus');
    await expect(status).toBeHidden();
    const wizard = frame.locator('#vilda-epicrisis-overlay');
    const field = wizard.locator('#epi-birth-weight');
    const treatment = frame.locator('[data-treatment-root]');
    const epicrisis = view === 'Epikryza';
    let target = tab;
    const draft = 'Fikcyjny wpis bez zapisu';
    if (epicrisis) {
      const docs = await openPatientDocuments(page);
      await docs.locator('[data-patient-documents-epicrisis]').click();
      await wizard.getByRole('button', { name: /Dalej/ }).click();
      await field.fill('1234');
      target = field;
    } else if (view === 'Notatki') {
      const card = frame.locator('#vhomePatientOverview');
      await card.getByRole('tab', { name: 'Notatki', exact: true }).click();
      await card.getByRole('button', { name: /Dodaj notatkę/ }).click();
      target = frame.locator('.vilda-patient-note-editor-overlay textarea').first();
      await target.fill(draft);
    } else {
      await tab.click();
      await expect(treatment).toBeVisible();
      if (view === 'Rozpoznanie') {
        await treatment.getByRole('button', { name: 'Dodaj rozpoznanie', exact: true }).click();
        target = frame.locator('.vhome-treatment-editor').getByLabel('Nazwa rozpoznania');
        await target.fill(draft);
      }
    }
    await expect(target).toBeFocused();
    const read = () => frame.evaluate(id => window.VildaVault.getPatient(id), id);
    const before = await read();
    const cdp = await page.context().newCDPSession(page);
    // Zatrzymaj tylko odczyt lokalnego slotu w ramce Start. Nie zmieniaj wyniku
    // ani kolejności zdarzeń storage i obserwatorów karty.
    await frame.evaluate(id => {
      const vault = window.VildaVault, original = vault.getEntitlementSlotId;
      const card = document.querySelector('.vhome-native-patient-card');
      const treatment = document.querySelector('[data-treatment-root]');
      const focused = document.activeElement;
      const visit = window.VildaHomeEncounter.state(id);
      const seq = window.VildaDataImportExport.getApplyLoadedDataSequence();
      window.sameView = () => {
        const now = window.VildaHomeEncounter.state(id);
        return card.isConnected && treatment.isConnected && focused.isConnected &&
          sessionStorage.getItem('vildaCurrentPatientId') === id && now.visitId === visit.visitId &&
          now.snapshotId === visit.snapshotId && window.VildaDataImportExport.getApplyLoadedDataSequence() === seq;
      };
      vault.getEntitlementSlotId = async function (...args) {
        const slot = await original.apply(this, args);
        await new Promise(resolve => { window.finishCheck = resolve; });
        return slot;
      };
    }, id);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    try {
      release();
      await frame.waitForFunction(() => Boolean(window.finishCheck), null, { timeout: 15_000 });
      await frame.evaluate(() => {
        document.body.appendChild(document.createComment('zmiana poza kartą'));
        // Zachowaj wynik już trwającej weryfikacji, również gdy zaraz cofniemy dostęp.
        window.checked = window.VildaProAccess.ensureEntitled();
      });
      expect(await frame.evaluate(() => window.sameView())).toBe(true);
      expect(await frame.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing()])).toEqual([false, true]);
      await expect(frame.locator('#vhomeGabinetHeader')).toHaveAttribute('inert', '');
      if (view === 'Leczenie') {
        await expect(status).toBeVisible();
        await expect(status).toHaveText('Sprawdzam dostęp do karty…');
        await expect(status).toBeInViewport();
      }
      expect(await target.evaluate(node => {
        const mask = node.closest('[inert]');
        return !!mask && getComputedStyle(mask).opacity === '0';
      })).toBe(true);
      if (revoke) {
        await page.evaluate(() => window.VildaProAccess.clearEntitlementToken());
        await expect(wizard).toHaveCount(0);
      }
      const granted = await frame.evaluate(() => {
        window.finishCheck();
        return window.checked;
      });
      expect(granted).toBe(!revoke);
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    expect(await frame.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing()])).toEqual([!revoke, false]);
    await expect(status).toBeHidden();
    if (revoke) {
      await expect(wizard).toHaveCount(0);
      await expect(frame.locator('.vhome-native-patient-card')).toHaveCount(0);
    } else {
      await expect(frame.locator('#vhomeGabinetHeader')).not.toHaveAttribute('inert');
      await expect(target).toBeFocused();
      expect(await target.evaluate(node => node.checkVisibility({ opacityProperty: true }) && !node.closest('[inert]'))).toBe(true);
      expect(await frame.evaluate(() => window.sameView())).toBe(true);
      if (view === 'Leczenie') {
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        await expect(treatment).toBeVisible();
        // Awaria samego widoku przy prawidłowej sesji nie może zostawić pustej karty.
        await frame.locator('#vhomePatientOverview .vhome-native-patient-card').evaluate(node => node.remove());
        await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 20_000 });
        await expect(treatment).toBeVisible();
        expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(id);
      } else await expect(target).toHaveValue(epicrisis ? '1234' : draft);
    }
    expect(await read()).toEqual(before);
  });
}
