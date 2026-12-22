import { expect, test } from '@playwright/test';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Produkcyjny weryfikator PRO (z trybem wzrastania), kreator epikryzy i kontekst wizyty
// na pustej stronie testowej. Podmieniony jest tylko klucz publiczny: podpisy wystawia
// klucz wygenerowany w teście dla fikcyjnego konta. Żadne żądanie nie wychodzi poza serwer lokalny.
const productionPin = readFileSync(new URL('../../vilda_pro_access.js', import.meta.url), 'utf8')
  .match(/const PUBLIC_KEY='([^']+)'/)[1];
const USER = 'fikcyjne-konto-epikryzy', SLOT = 'fikcyjny-slot-epikryzy', PATIENT = 'fikcyjny-pacjent-A';

async function fictionalSigner() {
  const key = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pin = Buffer.from(await webcrypto.subtle.exportKey('raw', key.publicKey)).toString('base64url');
  async function grant() {
    const payload = Buffer.from(JSON.stringify({ plan: 'pro', slotId: SLOT, exp: Math.floor(Date.now() / 1000) + 3600 }))
      .toString('base64url');
    const signature = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey,
      new TextEncoder().encode(payload));
    return payload + '.' + Buffer.from(signature).toString('base64url');
  }
  return { pin, grant };
}

async function openWizard(page) {
  const signer = await fictionalSigner();
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  await page.route(url => url.pathname.endsWith('/vilda_pro_access.js'), async route => {
    const response = await route.fetch();
    const script = await response.text();
    expect(script.split(productionPin), 'jeden klucz weryfikatora').toHaveLength(2);
    await route.fulfill({ response, body: script.replace(productionPin, signer.pin) });
  });
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.evaluate(({ user, slot, token }) => {
    localStorage.setItem('vilda-pro-token-v1:' + user, token);
    const fixture = window.fixture = { gate: null, reason: null };
    window.VildaAuthUI = { isBootReady: () => true, isGuestMode: () => false };
    // Bez serwera: plan potwierdza wyłącznie lokalny podpis, także po odnowieniu.
    window.VildaSyncIntegration = { serverContactAllowed: () => false };
    window.VildaVault = {
      isUnlocked: () => true, getCurrentUser: () => ({ userId: user }),
      captureSyncOperationSession: () => 1, assertSyncOperationSession: session => session === 1,
      onLock() {}, onUnlock() {}, getPatient: async () => null,
      getEntitlementSlotId: () => fixture.gate ? fixture.gate.promise : Promise.resolve(slot),
    };
    // Ta sama reguła co getSaveReadiness() formularza: zapis czeka, dopóki plan wzrastania nie jest ustalony.
    // fixture.reason podstawia inny powód niegotowości (np. konflikt planu albo właściciela danych).
    window.VildaDataImportExport = {
      getSaveReadiness: () => fixture.reason ? { ready: false, reason: fixture.reason }
        : window.VildaGrowthMode.pending() ? { ready: false, reason: 'growth-plan-pending' }
          : { ready: true, reason: null },
      getApplyLoadedDataSequence: () => 1,
    };
    const base = document.createElement('base');
    base.href = '/';
    document.head.appendChild(base);
  }, { user: USER, slot: SLOT, token: await signer.grant() });
  for (const url of ['/vilda_pro_access.js', '/vilda_visit_context.js', '/vilda_epicrisis.js', '/vilda_epicrisis_ui.js']) {
    await page.addScriptTag({ url });
  }
  await page.waitForFunction(() => window.VildaProAccess.hasAccess() && window.VildaGrowthMode.pro());
  await page.evaluate(id => {
    sessionStorage.setItem('vildaCurrentPatientId', id);
    window.VildaVisitContext.beginNew({ patientId: id });
    window.VildaEpicrisisUI.show();
  }, PATIENT);
  const wizard = page.locator('#vilda-epicrisis-overlay');
  await wizard.getByRole('button', { name: /Dalej/ }).click();
  const field = wizard.locator('#epi-birth-weight');
  await field.fill('1234');
  await expect(field).toBeFocused();
  // Odnowienie: nowy podpis tego samego konta, którego weryfikacja czeka na odczyt slotu.
  const next = await signer.grant();
  const state = await page.evaluate(({ user, token }) => {
    window.fixture.gate = {};
    window.fixture.gate.promise = new Promise(resolve => { window.fixture.gate.resolve = resolve; });
    localStorage.setItem('vilda-pro-token-v1:' + user, token);
    window.checked = window.VildaProAccess.ensureEntitled();
    const overlay = document.getElementById('vilda-epicrisis-overlay');
    return { access: [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing()],
      growthPending: window.VildaGrowthMode.pending(), save: window.VildaDataImportExport.getSaveReadiness().ready,
      overlay: !!overlay?.isConnected, inert: overlay?.inert, opacity: overlay?.style.opacity,
      value: document.getElementById('epi-birth-weight')?.value };
  }, { user: USER, token: next });
  // Podczas weryfikacji nic nie jest potwierdzone, a zapis formularza czeka. Kreator
  // ze wpisaną wartością zostaje w DOM, ukryty i wyłączony z interakcji.
  expect(state).toEqual({ access: [false, true], growthPending: true, save: false,
    overlay: true, inert: true, opacity: '0', value: '1234' });
  return { wizard, field };
}

const finishCheck = page => page.evaluate(slot => {
  window.fixture.gate.resolve(slot);
  return window.checked;
}, SLOT);

// Wartości pól nie ma w textContent, więc sprawdzane są same pola.
const enteredValueLeft = page => page.evaluate(() =>
  [...document.querySelectorAll('input,textarea')].some(node => node.value === '1234'));

async function expectClosedAndCleared(page, wizard, field) {
  await expect(wizard).toHaveCount(0);
  expect(await field.evaluate(node => [node.isConnected, node.value])).toEqual([false, '']);
  expect(await enteredValueLeft(page)).toBe(false);
}

test('kreator epikryzy czeka na odnowienie PRO i wraca z tymi samymi danymi', async ({ page }) => {
  const { wizard, field } = await openWizard(page);
  // Działanie w trakcie odnowienia nie przechodzi, także wywołane z kodu mimo inert.
  await wizard.locator('#epi-footer button').last().evaluate(button => button.click());
  await page.evaluate(() => document.dispatchEvent(new Event('vildaProRenewalChanged')));
  expect(await field.evaluate(node => [node.isConnected, node.value])).toEqual([true, '1234']);

  expect(await finishCheck(page)).toBe(true);
  expect(await page.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing(),
    window.VildaGrowthMode.pro()])).toEqual([true, false, true]);
  await expect(wizard).not.toHaveAttribute('inert');
  await expect(field).toHaveValue('1234');
  await expect(field).toBeFocused();
  expect(await field.evaluate(node => node.checkVisibility({ opacityProperty: true }))).toBe(true);
  // Po odnowieniu kreator znów działa: Dalej przechodzi do następnego kroku.
  await wizard.getByRole('button', { name: /Dalej/ }).click();
  await expect(field).toHaveCount(0);
  await expect(wizard).toHaveCount(1);
});

test('kreator epikryzy zamyka się i czyści dane po cofnięciu dostępu w trakcie odnowienia', async ({ page }) => {
  const { wizard, field } = await openWizard(page);
  const node = await field.elementHandle();
  await page.evaluate(() => window.VildaProAccess.clearEntitlementToken());
  await expectClosedAndCleared(page, wizard, node);
  expect(await finishCheck(page)).toBe(false);
  expect(await page.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing(),
    window.VildaGrowthMode.pro()])).toEqual([false, false, false]);
  await expect(wizard).toHaveCount(0);
});

test('kreator epikryzy zamyka się przy konflikcie planu w trakcie odnowienia', async ({ page }) => {
  const { wizard, field } = await openWizard(page);
  const node = await field.elementHandle();
  await page.evaluate(() => { window.fixture.reason = 'growth-plan-changed'; });
  await expectClosedAndCleared(page, wizard, node);
});

test('kreator epikryzy zamyka się, gdy po odnowieniu zapis nie jest gotowy z innego powodu', async ({ page }) => {
  const { wizard, field } = await openWizard(page);
  const node = await field.elementHandle();
  await page.evaluate(() => {
    const api = window.VildaDataImportExport, readiness = api.getSaveReadiness;
    api.getSaveReadiness = () => window.VildaProAccess.isRenewing() ? readiness()
      : { ready: false, reason: 'accepted-load-pending' };
  });
  expect(await finishCheck(page)).toBe(true);
  await expectClosedAndCleared(page, wizard, node);
});

test('kreator epikryzy nie czeka na nieustalony plan poza odnowieniem PRO', async ({ page }) => {
  const { wizard, field } = await openWizard(page);
  expect(await finishCheck(page)).toBe(true);
  await expect(wizard).not.toHaveAttribute('inert');
  await expect(field).toHaveValue('1234');
  const node = await field.elementHandle();
  // Dostęp jest już potwierdzony, a plan wzrastania znów nieustalony: to nie jest odnowienie.
  await page.evaluate(() => { window.fixture.reason = 'growth-plan-pending'; });
  expect(await page.evaluate(() => [window.VildaProAccess.hasAccess(), window.VildaProAccess.isRenewing()]))
    .toEqual([true, false]);
  await expectClosedAndCleared(page, wizard, node);
});
