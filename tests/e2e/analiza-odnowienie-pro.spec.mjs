import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { observeOwnerTimers, waitForOwnerTimers } from '../support/home-session-writes.mjs';

test.use({ reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(180_000);

const cases = [
  { title: 'Wzrastanie', dialog: 'Growth', entry: '[data-growth-open="data"]', input: '[data-growth-field="advMotherHeight"]', value: '173' },
  { title: 'Siatki', dialog: 'GrowthCharts', value: 'Fikcyjna adnotacja' },
  { title: 'Dieta', dialog: 'Diet', entry: '[data-home-diet-open="energy"]', input: '[data-home-diet-field="palFactor"]', options: ['1.8', '1.4'] },
  { title: 'Pokwitanie', dialog: 'Puberty', entry: '#tannerToggleBtn', input: '[data-puberty-select-axis="P"]', options: ['2', '3'], visit: 'new' },
  { title: 'Dane okołoporodowe', dialog: 'Perinatal', entry: '#vhomePerinatalButton', input: '[data-home-birth-field="weight"]', value: '3200', visit: 'new' },
  { title: 'Narzędzia – ciśnienie', dialog: 'Tool', entry: '[data-home-tool="pressure"]', input: '[data-home-tool-field="sbpRaw"]', value: '126', visit: 'new' },
];

async function analysis(page, scenario) {
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await observeOwnerTimers(frame);
  await openPatientOverview(frame, ids.a);
  await openVisitAnalysis(frame, scenario.visit || 'restore');
  if (scenario.dialog === 'GrowthCharts') {
    await frame.getByRole('combobox', { name: 'Siatki referencyjne', exact: true }).selectOption('PALCZEWSKA');
    await frame.waitForFunction(() => window.VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  }
  await waitForOwnerTimers(frame);
  return { frame, id: ids.a };
}

async function editDraft(frame, scenario) {
  const dialog = frame.locator('#vhome' + scenario.dialog + 'Dialog');
  let field;
  if (scenario.dialog === 'GrowthCharts') {
    expect(await frame.evaluate(() => window.VildaHomeGrowth.openCharts({ mode: 'pdf' }))).toBe(true);
    await dialog.getByRole('button', { name: 'Ustawienia publikacji i komentarze', exact: true }).click();
    await dialog.getByLabel('Siatki do publikacji', { exact: true }).check();
    await dialog.getByLabel('Komentarz ze strzałką · Bieżący pomiar', { exact: true }).check();
    field = dialog.getByLabel('Komentarz · Bieżący pomiar', { exact: true });
  } else {
    if (scenario.dialog === 'Tool') {
      const toggle = frame.locator('#vhomeOtherToolsToggle');
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    }
    await frame.locator(scenario.entry).click();
    const host = scenario.dialog === 'Tool' ? dialog.frameLocator('iframe[data-home-tool-draft]') : dialog;
    field = host.locator(scenario.input);
  }
  await expect(field).toBeEditable();
  const previous = await field.inputValue();
  const draft = scenario.options?.find(value => value !== previous) || scenario.value;
  expect(draft).not.toBe(previous);
  if (scenario.options) await field.selectOption(draft);
  else await field.fill(draft);
  await field.focus();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(draft);
  return { dialog, field, draft, original: await field.elementHandle() };
}

async function pauseRenewal(page, frame, id) {
  // Opóźniamy odczyt lokalnego identyfikatora w Starcie. Powłoka pobiera
  // nowy podpis, a oba dokumenty korzystają z właściwego weryfikatora.
  await frame.evaluate(id => {
    const vault = window.VildaVault, slot = vault.getEntitlementSlotId;
    const token = vault.captureSyncOperationSession();
    const ticket = window.VildaPanelPacjent.captureWriteAuthority();
    const sequence = window.VildaDataImportExport.getApplyLoadedDataSequence();
    const visit = window.VildaHomeEncounter.state(id);
    const probe = window.analysisProbe = {
      sameOwner() {
        const now = window.VildaHomeEncounter.state(id);
        return vault.assertSyncOperationSession(token) === true &&
          window.VildaPanelPacjent.isWriteAuthorityCurrent(ticket) &&
          sessionStorage.getItem('vildaCurrentPatientId') === id &&
          window.VildaDataImportExport.getApplyLoadedDataSequence() === sequence &&
          now.visitId === visit.visitId && now.mode === visit.mode && now.snapshotId === visit.snapshotId;
      },
    };
    const pending = new Promise(resolve => {
      probe.release = () => { vault.getEntitlementSlotId = slot; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const value = await slot.apply(this, args);
      if (window.VildaProAccess.isRenewing()) {
        probe.started = performance.now();
        await pending;
      }
      return value;
    };
  }, id);
  expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
  await frame.waitForFunction(() => !!window.analysisProbe.started, null, { timeout: 15_000 });
  await frame.evaluate(() => {
    window.analysisProbe.checked = window.VildaProAccess.ensureEntitled();
    const target = document.querySelector('#vhomeGrowthDialog[open]') ? document.querySelector('#advResults') : document.body;
    target.appendChild(document.createComment('zmiana poza oknem Analizy'));
  });
  // Przerwa ma objąć przynajmniej dwa okresy sprawdzania właściciela okna (250 ms).
  await frame.waitForFunction(() => performance.now() - window.analysisProbe.started >= 650);
  expect(await frame.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing()])).toEqual([false, true]);
}

for (const scenario of [...cases, { ...cases[0], revoke: true }]) {
  const result = scenario.revoke ? 'cofnięcie PRO usuwa szkic' : 'odnowienie PRO przywraca szkic i fokus';
  test(`Analiza, ${scenario.title} – ${result}`, async ({ page }) => {
    const { frame, id } = await analysis(page, scenario);
    const read = () => frame.evaluate(id => Promise.all([
      window.VildaVault.getPatient(id), window.VildaVault.getPatientVisits(id),
    ]), id);
    const before = await read();
    const { dialog, field, draft, original } = await editDraft(frame, scenario);
    await pauseRenewal(page, frame, id);
    await expect(dialog).toHaveJSProperty('inert', true);
    await expect(dialog).toHaveCSS('opacity', '0');
    // Nawet programowo dostarczone akcje nie mogą zapisać ani porzucić szkicu.
    await dialog.locator('.vhome-dialog-apply').dispatchEvent('click');
    await dialog.dispatchEvent('cancel', { cancelable: true });
    await expect(dialog).toHaveJSProperty('open', true);
    expect(await original.evaluate((node, value) => node.isConnected && node.value === value, draft)).toBe(true);
    if (scenario.revoke) {
      await page.evaluate(() => window.VildaProAccess.clearEntitlementToken());
      await expect(dialog).toBeHidden();
      await expect(field).toHaveCount(0);
    }
    expect(await frame.evaluate(() => {
      window.analysisProbe.release();
      return window.analysisProbe.checked;
    })).toBe(!scenario.revoke);
    if (scenario.revoke) {
      expect(await frame.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
      await expect(dialog).toBeHidden();
    } else {
      await expect(dialog).toHaveJSProperty('inert', false);
      await expect(dialog).toHaveCSS('opacity', '1');
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(draft);
      expect(await original.evaluate(node => node.isConnected && node.ownerDocument.activeElement === node)).toBe(true);
      expect(await frame.evaluate(() => window.analysisProbe.sameOwner())).toBe(true);
    }
    expect(await read()).toEqual(before);
  });
}
