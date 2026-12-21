import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { beginTemplate, fillTemplateFirstStep, getTemplate, listTemplates, previewTemplateDraft,
  TEMPLATE_ROOT, templateRevisions } from '../support/care-templates-fixture.mjs';

async function openPlans(page) {
  test.setTimeout(150_000);
  await page.context().route(url => url.hostname !== '127.0.0.1', route => route.abort());
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientOverview(frame, ids.a);
  await wybierzZakladkeKarty(frame, 'care');
  const open = frame.locator('#vhomePatientOverview').getByRole('button', { name: 'Moje szablony', exact: true });
  await expect(open).toBeVisible();
  return { frame, open, library: frame.locator(TEMPLATE_ROOT) };
}

// Wstrzymujemy wyłącznie powrót z rzeczywistego odczytu lub zapisu w fikcyjnym sejfie.
async function holdAnswer(frame, method) {
  await frame.evaluate(method => {
    const vault = window.VildaVault, original = vault[method];
    const gate = window.templateAnswer = { calls: 0 };
    const pending = new Promise(resolve => { gate.release = resolve; });
    vault[method] = async function (...args) {
      gate.calls++;
      const result = await original.apply(this, args);
      gate.ready = true;
      await pending;
      gate.returned = window.VildaProAccess.isRenewing();
      return result;
    };
  }, method);
}

async function renew(page, frame, check, deny = false) {
  await frame.evaluate(deny => {
    const vault = window.VildaVault, original = vault.getEntitlementSlotId;
    const pending = new Promise(resolve => {
      window.finishTemplateCheck = () => { vault.getEntitlementSlotId = original; resolve(); };
    });
    window.checkingTemplate = false;
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await original.apply(this, args);
      if (window.VildaProAccess.isRenewing()) {
        window.checkingTemplate = true;
        await pending;
        if (deny) throw new Error('Fikcyjny błąd odczytu slotu');
      }
      return slot;
    };
  }, deny);
  try {
    expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
    await frame.waitForFunction(() => window.checkingTemplate &&
      window.VildaProAccess.isRenewing() && !window.VildaProAccess.hasAccess());
    await frame.evaluate(() => {
      document.body.appendChild(document.createComment('zmiana w tle poza biblioteką'));
      window.templateAnswer?.release();
    });
    await frame.waitForFunction(() => !window.templateAnswer || window.templateAnswer.returned === true);
    await check();
  } finally {
    await frame.evaluate(() => window.finishTemplateCheck());
  }
  await frame.waitForFunction(() => !window.VildaProAccess.isRenewing());
  if (!deny) expect(await frame.evaluate(() => window.VildaProAccess.hasAccess())).toBe(true);
}

test('Moje szablony zachowują szkic, krok i pojedynczy zapis kończący się w trakcie odnowienia PRO', async ({ page }) => {
  const { frame, open, library } = await openPlans(page);
  await open.click();
  const name = 'Fikcyjny schemat po odnowieniu', title = 'Fikcyjny pierwszy krok';
  await beginTemplate(library, name);
  await fillTemplateFirstStep(library, { title });
  const field = library.getByLabel('Co jest do zrobienia?', { exact: true });
  const input = await field.elementHandle();
  await input.evaluate(el => { el.focus(); el.setSelectionRange(2, 6); });
  await renew(page, frame, async () => {
    expect(await input.evaluate(el => el.isConnected && !!el.closest('[inert]'))).toBe(true);
    await library.evaluate(root => {
      root.querySelector('.vct-footer .vcp-primary').click();
      root.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(await input.evaluate(el => el.isConnected)).toBe(true);
  });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(title);
  expect(await input.evaluate(el => [el.isConnected, el.selectionStart, el.selectionEnd])).toEqual([true, 2, 6]);
  expect(await listTemplates(frame)).toHaveLength(0);

  await previewTemplateDraft(library);
  await holdAnswer(frame, 'saveCarePlanTemplateRevision');
  await library.getByRole('button', { name: 'Zapisz szablon', exact: true }).click();
  await frame.waitForFunction(() => window.templateAnswer.ready);
  await renew(page, frame, async () => {
    await expect(library).toHaveAttribute('aria-busy', 'true');
    await expect(library.locator('.vct-preview-step')).toHaveCount(1);
  });
  await expect(library.locator('.vct-library-list')).toBeVisible();
  expect(await frame.evaluate(() => window.templateAnswer.calls)).toBe(1);
  const items = await listTemplates(frame);
  expect(items).toHaveLength(1);
  const { templateId } = items[0];
  expect(await templateRevisions(frame, templateId)).toHaveLength(1);
  const { definition } = await getTemplate(frame, templateId);
  expect([definition.name, definition.steps[0].title]).toEqual([name, title]);
});

test('Biblioteka czeka na odnowienie przy pierwszym odczycie, odmowa usuwa formularz', async ({ page }) => {
  const { frame, open, library } = await openPlans(page);
  await holdAnswer(frame, 'listCarePlanTemplates');
  await open.click();
  await frame.waitForFunction(() => window.templateAnswer.ready);
  const root = await library.elementHandle();
  await renew(page, frame, async () => {
    expect(await root.evaluate(el => el.isConnected && !!el.closest('[inert]'))).toBe(true);
  });
  await beginTemplate(library);
  await frame.evaluate(() => { delete window.templateAnswer; });
  await renew(page, frame, async () => {
    expect(await root.evaluate(el => el.isConnected && !!el.closest('[inert]'))).toBe(true);
  }, true);
  await expect(library).toHaveCount(0);
  expect(await root.evaluate(el => el.isConnected)).toBe(false);
});
