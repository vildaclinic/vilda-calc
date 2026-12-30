import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// P-FREE-DOROSLY-HISTORIA (projekt przyjęty 30.12.2026). Konto Free: zapisany dorosły zachowuje wcześniejsze pomiary
// w „Szacowanym spożyciu energii” i w historii wzrostu. Dane są wyłącznie fikcyjne.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const pomiar = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight });
function osoba({ dob = true, ...options }, intake, growth) {
  const record = fictionalPatient(options), { age, height, weight } = record.user, name = `Testowy ${options.firstName}`;
  Object.assign(record, { name, chartCreator: null });
  record.user.lastName = 'Testowy';
  if (!dob) delete record.user.dobISO;
  Object.assign(record.advanced, { name, data: null });
  record.growthBasic = { name, data: { measurements: growth.map(row => ({ ...row })) } };
  record.intake = { pal: '1.6', history: [...intake, pomiar(age * 12, height, weight)] };
  return record;
}
const kobieta = options => osoba({ firstName: 'Celina', sex: 'F', age: 40, height: 165, weight: 64, ...options },
  [pomiar(456, 165, 60), pomiar(468, 165, 62)], [pomiar(444, 165, 59), pomiar(456, 165, 60)]);
const mezczyzna = () => osoba({ firstName: 'Bogdan', sex: 'M', age: 45, height: 180, weight: 90 },
  [pomiar(528, 180, 95)], [pomiar(528, 180, 95)]);
const WCZESNIEJSZE = ['38|0|165|60', '39|0|165|62'], WZROST = ['444|165|59', '456|165|60'];

const stan = page => page.evaluate(() => ({
  rows: [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
    .map(row => [...row.querySelectorAll('input')].slice(0, 4).map(input => input.value).join('|')).filter(row => row !== '|||').sort(),
  growth: (window.collectUserData().growthBasic?.data?.measurements || []).map(row => [row.ageMonths, row.height, row.weight].join('|')),
  kcal: window.intakeEstimatedKcalPerDay ?? null,
  status: window.VildaSaveStatusIndicator.getCurrentDecision().state,
}));
const wizyty = (page, id) => page.evaluate(async patientId => (await window.VildaVault.getPatient(patientId)).snapshots
  .map(({ payload }) => ({ weight: payload.user.weight,
    intake: (payload.intake?.history || []).map(row => [row.ageMonths, row.height, row.weight].join('|')),
    growth: (payload.growthBasic?.data?.measurements || []).map(row => [row.ageMonths, row.height, row.weight].join('|')),
    fields: Object.keys(payload.growthBasic?.data || {}) })).sort((x, y) => x.weight - y.weight), id);
const zapisz = page => page.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' })).saved);
async function wpisz(page, id, value) {
  await page.locator(id).fill(value);
  await page.locator(id).blur();
}
async function odswiez(page) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { pro: false });
}
const sejf = (page, a) => createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, { a, b: mezczyzna() });

test('Free, dorosły: po zmianie masy i wzrostu zostają obie historie, także w sejfie i po odświeżeniu', async ({ page }) => {
  const { ids } = await sejf(page, kobieta());
  await loadPatient(page, ids.a, 'restore', { clear: true });
  const zapisane = { rows: [...WCZESNIEJSZE, '40|0|165|64'], growth: WZROST, kcal: 2173, status: 'saved' };
  await expect.poll(() => stan(page)).toEqual(zapisane);
  const poZmianie = { rows: [...WCZESNIEJSZE, '40|6|165|66'], growth: WZROST, kcal: 2201, status: 'dirty' };
  await wpisz(page, '#weight', '66');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await wpisz(page, '#height', '166');
  await expect.poll(async () => (await stan(page)).rows).toEqual([...WCZESNIEJSZE, '40|6|166|66']);
  await wpisz(page, '#height', '165');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await wpisz(page, '#weight', '64');
  await expect.poll(() => stan(page)).toEqual(zapisane);
  await wpisz(page, '#weight', '66');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  expect(await zapisz(page)).toBe(true);
  expect(await wizyty(page, ids.a)).toEqual([
    { weight: 64, intake: ['456|165|60', '468|165|62', '480|165|64'], growth: WZROST, fields: ['measurements'] },
    { weight: 66, intake: ['456|165|60', '468|165|62', '486|165|66'], growth: WZROST, fields: ['measurements'] },
  ]);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual({ ...poZmianie, status: 'saved' });
});

test('Free, dorosły bez daty urodzenia: „Nowy pomiar” z wiekiem wpisanym ręcznie zostawia obie historie', async ({ page }) => {
  const { ids } = await sejf(page, kobieta({ dob: false }));
  await loadPatient(page, ids.a, 'new', { clear: true, keepsHeight: true });
  const intake = [...WCZESNIEJSZE, '40|0|165|64'], growth = [...WZROST, '480|165|64'];
  await expect.poll(() => stan(page)).toMatchObject({ rows: expect.arrayContaining(intake), growth, status: 'saved' });
  // Zwykłe pisanie, najpierw bez wieku: pole pokazuje po drodze „4”, a po odświeżeniu jest nadal puste.
  await page.locator('#age').fill('');
  await odswiez(page);
  await expect.poll(async () => (await stan(page)).growth).toEqual(growth);
  await page.locator('#height').fill('');
  await page.locator('#height').pressSequentially('165');
  await page.locator('#age').pressSequentially('41', { delay: 200 });
  await page.locator('#weight').pressSequentially('66');
  await page.locator('#weight').blur();
  const nowy = { rows: [...intake, '41|0|165|66'], growth, status: 'dirty' };
  await expect.poll(() => stan(page)).toMatchObject(nowy);
  await expect.poll(async () => (await stan(page)).kcal).toBeGreaterThan(0);
  await odswiez(page);
  await expect.poll(() => stan(page)).toMatchObject(nowy);
  expect(await zapisz(page)).toBe(true);
  expect(await wizyty(page, ids.a)).toEqual([
    { weight: 64, intake: ['456|165|60', '468|165|62', '480|165|64'], growth: WZROST, fields: ['measurements'] },
    { weight: 66, intake: ['456|165|60', '468|165|62', '480|165|64', '492|165|66'], growth, fields: ['measurements'] },
  ]);
  // Oś pomiarów w Karcie pacjenta czyta najnowszą wizytę.
  expect(await page.evaluate(async id => {
    const events = await window.VildaVault.listPatientTimelineEvents(id);
    return (events.clinicalMeasurements || events).filter(event => event.type === 'measurement').length;
  }, ids.a)).toBe(4);
});

test('Free, dorosły: przy pustym wieku historia „Wzrastania” nie wybiera pomiaru do kcal/d', async ({ page }) => {
  // Dwa pomiary z jednego miesiąca (40;0): 57,5 kg i zapisana wizyta 63 kg.
  const { ids } = await sejf(page, osoba({ firstName: 'Iwona', sex: 'F', age: 40, height: 165, weight: 63, dob: false },
    [pomiar(474, 165, 66), pomiar(480, 165, 57.5)], [pomiar(474, 165, 66)]));
  await loadPatient(page, ids.a, 'new', { clear: true, keepsHeight: true });
  await expect.poll(async () => (await stan(page)).growth).toEqual(['474|165|66', '480|165|63']);
  await page.locator('#age').pressSequentially('41', { delay: 200 });
  await wpisz(page, '#weight', '63');
  await expect.poll(async () => (await stan(page)).kcal).toBe(2131);
  await page.locator('#age').fill('');
  await expect.poll(() => stan(page)).toMatchObject({ kcal: 1757, growth: ['474|165|66', '480|165|63'] });
});

test('Free: pomiary dorosłego nie przechodzą na inną osobę', async ({ page }) => {
  const { ids } = await sejf(page, kobieta());
  await loadPatient(page, ids.a, 'restore', { clear: true });
  await wpisz(page, '#weight', '66');
  await expect.poll(async () => (await stan(page)).growth).toEqual(WZROST);
  // Inny pacjent w tej samej karcie.
  await loadPatient(page, ids.b, 'restore');
  await wpisz(page, '#weight', '92');
  await expect.poll(() => stan(page)).toMatchObject({ rows: ['44|0|180|95', '45|6|180|92'], growth: ['528|180|95'] });
  // Osoba wpisana po „Wyczyść”.
  await page.evaluate(() => window.clearAllData());
  await page.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
  await page.locator('#lastName').fill('Zmyślona');
  await page.locator('#firstName').fill('Dorota');
  await page.locator('#sex').selectOption('F');
  for (const [id, value] of [['#age', '50'], ['#height', '170'], ['#weight', '70'], ['#weight', '71']]) await wpisz(page, id, value);
  await expect.poll(() => stan(page)).toMatchObject({ rows: ['50|0|170|71'], growth: [] });

  // Bez karty: poprawka masy i wzrostu zostawia dopisany pomiar, zmiana wieku albo płci czyści listę.
  const dopisz = () => page.evaluate(() => window.intakeAddRow({ ageMonths: 588, height: 170, weight: 75 }));
  await dopisz();
  await wpisz(page, '#weight', '72');
  await wpisz(page, '#height', '171');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['49|0|170|75', '50|0|171|72']);
  // „0” w pustym polu miesięcy to ten sam wiek.
  await expect(page.locator('#ageMonths')).toHaveValue('');
  await wpisz(page, '#ageMonths', '0');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['49|0|170|75', '50|0|171|72']);
  await wpisz(page, '#age', '51');
  await expect.poll(async () => (await stan(page)).rows).not.toContain('49|0|170|75');
  await dopisz();
  await page.locator('#sex').selectOption('M');
  await expect.poll(async () => (await stan(page)).rows).not.toContain('49|0|170|75');
});

test('Free, bez karty: pomiary dziecka nie stają się historią dorosłego', async ({ page }) => {
  await sejf(page, kobieta());
  await page.evaluate(() => window.clearAllData());
  await page.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
  for (const [id, value] of [['#age', '9'], ['#height', '135'], ['#weight', '30']]) await wpisz(page, id, value);
  await page.evaluate(() => window.addBasicGrowthMeasurementRow({ ageMonths: 96, height: 129, weight: 27 }));
  await expect.poll(async () => (await stan(page)).growth).toEqual(['96|129|27']);
  await wpisz(page, '#age', '40');
  await wpisz(page, '#height', '165');
  await wpisz(page, '#weight', '64');
  await expect.poll(() => stan(page)).toMatchObject({ growth: [], rows: ['40|0|165|64'] });

  // Dorosły zapisany bez „Wyczyść”, potem poprawka wieku cyfra po cyfrze: pole pokazuje po drodze „4”.
  await page.locator('#lastName').fill('Zmyślona');
  await page.locator('#firstName').fill('Halina');
  await page.locator('#sex').selectOption('F');
  expect(await zapisz(page)).toBe(true);
  const id = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  expect(id).toBeTruthy();
  await page.locator('#age').fill('');
  await page.locator('#age').pressSequentially('41', { delay: 200 });
  await page.locator('#age').blur();
  await wpisz(page, '#weight', '65');
  await expect.poll(() => stan(page)).toMatchObject({ growth: [], rows: ['41|0|165|65'] });
  expect(await zapisz(page)).toBe(true);
  expect((await wizyty(page, id)).map(({ weight, growth }) => ({ weight, growth })))
    .toEqual([{ weight: 64, growth: [] }, { weight: 65, growth: [] }]);
});

test('Free, dorosły bez daty urodzenia: po „Nowym pomiarze” jest wynik i ostrzeżenie o szybkim spadku masy', async ({ page }) => {
  const { ids } = await sejf(page, osoba({ dob: false, firstName: 'Judyta', sex: 'F', age: 40, height: 170, weight: 70 },
    [pomiar(456, 170, 70)], [pomiar(456, 170, 70)]));
  await loadPatient(page, ids.a, 'new', { clear: true, keepsHeight: true });
  await wpisz(page, '#age', '40');
  await wpisz(page, '#ageMonths', '6');
  await wpisz(page, '#height', '170');
  await wpisz(page, '#weight', '58');
  await expect.poll(() => stan(page)).toMatchObject({ rows: ['38|0|170|70', '40|0|170|70', '40|6|170|58'], kcal: 1351 });
  await expect(page.locator('#intakeResults')).toContainText('Szybki spadek masy: 0,7%/tydz.');
});
