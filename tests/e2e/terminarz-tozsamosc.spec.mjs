import { expect, test } from '../support/test-czas.mjs';
import { fictionalPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, prepareGabinet, startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { createList, openWaitlists, waitlistCard } from '../support/terminarz-waitlist-fixture.mjs';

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
