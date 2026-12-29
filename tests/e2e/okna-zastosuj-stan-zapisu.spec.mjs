import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { expectPatientChipStatus, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-OKNA-ZNACZNIK: okna Startu wpisują dane do formularza programowo. Po „Zastosuj dane”
// znacznik w nagłówku ma mówić to samo, co bieżąca decyzja formularza. Dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const decision = frame => frame.evaluate(() => {
  const { ready, state } = window.VildaSaveStatusIndicator.getCurrentDecision();
  return { ready, state };
});

async function openSavedVisit(page, shell) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  let { frame } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
  const id = await frame.evaluate(async record => {
    window.VildaFileExport?.setAutoBackupEnabled?.(false);
    return (await window.VildaVault.savePatient(record, { dedup: false })).patientId;
  }, fictionalPatient({ firstName: 'Okna' }));
  await page.reload({ waitUntil: 'load' });
  frame = shell ? await shellFrame(page) : page;
  await readyForPatient(frame);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await expectPatientChipStatus(page, 'saved');
  expect(await decision(frame)).toEqual({ ready: true, state: 'saved' });
  return { frame, id };
}

async function openTool(frame, tool) {
  const toggle = frame.locator('#vhomeOtherToolsToggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await frame.locator(`[data-home-tool="${tool}"]`).click();
  const dialog = frame.locator('#vhomeToolDialog');
  const child = dialog.frameLocator('iframe[data-home-tool-draft]');
  return { dialog, field: name => child.locator(`[data-home-tool-field="${name}"]`) };
}

async function openGrowth(frame) {
  expect(await frame.evaluate(() => window.VildaHomeGrowth.open('data'))).toBe(true);
  const dialog = frame.locator('#vhomeGrowthDialog');
  return { dialog, field: name => dialog.locator(`[data-growth-field="${name}"]`) };
}

async function apply(dialog) {
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
}

const windows = {
  respiration: [frame => openTool(frame, 'respiration'), ({ field }) => field('rrRaw').fill('18')],
  circumferences: [frame => openTool(frame, 'circumferences'), async ({ dialog }) => {
    const inputs = dialog.frameLocator('iframe[data-home-tool-draft]').locator('input[type="number"]:visible');
    await inputs.nth(0).fill('55');
    await inputs.nth(1).fill('80');
  }],
  whr: [frame => openTool(frame, 'whr'), async ({ field }) => {
    await field('waist').fill('70');
    await field('hip').fill('85');
  }],
  pressure: [frame => openTool(frame, 'pressure'), async ({ field }) => {
    await field('sbpRaw').fill('116');
    await field('dbpRaw').fill('72');
  }],
  intake: [frame => openTool(frame, 'intake'), ({ dialog }) => dialog.frameLocator('iframe[data-home-tool-draft]')
    .locator('select:visible').first().selectOption({ index: 3 })],
  growth: [openGrowth, ({ field }) => field('advMotherHeight').fill('168')],
};

for (const [name, [open, fill]] of Object.entries(windows)) {
  test(`${name}: „Zastosuj dane” od razu pokazuje niezapisane zmiany`, async ({ page }) => {
    const { frame } = await openSavedVisit(page, false);
    const view = await open(frame);
    await fill(view);
    // Sam szkic w oknie nie zmienia formularza.
    await expectPatientChipStatus(page, 'saved');
    await apply(view.dialog);
    await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'dirty' });
    await expectPatientChipStatus(page, 'dirty');
  });
}

test('pokwitanie: „Zastosuj dane pokwitaniowe” pokazuje niezapisane zmiany', async ({ page }) => {
  const { frame } = await openSavedVisit(page, false);
  await frame.locator('#tannerToggleBtn').click();
  const dialog = frame.locator('#vhomePubertyDialog');
  await dialog.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await expectPatientChipStatus(page, 'saved');
  await dialog.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'dirty' });
  await expectPatientChipStatus(page, 'dirty');
});

test('dieta zatwierdzona Enterem: okno zostaje otwarte, a znacznik pokazuje niezapisane zmiany', async ({ page }) => {
  const { frame } = await openSavedVisit(page, false);
  await expect(frame.locator('#vhomeDietCard')).toBeVisible();
  expect(await frame.evaluate(() => window.VildaHomeDiet.open('plan'))).not.toBe(false);
  const dialog = frame.locator('#vhomeDietDialog');
  const pal = dialog.locator('[data-home-diet-field="palFactor"]');
  await pal.selectOption(await pal.inputValue() === '1.8' ? '1.6' : '1.8');
  await expectPatientChipStatus(page, 'saved');
  const button = dialog.locator('.vhome-dialog-apply:visible');
  await expect(button).toBeEnabled();
  await button.press('Enter');
  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'dirty' });
  await expectPatientChipStatus(page, 'dirty');
  await expect(dialog).toBeVisible();
});

test('dane okołoporodowe zatwierdzone Spacją: znacznik pokazuje niezapisane zmiany', async ({ page }) => {
  const { frame } = await openSavedVisit(page, false);
  await frame.locator('#vhomePerinatalButton').click();
  const dialog = frame.getByRole('dialog', { name: 'Dane okołoporodowe', exact: true });
  await dialog.locator('[data-home-birth-field="weeks"]').selectOption('34');
  await dialog.locator('[data-home-birth-field="weight"]').fill('1650');
  await expectPatientChipStatus(page, 'saved');
  await dialog.getByRole('button', { name: 'Zapisz dane i zamknij', exact: true }).press('Space');
  await expect(dialog).toBeHidden();
  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'dirty' });
  await expectPatientChipStatus(page, 'dirty');
});

test('powłoka: zapis przywraca stan „zapisane”, a dane bez zmiany i Anuluj nie alarmują', async ({ page }) => {
  const { frame, id } = await openSavedVisit(page, true);
  let view = await openTool(frame, 'respiration');
  await view.field('rrRaw').fill('18');
  // Anuluj pyta o odrzucenie szkicu; formularz pozostaje bez zmian.
  page.once('dialog', question => question.accept());
  await view.dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(view.dialog).toBeHidden();
  await page.waitForTimeout(1000);
  await expectPatientChipStatus(page, 'saved');

  view = await openTool(frame, 'respiration');
  await view.field('rrRaw').fill('18');
  await apply(view.dialog);
  await expectPatientChipStatus(page, 'dirty');
  // Powrót do wartości zapisanej wizyty nie jest zmianą.
  view = await openTool(frame, 'respiration');
  await view.field('rrRaw').fill('');
  await apply(view.dialog);
  await expect.poll(() => decision(frame)).toEqual({ ready: true, state: 'saved' });
  await expectPatientChipStatus(page, 'saved');

  view = await openTool(frame, 'respiration');
  await view.field('rrRaw').fill('20');
  await apply(view.dialog);
  await expectPatientChipStatus(page, 'dirty');
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => frame.evaluate(async patientId =>
    String((await window.VildaVault.getPatientVisits(patientId))[0].payload.respiratory?.rate), id)).toBe('20');
  await expectPatientChipStatus(page, 'saved');
  await page.waitForTimeout(1500);
  await expectPatientChipStatus(page, 'saved');
  expect(await decision(frame)).toEqual({ ready: true, state: 'saved' });

  // Ta sama wartość wpisana ponownie nie jest zmianą, więc nie ma czego zastosować.
  view = await openTool(frame, 'respiration');
  await view.field('rrRaw').fill('21');
  await view.field('rrRaw').fill('20');
  await expect(view.dialog.getByRole('button', { name: 'Zastosuj dane', exact: true })).toBeDisabled();
  await view.dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await page.waitForTimeout(1000);
  await expectPatientChipStatus(page, 'saved');
});
