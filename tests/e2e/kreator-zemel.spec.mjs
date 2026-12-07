import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { FICTIONAL_VAULT_PASSWORD, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openGrowthChartCreator, zemelPatient as patient } from '../support/zemel-creator.mjs';
import { kreator, kliknijDane, zapiszKomentarz, magazynWspolny, przesunRamke, nagrywajAdnotacje,
  tekstyPodgladu, tekstyEksportu, wyczyscNagranie, generujZKreatora } from '../support/kreator-wspolne-adnotacje.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';
import { wygenerujPdf, orientacja } from '../support/siatka-poziomo.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

test('Zemel: adnotacje, ręczne położenie, PDF oraz rzeczywisty zapis pacjenta i F5', async ({ page }) => {
  const id = await patient(page);
  await nagrywajAdnotacje(page);
  await openGrowthChartCreator(page);
  await expect(kreator(page)).toHaveAttribute('aria-label', /zespół Downa · Zemel 2015/);
  await expect(kreator(page).locator('[data-opt="mph"]')).toHaveCount(0);
  await expect(kreator(page).locator('[data-opt="parentsHeader"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.VildaPublicationCreator._geomStore.height)).toMatchObject({ source: 'DS', ageMin: 0, ageMax: 240 });

  await kliknijDane(page, 'height', 108, 123);
  await zapiszKomentarz(page, 'E2E-POMIAR');
  expect((await magazynWspolny(page)).shared.a108.txt).toBe('E2E-POMIAR');
  await kreator(page).getByRole('button', { name: '+ Klamra', exact: true }).click();
  await kliknijDane(page, 'height', 84, 110);
  await kliknijDane(page, 'height', 108, 123);
  await zapiszKomentarz(page, 'E2E-KLAMRA');
  expect((await magazynWspolny(page)).free.height.some(item => item.br && item.txt === 'E2E-KLAMRA')).toBe(true);

  await kreator(page).getByRole('button', { name: '+ Etykieta', exact: true }).click();
  await kliknijDane(page, 'height', 144, 130);
  await zapiszKomentarz(page, 'E2E-ZEMEL');
  const entry = (await magazynWspolny(page)).free.height.find(item => item.txt === 'E2E-ZEMEL');
  expect(entry).toMatchObject({ ageMonths: expect.any(Number), value: expect.any(Number), arrow: false });
  await przesunRamke(page, 'olaf', 'height', `f${entry.id}`);
  const stored = await magazynWspolny(page);
  expect(stored.free.height.find(item => item.id === entry.id).frame).toEqual({ ageMonths: expect.any(Number), value: expect.any(Number) });
  await wyczyscNagranie(page);
  const preview = await tekstyPodgladu(page);
  await page.screenshot({ path: test.info().outputPath('zemel-kreator-desktop-po.png') });
  await wyczyscNagranie(page);
  expect((await wygenerujPdf(page, generujZKreatora)).map(orientacja)).toEqual(['pion']);
  expect(await tekstyEksportu(page)).toEqual(preview);
  expect(await magazynWspolny(page)).toEqual(stored);
  await kreator(page).getByRole('button', { name: 'Zamknij kreator' }).click();
  const saved = await saveVisit(page, page, id);
  expect(saved.payload.chartCreator.growth).toEqual(stored);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  await readyForPatient(page);
  await openPatientOverview(page, id);
  await openVisitAnalysis(page, 'restore', saved.payload.visit.visitId);
  await openGrowthChartCreator(page);
  await expect(kreator(page)).toHaveAttribute('aria-label', /Zemel 2015/);
  expect(await magazynWspolny(page)).toEqual(stored);
  await expect(kreator(page)).toContainText('E2E-ZEMEL');
});

test('rzeczywisty checkbox DS wybiera Zemel, a po wyłączeniu przywraca Palczewską i wspólną adnotację', async ({ page }) => {
  const id = await patient(page, { source: 'PALCZEWSKA', ds: false, openForEditing: false });
  async function nowaWizytaPoZmianieKartoteki(enabled, previous) {
    await openPatientOverview(page, id);
    const header = page.locator('#vhomeGabinetHeader');
    await header.getByRole('button', { name: 'Opcje', exact: true }).click();
    await header.getByRole('button', {name: 'Edytuj pacjenta', exact: true}).click();
    await page.locator('#vePatientDownSyndrome').setChecked(enabled);
    await page.locator('.vilda-edit2').getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
    await expect(page.locator('.vilda-edit2')).toBeHidden();
    await expect.poll(() => page.evaluate(id => window.VildaVault.getPatient(id)
      .then(record => !!record.profile.data.clinical?.downSyndrome), id)).toBe(enabled);
    // An archived visit keeps the source selected when the measurements were taken.
    await expect.poll(() => page.evaluate(() => window.VildaPopulacjaPacjenta())).toBe(previous);
    await openVisitAnalysis(page, 'new');
    // The fictional chart deliberately has no DOB. Record age at this measurement.
    await page.locator('#age').fill('12');
    await page.locator('#ageMonths').fill('0');
    await page.locator('#height').fill('130');
    await page.locator('#weight').fill('35');
    await page.locator('#weight').blur();
    if (!enabled) await page.getByRole('combobox', {name: 'Siatki referencyjne', exact: true}).selectOption('PALCZEWSKA');
    await expect.poll(() => page.evaluate(() => window.VildaPopulacjaPacjenta())).toBe(enabled ? 'DS' : 'OGOLNA');
  }
  await nowaWizytaPoZmianieKartoteki(true, 'OGOLNA');
  await openGrowthChartCreator(page);
  await expect(kreator(page)).toHaveAttribute('aria-label', /Zemel 2015/);
  await kreator(page).getByRole('button', { name: '+ Strzałka', exact: true }).click();
  await kliknijDane(page, 'height', 108, 123);
  await zapiszKomentarz(page, 'E2E-STRZ');
  const annotations = await magazynWspolny(page);
  await kreator(page).getByRole('button', { name: 'Zamknij kreator' }).click();
  const saved = await saveVisit(page, page, id);
  expect(saved.payload.chartCreator.growth).toEqual(annotations);
  await nowaWizytaPoZmianieKartoteki(false, 'DS');
  await openGrowthChartCreator(page);
  await expect(kreator(page)).toHaveAttribute('aria-label', /Palczewska/);
  expect(await magazynWspolny(page)).toEqual(annotations);
  await expect(kreator(page)).toContainText('E2E-STRZ');
});

for (const age of [1, 19, 20]) {
  test(`Zemel: rzeczywisty przycisk otwiera siatkę DS dla wieku ${age} lat`, async ({ page }) => {
    await patient(page, { age });
    await openGrowthChartCreator(page);
    await expect(kreator(page)).toHaveAttribute('aria-label', /Zemel 2015/);
    expect(await page.evaluate(() => window.VildaPublicationCreator._geomStore.height)).toMatchObject({ ageMin: 0, ageMax: 240, source: 'DS' });
  });
}

test('zmiana pacjenta porzuca niedokończoną etykietę DS bez zmiany adnotacji kolejnej osoby', async ({ page }) => {
  await patient(page);
  await openGrowthChartCreator(page);
  await kreator(page).getByRole('button', { name: '+ Etykieta', exact: true }).click();
  await kliknijDane(page, 'height', 144, 130);
  await expect(page.getByLabel('Treść komentarza')).toBeVisible();
  const fresh = (await magazynWspolny(page)).free.height.at(-1);
  const other = fictionalPatient({ firstName: 'InnaOsoba', note: 'E2E-INNY' });
  other.chartCreator.growth.free.height[0].id = fresh.id;
  const id = await page.evaluate(async record => (await window.VildaVault.savePatient(record, { dedup: false })).patientId, other);
  // A native creator occupies the document. The shell can still delegate a
  // different patient's open request; a pointer cannot click the sidebar behind it.
  const opening = page.evaluate(id => window.VildaHomeGabinet.openPatient(id, {intent: 'browse'}), id);
  const guard = page.locator('.vug-backdrop');
  await page.waitForFunction(() => document.querySelector('.vug-backdrop')?.getClientRects().length ||
    !document.querySelector('#vilda-pub-creator-overlay'));
  if (await guard.isVisible()) await guard.getByRole('button', {name: /^Odrzuć/}).click();
  expect(await opening).toBe(true);
  await expect(kreator(page)).toHaveCount(0);
  expect((await magazynWspolny(page)).free.height).toEqual(other.chartCreator.growth.free.height);
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload.chartCreator.growth.free.height, id))
    .toEqual(other.chartCreator.growth.free.height);
});

test('poza 240 miesiącami DS nie przechodzi do zastępczej siatki populacji ogólnej', async ({ page }) => {
  await patient(page, { age: 20 });
  await page.locator('#ageMonths').fill('1');
  await page.locator('#ageMonths').blur();
  await expect(page.locator('#openChartCreatorBtn')).toBeHidden();
  const messages = [];
  page.once('dialog', async dialog => { messages.push(dialog.message()); await dialog.dismiss(); });
  await page.evaluate(() => window.VildaPublicationCreator.open({ context: 'olaf' }));
  expect(messages).toEqual([expect.stringContaining('0–20 lat')]);
  await expect(kreator(page)).toHaveCount(0);
});

test('przejęcie sesji ramki DS → DS bez patient-loaded zamyka stary edytor i nie usuwa etykiety nowej osoby', async ({ page }) => {
  await patient(page);
  await openGrowthChartCreator(page);
  await kreator(page).getByRole('button', { name: '+ Etykieta', exact: true }).click();
  await kliknijDane(page, 'height', 144, 130);
  const fresh = (await magazynWspolny(page)).free.height.at(-1);
  const other = fictionalPatient({ firstName: 'DrugaOsobaDS', note: 'E2E-DRUGA-DS' });
  other.clinical = { downSyndrome: true };
  other.chartCreator.growth.free.height[0].id = fresh.id;
  const id = await page.evaluate(async record => (await window.VildaVault.savePatient(record, { dedup: false })).patientId, other);
  const result = await page.evaluate(({ id, record }) => {
    // The retained frame's production restore boundary does not emit
    // patient-loaded. The real source adapter must read this other vault card.
    window.__zemelPatientLoads = 0;
    document.addEventListener('vilda:patient-loaded', () => { window.__zemelPatientLoads++; });
    sessionStorage.setItem('vildaCurrentPatientId', id);
    window._vildaCurrentPatientId = id;
    const applied = window.applyLoadedData(record, { isSessionRestore: true });
    document.dispatchEvent(new CustomEvent('vilda:persist-restored'));
    return applied;
  }, { id, record: other });
  expect(result).toBe(true);
  expect(await page.evaluate(() => window.__zemelPatientLoads)).toBe(0);
  await expect(kreator(page)).toHaveCount(0);
  expect((await magazynWspolny(page)).free.height).toEqual(other.chartCreator.growth.free.height);
});
