import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { INNA, OSOBA, pokaz, pola, wpisz, zapiszZMenu, zKreatynina } from '../support/klirens-nowsze-dane.mjs';

// P-KLIRENS-INNA-OSOBA: zapis na Starcie, zanim lekarz wróci do „Klirensu”. Prawdziwa powłoka i sejf; dane fikcyjne.
test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(240_000);

const ADAM = { lastName: 'Fikcyjny', firstName: 'Adam' };
const EWA = { lastName: 'Zmyślona', firstName: 'Ewa', ...INNA };
function pytaniaOkien(page, odpowiedz) {
  const pytania = [];
  page.on('dialog', okno => {
    if (okno.type() === 'beforeunload') { void okno.accept(); return; }
    pytania.push(okno.message());
    void (odpowiedz === 'OK' ? okno.accept() : okno.dismiss());
  });
  return pytania;
}
const zapisane = start => start.evaluate(async () => {
  const wynik = {};
  for (const osoba of await window.VildaVault.listPatients()) {
    const wizyty = await window.VildaVault.getPatientVisits(osoba.patientId);
    wynik[wizyty[0].payload.name] = wizyty.map(v => [v.payload.user.weight, v.payload.clcr?.inputs?.Scr || '',
      (v.payload.clcr?.summary?.clcr || []).some(wiersz => /mL\/min/.test(wiersz.text))]);
  }
  return wynik;
});
const poZapisie = (start, stan) => expect.poll(() => zapisane(start), { timeout: 20_000 }).toEqual(stan);

test('Free: inna osoba, „OK” – wizyta bez cudzej kreatyniny, „Klirens” nie pyta drugi raz', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'OK');
  const { start } = await zKreatynina(page);
  // Odpowiedzi o próbce i jednostka: pierwsze należą do poprzedniej osoby, drugą lekarz wybrał dla siebie.
  const wpisany = await pokaz(page, 'klirens');
  await wpisz(wpisany, { creatinineState: 'rapidlyChanging', ScrAssay: 'not_idms', S_PO4_unit: 'mmol/L' });
  await wpisz(wpisany, { formulaPicker: 'FENa_spot', U_Na_spot: '20' });
  await wpisz(wpisany, { ui_fena_sample_issue: 'different-urine' });
  await pola(wpisany, { FENa_sample_status: 'different-urine' });
  await wpisz(wpisany, { formulaPicker: 'egfr' });
  await pokaz(page, 'start');
  await wpisz(start, EWA);
  await zapiszZMenu(page);
  await poZapisie(start, { 'Zmyślona Ewa': [[70, '', false]] });
  expect(pytania).toHaveLength(1);
  expect(pytania[0]).toContain('Wcześniej: mężczyzna, 35 l.');
  expect(pytania[0]).toContain('Teraz: Zmyślona Ewa, kobieta, 60 l.');
  const klirens = await pokaz(page, 'klirens');
  await pola(klirens, { ...INNA, formulaPicker: 'egfr', Scr: '', U_Na_spot: '', creatinineState: 'unknown',
    ScrAssay: '', FENa_sample_status: '', S_PO4_unit: 'mmol/L' });
  // Otwarcie tej wizyty później nie może zostawić w formularzu kreatyniny innej osoby.
  const poOtwarciu = await klirens.evaluate(clcr => {
    const pole = document.getElementById('Scr'), odtworz = dane =>
      window.applyClcrSessionSnapshot(dane, { source: 'json-restore', update: true });
    pole.value = '2'; odtworz(clcr);
    return [pole.value, document.getElementById('age').value];
  }, await start.evaluate(async () => {
    const [osoba] = await window.VildaVault.listPatients();
    return (await window.VildaVault.getPatientVisits(osoba.patientId))[0].payload.clcr;
  }));
  expect(poOtwarciu).toEqual(['', '60']);
  await pokaz(page, 'start');
  await wpisz(start, { weight: '71' });
  await zapiszZMenu(page);
  await poZapisie(start, { 'Zmyślona Ewa': [[71, '', false]] });
  await page.reload({ waitUntil: 'load' });
  await shellFrame(page);
  await pola(await pokaz(page, 'klirens'), { Scr: '', age: '60', weight: '71', creatinineState: 'unknown' });
  expect(pytania).toHaveLength(1);
});

// Otwarty w tle „Klirens” ma jeszcze stary formularz. Odświeżenie zaraz po zapisie nie może go przywrócić.
test('Free: „OK” i odświeżenie strony bez wejścia do „Klirensu” – kreatynina nie wraca do następnego zapisu', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'OK');
  const { start } = await zKreatynina(page);
  await wpisz(start, EWA);
  await zapiszZMenu(page);
  await poZapisie(start, { 'Zmyślona Ewa': [[70, '', false]] });
  await page.reload({ waitUntil: 'load' });
  const poF5 = await pokaz(page, 'start');
  await pola(poF5, INNA);
  await wpisz(poF5, { weight: '72' });
  await zapiszZMenu(page);
  await poZapisie(poF5, { 'Zmyślona Ewa': [[72, '', false]] });
  await pola(await pokaz(page, 'klirens'), { ...INNA, weight: '72', Scr: '' });
  expect(pytania).toHaveLength(1);
});

test('Free: ta sama osoba po poprawce danych, „Anuluj” – badania zostają i nie ma drugiego pytania', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'Anuluj');
  const { start, klirens } = await zKreatynina(page);
  await wpisz(start, { ...ADAM, age: '60' });
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[95, '1', false]] });
  expect(pytania).toHaveLength(1);
  await pokaz(page, 'klirens');
  await pola(klirens, { age: '60', Scr: '1' });
  await expect(klirens.locator('#clcrInfo')).toContainText('86');
  await pokaz(page, 'start');
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[95, '1', true]] });
  expect(pytania).toHaveLength(1);
});

test('Free: dopisane nazwisko i zmieniona masa nie wywołują pytania, badania zostają', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'OK');
  const { start } = await zKreatynina(page);
  await wpisz(start, { ...ADAM, weight: '90' });
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[90, '1', true]] });
  expect(pytania).toEqual([]);
});

test('Free: odświeżenie strony przed zapisem nie omija pytania', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'OK');
  const { start } = await zKreatynina(page);
  await wpisz(start, EWA);
  await expect.poll(() => start.evaluate(() => window.VildaPersistence.readMainSession()?.user?.age)).toBe(60);
  await page.reload({ waitUntil: 'load' });
  const poF5 = await shellFrame(page);
  await pola(poF5, INNA);
  expect(pytania).toEqual([]);
  await zapiszZMenu(page);
  await poZapisie(poF5, { 'Zmyślona Ewa': [[70, '', false]] });
  // Następne zapisy, także po kolejnym odświeżeniu: każda zmiana wchodzi i nikt nie pyta drugi raz.
  for (const weight of ['71', '72']) {
    await wpisz(poF5, { weight });
    await zapiszZMenu(page);
    await poZapisie(poF5, { 'Zmyślona Ewa': [[Number(weight), '', false]] });
  }
  await page.reload({ waitUntil: 'load' });
  const poDrugimF5 = await pokaz(page, 'start');
  await pola(poDrugimF5, { ...INNA, weight: '72' });
  await wpisz(poDrugimF5, { weight: '73' });
  await zapiszZMenu(page);
  await poZapisie(poDrugimF5, { 'Zmyślona Ewa': [[73, '', false]] });
  await pola(await pokaz(page, 'klirens'), { ...INNA, weight: '73', Scr: '' });
  expect(pytania).toHaveLength(1);
});

test('Free: na zapisanej karcie zmiana wieku nie pyta, a zapis pod innym nazwiskiem jest odrzucany', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'OK');
  const { start } = await zKreatynina(page);
  await wpisz(start, ADAM);
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[95, '1', true]] });
  await wpisz(start, { age: '36', weight: '94' });
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[94, '1', true]] });
  await wpisz(start, EWA);
  await zapiszZMenu(page);
  await expect(page.getByText('Wczytaj pacjenta ponownie przed zapisem.').first()).toBeVisible({ timeout: 15_000 });
  await poZapisie(start, { 'Fikcyjny Adam': [[94, '1', true]] });
  expect(pytania).toEqual([]);
});

test('Free: odpowiedź udzielona w „Klirensie” wystarcza przy zapisie na Starcie', async ({ page }) => {
  const pytania = pytaniaOkien(page, 'Anuluj');
  const { start } = await zKreatynina(page);
  await wpisz(start, { ...ADAM, age: '60' });
  await pokaz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  await pokaz(page, 'start');
  await zapiszZMenu(page);
  await poZapisie(start, { 'Fikcyjny Adam': [[95, '1', true]] });
  expect(pytania).toHaveLength(1);
});

for (const droga of ['Nowy pomiar', 'Wyczyść dane Klirensu']) {
  test(`Free: po „${droga}” i odświeżeniu strony kreatynina nie wraca`, async ({ page }) => {
    pytaniaOkien(page, 'OK');
    await zKreatynina(page);
    const klirens = await pokaz(page, 'klirens');
    if (droga === 'Nowy pomiar') await klirens.evaluate(() => window.ClcrVisitSave.newMeasurement());
    else {
      await klirens.locator('#clearBtn').click();
      const potwierdz = klirens.locator('.vug-backdrop').getByRole('button', { name: /Wyczyść|Odrzuć/ });
      await potwierdz.first().click();
    }
    await pola(klirens, { ...OSOBA, Scr: '' });
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('iframe.app-pane[title="Kalkulator klirensu"]')).toBeVisible();
    await pola(await pokaz(page, 'klirens'), { ...OSOBA, Scr: '' });
  });
}
