// Selected-patient reminders use the real home runtime and encrypted, entirely
// fictional Vault. No fixture moves, marks or manually mounts the home card.
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { withHomeDeployment, withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openPatientReminders, openReminderDetail } from '../support/gabinet-reminders-navigation.mjs';
import { mutatePlan } from '../support/care-plans-fixture.mjs';

const CARD = '#vhomePatientRemindersSlot #remindersInline .vhome-reminders-card';
const DIALOG = 'dialog.vb22-modal.vhome-reminders-dialog';
const OUTCOME = 'dialog.vb22-outcome.vhome-reminders-child-dialog';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
test.setTimeout(180_000);

async function settled(frame) {
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.__vildaSuspendIntakeUserReset
    && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDobAge.restorePending());
}
async function setup(page, { plans = false } = {}) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const seeded = await fixture.frame.evaluate(async ids => {
    const vault = window.VildaVault, today = new Date();
    const day = offset => {
      const date = new Date(today); date.setDate(date.getDate() + offset);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    };
    const specs = {
      aPast: { patientId: ids.a, title: 'Fikcyjna A zaległa kontrola', offset: -2 },
      aToday: { patientId: ids.a, title: 'Fikcyjna A rozmowa dzisiaj', offset: 0 },
      aFuture: { patientId: ids.a, title: 'Fikcyjna A przyszła kontrola', offset: 7 },
      bPast: { patientId: ids.b, title: 'Fikcyjna B zaległa kontrola', offset: -1 },
      aDone: { patientId: ids.a, title: 'Fikcyjna A wykonana sprawa', offset: -3, completedAtISO: new Date().toISOString() },
      bDone: { patientId: ids.b, title: 'Fikcyjna B wykonana sprawa', offset: -3, completedAtISO: new Date().toISOString() },
      activity: { patientId: vault.ACTIVITY_PATIENT_ID, title: 'Fikcyjne zebranie bez pacjenta', category: 'activity-other', offset: 9 },
    };
    const notes = {};
    for (const [key, { offset, ...spec }] of Object.entries(specs)) notes[key] = (await vault.savePatientNote({
      category: 'reminder-contact', body: 'Fikcyjne ustalenia przypomnienia.', dueDateISO: day(offset), ...spec,
    })).id;
    return { notes, futureDate: day(14) };
  }, fixture.ids);
  let planIds, planReminders;
  if (plans) planIds = {
    a: (await mutatePlan(fixture.frame, fixture.ids.a, null, 'create', { title: 'Fikcyjny plan A', goal: 'Fikcyjne ustalenia A.' })).planId,
    b: (await mutatePlan(fixture.frame, fixture.ids.b, null, 'create', { title: 'Fikcyjny plan B', goal: 'Fikcyjne ustalenia B.' })).planId,
  };
  if (plans) {
    // The native plan actor creates a decision reminder for a new empty plan.
    // Verify those actual records rather than mistaking them for a scope leak
    // or hiding them to obtain the old three-reminder fixture count.
    planReminders = await fixture.frame.evaluate(async planIds => {
      const groups = await window.VildaVault.listPatientNotesDueByDate();
      const notes = groups.flatMap(group => group.notes || []);
      return Object.fromEntries(Object.entries(planIds).map(([key, planId]) => [key,
        notes.find(note => note.careContext?.planId === planId && note.careContext?.role === 'decision')]));
    }, planIds);
    expect(planReminders.a).toMatchObject({ patientId: fixture.ids.a, careContext: { planId: planIds.a, role: 'decision' } });
    expect(planReminders.b).toMatchObject({ patientId: fixture.ids.b, careContext: { planId: planIds.b, role: 'decision' } });
  }
  await openPatientReminders(fixture.frame, fixture.ids.a); await settled(fixture.frame);
  const card = fixture.frame.locator(CARD);
  await expect(card).toBeVisible(); await expect(card).toHaveAttribute('data-home-reminders-phase', 'ready', {timeout:30_000});
  await expect(card.locator('.vhome-reminders-count')).toHaveText(plans ? '4' : '3');
  return { ...fixture, ...seeded, planIds, planReminders, card };
}
async function open(page, card, { initialTab = 'Do wykonania' } = {}) {
  await card.getByRole('button', { name: 'Historia przypomnień', exact: true }).click();
  const dialog = page.locator(DIALOG);
  await expect(dialog).toBeVisible();
  if (initialTab) await dialog.getByRole('tab', {name:initialTab, exact:true}).click();
  return dialog;
}
async function close(dialog) {
  await dialog.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
const row = (dialog, id) => dialog.locator('.vhome-reminders-full-entry').filter({ has: dialog.page().locator(`[data-note-id="${id}"]`) });
async function chooseReminderAction(dialog, noteId, name) {
  const detail = await openReminderDetail(dialog, noteId);
  await detail.getByRole('button', {name, exact:true}).click();
}
const stored = (frame, id) => frame.evaluate(id => window.VildaVault.getPatientNote(id), id);
async function failNextTopScopedRead(page) {
  await page.evaluate(() => {
    // P-PRZYPOMNIENIA-KARTA: the scoped dialog reads only the selected patient's future reminders
    // (listPatientNotesDueForPatient); an older vault falls back to the whole-base future read.
    const vault = window.VildaVault, native = vault.listPatientNotesDueByDate, own = vault.listPatientNotesDueForPatient;
    let fail = true;
    const fault = () => { fail = false; return Promise.reject(Error('Fikcyjny błąd otwarcia przypomnień pacjenta.')); };
    vault.listPatientNotesDueByDate = function (...args) {
      if (fail && String(args[0] || '').startsWith('9999-12-31')) return fault();
      return native.apply(this, args);
    };
    if (own) vault.listPatientNotesDueForPatient = function (...args) {
      if (fail && String(args[1] || '').startsWith('9999-12-31')) return fault();
      return own.apply(this, args);
    };
  });
}
async function boundedGeometry(page, selector) {
  const measure = () => page.locator(selector).evaluate(node => {
    const box = node.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height, viewportWidth: innerWidth, viewportHeight: innerHeight,
      scrollWidth: node.scrollWidth, clientWidth: node.clientWidth };
  });
  await expect.poll(async () => {
    const box = await measure(), mobile = box.viewportWidth <= 600;
    const width = Math.min(1000, box.viewportWidth - (mobile ? 20 : 32));
    const height = Math.min(mobile ? Infinity : 820, box.viewportHeight - (mobile ? 24 : 32));
    return [box.width - width, box.height - height, box.x - (box.viewportWidth - width) / 2,
      box.y - (box.viewportHeight - height) / 2].map(value => Math.round(value) || 0);
  }).toEqual([0, 0, 0, 0]);
  const box = await measure(); expect(box.scrollWidth - box.clientWidth).toBeLessThanOrEqual(1); return box;
}
async function browserBackInApp(page) {
  // An iframe-owned joint-history entry need not commit a main-frame load.
  // Bound that API wait, then prove the actual modal and unchanged APP route.
  try { await page.goBack({ waitUntil: 'commit', timeout: 2500 }); }
  catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    await expect(page).toHaveURL(/\/app\.html#\/start$/);
  }
}

const upgrade = test.extend({ deployment: withHomeDeployment, baseURL: async ({ deployment }, use) => use(deployment.url) });
upgrade('an existing encrypted account retains its due and future reminders when one archived record is unreadable', async ({ page, deployment }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const previous = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const notes = await previous.frame.evaluate(async ({ a, b }) => {
    const vault = window.VildaVault;
    const save = (patientId, title, dueDateISO) => vault.savePatientNote({ patientId, title,
      body: 'Opis fikcyjnego przypomnienia', category: 'followup', dueDateISO });
    const due = await save(a, 'Fikcyjna dawna kontrola', '2020-01-01');
    const future = await save(a, 'Fikcyjna przyszła kontrola', '2099-01-01');
    await save(b, 'Fikcyjna kontrola innej osoby', '2020-01-02');
    return { due: due.id, future: future.id, owner: vault.getCurrentUser().userId };
  }, previous.ids);
  deployment.deployCurrent();
  await page.reload({ waitUntil: 'load' });
  const frame = await shellFrame(page);
  await readyForPatient(frame);
  expect(await frame.evaluate(() => window.VildaVault.getCurrentUser().userId)).toBe(notes.owner);
  await openPatientReminders(frame, previous.ids.a);
  const card = frame.locator(CARD);
  await expect(card).toContainText('Fikcyjna dawna kontrola');
  await expect(card).toContainText('Fikcyjna przyszła kontrola');

  // Both failures have the same DOMException type. One missing group must
  // leave the other patient's reminders usable; a failed whole-list read
  // must still show the existing error and permit a fresh retry.
  const failures = await frame.evaluate(async other => {
    const host = document.querySelector('#vhomePatientRemindersSlot #remindersInline');
    const store = IDBObjectStore.prototype, get = store.get, getAll = store.getAll;
    const fail = () => { throw new DOMException('Fikcyjna awaria odczytu', 'UnknownError'); };
    async function refresh() {
      await window.VildaAuthUI.renderRemindersInline(host);
      return { phase: host.dataset.remindersState, content: host.innerText };
    }
    try {
      store.get = function (key) { return this.name === 'patients' && key === other ? fail() : get.call(this, key); };
      const header = await refresh();
      store.get = get;
      store.getAll = function (...args) { return this.name === 'patientNotes' ? fail() : getAll.apply(this, args); };
      const list = await refresh();
      store.getAll = getAll;
      return { header, list, retry: await refresh() };
    } finally { store.get = get; store.getAll = getAll; }
  }, previous.ids.b);
  expect(failures.header.phase).toBe('ready');
  expect(failures.header.content).toContain('Fikcyjna dawna kontrola');
  expect(failures.list.phase).toBe('error');
  expect(failures.list.content).toContain('Nie udało się wczytać przypomnień');
  expect(failures.retry.phase).toBe('ready');
  expect(failures.retry.content).toContain('Fikcyjna przyszła kontrola');

  // Damage actual ciphertext in this disposable historical fixture, then
  // compare each refresh with the UI obtained from the original public reader.
  async function corruptAndCompare(store, key, field) {
    return frame.evaluate(async ({ store, key, field }) => {
      const vault = window.VildaVault;
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(vault.USER_DB_PREFIX + vault.getCurrentUser().userId);
        req.onupgradeneeded = () => req.transaction.abort();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(store, 'readwrite'), rows = tx.objectStore(store), get = rows.get(key);
          get.onsuccess = () => {
            const row = get.result, data = row[field].data;
            row[field].data = (data[0] === 'A' ? 'B' : 'A') + data.slice(1);
            rows.put(row);
          };
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
      const host = document.querySelector('#vhomePatientRemindersSlot #remindersInline');
      async function render() {
        await window.VildaAuthUI.renderRemindersInline(host);
        return { phase: host.dataset.remindersState, content: host.innerText };
      }
      const actual = await render();
      const create = vault.createCalendarReader;
      try {
        vault.createCalendarReader = undefined;
        return { actual, original: await render() };
      } finally { vault.createCalendarReader = create; }
    }, { store, key, field });
  }
  const header = await corruptAndCompare('patients', previous.ids.b, 'headerCipher');
  expect(header.actual).toEqual(header.original);
  expect(header.actual.phase).toBe('ready');
  expect(header.actual.content).toContain('Fikcyjna przyszła kontrola');
  const note = await corruptAndCompare('patientNotes', notes.due, 'bodyCipher');
  expect(note.actual).toEqual(note.original);
  expect(note.actual.phase).toBe('ready');
  expect(note.actual.content).toContain('(błąd odczytu)');
  expect(note.actual.content).toContain('Fikcyjna przyszła kontrola');
});

test('selected patient: future matters, history, plans and new reminders stay scoped while the bell stays global', async ({ page }) => {
  const { frame, ids, notes, planIds, planReminders, futureDate, card } = await setup(page, { plans: true });
  await expect(frame.locator('#remindersInline')).toHaveCount(1);
  await expect(frame.locator('#vhomePatientRemindersSlot #remindersInline')).toHaveAttribute('data-home-reminders-presentation', 'true');
  await expect(card.locator('.vhome-reminders-entry')).toHaveCount(4);
  await expect(card).not.toContainText('Fikcyjna B');
  await expect(frame.locator('#vhomePatientOverview #vhomePatientRemindersSlot')).toHaveCount(1);
  const bounds = await card.evaluate(node => {
    const card = node.getBoundingClientRect(), slot = node.closest('#vhomePatientRemindersSlot').getBoundingClientRect();
    return { left: card.left - slot.left, right: slot.right - card.right, width: card.width };
  });
  expect(bounds.width).toBeGreaterThan(0);
  expect(bounds.left).toBeGreaterThanOrEqual(-1);
  expect(bounds.right).toBeGreaterThanOrEqual(-1);
  await card.screenshot({ path: test.info().outputPath('home-reminders-patient-desktop-card.png') });

  await failNextTopScopedRead(page);
  const dialog = await open(page, card, {initialTab:null});
  await expect(dialog).toHaveAttribute('data-home-reminders-phase', 'error');
  await expect(dialog.getByRole('alert')).toContainText('Nie udało się wczytać przypomnień');
  await dialog.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(dialog).toHaveAttribute('data-home-reminders-phase', 'ready', {timeout:30_000});
  await dialog.getByRole('tab', {name:'Do wykonania', exact:true}).click();
  await boundedGeometry(page, DIALOG);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(dialog.getByRole('tab')).toHaveText(['Do wykonania', 'Historia']);
  await expect(dialog.locator('[data-home-reminders-context]')).toBeVisible();
  await expect(dialog.locator('[data-home-reminders-context]')).toContainText('Antoni');
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(4);
  await expect(dialog.locator('.vhome-reminders-full-entry > .vb22-detail-patient:visible')).toHaveCount(0);
  await expect(row(dialog, notes.aFuture)).toContainText('Zaplanowane');
  await expect(row(dialog, planReminders.a.id)).toContainText('Fikcyjny plan A');
  await expect(dialog.locator(`[data-note-id="${planReminders.b.id}"]`)).toHaveCount(0);
  await expect(dialog.locator(`[data-note-id="${notes.bPast}"]`)).toHaveCount(0);
  await expect(dialog.locator(`[data-note-id="${notes.activity}"]`)).toHaveCount(0);
  await dialog.getByRole('tab', { name: 'Historia', exact: true }).click();
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(1);
  await expect(dialog.locator(`[data-note-id="${notes.aDone}"]`)).toBeVisible();
  await expect(dialog.locator(`[data-note-id="${notes.bDone}"]`)).toHaveCount(0);
  await close(dialog);
  const overview = frame.locator('#vhomePatientOverview');
  await overview.getByRole('tab', { name: 'Plany opieki', exact: true }).click();
  await expect(overview.locator(`.vcp [data-plan-id="${planIds.a}"]`)).toBeVisible();
  await expect(overview.locator(`.vcp [data-plan-id="${planIds.b}"]`)).toHaveCount(0);
  await overview.getByRole('tab', { name: 'Przypomnienia', exact: true }).click();
  await open(page, card);
  const localQuery = dialog.getByRole('searchbox', { name: 'Szukaj przypomnienia', exact: true });
  // Local search belongs to History. Active matters are grouped by due date.
  const historyTab = dialog.getByRole('tab', { name: 'Historia', exact: true });
  const pendingTab = dialog.getByRole('tab', { name: 'Do wykonania', exact: true });
  await historyTab.click();
  await localQuery.fill('Fikcyjna A wykonana sprawa');
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(1);
  await expect(dialog.locator(`[data-note-id="${notes.aDone}"]`)).toBeVisible();
  await localQuery.fill('Fikcyjna B');
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(0);
  await localQuery.fill('');
  await pendingTab.click();
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(4);
  const beforeEdit = await stored(frame, notes.aPast);
  await chooseReminderAction(dialog, notes.aPast, 'Edytuj treść przypomnienia');
  await expect(dialog).toHaveCount(0);
  const editor = frame.locator('#vhomePatientNoteDialog'); await expect(editor).toBeVisible();
  await expect(editor.locator('.vilda-patient-note-editor-overlay')).toBeVisible();
  expect(await editor.locator('input').evaluateAll(nodes => nodes.map(node => node.value))).toContain('Fikcyjna A zaległa kontrola');
  await editor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(editor).toBeHidden(); await expect(dialog).toBeVisible();
  await expect(pendingTab).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.locator(`[data-note-id="${notes.aPast}"]`)).toHaveAttribute('aria-current', 'true');
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(4);
  await expect(dialog.locator(`[data-note-id="${notes.bPast}"]`)).toHaveCount(0);
  expect(await stored(frame, notes.aPast)).toEqual(beforeEdit);
  await expect(localQuery).toBeHidden();
  await dialog.getByRole('button', { name: 'Dodaj przypomnienie', exact: true }).click();
  await expect(dialog.locator('.vb22-patient-selected')).toContainText('Fikcyjny Antoni');
  await expect(dialog.locator(`.vb22-patient-option[data-patient-id="${ids.b}"]`)).toHaveCount(0);
  await dialog.getByLabel('Treść przypomnienia', { exact: true }).fill('Fikcyjna nowa sprawa tylko A');
  await dialog.getByLabel('Przypomnij w dniu', { exact: true }).fill(futureDate);
  await dialog.getByRole('button', { name: 'Zapisz przypomnienie', exact: true }).click();
  await expect.poll(() => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .filter(note => note.title === 'Fikcyjna nowa sprawa tylko A').map(note => note.patientId), ids.a)).toEqual([ids.a]);
  expect(await frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .some(note => note.title === 'Fikcyjna nowa sprawa tylko A'), ids.b)).toBe(false);
  await close(dialog); await expect(card.locator('.vhome-reminders-count')).toHaveText('5');

  // In a patient chart the bell selects that person's reminders. The header
  // search opens the independent account-wide workspace and its due list.
  await page.locator('#vildaRemindersBtn').click();
  await expect(card).toBeVisible();
  await expect(page.locator(DIALOG)).toHaveCount(0);
  await page.locator('#vildaHeaderSearchBtn').click();
  const legacy = page.locator('dialog.vb22-modal'); await expect(legacy).toBeVisible();
  await legacy.locator('.vb22-tabs [data-tab="active"]').click();
  await expect(legacy).not.toHaveClass(/vhome-reminders-dialog/);
  await expect(legacy.locator('[data-filter="all"] .vb22-count')).toHaveText('5');
  await expect(legacy.locator('.vb22-row:not(.vgs-row)')).toHaveCount(5);
  await expect(legacy.locator(`[data-note-id="${notes.bPast}"]`)).toBeVisible();
  await expect(legacy.locator(`[data-note-id="${planReminders.a.id}"]`)).toBeVisible();
  await expect(legacy.locator(`[data-note-id="${planReminders.b.id}"]`)).toBeVisible();
  await expect(legacy.locator(`[data-note-id="${notes.aFuture}"]`)).toHaveCount(0);
  await legacy.getByRole('button', { name: 'Szukaj', exact: true }).click();
  await legacy.getByRole('searchbox', { name: 'Szukaj we wszystkich pacjentach i sprawach', exact: true }).fill('Fikcyjne zebranie bez pacjenta');
  await expect(legacy.locator(`[data-search-id="note:${notes.activity}"]`)).toBeVisible();
  await legacy.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();

  await openPatientReminders(frame, ids.b); await settled(frame);
  await expect(card.locator('.vhome-reminders-count')).toHaveText('2');
  await expect(card).toContainText('Fikcyjna B zaległa kontrola'); await expect(card).not.toContainText('Fikcyjna A');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const fullHeight = (await card.boundingBox()).height;
  const entries = card.locator('.vhome-reminders-entry');
  await expect(entries).toHaveCount(2);
  for (const entry of await entries.all()) {
    const box = await entry.boundingBox(), bounds = await card.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(bounds.y);
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
  }
  await card.screenshot({ path: test.info().outputPath('home-reminders-patient-mobile-card.png') });
  await open(page, card); const mobile = await boundedGeometry(page, DIALOG);
  await chooseReminderAction(dialog, notes.bPast, 'Oznacz jako wykonane');
  const outcome = page.locator(OUTCOME); await expect(outcome).toBeVisible();
  const child = await boundedGeometry(page, OUTCOME);
  for (const key of ['x', 'y', 'width', 'height']) expect(child[key]).toBeCloseTo(mobile[key], 0);
  const evidence = test.info().outputPath('home-reminders-patient-mobile-geometry.json');
  writeFileSync(evidence, JSON.stringify({ main: mobile, outcome: child }, null, 2));
  await page.screenshot({ path: test.info().outputPath('home-reminders-patient-mobile-dialog.png') });
  await browserBackInApp(page);
  await expect(outcome).toHaveCount(0); await expect(dialog).toBeVisible();
  const detail = dialog.getByRole('region', {name:'Szczegóły przypomnienia', exact:true});
  await expect(detail.getByText('Fikcyjna B zaległa kontrola', {exact:true})).toBeVisible();
  await expect(dialog.locator(`[data-note-id="${notes.bPast}"]`)).toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  await browserBackInApp(page);
  await expect(dialog).toHaveCount(0); await expect(card).toBeVisible();
  await expect(card.getByText('Fikcyjna B zaległa kontrola', {exact:true})).toBeVisible();
  expect((await stored(frame, notes.bPast)).completedAtISO).toBeFalsy();
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  // A chart with just the plan reminder contracts below the former 352px slot.
  await frame.evaluate(id => window.VildaVault.completePatientNote(id), notes.bPast);
  await expect(entries).toHaveCount(1);
  // Karta rysuje się po zmianie od nowa: tuż po niej boundingBox() bywa null.
  await expect.poll(async () => (await card.boundingBox())?.height ?? Infinity).toBeLessThan(Math.min(352, fullHeight));
});

test('selected patient: stale actions cannot start a write and an already submitted result stays with its original patient', async ({ page }) => {
  const { frame, ids, notes, card } = await setup(page);
  const beforeA = await stored(frame, notes.aPast), beforeB = await stored(frame, notes.bPast);
  let dialog = await open(page, card);
  await chooseReminderAction(dialog, notes.aPast, 'Oznacz jako wykonane');
  const outcome = page.locator(OUTCOME); await expect(outcome).toBeVisible();
  await outcome.getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true }).fill('Fikcyjny odrzucony stary formularz.');
  // Change just the ownership pointer and invoke the retained real submit in
  // the same turn, before a poll/event could tear down the old UI. This is a
  // deliberate synchronous boundary probe, not a substitute patient loader.
  await page.evaluate(next => {
    const home = document.querySelector('iframe.app-pane[title="Start"]').contentWindow;
    window.__homeRemindersWrites = [];
    const native = window.VildaVault.saveReminderOutcome;
    window.VildaVault.saveReminderOutcome = function (request) { window.__homeRemindersWrites.push(structuredClone(request)); return native.apply(this, arguments); };
    home.sessionStorage.setItem('vildaCurrentPatientId', next);
    document.querySelector('dialog.vb22-outcome button[type="submit"]').click();
  }, ids.b);
  await expect(outcome).toHaveCount(0); await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__homeRemindersWrites)).toEqual([]);
  expect(await stored(frame, notes.aPast)).toEqual(beforeA); expect(await stored(frame, notes.bPast)).toEqual(beforeB);
  // Restore only the ID-only probe, then let the actual runtime rebuild A.
  await frame.evaluate(original => sessionStorage.setItem('vildaCurrentPatientId', original), ids.a);
  await openPatientReminders(frame, ids.a);
  await expect(card).toBeVisible(); await expect(card.locator('.vhome-reminders-count')).toHaveText('3');
  dialog = await open(page, card);
  await chooseReminderAction(dialog, notes.aPast, 'Oznacz jako wykonane');
  await expect(outcome).toBeVisible();
  await outcome.getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true }).fill('Fikcyjny przyjęty zapis wyłącznie dla A.');
  await page.evaluate(() => {
    const native = window.VildaVault.saveReminderOutcome;
    window.VildaVault.saveReminderOutcome = function (request) {
      const submitted = structuredClone(request); window.__homeSubmittedReminder = submitted;
      return new Promise(resolve => { window.__homeReleaseReminder = () => resolve(native.call(this, submitted)); });
    };
  });
  await outcome.getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.__homeSubmittedReminder));
  expect((await page.evaluate(() => window.__homeSubmittedReminder)).patientId).toBe(ids.a);
  await frame.evaluate(next => sessionStorage.setItem('vildaCurrentPatientId', next), ids.b);
  await expect(outcome).toHaveCount(0); await expect(dialog).toHaveCount(0);
  await frame.evaluate(original => { sessionStorage.setItem('vildaCurrentPatientId', original); }, ids.a);
  await openPatientReminders(frame, ids.b); await settled(frame);
  await expect(card.locator('.vhome-reminders-count')).toHaveText('1');
  await page.evaluate(() => window.__homeReleaseReminder());
  await expect.poll(async () => Boolean((await stored(frame, notes.aPast)).completedAtISO)).toBe(true);
  expect((await stored(frame, notes.aPast)).body).toContain('Fikcyjny przyjęty zapis wyłącznie dla A.');
  expect(await stored(frame, notes.bPast)).toEqual(beforeB);
  expect(await page.evaluate(() => window.__homeRemindersWrites.map(request => request.patientId))).toEqual([ids.a]);
  await expect(card).toContainText('Fikcyjna B zaległa kontrola'); await expect(card).not.toContainText('Fikcyjna A');
  await expect(page.locator(DIALOG)).toHaveCount(0); await expect(page.locator(OUTCOME)).toHaveCount(0);
});

test('selected patient: late history, PRO revocation and lock dispose old patient views', async ({ page }) => {
  const fixture = await setup(page), { ids, notes } = fixture;
  let { frame, card } = fixture;
  await page.evaluate(() => {
    const native = window.VildaVault.listReminderHistory;
    window.VildaVault.listReminderHistory = async function (...args) {
      const result = await native.apply(this, args); window.__homeHistoryReadStarted = true;
      return new Promise(resolve => { window.__homeReleaseHistory = () => resolve(result); });
    };
  });
  // The footer opens History and starts its first read. Install the gate
  // before opening it so this case observes the uncached production read.
  let dialog = await open(page, card, {initialTab:null});
  await page.waitForFunction(() => window.__homeHistoryReadStarted === true);
  await frame.evaluate(next => sessionStorage.setItem('vildaCurrentPatientId', next), ids.b);
  await expect(dialog).toHaveCount(0);
  await frame.evaluate(original => { sessionStorage.setItem('vildaCurrentPatientId', original); }, ids.a);
  await openPatientReminders(frame, ids.b); await settled(frame);
  await expect(card.locator('.vhome-reminders-count')).toHaveText('1');
  await page.evaluate(() => window.__homeReleaseHistory());
  await expect(card).toContainText('Fikcyjna B zaległa kontrola'); await expect(card).not.toContainText('Fikcyjna A');
  await expect(page.locator(`[data-note-id="${notes.aDone}"]`)).toHaveCount(0);
  await failNextTopScopedRead(page); dialog = await open(page, card, {initialTab:null});
  await expect(dialog).toHaveAttribute('data-home-reminders-phase', 'error');
  await frame.evaluate(next => sessionStorage.setItem('vildaCurrentPatientId', next), ids.a);
  await expect(dialog).toHaveCount(0);
  await frame.evaluate(original => sessionStorage.setItem('vildaCurrentPatientId', original), ids.b);
  await openPatientReminders(frame, ids.b);
  await expect(card).toBeVisible(); await expect(card.locator('.vhome-reminders-count')).toHaveText('1');
  dialog = await open(page, card);
  await chooseReminderAction(dialog, notes.bPast, 'Oznacz jako wykonane');
  await expect(page.locator(OUTCOME)).toBeVisible();
  await frame.evaluate(() => window.VildaProAccess.setPlan('free'));
  await expect(page.locator(OUTCOME)).toHaveCount(0); await expect(dialog).toHaveCount(0); await expect(card).toBeHidden();
  await frame.evaluate(() => window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z'));
  await expect(frame.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  // Unikamy dalszej pracy w dokumencie, w którym zmienił się plan: od #1362 jego szkic pozostaje
  // odizolowany także po powrocie do PRO („Szkic pochodzi z innego planu…”), a skutku takiej zmiany
  // ten test nie ocenia. Lekarz otwiera więc aplikację ponownie, już w PRO.
  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page); card = frame.locator(CARD);
  await useSavedFixturePlan(frame); await settled(frame);
  await openPatientReminders(frame, ids.b);
  await expect(frame.locator('#vhomeGabinetHeader h1')).toContainText('Beata');
  await expect(card).toBeVisible(); dialog = await open(page, card);
  await chooseReminderAction(dialog, notes.bPast, 'Oznacz jako wykonane');
  await expect(page.locator(OUTCOME)).toBeVisible();
  const lockReports = [], lockWrites = [];
  await page.exposeFunction('__homeReminderLockReport', report => { lockReports.push(report); });
  await page.exposeFunction('__homeReminderLockedWrite', request => { lockWrites.push(request); });
  await page.evaluate(() => {
    const home = document.querySelector('iframe.app-pane[title="Start"]').contentWindow;
    const submit = document.querySelector('dialog.vb22-outcome button[type="submit"]');
    const writes = [], report = window.__homeReminderLockReport, writeReport = window.__homeReminderLockedWrite;
    const native = window.VildaVault.saveReminderOutcome;
    window.VildaVault.saveReminderOutcome = function (request) {
      writes.push(structuredClone(request)); void writeReport(structuredClone(request)).catch(() => {});
      return native.apply(this, arguments);
    };
    // Retain and invoke the actual action synchronously, before APP navigation
    // retires this whole realm. Node receives the result outside that lifetime.
    home.VildaVault.lock(); submit.click();
    void report({ connected: submit.isConnected, writes }).catch(() => {});
  });
  await expect.poll(() => lockReports.length).toBe(1);
  expect(lockReports[0]).toEqual({ connected: false, writes: [] });
  expect(lockWrites).toEqual([]);
  await expect(page.locator(OUTCOME)).toHaveCount(0); await expect(dialog).toHaveCount(0);
  // APP may remove the old iframe when locking. Inspect the live panes rather
  // than waiting on a locator whose original frame has already been retired.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('iframe.app-pane')].every(pane => {
    const card = pane.contentDocument?.querySelector('#vhomePatientRemindersSlot #remindersInline .vhome-reminders-card');
    return !pane.getClientRects().length || !card || !card.getClientRects().length;
  }))).toBe(true);
});

test('selected patient: replacing an account closes an active editor before its retained action can write', async ({ page }) => {
  const { frame, notes, card } = await setup(page), dialog = await open(page, card);
  await chooseReminderAction(dialog, notes.aPast, 'Oznacz jako wykonane');
  await expect(page.locator(OUTCOME)).toBeVisible();
  await page.evaluate(() => {
    window.__homeOldAccountSubmit = document.querySelector('dialog.vb22-outcome button[type="submit"]');
    window.__homeReplacementWrites = [];
    const native = window.VildaVault.saveReminderOutcome;
    window.VildaVault.saveReminderOutcome = function (request) { window.__homeReplacementWrites.push(structuredClone(request)); return native.apply(this, arguments); };
  });
  const previousAccount = await frame.evaluate(() => window.VildaVault.getCurrentUser().userId);
  const created = await frame.evaluate(() => window.VildaVault.createUser('Fictional#ReminderAccount2026!', {
    label: 'Fikcyjne drugie konto przypomnień', iterations: 10000,
  }));
  expect(created.userId).not.toBe(previousAccount);
  await expect(page.locator(DIALOG)).toHaveCount(0); await expect(page.locator(OUTCOME)).toHaveCount(0);
  await page.evaluate(() => window.__homeOldAccountSubmit.click());
  expect(await page.evaluate(() => window.__homeReplacementWrites)).toEqual([]);
  await expect(card).toBeHidden();
});

test('selected patient: an unsupported parent bridge fails closed and a current bridge keeps the patient scope', async ({ page }) => {
  const { frame, ids, notes, card } = await setup(page);
  const before = await frame.evaluate(async ids => ({
    a: await window.VildaVault.listPatientNotesForPatient(ids.a),
    b: await window.VildaVault.listPatientNotesForPatient(ids.b),
  }), ids);
  const reports = await frame.evaluate(() => {
    const host = window.top, originalAPI = host.VildaAuthUI;
    const originalPresenter = host.VildaHomeRemindersPresentation;
    const originalAlert = window.alert, originalHostAlert = host.alert;
    const expand = document.querySelector('#vhomePatientRemindersSlot .vild-rem-all');
    const reports = [];
    for (const mode of ['old-api', 'missing-presenter']) {
      let calleeCalls = 0;
      const notices = [];
      try {
        const invoked = function () { calleeCalls += 1; return false; };
        // Simulate the earlier shell API that ignores the new scope options,
        // then the current API whose presenter is not available yet.
        host.VildaAuthUI = mode === 'old-api' ? { maybeShowReminders: invoked }
          : Object.assign({}, originalAPI, { maybeShowReminders: invoked });
        host.VildaHomeRemindersPresentation = mode === 'missing-presenter' ? undefined : originalPresenter;
        window.alert = host.alert = message => { notices.push(String(message)); };
        expand.click();
        reports.push({ mode, calleeCalls, notices, dialogs: host.document.querySelectorAll('dialog.vb22-modal,dialog.vb22-outcome').length });
      } finally {
        // No mocked bridge, renderer or alert survives this synchronous turn.
        host.VildaAuthUI = originalAPI;
        host.VildaHomeRemindersPresentation = originalPresenter;
        window.alert = originalAlert; host.alert = originalHostAlert;
      }
    }
    return { probes: reports, restored: host.VildaAuthUI === originalAPI
      && host.VildaHomeRemindersPresentation === originalPresenter
      && window.alert === originalAlert && host.alert === originalHostAlert };
  });
  expect(reports.restored).toBe(true);
  for (const report of reports.probes) {
    expect(report.calleeCalls, report.mode).toBe(0);
    expect(report.dialogs, report.mode).toBe(0);
    expect(report.notices, report.mode).toEqual(['Odśwież całą kartę przeglądarki, aby dokończyć aktualizację aplikacji.']);
  }
  await expect(page.locator('dialog.vb22-modal,dialog.vb22-outcome')).toHaveCount(0);
  expect(await frame.evaluate(async ids => ({
    a: await window.VildaVault.listPatientNotesForPatient(ids.a),
    b: await window.VildaVault.listPatientNotesForPatient(ids.b),
  }), ids)).toEqual(before);
  const dialog = await open(page, card);
  await expect(dialog.locator('.vhome-reminders-full-entry')).toHaveCount(3);
  await expect(row(dialog, notes.aFuture)).toBeVisible();
  await expect(dialog.locator(`[data-note-id="${notes.bPast}"]`)).toHaveCount(0);
  await close(dialog);
});

// P-PRZYPOMNIENIA-STAN (owner decision 2026-12-07): with one patient's record
// header unreadable in the real encrypted Vault, the Gabinet start keeps the
// other reminders and names the skipped patient once. The patient card of
// another person shows no such sentence and the bell keeps its read error.
test('Gabinet start lists the readable reminders and one sentence when another patient record is unreadable', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await frame.evaluate(async ({ a, b }) => {
    const day = offset => { const date = new Date(); date.setDate(date.getDate() + offset); return date.toLocaleDateString('sv-SE'); };
    for (const [patientId, title, offset] of [[a, 'Fikcyjna A zaległa kontrola', -2], [b, 'Fikcyjna B zaległa kontrola', -1]]) {
      await window.VildaVault.savePatientNote({ patientId, title, category: 'reminder-contact',
        body: 'Fikcyjne ustalenia przypomnienia.', dueDateISO: day(offset) });
    }
  }, ids);
  const start = frame.locator('#vhomeGabinetStart'), grid = start.locator('.vgs-office-grid');
  const reminders = grid.locator('.vgs-reminders .vgs-related-body');
  const sentence = 'Nie udało się odczytać przypomnień 1 pacjenta.';
  await start.locator('[data-entry="office"]').click();
  await expect(reminders).toContainText('Fikcyjna A zaległa kontrola');
  await expect(reminders).toContainText('Fikcyjna B zaległa kontrola');
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveCount(0);

  // Open A from the Gabinet reminder while every record is readable.
  // P-PRZYPOMNIENIA-KAFEL: the row opens the record; its quick actions name the reminder too.
  await reminders.locator('button.vgs-related-row').filter({ hasText: 'Fikcyjna A zaległa kontrola' }).click();
  const host = frame.locator('#vhomePatientOverview #remindersInline');
  await expect(host).toContainText('Fikcyjna A zaległa kontrola');
  await settled(frame);

  // Damage B's actual header ciphertext in this disposable fictional Vault.
  await frame.evaluate(async other => {
    const vault = window.VildaVault;
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(vault.USER_DB_PREFIX + vault.getCurrentUser().userId);
      req.onupgradeneeded = () => req.transaction.abort();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('patients', 'readwrite'), rows = tx.objectStore('patients'), get = rows.get(other);
        get.onsuccess = () => {
          const row = get.result, data = row.headerCipher.data;
          row.headerCipher.data = (data[0] === 'A' ? 'B' : 'A') + data.slice(1);
          rows.put(row);
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }, ids.b);

  // A's own card: its reminders stay, and another person's record adds no sentence.
  const card = await frame.evaluate(async () => {
    const node = document.querySelector('#vhomePatientOverview #remindersInline');
    await window.VildaAuthUI.renderRemindersInline(node);
    return { phase: node.dataset.remindersState, content: node.innerText, sentence: node.querySelectorAll('[data-reminders-unreadable]').length };
  });
  expect(card).toMatchObject({ phase: 'ready', sentence: 0 });
  expect(card.content).toContain('Fikcyjna A zaległa kontrola');
  expect(card.content).not.toContain('Nie udało się');

  // Back on the Gabinet start, the reminders card reads again.
  await frame.locator('#vhomeGabinetHeader .gb-breadcrumb').getByRole('button').click();
  const notice = reminders.locator('[data-unreadable-patients]');
  await expect(notice).toHaveText(sentence);
  await expect(notice).toHaveAttribute('data-unreadable-patients', '1');
  await expect(reminders).toContainText('Fikcyjna A zaległa kontrola');
  await expect(reminders).not.toContainText('Fikcyjna B zaległa kontrola');
  await expect(reminders).not.toContainText('Nie udało się wczytać przypomnień');
  await expect(reminders.locator('.vgs-retry')).toHaveCount(0);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await expect(notice).toBeVisible();
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await grid.locator('.vgs-reminders').screenshot({ path: test.info().outputPath(`gabinet-unreadable-patient-${width}.png`) });
  }

  // The bell keeps its strict count read and reports the error unchanged.
  await page.evaluate(() => window.VildaChrome.refreshRemindersBtn());
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('aria-label', /Nie udało się wczytać przypomnień/);
});

// P-PRZYPOMNIENIA-STAN, review fixes F1/F2: when the selected patient's own
// record header cannot be opened, the patient card names it in one sentence,
// inset exactly like its entries and heading, and its count is blank, not "0".
test('the patient card names its own unreadable record with a blank count, inset like its entries', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await frame.evaluate(async ({ a, b }) => {
    const day = offset => { const date = new Date(); date.setDate(date.getDate() + offset); return date.toLocaleDateString('sv-SE'); };
    for (const [patientId, title, offset] of [[a, 'Fikcyjna A zaległa kontrola', -2], [a, 'Fikcyjna A przyszła kontrola', 5],
      [b, 'Fikcyjna B zaległa kontrola', -1]]) {
      await window.VildaVault.savePatientNote({ patientId, title, category: 'reminder-contact',
        body: 'Fikcyjne ustalenia przypomnienia.', dueDateISO: day(offset) });
    }
  }, ids);
  await openPatientReminders(frame, ids.a); await settled(frame);
  const card = frame.locator(CARD), count = card.locator('.vhome-reminders-count');
  const notice = card.locator('[data-reminders-unreadable]');
  await expect(card).toHaveAttribute('data-home-reminders-phase', 'ready', { timeout: 30_000 });
  await expect(count).toHaveText('2');
  // Left/right distances from the card's outer edges: the heading's content
  // box, every entry and every sentence. The card itself has a 1 px border.
  const geometry = () => frame.evaluate(selector => {
    const card = document.querySelector(selector), box = card.getBoundingClientRect();
    const head = card.querySelector('.vb22-head'), hb = head.getBoundingClientRect(), hs = getComputedStyle(head);
    const edges = node => { const rect = node.getBoundingClientRect(); return { left: rect.left - box.left, right: box.right - rect.right }; };
    return {
      heading: { left: hb.left + parseFloat(hs.paddingLeft) - box.left, right: box.right - hb.right + parseFloat(hs.paddingRight) },
      entries: Array.from(card.querySelectorAll('.vhome-reminders-entry')).map(edges),
      notices: Array.from(card.querySelectorAll('[data-reminders-unreadable]')).map(edges),
      scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  }, CARD);
  const near = (actual, expected) => expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(1);
  const sizes = [[390, 844], [1440, 1000]], inset = {};
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const before = await geometry();
    expect(before.entries).toHaveLength(2); expect(before.notices).toHaveLength(0);
    for (const entry of before.entries) { near(entry.left, before.heading.left); near(entry.right, before.heading.right); }
    expect(before.heading.left).toBeGreaterThan(2);
    inset[width] = before.entries[0];
  }

  // Damage A's actual header ciphertext in this disposable fictional Vault.
  await frame.evaluate(async own => {
    const vault = window.VildaVault;
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(vault.USER_DB_PREFIX + vault.getCurrentUser().userId);
      req.onupgradeneeded = () => req.transaction.abort();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('patients', 'readwrite'), rows = tx.objectStore('patients'), get = rows.get(own);
        get.onsuccess = () => {
          const row = get.result, data = row.headerCipher.data;
          row.headerCipher.data = (data[0] === 'A' ? 'B' : 'A') + data.slice(1);
          rows.put(row);
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }, ids.a);
  await frame.evaluate(() => window.VildaAuthUI.renderRemindersInline(document.querySelector('#vhomePatientOverview #remindersInline')));
  await expect(notice).toHaveText('Nie udało się odczytać przypomnień 1 pacjenta.');
  await expect(notice).toHaveAttribute('data-reminders-unreadable', '1');
  expect(await notice.evaluate(node => node.textContent)).toBe('Nie udało się odczytać przypomnień 1\u00a0pacjenta.');
  await expect(card).toHaveAttribute('data-home-reminders-phase', 'ready');
  await expect(card).not.toContainText('Fikcyjna A');
  await expect(card).not.toContainText('Fikcyjna B');
  await expect(card.locator('.vhome-reminders-empty, .vild-rem-empty')).toHaveCount(0);
  // F1: no "0" next to the sentence.
  await expect(count).toHaveText('');
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(notice).toBeVisible();
    const after = await geometry();
    expect(after.notices).toHaveLength(1);
    // F2: the sentence keeps the entries' and the heading's inset on both sides.
    near(after.notices[0].left, inset[width].left); near(after.notices[0].right, inset[width].right);
    near(after.notices[0].left, after.heading.left); near(after.notices[0].right, after.heading.right);
    expect(after.scroll).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await frame.locator('#vhomePatientRemindersSlot').screenshot({ path: test.info().outputPath(`patient-own-unreadable-${width}.png`) });
  }
});

// The intermediate Workspace preview had four fixed-height cards. Keep the
// original geometry contract on the release that actually provides that view.
test.describe('Poprzednia wersja z podglądem Workspace', () => {
  test.use({baseURL:withPreviousHomeRelease});
  test('cztery karty zachowują kolejność i jednakową wysokość', async ({page}) => {
    await page.addInitScript(() => { window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true; });
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    await loadPatient(frame, ids.a, 'restore');
    await settled(frame);
    await expect(frame.locator('#vhomeMainCards #remindersInline')).toHaveAttribute('data-home-reminders-presentation', 'true');
    const slots = frame.locator('#vhomeMainCards > *');
    await expect(slots).toHaveCount(4);
    expect(await slots.evaluateAll(nodes => nodes.map(node => node.id))).toEqual(['vhomeGrowthCard', 'vhomePatientCard', 'vhomeDietCard', 'remindersInline']);
    for (const box of await slots.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height))) expect(box).toBeCloseTo(352, 0);
    const card = frame.locator('#vhomeMainCards #remindersInline .vhome-reminders-card');
    await expect(card).toBeVisible();
    expect((await card.boundingBox()).height).toBeCloseTo(352, 0);
    expect((await card.locator('.vb22-head').boundingBox()).height).toBeCloseTo(80, 0);
    await expect(card.locator('.vb22-head button:visible')).toHaveCount(1);
    await expect(card.locator('.vb22-action-zone')).toBeHidden();
    const compactGeometry = await card.evaluate(node => {
      const box = node.getBoundingClientRect(), range = document.createRange();
      range.selectNodeContents(node.querySelector('.vb22-head h2'));
      const title = range.getBoundingClientRect(), arrow = node.querySelector('.vb22-foot button svg').getBoundingClientRect();
      return { titleInset: title.left - box.left, arrowInset: box.right - arrow.right };
    });
    expect(Math.abs(compactGeometry.titleInset - 21)).toBeLessThanOrEqual(1);
    expect(Math.abs(compactGeometry.arrowInset - 21)).toBeLessThanOrEqual(1);
    await expect(card.getByRole('button', {name:'Wszystkie przypomnienia', exact:true})).toBeVisible();
    await frame.evaluate(id => window.VildaVault.savePatientNote({patientId:id, category:'reminder-contact',
      title:'Fikcyjne sprawdzenie poprzedniego widoku', body:'Zapis do próby poprzedniego układu.',
      dueDateISO:new Date().toLocaleDateString('sv-SE')}), ids.a);
    await card.getByRole('button', {name:'Powiększ Przypomnienia', exact:true}).click();
    const dialog = page.locator(DIALOG);
    await expect(dialog.getByRole('tab')).toHaveText(['Do wykonania', 'Historia', 'Plany']);
    const row = dialog.locator('.vhome-reminders-full-entry > .vhome-reminders-entry-open').first();
    await expect(row).toBeVisible();
    expect(Math.abs((await row.locator('.vb22-row-title').boundingBox()).x - (await row.boundingBox()).x)).toBeLessThanOrEqual(1);
    await dialog.getByRole('tab', {name:'Plany', exact:true}).click();
    await expect(dialog.locator('.vb22-care-host')).toBeVisible();
  });
});
