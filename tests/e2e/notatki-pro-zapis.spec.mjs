import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';

test.beforeEach(prepareFictionalPlan);
const start = '2026-12-01T12:00:00Z';
const expires = '2026-12-01T12:05:00Z';
const renewed = '2026-12-02T12:00:00Z';
const original = 'Fikcyjny szablon';
const draft = 'Fikcyjny szkic';

async function openNotebook(page, baseURL) {
  await page.context().route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  await page.clock.setFixedTime(new Date(start));
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({version:1, acceptedAtISO:new Date().toISOString()}));
  });
  await page.goto('/notatki.html');
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
  await page.evaluate(() => window.VildaVault.createUser('Notebook-Fictional-2026!', {label:'Fikcyjne konto', iterations:10000}));
  await page.reload();
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
  await page.evaluate(async ({original, expires}) => {
    window.useFictionalPlan().setPlan('pro', expires);
    await window.VildaVault.saveNote({title:original, category:'wlasne', body:'Fikcyjna treść'});
  }, {original, expires});
  await expect(page.getByText(original, {exact:true})).toBeVisible();
}

test('Otwarty edytor chroni szkic po wygaśnięciu i umożliwia zapis po odnowieniu PRO', async ({page, baseURL}) => {
  await openNotebook(page, baseURL);
  await page.getByRole('button', {name:'Edytuj'}).click();
  await page.locator('#noteFieldTitle').fill(draft);
  const save = page.locator('#noteEditorSave');
  await page.clock.setFixedTime(new Date(expires)); // No plan-change event at the clock boundary.
  await save.click();
  await expect(save).toBeDisabled();
  await expect(page.locator('#noteEditorErr')).toContainText('aktywnego planu PRO');
  await expect(page.locator('#noteFieldTitle')).toHaveValue(draft);
  await expect(page.locator('#noteFieldBody')).not.toBeEditable();
  const titles = () => page.evaluate(async () => (await window.VildaVault.listNotes()).map(note => note.title));
  expect(await titles()).toEqual([original]);

  await page.evaluate(until => window.VildaProAccess.setPlan('pro', until), renewed);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText(draft, {exact:true})).toBeVisible();
  expect(await titles()).toEqual([draft]);

  await page.getByRole('button', {name:'Edytuj'}).click();
  await page.evaluate(() => window.VildaProAccess.setPlan(null));
  await expect(save).toBeDisabled();
  const editorAtLock = await page.evaluate(() => {
    window.VildaVault.lock('manual');
    return {
      open: document.getElementById('noteEditorOverlay').classList.contains('is-open'),
      body: document.getElementById('noteFieldBody').value,
    };
  });
  expect(editorAtLock).toEqual({open:false, body:''});
});

test('Przypięcie i usunięcie sprawdzają plan w chwili zmiany', async ({page, baseURL}) => {
  await openNotebook(page, baseURL);
  const pin = page.getByRole('button', {name:'Przypnij notatkę'});
  const remove = page.getByTitle('Usuń', {exact:true});
  const notes = () => page.evaluate(async () => (await window.VildaVault.listNotes()).map(note => [note.title, !!note.pinned]));
  await page.clock.setFixedTime(new Date(expires));
  await pin.click();
  await expect(page.locator('#notesContainer')).toContainText('Notatki to funkcja Vilda PRO');
  expect(await notes()).toEqual([[original, false]]);

  await page.evaluate(until => window.VildaProAccess.setPlan('pro', until), renewed);
  await pin.click();
  await expect(page.getByRole('button', {name:'Odepnij notatkę'})).toBeVisible();
  expect(await notes()).toEqual([[original, true]]);

  // The confirmation returns after the synthetic account has lost the plan.
  await page.evaluate(() => {
    window.confirm = () => { window.VildaProAccess.setPlan(null); return true; };
  });
  await remove.click();
  await expect(page.locator('#notesContainer')).toContainText('Notatki to funkcja Vilda PRO');
  expect(await notes()).toEqual([[original, true]]);

  await page.evaluate(until => {
    window.VildaProAccess.setPlan('pro', until);
    window.confirm = () => true;
  }, renewed);
  await remove.click();
  await expect(page.locator('#notesContainer')).toContainText('Nie masz jeszcze notatek');
  expect(await notes()).toEqual([]);
});
