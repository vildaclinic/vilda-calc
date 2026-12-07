import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

test.use({ serviceWorkers: 'block' });

test('F5 preserves the working measurements, visit and writable revision for a new and an edited visit', async ({ page }) => {
  test.setTimeout(180_000);
  await fixturePreferences(page);
  await page.goto('/index.html');
  await page.waitForFunction(() => window.VildaVault);
  await page.evaluate(() => VildaVault.createUser('Gabinet#E2e!29', { label: 'Fikcyjne konto', iterations: 10000 }));
  await navigateAsFictionalAccount(page, 'Gabinet#E2e!29', () => page.reload());
  await readyForPatient(page);
  const id = await page.evaluate(async () => {
    const entry = await VildaVault.savePatient({ name: 'Testowy Antoni', user: { lastName: 'Testowy', firstName: 'Antoni',
      sex: 'M', dobISO: '2014-06-10', age: 12, ageMonths: 0, height: 150, weight: 41 } }, { dedup: false });
    return entry.patientId;
  });
  await choosePatient(page, 'Antoni');
  const rows = () => page.evaluate(pid => VildaVault.getPatientVisits(pid), id);
  const state = () => page.evaluate(pid => VildaHomeEncounter.state(pid), id);
  const archived = await rows();
  const header = page.locator('#vhomeGabinetHeader');
  let workingId;
  for (const [mode, kg] of [['new', 48], ['edit', 49]]) {
    if (mode === 'new') await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
    else {
      await header.getByRole('button', { name: 'Opcje', exact: true }).click();
      await header.getByRole('button', { name: /^Edytuj wizytę z / }).click();
    }
    await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode, busy: false });
    const opened = await state();
    if (mode === 'new') workingId = opened.visitId;
    else expect(opened.visitId).toBe(workingId);
    await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
    await page.locator('#height').fill('159');
    await page.locator('#weight').fill(String(kg));
    await page.locator('#weight').blur();
    await navigateAsFictionalAccount(page, 'Gabinet#E2e!29', () => page.reload());
    await readyForPatient(page);
    await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode, busy: false, visitId: workingId,
      snapshotId: opened.snapshotId, revision: opened.revision });
    await expect(page.locator('#weight')).toHaveValue(String(kg));
    const finish = header.getByRole('button', { name: 'Zakończ wizytę', exact: true });
    await expect(finish).toBeEnabled();
    await finish.click();
    await expect.poll(async () => (await rows()).find(row => row.visitId === workingId)?.payload.user.weight).toBe(kg);
    await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'browse', busy: false });
    const visits = await rows();
    expect(visits).toHaveLength(archived.length + 1);
    expect(visits.find(row => row.visitId === archived[0].visitId)).toEqual(archived[0]);
    if (mode === 'edit') expect(visits.find(row => row.visitId === workingId)).toMatchObject({
      snapshotId: opened.snapshotId, rev: opened.revision + 1,
    });
  }
});
