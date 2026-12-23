import { expect, test } from '@playwright/test';
import { loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({
  serviceWorkers: 'block', reducedMotion: 'reduce',
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(120_000);

async function begin(page) {
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  const records = () => frame.evaluate(async ids => ({
    first: await window.VildaVault.getPatientVisits(ids.a),
    second: await window.VildaVault.getPatientVisits(ids.b),
  }), ids);
  const clear = page.locator('aside.sidebar-v2 [data-menu-clear]');
  return { frame, ids, clear, records, before: await records() };
}

async function editHeight(frame) {
  const height = frame.locator('#height');
  await expect(height).toHaveValue('158');
  await height.fill('162');
  await height.blur();
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
  return height;
}

test('brak ochrony niezapisanych danych w DocPro blokuje wyczyszczenie także z formularza', async ({ page, context }) => {
  const { clear, ids, records, before } = await begin(page);
  await page.route(/\/vilda_unsaved_guard\.js(?:\?|$)/u, route =>
    route.request().frame().url().includes('docpro.html') ? route.abort('failed') : route.fallback());
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const panel = await shellFrame(page, 'DocPro');
  await panel.waitForFunction(() => window.VildaAuthUI?.isBootReady?.() && window.VildaVault?.isUnlocked());
  await prepareDocProUserFlow(panel);
  expect(await panel.evaluate(() => !!window.VildaUnsavedGuard)).toBe(false);
  const height = await editHeight(panel);
  const dialog = page.getByRole('dialog', { name: 'Otworzyć czysty Start?' });
  await panel.locator('#clearAllDataBtn').click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(height).toHaveValue('162');
  await expect(clear).toHaveAttribute('data-clear-mode', 'recovery', { timeout: 15_000 });
  await clear.click();
  const link = dialog.getByRole('link', { name: 'Otwórz Start' });
  await expect(link).toHaveAttribute('rel', /noopener/u);
  await context.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const [clean] = await Promise.all([context.waitForEvent('page'), link.click()]);
  // Nowa karta zaczyna od pustego dokumentu (about:blank), którego DOMContentLoaded już minął.
  // Czekamy na właściwy adres Startu, inaczej odczyt trafia w trwającą nawigację.
  await clean.waitForURL(/\/app\.html#\/start$/u, { waitUntil: 'domcontentloaded' });
  expect(await clean.evaluate(() => [!!window.opener, sessionStorage.getItem('vildaCurrentPatientId')])).toEqual([false, null]);
  await expect(height).toHaveValue('162');
  expect(await panel.evaluate(() => [
    window.VildaSaveStatusIndicator.getState(), sessionStorage.getItem('vildaCurrentPatientId'),
  ])).toEqual(['dirty', ids.a]);
  expect(await records()).toEqual(before);
});

test('z Notatnika można zamknąć tylko zweryfikowaną wizytę po potwierdzeniu w jej formularzu', async ({ page }) => {
  const { clear, frame, ids, records, before } = await begin(page);
  const height = await editHeight(frame);
  await page.evaluate(() => window.VildaShell.navigate('notatki'));
  await expect(page.locator('iframe.app-pane[title="Notatnik"]')).toBeVisible();
  await expect(clear).toHaveAttribute('data-clear-mode', 'visit');
  await clear.click();
  const dialog = frame.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Wróć do wizyty' }).click();
  await expect(height).toHaveValue('162');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  expect(await records()).toEqual(before);
});

test('niezaładowana powłoka udostępnia niezależne wejście na Start', async ({ page }) => {
  await prepareGabinet(page);
  await page.route(/\/vilda_shell\.js(?:\?|$)/u, route => route.abort('failed'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  const link = page.locator('#appShellRecovery').getByRole('link', { name: 'Otwórz Start' });
  await expect(link).toBeVisible({ timeout: 15_000 });
  await expect(link).toHaveAttribute('href', 'index.html?standalone=1');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/u);
});

test('równoczesny brak obu skryptów ochronnych pozostawia natywne czyszczenie nieaktywne', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' || /\/vilda_(?:unsaved_guard|clear_recovery)\.js$/u.test(url.pathname),
    route => route.abort('failed'));
  await page.goto('/docpro.html?standalone=1', { waitUntil: 'domcontentloaded' });
  expect(await page.evaluate(() => !!(window.VildaUnsavedGuard || window.VildaClearRecovery))).toBe(false);
  const native = page.locator('#clearAllDataBtn');
  await expect(native).toBeDisabled();
  expect(await native.evaluate(button => {
    const field = document.getElementById('height');
    field.value = '162';
    button.click();
    return field.value;
  })).toBe('162');
});
