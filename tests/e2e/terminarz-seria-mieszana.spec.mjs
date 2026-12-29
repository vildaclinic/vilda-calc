import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '../support/test-czas.mjs';
import { seedPatients } from '../support/terminarz-waitlist-fixture.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

const warning = 'Nie można potwierdzić, że cała seria dotyczy jednej osoby.';
const seriesId = 'fikcyjna-seria-dwoch-osob';

async function notes(page) {
  return page.evaluate(async () => (await window.VildaVault.listAllPatientNotes())
    .sort((a, b) => a.dueDateISO.localeCompare(b.dueDateISO)));
}

async function openMixedSeries(page, earlierB = false) {
  const alerts = [];
  page.on('dialog', async dialog => {
    if (dialog.type() === 'alert') alerts.push(dialog.message());
    await dialog.accept();
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    const today = new Date().toLocaleDateString('sv-SE');
    localStorage.setItem('vilda-reminders-shown-v1', today + '|' + Date.now());
    localStorage.setItem('vilda-reminders-closed-v1', today + '|' + Date.now());
    localStorage.setItem('vilda-recap-' + today.slice(0, 7), '1');
    localStorage.setItem('vilda-terminarz-view-v1', 'week');
  });

  // Tylko przygotowanie danych w IndexedDB na wersji sprzed zabezpieczenia.
  // Po przeładowaniu Terminarz i sejf działają w całości z bieżącej wersji.
  const legacy = execFileSync('git', ['show', '9fc1026790de37d0dc49f54095faa181d3a79927:vilda_vault.js'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)), maxBuffer: 8 * 1024 * 1024,
  });
  const vaultScript = url => url.pathname === '/vilda_vault.js';
  let loads = 0;
  await page.route(vaultScript, route => {
    loads++;
    return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: legacy });
  });
  await page.goto('/terminarz.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && Boolean(window.VildaVault && window.VildaTerminarz));
  expect(loads).toBe(1);
  await page.evaluate(() => window.VildaVault.createUser('Fikcyjna#Seria!2026x', {
    label: 'Fikcyjna seria testowa', iterations: 10000,
  }));
  const [a, b] = await seedPatients(page, 2);
  expect(a.patientId).not.toBe(b.patientId);
  await page.evaluate(async ({ a, b, seriesId, earlierB }) => {
    const date = new Date();
    const common = { category: 'treatment', seriesId, seriesRule: { stepDays: 7, horizonMonths: 3 } };
    await window.VildaVault.savePatientNote({
      ...common, patientId: a.patientId, title: 'Fikcyjny lek A', body: 'Testowa treść A',
      dueDateISO: date.toLocaleDateString('sv-SE'), dueTime: '10:00',
    });
    date.setDate(date.getDate() + (earlierB ? -7 : 7));
    await window.VildaVault.savePatientNote({
      ...common, patientId: b.patientId, title: 'Fikcyjny lek B', body: 'Testowa treść B',
      dueDateISO: date.toLocaleDateString('sv-SE'), dueTime: '13:35',
    });
  }, { a, b, seriesId, earlierB });
  await page.unroute(vaultScript);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && Boolean(window.VildaTerminarz));
  expect(loads).toBe(1);
  const before = await notes(page);
  const [selected, other] = earlierB ? [...before].reverse() : before;
  expect(before).toHaveLength(2);
  expect(selected).toMatchObject({ patientId: a.patientId, seriesId });
  expect(other).toMatchObject({ patientId: b.patientId, seriesId });
  await page.evaluate(() => window.VildaTerminarz.refresh());
  const entry = page.locator('.tz-wb[data-note-id="' + selected.id + '"]');
  await entry.click();
  await expect(page.locator('.tz-pop__ttl')).toHaveText(selected.title);
  const privateData = [b.name, b.patientId, other.title, other.body, other.dueTime,
    other.dueDateISO.slice(0, 10).split('-').reverse().join('.')];
  return { before, alerts, privateData };
}

for (const [action, label, earlierB] of [
  ['delseries', 'usunięcia całej serii', false],
  ['stopseries', 'zatrzymania serii od A przed terminem B', false],
  ['stopseries', 'zatrzymania serii od A po wcześniejszym terminie B', true],
]) {
  test('Historyczna seria dwóch osób — Terminarz odmawia ' + label, async ({ page }) => {
    const { before, alerts } = await openMixedSeries(page, earlierB);
    const button = page.locator('.tz-pop button[data-pop="' + action + '"]');
    await button.click();
    await expect(button).toHaveClass(/is-armed/);
    await button.click();
    await expect.soft.poll(() => alerts).toContainEqual(expect.stringContaining(warning));
    expect(await notes(page)).toEqual(before);
  });
}

async function expectBlocked(panel, privateData) {
  await expect(panel).toBeVisible();
  await expect.soft(panel).toContainText(warning);
  const text = await panel.textContent();
  for (const value of privateData) expect.soft(text).not.toContain(value);
  expect.soft(await panel.locator('.tz-sl__row').count()).toBe(0);
}

test('Szczegóły terminu A nie ujawniają następnego terminu B w mieszanej serii', async ({ page }) => {
  const { privateData } = await openMixedSeries(page);
  await expectBlocked(page.locator('#tzPopNext'), privateData);
  const series = page.locator('.tz-pop [data-pop="series"]');
  expect.soft(await series.textContent()).not.toContain('(2)');
  await series.click();
  await expectBlocked(page.locator('#tzSeriesDlg'), privateData);
});

test('Przedłużenie mieszanej serii nie zmienia nawet pierwszego wpisu i zachowuje szkic', async ({ page }) => {
  const { before, privateData } = await openMixedSeries(page);
  await page.locator('.tz-pop [data-pop="edit"]').click();
  await expectBlocked(page.locator('#tzNtRxExtHint'), privateData);
  await page.locator('#tzNtSeriesBtn').click();
  await expectBlocked(page.locator('#tzNtSeriesBox'), privateData);
  await page.locator('#tzNtTitle').fill('Niezapisany szkic testowy A');
  await page.locator('#tzNtRxStep [data-step="7"]').click();
  await page.locator('#tzNtRxHorizon [data-mon="3"]').click();
  await page.locator('#tzNtSave:visible, #tzNtSaveTop:visible').first().click();
  await expect.soft(page.locator('#tzNtErr')).toContainText(warning);
  expect(await notes(page)).toEqual(before);
  await expect(page.locator('#tzRxDlg')).toHaveCount(0);
  await expect(page.locator('#tzNtTitle')).toHaveValue('Niezapisany szkic testowy A');
});
