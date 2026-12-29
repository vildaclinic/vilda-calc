import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-WIEK-PO-ZMIANIE-DATY: dwie daty wpisane w dwóch oknach oraz ręczna poprawka wieku wizyty bez pewnego dnia. Osoby są fikcyjne.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 30_000,
  ...(process.env.WIEK_ZRZUTY && { deviceScaleFactor: 2 }) });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => window.VildaFileExport?.setAutoBackupEnabled?.(false), { once: true }));
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  page.on('dialog', dialog => dialog.accept());
});
const UID = 'm-00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
// Wizyta z 15.12.2025 (140 cm) z pomiarem z 15.12.2024 (134 cm). Kartoteka bez daty urodzenia.
function osoba(user = {}, zmiany = {}) {
  const p = fictionalPatient({ firstName: 'Bazowy', age: 11, height: 140, weight: 40 });
  delete p.chartCreator; delete p.zscore.x; delete p.user.dobISO;
  Object.assign(p.user, { age: 10, ageMonths: 6, measuredAtISO: '2025-12-15' }, user);
  p.advanced.data.currentAgeMonths = 126;
  p.advanced.data.measurements = [{ ageMonths: 114, height: 134, weight: 35, dateISO: '2024-12-15', uid: UID }];
  return Object.assign(p, zmiany);
}
const LECZENIE = {
  ghTherapyPoints: [{ id: 'g1', type: 'start', ageYears: 9, ageMonths: 10, height: 136, weight: 36, dose: 1, doseUnit: 'mg', dateISO: '2025-04-20' }],
  obesityTherapyPoints: [{ id: 'o1', type: 'start', ageYears: 9, ageMonths: 6, weight: 35, height: 134, bmi: 19.5, dateISO: '2024-12-15', drug: '', substance: '', dose: '' }],
  bisphosTherapyPoints: [{ id: 'b1', type: 'start', ageYears: 9, ageMonths: 8, weight: 37, indication: 'oi', drug: 'pamifos', dosePerKg: 1, cycleDays: 3, dateISO: '2025-02-20' }] };
const G2 = { pubertyAssessment: { version: 1, sex: 'M', observations: { G: { stage: 2, sex: 'M', ageMonths: 120, observedAtISO: '2025-06-20', source: 'clinician-entry' }, Th: null, P: null } } };
const wizyty = (f, id) => f.evaluate(async i => (await window.VildaVault.getPatientVisits(i)).map(r => r.payload), id);
const stanWizyty = (f, id) => f.evaluate(i => { const v = window.VildaHomeEncounter.state(i); return v.busy ? 'zajęta' : v.mode; }, id);
async function wpisz(f, pola) {
  for (const [id, tekst] of Object.entries(pola)) { await f.locator('#' + id).fill(tekst); await f.locator('#' + id).press('Tab'); }
  await f.waitForTimeout(1500);
}
async function otworzDocPro(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const f = await shellFrame(page, 'DocPro');
  await readyForPatient(f);
  const potwierdzenie = f.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(f.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return f;
}
const naStart = async page => { await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click(); await page.waitForTimeout(2500); };
// Po powrocie Start pokazuje ekran główny albo wizytę; zakończyć można z obu.
async function zakoncz(f, id) {
  await f.getByRole('button', { name: 'Zakończ wizytę', exact: true }).filter({ visible: true }).first().click();
  await expect.poll(() => stanWizyty(f, id), { timeout: 60_000 }).toBe('browse');
}
const uwaga = f => f.locator('[data-dob-measurements="check"]');

for (const [opis, leczenie, f5] of [['zwykła', false, false], ['z punktami leczenia i oceną pokwitania', true, false], ['z F5 w trakcie wpisu', true, true]]) {
  test(`Start 2014, DocPro 2013, zakończenie na Starcie: ${opis}`, async ({ page }) => {
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
      { a: osoba(leczenie ? G2 : {}, leczenie ? structuredClone(LECZENIE) : {}), b: fictionalPatient({ firstName: 'Beata' }) });
    await openPatientOverview(start, ids.a);
    await openVisitAnalysis(start, 'new');
    await wpisz(start, { age: '12', ageMonths: '0', height: '146', weight: '46' });
    await wpisz(start, { dobInput: '15-06-2014' });
    let docpro = await otworzDocPro(page);
    await docpro.waitForTimeout(1500);
    // Samoczynny zapis sesji między pełną datą a końcem jej wpisu: nowa data przy dawnym wieku pomiarów.
    await docpro.locator('#dobInput').fill('15-06-2013');
    expect(await docpro.evaluate(() => window.saveMainSessionNow({ force: true }))).toBe(true);
    if (f5) {
      await page.reload();
      docpro = await shellFrame(page, 'DocPro');
      await readyForPatient(docpro);
      await expect(docpro.locator('#dobInput')).toHaveValue('15-06-2013');
      await docpro.waitForTimeout(4000);
    } else {
      await docpro.locator('#dobInput').press('Tab');
      await docpro.waitForTimeout(1500);
    }
    await naStart(page);
    const f = await shellFrame(page, 'Start');
    await readyForPatient(f);
    await zakoncz(f, ids.a);
    const zapis = (await wizyty(f, ids.a)).find(p => p.user.height === 146);
    const mies = lista => lista.map(p => p.ageYears * 12 + p.ageMonths);
    expect(zapis.user).toMatchObject({ dobISO: '2013-06-15', age: 13, ageMonths: 6 });
    // Wiersz punktu GH (136 cm) ma własny zapis w punktach leczenia.
    const wzrost = l => l.filter(m => m.height !== 136).map(m => [m.ageMonths, m.height]).sort((a, b) => a[0] - b[0]);
    expect(wzrost(zapis.advanced.data.measurements)).toEqual([[138, 134], [150, 140]]);
    expect(wzrost(zapis.intake.history)).toEqual([[138, 134], [150, 140], [162, 146]]);
    if (!leczenie) expect(Math.round(zapis.intake.estKcalPerDay)).toBe(2308);
    if (leczenie) {
      expect([mies(zapis.ghTherapyPoints), mies(zapis.obesityTherapyPoints), mies(zapis.bisphosTherapyPoints)]).toEqual([[142], [138], [140]]);
      expect(zapis.user.pubertyAssessment.observations.G.ageMonths).toBe(144);
    }
  });
}

const PROSBA = 'Nie przeliczono wieku przy pomiarach, bo nie ma pewnego dnia bieżącego pomiaru. Sprawdź jego wiek. Aby go zmienić, wyczyść datę urodzenia i wpisz wiek. Datę dodaj potem w „Edytuj pacjenta”.';
const HISTORIA = 'Zmieniono wiek bieżącego pomiaru, ale nie wiek przy wcześniejszych pomiarach (liczba: 1). Tempo wzrastania może być błędne. Popraw wiek tych pomiarów w Gabinecie, w „Dane i pomiary”.';
const kosc = f => f.evaluate(() => {
  const k = window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.boneAgeContext, o = x => x && [x.years, x.atAgeMonths];
  return { pole: document.getElementById('advBoneAge').value, wizyta: o(k.current), ostatni: o(k.last) };
});
// Wizyta bez pewnego dnia: badanie kostne 10 lat, wpisana data i wyczyszczenie jej, jak prosi aplikacja.
async function wyczyscDate(f, id) {
  await openPatientOverview(f, id);
  await openVisitAnalysis(f, 'restore');
  await f.evaluate(() => { const e = document.getElementById('advBoneAge'); e.value = '10'; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); });
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect(uwaga(f)).toHaveText(PROSBA);
  await wpisz(f, { dobInput: '' });
  await expect(uwaga(f)).toHaveText(PROSBA);
}
const bezDnia = shell => page => createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true }, { a: osoba({ measuredAtISO: undefined }), b: fictionalPatient({ firstName: 'Beata' }) });

test('ręczna poprawka wieku: prośba nie znika po pierwszej cyfrze, potem dotyczy dawnych pomiarów i znika po ich poprawieniu', async ({ page }) => {
  const { frame: f, ids } = await bezDnia(false)(page);
  await wyczyscDate(f, ids.a);
  const lata = f.locator('#age');
  for (const tekst of ['', '1']) { await lata.fill(tekst); await expect(uwaga(f)).toHaveText(PROSBA); }
  await wpisz(f, { age: '11' });
  await expect(uwaga(f)).toHaveText(HISTORIA);
  await lata.fill('');
  await expect(uwaga(f)).toHaveText(PROSBA);
  await wpisz(f, { age: '10', ageMonths: '6' });
  await expect(uwaga(f)).toBeHidden(); // wiek jak w zapisie: historia jest z nim zgodna
  await wpisz(f, { ageMonths: '9' });
  await expect(uwaga(f)).toHaveText(HISTORIA);
  await wpisz(f, { age: '11', ageMonths: '6' });
  await expect(uwaga(f)).toHaveText(HISTORIA);
  expect(await kosc(f)).toEqual({ pole: '10', wizyta: [10, 138], ostatni: null });
  await uwaga(f).scrollIntoViewIfNeeded();
  if (process.env.WIEK_ZRZUTY) await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/komputer-poprawka-wieku.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await uwaga(f).scrollIntoViewIfNeeded();
  expect(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (process.env.WIEK_ZRZUTY) await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/telefon-poprawka-wieku.png` });
  await page.setViewportSize({ width: 1280, height: 800 });

  // Wskazana droga działa: „Pomiary i obliczenia” → „Dane i pomiary”.
  await f.getByRole('button', { name: 'Pomiary i obliczenia', exact: true }).filter({ visible: true }).first().click();
  const okno = f.locator('dialog[open]').filter({ has: f.getByRole('tab', { name: 'Dane i pomiary', exact: true }) });
  await okno.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  await okno.locator('[data-growth-history-field="0"]').first().fill('10');
  await okno.getByRole('button', { name: 'Zastosuj', exact: false }).last().click();
  await expect(uwaga(f)).toBeHidden();
  await zakoncz(f, ids.a);
  const [zapis] = await wizyty(f, ids.a);
  expect(zapis.advanced.data.measurements.map(m => m.ageMonths)).toEqual([126]);
  expect(zapis.advanced.data.growthVelocity).toBeCloseTo(6);
  expect(zapis.intake.history.map(m => m.ageMonths).sort()).toEqual([126, 138]);
});

test('ręczna poprawka wieku przechodzi do DocPro, przez Klirens i F5; nie przechodzi na inną wizytę', async ({ page }) => {
  const sejf = await bezDnia(true)(page), { ids } = sejf;
  let start = sejf.frame;
  await wyczyscDate(start, ids.a);
  await (await visibleChromeMenu(page)).locator('a[href="kalkulator-klirens.html"]').first().evaluate(e => e.click());
  await page.waitForTimeout(4000);
  await naStart(page);
  await expect(uwaga(start)).toHaveText(PROSBA);
  const docpro = await otworzDocPro(page);
  await expect(uwaga(docpro)).toHaveText(PROSBA);
  await wpisz(docpro, { age: '11', ageMonths: '6' });
  await expect(uwaga(docpro)).toHaveText(HISTORIA);
  expect(await kosc(docpro)).toEqual({ pole: '10', wizyta: [10, 138], ostatni: null });
  await naStart(page);
  await expect(uwaga(start)).toHaveText(HISTORIA);
  await page.reload();
  start = await shellFrame(page, 'Start');
  await readyForPatient(start);
  await expect(uwaga(start)).toHaveText(HISTORIA);
  expect(await kosc(start)).toEqual({ pole: '10', wizyta: [10, 138], ostatni: null });
  await zakoncz(start, ids.a);
  expect((await wizyty(start, ids.a))[0].advanced).toMatchObject({ boneAgeYears: 10, boneAgeContext: { current: { years: 10, atAgeMonths: 138 }, last: null } });

  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.waitForTimeout(1500);
  await expect(uwaga(start)).toBeHidden();
  await wpisz(start, { age: '12', ageMonths: '0' });
  expect(await kosc(start)).toEqual({ pole: '', wizyta: null, ostatni: [10, 138] });
});
