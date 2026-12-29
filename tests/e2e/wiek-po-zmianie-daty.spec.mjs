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
  expect(await f.evaluate(() => window.ghTherapyPoints.map(p => [p.id, p.ageYears, p.ageMonths]))).toEqual([['g1', 10, 6], ['g2', 11, 6]]);
});

test('zmiana daty tam i z powrotem przelicza pomiar z dniem i spożycie', async ({ page }) => {
  const f = await formularz(page, { dobInput: '15-06-2015', weight: '43' });
  await dodajPomiar(f, { dzien: '2025-12-15', wzrost: '140', masa: '40' });
  await dodajPomiar(f, { dzien: '2026-06-22', wzrost: '143', masa: '52' });
  const stara = ['10|6|140|40', '11|0|143|52'], nowa = ['11|6|140|40', '12|0|143|52'];
  await expect.poll(() => stan(f)).toMatchObject({ adv: stara, spozycie: stara, kcal: 1486 });
  const przed = await stan(f);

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
  await info(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-informacja');

  await wpisz(f, { dobInput: '15-06-2015' });
  await expect.poll(() => stan(f)).toEqual(przed);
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

  await openPatientOverview(f, ids.a);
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
