import { test, expect } from '../support/test-czas.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaBadania, sekcjaBadan, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { pointViewport, expectSameViewport, showCharts } from '../support/lab-chart-m1.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

async function labInShell(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/^(?!http:\/\/127\.0\.0\.1:)/, route => route.abort());
  const { frame, ids: patients } = await createFictionalVault(page, { shell: true });
  const ids = await frame.evaluate(async patientId => {
    const ids = {};
    for (const [key, test, value, norm, date] of [
      ['tsh1', 'TSH', '0,99', '0,5–4,3 mIU/L', '2026-04-08'],
      ['tsh2', 'TSH', '12', '0,5–4,3 mIU/L', '2026-06-13'],
      ['ft4', 'fT4', '4', '12,9–20,6 pmol/L', '2026-06-13'],
    ]) ids[key] = (await window.VildaVault.savePatientNote({
      patientId, category: 'wynik-badania', title: 'Fikcyjny wynik ' + key,
      body: '', clinicalDateISO: date,
      labResult: { test, testKey: test.toLowerCase(), value, valueNum: Number(value.replace(',', '.')),
        unit: test === 'TSH' ? 'mIU/L' : 'pmol/L', norm },
    })).id;
    return ids;
  }, patients.a);
  const notes = () => frame.evaluate(async patientId => JSON.stringify(
    (await window.VildaVault.listPatientNotesForPatient(patientId)).sort((a, b) => a.id.localeCompare(b.id))), patients.a);
  const before = await notes();
  await openPatientOverview(frame, patients.a);
  await wybierzZakladkeKarty(frame, 'lab');
  await czekajNaBadania(frame);
  const section = sekcjaBadan(frame);
  await expect(section.locator('.vilda-lab-hist-result-row')).toHaveCount(3);
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  return { frame, section, ids, before, notes };
}

async function painted(page, frame) {
  await frame.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  // The child MutationObserver projects overlay state to the parent in its
  // next frame. Wait for that real cycle before checking a dock that stays open.
  await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
}

test('390px shell: M1 keeps the dock interactive; full Details still hides it and returns to the same chart', async ({ page }) => {
  test.setTimeout(360_000);
  const { frame, section, ids, before, notes } = await labInShell(page);
  await showCharts(section, { tap: true });
  const point = section.locator(`.vilda-lab-result-chart-point[data-note-id="${ids.tsh1}"]`);
  await point.evaluate(node => node.closest('article').scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
  await painted(page, frame);
  const position = await pointViewport(point);
  const bounds = await point.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const frameReceivesTouch = await page.evaluate(([x, y]) =>
    document.elementFromPoint(x, y)?.matches('iframe.app-pane'), [x, y]);
  expect(frameReceivesTouch).toBe(true);
  await page.touchscreen.tap(x, y);
  await expect(frame.locator('.vilda-lab-point-preview-bubble strong')).toHaveText('0,99');
  await expect(point).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.locator('dialog.vilda-result-details-dialog[open]')).toHaveCount(0);
  await painted(page, frame);
  await expect(page.locator('html')).not.toHaveClass(/vilda-pane-modal-open/);
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  expectSameViewport(position, await pointViewport(point));
  expect(await page.locator('#mobileBottomDock').evaluate(dock => {
    const bounds = dock.getBoundingClientRect();
    return dock.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
  }), 'the native hit target at the dock is the dock, not the frame').toBe(true);

  const details = point.locator('xpath=ancestor::article[1]').locator('.vilda-lab-hist-chart-details');
  await details.tap();
  await expect(frame.locator('#labResultDetailsDialog')).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/vilda-pane-modal-open/);
  await expect(page.locator('#mobileBottomDock')).toBeHidden();
  expect(await page.locator('#mobileBottomDock').evaluate(dock => {
    const bounds = dock.getBoundingClientRect();
    return dock.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
  })).toBe(false);
  await frame.locator('#labResultDetailsDialog .vilda-lab-hist-details-close').tap();
  await expect(page.locator('html')).not.toHaveClass(/vilda-pane-modal-open/);
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  expectSameViewport(position, await pointViewport(point));
  expect(await notes()).toBe(before);

  // An actual dock navigation must also work while the small preview is open.
  await point.tap();
  await expect(frame.locator('.vilda-lab-point-preview-bubble')).toBeVisible();
  await painted(page, frame);
  await page.locator('#mobileBottomDock').getByText('DocPro', { exact: true }).tap();
  const docpro = await shellFrame(page, 'DocPro');
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('html')).toBeVisible();
});
