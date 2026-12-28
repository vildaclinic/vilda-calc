// P-WIEK-KOSTNY-ODCZYT (docs/clinical/ALGORITHMS.md) — jedna zasada wieku kostnego w całej aplikacji:
//   1) jeden pomiar, jeden wiek kostny; 2) liczy się najnowsze badanie o znanym czasie, nie późniejsze niż pomiar, i każde
//   zachowuje swój wiek oznaczenia; 3) dwie różne wartości jednego pomiaru: ostrzeżenie, a do wyjaśnienia liczy się wiersz
//   historii albo pole wizyty; 4) dawna wartość bez daty należy do pierwszego pomiaru z tą liczbą, a gdy nie ma jej przy żadnym,
//   do wizyty, w której ją zapisano. Pozostałe pomiary z tą liczbą to kopie.
//
// Ten plik sprawdza w przeglądarce, że Analiza, karta leczenia GH, lista „Punkty leczenia” i Historia mówią o tym samym
// badaniu: przed zapisem, po „Zakończ wizytę”, po ponownym otwarciu i po F5, a także po poprawce wieku innego pomiaru
// i po „Przyjmij dane z bazy”. Regułę sprawdza wiek-kostny-badania.test.mjs,
// telefon — wiek-kostny-odczyt-mobile.spec.mjs. Wszystkie osoby, pomiary i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, FICTIONAL_VAULT_PASSWORD, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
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

const napis = (lata, przy, temu, dopisek = '') => `Ostatni znany wiek kostny: ${lata} ${lata.includes(',') ? 'roku' : 'lat'}, oznaczony przy wieku ${przy} (${temu} mies. temu). ${dopisek}Wynik pozostaje dostępny dla obliczeń.`;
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
const NORMA_5 = '≥5 cm/rok — wg wieku kostnego ', NORMA_12 = '≥4 cm/rok — wg wieku kostnego 12 lat (okres okołopokwitaniowy)';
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

test('3. dawna wartość 12 l. z pola poprzedniej wizyty i starsze badanie 8 l.: liczy się 12 l. z tamtej wizyty z dopiskiem o dacie, a zapis wpisuje je tylko do jej pomiaru', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Iza', rows: wiersze({ 1: 8 }), kontekst: null, dawna: 12 }));
  // Karta czyta zapis: przed „Zakończ wizytę” wynik stoi w polu tamtej wizyty, potem w wierszu jej pomiaru.
  const kafel12 = zrodlo => `Wiek kostny (ost.)12 l+0,8 l vs metrykalnyz wieku 11 l. 3 mies. · ${zrodlo} · daty badania nie zapisano`;
  const oczekiwane = { normaTempa: NORMA_12, napisPola: napis('12', '11 lat 3 mies.', 3, 'Daty badania nie zapisano, przyjęto pierwszy pomiar z tą liczbą. '),
    pomiar: '136.4', wHistorii: 'Wiek kostny 12,0 l.' };
  await nowaWizyta(frame, id);
  await sprawdzWszedzie(frame, { ...oczekiwane, kafelTekst: kafel12('z tej wizyty') });
  await finishVisit(frame, id);
  await sprawdzWszedzie(frame, { ...oczekiwane, kafelTekst: kafel12('z historii pomiarów') });
  // Pomiar poprzedniej wizyty (11 lat 3 mies.) jest pierwszym z tą liczbą, więc trafia do historii razem z nią.
  const zapis = await najnowszy(frame, id);
  expect(wZapisie(zapis)).toEqual([[120, null], [126, 8], [132, null], [135, 12]]);
  expect(zapis.ghTherapyPoints.map(p => p.boneAge)).toEqual([null, null, null]);
  expect(zapis.advanced.boneAgeYears ?? null).toBeNull();
  expect(zapis.advanced.boneAgeContext).toMatchObject({ current: null, last: { years: 12, source: 'legacy' } });
});

test('4. otwarcie i obejrzenie starego zapisu nie zmienia wizyty', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  // Zapis starszej wersji ze wszystkim naraz: dawne 12 l. w polu wizyty i w ostatnim wierszu, a w punkcie tego wiersza 9,5 l.
  // Badaniem jest wiersz (pierwszy pomiar z tą liczbą), pole wizyty ma kopię, a różnica z punktem daje ostrzeżenie.
  const id = await zapisz(frame, pacjentka({ imie: 'Lena', rows: wiersze({ 1: 8, 2: 12 }), gh: punkty({ 2: 9.5 }), kontekst: null, dawna: 12 }));
  const przed = await patientRecord(frame, id);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await quiet(frame, id);
  expect((await encounter(frame, id)).mode).toBe('edit');
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe(NORMA_12);
  const okno = await otworzDane(frame);
  await expect(poleWizyty(okno).locator('input')).toHaveValue('12');
  await expect(ostrzezeniaOkna(okno)).toHaveCount(1);
  await okno.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  await okno.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await anuluj(okno);
  expect(await stanZapisu(frame)).toBe('saved');
  await leczenie(frame, 'Analiza');
  await expect(kafel(frame)).toHaveText(KAFEL('z historii pomiarów · daty badania nie zapisano', '12', '+1,0'));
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

// ── Poprawki po kontroli całości ──

/** Zapis starszej wersji: 12 l. bez daty badania przy 10 l. 6 mies. (131,5 cm), przepisane do wiersza 11 l. 0 mies. (134,8 cm) i pola wizyty. */
for (const { opis, imie, gh, wHistorii, uwagi } of [
  { opis: 'Historia pokazuje ją tylko przy pierwszym pomiarze', imie: 'Kasia', gh: punkty(), wHistorii: null, uwagi: [] },
  { opis: 'a punkt GH kopii ma 9,5 l.: Historia pokazuje przy niej 9,5 l. i ostrzeżenie z obiema wartościami', imie: 'Hela', gh: punkty({ 2: 9.5 }),
    wHistorii: 'Wiek kostny 9,5 l.', uwagi: ['⚠ Różne wieki kostne tego pomiaru: 12,0 l. i 9,5 l. Sprawdź wynik badania.'] },
]) test(`8. dawna wartość 12 l. bez daty badania przepisana do kolejnego wiersza historii, ${opis}`, async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie, rows: wiersze({ 1: 12, 2: 12 }), gh, kontekst: null, dawna: 12 }));
  const sprawdz = async () => {
    const lista = await historia(frame), pomiar = pomiarHistorii(lista, '134.8');
    await expect(pomiar).toHaveCount(1);
    if (wHistorii) await expect(pomiar).toContainText(wHistorii);
    else await expect(pomiar).not.toContainText(/wiek kostny/i);
    await expect(ostrzezeniaHistorii(lista)).toHaveText(uwagi);
    await expect(pomiarHistorii(lista, '131.5')).toContainText('Wiek kostny 12,0 l.');
    await expect(lista.getByText('Wiek kostny 12,0 l.')).toHaveCount(1);
  };
  await openPatientOverview(frame, id);
  await sprawdz();
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await wpiszPomiar(frame, '138', '29.5');
  await finishVisit(frame, id);
  await sprawdz();
  // Zapisane wiersze zostają bez zmian. Pomiar poprzedniej wizyty miał kopię, więc trafia do historii bez niej.
  expect(wZapisie(await najnowszy(frame, id))).toEqual([[120, null], [126, 12], [132, 12], [135, null]]);
});

// Badanie 9 l. przy wieku 10 l. 10 mies. nie ma swojego wiersza historii. Oba wiersze mają źle wpisany wiek: lekarz poprawia
// najpierw lata, więc w trakcie poprawki wiersz ma na chwilę wiek 10 l. 10 mies.
const BADANIE_BEZ_WIERSZA = { version: 1, current: null, last: { years: 9, atAgeMonths: 130, dateISO: null, source: 'measured', id: 'fikc-badanie' } };
const NAPIS_BEZ_WIERSZA = napis('9', '10 lat 10 mies.', 8);
const zlyWiek = imie => pacjentka({ imie, gh: [], kontekst: BADANIE_BEZ_WIERSZA, rows: [
  { ageMonths: 106, height: 128.4, weight: 25.1, uid: 'm-fikc-8-10', boneAgeYears: 7.5 },
  { ageMonths: 118, height: 129, weight: 25.4, uid: 'm-fikc-9-10', boneAgeYears: 8 }] });
async function sprawdzPoPoprawceWieku(frame, id) {
  await finishVisit(frame, id);
  const zapis = await najnowszy(frame, id);
  expect(wZapisie(zapis)).toEqual([[121, 7.5], [122, 8], [135, null]]);
  expect(zapis.advanced.boneAgeContext).toEqual(BADANIE_BEZ_WIERSZA);
  expect(zapis.advanced.data.tempo.normLabel).toBe(NORMA_5 + '9 lat');
}

test('9. poprawka wieku innego pomiaru w „Dane i pomiary” przez miesiąc ostatniego badania nie zmienia napisu o tym badaniu', async ({ page }) => {
  const frame = await createFictionalAccount(page), id = await zapisz(frame, zlyWiek('Gaja'));
  await nowaWizyta(frame, id);
  let okno = await otworzDane(frame);
  await expect(poleWizyty(okno)).toContainText(NAPIS_BEZ_WIERSZA);
  // Lata i miesiące w jednym otwarciu okna.
  let { pole } = await wpisOkna(okno, 9, 10);
  await pole(0).fill('10');
  await expect(poleWizyty(okno)).toContainText(NAPIS_BEZ_WIERSZA);
  await pole(1).fill('2');
  await zastosuj(okno);
  okno = await otworzDane(frame);
  await expect(poleWizyty(okno)).toContainText(NAPIS_BEZ_WIERSZA);
  // Najpierw same lata i „Zastosuj dane”, potem miesiące.
  ({ pole } = await wpisOkna(okno, 8, 10));
  await pole(0).fill('10');
  await zastosuj(okno);
  okno = await otworzDane(frame);
  ({ pole } = await wpisOkna(okno, 10, 10));
  await pole(1).fill('1');
  await zastosuj(okno);
  okno = await otworzDane(frame);
  await expect(poleWizyty(okno)).toContainText(NAPIS_BEZ_WIERSZA);
  await anuluj(okno);
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe(NORMA_5 + '9 lat');
  await sprawdzPoPoprawceWieku(frame, id);
});

// Gabinet chowa dawną tabelę wzrastania i sam zmienia jej pola, więc wartość wpisuje tu test, ze zdarzeniami pola formularza.
test('10. ta sama poprawka w tabeli wzrastania formularza, lata i dopiero po przeliczeniu miesiące, też nie zmienia napisu', async ({ page }) => {
  const frame = await createFictionalAccount(page), id = await zapisz(frame, zlyWiek('Rita'));
  await nowaWizyta(frame, id);
  const napisFormularza = frame.locator('#advBoneAgeLastInfo');
  await expect(napisFormularza).toHaveText(NAPIS_BEZ_WIERSZA);
  const wpisz = (uid, pole, wartosc) => frame.locator(`#advMeasurements .measure-row[data-measurement-uid="${uid}"] ${pole}`).evaluate((input, value) => {
    input.value = value;
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
  }, wartosc);
  const wiekPrzeliczony = () => frame.evaluate(() => window.advancedGrowthData.measurements.map(r => Math.round(r.ageMonths)).sort((a, b) => a - b));
  await wpisz('m-fikc-9-10', '.adv-age-years', '10');
  await expect.poll(wiekPrzeliczony, { message: 'przeliczenie z wiekiem 10 l. 10 mies.' }).toEqual([106, 130, 135]);
  await wpisz('m-fikc-9-10', '.adv-age-months', '2');
  await expect.poll(wiekPrzeliczony).toEqual([106, 122, 135]);
  await expect(napisFormularza).toHaveText(NAPIS_BEZ_WIERSZA);
  await wpisz('m-fikc-8-10', '.adv-age-years', '10');
  await wpisz('m-fikc-8-10', '.adv-age-months', '1');
  await expect.poll(wiekPrzeliczony).toEqual([121, 122, 135]);
  await expect(napisFormularza).toHaveText(NAPIS_BEZ_WIERSZA);
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe(NORMA_5 + '9 lat');
  await sprawdzPoPoprawceWieku(frame, id);
});

// Badanie 9 l. pomiaru sprzed dwóch wizyt (10 l. 6 mies.): stoi w wierszu historii i jako „ostatni znany” w zapisie wizyty.
const BADANIE_10_6 = { version: 1, current: null, last: { years: 9, atAgeMonths: 126, dateISO: null, source: 'measured', id: 'fikc-badanie' } };
const TYTUL_BRAMY = 'Ktoś inny zmienił ten rekord po wczytaniu danych';

/** Druga karta przeglądarki, to samo konto: „Edytuj” pomiaru 131,5 cm w Historii i wyczyszczony wiek kostny. */
async function wyczyscWiekKostnyWDrugiejKarcie(context, id) {
  const karta = await context.newPage();
  await karta.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.waitForFunction(() => Boolean(window.VildaVault));
  await karta.evaluate(async haslo => {
    const [konto] = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(konto.userId, haslo);
  }, FICTIONAL_VAULT_PASSWORD);
  await readyForPatient(karta);
  // Sejf otworzył kod testu; ekran logowania znika po odświeżeniu.
  await karta.reload({ waitUntil: 'load' });
  await readyForPatient(karta);
  await openPatientOverview(karta, id);
  const lista = await historia(karta), pomiar = pomiarHistorii(lista, '131.5');
  await expect(pomiar).toContainText('Wiek kostny 9,0 l.');
  await pomiar.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await karta.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const okno = karta.locator('.vilda-quick-measure-overlay');
  await okno.getByLabel('Wiek kostny (lata)', { exact: true }).fill('');
  await okno.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect(pomiar).not.toContainText(/wiek kostny/i);
  const { snapshots: [glowa] } = await patientRecord(karta, id);
  expect([wZapisie(glowa.payload), glowa.payload.advanced.boneAgeContext]).toEqual([[[120, null], [126, null], [132, null]], PUSTY]);
  await karta.close();
}
async function przyjmijDaneZBazy(frame) {
  const brama = frame.getByRole('alertdialog', { name: TYTUL_BRAMY });
  await expect(brama).toBeVisible({ timeout: 60_000 });
  await expect(brama.locator('.vilda-auth-conflict-list')).toHaveText(/wzrost 131\.5 cm, masa 26\.5 kg, bez wieku kostnego .*w formularzu: .*wiek kostny 9 l\./);
  await brama.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(brama).toHaveCount(0);
}
/** Zapisana wersja otwartej wizyty o tym numerze zmiany. */
async function zapisanaWizyta(start, id, visitId, revision) {
  await expect.poll(() => encounter(start, id), { timeout: 60_000 }).toMatchObject({ mode: 'new', visitId, revision, busy: false });
  return (await patientRecord(start, id)).snapshots.find(s => s.payload.visit?.visitId === visitId).payload;
}
/** Wyczyszczonego badania nie ma w zapisie: ani w wierszu, ani jako „ostatni znany”, a norma tempa jest z wieku. */
function sprawdzZapisBezBadania(zapis) {
  expect(wZapisie(zapis)).toEqual([[120, null], [126, null], [132, null], [135, null]]);
  expect([zapis.advanced.boneAgeYears ?? null, zapis.advanced.data.boneAgeMonths ?? null, zapis.advanced.boneAgeContext, zapis.advanced.data.boneAgeContext])
    .toEqual([null, null, PUSTY, PUSTY]);
}
/** Ani napisu o ostatnim badaniu, ani normy tempa z wieku kostnego. */
async function sprawdzAnalizeBezBadania(frame) {
  await zaklad(frame, 'Analiza').click();
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toMatch(/^≥(?!.*wieku kostnego)/);
  const okno = await otworzDane(frame);
  await expect(poleWizyty(okno)).not.toContainText('Ostatni znany');
  await expect(poleWizyty(okno).locator('input')).toHaveValue('');
  await anuluj(okno);
}

test('11. wiek kostny wyczyszczony w drugiej karcie i „Przyjmij dane z bazy”: następny zapis wizyty nie przywraca badania', async ({ page, context }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ imie: 'Daria', rows: wiersze({ 1: 9 }), kontekst: BADANIE_10_6 }));
  await nowaWizyta(frame, id);
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe(NORMA_5 + '9 lat');
  const { visitId } = await encounter(frame, id);
  await wyczyscWiekKostnyWDrugiejKarcie(context, id);

  await clickSave(page);
  await przyjmijDaneZBazy(frame);
  sprawdzZapisBezBadania(await zapisanaWizyta(frame, id, visitId, 0));
  await sprawdzAnalizeBezBadania(frame);

  await wpiszPomiar(frame, '138', '29.8');
  await clickSave(page);
  const drugi = await zapisanaWizyta(frame, id, visitId, 1);
  expect(drugi.user.weight).toBe(29.8);
  sprawdzZapisBezBadania(drugi);
  expect(drugi.advanced.data.tempo.normLabel).not.toContain('wieku kostnego');
  await expect(frame.getByRole('alertdialog', { name: TYTUL_BRAMY })).toHaveCount(0);
  await sprawdzAnalizeBezBadania(frame);
  await finishVisit(frame, id);
  const lista = await historia(frame);
  await expect(pomiarHistorii(lista, '131.5')).toHaveCount(1);
  await expect(lista).not.toContainText(/wiek kostny \d/i);
});

// Strona Klirensu nie ma tabeli wzrastania: jej szkic wizyty niesie badanie sprzed poprawki, dopóki zapisu nie przyjmie formularz.
test('12. poprawka z drugiej karty, gdy lekarz jest w Klirensie: zapis czeka na formularz wizyty, a Klirens nie przywraca badania', async ({ page, context }) => {
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page, start);
  const id = await zapisz(start, pacjentka({ imie: 'Nina', rows: wiersze({ 1: 9 }), kontekst: BADANIE_10_6 }));
  await nowaWizyta(start, id);
  const { visitId } = await encounter(start, id);
  await wyczyscWiekKostnyWDrugiejKarcie(context, id);

  const doKlirensu = async () => {
    await page.evaluate(() => { location.hash = '#/klirens'; });
    await expect(page.locator('iframe.app-pane[title="Kalkulator klirensu"]')).toBeVisible();
    const klirens = await shellFrame(page, 'Kalkulator klirensu');
    await useSavedFixturePlan(klirens);
    await klirens.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    expect(await klirens.locator('#advMeasurements').count()).toBe(0);
    return () => klirens.evaluate(() => window.VildaPersistence.readMainSession().advanced.boneAgeContext);
  };
  const doWizyty = async () => {
    await page.evaluate(() => { location.hash = '#/start'; });
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    const wroc = start.getByRole('button', { name: 'Wróć do wizyty', exact: true });
    await expect(wroc.or(start.locator('#weight')).filter({ visible: true }).first()).toBeVisible();
    if (await wroc.isVisible()) await wroc.click();
    await showResumedVisitAnalysis(start);
  };
  await doKlirensu();
  await clickSave(page);
  await expect(page.getByRole('status').filter({ hasText: 'Nie udało się potwierdzić zapisu. Sprawdź otwartą wizytę.' })).toBeVisible();
  expect(await encounter(start, id)).toMatchObject({ mode: 'new', visitId, revision: null, busy: false });
  await doWizyty();
  await clickSave(page);
  await przyjmijDaneZBazy(start);
  sprawdzZapisBezBadania(await zapisanaWizyta(start, id, visitId, 0));

  const szkic = await doKlirensu();
  await expect.poll(szkic).toEqual(PUSTY);
  await doWizyty();
  await wpiszPomiar(start, '138', '29.8');
  await clickSave(page);
  const drugi = await zapisanaWizyta(start, id, visitId, 1);
  expect(drugi.user.weight).toBe(29.8);
  sprawdzZapisBezBadania(drugi);
  await sprawdzAnalizeBezBadania(start);
});

test('13. pole wizyty 10 l., a jej własny wiersz historii 9 l.: ostrzeżenie pod polem, liczy się pole, a nowa wizyta przenosi do wiersza 10 l.', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const dane = pacjentka({ imie: 'Lidia', dawna: 10, rows: [...wiersze(), { ageMonths: 135, height: 136.4, weight: 28.8, dateISO: '2026-03-17', uid: 'm-fikc-wizyta', boneAgeYears: 9 }],
    kontekst: { version: 1, current: { years: 10, atAgeMonths: 135, dateISO: null, source: 'measured', id: 'fikc-badanie' }, last: null } });
  dane.user.measurementUid = 'm-fikc-wizyta';
  const id = await zapisz(frame, dane), przed = await patientRecord(frame, id);
  await openPatientOverview(frame, id);
  let lista = await historia(frame);
  await expect(pomiarHistorii(lista, '136.4')).toHaveCount(1);
  await expect(pomiarHistorii(lista, '136.4')).toContainText('Wiek kostny 10,0 l.');
  await expect(ostrzezeniaHistorii(lista)).toHaveText(['⚠ Różne wieki kostne tego pomiaru: 9,0 l. i 10,0 l. Sprawdź wynik badania.']);

  await openVisitAnalysis(frame, 'restore');
  await quiet(frame, id);
  const NORMA_10 = '≥4 cm/rok — wg wieku kostnego 10 lat (okres okołopokwitaniowy)';
  await expect.poll(() => norma(frame), { timeout: 30_000 }).toBe(NORMA_10);
  let okno = await otworzDane(frame);
  await expect(poleWizyty(okno).locator('input')).toHaveValue('10');
  await expect(poleWizyty(okno).locator('[data-growth-bone-conflict]'))
    .toHaveText('Wiersz historii tej wizyty ma wiek kostny 9,0 l. Obliczenia korzystają z wartości z tego pola.');
  await expect(ostrzezeniaOkna(okno)).toHaveCount(1);
  // Pole zgodne z wierszem: bez ostrzeżenia, jeszcze przed „Zastosuj dane”.
  await poleWizyty(okno).locator('input').fill('9');
  await expect(ostrzezeniaOkna(okno)).toHaveCount(0);
  await poleWizyty(okno).locator('input').fill('10');
  await expect(ostrzezeniaOkna(okno)).toHaveCount(1);
  await anuluj(okno);
  expect(await stanZapisu(frame)).toBe('saved');
  await finishVisit(frame, id);
  expect(await patientRecord(frame, id)).toEqual(przed);

  await nowaWizyta(frame, id);
  await finishVisit(frame, id);
  const zapis = await najnowszy(frame, id);
  expect(wZapisie(zapis)).toEqual([[120, null], [126, null], [132, null], [135, 10]]);
  lista = await historia(frame);
  await expect(pomiarHistorii(lista, '136.4')).toContainText('Wiek kostny 10,0 l.');
  await expect(ostrzezeniaHistorii(lista)).toHaveCount(0);
});
