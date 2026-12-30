import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-WIEK-PO-ZMIANIE-DATY: poprawiana wizyta, DocPro w powłoce, F5 i porównanie. Wszystkie osoby są fikcyjne.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 30_000,
  ...(process.env.WIEK_ZRZUTY && { deviceScaleFactor: 2 }) });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => window.VildaFileExport?.setAutoBackupEnabled?.(false), { once: true }));
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  page.on('dialog', dialog => dialog.accept());
});
const ZRZUTY = process.env.WIEK_ZRZUTY;
const zrzut = async (page, nazwa) => { if (ZRZUTY) { await page.waitForTimeout(400); await page.screenshot({ path: `${ZRZUTY}/${nazwa}.png` }); } };

const UID = 'm-00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const osoba = (user, zmiany) => {
  const p = fictionalPatient({ firstName: 'Bazowy', age: 11, height: 140, weight: 40 });
  delete p.chartCreator; delete p.zscore.x; delete p.user.dobISO;
  Object.assign(p.user, { age: 10, ageMonths: 6, measuredAtISO: '2025-12-15' }, user);
  p.advanced.data.currentAgeMonths = 126;
  p.advanced.data.measurements = [{ ageMonths: 114, height: 134, weight: 35, dateISO: '2024-12-15', uid: UID }];
  return Object.assign(p, zmiany);
};
const pomiary = f => f.evaluate(() => {
  const wiersze = (sel, pola) => [...document.querySelectorAll(sel)].filter(r => r.dataset.locked !== 'true')
    .map(r => pola.map(p => r.querySelector(p)?.value)).filter(p => p[2]).map(p => `${p[0]};${p[1]} ${p[2]}`).sort();
  return { wiek: document.getElementById('age').value + ';' + document.getElementById('ageMonths').value,
    wzrastanie: wiersze('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height']),
    spozycie: wiersze('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht']) };
});
const kcal = f => f.evaluate(() => window.intakeEstimatedKcalPerDay == null ? null : Math.round(window.intakeEstimatedKcalPerDay));
const tempo = f => f.evaluate(() => Math.round(window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.data.growthVelocity * 10) / 10);
const wizyty = (f, id) => f.evaluate(async i => (await window.VildaVault.getPatientVisits(i)).map(r => r.payload), id);
const stanWizyty = (f, id) => f.evaluate(i => { const v = window.VildaHomeEncounter.state(i); return v.busy ? 'zajęta' : v.mode; }, id);
async function wpisz(f, pola) {
  for (const [id, tekst] of Object.entries(pola)) { await f.locator('#' + id).fill(tekst); await f.locator('#' + id).press('Tab'); }
  await f.waitForTimeout(1500);
}
async function zakoncz(f, id) {
  await runCardAction(f, 'finish');
  await expect.poll(() => stanWizyty(f, id), { timeout: 60_000 }).toBe('browse');
}
const info = f => f.locator('[data-dob-measurements="info"]');
const uwaga = f => f.locator('[data-dob-measurements="check"]');
const tekstInfo = (data, ile) => `Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia ${data}. Liczba pomiarów: ${ile}. Sprawdź wyniki.`;

async function otworzDocPro(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return docpro;
}
const doStartu = async page => (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();

test('„Edytuj wizytę”: pierwsza data przelicza historię i wizytę zapisaną bez daty', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { age: '11', ageMonths: '6', height: '146', weight: '46' });
  await zakoncz(f, ids.a);
  const zapis = (await wizyty(f, ids.a)).find(w => w.user.height === 146);
  expect(zapis.user).toMatchObject({ age: 11, ageMonths: 6 });
  expect([zapis.user.dobISO, zapis.user.measuredAtISO]).toEqual([undefined, undefined]);

  await runCardAction(f, 'edit');
  await expect.poll(() => stanWizyty(f, ids.a), { timeout: 60_000 }).toBe('edit');
  await openVisitAnalysis(f, 'restore');
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(() => pomiary(f)).toMatchObject({ wiek: '12;6', wzrastanie: ['10;6 134', '11;6 140'] });
  expect(await tempo(f)).toBe(6);
  await zakoncz(f, ids.a);
  const po = (await wizyty(f, ids.a)).find(w => w.user.height === 146);
  expect(po.user).toMatchObject({ dobISO: '2014-06-15', age: 12, ageMonths: 6 });
  expect(po.advanced.data.measurements.map(m => m.ageMonths).sort()).toEqual([126, 138]);
});

test('DocPro w powłoce: data przelicza także spożycie na Starcie, a wizytę można zakończyć', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await wpisz(start, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  await expect.poll(() => kcal(start)).toBe(2266);
  const docpro = await otworzDocPro(page);
  await wpisz(docpro, { dobInput: '15-06-2014' });
  await expect(info(docpro)).toHaveText(tekstInfo('15-06-2014', 2));

  await doStartu(page);
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeHidden();
  await start.waitForTimeout(2500);
  const nowe = ['10;6 134', '11;6 140'];
  await expect.poll(() => pomiary(start)).toEqual({ wiek: '12;6', wzrastanie: nowe, spozycie: nowe });
  await expect.poll(() => kcal(start)).toBe(2308);
  await expect(info(start)).toHaveText(tekstInfo('15-06-2014', 2));

  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await readyForPatient(docpro);
  await finishDocProVisit(docpro);
  await expect.poll(() => stanWizyty(start, ids.a), { timeout: 60_000 }).toBe('browse');
  const zapis = (await wizyty(start, ids.a)).find(w => w.user.height === 146);
  expect(zapis.advanced.data.measurements.map(m => m.ageMonths).sort()).toEqual([126, 138]);
  expect(zapis.intake.history.map(m => m.ageMonths).sort()).toEqual([126, 138, 150]);
});

test('DocPro w powłoce: punkty leczenia i zakończenie bez powrotu na Start; F5 w DocPro zachowuje wiek w obu historiach', async ({ page }) => {
  const punkty = { ghTherapyPoints: [{ id: 'g1', type: 'start', ageYears: 9, ageMonths: 10, height: 136, weight: 36, dose: 1, doseUnit: 'mg', dateISO: '2025-04-20' }],
    obesityTherapyPoints: [{ id: 'o1', type: 'start', ageYears: 9, ageMonths: 6, weight: 35, height: 134, bmi: 19.5, dateISO: '2024-12-15', drug: '', substance: '', dose: '' }],
    bisphosTherapyPoints: [{ id: 'b1', type: 'start', ageYears: 9, ageMonths: 8, weight: 37, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-02-20' }] };
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: osoba({}, punkty), b: osoba({ firstName: 'Beata' }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await wpisz(start, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  let docpro = await otworzDocPro(page);
  await wpisz(docpro, { dobInput: '15-06-2014' });
  await expect(info(docpro)).toHaveText(tekstInfo('15-06-2014', 4));
  await expect(uwaga(docpro)).toHaveText('');
  await finishDocProVisit(docpro);
  await expect.poll(() => stanWizyty(start, ids.a), { timeout: 60_000 }).toBe('browse');
  const zapis = (await wizyty(start, ids.a)).find(w => w.user.height === 146);
  const wiek = lista => lista.map(p => p.ageYears * 12 + p.ageMonths);
  expect([wiek(zapis.ghTherapyPoints), wiek(zapis.obesityTherapyPoints), wiek(zapis.bisphosTherapyPoints)]).toEqual([[130], [126], [128]]);
  expect(zapis.intake.history.filter(m => m.uid).map(m => m.ageMonths).sort()).toEqual(expect.arrayContaining([126, 138]));

  await doStartu(page);
  await openPatientOverview(start, ids.b);
  await openVisitAnalysis(start, 'new');
  await wpisz(start, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  docpro = await otworzDocPro(page);
  await wpisz(docpro, { dobInput: '15-06-2014' });
  await expect(info(docpro)).toHaveText(tekstInfo('15-06-2014', 2));
  await docpro.waitForTimeout(2500);
  await page.reload();
  await readyForPatient(await shellFrame(page, 'DocPro'));
  await doStartu(page);
  const start2 = await shellFrame(page, 'Start');
  await readyForPatient(start2);
  const nowe = ['10;6 134', '11;6 140'];
  await expect.poll(() => pomiary(start2)).toEqual({ wiek: '12;6', wzrastanie: nowe, spozycie: nowe });
  await expect.poll(() => kcal(start2)).toBe(2308);
});

test('wizyta bez pewnego dnia: po dacie urodzenia nic się nie przelicza', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ measuredAtISO: undefined }), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'restore');
  expect(await f.evaluate(id => window.VildaHomeEncounter.state(id).dateCertain, ids.a)).toBe(false);
  const przed = await pomiary(f);
  expect(przed).toMatchObject({ wiek: '10;6', wzrastanie: ['9;6 134'] });
  for (const data of ['15-06-2014', '15-06-2013']) {
    await wpisz(f, { dobInput: data });
    expect(await pomiary(f)).toEqual(przed);
    await expect(info(f)).toBeHidden();
    await expect(uwaga(f)).toHaveText('Nie przeliczono wieku przy pomiarach, bo nie ma pewnego dnia bieżącego pomiaru. Sprawdź jego wiek. ' +
      'Aby go zmienić, wyczyść datę urodzenia i wpisz wiek. Datę dodaj potem w „Edytuj pacjenta”.');
  }
  await uwaga(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-brak-pewnego-dnia');
});

// Po powrocie z DocPro Start pokazuje ekran główny albo wizytę; zakończyć można z obu.
const zakonczNaStarcie = async (f, id) => {
  await f.getByRole('button', { name: 'Zakończ wizytę', exact: true }).filter({ visible: true }).first().click();
  await expect.poll(() => stanWizyty(f, id), { timeout: 60_000 }).toBe('browse');
};
const BISFOSFONIANY = [
  { id: 'b1', type: 'start', ageYears: 9, ageMonths: 8, weight: 37, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-02-20' },
  { id: 'b2', type: 'continue', ageYears: 10, ageMonths: 0, weight: 38, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-06-20' }];
const mies = lista => lista.map(p => p.ageYears * 12 + p.ageMonths);
const punkty = f => f.evaluate(() => (window.bisphosTherapyPoints || []).map(p => p.ageYears * 12 + p.ageMonths));
const kosc = f => f.evaluate(() => {
  window.calculateGrowthAdvanced?.();
  const a = window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced, k = o => o && [o.years, o.atAgeMonths];
  return { pole: document.getElementById('advBoneAge').value, wizyta: k(a.boneAgeContext.current), ostatni: k(a.boneAgeContext.last),
    prognoza: window.advancedGrowthData?.bayleyPinneau?.predictedAdultHeightCm != null };
});
const wpiszKosc = async (f, v) => { await f.evaluate(v => { const e = document.getElementById('advBoneAge'); e.value = v;
  for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, v); await f.waitForTimeout(800); };

test('„Edytuj wizytę” i nowa wizyta: po zmianie daty wiek kostny zostaje przy wizycie; następna wizyta go archiwizuje', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { age: '11', ageMonths: '6', height: '146', weight: '46' });
  await wpiszKosc(f, '11');
  expect(await kosc(f)).toEqual({ pole: '11', wizyta: [11, 138], ostatni: null, prognoza: true });
  await zakoncz(f, ids.a);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'restore');
  await wpisz(f, { dobInput: '15-04-2014' });
  await expect.poll(() => kosc(f)).toEqual({ pole: '11', wizyta: [11, 152], ostatni: null, prognoza: true });
  await zakoncz(f, ids.a);
  const zapis = (await wizyty(f, ids.a)).find(w => w.user.height === 146);
  expect(zapis.advanced).toMatchObject({ boneAgeYears: 11, boneAgeContext: { current: { years: 11, atAgeMonths: 152 }, last: null } });

  // Prawdziwa nowa wizyta: badanie poprzedniej jest „ostatnim znanym”. Jej własne badanie idzie za nową datą.
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  expect(await kosc(f)).toMatchObject({ pole: '', wizyta: null, ostatni: [11, 152] });
});

test('nowa wizyta: badanie wpisane przed zmianą daty zostaje badaniem tej wizyty', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { age: '11', ageMonths: '6', height: '146', weight: '46' });
  await wpiszKosc(f, '11');
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(() => kosc(f)).toMatchObject({ pole: '11', wizyta: [11, 150], ostatni: null });
  await wpisz(f, { dobInput: '15-06-2015' });
  await expect.poll(() => kosc(f)).toMatchObject({ pole: '11', wizyta: [11, 138], ostatni: null });
  await zakoncz(f, ids.a);
  expect((await wizyty(f, ids.a)).find(w => w.user.height === 146).advanced.boneAgeContext).toMatchObject({ current: { years: 11, atAgeMonths: 138 }, last: null });
});

test('DocPro: pełna data bez opuszczenia pola, F5 i zakończenie na Starcie: spożycie z nowej daty', async ({ page }) => {
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(frame, ids.a);
  await openVisitAnalysis(frame, 'new');
  await wpisz(frame, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  let docpro = await otworzDocPro(page);
  await docpro.locator('#dobInput').fill('15-06-2014');
  await docpro.waitForTimeout(2500);
  await page.reload();
  docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  await expect(info(docpro)).toHaveText(tekstInfo('15-06-2014', 2));
  await doStartu(page);
  const start = await shellFrame(page, 'Start');
  await readyForPatient(start);
  const nowe = ['10;6 134', '11;6 140'];
  await expect.poll(() => pomiary(start)).toEqual({ wiek: '12;6', wzrastanie: nowe, spozycie: nowe });
  await expect.poll(() => kcal(start)).toBe(2308);
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaDobPomiaryV1'))).toBeNull();
  await zakonczNaStarcie(start, ids.a);
  const zapis = (await wizyty(start, ids.a)).find(w => w.user.height === 146);
  expect(zapis.intake.history.map(m => m.ageMonths).sort()).toEqual([126, 138, 150]);
});

test('bisfosfoniany wstrzymane na Starcie: DocPro je przelicza, a powrót do daty liczy wiek z niej', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: osoba({}, { bisphosTherapyPoints: BISFOSFONIANY }), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await wpisz(start, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  await wpisz(start, { dobInput: '15-06-2014' });
  const prosba = 'Nie przeliczono wieku w punktach leczenia bisfosfonianami (liczba: 2). Sprawdź go.';
  await expect(uwaga(start)).toHaveText(prosba);
  const docpro = await otworzDocPro(page);
  await expect.poll(() => punkty(docpro)).toEqual([128, 132]);
  await expect(info(docpro)).toHaveText(tekstInfo('15-06-2014', 2));
  await wpisz(docpro, { dobInput: '15-06-2013' });
  await expect.poll(() => punkty(docpro)).toEqual([140, 144]);
  await wpisz(docpro, { dobInput: '15-06-2014' });
  await expect.poll(() => punkty(docpro)).toEqual([128, 132]);
  await doStartu(page);
  await start.waitForTimeout(2500);
  await expect(uwaga(start)).toHaveText('');
  await expect.poll(() => punkty(start)).toEqual([128, 132]);
  await zakonczNaStarcie(start, ids.a);
  expect(mies((await wizyty(start, ids.a)).find(w => w.user.height === 146).bisphosTherapyPoints)).toEqual([128, 132]);
});

test('wizyta bez pewnego dnia: wiek można poprawić, a następna wizyta prosi o sprawdzenie niezgodnego pomiaru', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ measuredAtISO: undefined }), b: osoba({ firstName: 'Beata', measuredAtISO: undefined }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'restore');
  await wpisz(f, { dobInput: '15-06-2014' });
  await zakoncz(f, ids.a);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await expect(uwaga(f)).toHaveText('Wiek przy pomiarach z podanym dniem nie zgadza się z datą urodzenia (liczba: 1). Aplikacja go nie zmieniła. ' +
    'Aby policzyć go od nowa, wybierz ponownie dzień pomiaru w „Dane i pomiary”. ' +
    'Sprawdź wiek przy pomiarach bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.');
  await uwaga(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-niezgodny-wiek');
  const okno = await otworzPomiaryWzrostu(f);
  const wiersz = okno.locator('[data-growth-row]').filter({ has: f.locator('[data-growth-calendar]') });
  const ktory = await wiersz.evaluateAll(w => w.findIndex(x => x.querySelector('[data-growth-history-field="2"]').value === '134'));
  await wiersz.nth(ktory).locator('[data-growth-calendar]').click();
  await okno.locator('[data-growth-day="2024-12-15"]').click();
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect.poll(async () => (await pomiary(f)).wzrastanie).toContain('10;6 134');

  await openPatientOverview(f, ids.b);
  await openVisitAnalysis(f, 'restore');
  await wpiszKosc(f, '10');
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect(uwaga(f)).toContainText('Sprawdź jego wiek.');
  await f.locator('#dobClear').click();
  await expect(uwaga(f)).toContainText('Sprawdź jego wiek.');
  const dawnePomiary = 'Popraw wiek wcześniejszych pomiarów (liczba: 1)';
  await wpisz(f, { age: '11', ageMonths: '7' });
  await expect(uwaga(f)).toContainText(dawnePomiary);
  await wpisz(f, { ageMonths: '6' });
  await expect(uwaga(f)).toContainText(dawnePomiary);
  expect(await kosc(f)).toMatchObject({ pole: '10', wizyta: [10, 138], ostatni: null });
  await zakoncz(f, ids.b);
  const poprawiona = (await wizyty(f, ids.b))[0];
  expect(poprawiona.user).toMatchObject({ age: 11, ageMonths: 6, height: 140 });
  expect(poprawiona.advanced).toMatchObject({ boneAgeYears: 10, boneAgeContext: { current: { years: 10, atAgeMonths: 138 }, last: null } });

  // Zwykła ręczna zmiana wieku i nowa wizyta archiwizują badanie jak dotąd.
  await openPatientOverview(f, ids.b);
  await openVisitAnalysis(f, 'restore');
  await wpisz(f, { ageMonths: '8' });
  expect(await kosc(f)).toMatchObject({ pole: '', wizyta: null, ostatni: [10, 138] });
  await wpisz(f, { ageMonths: '6' });
});

test('dziennik otyłości: data wpisana w formularzu nie zmienia jego punktów', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await f.evaluate(async id => {
    const D = window.VildaDziennikOtylosci, V = window.VildaVault;
    const plan = D.planNowego(D.zloz([], []), id, { type: 'start', dateISO: '2024-12-15', ageYears: 9, ageMonths: 6, weight: 50, height: 134, dose: '0,25 mg / tydz.', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.' }, {});
    for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id });
  }, ids.a);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { age: '12', ageMonths: '0', height: '146', weight: '46' });
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 2));
  await expect(uwaga(f)).toHaveText('Nie przeliczono wieku w punktach leczenia otyłości (liczba: 1). Sprawdź go.');
  expect(await f.evaluate(() => window.obesityTherapyPoints.map(p => p.ageYears * 12 + p.ageMonths))).toEqual([114]);
});

test('nowa wizyta po „Edytuj pacjenta”: historia spożycia, z którą porównuje się zapis, ma nowy wiek, także po F5', async ({ page }) => {
  const historia = [{ ageMonths: 114, height: 134, weight: 35, uid: UID }];
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ dobISO: '2015-06-15' }, { intake: { history: historia } }), b: osoba({ firstName: 'Beata', dobISO: '2015-06-15' }) });
  const zrodlo = id => f.evaluate(id => {
    const E = window.VildaHomeEncounter, v = window.VildaVisitContext.capture(null, { patientId: id, readOnly: true }), wiek = l => l && l.map(m => m.ageMonths);
    return { archiwum: wiek(E.archivedIntakeForVisit(v, null, null)), przejete: wiek(E.inheritedIntakeForVisit(v)) };
  }, id);
  for (const [id, wynik] of [[ids.a, { archiwum: [126], przejete: null }], [ids.b, { archiwum: null, przejete: [126, 138] }]]) {
    await f.evaluate(async id => {
      const V = window.VildaVault, { profile } = await V.getPatient(id);
      await V.savePatientProfile({ patientId: id, expectedRevisionId: profile.revisionId, data: { ...profile.data, user: { ...profile.data.user, dobISO: '2014-06-15' } } });
    }, id);
    await openPatientOverview(f, id);
    await openVisitAnalysis(f, 'new');
    expect(await zrodlo(id)).toEqual(wynik);
    await wpisz(f, { height: '146', weight: '46' });
    await page.reload();
    await f.waitForFunction(id => { const v = window.VildaHomeEncounter?.state?.(id); return v?.mode === 'new' && !v.busy; }, id);
    expect(await zrodlo(id)).toEqual(wynik);
  }
});

async function edytujDate(f, z, na) {
  const naglowek = f.locator('#vhomeGabinetHeader');
  await naglowek.getByRole('button', { name: 'Opcje', exact: true }).click();
  await naglowek.getByRole('button', { name: 'Edytuj pacjenta', exact: true }).click();
  const edytor = f.locator('.vilda-edit2');
  await expect(edytor).toBeVisible();
  if (z === null) await edytor.locator('input[placeholder*="RRRR"], input[type=date], input[id*="dob" i], input[name*="dob" i]').first().fill(na);
  else for (const pole of await edytor.locator('input:visible').all()) {
    const jest = await pole.inputValue();
    if (jest.includes(z)) { await pole.fill(jest.replace(z, na)); break; }
  }
  await edytor.getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await f.waitForTimeout(3000);
}

test('dwie wizyty bez dnia i daty, potem pierwsza data w „Edytuj pacjenta”: jeden ostatni pomiar w korekcie, podglądzie i nowej wizycie', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(), b: fictionalPatient({ firstName: 'Beata' }) });
  await f.evaluate(async id => {
    const [r] = await window.VildaVault.getPatientVisits(id), p = JSON.parse(JSON.stringify(r.payload));
    p.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-06-20' });
    delete p.user.measuredAtISO; delete p.intake;
    Object.assign(p.user, { age: 11, ageMonths: 0, height: 143, weight: 43 });
    p.advanced.data.currentAgeMonths = 132;
    await window.VildaVault.savePatient(p, { patientId: id, dedup: false });
  }, ids.a);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { age: '11', ageMonths: '6', height: '146', weight: '46' });
  await zakoncz(f, ids.a);
  const zapis = async () => (await wizyty(f, ids.a)).map(w => JSON.stringify([w.user, w.advanced?.data?.measurements])).sort(), przed = await zapis();
  await openPatientOverview(f, ids.a);
  await edytujDate(f, null, '01-07-2015');
  const porownanie = f.locator('#vhomeVisitComparison');
  const sprawdz = async (tryb, ile = 3) => {
    await porownanie.getByRole('button', { name: 'Ostatni pomiar', exact: true }).click();
    // Pomiary nie mają dnia, więc tytuł nie podaje odstępu. Wcześniej otwierało się tu „Nie można ustalić kolejności pomiarów”.
    await expect(porownanie.locator('h2'), tryb).toHaveText('Porównanie z wybranym pomiarem');
    await expect(f.locator('.vcomp-option'), tryb).toHaveCount(0);
    await expect(porownanie, tryb).toContainText('10 lat 11 mies.');
    await zrzut(page, 'komputer-u1-' + tryb);
    await porownanie.getByRole('button', { name: 'Inny pomiar', exact: true }).click();
    const pozycje = f.locator('.vcomp-option');
    await expect(pozycje, tryb).toHaveCount(ile);
    await expect(pozycje.filter({ hasText: '143 cm' }), tryb).toHaveCount(1);
    await expect(pozycje.filter({ hasText: 'Wersja z' }), tryb).toHaveCount(0);
    await zrzut(page, 'komputer-u1-lista-' + tryb);
    await f.locator('body').press('Escape');
  };
  await openPatientOverview(f, ids.a);
  await f.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await sprawdz('podglad');
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'restore');
  await sprawdz('korekta');
  await zakoncz(f, ids.a);
  expect(await zapis()).toEqual(przed);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { height: '147', weight: '47' });
  await porownanie.getByRole('button', { name: 'Inny pomiar', exact: true }).click();
  await expect(f.locator('.vcomp-option')).toHaveCount(4);
  await expect(f.locator('.vcomp-option').filter({ hasText: '143 cm' })).toHaveCount(1);
  await zrzut(page, 'komputer-u1-lista-nowa');
});

test('„Edytuj pacjenta”: porównanie ma jeden ostatni pomiar i dopisek o starej dacie', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ dobISO: '2015-06-15' }), b: fictionalPatient({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await edytujDate(f, '2015', '2014');
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { height: '146', weight: '46' });
  const porownanie = f.locator('#vhomeVisitComparison'), dopisek = porownanie.locator('.vcomp-birth-date');
  const tekst = 'Wizyta zapisana ze starą datą urodzenia. Data w wizycie: 15-06-2015. Data w kartotece: 15-06-2014. W tym porównaniu wiek policzono z daty w kartotece. ';
  const karta = async () => {
    await expect(porownanie.locator('.vcomp-sources')).toContainText('11 lat 6 mies.');
    await expect(porownanie.locator('.vcomp-metrics [data-comparison-metric="height"], .vcomp-metric[data-comparison-metric="height"]').first()).toContainText('140 → 146');
    await expect(porownanie).not.toContainText('deceleracja');
    await expect(dopisek).toHaveText(tekst);
  };
  await karta();
  await dopisek.scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-porownanie-dopisek');
  await porownanie.getByRole('button', { name: 'Szczegóły porównania' }).click();
  const okno = f.locator('#vhomeVisitComparisonDialog');
  await expect(okno.locator('.vcomp-birth-date')).toHaveText(tekst);
  await expect(okno).toContainText('Centyl 8,8 → 8,8');
  await zrzut(page, 'komputer-porownanie-szczegoly');
  await page.setViewportSize({ width: 390, height: 844 });
  await zrzut(page, 'telefon-porownanie-szczegoly');
  await okno.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
  await dopisek.scrollIntoViewIfNeeded();
  expect(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await zrzut(page, 'telefon-porownanie-dopisek');
  await page.setViewportSize({ width: 1280, height: 800 });
  await porownanie.getByRole('button', { name: 'Ostatni pomiar', exact: true }).click();
  await expect(porownanie.locator('h2')).toHaveText('Zmiana od ostatniego pomiaru');
  await karta();
  // Zapisana wizyta zostaje taka, jak ją zapisano.
  expect((await wizyty(f, ids.a)).find(w => w.user.height === 140).user).toMatchObject({ dobISO: '2015-06-15', age: 10, ageMonths: 6 });
});

test('otwarte porównanie: data poprawiona w drugiej karcie przeglądarki zmienia wiek, a zwykła notatka nie odświeża', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ dobISO: '2015-06-15' }), b: fictionalPatient({ firstName: 'Beata' }) });
  // Druga zapisana wizyta: 15.06.2026, 143 cm. Oglądana wizyta liczy wiek z daty w kartotece.
  await f.evaluate(async id => {
    const [r] = await window.VildaVault.getPatientVisits(id), p = JSON.parse(JSON.stringify(r.payload));
    p.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-06-15' });
    delete p.intake;
    Object.assign(p.user, { age: 11, ageMonths: 0, height: 143, weight: 43, measuredAtISO: '2026-06-15', measurementUid: undefined });
    p.advanced.data.currentAgeMonths = 132;
    await window.VildaVault.savePatient(p, { patientId: id, dedup: false });
  }, ids.a);
  await openPatientOverview(f, ids.a);
  await f.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  const porownanie = f.locator('#vhomeVisitComparison'), zrodla = porownanie.locator('.vcomp-sources');
  await expect(zrodla).toContainText('10 lat 6 mies.');
  await expect(zrodla).toContainText('11 lat');
  const okno = page.waitForEvent('popup');
  await page.evaluate(() => { window.open('/index.html'); });
  const druga = await okno;
  await druga.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady(), null, { timeout: 60_000 });
  await readyForPatient(druga);
  await f.evaluate(() => {
    window.__odswiezenia = 0;
    new MutationObserver(() => { if (document.getElementById('vhomeVisitComparison').textContent.includes('Odświeżanie')) window.__odswiezenia += 1; })
      .observe(document.getElementById('vhomeVisitComparison'), { childList: true, subtree: true, characterData: true });
  });
  await druga.evaluate(id => window.VildaVault.savePatientNote({ patientId: id, category: 'observation', title: 'Fikcyjna', body: 'Notatka testowa' }), ids.a);
  await f.waitForTimeout(1500);
  expect(await f.evaluate(() => window.__odswiezenia)).toBe(0);
  await expect(zrodla).toContainText('10 lat 6 mies.');
  await druga.evaluate(async id => {
    const V = window.VildaVault, { profile } = await V.getPatient(id);
    await V.savePatientProfile({ patientId: id, expectedRevisionId: profile.revisionId, data: { ...profile.data, user: { ...profile.data.user, dobISO: '2014-06-15' } } });
  }, ids.a);
  await expect(zrodla).toContainText('11 lat 6 mies.');
  await expect(zrodla).toContainText('12 lat');
  await expect(zrodla).not.toContainText('10 lat');
  await expect(porownanie.locator('.vcomp-birth-date')).toContainText('Data w kartotece: 15-06-2014.');
});
