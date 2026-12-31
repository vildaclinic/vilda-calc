import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { wybierzZakladkeKarty, czekajNaHistorie } from '../support/karta-czekanie.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';
import { restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';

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

async function olderVisit(frame, linked, {ageMonths = 133, height = 146, basic = {}} = {}) {
  const old = fictionalPatient({sex:'F',firstName:'Testowa',age:11,height:148,weight:39});
  Object.assign(old.user,{dobISO:'2015-08-07',measuredAtISO:'2026-12-17',ageMonths:4});
  const point = {ageMonths,ageYears:ageMonths/12,height,weight:38};
  if (linked) point.uid = 'm-existing-unique';
  old.advanced.data.measurements = [{...point,arrowComment:'Fikcyjny wpis'}];
  old.growthBasic = {data:{measurements:[{...point,...basic}]}};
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

// P-ZGODNA-KOPIA. Zgłoszenie właściciela z 24.12.2026: sześć pytań o pomiary, które w obu tabelach są takie same.
// Układ jak w zgłoszeniu, liczby zmyślone.
const SERIES = [[80,114,20,5],[104,125,25,7],[126,134,31,9],[150,148,40,11.5],[172,160,48,13.5],[198,167,56,15.5]];
// Dzień badania zgodny z datą urodzenia 10.06.2009 i wiekiem w pełnych miesiącach.
const day = ageMonths => `${2009 + Math.floor((ageMonths + 5) / 12)}-${String((ageMonths + 5) % 12 + 1).padStart(2,'0')}-17`;
async function reportedVisit(frame, dated = false) {
  const old = fictionalPatient({sex:'M',firstName:'Tadeusz',age:17,height:169,weight:58});
  Object.assign(old.user,{dobISO:'2009-06-10',measuredAtISO:'2026-12-17',ageMonths:6});
  old.advanced.data.measurements = SERIES.map(([ageMonths,height,weight,boneAgeYears]) => ({ageMonths,ageYears:ageMonths/12,height,weight,boneAgeYears,
    ...(dated && {dateISO:day(ageMonths)})}));
  old.growthBasic = {data:{measurements:SERIES.map(([ageMonths,height,weight]) => ({ageMonths,ageYears:ageMonths/12,height,weight}))}};
  return frame.evaluate(async payload => {
    const mode = window.VildaGrowthMode;
    try {
      delete window.VildaGrowthMode;
      payload.visit = window.VildaVisitContext.create({clinicalDateISO:'2026-12-17'});
      return (await window.VildaVault.savePatient(payload,{dedup:false})).patientId;
    } finally { window.VildaGrowthMode = mode; }
  },old);
}
const series = payload => rows(payload).map(r => [r.ageMonths,r.height,r.weight,r.boneAgeYears]);
const pendingReview = (frame,id) => frame.evaluate(pid => [window.VildaGrowthHistory.pending(),
  window.VildaHomeEncounter.growthReviewPending(pid),window.advancedGrowthData?.growthVelocity ?? null],id);

for (const dated of [false,true]) test(`Zgłoszona historia sześciu takich samych pomiarów${dated ? ', dzień badania tylko w PRO' : ''}. Bez pytań, z tempem wzrastania i z kompletem po korekcie`, async ({page}) => {
  const frame = await account(page);
  const id = await reportedVisit(frame,dated);
  const days = SERIES.map(([ageMonths]) => dated ? day(ageMonths) : undefined);
  await openPatientOverview(frame,id);
  const before = await stored(frame,id);
  expect(before).not.toHaveProperty('growthHistoryReviewRequired');
  expect(before).not.toHaveProperty('growthBasic');
  expect(series(before)).toEqual(SERIES);
  expect(rows(before).map(r => r.dateISO)).toEqual(days);
  await expect(frame.locator('#vhomeGabinetHeader [data-review-growth]')).toBeHidden();
  // 167 cm rok przed wizytą, 169 cm na wizycie.
  await expect(velocity(frame)).toContainText('2,0 cm/rok');
  await openVisitAnalysis(frame,'restore');
  // Z dniami: 2 cm w 365 dni, w przeliczeniu na rok 365,25 dnia.
  await expect.poll(() => pendingReview(frame,id)).toEqual([false,false,expect.closeTo(dated ? 2 * 365.25 / 365 : 2,8)]);
  await expect(frame.locator('#gbGrowthReview')).toHaveCount(0);
  const table = await otworzPomiaryWzrostu(frame);
  await expect(table.locator('[data-growth-history-field="4"]')).toHaveCount(SERIES.length);
  await button(table,'Anuluj').click();
  await expect(table).toBeHidden();
  expect(await stored(frame,id)).toEqual(before);
  // Pierwsza korekta zapisuje się bez rozstrzygania i odkłada oryginał do archiwum.
  await frame.locator('#weight').evaluate(field => {
    field.value = '58.5';
    for (const type of ['input','change']) field.dispatchEvent(new Event(type,{bubbles:true}));
  });
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  const corrected = await saveVisit(page,frame,id);
  expect(corrected.payload.user.weight).toBe(58.5);
  const after = await stored(frame,id);
  expect(series(after)).toEqual(SERIES);
  expect(rows(after).map(r => [r.uid,r.dateISO])).toEqual(rows(before).map((r,k) => [r.uid,days[k]]));
  const archive = await frame.evaluate(async pid => (await window.VildaVault.exportSyncPayload()).patients
    .find(p => p.patientId === pid).snapshots[0].payload._visitCorrection.growth.originals,id);
  expect(archive).toHaveLength(1);
  expect(archive[0]).toMatchObject({choices:null,original:{growthBasic:{data:{measurements:SERIES.map(([ageMonths]) => ({ageMonths}))}}}});
  await checkIsolation(frame);
});

test.describe('Aktualizacja aplikacji, gdy wizyta z dawnym pytaniem jest otwarta', () => {
  test.use({serviceWorkers:'block'});
  for (const changed of [false,true]) test(changed ? 'Niezapisana zmiana. Przycisk zostaje, a formularz nie jest nadpisany' :
    'Jedno kliknięcie „Sprawdź pomiary” wznawia obliczenia bez pytań', async ({page}) => {
    const file = url => url.pathname.endsWith('/vilda_vault.js');
    const previous = restoreMatchingCopyVaultBaseline(
      restoreMeasurementAgeDayVaultBaseline(restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
        restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(readFileSync(new URL('../../vilda_vault.js',import.meta.url),'utf8'))))))))))));
    await page.route(file, route => route.fulfill({contentType:'text/javascript; charset=utf-8',body:previous}));
    const frame = await account(page);
    const id = await reportedVisit(frame);
    await openPatientOverview(frame,id);
    await openVisitAnalysis(frame,'restore');
    await expect.poll(() => pendingReview(frame,id)).toEqual([true,true,null]);
    const height = changed ? '170' : '169', state = changed ? 'dirty' : 'saved';
    if (changed) await frame.locator('#height').evaluate((field,value) => {
      field.value = value;
      for (const type of ['input','change']) field.dispatchEvent(new Event(type,{bubbles:true}));
    },height);
    const saveState = owner => owner.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);
    await expect.poll(() => saveState(frame)).toBe(state);
    await expect.poll(() => frame.evaluate(() => String(window.VildaPersistence.readMainSession().user.height))).toBe(height);
    await page.unroute(file);
    await page.reload({waitUntil:'load'});
    const updated = await shellFrame(page);
    await readyForPatient(updated);
    expect(await stored(updated,id)).not.toHaveProperty('growthHistoryReviewRequired');
    const review = updated.locator('#vhomeGabinetHeader [data-review-growth]');
    await expect(review).toBeVisible();
    await expect.poll(() => saveState(updated)).toBe(state);
    await review.click();
    const dialog = updated.locator('#gbGrowthReview');
    if (changed) {
      await expect(dialog.getByRole('status')).toHaveText('Te pomiary nie wymagają już sprawdzenia, ale formularz zawiera zmiany. Porównaj je z zapisaną wizytą i otwórz ją ponownie.');
      await button(dialog,'Rozstrzygnę później').click();
      await expect(dialog).toHaveCount(0);
      await expect(updated.locator('#height')).toHaveValue(height);
      await expect(review).toBeVisible();
    } else {
      await expect(dialog).toHaveCount(0,{timeout:30000});
      await expect(review).toBeHidden();
      await expect.poll(() => pendingReview(updated,id)).toEqual([false,false,2]);
      await expect(updated.locator('#height')).toHaveValue(height);
    }
    expect((await stored(updated,id)).user.height).toBe(169);
    expect(series(await stored(updated,id))).toEqual(SERIES);
  });
});

test('Stary podwójny wpis o innym identyfikatorze. Odroczenie bez zapisu, jawne rozstrzygnięcie i ponowne otwarcie', async ({page}) => {
  const frame = await account(page);
  const {id,point} = await olderVisit(frame,true,{basic:{uid:'m-dawny'}});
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

// Wiek kostny ma tylko dawny zapis podstawowy. Lekarz decyduje, czy należy do pomiaru z wersji PRO.
// Rok przed wizytą 143,5 cm, na wizycie 148 cm: 4,5 cm/rok Karta oznacza „do oceny” dopiero przy wieku kostnym 9,5.
const ADD_BONE_AGE = 'To jeden pomiar. Dodaj wiek kostny do wersji PRO';
const WITHOUT_BONE_AGE = 'Zachowaj tę wersję PRO bez wieku kostnego';
const yearAgo = basic => ({ageMonths:124,height:143.5,basic:{boneAgeYears:9.5,...basic}});
const boneAges = payload => rows(payload).map(r => [r.height,r.boneAgeYears ?? null]);
const velocity = frame => frame.locator('#vhomePatientOverview .vilda-patient-stat').filter({hasText:'Tempo wzrastania'});
async function openReview(frame) {
  await openVisitAnalysis(frame,'restore');
  await button(frame.locator('#vhomeGabinetHeader'),'Sprawdź pomiary').click();
  const dialog = frame.getByRole('dialog',{name:'Sprawdź wcześniejsze pomiary',exact:true});
  await expect(dialog.locator('label')).toHaveText([ADD_BONE_AGE,WITHOUT_BONE_AGE,'To dwa pomiary'],{timeout:15000});
  return dialog;
}
async function answerReview(frame, id, dialog, answer) {
  await dialog.getByRole('radio',{name:answer,exact:true}).check();
  await button(dialog,'Zatwierdź pomiary').click();
  await expect(dialog).toHaveCount(0,{timeout:45000});
  await expect(frame.locator('[data-review-growth]')).toBeHidden();
  const payload = await stored(frame,id);
  expect(payload).not.toHaveProperty('growthHistoryReviewRequired');
  return payload;
}

test('Wiek kostny tylko w starym zapisie. Lekarz dodaje go do tego samego pomiaru, a Karta i „Dane i pomiary” go pokazują', async ({page}) => {
  const frame = await account(page);
  const {id,point} = await olderVisit(frame,false,yearAgo());
  expect(boneAges(await stored(frame,id))).toEqual([[143.5,null]]);
  const dialog = await openReview(frame);
  await expect(dialog.locator('fieldset p')).toHaveText([
    'Dawny zapis podstawowy · Bez daty · 10 lat 4 mies. · 143,5 cm · 38 kg · Wiek kostny (lata) 9,5',
    'PRO · Bez daty · 10 lat 4 mies. · 143,5 cm · 38 kg']);
  const wide = page.viewportSize();
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    // Na telefonie długie odpowiedzi zawijają się w oknie. Zwraca treść elementów uciętych albo wystających poza okno lub ekran.
    await expect.poll(() => dialog.evaluate((el,screen) => {
      const {left,right} = el.getBoundingClientRect();
      return [el,...el.querySelectorAll('legend,p,label,label span,button')].filter(x => {
        const box = x.getBoundingClientRect();
        return x.scrollWidth > x.clientWidth || box.left < Math.max(left,0) || box.right > Math.min(right,screen);
      }).map(x => x.textContent);
    },width)).toEqual([]);
  }
  // Na wąskim telefonie dolny pasek nie zasłania zatwierdzenia, a nagłówek nie zachodzi na pierwszą linię.
  for (const [width,height] of [[320,568],[360,740],[375,667]]) {
    await page.setViewportSize({width,height});
    await dialog.getByRole('radio',{name:ADD_BONE_AGE,exact:true}).check();
    const confirm = button(dialog,'Zatwierdź pomiary');
    await confirm.scrollIntoViewIfNeeded();
    await confirm.click({trial:true,timeout:10000});
    expect(await dialog.evaluate(el => el.querySelector('legend').getBoundingClientRect().bottom <=
      el.querySelector('fieldset p').getBoundingClientRect().top + 1)).toBe(true);
  }
  await page.setViewportSize(wide);

  const resolved = await answerReview(frame,id,dialog,ADD_BONE_AGE);
  expect(rows(resolved)).toEqual([expect.objectContaining({...point,boneAgeYears:9.5,
    uid:expect.stringMatching(/^m-/),arrowComment:'Fikcyjny wpis'})]);
  await checkIsolation(frame);
  const verify = async owner => {
    await openPatientOverview(owner,id);
    await expect(velocity(owner)).toHaveText(/4,5 cm\/rok.*do oceny/);
    await openVisitAnalysis(owner,'restore');
    const table = await otworzPomiaryWzrostu(owner);
    await expect(table.locator('[data-growth-history-field="2"]')).toHaveValue('143.5');
    await expect(table.locator('[data-growth-history-field="4"]')).toHaveValue('9.5');
    await button(table,'Anuluj').click();
    await expect(table).toBeHidden();
    await expect(owner.locator('[data-review-growth]')).toBeHidden();
    expect(rows(await stored(owner,id))).toEqual(rows(resolved));
  };
  await verify(frame);
  await page.reload({waitUntil:'load'});
  const reloaded = await shellFrame(page);
  await readyForPatient(reloaded);
  await verify(reloaded);
});

test('Wiek kostny tylko w starym zapisie o innym wzroście. „Bez wieku kostnego” i „To dwa pomiary” zapisują dokładnie to, co wybrano', async ({page}) => {
  const frame = await account(page);
  for (const [answer,expected] of [[WITHOUT_BONE_AGE,[[143.5,null]]],['To dwa pomiary',[[143.5,null],[143,9.5]]]]) {
    const {id} = await olderVisit(frame,false,yearAgo({height:143}));
    const resolved = await answerReview(frame,id,await openReview(frame),answer);
    expect(boneAges(resolved)).toEqual(expected);
    if (answer !== WITHOUT_BONE_AGE) continue;
    await openPatientOverview(frame,id);
    await expect(velocity(frame)).toContainText('4,5 cm/rok');
    await expect(velocity(frame)).not.toContainText('do oceny');
  }
});
