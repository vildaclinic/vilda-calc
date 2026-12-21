import { expect } from '@playwright/test';
import { CLEAR_CALCULATION, clearFromMenu } from './clear-current-state-fixture.mjs';
import { closeChromeMenu, visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { bezBaneraZgody, wybierzBadanie } from './lab-historia-dane.mjs';

// Guest forms and fictional numbers only: these regressions never create or unlock a vault.
export async function prepareLabReset(page, { standalone = false } = {}) {
  await bezBaneraZgody(page);
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:')
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    window.__labSessionResetEvents = [];
    window.__labSessionResetPings = [];
    window.addEventListener('storage', event => {
      if (event.key === 'vilda-shell-clear-ping-v1' && event.newValue) {
        window.__labSessionResetPings.push(JSON.parse(event.newValue).tabId);
      }
    });
    window.addEventListener('vilda:user-state-cleared', event => {
      window.__labSessionResetEvents.push(event.detail?.source || '');
    });
  });
  await page.goto(standalone ? '/przelicznik-jednostek.html' : '/app.html#/lab', { waitUntil: 'domcontentloaded' });
  // Standalone conversion works without loading authentication or opening a vault.
  if (standalone) {
    await expect(page.locator('#labSubstance')).toBeVisible();
    await page.waitForFunction(() => typeof window.LabUnitConverter?.find === 'function');
    return page;
  }
  const guest = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (!await page.evaluate(() => window.VildaGuestMode === true)) {
    await expect(guest).toBeVisible();
    await guest.click();
  }
  await page.waitForFunction(() => window.VildaGuestMode === true
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  return labResetFrame(page);
}

export async function labResetFrame(page) {
  await expect(page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]')).toBeVisible();
  const frame = page.frame({ url: /\/przelicznik-jednostek\.html/u });
  // Lab reveals its form at DOMContentLoaded, after the shell has shown the iframe.
  await frame.waitForLoadState('domcontentloaded');
  await expect(frame.locator('#labSubstance')).toBeVisible();
  await frame.waitForFunction(() => typeof window.LabUnitConverter?.find === 'function');
  return frame;
}

export async function navigateResetForm(page, label, route) {
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('link', { name: label, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app\\.html#/${route}$`, 'u'));
  await closeChromeMenu(page);
  if (route === 'lab') return labResetFrame(page);
  const iframe = page.locator('iframe.app-pane[title="Start"]');
  await expect(iframe).toBeVisible();
  const start = await (await iframe.elementHandle()).contentFrame();
  await start.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  const guest = start.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await guest.isVisible()) await guest.click();
  await start.waitForFunction(() => window.VildaGuestMode === true && !document.documentElement.classList.contains('vilda-auth-locked')
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending());
  return start;
}

export async function fillLabResetForm(frame) {
  await wybierzBadanie(frame, 'cortisol', 'Kortyzol');
  await frame.locator('#labValue').fill('10');
  await frame.locator('#labMeasTimePills [data-value="midnight"]').click();
  await frame.locator('#labMeasProtocol').selectOption('post_dst');
  if (!await frame.locator('#labPatientOverride').isVisible()) await frame.locator('#labPatientToggle').click();
  await frame.locator('#labOverrideSex').selectOption('F');
  await frame.locator('#labOverrideAge').fill('30');
  await frame.locator('#labOverrideAgeMonths').fill('3');
  // P-E2-MENARCHE: lokalny wiek menarche (pole widać tylko dla estradiolu u nieletniej) wpisany wprost w pole,
  // żeby czyszczenie formularza miało co wyczyścić (expectLabReset sprawdza, że pole jest puste).
  await frame.locator('#labOverrideMenarcheAge').evaluate((pole) => {
    pole.value = '11,5';
    pole.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(frame.locator('#labOverrideMenarcheAge')).toHaveValue('11,5');
  await expect(frame.locator('#labMeasTime')).toHaveValue('midnight');
  await expect(frame.locator('#labMeasProtocol')).toHaveValue('post_dst');
  await expect(frame.locator('#labResultSection')).not.toHaveClass(/is-empty/u);
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readPreferenceRaw('LAB_CONV_SUBSTANCE'))).toBe('cortisol');
}

export async function expectLabReset(frame) {
  for (const id of ['labSubstance', 'labValue', 'labOverrideSex', 'labOverrideAge', 'labOverrideAgeMonths',
    'labOverrideCycle', 'labOverrideTanner', 'labOverrideMenarcheAge']) {
    await expect(frame.locator(`#${id}`), id).toHaveValue('');
  }
  expect(await frame.evaluate(() => ['labMeasTime', 'labMeasProtocol', 'labMeasMethod'].map(id => document.getElementById(id).value))).toEqual(['', '', '']);
  await expect(frame.locator('#labSubstanceClear')).toBeHidden();
  await expect(frame.locator('#labResultSection')).toHaveClass(/is-empty/u);
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readPreferenceRaw('LAB_CONV_SUBSTANCE') || '')).toBe('');
}

export async function fillResetStart(frame) {
  await frame.locator('#age').fill('31');
  await frame.locator('#height').fill('171');
  await frame.locator('#weight').fill('71');
}

export async function clearStartForm(page, frame, action) {
  if (action === 'main') await frame.locator('#clearAllDataBtn').click();
  else await clearFromMenu(page, CLEAR_CALCULATION);
  await expect(frame.locator('#age')).toHaveValue('');
  await expect(frame.locator('#height')).toHaveValue('');
  // Ostatnia aktualizacja po wyczyszczeniu zmienia WHO na OLAF.
  // Przejście do Lab musi działać także po tej zmianie, bez aktywnej karty.
  await expect(frame.locator('#sourceOlaf')).toBeChecked();
  expect(await frame.evaluate(() => ({
    conflict: window.VildaAdvancedGrowth.calculationSourceConflict(window.advancedGrowthData, 'OLAF'),
    pending: window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(),
  }))).toEqual({ conflict: false, pending: false });
}

export async function globalLabReset(page, action) {
  const lab = await prepareLabReset(page);
  await fillLabResetForm(lab);
  const labMenu = await visibleChromeMenu(page);
  // The guest lab can reset its own measurement. Cancel leaves it intact.
  const clear = labMenu.getByRole('button', { name: 'Wyczyść', exact: true });
  await expect(clear).toHaveAttribute('data-clear-mode', 'local');
  await expect(clear).toHaveAttribute('data-clear-key', 'labClearBtn');
  const cancelled = page.waitForEvent('dialog').then(async dialog => {
    const prompt = dialog.message();
    await dialog.dismiss();
    expect(prompt).toContain('pojedynczego badania');
  });
  await Promise.all([cancelled, clear.click()]);
  await expect(page.locator('#vildaClearRecovery')).toBeHidden();
  await expect(lab.locator('#labValue')).toHaveValue('10');
  await expect(lab.locator('#labOverrideAge')).toHaveValue('30');
  expect(await lab.evaluate(() => window.__labSessionResetEvents)).not.toContain('shell.clear-all');
  const start = await navigateResetForm(page, 'Start', 'start');
  await fillResetStart(start);
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await clearStartForm(page, start, action);
  // Observe the already loaded, hidden laboratory frame before navigating back.
  // The event must also reach packages, pinning and other patient-context listeners.
  await expect.poll(() => lab.evaluate(() => window.__labSessionResetEvents)).toContain('shell.clear-all');
  await expectLabReset(lab);
  await navigateResetForm(page, 'Jednostki lab.', 'lab');
  await expectLabReset(lab);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectLabReset(await labResetFrame(page));
}
