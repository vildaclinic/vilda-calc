import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';

async function setup(page) {
  test.setTimeout(180_000);
  const context = page.context();
  await context.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  await fictionalCareCloud({ independentDocuments: true }).attach(context);
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess?.hasAccess());
  // Tylko powłoka pobiera kolejne podpisy. Ramki weryfikują je lokalnie.
  await context.route('**/entitlement', route => route.request().method() === 'GET' &&
    route.request().frame() !== page.mainFrame() ? route.abort() : route.fallback());
  return { start: frame, ids };
}

// W badanym dokumencie opóźniamy odczyt slotu. Nie zastępujemy weryfikatora ani decyzji o dostępie.
async function renew(page, frame, during) {
  await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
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
    await frame.waitForFunction(() => window.waitingForSlot && window.VildaProAccess.isRenewing() &&
      !window.VildaProAccess.hasAccess(), null, { polling: 100 });
    await during();
  } finally {
    await frame.evaluate(() => window.finishCheck());
  }
  expect(await frame.evaluate(() => window.VildaProAccess.waitForRenewal())).toBe(true);
}

test('Notatnik zachowuje szkic po długim odnowieniu PRO i wymaga ponownego polecenia zapisu', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => window.VildaShell.navigate('notatki'));
  const notebook = await shellFrame(page, 'Notatnik');
  const draft = 'Fikcyjny opis do ponownego zapisu';
  await notebook.locator('#notesNewBtn').click();
  await notebook.locator('#noteFieldTitle').fill('Fikcyjny szablon');
  const body = notebook.locator('#noteFieldBody'), save = notebook.locator('#noteEditorSave');
  await body.fill(draft);
  const field = await body.elementHandle();
  await notebook.evaluate(() => {
    const vault = window.VildaVault, original = vault.saveNote;
    window.writes = 0;
    vault.saveNote = function (...args) { window.writes++; return original.apply(this, args); };
  });
  await renew(page, notebook, async () => {
    // Także zdarzenie już w kolejce nie może wykonać zapisu.
    await save.dispatchEvent('click');
    await expect(save).toBeDisabled();
    await expect(body).not.toBeEditable();
    // Dawniej jedyne sprawdzenie odbywało się po 3 s. Po nim edytor pozostawał zablokowany.
    await page.waitForTimeout(3300);
    await expect(notebook.locator('#notesPlanRetry')).toHaveCount(0);
    await expect(notebook.locator('#noteEditorErr')).toBeHidden();
  });
  await expect(body).toBeEditable();
  await expect(save).toBeEnabled();
  await expect(body).toHaveValue(draft);
  expect(await field.evaluate(node => node.isConnected)).toBe(true);
  expect(await notebook.evaluate(() => window.writes)).toBe(0);
  expect(await notebook.evaluate(() => window.VildaVault.listNotes())).toEqual([]);
  await save.click();
  await expect(notebook.locator('.note-card')).toHaveCount(1);
  expect(await notebook.evaluate(() => window.writes)).toBe(1);
});

test('Pakiet lab. odzyskuje ocenę i edycję po odnowieniu PRO ukrytego Startu bez ponownego fokusowania', async ({ page }) => {
  const { start, ids } = await setup(page);
  await loadPatient(start, ids.a, 'new');
  await start.evaluate(() => { window.vildaPersistFlushNow?.({ force: true }); });
  await start.waitForFunction(() => window.VildaSession.getPatient()?.name === 'Fikcyjny Antoni');
  const visit = () => start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a);
  const original = await visit();
  expect(original).toBeTruthy();
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.locator('#labModePackage').click();
  const value = lab.locator('#labPkgValue-tsh'), save = lab.locator('#labPkgSave');
  const cards = lab.locator('#labPkgCards');
  await value.fill('2,1');
  await expect(save).toBeEnabled();
  const field = await value.elementHandle();
  const stored = () => lab.evaluate(async ids => Promise.all([
    window.VildaVault.getPatient(ids.a), window.VildaVault.getPatient(ids.b), window.VildaVault.listAllPatientNotes(),
  ]), ids);
  const before = await stored();
  await renew(page, start, async () => {
    await expect(save).toBeDisabled();
    await expect(cards).toBeHidden();
    await expect(value).not.toBeEditable();
    await save.dispatchEvent('click');
    // Odnowienie trwa dłużej niż odczyty i odświeżenia startowe w ramce Lab.
    await page.waitForTimeout(6500);
    await expect(save).toBeDisabled();
    await expect(lab.locator('#labPkgResultsHint')).toContainText('potwierdzenie dostępu');
  });
  // Nie klikamy i nie przenosimy fokusu. Samo rozstrzygnięcie ma odświeżyć pakiet.
  await expect(value).toBeEditable();
  await expect(cards).toBeVisible();
  await expect(save).toBeEnabled();
  await expect(value).toHaveValue('2,1');
  expect(await field.evaluate(node => node.isConnected && node === document.activeElement)).toBe(true);
  expect(await visit()).toBe(original);
  expect(await stored()).toEqual(before);

  // Tym razem opóźnienie dotyczy samego Lab. Podczas weryfikacji adapter
  // nie zwraca nazwiska. Odświeżenie nie może wyzerować rozpoczętego pakietu.
  await renew(page, lab, async () => {
    await expect(lab.getByText('Przygotowuję wizytę…', { exact: true })).toBeVisible();
    await expect(cards).toBeHidden();
    await expect(lab.locator('#labPkgSelect')).toBeDisabled();
    await expect(lab.locator('#labPkgNew')).toBeDisabled();
    await lab.locator('#labPkgNew').dispatchEvent('click');
    await expect(lab.locator('#labPkgCreatorName')).toBeHidden();
    await save.dispatchEvent('click');
    await expect(value).toHaveValue('2,1');
  });
  await expect(value).toBeEditable();
  await expect(cards).toBeVisible();
  await expect(save).toBeEnabled();
  await expect(lab.locator('#labPkgSelect')).toBeEnabled();
  await expect(lab.locator('#labPkgNew')).toBeEnabled();
  expect(await field.evaluate(node => node.isConnected)).toBe(true);
  await expect(value).toHaveValue('2,1');
  expect(await visit()).toBe(original);
  expect(await stored()).toEqual(before);
});
