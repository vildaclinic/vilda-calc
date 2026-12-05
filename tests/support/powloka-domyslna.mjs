// P-POWLOKA-DOMYSLNA: index.html sends a bare visit to app.html#/start, except under browser automation
// (navigator.webdriver), where the standalone page stays unless a test opts in. See TESTING.md.
export const START_SHELL_KEY = 'vilda-start-shell-v1';
export const START_SHELL_BOOT = 'vilda-start-shell-boot-v1';

// Opts this browser context in once, from a page that is not index.html, so the opt-in is not an init script
// that would undo a later change made through Settings. Leaves the tab on /manifest.json, one history entry back.
export async function optInStartShell(page) {
  await page.goto('/manifest.json', { waitUntil: 'load' });
  await page.evaluate(key => localStorage.setItem(key, 'on'), START_SHELL_KEY);
}

// Only the local test server: production hosts (sync, CDN) are never contacted from these tests, in any tab of the context.
export async function blockOtherHosts(context) {
  await context.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}
