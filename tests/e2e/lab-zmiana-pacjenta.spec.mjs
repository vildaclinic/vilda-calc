import { expect, test } from '@playwright/test';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { otworzSejf, wybierzBadanie } from '../support/lab-historia-dane.mjs';
import { wczytajPacjenta, wynikiBadan } from '../support/lab-pakiet-dane.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

async function panel(page, route) {
  const { dockPath, title } = await page.evaluate(key => window.VildaShell.routes[key], route);
  const menu = await visibleChromeMenu(page);
  const link = menu.locator('a[href="' + dockPath + '"]').first();
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  await page.waitForFunction(key => window.VildaShell.getCurrentRoute() === key, route);
  const frame = await shellFrame(page, title);
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  return frame;
}

async function openLabForAntoni(page) {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  await panel(page, 'start');
  const lab = await panel(page, 'lab');
  // Fikcyjny plan z Gabinetu wymaga potwierdzenia także w dokumencie Lab.
  // Kolejne powroty do tej ramki nie odświeżają uprawnień z poziomu testu.
  await useSavedFixturePlan(lab);
  await expect.poll(() => lab.evaluate(() => window.VildaSession.getPatient()?.name)).toBe('Fikcyjny Antoni');
  return { frame, ids, lab };
}

test('Gabinet chroni TSH i otwarty formularz do czasu rozstrzygnięcia wyników poprzedniego pacjenta', async ({ page }) => {
  const { frame, ids, lab } = await openLabForAntoni(page);
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labMeasProtocol').selectOption('neonatal_dbs_first');
  await lab.locator('#labValue').fill('3,61');
  await expect(lab.locator('#labPinResultBtn')).toBeVisible();

  await panel(page, 'start');
  await panel(page, 'lab');
  await expect(lab.locator('#labValue')).toHaveValue('3,61');
  await expect(lab.locator('#labMeasProtocol')).toHaveValue('neonatal_dbs_first');
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgValue-tsh').fill('5,12');
  await lab.locator('#labPkgComment').fill('Pakiet Antoniego');
  await lab.locator('#labModeSingle').click();
  await lab.locator('#labPinResultBtn').click();
  await expect(lab.locator('#labPinOverlay')).toContainText('Antoni');
  await lab.locator('#labPinComment').fill('Fikcyjny komentarz A');
  await panel(page, 'start');
  const office = frame.locator('#vhomeGabinetStart');
  await office.locator('[data-entry="office"]').click();
  await office.getByRole('searchbox').fill('Beata');
  await office.locator('#vgs-results').getByRole('button', {name:/Beata/}).click();
  await expect.poll(async () => [
    ...await frame.locator('.vilda-dymek').allTextContents(),
    ...await page.locator('.vilda-dymek').allTextContents(),
  ].join(' ')).toContain('Jednostkach lab.');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  await panel(page, 'lab');
  await expect(lab.locator('#labPinComment')).toHaveValue('Fikcyjny komentarz A');
  await lab.locator('#labPinCancel').click();
  await lab.locator('#labValue').fill('');
  await lab.locator('#labModePackage').click();
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('5,12');
  await expect(lab.locator('#labPkgComment')).toHaveValue('Pakiet Antoniego');
  await expect(lab.locator('#labPkgSave')).toBeEnabled();
  await lab.locator('#labPkgClear').click();
  await lab.locator('#labModeSingle').click();
  await panel(page, 'start');
  await choosePatient(frame, 'Beata');
  await panel(page, 'start');
  const next = await panel(page, 'lab');
  expect(await next.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  await expect(next.locator('#labPinOverlay')).toHaveCount(0);
  await expect(next.locator('#labPkgValue-tsh')).toHaveValue('');
  await expect(next.locator('#labPkgComment')).toHaveValue('');
  await expect(next.locator('#labValue')).toHaveValue('');
  await expect(next.locator('#labMeasProtocol')).toHaveValue('');
  await expect(next.locator('#labResultSection')).toHaveClass(/is-empty/);
  await expect(next.locator('#labPinResultBtn')).toBeHidden();
  expect(await wynikiBadan(next, ids.a)).toEqual([]);
  expect(await wynikiBadan(next, ids.b)).toEqual([]);

  await next.locator('#labValue').fill('2,71');
  await next.locator('#labPinResultBtn').click();
  await expect(next.locator('#labPinOverlay')).toContainText('Beata');
  await expect(next.locator('#labPinComment')).toHaveValue('');
  await next.locator('#labPinSave').click();
  await expect(next.locator('#labPinOverlay')).toHaveCount(0);
  expect(await wynikiBadan(next, ids.a)).toEqual([]);
  expect(await wynikiBadan(next, ids.b)).toMatchObject([
    { patientId: ids.b, labResult: { testKey: 'tsh', valueNum: 2.71 } },
  ]);
});

test('Po powrocie do Lab można zapisać ten sam wynik, a zmiana strony czeka na zakończenie pakietu', async ({page}) => {
  const { ids, lab } = await openLabForAntoni(page);
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labValue').fill('6,13');
  await lab.locator('#labPinResultBtn').click();
  await lab.locator('#labPinComment').fill('Fikcyjny pomiar');
  await panel(page, 'start');
  await panel(page, 'lab');
  await lab.locator('#labPinSave').click();
  await expect(lab.locator('#labPinOverlay')).toHaveCount(0);
  expect(await wynikiBadan(lab, ids.a)).toMatchObject([{patientId:ids.a, labResult:{testKey:'tsh', valueNum:6.13}}]);

  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgValue-tsh').fill('3,21');
  await lab.locator('#labPkgValue-ft4').fill('1,13');
  await panel(page, 'notatki');
  await panel(page, 'lab');
  await expect(lab.locator('#labPkgSave')).toBeEnabled();
  await lab.evaluate(() => {
    const save = window.VildaVault.savePatientNoteOnce.bind(window.VildaVault);
    window.VildaVault.savePatientNoteOnce = async (...args) => {
      const result = await save(...args);
      if (!window.releaseFirstResult) await new Promise(resolve => { window.releaseFirstResult = resolve; });
      return result;
    };
  });
  await lab.locator('#labPkgSave').click();
  await lab.waitForFunction(() => !!window.releaseFirstResult);
  await expect(lab.locator('#labModeSingle')).toBeDisabled();
  await lab.locator('#labModePackage').press('Home');
  await expect(lab.locator('#labModePackage')).toHaveAttribute('aria-selected', 'true');
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  expect(await page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('lab');
  expect(await wynikiBadan(lab, ids.a)).toHaveLength(2);
  await lab.evaluate(() => window.releaseFirstResult());
  await expect(lab.locator('#labPkgDone')).toBeVisible();
  await expect(lab.locator('#labModeSingle')).toBeEnabled();
  expect((await wynikiBadan(lab, ids.a)).map(row => row.labResult.testKey).sort()).toEqual(['ft4','tsh','tsh']);
  expect(await wynikiBadan(lab, ids.b)).toEqual([]);
  await panel(page, 'start');
});

test('ponowienie Tarczycy po utracie potwierdzenia nie powiela zapisanego TSH', async ({page}) => {
  const { ids, lab } = await openLabForAntoni(page);
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgValue-tsh').fill('6,8');
  await lab.locator('#labPkgValue-ft3').fill('6');
  await lab.locator('#labPkgValue-ft4').fill('14');
  await lab.evaluate(() => {
    const vault = window.VildaVault;
    const save = vault.savePatientNoteOnce;
    vault.savePatientNoteOnce = async (...args) => {
      await save.apply(vault, args);
      vault.savePatientNoteOnce = save;
      throw new Error('Fikcyjna utrata potwierdzenia');
    };
  });
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgError')).toContainText('Fikcyjna utrata potwierdzenia');
  const first = await wynikiBadan(lab, ids.a);
  expect(first).toMatchObject([{patientId:ids.a, labResult:{testKey:'tsh',valueNum:6.8}}]);
  expect(first[0].labResult.range).toMatchObject({
    status:'recorded', binding:{testKey:'tsh', valueNum:6.8, clinicalDateISO:first[0].clinicalDateISO},
  });
  await panel(page, 'notatki');
  await panel(page, 'lab');
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgDone')).toBeVisible();
  const after = await wynikiBadan(lab, ids.a);
  expect(after.filter(note => note.labResult.testKey === 'tsh')).toEqual(first);
  expect(after.map(note => note.labResult.testKey).sort()).toEqual(['ft3','ft4','tsh']);
  expect(await wynikiBadan(lab, ids.b)).toEqual([]);
});

test('Zmiana identyfikatora przy tych samych danych opisowych czyści pomiar każdego badania i jego atrybuty', async ({ page }) => {
  const a = await otworzSejf(page, '/przelicznik-jednostek.html');
  const b = await page.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Fikcyjna Badaniowa', user: { name: 'Fikcyjna Badaniowa', sex: 'F', age: 12, ageMonths: 3, height: 159, weight: 43 },
  }, { dedup: false })).patientId);
  expect(b).not.toBe(a);
  await wczytajPacjenta(page, a);
  const analytes = await page.evaluate(() => window.LabUnitConverter.list().map(item => item.id));
  expect(analytes).toContain('tsh');
  for (const [index, id] of analytes.entries()) {
    await page.evaluate(key => window.VildaLabConverterRuntime.openSingle(key), id);
    expect(await page.evaluate(() => window.VildaLabConverterRuntime.getSubstanceId())).toBe(id);
    if (id === 'cortisol') {
      await page.locator('#labMeasTimePills [data-value="evening"]').click();
      await page.locator('#labMeasTimePills [data-value="dst"]').click();
    }
    if (id === 'oh17_progesterone') await page.locator('#labMeasMethod').selectOption('lcms');
    await page.locator('#labValue').fill('1,23');
    await expect(page.locator('#labValue')).toHaveValue('1,23');
    await wczytajPacjenta(page, index % 2 ? a : b);
    await expect(page.locator('#labValue'), id).toHaveValue('');
    if (id === 'cortisol') {
      await expect(page.locator('#labMeasTime')).toHaveValue('');
      await expect(page.locator('#labMeasProtocol')).toHaveValue('');
      await expect(page.locator('#labMeasTimePills [data-value="dst"]')).not.toHaveClass(/is-active/);
    }
    if (id === 'oh17_progesterone') await expect(page.locator('#labMeasMethod')).toHaveValue('immunoassay_pl');
  }
});

test('Pakiet wstrzymuje zapis po zmianie osoby jeszcze przed zdarzeniem wczytania pacjenta', async ({ page }) => {
  const a = await otworzSejf(page, '/przelicznik-jednostek.html');
  const b = await page.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Fikcyjna Druga', user: { name: 'Fikcyjna Druga', sex: 'F', age: 12, ageMonths: 3 },
  }, { dedup: false })).patientId);
  await wczytajPacjenta(page, a);
  await page.locator('#labModePackage').click();
  await page.locator('#labPkgValue-tsh').fill('6,13');
  await page.locator('#labPkgComment').fill('Tylko w karcie A');
  await expect(page.locator('#labPkgSave')).toBeEnabled();

  // Wyprzedzamy odświeżenie formularza. Zmienna okna ma jeszcze stare ID.
  await page.evaluate(({ a, b }) => {
    window._vildaCurrentPatientId = a;
    sessionStorage.setItem('vildaCurrentPatientId', b);
    document.querySelector('#labPkgSave').click();
  }, { a, b });
  await expect(page.locator('#labPkgValue-tsh')).toHaveValue('');
  await expect(page.locator('#labPkgComment')).toHaveValue('');
  await expect(page.locator('#labPkgSave')).toBeDisabled();
  expect(await wynikiBadan(page, a)).toEqual([]);
  expect(await wynikiBadan(page, b)).toEqual([]);

  await wczytajPacjenta(page, b, { name: 'Fikcyjna Druga', sex: 'F', age: 12, ageMonths: 3 });
  await page.locator('#labPkgValue-tsh').fill('2,71');
  await page.locator('#labPkgSave').click();
  await expect(page.locator('#labPkgDone')).toBeVisible();
  expect(await wynikiBadan(page, a)).toEqual([]);
  expect(await wynikiBadan(page, b)).toMatchObject([
    { patientId: b, labResult: { testKey: 'tsh', valueNum: 2.71 } },
  ]);
});
