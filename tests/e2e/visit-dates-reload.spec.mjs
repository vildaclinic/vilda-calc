import { expect, test } from '@playwright/test';
import { loadPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(180_000);

const status = page => page.locator('aside.sidebar-v2 [data-menu-save-status]');
const records = (frame, ids) => frame.evaluate(async ({ a, b }) => ({
  a: await window.VildaVault.getPatientVisits(a),
  b: await window.VildaVault.getPatientVisits(b),
}), ids);

async function restored(page, title, payload) {
  const frame = await shellFrame(page, title);
  // Dokumenty po F5 nie dostają fikcyjnego planu z init-skryptu. Bez potwierdzonego planu Start
  // i inne panele czekają z odtworzeniem wizyty (growth-plan-pending, P-PRO-HISTORY, #1362).
  const start = title === 'Start' ? frame : await shellFrame(page, 'Start');
  await useSavedFixturePlan(...new Set([frame, start]));
  await frame.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked() &&
    window.VildaSaveStatusIndicator?.getCurrentDecision().ready && !window.__vildaPersistRestoring);
  await expect(status(page)).toHaveAttribute('data-save-state', 'saved');
  const { visitId, patientId, clinicalDateISO } = payload.visit;
  const { weight, measuredAtISO } = payload.user;
  const expected = { visit: { visitId, patientId, clinicalDateISO }, user: { weight, measuredAtISO } };
  await expect.poll(() => frame.evaluate(() => {
    const main = window.VildaPersistence.readMainSession();
    return {
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      state: window.VildaSaveStatusIndicator.getCurrentDecision().state,
      main,
      form: window.VildaDataImportExport.captureCurrentUserDataReadOnly({ base: main }),
    };
  })).toMatchObject({ patientId, state: 'saved', main: expected, form: expected });
  return frame;
}

test('Gabinet w trybie odczytu zachowuje osobne daty wizyty i pomiaru po kolejnych F5', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await frame.evaluate(async patientId => {
    const [row] = await window.VildaVault.getPatientVisits(patientId);
    const payload = structuredClone(row.payload);
    payload.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: '2026-11-16' });
    payload.user.measuredAtISO = '2026-06-17';
    await window.VildaVault.savePatient(payload, { patientId, dedup: false });
  }, ids.a);
  const before = await records(frame, ids);
  const { payload } = before.a[0];
  expect(payload.visit.clinicalDateISO).toBe('2026-11-16');
  expect(payload.user.measuredAtISO).toBe('2026-06-17');
  await choosePatient(frame, 'Antoni');
  await expect(status(page)).toHaveAttribute('data-save-state', 'saved');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');
  // The second reload also checks what the first restored form wrote on exit.
  await page.reload({ waitUntil: 'load' });
  await restored(page, 'Start', payload);
  await page.reload({ waitUntil: 'load' });
  const start = await restored(page, 'Start', payload);
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');
  expect(await records(start, ids)).toEqual(before);
});

test('Klirens po zapisie korekty z menu zachowuje datę przyjętego pomiaru także po F5', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  const before = await records(frame, ids);
  await frame.locator('#weight').fill('47');
  await frame.locator('#weight').blur();
  await expect(status(page)).toHaveAttribute('data-save-state', 'dirty');
  const menu = await visibleChromeMenu(page);
  const link = menu.locator('a[href="kalkulator-klirens.html"]');
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  const title = 'Kalkulator klirensu';
  const renal = await shellFrame(page, title);
  await renal.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked());
  // Ramka Klirensu powstała przed kontem; zapis z menu wymaga potwierdzonego planu także w niej (#1362).
  await useSavedFixturePlan(renal);
  await page.locator('#saveDataBtnSidebar').click();
  await expect(status(page)).toHaveAttribute('data-save-state', 'saved');
  const after = await records(frame, ids);
  expect(after.b).toEqual(before.b);
  expect(after.a).toMatchObject([{
    visitId: before.a[0].visitId, rev: before.a[0].rev + 1,
    payload: { user: { weight: 47, measuredAtISO: '2026-06-17' } },
  }]);
  await page.reload({ waitUntil: 'load' });
  const reloaded = await restored(page, title, after.a[0].payload);
  const binding = await reloaded.evaluate(async () => {
    const intents = window.VildaUiIntents;
    const ticket = await intents.open('open-encounter', intents.peek('open-encounter'), () => true);
    const marker = window.VildaPersistence.readMainSession()._vildaVisitDraft;
    if (!ticket?.current() || !marker || !ticket.value.draftId) return null;
    const { visitId, revision, draftId } = ticket.value;
    return { visitId, revision, matches: marker.base === draftId || marker.copy === draftId };
  });
  expect(binding).toEqual({ visitId: after.a[0].visitId, revision: after.a[0].rev, matches:true });
  expect(after.a[0].payload).not.toHaveProperty('_vildaVisitDraft');
  expect(await records(reloaded, ids)).toEqual(after);
});
