import { expect, test } from '../support/test-czas.mjs';
import { bezBaneraZgody, otworzSejf, wybierzBadanie } from '../support/lab-historia-dane.mjs';

// LAB-DATA-BADANIA (decyzja właściciela z 2026-12-28): po wybraniu wcześniejszej daty w oknie „Przypnij wynik”
// pojedyncze badanie ocenia wynik dla wieku pacjenta w dniu badania. Wzorcem jest rówieśnik: pacjent, który
// ten wiek ma dziś, oceniony zwykłą drogą. Prawdziwy fikcyjny sejf, zegar stron 17.06.2026, dane fikcyjne.
test.use({ serviceWorkers: 'block' });
test.setTimeout(120_000);

const DZIS = '2026-06-17', DAWNO = '2024-01-10';
// Dziś 12 l 11 m; 10.01.2024 miał 10 l 6 m.
const JAN = { name: 'Fikcyjny Jan', sex: 'M', age: 12, ageMonths: 11, dobISO: '2013-06-20' };
const ROWIESNIK = { name: 'Fikcyjny Rówieśnik', sex: 'M', age: 10, ageMonths: 6, dobISO: '2015-12-10' };

async function wczytaj(page, dane, stadium = null) {
  const patientId = await page.evaluate(async d => (await window.VildaVault.savePatient({ name: d.name, user: d }, { dedup: false })).patientId, dane);
  await page.evaluate(({ pid, dane, stadium, dzis }) => {
    sessionStorage.setItem('vildaCurrentPatientId', pid);
    window.VildaPersistence.writeShared(dane, { force: true });
    const user = { ...dane, measuredAtISO: dzis };
    if (stadium) {
      user.pubertyAssessment = { version: 1, sex: dane.sex, observations: { G: { stage: stadium.G, sex: dane.sex,
        observedAtISO: stadium.data, ageMonths: stadium.wiekMies, source: 'clinician-entry' }, Th: null, P: null } };
      user.pubertyAssessmentVisit = { version: 1, visitId: 'e2e-wizyta', ownerPatientId: pid, currentAxes: stadium.data === dzis ? ['G'] : [],
        reference: { sex: dane.sex, ageMonths: dane.age * 12 + dane.ageMonths, measuredAtISO: dzis } };
    }
    window.VildaPersistence.writeMainSession({ version: 1, user });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: pid } }));
  }, { pid: patientId, dane, stadium, dzis: DZIS });
  return patientId;
}

async function wpisz(page, id, szukaj, wartosc, jednostka) {
  await page.locator('#labClearBtn').click();
  await wybierzBadanie(page, id, szukaj);
  if (jednostka) await page.locator('#labUnit').selectOption(jednostka);
  await page.locator('#labValue').fill(wartosc);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).toBeVisible();
}
const zmienDate = (page, data) => page.locator('#labPinDate').fill(data);
async function zapisz(page, patientId, id) {
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(pid => window.VildaVault.listPatientNotesForPatient(pid), patientId);
  return notes.filter(n => n.labResult?.testKey === id);
}
async function otworz(page) {
  await bezBaneraZgody(page);
  await otworzSejf(page, '/przelicznik-jednostek.html');
}
const wiek = page => page.locator('#labPinDated');

test('inhibina B z wcześniejszą datą: ocena dla wieku w dniu badania, taka jak u rówieśnika; strona i data dzisiejsza bez zmian', async ({ page }) => {
  await otworz(page);
  const rowiesnik = await wczytaj(page, ROWIESNIK);
  await wpisz(page, 'inhibin_b', 'Inhibina B', '150', 'pg/mL');
  const [wzor] = await zapisz(page, rowiesnik, 'inhibin_b');

  const jan = await wczytaj(page, JAN);
  await wpisz(page, 'inhibin_b', 'Inhibina B', '150', 'pg/mL');
  await expect(wiek(page)).toBeHidden();
  const dzis = await page.locator('#labPinAssessment').innerText();
  await zmienDate(page, DAWNO);
  await expect(wiek(page)).toHaveText('Oceniono dla wieku w dniu badania: 10 lat i 6 mies.');
  await expect(page.locator('#labPinAssessment')).not.toContainText('wymaga ponownej oceny');
  await expect(page.locator('#labPinAssessmentDateNote')).toBeHidden();
  // Powrót na dziś przywraca ocenę z chwili otwarcia okna.
  await zmienDate(page, DZIS);
  await expect(wiek(page)).toBeHidden();
  expect(await page.locator('#labPinAssessment').innerText()).toBe(dzis);
  await zmienDate(page, DAWNO);
  const [note] = await zapisz(page, jan, 'inhibin_b');
  expect(note.clinicalDateISO).toBe(DAWNO);
  expect(note.labResult.assessment).toMatchObject({ status: 'recorded', reasonCodes: [] });
  expect(note.labResult.assessment.evaluation).toEqual(wzor.labResult.assessment.evaluation);
  const strona = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation);
  expect(strona.input.age).toMatchObject({ years: 12, months: 11 });
  expect(strona.referencePreview.byAge.range).not.toEqual(wzor.labResult.assessment.evaluation.referencePreview.byAge.range);
});

test('AMH i TSH z wcześniejszą datą: odniesienie i zakres dla wieku w dniu badania', async ({ page }) => {
  await otworz(page);
  const rowiesnik = await wczytaj(page, ROWIESNIK);
  await wpisz(page, 'amh', 'AMH', '40', 'pmol/L');
  const [amhWzor] = await zapisz(page, rowiesnik, 'amh');
  await wpisz(page, 'tsh', 'TSH', '2,5', 'mIU/L');
  const [tshWzor] = await zapisz(page, rowiesnik, 'tsh');

  const jan = await wczytaj(page, JAN);
  await wpisz(page, 'amh', 'AMH', '40', 'pmol/L');
  await zmienDate(page, DAWNO);
  await expect(wiek(page)).toHaveText('Oceniono dla wieku w dniu badania: 10 lat i 6 mies.');
  await expect(page.locator('#labPinHormoneReference')).not.toContainText('zmieniono wynik lub datę');
  const [amh] = await zapisz(page, jan, 'amh');
  expect(amh.labResult.hormoneReference.status).toBe('recorded');
  for (const pole of ['reference', 'measurement', 'context']) expect(amh.labResult.hormoneReference[pole]).toEqual(amhWzor.labResult.hormoneReference[pole]);

  await wpisz(page, 'tsh', 'TSH', '2,5', 'mIU/L');
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinRange')).toContainText('10 l 6 m');
  await expect(page.locator('#labPinRangeDateNote')).toBeHidden();
  const [tsh] = await zapisz(page, jan, 'tsh');
  expect(tsh.labResult.range.range).toEqual(tshWzor.labResult.range.range);
  expect(tsh.labResult.range.patient).toEqual(tshWzor.labResult.range.patient);
});

test('LH: stadium z innego dnia liczy się dopiero po potwierdzeniu, dla każdej daty osobno; stadium z dnia badania bez pytania', async ({ page }) => {
  await otworz(page);
  const jan = await wczytaj(page, JAN, { G: 3, data: DZIS, wiekMies: 155 });
  await wpisz(page, 'lh', 'LH', '2,5', 'IU/L');
  const etap = page.locator('#labPinAssessment [data-comparison="stage"]');
  await expect(etap).toHaveCount(1);
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinDatedStage')).toContainText('Czy w dniu badania, 10.01.24, stadium też było G3?');
  await expect(etap).toHaveCount(0);
  await page.locator('#labPinDatedStageYes').click();
  await expect(page.locator('#labPinDatedStage')).toContainText('Potwierdzono dla dnia badania: G3.');
  await expect(etap).toHaveCount(1);
  await zmienDate(page, '2024-01-11');
  await expect(page.locator('#labPinDatedStageYes')).toBeVisible();
  await expect(etap).toHaveCount(0);
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinDatedStageYes')).toBeHidden();
  const [note] = await zapisz(page, jan, 'lh');
  expect(note.labResult.assessment.status).toBe('recorded');
  expect(note.labResult.assessment.evaluation.input).toMatchObject({ age: { years: 10, months: 6 }, puberty: { kind: 'G', stage: 3, appliesToCurrentContext: true } });
  // Potwierdzenie nie zmienia oceny pokwitania wizyty.
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession().user.pubertyAssessment.observations.G.observedAtISO)).toBe(DZIS);

  await wczytaj(page, JAN, { G: 2, data: DAWNO, wiekMies: 126 });
  await wpisz(page, 'lh', 'LH', '2,6', 'IU/L');
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinDatedStage')).toBeHidden();
  await expect(etap).toHaveCount(1);
});

test('DHEA-S: norma według Tannera dopiero po potwierdzeniu stadium', async ({ page }) => {
  await otworz(page);
  await wczytaj(page, JAN, { G: 3, data: DZIS, wiekMies: 155 });
  await wpisz(page, 'dhea_s', 'DHEA-S', '3', 'μmol/L');
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinDatedStageYes')).toBeVisible();
  const bez = await page.locator('#labPinRange').innerText();
  await page.locator('#labPinDatedStageYes').click();
  await expect(page.locator('#labPinRange')).not.toHaveText(bez);
});

test('gdy wieku w dniu badania nie da się ustalić, ocena traci ważność z podanym powodem', async ({ page }) => {
  await otworz(page);
  const bezDaty = { ...JAN };
  delete bezDaty.dobISO;
  const id = await wczytaj(page, bezDaty);
  await wpisz(page, 'inhibin_b', 'Inhibina B', '150', 'pg/mL');
  await zmienDate(page, DAWNO);
  await expect(page.locator('#labPinAssessment')).toContainText('Wynik wymaga ponownej oceny');
  await expect(wiek(page)).toContainText('Brak daty urodzenia');
  const [note] = await zapisz(page, id, 'inhibin_b');
  expect(note.labResult.assessment.status).toBe('invalidated');

  await wczytaj(page, JAN);
  await wpisz(page, 'inhibin_b', 'Inhibina B', '150', 'pg/mL');
  await zmienDate(page, '2010-01-10');
  await expect(wiek(page)).toContainText('wcześniejsza niż data urodzenia');
  await zmienDate(page, '2026-06-20');
  await expect(wiek(page)).toContainText('późniejsza niż dzisiejsza');
  await page.locator('#labPinCancel').click();

  await page.locator('#labPubertyEditPatient').click();
  await page.locator('#labPubertyAgeYears').fill('9');
  await page.locator('#labPubertyAgeYears').blur();
  await page.locator('#labPinResultBtn').click();
  await zmienDate(page, DAWNO);
  await expect(wiek(page)).toContainText('poprawiono ręcznie');
  await expect(page.locator('#labPinAssessment')).toContainText('Wynik wymaga ponownej oceny');
});

test('telefon: okno z pytaniem o stadium mieści się w ekranie', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await otworz(page);
  await wczytaj(page, JAN, { G: 3, data: DZIS, wiekMies: 155 });
  await wpisz(page, 'lh', 'LH', '2,5', 'IU/L');
  await zmienDate(page, DAWNO);
  const tak = page.locator('#labPinDatedStageYes');
  expect((await tak.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.locator('#labPinOverlay > div').evaluate(n => n.scrollWidth <= n.clientWidth)).toBe(true);
});

test('stary zapis Tannera (bez osi i daty) też wymaga potwierdzenia dla dnia badania', async ({ page }) => {
  await otworz(page);
  await wczytaj(page, { ...JAN, tannerStage: '4' });
  await wpisz(page, 'dhea_s', 'DHEA-S', '3', 'μmol/L');
  await expect(page.locator('#labPinRange')).toContainText('Tanner IV');
  await zmienDate(page, '2021-01-10');
  await expect(page.locator('#labPinDatedStage')).toContainText('stadium też było Tanner IV?');
  await expect(page.locator('#labPinRange')).not.toContainText('Tanner IV');
});

test('potwierdzenie stadium nigdy nie zmienia oceny otwartej wizyty, a stadium poprawione w przeliczniku ma własne pytanie', async ({ page }) => {
  await otworz(page);
  await wczytaj(page, JAN, { G: 2, data: DAWNO, wiekMies: 126 });
  // Otwarta wizyta z oceną G2 z dnia badania: bieżący kontekst o zasięgu „visit” i podglądany zapis do niej.
  await page.evaluate(data => {
    const real = window.VildaPubertyAssessmentContext;
    window.__zapisyWizyty = [];
    const obserwacja = { kind: 'G', stage: 2, current: true, observedAtISO: data, source: 'clinician-entry' };
    window.VildaPubertyAssessmentContext = { ...real,
      readActiveContext: arg => ({ ...real.readActiveContext(arg), available: true, scope: 'visit', canEditVisit: true, gonadal: obserwacja,
        demographics: { sex: 'M', ageYears: 12, ageMonths: 11, birthDateISO: '2013-06-20', dobISO: '2013-06-20' } }),
      editObservation: (...args) => { window.__zapisyWizyty.push(args); return { ok: true }; } };
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: sessionStorage.getItem('vildaCurrentPatientId') } }));
  }, DAWNO);
  await page.locator('#labClearBtn').click();
  await wybierzBadanie(page, 'lh', 'LH');
  await page.locator('#labValue').fill('2,5');
  // Wiek zmieniony i przywrócony: edycja stadium na stronie jest od tej chwili lokalna.
  await page.locator('#labPubertyEditPatient').click();
  for (const lata of ['11', '12']) { await page.locator('#labPubertyAgeYears').fill(lata); await page.locator('#labPubertyAgeYears').blur(); }
  await page.evaluate(() => window.VildaLabPubertyRuntime.editObservation('G', 4));
  expect(await page.evaluate(() => window.__zapisyWizyty)).toEqual([]);
  await page.locator('#labPinResultBtn').click();
  await zmienDate(page, DAWNO);
  const etap = page.locator('#labPinAssessment [data-comparison="stage"]');
  await expect(page.locator('#labPinDatedStage')).toContainText('stadium też było G4?');
  await expect(etap).toHaveCount(0);
  await page.locator('#labPinDatedStageYes').click();
  await expect(etap).toContainText('G4');
  expect(await page.evaluate(() => window.__zapisyWizyty)).toEqual([]);
});

test('niemowlę: wiek w dniach liczony z daty urodzenia na dzień badania, także gdy odczytany przedział dotyczy dawnej wizyty', async ({ page }) => {
  await otworz(page);
  const id = await wczytaj(page, { name: 'Fikcyjny Staś', sex: 'M', age: 0, ageMonths: 5, dobISO: '2026-01-01', weight: 6, height: 60 });
  await page.evaluate(pid => window.VildaPersistence.writeJSON('session', 'vildaLabNeonatalAgeV1', { version: 1, identityKey: pid,
    mode: `${sessionStorage.getItem('vildaLoadChoiceV1') || ''}:${sessionStorage.getItem('vildaDobAgeZapisV1') || ''}`,
    form: { age: '0', ageMonths: '5', weight: '6', height: '60' }, liveDay: null,
    postnatalDays: { lower: 108, upper: 109, source: 'main-calendar-dates' } }), id);
  await wpisz(page, 'testosterone_total', 'Testosteron', '5', 'nmol/L');
  await zmienDate(page, '2026-04-20');
  const [note] = await zapisz(page, id, 'testosterone_total');
  expect(note.labResult.assessment.evaluation.input.neonatalAge.postnatalDays).toMatchObject({ lower: 108, upper: 109 });
});

test('ciąża wybrana dziś: okno każe sprawdzić, czy pasuje do dnia badania', async ({ page }) => {
  await otworz(page);
  await wczytaj(page, { name: 'Fikcyjna Ewa', sex: 'F', age: 30, ageMonths: 0, dobISO: '1996-06-01' });
  await page.locator('#labClearBtn').click();
  await wybierzBadanie(page, 'tsh', 'TSH');
  await page.locator('#labOverrideCycle').evaluate(e => { e.value = 'pregnancy_t3'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.locator('#labValue').fill('3');
  await page.locator('#labPinResultBtn').click();
  await zmienDate(page, '2024-06-17');
  await expect(wiek(page)).toContainText('sprawdź, czy pasuje do dnia badania');
});
