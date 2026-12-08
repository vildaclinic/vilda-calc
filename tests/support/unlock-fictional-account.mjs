// Clinical scenarios explicitly reauthenticate their synthetic profile after a
// full navigation. A panel in an active shell may already have the same user.
export async function unlockFictionalAccount(page, password, userId, { keyboard = false, settle = true } = {}) {
  // A background page can finish authentication while its animation frames are paused.
  await page.waitForFunction(() => window.VildaVault || window.VildaSession?.ensureAuthLoaded, null, { polling: 100 });
  await page.evaluate(() => window.VildaVault && window.VildaAuthUI ? undefined : window.VildaSession?.ensureAuthLoaded());
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady(), null, { polling: 100 });
  const account = await page.evaluate(async userId => {
    const vault = window.VildaVault;
    if (!userId) {
      const users = await vault.listUsers();
      if (users.length !== 1) throw new Error('Specify the fictional account ID when the fixture has multiple profiles.');
      userId = users[0].userId;
    }
    const active = vault.getCurrentUser();
    if (active && active.userId !== userId) throw new Error('A different fictional profile is already unlocked.');
    if (!active) await window.VildaAuthUI.showLoginForUser(userId);
    return { userId, active: Boolean(active) };
  }, userId);
  if (!account.active) {
    const login = page.locator('#vilda-auth-ui-root');
    await login.locator('input[type=password]').fill(password);
    const submit = login.getByRole('button', { name: 'Zaloguj się', exact: true });
    if (keyboard) await submit.press('Enter');
    else await submit.click();
    await login.locator('input[type=password]').waitFor({ state: 'hidden' });
  }
  await page.waitForFunction(id => window.VildaVault?.getCurrentUser()?.userId === id
    && !document.documentElement.classList.contains('vilda-auth-locked'), account.userId, { polling: 100 });
  // `settle: false` keeps the login cleanup window open for scenarios that inspect it.
  if (settle) await waitForLoginCleanup(page);
  return account.userId;
}

// After a sign-in (the login form or a fixture's VildaVault.createUser) the app finishes the login cleanup of the tab's
// forms: the main form stays inert until the storage layer has discarded the previous state, then the authenticated
// working copy may be restored. A scenario that enters data waits for that window to close, as a clinician cannot type
// into the inert form (#1217).
// A scenario with a fixed or paused clock (page.clock.setFixedTime, pauseAt) never reaches the cleanup deadline; it
// does not wait here. The page clock is sampled twice across real time, without relying on the page's own timers.
export async function waitForLoginCleanup(page) {
  const before = await page.evaluate(() => Date.now());
  await new Promise(resolve => { setTimeout(resolve, 50); });
  if (await page.evaluate(() => Date.now()) === before) return;
  await page.waitForFunction(() => {
    const persistence = window.VildaPersistence;
    if (window.__vildaPersistRestoring || persistence?.isClearInProgress?.()) return false;
    if (Date.now() < Number(window.__vildaPersistClearUntil || 0)) return false;
    const form = document.getElementById('calcForm') || document.getElementById('clcrForm');
    return !form?.inert;
  }, null, { polling: 100 });
}

// Run one explicit full navigation and unlock exactly the previously active
// fictional account. The test supplies its password for this call only.
export async function navigateAsFictionalAccount(page, password, navigate, loginOptions) {
  const userId = await page.evaluate(() => {
    const owner = window.VildaVault?.getCurrentUser()?.userId;
    if (owner) return owner;
    // The initial shell may have created its fixture account inside a panel.
    const owners = new Set();
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.closest('[hidden], [aria-hidden="true"]')) continue;
      try {
        const id = frame.contentWindow?.VildaVault?.getCurrentUser()?.userId;
        if (id) owners.add(id);
      } catch { /* A cross-origin frame cannot provide this account. */ }
    }
    return owners.size === 1 ? [...owners][0] : null;
  });
  if (!userId) throw new Error('The scenario must start with its fictional account unlocked.');
  await navigate();
  await unlockFictionalAccount(page, password, userId, loginOptions);
}
