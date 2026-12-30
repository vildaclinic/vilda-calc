import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { planPro } from '../support/nazwa-produktu.mjs';

test.beforeEach(prepareFictionalPlan);

test('Notatnik odróżnia pierwszy odczyt od rzeczywistej blokady sejfu', async ({page, context, baseURL}) => {
  test.setTimeout(120_000);
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const start = await createFictionalAccount(page, {shell:true, waitForAccountReadyBeforeReload:true});
  await useSavedFixturePlan(page, start);
  const title = 'Fikcyjny szablon po odtworzeniu sesji';
  await start.evaluate(title => window.VildaVault.saveNote({title, body:'Treść szablonu', category:'wlasne'}), title);
  // A concurrent local transaction can delay the account metadata or the notes.
  // Hold the actual stores independently. No authentication or read method is replaced.
  const queues = await start.evaluateHandle(async () => {
    const vault = window.VildaVault;
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open(vault.USER_DB_PREFIX + vault.getCurrentUser().userId);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    function hold(storeName) {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let pending = true;
      const complete = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      function wait() {
        if (pending) store.get('readiness-test').onsuccess = wait;
      }
      wait();
      return () => { pending = false; return complete; };
    }
    const releaseMeta = hold('meta');
    const releaseNotes = hold('notes');
    return {releaseMeta, async releaseNotes() { await releaseNotes(); db.close(); }};
  });
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="notatki.html"]').click();
  const notebook = await shellFrame(page, 'Notatnik');
  const contents = notebook.locator('#notesContainer');
  try {
    await expect(page.locator('#appShellSkeleton')).toBeHidden();
    await contents.locator('.notes-empty__title').click({trial:true});
    await expect(contents).toHaveText('Wczytywanie notatek…');
    await expect(notebook.locator('#notesNewBtn')).toBeHidden();
  } finally {
    await queues.evaluate(held => held.releaseMeta());
  }
  try {
    await useSavedFixturePlan(page, notebook);
    await expect(contents).toHaveText('Wczytywanie notatek…');
  } finally {
    await queues.evaluate(held => held.releaseNotes());
    await queues.dispose();
  }
  await expect(contents.getByText(title, {exact:true})).toBeVisible();
  const locked = await notebook.evaluate(() => {
    window.VildaVault.lock('manual');
    return {
      message: document.getElementById('notesContainer').textContent,
      noteCards: document.querySelectorAll('.note-card').length,
      toolbarHidden: !document.getElementById('notesToolbar').getClientRects().length,
    };
  });
  expect(locked.message).toContain('Zaloguj się, aby zobaczyć notatki');
  expect(locked.noteCards).toBe(0);
  expect(locked.toolbarHidden).toBe(true);
});

test('Niepotwierdzony plan Notatnika czeka na decyzję i pozwala wrócić po błędzie', async ({page, context, baseURL}) => {
  test.setTimeout(120_000);
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const start = await createFictionalAccount(page, {shell:true, pro:false, waitForAccountReadyBeforeReload:true});
  const title = 'Fikcyjny prywatny szablon';
  await start.evaluate(async title => {
    await window.saveFictionalLibraryNote({title, body:'Prywatna treść', category:'wlasne'});
    // The regular provider stores a display hint. Without a token this does not grant access.
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
  }, title);
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="notatki.html"]').click();
  const notebook = await shellFrame(page, 'Notatnik');
  await notebook.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
  const provider = await notebook.evaluate(() => ({
    granted: window.VildaProAccess.hasAccess(), state: window.VildaProAccess.getDisplayState(),
  }));
  expect(provider).toEqual({granted:false, state:'unknown'});
  const contents = notebook.locator('#notesContainer');
  await expect(contents).not.toContainText(`Notatki to funkcja ${planPro}`);
  await expect(contents).not.toContainText(title);
  await expect(contents.getByRole('button', {name:'Wczytaj Notatnik ponownie'})).toBeVisible();
  expect(await notebook.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ok:false,plan:'unknown'});
  await notebook.evaluate(() => window.VildaProAccess.setPlan(null));
  expect(await notebook.evaluate(() => window.VildaProAccess.getDisplayState())).toBe('free');
  await expect(contents).toContainText(`Notatki to funkcja ${planPro}`);
  await expect(contents).not.toContainText(title);
  await notebook.evaluate(() => {
    const access = window.VildaProAccess;
    access.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  await expect(contents).toHaveText('Wczytywanie notatek…');
  await notebook.evaluate(() => {
    // A legacy provider's boolean verdict is its complete interface.
    delete window.VildaProAccess.getDisplayState;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged'));
  });
  await expect(contents).toContainText(`Notatki to funkcja ${planPro}`);
  await notebook.evaluate(() => {
    const access = window.VildaProAccess;
    window.useFictionalPlan(access);
    access.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  expect(await notebook.evaluate(() => window.VildaProAccess.hasAccess())).toBe(true);
  await expect(contents.getByText(title, {exact:true})).toBeVisible();
});
