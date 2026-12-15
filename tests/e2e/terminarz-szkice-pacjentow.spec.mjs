import { expect, test } from '../support/test-czas.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

async function navigate(page, path) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="' + path + '.html"]').first().click();
}

async function records(frame, ids) {
  return frame.evaluate(async ({ a, b }) => ({
    visitsA: await window.VildaVault.getPatientVisits(a),
    visitsB: await window.VildaVault.getPatientVisits(b),
    notes: await window.VildaVault.listAllPatientNotes(),
  }), ids);
}

const a = {
  title: 'Termin fikcyjny A', body: 'Opis fikcyjny A',
  medication: { action: 'start', name: 'Lek A', dose: 'Dawka A' },
};
const b = {
  title: 'Termin fikcyjny B', body: 'Opis fikcyjny B',
  medication: { action: 'change', name: 'Lek B', dose: 'Dawka B', previousDose: 'Poprzednia B' },
};

async function exerciseDrafts(page, saveB) {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const dialogs = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  const before = await records(frame, ids);
  expect(before.notes).toEqual([]);
  await navigate(page, 'terminarz');
  const panel = await shellFrame(page, 'Terminarz');
  await panel.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked() && window.VildaTerminarz);
  await panel.locator('#tzAddBtn').click();
  const form = panel.locator('#tzNewTermOverlay');
  const input = id => form.locator('#tzNt' + id);
  const pick = async (name, id) => {
    await input('Search').fill(name);
    await input('List').locator('[data-pid="' + id + '"]').click();
    await expect(input('Search')).toHaveValue(new RegExp(name));
    await expect(form.getByRole('alertdialog')).toHaveCount(0);
  };
  const fill = async ({ title, body, medication }) => {
    await input('Title').fill(title);
    await input('ClinToggle').click();
    await input('Body').fill(body);
    await input('Tpl').selectOption('med-' + medication.action);
    await input('MedName').fill(medication.name);
    await input('MedDose').fill(medication.dose);
    if (medication.previousDose) await input('MedPrev').fill(medication.previousDose);
    await input('ClinToggle').click();
    await expect(input('Body')).toBeHidden();
  };
  // Zwinięta sekcja nadal uczestniczy w zapisie. Sprawdzamy także niewidoczne pola.
  const values = () => form.evaluate(el => Object.fromEntries(
    ['Title', 'Body', 'Tpl', 'MedName', 'MedDose', 'MedPrev'].map(id => [id, el.querySelector('#tzNt' + id).value])
  ));
  await pick('Antoni', ids.a);
  const empty = { Title: 'Wizyta kontrolna', Body: '', Tpl: 'none', MedName: '', MedDose: '', MedPrev: '' };
  expect(await values()).toEqual(empty);
  await fill(a);
  const draftA = await values();

  await navigate(page, 'index');
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await navigate(page, 'terminarz');
  await expect(form).toBeVisible();
  expect(await panel.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await expect(input('Search')).toHaveValue(/Antoni/);
  await expect(input('Body')).toBeHidden();
  expect(await values()).toEqual(draftA);

  await pick('Beata', ids.b);
  expect(await values()).toEqual(empty);
  await fill(b);
  const draftB = await values();
  await pick('Antoni', ids.a);
  expect(await values()).toEqual(draftA);
  if (saveB) {
    await pick('Beata', ids.b);
    expect(await values()).toEqual(draftB);
  }
  expect(dialogs).toEqual([]);
  expect(await records(frame, ids)).toEqual(before);
  await form.locator('#tzNtSave:visible,#tzNtSaveTop:visible').first().click();
  await expect(form).toHaveCount(0, { timeout: 15_000 });
  const after = await records(frame, ids);
  expect(after.notes).toMatchObject([{ patientId: saveB ? ids.b : ids.a, ...(saveB ? b : a) }]);
  expect(after.visitsA).toEqual(before.visitsA);
  expect(after.visitsB).toEqual(before.visitsB);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);

  // Zamknięcie okna po przejściu przez Start może cofnąć na Start. Wracamy przez menu.
  // W kolejnym terminie nie powinno być szkicu odłożonego w poprzednim formularzu.
  await navigate(page, 'terminarz');
  await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible();
  await panel.locator('#tzAddBtn').click();
  if (saveB) await pick('Antoni', ids.a);
  else await pick('Beata', ids.b);
  expect(await values()).toEqual(empty);
}

test('Dodaj termin oddziela zwinięte dane kliniczne A i B i zapisuje przywrócony szkic A', async ({ page }) => {
  await exerciseDrafts(page, false);
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('Dodaj termin po ponownym wyborze B zapisuje wyłącznie szkic B', async ({ page }) => {
    await exerciseDrafts(page, true);
  });
});
