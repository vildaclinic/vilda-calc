import { expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, useSavedFixturePlan } from './centile-live-fixture.mjs';

// P-DOCPRO-WSTECZ — po „Wstecz” do samodzielnej docpro.html przeglądarka nie wpisuje do kart wartości poprzedniego pacjenta.
// Wspólne scenariusze: komputer (docpro-wstecz-pacjent.spec.mjs) i telefon (docpro-wstecz-pacjent-mobile.spec.mjs).
// Wyłącznie fikcyjni pacjenci, sejf w efemerycznym profilu. Wartości wpisów to znaczniki testu, nie zalecenia kliniczne.

const pacjenci = () => ({
  a: fictionalPatient(),
  b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' }),
});

// Karty, których pola wypełnia lekarz. Kolejność jest kolejnością otwierania.
const KARTY = [
  { przycisk: '#toggleFluTherapy', karta: '#fluCard', wpisy: { infectionSelect: 'grypa', fluBrand: 'Ebilfumin' } },
  { przycisk: '#toggleHypertensionTherapy', karta: '#hypertensionCard', wpisy: { htnSbp: '157', htnDbp: '99' } },
  { przycisk: '#toggleThyroidCancerKids', karta: '#thyroidCancerKidsCard', zakladka: '#thyTabCancer', wpisy: { thyPreBeth: 'VI', thyPreCancerType: 'mtc' } },
  { przycisk: '#toggleBisphos', karta: '#bisphosCard', zakladka: '#bisphosTabMonBtn', wpisy: {
    bisphosMonDate: '2026-06-16', bisphosMonAge: '13', bisphosMonAgeMonths: '5', bisphosMonWeight: '51.5', bisphosMonIndication: 'crmo',
    bisphosMonDrug: 'zomikos', bisphosMonDose: '0.05', bisphosMonCycleDays: '1', bisphosMonInfusion: '45', bisphosMonLsZ: '-3.3',
    bisphosMonTblhZ: '-2.9', bisphosMonFractures: '2', bisphosMonHeightSds: '-1.7', bisphosMonVas: '6' } },
];
const WPISY = Object.assign({}, ...KARTY.map(k => k.wpisy));
// Drugi lek z listy, żeby odróżnić wybór lekarza od pierwszego leku ustawianego przez kartę.
const ANTYBIOTYK = { abxIndication: 'uti_uncomplicated', abxDrug: 'Amoksycylina z kwasem klawulanowym', abxDuration: '9' };

const wartosci = (page, ids) => page.evaluate(lista => Object.fromEntries(lista.map(id => [id, document.getElementById(id)?.value ?? null])), ids);

/**
 * Każde pole kart (nie tylko wypełnione u A), które ma wartość inną niż w znacznikach strony: „id=wartość”. Kilka takich
 * wartości ustawiają same karty (np. preparat na ospę dobrany z wieku), dlatego wzorcem jest świeża strona pacjenta B.
 */
const polaNiedomyslne = page => page.evaluate(() => {
  const karty = ['fluCard', 'obesityCard', 'hypertensionCard', 'thyroidCancerKidsCard', 'bisphosCard', 'sgaBirthCard', 'ghTherapyEditContainer', 'ghTherapyRetroContainer'];
  return karty.flatMap(k => [...document.querySelectorAll(`#${k} input, #${k} select, #${k} textarea`)]).filter(p => p.type !== 'hidden' && p.type !== 'file').filter(p => {
    if (p.type === 'checkbox' || p.type === 'radio') return p.checked !== p.defaultChecked;
    if (p.tagName !== 'SELECT') return p.value !== p.defaultValue;
    const domyslna = [...p.options].find(o => o.defaultSelected) || p.options[0];
    return !!domyslna && p.value !== '' && p.value !== domyslna.value;
  }).map(p => `${p.id || p.name}=${p.type === 'checkbox' || p.type === 'radio' ? p.checked : p.value}`);
});

async function gotowa(page) {
  await page.waitForLoadState('load');
  await useSavedFixturePlan(page);
  await readyForPatient(page);
  if (!new URL(page.url()).pathname.endsWith('/docpro.html')) return;
  await page.waitForFunction(() => window.VildaDocproStatePersistence.isReady());
  await expect(async () => {
    const potwierdz = page.locator('#professionalConfirmBtn');
    if (await potwierdz.isVisible()) await potwierdz.click();
    await expect(page.locator('#toggleHypertensionTherapy')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
}

async function otworzKarte(page, { przycisk, karta, zakladka }) {
  await expect(async () => {
    if (!await page.locator(karta).isVisible()) await page.locator(przycisk).click();
    await expect(page.locator(karta)).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  if (zakladka) await page.locator(zakladka).click();
}

async function docproZPacjentemA(page) {
  page.on('dialog', d => d.accept().catch(() => {}));
  const { ids } = await createFictionalVault(page, { pwzNumber: '6000001' }, pacjenci());
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await gotowa(page);
  await loadPatient(page, ids.b, 'restore');
  await page.waitForTimeout(1500);
  const swiezaB = await polaNiedomyslne(page);
  expect(swiezaB.filter(wpis => Object.keys(WPISY).some(id => wpis.startsWith(`${id}=`))), 'świeża strona B nie ma wpisów').toEqual([]);
  await loadPatient(page, ids.a, 'restore');
  return { ids, swiezaB };
}

const kopiaRobocza = (page, ids) => page.evaluate(lista => {
  const byId = window.VildaPersistence.readSharedPersist({ ensurePersist: false })?.byId || {};
  return Object.fromEntries(lista.map(id => [id, byId[id] ?? null]));
}, ids);

/** Wpisy lekarza u A we wszystkich kartach; kończy, gdy aplikacja ma je w kopii roboczej. */
async function wypelnij(page, { antybiotyk = false } = {}) {
  const wpisane = { ...WPISY };
  if (antybiotyk) {
    await otworzKarte(page, { przycisk: '#toggleAbxTherapy', karta: '#antibioticTherapyCard' });
    await page.locator('#abxIndication').selectOption(ANTYBIOTYK.abxIndication);
    await page.locator('#abxDrug').selectOption(ANTYBIOTYK.abxDrug);
    // Ostatnia postać z listy — nie ta, którą ustawia karta. Czas leczenia na końcu, bo karta zmienia go razem z postacią.
    await page.locator('#abxForm').selectOption({ index: await page.locator('#abxForm option').count() - 1 });
    Object.assign(wpisane, ANTYBIOTYK, await wartosci(page, ['abxForm']));
  }
  for (const k of KARTY) await otworzKarte(page, k);
  for (const [id, wartosc] of Object.entries(wpisane)) {
    if (/^abx(?!Duration)/.test(id)) continue; // wybrane wyżej
    const pole = page.locator(`#${id}`);
    if (await pole.evaluate(e => e.tagName === 'SELECT')) await pole.selectOption(wartosc);
    else { await pole.fill(wartosc); await pole.blur(); }
  }
  expect(await wartosci(page, Object.keys(wpisane)), 'wpisy A są na stronie').toEqual(wpisane);
  await expect.poll(() => kopiaRobocza(page, Object.keys(wpisane)), { timeout: 10_000 }).toEqual(wpisane);
  // Stan karty antybiotyku zapisuje osobny magazyn DocPro.
  if (antybiotyk) await expect.poll(() => page.evaluate(() => {
    const stan = window.VildaPersistence.readDocproUi()?.moduleStates?.antibiotic;
    return [stan?.drug, stan?.form];
  }), { timeout: 10_000 }).toEqual([wpisane.abxDrug, wpisane.abxForm]);
  return { ...wpisane, ...(antybiotyk ? await wartosci(page, ['abxDoseInput']) : {}) };
}

/** Samodzielna strona Start, tam (opcjonalnie) inny pacjent, potem „Wstecz” do DocPro. */
async function naStartIWstecz(page, naStart = async () => {}) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await gotowa(page);
  await naStart();
  await expect(async () => {
    if (!page.url().includes('docpro.html')) await page.evaluate(() => { setTimeout(() => history.back(), 0); });
    await page.waitForURL(/docpro\.html/, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await gotowa(page);
  // Zegar testu podstawia własne `performance`, więc rodzaj wejścia czytamy z Navigation API.
  expect(await page.evaluate(() => navigation.activation.navigationType), 'powrót przyciskiem „Wstecz”').toBe('traverse');
}

// --- Scenariusze ---------------------------------------------------------------------------------------------------

/**
 * A wypełnia karty, na Start wczytany B, „Wstecz”: żadne pole kart nie ma cudzej wartości. Z otwartą kartą antybiotyku
 * (tworzoną dopiero przez moduł) przeglądarka wpisywała wartości do INNYCH pól, np. dawkę antybiotyku do ciśnienia.
 */
export async function wsteczPoZmianiePacjenta(page, opcje) {
  const { ids, swiezaB } = await docproZPacjentemA(page);
  await wypelnij(page, opcje);
  await naStartIWstecz(page, () => loadPatient(page, ids.b, 'restore'));
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  expect.soft(await polaNiedomyslne(page), 'pola kart u B zaraz po „Wstecz”').toEqual(swiezaB);
  await page.waitForTimeout(1500); // opóźnione odświeżenia modułów
  expect.soft(await polaNiedomyslne(page), 'pola kart u B po opóźnionych odświeżeniach').toEqual(swiezaB);
  // Lekarz otwiera karty u B: brak wyniku z ciśnienia A, a przycisk bez wpisu nie tworzy punktu leczenia.
  await otworzKarte(page, KARTY[1]);
  expect.soft(await page.locator('#hypertensionCard').innerText(), 'karta nadciśnienia u B').not.toContain('157/99');
  await otworzKarte(page, KARTY[3]);
  await page.locator('#bisphosCard').getByRole('button', { name: 'Włączenie leczenia', exact: true }).click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.bisphosTherapyPoints || []).length), 'punkt bisfosfonianów u B bez wpisu lekarza').toBe(0);
}

/** Ten sam pacjent: wpisy we wszystkich kartach zostają po F5 i po „Wstecz”, z wybranym antybiotykiem. */
export async function tenSamPacjentZachowujeWpisy(page) {
  await docproZPacjentemA(page);
  const wpisane = await wypelnij(page, { antybiotyk: true });
  const zostaly = opis => expect.poll(() => wartosci(page, Object.keys(wpisane)), { message: opis, timeout: 5000 }).toEqual(wpisane);
  // Kilka razy: kolejność odtwarzania karty i danych pacjenta się zmienia, a przy jednej z nich ginął wybrany antybiotyk.
  for (const ktory of [1, 2, 3]) {
    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await page.waitForTimeout(700);
    await zostaly(`po F5 (${ktory})`);
  }
  await naStartIWstecz(page);
  await page.waitForTimeout(700);
  await zostaly('po „Wstecz”');
}
