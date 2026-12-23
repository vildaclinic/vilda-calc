// P-WIEK-KOSTNY-ODCZYT (docs/clinical/ALGORITHMS.md) — jedna zasada wieku kostnego w całej aplikacji:
//   1) jeden pomiar, jeden wiek kostny; 2) liczy się najnowsze badanie o znanym czasie, nie późniejsze niż pomiar, i każde
//   zachowuje swój wiek oznaczenia; 3) dwie różne wartości jednego pomiaru: ostrzeżenie, a do wyjaśnienia liczy się wiersz
//   historii albo pole wizyty; 4) wartość bez czasu oznaczenia nie należy do żadnego pomiaru i nie zasłania badań z datą.
//
// Ten plik sprawdza w przeglądarce, że Analiza, karta leczenia GH, lista „Punkty leczenia” i Historia mówią o tym samym
// badaniu: przed zapisem, po „Zakończ wizytę”, po ponownym otwarciu i po F5. Regułę sprawdza wiek-kostny-badania.test.mjs,
// telefon — wiek-kostny-odczyt-mobile.spec.mjs. Wszystkie osoby, pomiary i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { BLOCK, GH, HEADER, addVisitPoint, encounter, fill, finishVisit, openEdit, point, quiet, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { clickSave, patientRecord } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

// Dziewczynka ur. 10.12.2014, leczona GH. Zapisana wizyta: 17.03.2026, 11 lat 3 mies. Dziś: 17.06.2026, 11 lat 6 mies.
const PUNKTY = [point('fikc-1', 'start', 10, 0, 25, 128.0, 0.7), point('fikc-2', 'continue', 10, 6, 26.5, 131.5, 0.75),
  point('fikc-3', 'continue', 11, 0, 28, 134.8, 0.8)];
const uid = i => 'm-fikc-' + (i + 1);
// Wiek kostny pomiaru o numerze 0 (10 l. 0 mies.), 1 (10 l. 6 mies.) albo 2 (11 l. 0 mies.) w wierszach historii i w punktach.
const wiersze = (kostny = {}) => PUNKTY.map((p, i) => ({ ageMonths: p.ageYears * 12 + p.ageMonths, height: p.height, weight: p.weight,
  uid: uid(i), ...(kostny[i] ? { boneAgeYears: kostny[i] } : {}) }));
const punkty = (kostny = {}) => PUNKTY.map((p, i) => ({ ...p, measurementUid: uid(i), boneAge: kostny[i] || null }));
const PUSTY = { version: 1, current: null, last: null };

function pacjentka({ imie, rows = wiersze(), gh = punkty(), kontekst = PUSTY, dawna = null }) {
  const r = fictionalPatient({ firstName: imie, sex: 'F', age: 11, height: 136.4, weight: 28.8 });
  r.name = r.advanced.name = 'Testowa ' + imie;
  Object.assign(r.user, { lastName: 'Testowa', firstName: imie, ageMonths: 3, dobISO: '2014-12-10', measuredAtISO: '2026-03-17' });
  Object.assign(r.advanced.data, { name: r.name, currentAgeMonths: 135, currentHeight: 136.4, currentWeight: 28.8, measurements: rows });
  if (kontekst) r.advanced.boneAgeContext = r.advanced.data.boneAgeContext = kontekst;
  // Zapis starszej wersji: sama liczba, bez czasu oznaczenia.
  if (dawna) { r.advanced.boneAgeYears = dawna; r.advanced.data.boneAgeMonths = dawna * 12; }
  r.ghTherapyPoints = gh;
  delete r.chartCreator;
  return r;
}

const zapisz = (frame, payload) => frame.evaluate(async data => {
  data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
  return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
}, payload);
const najnowszy = async (frame, id) => (await patientRecord(frame, id)).snapshots[0].payload;
/** Wiek kostny w wierszach historii w zapisie, od najmłodszego wieku. */
const wZapisie = payload => payload.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null]).sort((a, b) => a[0] - b[0]);
const zaklad = (frame, nazwa) => frame.locator(HEADER).getByRole('tab', { name: nazwa, exact: true });
const stanZapisu = frame => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);

async function wpiszPomiar(frame, wzrost, masa) {
  await frame.locator('#height').fill(wzrost);
  await frame.locator('#weight').fill(masa);
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
/** Nowa wizyta 17.06.2026: 138,0 cm, 29,5 kg. */
async function nowaWizyta(frame, id) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await wpiszPomiar(frame, '138', '29.5');
  await quiet(frame, id);
}
async function odswiez(page, frame, id) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(frame);
  await quiet(frame, id);
}

/**
 * „Dane i pomiary”. Okno otwarte zaraz po zapisie punktu leczenia zamyka się samo (tak samo na 39247162, przed etapem 3),
 * więc otwieramy je ponownie; dalsze otwarcia są trwałe.
 */
async function otworzDane(frame) {
  await zaklad(frame, 'Analiza').click();
  const okno = frame.locator('#vhomeGrowthDialog');
  await expect(async () => {
    if (!await okno.isVisible()) await frame.locator('[data-growth-open="data"]').click({ timeout: 5000 });
    await expect(okno).toBeVisible({ timeout: 2000 });
    await new Promise(gotowe => { setTimeout(gotowe, 700); });
    await expect(okno).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 40_000, intervals: [500] });
  return okno;
}

/** Pole „Wiek kostny tej wizyty” razem z napisem pod nim. */
const poleWizyty = okno => okno.locator('label:has([data-growth-field="advBoneAge"])');
/** Wpis „Danych i pomiarów” w tym wieku; `pole(4)` to jego wiek kostny. */
async function wpisOkna(okno, lata, miesiace) {
  const wpisy = okno.locator('.vhome-growth-entry');
  await expect(wpisy.first()).toBeVisible();
  const nr = await wpisy.evaluateAll((lista, [l, m]) => lista.findIndex(w => [0, 1].every(i =>
    w.querySelector(`[data-growth-history-field="${i}"]`).value === [l, m][i])), [String(lata), String(miesiace)]);
  expect(nr, `wpis ${lata} l. ${miesiace} mies.`).toBeGreaterThanOrEqual(0);
  const wpis = wpisy.nth(nr);
  return { wpis, pole: i => wpis.locator(`[data-growth-history-field="${i}"]`) };
}
const ostrzezeniaOkna = okno => okno.locator('[data-growth-bone-conflict]:not(:empty)');
async function zastosuj(okno) {
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
}
async function anuluj(okno) {
  await okno.locator('.vhome-dialog-cancel').click();
  await expect(okno).toBeHidden();
}
async function leczenie(frame, zakladka) {
  await zaklad(frame, 'Przegląd').click();
  await wybierzZakladkeKarty(frame, 'treatment');
  await showGhBlock(frame, zakladka);
}
/** Kafel „Wiek kostny (ost.)” karty leczenia GH: wartość i podpisy. */
const kafel = frame => frame.locator(`${GH} .vilda-gha-tile:visible`).filter({ has: frame.getByText('Wiek kostny (ost.)', { exact: true }) });
const ostrzezeniaListy = frame => frame.locator(`${BLOCK} [data-gh-points-bone-age-differs]`);
const punktListy = (frame, id) => frame.locator(`${BLOCK} tr[data-gh-point-id="${id}"]`);
async function historia(frame) {
  await zaklad(frame, 'Przegląd').click();
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  return frame.locator('.vilda-patient-timeline-list');
}
/** Pomiar w Historii o tym wzroście. */
const pomiarHistorii = (lista, wzrost) => lista.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).locator('..')
  .filter({ hasText: `Wzrost ${wzrost} cm` });
const ostrzezeniaHistorii = lista => lista.locator('.vilda-timeline-bone-warning');

const napis = (lata, przy, temu) => `Ostatni znany wiek kostny: ${lata} lat, oznaczony przy wieku ${przy} (${temu} mies. temu). Wynik pozostaje dostępny dla obliczeń.`;
const norma = frame => frame.evaluate(() => window.advancedGrowthData?.tempo?.normLabel ?? null);

/**
 * To samo badanie we wszystkich miejscach: norma tempa i napis w Analizie, kafel i lista punktów w karcie leczenia GH,
 * wpis pomiaru w Historii. `uwagi` — ostrzeżenia o dwóch wartościach jednego pomiaru: { okno, lista, historia }.
 */
async function sprawdzWszedzie(frame, { normaTempa, napisPola, kafelTekst, pomiar, wHistorii, uwagi = null }) {
  await zaklad(frame, 'Analiza').click();
  await expect.poll(() => norma(frame), { timeout: 30_000, message: 'norma tempa w Analizie' }).toBe(normaTempa);
  const okno = await otworzDane(frame);
  await expect(poleWizyty(okno)).toContainText(napisPola);
  await expect(ostrzezeniaOkna(okno)).toHaveText(uwagi ? [uwagi.okno] : []);
  await anuluj(okno);
  await leczenie(frame, 'Analiza');
  await expect(kafel(frame)).toHaveText(kafelTekst);
  await leczenie(frame, 'Punkty leczenia');
  await expect(ostrzezeniaListy(frame)).toHaveText(uwagi ? [uwagi.lista] : []);
  const lista = await historia(frame);
  await expect(pomiarHistorii(lista, pomiar)).toContainText(wHistorii);
  await expect(ostrzezeniaHistorii(lista)).toHaveText(uwagi ? [uwagi.historia] : []);
}

const UWAGA_9_I_95 = {
  okno: 'Dwa różne wieki kostne tego pomiaru: tutaj 9,0 l., w punkcie leczenia GH 9,5 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.',
  lista: 'Wiek 11 l. 0 mies. Punkt leczenia ma wiek kostny 9,5 l., a historia pomiarów 9,0 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.',
  historia: '⚠ Różne wieki kostne tego pomiaru: 9,0 l. i 9,5 l. Sprawdź wynik badania.',
};
const NORMA_5 = '≥5 cm/rok — wg wieku kostnego ';
const BADANIE_9 = { normaTempa: NORMA_5 + '9 lat', napisPola: napis('9', '11 lat 0 mies.', 6), pomiar: '134.8', wHistorii: 'Wiek kostny 9,0 l.' };
const KAFEL = (zrodlo, lata = '9', roznica = '−2,0') => `Wiek kostny (ost.)${lata} l${roznica} l vs metrykalnyz wieku 11 l. 0 mies. · ${zrodlo}`;

for (const { opis, imie, rows, gh, zrodlo } of [
  { opis: 'tylko w wierszu historii', imie: 'Ala', rows: wiersze({ 2: 9 }), gh: punkty(), zrodlo: 'z historii pomiarów' },
  { opis: 'tylko w punkcie leczenia GH tego pomiaru', imie: 'Ola', rows: wiersze(), gh: punkty({ 2: 9 }), zrodlo: 'z historii pomiarów' },
  { opis: 'tylko w punkcie leczenia GH bez wiersza historii', imie: 'Ewa', rows: wiersze().slice(0, 2), gh: punkty({ 2: 9 }), zrodlo: 'z punktu leczenia GH' },
]) test(`1. wiek kostny ${opis}: Analiza, karta GH i Historia mówią o tym samym badaniu przed zapisem, po „Zakończ wizytę” i po ponownym otwarciu`, async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie, rows, gh })), oczekiwane = { ...BADANIE_9, kafelTekst: KAFEL(zrodlo) };
  await nowaWizyta(frame, id);
  await sprawdzWszedzie(frame, oczekiwane);
  await finishVisit(frame, id);
  await sprawdzWszedzie(frame, oczekiwane);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await sprawdzWszedzie(frame, oczekiwane);
  // Zapis nie przepisuje badania do innych pomiarów ani do pola tej wizyty.
  const zapis = await najnowszy(frame, id);
  expect(wZapisie(zapis).filter(([, lata]) => lata != null)).toEqual(wZapisie({ advanced: { data: { measurements: rows } } }).filter(([, lata]) => lata != null));
  expect(zapis.advanced.boneAgeYears ?? null).toBeNull();
});

for (const { gdzie, popraw, po } of [
  { gdzie: 'w wierszu historii',
    async popraw(frame) {
      const okno = await otworzDane(frame), { pole, wpis } = await wpisOkna(okno, 11, 0);
      await expect(wpis.locator('[data-growth-bone-conflict]')).toHaveText(UWAGA_9_I_95.okno);
      await pole(4).fill('9.5');
      // Jeszcze przed „Zastosuj dane”.
      await expect(ostrzezeniaOkna(okno)).toHaveCount(0);
      await zastosuj(okno);
    },
    po: { ...BADANIE_9, normaTempa: NORMA_5 + '9 lat 6 mies.', napisPola: napis('9,5', '11 lat 0 mies.', 6), wHistorii: 'Wiek kostny 9,5 l.',
      kafelTekst: KAFEL('z historii pomiarów', '9,5', '−1,5') } },
  { gdzie: 'w punkcie leczenia',
    async popraw(frame, id) {
      await leczenie(frame, 'Punkty leczenia');
      const okno = await openEdit(frame, 'fikc-3');
      await fill(okno, { wiekKostny: '9' });
      await okno.getByRole('button', { name: /^Zapisz/ }).first().click();
      await expect(okno).toHaveCount(0);
      await quiet(frame, id);
    },
    po: { ...BADANIE_9, kafelTekst: KAFEL('z historii pomiarów') } },
]) test(`2. wiersz 9 l. i jego punkt GH 9,5 l.: ostrzeżenie przy wierszu, nad listą punktów i w Historii, zapis nie jest zatrzymany, a poprawka ${gdzie} usuwa je wszędzie`, async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Ela', rows: wiersze({ 2: 9 }), gh: punkty({ 2: 9.5 }) }));
  await nowaWizyta(frame, id);
  await sprawdzWszedzie(frame, { ...BADANIE_9, kafelTekst: KAFEL('z historii pomiarów'), uwagi: UWAGA_9_I_95 });
  await leczenie(frame, 'Punkty leczenia');
  await expect(punktListy(frame, 'fikc-3')).toContainText('wiek kostny 9,5 l.');
  await expect(punktListy(frame, 'fikc-3')).toContainText('w historii pomiarów 9,0 l.');

  // Zapis przy nierozstrzygniętej różnicy: bez pytania i bez zmiany żadnej z wartości.
  const { visitId } = await encounter(frame, id);
  await clickSave(page);
  await expect.poll(() => encounter(frame, id), { timeout: 30_000 }).toMatchObject({ mode: 'new', visitId, revision: 0, busy: false });
  await expect(frame.getByRole('alertdialog')).toHaveCount(0);
  const zapis = await najnowszy(frame, id);
  expect([zapis.visit.visitId, wZapisie(zapis), zapis.ghTherapyPoints.map(p => p.boneAge)])
    .toEqual([visitId, [[120, null], [126, null], [132, 9], [135, null]], [null, null, 9.5]]);

  await popraw(frame, id);
  await leczenie(frame, 'Punkty leczenia');
  await expect(ostrzezeniaListy(frame)).toHaveCount(0);
  await expect(punktListy(frame, 'fikc-3')).not.toContainText('w historii pomiarów');
  await finishVisit(frame, id);
  await sprawdzWszedzie(frame, po);
});

test('3. dawna wartość 12 l. bez czasu oznaczenia i badanie 8 l. z historii: liczy się badanie, napis mówi o obu, a zapis nie wpisuje 12 do żadnego pomiaru', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Iza', rows: wiersze({ 1: 8 }), kontekst: null, dawna: 12 }));
  const oczekiwane = { normaTempa: NORMA_5 + '8 lat', napisPola: napis('8', '10 lat 6 mies.', 12) + ' W karcie jest też 12 lat o nieznanym czasie oznaczenia.',
    kafelTekst: 'Wiek kostny (ost.)8 l−2,5 l vs metrykalnyz wieku 10 l. 6 mies. · z historii pomiarów', pomiar: '131.5', wHistorii: 'Wiek kostny 8,0 l.' };
  await nowaWizyta(frame, id);
  await sprawdzWszedzie(frame, oczekiwane);
  await finishVisit(frame, id);
  await sprawdzWszedzie(frame, oczekiwane);
  // Pomiar poprzedniej wizyty (11 lat 3 mies.), przy której zapisano dawną wartość, trafia do historii bez wieku kostnego.
  const zapis = await najnowszy(frame, id);
  expect(wZapisie(zapis)).toEqual([[120, null], [126, 8], [132, null], [135, null]]);
  expect(zapis.ghTherapyPoints.map(p => p.boneAge)).toEqual([null, null, null]);
  expect(zapis.advanced.boneAgeYears ?? null).toBeNull();
  expect(zapis.advanced.boneAgeContext).toMatchObject({ current: null, last: { years: 12, source: 'legacy' } });
});

test('4. otwarcie i obejrzenie starego zapisu nie zmienia wizyty', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  // Zapis starszej wersji ze wszystkim naraz: 12 l. bez czasu, przepisane do ostatniego wiersza, a w jego punkcie 9,5 l.
  const id = await zapisz(frame, pacjentka({ imie: 'Lena', rows: wiersze({ 1: 8, 2: 12 }), gh: punkty({ 2: 9.5 }), kontekst: null, dawna: 12 }));
  const przed = await patientRecord(frame, id);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await quiet(frame, id);
  expect((await encounter(frame, id)).mode).toBe('edit');
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toContain('wg wieku kostnego 9 lat 6 mies.');
  const okno = await otworzDane(frame);
  await expect(poleWizyty(okno).locator('input')).toHaveValue('12');
  await expect(ostrzezeniaOkna(okno)).toHaveCount(1);
  await okno.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  await okno.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await anuluj(okno);
  expect(await stanZapisu(frame)).toBe('saved');
  await leczenie(frame, 'Analiza');
  await expect(kafel(frame)).toContainText('9,5 l');
  await leczenie(frame, 'Punkty leczenia');
  await expect(ostrzezeniaListy(frame)).toHaveCount(1);
  await expect(ostrzezeniaHistorii(await historia(frame))).toHaveCount(1);
  // Lustro pól rozsyła zdarzenia change ok. 3,2 s po otwarciu wizyty.
  await page.waitForTimeout(4500);
  expect(await stanZapisu(frame)).toBe('saved');
  await finishVisit(frame, id);
  expect(await patientRecord(frame, id)).toEqual(przed);
});

for (const { wizyta, otworz } of [
  { wizyta: 'nowa wizyta', async otworz(frame) {
    const id = await zapisz(frame, pacjentka({ imie: 'Maja' }));
    await nowaWizyta(frame, id);
    await leczenie(frame, 'Punkty leczenia');
    await addVisitPoint(frame);
    await quiet(frame, id);
    return id;
  } },
  { wizyta: '„Edytuj wizytę”', async otworz(frame) {
    const dane = pacjentka({ imie: 'Nela' });
    // Punkt leczenia tej wizyty (11 l. 3 mies.) z wiekiem kostnym, którego nie ma w polu wizyty.
    dane.user.measurementUid = 'm-fikc-wizyta';
    dane.ghTherapyPoints.push(point('fikc-4', 'continue', 11, 3, 28.8, 136.4, 0.85, { boneAge: 9.5, measurementUid: 'm-fikc-wizyta' }));
    const id = await zapisz(frame, dane);
    await openPatientOverview(frame, id);
    await openVisitAnalysis(frame, 'restore');
    await quiet(frame, id);
    await expect.poll(() => norma(frame), { timeout: 30_000 }).toContain('wg wieku kostnego 9 lat 6 mies.');
    await leczenie(frame, 'Punkty leczenia');
    return id;
  } },
]) test(`5. wiek kostny poprawiony w punkcie GH tej wizyty i od razu „Zakończ wizytę” (${wizyta}): zapisany wynik liczy się z nowej wartości`, async ({ page }) => {
  const frame = await createFictionalAccount(page), id = await otworz(frame);
  const { visitId } = await encounter(frame, id);
  const nowy = (await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id))).at(-1);
  const okno = await openEdit(frame, nowy);
  await fill(okno, { wiekKostny: '10,5' });
  await okno.getByRole('button', { name: /^Zapisz/ }).first().click();
  await expect(okno).toHaveCount(0);
  await finishVisit(frame, id);
  const zapis = (await patientRecord(frame, id)).snapshots.find(s => s.payload.visit?.visitId === visitId).payload;
  expect(zapis.ghTherapyPoints.at(-1).boneAge).toBe(10.5);
  expect(zapis.advanced.data.tempo.normLabel).toContain('wg wieku kostnego 10 lat 6 mies.');
  await leczenie(frame, 'Analiza');
  await expect(kafel(frame)).toContainText('10,5 l');
});

test('6. „Edytuj” w Historii zmienia wiek kostny pomiaru: Historia, karta GH i Analiza idą za poprawką', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Zoja', rows: wiersze({ 2: 9 }) }));
  await openPatientOverview(frame, id);
  const lista = await historia(frame), pomiar = pomiarHistorii(lista, '134.8');
  await expect(pomiar).toContainText('Wiek kostny 9,0 l.');
  await pomiar.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const okno = frame.locator('.vilda-quick-measure-overlay'), pole = okno.getByLabel('Wiek kostny (lata)', { exact: true });
  await expect(pole).toHaveValue('9');
  await pole.fill('10,5');
  await okno.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect(pomiarHistorii(lista, '134.8')).toContainText('Wiek kostny 10,5 l.');
  expect(wZapisie(await najnowszy(frame, id))).toEqual([[120, null], [126, null], [132, 10.5]]);
  const po = { normaTempa: '≥4 cm/rok — wg wieku kostnego 10 lat 6 mies. (okres okołopokwitaniowy)', napisPola: napis('10,5', '11 lat 0 mies.', 3), pomiar: '134.8', wHistorii: 'Wiek kostny 10,5 l.',
    kafelTekst: KAFEL('z historii pomiarów', '10,5', '−0,5') };
  await leczenie(frame, 'Analiza');
  await expect(kafel(frame)).toHaveText(po.kafelTekst);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await quiet(frame, id);
  await sprawdzWszedzie(frame, po);
});

test('7. F5 w trakcie wizyty: to samo badanie i te same ostrzeżenia, także przy polu tej wizyty', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Ida', rows: wiersze({ 2: 9 }), gh: punkty({ 2: 9.5 }) }));
  await nowaWizyta(frame, id);
  const przed = { ...BADANIE_9, kafelTekst: KAFEL('z historii pomiarów'), uwagi: UWAGA_9_I_95 };
  await sprawdzWszedzie(frame, przed);
  const wizyta = await encounter(frame, id);
  await odswiez(page, frame, id);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'new', visitId: wizyta.visitId, snapshotId: null });
  await sprawdzWszedzie(frame, przed);

  // Wiek kostny tej wizyty w polu 10 l., a w jej punkcie leczenia 11 l.
  let okno = await otworzDane(frame);
  await poleWizyty(okno).locator('input').fill('10');
  await zastosuj(okno);
  await leczenie(frame, 'Punkty leczenia');
  await addVisitPoint(frame);
  await quiet(frame, id);
  const nowy = (await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id))).at(-1);
  const punkt = await openEdit(frame, nowy);
  await fill(punkt, { wiekKostny: '11' });
  await punkt.getByRole('button', { name: /^Zapisz/ }).first().click();
  await expect(punkt).toHaveCount(0);
  await quiet(frame, id);
  const sprawdz = async () => {
    await zaklad(frame, 'Analiza').click();
    await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe('≥4 cm/rok — wg wieku kostnego 10 lat (okres okołopokwitaniowy)');
    okno = await otworzDane(frame);
    await expect(ostrzezeniaOkna(okno)).toHaveText(['Punkt leczenia GH z tej wizyty ma wiek kostny 11,0 l. Obliczenia korzystają z wartości z tego pola.', UWAGA_9_I_95.okno]);
    await anuluj(okno);
    await leczenie(frame, 'Punkty leczenia');
    await expect(ostrzezeniaListy(frame)).toHaveText([UWAGA_9_I_95.lista,
      'Wiek 11 l. 6 mies. Punkt leczenia ma wiek kostny 11,0 l., a pole wieku kostnego tej wizyty 10,0 l. Obliczenia korzystają z 10,0 l. Sprawdź wynik badania i popraw błędną wartość.']);
    await leczenie(frame, 'Analiza');
    await expect(kafel(frame)).toHaveText('Wiek kostny (ost.)10 l−1,5 l vs metrykalnyz wieku 11 l. 6 mies. · z tej wizyty');
  };
  await sprawdz();
  await odswiez(page, frame, id);
  await sprawdz();
});
