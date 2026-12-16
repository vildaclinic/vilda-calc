import { expect, test } from '@playwright/test';
import { createFictionalAccount, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

async function createVisitHistory(page) {
  // Only the disposable standalone page writes these historical fixtures.
  await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true });
  const patientId = await page.evaluate(() => crypto.randomUUID());
  for (const [day, height, weight, waist] of [
    ['2026-09-15', 150, 45, null], ['2026-10-15', 150.6, 45.5, 62], ['2026-11-15', 151.2, 46.4, 63.5],
  ]) {
    // Old records contain measurements but only the vault's actual save timestamp.
    // The September save is just after midnight in Warsaw, still September 14 in UTC.
    const savedAt = day === '2026-09-15' ? '2026-09-14T22:30:00Z' : day + 'T12:30:00Z';
    await page.evaluate(async ({ patientId, day, savedAt, height, weight, waist }) => {
      const user = { firstName: 'Kalina', lastName: 'Fikcyjna', sex: 'F', dobISO: '2014-06-15',
        age: 12, ageMonths: Number(day.slice(5, 7)) - 6, height, weight, waist };
      const payload = { version: 1, name: 'Kalina Fikcyjna', user, zscore: { dataSource: 'OLAF' } };
      // The vault timestamps snapshots with new Date(). Keep timers, RAF and Date.now native.
      const NativeDate = window.Date;
      window.Date = new Proxy(NativeDate, {
        construct: (target, args) => Reflect.construct(target, args.length ? args : [savedAt]),
      });
      try {
        if (day === '2026-11-15') {
          user.measuredAtISO = day;
          payload.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
        }
        await window.VildaVault.savePatient(payload, { patientId, dedup: false });
      } finally {
        window.Date = NativeDate;
      }
    }, { patientId, day, savedAt, height, weight, waist });
  }
  const visits = await page.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
    .map(row => ({ id: row.visitId, origin: row.origin, dateSource: row.dateSource })), patientId);
  expect(visits.map(row => row.dateSource || row.origin)).toEqual(['explicit', 'savedAt', 'savedAt']);
  await page.goto('/app.html#/start');
  const frame = await shellFrame(page);
  await readyForPatient(frame);
  return { frame, patientId, novemberVisitId: visits[0].id, octoberVisitId: visits[1].id };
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
      const { frame, patientId, novemberVisitId, octoberVisitId } = await createVisitHistory(page);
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
      async function selectRecord(day, weightPair, heightPair, currentLabel = 'Oglądana wizyta') {
        const option = selector.getByRole('option', { name: new RegExp(day.replaceAll('.', '\\.')) });
        await expect(option).toHaveText(/Data zapisu/i);
        await selector.selectOption({ label: await option.innerText() });
        await expect(card.getByRole('heading', { name: 'Porównanie z wybranym zapisem' })).toBeVisible();
        const sources = card.locator('.vcomp-sources');
        await expect(sources).toContainText(/Data zapisu/i);
        await expect(sources).toContainText(day);
        await expect(sources).toContainText('15.11.2026');
        const tiles = card.locator('.vcomp-metric');
        await expect(tiles.locator('dt')).toHaveText(['Wzrost', 'Masa ciała', 'BMI']);
        await expect(card.locator('.vcomp-metric[data-tone], .vcomp-verdict, .vcomp-arrow')).toHaveCount(0);
        await expect(card.getByRole('table')).toHaveCount(0);
        for (const [key, unit, [before, after, delta]] of [['height', 'cm', heightPair], ['weight', 'kg', weightPair]]) {
          const tile = card.locator(`[data-comparison-metric="${key}"]`);
          await expect(tile.locator('.vcomp-delta')).toHaveText(delta + ' ' + unit);
          await expect(tile.locator('.vcomp-record-value')).toHaveText([
            `Wybrany zapis ${before} ${unit}`, `${currentLabel} ${after} ${unit}`,
          ]);
          await expect(tile).not.toContainText('→');
        }
        await expect(card).toContainText(/Różnica = wartość w .+ minus wartość w wybranym zapisie/);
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
      await expect(card.locator('.vcomp-sources')).toContainText(/Data zapisu 15\.09\.2026,?\s+00:30/);
      await expect(details).toBeHidden();
      await selectRecord('15.10.2026', ['45,5', '46,4', '+0,9'], ['150,6', '151,2', '+0,6']);
      await details.click();
      const dialog = frame.locator('#vhomeVisitComparisonDialog');
      await expect(dialog.locator('.vcomp-sources')).toContainText(/Data zapisu 15\.10\.2026/);
      await expect(dialog.getByRole('columnheader', { name: 'Wybrany zapis' })).toBeVisible();
      await expect(dialog.getByRole('row', { name: /Masa ciała/ }).getByRole('cell')).toHaveText(['45,5', '46,4', '+0,9']);
      await expect(dialog.getByRole('row', { name: /Obwód talii/ }).getByRole('cell')).toHaveText(['62', '63,5', '+1,5']);
      await expect(dialog).not.toContainText(rateOrInterval);
      await expect.poll(() => dialog.locator('.vhome-dialog-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await selector.selectOption({ label: 'Porównanie automatyczne' });
      await expectAutomatic();

      await expect.poll(saveStatus).toBe('saved');
      await editFromHistory(novemberVisitId, 'Wizyta z 15.11.2026');
      await expect(frame.locator('#weight')).toBeEditable();
      await analysis.click();
      await expectAutomatic();
      await selectRecord('15.10.2026', ['45,5', '46,4', '+0,9'], ['150,6', '151,2', '+0,6'], 'Korekta w formularzu');
      await expect.poll(saveStatus).toBe('saved');
      await editFromHistory(octoberVisitId, 'Zapis z 15.10.2026');
      await expect(frame.locator('#weight')).toHaveValue('45.5');
      await expect(card.getByRole('heading', { name: 'Zmiana od poprzedniej wizyty' })).toBeVisible();
      await expect(card.getByRole('heading', { name: 'Porównanie z wybranym zapisem' })).toBeHidden();
      expect(await snapshots()).toEqual(before);
    });
  });
}

test('korekta dawnego wpisu pozostaje przy wybranej migawce i odróżnia datę zapisu od daty wizyty', async ({page}) => {
  test.setTimeout(120_000);
  const { frame, patientId, octoberVisitId } = await createVisitHistory(page);
  const rows = () => frame.evaluate(id => VildaVault.getPatientVisits(id), patientId);
  const before = await rows();
  const target = before.find(row => row.visitId === octoberVisitId);
  await choosePatient(frame, 'Kalina');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('tab', {name:'Historia wizyt'}).click();
  const history = frame.locator('#vhomeVisitHistory');
  await history.getByRole('button', {name:'Lista', exact:true}).click();
  await history.locator('.vhs-list button[data-visit-id="' + octoberVisitId + '"]').click();
  const sheet = frame.locator('#vhomeVisitDetail');
  await expect(sheet.getByRole('heading', {name:'Zapis z 15.10.2026', exact:true})).toBeVisible();
  await sheet.getByRole('button', {name:'Edytuj wizytę'}).click();
  await header.getByRole('tab', {name:'Analiza', exact:true}).click();
  const weight = frame.locator('#weight');
  await expect(weight).toHaveValue('45.5');
  await weight.fill('45.8');
  await Promise.all([
    expect(frame.locator('#vildaDymek')).toContainText('Zapisano korektę zapisu z 15.10.2026 (data wizyty nieustalona)', { timeout: 30_000 }),
    header.getByRole('button', {name:'Zakończ wizytę'}).click(),
  ]);
  await frame.waitForFunction(({id, visitId, snapshotId, revision}) => {
    const restored = VildaHomeEncounter.state(id);
    return !restored.busy && restored.mode === 'browse' && restored.visitId === visitId &&
      restored.snapshotId === snapshotId && restored.revision === revision;
  }, {id:patientId, visitId:octoberVisitId, snapshotId:target.snapshotId, revision:target.rev + 1});
  await expect(header.getByText('Tylko odczyt', {exact:true})).toBeVisible();
  await expect(header.locator('.gb-visit-context [data-state-label]')).toHaveText('Zapis z');
  await expect(header.locator('.gb-visit-context time')).toHaveAttribute('datetime', '2026-10-15');
  await expect(weight).toHaveValue('45.8');
  await expect(weight).not.toBeEditable();
  const after = await rows();
  expect(after.filter(row => row.visitId !== target.visitId)).toEqual(before.filter(row => row.visitId !== target.visitId));
  expect(after.find(row => row.visitId === target.visitId)).toMatchObject({snapshotId:target.snapshotId,
    rev:target.rev + 1, savedAtISO:target.savedAtISO, dateSource:'savedAt', origin:'legacy-inferred',
    payload:{user:{weight:45.8}}});
});

test('zamyka nieaktualne porównanie po korekcie i usunięciu wybranego zapisu w drugiej karcie', async ({ page, context }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame, patientId, novemberVisitId, octoberVisitId } = await createVisitHistory(page);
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
    const row = (await vault.getPatientVisits(patientId)).find(visit => visit.visitId === octoberVisitId);
    const corrected = { ...row.payload, user: { ...row.payload.user, waist: 61 } };
    await vault.updateSnapshotPayload(patientId, row.snapshotId, corrected, { preserveSavedAt: true });
  }, { patientId, octoberVisitId });
  await expect(details).toBeHidden();
  await expect(selector).toHaveValue('');
  await selector.selectOption(octoberVisitId);
  await card.getByRole('button', { name: 'Szczegóły porównania' }).click();
  await expect(details.getByRole('row', { name: /Obwód talii/ }).getByRole('cell')).toHaveText(['61', '63,5', '+2,5']);

  await otherTab.evaluate(async ({ patientId, octoberVisitId }) => {
    const vault = window.VildaVault;
    const record = (await vault.getPatientVisits(patientId)).find(row => row.visitId === octoberVisitId);
    await vault.moveVisitToTrash(patientId, octoberVisitId, { snapshotId: record.snapshotId, revision: record.rev, contentDigest: await vault.visitContentDigest(record.payload), isCurrent: () => true });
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

  await selector.selectOption({ index: 1 });
  await expect(card.getByRole('heading', { name: 'Porównanie z wybranym zapisem' })).toBeVisible();
  await frame.evaluate(async () => {
    const patientId = crypto.randomUUID();
    for (const [day, height] of [['2026-10-15', 170], ['2026-11-15', 170.5]]) {
      const user = { firstName: 'Nina', lastName: 'Fikcyjna', dobISO: '1980-06-15', sex: 'F', height, measuredAtISO: day };
      const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
      await window.VildaVault.savePatient({ version: 1, name: 'Nina Fikcyjna', user, visit }, { patientId, dedup: false });
    }
  });
  await frame.locator('#vhomeGabinetHeader [data-start]').click();
  await choosePatient(frame, 'Nina');
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(card.getByRole('heading', { name: 'Zmiana od poprzedniej wizyty' })).toBeVisible();
  await expect(card.locator('.vcomp-metric dt')).toHaveText(['Wzrost']);
  await expect(card.locator('.vcomp-delta')).toHaveText('+0,5 cm');
  await expect(card).toContainText('Odstęp wizyt · 31 dni');
  await expect(selector).toBeHidden();
  await expect(card.getByRole('button', { name: 'Szczegóły porównania' })).toBeHidden();
});
