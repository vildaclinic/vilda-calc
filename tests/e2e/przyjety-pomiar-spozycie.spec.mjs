import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame,
  useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { quiet } from '../support/gh-punkty-karta-r3.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-PARA-POMIARU (docs/clinical/ALGORITHMS.md): „Przyjmij dane z bazy”, gdy w drugim oknie poprawiono dawny pomiar.
// Przyjęta wartość trafia do obu historii pomiarów, więc następny zapis i „Zakończ wizytę” przechodzą, a „Szacowane
// spożycie energii” liczy się z niej w Gabinecie i w DocPro, które bierze historię spożycia z ukrytego Startu. Fikcyjny pacjent:
// 13 lat 5 mies., 160,4 cm, 47,6 kg; pomiar z 12 lat 6 mies. ma 155 cm i 43 kg, po poprawce 44,5 kg.
// Testy jednostkowe: tests/unit/native-save-owned-carry.test.mjs i tests/unit/para-pomiaru-sejf.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(360_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const CZEKA = 'Wizyta pozostaje otwarta. Sprawdź aktualne zmiany przed zakończeniem.';
const POMIAR = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43, uid: 'm-fikc-150', dateISO: '2025-12-17' };
const PRZYJETY = { ...POMIAR, weight: 44.5 };
// Kalkulator Gabinetu: masa tego pomiaru w tabeli i wynik (kcal/d) sprzed przyjęcia i po nim.
const DAWNY_WYNIK = { masa: '43', kcal: 2409 }, NOWY_WYNIK = { masa: '44.5', kcal: 2393 };

function pacjent({ spozycie = true } = {}) {
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...POMIAR });
  if (spozycie) dane.intake = { pal: '1.6', history: [{ ...POMIAR }], estKcalPerDay: null };
  return dane;
}
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
// Pomiar w obu historiach: „Wzrastanie” i „Szacowane spożycie energii”.
const wartosci = payload => [payload?.advanced?.data?.measurements, payload?.intake?.history].map(rows => (rows || [])
  .filter(row => row.uid === POMIAR.uid).map(({ ageMonths, height, weight, dateISO }) => ({ ageMonths, height, weight, dateISO })));
const wObu = ({ ageMonths, height, weight, dateISO }) => Array.from({ length: 2 }, () => [{ ageMonths, height, weight, dateISO }]);
const wizyta = (start, id, visitId) => start.evaluate(async ({ id, visitId }) =>
  (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId).payload, { id, visitId });
const szkic = frame => frame.evaluate(() => window.VildaPersistence.readMainSession());
const kalkulator = start => start.evaluate(uid => {
  const row = document.querySelector(`#intakeMeasurements .measure-row-intake[data-measurement-uid="${uid}"]`);
  return { masa: row?.querySelector('.intake-wt').value, kcal: window.intakeEstimatedKcalPerDay };
}, POMIAR.uid);

// Nowa wizyta otwarta w tym oknie, potem poprawka dawnego pomiaru zapisana w drugim oknie tego samego konta.
async function wizytaIPoprawka(page, context, options, dane = pacjent()) {
  const { frame: start, ids } = await createFictionalVault(page, options, {
    a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
  });
  if (options?.shell) await useSavedFixturePlan(page, start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const { visitId } = await stan(start, ids.a);
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.waitForFunction(() => Boolean(window.VildaVault));
  await karta.evaluate(async haslo => {
    const [konto] = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(konto.userId, haslo);
  }, FICTIONAL_VAULT_PASSWORD);
  await readyForPatient(karta);
  await karta.evaluate(async ({ id, uid, weight }) => {
    const payload = structuredClone((await window.VildaVault.getPatient(id)).snapshots[0].payload);
    const obie = [payload.advanced.data.measurements, payload.intake?.history || []].flat();
    for (const row of obie) if (row.uid === uid) row.weight = weight;
    await window.VildaVault.savePatient(payload, { patientId: id });
  }, { id: ids.a, uid: POMIAR.uid, weight: PRZYJETY.weight });
  await karta.close();
  return { start, id: ids.a, visitId };
}

async function przyjmij(frame) {
  const okno = frame.getByRole('alertdialog', { name: TYTUL });
  await expect(okno).toBeVisible({ timeout: 60_000 });
  await expect(okno).toContainText('wzrost 155 cm, masa 44.5 kg');
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
  await expect(okno).toHaveCount(0);
}
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
async function zapisana(start, id, visitId, revision) {
  await expect.poll(async () => { const s = await stan(start, id); return { visitId: s.visitId, revision: s.revision, busy: s.busy }; },
    { timeout: 60_000 }).toEqual({ visitId, revision, busy: false });
  return wizyta(start, id, visitId);
}
const zakonczona = (start, id, visitId) => expect.poll(async () => {
  const s = await stan(start, id); return { mode: s.mode, visitId: s.visitId, busy: s.busy };
}, { timeout: 60_000 }).toEqual({ mode: 'browse', visitId, busy: false });

async function docproGotowe(page) {
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await expect.poll(() => docpro.evaluate(() => window.VildaDataImportExport.getSaveReadiness()), { timeout: 60_000 })
    .toEqual({ ready: true, reason: null });
  return docpro;
}
async function przejdz(page, href) {
  await (await visibleChromeMenu(page)).locator(`a[href="${href}"]`).click();
}
// Pierwszy zapis nowej wizyty w DocPro z przyjęciem poprawionego pomiaru.
async function przyjetyWDocPro(page, context, dane) {
  const wynik = await wizytaIPoprawka(page, context, { shell: true, waitForAccountReadyBeforeReload: true }, dane);
  const { start, id, visitId } = wynik;
  await przejdz(page, 'docpro.html');
  const docpro = await docproGotowe(page);
  await fillMeasurement(docpro, { height: '160.4', weight: '47.6' });
  await zapisz(page);
  await przyjmij(docpro);
  expect(wartosci(await zapisana(start, id, visitId, 0))).toEqual(wObu(PRZYJETY));
  await expect.poll(async () => wartosci(await szkic(docpro))).toEqual(wObu(PRZYJETY));
  return { ...wynik, docpro };
}

test('DocPro: po przyjęciu poprawionego pomiaru autozapis, następne zapisy, powrót z innego narzędzia i „Zakończ wizytę” przechodzą', async ({ page, context }) => {
  const { start, docpro, id, visitId } = await przyjetyWDocPro(page, context);
  await fillMeasurement(docpro, { height: '160.4', weight: '47.8' });
  await expect.poll(async () => (await szkic(docpro)).user.weight).toBe(47.8);
  expect(wartosci(await szkic(docpro))).toEqual(wObu(PRZYJETY));
  await zapisz(page);
  const drugi = await zapisana(start, id, visitId, 1);
  expect(drugi.user).toMatchObject({ height: 160.4, weight: 47.8 });
  expect(wartosci(drugi)).toEqual(wObu(PRZYJETY));

  await przejdz(page, 'przelicznik-jednostek.html');
  await expect(page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]')).toBeVisible();
  await (await shellFrame(page, 'Jednostki laboratoryjne')).waitForFunction(() => document.readyState === 'complete');
  await przejdz(page, 'docpro.html');
  await docproGotowe(page);
  // Ukryty Start nie był otwierany, a ma już przyjęty pomiar.
  expect((await kalkulator(start)).masa).toBe('44.5');
  expect(wartosci(await szkic(docpro))).toEqual(wObu(PRZYJETY));
  await fillMeasurement(docpro, { height: '160.4', weight: '48' });
  await zapisz(page);
  expect(wartosci(await zapisana(start, id, visitId, 2))).toEqual(wObu(PRZYJETY));

  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await zakonczona(start, id, visitId);
  const koniec = await wizyta(start, id, visitId);
  expect(koniec.user).toMatchObject({ height: 160.4, weight: 48 });
  expect(wartosci(koniec)).toEqual(wObu(PRZYJETY));
  // Wynik dla 48 kg liczy się z przyjętych 44,5 kg, tak samo jak w Gabinecie po wczytaniu zakończonej wizyty.
  expect(koniec.intake.estKcalPerDay).toBe(2408);
  await expect.poll(() => kalkulator(start)).toEqual({ masa: '44.5', kcal: 2408 });
});

// Zapis z przyjęcia nie ma wyniku z dawnej masy, a kalkulator liczy od razu nowy. Lekarz widzi go przed zakończeniem.
test('DocPro: gdy pytanie pojawia się przy „Zakończ wizytę”, wizyta czeka z nowym wynikiem, a ponowne kliknięcie ją kończy', async ({ page, context }) => {
  const { start, id, visitId } = await wizytaIPoprawka(page, context, { shell: true, waitForAccountReadyBeforeReload: true });
  await przejdz(page, 'docpro.html');
  const docpro = await docproGotowe(page);
  await fillMeasurement(docpro, { height: '160.4', weight: '47.6' });
  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await przyjmij(docpro);
  const pierwszy = await zapisana(start, id, visitId, 0);
  expect(wartosci(pierwszy)).toEqual(wObu(PRZYJETY));
  expect(pierwszy.intake.estKcalPerDay).toBeNull();
  await expect.poll(async () => (await Promise.all(page.frames().map(frame => frame.getByText(CZEKA).filter({ visible: true }).count())))
    .some(Boolean), { timeout: 60_000 }).toBe(true);
  expect(await stan(start, id)).toMatchObject({ mode: 'new', visitId });
  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await zakonczona(start, id, visitId);
  const koniec = await wizyta(start, id, visitId);
  expect(koniec.intake.estKcalPerDay).toBe(NOWY_WYNIK.kcal);
  expect(wartosci(koniec)).toEqual(wObu(PRZYJETY));
});

// Karta bez historii spożycia: aplikacja tworzy ją z pomiarów „Wzrastania”, więc obie mają te same wiersze. Gdy historia
// spożycia jest krótsza, ukryty Start po F5 dubluje w niej pomiary także bez „Przyjmij dane z bazy” (osobny błąd).
test('DocPro: po odświeżeniu strony zapis nadal ma przyjętą wartość', async ({ page, context }) => {
  const { id, visitId } = await przyjetyWDocPro(page, context, pacjent({ spozycie: false }));
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await readyForPatient(start);
  const docpro = await docproGotowe(page);
  await expect(docpro.locator('#weight')).toHaveValue('47.6');
  expect(wartosci(await szkic(docpro))).toEqual(wObu(PRZYJETY));
  await fillMeasurement(docpro, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  const drugi = await zapisana(start, id, visitId, 1);
  expect(drugi.user).toMatchObject({ height: 160.4, weight: 47.8 });
  expect(wartosci(drugi)).toEqual(wObu(PRZYJETY));
});

// Pomiar wpisany w Gabinecie zaraz po wczytaniu wizyty i od razu DocPro: kalkulator jeszcze nie policzył, a sesja ma
// historię spożycia prosto z tabeli (P-SPOZYCIE-F5), z masą sprzed przyjęcia. Po przyjęciu nic jej nie przywraca.
test('DocPro otwarte przed końcem przeliczenia w Gabinecie: po przyjęciu „Zakończ wizytę” od razu przechodzi', async ({ page, context }) => {
  const { start, id, visitId } = await wizytaIPoprawka(page, context, { shell: true, waitForAccountReadyBeforeReload: true });
  const docproWMenu = await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').elementHandle();
  expect(await page.evaluate(([link, pomiar]) => {
    const pane = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === 'Start').contentWindow;
    const odtworzenie = pane.vildaBeginIntakeRestoreCalculation();
    for (const [pole, value] of pomiar) {
      const field = pane.document.getElementById(pole);
      field.value = value;
      for (const zdarzenie of ['input', 'change']) field.dispatchEvent(new pane.Event(zdarzenie, { bubbles: true }));
    }
    pane.vildaFinishIntakeRestoreCalculation(odtworzenie);
    link.click();
    return { policzona: Array.isArray(pane.intakeHistory),
      sesja: (pane.VildaPersistence.readMainSession()?.intake?.history || []).map(row => row.weight) };
  }, [docproWMenu, [['weight', '47.6'], ['height', '160.4']]]), 'przed przeliczeniem').toEqual({ policzona: false, sesja: [43, 47.6] });
  const docpro = await docproGotowe(page);
  await expect(docpro.locator('#weight')).toHaveValue('47.6');
  await zapisz(page);
  await przyjmij(docpro);
  expect(wartosci(await zapisana(start, id, visitId, 0))).toEqual(wObu(PRZYJETY));
  expect(await start.evaluate(uid => window.intakeHistory.find(row => row.uid === uid).weight, POMIAR.uid)).toBe(PRZYJETY.weight);
  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await zakonczona(start, id, visitId);
  expect(wartosci(await wizyta(start, id, visitId))).toEqual(wObu(PRZYJETY));
});

test('DocPro: po przejściu do Gabinetu spożycie liczy się z przyjętej wartości i trafia do wizyty', async ({ page, context }) => {
  const { start, id, visitId } = await przyjetyWDocPro(page, context);
  // Ukryty Start liczy już z przyjętego pomiaru. Zapis z przyjęcia nie ma wyniku policzonego z dawnej masy.
  expect(await kalkulator(start)).toEqual(NOWY_WYNIK);
  expect((await wizyta(start, id, visitId)).intake.estKcalPerDay).toBeNull();
  await przejdz(page, 'index.html');
  await quiet(start, id);
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await quiet(start, id);
  await showResumedVisitAnalysis(start);
  // Mniejszy przyrost masy od tamtego pomiaru: szacowane spożycie jest niższe.
  await expect.poll(() => kalkulator(start)).toEqual(NOWY_WYNIK);
  await start.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await zakonczona(start, id, visitId);
  const koniec = await wizyta(start, id, visitId);
  expect(koniec.intake.estKcalPerDay).toBe(NOWY_WYNIK.kcal);
  expect(wartosci(koniec)).toEqual(wObu(PRZYJETY));
});

test('Gabinet: po przyjęciu tabela i wynik spożycia mają przyjętą wartość także po odświeżeniu strony, a wizyta się kończy', async ({ page, context }) => {
  const { start, id, visitId } = await wizytaIPoprawka(page, context);
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  await expect.poll(() => kalkulator(start)).toEqual(DAWNY_WYNIK);
  await zapisz(page);
  await przyjmij(start);
  const pierwszy = await zapisana(start, id, visitId, 0);
  expect(wartosci(pierwszy)).toEqual(wObu(PRZYJETY));
  expect(pierwszy.intake.estKcalPerDay).toBeNull();
  await expect.poll(() => kalkulator(start)).toEqual(NOWY_WYNIK);
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision()))
    .toMatchObject({ ready: true, state: 'saved' });

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  // Po odświeżeniu „Wróć do wizyty” może mignąć, zanim aplikacja sama otworzy wizytę. Przycisk, który już zniknął, nie jest
  // potrzebny: warunkiem jest otwarta wizyta.
  const wroc = page.getByRole('button', { name: 'Wróć do wizyty', exact: true }), naglowek = page.locator('#vhomeGabinetHeader');
  await expect(async () => {
    if (!await naglowek.isVisible()) await wroc.click({ timeout: 2_000 });
    await expect(naglowek).toBeVisible();
  }).toPass({ timeout: 60_000 });
  await quiet(page, id);
  await showResumedVisitAnalysis(page);
  await expect.poll(() => kalkulator(page)).toEqual(NOWY_WYNIK);
  await page.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await zakonczona(page, id, visitId);
  const koniec = await wizyta(page, id, visitId);
  expect(koniec.intake.estKcalPerDay).toBe(NOWY_WYNIK.kcal);
  expect(wartosci(koniec)).toEqual(wObu(PRZYJETY));
});

test('Gabinet: gdy pytanie pojawia się przy „Zakończ wizytę”, wizyta czeka na sprawdzenie nowego wyniku, a ponowne kliknięcie ją kończy', async ({ page, context }) => {
  const { start, id, visitId } = await wizytaIPoprawka(page, context);
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  await expect.poll(() => kalkulator(start)).toEqual(DAWNY_WYNIK);
  // Kalkulator zwykle liczy po 200 ms. Tu wynik nie zdążyłby przyjść sam przed zamknięciem wizyty, jak na szybkim komputerze.
  await start.evaluate(() => {
    const zegar = window.setTimeout;
    window.setTimeout = (praca, ms, ...dane) => zegar(praca, ms === 200 ? 20_000 : ms, ...dane);
  });
  const zakoncz = start.getByRole('button', { name: 'Zakończ wizytę', exact: true });
  await zakoncz.click();
  await przyjmij(start);
  await expect(start.getByText(CZEKA, { exact: true }))
    .toBeVisible({ timeout: 60_000 });
  expect(wartosci(await zapisana(start, id, visitId, 0))).toEqual(wObu(PRZYJETY));
  expect(await stan(start, id)).toMatchObject({ mode: 'new', visitId });
  expect(await kalkulator(start)).toEqual(NOWY_WYNIK);
  await zakoncz.click();
  await zakonczona(start, id, visitId);
  const koniec = await wizyta(start, id, visitId);
  expect(koniec.intake.estKcalPerDay).toBe(NOWY_WYNIK.kcal);
  expect(wartosci(koniec)).toEqual(wObu(PRZYJETY));
});
