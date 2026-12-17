import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

test.setTimeout(150_000);

const draft = 'Fikcyjny opis badania do sprawdzenia.';
const noteId = 'fikcyjne-oczekujace-tsh';

async function openLabs(page, hold) {
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await frame.evaluate(({ id, patientId }) => window.VildaVault.savePatientNote({
    id, patientId, title: 'Fikcyjne oczekujące TSH', body: '', category: 'wynik-badania', dueDateISO: '2026-12-01',
    labResult: { test: 'TSH (tyreotropina)', testKey: 'tsh' },
  }), { id: noteId, patientId: ids.a });
  await openPatientOverview(frame, ids.a);
  const card = frame.locator('#vhomePatientOverview .vhome-native-patient-card');
  const section = card.locator('section.vilda-lab-hist');
  const dialog = frame.locator('#labPendingDescribeDialog');
  const field = dialog.locator('#labPendingDescribeText');
  const save = dialog.locator('.vilda-lab-hist-describe-save');
  const describe = section.getByRole('button', { name: 'Opisz wynik', exact: true });
  const read = () => frame.evaluate(async ids => Promise.all([
    window.VildaVault.getPatient(ids.a), window.VildaVault.listPatientNotesForPatient(ids.a),
    window.VildaVault.listPatientNotesForPatient(ids.b),
  ]), ids);
  const before = await read();

  // Przegląd czyta te same serie w tle. Opóźniamy tylko odpowiedź prawdziwego
  // sejfu dla zakładki Badania, korzystając z opcji vault dostępnej w render.
  await frame.evaluate(hold => {
    const vault = window.VildaVault, history = window.VildaLabHistoryTab;
    const labVault = hold === 'listPatientLabSeries' ? Object.create(vault) : vault;
    const probe = window.labProbe = { reads: 0, writes: [], hold };
    for (const method of ['listPatientLabSeries', 'getPatientNote', 'saveReminderOutcome']) {
      const original = vault[method];
      labVault[method] = async function (...args) {
        if (method === 'listPatientLabSeries') probe.reads++;
        if (method === 'saveReminderOutcome') probe.writes.push({ patientId: args[0].patientId, access: window.VildaProAccess.hasAccess() });
        const pause = probe.hold === method;
        if (pause) probe.hold = null;
        const result = await original.apply(vault, args);
        if (pause) {
          await new Promise(resolve => { probe.release = resolve; });
          probe.returned = window.VildaProAccess.isRenewing();
        }
        return result;
      };
    }
    if (labVault !== vault) window.VildaLabHistoryTab = {
      ...history,
      render: (host, id, options) => history.render(host, id, { ...options, vault: labVault }),
    };
  }, hold);
  await card.getByRole('tab', { name: 'Badania', exact: true }).click();
  if (!hold) {
    await describe.click({ timeout: 20_000 });
    await field.fill(draft);
  }
  return { frame, ids, card, section, describe, dialog, field, save, before, read };
}

async function startRenewal(page, frame) {
  await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    window.labProbe.waiting = false;
    const gate = new Promise(resolve => {
      window.labProbe.finish = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      window.labProbe.waiting = true;
      await gate;
      return slot;
    };
  });
  expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
  await frame.waitForFunction(() => window.labProbe.waiting && window.VildaProAccess.isRenewing()
    && !window.VildaProAccess.hasAccess(), null, { timeout: 15_000 });
  await frame.evaluate(() => {
    window.labProbe.checked = window.VildaProAccess.ensureEntitled();
    document.body.appendChild(document.createComment('zmiana poza kartą'));
  });
}

async function finishRenewal(frame, granted = true) {
  expect(await frame.evaluate(() => {
    window.labProbe.finish();
    return window.labProbe.checked;
  })).toBe(granted);
}

async function deliverDuringRenewal(page, frame) {
  await frame.waitForFunction(() => !!window.labProbe.release, null, { timeout: 20_000 });
  await startRenewal(page, frame);
  await frame.evaluate(() => window.labProbe.release());
  await frame.waitForFunction(() => window.labProbe.returned, null, { timeout: 10_000 });
}

test('Badania kończą pierwszy odczyt po odnowieniu PRO bez ponownego otwierania zakładki', async ({ page }) => {
  const { frame, section, describe, read, before } = await openLabs(page, 'listPatientLabSeries');
  const original = await section.elementHandle();
  await deliverDuringRenewal(page, frame);
  await expect(section).toHaveAttribute('aria-busy', 'true');
  await expect(section.locator('.vilda-lab-hist-pending-row')).toHaveCount(0);
  await finishRenewal(frame);
  await expect(section).toHaveAttribute('aria-busy', 'false');
  await expect(describe).toBeVisible();
  expect(await original.evaluate(node => node.isConnected)).toBe(true);
  expect(await frame.evaluate(() => window.labProbe.reads)).toBe(1);
  expect(await read()).toEqual(before);
});

test('Opisz wynik zachowuje szkic, a potwierdzenie zapisu podczas kolejnego odnowienia kończy operację raz', async ({ page }) => {
  const { frame, ids, field, dialog, save, section, read, before } = await openLabs(page);
  const original = await field.elementHandle();
  await field.evaluate(node => node.setSelectionRange(3, 8));
  await startRenewal(page, frame);
  await expect(dialog).toHaveJSProperty('inert', true);
  await save.evaluate(node => node.click());
  await dialog.dispatchEvent('cancel', { cancelable: true });
  await finishRenewal(frame);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(draft);
  expect(await original.evaluate(node => [node.isConnected, node.selectionStart, node.selectionEnd])).toEqual([true, 3, 8]);
  expect(await frame.evaluate(() => window.labProbe.writes)).toEqual([]);
  expect(await read()).toEqual(before);

  await frame.evaluate(() => { window.labProbe.hold = 'saveReminderOutcome'; });
  await save.click();
  await deliverDuringRenewal(page, frame);
  await expect(save).toBeDisabled();
  await finishRenewal(frame);
  await expect(dialog).toHaveCount(0);
  await expect(section.locator('.vilda-lab-hist-notice.is-described')).toContainText('Opis zapisany', { timeout: 15_000 });
  const [patient, notes, other] = await read();
  expect(patient.snapshots).toEqual(before[0].snapshots);
  expect(other).toEqual(before[2]);
  const pending = notes.find(note => note.id === noteId);
  expect(pending.completedAtISO).toBeTruthy();
  expect(notes).toHaveLength(before[1].length + 1);
  expect(notes.find(note => note.id === pending.reminderContext.resultNoteId)).toMatchObject({
    patientId: ids.a, body: expect.stringContaining(draft),
  });
  expect(await frame.evaluate(() => window.labProbe.writes)).toEqual([{ patientId: ids.a, access: true }]);
});

test('Cofnięcie PRO po odczycie zlecenia zamyka okno i blokuje zapis opisu', async ({ page }) => {
  const { frame, card, dialog, save, read, before } = await openLabs(page);
  await frame.evaluate(() => { window.labProbe.hold = 'getPatientNote'; });
  await save.click();
  await deliverDuringRenewal(page, frame);
  await expect(dialog).toHaveJSProperty('inert', true);
  await page.evaluate(() => window.VildaProAccess.clearEntitlementToken());
  await expect(dialog).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await finishRenewal(frame, false);
  expect(await frame.evaluate(() => window.labProbe.writes)).toEqual([]);
  expect(await read()).toEqual(before);
});
