import { expect, test } from '@playwright/test';
import { createFictionalAccount, createFictionalVault, fixturePreferences, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { INNA, OSOBA, pokaz, pola, wpisz, zapiszZMenu, zKreatynina } from '../support/klirens-nowsze-dane.mjs';
import { planPaneluPrzyStarcie } from '../support/plan-panelu-przy-starcie.mjs';

// P-KLIRENS-NOWSZE-DANE, P-KLIRENS-INNA-OSOBA. Prawdziwa powłoka, panele i sejf; dane fikcyjne.
test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(240_000);

test('Free: poprawka ze Startu wchodzi do otwartego Klirensu, a poprawka z Klirensu wraca na Start', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { pytania.push(okno.message()); void okno.dismiss(); });
  const { start, klirens } = await zKreatynina(page);
  await wpisz(start, { weight: '90', height: '178' });
  await pokaz(page, 'klirens');
  await pola(klirens, { ...OSOBA, weight: '90', height: '178', Scr: '1' });
  await pokaz(page, 'start');
  await pola(start, { ...OSOBA, weight: '90', height: '178' });

  await pokaz(page, 'klirens');
  await wpisz(klirens, { weight: '92' });
  await pokaz(page, 'start');
  await pola(start, { weight: '92', height: '178' });
  await pokaz(page, 'klirens');
  await pola(klirens, { weight: '92', height: '178', Scr: '1' });
  expect(pytania).toEqual([]);
});

for (const czysc of [true, false]) {
  test(`Free: po zmianie osoby Klirens pyta raz i ${czysc ? 'czyści' : 'zostawia'} wcześniejsze wyniki`, async ({ page }) => {
    const pytania = [];
    page.on('dialog', okno => { pytania.push(okno.message()); void (czysc ? okno.accept() : okno.dismiss()); });
    const { start, klirens } = await zKreatynina(page);
    await wpisz(start, INNA);
    await pokaz(page, 'klirens');
    await expect.poll(() => pytania.length).toBe(1);
    expect(pytania[0]).toContain('Wcześniej: mężczyzna, 35 l.');
    expect(pytania[0]).toContain('Teraz: kobieta, 60 l.');
    await pola(klirens, { ...INNA, Scr: czysc ? '' : '1' });
    if (czysc) await expect(klirens.locator('#clcrInfo')).not.toContainText('G1');
    else await expect(klirens.locator('#clcrInfo')).toContainText('64');
    await pokaz(page, 'start');
    await pola(start, INNA);
    await pokaz(page, 'klirens');
    await pola(klirens, { ...INNA, Scr: czysc ? '' : '1' });
    expect(pytania).toHaveLength(1);
  });
}

const KONTEKST = ['suspectedAKI', 'CrCysStandardizationConfirmed', 'spotKnownCKD', 'creatinineState', 'neonatalTermStatus'];
for (const czysc of [true, false]) {
  test(`Free: potwierdzenia kliniczne (AKI, stabilność, standaryzacja) po ${czysc ? 'OK znikają' : 'Anuluj zostają'}`, async ({ page }) => {
    page.on('dialog', okno => { void (okno.type() === 'beforeunload' || czysc ? okno.accept() : okno.dismiss()); });
    const { start, klirens } = await zKreatynina(page);
    const stan = panel => panel.evaluate(ids => ids.map(id => {
      const pole = document.getElementById(id);
      return pole.type === 'checkbox' ? pole.checked : pole.value;
    }), KONTEKST);
    await pokaz(page, 'klirens');
    await klirens.evaluate(ids => ids.forEach(id => {
      const pole = document.getElementById(id);
      if (pole.type === 'checkbox') pole.checked = true; else pole.value = id === 'creatinineState' ? 'rapidlyChanging' : 'preterm';
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    }), KONTEKST);
    expect(await stan(klirens)).toEqual([true, true, true, 'rapidlyChanging', 'preterm']);
    await expect.poll(() => klirens.evaluate(() => window.VildaPersistence.readClcrSession()?.preservedInputs?.suspectedAKI)).toBe(true);
    await pokaz(page, 'start');
    await wpisz(start, INNA);
    await pokaz(page, 'klirens');
    const oczekiwane = czysc ? [false, false, false, 'unknown', ''] : [true, true, true, 'rapidlyChanging', 'preterm'];
    await pola(klirens, { ...INNA, Scr: czysc ? '' : '1' });
    await expect.poll(() => stan(klirens)).toEqual(oczekiwane);
    if (!czysc) return;
    // Nie wracają też po odświeżeniu strony.
    await page.reload({ waitUntil: 'load' });
    const poOdswiezeniu = await pokaz(page, 'klirens');
    await pola(poOdswiezeniu, { ...INNA, Scr: '' });
    await expect.poll(() => stan(poOdswiezeniu)).toEqual(oczekiwane);
  });
}

// Cały formularz po „OK” ma być taki jak przed wpisaniem poprzedniej osoby, także w polach ukrytych.
test('Free: „Różne próbki moczu” i pozostałe odpowiedzi poprzedniej osoby nie przechodzą na nową', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { if (okno.type() !== 'beforeunload') pytania.push(okno.message()); void okno.accept(); });
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: false });
  await wpisz(start, OSOBA);
  const klirens = await pokaz(page, 'klirens');
  await wpisz(klirens, { formulaPicker: 'FENa_spot' });
  const ustawienia = /(_inputMode|_entry_mode|Unit|_unit|_unit_[^_]+)$|unit|^ktvVariant$|^formulaPicker$/i;
  const stan = panel => panel.evaluate(() => Object.fromEntries([...document.querySelectorAll(
    '#clcrForm input[id]:not([type="radio"]), #clcrForm select[id], input[type="hidden"][id]')]
    .map(pole => [pole.id, pole.type === 'checkbox' ? pole.checked : pole.value])));
  // Domyślne 24 godziny zbiórki moduł wpisuje dopiero po otwarciu wzoru, więc puste znaczy to samo.
  const bezUstawien = pola => Object.fromEntries(Object.entries(pola)
    .filter(([id]) => !ustawienia.test(id) && !['age', 'ageMonths', 'sex', 'weight', 'height'].includes(id))
    .map(([id, wartosc]) => [id, /_collectionHours$/.test(id) && wartosc === '24' ? '' : wartosc]));
  const przed = bezUstawien(await stan(klirens));

  const probka = { U_Na_spot: '20', S_Na_spot: '140', Ucr_spot: '100', Scr_spot: '1' };
  await wpisz(klirens, { ...probka, ScrAssay: 'not_idms' });
  await wpisz(klirens, { ui_fena_sample_issue: 'different-urine' });
  await pola(klirens, { FENa_sample_status: 'different-urine', ScrAssay: 'not_idms' });
  // Odpowiedzi, które przychodzą tylko ze starszych zapisów.
  await klirens.evaluate(() => document.querySelectorAll('input[type="hidden"][id]').forEach(pole => {
    if (/_(collectionProblem|sourceContext|currentPreterm)$/.test(pole.id)) pole.value = 'fikcyjne';
    if (/_collectionSource$/.test(pole.id)) pole.value = 'historical-missing';
  }));
  await pokaz(page, 'start');
  await wpisz(start, INNA);
  await pokaz(page, 'klirens');
  await pola(klirens, { ...INNA, U_Na_spot: '', FENa_sample_status: '', ScrAssay: '' });
  await expect.poll(async () => bezUstawien(await stan(klirens))).toEqual(przed);
  expect(pytania).toHaveLength(1);

  await page.reload({ waitUntil: 'load' });
  const poOdswiezeniu = await pokaz(page, 'klirens');
  await pola(poOdswiezeniu, { ...INNA, U_Na_spot: '', FENa_sample_status: '', ScrAssay: '' });
  await wpisz(poOdswiezeniu, { formulaPicker: 'FENa_spot' });
  await wpisz(poOdswiezeniu, probka);
  const wynik = poOdswiezeniu.locator('#clcrResultReport .clcr-result-card[data-clcr-series="FENa_spot"]');
  await expect.poll(async () => Number(await wynik.getAttribute('data-clcr-value'))).toBeCloseTo(100 * 20 * 1 / (140 * 100), 6);
});

test('Free: chwilowo pusty wiek nie pyta, a wpisany potem inny wiek porównuje z osobą, której są wyniki', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { pytania.push(okno.message()); void okno.dismiss(); });
  const { start, klirens } = await zKreatynina(page);
  await wpisz(start, { age: '' });
  await pokaz(page, 'klirens');
  await pokaz(page, 'start');
  expect(pytania).toEqual([]);
  await wpisz(start, { age: '61' });
  await pokaz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  expect(pytania[0]).toContain('Wcześniej: mężczyzna, 35 l.');
  await pola(klirens, { age: '61', Scr: '1' });
});

test('Free: zmiana osoby i odświeżenie strony na Starcie nie omijają pytania', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => {
    if (okno.type() === 'beforeunload') { void okno.accept(); return; }
    pytania.push(okno.message()); void okno.accept();
  });
  const { start } = await zKreatynina(page);
  await wpisz(start, INNA);
  await expect.poll(() => start.evaluate(() => window.VildaPersistence.readMainSession()?.user?.age)).toBe(60);
  await page.reload({ waitUntil: 'load' });
  await pola(await shellFrame(page), INNA);
  const klirens = await pokaz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  expect(pytania[0]).toContain('Wcześniej: mężczyzna, 35 l.');
  await pola(klirens, { ...INNA, Scr: '' });
  // Wyczyszczona kreatynina poprzedniej osoby nie wraca też po odświeżeniu „Klirensu”.
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('iframe.app-pane[title="Kalkulator klirensu"]')).toBeVisible();
  const poOdswiezeniu = await pokaz(page, 'klirens');
  await pola(poOdswiezeniu, { ...INNA, Scr: '' });
  expect(pytania).toHaveLength(1);
});

test('gość: po zmianie osoby Klirens też pyta raz', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { pytania.push(okno.message()); void okno.accept(); });
  await fixturePreferences(page, { pro: false });
  await page.goto('/app.html', { waitUntil: 'load' });
  // Powłoka i ramka Startu mają osobne ekrany logowania.
  for (const okno of [page, await shellFrame(page)]) {
    await okno.waitForFunction(() => window.VildaAuthUI);
    const bezLogowania = okno.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).first();
    await expect(async () => {
      if (await bezLogowania.isVisible()) await bezLogowania.click({ timeout: 2000 });
      expect(await okno.evaluate(() => window.VildaGuestMode)).toBe(true);
    }).toPass({ timeout: 30_000 });
  }
  const otworz = async (klucz, tytul) => {
    await page.evaluate(k => window.VildaShell.navigate(k), klucz);
    await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
    const panel = await shellFrame(page, tytul);
    await panel.waitForFunction(() => window.VildaPersistRuntime?.getSnapshot().initialized
      && !window.__vildaPersistRestoring && !window.VildaPersistence.isAutosaveSuppressed());
    return panel;
  };
  const start = await otworz('start', 'Start');
  await wpisz(start, OSOBA);
  const klirens = await otworz('klirens', 'Kalkulator klirensu');
  await pola(klirens, OSOBA);
  await wpisz(klirens, { formulaPicker: 'egfr', Scr: '1' });
  await expect(klirens.locator('#clcrInfo')).toContainText('101');
  await otworz('start', 'Start');
  await wpisz(start, INNA);
  await otworz('klirens', 'Kalkulator klirensu');
  await expect.poll(() => pytania.length).toBe(1);
  await pola(klirens, { ...INNA, Scr: '' });
});

test('Free: pierwszy zapis innej osoby na Starcie nie omija pytania i nie wiąże z nią cudzej kreatyniny', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { pytania.push(okno.message()); void okno.accept(); });
  const { start, klirens } = await zKreatynina(page);
  await wpisz(start, { lastName: 'Zmyślona', firstName: 'Ewa', ...INNA });
  await zapiszZMenu(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 20_000 }).toBeTruthy();
  const id = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  await pokaz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  await pola(klirens, { ...INNA, fullName: 'Zmyślona Ewa', Scr: '' });
  await pokaz(page, 'start');
  await zapiszZMenu(page);
  await expect.poll(() => start.evaluate(async patient => (await window.VildaVault.getPatientVisits(patient)).map(v =>
    [v.payload.user.age, v.payload.clcr?.inputs?.Scr || '']), id), { timeout: 20_000 }).toEqual([[60, '']]);
  await pokaz(page, 'klirens');
  expect(pytania).toHaveLength(1);
});

test('PRO: korekta pomiaru zapisanej wizyty przechodzi przez Klirens i DocPro do zapisu', async ({ page }) => {
  await planPaneluPrzyStarcie(page, ['kalkulator-klirens.html', 'docpro.html']);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await loadPatient(start, ids.a, 'restore');
  const klirens = await pokaz(page, 'klirens', { pro: true });
  await pola(klirens, { age: '13', height: '158', weight: '46' });
  await wpisz(klirens, { formulaPicker: 'ckid_u25', Scr: '0.6' });
  await expect(klirens.locator('#clcrInfo')).toContainText('107');
  await pokaz(page, 'start');
  await wpisz(start, { weight: '37', height: '147' });
  await pokaz(page, 'klirens', { pro: true });
  await pola(klirens, { height: '147', weight: '37', Scr: '0.6' });
  await expect(klirens.locator('#clcrInfo')).toContainText('100');
  await pola(await pokaz(page, 'docpro'), { height: '147', weight: '37' });
  await pokaz(page, 'start');
  await pola(start, { height: '147', weight: '37' });
  await zapiszZMenu(page);
  await expect.poll(() => start.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(v =>
    [v.rev, v.payload.user.height, v.payload.user.weight, v.payload.clcr?.inputs?.weight, v.payload.clcr?.inputs?.Scr]), ids.a),
  { timeout: 20_000 }).toEqual([[1, 147, 37, '37', '0.6']]);
});

// W PRO nową osobę zapisuje się w Gabinecie. O obliczenie bez karty pyta tam sama aplikacja.
for (const droga of ['Szybka ścieżka', 'Dodaj pacjenta']) {
  test(`PRO: pierwszy zapis nowej osoby (${droga}) nie dostaje kreatyniny poprzedniej osoby`, async ({ page }) => {
    const pytania = [];
    page.on('dialog', okno => { pytania.push(okno.message()); void okno.dismiss(); });
    await planPaneluPrzyStarcie(page, ['kalkulator-klirens.html']);
    const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const klirens = await pokaz(page, 'klirens', { pro: true });
    await wpisz(klirens, { fullName: 'Fikcyjny Adam', ...OSOBA, formulaPicker: 'egfr', Scr: '1' });
    await expect(klirens.locator('#clcrInfo')).toContainText('101');
    await pokaz(page, 'start');
    await pola(start, OSOBA);
    const odrzuc = start.locator('.vug-backdrop').getByRole('button', { name: 'Odrzuć dane i obliczenie, wczytaj', exact: true });
    if (droga === 'Szybka ścieżka') {
      await start.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
      await odrzuc.click();
      await expect(start.locator('#gbRapidTitle')).toBeVisible();
      await expect(start.locator('#weight')).toHaveValue('');
      await start.waitForFunction(() => window.VildaPubertyAssessmentState?.canEdit()
        && !window.VildaDataImportExport.isMainSessionAutosavePaused());
      await wpisz(start, { lastName: 'Zmyślona', firstName: 'Ewa', ...INNA });
      await start.getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
      await start.getByRole('button', { name: 'Otwórz kartę pacjenta', exact: true }).click({ timeout: 20_000 });
    } else {
      await start.locator('#vhomeGabinetStart [data-entry="new"]').click();
      const formularz = start.getByRole('form', { name: 'Formularz dodawania pacjenta' });
      await formularz.getByLabel('Nazwisko', { exact: true }).fill('Zmyślona');
      await formularz.getByLabel('Imię', { exact: true }).fill('Ewa');
      await formularz.getByLabel('Pełna data urodzenia', { exact: true }).fill('17-06-1966');
      await formularz.getByRole('button', { name: 'Dodaj pacjenta', exact: true }).click();
      await odrzuc.click({ timeout: 20_000 });
    }
    await expect(start.locator('#vhomeGabinetHeader')).toContainText('Ewa', { timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 20_000 }).toBeTruthy();
    const poZapisie = await pokaz(page, 'klirens', { pro: true });
    await expect(poZapisie.locator('#fullName')).toHaveValue(/^Zmyślona Ewa$/);
    await expect(poZapisie.locator('#Scr')).toHaveValue('');
    if (droga === 'Szybka ścieżka') await pola(poZapisie, INNA);
    expect(await start.evaluate(async () => {
      const pacjenci = await window.VildaVault.listPatients();
      const wizyty = await Promise.all(pacjenci.map(p => window.VildaVault.getPatientVisits(p.patientId)));
      return wizyty.flat().map(v => v.payload.clcr?.inputs?.Scr || '').filter(Boolean);
    })).toEqual([]);
    expect(pytania).toEqual([]);
  });
}
