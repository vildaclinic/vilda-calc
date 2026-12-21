import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { chooseVisit, clickSave, fillMeasurement, patientRecord } from '../support/visit-identity-fixture.mjs';

// P-BRAMA-MIESIAC — okno „Ktoś inny zmienił ten rekord po wczytaniu danych” przy zapisie nowej wizyty,
// choć rekordu nikt inny nie zmieniał (zgłoszenie właściciela, objaw potwierdzony na audyt 9c03dcaa).
//
// Brama P14 (`Bb6` w vilda_vault.js) porównuje wiersze historii wzrastania głowy rekordu z bazą formularza
// (`window.lastLoadedData`) i z zapisem; tożsamością wiersza jest sam miesiąc wieku. Fałszywe pytanie
// powstaje dwiema drogami:
//   1. „Nowy pomiar” (custom-fixes.js → `_ensureCurrentMeasurementInHistory`) przenosi bieżący pomiar
//      wizyty źródłowej do historii i ZASTĘPUJE wiersz z tego samego miesiąca — w samym `lastLoadedData`.
//      Baza bramy przestaje być kopią z chwili wczytania, a lokalna zmiana wygląda jak obca.
//   2. Dwa wiersze historii w jednym miesiącu zwijają się w mapie „miesiąc → wiersz” do ostatniego.
//
// Naprawa W1 (decyzja właściciela 2026-12-05): pierwszy zapis nowej wizyty Gabinetu podaje sejfowi wersję
// (snapshotId, rev, updatedAtISO), z której otwarto formularz, a sejf pomija porównanie treści, gdy głowa
// rekordu jest wciąż dokładnie tą wersją. Testy 1, 1b i 2 padały przed naprawą (audyt ae26e07–ca8bddcb) na fałszywym
// oknie. Test 1b (odświeżenie strony w trakcie wizyty) odróżnia warianty naprawy: kopia bazy trzymana
// tylko w pamięci strony go nie przechodzi.
// Testy 3 i 4 pilnują ochrony: prawdziwa zmiana zapisana w drugiej karcie po otwarciu wizyty nadal daje
// okno — także poprawka w miejscu (ta sama wersja, inny `rev`) — a „Przyjmij dane z bazy” ją zapisuje.
// Raport: docs/AUDYT-BRAMA-P14-MIESIAC.md.
//
// Wyłącznie fikcyjny sejf w efemerycznym profilu przeglądarki; dane pacjenta są fikcyjne.

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
// Urodzony 2013-06-17: 18.11.2026 to 13 lat 5 mies. (161 mies.), 18.12.2026 to 13 lat 6 mies. (162 mies.).
const KOLEJNY_MIESIAC = '2026-12-18T13:00:00Z';

const okno = frame => frame.getByRole('alertdialog', { name: TYTUL });
const stanWizyty = (frame, patientId) => frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
const wiersze = payload => (payload?.advanced?.data?.measurements || [])
  .map(({ ageMonths, height, weight }) => ({ ageMonths, height, weight }));

function obieWizyty(payload) {
  const rows = payload.advanced.data.measurements.filter(row => row.ageMonths === 161);
  expect(payload).not.toHaveProperty('growthBasic');
  expect(rows).toHaveLength(2);
  expect(rows).toEqual(expect.arrayContaining([
    expect.objectContaining({height:160.4, weight:47.6, uid:expect.stringMatching(/^m-.+/)}),
    expect.objectContaining({height:161.2, weight:48.3, uid:expect.stringMatching(/^m-.+/)}),
  ]));
  expect(rows[0].uid).not.toBe(rows[1].uid);
}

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

/** Pierwszy zapis nowej wizyty zakończony w sejfie (rev 0). Zwraca tę wersję. */
async function zapisanaWersja(frame, patientId, visitId) {
  await expect.poll(() => stanWizyty(frame, patientId), { timeout: 30_000 })
    .toMatchObject({ mode: 'new', visitId, revision: 0, busy: false });
  const { snapshotId } = await stanWizyty(frame, patientId);
  const { snapshots } = await patientRecord(frame, patientId);
  const wersja = snapshots.find(s => s.snapshotId === snapshotId);
  expect(wersja?.payload.visit?.visitId, 'wersja wizyty jest w sejfie').toBe(visitId);
  return wersja;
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

/** Zapis bez okna bramy, potem „Zakończ wizytę”. */
async function zapiszBezOkna(page, frame, patientId) {
  const wynik = await zapiszIZobacz(page, frame, patientId);
  expect(wynik.okno, `zapis nowej wizyty bez okna „${TYTUL}”`).toBeUndefined();
  return zakonczWizyte(frame, patientId, wynik.visitId);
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
async function wizytaOtwartaZA(page) {
  const { frame, ids } = await createFictionalVault(page);
  await chooseVisit(frame, ids.a, 'new');
  await fillMeasurement(frame, { height: '160.4', weight: '47.6' });
  const a = await zapiszBezOkna(page, frame, ids.a);
  await openVisitAnalysis(frame, 'new');
  expect((await stanWizyty(frame, ids.a)).sourceSnapshotId, 'nowa wizyta otwarta z wizyty A').toBe(a.snapshotId);
  return { frame, ids, a };
}

/** Druga karta zapisuje NOWĄ wersję rekordu: poprawka samej masy w wierszu 13 lat (156 mies.). */
async function obcaNowaWersja(page, context, frame, patientId) {
  // Obie karty dzielą zegar kontekstu; zapis drugiej karty ma być późniejszy niż wizyta A.
  await page.clock.setSystemTime(new Date(await frame.evaluate(() => Date.now()) + 60_000));
  const karta = await drugaKarta(context);
  const obca = await karta.evaluate(async id => {
    const glowa = (await window.VildaVault.getPatient(id)).snapshots[0];
    const payload = structuredClone(glowa.payload);
    for (const wiersz of payload.advanced.data.measurements) if (wiersz.ageMonths === 156) wiersz.weight = 46.5;
    return (await window.VildaVault.savePatient(payload, { patientId: id })).snapshotId;
  }, patientId);
  await karta.close();
  const glowa = (await patientRecord(frame, patientId)).snapshots[0];
  expect(glowa.snapshotId, 'głową rekordu jest zapis z drugiej karty').toBe(obca);
}

test.describe('Brama P14 a dwa pomiary w jednym miesiącu wieku (P-BRAMA-MIESIAC)', () => {
  test('1. dwie wizyty w jednym miesiącu wieku: kolejna nowa wizyta, w innym miesiącu, zapisuje się bez okna', async ({ page }) => {
    const { frame, ids, a } = await wizytaOtwartaZA(page);
    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const b = await zapiszBezOkna(page, frame, ids.a);
    // Wizyta B ma w historii pomiar A z tego samego miesiąca, a własny pomiar jako bieżący.
    expect(wiersze(b.payload)).toContainEqual({ ageMonths: 161, height: 160.4, weight: 47.6 });
    expect(Number(b.payload.user.height)).toBe(161.2);

    await page.clock.setSystemTime(new Date(KOLEJNY_MIESIAC));
    await openVisitAnalysis(frame, 'new');
    expect((await stanWizyty(frame, ids.a)).sourceSnapshotId, 'nowa wizyta otwarta z wizyty B').toBe(b.snapshotId);
    await fillMeasurement(frame, { height: '162', weight: '49' });
    const c = await zapiszBezOkna(page, frame, ids.a);

    // Obie wizyty z miesiąca 161 zostają w historii PRO z osobnymi identyfikatorami.
    obieWizyty(c.payload);
    expect(c.payload.advanced.data.measurements).toEqual(expect.arrayContaining([expect.objectContaining({
      uid:'m-visit-' + a.payload.visit.visitId, ageMonths:161, height:160.4, weight:47.6,
    }), expect.objectContaining({
      uid:'m-visit-' + b.payload.visit.visitId, ageMonths:161, height:161.2, weight:48.3,
    })]));
    // Wizyty A i B zostają nietknięte.
    const { snapshots } = await patientRecord(frame, ids.a);
    expect(snapshots.find(s => s.snapshotId === a.snapshotId)).toEqual(a);
    expect(snapshots.find(s => s.snapshotId === b.snapshotId)).toEqual(b);
  });

  test('1b. to samo po odświeżeniu strony (F5) w trakcie nowej wizyty: zapis bez okna', async ({ page }) => {
    const { frame, ids } = await wizytaOtwartaZA(page);
    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const b = await zapiszBezOkna(page, frame, ids.a);

    await page.clock.setSystemTime(new Date(KOLEJNY_MIESIAC));
    await openVisitAnalysis(frame, 'new');
    const otwarta = await stanWizyty(frame, ids.a);
    expect(otwarta.sourceSnapshotId, 'nowa wizyta otwarta z wizyty B').toBe(b.snapshotId);
    await fillMeasurement(frame, { height: '162', weight: '49' });
    // Szkic wizyty trafia do sesji karty przed odświeżeniem (ten sam zapis, którego używa „Zapisz”).
    await expect.poll(() => frame.evaluate(() => window.VildaDataImportExport.isMainSessionAutosavePaused())).toBe(false);
    await frame.evaluate(() => window.vildaPersistFlushNow({ force: true }));
    await page.reload({ waitUntil: 'load' });
    await readyForPatient(page);
    await expect.poll(() => stanWizyty(page, ids.a), { timeout: 60_000, message: 'Gabinet wznowił tę samą nową wizytę' })
      .toMatchObject({ mode: 'new', visitId: otwarta.visitId, sourceSnapshotId: b.snapshotId, busy: false });
    await expect(page.locator('#height')).toHaveValue('162');
    await expect(page.locator('#weight')).toHaveValue('49');
    await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    const c = await zapiszBezOkna(page, page, ids.a);
    obieWizyty(c.payload);
  });

  test('2. dwa wiersze historii w jednym miesiącu wieku: nowa wizyta zapisuje się bez okna i zachowuje oba wiersze', async ({ page }) => {
    const pacjent = fictionalPatient();
    // Dwa wpisy ręczne w jednym miesiącu wieku (12 lat 6 mies.), np. pomiary z dwóch poradni.
    pacjent.advanced.data.measurements.push(
      { ageMonths: 150, height: 155, weight: 42 },
      { ageMonths: 150, height: 155.4, weight: 42.3 },
    );
    pacjent.advanced.data.measurements.sort((x, y) => x.ageMonths - y.ageMonths);
    const { frame, ids } = await createFictionalVault(page, undefined, {
      a: pacjent, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
    });
    await chooseVisit(frame, ids.a, 'new');
    await fillMeasurement(frame, { height: '160', weight: '48' });
    const nowa = await zapiszBezOkna(page, frame, ids.a);
    expect(wiersze(nowa.payload)).toEqual(expect.arrayContaining([
      { ageMonths: 150, height: 155, weight: 42 },
      { ageMonths: 150, height: 155.4, weight: 42.3 },
    ]));
  });

  test('3. prawdziwa zmiana z drugiej karty (nowa wersja rekordu) nadal daje okno, a „Przyjmij dane z bazy” ją zapisuje', async ({ page, context }) => {
    const { frame, ids } = await wizytaOtwartaZA(page);
    await obcaNowaWersja(page, context, frame, ids.a);

    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const wynik = await zapiszIZobacz(page, frame, ids.a);
    expect(wynik.okno, 'brama pyta o zmianę zapisaną w drugiej karcie').toBeDefined();
    await expect(okno(frame)).toContainText('poprawiony gdzie indziej: wiek 13 lat, wzrost 158 cm, masa 46.5 kg');
    await okno(frame).getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    await expect(okno(frame)).toHaveCount(0);
    const b = await zapisanaWersja(frame, ids.a, wynik.visitId);
    expect(wiersze(b.payload)).toContainEqual({ ageMonths: 156, height: 158, weight: 46.5 });
    expect(wiersze(b.payload)).toContainEqual({ ageMonths: 161, height: 160.4, weight: 47.6 });
    expect(Number(b.payload.user.height)).toBe(161.2);
  });

  test('4. prawdziwa poprawka w miejscu z drugiej karty (ta sama wersja, nowy rev) nadal daje okno', async ({ page, context }) => {
    const { frame, ids, a } = await wizytaOtwartaZA(page);
    const karta = await drugaKarta(context);
    await karta.evaluate(async id => {
      const glowa = (await window.VildaVault.getPatient(id)).snapshots[0];
      const payload = structuredClone(glowa.payload);
      // Dopisany w miejscu dawny pomiar 12 lat 6 mies. (150 mies.), np. przepisany z książeczki.
      payload.advanced.data.measurements.push({ ageMonths: 150, height: 155, weight: 42 });
      payload.advanced.data.measurements.sort((x, y) => x.ageMonths - y.ageMonths);
      await window.VildaVault.updateSnapshotPayload(id, glowa.snapshotId, payload);
    }, ids.a);
    await karta.close();
    const glowa = (await patientRecord(frame, ids.a)).snapshots[0];
    expect({ snapshotId: glowa.snapshotId, rev: glowa.rev }, 'głowa to ta sama wersja A z nowym rev')
      .toEqual({ snapshotId: a.snapshotId, rev: a.rev + 1 });

    await fillMeasurement(frame, { height: '161.2', weight: '48.3' });
    const wynik = await zapiszIZobacz(page, frame, ids.a);
    expect(wynik.okno, 'brama pyta o poprawkę zapisaną w drugiej karcie').toBeDefined();
    await expect(okno(frame)).toContainText('dopisany gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm, masa 42 kg');
    await okno(frame).getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    await expect(okno(frame)).toHaveCount(0);
    const b = await zapisanaWersja(frame, ids.a, wynik.visitId);
    expect(wiersze(b.payload)).toContainEqual({ ageMonths: 150, height: 155, weight: 42 });
  });
});
