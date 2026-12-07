import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { test, expect } from '@playwright/test';
import { createFictionalVault, fixturePreferences, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { expectShellSignIn, shellDocument } from '../support/bezczynnosc-karta.mjs';

// P-PRZERWANA-PRACA: iOS closes the home-screen app in the background. Its
// sessionStorage (vault session, the card's patient, the form session) ends,
// and the form state in localStorage was left without its card. Now a new
// browsing context starts from an empty form, and an unsaved visit of a record
// patient survives only as an account-encrypted copy.
// After that account signs in the app asks whether to restore it; "Przywróć"
// restores the confirmed draft in the current signed-in document.
// All data are fictional.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
test.setTimeout(240_000);

const PASSWORD = 'E2e#SiatkaNowyPomiar!2026';
const ACCOUNT = /Fikcyjny sejf testu panelu siatek/;
const QUESTION = 'Przywrócić niezapisane dane pacjenta Antoni Fikcyjny?';
const ENVELOPE = 'vilda-przerwana-praca-v1::';

function homeScreenApp() {
  Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => true });
}

async function offline(target) {
  await target.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}

function encounter(frame, pid) {
  return frame.evaluate(id => {
    const state = window.VildaHomeEncounter?.state(id);
    return state ? { mode: state.mode, busy: state.busy, visitId: state.visitId } : null;
  }, pid);
}

// Antoni with an unsaved new visit: the height changed on the Analysis screen.
async function unsavedVisit(context, { height = '154' } = {}) {
  const opened = await context.newPage();
  const { frame, ids } = await createFictionalVault(opened, { shell: true, waitForAccountReadyBeforeReload: true });
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect.poll(() => encounter(frame, ids.a), { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false });
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('#height').fill(height);
  await frame.locator('#height').blur();
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getState()), { timeout: 30_000 }).toBe('dirty');
  const visitId = (await encounter(frame, ids.a)).visitId;
  const rows = await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  // The copy is written by the module itself (storage events and its poll), not by the test.
  await expect.poll(() => opened.evaluate(() => window.VildaPrzerwanaPraca.stan().wlasnaKoperta),
    { timeout: 15_000 }).toBe(true);
  // Precondition of every relaunch below: during live work the form state is in localStorage.
  expect(await localCopies(opened, ids.a)).not.toEqual([]);
  return { opened, frame, ids, visitId, rows };
}

// The iPhone app is reopened: its page and sessionStorage end without pagehide,
// while localStorage and IndexedDB stay.
async function reopen(context, opened, beforeColdBoot) {
  const page = await context.newPage();
  await opened.close({ runBeforeUnload: false });
  if (beforeColdBoot) {
    // Closing may flush a final, current ciphertext; the cold app must preserve that exact envelope before sign-in.
    await page.goto('/tests/fixtures/service-worker-runner.html');
    await beforeColdBoot(page);
  }
  await fixturePreferences(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  return page;
}

async function signIn(page, account = ACCOUNT) {
  const login = page.locator('#vilda-auth-ui-root');
  await login.getByRole('button', { name: account }).click();
  await login.locator('input[type=password]').fill(PASSWORD);
  await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
}

// The patient's form state outside the encrypted copy: the name or the record id.
function localCopies(page, pid) {
  return page.evaluate(([prefix, id]) => Object.keys(localStorage).filter(key => !key.startsWith(prefix))
    .filter(key => { const value = localStorage.getItem(key) || ''; return /Antoni|Fikcyjny/.test(value) || (id && value.includes(id)); }),
  [ENVELOPE, pid || null]);
}

function envelopes(page) {
  return page.evaluate(prefix => Object.keys(localStorage).filter(key => key.startsWith(prefix))
    .map(key => [key, localStorage.getItem(key)]), ENVELOPE);
}

// Heights sealed in this account's envelopes, read through the open vault session of the page.
// The raw envelope also changes when only its deadline moves, so tests wait for the sealed content.
function sealedHeights(page) {
  return page.evaluate(async prefix => {
    const find = o => (!o || typeof o !== 'object') ? []
      : Object.entries(o).flatMap(([k, v]) => (k === 'height' ? [String(v)] : []).concat(find(v)));
    const out = [];
    for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix))) {
      try {
        const e = JSON.parse(localStorage.getItem(key));
        const p = await window.VildaVault.decryptPayloadForCurrentUser(e.iv, e.data);
        for (const raw of Object.values((p && p.scoped) || {})) {
          try { out.push(...find(typeof raw === 'string' ? JSON.parse(raw) : raw)); } catch { /* not JSON */ }
        }
      } catch { out.push('unreadable'); }
    }
    return out;
  }, ENVELOPE);
}

// Heights in the live form state, from the same keys and in the same order as the copy seals them.
function liveHeights(page) {
  return page.evaluate(() => {
    const find = o => (!o || typeof o !== 'object') ? []
      : Object.entries(o).flatMap(([k, v]) => (k === 'height' ? [String(v)] : []).concat(find(v)));
    return window.VildaPersistence.TAB_WORK_KEYS.scoped.flatMap(key => {
      const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key);
      try { return raw == null ? [] : find(JSON.parse(raw)); } catch { return []; }
    });
  });
}

test('phone: an unsaved visit is cleared before sign-in and restored after "Przywróć"', { tag: '@gabinet-webkit' }, async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened, frame, ids, visitId, rows } = await unsavedVisit(context);
  // A later edit replaces the copy: the restore brings back the last value, not the first.
  const first = await envelopes(opened);
  await expect.poll(() => sealedHeights(opened), { timeout: 15_000 }).toContain('154');
  await frame.locator('#height').fill('155');
  await frame.locator('#height').blur();
  // One edit reaches storage in more than one write: the field first, then the derived growth-tempo
  // pair. The module re-seals after each, so wait until the copy matches the current form state.
  await expect.poll(async () => {
    const [sealed, live] = [await sealedHeights(opened), await liveHeights(opened)];
    return { current: sealed.includes('155'), earlier: sealed.includes('154'), matchesForm: JSON.stringify(sealed) === JSON.stringify(live) };
  }, { timeout: 15_000 }).toEqual({ current: true, earlier: false, matchesForm: true });
  const sealed = await envelopes(opened);
  expect(sealed).toHaveLength(1);
  expect(sealed[0][0]).toBe(first[0][0]);
  expect(sealed[0][1]).not.toContain(ids.a);
  expect(sealed[0][1]).not.toMatch(/Antoni|Fikcyjny|height/);

  let sealedAtClose;
  const page = await reopen(context, opened, async cleanPage => { sealedAtClose = await envelopes(cleanPage); });
  expect(sealedAtClose.map(([key]) => key)).toEqual(sealed.map(([key]) => key));
  const locked = await shellFrame(page, 'Start');
  // Before sign-in the form starts empty.
  expect(await localCopies(page, ids.a)).toEqual([]);
  expect(await locked.evaluate(() => ({ height: document.getElementById('height')?.value || '',
    loaded: window.lastLoadedData || null, patient: sessionStorage.getItem('vildaCurrentPatientId') })))
    .toEqual({ height: '', loaded: null, patient: null });
  expect(await envelopes(page)).toEqual(sealedAtClose);

  await signIn(page);
  const question = page.getByRole('alertdialog', { name: QUESTION });
  await expect(question).toBeVisible({ timeout: 30_000 });
  await expect(question).toContainText('Nowa wizyta');
  const start = await shellFrame(page, 'Start');
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  expect(await page.evaluate(() => window.VildaPrzerwanaPraca.czyAktywne())).toBe(true);
  // Panel frames load the module but stay inert: only the top document copies and asks.
  expect(await start.evaluate(() => [window.VildaPrzerwanaPraca.stan().wlaczony, window.VildaPrzerwanaPraca.czyAktywne(),
    document.querySelectorAll('[role=alertdialog]').length])).toEqual([false, false, 0]);

  const originalDocument = await page.evaluateHandle(() => document);
  await question.getByRole('button', { name: 'Przywróć', exact: true }).click();
  await expect(question).toHaveCount(0);
  expect(await page.evaluate(doc => doc === document, originalDocument)).toBe(true);
  await originalDocument.dispose();
  const restored = await shellFrame(page, 'Start');
  await useSavedFixturePlan(restored);
  // Without the resumed encounter the restored card would be in browse mode.
  await expect.poll(() => encounter(restored, ids.a), { timeout: 30_000 })
    .toEqual({ mode: 'new', busy: false, visitId });
  await expect(restored.locator('#height')).toHaveValue('155');
  await expect.poll(() => restored.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await restored.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).toEqual(rows);
  // The answered copy is gone; the restored visit is protected by a copy of this tab.
  await expect.poll(async () => (await envelopes(page)).filter(([, raw]) => raw === sealed[0][1])).toEqual([]);
});

// Signs in and waits until a question could have been shown: the host is
// unlocked, its boot settled, and Start shows the empty landing.
async function signedInWithoutQuestion(page, account = ACCOUNT) {
  await signIn(page, account);
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const start = await shellFrame(page, 'Start');
  await start.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  // The question waits for the login screen to close; give it time to appear.
  await page.waitForTimeout(3000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.VildaPrzerwanaPraca.czyAktywne())).toBe(false);
  expect(await start.evaluate(() => ({ height: document.getElementById('height')?.value || '',
    patient: sessionStorage.getItem('vildaCurrentPatientId') }))).toEqual({ height: '', patient: null });
  return start;
}

test('phone: "Odrzuć" removes the copy, leaves the empty Start and does not ask again', async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened, ids, rows } = await unsavedVisit(context);
  const page = await reopen(context, opened);
  await signIn(page);
  const question = page.getByRole('alertdialog', { name: QUESTION });
  await expect(question).toBeVisible({ timeout: 30_000 });
  await question.getByRole('button', { name: 'Odrzuć', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await envelopes(page)).toEqual([]);
  const start = await shellFrame(page, 'Start');
  await useSavedFixturePlan(start);
  await expect(start.locator('#vhomeGabinetStart')).toBeVisible();
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  expect(await start.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).toEqual(rows);
  await page.reload({ waitUntil: 'load' });
  await shellFrame(page, 'Start');
  await page.waitForTimeout(3000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('phone: another account signing in sees nothing, and the copy waits for its own account', { tag: '@gabinet-webkit' }, async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  // A second fictional account on the same device, created first.
  const other = await context.newPage();
  await fixturePreferences(other);
  await other.goto('/app.html#/start', { waitUntil: 'load' });
  const otherStart = await shellFrame(other);
  await otherStart.evaluate(password => window.VildaVault.createUser(password, { label: 'Drugie fikcyjne konto', iterations: 10000 }), PASSWORD);
  await other.close({ runBeforeUnload: false });

  const { opened, ids } = await unsavedVisit(context);
  const sealed = await envelopes(opened);
  expect(sealed).toHaveLength(1);
  const page = await reopen(context, opened);
  const locked = await shellFrame(page, 'Start');
  await locked.waitForFunction(() => window.VildaPersistence && document.readyState === 'complete');
  expect(await locked.evaluate(() => ({ height: document.getElementById('height')?.value || '',
    name: document.getElementById('name')?.value || '' }))).toEqual({ height: '', name: '' });
  await signedInWithoutQuestion(page, /Drugie fikcyjne konto/);
  expect(await localCopies(page, ids.a)).toEqual([]);
  expect(await envelopes(page)).toEqual(sealed);
  // Sign-out of the other account keeps the copy of the first one.
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await expect(page.locator('#vilda-auth-ui-root').getByRole('button', { name: ACCOUNT })).toBeVisible({ timeout: 30_000 });
  expect(await envelopes(page)).toEqual(sealed);
  await signIn(page);
  await expect(page.getByRole('alertdialog', { name: QUESTION })).toBeVisible({ timeout: 30_000 });
  // The owner's own sign-out removes the copies of earlier launches too.
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await expect.poll(() => envelopes(page).catch(() => null), { timeout: 30_000 }).toEqual([]);
});

// The form state carries the tab that wrote it: a copy written by an earlier launch is never applied in a later
// one, in whatever order the writes arrive. The copy is written between the later launch's start and the boot of
// its Start frame, and storage events are blocked there, so only the read-side check applies.
test('phone: the form state of an earlier launch is never applied in a later one', { tag: '@gabinet-webkit' }, async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const other = await context.newPage();
  await fixturePreferences(other);
  await other.goto('/app.html#/start', { waitUntil: 'load' });
  const otherStart = await shellFrame(other);
  await otherStart.evaluate(password => window.VildaVault.createUser(password, { label: 'Drugie fikcyjne konto', iterations: 10000 }), PASSWORD);
  await other.close({ runBeforeUnload: false });

  const { opened, frame, ids } = await unsavedVisit(context);
  // The earlier launch's own form state, byte for byte.
  const late = await frame.evaluate(() => { window.vildaPersistFlushNow({ force: true }); return localStorage.getItem('sharedUserData'); });
  expect(late).toContain('Fikcyjny Antoni');
  expect(late).toContain('"_vildaKarta"');

  const page = await context.newPage();
  await page.addInitScript(() => {
    // Only the read-side check may keep the copy out: no document of this launch sees the storage event.
    window.addEventListener('storage', event => { event.stopImmediatePropagation(); }, true);
  });
  await opened.close({ runBeforeUnload: false });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const startDocument = url => url.pathname === '/index.html' && url.searchParams.get('embedded') === '1';
  await page.route(startDocument, async route => { await held; await route.continue(); });
  await fixturePreferences(page);
  const booted = page.goto('/app.html#/start', { waitUntil: 'load' });
  // The later launch has started its context.
  await page.waitForFunction(() => { try { return sessionStorage.getItem('vilda-przerwana-praca-kontekst-v1') !== null; } catch { return false; } });
  const writer = await context.newPage();
  await writer.goto('/tests/fixtures/service-worker-runner.html');
  await writer.evaluate(raw => { localStorage.setItem('sharedUserData', raw); }, late);
  await writer.close();
  release();
  await booted;
  await page.unroute(startDocument);

  const locked = await shellFrame(page, 'Start');
  await locked.waitForFunction(() => window.VildaPersistence && document.readyState === 'complete');
  expect(await locked.evaluate(() => ({ height: document.getElementById('height')?.value || '',
    name: document.getElementById('name')?.value || '', loaded: window.lastLoadedData || null })))
    .toEqual({ height: '', name: '', loaded: null });
  await signedInWithoutQuestion(page, /Drugie fikcyjne konto/);
  expect(await localCopies(page, ids.a)).toEqual([]);
  await expect(page.locator('#vildaHeaderSaveStatus[data-save-state="unbound"]')).toHaveCount(0);
});

test('phone: "Wyloguj się" before iOS closes the app leaves nothing to restore', async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened } = await unsavedVisit(context);
  await opened.evaluate(() => window.VildaVault.lock('manual'));
  // Sign-out reloads the app to its sign-in screen.
  await expect.poll(() => envelopes(opened).catch(() => null), { timeout: 30_000 }).toEqual([]);
  const page = await reopen(context, opened);
  await signedInWithoutQuestion(page);
});

test('phone: an idle lock while the question is open closes it; the next sign-in asks again', async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened } = await unsavedVisit(context);
  const sealed = await envelopes(opened);
  const page = await reopen(context, opened);
  await signIn(page);
  await expect(page.getByRole('alertdialog', { name: QUESTION })).toBeVisible({ timeout: 30_000 });
  // In the shell an idle lock reloads the app on its own address, at Start with the sign-in screen (P-BLOKADA-POWLOKI).
  let shell = await shellDocument(page);
  await page.evaluate(() => window.VildaVault.lock('idle'));
  await expectShellSignIn(page, shell);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await envelopes(page)).toEqual(sealed);
  await signIn(page);
  await expect(page.getByRole('alertdialog', { name: QUESTION })).toBeVisible({ timeout: 30_000 });
  // Only the standalone sign-in page stays put on an idle lock; there the module itself closes the question.
  shell = await shellDocument(page);
  await page.evaluate(() => window.VildaVault.lock('idle'));
  await expectShellSignIn(page, shell);
  await page.goto('/index.html', { waitUntil: 'load' });
  await expect(page.locator('#vilda-auth-ui-root').getByRole('button', { name: ACCOUNT })).toBeVisible({ timeout: 30_000 });
  expect(await envelopes(page)).toEqual(sealed);
  await signIn(page);
  await expect(page.getByRole('alertdialog', { name: QUESTION })).toBeVisible({ timeout: 30_000 });
  const url = page.url();
  await page.evaluate(() => window.VildaVault.lock('idle'));
  await expect(page.getByRole('alertdialog')).toHaveCount(0, { timeout: 30_000 });
  expect(page.url()).toBe(url);
  expect(await page.evaluate(() => window.VildaPrzerwanaPraca.czyAktywne())).toBe(false);
  expect(await envelopes(page)).toEqual(sealed);
});

test('phone: a copy past its session deadline is removed before sign-in', async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened } = await unsavedVisit(context);
  const [[key]] = await envelopes(opened);
  // The live page would re-save the copy with a fresh deadline: close it first, then move the
  // deadline into the past before the next launch reads it.
  const page = await context.newPage();
  await opened.close({ runBeforeUnload: false });
  await page.addInitScript(name => {
    const raw = localStorage.getItem(name);
    if (!raw) return;
    const envelope = JSON.parse(raw);
    envelope.expiresAtISO = new Date(Date.now() - 1000).toISOString();
    localStorage.setItem(name, JSON.stringify(envelope));
  }, key);
  await fixturePreferences(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  await shellFrame(page, 'Start');
  expect(await envelopes(page)).toEqual([]);
  await signedInWithoutQuestion(page);
});

test('phone: a saved visit leaves no copy; F5 during an unsaved visit resumes it without a question', async ({ context }) => {
  await context.addInitScript(homeScreenApp);
  await offline(context);
  const { opened, frame, ids, visitId } = await unsavedVisit(context);
  // F5 keeps the tab: the visit resumes as before and nothing is asked.
  await navigateAsFictionalAccount(opened, PASSWORD, () => opened.reload({ waitUntil: 'load' }));
  const reloaded = await shellFrame(opened, 'Start');
  await useSavedFixturePlan(reloaded);
  await expect.poll(() => encounter(reloaded, ids.a), { timeout: 30_000 }).toEqual({ mode: 'new', busy: false, visitId });
  await expect(reloaded.locator('#height')).toHaveValue('154');
  await opened.waitForTimeout(2000);
  await expect(opened.getByRole('alertdialog')).toHaveCount(0);
  expect(frame.isDetached()).toBe(true);
  // Saving the visit removes the copy.
  await reloaded.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect.poll(() => encounter(reloaded, ids.a), { timeout: 30_000 }).toMatchObject({ mode: 'browse', busy: false });
  await expect.poll(() => opened.evaluate(() => window.VildaPrzerwanaPraca.zapiszTeraz().then(s => s.wlasnaKoperta)),
    { timeout: 30_000 }).toBe(false);
  expect(await envelopes(opened)).toEqual([]);
  const page = await reopen(context, opened);
  await signedInWithoutQuestion(page);
});

test('browser tab (not the home-screen app): nothing is copied and nothing is asked', async ({ context }) => {
  await offline(context);
  const opened = await context.newPage();
  const { frame, ids } = await createFictionalVault(opened, { shell: true, waitForAccountReadyBeforeReload: true });
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect.poll(() => encounter(frame, ids.a), { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false });
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('#height').fill('154');
  await frame.locator('#height').blur();
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getState()), { timeout: 30_000 }).toBe('dirty');
  await opened.waitForTimeout(6000);
  const keys = () => opened.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => key.startsWith('vilda-przerwana-praca')));
  expect(await keys()).toEqual([]);
  expect(await opened.evaluate(() => window.VildaPrzerwanaPraca.stan().wlaczony)).toBe(false);
  const page = await reopen(context, opened);
  await signedInWithoutQuestion(page);
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => key.startsWith('vilda-przerwana-praca')))).toEqual([]);
});
