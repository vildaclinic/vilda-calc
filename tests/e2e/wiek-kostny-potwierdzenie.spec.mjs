// P-WIEK-KOSTNY-ODCZYT, decyzje właściciela z 23.12.2026 (docs/clinical/ALGORITHMS.md):
//   1. prognoza wzrostu ostatecznego tylko z badania nie starszego niż 12 miesięcy, a karta mówi, dlaczego jej nie ma;
//   2. dawna wartość bez daty badania należy do pierwszego pomiaru z tą liczbą („Przypisz do pierwszego”), a inny pomiar lekarz
//      wskazuje w „Dane i pomiary”.
// Liczenie: wiek-kostny-prognoza.test.mjs; telefon: wiek-kostny-potwierdzenie-mobile.spec.mjs. Wszystkie osoby i pomiary są
// fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { finishVisit, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { dawnaPacjentka, oknoDanych, PRZEPISANA, zapiszPacjentke } from '../support/wiek-kostny-dawny.mjs';
import { patientRecord } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

const wynik = frame => frame.evaluate(() => {
  const d = window.advancedGrowthData, s = window.VildaBoneAge.study();
  return { prognoza: d?.bayleyPinneau?.predictedAdultHeightCm ?? null, badanie: s.badanie && [s.badanie.lata, s.badanie.atAgeMonths], przepisane: s.przepisane.map(r => r.ageMonths).sort() };
});
async function nowaWizyta(frame, id) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await frame.locator('#height').fill('138');
  await frame.locator('#weight').fill('29.5');
  await frame.locator('#weight').blur();
  await quiet(frame, id);
}

test('dawna wartość 9 l. przy trzech pomiarach: badanie jest z pierwszego, a „To badanie jest z tego pomiaru” przy drugim włącza prognozę i zostaje po zapisie, F5 i ponownym otwarciu', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapiszPacjentke(frame, dawnaPacjentka('Ola'));
  await nowaWizyta(frame, id);
  expect(await wynik(frame)).toEqual({ prognoza: null, badanie: [9, 120], przepisane: [126, 132] });

  let okno = await oknoDanych(frame);
  const pytania = okno.locator('[data-growth-bone-confirm]:visible'), zastosuj = okno.getByRole('button', { name: 'Zastosuj dane', exact: true });
  await expect(pytania.locator('span')).toHaveText([PRZEPISANA, PRZEPISANA]);
  await expect(zastosuj).toBeDisabled();
  // Najnowszy pomiar jest pierwszy: 11 l. 0 mies., potem 10 l. 6 mies. Pomyłkę da się cofnąć przed zastosowaniem.
  const przycisk = pytania.nth(1).getByRole('button');
  await przycisk.click();
  await expect(przycisk).toHaveText('Cofnij');
  await expect(przycisk).toBeFocused();
  await expect(pytania.nth(1)).toContainText('Po zastosowaniu danych wiek kostny 9 l. będzie badaniem z tego pomiaru.');
  await przycisk.click();
  await expect(zastosuj).toBeDisabled();
  await przycisk.click();
  await zastosuj.click();
  await expect(okno).toBeHidden();
  const PO = { prognoza: expect.any(Number), badanie: [9, 126], przepisane: [132] };
  await expect.poll(() => wynik(frame)).toEqual(PO);

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(frame);
  await quiet(frame, id);
  await expect.poll(() => wynik(frame), { timeout: 30_000 }).toEqual(PO);
  okno = await oknoDanych(frame);
  await expect(okno.locator('[data-growth-bone-confirm]:visible')).toHaveCount(1);
  await okno.locator('.vhome-dialog-cancel').click();
  await finishVisit(frame, id);
  const zapis = (await patientRecord(frame, id)).snapshots[0].payload;
  // Zapis mówi, przy których pomiarach stała dawna wartość, który z nich był pierwszy i który wskazał lekarz.
  const [{ copies, first, named, ...znacznik }] = zapis.advanced.boneAgeContext.undated;
  expect(zapis.advanced.boneAgeContext).toMatchObject({ current: null, last: { years: 9, atAgeMonths: 135, source: 'legacy' } });
  expect([znacznik, ...[copies, first, named].map(lista => lista.map(w => w.atAgeMonths).sort())])
    .toEqual([{ years: 9, atAgeMonths: 135 }, [120, 126, 132, 135], [120], [126]]);
  expect(zapis.advanced.data.bayleyPinneau.predictedAdultHeightCm).toBeGreaterThan(0);
});

test('dawna wartość 9 l. tylko przy ostatnim pomiarze: badanie jest z niego, więc prognoza jest od razu, bez pytania i po zapisie', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapiszPacjentke(frame, dawnaPacjentka('Ula', { kostny: { 132: 9 } }));
  await nowaWizyta(frame, id);
  const WYNIK = { prognoza: 164.6, badanie: [9, 132], przepisane: [] };
  expect(await wynik(frame)).toEqual(WYNIK);
  const NAPIS = 'Ostatni znany wiek kostny: 9 lat, oznaczony przy wieku 11 lat 0 mies. (6 mies. temu). Daty badania nie zapisano, ' +
    'przyjęto pierwszy pomiar z tą liczbą. Wynik pozostaje dostępny dla obliczeń.';
  const okno = await oknoDanych(frame);
  await expect(okno.locator('[data-growth-bone-confirm]:visible')).toHaveCount(0);
  await okno.locator('.vhome-dialog-cancel').click();
  await expect(frame.locator('#advBoneAgeLastInfo')).toHaveText(NAPIS);
  await finishVisit(frame, id);
  // Pomiar poprzedniej wizyty miał w polu tylko kopię, więc trafia do historii bez wieku kostnego.
  const zapis = (await patientRecord(frame, id)).snapshots[0].payload;
  expect(zapis.advanced.data.measurements.map(w => [w.ageMonths, w.boneAgeYears ?? null]).sort((a, b) => a[0] - b[0]))
    .toEqual([[120, null], [126, null], [132, 9], [135, null]]);
  expect(zapis.advanced.data.bayleyPinneau.predictedAdultHeightCm).toBe(164.6);
  expect(await wynik(frame)).toEqual(WYNIK);
});

test('badanie sprzed 18 miesięcy: bez prognozy z wieku kostnego, z wyjaśnieniem w „Prognozach”; nowe badanie przywraca prognozę', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapiszPacjentke(frame, dawnaPacjentka('Iga', { kostny: { 120: 8.5 }, kontekst: { version: 1, current: null, last: null } }));
  await nowaWizyta(frame, id);
  expect(await wynik(frame)).toEqual({ prognoza: null, badanie: [8.5, 120], przepisane: [] });
  let okno = await oknoDanych(frame);
  await okno.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  const POWOD = 'Wiek kostny 8,5 roku oznaczono 18 mies. temu. Prognoza korzysta tylko z badania nie starszego niż 12 miesięcy.';
  await expect(okno.getByText(POWOD, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await okno.locator('.vhome-dialog-cancel').click();
  okno = await oknoDanych(frame);
  await okno.locator('[data-growth-field="advBoneAge"]').fill('10');
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect.poll(() => wynik(frame)).toEqual({ prognoza: expect.any(Number), badanie: [10, 138], przepisane: [] });
});
