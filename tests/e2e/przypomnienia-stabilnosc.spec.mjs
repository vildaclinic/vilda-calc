import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);
const CARD = '#remindersInline';
const TITLE = 'Fikcyjna kontrola przypomnień';

const previousCardTest = test.extend({ baseURL: withPreviousHomeRelease });

async function open(page, { inline = false } = {}) {
  await page.addInitScript(() => {
    const day = new Date().toLocaleDateString('sv');
    localStorage.setItem('vilda-reminders-shown-v1', day + '|' + Date.now());
    localStorage.setItem('vilda-reminders-closed-v1', day + '|' + Date.now());
  });
  const created = await createFictionalVault(page);
  const notes = await page.evaluate(async ({ ids, title }) => {
    const day = new Date().toLocaleDateString('sv'), result = [];
    for (let n = 0; n < 2; n++) result.push((await window.VildaVault.savePatientNote({
      patientId: ids.a, title: title + ' ' + (n + 1), category: 'followup', dueDateISO: day,
    })).id);
    return result;
  }, { ids: created.ids, title: TITLE });
  if (inline) await expect(page.locator(`${CARD} .vild-rem-row`)).toHaveCount(2);
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '2');
  await page.evaluate(() => {
    const native = window.VildaVault.listPatientNotesDueByDate;
    const state = { fault: false, hold: false, holdSheet: false, calls: [], waiting: [], active: new Set(), paints: 0 };
    window.__reminderTest = state;
    const inlineCard = document.getElementById('remindersInline');
    if (inlineCard) new MutationObserver(changes => { for (const change of changes) state.paints += [...change.addedNodes].filter(node => node.classList?.contains('vild-rem-card')).length; })
      .observe(inlineCard, { childList: true });
    window.VildaVault.listPatientNotesDueByDate = function (...args) {
      const stack = new Error().stack || '';
      const inline = /\bBr\b/.test(stack);
      state.calls.push({ inline });
      let pending;
      if (state.hold && inline || state.holdSheet && /\btn\b/.test(stack)) pending = new Promise((resolve, reject) => { state.waiting.push({ resolve, reject }); });
      else if (state.fault) pending = Promise.reject(Error('FIKCYJNY_BŁĄD_ODCZYTU'));
      else pending = Promise.resolve(native.apply(this, args));
      state.active.add(pending);
      pending.finally(() => state.active.delete(pending)).catch(() => {});
      return pending;
    };
  });
  await settle(page);
  return { ...created, notes };
}

async function settle(page) {
  await page.evaluate(async () => {
    const frame = () => new Promise(resolve => { requestAnimationFrame(resolve); });
    await frame(); await frame();
    while (window.__reminderTest?.active.size) await Promise.allSettled([...window.__reminderTest.active]);
    await frame(); await frame();
  });
}

test('dzwonek pozwala ponowić nieudany odczyt pełnej listy', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.__reminderTest.fault = true; });
  await page.locator('#vildaRemindersBtn').click();
  const error = page.getByRole('dialog', { name: 'Błąd wczytywania przypomnień', exact: true });
  await expect(error).toBeVisible();
  await expect(error).toContainText('Nie udało się wczytać przypomnień');
  await page.evaluate(() => { window.__reminderTest.fault = false; });
  await error.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(error).toHaveCount(0);
  await expect(page.locator('.vilda-reminders-modal-overlay')).toBeVisible();
  await expect(page.locator('.vilda-reminders-row')).toHaveCount(2);
});

test('błąd odświeżenia po akcji nie zamyka pełnego arkusza i pozwala ponowić odczyt', async ({ page }) => {
  await open(page);
  await page.locator('#vildaRemindersBtn').click();
  const modal = page.locator('.vilda-reminders-modal-overlay');
  await expect(modal.locator('.vilda-reminders-row')).toHaveCount(2);
  const completedId = await modal.locator('.vilda-reminders-row').first().getAttribute('data-note-id');
  await page.evaluate(() => {
    window.__reminderTest.fault = true; window.__reminderTest.outcomeWrites = 0;
    const save = window.VildaVault.saveReminderOutcome;
    window.VildaVault.saveReminderOutcome = function (...args) {
      window.__reminderTest.outcomeWrites += 1;
      return save.apply(this, args);
    };
  });
  await modal.locator('.vilda-reminders-row').first().click();
  await modal.getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click();
  await page.locator('dialog.vb22-outcome').getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('alert')).toContainText('Zapisano zmiany, ale nie udało się odświeżyć szczegółów');
  await expect(page.locator('dialog.vb22-outcome')).toHaveCount(0);
  const committed = await page.evaluate(id => window.VildaVault.getPatientNote(id), completedId);
  expect(committed.completedAtISO).toBeTruthy();
  await page.evaluate(() => { window.__reminderTest.fault = false; });
  await modal.getByRole('button', { name: 'Odśwież zapis', exact: true }).click();
  await expect(modal.locator('.vilda-reminders-row')).toHaveCount(1);
  expect(await page.evaluate(id => window.VildaVault.getPatientNote(id), completedId)).toEqual(committed);
  expect(await page.evaluate(() => window.__reminderTest.outcomeWrites)).toBe(1);
  await modal.getByRole('button', { name: /^Do wykonania/ }).click();
  await expect(modal.locator('.vilda-reminders-row')).toHaveCount(1);
});

test('automatyczne sprawdzanie nie anuluje ręcznego otwarcia dzwonkiem', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const state = window.__reminderTest;
    state.sheetData = await window.VildaVault.listPatientNotesDueByDate();
    state.holdSheet = true; state.waiting = [];
    localStorage.removeItem('vilda-reminders-shown-v1');
    localStorage.removeItem('vilda-reminders-closed-v1');
    window.VildaPersistence.writeModuleRaw('remindersLastShownDate', null);
    state.manualSheet = window.VildaAuthUI.maybeShowReminders({ force: true });
    state.automaticSheet = window.VildaAuthUI.maybeShowReminders();
  });
  await page.evaluate(async () => { await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }); });
  expect(await page.evaluate(() => window.__reminderTest.waiting.length)).toBe(1);
  const opened = await page.evaluate(async () => {
    const state = window.__reminderTest;
    state.waiting[0].resolve(state.sheetData);
    const result = { manual: await state.manualSheet, automatic: await state.automaticSheet };
    state.holdSheet = false; return result;
  });
  expect(opened).toEqual({ manual: true, automatic: false });
  await expect(page.locator('.vilda-reminders-modal-overlay')).toHaveCount(1);
  await expect(page.locator('.vilda-reminders-row')).toHaveCount(2);
});
