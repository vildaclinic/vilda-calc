import { expect, test } from '../support/test-czas.mjs';
import { fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient, prepareGabinet, startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { createList, openWaitlists, waitlistCard } from '../support/terminarz-waitlist-fixture.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

async function calendar(page) {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const menu = await visibleChromeMenu(page);
  async function go(file) {
    await menu.locator('a[href="' + file + '.html"]').first().click();
    if (file === 'index') {
      await expect(frame.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({ timeout: 15_000 });
    } else await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible();
  }
  await go('terminarz');
  const panel = await shellFrame(page, 'Terminarz');
  await panel.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked() && window.VildaTerminarz);
  // Ramka Terminarza powstała przed kontem. Zapis osoby wymaga potwierdzonego planu także w tym
  // dokumencie (P-PRO-HISTORY, #1362); używamy zapisanego fikcyjnego planu Startu, jak Lab w #1367.
  await useSavedFixturePlan(panel);
  const title = panel.locator('#tzNtTitle');
  const field = panel.locator('#tzNtSearch');
  const save = panel.locator('#tzNtSave:visible,#tzNtSaveTop:visible').first();
  const overlay = panel.locator('#tzNewTermOverlay');
  const pick = async (name, id) => {
    await field.fill(name);
    await panel.locator('#tzNtList [data-pid="' + id + '"]').click();
    await expect(field).toHaveValue(new RegExp(name));
  };
  const notes = () => frame.evaluate(async () => (await window.VildaVault.listAllPatientNotes())
    .filter(note => note.title.startsWith('Termin fikcyjny')).map(note => [note.title, note.patientId]));
  return { frame, ids, go, panel, title, field, save, overlay, pick, notes };
}

test('spóźniona odpowiedź przy dodawaniu osoby nie zmienia wybranego pacjenta ani odbiorcy wpisu', async ({ page }) => {
  const { frame, ids, panel, title, field, save, overlay, pick, notes } = await calendar(page);
  const messages = [];
  page.on('dialog', async dialog => { messages.push(dialog.message()); await dialog.dismiss(); });
  for (const method of ['findSameNamePatients', 'saveExternalPatient']) {
    await panel.locator('#tzAddBtn').click();
    const name = method === 'findSameNamePatients' ? 'Fikcyjny Karol' : 'Fikcyjny Zewnętrzny';
    await field.fill('Fikcyjny  Antoni');
    await expect(panel.locator('#tzNtList [data-pid="' + ids.a + '"]')).toHaveCount(1);
    await expect(panel.locator('#tzNtList [data-extadd]')).toHaveCount(0);
    // The patient was added after the list opened. Only delay delivery of the actual vault result.
    if (method === 'findSameNamePatients') {
      await frame.evaluate(async payload => window.VildaVault.savePatient(payload, { dedup: false }),
        fictionalPatient({ firstName: 'Karol' }));
    }
    await panel.evaluate(key => {
      const vault = window.VildaVault;
      const original = vault[key];
      vault[key] = async function (...args) {
        vault[key] = original;
        const result = await original.apply(this, args);
        await new Promise(resolve => { window.releaseRecipient = resolve; });
        return result;
      };
    }, method);
    await field.fill(name);
    await panel.locator('#tzNtList [data-extadd]').click();
    await panel.waitForFunction(() => typeof window.releaseRecipient === 'function');
    await pick('Beata', ids.b);
    await title.fill('Termin fikcyjny ' + method);
    await panel.evaluate(async () => {
      window.releaseRecipient();
      delete window.releaseRecipient;
      await new Promise(resolve => { requestAnimationFrame(() => resolve()); });
    });
    await expect(field).toHaveValue(/Beata/);
    await save.click();
    await expect(overlay).toHaveCount(0);
  }
  expect(messages).toEqual([]);
  const saved = await notes();
  expect(saved).toHaveLength(2);
  expect(saved.every(([, id]) => id === ids.b)).toBe(true);
});

test('zmiana karty lub pusta Szybka wymaga wznowienia formularza dla wybranej osoby', async ({ page }) => {
  const { frame, ids, go, panel, title, save, overlay, pick, notes } = await calendar(page);
  await panel.locator('#tzAddBtn').click();
  await pick('Antoni', ids.a);
  await title.fill('Termin fikcyjny A');
  const review = overlay.getByRole('alertdialog');
  // Returning without a change must preserve the draft and not require another decision.
  await go('index');
  await go('terminarz');
  await expect(title).toHaveValue('Termin fikcyjny A');
  await expect(review).toHaveCount(0);
  for (const action of ['change', 'rapid']) {
    await go('index');
    if (action === 'change') await choosePatient(frame, 'Beata');
    else {
      await startAnonymousMeasurement(frame);
      await go('index');
    }
    await go('terminarz');
    await expect(review).toContainText('Antoni');
    await expect(title).toBeHidden();
    if (action === 'rapid') {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(review.getByRole('button', { name: 'Wznów' })).toBeVisible();
      await expect(review.getByRole('button', { name: 'Odrzuć' })).toBeVisible();
      await expect.poll(() => review.evaluate(el =>
        el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    }
    await panel.evaluate(() => document.getElementById('tzNtSave').click());
    await expect(review).toBeVisible();
    expect(await notes()).toEqual([]);
    await review.getByRole('button', { name: 'Wznów' }).click({ timeout: 15_000 });
    await expect(title).toHaveValue('Termin fikcyjny A');
  }
  await save.click();
  await expect(overlay).toHaveCount(0);
  expect(await notes()).toEqual([['Termin fikcyjny A', ids.a]]);
});

test('lista oczekujących rozróżnia imienników w wyborze, podsumowaniu i edycji', async ({ page }) => {
  await openWaitlists(page);
  const label = 'Fikcyjna procedura';
  const [a, b] = await page.evaluate(async patients => {
    const vault = window.VildaVault;
    const people = [];
    for (const payload of patients) {
      const { patientId } = await vault.savePatient(payload, { dedup: false });
      people.push({ id: patientId, shortId: vault.shortHashOfPatientId(patientId) });
    }
    return people;
  }, [fictionalPatient(), fictionalPatient({ age: 8, weight: 26, height: 125 })]);
  await createList(page, label, true);
  const card = waitlistCard(page, label);
  await card.locator('[data-wl-addto]').click();
  await page.locator('#tzWlSearch').fill('Antoni');
  const option = patient => page.locator('#tzWlList [data-pid="' + patient.id + '"]');
  await expect(option(a)).toContainText('17.06.2013');
  await expect(option(b)).toContainText('17.06.2018');
  await expect(option(a)).toContainText(a.shortId);
  await expect(option(b)).toContainText(b.shortId);
  await option(b).click();
  await expect(page.locator('#tzWlSelName')).toContainText('17.06.2018');
  await page.locator('#tzWlSave:visible,#tzWlSave2:visible').click();
  await expect(card).toContainText(b.shortId);
  await card.locator('[data-wl-edit]').click();
  const selected = page.locator('#tzWlOverlay .tz-nt-lockpat__nm');
  await expect(selected).toContainText('17.06.2018');
  await expect(selected).toContainText(b.shortId);
  const ids = await page.evaluate(async type => (await window.VildaVault.listAllPatientNotes())
    .filter(row => row.procedureType === type).map(row => row.patientId), label);
  expect(ids).toEqual([b.id]);
});

test('pełny edytor zachowuje szkic A i wymaga decyzji po przejściu do B', async ({ page }) => {
  const { frame, ids, go, panel, title, pick, notes } = await calendar(page);
  await panel.locator('#tzAddBtn').click();
  await pick('Antoni', ids.a);
  await title.fill('Termin fikcyjny w pełnym edytorze');
  await panel.locator('#tzNtFull').click();
  const sheet = panel.locator('.vilda-pne');
  const body = sheet.locator('textarea:visible').last();
  await expect(sheet.locator('#vilda-pne-title')).toContainText('Antoni');
  await expect(sheet.locator('#vilda-pne-title')).toContainText('17.06.2013');
  await body.fill('Treść fikcyjnej notatki A');
  await go('index');
  await go('terminarz');
  await expect(body).toHaveValue('Treść fikcyjnej notatki A');
  await go('index');
  await choosePatient(frame, 'Beata');
  await go('terminarz');
  const review = panel.locator('#tzNoteEditorOverlay').getByRole('alertdialog');
  await expect(review).toContainText('Antoni');
  await expect(review).toContainText('17.06.2013');
  await expect(sheet).toBeHidden();
  const save = sheet.locator('button').filter({ hasText: 'Dodaj notatkę' });
  await save.evaluate(button => button.click());
  expect(await notes()).toEqual([]);
  await review.getByRole('button', { name: 'Wznów' }).click();
  await expect(body).toHaveValue('Treść fikcyjnej notatki A');
  await save.click();
  await expect(sheet).toHaveCount(0);
  expect(await notes()).toEqual([['Termin fikcyjny w pełnym edytorze', ids.a]]);
});

test('niepełna lista osób nie pozwala potraktować pacjenta jako osoby spoza bazy', async ({ page }) => {
  const { ids, panel, title, field, save, overlay, pick, notes } = await calendar(page);
  await panel.evaluate(() => {
    const vault = window.VildaVault;
    const original = vault.listPatients;
    vault.listPatients = async function (...args) {
      vault.listPatients = original;
      await original.apply(this, args);
      await new Promise(resolve => { window.releaseDirectory = resolve; });
      throw new Error('Fikcyjna awaria listy');
    };
  });
  await panel.locator('#tzAddBtn').click();
  await panel.waitForFunction(() => typeof window.releaseDirectory === 'function');
  await field.fill('Fikcyjny Antoni');
  await title.fill('Termin fikcyjny po ponowieniu');
  await save.click();
  await expect(overlay.locator('#tzNtErr')).toContainText('Trwa wczytywanie');
  expect(await notes()).toEqual([]);
  await panel.evaluate(() => window.releaseDirectory());
  await expect(overlay.locator('#tzNtList')).toContainText('Nie udało się wczytać');
  await save.click();
  await expect(overlay.locator('#tzNtErr')).toContainText('Ponawiam odczyt');
  await expect(overlay.locator('[data-pid="' + ids.a + '"]')).toHaveCount(1);
  await save.click();
  await expect(overlay.locator('#tzNtErr')).toContainText('Wybierz właściwego pacjenta');
  expect(await notes()).toEqual([]);
  await pick('Antoni', ids.a);
  await save.click();
  await expect(overlay).toHaveCount(0);
  expect(await notes()).toEqual([['Termin fikcyjny po ponowieniu', ids.a]]);
});

test('wybór imiennika bez zmiany tekstu odłącza poprzedni szkic i opóźnione otwarcie pełnego edytora', async ({ page }) => {
  const { ids, panel, title, field, pick, notes } = await calendar(page);
  const twin = await panel.evaluate(async person => (await window.VildaVault.savePatient(person, { dedup: false })).patientId,
    fictionalPatient({ age: 8, weight: 26, height: 125 }));
  expect(twin).not.toBe(ids.a);
  await panel.locator('#tzAddBtn').click();
  await pick('Antoni', ids.a);
  const name = await field.inputValue();
  const date = panel.locator('#tzNtDate');
  const initialDay = await date.inputValue();
  await title.fill('Termin fikcyjny A');
  await date.fill('2028-04-04');
  await panel.locator('#tzNtCats [data-cat="treatment"]').click();
  await panel.locator('#tzNtTime').fill('13:35');
  await panel.locator('#tzNtDurPills [data-dur="45"]').click();
  await panel.locator('#tzNtRxStep [data-step="custom"]').click();
  await panel.locator('#tzNtRxStepInput').fill('19');
  await panel.locator('#tzNtRxHorizon [data-mon="3"]').click();

  const full = panel.locator('#tzNtFull');
  await panel.evaluate(() => {
    const auth = window.VildaAuthUI, open = auth.showPatientNoteEditor;
    auth.showPatientNoteEditor = async function (options) {
      auth.showPatientNoteEditor = open;
      await new Promise(resolve => { window.releaseOpening = resolve; });
      window.openingCurrent = options.isCurrent();
      if (window.openingCurrent) return open.call(this, options);
    };
  });
  await full.click();
  await panel.waitForFunction(() => typeof window.releaseOpening === 'function');
  async function selectTwin(id) {
    // Mousedown on an already matching row can change the ID without an input or click event.
    await field.blur();
    await field.focus();
    const row = panel.locator('#tzNtList [data-pid="' + id + '"]');
    await expect(row).toBeVisible();
    await row.dispatchEvent('mousedown');
    await expect(field).toHaveValue(name);
  }
  await selectTwin(twin);
  await expect(title).toHaveValue('Wizyta kontrolna');
  await expect(date).toHaveValue(initialDay);
  await expect(panel.locator('#tzNtRxStep [data-step="0"]')).toHaveClass(/is-on/);
  await expect(panel.locator('#tzNtRxHorizon [data-mon="12"]')).toHaveClass(/is-on/);
  await expect(panel.locator('#tzNtRxStepInput')).toHaveValue('28');
  // The pending opening belongs to A before the switch. Returning to the
  // identical name and ID still must not revive it.
  await selectTwin(ids.a);
  await panel.evaluate(() => window.releaseOpening());
  await panel.waitForFunction(() => window.openingCurrent === false, null, { timeout: 5000 });
  await expect(panel.locator('.vilda-pne')).toHaveCount(0);
  await expect(title).toHaveValue('Termin fikcyjny A');
  await selectTwin(twin);
  await title.fill('Termin fikcyjny B');
  await panel.locator('#tzNtCats [data-cat="wynik-badania"]').click();
  await panel.locator('#tzNtPendingChk').click();
  await panel.locator('#tzNtRecheck [data-recheck="custom"]').click();
  await panel.locator('#tzNtRecheckCustom').fill('16');
  await selectTwin(ids.a);
  await expect(title).toHaveValue('Termin fikcyjny A');
  await expect(date).toHaveValue('2028-04-04');
  await expect(panel.locator('#tzNtTime')).toHaveValue('13:35');
  await expect(panel.locator('#tzNtDurPills [data-dur="45"]')).toHaveClass(/is-on/);
  await expect(panel.locator('#tzNtRxStepInput')).toHaveValue('19');
  await expect(panel.locator('#tzNtRxHorizon [data-mon="3"]')).toHaveClass(/is-on/);
  await expect(panel.locator('#tzNtPendingChk')).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.locator('#tzNtRecheckCustom')).toHaveValue('');
  await selectTwin(twin);
  await expect(panel.locator('#tzNtRecheckCustom')).toHaveValue('16');
  await expect(panel.locator('#tzNtPendingChk')).toHaveAttribute('aria-pressed', 'true');
  await expect(title).toHaveValue('Termin fikcyjny B');
  await full.click();
  const sheet = panel.locator('.vilda-pne');
  await expect(sheet.locator('#vilda-pne-title')).toContainText('17.06.2018');
  await sheet.locator('button').filter({ hasText: 'Dodaj notatkę' }).click();
  await expect(sheet).toHaveCount(0);
  expect(await notes()).toEqual([['Termin fikcyjny B', twin]]);
  const reminder = await panel.evaluate(async id =>
    (await window.VildaVault.listAllPatientNotes()).find(note => note.patientId === id), twin);
  expect(reminder).toMatchObject({ category: 'wynik-badania', recheckDays: 16 });
});

test('pełny edytor zapisuje lek, obie dawki i opis przywróconego szkicu z Terminarza', async ({ page }) => {
  const { ids, panel, title, pick, frame } = await calendar(page);
  await panel.locator('#tzAddBtn').click();
  await pick('Antoni', ids.a);
  await title.fill('Termin fikcyjny A');
  await panel.locator('#tzNtClinToggle').click();
  await panel.locator('#tzNtBody').fill('Opis fikcyjny A');
  await panel.locator('#tzNtTpl').selectOption('med-change');
  await panel.locator('#tzNtMedName').fill('Lek A');
  await panel.locator('#tzNtMedPrev').fill('Poprzednia A');
  await panel.locator('#tzNtMedDose').fill('Dawka A');
  await panel.locator('#tzNtClinToggle').click();
  await pick('Beata', ids.b);
  await title.fill('Termin fikcyjny B');
  await pick('Antoni', ids.a);
  await panel.locator('#tzNtFull').click();
  const sheet = panel.locator('.vilda-pne');
  await expect(sheet.locator('.b3-template-select')).toHaveValue('med-change');
  await sheet.locator('button').filter({ hasText: 'Dodaj notatkę' }).click();
  await expect(sheet).toHaveCount(0);
  const notes = await frame.evaluate(async () => window.VildaVault.listAllPatientNotes());
  expect(notes).toMatchObject([{
    title: 'Termin fikcyjny A', body: 'Opis fikcyjny A', patientId: ids.a, category: 'followup',
    medication: { action: 'change', name: 'Lek A', previousDose: 'Poprzednia A', dose: 'Dawka A' },
  }]);
});

test('zajęcie i wpis bez wybranej kartoteki nie dziedziczą szczegółów pacjenta', async ({ page }) => {
  const { ids, panel, title, field, pick, save, overlay, frame } = await calendar(page);
  await panel.locator('#tzAddBtn').click();
  await pick('Antoni', ids.a);
  await title.fill('Termin fikcyjny A');
  await panel.locator('#tzNtClinToggle').click();
  const body = panel.locator('#tzNtBody');
  await body.fill('Treść A');
  await overlay.locator('[data-mode="activity"]').click();
  await expect(title).toHaveValue('');
  await title.fill('Zajęcie fikcyjne');
  await overlay.locator('[data-mode="patient"]').click();
  await expect(title).toHaveValue('Termin fikcyjny A');
  await expect(body).toHaveValue('Treść A');
  // A free-text entry does not have a stable patient ID. Cancellation
  // protects it even if the details were entered before the name.
  async function confirmChange(action, accept) {
    const pending = page.waitForEvent('dialog', { timeout: 5000 });
    const changing = action();
    const dialog = await pending;
    if (accept) await dialog.accept();
    else await dialog.dismiss();
    await changing;
  }
  await field.fill('');
  await expect(body).toHaveValue('');
  await expect(title).toHaveValue('Wizyta kontrolna');
  await title.fill('Termin fikcyjny bez osoby');
  await field.focus();
  const select = id => panel.locator('#tzNtList [data-pid="' + id + '"]').click();
  await confirmChange(() => select(ids.a), false);
  await expect(title).toHaveValue('Termin fikcyjny bez osoby');
  await field.fill('Fikcyjny Beat');
  await field.blur();
  await field.focus();
  // Picking a longer matching name directly must not carry the free-text
  // details to that registered patient, even on a first selection.
  await confirmChange(() => select(ids.b), true);
  await expect(title).toHaveValue('Wizyta kontrolna');
  await field.fill('Fikcyjna Osoba Zewnętrzna');
  await title.fill('Termin fikcyjny osoby spoza bazy');
  const rename = () => field.fill('Fikcyjna Druga Osoba');
  await confirmChange(rename, false);
  await expect(field).toHaveValue('Fikcyjna Osoba Zewnętrzna');
  await expect(title).toHaveValue('Termin fikcyjny osoby spoza bazy');
  await confirmChange(rename, true);
  await expect(title).toHaveValue('Wizyta kontrolna');
  await title.fill('Termin fikcyjny drugiej osoby');
  await save.click();
  await expect(overlay).toHaveCount(0);
  const saved = await frame.evaluate(async () => ({
    notes: await window.VildaVault.listAllPatientNotes(), external: window.VildaVault.EXTERNAL_PATIENT_ID,
  }));
  expect(saved.notes).toMatchObject([{
    title: 'Termin fikcyjny drugiej osoby', patientId: saved.external, externalName: 'Fikcyjna Druga Osoba', body: '',
  }]);
  expect(saved.notes[0].medication).toBeFalsy();
});
