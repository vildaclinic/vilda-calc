import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

test.setTimeout(150_000);

async function setup(page) {
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientOverview(frame, ids.a);
  const header = frame.locator('#vhomeGabinetHeader');
  const tab = header.getByRole('tab', { name: 'Historia wizyt', exact: true });
  await expect(tab).toBeVisible({ timeout: 20_000 });
  return { frame, ids, header, tab, history: frame.locator('#vhomeVisitHistory'), detail: frame.locator('#vhomeVisitDetail') };
}

// Sejf czyta fikcyjne dane jak zwykle. Opóźniamy tylko przekazanie wyniku do widoku.
async function holdRead(frame, patientId, method) {
  await frame.evaluate(({ patientId, method }) => {
    const vault = window.VildaVault, original = vault[method];
    const gate = window.visitRead = {};
    const wait = new Promise(resolve => { gate.release = resolve; });
    vault[method] = async function (...args) {
      if (args[0] !== patientId || !document.querySelector('#vhomeVisitHistory:not([hidden])')) return original.apply(this, args);
      vault[method] = original;
      const result = await original.apply(this, args);
      gate.ready = true;
      await wait;
      gate.returned = window.VildaProAccess.isRenewing();
      return result;
    };
  }, { patientId, method });
}

// Powłoka uzyskuje następny podpis z fikcyjnego serwera. Opóźniamy lokalną
// weryfikację w Start, bez zastępowania wyniku kontroli dostępu.
async function renew(page, frame, target, during) {
  const prior = await target.elementHandle();
  await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    window.waitingForSlot = false;
    const pending = new Promise(resolve => {
      window.finishCheck = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      if (window.VildaProAccess.isRenewing()) {
        window.waitingForSlot = true;
        await pending;
      }
      return slot;
    };
  });
  try {
    expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
    await frame.waitForFunction(() => window.waitingForSlot && window.VildaProAccess.isRenewing() && !window.VildaProAccess.hasAccess());
    await frame.evaluate(async () => {
      document.dispatchEvent(new Event('focusin'));
      window.dispatchEvent(new Event('resize'));
      const read = window.visitRead;
      if (read) read.release();
      // Obie kontrole właściciela działają co 250 ms.
      await new Promise(resolve => { setTimeout(resolve, 300); });
      if (read && !read.returned) throw Error('Odczyt nie zakończył się podczas kontroli PRO');
      delete window.visitRead;
    });
    expect(await prior.evaluate(node => node.isConnected && node.inert && getComputedStyle(node).opacity === '0')).toBe(true);
    await during();
  } finally {
    await frame.evaluate(() => window.finishCheck());
  }
  return prior;
}

test('Pierwszy odczyt, podgląd i kosz wizyt pozostają otwarte po odnowieniu PRO', async ({ page }) => {
  const { frame, ids, header, tab, history, detail } = await setup(page);
  const before = await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  await holdRead(frame, ids.a, 'getPatientVisits');
  await tab.click();
  await frame.waitForFunction(() => window.visitRead.ready);
  await renew(page, frame, history, async () => {
    await expect(history).toContainText('Odczytywanie historii wizyt');
    await expect(history).toHaveAttribute('aria-busy', 'true');
  });
  await expect(history).not.toHaveAttribute('inert');
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await history.getByRole('button', { name: 'Lista', exact: true }).click();
  await history.locator('.vhs-list button').first().click();
  const general = detail.getByRole('tab', { name: 'Informacje ogólne', exact: true });
  await general.click();
  const field = await general.elementHandle();
  const preview = await renew(page, frame, detail, async () => {
    await detail.evaluate(dialog => {
      dialog.querySelector('[data-vd-action="edit"]').click();
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    await expect(detail).toHaveAttribute('open', '');
  });
  await expect(detail).not.toHaveAttribute('inert');
  expect(await preview.evaluate(node => node.isConnected && node.open)).toBe(true);
  expect(await field.evaluate(node => node.isConnected && node.getAttribute('aria-selected') === 'true')).toBe(true);
  await detail.getByRole('button', { name: 'Zamknij podgląd wizyty' }).click();
  await holdRead(frame, ids.a, 'listTrashedVisits');
  await history.getByRole('button', { name: 'Kosz wizyt', exact: true }).click();
  const bin = frame.locator('#vhomeVisitTrash');
  await frame.waitForFunction(() => window.visitRead.ready);
  await renew(page, frame, bin, async () => {
    await expect(bin).toContainText('Odczytywanie wizyt');
    await bin.locator('.vhome-dialog-cancel').evaluate(button => button.click());
    await expect(bin).toHaveAttribute('open', '');
  });
  await expect(bin).toContainText('Kosz wizyt tego pacjenta jest pusty');
  await bin.locator('.vhome-dialog-cancel').click();
  await expect(bin).toBeHidden();
  await expect(history.locator('.vhs-list')).toBeVisible();

  // Potwierdzenie przeniesienia do kosza ma własny cykl życia poza Historią.
  await history.locator('.vhs-list button').first().click();
  await detail.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeEnabled({ timeout: 15_000 });
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.locator('[data-trash-visit]').click();
  const confirm = frame.locator('#vhomeVisitTrashConfirm');
  await renew(page, frame, confirm, async () => {
    await confirm.locator('.vhome-dialog-apply').evaluate(button => button.click());
    await expect(confirm).toHaveAttribute('open', '');
  });
  await expect(confirm).not.toHaveAttribute('inert');
  await confirm.locator('.vhome-dialog-cancel').click();
  await expect(confirm).toBeHidden();
  expect(await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).toEqual(before);
});

for (const revoke of [false, true]) {
  test('Podgląd nie wraca po zmianie ' + (revoke ? 'uprawnień' : 'pacjenta') + ' podczas kontroli PRO', async ({ page }) => {
    const { frame, ids, tab, history, detail } = await setup(page);
    await tab.click();
    await history.getByRole('button', { name: 'Otwórz podgląd wizyty', exact: true }).click();
    const preview = await renew(page, frame, detail, async () => {
      if (revoke) {
        await page.evaluate(() => window.VildaProAccess.clearEntitlementToken());
        await expect(detail).toHaveCount(0);
      } else await frame.evaluate(id => sessionStorage.setItem('vildaCurrentPatientId', id), ids.b);
    });
    expect(await frame.evaluate(() => window.VildaProAccess.ensureEntitled())).toBe(!revoke);
    await expect(detail).toHaveCount(0);
    await expect(history).toBeHidden();
    expect(await preview.evaluate(node => !node.isConnected && !node.textContent)).toBe(true);
  });
}
