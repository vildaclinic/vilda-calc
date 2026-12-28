import { expect, test } from '@playwright/test';
import { choosePatient, createWorkspacePatient } from '../support/gabinet-patient-fixture.mjs';
import { shellFrame, useSavedFixturePlan, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { otworzPrzelicznik, wybierzBadanie } from '../support/lab-historia-dane.mjs';

// LAB-PAMIEC (zgłoszenie właściciela z 2026-12-28): Jednostki lab. nie przenoszą starych danych do następnego
// wyniku. (1) ręczna korekta wieku znika z końcem wizyty, (2) wpisana nazwa badania to zawsze badanie, którego
// jednostki i klucz idą do karty, (3) bez daty badania nie ma zapisu. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

const wynik = page => page.evaluate(() => window.VildaLabPinResult && document.getElementById('labPinRow')?.classList.contains('is-on'));


test('nazwa wpisana bez wyboru z listy: wynik zapisuje się w jednostkach i pod kluczem tego badania', async ({ page }) => {
  const { patientId } = await otworzPrzelicznik(page, { badanie: 'amh', szukaj: 'AMH', wartosc: '3' });
  const jednostkiAmh = await page.locator('#labUnit option').allTextContents();
  await page.locator('#labSubstance').fill('inhibina b');
  // Od razu do wartości, bez kliknięcia listy i bez Entera.
  await page.locator('#labValue').click();
  await expect(page.locator('#labSubstance')).toHaveValue('Inhibina B');
  await expect(page.locator('#labSubstanceDropdown')).toBeHidden();
  await expect(page.locator('#labValue')).toHaveValue('');
  expect(await page.locator('#labUnit option').allTextContents()).not.toEqual(jednostkiAmh);
  await page.locator('#labUnit').selectOption('pg/mL');
  await page.locator('#labValue').fill('60');
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const note = await page.evaluate(async pid => (await window.VildaVault.listPatientNotesForPatient(pid)).find(n => n.labResult?.testKey === 'inhibin_b'), patientId);
  expect(note.labResult).toMatchObject({ test: 'Inhibina B', value: '60', unit: 'pg/mL' });
  expect(note.body).not.toContain('pmol/L');
});

test('nazwa pasująca do kilku badań albo nieznana: badanie niewybrane, wyniku nie da się przypiąć', async ({ page }) => {
  await otworzPrzelicznik(page, { badanie: 'amh', szukaj: 'AMH', wartosc: '3' });
  await expect.poll(() => wynik(page)).toBe(true);
  await page.locator('#labSubstance').fill('testosteron');
  // Już w trakcie pisania wynik AMH nie nosi cudzej nazwy.
  expect(await page.evaluate(() => !!window.VildaLabConverterRuntime.captureMeasurement(sessionStorage.getItem('vildaCurrentPatientId')))).toBe(false);
  await page.keyboard.press('Tab');
  await expect(page.locator('#labSubstanceHint')).toContainText('Nie wybrano badania');
  await page.locator('#labValue').fill('5');
  await expect.poll(() => wynik(page)).toBe(false);
  await page.locator('#labSubstance').fill('nieistniejące');
  await page.locator('#labValue').click();
  await expect(page.locator('#labSubstanceHint')).toContainText('Nie znaleziono');
  // Zwykły wybór z listy działa jak dotąd.
  await wybierzBadanie(page, 'tsh', 'TSH');
  await page.locator('#labValue').fill('2');
  await expect.poll(() => wynik(page)).toBe(true);
});

test('fragment nazwy nie wybiera podobnego hormonu, inny zapis pełnej nazwy wybiera właściwy', async ({ page }) => {
  await otworzPrzelicznik(page, { badanie: 'amh', szukaj: 'AMH', wartosc: '3' });
  const nazwa = page.locator('#labSubstance');
  for (const wpis of ['11-deoksykortykosteron', 'DOC', 'ast', 'hb', 'inhib']) {
    await wybierzBadanie(page, 'amh', 'AMH');
    await nazwa.fill(wpis);
    await page.keyboard.press('Tab');
    await expect(nazwa).toHaveValue(wpis);
    await page.locator('#labValue').fill('5');
    await expect.poll(() => wynik(page)).toBe(false);
  }
  for (const [wpis, pelna] of [['17-OH progesteron', '17-OH-progesteron (17-OHP)'], ['estradiol', 'Estradiol (E2)'], ['inhibina  b', 'Inhibina B']]) {
    await nazwa.fill(wpis);
    await page.keyboard.press('Tab');
    await expect(nazwa).toHaveValue(pelna);
  }
});

test('kliknięcie „Wyczyść” zaraz po wpisaniu nazwy działa za pierwszym razem', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await otworzPrzelicznik(page, { badanie: 'amh', szukaj: 'AMH', wartosc: '3' });
  await page.locator('#labSubstance').fill('inhibina b');
  await page.keyboard.press('Escape');
  const przycisk = page.locator('#labClearBtn');
  await przycisk.scrollIntoViewIfNeeded();
  const pole = await przycisk.boundingBox();
  await page.mouse.move(pole.x + pole.width / 2, pole.y + pole.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.up();
  await expect(page.locator('#labSubstance')).toHaveValue('');
});

test('pusta data badania: okno prosi o datę i nic nie zapisuje', async ({ page }) => {
  const { patientId } = await otworzPrzelicznik(page, { badanie: 'tsh', szukaj: 'TSH', wartosc: '2,2' });
  const ile = () => page.evaluate(async pid => (await window.VildaVault.listPatientNotesForPatient(pid)).length, patientId);
  const przed = await ile();
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinDate').fill('');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinErr')).toHaveText('Podaj datę badania.');
  await expect(page.locator('#labPinDate')).toBeFocused();
  expect(await ile()).toBe(przed);
  await page.locator('#labPinDate').fill('2026-02-03');
  await expect(page.locator('#labPinErr')).toHaveText('');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  expect(await ile()).toBe(przed + 1);
});

async function gabinet(page, dane) {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const { frame } = await createWorkspacePatient(page, fictionalPatient(dane), { shell: true });
  await choosePatient(frame, dane.firstName);
  await openVisitAnalysis(frame, 'restore');
  const doStartu = async () => {
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  };
  return {
    doStartu,
    doLab: async () => {
      await (await visibleChromeMenu(page)).locator('a[href="przelicznik-jednostek.html"]').click();
      await expect(page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]')).toBeVisible();
      const lab = await shellFrame(page, 'Jednostki laboratoryjne');
      await useSavedFixturePlan(lab);
      return lab;
    },
    otworzPonownie: async () => {
      await doStartu();
      const przed = await page.evaluate(() => window.VildaShell.getVisitEpoch());
      await runCardAction(frame, 'finish');
      // Zakończenie zapisuje i przerysowuje kartę; na obciążonej maszynie CI trwa to dłużej niż domyślne 5 s.
      await expect.poll(() => page.evaluate(() => window.VildaShell.getVisitEpoch()), { timeout: 45_000 }).toBeGreaterThan(przed);
      await openVisitAnalysis(frame, 'restore');
    },
  };
}

test('ręczna korekta wieku trwa w otwartej wizycie, a znika po jej zakończeniu i ponownym otwarciu', async ({ page }) => {
  const { doStartu, doLab, otworzPonownie } = await gabinet(page, { firstName: 'Pamięć' });
  let lab = await doLab();
  await wybierzBadanie(lab, 'tsh', 'TSH');
  if (!await lab.locator('#labPatientOverride').isVisible()) await lab.locator('#labPatientToggle').click();
  await lab.locator('#labOverrideAge').fill('2');
  // Przejście na Start i z powrotem w tej samej wizycie niczego nie kasuje.
  await doStartu();
  lab = await doLab();
  await expect(lab.locator('#labOverrideAge')).toHaveValue('2');
  await otworzPonownie();
  lab = await doLab();
  await expect(lab.locator('#labOverrideAge')).toHaveValue('', { timeout: 15_000 });
});

test('pakiet: wybór „Cykl / menopauza” nie przechodzi do następnej wizyty', async ({ page }) => {
  const { doStartu, doLab, otworzPonownie } = await gabinet(page, { firstName: 'Cykla', sex: 'F', age: 30, height: 165, weight: 60 });
  let lab = await doLab();
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgNew').click();
  await lab.locator('#labPkgCreatorName').fill('Fikcyjny pakiet');
  await lab.locator('#labPkgCreatorSearch').fill('lh');
  await lab.locator('#labPkgCreatorOpt-lh').check();
  await lab.locator('#labPkgCreatorSave').click();
  const cykl = lab.locator('#labPkgPuberty .lab-pkg-cycle-field select');
  await cykl.selectOption('ovulation');
  await doStartu();
  lab = await doLab();
  await expect(cykl).toHaveValue('ovulation');
  await otworzPonownie();
  await doLab();
  // Pakiet po zmianie wizyty prosi o wyczyszczenie; dotąd wybór cyklu przetrwał także je.
  await lab.getByRole('button', { name: 'Wyczyść pakiet' }).click();
  await expect(cykl).toHaveValue('unknown', { timeout: 15_000 });
});
