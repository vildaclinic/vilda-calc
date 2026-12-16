import { test, expect } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

async function records(frame) {
  return frame.evaluate(async () => {
    const vault = window.VildaVault;
    const patients = await vault.listPatients();
    const entries = await Promise.all(patients.map(async ({ patientId }) => [patientId, await vault.getPatient(patientId)]));
    return Object.fromEntries(entries);
  });
}

async function docPro(page) {
  await page.locator('a.sidebar-link[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const pane = await shellFrame(page, 'DocPro');
  await readyForPatient(pane);
  const confirm = pane.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await pane.waitForFunction(() => window.VildaDocproStatePersistence?.isReady()
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && window.VildaDocproVisitGuard && !window.VildaDocproVisitGuard.isReadOnly());
  return pane;
}

function readDraft(pane) {
  return pane.evaluate(() => {
    const api = window.VildaDataImportExport;
    const summary = data => ({
      name: data?.name, height: data?.user?.height, weight: data?.user?.weight, visit: data?.visit,
    });
    return {
      patient: sessionStorage.getItem('vildaCurrentPatientId'),
      pending: api.hasUnconfirmedMainSessionWrite(),
      current: summary(api.captureCurrentUserDataReadOnly()),
      saved: summary(window.VildaPersistence.readMainSession()),
    };
  });
}

test('DocPro bez karty po odświeżeniu Startu zachowuje szkic tej samej wizyty i obie kartoteki', async ({ page }) => {
  test.setTimeout(180_000);
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const before = await records(frame);
  expect(Object.keys(before).sort()).toEqual([ids.a, ids.b].sort());

  const editor = await docPro(page);
  for (const [id, value] of Object.entries({
    lastName: 'Fikcyjny', firstName: 'Nowy', age: '13', ageMonths: '0', height: '151', weight: '85',
  })) await editor.locator('#' + id).fill(value);
  await editor.locator('#sex').selectOption('M');
  const data = { name: 'Fikcyjny Nowy', height: 151, weight: 85 };
  await expect.poll(() => readDraft(editor), { timeout: 15_000 }).toMatchObject({
    patient: null, pending: false, saved: { ...data, visit: { patientId: null, visitId: expect.any(String), origin: 'explicit' } },
  });
  const { visit } = (await readDraft(editor)).saved;
  const expected = { ...data, visit };
  const draft = { patient: null, pending: false, current: expected, saved: expected };
  await page.locator('a.sidebar-link[href="index.html"]').click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await readyForPatient(frame);
  await expect.poll(() => readDraft(frame)).toEqual(draft);

  // The form is unsaved. Accept only the browser's own leave warning.
  page.once('dialog', async dialog => {
    expect(dialog.type()).toBe('beforeunload');
    await dialog.accept();
  });
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await readyForPatient(start);
  await expect.poll(() => readDraft(start)).toEqual(draft);

  const reopened = await docPro(page);
  await expect.poll(() => readDraft(reopened)).toEqual(draft);
  await reopened.locator('#height').fill('152');
  await reopened.locator('#height').blur();
  const updated = { ...expected, height: 152 };
  await expect.poll(() => readDraft(reopened), { timeout: 15_000 }).toEqual({ ...draft, current: updated, saved: updated });
  expect(await records(start)).toEqual(before);
});
