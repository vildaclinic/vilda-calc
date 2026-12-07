import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { patientRecord, saveVisit } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block' });

const days = ['2023-06-18', '2023-06-24'];

async function correctMeasurement(frame, originalHeight, day) {
  const actions = frame.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  const row = actions.locator('..').filter({ hasText: String(originalHeight) });
  await row.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const dialog = frame.locator('.vilda-quick-measure-overlay');
  await expect(dialog).toContainText('Popraw pomiar');
  await dialog.locator('input[type=date]').fill(day);
  const dimensions = dialog.locator('input[inputmode=decimal]');
  await dimensions.nth(0).fill('142');
  await dimensions.nth(1).fill('34');
  await dialog.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('Karta: dwie korekty pomiarów w różne dni pozostają w starszej wizycie po F5 i zapisie obwodów @historia-pomiarow', async ({ page }, info) => {
  test.setTimeout(180_000);
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const a = fictionalPatient();
  a.advanced.data.measurements = [{ ageMonths: 84, height: 124, weight: 24 }, { ageMonths: 108, height: 135, weight: 30 }];
  const b = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a, b });
  let { frame } = fixture;
  const { ids } = fixture;
  const other = await patientRecord(frame, ids.b);
  const [original] = (await patientRecord(frame, ids.a)).snapshots;
  const history = async () => (await patientRecord(frame, ids.a)).snapshots
    .find(s => s.snapshotId === original.snapshotId).payload.advanced.data.measurements;

  await openPatientOverview(frame, ids.a);
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  await correctMeasurement(frame, 124, days[0]);
  await expect.poll(async () => (await history()).map(m => m.dateISO)).toContain(days[0]);
  await correctMeasurement(frame, 135, days[1]);

  await expect.poll(async () => (await history()).map(m => m.dateISO).sort()).toEqual(days);
  const corrected = await history();
  expect(corrected).toHaveLength(2);
  for (const day of days) {
    expect(corrected.find(m => m.dateISO === day)).toMatchObject({
      uid: expect.stringMatching(/^m-.+/), ageMonths: 120, height: 142, weight: 34,
    });
  }
  expect(new Set(corrected.map(m => m.uid)).size).toBe(2);
  expect(await patientRecord(frame, ids.b)).toEqual(other);

  // A second visit makes the corrected snapshot historical. Both real corrections above
  // acted on the head that the patient's measurement editor actually updates.
  const { historicalVisit, newerSnapshot } = await frame.evaluate(async ({ patientId, originalId }) => {
    const vault = window.VildaVault;
    const earlier = (await vault.getPatientVisits(patientId)).find(v => v.snapshotId === originalId);
    const next = structuredClone((await vault.getPatient(patientId)).snapshots[0].payload);
    next.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: '2026-07-17' });
    next.user.measuredAtISO = '2026-07-17';
    next.user.ageMonths = 1;
    next.user.height = 159;
    next.advanced.data.measurements = [];
    const saved = await vault.savePatient(next, { patientId, dedup: false });
    return { historicalVisit: earlier.visitId, newerSnapshot: saved.snapshotId };
  }, { patientId: ids.a, originalId: original.snapshotId });
  expect(newerSnapshot).not.toBe(original.snapshotId);
  expect(await history()).toEqual(corrected);
  const newer = (await patientRecord(frame, ids.a)).snapshots.find(s => s.snapshotId === newerSnapshot);

  await openPatientOverview(frame, ids.a);
  await openVisitAnalysis(frame, 'restore', historicalVisit);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showResumedVisitAnalysis(frame);
  const identity = await frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  expect(identity).toMatchObject({ mode: 'edit', visitId: historicalVisit, snapshotId: original.snapshotId });
  expect(await history()).toEqual(corrected);
  let formAfterReload = [];
  const expectedRows = days.map(() => ({ ageMonths: 120, height: 142, weight: 34 }));
  await expect.soft.poll(async () => {
    formAfterReload = await frame.locator('#advMeasurements .measure-row').evaluateAll(rows => rows.map(row => {
      const number = selector => Number.parseFloat(row.querySelector(selector).value);
      return { ageMonths: (number('.adv-age-years') || 0) * 12 + (number('.adv-age-months') || 0),
        height: number('.adv-height'), weight: number('.adv-weight') };
    }).filter(row => row.ageMonths === 120 && row.height === 142 && row.weight === 34));
    return formAfterReload;
  }, { message: 'Dwa odrębne pomiary w formularzu po F5, przed zmianą obwodów' }).toEqual(expectedRows);
  const tools = frame.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await frame.locator('[data-home-tool="whr"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  const draft = dialog.frameLocator('iframe[data-home-tool-draft]');
  await draft.getByRole('spinbutton', { name: 'Obwód talii · cm' }).fill('70');
  await draft.getByRole('spinbutton', { name: 'Obwód bioder · cm' }).fill('80');
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  const saved = await saveVisit(page, frame, ids.a);
  expect(saved.snapshotId).toBe(original.snapshotId);
  expect(saved.payload.user).toMatchObject({ waist: 70, hip: 80 });
  const after = await patientRecord(frame, ids.a);
  const otherAfter = await patientRecord(frame, ids.b);
  const newerAfter = after.snapshots.find(s => s.snapshotId === newerSnapshot);
  await info.attach('dwie-korekty-pomiarow', { contentType: 'application/json', body: JSON.stringify({
    patientId: ids.a, visitId: historicalVisit, snapshotId: saved.snapshotId,
    originalRevision: identity.revision, savedRevision: saved.rev,
    before: corrected, formAfterReload, after: saved.payload.advanced.data.measurements,
    edited: { waist: saved.payload.user.waist, hip: saved.payload.user.hip },
    newerSnapshotId: newerSnapshot, otherPatientId: ids.b,
  }, null, 2) });
  expect(newerAfter).toEqual(newer);
  expect(otherAfter).toEqual(other);
  expect(saved.payload.advanced.data.measurements).toEqual(corrected);
});
