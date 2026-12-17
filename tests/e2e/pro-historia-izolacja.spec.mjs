import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { wybierzZakladkeKarty, czekajNaHistorie } from '../support/karta-czekanie.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

test.setTimeout(150_000);
test.beforeEach(async ({page}) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});
const button = (root,name) => root.getByRole('button',{name,exact:true});
const account = page => createFictionalAccount(page,{shell:true,waitForAccountReadyBeforeReload:true});
const labs = (frame,id) => frame.evaluate(async pid =>
  (await window.VildaVault.listPatientNotesForPatient(pid)).filter(n => n.labResult)
    .map(n => [n.clinicalDateISO,n.labResult.testKey,n.labResult]).sort(),id);
const stored = (frame,id) => frame.evaluate(async pid =>
  (await window.VildaVault.getPatient(pid)).snapshots[0].payload,id);
const rows = payload => payload.advanced?.data?.measurements || [];
const checkIsolation = async frame => {
  const result = await frame.evaluate(() => ({
    pro:window.VildaGrowthMode.pro(),
    loaded:typeof window.calculateBasicGrowth !== 'undefined' || !!document.querySelector('#basicGrowthMeasurements,script[src*="growth-basic-module"]'),
    form:window.VildaDataImportExport.captureCurrentUserDataReadOnly(),
    session:window.VildaPersistence.readMainSession()
  }));
  expect(result.pro).toBe(true);
  expect(result.loaded).toBe(false);
  for (const payload of [result.form,result.session]) {
    expect(payload).toBeTruthy();
    expect(JSON.stringify(payload)).not.toMatch(/growthBasic|basicGrowth|growthCalculations/i);
  }
};

test('Jeden ręczny pomiar bez daty i bez bieżącej antropometrii. Dwa pobrania, edycja i usunięcie tylko tego pomiaru', async ({page}) => {
  const frame = await account(page);
  await frame.locator('#vhomeGabinetStart [data-entry="new"]').click();
  const form = frame.locator('#vhomeGabinetRegistration').getByRole('form',{name:'Formularz dodawania pacjenta'});
  await form.getByLabel('Nazwisko',{exact:true}).fill('Fikcyjna');
  await form.getByLabel('Imię',{exact:true}).fill('Maria');
  await form.getByLabel('Pełna data urodzenia',{exact:true}).fill('07-08-2015');
  await expect(button(form,'Żeńska')).toHaveAttribute('aria-pressed','true');
  await button(form,'Dodaj pacjenta').click();
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header).toContainText('Maria');
  const id = await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  await openVisitAnalysis(frame,'new');
  const dialog = await otworzPomiaryWzrostu(frame);
  const row = dialog.locator('[data-growth-row]').first();
  for (const [i,value] of ['11','1','146','38'].entries()) await row.locator('[data-growth-history-field="'+i+'"]').fill(value);
  await button(dialog,'Zastosuj dane').click();
  await expect(dialog).toBeHidden();
  await checkIsolation(frame);
  await expect.poll(() => frame.evaluate(() => window.VildaSession.getPatient()?.name)).toContain('Maria');
  await page.locator('aside.sidebar-v2 a[href="przelicznik-jednostek.html"]').click();
  const lab = await shellFrame(page,'Jednostki laboratoryjne');
  await useSavedFixturePlan(lab);
  await expect.poll(() => lab.evaluate(() => window.VildaSession.getPatient()?.name)).toContain('Maria');
  await lab.locator('#labModePackage').click();
  for (const [date,tsh,ft3,ft4] of [['2026-09-11','2,5','5','15'],['2026-12-17','2,6','5,2','15,5']]) {
    await lab.locator('#labPkgDate').fill(date);
    for (const [field,value] of Object.entries({tsh,ft3,ft4})) await lab.locator('#labPkgValue-'+field).fill(value);
    await lab.locator('#labPkgSave').click();
    await expect(lab.locator('#labPkgDone')).toContainText(date.split('-').reverse().join('.'),{timeout:15000});
  }
  await lab.locator('#labPkgOpenCard').click();
  await expect(header).toBeVisible();
  await header.getByRole('tab',{name:'Przegląd',exact:true}).click();
  await wybierzZakladkeKarty(frame,'timeline');
  await czekajNaHistorie(frame);
  const saved = await stored(frame,id);
  expect(saved).not.toHaveProperty('growthBasic');
  expect(saved.user.height).toBeNull();
  expect(saved.user.weight).toBeNull();
  expect(rows(saved)).toEqual([expect.objectContaining({ageMonths:133,height:146,weight:38,uid:expect.stringMatching(/^m-/)})]);
  const baseline = await labs(frame,id);
  expect(baseline.map(([d,key]) => [d,key])).toEqual(['2026-09-11','2026-12-17'].flatMap(day => ['ft3','ft4','tsh'].map(k => [day,k])));
  const list = frame.locator('.vilda-patient-timeline-list');
  const controls = button(list,'Akcje dla pomiaru');
  const action = async name => {
    await expect(controls).toHaveCount(1);
    await controls.click();
    await button(frame.locator('.vilda-timeline-measure-menu'),name).click();
  };
  await action('Edytuj');
  const editor = frame.locator('.vilda-quick-measure-overlay');
  await expect(editor.locator('input[type=date]')).toHaveValue('');
  await editor.locator('input[type=date]').fill('2026-09-11');
  await button(editor,'Zapisz korektę').click();
  await expect(editor).toHaveCount(0);
  await expect(list).toContainText('11-09-2026');
  expect(rows(await stored(frame,id))).toEqual([expect.objectContaining({uid:rows(saved)[0].uid,dateISO:'2026-09-11',ageMonths:133})]);
  page.once('dialog',d => d.accept());
  await action('Usuń pomiar');
  await expect(controls).toHaveCount(0);
  expect(rows(await stored(frame,id))).toEqual([]);
  expect(await labs(frame,id)).toEqual(baseline);
});

async function olderVisit(frame, linked) {
  const old = fictionalPatient({sex:'F',firstName:'Testowa',age:11,height:148,weight:39});
  Object.assign(old.user,{dobISO:'2015-08-07',measuredAtISO:'2026-12-17',ageMonths:4});
  const point = {ageMonths:133,ageYears:133/12,height:146,weight:38};
  if (linked) point.uid = 'm-existing-unique';
  old.advanced.data.measurements = [{...point,arrowComment:'Fikcyjny wpis'}];
  old.growthBasic = {data:{measurements:[point]}};
  const id = await frame.evaluate(async payload => {
    // Generate a genuine encrypted pre-separation record in this ephemeral fixture.
    const mode = window.VildaGrowthMode;
    try {
      delete window.VildaGrowthMode;
      payload.visit = window.VildaVisitContext.create({clinicalDateISO:'2026-12-17'});
      return (await window.VildaVault.savePatient(payload,{dedup:false})).patientId;
    } finally { window.VildaGrowthMode = mode; }
  },old);
  await openPatientOverview(frame,id);
  return {id,point};
}

test('Poprawny wpis ze starszej wersji bez daty nie wymaga żadnej decyzji', async ({page}) => {
  const frame = await account(page);
  const {id,point} = await olderVisit(frame,true);
  const before = await stored(frame,id);
  expect(before).not.toHaveProperty('growthHistoryReviewRequired');
  expect(before).not.toHaveProperty('growthBasic');
  expect(rows(before)).toEqual([expect.objectContaining(point)]);
  await expect(frame.locator('#vhomeGabinetHeader [data-review-growth]')).toBeHidden();
  await expect(frame.locator('#gbGrowthReview')).toHaveCount(0);
  expect(await stored(frame,id)).toEqual(before);
});

test('Stary podwójny wpis. Odroczenie bez zapisu, jawne rozstrzygnięcie i ponowne otwarcie', async ({page}) => {
  const frame = await account(page);
  const {id,point} = await olderVisit(frame,false);
  const before = await stored(frame,id);
  expect(before).not.toHaveProperty('growthBasic');
  expect(before.growthHistoryReviewRequired).toBe(true);
  const review = frame.locator('#vhomeGabinetHeader [data-review-growth]');
  await expect(review).toHaveText('Edytuj i sprawdź pomiary');
  await review.click();
  const dialog = frame.locator('#gbGrowthReview');
  await expect(dialog.getByText('To jeden pomiar')).toBeVisible({timeout:15000});
  await button(dialog,'Rozstrzygnę później').click();
  expect(await stored(frame,id)).toEqual(before);
  await review.click();
  await dialog.getByLabel('To jeden pomiar').check();
  await button(dialog,'Zatwierdź pomiary').click();
  await expect(dialog).toHaveCount(0,{timeout:45000});
  await expect(review).toBeHidden();
  const resolved = await stored(frame,id);
  expect(resolved).not.toHaveProperty('growthBasic');
  expect(resolved).not.toHaveProperty('growthHistoryReviewRequired');
  expect(rows(resolved)).toEqual([expect.objectContaining({...point,uid:expect.stringMatching(/^m-/),arrowComment:'Fikcyjny wpis'})]);
  expect(resolved.visit).toEqual(before.visit);
  expect(await frame.evaluate(async pid => (await window.VildaVault.getPatientVisits(pid)).length,id)).toBe(1);
  await checkIsolation(frame);
  await page.reload({waitUntil:'load'});
  const reloaded = await shellFrame(page);
  await readyForPatient(reloaded);
  expect(await reloaded.evaluate(() => window.VildaGrowthMode.pro())).toBe(true);
  expect(rows(await stored(reloaded,id))).toEqual(rows(resolved));
  await expect(reloaded.locator('[data-review-growth]')).toBeHidden();
});
