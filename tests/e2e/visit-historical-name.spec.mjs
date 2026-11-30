import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test('korekta pomiaru zachowuje jawne imię i nazwisko historycznej wizyty', async ({ page }) => {
  test.setTimeout(150_000);
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const { patientId, historical, latest } = await frame.evaluate(async () => {
    const patientId = crypto.randomUUID(), visits = [];
    for (const [date, lastName, weight] of [
      ['2026-09-15', 'Testowa Historyczna', 35], ['2026-11-15', 'Testowa Obecna', 38],
    ]) {
      const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: date });
      const user = { firstName: 'Łucja Maria', lastName, sex: 'F', dobISO: '2014-05-22',
        measuredAtISO: date, height: 145, weight };
      await window.VildaVault.savePatient({ version: 1, name: lastName + ' Łucja Maria', user, visit },
        { patientId, dedup: false });
      visits.push(visit.visitId);
    }
    return { patientId, historical: visits[0], latest: visits[1] };
  });
  const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
  const forVisit = (records, id) => records.find(s => s.payload.visit.visitId === id);
  const before = await snapshots();
  await choosePatient(frame, 'Łucja');
  await openVisitAnalysis(frame, 'restore', historical);
  await expect(frame.locator('#weight')).toHaveValue('35');
  await frame.locator('#weight').fill('36');
  await frame.locator('#weight').blur();
  await page.locator('aside.sidebar-v2 #saveDataBtnSidebar').click();
  await expect.poll(async () => forVisit(await snapshots(), historical)?.payload.user.weight).toBe(36);
  const after = await snapshots();
  expect(after).toHaveLength(2);
  expect(forVisit(after, historical).payload.user).toMatchObject({ firstName: 'Łucja Maria', lastName: 'Testowa Historyczna' });
  expect(forVisit(after, latest)).toEqual(forVisit(before, latest));
});
