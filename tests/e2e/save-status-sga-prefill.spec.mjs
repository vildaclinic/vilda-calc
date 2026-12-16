import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('DocPro: automatyczne dane SGA po zmianie osoby i F5 zachowują status, ręczna edycja go zmienia', async ({ page }) => {
  test.setTimeout(180_000);
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: { ...fictionalPatient(), perinatal: {
      gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650, birthLengthCm: 41, birthHeadCircCm: 29,
    } },
    b: { ...fictionalPatient({ firstName: 'Beata', sex: 'F', height: 150, weight: 41 }), perinatal: {
      gestationalWeeks: 39, gestationalDays: 0, birthWeightG: 3300, birthLengthCm: 53, birthHeadCircCm: 34,
    } },
  });
  const visits = () => frame.evaluate(async ({ a, b }) => [
    await window.VildaVault.getPatientVisits(a), await window.VildaVault.getPatientVisits(b),
  ], ids);
  const original = await visits();
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  async function check(owner, id, state) {
    await expect.poll(() => owner.evaluate(() => {
      const current = window.VildaSaveStatusIndicator.getCurrentDecision();
      return { ready: current.ready, state: current.state, indicator: window.VildaSaveStatusIndicator.getState(),
        selected: sessionStorage.getItem('vildaCurrentPatientId'), owner: window.VildaPanelPacjent.wlasciciel(),
        header: window.parent.VildaShell.getHeaderPatient()?.patientId };
    }), { timeout: 15_000 }).toEqual({ ready: true, state, indicator: state, selected: id, owner: id, header: id });
    await expect(status).toHaveAttribute('data-save-state', state);
    await expect(status).toContainText(state === 'saved' ? 'Zapisano' : 'Niezapisane zmiany');
  }
  async function docpro() {
    await page.locator('aside.sidebar-v2 a[href="docpro.html"]').click();
    const owner = await shellFrame(page, 'DocPro');
    await prepareDocProUserFlow(owner);
    return owner;
  }
  await loadPatient(frame, ids.a, 'restore');
  await check(frame, ids.a, 'saved');
  const owner = await docpro();
  const card = () => owner.evaluate(() => window.vildaSgaBirthPersistApi.captureStateReadOnly());
  await expect.poll(card).toMatchObject({ sex: 'male', weeks: '34', days: '2', weight: '1650', length: '41', head: '29', hasComputed: false });
  await check(owner, ids.a, 'saved');
  await loadPatient(owner, ids.b, 'restore');
  await prepareDocProUserFlow(owner);
  const second = { sex: 'female', weeks: '39', days: '0', weight: '3300', length: '53', head: '34', hasComputed: false };
  await expect.poll(card).toMatchObject(second);
  await check(owner, ids.b, 'saved');
  const reference = () => owner.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint());
  const saved = await reference();
  expect(JSON.parse(saved).core).not.toHaveProperty('birth');
  await Promise.all([owner.waitForNavigation({ waitUntil: 'load' }), owner.evaluate(() => window.location.reload())]);
  await prepareDocProUserFlow(owner);
  await expect.poll(card).toMatchObject(second);
  await check(owner, ids.b, 'saved');
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await check(frame, ids.b, 'saved');
  expect(await visits()).toEqual(original);

  await docpro();
  await owner.evaluate(() => {
    const panel = document.getElementById('sgaBirthCard');
    if (!panel.getClientRects().length) document.getElementById('toggleSgaBirth').click();
  });
  const weight = owner.locator('#sgaBirthWeight');
  await weight.fill('3310');
  await check(owner, ids.b, 'dirty');
  await weight.fill('3300');
  await check(owner, ids.b, 'saved');
  await owner.locator('#computeSgaBirth').click();
  await expect.poll(card).toMatchObject({ ...second, hasComputed: true, assessment: { version: 1 } });
  await check(owner, ids.b, 'dirty');
  expect(await reference()).toBe(saved);
  expect(await visits()).toEqual(original);
});

test('DocPro: same dni ciąży bez tygodni zostawiają domyślne zero, ręczna zmiana jest niezapisana', async ({ page }) => {
  test.setTimeout(120_000);
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: { ...fictionalPatient(), perinatal: { gestationalDays: 2, birthWeightG: 1650 } },
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', height: 150, weight: 41 }),
  });
  await loadPatient(frame, ids.a, 'restore');
  await page.locator('aside.sidebar-v2 a[href="docpro.html"]').click();
  const owner = await shellFrame(page, 'DocPro');
  await prepareDocProUserFlow(owner);
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  const reference = () => owner.evaluate(() => JSON.parse(window.VildaSaveStatusIndicator.getReferenceFingerprint()).core);
  await expect.poll(reference).toMatchObject({ perinatal: { gestationalDays: 2, birthWeightG: 1650 } });
  await expect(owner.locator('#sgaBirthWeight')).toHaveValue('1650');
  await expect(owner.locator('#sgaBirthWeeks')).toHaveValue('');
  const days = owner.locator('#sgaBirthDays');
  await expect(days).toHaveValue('0');
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  await owner.evaluate(() => {
    if (!document.getElementById('sgaBirthCard').getClientRects().length) document.getElementById('toggleSgaBirth').click();
  });
  await days.selectOption('2');
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await days.selectOption('0');
  await expect(status).toHaveAttribute('data-save-state', 'saved');
});
