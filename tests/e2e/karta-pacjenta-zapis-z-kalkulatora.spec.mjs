import { expect, test } from '../support/test-czas.mjs';

// P14, druga połowa — pomiar na żywym kalkulatorze.
//
// Główny przycisk „Zapisz dane" wysyłał do sejfu cały formularz bez żadnej informacji
// o tym, na jakiej wersji rekordu lekarz pracuje. Pomiar dopisany w międzyczasie na
// innym urządzeniu (albo wciągnięty przez synchronizację) znikał z bieżącej wersji
// rekordu bez słowa. Teraz sejf porównuje treść wczytanej kopii z głową rekordu i pyta.
//
// Ten plik sprawdza to, czego test jednostkowy sprawdzić nie może: że modal naprawdę
// wstaje na stronie, że jest podpięty do sejfu tej ramki i że jego przyciski robią to,
// co obiecują.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#ZapisKalkulator!26aa';
const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';

async function otworzZKontem(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  const { userId } = await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await page.waitForFunction(() => window.VildaGrowthMode?.free() && typeof window.calculateBasicGrowth === 'function');
  await expect(page.locator('#basicGrowthMeasurements')).toBeAttached();
  return userId;
}

// Rezolwer rejestruje się przy starcie vilda_auth_ui.js — bez niego sejf po cichu scala
// i modal nigdy nie wstanie. Czekamy na to tylko tam, gdzie modal ma się pokazać, żeby
// kontrola negatywna („bez rozjazdu") mierzyła brak modala, a nie brak API.
const czekajNaRezolwer = (page) => page.waitForFunction(
  () => typeof window.VildaVault.setSaveConflictResolver === 'function',
);

const REKORD = {
  name: 'Testowy Jan',
  user: {
    lastName: 'Testowy',
    firstName: 'Jan',
    sex: 'M',
    age: 5,
    ageMonths: 6,
    height: 110,
    weight: 19,
  },
  growthBasic: {
    data: {
      measurements: [
        { ageMonths: 60, ageYears: 5, height: 105, weight: 17 },
        { ageMonths: 66, ageYears: 5.5, height: 108, weight: 18 },
      ],
    },
  },
};

// Kopia bez identyfikatora karty ustawia window.lastLoadedData. Mimo zgodności
// nazwiska lekarz musi jawnie wskazać pacjenta przy pierwszym zapisie.
// Pola wieku, wzrostu i masy wypełniamy jak lekarz, bo bez nich przycisk zapisu
// pozostaje wyszarzony.
async function zalozIWczytaj(page) {
  const wynik = await page.evaluate(async (rekord) => {
    const zapis = await window.VildaVault.savePatient(JSON.parse(JSON.stringify(rekord)), { dedup: false });
    window.applyLoadedData(JSON.parse(JSON.stringify(rekord)));
    return { patientId: zapis.patientId, snapshotId: zapis.snapshotId };
  }, REKORD);
  await page.fill('#age', String(REKORD.user.age));
  await page.fill('#ageMonths', String(REKORD.user.ageMonths));
  await page.fill('#height', String(REKORD.user.height));
  await page.fill('#weight', String(REKORD.user.weight));
  await expect(zapisz(page)).toBeEnabled();
  return wynik;
}

// Główny zapis na stronie pacjenta to link „Zapisz dane" w nawigacji bocznej.
const zapisz = (page) => page.locator('#saveDataBtnSidebar');

// Drugie urządzenie dokłada pomiar w 80. miesiącu.
const drugieUrzadzenie = (page, patientId, ageYears = 6.67) => page.evaluate(async ({ id, rekord, wiek }) => {
  const kopia = JSON.parse(JSON.stringify(rekord));
  kopia.growthBasic.data.measurements.push({ ageMonths: 80, ageYears: wiek, height: 118, weight: 22 });
  const wynik = await window.VildaVault.savePatient(kopia, { patientId: id, dedup: false });
  return wynik.snapshotId;
}, { id: patientId, rekord: REKORD, wiek: ageYears });

const glowa = (page, patientId) => page.evaluate(async (id) => {
  const rekord = await window.VildaVault.getPatient(id);
  const g = rekord.snapshots[0];
  return {
    pacjenci: (await window.VildaVault.listPatients()).map(p => p.patientId),
    snapshotId: g.snapshotId,
    liczbaWersji: rekord.snapshots.length,
    pomiary: g.payload.growthBasic?.data?.measurements,
    wieki: (((g.payload.growthBasic || {}).data || {}).measurements || [])
      .map((r) => r.ageMonths).sort((a, b) => a - b),
  };
}, patientId);

async function zapiszZWyboremPacjenta(page, patientId, konflikt = true) {
  const przed = await glowa(page, patientId);
  expect(przed.pacjenci).toEqual([patientId]);
  await zapisz(page).click();
  const wybor = page.getByRole('alertdialog', { name: 'Który to pacjent?' });
  await expect(wybor).toBeVisible();
  expect(await glowa(page, patientId)).toEqual(przed);
  await wybor.getByRole('button', { name: /^Testowy Jan/u }).click();
  await expect(wybor).toHaveCount(0);
  if (konflikt) {
    await expect(page.getByRole('alertdialog', { name: TYTUL })).toBeVisible();
    expect(await glowa(page, patientId), 'wybór pacjenta nie rozstrzyga konfliktu pomiarów').toEqual(przed);
  }
}

async function sprawdzHistorie(page, patientId, liczbaWersji) {
  const pomiary = [[60, 105, 17], [66, 108, 18], [80, 118, 22]];
  await expect.poll(() => page.evaluate(async id => {
    const api = window.VildaDataImportExport;
    const decyzja = window.VildaSaveStatusIndicator?.getCurrentDecision();
    if (!decyzja?.ready || !api?.getSaveReadiness().ready || window.__vildaPersistRestoring) return null;
    const sesja = window.VildaPersistence.readMainSession();
    const formularz = api.captureCurrentUserDataReadOnly({ base: sesja });
    const { snapshots } = await window.VildaVault.getPatient(id);
    const zapis = snapshots[0].payload;
    const historia = dane => dane?.growthBasic?.data?.measurements?.map(p => [p.ageMonths, p.height, p.weight]);
    const pola = [...document.querySelectorAll('#basicGrowthMeasurements .measure-row')]
      .map(row => ['.bg-age-years', '.bg-age-months', '.bg-height', '.bg-weight'].map(s => row.querySelector(s).value))
      .filter(values => values.some(Boolean));
    return {
      pacjent: sessionStorage.getItem('vildaCurrentPatientId'), wlasciciel: window.VildaPanelPacjent.wlasciciel(),
      taSamaWizyta: !!zapis.visit?.visitId && [sesja, formularz, zapis].every(dane =>
        dane?.visit?.patientId === id && dane.visit.visitId === zapis.visit.visitId),
      status: decyzja.state, wskaznik: window.VildaSaveStatusIndicator.getState(), liczbaWersji: snapshots.length,
      sesja: historia(sesja), formularz: historia(formularz), zapis: historia(zapis), pola,
    };
  }, patientId), { timeout: 20_000, message: 'Przyjęte pomiary w tabeli, sesji i zapisanej wizycie pacjenta' }).toEqual({
    pacjent: patientId, wlasciciel: patientId, taSamaWizyta: true, status: 'saved', wskaznik: 'saved', liczbaWersji,
    sesja: pomiary, formularz: pomiary, zapis: pomiary,
    pola: [['5', '0', '105', '17'], ['5', '6', '108', '18'], ['6', '8', '118', '22']],
  });
}

async function wpiszDaneWizyty(page) {
  await page.fill('#age', '7');
  await page.fill('#ageMonths', '0');
  await page.fill('#height', '120');
  await page.fill('#weight', '23');
  await expect(zapisz(page)).toBeEnabled();
}

async function wczytajZListy(page, patientId) {
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaSaveStatusIndicator?.getCurrentDecision().ready);
  await page.locator('#patientsListBtnSidebar').click();
  await page.locator(`.pt-row[data-patient-id="${patientId}"] .pt-row-open`).click();
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta', exact: true }).click();
  await page.locator('#vildaLcmNew').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
  await expect(page.locator('#height')).toHaveValue('');
  await expect(page.locator('#weight')).toHaveValue('');
  await wpiszDaneWizyty(page);
}

async function przyjmijOdswiezIZapisz(page, patientId) {
  const modal = page.getByRole('alertdialog', { name: TYTUL });
  const wersje = () => page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
  const przed = await wersje();
  await modal.getByRole('button', { name: 'Przyjmij dane z bazy' }).click();
  await expect(modal).toHaveCount(0);
  await sprawdzHistorie(page, patientId, 3);
  const przyjete = await wersje();
  expect(przyjete.slice(1)).toEqual(przed);
  expect(przyjete[0].payload.growthBasic.data.measurements.find(p => p.ageMonths === 80))
    .toEqual(przed[0].payload.growthBasic.data.measurements.find(p => p.ageMonths === 80));
  await page.reload({ waitUntil: 'load' });
  await sprawdzHistorie(page, patientId, 3);
  expect(await wersje()).toEqual(przyjete);
  await page.fill('#weight', '24');
  await expect.poll(() => page.evaluate(() => {
    const status = window.VildaSaveStatusIndicator;
    return [status.getCurrentDecision().state, status.getState()];
  })).toEqual(['dirty', 'dirty']);
  expect(await wersje()).toEqual(przyjete);
  await zapisz(page).click();
  await sprawdzHistorie(page, patientId, 4);
  expect((await wersje()).slice(1)).toEqual(przyjete);
  await expect(modal).toHaveCount(0);
  expect((await glowa(page, patientId)).pacjenci).toEqual([patientId]);
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload.user.weight,
    patientId)).toBe(24);
}

test.describe('P14b — „Zapisz dane" pyta, zanim skasuje cudzy pomiar', () => {
  test('modal wymienia obcy pomiar, a „Przyjmij dane z bazy" go zachowuje', async ({ page }) => {
    await otworzZKontem(page);
    await czekajNaRezolwer(page);
    const { patientId } = await zalozIWczytaj(page);
    await drugieUrzadzenie(page, patientId);

    await zapiszZWyboremPacjenta(page, patientId);

    const modal = page.getByRole('alertdialog', { name: TYTUL });
    await expect(modal).toBeVisible();
    // Pytanie wymienia dokładnie ten pomiar, który przyszedł po wczytaniu.
    await expect(modal.locator('.vilda-auth-conflict-list li')).toHaveCount(1);
    await expect(modal.locator('.vilda-auth-conflict-list li')).toContainText('6 lat 8 mies.');
    await expect(modal.locator('.vilda-auth-conflict-list li')).toContainText('118 cm');
    await expect(modal.locator('.vilda-auth-conflict-list li')).toContainText('dopisany gdzie indziej');

    await modal.getByRole('button', { name: 'Przyjmij dane z bazy' }).click();
    await expect(modal).toHaveCount(0);

    await expect.poll(async () => (await glowa(page, patientId)).liczbaWersji).toBe(3);
    const po = await glowa(page, patientId);
    expect(po.wieki, 'pomiar z drugiego urządzenia został w bieżącej wersji').toContain(80);
    // Starszy rekord zawiera zaokrąglone lata. Sejf zachowuje wartość źródłową,
    // choć formularz odtwarza lata z miesięcy i otrzymuje 80 / 12.
    expect(po.pomiary).toContainEqual({ ageMonths: 80, ageYears: 6.67, height: 118, weight: 22 });
    await expect(page.locator('#basicGrowthMeasurements .measure-row .bg-height').nth(2)).toHaveValue('118');
    await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()
      ?.growthBasic?.data?.measurements?.map(p => [p.ageMonths, p.height, p.weight])))
      .toEqual([[60, 105, 17], [66, 108, 18], [80, 118, 22]]);
  });

  test('„Anuluj zapis" nie rusza rekordu', async ({ page }) => {
    await otworzZKontem(page);
    await czekajNaRezolwer(page);
    const { patientId } = await zalozIWczytaj(page);
    const przed = await drugieUrzadzenie(page, patientId);

    await zapiszZWyboremPacjenta(page, patientId);
    const modal = page.getByRole('alertdialog', { name: TYTUL });
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Anuluj zapis' }).click();
    await expect(modal).toHaveCount(0);

    // Komunikat mówi wprost, że nic się nie stało — a nie „nie udało się zapisać".
    await expect(zapisz(page)).toBeVisible();
    const po = await glowa(page, patientId);
    expect(po.snapshotId, 'głowa rekordu bez zmian').toBe(przed);
    expect(po.liczbaWersji, 'nie przybyło wersji').toBe(2);
  });

  test('po przyjęciu danych z bazy drugi zapis już nie pyta', async ({ page }) => {
    // Kontrola końcowa. Scalenie dokładało pomiar do rekordu, ale nie do formularza,
    // więc każdy kolejny „Zapisz" w tej samej wizycie pytał o to samo. Teraz formularz
    // jest dociągany do rekordu, a rekord zachowuje przyjęty wiersz.
    await otworzZKontem(page);
    await czekajNaRezolwer(page);
    const { patientId } = await zalozIWczytaj(page);
    await drugieUrzadzenie(page, patientId);

    await zapiszZWyboremPacjenta(page, patientId);
    const modal = page.getByRole('alertdialog', { name: TYTUL });
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Przyjmij dane z bazy' }).click();
    await expect(modal).toHaveCount(0);
    await expect.poll(async () => (await glowa(page, patientId)).liczbaWersji).toBe(3);

    await zapisz(page).click();

    await expect.poll(async () => (await glowa(page, patientId)).liczbaWersji).toBe(4);
    await expect(page.getByRole('alertdialog', { name: TYTUL })).toHaveCount(0);
    const po = await glowa(page, patientId);
    expect(po.wieki, 'przyjęty pomiar nie wypada przy kolejnym zapisie').toContain(80);
  });

  test('bez rozjazdu zapis idzie bez pytania', async ({ page }) => {
    // Kontrola negatywna: nikt nic nie dopisał, więc modal nie ma prawa się pokazać.
    await otworzZKontem(page);
    const { patientId } = await zalozIWczytaj(page);

    await zapiszZWyboremPacjenta(page, patientId, false);

    await expect.poll(async () => (await glowa(page, patientId)).liczbaWersji).toBe(2);
    await expect(page.getByRole('alertdialog', { name: TYTUL })).toHaveCount(0);
  });

  for (const [opis, lata] of [
    ['pusty formularz przyjmuje całą historię wybranego pacjenta również po F5 i kolejnym zapisie', 80 / 12],
    ['80 miesięcy i 6,67 roku w starszym pomiarze — po przyjęciu i F5 zmiana masy nadal wymaga zapisu', 6.67],
  ]) test(opis, async ({ page }) => {
    test.setTimeout(120_000);
    await otworzZKontem(page);
    const { patientId } = await page.evaluate(r => window.VildaVault.savePatient(r, { dedup: false }), REKORD);
    await page.fill('#lastName', REKORD.user.lastName);
    await page.fill('#firstName', REKORD.user.firstName);
    await wpiszDaneWizyty(page);
    await drugieUrzadzenie(page, patientId, lata);
    await zapiszZWyboremPacjenta(page, patientId);
    await expect(page.getByRole('alertdialog', { name: TYTUL }).locator('.vilda-auth-conflict-list li')).toHaveCount(3);
    await przyjmijOdswiezIZapisz(page, patientId);
  });

  test('dwie karty przeglądarki zachowują przyjęty pomiar po F5 i kolejnym zapisie', async ({ page, context }) => {
    test.setTimeout(150_000);
    const userId = await otworzZKontem(page);
    const rekord = { ...REKORD, user: { ...REKORD.user, height: 108, weight: 18 } };
    const { patientId } = await page.evaluate(r => window.VildaVault.savePatient(r, { dedup: false }), rekord);
    await wczytajZListy(page, patientId);

    const druga = await context.newPage();
    await druga.goto('/index.html', { waitUntil: 'load' });
    await druga.evaluate(({ id, pw }) => window.VildaVault.unlockUser(id, pw), { id: userId, pw: HASLO });
    await druga.reload({ waitUntil: 'load' });
    await wczytajZListy(druga, patientId);
    if (!await druga.locator('#growthCalculationsForm').isVisible()) await druga.locator('#toggleGrowthCalculations').click();
    await druga.getByRole('button', { name: 'Dodaj kolejny pomiar' }).click();
    const wiersz = druga.locator('#basicGrowthMeasurements .measure-row').last();
    await wiersz.locator('.bg-age-years').fill('6');
    await wiersz.locator('.bg-age-months').fill('8');
    await wiersz.locator('.bg-height').fill('118');
    await wiersz.locator('.bg-weight').fill('22');
    await wiersz.locator('.bg-weight').blur();
    await zapisz(druga).click();
    await sprawdzHistorie(druga, patientId, 2);

    await page.bringToFront();
    const przed = await glowa(page, patientId);
    await zapisz(page).click();
    const modal = page.getByRole('alertdialog', { name: TYTUL });
    await expect(modal).toBeVisible();
    const zmiany = modal.locator('.vilda-auth-conflict-list li');
    await expect(zmiany).toHaveCount(1);
    await expect(zmiany).toContainText('6 lat 8 mies., wzrost 118 cm, masa 22 kg');
    expect(await glowa(page, patientId)).toEqual(przed);
    await przyjmijOdswiezIZapisz(page, patientId);
  });
});
