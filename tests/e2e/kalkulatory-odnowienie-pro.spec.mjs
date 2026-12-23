import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(240_000);

// Prawdziwy weryfikator planu z fikcyjnym podpisem. Bramka w powłoce wstrzymuje
// samo sprawdzenie podpisu i tylko w Steroidach oraz HOMA-IR. Zwalnia ją test.
function planGate() {
  // Ramka zaczyna od about:blank i zachowuje window. Ścieżkę czytamy przy wywołaniu.
  if (window.planGateInstalled) return;
  window.planGateInstalled = true;
  window.addEventListener('pageshow', () => { window.shownPath = location.pathname; });
  const verify = crypto.subtle.verify;
  crypto.subtle.verify = async function (...args) {
    if (/\/(steroidy|homa-ir)\.html$/.test(location.pathname)) await window.top.planGate?.promise;
    return verify.apply(this, args);
  };
}
const hold = page => page.evaluate(() => { window.planGate = Promise.withResolvers(); });
const release = page => page.evaluate(() => { window.planGate.resolve(); });

async function openVisit(page) {
  const context = page.context();
  await context.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  await fictionalCareCloud({ independentDocuments: true }).attach(context);
  await context.addInitScript(planGate);
  const { frame, ids } = await createFictionalVault(page, { shell: true, pro: false, waitForAccountReadyBeforeReload: true });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess?.hasAccess());
  // Kolejne podpisy pobiera tylko powłoka. Ramki sprawdzają je same.
  await context.route('**/entitlement', route => route.request().method() === 'GET' &&
    route.request().frame() !== page.mainFrame() ? route.abort() : route.fallback());
  await openPatientOverview(frame, ids.a);
  return { start: frame, ids };
}

// Bez kliknięcia i bez przenoszenia fokusu do panelu.
async function show(page, route) {
  const title = await page.evaluate(key => {
    window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, route);
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible();
  return ready(page, title);
}
async function ready(page, title) {
  const panel = await shellFrame(page, title);
  await panel.waitForFunction(() => window.shownPath === location.pathname && window.VildaVault.isUnlocked() &&
    window.VildaAuthUI?.isBootReady() && window.VildaGrowthMode, null, { polling: 100 });
  return panel;
}
const plan = (panel, name) => panel.waitForFunction(mode => window.VildaGrowthMode[mode](), name, { polling: 100 });

async function renew(page, panels) {
  await hold(page);
  expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
  for (const panel of panels) await plan(panel, 'pending');
}

async function expectValues(panel, values) {
  for (const [id, value] of Object.entries(values)) await expect(panel.locator('#' + id)).toHaveValue(value);
}
const state = panel => panel.evaluate(() => ({
  fields: [...document.querySelectorAll('#calcForm :is(input, select), .homa-card :is(input, select)')]
    .map(field => [field.id || field.className, field.type === 'checkbox' ? field.checked : field.value]),
  results: ['textResult', 'wynik', 'interp', 'norms'].map(id => document.getElementById(id)?.textContent),
  comparison: !document.getElementById('calculationReview').hidden,
}));
const draft = panel => panel.evaluate(() => window.VildaPersistence.readSteroidSession());

async function enterCorrections(page) {
  const homa = await show(page, 'homa');
  await plan(homa, 'pro');
  await homa.locator('#age').fill('12');
  await homa.locator('#stage').selectOption('pub');
  await homa.locator('#glucose').fill('90');
  await homa.locator('#insulin').fill('12');
  await expect(homa.locator('#wynik')).toContainText('2.66');
  const steroids = await show(page, 'steroidy');
  await plan(steroids, 'pro');
  await steroids.locator('#targetDrug').selectOption('hydrokortyzon');
  await steroids.locator('#weight').fill('50');
  await steroids.locator('.srcDose').fill('23');
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.460');
  await expect.poll(async () => (await draft(steroids))?.rows[0].dose).toBe('23');
  return { homa, steroids };
}

test('Steroidy i HOMA-IR otwarte przed potwierdzeniem planu PRO same pokazują dane wizyty', async ({ page }) => {
  await openVisit(page);
  await hold(page);
  const steroids = await show(page, 'steroidy'), homa = await show(page, 'homa');
  for (const panel of [steroids, homa]) await plan(panel, 'pending');
  await expectValues(steroids, { weight: '', height: '' });
  await expectValues(homa, { age: '', sex: '' });
  await release(page);
  await expectValues(homa, { age: '13', sex: 'boy' });
  await expectValues(steroids, { weight: '46', height: '158' });
  for (const panel of [steroids, homa]) await expect(panel.locator('#calculationReview')).toBeHidden();
});

test('Potwierdzenie planu PRO w połowie wpisywania „46.5” nie przekręca masy ani dawki na kilogram', async ({ page }) => {
  await openVisit(page);
  await hold(page);
  const steroids = await show(page, 'steroidy');
  await plan(steroids, 'pending');
  await steroids.locator('.srcDose').fill('23');
  await steroids.locator('#weight').click();
  await page.keyboard.type('46.');
  await release(page);
  await expectValues(steroids, { height: '158' });
  await page.keyboard.type('5');
  await expectValues(steroids, { weight: '46.5' });
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.495');
});

test('Odnowienie planu PRO zachowuje korekty, dawki, stężenia i wyniki tej samej wizyty, także na telefonie', async ({ page }) => {
  await openVisit(page);
  const { homa, steroids } = await enterCorrections(page);
  const entered = { homa: await state(homa), steroids: await state(steroids) };
  async function expectUnchanged() {
    expect(await state(steroids)).toEqual(entered.steroids);
    await show(page, 'homa');
    await homa.locator('#insulin').focus();
    await homa.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(await state(homa)).toEqual(entered.homa);
    await show(page, 'steroidy');
  }
  for (const viewport of [null, { width: 390, height: 844 }]) {
    if (viewport) await page.setViewportSize(viewport);
    await renew(page, [steroids, homa]);
    await steroids.locator('#height').click();
    await steroids.evaluate(() => window.dispatchEvent(new Event('focus')));
    await steroids.locator('#height').press('Enter');
    await expectUnchanged();
    await release(page);
    for (const panel of [steroids, homa]) await plan(panel, 'pro');
    await expectUnchanged();
  }
  // Dawka zmieniona w trakcie odnowienia liczy się i zapisuje jak zwykle.
  await renew(page, [steroids]);
  await steroids.locator('.srcDose').fill('27');
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.540');
  await expect.poll(async () => (await draft(steroids))?.rows[0].dose).toBe('27');
  await release(page);
  await plan(steroids, 'pro');
  await expectValues(steroids, { weight: '50', height: '158' });
  await expect(steroids.locator('.srcDose')).toHaveValue('27');
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.540');
});

test('Zmiana pacjenta w trakcie odnowienia czyści Steroidy, a potem pokazuje tylko nową wizytę', async ({ page }) => {
  const { start, ids } = await openVisit(page);
  const { steroids } = await enterCorrections(page);
  await renew(page, [steroids]);
  await page.evaluate(() => window.VildaShell.openStart());
  await openPatientOverview(start, ids.b);
  const next = await show(page, 'steroidy');
  await plan(next, 'pending');
  await expectValues(next, { weight: '', height: '' });
  await expect(next.locator('.srcDose')).toHaveValue('');
  await expect(next.locator('#textResult')).toBeEmpty();
  expect(await draft(next)).toBeNull();
  await release(page);
  await expectValues(next, { weight: '41', height: '150' });
  await expect(next.locator('.srcDose')).toHaveValue('');
  await expect(next.locator('#calculationReview')).toBeHidden();
});

test('Odnowienie zakończone planem Free usuwa z kalkulatorów dane wizyty PRO i szkic Steroidów', async ({ page }) => {
  await openVisit(page);
  const { homa, steroids } = await enterCorrections(page);
  await renew(page, [steroids, homa]);
  await expectValues(steroids, { weight: '50', height: '158' });
  await page.context().route('**/entitlement', route => route.fulfill({ status: 402, headers: { 'access-control-allow-origin': '*' } }));
  expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'free' });
  for (const panel of [steroids, homa]) await plan(panel, 'free');
  async function expectBlank() {
    await expectValues(steroids, { weight: '', height: '' });
    await expect(steroids.locator('.srcDose')).toHaveValue('');
    await expect(steroids.locator('#textResult')).toBeEmpty();
    expect(await draft(steroids)).toBeNull();
    await expectValues(homa, { age: '', sex: '', stage: '', glucose: '', insulin: '' });
    await expect(homa.locator('#wynik')).toBeEmpty();
  }
  await expectBlank();
  await release(page);
  await expectBlank();
});

test('Po F5 szkic Steroidów czeka na potwierdzenie planu i nie zastępuje nowszego wyboru lekarza', async ({ page }) => {
  await openVisit(page);
  let steroids = await show(page, 'steroidy');
  await plan(steroids, 'pro');
  // Od teraz po każdym przeładowaniu panel czeka na potwierdzenie planu.
  // Zewnętrzna biblioteka wykresu nie jest potrzebna.
  await page.addInitScript(() => {
    window.Chart = class { destroy() {} };
    if (window === window.top) window.planGate = Promise.withResolvers();
  });
  async function reload(saved) {
    await expect.poll(async () => await draft(steroids)).toMatchObject(saved);
    await page.reload();
    steroids = await ready(page, 'Steroidy');
    await plan(steroids, 'pending');
    await expect(steroids.locator('.srcDose')).toHaveValue('');
  }
  await steroids.locator('.srcDose').fill('20');
  await steroids.locator('#targetDrug').selectOption('prednizon');
  await expect(steroids.locator('#textResult')).toContainText('5.00 mg');
  await reload({ rows: [{ drugId: 'hydrokortyzon', dose: '20' }], targetDrug: 'prednizon' });
  await steroids.locator('#targetDrug').selectOption('metylprednizolon');
  await release(page);
  await expect(steroids.locator('.srcDose')).toHaveValue('20');
  await expectValues(steroids, { weight: '46', height: '158', targetDrug: 'metylprednizolon' });
  await expect(steroids.locator('#textResult')).toContainText('4.00 mg');

  // Lek docelowy musi należeć do grupy dawki, która wraca ze szkicu.
  await steroids.locator('.srcDrug').selectOption('flutykazon');
  await steroids.locator('#targetDrug').selectOption('cyklezonid');
  await steroids.locator('.srcDose').fill('100');
  await reload({ rows: [{ drugId: 'flutykazon', dose: '100', unit: 'ug' }], targetDrug: 'cyklezonid' });
  await steroids.locator('#targetDrug').selectOption('prednizon');
  await release(page);
  await expect(steroids.locator('.srcDose')).toHaveValue('100');
  await expect(steroids.locator('.srcDrug')).toHaveValue('flutykazon');
  await expectValues(steroids, { targetDrug: 'cyklezonid' });
  await expect(steroids.locator('#textResult')).toContainText('Cyklezonidu');

  // Tryb samego wykresu ze szkicu nie może ukryć pól nowszej dawki z innej grupy.
  await steroids.locator('.srcDrug').selectOption('testosteron');
  await steroids.locator('.srcDose').fill('10');
  await steroids.locator('label[for="hptaOnly"]').click();
  await reload({ rows: [{ drugId: 'testosteron', dose: '10' }], hptaOnly: true });
  await steroids.locator('.srcDose').fill('23');
  await release(page);
  await expectValues(steroids, { weight: '46', height: '158', targetDrug: 'hydrokortyzon' });
  await expect(steroids.locator('.srcDose')).toHaveValue('23');
  for (const id of ['targetDrug', 'weight', 'height']) await expect(steroids.locator('#' + id)).toBeVisible();
  await expect(steroids.locator('#textResult')).toContainText('mg/kg: 0.500');
  await expect.poll(async () => await draft(steroids)).toMatchObject({ rows: [{ drugId: 'hydrokortyzon', dose: '23' }], hptaOnly: false });
});
