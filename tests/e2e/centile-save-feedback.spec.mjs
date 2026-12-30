import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';

// Rzeczywisty zapis fikcyjnego pacjenta; nie zastępujemy adaptera ani rysowania
// siatek.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

const TOAST = '#vildaSaveFeedback';

async function openMeasurement(page, { shell = false } = {}) {
  const fixture = await createFictionalVault(page, { shell, pro: false });
  const owner = fixture.frame;
  await loadPatient(owner, fixture.ids.a, 'new', { clear: false });
  await owner.locator('#height').fill('159');
  await owner.locator('#weight').fill('47');
  await owner.locator('#weight').blur();
  await owner.evaluate(() => {
    const radio = document.querySelector('input[name="dataSource"][value="OLAF"]');
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await owner.waitForFunction(() => !window.VildaDobAge?.restorePending?.()
    && window.__vildaSuspendAdvIntakeSync !== true
    && window.__vildaSuspendGrowthHistoryCrossSync !== true);
  await owner.waitForFunction(() => typeof window.VildaSaveFeedback?.capture === 'function');
  // Visible fields can precede the native restore finalizer. These scenarios
  // begin with a saveable measurement, then observe the actual save lifecycle.
  await owner.waitForFunction(() => window.VildaDataImportExport?.getSaveReadiness?.().ready === true);
  await owner.evaluate(() => {
    window.__feedbackSaveCalls = 0;
    window.__feedbackSaveSettled = 0;
    const original = window.VildaVault.savePatient;
    window.__feedbackRealSave = original;
    window.VildaVault.savePatient = function (...args) {
      window.__feedbackSaveCalls++;
      const result = original.apply(this, args);
      return Promise.resolve(result).finally(() => { window.__feedbackSaveSettled++; });
    };
  });
  return { owner, ids: fixture.ids };
}

test('wolny zapis scala ponowne wywołanie, błąd pozostaje z Ponów, a ponowienie wykonuje rzeczywisty zapis', async ({ page }) => {
  const { owner } = await openMeasurement(page);
  await owner.evaluate(() => {
    const original = window.VildaVault.savePatient;
    window.__delayedSaveCalls = 0;
    window.VildaVault.savePatient = async function (...args) {
      window.__delayedSaveCalls++;
      await new Promise(resolve => { window.__releaseSave = resolve; });
      return original.apply(this, args);
    };
    window.__pendingSave1 = window.saveUserData();
    window.__pendingSave2 = window.saveUserData();
  });
  await expect.poll(() => owner.evaluate(() => window.__delayedSaveCalls)).toBe(1);
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saving');
  await owner.evaluate(async () => { window.__releaseSave(); await Promise.all([window.__pendingSave1, window.__pendingSave2]); });
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saved');
  // The injected Vault error must reach Vault, after the previous save's
  // own restoration has settled, rather than exercise the restore guard.
  await owner.waitForFunction(() => window.VildaDataImportExport?.getSaveReadiness?.().ready === true);

  await owner.evaluate(() => {
    window.VildaVault.savePatient = async () => { throw new Error('Fikcyjny błąd zapisu E2E'); };
    return window.saveUserData();
  });
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'error');
  await expect(page.locator(TOAST)).toContainText('Fikcyjny błąd zapisu E2E');
  await page.clock.fastForward(6100);
  await expect(page.locator(TOAST)).toBeVisible();
  await expect(owner.locator('#height')).toHaveValue('159');
  await expect(owner.locator('#weight')).toHaveValue('47');
  await owner.evaluate(() => { window.VildaVault.savePatient = window.__feedbackRealSave; });
  await page.locator('#vildaSaveFeedbackRetry').click();
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saved');
});

test('SPA: spóźniony błąd ukrytej ramki nie trafia do nowej strony ani na jej chip', async ({ page }) => {
  const { owner } = await openMeasurement(page, { shell: true });
  await owner.evaluate(() => {
    window.VildaVault.savePatient = () => new Promise((resolve, reject) => { window.__rejectOldSave = reject; });
    window.__oldSave = window.saveUserData();
  });
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saving');
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(page.locator(TOAST)).toBeHidden();
  await owner.evaluate(async () => { window.__rejectOldSave(new Error('Fikcyjny spóźniony błąd E2E')); await window.__oldSave; });
  await expect(page.locator(TOAST)).toBeHidden();
  expect(await docpro.evaluate(() => window.VildaSaveStatusIndicator.getState())).not.toBe('error');
});

test('edycja podczas wolnego zapisu zachowuje oba pomiary w sejfie i potwierdza tylko nowszy zapis', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { owner, ids } = await openMeasurement(page);
  const snapshotCount = await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.length, ids.a);
  await owner.evaluate(() => {
    const original = window.VildaVault.savePatient;
    window.__editedSaveCalls = [];
    window.__editedSaveRelease = [];
    window.__editedSaveOutcomes = [];
    window.__editedSaveAcknowledgements = 0;
    window.VildaVault.savePatient = async function (...args) {
      const index = window.__editedSaveCalls.length;
      window.__editedSaveCalls.push(JSON.parse(JSON.stringify(args[0])));
      await new Promise(resolve => { window.__editedSaveRelease[index] = resolve; });
      // Only delay the call; encryption, merge and storage are the real vault.
      const result = await original.apply(this, args);
      window.__editedSaveOutcomes[index] = result;
      return result;
    };
    window.__editedSaveObserver = new MutationObserver(records => {
      for (const record of records) for (const added of record.addedNodes) {
        if (added.nodeType === Node.ELEMENT_NODE && added.id === 'vildaSaveFeedback'
          && added.dataset.state === 'saved') window.__editedSaveAcknowledgements++;
      }
    });
    window.__editedSaveObserver.observe(document.body, { childList: true });
  });

  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => owner.evaluate(() => window.__editedSaveCalls.length)).toBe(1);
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saving');
  const firstEditRevision = await owner.evaluate(() => window.VildaSaveFeedback.capture().editRevision);
  await owner.locator('#height').fill('160');
  await owner.locator('#height').blur();
  expect(await owner.evaluate(() => window.VildaSaveFeedback.capture().editRevision)).toBeGreaterThan(firstEditRevision);
  await expect(page.locator(TOAST)).toBeHidden();
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => owner.evaluate(() => window.__editedSaveCalls.length)).toBe(2);
  expect(await owner.evaluate(() => window.__editedSaveCalls.map(data => data.user.height))).toEqual([159, 160]);
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saving');

  await owner.evaluate(() => { window.__editedSaveRelease[0](); });
  await expect.poll(() => owner.evaluate(() => window.__feedbackSaveSettled)).toBe(1);
  await expect.poll(() => owner.evaluate(() => Boolean(window.__editedSaveOutcomes[0]))).toBe(true);
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saving');
  expect(await owner.evaluate(() => window.__editedSaveAcknowledgements)).toBe(0);
  await expect(owner.locator('#height')).toHaveValue('160');
  expect(await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload.user.height, ids.a)).toBe(159);

  await owner.evaluate(() => { window.__editedSaveRelease[1](); });
  await expect.poll(() => owner.evaluate(() => window.__feedbackSaveSettled)).toBe(2);
  await expect(page.locator(TOAST)).toHaveAttribute('data-state', 'saved');
  await expect.poll(() => owner.evaluate(() => window.__editedSaveAcknowledgements)).toBe(1);
  const saved = await owner.evaluate(async id => {
    const record = await window.VildaVault.getPatient(id);
    return { count: record.snapshots.length, heights: record.snapshots.slice(0, 2).map(snapshot => snapshot.payload.user.height) };
  }, ids.a);
  expect(saved).toEqual({ count: snapshotCount + 2, heights: [160, 159] });
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  expect(await owner.evaluate(() => window.__editedSaveOutcomes.map(result => result.patientId))).toEqual([ids.a, ids.a]);
  await owner.evaluate(() => { window.__editedSaveObserver.disconnect(); });
});
