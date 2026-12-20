import { test, expect } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

async function restore(frame, id) {
  await loadPatient(frame, id, 'restore');
  await readyForPatient(frame);
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaPersistence.isAutosaveSuppressed());
}

async function openEditor(frame, tool) {
  if (tool === 'growth') {
    const dialog = await otworzPomiaryWzrostu(frame);
    return { dialog, body: dialog, field: dialog.locator('[data-growth-history-field="3"]:enabled') };
  }
  const tools = frame.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  const body = dialog.frameLocator('iframe[data-home-tool-draft]');
  return { dialog, body, field: body.locator('.vhome-tool-intake-row input.intake-wt:enabled') };
}

async function checkWeight(frame, tool, before, after, dated = false) {
  const { dialog, body, field } = await openEditor(frame, tool);
  if (dated && tool === 'intake') {
    await expect(body.locator('.vhome-tool-intake-row input.intake-ageY:enabled')).toHaveJSProperty('readOnly', true);
  }
  await expect(field).toHaveValue(String(before));
  if (after !== undefined) {
    await field.fill(String(after));
    await field.blur();
  }
  const name = after === undefined ? 'Anuluj' : 'Zastosuj dane';
  await dialog.getByRole('button', { name, exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function loadFixture(frame, patient) {
  const id = await frame.evaluate(async payload => {
    payload.visit = window.VildaVisitContext.create({ clinicalDateISO: '2026-06-17' });
    return (await window.VildaVault.savePatient(payload, { dedup: false })).patientId;
  }, patient);
  await restore(frame, id);
  return id;
}

const current = frame => frame.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly());

function expectShared(payload, point, uid) {
  const expected = { ...point, uid: uid ?? expect.stringMatching(/\S/) };
  const history = rows => rows.filter(row => row.ageMonths === point.ageMonths);
  const growth = history(payload.advanced.data.measurements);
  expect(growth).toMatchObject([expected]);
  expect(history(payload.intake.history)).toMatchObject([{ ...expected, uid: growth[0].uid }]);
  expect(payload.user).toMatchObject({ height: 158, weight: 46 });
  return growth[0].uid;
}

for (const [source, editor, dateISO] of [
  ['growth', 'intake'],
  ['intake', 'growth'],
  ['growth', 'intake', '2022-06-17'],
]) {
  test(`Starszy pomiar bez UID (${source} → ${editor}, ${dateISO || 'bez daty'}) pozostaje wspólny po dwóch zapisach`, async ({ page }) => {
    test.setTimeout(180_000);
    let frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const patient = fictionalPatient();
    delete patient.chartCreator;
    const point = { ageMonths: 108, height: 135, weight: 29.1 };
    if (dateISO) point.dateISO = dateISO;
    const history = [{ ...point, ageYears: 9 }];
    if (source === 'growth') patient.advanced.data.measurements = history;
    else {
      delete patient.advanced;
      patient.intake = { history };
    }
    const id = await loadFixture(frame, patient);

    // Po pierwszym zapisie istnieją już obie historie. Druga korekta sprawdza trwałość powiązania.
    let uid;
    for (const weight of [20, 21]) {
      await checkWeight(frame, editor, point.weight, weight, !!dateISO);
      point.weight = weight;
      uid = expectShared(await current(frame), point, uid);
      const saved = await saveVisit(page, frame, id);
      expectShared(saved.payload, point, uid);

      await page.reload({ waitUntil: 'load' });
      frame = await shellFrame(page);
      await readyForPatient(frame);
      await restore(frame, id);
      expectShared(await current(frame), point, uid);
      await checkWeight(frame, source, weight);
      const timeline = await frame.evaluate(async id => {
        const events = await window.VildaVault.listPatientTimelineEvents(id);
        return events.filter(event => event.type === 'measurement' && event.ageMonths === 108);
      }, id);
      expect(timeline).toMatchObject([{ ...point, uid }]);
    }
    await checkWeight(frame, editor, point.weight);
    if (dateISO) {
      // Ten sam wiek w pełnych miesiącach. Zmienia się tylko dzień.
      const dialog = await otworzPomiaryWzrostu(frame);
      await dialog.locator('[data-growth-calendar]').click();
      await dialog.locator('[data-growth-day="2022-06-18"]').click();
      await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
      await expect(dialog).toBeHidden();
      point.dateISO = '2022-06-18';
      expectShared(await current(frame), point, uid);
      expectShared((await saveVisit(page, frame, id)).payload, point, uid);
    }
  });
}

for (const editor of ['intake', 'growth']) {
  test(`Usunięcie pomiaru w ${editor} zachowuje drugą obserwację o tym samym wieku i wymiarach`, async ({ page }) => {
    test.setTimeout(120_000);
    const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const patient = fictionalPatient();
    delete patient.chartCreator;
    const point = { ageMonths: 108, height: 135, weight: 29.1 };
    const first = { ...point, ageYears: 9, uid: 'm-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
    const other = { ...point, ageYears: 9, uid: 'm-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' };
    patient.advanced.data.measurements = [first, other];
    patient.intake = { history: [{ ...other }, { ...first }] };
    const id = await loadFixture(frame, patient);

    const { dialog, body } = await openEditor(frame, editor);
    const remove = body.getByRole('button', { name: 'Usuń pomiar', exact: true });
    await expect(remove).toHaveCount(2);
    await remove.first().click();
    await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dialog).toBeHidden();
    const remaining = editor === 'intake' ? first : other;
    expectShared((await saveVisit(page, frame, id)).payload, point, remaining.uid);
    await restore(frame, id);
    expectShared(await current(frame), point, remaining.uid);
  });
}
