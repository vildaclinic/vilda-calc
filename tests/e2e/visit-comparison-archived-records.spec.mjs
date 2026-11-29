import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

async function createVisitHistory(page, frame) {
  const patientId = await frame.evaluate(() => crypto.randomUUID());
  for (const [day, height, weight] of [
    ['2026-09-15', 150, 45], ['2026-10-15', 150.6, 45.5], ['2026-11-15', 151.2, 46.4],
  ]) {
    // Old records contain measurements but only the vault's actual save timestamp.
    // The September save is just after midnight in Warsaw, still September 14 in UTC.
    const savedAt = day === '2026-09-15' ? '2026-09-14T22:30:00Z' : day + 'T12:30:00Z';
    await page.clock.setSystemTime(new Date(savedAt));
    await frame.evaluate(async ({ patientId, day, height, weight }) => {
      const user = { firstName: 'Kalina', lastName: 'Fikcyjna', sex: 'F', dobISO: '2014-06-15',
        age: 12, ageMonths: Number(day.slice(5, 7)) - 6, height, weight };
      const payload = { version: 1, name: 'Kalina Fikcyjna', user, zscore: { dataSource: 'OLAF' } };
      if (day === '2026-11-15') {
        user.measuredAtISO = day;
        payload.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
      }
      await window.VildaVault.savePatient(payload, { patientId, dedup: false });
    }, { patientId, day, height, weight });
  }
  await page.clock.setSystemTime(new Date('2026-11-29T12:30:00Z'));
  const visits = await frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
    .map(row => ({ id: row.visitId, origin: row.origin, dateSource: row.dateSource })), patientId);
  expect(visits.map(row => row.dateSource || row.origin)).toEqual(['explicit', 'savedAt', 'savedAt']);
  return { patientId, novemberVisitId: visits[0].id, octoberVisitId: visits[1].id };
}

for (const { label, width, touch } of [
  { label: 'komputer', width: 1440, touch: false },
  { label: 'wąski telefon', width: 320, touch: true },
]) {
  test.describe(label, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });
    test('wybiera archiwalny pomiar w listopadowej Analizie bez zmiany historii', async ({ page }) => {
      test.setTimeout(120_000);
      await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
      const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
      const { patientId, novemberVisitId, octoberVisitId } = await createVisitHistory(page, frame);
      const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
      const before = await snapshots();
      await choosePatient(frame, 'Kalina');

      const header = frame.locator('#vhomeGabinetHeader');
      const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
      const card = frame.locator('#vhomeVisitComparison');
      const selector = card.getByRole('combobox', { name: 'Wybierz zapis do porównania' });
      const details = card.getByRole('button', { name: 'Szczegóły porównania' });
      const rateOrInterval = /\d+(?:[.,]\d+)?\s*(?:dni\b|cm\s*\/\s*rok)/;
      async function expectAutomatic() {
        await expect(selector).toHaveValue('');
        await expect(card.locator('.vcomp-state')).toContainText('2 zapisy bez potwierdzonej daty wizyty');
        await expect(card.locator('.vcomp-state')).toContainText('Każdy z tych zapisów zawiera pomiary');
        await expect(details).toBeHidden();
      }
      async function selectRecord(day, weightPair, heightPair) {
        const option = selector.getByRole('option', { name: new RegExp(day.replaceAll('.', '\\.')) });
        await expect(option).toHaveText(/Data zapisu/i);
        await selector.selectOption({ label: await option.innerText() });
        await expect(card.getByRole('heading', { name: 'Porównanie z wybranym zapisem' })).toBeVisible();
        const sources = card.locator('.vcomp-sources');
        await expect(sources).toContainText(/Data zapisu/i);
        await expect(sources).toContainText(day);
        await expect(sources).toContainText('15.11.2026');
        await expect(card.getByRole('row', { name: /Masa ciała/ }).getByRole('cell')).toHaveText(weightPair);
        await expect(card.getByRole('row', { name: /Wzrost/ }).getByRole('cell')).toHaveText(heightPair);
        await expect(card).not.toContainText(rateOrInterval);
        await expect.poll(() => card.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }

      async function editFromHistory(visitId, heading) {
        await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
        const history = frame.locator('#vhomeVisitHistory');
        await history.getByRole('button', { name: 'Lista', exact: true }).click();
        await expect(history.locator('.vhs-list button[data-visit-id]')).toHaveCount(3);
        await history.locator(`.vhs-list button[data-visit-id="${visitId}"]`).click();
        const sheet = frame.locator('#vhomeVisitDetail');
        await expect(sheet.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        await sheet.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
        await expect.poll(() => frame.evaluate(id => {
          const state = window.VildaHomeEncounter.state(id);
          return [state.mode, state.visitId];
        }, patientId), { timeout: 30_000 }).toEqual(['edit', visitId]);
      }
      const saveStatus = () => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);

      await analysis.click();
      await expectAutomatic();
      await expect(selector.getByRole('option')).toHaveCount(3);
      await selectRecord('15.09.2026', ['45', '46,4', '+1,4'], ['150', '151,2', '+1,2']);
      await details.click();
      const dialog = frame.locator('#vhomeVisitComparisonDialog');
      await expect(dialog.locator('.vcomp-sources')).toContainText(/Data zapisu 15\.09\.2026,?\s+00:30/);
      await expect(dialog.getByRole('columnheader', { name: 'Wybrany zapis' })).toBeVisible();
      await expect(dialog.getByRole('row', { name: /Masa ciała/ }).getByRole('cell')).toHaveText(['45', '46,4', '+1,4']);
      await expect(dialog).not.toContainText(rateOrInterval);
      await expect.poll(() => dialog.locator('.vhome-dialog-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await selectRecord('15.10.2026', ['45,5', '46,4', '+0,9'], ['150,6', '151,2', '+0,6']);
      await selector.selectOption({ label: 'Porównanie automatyczne' });
      await expectAutomatic();

      await expect.poll(saveStatus).toBe('saved');
      await editFromHistory(novemberVisitId, 'Wizyta z 15.11.2026');
      await expect(frame.locator('#weight')).toBeEditable();
      await analysis.click();
      await expectAutomatic();
      await selectRecord('15.10.2026', ['45,5', '46,4', '+0,9'], ['150,6', '151,2', '+0,6']);
      await expect.poll(saveStatus).toBe('saved');
      await editFromHistory(octoberVisitId, 'Zapis z 15.10.2026');
      await expect(frame.locator('#weight')).toHaveValue('45.5');
      await expect(card.getByRole('heading', { name: 'Zmiana od poprzedniej wizyty' })).toBeVisible();
      await expect(card.getByRole('heading', { name: 'Porównanie z wybranym zapisem' })).toBeHidden();
      expect(await snapshots()).toEqual(before);
    });
  });
}

test('zamyka porównanie po usunięciu wybranego zapisu w drugiej karcie', async ({ page, context }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const { patientId, novemberVisitId, octoberVisitId } = await createVisitHistory(page, frame);
  await choosePatient(frame, 'Kalina');
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  const [otherTab] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => window.open('/index.html', '_blank')),
  ]);
  await otherTab.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await page.bringToFront();
  const card = frame.locator('#vhomeVisitComparison');
  const selector = card.getByRole('combobox', { name: 'Wybierz zapis do porównania' });
  await selector.selectOption(octoberVisitId);
  await card.getByRole('button', { name: 'Szczegóły porównania' }).click();
  const details = frame.locator('#vhomeVisitComparisonDialog');
  await expect(details.getByRole('row', { name: /Masa ciała/ }).getByRole('cell')).toHaveText(['45,5', '46,4', '+0,9']);

  await otherTab.evaluate(async ({ patientId, octoberVisitId }) => {
    const vault = window.VildaVault;
    const record = (await vault.getPatientVisits(patientId)).find(row => row.visitId === octoberVisitId);
    await vault.moveVisitToTrash(patientId, octoberVisitId, { snapshotId: record.snapshotId, revision: record.rev, isCurrent: () => true });
  }, { patientId, octoberVisitId });

  await expect(details).toBeHidden();
  await expect(selector).toHaveValue('');
  await expect(selector.getByRole('option')).toHaveCount(2);
  await expect(selector.locator(`option[value="${octoberVisitId}"]`)).toHaveCount(0);
  await expect(card.locator('.vcomp-state')).toContainText('1 zapis bez potwierdzonej daty wizyty');
  expect(await frame.evaluate(() => {
    const id = sessionStorage.getItem('vildaCurrentPatientId');
    return { patientId: id, visitId: window.VildaHomeEncounter.state(id).visitId };
  })).toEqual({ patientId, visitId: novemberVisitId });
});
