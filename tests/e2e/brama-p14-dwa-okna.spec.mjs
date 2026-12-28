import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan,
} from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { oknoPomiarow, wiersz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';
import { openPatientOverview, openVisitAnalysis, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-BRAMA-DWA-OKNA (docs/clinical/ALGORITHMS.md): ten sam pomiar poprawiono w formularzu i w drugim oknie, ale inaczej.
// Zapis pyta i pokazuje bazę, formularz oraz to, co zostanie po każdym przycisku. Fikcyjny pacjent ur. 17.06.2013: dawny
// pomiar 12 lat 6 mies. (155 cm, 43 kg), ostatnia wizyta 17.06.2026 (158 cm, 46 kg).
// Testy jednostkowe: tests/unit/brama-dwa-okna.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const POMIAR = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 };
const Z_DNIEM = { ...POMIAR, uid: 'm-fikc-150', dateISO: '2025-12-17' };
const OSTATNI = [156, 158, 46, '2026-06-17'];

const wartosci = rows => (rows || []).filter(row => row.height >= 155 && row.height < 160)
  .map(({ ageMonths, ageYears, height, weight, dateISO }) => [ageMonths ?? Math.round(ageYears * 12), height, weight, dateISO ?? null]);
const historie = payload => ({ wzrastanie: wartosci(payload?.advanced?.data?.measurements), spozycie: wartosci(payload?.intake?.history) });
const glowa = async (start, id) => historie(await start.evaluate(async patientId => (await window.VildaVault.getLatestSnapshot(patientId)).payload, id));
const stan = (start, id) => start.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
const tekst = ({ baza, formularz, przyjete }) => ['poprawiony w obu miejscach (wzrastanie, tryb zaawansowany)', `W bazie: ${baza}`,
  `W formularzu: ${formularz}`, `Po „Przyjmij dane z bazy” zostanie: ${przyjete}`, `Po „Zapisz to, co w formularzu” zostanie: ${formularz}`].join('\n');
// Dawny pomiar bez dnia: w obu miejscach nowa masa, a po „Edytuj” w Karcie także dopisany dzień.
const dawny = (dzienWBazie = '', dzienTutaj = '') => {
  const baza = `wiek 12 lat 6 mies., wzrost 155 cm, masa 44 kg${dzienWBazie}`;
  return tekst({ baza, formularz: `wiek 12 lat 6 mies., wzrost 155 cm, masa 45 kg${dzienTutaj}`, przyjete: baza });
};

const pacjent = row => {
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...row });
  dane.intake = { pal: '1.6', history: [{ ...row }], estKcalPerDay: null };
  return { a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) };
};
// Drugie okno tego samego konta, po otwarciu wizyty w pierwszym.
async function wDrugimOknie(page, context, start, praca, pro = true) {
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const karta = await context.newPage();
  await karta.goto('/index.html', { waitUntil: 'load' });
  await karta.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  await karta.locator('#vilda-auth-ui-root input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await karta.locator('#vilda-auth-ui-root input[type=password]').press('Enter');
  await expect(karta.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(karta, { pro });
  await praca(karta);
  await karta.close();
  await page.bringToFront();
}
// Ta sama funkcja sejfu, której używa „Edytuj” w Karcie pacjenta. Bez dnia: poprawka jak w tabeli drugiego okna.
const popraw = (id, [ageMonths, height, weight, dateISO], zmiany) => karta => karta.evaluate(async ({ id, months, edit }) => {
  const refs = (await window.VildaVault.listPatientTimelineEvents(id)).map(event => event.rowRef).filter(Boolean);
  await window.VildaVault.updateMeasurementRow(id, refs.find(ref => ref.key.startsWith(months + '|')), edit);
}, { id, months: ageMonths, edit: { ageMonths, height, weight, ...(dateISO && { dateISO }), ...zmiany } });
// Jak lekarz: Historia w Karcie, „Edytuj” przy dawnym pomiarze, nowa masa. Pomiar bez dnia wymaga tam jego wpisania.
const masaWKarcie = (id, masa) => async karta => {
  await openPatientOverview(karta, id);
  await wybierzZakladkeKarty(karta, 'timeline');
  await czekajNaHistorie(karta);
  const akcje = karta.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await akcje.locator('..').filter({ hasText: '155' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await karta.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const korekta = karta.locator('.vilda-quick-measure-overlay');
  const dzien = korekta.locator('input[type=date]');
  if (!await dzien.inputValue()) await dzien.fill('2025-12-17');
  await korekta.locator('input[inputmode=decimal]').nth(1).fill(masa);
  await korekta.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(korekta).toBeHidden({ timeout: 30_000 });
};
// Okno „Pomiary i wzrost” w Gabinecie: pola 2 (wzrost) i 3 (masa) wiersza w podanym wieku.
async function wGabinecie(start, poprawki) {
  const dialog = await oknoPomiarow(start);
  for (const [lata, miesiace, pola] of poprawki) {
    const row = await wiersz(dialog, lata, miesiace);
    for (const [pole, wartosc] of Object.entries(pola)) await row.pole(Number(pole)).fill(wartosc);
  }
  await zastosuj(start, dialog);
}
// Jak lekarz: Historia w Karcie, „Usuń pomiar” przy dawnym pomiarze i potwierdzenie.
const usunWKarcie = id => async karta => {
  await openPatientOverview(karta, id);
  await wybierzZakladkeKarty(karta, 'timeline');
  await czekajNaHistorie(karta);
  const akcje = karta.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await akcje.locator('..').filter({ hasText: '155' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  karta.once('dialog', dialog => dialog.accept());
  await karta.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
  await expect.poll(async () => (await glowa(karta, id)).wzrastanie, { timeout: 30_000 }).toEqual([]);
};
// Ta sama funkcja sejfu, której używa „Usuń pomiar”.
const usun = (id, months) => karta => karta.evaluate(async ({ id, months }) => {
  const refs = (await window.VildaVault.listPatientTimelineEvents(id)).map(event => event.rowRef).filter(Boolean);
  await window.VildaVault.deleteMeasurementRow(id, refs.find(ref => ref.key.startsWith(months + '|')));
}, { id, months });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const wybierz = async (okno, przycisk) => {
  await okno.getByRole('button', { name: przycisk, exact: true }).click();
  await expect(okno).toHaveCount(0);
};
async function zapisana(start, id, visitId, revision) {
  await expect.poll(async () => { const s = await stan(start, id); return { visitId: s.visitId, revision: s.revision, busy: s.busy }; },
    { timeout: 60_000 }).toEqual({ visitId, revision, busy: false });
  return glowa(start, id);
}
async function nowaWizyta(page, row, opcje) {
  const { frame: start, ids } = await createFictionalVault(page, opcje, pacjent(row));
  if (opcje?.shell) await useSavedFixturePlan(page, start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id: ids.a, visitId: (await stan(start, ids.a)).visitId, okno: start.getByRole('alertdialog', { name: TYTUL }) };
}

test('Gabinet: masa 44 kg w drugim oknie, 45 kg i nowy wzrost tutaj – pytanie, a po przyjęciu zostaje własny wzrost', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, Z_DNIEM);
  await wGabinecie(start, [[12, 6, { 2: '156', 3: '45' }]]);
  await wDrugimOknie(page, context, start, masaWKarcie(id, '44'));
  const wBazie = await glowa(start, id), wiek = 'wiek 12 lat 6 mies.', dzien = 'dzień pomiaru 17.12.2025';
  const pytanie = tekst({ baza: `${wiek}, wzrost 155 cm, masa 44 kg, ${dzien}`, formularz: `${wiek}, wzrost 156 cm, masa 45 kg, ${dzien}`,
    przyjete: `${wiek}, wzrost 156 cm, masa 44 kg, ${dzien}` });

  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([pytanie], { timeout: 60_000 });
  // Pięć wierszy opisu: każdy zaczyna się od nowej linii.
  expect(await okno.locator('li').innerText()).toBe(pytanie);
  await wybierz(okno, 'Anuluj zapis');
  await expect.poll(async () => (await stan(start, id)).busy).toBe(false);
  expect(await glowa(start, id)).toEqual(wBazie);

  await zapisz(page);
  await expect(okno.locator('li')).toHaveText([pytanie], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const nowy = [150, 156, 44, '2025-12-17'], oczekiwane = { wzrastanie: [nowy, OSTATNI], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect.poll(async () => historie(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(oczekiwane);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

test('Gabinet: dawny pomiar bez identyfikatora i pomiar ostatniej wizyty – oba pytania, a każdy pomiar zostaje raz', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, POMIAR);
  await wGabinecie(start, [[12, 6, { 3: '45' }], [13, 0, { 3: '46.5' }]]);
  await wDrugimOknie(page, context, start, async karta => {
    await masaWKarcie(id, '44')(karta);
    await popraw(id, OSTATNI, { weight: 46.2 })(karta);
  });
  await zapisz(page);
  const ostatni = masa => `wiek 13 lat, wzrost 158 cm, masa ${masa} kg, dzień pomiaru 17.06.2026`;
  await expect(okno.locator('li')).toHaveText([
    dawny(', dzień pomiaru 17.12.2025', ', bez dnia pomiaru'),
    tekst({ baza: ostatni('46.2'), formularz: ostatni('46.5'), przyjete: ostatni('46.2') }),
  ], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const nowy = [150, 155, 44, '2025-12-17'], oczekiwane = { wzrastanie: [nowy, [156, 158, 46.2, '2026-06-17']], spozycie: [nowy] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

test('Gabinet: ta sama masa wpisana w obu oknach nie daje pytania i nie dubluje pomiaru', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, POMIAR);
  await wGabinecie(start, [[12, 6, { 3: '44.0' }]]);
  await wDrugimOknie(page, context, start, masaWKarcie(id, '44'));
  await zapisz(page);
  const wynik = await zapisana(start, id, visitId, 0);
  await expect(okno).toHaveCount(0);
  // Dzień dopisany w Karcie zostaje.
  expect(wynik.wzrastanie).toEqual([[150, 155, 44, '2025-12-17'], OSTATNI]);
  expect(wynik.spozycie.map(row => row.slice(0, 3))).toEqual([[150, 155, 44]]);
});

async function docProWizyta(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  if (await docpro.locator('#professionalConfirmBtn').isVisible()) await docpro.locator('#professionalConfirmBtn').click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return docpro;
}
async function naStart(page, start) {
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await readyForPatient(start);
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
}
async function kartaFree(page) {
  const { frame: start, ids: { a: id } } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, pacjent(POMIAR));
  await loadPatient(page, id, 'new', { clear: true });
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id, okno: start.getByRole('alertdialog', { name: TYTUL }),
    zapiszKarte: async () => {
      await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
      await start.evaluate(() => { window.__zapisTestu = window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e-dwa-okna' }); });
    },
    migawka: () => start.evaluate(async patientId => (await window.VildaVault.getLatestSnapshot(patientId)).snapshotId, id) };
}

test('DocPro: pytanie nad formularzem DocPro, a „Zapisz to, co w formularzu” zostawia wartość z formularza także na Starcie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, POMIAR, { shell: true, waitForAccountReadyBeforeReload: true });
  const docpro = await docProWizyta(page);
  await docpro.locator('#advMeasurements').evaluate(tabela => {
    const row = [...tabela.querySelectorAll('.measure-row')].find(item => item.querySelector('.adv-height').value === '155'), pole = row.querySelector('.adv-weight');
    pole.value = '45';
    for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
  });
  await wDrugimOknie(page, context, start, popraw(id, [150, 155, 43], { weight: 44 }));
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  const zapiszStrone = page.locator('#saveDataBtnSidebar'), oknoDocPro = docpro.getByRole('alertdialog', { name: TYTUL });
  await zapiszStrone.click();
  await expect(oknoDocPro.locator('li')).toHaveText([dawny()], { timeout: 60_000 });
  await wybierz(oknoDocPro, 'Zapisz to, co w formularzu');
  const wlasny = [150, 155, 45, null];
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual([wlasny, OSTATNI]);

  await naStart(page, start);
  await fillMeasurement(start, { height: '160.4', weight: '47.9' });
  await zapiszStrone.click();
  expect((await zapisana(start, id, visitId, 1)).wzrastanie).toEqual([wlasny, OSTATNI]);
  await expect(okno).toHaveCount(0);
});

test('konto Free: pytanie o ten sam pomiar i jeden pomiar po przyjęciu', async ({ page, context }) => {
  const { start, id, okno, zapiszKarte, migawka } = await kartaFree(page);
  const wpiszMase = masa => start.evaluate(wartosc => {
    const row = [...document.querySelectorAll('#advMeasurements .measure-row')].find(item => item.querySelector('.adv-height').value === '155');
    const pole = row.querySelector('.adv-weight');
    pole.value = wartosc;
    for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
  }, masa);
  await wpiszMase('45');
  await wDrugimOknie(page, context, start, popraw(id, [150, 155, 43], { weight: 44 }), false);
  const przed = await migawka();
  await zapiszKarte();
  await expect(okno.locator('li')).toHaveText([dawny()], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  await expect.poll(migawka, { timeout: 60_000 }).not.toBe(przed);
  await start.evaluate(() => window.__zapisTestu);
  expect((await glowa(start, id)).wzrastanie).toEqual([[150, 155, 44, null]]);

  // Własna zmiana po przyjęciu zapisuje się bez pytania.
  await wpiszMase('44.5');
  await zapiszKarte();
  await start.evaluate(() => window.__zapisTestu);
  await expect(okno).toHaveCount(0);
  expect((await glowa(start, id)).wzrastanie).toEqual([[150, 155, 44.5, null]]);
});

// P-BRAMA-USUNIETY: pomiar usunięty w drugim oknie po otwarciu formularza.
const usuniety = dzien => [`usunięty gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg${dzien} (wzrastanie, tryb zaawansowany)`,
  'Po „Przyjmij dane z bazy” ten pomiar zniknie.', 'Po „Zapisz to, co w formularzu” ten pomiar zostanie.'].join('\n');

test('Gabinet: pomiar usunięty w drugim oknie – pytanie, a po przyjęciu nie wraca także przy następnym zapisie', async ({ page, context }) => {
  const { start, id, visitId, okno } = await nowaWizyta(page, Z_DNIEM);
  await wDrugimOknie(page, context, start, usunWKarcie(id));
  for (const przycisk of ['Anuluj zapis', 'Przyjmij dane z bazy']) {
    await zapisz(page);
    await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
    await wybierz(okno, przycisk);
    await expect.poll(async () => (await stan(start, id)).busy).toBe(false);
  }
  const oczekiwane = { wzrastanie: [OSTATNI], spozycie: [] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await expect.poll(async () => historie(await start.evaluate(() => window.VildaPersistence.readMainSession()))).toEqual(oczekiwane);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapisz(page);
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
  await expect(okno).toHaveCount(0);
});

// Najnowsza wizyta powstała z ostatniej, zanim dopisano do tamtej dawny pomiar (inne urządzenie bez sieci). Brak pomiaru to nie usunięcie:
// „Przyjmij dane z bazy” skasowałoby prawdziwy pomiar.
test('Gabinet: następna wizyta z urządzenia, które nie znało dopisanego pomiaru – bez pytania, pomiar zostaje', async ({ page, context }) => {
  const dane = pacjent(Z_DNIEM);
  dane.a.advanced.data.measurements.pop();
  dane.a.intake.history = [];
  const { frame: start, ids: { a: id } } = await createFictionalVault(page, undefined, dane);
  const dawna = await start.evaluate(async ({ id, row }) => {
    const V = window.VildaVault, [wizyta] = await V.getPatientVisits(id), przed = structuredClone(wizyta.payload);
    delete przed._visitCorrection;
    const po = structuredClone(przed);
    po.advanced.data.measurements.push(row);
    await V.updateSnapshotPayload(id, wizyta.snapshotId, po, { expectedVisit: { patientId: id, snapshotId: wizyta.snapshotId, visitId: wizyta.visitId,
      revision: wizyta.rev, contentDigest: await V.visitContentDigest(wizyta.payload), isCurrent: () => true } });
    return przed;
  }, { id, row: Z_DNIEM });
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  const { visitId } = await stan(start, id), okno = start.getByRole('alertdialog', { name: TYTUL });
  await wDrugimOknie(page, context, start, karta => karta.evaluate(async ({ id, dawna }) => {
    const { user, visit } = dawna;
    dawna.advanced.data.measurements.push({ uid: 'm-visit-' + visit.visitId, ageMonths: 156, ageYears: 13, height: 158, weight: 46, dateISO: '2026-06-17' });
    dawna.visit = { version: 1, visitId: crypto.randomUUID(), clinicalDateISO: '2026-10-17', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    delete user.measurementUid;
    Object.assign(user, { age: 13, ageMonths: 4, height: 162, weight: 47, measuredAtISO: '2026-10-17' });
    await window.VildaVault.savePatient(dawna, { patientId: id });
  }, { id, dawna }));
  expect((await glowa(start, id)).wzrastanie).toEqual([OSTATNI]);
  await zapisz(page);
  expect((await zapisana(start, id, visitId, 0)).wzrastanie).toEqual([[150, 155, 43, '2025-12-17'], OSTATNI]);
  await expect(okno).toHaveCount(0);
});

test('DocPro: pomiar usunięty w drugim oknie – po przyjęciu nie wraca także z Gabinetu', async ({ page, context }) => {
  const { start, id, visitId } = await nowaWizyta(page, Z_DNIEM, { shell: true, waitForAccountReadyBeforeReload: true });
  const docpro = await docProWizyta(page);
  await wDrugimOknie(page, context, start, usun(id, 150));
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  const zapiszStrone = page.locator('#saveDataBtnSidebar'), okno = docpro.getByRole('alertdialog', { name: TYTUL });
  await zapiszStrone.click();
  await expect(okno.locator('li')).toHaveText([usuniety(', dzień pomiaru 17.12.2025')], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  const oczekiwane = { wzrastanie: [OSTATNI], spozycie: [] };
  expect(await zapisana(start, id, visitId, 0)).toEqual(oczekiwane);
  await naStart(page, start);
  await fillMeasurement(start, { height: '160.4', weight: '47.9' });
  await zapiszStrone.click();
  expect(await zapisana(start, id, visitId, 1)).toEqual(oczekiwane);
});

// Free nie zapisuje przy wierszu, że to pomiar poprzedniej wizyty. Nowy dzień wyglądał jak usunięcie i po przyjęciu pomiar ginął.
test('konto Free: dzień poprzedniej wizyty zmieniony w drugim oknie – bez pytania, a jej pomiar zostaje w nowej wizycie', async ({ page, context }) => {
  const { start, id, okno, zapiszKarte, migawka } = await kartaFree(page);
  const zapisana = async przed => {
    await expect.poll(migawka, { timeout: 60_000 }).not.toBe(przed);
    return start.evaluate(async patientId => { const { user, advanced, growthBasic } = (await window.VildaVault.getLatestSnapshot(patientId)).payload;
      return { miesiac: user.age * 12 + user.ageMonths, wzrost: user.height, wzrosty: [advanced, growthBasic].flatMap(t => t?.data?.measurements ?? []).map(r => r.height) }; }, id);
  };
  const przedPierwsza = await migawka();
  await zapiszKarte();
  const pierwsza = await zapisana(przedPierwsza);
  expect(pierwsza.wzrost).toBe(160.4);
  await page.clock.setSystemTime(new Date('2027-02-18T13:00:00Z'));
  await loadPatient(page, id, 'new', { clear: true });
  await fillMeasurement(start, { height: '162', weight: '49' });
  await wDrugimOknie(page, context, start, popraw(id, [pierwsza.miesiac, 160.4, 47.6], { ageMonths: pierwsza.miesiac - 1, dateISO: '2026-10-18' }), false);
  const przedDruga = await migawka();
  await zapiszKarte();
  const druga = await zapisana(przedDruga);
  await expect(okno).toHaveCount(0);
  expect(druga.wzrost).toBe(162);
  expect(druga.wzrosty).toContain(160.4);
});

test('konto Free: pomiar usunięty w drugim oknie – pytanie, a po przyjęciu nie wraca', async ({ page, context }) => {
  const { start, id, okno, zapiszKarte, migawka } = await kartaFree(page);
  await wDrugimOknie(page, context, start, usun(id, 150), false);
  const przed = await migawka();
  await zapiszKarte();
  await expect(okno.locator('li')).toHaveText([usuniety('')], { timeout: 60_000 });
  await wybierz(okno, 'Przyjmij dane z bazy');
  await expect.poll(migawka, { timeout: 60_000 }).not.toBe(przed);
  await start.evaluate(() => window.__zapisTestu);
  expect((await glowa(start, id)).wzrastanie).toEqual([]);
  await fillMeasurement(start, { height: '160.4', weight: '47.8' });
  await zapiszKarte();
  await start.evaluate(() => window.__zapisTestu);
  await expect(okno).toHaveCount(0);
  expect((await glowa(start, id)).wzrastanie).toEqual([]);
});

// Usunięto jedyny pomiar z tabeli: po przyjęciu tabela jest pusta, a zapis i odświeżenie strony działają dalej.
for (const pro of [false, true]) for (const odswiez of [false, true]) {
  test(`${pro ? 'PRO' : 'konto Free'}: jedyny pomiar usunięty w drugim oknie – po przyjęciu ${odswiez ? 'i odświeżeniu strony ' : ''}nie wraca, a następny zapis działa`, async ({ page, context }) => {
    const row = pro ? Z_DNIEM : POMIAR, dane = pacjent(row);
    dane.a.advanced.data.measurements = [{ ...row }];
    // W PRO pomiar ostatniej wizyty też trafia do tabeli, więc tamta wizyta go nie ma.
    if (pro) for (const [pola, klucze] of [[dane.a.user, ['height', 'weight']], [dane.a.advanced.data, ['currentHeight', 'currentWeight']]]) for (const klucz of klucze) delete pola[klucz];
    const { frame: start, ids: { a: id } } = await createFictionalVault(page, pro ? {} : { pro: false, waitForAccountReadyBeforeReload: true }, dane);
    if (pro) {
      await openPatientOverview(start, id);
      await openVisitAnalysis(start, 'new');
    } else await loadPatient(page, id, 'new', { clear: true });
    await fillMeasurement(start, { height: '160.4', weight: '47.6' });
    const okno = start.getByRole('alertdialog', { name: TYTUL });
    const gotowy = () => start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    const zapiszKarte = async () => {
      await gotowy();
      await start.evaluate(() => { window.__zapisTestu = window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e-dwa-okna' }); });
    };
    const rekord = () => start.evaluate(async patientId => {
      const { payload } = await window.VildaVault.getLatestSnapshot(patientId);
      return { masa: payload.user.weight, tabela: payload.advanced?.data?.measurements || [] };
    }, id);
    await wDrugimOknie(page, context, start, usun(id, 150), pro);
    await zapiszKarte();
    await expect(okno.locator('li')).toHaveText([usuniety(pro ? ', dzień pomiaru 17.12.2025' : '')], { timeout: 60_000 });
    await wybierz(okno, 'Przyjmij dane z bazy');
    expect(await start.evaluate(async () => (await window.__zapisTestu).referenceVerified)).toBe(true);
    expect(await rekord()).toEqual({ masa: 47.6, tabela: [] });
    if (odswiez) {
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(start, { pro });
      await expect(start.locator('#weight')).toHaveValue('47.6', { timeout: 60_000 });
      await showResumedVisitAnalysis(start);
    }
    expect(await start.evaluate(() => (window.advancedGrowthData?.measurements || []).length)).toBe(0);
    await fillMeasurement(start, { height: '160.4', weight: '47.8' });
    await zapiszKarte();
    await start.evaluate(() => window.__zapisTestu);
    await expect(okno).toHaveCount(0);
    expect(await rekord()).toEqual({ masa: 47.8, tabela: [] });
  });
}
