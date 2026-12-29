import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm, openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

// P-WIEK-PO-ZMIANIE-DATY (decyzja właściciela 2026-12-29). Wszystkie osoby są fikcyjne.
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

const stan = f => f.evaluate(() => {
  const pole = id => document.getElementById(id)?.value;
  const wiersze = (sel, pola) => [...document.querySelectorAll(sel)].filter(r => r.dataset.locked !== 'true')
    .map(r => pola.map(p => r.querySelector(p)?.value).join('|')).filter(t => t.split('|')[2]).sort((a, b) => a.split('|')[2] - b.split('|')[2]);
  return { wiek: pole('age') + ';' + pole('ageMonths'),
    adv: wiersze('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight']),
    uid: [...document.querySelectorAll('#advMeasurements .measure-row')].map(r => r.dataset.measurementUid).filter(Boolean),
    kosc: [...document.querySelectorAll('#advMeasurements .adv-bone-age')].map(i => i.value).filter(Boolean),
    spozycie: wiersze('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt']),
    kcal: window.intakeEstimatedKcalPerDay == null ? null : Math.round(window.intakeEstimatedKcalPerDay) };
});
async function wpisz(f, pola) {
  for (const [id, tekst] of Object.entries(pola)) { await f.locator('#' + id).fill(tekst); await f.locator('#' + id).press('Tab'); }
  await f.waitForTimeout(1500);
}
async function dodajPomiar(f, { dzien, wiek, wzrost, masa }) {
  const okno = await otworzPomiaryWzrostu(f);
  const pusty = () => okno.locator('[data-growth-row]').evaluateAll(wiersze =>
    wiersze.findIndex(w => !w.querySelector('[data-growth-history-field="2"]').value));
  if (await pusty() < 0) await okno.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const wiersz = okno.locator('[data-growth-row]').nth(await pusty());
  if (dzien) {
    await wiersz.locator('[data-growth-calendar]').click();
    const kalendarz = okno.getByRole('dialog', { name: 'Data pomiaru' });
    await kalendarz.getByLabel('Rok pomiaru').selectOption(dzien.slice(0, 4));
    await kalendarz.getByLabel('Miesiąc pomiaru').selectOption(String(+dzien.slice(5, 7)));
    await okno.locator(`[data-growth-day="${dzien}"]`).click();
  }
  if (wiek) for (const i of [0, 1]) await wiersz.locator(`[data-growth-history-field="${i}"]`).fill(wiek[i]);
  await wiersz.locator('[data-growth-history-field="2"]').fill(wzrost);
  await wiersz.locator('[data-growth-history-field="3"]').fill(masa);
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
  await f.waitForTimeout(1000);
}
async function formularz(page, dane) {
  const f = await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true });
  await openAnonymousForm(f);
  await wpisz(f, { firstName: 'Kontrolny', lastName: 'Fikcyjny', weight: '46', height: '146', ...dane });
  await f.locator('#sex').selectOption('M');
  await f.waitForTimeout(1000);
  return f;
}
async function zmienDateWKartotece(f, id) {
  await openPatientOverview(f, id);
  const naglowek = f.locator('#vhomeGabinetHeader');
  await naglowek.getByRole('button', { name: 'Opcje', exact: true }).click();
  await naglowek.getByRole('button', { name: 'Edytuj pacjenta', exact: true }).click();
  const edytor = f.locator('.vilda-edit2');
  await expect(edytor).toBeVisible();
  for (const pole of await edytor.locator('input:visible').all()) {
    const jest = await pole.inputValue();
    if (jest.includes('2015')) { await pole.fill(jest.replace('2015', '2014')); break; }
  }
  await edytor.getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await f.waitForTimeout(3000);
}
// Centyl wzrostu wierszy formularza z funkcji produkcyjnej: wzrost → centyl.
const centyle = f => f.evaluate(() => Object.fromEntries(window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.data.measurements
  .map(m => [m.height, Math.round(window.VildaSdsWzrostu.policz({ wzrost: m.height, plec: 'M', wiekMies: m.ageMonths, zrodlo: 'OLAF' }).centyl)])));
const wieki = (f, lista) => f.evaluate(nazwa => window[nazwa].map(p => p.id + ' ' + p.ageYears + ';' + p.ageMonths), lista);
const OTYLOSC = [
  { id: 'o1', type: 'start', ageYears: 9, ageMonths: 6, weight: 50, height: 134, bmi: 27.8, dateISO: '2024-12-15', drug: '', substance: '', dose: '' },
  { id: 'o2', type: 'continue', ageYears: 10, ageMonths: 0, weight: 48, height: 137, bmi: 25.6, dateISO: '2025-06-15', drug: '', substance: '', dose: '' }];
const BISFOSFONIANY = [
  { id: 'b1', type: 'start', ageYears: 9, ageMonths: 8, weight: 37, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-02-20' },
  { id: 'b2', type: 'continue', ageYears: 10, ageMonths: 0, weight: 37, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-06-20' }];
const nie = (leczenie, ile) => `Nie przeliczono wieku w punktach leczenia ${leczenie} (liczba: ${ile}). Sprawdź go.`;
const info = f => f.locator('[data-dob-measurements="info"]');
const uwaga = f => f.locator('[data-dob-measurements="check"]');
const tekstInfo = (data, ile) => `Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia ${data}. Liczba pomiarów: ${ile}. Sprawdź wyniki.`;

test('punkty GH, ich wiersze i sparowany pomiar zmieniają wiek razem, bez podwójnych wierszy', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await f.evaluate(() => window.VildaGhPunkty.zapisz([
    { id: 'g1', type: 'start', ageYears: 9, ageMonths: 6, height: 134, weight: 35, dose: 1, doseUnit: 'mg', dateISO: '2024-12-15' },
    { id: 'g2', type: 'continue', ageYears: 10, ageMonths: 6, height: 140, weight: 40, dose: 1.2, doseUnit: 'mg', dateISO: '2025-12-15' }]));
  await expect.poll(async () => (await stan(f)).adv).toEqual(['9|6|134|35', '10|6|140|40']);
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(async () => (await stan(f)).adv).toEqual(['10|6|134|35', '11|6|140|40']);
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 2));
  await expect.poll(async () => (await stan(f)).spozycie).toEqual(['10|6|134|35', '11|6|140|40']);
  expect(await f.evaluate(() => window.ghTherapyPoints.map(p => [p.id, p.ageYears, p.ageMonths]))).toEqual([['g1', 10, 6], ['g2', 11, 6]]);
});

test('zmiana daty tam i z powrotem przelicza pomiar z dniem i spożycie', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015', weight: '43' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await dodajPomiar(f, { dzien: '2026-06-22', wzrost: '143', masa: '52' });
  const stara = ['10|6|140|40', '11|0|143|52'], nowa = ['11|6|140|40', '12|0|143|52'];
  await expect.poll(() => stan(f)).toMatchObject({ adv: stara, spozycie: stara, kcal: 1486 });
  const przed = await stan(f);
  expect((await centyle(f))[140]).toBe(27);

  // Niepełna data i zapis ISO w trakcie pisania niczego nie przeliczają.
  await f.locator('#dobInput').focus();
  for (const tekst of ['15-06-20', '2014-06-1', '2014-06-15']) {
    await f.locator('#dobInput').fill(tekst);
    expect((await stan(f)).adv).toEqual(stara);
  }
  await f.locator('#dobInput').press('Tab');
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 2));
  await expect(info(f)).toBeVisible();
  await expect(uwaga(f)).toBeHidden();
  await expect.poll(() => stan(f)).toEqual({ ...przed, wiek: '12;6', adv: nowa, spozycie: nowa, kcal: 1478 });
  expect((await centyle(f))[140]).toBe(9);
  await info(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-informacja');

  await wpisz(f, { dobInput: '15-06-2015' });
  await expect.poll(() => stan(f)).toEqual(przed);
});

test('powrót do poprzedniej daty przywraca wiek wpisany ręcznie, który nie wynika z dnia', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  // Dzień daje 10;6, a lekarz wpisał przy pomiarze 10;4.
  await f.evaluate(() => {
    const e = [...document.querySelectorAll('#advMeasurements .measure-row')].find(r => r.querySelector('.adv-height').value === '140').querySelector('.adv-age-months');
    e.value = '4';
    for (const typ of ['input', 'change']) e.dispatchEvent(new Event(typ, { bubbles: true }));
  });
  await f.waitForTimeout(1000);
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['10|4|140|40'], spozycie: ['10|4|140|40'] });
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['11|6|140|40'], spozycie: ['11|6|140|40'] });
  await wpisz(f, { dobInput: '15-06-2013' });
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['12|6|140|40'] });
  await wpisz(f, { dobInput: '15-06-2015' });
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['10|4|140|40'], spozycie: ['10|4|140|40'] });
});

test('powrót do poprzedniej daty po poprawieniu dnia liczy wiek z nowego dnia', async ({ page }) => {
  const f = await formularz(page, { dobInput: '18-06-2015' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await expect.poll(async () => (await stan(f)).adv).toEqual(['10|5|140|40']);
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(async () => (await stan(f)).adv).toEqual(['11|6|140|40']);
  const okno = await otworzPomiaryWzrostu(f);
  await okno.locator('[data-growth-calendar]').first().click();
  await okno.locator('[data-growth-day="2025-12-20"]').click();
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect.poll(async () => (await stan(f)).adv).toEqual(['11|6|140|40']);
  await wpisz(f, { dobInput: '18-06-2015' });
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['10|6|140|40'], spozycie: ['10|6|140|40'] });
});

test('odświeżenie strony przed końcem wpisu daty: przeliczenie jest dokończone', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await expect.poll(async () => (await stan(f)).adv).toEqual(['10|6|140|40']);
  const odswiez = async () => {
    await f.waitForTimeout(2500);
    await page.reload();
    await f.waitForFunction(() => window.VildaSaveStatusIndicator?.getCurrentDecision().ready && !window.VildaDataImportExport.isMainSessionRestorePending() && !!document.querySelector('#advMeasurements .measure-row'));
    await f.waitForTimeout(2500);
  };
  // Zwykłe odświeżenie niczego nie przelicza.
  await odswiez();
  expect((await stan(f)).adv).toEqual(['10|6|140|40']);
  await expect(info(f)).toBeHidden();
  await f.locator('#dobInput').fill('15-06-2014');
  await odswiez();
  expect(await f.locator('#dobInput').inputValue()).toBe('15-06-2014');
  await expect.poll(() => stan(f)).toMatchObject({ wiek: '12;6', adv: ['11|6|140|40'], spozycie: ['11|6|140|40'] });
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 1));
  await odswiez();
  expect((await stan(f)).adv).toEqual(['11|6|140|40']);
  await expect(info(f)).toBeHidden();
});

test('data 2014 → 2015: spożycie i centyl jak przy dacie wpisanej od razu', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2014', weight: '43' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await dodajPomiar(f, { dzien: '2026-06-22', wzrost: '143', masa: '52' });
  await expect.poll(() => stan(f)).toMatchObject({ adv: ['11|6|140|40', '12|0|143|52'], kcal: 1478 });
  await wpisz(f, { dobInput: '15-06-2015' });
  const nowa = ['10|6|140|40', '11|0|143|52'];
  await expect.poll(() => stan(f)).toMatchObject({ adv: nowa, spozycie: nowa, kcal: 1486 });
  expect((await centyle(f))[140]).toBe(27);
});

test('pierwsza data: spożycie liczone z wieku w dniu pomiaru', async ({ page }) => {
  const f = await formularz(page, { age: '12', ageMonths: '0' });
  await dodajPomiar(f, { dzien: '2025-12-15', wiek: ['11', '0'], wzrost: '140', masa: '40' });
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect.poll(() => stan(f)).toMatchObject({ wiek: '12;6', adv: ['11|6|140|40'], spozycie: ['11|6|140|40'], kcal: 2308 });
});

test('Start: punkty otyłości przeliczone razem, punkty bisfosfonianów bez swojego modułu do sprawdzenia', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015' });
  // Drugi punkt ma wiek wpisany inaczej, niż wynika z dnia. Powrót do daty ma go oddać.
  await f.evaluate(([otylosc, bisfosfoniany]) => {
    otylosc[1].ageMonths = 1;
    window.VildaDziennikOtylosci.ustawListe(window, otylosc);
    window.bisphosTherapyPoints = bisfosfoniany;
  }, [OTYLOSC, BISFOSFONIANY]);
  await wpisz(f, { dobInput: '15-06-2014' });
  expect(await wieki(f, 'obesityTherapyPoints')).toEqual(['o1 10;6', 'o2 11;0']);
  expect(await f.evaluate(() => window.VildaPersistence.readModuleJSON('OBESITY_THERAPY_POINTS', []).map(p => p.ageYears))).toEqual([10, 11]);
  expect(await wieki(f, 'bisphosTherapyPoints')).toEqual(['b1 9;8', 'b2 10;0']);
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 2));
  await expect(uwaga(f)).toHaveText(nie('bisfosfonianami', 2));
  await uwaga(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-punkty-leczenia');
  await wpisz(f, { dobInput: '15-06-2015' });
  expect(await wieki(f, 'obesityTherapyPoints')).toEqual(['o1 9;6', 'o2 10;1']);

  await f.evaluate(() => window.VildaDziennikOtylosci.ustawListe(window, window.obesityTherapyPoints.map((p, i) => i ? { ...p, dateISO: '' } : p)));
  await wpisz(f, { dobInput: '15-06-2014' });
  expect(await wieki(f, 'obesityTherapyPoints')).toEqual(['o1 9;6', 'o2 10;1']);
  await expect(uwaga(f)).toHaveText(nie('otyłości', 2) + ' ' + nie('bisfosfonianami', 2));
});

test('DocPro: monitory przeliczają i pokazują punkty otyłości i bisfosfonianów, każde leczenie osobno', async ({ page }) => {
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaDobAge && window.obesityTherapyMonitorSetPoints && window.bisphosTherapyMonitorSetPoints);
  await page.waitForTimeout(1500);
  const data = tekst => page.locator('#dobInput').evaluate((el, t) => { el.value = t;
    for (const typ of ['input', 'change']) el.dispatchEvent(new Event(typ, { bubbles: true })); }, tekst);
  await data('15-06-2015');
  await page.evaluate(([otylosc, bisfosfoniany]) => { window.obesityTherapyMonitorSetPoints(otylosc); window.bisphosTherapyMonitorSetPoints(bisfosfoniany); }, [OTYLOSC, BISFOSFONIANY]);
  await data('15-06-2014');
  expect(await wieki(page, 'obesityTherapyPoints')).toEqual(['o1 10;6', 'o2 11;0']);
  expect(await wieki(page, 'bisphosTherapyPoints')).toEqual(['b1 10;8', 'b2 11;0']);
  expect(await page.locator('#bisphosTherapyTbody').textContent()).toContain('10 l 8 mc');
  expect(await page.evaluate(() => window.VildaPersistence.readModuleJSON('BISPHOS_THERAPY_POINTS', []).map(p => p.ageYears))).toEqual([10, 11]);
  await expect(info(page)).toHaveText(tekstInfo('15-06-2014', 4));
  await expect(uwaga(page)).toHaveText('');

  await page.evaluate(() => window.bisphosTherapyMonitorSetPoints(window.bisphosTherapyPoints.map((p, i) => i ? { ...p, dateISO: '' } : p)));
  await data('15-06-2015');
  expect(await wieki(page, 'obesityTherapyPoints')).toEqual(['o1 9;6', 'o2 10;0']);
  expect(await wieki(page, 'bisphosTherapyPoints')).toEqual(['b1 10;8', 'b2 11;0']);
  await expect(uwaga(page)).toHaveText(nie('bisfosfonianami', 2));

  // Punkty zostały w wieku sprzed wstrzymanej zmiany. Powrót do tej daty liczy je z dnia, a nie oddaje tamtego wieku.
  await page.evaluate(b => window.bisphosTherapyMonitorSetPoints(b.map((p, i) => ({ ...p, id: 'n' + p.id, ...(i && { dateISO: '' }) }))), BISFOSFONIANY);
  await data('15-06-2014');
  expect(await wieki(page, 'bisphosTherapyPoints')).toEqual(['nb1 9;8', 'nb2 10;0']);
  await page.evaluate(b => window.bisphosTherapyMonitorSetPoints(window.bisphosTherapyPoints.map((p, i) => ({ ...p, dateISO: b[i].dateISO }))), BISFOSFONIANY);
  await data('15-06-2013');
  expect(await wieki(page, 'bisphosTherapyPoints')).toEqual(['nb1 11;8', 'nb2 12;0']);
  await data('15-06-2014');
  expect(await wieki(page, 'bisphosTherapyPoints')).toEqual(['nb1 10;8', 'nb2 11;0']);
});

test('nowa wizyta: punkty bez dziennika przeliczone, wpisy dziennika i zapisana wizyta bez zmian', async ({ page }) => {
  const osoba = (firstName, zmiany) => {
    const p = fictionalPatient({ firstName, age: 11, height: 140, weight: 40 });
    delete p.chartCreator; delete p.zscore.x;
    Object.assign(p.user, { dobISO: '2015-06-15', age: 10, ageMonths: 6, measuredAtISO: '2025-12-15' });
    p.advanced.data.currentAgeMonths = 126; p.advanced.data.measurements = [];
    return Object.assign(p, zmiany);
  };
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, {
    a: osoba('Bazowy', { obesityTherapyPoints: OTYLOSC, bisphosTherapyPoints: BISFOSFONIANY.map((p, i) => i ? { ...p, dateISO: '' } : p) }),
    b: osoba('Beata', { bisphosTherapyPoints: BISFOSFONIANY }) });
  await f.evaluate(async id => {
    const D = window.VildaDziennikOtylosci, V = window.VildaVault;
    const plan = D.planNowego(D.zloz([], []), id, { type: 'start', dateISO: '2024-12-15', ageYears: 9, ageMonths: 6, weight: 50, height: 134, dose: '0,25 mg / tydz.', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.' }, {});
    for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id });
  }, ids.b);
  const sejf = id => f.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(r => JSON.stringify(r.payload)), id);
  const wpisy = () => f.evaluate(async id => JSON.stringify(await window.VildaVault.listPatientNotesForPatient(id)), ids.b);

  const [pierwszaA] = await sejf(ids.a);
  await zmienDateWKartotece(f, ids.a);
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await expect(uwaga(f)).toHaveText(nie('bisfosfonianami', 2));
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 3));
  expect(await wieki(f, 'obesityTherapyPoints')).toEqual(['o1 10;6', 'o2 11;0']);
  expect(await wieki(f, 'bisphosTherapyPoints')).toEqual(['b1 9;8', 'b2 10;0']);
  await wpisz(f, { height: '146', weight: '46' });
  await runCardAction(f, 'finish');
  await f.waitForFunction(id => { const v = window.VildaHomeEncounter.state(id); return v.mode === 'browse' && !v.busy; }, ids.a);
  const poA = await sejf(ids.a);
  expect(poA).toHaveLength(2);
  expect(poA).toContain(pierwszaA);
  expect(JSON.parse(poA.find(t => t !== pierwszaA)).obesityTherapyPoints.map(p => p.ageYears + ';' + p.ageMonths)).toEqual(['10;6', '11;0']);

  const [pierwszaB] = await sejf(ids.b), wpisyPrzed = await wpisy();
  await zmienDateWKartotece(f, ids.b);
  await openPatientOverview(f, ids.b);
  await openVisitAnalysis(f, 'new');
  await expect(uwaga(f)).toHaveText(nie('otyłości', 1));
  expect((await wieki(f, 'obesityTherapyPoints')).map(t => t.split(' ')[1])).toEqual(['9;6']);
  expect(await wieki(f, 'bisphosTherapyPoints')).toEqual(['b1 10;8', 'b2 11;0']);
  await wpisz(f, { height: '146', weight: '46' });
  await runCardAction(f, 'finish');
  await f.waitForFunction(id => { const v = window.VildaHomeEncounter.state(id); return v.mode === 'browse' && !v.busy; }, ids.b);
  expect(await sejf(ids.b)).toContain(pierwszaB);
  expect(await wpisy()).toBe(wpisyPrzed);
});

test('pierwsza data: pomiar z dniem przeliczony, pomiar bez dnia i sprzed urodzenia do sprawdzenia', async ({ page }) => {
  const f = await formularz(page, { age: '12', ageMonths: '0' });
  await dodajPomiar(f, { dzien: '2025-12-15', wiek: ['11', '0'], wzrost: '140', masa: '40' });
  await dodajPomiar(f, { wiek: ['10', '0'], wzrost: '133', masa: '34' });
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 1));
  await expect(uwaga(f)).toHaveText('Sprawdź wiek przy pomiarach bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.');
  await expect.poll(async () => (await stan(f)).adv.sort()).toEqual(['10|0|133|34', '11|6|140|40']);
  expect((await stan(f)).spozycie.sort()).toEqual(['10|0|133|34', '11|6|140|40']);
  await uwaga(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-ostrzezenie');

  await page.setViewportSize({ width: 390, height: 844 });
  await uwaga(f).scrollIntoViewIfNeeded();
  await expect(uwaga(f)).toBeVisible();
  expect(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await zrzut(page, 'telefon-informacja-i-ostrzezenie');

  await wpisz(f, { dobInput: '15-06-2026' });
  await expect(uwaga(f)).toContainText('Dzień pomiaru jest wcześniejszy niż data urodzenia (liczba pomiarów: 1). Wieku nie przeliczono. Sprawdź obie daty.');
  expect((await stan(f)).adv.sort()).toEqual(['10|0|133|34', '11|6|140|40']);
});

test('„Edytuj pacjenta”: nowa wizyta liczy wiek z dnia, zapisana wizyta zostaje z dopiskiem', async ({ page }) => {
  const pacjent = fictionalPatient({ firstName: 'Bazowy', age: 11, height: 140, weight: 40 });
  delete pacjent.chartCreator; delete pacjent.zscore.x;
  Object.assign(pacjent.user, { dobISO: '2015-06-15', age: 10, ageMonths: 6, measuredAtISO: '2025-12-15' });
  const uid = 'm-00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  pacjent.advanced.data.currentAgeMonths = 126;
  pacjent.advanced.data.measurements = [{ ageMonths: 114, height: 134, weight: 35, boneAgeYears: 9, dateISO: '2024-12-15', uid }, { ageMonths: 102, height: 128, weight: 30 }];
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: pacjent, b: fictionalPatient({ firstName: 'Beata' }) });
  const sejf = () => f.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(r => ({ dob: r.payload.user.dobISO,
    wiek: r.payload.user.age + ';' + r.payload.user.ageMonths,
    pomiary: (r.payload.advanced?.data?.measurements || []).map(m => [m.ageMonths, m.height, m.weight, m.dateISO || '-', m.boneAgeYears ?? '-'].join(' ')).sort(),
    spozycie: (r.payload.intake?.history || []).map(m => [m.ageMonths, m.height, m.weight].join(' ')).sort() })), ids.a);
  const [pierwotna] = await sejf();

  await zmienDateWKartotece(f, ids.a);
  const naglowek = f.locator('#vhomeGabinetHeader');
  expect(await sejf()).toEqual([pierwotna]);

  // Samo wczytanie zapisanej wizyty nic nie zmienia i nie daje informacji.
  await openVisitAnalysis(f, 'restore');
  await f.waitForTimeout(1500);
  expect((await stan(f)).adv.sort()).toEqual(['8|6|128|30', '9|6|134|35']);
  await expect(f.locator('#dobMeasurementsNote')).toBeHidden();
  expect(await f.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).not.toBe('dirty');

  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'new');
  await expect(info(f)).toHaveText(tekstInfo('15-06-2014', 2));
  await expect(uwaga(f)).toHaveText('Sprawdź wiek przy pomiarach bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.');
  await expect(info(f)).toBeVisible();
  await zrzut(page, 'komputer-nowa-wizyta');
  await wpisz(f, { height: '146', weight: '46' });
  const nowa = await stan(f);
  expect(nowa.adv.sort()).toEqual(['10|6|134|35', '11|6|140|40', '8|6|128|30']);
  expect(nowa.spozycie.sort()).toEqual(['10|6|134|35', '11|6|140|40', '8|6|128|30']);
  expect(nowa.uid).toContain(uid);
  expect(nowa.kosc).toContain('9');

  // F5 w otwartej wizycie: te same wartości, bez podwójnych wierszy.
  await page.reload();
  await f.waitForFunction(id => { const v = window.VildaHomeEncounter?.state?.(id); return v?.mode === 'new' && !v.busy; }, ids.a);
  await expect.poll(async () => (await stan(f)).adv.sort()).toEqual(nowa.adv);

  await runCardAction(f, 'finish');
  await f.waitForFunction(id => { const v = window.VildaHomeEncounter.state(id); return v.mode === 'browse' && !v.busy; }, ids.a);
  const po = await sejf();
  expect(po).toHaveLength(2);
  expect(po.find(w => w.dob === '2015-06-15')).toEqual(pierwotna);
  const zapisana = po.find(w => w.dob === '2014-06-15');
  expect(zapisana.wiek).toBe('12;6');
  expect(zapisana.pomiary).toEqual(['102 128 30 - -', '126 134 35 2024-12-15 9', '138 140 40 2025-12-15 -']);
  expect(zapisana.spozycie).toEqual(expect.arrayContaining(['102 128 30', '126 134 35', '138 140 40']));

  // Podgląd: dopisek tylko przy wizycie ze starą datą.
  await openPatientOverview(f, ids.a);
  await naglowek.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  await f.locator('#vhomeVisitHistory .vhs-open').click();
  const podglad = f.locator('#vhomeVisitDetail'), dopisek = podglad.locator('[data-vd-birth-date]');
  await expect(podglad).toBeVisible();
  await f.waitForTimeout(1500);
  await expect(dopisek).toHaveCount(0);
  await podglad.getByRole('button', { name: 'Starsza wizyta' }).click();
  await expect(dopisek).toHaveText('Wizyta zapisana ze starą datą urodzeniaData w wizycie: 15-06-2015. Data w kartotece: 15-06-2014. Wiek i wyniki tej wizyty pozostają bez zmian.');
  await zrzut(page, 'komputer-dopisek-przy-wizycie');
});

test('Free: pomiar z dniem dostaje wiek z nowej daty, pomiar bez dnia zostaje', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })));
  await page.goto('/index.html');
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.());
  const gosc = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await gosc.isVisible()) await gosc.click();
  await page.waitForFunction(() => window.VildaGrowthMode?.free() && typeof window.calculateBasicGrowth === 'function');
  await wpisz(page, { dobInput: '15-06-2015', weight: '46', height: '146' });
  await page.evaluate(() => {
    window.basicGrowthData = { measurements: [{ ageMonths: 126, height: 140, weight: 40, dateISO: '2025-12-15' }, { ageMonths: 100, height: 128, weight: 30 }] };
    window.vildaRehydrateBasicGrowthFromState();
  });
  const wiersze = () => page.locator('#basicGrowthMeasurements .measure-row').evaluateAll(w => w.map(r =>
    ['.bg-age-years', '.bg-age-months', '.bg-height', '.bg-weight'].map(s => r.querySelector(s).value).join('|')).sort());
  await expect.poll(wiersze).toEqual(['10|6|140|40', '8|4|128|30']);
  await wpisz(page, { dobInput: '15-06-2014' });
  expect(await wiersze()).toEqual(['11|6|140|40', '8|4|128|30']);
  await expect(info(page)).toHaveText(tekstInfo('15-06-2014', 1));
  await expect(uwaga(page)).toHaveText('Sprawdź wiek przy pomiarach bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.');
});
