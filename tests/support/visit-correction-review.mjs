import {expect} from '@playwright/test';
import {createFictionalVault, FICTIONAL_VAULT_PASSWORD, fixturePreferences} from './centile-live-fixture.mjs';
import {openPatientOverview, runCardAction} from './gabinet-visit-navigation.mjs';

const local = route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort();
async function correct(frame, patientId, patch) {
  await frame.evaluate(async ({patientId, patch}) => {
    const vault = window.VildaVault;
    const [row] = await vault.getPatientVisits(patientId);
    const expectedVisit = {patientId, snapshotId:row.snapshotId, visitId:row.visitId, revision:row.rev,
      contentDigest:await vault.visitContentDigest(row.payload), isCurrent:() => true};
    const payload = structuredClone(row.payload);
    Object.assign(payload.user, patch);
    Object.assign(payload.advanced.data, {currentHeight:payload.user.height, currentWeight:payload.user.weight});
    await vault.updateSnapshotPayload(patientId, row.snapshotId, payload, {expectedVisit});
  }, {patientId, patch});
}

export async function resolveOfflineCorrections({browser, baseURL, page, context}) {
  await context.route('**/*', local);
  const {frame, ids} = await createFictionalVault(page, {shell:true, waitForAccountReadyBeforeReload:true});
  const read = id => frame.evaluate(id => window.VildaVault.getPatientVisits(id), id);
  const untouched = await read(ids.b);
  const userId = await frame.evaluate(() => window.VildaVault.getCurrentUser().userId);
  const second = await browser.newContext({baseURL, storageState:await context.storageState({indexedDB:true}), serviceWorkers:'block'});
  try {
    await second.route('**/*', local);
    const other = await second.newPage();
    await fixturePreferences(other);
    await other.goto('/index.html', {waitUntil:'load'});
    await other.evaluate(async ([id, password]) => {
      if (!window.VildaVault.isUnlocked()) await window.VildaVault.unlockUser(id, password);
    }, [userId, FICTIONAL_VAULT_PASSWORD]);
    await correct(other, ids.a, {weight:41});
    await correct(frame, ids.a, {height:147});
    const remote = await other.evaluate(() => window.VildaVault.exportSyncPayload());
    await frame.evaluate(data => window.VildaVault.mergeSyncPayload(data), remote);
  } finally { await second.close(); }
  await page.bringToFront();
  const [conflict] = await read(ids.a);
  expect(conflict.payload._visitCorrection.alternatives).toHaveLength(1);
  await openPatientOverview(frame, ids.a);
  const banner = frame.locator('#vhomeGabinetHeader [data-visit-conflict]');
  await expect(banner).toBeVisible();
  await runCardAction(frame, 'start');
  await expect(frame.locator('#vildaDymek')).toContainText('Konflikt korekt', {timeout:30_000});
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a))
    .toMatchObject({mode:'browse', visitConflict:true, busy:false});
  expect(await read(ids.a)).toEqual([conflict]);
  await banner.click();
  const detail = frame.locator('#vhomeVisitDetail');
  await expect(detail).toContainText('Konflikt korekt wizyty');
  await expect(detail.locator('.vht-copy strong')).toHaveText(['46 kg · 147 cm','41 kg · 158 cm']);
  await detail.getByRole('button',{name:'Edytuj wizytę', exact:true}).click();
  const choose = frame.locator('#vhomeChooseCorrection');
  await expect(choose).toBeVisible({timeout:30_000});
  await expect(choose.locator('.vht-copy strong')).toHaveText(['46 kg · 147 cm','41 kg · 158 cm']);
  await expect.poll(() => choose.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await choose.getByRole('button',{name:'Edytuj korektę 2'}).click();
  await expect(choose).toBeHidden();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a), {timeout:90_000})
    .toMatchObject({mode:'edit', visitConflict:true, busy:false});
  expect(await frame.evaluate(async id => {
    const capture = window.VildaHomeEncounter.captureVisitTrash(id);
    const [row] = await window.VildaVault.getPatientVisits(id);
    return capture?.visitConflict && capture.isCurrent() &&
      await capture.contentDigest === await window.VildaVault.visitContentDigest(row.payload);
  }, ids.a)).toBe(true);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', {name:'Analiza', exact:true}).click();
  await expect(frame.locator('#weight')).toHaveValue('41');
  await expect(frame.locator('#height')).toHaveValue('158');
  await frame.locator('#height').fill('147');
  await frame.locator('#height').blur();
  await runCardAction(frame, 'finish');
  const confirm = frame.locator('#vhomeResolveCorrection');
  await expect(confirm).toBeVisible({timeout:30_000});
  await expect(confirm.locator('.vht-copy strong')).toHaveText(['46 kg · 147 cm','41 kg · 158 cm','41 kg · 147 cm']);
  expect(await confirm.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await confirm.getByRole('button', {name:'Anuluj'}).click();
  await expect(confirm).toBeHidden();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).busy, ids.a), {timeout:30_000}).toBe(false);
  expect(await read(ids.a)).toEqual([conflict]);
  await expect(frame.locator('#height')).toHaveValue('147');
  await runCardAction(frame, 'finish');
  await confirm.getByRole('button', {name:'Zapisz formularz i rozstrzygnij konflikt'}).click();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a), {timeout:90_000})
    .toMatchObject({mode:'browse', visitConflict:false, busy:false});
  await expect(banner).toBeHidden();
  const [resolved] = await read(ids.a);
  expect(resolved).toMatchObject({visitId:conflict.visitId, snapshotId:conflict.snapshotId, rev:conflict.rev + 1,
    payload:{user:{weight:41,height:147}, _visitCorrection:{alternatives:[], history:[{payload:{user:{weight:46,height:147}}},{payload:{user:{weight:41,height:158}}}]}}});
  expect(await read(ids.b)).toEqual(untouched);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab',{name:'Historia wizyt', exact:true}).click();
  await frame.locator('#vhomeVisitHistory .vhs-open').click();
  await detail.getByText('Korekty sprzed rozstrzygnięcia (2)').click();
  await expect(detail.locator('.vht-copy strong')).toHaveText(['46 kg · 147 cm','41 kg · 158 cm']);
}
