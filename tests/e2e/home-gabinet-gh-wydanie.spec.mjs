// P-GH-DO-KARTY etap 3: blok „Dawka i wydanie leku” w sekcji GH Karty pacjenta w Gabinecie (makieta etapu 3, decyzje
// właściciela 2026-12-06 i 2026-12-07). Nowa wizyta (E1): masa z pomiaru tej wizyty, dawka z propozycji programu, wpis
// mg/kg z zaokrągleniem, okres 90/180/„Inny okres” (dni ⇄ data), obliczenie w wizycie (zapis przy zmianie, „Zakończ
// wizytę” zapisuje je w sejfie, edycja wizyty je odtwarza), „Kopiuj zalecenia”, „Zaplanuj kontrolę” (Terminarz), punkt
// z obliczenia (E3), Ngenla (E5), „Tylko odczyt” (E4), kurs zakończony (E6), brak masy (E7), formularz w stanie
// przejściowym, fokus przy przebudowie Karty i pacjent bez punktów (od 5a, E5 5: blok w otwartej wizycie nad przyciskami
// pierwszego punktu; do 5a — bez bloku). Zakładki karty GH (decyzje 2026-12-09):
// „Przegląd” na start, potem „Wydanie leku” i „Punkty leczenia” bez tytułów bloków. Wszystkie osoby i punkty leczenia są
// fikcyjne; sejf efemeryczny. Zakładki pod kursorem i z fokusem — bez podniesienia (decyzje G1–G3, 2026-12-10).
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { chooseGhTab, encounter, finishVisit, ghTab, measure, newVisit, openTreatment, quiet, setup, editVisit } from '../support/gh-punkty-karta-r3.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const GH = `${NATIVE} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const GW = `${GH} .vpt-gw`;
const POINTS_BLOCK = `${GH} .vpt-ghp`;
// Blok dawki jest w zakładce „Wydanie leku” karty leczenia GH (decyzje właściciela 2026-12-09, makieta Z1–Z6).
const WYDANIE = { tab: 'Wydanie leku' };
// 5C 7 (decyzja właściciela 2026-12-23): linia z dawką z ostatniego punktu leczenia nad polami bloku.
const LAST = `${GW} .vpt-gw-last-point`;

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay, drug = 'Omnitrope 10 mg') => ({ id, type, ageYears,
  ageMonths, weight, height, boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug, program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-gw-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-gw-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-gw-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-gw-4', 'continue', 12, 3, 38, 149, 1.1)];

async function withClipboard(page) {
  await page.addInitScript(() => {
    window.__gwSchowek = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: text => { window.__gwSchowek.push(String(text)); return Promise.resolve(); } } });
  });
}
const text = locator => locator.evaluate(node => node.textContent.replace(/\s+/g, ' ').trim());
const calculation = frame => frame.evaluate(() => window.VildaDataImportExport.getVisitGhCalculation());
const savedCalculation = (frame, id, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(entry => entry.visitId === visitId);
  return row ? row.payload.ghCalculation || null : undefined;
}, { patientId: id, visitId });
async function type(locator, value) {
  await locator.click();
  await locator.fill(value);
}

test('E1: nowa wizyta — masa z pomiaru, propozycja programu, mg/kg z zaokrągleniem, okresy; obliczenie w wizycie i po ponownym otwarciu', async ({ page }) => {
  await withClipboard(page);
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Karta' });
  const visitId = await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw).toBeVisible();
  await expect(gw).toHaveAttribute('role', 'region');
  // Zakładka „Wydanie leku” przed „Punktami leczenia”.
  await expect(frame.locator(`${GH} .vilda-kg-seg [role="tab"]:visible`)).toHaveText(['Przegląd', 'Wydanie leku', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
  // Tytuł tylko dla czytnika (nazwę mówi zakładka); widoczna linia masy.
  await expect(gw.locator('.vpt-gw-title')).toHaveText('Dawka i wydanie leku');
  await expect(gw.locator('.vpt-gw-title')).toHaveClass(/vpt-ghp-sr/);
  await expect(gw.locator('.vpt-gw-meta')).toHaveText('Masa 47,6 kg · pomiar z tej wizyty (03.12.2026)');
  await expect(gw.locator('[data-gw="preparat"]')).toHaveValue('Omnitrope 10 mg');
  // Dawka z ostatniego punktu tylko do wiadomości — pola zaczynają od propozycji programu (7.12, 5C 7).
  await expect(frame.locator(LAST)).toHaveText('Ostatni punkt leczenia (12 l. 3 mies.): 1,1 mg/d · 0,029 mg/kg/d');
  await expect(gw.locator('[data-gw="podawana"]')).toHaveValue('1,2');
  await expect(gw.locator('[data-gw="kg"]')).toHaveValue('0,025');
  expect(await text(gw.locator('.vpt-gw-line'))).toBe('= 0,176 mg/kg/tydz (0,53 IU/kg/tydz) · 8,4 mg/tydz');
  await expect(gw.locator('.vpt-gw-supply')).toHaveText('≈ 108 mg → wkładów: 11; opakowań: 3 (po 5 wkładów)');
  await expect(gw.locator('.vpt-gw-control')).toHaveText('Proponowana data kontroli: 03.03.2027');
  await expect(gw.locator('[data-gw="okres-90"]')).toHaveAttribute('aria-pressed', 'true');
  // Otwarcie bloku niczego nie zapisuje w wizycie.
  expect(await calculation(frame)).toBeNull();

  await type(gw.locator('[data-gw="kg"]'), '0,03');
  await gw.locator('[data-gw="kg"]').press('Enter');
  await expect(gw.locator('[data-gw="podawana"]')).toHaveValue('1,4');
  await expect(gw.locator('.vpt-gw-notes')).toContainText('Wpisano 0,03 mg/kg/d × 47,6 kg = 1,428 mg/d. Zaokrąglono do najbliższego kroku 0,1 mg: 1,4 mg/d (0,029 mg/kg/d).');
  await expect(gw.locator('.vpt-gw-supply')).toHaveText('≈ 126 mg → wkładów: 13; opakowań: 3 (po 5 wkładów)');
  await expect.poll(() => calculation(frame)).toMatchObject({ version: 1, program: 'SNP', drug: 'Omnitrope 10 mg',
    schedule: 'dobowy', doseText: '1,4 mg/d', weightKg: 47.6, days: 90 });

  await gw.locator('[data-gw="okres-180"]').click();
  await expect(gw.locator('[data-gw="okres-180"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(gw.locator('.vpt-gw-control')).toHaveText('Proponowana data kontroli: 01.06.2027');
  await expect.poll(async () => (await calculation(frame)).days).toBe(180);

  // „Inny okres”: dni ⇄ data kontroli; bez proponowanej daty pod zapasem.
  await gw.locator('[data-gw="okres-inny"]').click();
  await expect(gw.locator('[data-gw="okres-inny"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(gw.locator('.vpt-gw-perr')).toHaveText('Wpisz liczbę dni albo wybierz datę kontroli.');
  await type(gw.locator('[data-gw="dni"]'), '120');
  await expect(gw.locator('[data-gw="data"]')).toHaveValue('2027-04-02');
  await expect(gw.locator('.vpt-gw-supply')).toHaveText('≈ 168 mg → wkładów: 17; opakowań: 4 (po 5 wkładów)');
  await expect(gw.locator('.vpt-gw-control')).toBeHidden();
  await gw.locator('[data-gw="dni"]').press('Enter');
  await expect.poll(async () => (await calculation(frame)).days).toBe(120);
  await gw.locator('[data-gw="data"]').fill('2027-03-15');
  await gw.locator('[data-gw="data"]').dispatchEvent('change');
  await expect(gw.locator('[data-gw="dni"]')).toHaveValue('102');
  await expect.poll(async () => (await calculation(frame)).days).toBe(102);
  await type(gw.locator('[data-gw="dni"]'), '0');
  await expect(gw.locator('.vpt-gw-perr')).toHaveText('Wpisz liczbę dni większą od zera.');
  await type(gw.locator('[data-gw="dni"]'), '120');
  await gw.locator('[data-gw="dni"]').press('Enter');

  // „Kopiuj zalecenia”: tekst zaleceń na schowku i potwierdzenie w bloku (role=status).
  await gw.locator('[data-gw="kopiuj"]').click();
  await expect(gw.locator('.vpt-gw-status')).toHaveText('Zalecenia zostały skopiowane do schowka.');
  await expect(gw.locator('.vpt-gw-status')).toHaveAttribute('role', 'status');
  const copied = await frame.evaluate(() => window.__gwSchowek);
  expect(copied).toHaveLength(1);
  expect(copied[0]).toContain('1,4 mg');
  expect(copied[0]).toContain('120');

  await finishVisit(frame, id);
  await expect.poll(() => savedCalculation(frame, id, visitId), { timeout: 30_000 }).toMatchObject({ doseText: '1,4 mg/d', days: 120 });

  // Edycja tej wizyty odtwarza preparat, dawkę i okres z obliczenia.
  await editVisit(frame, id, visitId, WYDANIE);
  await expect(gw.locator('[data-gw="podawana"]')).toHaveValue('1,4');
  await expect(gw.locator('[data-gw="okres-inny"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(gw.locator('[data-gw="dni"]')).toHaveValue('120');
  expect((await encounter(frame, id)).visitId).toBe(visitId);
});

test('E3: „Dodaj punkt z tej wizyty” → Kontynuacja bierze dawkę i preparat z obliczenia wizyty', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Punkt' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await type(gw.locator('[data-gw="podawana"]'), '1,3');
  await gw.locator('[data-gw="podawana"]').press('Enter');
  await expect.poll(async () => (await calculation(frame))?.doseText).toBe('1,3 mg/d');
  await chooseGhTab(frame, 'Punkty leczenia');
  await frame.locator(POINTS_BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty', exact: true }).click();
  const dialog = frame.locator('#vhomeGhPointDialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('radiogroup', { name: 'Rodzaj punktu' }).getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog).toHaveAttribute('data-step', '2');
  await expect(dialog.getByLabel('Program')).toHaveValue('SNP');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Omnitrope 10 mg');
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,3');
  await expect(dialog.locator('.vpt-ghp-summary')).toContainText('Omnitrope 10 mg 1,3 mg/d');
  // Punkt dodany w tej wizycie jest od razu „ostatnim punktem” w „Wydaniu leku” (5C 7).
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await chooseGhTab(frame, 'Wydanie leku');
  await expect(frame.locator(LAST)).toHaveText(/^Ostatni punkt leczenia \(13\sl\.\s\d+\smies\.\): 1,3\smg\/d · 0,027\smg\/kg\/d$/);
});

test('5C 7: linia z ostatniego punktu — lek tygodniowy i Increlex jak w „Punktach leczenia”, dwa punkty w jednym wieku; punkt bez dawki — bez linii', async ({ page }) => {
  const NGENLA = { ...point('fikc-gw-n2', 'continue', 12, 3, 38, 149, 0.66 * 38 / 7, 'Ngenla 60 mg'), dose: 0.66, doseUnit: 'mg/kg/tydz' };
  const INCRELEX = { ...point('fikc-gw-i2', 'continue', 12, 3, 38, 149, 3, 'Increlex 40 mg'), program: 'IGF-1' };
  const { frame, ids } = await setup(page, { firstName: 'Linia-Ngenla', points: [NGENLA, point('fikc-gw-n1', 'start', 11, 3, 33, 142, 1.0)], others: [
    { firstName: 'Linia-Increlex', points: [{ ...INCRELEX, id: 'fikc-gw-i1', type: 'start', ageYears: 11 }, INCRELEX] },
    { firstName: 'Linia-Bez-Dawki', points: [POINTS[0], { ...POINTS[1], dose: null, doseAbs: null }] },
    // dawny zapis: Włączenie i Kontynuacja w jednym wieku — dawka z Kontynuacji, jak „Aktualna dawka” Karty
    { firstName: 'Linia-Jeden-Wiek', points: [point('fikc-gw-j1', 'start', 12, 3, 38, 149, 0.5), point('fikc-gw-j2', 'continue', 12, 3, 38, 149, 1.1)] }] });
  for (const [k, linia] of ['25,08 mg/tydz · 0,660 mg/kg/tydz', '2 × 1,5 mg · 0,039 mg/kg na podanie', null, '1,1 mg/d · 0,029 mg/kg/d'].entries()) {
    if (k) await openPatientOverview(frame, ids[k]);
    await openTreatment(frame, WYDANIE);
    await expect(frame.locator(`${GW} .vpt-gw-meta`)).toContainText('Masa 46 kg');
    if (linia) await expect(frame.locator(LAST)).toHaveText(`Ostatni punkt leczenia (12 l. 3 mies.): ${linia}`);
    else await expect(frame.locator(LAST)).toBeHidden();
  }
});

test('E5: Ngenla — podział dawki, notka kroku, panel zmiany wstrzykiwacza; „Zmień na Ngenla 60 mg”', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Ngenla' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await gw.locator('[data-gw="preparat"]').selectOption('Ngenla 24 mg');
  // Propozycja programu: 0,66 mg/kg/tydz × 47,6 kg.
  await expect(gw.locator('[data-gw="podawana"]')).toHaveValue('31,4');
  await expect(gw.locator('[data-gw="kg"]')).toHaveValue('0,66');
  await expect(gw.locator('.vpt-gw-unit').first()).toHaveText('mg/tydz');
  await expect(gw.locator('.vpt-gw-line')).toHaveText('3 wstrzyknięcia: 10,6 mg, 10,4 mg i 10,4 mg');
  await expect(gw.locator('.vpt-gw-notes')).toContainText('Krok 0,2 mg; jedno wstrzyknięcie 0,2–12 mg');
  const pen = gw.locator('.vpt-gw-pen');
  await expect(pen).toHaveAttribute('role', 'note');
  await expect(pen).toContainText('Ta dawka nie zmieści się w jednym wstrzyknięciu');
  // Dawka mieszcząca się w jednym wstrzyknięciu wstrzykiwacza 60 mg (0,5–30 mg), a nie 24 mg (0,2–12 mg).
  await type(gw.locator('[data-gw="podawana"]'), '20');
  await gw.locator('[data-gw="podawana"]').press('Enter');
  await expect(pen).toContainText('20 mg to więcej niż 12 mg');
  await pen.getByRole('button', { name: 'Zmień na Ngenla 60 mg' }).click();
  await expect(gw.locator('[data-gw="preparat"]')).toHaveValue('Ngenla 60 mg');
  await expect(pen).toBeHidden();
  await expect(gw.locator('[data-gw="podawana"]')).toHaveValue('20');
  await expect(gw.locator('[data-gw="preparat"]')).toBeFocused();
  await expect(gw.locator('.vpt-gw-line')).toHaveText('1 wstrzyknięcie');
  await expect(gw.locator('.vpt-gw-start')).toContainText('Rozpocznij podawanie leku');
  await expect.poll(async () => (await calculation(frame))?.drug).toBe('Ngenla 60 mg');
  expect((await calculation(frame)).doseText).toContain('20 mg');
  expect((await calculation(frame)).schedule).toBe('tygodniowy');
});

test('E4: „Tylko odczyt” — masa z ostatniej wizyty, kopiowanie działa, bez planowania kontroli i bez zapisu obliczenia', async ({ page }) => {
  await withClipboard(page);
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Odczyt' });
  await openTreatment(frame, WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw).toBeVisible();
  expect((await encounter(frame, id)).mode).toBe('browse');
  await expect(gw.locator('.vpt-gw-meta')).toContainText('Masa 46 kg · pomiar z wizyty');
  await expect(gw.locator('[data-gw="zaplanuj"]')).toBeDisabled();
  await type(gw.locator('[data-gw="podawana"]'), '1,3');
  await gw.locator('[data-gw="podawana"]').press('Enter');
  await gw.locator('[data-gw="kopiuj"]').click();
  await expect(gw.locator('.vpt-gw-status')).toHaveText('Zalecenia zostały skopiowane do schowka.');
  expect(await calculation(frame)).toBeNull();
  const visits = await frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
    .map(row => row.payload.ghCalculation || null), id);
  expect(visits.every(entry => entry === null)).toBe(true);
});

test('E6: kurs zakończony — blok zwinięty z datą końca; „Rozwiń” pokazuje kalkulator', async ({ page }) => {
  const ended = [...POINTS, point('fikc-gw-5', 'end', 12, 9, 40, 152, 1.1)];
  const { frame } = await setup(page, { points: ended, firstName: 'Wydanie-Koniec' });
  await openTreatment(frame, WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw).toBeVisible();
  // Zakładka zostaje (Z6 p. 4), a w niej to samo co na E6: blok zwinięty.
  await expect(gw.locator('.vpt-gw-meta')).toContainText('Kurs zakończono w 12 l. 9 mies.');
  const toggle = gw.locator('[data-gw="rozwin"]');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(gw.locator('[data-gw="preparat"]')).toHaveCount(0);
  await expect(frame.locator(LAST)).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(gw.locator('[data-gw="preparat"]')).toBeVisible();
  await expect(frame.locator(LAST)).toHaveText('Ostatni punkt leczenia (12 l. 9 mies.): 1,1 mg/d · 0,028 mg/kg/d');
  await expect(toggle).toBeFocused();
});

test('E7: wizyta bez masy — komunikat z odnośnikiem do Analizy, bez kalkulatora', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Bez-Masy' });
  await newVisit(frame, id, '160.4', '', WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw.locator('.vpt-gw-nomass')).toHaveText('Uzupełnij masę w pomiarze tej wizyty (Analiza).');
  await expect(gw.locator('[data-gw="preparat"]')).toHaveCount(0);
  await gw.locator('[data-gw="analiza"]').click();
  await expect(frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
});

test('formularz w stanie przejściowym: masa znika bez zmiany pola przez lekarza — bez „nie ma masy”, ponowny odczyt bierze masę wpisaną bez „change”; lekarz czyści pole — od razu komunikat', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Przejscie' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw.locator('.vpt-gw-meta')).toHaveText('Masa 47,6 kg · pomiar z tej wizyty (03.12.2026)');
  // Jak przy wczytywaniu formularza: pole masy puste bez zdarzenia lekarza, potem przebudowa Karty.
  await frame.evaluate(() => {
    window.__gwBezMasy = 0;
    new MutationObserver(() => { if (document.querySelector('.vpt-gw .vpt-gw-nomass')) window.__gwBezMasy += 1; })
      .observe(document.querySelector('.vhome-native-patient-card'), { childList: true, subtree: true });
    document.getElementById('weight').value = '';
    document.dispatchEvent(new CustomEvent('vilda:home-encounter-changed'));
  });
  await frame.evaluate(() => new Promise(resolve => { setTimeout(resolve, 1000); }));
  await expect(gw.locator('[data-gw="preparat"]')).toBeVisible();
  await expect(gw.locator('.vpt-gw-meta')).toContainText('Masa 47,6 kg');
  // Formularz wypełniony bez zdarzenia „change”: blok czyta go ponownie (co 300 ms) i bierze nową masę.
  await frame.evaluate(() => { document.getElementById('weight').value = '50'; });
  await expect(gw.locator('.vpt-gw-meta')).toContainText(/Masa 50(,0)? kg/);
  expect(await frame.evaluate(() => window.__gwBezMasy), 'bez chwilowego „nie ma masy”').toBe(0);
  // Lekarz czyści pole masy: komunikat od razu, bez czekania na ponowne odczyty.
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('#weight').fill('');
  await frame.locator('#weight').dispatchEvent('change');
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await expect(gw.locator('.vpt-gw-nomass')).toHaveText('Uzupełnij masę w pomiarze tej wizyty (Analiza).', { timeout: 2_000 });
});

test('stan trwały bez masy po ponownych odczytach: blok niższy, a element z fokusem w „Punktach leczenia” zostaje w miejscu', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Kotwica' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await expect(gw.locator('[data-gw="preparat"]')).toBeVisible();
  const heightBefore = await gw.evaluate(node => node.getBoundingClientRect().height);
  // Zakładki (2026-12-09): blok dawki jest w „Wydaniu leku”, a lekarz pracuje w „Punktach leczenia”.
  await chooseGhTab(frame, 'Punkty leczenia');
  const add = frame.locator(POINTS_BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await add.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await add.focus();
  // Masa znika z formularza bez zdarzenia lekarza; blok czyta formularz ponownie (20 × 300 ms), potem bierze go, jaki jest.
  // Blok punktów reaguje na brak masy po swojemu (przycisk nieaktywny, fokus na tytule bloku) — pomiar w chwili zmiany
  // bloku dawki: element z fokusem w ostatniej klatce przed nią i zaraz po niej (po przewinięciu wyrównującym).
  await frame.evaluate(() => {
    window.__gwKotwica = null;
    let ostatnia = null;
    const probka = () => {
      const a = document.activeElement;
      ostatnia = a && a !== document.body ? { el: a, top: a.getBoundingClientRect().top } : null;
      if (!window.__gwKotwica) requestAnimationFrame(probka);
    };
    requestAnimationFrame(probka);
    new MutationObserver(() => {
      if (window.__gwKotwica || !document.querySelector('.vpt-gw .vpt-gw-nomass')) return;
      const a = document.activeElement;
      window.__gwKotwica = { tenSam: !!ostatnia && ostatnia.el === a, wPunktach: !!a?.closest('.vpt-ghp'),
        przesuniecie: ostatnia && a ? Math.round(a.getBoundingClientRect().top - ostatnia.top) : null };
    }).observe(document.querySelector('.vhome-native-patient-card'), { childList: true, subtree: true });
    document.getElementById('weight').value = '';
    document.dispatchEvent(new CustomEvent('vilda:visit-gh-calculation-changed'));
  });
  await expect(gw.locator('.vpt-gw-nomass')).toHaveCount(1, { timeout: 15_000 });
  expect(await frame.evaluate(() => window.__gwKotwica)).toEqual({ tenSam: true, wPunktach: true, przesuniecie: 0 });
  await chooseGhTab(frame, 'Wydanie leku');
  await expect(gw.locator('.vpt-gw-nomass')).toBeVisible();
  expect(await gw.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(heightBefore - 100);
});

test('„Zaplanuj kontrolę”: okno z terminem z okresu, „Dodaj do Terminarza” zapisuje wizytę kontrolną; fokus wraca na przycisk', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Terminarz' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await type(gw.locator('[data-gw="kg"]'), '0,03');
  await gw.locator('[data-gw="kg"]').press('Enter');
  const before = await frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId)).length, id);
  await gw.locator('[data-gw="zaplanuj"]').click();
  const dialog = frame.locator('#vhomeGhControlDialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Dodaj wizytę kontrolną');
  await expect(dialog).toContainText('03.03.2027');
  // Zapisane obliczenie przed otwarciem okna (decyzja: zapis przy „Zaplanuj kontrolę”, nie przy otwarciu bloku).
  expect((await calculation(frame)).doseText).toBe('1,4 mg/d');
  await dialog.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(gw.locator('[data-gw="zaplanuj"]')).toBeFocused();
  await gw.locator('[data-gw="zaplanuj"]').click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dodaj do Terminarza' }).click();
  await expect(dialog).toBeHidden();
  await expect(gw.locator('.vpt-gw-status')).toHaveText('Dodano wizytę kontrolną do Terminarza.');
  await expect.poll(() => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId)).length, id))
    .toBe(before + 1);
});

// P-GH-KONTROLA-DOWIAZANIE (decyzja właściciela 2026-12-09, pytanie 13, makieta P1–P2): ostatni punkt kursu ma tę samą
// dawkę na kg (1,1 mg/d przy 38 kg = 0,029), ale inną masę i mg/d niż obliczenie (1,4 mg/d przy 47,6 kg) — okno i wpis
// biorą wartości z obliczenia, bez dowiązania punktu. Po „Dodaj punkt z tej wizyty” wpis dowiązuje nowy punkt.
test('„Zaplanuj kontrolę”: punkt z tą samą dawką na kg, ale inną masą i mg/d nie jest dowiązany; punkt z tej wizyty — jest', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Dowiazanie' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  await type(gw.locator('[data-gw="kg"]'), '0,03');
  await gw.locator('[data-gw="kg"]').press('Enter');
  await expect.poll(async () => (await calculation(frame))?.doseText).toBe('1,4 mg/d');
  const notes = () => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .filter(n => n.category === 'treatment').map(n => ({ gh: n.ghPointId || null, body: n.body || '' })), id);
  const dialog = frame.locator('#vhomeGhControlDialog');
  await gw.locator('[data-gw="zaplanuj"]').click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('0,029 mg/kg/d · 1,40 mg/d');
  await expect(dialog).toContainText('47,6 kg · 160,4 cm');
  await expect(dialog).not.toContainText('38,0 kg');
  await dialog.getByRole('button', { name: 'Dodaj do Terminarza' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await notes()).length).toBe(1);
  const [bezPunktu] = await notes();
  expect(bezPunktu.gh).toBeNull();
  expect(bezPunktu.body).toContain('Masa: 47,6 kg.');
  // Zwykły przebieg: najpierw punkt z tej wizyty (masa i dawka z obliczenia), potem kontrola — wpis dowiązuje ten punkt.
  await chooseGhTab(frame, 'Punkty leczenia');
  await frame.locator(POINTS_BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty', exact: true }).click();
  const pointDialog = frame.locator('#vhomeGhPointDialog');
  await expect(pointDialog).toBeVisible();
  await pointDialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(pointDialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,4');
  await pointDialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(pointDialog).toBeHidden();
  await chooseGhTab(frame, 'Wydanie leku');
  await frame.locator(GW).locator('[data-gw="zaplanuj"]').click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('47,6 kg · 160,4 cm');
  await dialog.getByRole('button', { name: 'Dodaj do Terminarza' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await notes()).length).toBe(2);
  const zPunktem = (await notes()).find(n => n.gh);
  expect(zPunktem && zPunktem.gh).toMatch(/\S/);
  expect(POINTS.map(p => p.id)).not.toContain(zPunktem.gh);
});

test('fokus i wpis w polu dawki przetrwają przebudowę Karty', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Fokus' });
  await newVisit(frame, id, undefined, undefined, WYDANIE);
  const gw = frame.locator(GW);
  const field = gw.locator('[data-gw="kg"]');
  await field.click();
  await field.fill('0,02');
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { kind: 'gh' } })));
  await frame.evaluate(() => new Promise(resolve => { setTimeout(resolve, 300); }));
  await expect(gw.locator('[data-gw="kg"]')).toBeFocused();
  await expect(gw.locator('[data-gw="kg"]')).toHaveValue('0,02');
  await quiet(frame, id);
});

// 5a (E5 5, P-GH-DO-KARTY-5A): pacjent bez punktów w otwartej wizycie ma kalkulator „Dawka i wydanie leku” nad „Włącz leczenie z tej wizyty”
// i „Kontynuuj leczenie z tej wizyty” (do 5a — bez bloku, w stopce „Dawkę oblicza się w DocPro.”); stopka sekcji tylko
// z „Anuluj”, bez „Dawkę oblicza się w DocPro.” i „Przejdź do DocPro”.
test('pacjent bez punktów w otwartej wizycie (5a): blok „Dawka i wydanie leku” nad przyciskami pierwszego punktu, w stopce sekcji tylko „Anuluj”', async ({ page }) => {
  const { frame, id } = await setup(page, { points: [], firstName: 'Wydanie-Bez-Punktow' });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${NATIVE} [data-treatment-root] [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  await expect(frame.locator(POINTS_BLOCK)).toHaveAttribute('data-gh-points', 'nieleczony');
  const gw = frame.locator(GW);
  await expect(frame.locator(`${GH} [data-treatment-gh-wydanie]`)).toHaveCount(1);
  await expect(gw).toBeVisible();
  // Bez karty GH (bez zakładek) blok z widocznym tytułem; masa z pomiaru tej wizyty, program wybiera lekarz (bez kursu).
  await expect(gw.locator('.vpt-gw-title')).toHaveText('Dawka i wydanie leku');
  await expect(gw.locator('.vpt-gw-title')).not.toHaveClass(/vpt-ghp-sr/);
  await expect(gw.locator('.vpt-gw-meta')).toHaveText('Nowe leczenie · masa 47,6 kg · pomiar z tej wizyty (03.12.2026)');
  await expect(frame.locator(LAST)).toBeHidden();
  await expect(gw.locator('[data-gw="program"]')).toHaveValue('SNP');
  // Blok nad przyciskami pierwszego punktu.
  const wlacz = frame.locator(POINTS_BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty', exact: true });
  const kontynuuj = frame.locator(POINTS_BLOCK).getByRole('button', { name: 'Kontynuuj leczenie z tej wizyty', exact: true });
  await expect(wlacz).toBeVisible();
  await expect(kontynuuj).toBeVisible();
  const [gwBox, wlaczBox, kontynuujBox] = [await gw.boundingBox(), await wlacz.boundingBox(), await kontynuuj.boundingBox()];
  expect(gwBox.y + gwBox.height).toBeLessThanOrEqual(Math.min(wlaczBox.y, kontynuujBox.y));
  // Stopka sekcji: tylko „Anuluj” — bez „Dawkę oblicza się w DocPro.” i bez „Przejdź do DocPro”.
  const footer = frame.locator(`${GH} .vpt-gh-footer`);
  await expect(footer).toHaveText('Anuluj');
  await expect(footer.getByRole('button', { name: 'Anuluj', exact: true })).toBeVisible();
  await expect(frame.locator(GH)).not.toContainText(/Dawkę oblicza się w DocPro|Przejdź do DocPro/);
  await expect(frame.locator(GH).getByRole('link', { name: /DocPro/ })).toHaveCount(0);
});

test('zakładki karty GH pod kursorem: bez podniesienia i powiększenia; niewybrana — jasne tło, wybrana — bez zmian (decyzje G1–G3, 2026-12-10)', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Kursor' });
  await newVisit(frame, id, undefined, undefined, { tab: 'Przegląd' });
  await chooseGhTab(frame, 'Punkty leczenia');
  const seg = frame.locator(`${GH} .vilda-kg-seg`);
  const look = name => seg.getByRole('tab', { name, exact: true }).evaluate(tab => {
    const style = getComputedStyle(tab), rect = tab.getBoundingClientRect();
    return { transform: style.transform, background: style.backgroundColor, image: style.backgroundImage, top: rect.top, height: rect.height };
  });
  const before = { trend: await look('Trend dawki'), selected: await look('Punkty leczenia') };
  expect(before.trend).toMatchObject({ transform: 'none', background: 'rgba(0, 0, 0, 0)', image: 'none' });
  expect(before.selected.image).toContain('linear-gradient');
  // Niewybrana zakładka pod kursorem: jasne tło, ta sama pozycja i wysokość.
  await seg.getByRole('tab', { name: 'Trend dawki', exact: true }).hover();
  await expect.poll(async () => (await look('Trend dawki')).background).toBe('rgba(255, 255, 255, 0.7)');
  const hovered = await look('Trend dawki');
  expect(hovered).toMatchObject({ transform: 'none', top: before.trend.top, height: before.trend.height });
  // Wybrana zakładka pod kursorem: gradient bez zmian, bez podniesienia.
  await seg.getByRole('tab', { name: 'Punkty leczenia', exact: true }).hover();
  await expect.poll(async () => (await look('Trend dawki')).background).toBe('rgba(0, 0, 0, 0)');
  const selected = await look('Punkty leczenia');
  expect(selected).toMatchObject({ transform: 'none', top: before.selected.top, height: before.selected.height, image: before.selected.image });
  // Fokus z klawiatury (globalne :focus-visible też podnosi przyciski) — zakładka zostaje w miejscu.
  await seg.getByRole('tab', { name: 'Punkty leczenia', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(ghTab(frame, 'Trend dawki')).toBeFocused();
  expect(await seg.getByRole('tab', { name: 'Trend dawki', exact: true }).evaluate(tab => tab.matches(':focus-visible'))).toBe(true);
  expect(await look('Trend dawki')).toMatchObject({ transform: 'none', top: before.trend.top });
});

test('zakładki karty GH: „Przegląd” na start, kolejność Przegląd · Wydanie leku · Punkty leczenia · Trend dawki · Analiza; bloki bez tytułów; wybór zostaje przy przebudowie Karty, zapisie punktu i końcu wizyty; ponowne otwarcie pacjenta — „Przegląd”', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wydanie-Zakladki' });
  await newVisit(frame, id, undefined, undefined, { tab: 'Przegląd' });
  const tabs = frame.locator(`${GH} .vilda-kg-seg [role="tab"]:visible`);
  await expect(tabs).toHaveText(['Przegląd', 'Wydanie leku', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
  await expect(ghTab(frame, 'Przegląd')).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(`${GH} .vilda-ko-kafelki`)).toBeVisible();
  await expect(frame.locator(GW)).toBeHidden();
  await expect(frame.locator(POINTS_BLOCK)).toBeHidden();
  // Treść zakładki w jej panelu (tabpanel). 5a (P-GH-DO-KARTY-5A): sekcja bez stopki pod kartą — do 5a stopka z „Przejdź do DocPro”;
  // od 5a ani odnośnika do DocPro, ani zdania „Dawkę oblicza się w DocPro.”.
  await chooseGhTab(frame, 'Wydanie leku');
  const gw = frame.locator(GW);
  await expect(gw).toBeVisible();
  expect(await gw.evaluate(node => node.closest('[role="tabpanel"]')?.getAttribute('aria-labelledby'))).toBe(await ghTab(frame, 'Wydanie leku').getAttribute('id'));
  await expect(gw.locator('.vpt-gw-title')).toHaveClass(/vpt-ghp-sr/);
  await expect(gw.locator('.vpt-gw-meta')).toHaveText('Masa 47,6 kg · pomiar z tej wizyty (03.12.2026)');
  await expect(frame.locator(POINTS_BLOCK)).toBeHidden();
  await expect(frame.locator(`${GH} .vpt-gh-footer`)).toHaveCount(0);
  await expect(frame.locator(GH)).not.toContainText(/Dawkę oblicza się w DocPro|Przejdź do DocPro/);
  await expect(frame.locator(GH).getByRole('link', { name: /DocPro/ })).toHaveCount(0);
  await chooseGhTab(frame, 'Punkty leczenia');
  const block = frame.locator(POINTS_BLOCK);
  await expect(block).toBeVisible();
  await expect(gw).toBeHidden();
  await expect(block.locator('.vpt-ghp-title')).toHaveClass(/vpt-ghp-sr/);
  await expect(block.locator('.vpt-ghp-meta')).toContainText('4 punkty leczenia · najnowsze na górze · pokaż wszystkie');
  // Przebudowa Karty (zmiana punktów) nie zmienia zakładki.
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { kind: 'gh' } })));
  await frame.evaluate(() => new Promise(resolve => { setTimeout(resolve, 500); }));
  await expect(ghTab(frame, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
  await expect(block).toBeVisible();
  await quiet(frame, id);
  // Zapis punktu zapisuje wizytę, a Gabinet przebudowuje Kartę — to nie jest otwarcie: zakładka zostaje, wynik zapisu
  // jest w widocznym bloku.
  await block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator('#vhomeGhPointDialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(frame.locator(`${POINTS_BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
  await expect(ghTab(frame, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
  await quiet(frame, id);
  await finishVisit(frame, id);
  // Po „Zakończ wizytę” Karta wraca do „Statusu” (jak dotąd); w „Leczeniu” karta GH zostaje przy „Punktach leczenia”.
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await expect(ghTab(frame, 'Punkty leczenia')).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(POINTS_BLOCK)).toBeVisible();
  // Ponowne otwarcie pacjenta (wczytanie z bazy pacjentów) — od „Przeglądu”.
  await openPatientOverview(frame, id);
  await quiet(frame, id);
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await expect(ghTab(frame, 'Przegląd')).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(POINTS_BLOCK)).toBeHidden();
});
