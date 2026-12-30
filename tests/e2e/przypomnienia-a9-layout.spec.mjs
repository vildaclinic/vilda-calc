import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
test.setTimeout(180000);

const WORKSPACE = 'dialog.vb22-modal';

async function seed(page, { shell = false, active = 35, history = 62 } = {}) {
  await page.clock.setFixedTime(new Date('2026-10-29T10:00:00+01:00'));
  await page.route('**/*', route => {
    const url = route.request().url();
    return url.startsWith('http://127.0.0.1:') || url.startsWith('data:') || url.startsWith('blob:') ? route.continue() : route.abort();
  });
  const created = await createFictionalVault(page, { shell });
  const notes = await created.frame.evaluate(async ({ patientId, active, history }) => {
    const notes = { active: [], history: [] };
    for (const [kind, count] of [['active', active], ['history', history]]) {
      for (let index = 0; index < count; index += 1) {
        const title = 'Fikcyjna ' + (kind === 'active' ? 'czynna' : 'historia') + ' A9 ' + String(index).padStart(3, '0');
        const record = await window.VildaVault.savePatientNote({
          patientId, title, body: 'Fikcyjna treść przypomnienia A9.', category: 'reminder-task',
          dueDateISO: '2026-10-20', dueTime: '09:00',
          completedAtISO: kind === 'history' ? '2026-10-21T09:00:00.000Z' : null,
        });
        notes[kind].push({ id: record.id, title });
      }
    }
    return notes;
  }, { patientId: created.ids.a, active, history });
  const consent = page.locator('#consent-decline'); if (await consent.isVisible()) await consent.click();
  return { ...created, notes };
}

async function openFull(page) {
  await page.locator('#vildaRemindersBtn').click();
  const workspace = page.locator(WORKSPACE); await expect(workspace).toBeVisible(); return workspace;
}

test.describe('Nagłówek globalnej karty w poprzedniej wersji', () => {
  test.use({baseURL: withPreviousHomeRelease});
});


test('Gabinet odnajduje zakończoną sprawę spoza pierwszej strony w samodzielnej stronie i powłoce', async ({page}) => {
  const created = await seed(page);
  for (const route of ['/index.html', '/app.html#/start']) {
    await page.goto(route);
    const frame = route.startsWith('/app') ? await shellFrame(page) : page;
    await readyForPatient(frame);
    const workspace = await openFull(page);
    await expect(workspace.locator('.vb22-row:not(.vgs-row)')).toHaveCount(created.notes.active.length);
    await workspace.locator('[data-tab=search]').click();
    const search = workspace.locator('.vgs');
    await search.getByRole('combobox', {name: 'Stan spraw', exact: true}).selectOption('completed');
    const rows = search.locator('.vgs-row');
    await expect(rows).toHaveCount(50);
    const firstPage = new Set(await rows.evaluateAll(nodes => nodes.map(node => node.dataset.searchId)));
    const missing = created.notes.history.find(note => !firstPage.has('note:' + note.id));
    expect(missing).toBeTruthy();
    await search.getByRole('searchbox', {name: 'Szukaj we wszystkich pacjentach i sprawach', exact: true}).fill(missing.title);
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAttribute('data-search-id', 'note:' + missing.id);
    await workspace.getByRole('button', {name: 'Zamknij Przypomnienia', exact: true}).click();
  }
});
