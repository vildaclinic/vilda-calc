import {expect, test} from '@playwright/test';
import {createFictionalVault, fictionalPatient} from '../support/centile-live-fixture.mjs';
import {openPatientOverview} from '../support/gabinet-visit-navigation.mjs';
import {czekajNaHistorie, wybierzZakladkeKarty} from '../support/karta-czekanie.mjs';
import {patientRecord} from '../support/visit-identity-fixture.mjs';

test.use({serviceWorkers:'block'});
const measurements = [
  {uid:'m-first', dateISO:'2026-02-18', ageMonths:120, height:142, weight:34},
  {uid:'m-second', dateISO:'2026-02-24', ageMonths:120, height:142, weight:34},
];
async function prepare(page, rows) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const a = fictionalPatient({age:10, height:142, weight:34});
  a.user.dobISO = '2016-02-01';
  a.user.measuredAtISO = '2026-02-28';
  a.advanced.data.measurements = rows;
  const b = fictionalPatient({firstName:'Beata', sex:'F'});
  const {frame, ids} = await createFictionalVault(page, {shell:true, waitForAccountReadyBeforeReload:true}, {a,b});
  const other = await patientRecord(frame, ids.b);
  const original = await patientRecord(frame, ids.a);
  await openPatientOverview(frame, ids.a);
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  return {frame, original, other, ids};
}
const list = frame => frame.locator('.vilda-patient-timeline-list');
async function openAction(frame, day, action, occurrence) {
  const dates = list(frame).getByText(new RegExp(day + '$'));
  const button = (occurrence == null ? dates : dates.nth(occurrence)).locator('..')
    .getByRole('button', {name:'Akcje dla pomiaru', exact:true});
  const phone = frame.page().viewportSize().width < 600;
  if (phone) await button.tap();
  else await button.click();
  const menu = frame.locator('.vilda-timeline-measure-menu');
  const item = menu.getByRole('button', {name:action, exact:true});
  await expect(item).toBeVisible();
  if (phone) {
    const dock = frame.page().locator('#mobileBottomDock');
    await expect(dock).toBeVisible();
    const box = await menu.boundingBox(), bar = await dock.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    await item.tap();
  } else await item.click();
}
async function edit(frame, day, occurrence) {
  await openAction(frame, day.split('-').reverse().join('-'), 'Edytuj', occurrence);
  const dialog = frame.locator('.vilda-quick-measure-overlay');
  await expect(dialog.locator('input[type=date]')).toHaveValue(day);
  await dialog.locator('input[inputmode=decimal]').nth(0).fill('143');
  await dialog.locator('input[inputmode=decimal]').nth(1).fill('35');
  return dialog;
}

for (const mobile of [false, true]) {
  test.describe(mobile ? 'Telefon' : 'Komputer', () => {
    if (mobile) test.use({isMobile:true, hasTouch:true, viewport:{width:393, height:852}});

    test('Historia pokazuje identyczne pomiary. Korekta i usunięcie obejmują tylko wskazany dzień', async ({page}) => {
      test.setTimeout(150_000);
      const {frame, original, other, ids} = await prepare(page, measurements);
      await expect(list(frame).getByRole('button', {name:'Akcje dla pomiaru', exact:true})).toHaveCount(3);
      await expect(list(frame)).toContainText('24-02-2026');
      const dialog = await edit(frame, '2026-02-18');
      expect(await frame.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await dialog.getByRole('button', {name:'Zapisz korektę'}).click();
      await expect(dialog).toHaveCount(0);
      await expect(list(frame)).toContainText('143');
      const current = async () => (await patientRecord(frame, ids.a)).snapshots[0];
      const corrected = {...measurements[0], ageYears:10, height:143, weight:35};
      const saved = await current();
      expect(saved.payload.advanced.data.measurements).toEqual([corrected, measurements[1]]);
      expect(saved.payload.user).toEqual(original.snapshots[0].payload.user);
      expect(saved.rev).toBe(1);

      let confirmation;
      page.once('dialog', async prompt => {
        confirmation = prompt.message();
        await prompt.accept();
      });
      await openAction(frame, '24-02-2026', 'Usuń pomiar');
      await expect(list(frame)).not.toContainText('24-02-2026');
      await expect(list(frame)).toContainText('18-02-2026');
      expect(confirmation).toContain('24-02-2026');
      const remaining = await current();
      expect(remaining.payload.advanced.data.measurements).toEqual([corrected]);
      expect(remaining.payload.user).toEqual(original.snapshots[0].payload.user);
      expect(remaining.payload.visit).toEqual(original.snapshots[0].payload.visit);
      expect(remaining.rev).toBe(2);
      expect(await patientRecord(frame, ids.b)).toEqual(other);
    });
  });
}

test('Starsze wpisy bez UID. Zbieżność dat lub zmiana wizyty zatrzymuje zapis i pozostawia formularz do sprawdzenia', async ({page}) => {
  test.setTimeout(150_000);
  const rows = measurements.map(({dateISO, ageMonths, height, weight}) => ({dateISO, ageMonths, height, weight}));
  const undated = {ageMonths:90, height:124, weight:25};
  const {frame, original, other, ids} = await prepare(page, [...rows, {...rows[0]}, undated]);
  await openAction(frame, 'brak daty pomiaru', 'Edytuj');
  const missing = frame.locator('.vilda-quick-measure-overlay');
  await expect(missing.locator('input[type=date]')).toHaveValue('');
  await missing.locator('input[inputmode=decimal]').nth(0).fill('125');
  await missing.locator('input[inputmode=decimal]').nth(1).fill('25');
  await missing.getByRole('button', {name:'Zapisz korektę'}).click();
  await expect(missing).toContainText('Podaj datę wybranego pomiaru');
  expect(await patientRecord(frame, ids.a)).toEqual(original);
  await missing.getByRole('button', {name:'Anuluj'}).click();

  await expect(list(frame).getByText(/18-02-2026$/)).toHaveCount(2);
  const ambiguous = await edit(frame, '2026-02-18', 0);
  await ambiguous.getByRole('button', {name:'Zapisz korektę'}).click();
  await expect(ambiguous).toContainText('Nie można jednoznacznie wskazać pomiaru');
  await expect(ambiguous.locator('input[inputmode=decimal]').nth(0)).toHaveValue('143');
  expect(await patientRecord(frame, ids.a)).toEqual(original);
  await ambiguous.getByRole('button', {name:'Anuluj'}).click();
  const dialog = await edit(frame, '2026-02-24');
  await frame.evaluate(async id => {
    const vault = window.VildaVault;
    const payload = (await vault.getPatient(id)).snapshots[0].payload;
    payload.visit = window.VildaVisitContext.create({patientId:id, clinicalDateISO:'2026-03-10'});
    payload.user.measuredAtISO = '2026-03-10';
    await vault.savePatient(payload, {patientId:id, dedup:false});
  }, ids.a);
  const newer = await patientRecord(frame, ids.a);
  expect(newer.snapshots).toHaveLength(2);
  expect(newer.snapshots[1]).toEqual(original.snapshots[0]);
  await dialog.getByRole('button', {name:'Zapisz korektę'}).click();
  await expect(dialog).toContainText('Wizyta uległa zmianie');
  await expect(dialog.locator('input[inputmode=decimal]').nth(1)).toHaveValue('35');
  expect(await patientRecord(frame, ids.a)).toEqual(newer);
  expect(await patientRecord(frame, ids.b)).toEqual(other);
});
