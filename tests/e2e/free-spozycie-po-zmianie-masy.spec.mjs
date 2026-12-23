import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// Konto Free, dziecko zapisane wcześniej w PRO. Zmiana masy albo wzrostu odtworzonej wizyty nie usuwa wcześniejszych
// pomiarów z „Szacowanego spożycia energii” (P-PRO-HISTORY, decyzja P5 z 22.12.2026). Dane są wyłącznie fikcyjne.
// Dzień testu jest pół roku po pomiarze z karty: zmieniony pomiar jest nowy, więc aplikacja liczy też wiek od nowa.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const pomiar = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight });
function dziecko(options, earlier) {
  const record = fictionalPatient(options), { age, height, weight } = record.user;
  record.advanced.data.measurements = earlier.map(row => ({ ...row }));
  record.intake = { pal: '1.6', history: [...earlier, pomiar(age * 12, height, weight)] };
  return record;
}
const pacjenci = () => ({
  a: dziecko({ age: 13, height: 158, weight: 46 }, [pomiar(120, 141, 33), pomiar(144, 153, 40)]),
  b: dziecko({ firstName: 'Bogdan', age: 12, height: 150, weight: 41 }, [pomiar(96, 128, 26)]),
});
const WCZESNIEJSZE = ['10|0|141|33', '12|0|153|40'];
const zapisane = { rows: ['13|0|158|46', ...WCZESNIEJSZE], kcal: 2362, status: 'saved' };
const poZmianie = { rows: ['13|6|158|41', ...WCZESNIEJSZE], kcal: 2187, status: 'dirty' };

const stan = page => page.evaluate(() => ({
  rows: [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
    .map(row => [...row.querySelectorAll('input')].slice(0, 4).map(input => input.value).join('|')).filter(row => row !== '|||'),
  kcal: window.intakeEstimatedKcalPerDay ?? null,
  status: window.VildaSaveStatusIndicator.getCurrentDecision().state,
}));
const historie = (page, id) => page.evaluate(async patientId => (await window.VildaVault.getPatient(patientId)).snapshots
  .map(({ payload }) => ({ weight: payload.user.weight, kcal: payload.intake?.estKcalPerDay ?? null,
    history: (payload.intake?.history || []).map(row => [row.ageMonths, row.height, row.weight].join('|')) }))
  .sort((x, y) => x.weight - y.weight), id);
async function odswiez(page) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { pro: false });
}
async function wpisz(page, id, value) {
  await page.locator(id).fill(value);
  await page.locator(id).blur();
}

test('Free: po zmianie masy zostają wcześniejsze pomiary, także w sejfie i po odświeżeniu', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  await loadPatient(page, ids.a, 'restore', { clear: true });
  await expect.poll(() => stan(page)).toEqual(zapisane);

  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await expect(page.locator('#intakeResults')).toContainText('Okres: 12,00');
  await wpisz(page, '#weight', '46');
  await expect.poll(() => stan(page)).toEqual(zapisane);
  await wpisz(page, '#height', '159');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['13|6|159|46', ...WCZESNIEJSZE]);
  await wpisz(page, '#height', '158');
  await expect.poll(() => stan(page)).toEqual(zapisane);
  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await wpisz(page, '#weight', '46');
  await expect.poll(() => stan(page)).toEqual(zapisane);

  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  expect(await page.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' })).saved)).toBe(true);
  expect(await historie(page, ids.a)).toEqual([
    { weight: 41, kcal: 2187, history: ['120|141|33', '144|153|40', '162|158|41'] },
    { weight: 46, kcal: null, history: ['120|141|33', '144|153|40', '156|158|46'] },
  ]);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual({ ...poZmianie, status: 'saved' });
});

test('Free: inny pacjent i osoba wpisana po „Wyczyść” nie dziedziczą zachowanych pomiarów', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  await loadPatient(page, ids.a, 'restore', { clear: true });
  await wpisz(page, '#weight', '42');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['13|6|158|42', ...WCZESNIEJSZE]);

  // Inny pacjent w tej samej karcie ma tylko swoje pomiary, także po zmianie masy.
  await loadPatient(page, ids.b, 'restore');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['12|0|150|41', '8|0|128|26']);
  await wpisz(page, '#weight', '42');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['12|6|150|42', '8|0|128|26']);

  // Osoba wpisana ręcznie po „Wyczyść” zaczyna od pustej historii.
  await page.evaluate(() => window.clearAllData());
  await page.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
  await page.locator('#lastName').fill('Fikcyjny');
  await page.locator('#firstName').fill('Cezary');
  for (const [id, value] of [['#age', '11'], ['#height', '144'], ['#weight', '35'], ['#weight', '36']]) await wpisz(page, id, value);
  await page.evaluate(() => { if (document.getElementById('intakeCard').style.display !== 'block') document.getElementById('toggleIntakeCard').click(); });
  await expect.poll(async () => (await stan(page)).rows).toEqual(['11|0|144|36']);
});

// Pomiar 12 lat i 6 miesięcy jest tylko we „Wzrastaniu” z zapisu PRO. Zmiana wzrostu i masy, w dowolnej kolejności, nie
// dopisuje go do historii spożycia na koncie Free. Skutek dla ostrzeżeń opisuje ALGORITHMS.md („Znane ograniczenie na
// koncie Free” w P-PRO-HISTORY).
test('Free: po zmianie wzrostu i masy wynik liczy się tylko z zapisanej historii spożycia', async ({ page }) => {
  const patients = pacjenci();
  patients.a = dziecko({ age: 13, height: 158, weight: 46 }, [pomiar(144, 153, 38)]);
  patients.a.advanced.data.measurements.push(pomiar(150, 156, 50));
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, patients);
  const zmiany = [['#height', '159'], ['#weight', '41']];
  for (const kolejnosc of [zmiany, [...zmiany].reverse()]) {
    await loadPatient(page, ids.a, 'restore', { clear: true });
    await expect.poll(async () => (await stan(page)).rows).toEqual(['13|0|158|46', '12|0|153|38']);
    for (const [id, value] of kolejnosc) await wpisz(page, id, value);
    await expect.poll(() => stan(page)).toEqual({ rows: ['13|6|159|41', '12|0|153|38'], kcal: 2192, status: 'dirty', header: 'dirty' });
  }
});
