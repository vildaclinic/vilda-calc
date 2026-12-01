import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { expectBell } from '../support/header-layout-fixture.mjs';

test.use({ chwila: '2026-10-29T10:00:00+01:00', serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const shell of [false, true]) test(`${shell ? 'shell' : 'standalone'}: neutral bell uses badges and accessible status without changing size`, async ({ page }) => {
  const created = await createFictionalVault(page, {shell, waitForAccountReadyBeforeReload:true});
  await expect(created.frame.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const bell = page.locator('#vildaRemindersBtn'), badge = page.locator('#vildaRemindersBadge');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(bell).toHaveAttribute('data-state', 'empty');
    await expect(bell).toHaveAttribute('aria-label', 'Brak przypomnień');
    await expect(badge).toBeHidden();
    const neutral = await expectBell(page);
    const position = () => bell.evaluate(node => {
      const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    const baseline = await position();
    const notes = await created.frame.evaluate(async id => {
      const ids = [];
      for (let i = 0; i < 10; i++) ids.push((await window.VildaVault.savePatientNote({
        patientId: id, category: 'followup', title: `Fikcyjna kontrola nagłówka ${i + 1}`, dueDateISO: '2026-10-29',
      })).id);
      return ids;
    }, created.ids.a);
    await expect(bell).toHaveAttribute('data-state', 'today');
    await expect(bell).toHaveAttribute('data-count', '10');
    if (shell) await expect(created.frame.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '10');
    await expect(bell).toHaveAttribute('aria-label', '10 przypomnień do sprawdzenia');
    await expect(badge).toBeVisible(); await expect(badge).toHaveText('9+');
    expect(await expectBell(page)).toEqual(neutral);
    expect(await position()).toEqual(baseline);
    const overdue = await created.frame.evaluate(async id => (await window.VildaVault.savePatientNote({
      patientId: id, category: 'followup', title: 'Fikcyjna zaległa kontrola nagłówka', dueDateISO: '2026-10-28',
    })).id, created.ids.a);
    await expect(bell).toHaveAttribute('data-state', 'overdue');
    await expect(bell).toHaveAttribute('data-count', '11');
    expect(await expectBell(page)).toEqual(neutral);
    expect(await position()).toEqual(baseline);

    // Exercise the production loading event, not a hand-written data-state.
    await page.evaluate(() => {
      document.dispatchEvent(new CustomEvent('vilda:cloud-only-sync-pulling'));
      window.VildaChrome.refreshRemindersBtn();
    });
    await expect(bell).toHaveAttribute('data-state', 'loading');
    await expect(bell).toHaveAttribute('aria-label', 'Wczytywanie przypomnień…');
    expect(await expectBell(page)).toEqual(neutral);
    expect(await position()).toEqual(baseline);
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:cloud-only-sync-complete')));
    await expect(bell).toHaveAttribute('data-state', 'overdue');

    // Refresh from every real header in one turn. Only the visible owner reads the vault.
    await page.evaluate(() => {
      const pane = document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow;
      const owners = pane ? [window, pane] : [window];
      const probes = owners.map(owner => {
        const vault = owner.VildaVault;
        const create = vault.createCalendarReader, legacy = vault.listPatientNotesDueByDate;
        const reads = { scoped: 0, legacy: 0 };
        vault.createCalendarReader = function (...args) {
          const reader = create.apply(this, args);
          return { ...reader, async listPatientNotesDueByDate() {
            reads.scoped++;
            throw new Error('FIKCYJNY_BŁĄD_ODCZYTU_NAGŁÓWKA');
          } };
        };
        vault.listPatientNotesDueByDate = function (...args) {
          reads.legacy++;
          return legacy.apply(this, args);
        };
        return { reads, restore() { vault.createCalendarReader = create; vault.listPatientNotesDueByDate = legacy; } };
      });
      window.__finishHeaderProbe = () => {
        for (const probe of probes) probe.restore();
        return probes.map(probe => probe.reads);
      };
      for (const owner of owners) owner.VildaChrome.refreshRemindersBtn();
    });
    await expect(bell).toHaveAttribute('data-state', 'error');
    await expect(bell).toHaveAttribute('aria-label', /Nie udało się wczytać przypomnień/);
    await expect(badge).toHaveText('?');
    if (shell) await expect(created.frame.locator('#vildaRemindersBtn')).toHaveAttribute('data-state', 'error');
    expect(await expectBell(page)).toEqual(neutral);
    expect(await position()).toEqual(baseline);
    const reads = await page.evaluate(() => {
      const result = window.__finishHeaderProbe();
      delete window.__finishHeaderProbe;
      window.VildaChrome.refreshRemindersBtn();
      return result;
    });
    expect(reads).toEqual(shell ? [{ scoped: 1, legacy: 0 }, { scoped: 0, legacy: 0 }] : [{ scoped: 1, legacy: 0 }]);
    await expect(bell).toHaveAttribute('data-state', 'overdue');
    await created.frame.evaluate(async ids => {
      for (const id of ids) await window.VildaVault.completePatientNote(id);
    }, [...notes, overdue]);
    await expect(bell).toHaveAttribute('data-state', 'empty');
    if (shell) await expect(created.frame.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '0');
    await expect(badge).toBeHidden();
    expect(await expectBell(page)).toEqual(neutral);
    expect(await position()).toEqual(baseline);
  }
});
