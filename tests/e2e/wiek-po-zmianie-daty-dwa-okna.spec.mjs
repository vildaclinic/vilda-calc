import { createServer } from 'node:http';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { analysis, fill, openEdit, openTreatment, point, quiet } from '../support/gh-punkty-karta-r3.mjs';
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
const uwaga = f => f.locator('[data-dob-measurements="check"]'), info = f => f.locator('[data-dob-measurements="info"]');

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
const TEMPO = 'Zmieniono tylko wiek bieżącego pomiaru, więc tempo wzrastania może być błędne. ';
const HISTORIA = TEMPO + 'Popraw wiek wcześniejszych pomiarów (liczba: 1) w Gabinecie, w „Dane i pomiary”.';
const GH = 'Popraw wiek punktów leczenia GH (liczba: 1) w Karcie pacjenta, w „Punkty leczenia”.';
const OTYLOSC = 'Popraw wiek punktów leczenia otyłości (liczba: 1) w DocPro, w „Leczenie otyłości”.';
const BISFOSFONIANY_1 = 'Sprawdź wiek punktów leczenia bisfosfonianami (liczba: 1).';
const oceny = ile => `Sprawdź wiek wcześniejszych ocen pokwitania (liczba: ${ile}). Ocen z podanym dniem nie usuwaj: ich wiek przeliczy nowa wizyta, gdy dodasz datę urodzenia w „Edytuj pacjenta”.`;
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

const POKWITANIE = { measuredAtISO: undefined, pubertyAssessment: { version: 1, sex: 'M', observations: {
  G: { stage: 2, sex: 'M', ageMonths: 120, observedAtISO: '2025-06-20', source: 'clinician-entry' }, Th: null,
  P: { stage: 1, sex: 'M', ageMonths: 118, observedAtISO: null, source: 'clinician-entry' } } } };
async function usunOcene(f, os) {
  await f.locator('#tannerToggleBtn').click();
  const okno = f.locator('#vhomePubertyDialog');
  await okno.locator(`[data-puberty-select-axis="${os}"]`).selectOption('');
  await okno.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
  await expect(okno).toBeHidden();
}
async function poprawWiersz(f, lata) {
  await f.locator('[data-growth-open="data"]').click();
  const okno = f.locator('dialog[open]').filter({ has: f.getByRole('tab', { name: 'Dane i pomiary', exact: true }) });
  await okno.locator('[data-growth-history-field="0"]:not([disabled])').first().fill(lata);
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
}

test('ręczna poprawka wieku: pomiar, punkt GH i oceny pokwitania mają własne prośby, które gasną osobno', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba(POKWITANIE, { ghTherapyPoints: [point('g1', 'start', 9, 10, 36, 136, 0.8)],
      obesityTherapyPoints: structuredClone(LECZENIE.obesityTherapyPoints), bisphosTherapyPoints: structuredClone(LECZENIE.bisphosTherapyPoints) }), b: fictionalPatient({ firstName: 'Beata' }) });
  await wyczyscDate(f, ids.a);
  await wpisz(f, { age: '11', ageMonths: '6' });
  // Wiersz punktu GH nie wchodzi do liczby pomiarów z „Dane i pomiary”.
  await expect(uwaga(f)).toHaveText([HISTORIA, GH, OTYLOSC, BISFOSFONIANY_1, oceny(2)].join(' '));
  await uwaga(f).scrollIntoViewIfNeeded();
  if (process.env.WIEK_ZRZUTY) await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/komputer-poprawka-wszystkie.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await uwaga(f).scrollIntoViewIfNeeded();
  expect(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (process.env.WIEK_ZRZUTY) await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/telefon-poprawka-wszystkie.png` });
  await page.setViewportSize({ width: 1280, height: 800 });

  await poprawWiersz(f, '10');
  await expect(uwaga(f)).toHaveText([TEMPO.trim(), GH, OTYLOSC, BISFOSFONIANY_1, oceny(2)].join(' '));
  // Zwykły zapis bez kończenia wizyty nie gasi pozostałych próśb.
  expect(await f.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' })).saved)).toBe(true);
  await quiet(f, ids.a);
  await f.waitForTimeout(1500);
  await expect(uwaga(f)).toHaveText([TEMPO.trim(), GH, OTYLOSC, BISFOSFONIANY_1, oceny(2)].join(' '));
  await usunOcene(f, 'P');
  await expect(uwaga(f)).toHaveText([TEMPO.trim(), GH, OTYLOSC, BISFOSFONIANY_1, oceny(1)].join(' '));

  await openTreatment(f);
  const okno = await openEdit(f, 'g1');
  await fill(okno, { lata: '10', miesiace: '10' });
  await okno.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(okno).toBeHidden();
  await expect.poll(() => f.evaluate(() => window.ghTherapyPoints.map(p => p.ageYears * 12 + p.ageMonths))).toEqual([130]);
  await quiet(f, ids.a); // zapis wizyty po oknie punktu zamyka okna szczegółów
  await analysis(f);
  await expect(uwaga(f)).toHaveText(['Zmieniono tylko wiek bieżącego pomiaru.', OTYLOSC, BISFOSFONIANY_1, oceny(1)].join(' '));
  await f.waitForTimeout(1500);
  await expect(uwaga(f)).toHaveText(['Zmieniono tylko wiek bieżącego pomiaru.', OTYLOSC, BISFOSFONIANY_1, oceny(1)].join(' '));
  await zakoncz(f, ids.a); // ocena z dniem zostaje: prośba gaśnie z końcem wizyty
  await expect(uwaga(f)).toHaveText('');
  expect((await wizyty(f, ids.a))[0].user.pubertyAssessment.observations.G).toMatchObject({ stage: 2, ageMonths: 120 });
});

// Prośba obiecuje, że ocenę z dniem przeliczy nowa wizyta po dodaniu daty do kartoteki. Pacjent ma jedną wizytę.
// „Edytuj pacjenta”: data urodzenia dodana do kartoteki.
async function dodajDate(f) {
  await f.getByRole('button', { name: 'Opcje', exact: true }).filter({ visible: true }).first().click();
  await f.getByRole('button', { name: 'Edytuj pacjenta', exact: true }).filter({ visible: true }).first().click();
  const data = f.getByPlaceholder('DD-MM-RRRR (opcjonalnie)');
  await data.fill('15-06-2014');
  await data.press('Tab');
  await f.getByRole('button', { name: 'Zapisz zmiany' }).filter({ visible: true }).last().click();
  await expect(data).toBeHidden({ timeout: 30_000 });
}

test('ocenę pokwitania z dniem przelicza nowa wizyta po dodaniu daty w kartotece, a ocena bez dnia zostaje', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: osoba(POKWITANIE), b: fictionalPatient({ firstName: 'Beata' }) });
  const osie = () => f.evaluate(() => { const o = window.VildaPubertyAssessmentState.capture().raw.observations; return [o.G.stage, o.G.ageMonths, o.P.stage, o.P.ageMonths]; });
  await wyczyscDate(f, ids.a);
  await wpisz(f, { age: '11', ageMonths: '6' });
  await expect(uwaga(f)).toHaveText([HISTORIA, oceny(2)].join(' '));
  await zakoncz(f, ids.a);
  expect(await osie()).toEqual([2, 120, 1, 118]);
  const zapisane = await wizyty(f, ids.a);
  expect(zapisane).toHaveLength(1);

  await dodajDate(f);
  await openVisitAnalysis(f, 'new');
  await expect.poll(osie).toEqual([2, 132, 1, 118]);
  expect(await wizyty(f, ids.a)).toEqual(zapisane); // zapisana wizyta bez zmian
});

test('ręczna poprawka wieku: prośby o punkty otyłości i bisfosfonianów gasną w DocPro, a zakończenie tam kończy poprawkę', async ({ page }) => {
  const { obesityTherapyPoints, bisphosTherapyPoints } = structuredClone(LECZENIE);
  const p = osoba({ measuredAtISO: undefined, ...structuredClone(G2) }, { obesityTherapyPoints, bisphosTherapyPoints });
  p.advanced.data.measurements = [];
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: p, b: fictionalPatient({ firstName: 'Beata' }) });
  await wyczyscDate(start, ids.a);
  await wpisz(start, { age: '11', ageMonths: '6' });
  const tekst = (...prosby) => ['Zmieniono tylko wiek bieżącego pomiaru.', ...prosby, oceny(1)].join(' ');
  await expect(uwaga(start)).toHaveText(tekst(OTYLOSC, BISFOSFONIANY_1));
  const docpro = await otworzDocPro(page);
  await expect(uwaga(docpro)).toHaveText(tekst(OTYLOSC, BISFOSFONIANY_1));
  await docpro.locator('#toggleObesityTherapy').click();
  await docpro.locator('#obesityTabMonBtn').click();
  await docpro.locator('#obesityTherapyTableWrap .obm-edit').click();
  await docpro.locator('#obesityAge').fill('10');
  await docpro.locator('#obesityMonitorSection .obm-visit [data-typ="start"]').click();
  await expect.poll(() => docpro.evaluate(() => window.obesityTherapyPoints.map(x => x.ageYears))).toEqual([10]);
  await expect(uwaga(docpro)).toHaveText(tekst(BISFOSFONIANY_1));
  await docpro.locator('#toggleBisphos').click();
  await docpro.locator('#bisphosTabMonBtn').click();
  await docpro.locator('#bisphosTherapyTbody .bpm-del').click();
  await expect(uwaga(docpro)).toHaveText(tekst());
  await naStart(page);
  await expect(uwaga(start)).toHaveText(tekst());

  // Ostatnią prośbę kończy zakończenie wizyty w DocPro.
  await otworzDocPro(page);
  await expect(uwaga(docpro)).toHaveText(tekst());
  await page.locator('#docproVisitToggleSidebar').click();
  await page.locator('#docproFinishVisitSidebar').click();
  await expect.poll(() => stanWizyty(start, ids.a), { timeout: 60_000 }).toBe('browse');
  await start.waitForTimeout(1500);
  await expect(uwaga(start)).toHaveText('');
  expect(await start.evaluate(() => sessionStorage.getItem('vildaDobPoprawkaWiekuV1'))).toBeNull();
  await bezKomunikatuWDocPro(page, start, ids.a);
});

// DocPro po zakończeniu: od razu, po powrocie do niego i w nowej wizycie.
async function bezKomunikatuWDocPro(page, start, id, naStarcie = '') {
  const docpro = await shellFrame(page, 'DocPro'), czysto = async () => {
    await docpro.waitForTimeout(2500);
    await expect(uwaga(docpro)).toHaveText('');
    await expect(info(docpro)).toHaveText('');
  };
  await czysto();
  await naStart(page);
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'browse', { timeout: 60_000 });
  await czysto();
  await naStart(page);
  await openPatientOverview(start, id);
  if (naStarcie) await dodajDate(start);
  await openVisitAnalysis(start, 'new');
  if (naStarcie) await expect(info(start)).toContainText(naStarcie);
  await otworzDocPro(page);
  await czysto();
  await naStart(page);
  if (naStarcie) await expect(info(start)).toContainText(naStarcie); // prawdziwy komunikat nowej wizyty zostaje
}

for (const gdzie of ['DocPro', 'Start']) {
  test(`ręczna poprawka wieku: prośba w DocPro trwa przez F5 i zapis, a gaśnie po zakończeniu (${gdzie}) i w nowej wizycie`, async ({ page }) => {
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba({ measuredAtISO: undefined }), b: fictionalPatient({ firstName: 'Beata' }) });
    await wyczyscDate(frame, ids.a);
    await wpisz(frame, { age: '11', ageMonths: '6' });
    await otworzDocPro(page);
    await page.reload();
    const docpro = await shellFrame(page, 'DocPro');
    await readyForPatient(docpro);
    await expect(uwaga(docpro)).toHaveText(HISTORIA);
    await naStart(page);
    const start = await shellFrame(page, 'Start');
    await readyForPatient(start);
    await expect(uwaga(start)).toHaveText(HISTORIA);
    await otworzDocPro(page);
    expect(await docpro.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' })).saved)).toBe(true);
    await docpro.waitForTimeout(3000);
    await expect(uwaga(docpro)).toHaveText(HISTORIA);
    if (gdzie === 'DocPro') {
      await finishDocProVisit(docpro);
      await expect.poll(() => stanWizyty(start, ids.a), { timeout: 60_000 }).toBe('browse');
    } else {
      await naStart(page);
      await zakoncz(start, ids.a);
    }
    await bezKomunikatuWDocPro(page, start, ids.a, 'przeliczono według daty urodzenia 15-06-2014.');
  });
}

for (const [opis, user, pokazany] of [['pierwotna prośba', { measuredAtISO: undefined }, f => expect(uwaga(f)).toHaveText(PROSBA)],
  ['informacja o przeliczeniu', {}, f => expect(info(f)).toContainText('Liczba pomiarów: ')]]) {
  test(`zakończenie na Starcie bez wcześniejszego zapisu gasi w DocPro także: ${opis}`, async ({ page }) => {
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba(user), b: fictionalPatient({ firstName: 'Beata' }) });
    await openPatientOverview(start, ids.a);
    await openVisitAnalysis(start, 'restore');
    const docpro = await otworzDocPro(page);
    await wpisz(docpro, { dobInput: '15-06-2014' });
    await pokazany(docpro);
    await naStart(page);
    await otworzDocPro(page);
    await docpro.waitForTimeout(1500);
    await pokazany(docpro); // w trwającej wizycie zostaje
    await naStart(page);
    await zakoncz(start, ids.a);
    await bezKomunikatuWDocPro(page, start, ids.a);
  });
}

test('ręczna poprawka wieku: data wpisana potem na Starcie gasi prośbę w DocPro', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba({ measuredAtISO: undefined }), b: fictionalPatient({ firstName: 'Beata' }) });
  await wyczyscDate(start, ids.a);
  await wpisz(start, { age: '11', ageMonths: '6' });
  const docpro = await otworzDocPro(page);
  await expect(uwaga(docpro)).toHaveText(HISTORIA);
  await naStart(page);
  await openPatientOverview(start, ids.a); // otwarta wizyta zostaje
  await showResumedVisitAnalysis(start);
  await expect(uwaga(start)).toHaveText(HISTORIA);
  await wpisz(start, { dobInput: '15-06-2014' });
  await expect(uwaga(start)).toHaveText(PROSBA);
  await otworzDocPro(page);
  await docpro.waitForTimeout(1500);
  await expect(uwaga(docpro)).not.toContainText('Zmieniono tylko wiek');
});

test('ręczna poprawka wieku bez dawnych pomiarów: prośba o ocenę pokwitania z dniem zostaje po F5 i nie blokuje zapisu', async ({ page }) => {
  const p = osoba(structuredClone(POKWITANIE));
  p.advanced.data.measurements = [];
  p.user.pubertyAssessment.observations.P = null;
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, { a: p, b: fictionalPatient({ firstName: 'Beata' }) });
  await wyczyscDate(f, ids.a);
  await wpisz(f, { age: '11', ageMonths: '6' });
  const tekst = 'Zmieniono tylko wiek bieżącego pomiaru. ' + oceny(1);
  await expect(uwaga(f)).toHaveText(tekst);
  if (process.env.WIEK_ZRZUTY) for (const [nazwa, width, height] of [['telefon', 390, 844], ['komputer', 1440, 1000]]) {
    await page.setViewportSize({ width, height });
    await uwaga(f).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/${nazwa}-prosba-oceny.png` });
  }
  await page.reload();
  await readyForPatient(f);
  await expect(uwaga(f)).toHaveText(tekst);
  await zakoncz(f, ids.a);
  await f.waitForTimeout(1500);
  await expect(uwaga(f)).toHaveText(''); // zakończona wizyta nie prosi
  expect(await f.evaluate(() => sessionStorage.getItem('vildaDobPoprawkaWiekuV1'))).toBeNull();
  const [zapis] = await wizyty(f, ids.a);
  expect(zapis.user).toMatchObject({ age: 11, ageMonths: 6 });
  expect(zapis.user.pubertyAssessment.observations.G).toMatchObject({ stage: 2, ageMonths: 120, observedAtISO: '2025-06-20' }); // bez przeliczania
});

test('Free: prośba podaje nazwę przycisku z tej karty pacjenta', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true },
    { a: osoba(POKWITANIE), b: fictionalPatient({ firstName: 'Beata' }) });
  await loadPatient(f, ids.a, 'restore');
  await wpisz(f, { dobInput: '15-06-2014' });
  await expect(uwaga(f)).toHaveText(PROSBA.replace('„Edytuj pacjenta”', '„Edytuj dane pacjenta”'));
  await f.locator('#dobClear').click();
  await wpisz(f, { age: '11', ageMonths: '6' });
  await expect(uwaga(f)).toHaveText(TEMPO + 'Popraw wiek wcześniejszych pomiarów (liczba: 1). Sprawdź wiek wcześniejszych ocen pokwitania (liczba: 2).');
  await page.getByText('Karta pacjenta', { exact: false }).filter({ visible: true }).first().click();
  await expect(f.getByRole('button', { name: 'Edytuj dane pacjenta', exact: true })).toBeVisible();
});

test('aplikacja osadzona w obcej stronie: „Wyczyść” usuwa datę urodzenia i wiek', async ({ page, baseURL }) => {
  page.on('dialog', dialog => dialog.accept());
  // Inny port to inne pochodzenie: strona nadrzędna nie jest częścią aplikacji.
  const host = createServer((request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(`<iframe src="${baseURL}/index.html" width="1200" height="700"></iframe>`);
  });
  await new Promise(resolve => { host.listen(0, '127.0.0.1', resolve); });
  page.on('close', () => host.close());
  await page.goto(`http://127.0.0.1:${host.address().port}/`);
  const frame = page.frameLocator('iframe');
  await expect.poll(() => frame.locator('body').evaluate(() => typeof window.clearAllData === 'function' && Boolean(window.VildaDobAge)
    && !window.__vildaPersistRestoring).catch(() => false), { timeout: 30_000 }).toBe(true);
  await expect(async () => {
    await frame.locator('#dobInput').evaluate(field => {
      field.value = '15-06-2014';
      for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
    });
    await expect(frame.locator('#age')).not.toHaveValue('', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  expect(await frame.locator('body').evaluate(() => { try { return Boolean(window.parent.document); } catch { return false; } })).toBe(false);
  await frame.locator('body').evaluate(() => window.clearAllData());
  await expect(frame.locator('#dobInput')).toHaveValue('');
  await expect(frame.locator('#age')).toHaveValue('');
});
