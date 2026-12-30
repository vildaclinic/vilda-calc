import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient } from '../support/centile-live-fixture.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { analiza, wiersz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { addVisitPoint, editVisit, fill, finishVisit, openEdit, openTreatment, point, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { chooseVisit, clickSave, expectNoHorizontalOverflow, fillMeasurement, patientRecord } from '../support/visit-identity-fixture.mjs';

// P-WIEK-KOSTNY-ZAPIS (docs/clinical/ALGORITHMS.md) — wiek kostny pomiaru nie ginie przy zapisie wizyty.
//
// Testy 1–3: w drugiej karcie zmienił się SAM wiek kostny pomiaru (lekarz: „Edytuj wizytę” → „Dane i pomiary”), a w tej
// karcie otwarta jest nowa wizyta ze starszą kopią. Przed zmianą okna „Ktoś inny zmienił ten rekord” nie było i zapis
// po cichu gubił wynik.
//   1.  wiersz historii z identyfikatorem pomiaru,
//   1b. dawny wiersz bez identyfikatora: Gabinet nadaje go przy tej poprawce, więc okno przed zmianą brało wiersz za nowy
//       pomiar („dopisany”) i nie nazywało wieku kostnego,
//   2.  pomiar wizyty A, który formularz pokazuje tylko przez punkt leczenia GH,
//   3.  pomiar wizyty A z wiekiem kostnym także w formularzu; „Zapisz to, co w formularzu”.
// Test 4: jedna karta. Dawny wiersz dostawał identyfikator, a jego kopia w „Szacowanym spożyciu energii” nie, więc zapis
// samego wieku kostnego był odrzucany komunikatem „Dane tego samego pomiaru różnią się”.
//
// Test 5: jedna karta. Wiek kostny zmieniony w „Edytuj” punktu GH zostawał w punkcie, a aplikacja liczyła ze starej wartości
// w wierszu tego pomiaru.
//
// Zmianę wymiarów i wierszy w drugiej karcie sprawdza brama-p14-miesiac-wieku.spec.mjs.
// Wyłącznie fikcyjny sejf w efemerycznym profilu przeglądarki; dane pacjenta są fikcyjne.

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';

const okno = frame => frame.getByRole('alertdialog', { name: TYTUL });
const stanWizyty = (frame, patientId) => frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId);

/** Klik „Zapisz” i czekanie na pierwsze z dwóch: zapis wizyty w sejfie albo okno bramy. */
async function zapiszIZobacz(page, frame, patientId) {
  const { visitId, mode } = await stanWizyty(frame, patientId);
  expect(mode, 'otwarta jest nowa wizyta Gabinetu').toBe('new');
  await clickSave(page);
  let wynik = null;
  await expect.poll(async () => {
    if (await okno(frame).isVisible()) return (wynik = { okno: await okno(frame).locator('.vilda-auth-conflict-list').innerText() });
    const zapisana = await frame.evaluate(async ({ id, v }) =>
      (await window.VildaVault.getPatientVisits(id)).some(row => row.visitId === v), { id: patientId, v: visitId });
    return (wynik = zapisana ? { zapisano: true } : null);
  }, { timeout: 30_000, message: 'zapis wizyty albo okno bramy' }).not.toBeNull();
  return { ...wynik, visitId };
}

/** Zapis nowej wizyty zakończony w sejfie (pierwszy: rev 0). Zwraca tę wersję. */
async function zapisanaWersja(frame, patientId, visitId, revision = 0) {
  await expect.poll(() => stanWizyty(frame, patientId), { timeout: 30_000 })
    .toMatchObject({ mode: 'new', visitId, revision, busy: false });
  const { snapshotId } = await stanWizyty(frame, patientId);
  const { snapshots } = await patientRecord(frame, patientId);
  const wersja = snapshots.find(s => s.snapshotId === snapshotId);
  expect(wersja?.payload.visit?.visitId, 'wersja wizyty jest w sejfie').toBe(visitId);
  return wersja;
}

/** Zapis bez okna bramy, potem „Zakończ wizytę”. */
async function zapiszBezOkna(page, frame, patientId) {
  const wynik = await zapiszIZobacz(page, frame, patientId);
  expect(wynik.okno, `zapis nowej wizyty bez okna „${TYTUL}”`).toBeUndefined();
  return zakonczWizyte(frame, patientId, wynik.visitId);
}

/** „Zakończ wizytę”, jak lekarz. Zwraca ostateczną wersję wizyty z sejfu. */
async function zakonczWizyte(frame, patientId, visitId) {
  await zapisanaWersja(frame, patientId, visitId);
  await frame.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await frame.waitForFunction(({ id, v }) => {
    const s = window.VildaHomeEncounter.state(id);
    return !s.busy && s.mode === 'browse' && s.visitId === v && window.VildaSaveStatusIndicator.getCurrentDecision().ready;
  }, { id: patientId, v: visitId }, { timeout: 30_000 });
  const { snapshots } = await patientRecord(frame, patientId);
  const zapisana = snapshots.find(s => s.payload.visit?.visitId === visitId);
  expect(zapisana, 'wizyta jest w sejfie').toBeTruthy();
  return zapisana;
}

/** Druga karta tej samej przeglądarki: to samo fikcyjne konto, własna sesja sejfu. */
async function drugaKarta(context) {
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.waitForFunction(() => Boolean(window.VildaVault));
  await karta.evaluate(async haslo => {
    const [konto] = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(konto.userId, haslo);
  }, FICTIONAL_VAULT_PASSWORD);
  await readyForPatient(karta);
  expect(await karta.evaluate(() => window.VildaGrowthMode.pro())).toBe(true);
  return karta;
}

/** Wizyta A (160,4/47,6) zapisana, wizyta B otwarta z A („Nowy pomiar”), jeszcze bez danych. */
async function wizytaOtwartaZA(page, { pacjenci, wWizycieA } = {}) {
  const { frame, ids } = await createFictionalVault(page, undefined, pacjenci);
  await chooseVisit(frame, ids.a, 'new');
  await fillMeasurement(frame, { height: '160.4', weight: '47.6' });
  await wWizycieA?.(frame, ids.a);
  const a = await zapiszBezOkna(page, frame, ids.a);
  await openVisitAnalysis(frame, 'new');
  expect((await stanWizyty(frame, ids.a)).sourceSnapshotId, 'nowa wizyta otwarta z wizyty A').toBe(a.snapshotId);
  return { frame, ids, a };
}

/** Pole „Wiek kostny” wizyty w „Dane i pomiary”. */
const wiekKostnyWizyty = dialog => dialog.locator('[data-growth-field="advBoneAge"]');

/** „Dane i pomiary” otwartej wizyty: wpisanie wieku kostnego w polu `pole(dialog)` i „Zastosuj dane”. */
async function wpiszWiekKostny(frame, pole, lata) {
  const dialog = await otworzPomiaryWzrostu(frame);
  await (await pole(dialog)).fill(String(lata));
  await zastosuj(frame, dialog);
}

/** Druga karta, jak lekarz: „Edytuj wizytę” A, sam wiek kostny w „Dane i pomiary”, „Zapisz” (ta sama wersja, nowy rev). */
async function wiekKostnyWDrugiejKarcie(context, frame, patientId, a, pole, lata) {
  const karta = await drugaKarta(context);
  // Sejf otworzył kod testu; ekran logowania znika po odświeżeniu.
  await karta.reload({ waitUntil: 'load' });
  await readyForPatient(karta);
  await openPatientOverview(karta, patientId);
  await openVisitAnalysis(karta, 'restore');
  await wpiszWiekKostny(karta, pole, lata);
  await clickSave(karta);
  await expect.poll(() => stanWizyty(karta, patientId), { timeout: 30_000 })
    .toMatchObject({ mode: 'edit', snapshotId: a.snapshotId, revision: a.rev + 1, busy: false });
  await karta.close();
  const glowa = (await patientRecord(frame, patientId)).snapshots[0];
  expect({ snapshotId: glowa.snapshotId, rev: glowa.rev }, 'głowa to ta sama wersja A z nowym rev')
    .toEqual({ snapshotId: a.snapshotId, rev: a.rev + 1 });
  return glowa;
}

/** Wpisy widoczne w „Dane i pomiary” w tym wieku: wzrost, masa, wiek kostny. */
async function widoczneWpisy(frame, lata, miesiace) {
  const dialog = await otworzPomiaryWzrostu(frame), wpisy = dialog.locator('.vhome-growth-entry');
  await expect(wpisy.first()).toBeVisible();
  const wartosci = await wpisy.evaluateAll(lista => lista.filter(wpis => wpis.getClientRects().length)
    .map(wpis => [0, 1, 2, 3, 4].map(nr => wpis.querySelector(`[data-growth-history-field="${nr}"]`).value)));
  await dialog.locator('.vhome-dialog-cancel').click();
  await expect(dialog).toBeHidden();
  return wartosci.filter(([l, m]) => l === String(lata) && m === String(miesiace)).map(wpis => wpis.slice(2));
}

/** Pomiary w tym miesiącu wieku w zapisie: wzrost, masa, wiek kostny. */
const zapisanePomiary = (payload, ageMonths) => payload.advanced.data.measurements.filter(row => row.ageMonths === ageMonths)
  .map(({ height, weight, boneAgeYears }) => [height, weight, boneAgeYears ?? null]);

/** Drugi „Zapisz” w tej samej wizycie, po poprawce masy: bez okna. Zwraca zapisaną wersję. */
async function drugiZapisBezOkna(page, frame, patientId, visitId) {
  await fillMeasurement(frame, { height: '161.2', weight: '48.5' });
  await clickSave(page);
  await expect.poll(async () => (await okno(frame).isVisible() ? 'okno' : (await stanWizyty(frame, patientId)).revision),
    { timeout: 30_000, message: 'drugi zapis wizyty bez ponownego pytania' }).toBe(1);
  const wersja = await zapisanaWersja(frame, patientId, visitId, 1);
  expect(Number(wersja.payload.user.weight)).toBe(48.5);
  return wersja;
}

/** Okno bramy na telefonie (390 px): tekst nie wychodzi poza okno, każdy przycisk da się pokazać w całości. */
async function sprawdzOknoNaTelefonie(page, frame) {
  const komputer = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 664 });
  await expectNoHorizontalOverflow(page, okno(frame));
  for (const nazwa of ['Przyjmij dane z bazy', 'Zapisz to, co w formularzu', 'Anuluj zapis']) {
    const przycisk = okno(frame).getByRole('button', { name: nazwa, exact: true });
    await przycisk.scrollIntoViewIfNeeded();
    await expect(przycisk).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize(komputer);
}

/** Pacjent A leczony GH (Włączenie w wieku 12 l.), pacjentka B bez leczenia. */
const LECZENI_GH = () => ({
  a: { ...fictionalPatient(), ghTherapyPoints: [point('fikc-1', 'start', 12, 0, 40, 153, 1)] },
  b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
});
async function dodajPunktWizyty(karta, id) {
  await openTreatment(karta);
  await addVisitPoint(karta);
  await quiet(karta, id);
}

/** Karta › Leczenie › „Edytuj” Kontynuacji „fikc-2”: sam wiek kostny. */
async function poprawWiekKostnyPunktu(frame, id, lata) {
  await openTreatment(frame);
  const dialog = await openEdit(frame, 'fikc-2');
  await fill(dialog, { wiekKostny: lata });
  await dialog.getByRole('button', { name: /^Zapisz/ }).first().click();
  await expect(dialog).toHaveCount(0);
  await quiet(frame, id);
}

test.describe('Wiek kostny pomiaru przy zapisie wizyty (P-WIEK-KOSTNY-ZAPIS)', () => {
  for (const { nr, opis, lata, wzrost, masa, dzien } of [
    { nr: '1', opis: 'wiersza historii', lata: 13, wzrost: 158, masa: 46, dzien: ', dzień pomiaru 17.06.2026' },
    { nr: '1b', opis: 'dawnego wiersza historii bez identyfikatora', lata: 10, wzrost: 141, masa: 33, dzien: '' },
  ]) test(`${nr}. sam wiek kostny ${opis} z drugiej karty: okno go nazywa, a „Przyjmij dane z bazy” zapisuje`, async ({ page, context }) => {
    const { frame, ids, a } = await wizytaOtwartaZA(page);
    const wWidoku = kostny => [[String(wzrost), String(masa), kostny]], pomiar = `wiek ${lata} lat, wzrost ${wzrost} cm, masa ${masa} kg`;
    expect(await widoczneWpisy(frame, lata, 0)).toEqual(wWidoku(''));
    await wiekKostnyWDrugiejKarcie(context, frame, ids.a, a, async dialog => (await wiersz(dialog, lata, 0)).pole(4), 9.5);

    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const wynik = await zapiszIZobacz(page, frame, ids.a);
    expect(wynik.okno, 'brama pyta o wiek kostny zapisany w drugiej karcie').toBe(
      `poprawiony gdzie indziej: ${pomiar}, wiek kostny 9,5 l.${dzien} (wzrastanie, tryb zaawansowany) — w formularzu: ${pomiar}, bez wieku kostnego${dzien}`);
    await sprawdzOknoNaTelefonie(page, frame);
    await okno(frame).getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    await expect(okno(frame)).toHaveCount(0);
    const b = await zapisanaWersja(frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(b.payload, lata * 12)).toEqual([[wzrost, masa, 9.5]]);
    expect(await widoczneWpisy(frame, lata, 0), 'formularz pokazuje przyjęty wiek kostny').toEqual(wWidoku('9.5'));

    const po = await drugiZapisBezOkna(page, frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(po.payload, lata * 12)).toEqual([[wzrost, masa, 9.5]]);
    expect(await widoczneWpisy(frame, lata, 0)).toEqual(wWidoku('9.5'));
  });

  test('2. pacjent leczony GH: wiek kostny dopisany w drugiej karcie wizycie, którą formularz pokazuje tylko przez punkt GH', async ({ page, context }) => {
    const { frame, ids, a } = await wizytaOtwartaZA(page, {
      pacjenci: LECZENI_GH(), wWizycieA: dodajPunktWizyty,
    });
    // Pomiar wizyty A stoi w formularzu wizyty B, ale tylko jako zablokowany wiersz punktu GH.
    expect(await widoczneWpisy(frame, 13, 5)).toEqual([['160.4', '47.6', '']]);
    const glowa = await wiekKostnyWDrugiejKarcie(context, frame, ids.a, a, wiekKostnyWizyty, 12.5);
    expect(zapisanePomiary(glowa.payload, 161), 'wizyta A nie ma swojego pomiaru w historii').toEqual([]);

    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const wynik = await zapiszIZobacz(page, frame, ids.a);
    expect(wynik.okno, 'jedno pytanie: o pomiar wizyty A z wiekiem kostnym').toBe(
      'dopisany gdzie indziej: wiek 13 lat 5 mies., wzrost 160.4 cm, masa 47.6 kg, wiek kostny 12,5 l., dzień pomiaru 18.11.2026 (wzrastanie, tryb zaawansowany)');
    await okno(frame).getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    await expect(okno(frame)).toHaveCount(0);
    const b = await zapisanaWersja(frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(b.payload, 161)).toEqual([[160.4, 47.6, 12.5]]);
    expect(b.payload.ghTherapyPoints, 'punkty leczenia bez zmian').toEqual(a.payload.ghTherapyPoints);
    // Od razu po przyjęciu, bez odświeżenia: jeden wpis tego pomiaru, nie wiersz i osobno punkt GH.
    expect(await widoczneWpisy(frame, 13, 5)).toEqual([['160.4', '47.6', '12.5']]);

    const po = await drugiZapisBezOkna(page, frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(po.payload, 161)).toEqual([[160.4, 47.6, 12.5]]);
    expect(await widoczneWpisy(frame, 13, 5)).toEqual([['160.4', '47.6', '12.5']]);
  });

  test('3. inny wiek kostny wizyty A w drugiej karcie: „Zapisz to, co w formularzu” zostawia wartość z formularza', async ({ page, context }) => {
    const { frame, ids, a } = await wizytaOtwartaZA(page, { wWizycieA: karta => wpiszWiekKostny(karta, wiekKostnyWizyty, 12) });
    expect(await widoczneWpisy(frame, 13, 5)).toEqual([['160.4', '47.6', '12']]);
    await wiekKostnyWDrugiejKarcie(context, frame, ids.a, a, wiekKostnyWizyty, 12.5);

    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const wynik = await zapiszIZobacz(page, frame, ids.a);
    expect(wynik.okno, 'brama pyta o wiek kostny zmieniony w drugiej karcie').toBe(
      'poprawiony gdzie indziej: wiek 13 lat 5 mies., wzrost 160.4 cm, masa 47.6 kg, wiek kostny 12,5 l., dzień pomiaru 18.11.2026 (wzrastanie, tryb zaawansowany)'
      + ' — w formularzu: wiek 13 lat 5 mies., wzrost 160.4 cm, masa 47.6 kg, wiek kostny 12 l., dzień pomiaru 18.11.2026');
    await okno(frame).getByRole('button', { name: 'Zapisz to, co w formularzu', exact: true }).click();
    await expect(okno(frame)).toHaveCount(0);
    const b = await zapisanaWersja(frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(b.payload, 161)).toEqual([[160.4, 47.6, 12]]);
    expect(await widoczneWpisy(frame, 13, 5)).toEqual([['160.4', '47.6', '12']]);

    const po = await drugiZapisBezOkna(page, frame, ids.a, wynik.visitId);
    expect(zapisanePomiary(po.payload, 161)).toEqual([[160.4, 47.6, 12]]);
    // Wizyta A zachowuje poprawkę z drugiej karty.
    const { snapshots } = await patientRecord(frame, ids.a);
    expect(snapshots.find(s => s.snapshotId === a.snapshotId).payload.advanced.boneAgeContext.current.years).toBe(12.5);
  });

  // P-BRAMA-DWA-OKNA (C3, decyzja właściciela 2026-12-24): wiek kostny poprawiony inaczej w obu kartach.
  for (const { nr, opis, lata, miesiace, wzrost, masa, dzien, pole } of [
    { nr: '3b', opis: 'wiersza historii', lata: 13, miesiace: 0, wzrost: 158, masa: 46, dzien: '17.06.2026', pole: async dialog => (await wiersz(dialog, 13, 0)).pole(4) },
    { nr: '3c', opis: 'pomiaru wizyty A', lata: 13, miesiace: 5, wzrost: 160.4, masa: 47.6, dzien: '18.11.2026', pole: wiekKostnyWizyty },
  ]) for (const { przycisk, zostaje } of [{ przycisk: 'Przyjmij dane z bazy', zostaje: 12.5 }, { przycisk: 'Zapisz to, co w formularzu', zostaje: 11.5 }]) {
    test(`${nr}. wiek kostny ${opis} poprawiony w obu kartach: „${przycisk}” zostawia ${zostaje}`, async ({ page, context }) => {
      const { frame, ids, a } = await wizytaOtwartaZA(page, { wWizycieA: karta => wpiszWiekKostny(karta, pole, 12) });
      expect(await widoczneWpisy(frame, lata, miesiace)).toEqual([[String(wzrost), String(masa), '12']]);
      await wiekKostnyWDrugiejKarcie(context, frame, ids.a, a, pole, 12.5);
      await wpiszWiekKostny(frame, async dialog => (await wiersz(dialog, lata, miesiace)).pole(4), 11.5);

      await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
      const wynik = await zapiszIZobacz(page, frame, ids.a);
      const pomiar = kostny => `wiek ${lata} lat${miesiace ? ` ${miesiace} mies.` : ''}, wzrost ${wzrost} cm, masa ${masa} kg, wiek kostny ${kostny} l., dzień pomiaru ${dzien}`;
      expect(wynik.okno, 'okno pokazuje obie wartości i wynik po każdym przycisku').toBe(['poprawiony w obu miejscach (wzrastanie, tryb zaawansowany)',
        `W bazie: ${pomiar('12,5')}`, `W formularzu: ${pomiar('11,5')}`, `Po „Przyjmij dane z bazy” zostanie: ${pomiar('12,5')}`,
        `Po „Zapisz to, co w formularzu” zostanie: ${pomiar('11,5')}`].join('\n'));
      await sprawdzOknoNaTelefonie(page, frame);
      await okno(frame).getByRole('button', { name: przycisk, exact: true }).click();
      await expect(okno(frame)).toHaveCount(0);
      const b = await zapisanaWersja(frame, ids.a, wynik.visitId), wiek = [[wzrost, masa, zostaje]], widok = [[String(wzrost), String(masa), String(zostaje)]];
      expect(zapisanePomiary(b.payload, lata * 12 + miesiace)).toEqual(wiek);
      expect(await widoczneWpisy(frame, lata, miesiace), 'formularz pokazuje wybraną wartość').toEqual(widok);
      if (nr === '3c') expect(b.payload.advanced.boneAgeContext.last.years, 'ostatni znany wiek kostny idzie za wyborem').toBe(zostaje);

      const po = await drugiZapisBezOkna(page, frame, ids.a, wynik.visitId);
      expect(zapisanePomiary(po.payload, lata * 12 + miesiace)).toEqual(wiek);
      expect(await widoczneWpisy(frame, lata, miesiace)).toEqual(widok);
    });
  }

  test('4. sam wiek kostny dawnego wiersza bez identyfikatora przy „Edytuj wizytę”: zapis się udaje, a kopia w „Spożyciu” dostaje ten sam identyfikator', async ({ page }) => {
    const { frame, ids } = await createFictionalVault(page);
    await openPatientOverview(frame, ids.a);
    await openVisitAnalysis(frame, 'restore');
    const { snapshotId } = await stanWizyty(frame, ids.a);
    expect(await widoczneWpisy(frame, 10, 0)).toEqual([['141', '33', '']]);
    await wpiszWiekKostny(frame, async dialog => (await wiersz(dialog, 10, 0)).pole(4), 9.5);
    await clickSave(page);
    await expect.poll(() => stanWizyty(frame, ids.a), { timeout: 30_000, message: 'zapis poprawionej wizyty' })
      .toMatchObject({ snapshotId, revision: 1, busy: false });
    const { payload } = (await patientRecord(frame, ids.a)).snapshots.find(s => s.snapshotId === snapshotId);
    expect(zapisanePomiary(payload, 120)).toEqual([[141, 33, 9.5]]);
    const uid = payload.advanced.data.measurements.find(row => row.ageMonths === 120).uid;
    expect(uid).toMatch(/^m-.+/);
    expect(payload.intake.history.filter(row => row.ageMonths === 120).map(row => [row.height, row.weight, row.uid]),
      'kopia w „Szacowanym spożyciu energii” to ten sam pomiar').toEqual([[141, 33, uid]]);
    expect(await widoczneWpisy(frame, 10, 0)).toEqual([['141', '33', '9.5']]);
  });

  test('5. wiek kostny zmieniony w „Edytuj” punktu GH: jest też w wierszu tego pomiaru, w nowej wizycie i przy „Edytuj wizytę”', async ({ page }) => {
    const a = fictionalPatient();
    const badanie = { version: 1, current: { years: 12, atAgeMonths: 156, dateISO: '2026-06-17', source: 'measured' }, last: null };
    Object.assign(a.advanced, { boneAgeYears: 12, boneAgeContext: badanie });
    Object.assign(a.advanced.data, { boneAgeMonths: 144, boneAgeContext: badanie });
    a.ghTherapyPoints = [point('fikc-1', 'start', 12, 0, 40, 153, 1), point('fikc-2', 'continue', 13, 0, 46, 158, 1.2)];
    const { frame, ids } = await createFictionalVault(page, undefined, { ...LECZENI_GH(), a });
    const wZapisie = async () => {
      const { payload } = (await patientRecord(frame, ids.a)).snapshots[0];
      return { wiersze: zapisanePomiary(payload, 156), punkt: Number(payload.ghTherapyPoints.find(q => q.id === 'fikc-2').boneAge) };
    };
    await chooseVisit(frame, ids.a, 'new');
    await fillMeasurement(frame, { height: '160.4', weight: '47.6' });
    expect(await widoczneWpisy(frame, 13, 0)).toEqual([['158', '46', '12']]);
    await zapiszIZobacz(page, frame, ids.a);

    // Po zapisie okna punktu wizyta zapisuje się sama.
    await poprawWiekKostnyPunktu(frame, ids.a, '12,4');
    await expect.poll(wZapisie, { timeout: 30_000 }).toEqual({ wiersze: [[158, 46, 12.4]], punkt: 12.4 });
    await analiza(frame);
    expect(await widoczneWpisy(frame, 13, 0)).toEqual([['158', '46', '12.4']]);

    // Zakończona wizyta otwarta przez „Edytuj wizytę”: ta sama poprawka.
    await finishVisit(frame, ids.a);
    await editVisit(frame, ids.a);
    await poprawWiekKostnyPunktu(frame, ids.a, '12,8');
    await expect.poll(wZapisie, { timeout: 30_000 }).toEqual({ wiersze: [[158, 46, 12.8]], punkt: 12.8 });
    await analiza(frame);
    expect(await widoczneWpisy(frame, 13, 0)).toEqual([['158', '46', '12.8']]);
  });
});
