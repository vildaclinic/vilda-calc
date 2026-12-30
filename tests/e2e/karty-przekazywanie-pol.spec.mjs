import { expect, test } from '@playwright/test';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';

// P-KARTY-PRZEKAZYWANIE: lustro pól formularza (custom-fixes.js) przekazuje wartości między ramkami i kartami
// kanałem BroadcastChannel. Bez kanału działa zdarzenie storage. Wyłącznie fikcyjne konto i pacjenci.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const KEYS = ['vilda-form-mirror-ping-v1', 'vilda-form-bulk-ping-v1'];
const LOG = 'e2ePrzekazywanie';

// Dziennik użycia kluczy lustra.
async function watchKeys(page) {
  await page.addInitScript(({ KEYS, LOG }) => {
    const set = Storage.prototype.setItem;
    const note = entry => set.call(sessionStorage, LOG, JSON.stringify([...JSON.parse(sessionStorage.getItem(LOG) || '[]'), entry]));
    KEYS.filter(key => localStorage.getItem(key) !== null).forEach(key => note(`zastany ${key}`));
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && KEYS.includes(key)) note(`zapis ${key}`);
      return set.call(this, key, value);
    };
  }, { KEYS, LOG });
}
const keyLog = page => page.evaluate(({ KEYS, LOG }) => [...JSON.parse(sessionStorage.getItem(LOG) || '[]'),
  ...KEYS.filter(key => localStorage.getItem(key) !== null).map(key => `obecny ${key}`)], { KEYS, LOG });

for (const pro of [true, false]) {
  test(`${pro ? 'PRO' : 'Free'}: wczytanie pacjenta i wylogowanie: przekazywanie pól idzie kanałem`, async ({ page }) => {
    test.setTimeout(240_000);
    page.on('dialog', dialog => dialog.accept().catch(() => {}));
    await watchKeys(page);
    const { ids } = await createFictionalVault(page, { shell: true, pro, autoBackup: false });
    // Obiegi obejmują kolejne chwile wysyłki lustra.
    for (const delay of [0, 180, 1000, 2600]) {
      const frame = await shellFrame(page);
      await readyForPatient(frame, { pro });
      await frame.evaluate(delay => {
        document.addEventListener('vilda:patient-loaded', () => setTimeout(() => {
          window.top.document.querySelector('button.chrome-menu-logout').click();
        }, delay), { once: true });
      }, delay);
      // Kroki pomocnika po zmianie strony się nie wykonują.
      await loadPatient(frame, ids.a, 'restore').catch(() => {});
      await expect(page.getByText('Wybierz profil').first()).toBeVisible({ timeout: 30_000 });
      expect(await keyLog(page), `obieg ${delay}`).toEqual([]);
      await signIn(page);
    }
  });
}

test('start strony przed zalogowaniem i czyszczenie stanu usuwają tylko klucze lustra', async ({ page }) => {
  const others = { 'fikcyjny-klucz': 'zostaje', 'vilda-form-mirror': 'zostaje', 'vilda-form-mirror-ping-v2': 'zostaje' };
  const put = () => page.evaluate(({ KEYS, others }) => {
    KEYS.forEach(key => localStorage.setItem(key, '{"key":"weight","value":"31"}'));
    Object.entries(others).forEach(([key, value]) => localStorage.setItem(key, value));
  }, { KEYS, others });
  const read = () => page.evaluate(({ KEYS, others }) => [KEYS.map(key => localStorage.getItem(key)),
    Object.fromEntries(Object.keys(others).map(key => [key, localStorage.getItem(key)]))], { KEYS, others });
  await page.goto('/kontakt.html');
  // Także strony, które nie wczytują lustra, i powłoka z ekranem logowania.
  for (const path of ['/kontakt.html', '/homa-ir.html', '/app.html']) {
    await put();
    await page.goto(path, { waitUntil: 'load' });
    expect(await read(), path).toEqual([[null, null], others]);
  }
  await put();
  await page.evaluate(() => window.VildaPersistence.clearUserState({ source: 'e2e', dispatchEvent: false }));
  expect(await read(), 'czyszczenie stanu').toEqual([[null, null], others]);
});

const type = (page, id, value) => page.evaluate(({ id, value }) => {
  const field = document.getElementById(id);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}, { id, value });

for (const channel of [true, false]) {
  test(`dwie karty tej samej pracy przekazują pola ${channel ? 'kanałem' : 'zdarzeniem storage, gdy kanału nie ma'}`, async ({ context }) => {
    test.setTimeout(90_000);
    const open = async tabId => {
      const page = await context.newPage();
      await page.addInitScript(({ tabId, channel }) => {
        if (window.sessionStorage.getItem('vildaTabIdV1') === null) window.sessionStorage.setItem('vildaTabIdV1', tabId);
        localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
        if (!channel) delete window.BroadcastChannel;
        window.__e2eLustro = [];
        document.addEventListener('input', event => {
          if (window.__vildaLustroWpis) window.__e2eLustro.push(`${event.target.id}=${event.target.value}`);
        }, true);
      }, { tabId, channel });
      await watchKeys(page);
      await page.goto('/index.html', { waitUntil: 'load' });
      await page.waitForFunction(() => typeof window.collectUserData === 'function' && Boolean(window.VildaPersistence)
        && !window.__vildaPersistRestoring);
      await page.waitForTimeout(1500);
      return page;
    };
    const first = await open('fikcyjna-karta-1'), second = await open('fikcyjna-karta-1'), other = await open('fikcyjna-karta-2');
    const weight = page => page.locator('#weight').inputValue();
    await type(first, 'weight', '31');
    await expect.poll(() => weight(second)).toBe('31');
    await type(second, 'height', '135');
    await expect.poll(() => first.locator('#height').inputValue()).toBe('135');
    // Kolejność: szybkie wpisy kończą się ostatnią wartością.
    await first.evaluate(() => {
      const field = document.getElementById('weight');
      for (const value of ['3', '32', '32.5']) { field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    await expect.poll(() => weight(second)).toBe('32.5');
    await type(first, 'weight', '');
    await expect.poll(() => weight(second)).toBe('');
    expect(await second.evaluate(() => window.__e2eLustro)).toEqual(['weight=31', 'weight=3', 'weight=32', 'weight=32.5', 'weight=']);
    expect(await other.evaluate(() => window.__e2eLustro), 'inna karta przeglądarki ma własną pracę').toEqual([]);
    const logs = [...await keyLog(first), ...await keyLog(second)];
    if (channel) expect(logs).toEqual([]);
    else expect(logs.filter(entry => !entry.startsWith('zapis '))).toEqual([]);
  });
}

for (const pro of [true, false]) {
  test(`powłoka ${pro ? 'PRO' : 'Free'}: pole wpisane w Starcie trafia do otwartego DocPro kanałem`, async ({ page }) => {
    test.setTimeout(150_000);
    page.on('dialog', dialog => dialog.accept().catch(() => {}));
    await watchKeys(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, pro, autoBackup: false });
    await loadPatient(frame, ids.a, 'restore');
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await shellFrame(page, 'DocPro');
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    // DocPro mogło jeszcze kończyć start, więc wpis jest ponawiany jak u lekarza, który pisze dalej.
    await expect(async () => {
      await type(frame, 'weight', '47');
      await expect(docpro.locator('#weight')).toHaveValue('47', { timeout: 1000 });
    }).toPass({ timeout: 30_000 });
    expect(await keyLog(page)).toEqual([]);
  });
}
