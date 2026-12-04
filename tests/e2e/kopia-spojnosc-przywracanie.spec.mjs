import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

test.use({ serviceWorkers: 'block' });
const password = 'Fikcyjna!Kopia2026';
const sourceLabel = 'Fikcyjne konto źródłowe';
const patientName = 'Fikcyjna Wizyta';
const oldSources = {
  'vilda_crypto.js': 'f00569b3b90bb3a62cd31eccb851d5a2d6a43421867439dbe0029927e61ee9ee',
  'vilda_vault.js': '64b439a9ab4c554d6da4edb5597c56f6437e9b8030122862b3570caaf4d916f2',
};

async function start(page, label) {
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('vilda-sync-enabled-v1', '0');
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI);
  if (!label) return;
  await page.evaluate(async ({ password, label }) => {
    await window.VildaVault.createUser(password, { label, iterations: 10000, deferServerContact: true });
  }, { password, label });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked());
}

async function exportFiles(page, legacy) {
  if (legacy) {
    // Use the writer that shipped with 43e41fe6. Both files exist only in this test's memory.
    for (const [file, digest] of Object.entries(oldSources)) {
      const current = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
      const body = priorSyncImportSource(file, current, digest);
      await page.route(url => url.pathname.endsWith('/' + file), route => route.fulfill({ contentType: 'text/javascript', body }));
    }
  }
  await start(page, sourceLabel);
  const id = await page.evaluate(async name => (await window.VildaVault.savePatient({
    name, user: { firstName: 'Fikcyjna', lastName: 'Wizyta', age: 8, height: 128, weight: 26 },
  }, { dedup: false })).patientId, patientName);
  const files = {};
  for (const kind of ['patient', 'vault-backup']) {
    if (kind === 'vault-backup') {
      await page.evaluate(async ({ id, name }) => {
        const visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-07-14' });
        await window.VildaVault.savePatient({ name, visit, user: { firstName: 'Fikcyjna', lastName: 'Wizyta', age: 8, height: 130, weight: 27 } }, { patientId: id });
      }, { id, name: patientName });
    }
    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(async ({ kind, id }) => {
      const api = window.VildaFileExport;
      if (kind === 'patient') await api.exportPatient(id, { preferFolder: false });
      else await api.exportVaultBackupToFile({ preferFolder: false });
    }, { kind, id })]);
    expect(download.suggestedFilename()).toMatch(/\.wiw$/);
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    expect(JSON.parse(buffer.toString())).toMatchObject({ kind, format: 'vilda-vault/v' + (legacy ? 1 : 2) });
    files[kind] = { name: kind + '.wiw', mimeType: 'application/octet-stream', buffer };
  }
  return files;
}

async function confirmDialog(page, button, dateLabel, accept) {
  const waiting = page.waitForEvent('dialog');
  const click = button.click();
  const dialog = await waiting;
  const message = dialog.message();
  if (accept) await dialog.accept(); else await dialog.dismiss();
  await click;
  expect(message).toContain(dateLabel);
}

async function expectedDate(page, file, label) {
  const timestamp = JSON.parse(file.buffer.toString()).metadata.exportedAtISO;
  const time = await page.evaluate(value => new Date(value).toLocaleString('pl-PL', { dateStyle: 'long', timeStyle: 'long' }), timestamp);
  return label + ' — ' + time;
}

async function patients(page) {
  return page.evaluate(async () => {
    const vault = window.VildaVault, rows = [];
    for (const { patientId } of await vault.listPatients()) {
      const card = await vault.getPatient(patientId);
      rows.push([card.header.name, card.snapshots.map(snapshot => snapshot.payload.user.weight)]);
    }
    return rows;
  });
}

async function openImport(page) {
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  const panel = page.locator('#settings-section-backup');
  if (!await panel.evaluate(el => el.open)) await panel.locator('summary').first().click();
  await panel.getByRole('button', { name: 'Importuj pacjentów' }).click();
  return page.locator('.vilda-auth-import');
}

for (const legacy of [false, true]) {
  test(`${legacy ? 'V1' : 'V2'}: przegląd daty, anulowanie i ponowne przywrócenie z pobranych plików konta i karty`, async ({ page, browser, baseURL }) => {
    test.setTimeout(120000);
    const files = await exportFiles(page, legacy);
    const dateLabel = legacy ? 'Data podana w starszej kopii (niepotwierdzona)' : 'Potwierdzona data eksportu';
    const profile = { baseURL, serviceWorkers: 'block', viewport: legacy ? { width: 393, height: 873 } : { width: 1440, height: 1000 } };
    const restoredProfile = await browser.newContext(profile);
    try {
      const target = await restoredProfile.newPage();
      await start(target);
      await target.getByRole('button', { name: /Opcje dodatkowe/ }).click();
      await target.getByRole('button', { name: 'Odtwórz konto z pliku kopii (.wiw)' }).click();
      const screen = target.locator('.vilda-auth-restore');
      await screen.locator('input[type=file]').setInputFiles(files['vault-backup']);
      await expect(screen).toContainText('Podaj hasło, aby sprawdzić');
      await expect(screen).not.toContainText(sourceLabel);
      await expect(screen).not.toContainText(dateLabel);
      const accountDate = await expectedDate(target, files['vault-backup'], dateLabel);
      const restore = screen.getByRole('button', { name: 'Odtwórz konto', exact: true });
      await screen.locator('input[type=password]').fill('Błędne!Hasło2026');
      await restore.click();
      await expect(screen.locator('.vilda-auth-error')).toBeVisible();
      await expect.poll(() => target.evaluate(async () => (await window.VildaVault.listUsers()).length)).toBe(0);
      await screen.locator('input[type=password]').fill(password);
      await confirmDialog(target, restore, accountDate, false);
      await expect(screen).toContainText('Anulowano odtwarzanie konta.');
      await expect.poll(() => target.evaluate(async () => (await window.VildaVault.listUsers()).length)).toBe(0);
      await confirmDialog(target, restore, accountDate, true);
      await expect(screen).toContainText('Konto odtworzone');
      expect(await patients(target)).toEqual([[patientName, [27, 26]]]);
    } finally { await restoredProfile.close(); }

    const other = await browser.newContext(profile);
    try {
      const target = await other.newPage();
      await start(target, 'Fikcyjne konto odbiorcy');
      const screen = await openImport(target);
      await screen.locator('input[type=file]').setInputFiles(files.patient);
      await screen.locator('input[type=password]').fill(password);
      const patientDate = await expectedDate(target, files.patient, dateLabel);
      await expect(screen).toContainText(patientDate);
      const commit = screen.getByRole('button', { name: 'Importuj', exact: true });
      if (legacy) {
        await confirmDialog(target, commit, patientDate, false);
        await expect(screen).toContainText('Anulowano import.');
        expect(await patients(target)).toEqual([]);
        await confirmDialog(target, commit, patientDate, true);
      } else await commit.click();
      const done = screen.getByText('Import zakończony', { exact: true }).first();
      const retry = screen.getByRole('button', { name: 'Sprawdź ponownie niezaimportowane pliki' });
      await expect(done.or(retry)).toBeVisible();
      if (await retry.isVisible()) {
        await expect(screen).toContainText('Kartoteka zmieniła się podczas importu');
        expect(await patients(target)).toEqual([]);
        await retry.click();
        if (legacy) await confirmDialog(target, commit, patientDate, true); else await commit.click();
      }
      await expect(done).toBeVisible();
      expect(await patients(target)).toEqual([[patientName, [26]]]);

      const accountPicker = await openImport(target);
      await accountPicker.locator('input[type=file]').setInputFiles(files['vault-backup']);
      await expect(accountPicker).not.toContainText(sourceLabel);
      await accountPicker.getByRole('button', { name: 'Scal z moim kontem →' }).click();
      const merge = target.locator('.vilda-auth-merge');
      await merge.locator('input[type=password]').fill(password);
      await merge.getByRole('button', { name: 'Sprawdź co zostanie scalone' }).click();
      const mergeDate = await expectedDate(target, files['vault-backup'], dateLabel);
      await expect(merge).toContainText(mergeDate);
      const mergeNow = merge.getByRole('button', { name: /^Scal teraz/ });
      if (legacy) {
        await confirmDialog(target, mergeNow, mergeDate, false);
        await expect(merge).toContainText('Anulowano scalanie kopii.');
        expect(await patients(target)).toEqual([[patientName, [26]]]);
        await confirmDialog(target, mergeNow, mergeDate, true);
      } else await mergeNow.click();
      await expect(merge.getByRole('button', { name: 'Gotowe' })).toBeVisible();
      expect(await patients(target)).toEqual([[patientName, [27, 26]]]);
    } finally { await other.close(); }
  });
}
