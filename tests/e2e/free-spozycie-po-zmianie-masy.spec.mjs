import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// Konto Free, dziecko zapisane wcześniej w PRO. Zmiana masy albo wzrostu odtworzonej wizyty (decyzja P5 z 22.12.2026)
// i „Nowy pomiar” (decyzja z 23.12.2026) nie usuwają wcześniejszych pomiarów z „Szacowanego spożycia energii”
// (P-PRO-HISTORY). Dane są wyłącznie fikcyjne.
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

// „Nowy pomiar”: zapisany pomiar wizyty jest w tabeli wcześniejszym pomiarem.
const PRZED_NOWYM = [...WCZESNIEJSZE, '13|0|158|46'];
const nowy = { rows: ['13|6|159|41', ...PRZED_NOWYM], kcal: 2050, status: 'dirty' };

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
const zapisz = page => page.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' })).saved);
const ostrzezenia = page => page.locator('#intakeResults .intake-alert');
async function odswiez(page) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { pro: false });
}
async function wpisz(page, id, value) {
  await page.locator(id).fill(value);
  await page.locator(id).blur();
}
async function wyczysc(page) {
  await page.evaluate(() => window.clearAllData());
  await page.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
}
async function osobaReczna(page) {
  await page.locator('#lastName').fill('Fikcyjny');
  await page.locator('#firstName').fill('Cezary');
  for (const [id, value] of [['#age', '11'], ['#height', '144'], ['#weight', '35'], ['#weight', '36']]) await wpisz(page, id, value);
  await page.evaluate(() => { if (document.getElementById('intakeCard').style.display !== 'block') document.getElementById('toggleIntakeCard').click(); });
  await expect.poll(async () => (await stan(page)).rows).toEqual(['11|0|144|36']);
}

test('Free: po zmianie masy zostają wcześniejsze pomiary, także w sejfie i po odświeżeniu', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  await loadPatient(page, ids.a, 'restore', { clear: true });
  await expect.poll(() => stan(page)).toEqual(zapisane);

  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(poZmianie);
  await expect(page.locator('#intakeResults')).toContainText('W okresie 12 l. 0 mies. →');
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
  expect(await zapisz(page)).toBe(true);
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
  await wyczysc(page);
  await osobaReczna(page);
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
    await expect.poll(() => stan(page)).toEqual({ rows: ['13|6|159|41', '12|0|153|38'], kcal: 2192, status: 'dirty' });
  }
});

test('Free: „Nowy pomiar” zostawia wcześniejsze pomiary, a zapis tworzy wizytę z pełną historią', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  await loadPatient(page, ids.a, 'new', { clear: true });
  // Bez dzisiejszej masy nie ma wyniku: karta prosi o jej wpisanie (P-SPOZYCIE-OKRES, 2026-12-30; dotąd 2362 sprzed pół roku).
  await expect.poll(() => stan(page)).toEqual({ rows: PRZED_NOWYM, kcal: null, status: 'saved' });
  await expect(page.locator('#intakeResults')).toContainText('Wpisz dzisiejszą masę i wzrost, aby zobaczyć wynik.');

  // Sam wzrost to jeszcze nie pomiar: wcześniejsze wiersze zostają, bieżącego nie ma.
  await wpisz(page, '#height', '159');
  await expect.poll(async () => (await stan(page)).rows).toEqual(PRZED_NOWYM);
  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(nowy);
  await expect(ostrzezenia(page)).toHaveCount(0);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual(nowy);

  // Przy 40 kg masa jest poniżej 85% należnej: jest ostrzeżenie i nadal wynik z całej historii.
  await wpisz(page, '#weight', '40');
  await expect.poll(() => stan(page)).toEqual({ ...nowy, rows: ['13|6|159|40', ...PRZED_NOWYM], kcal: 1658 });
  await expect(ostrzezenia(page).first()).toContainText('ryzyko zaburzeń odżywiania');
  await wpisz(page, '#weight', '41');
  await expect.poll(() => stan(page)).toEqual(nowy);
  await expect(ostrzezenia(page)).toHaveCount(0);

  expect(await zapisz(page)).toBe(true);
  expect(await historie(page, ids.a)).toEqual([
    { weight: 41, kcal: 2050, history: ['120|141|33', '144|153|40', '156|158|46', '162|159|41'] },
    { weight: 46, kcal: null, history: ['120|141|33', '144|153|40', '156|158|46'] },
  ]);
  await odswiez(page);
  await expect.poll(() => stan(page)).toEqual({ ...nowy, status: 'saved' });
});

test('Free: „Nowy pomiar” porównuje masę z ostatnią wizytą tej samej osoby, a nie poprzedniego pacjenta', async ({ page }) => {
  // Ostatnia wizyta miesiąc wcześniej, 158 cm i 48 kg. Pomiaru z niej nie ma we „Wzrastaniu”.
  const patients = pacjenci();
  patients.a = dziecko({ age: 13, height: 158, weight: 48 }, [pomiar(144, 153, 47)]);
  Object.assign(patients.a.user, { ageMonths: 5, measuredAtISO: '2026-11-20' });
  patients.a.advanced.data.currentAgeMonths = 161;
  patients.a.intake.history[1] = pomiar(161, 158, 48);
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, patients);
  await loadPatient(page, ids.a, 'new', { clear: true });
  await expect.poll(async () => (await stan(page)).rows).toEqual(['12|0|153|47', '13|5|158|48']);
  await wpisz(page, '#height', '158');
  await wpisz(page, '#weight', '45');
  // Okres 12;0 → 13;6 (P-SPOZYCIE-OKRES, 2026-12-30), a ostrzeżenie nadal z miesiąca. Dotąd 1225 kcal/d z miesiąca.
  await expect.poll(() => stan(page)).toEqual({ rows: ['13|6|158|45', '12|0|153|47', '13|5|158|48'], kcal: 1936, status: 'dirty' });
  await expect(ostrzezenia(page).first()).toContainText('Gwałtowny spadek masy');

  // Inny pacjent wczytany w trakcie: „Nowy pomiar” ma tylko jego pomiary, na ekranie i w sejfie.
  await loadPatient(page, ids.b, 'new');
  await expect.poll(async () => (await stan(page)).rows).toEqual(['8|0|128|26', '12|0|150|41']);
  await wpisz(page, '#height', '151');
  await wpisz(page, '#weight', '42');
  await expect.poll(() => stan(page)).toEqual({ rows: ['12|6|151|42', '8|0|128|26', '12|0|150|41'], kcal: 2218, status: 'dirty' });
  await expect(ostrzezenia(page)).toHaveCount(0);
  expect(await zapisz(page)).toBe(true);
  expect(await historie(page, ids.b)).toEqual([
    { weight: 41, kcal: null, history: ['96|128|26', '144|150|41'] },
    { weight: 42, kcal: 2218, history: ['96|128|26', '144|150|41', '150|151|42'] },
  ]);
  expect((await historie(page, ids.a)).map(visit => visit.weight)).toEqual([48]);

  // Osoba wpisana ręcznie po „Wyczyść” nie ma żadnego z tych pomiarów.
  await wyczysc(page);
  await osobaReczna(page);
});

// Okno wyboru zamknięte bez decyzji działa jak dotąd: nie wiadomo, czy to odtworzona wizyta, czy nowy pomiar.
test('Free: po oknie wyboru zamkniętym bez decyzji pierwszy wpis opróżnia tabelę', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  // Decyzja przy poprzednim pacjencie nie przechodzi na następnego.
  await loadPatient(page, ids.b, 'new', { clear: true });
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id, record => { if (record) window.applyLoadedData(record); }, null), ids.a);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await page.waitForFunction(() => document.getElementById('vildaLoadChoiceModal') && !window.VildaDobAge?.restorePending?.());
  await page.locator('#vildaLcmNew').press('Escape');
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await expect.poll(async () => (await stan(page)).rows).toEqual(expect.arrayContaining(WCZESNIEJSZE));
  await wpisz(page, '#weight', '41');
  await expect.poll(async () => (await stan(page)).rows).toEqual([]);
});
