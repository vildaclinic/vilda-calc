import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { mutatePlan, openCarePlans, CARE_WORKSPACE } from '../support/care-plans-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

const title = 'Fikcyjny plan w trakcie odnowienia';
const panel = '.vilda-patient-tab-content[data-tab="care"] section.vcp';
const dialog = 'dialog.vcp-dialog[open]';

async function setup(page) {
  test.setTimeout(120_000);
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  return { frame, ids };
}

async function prepareStage(frame, patientId) {
  await frame.evaluate(async patientId => {
    const vault = window.VildaVault, id = () => crypto.randomUUID();
    await window.VildaCarePlans.ensureTemplateLibrary({ ui: false });
    const templateId = id(), definition = window.VildaCareTemplateModel.createDefinitionDraft({
      stageId: 'source-stage', stepId: 'source-step',
    }).definition;
    definition.name = 'Fikcyjny plan etapowy';
    definition.stages[0].title = 'Pierwszy etap';
    Object.assign(definition.steps[0], { title: 'Przyjęcie wyniku', requiredOutcome: 'resultReceipt', includedByDefault: true });
    await vault.saveCarePlanTemplateRevision({ templateId, operationId: id(), baseToken: null, definition });
    const source = { patientId, templateId, revisionId: (await vault.getCarePlanTemplate(templateId)).headRevisionId };
    const library = vault.getCarePlanApplicationProvider(), application = await library.prepare(source);
    const result = await library.commit({ ...source, token: application.token, definition: application.definition, operationId: id() });
    if (!result.planId) throw Error('Nie utworzono fikcyjnego planu etapowego');
  }, patientId);
}

async function openTab(frame, patientId, beforeClick) {
  await openPatientOverview(frame, patientId);
  const tab = frame.locator('.vilda-patient-tab[data-tab="care"]:visible');
  await expect(tab).toBeVisible({ timeout: 20_000 });
  if (beforeClick) await beforeClick();
  await tab.click();
  return frame.locator(panel);
}

// Opóźniamy wyłącznie odpowiedź na wywołanie sejfu. W wariancie błędu
// przerywamy operację przed zapisem. Liczymy także ewentualne powtórki.
async function holdAnswer(frame, method, patientId, fail = false) {
  await frame.evaluate(({ method, patientId, fail, panel }) => {
    const vault = window.VildaVault, original = vault[method];
    const gate = window.planAnswer = { calls: 0, restore() { vault[method] = original; } };
    const pending = new Promise(resolve => { gate.release = resolve; });
    vault[method] = async function (...args) {
      if (method === 'listCarePlans' && (!document.querySelector(panel) || args[0]?.patientId !== patientId)) {
        return original.apply(this, args);
      }
      gate.calls++;
      const result = fail ? null : await original.apply(this, args);
      gate.ready = true;
      await pending;
      gate.returned = window.VildaProAccess.isRenewing();
      if (fail) throw Object.assign(new Error('Fikcyjny błąd przed zapisem'), { outcome: 'not-saved' });
      return result;
    };
  }, { method, patientId, fail, panel });
}

// Drugi dokument otrzymuje nowy podpis. W badanym widoku opóźniamy lokalne
// sprawdzenie slotu, bez podmiany stanu PRO. Zmiana poza planem wywołuje obserwator.
async function renew(sender, reader, during, expected = true) {
  await reader.evaluate(() => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    window.waitingForSlot = false;
    const pending = new Promise(resolve => {
      window.finishCheck = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      if (window.VildaProAccess.isRenewing()) {
        window.waitingForSlot = true;
        await pending;
      }
      return slot;
    };
  });
  try {
    expect(await sender.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
    await reader.waitForFunction(() =>
      window.waitingForSlot && window.VildaProAccess.isRenewing() && !window.VildaProAccess.hasAccess(),
    null, { timeout: 15_000 });
    await reader.evaluate(() => {
      document.body.appendChild(document.createComment('zmiana w tle'));
      window.planAnswer?.release();
    });
    if (await reader.evaluate(() => !!window.planAnswer)) {
      await reader.waitForFunction(() => window.planAnswer.returned === true);
    }
    await during();
  } finally {
    await reader.evaluate(() => window.finishCheck());
  }
  expect(await reader.evaluate(() => window.VildaProAccess.ensureEntitled())).toBe(expected);
}

test('Pierwszy odczyt planów w karcie kończy się po odnowieniu PRO', async ({ page }) => {
  const { frame, ids } = await setup(page);
  await mutatePlan(frame, ids.a, null, 'create', { title, goal: 'Fikcyjny odczyt' });
  const plans = await openTab(frame, ids.a, () => holdAnswer(frame, 'listCarePlans', ids.a));
  await frame.waitForFunction(() => window.planAnswer.ready);
  const root = await plans.elementHandle();
  await renew(page, frame, async () => {
    expect(await root.evaluate(el => el.isConnected && !!el.closest('[inert]'))).toBe(true);
    await expect(plans).toContainText('Wczytywanie planów');
  });
  await expect(plans.locator('.vcp-row')).toContainText(title);
  expect(await root.evaluate(el => el.isConnected && !el.closest('[inert]'))).toBe(true);
});

for (const standalone of [false, true]) {
  test('Szkic, anulowanie i blokada zapisu podczas odnowienia PRO — ' + (standalone ? 'lista konta' : 'karta'), async ({ page }) => {
    const { frame, ids } = await setup(page);
    const reader = standalone ? page : frame, sender = standalone ? frame : page;
    const plans = standalone ? await openCarePlans(page) : await openTab(frame, ids.a);
    const form = reader.locator(dialog), field = form.getByLabel('Nazwa planu', { exact: true });
    async function draft() {
      if (standalone) {
        await page.locator(CARE_WORKSPACE).getByRole('button', { name: 'Nowy plan opieki', exact: true }).click();
        await form.locator('.vcp-patient-option').filter({ hasText: 'Antoni' }).click();
      } else await plans.locator('.vcp-create').click();
      await field.fill(title);
    }
    await draft();
    const input = await field.elementHandle();
    await reader.evaluate(() => {
      const vault = window.VildaVault, original = vault.mutateCarePlan;
      window.writes = 0;
      vault.mutateCarePlan = function (...args) { window.writes++; return original.apply(this, args); };
    });
    await renew(sender, reader, async () => {
      await expect(form).toHaveAttribute('inert', '');
      await form.evaluate(node => {
        node.querySelector('form').requestSubmit();
        node.querySelector('.vcp-icon').click();
        node.dispatchEvent(new Event('cancel', { cancelable: true }));
      });
      expect(await input.evaluate(el => el.isConnected)).toBe(true);
    });
    await expect(field).toBeEditable();
    await expect(field).toHaveValue(title);
    expect(await input.evaluate(el => el.isConnected && !el.closest('[inert]'))).toBe(true);
    expect(await reader.evaluate(() => window.writes)).toBe(0);
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);

    // Po utracie dostępu ani po zmianie pacjenta poprzedni szkic nie może wrócić.
    await draft();
    await renew(sender, reader, async () => {
      await expect(form).toHaveAttribute('inert', '');
      if (standalone) {
        await sender.evaluate(() => window.VildaProAccess.clearEntitlementToken());
        await expect(form).toHaveCount(0);
      } else await reader.evaluate(id => sessionStorage.setItem('vildaCurrentPatientId', id), ids.b);
    }, !standalone);
    await expect(form).toHaveCount(0);
    expect(await reader.evaluate(() => window.writes)).toBe(0);
  });
}

for (const staged of [false, true]) {
  test('Błąd i zapis na ponowne polecenie podczas odnowienia PRO — ' + (staged ? 'etap' : 'nowy plan'), async ({ page }) => {
    const { frame, ids } = await setup(page);
    if (staged) await prepareStage(frame, ids.a);
    const plans = await openTab(frame, ids.a), form = frame.locator(dialog);
    if (staged) {
      await plans.locator('.vcp-row').click();
      await plans.getByRole('button', { name: 'Uruchom pierwszy etap', exact: true }).click();
      await form.getByLabel('Data uruchomienia etapu', { exact: true }).fill(await frame.evaluate(() => new Date().toLocaleDateString('sv-SE')));
    } else {
      await plans.locator('.vcp-create').click();
      await form.getByLabel('Nazwa planu', { exact: true }).fill(title);
    }
    for (const fail of [true, false]) {
      await holdAnswer(frame, staged ? 'mutateStagedCarePlan' : 'mutateCarePlan', ids.a, fail);
      await form.locator('[type="submit"]').click();
      await frame.waitForFunction(() => window.planAnswer.ready);
      await renew(page, frame, async () => {
        await expect(plans).toHaveAttribute('aria-busy', 'true');
        await expect(form).toHaveAttribute('inert', '');
      });
      await expect(plans).toHaveAttribute('aria-busy', 'false');
      if (fail) {
        await expect(form.getByRole('alert')).toContainText('Fikcyjny błąd');
        await expect(form.locator('[type="submit"]')).toBeEnabled();
        if (!staged) await expect(form.getByLabel('Nazwa planu', { exact: true })).toHaveValue(title);
      } else await expect(form).toHaveCount(0);
      const result = await frame.evaluate(async ids => {
        window.planAnswer.restore();
        const a = await window.VildaVault.listCarePlans({ patientId: ids.a });
        const b = await window.VildaVault.listCarePlans({ patientId: ids.b });
        return { calls: window.planAnswer.calls, plans: a.length, other: b.length, stage: a[0]?.careContext?.stages?.[0]?.control?.state };
      }, ids);
      expect(result).toEqual({ calls: 1, plans: staged || !fail ? 1 : 0, other: 0, stage: staged ? fail ? 'planned' : 'active' : undefined });
    }
  });
}
