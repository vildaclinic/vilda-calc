// P-TEMPO-GH-KOPIA, etap 1 wieku kostnego (decyzja właściciela 22.12.2026): jeden pomiar, jeden wiek kostny.
// Wiek kostny wpisany w punkcie leczenia GH należy do pomiaru, który ten punkt powtarza. Widzą go Karta pacjenta,
// Historia, Analiza, „Dane i pomiary” i siatka centylowa. To odczyt: pole wiersza i zapis wizyty się nie zmieniają,
// a otwarta wizyta nie uchodzi przez to za zmienioną.
//
// Wszystkie osoby, pomiary i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { point } from '../support/gh-punkty-karta-r3.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(420_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

const GH = [point('fikc-1', 'start', 10, 0, 25, 128.0, 0.7), point('fikc-2', 'continue', 10, 6, 26.5, 131.5, 0.75),
  point('fikc-3', 'continue', 11, 0, 28, 134.8, 0.8)];
const WIERSZE = GH.map((p, i) => ({ ageMonths: p.ageYears * 12 + p.ageMonths, height: p.height, weight: p.weight, uid: 'm-review-fikc-' + (i + 1) }));
const ostatni = extra => GH.map(p => (p.id === 'fikc-3' ? { ...p, ...extra } : p));
const NORMA_KOSTNA = '≥5 cm/rok — wg wieku kostnego 9 lat 6 mies.';
const PACJENTKI = [
  { imie: 'Ala', opis: 'dawny punkt o wymiarach wiersza', gh: ostatni({ boneAge: 9.5 }), kostny: 9.5 },
  { imie: 'Ola', opis: 'dawny punkt różniący się o 0,05 cm', gh: ostatni({ boneAge: 9.5, height: 134.85 }), kostny: 9.5 },
  { imie: 'Ela', opis: 'punkt z identyfikatorem wiersza', gh: ostatni({ boneAge: 9.5, measurementUid: 'm-review-fikc-3' }), kostny: 9.5 },
  { imie: 'Iza', opis: 'kontrola: punkt bez wieku kostnego', gh: GH, kostny: null },
];

function pacjentka({ imie, gh, spozycie, wiersze = WIERSZE }) {
  const r = fictionalPatient({ firstName: imie, sex: 'F', age: 11, height: 138.0, weight: 29.5 });
  r.name = 'Testowa ' + imie;
  Object.assign(r.user, { lastName: 'Testowa', firstName: imie, ageMonths: 6, dobISO: '2014-12-10', measuredAtISO: '2026-06-17' });
  Object.assign(r.advanced.data, { name: r.name, currentAgeMonths: 138, currentHeight: 138.0, currentWeight: 29.5, measurements: structuredClone(wiersze) });
  r.advanced.name = r.name;
  // Zapis bez „ostatniego znanego” wieku kostnego: norma tempa może go wziąć tylko z pomiarów.
  r.advanced.boneAgeContext = { version: 1, current: null, last: null };
  r.advanced.data.boneAgeContext = { version: 1, current: null, last: null };
  r.ghTherapyPoints = structuredClone(gh);
  // „Spożycie” z tymi samymi identyfikatorami: poprawka jednej listy obejmuje drugą.
  if (spozycie) Object.assign(r.intake ||= {}, { history: WIERSZE.map(w => ({ ...w, ageYears: w.ageMonths / 12 })) });
  delete r.chartCreator;
  return r;
}
const zapisz = (frame, payload) => frame.evaluate(async data => {
  data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
  return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
}, payload);

async function sprawdzSejf(frame, id, { kostny }) {
  const s = await frame.evaluate(async pid => {
    const payload = (await window.VildaVault.getPatient(pid)).snapshots[0].payload;
    const events = await window.VildaVault.listPatientTimelineEvents(pid);
    const widok = rows => rows.filter(e => e.type === 'measurement').map(e => [e.ageMonths, e.height, e.boneAgeYears ?? null]);
    return { tempo: window.VildaGrowthHistory.tempoMeasurements(payload).map(p => [p.ageMonths, p.uid, p.boneAgeYears ?? null]),
      historia: widok(events), wykres: widok(events.clinicalMeasurements).sort((a, b) => b[0] - a[0]),
      wiersze: payload.advanced.data.measurements.map(r => r.boneAgeYears ?? null) };
  }, id);
  expect(s.tempo).toEqual([[120, 'm-review-fikc-1', null], [126, 'm-review-fikc-2', null], [132, 'm-review-fikc-3', kostny]]);
  const oczekiwane = [[138, 138, null], [132, 134.8, kostny], [126, 131.5, null], [120, 128, null]];
  expect(s.historia).toEqual(oczekiwane);
  expect(s.wykres).toEqual(oczekiwane);
  expect(s.wiersze).toEqual([null, null, null]);
}

// Analiza i DocPro: wynik tempa, wiersze lekarza (wzrost, pole wieku kostnego), odczyt i wiersze lekarza w danych do zapisu.
// Wiersze punktów GH stoją w tabeli obok, jak przed tą regułą, a kopię pomija dopiero odczyt.
const stanAnalizy = frame => frame.evaluate(() => {
  const a = window.advancedGrowthData || {}, read = window.VildaBoneAge.measurementsForReading;
  const lista = rows => rows.map(m => [m.ageMonths, m.height, m.boneAgeYears ?? null]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return {
    tempo: a.tempo?.cmPerYear ?? null, basis: a.tempo?.basis ?? null, norma: a.tempo?.normLabel ?? null,
    wiersze: [...document.querySelectorAll('#advMeasurements .measure-row')].filter(r => r.querySelector('.adv-height').value && !r.hasAttribute('data-gh-sync'))
      .map(r => [Number(r.querySelector('.adv-height').value), r.querySelector('.adv-bone-age').value]).sort((x, y) => x[0] - y[0]),
    odczyt: lista(read(a.measurements || [])), zapis: JSON.parse(JSON.stringify(a.measurements || [])).filter(m => !m.ghSync).map(m => m.boneAgeYears ?? null),
  };
});
const otworzDane = async frame => {
  await frame.locator('#vhomeGrowthExpand').click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  return dialog;
};
const zastosuj = async dialog => {
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
};
async function otworzSpozycie(frame) {
  const tools = frame.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const dialog = frame.locator('#vhomeToolDialog'), body = dialog.frameLocator('iframe[data-home-tool-draft]');
  const wiersze = body.locator('.vhome-tool-intake-row').filter({ has: body.locator('input.intake-ht') });
  await expect(wiersze.first()).toBeVisible();
  return { dialog, body, wiersze };
}
// Ten sam pomiar w „Szacowanym spożyciu energii”: poprawka wzrostu albo usunięcie wiersza (wzrost null).
async function zmienSpozycie(frame, wzrost, nowy) {
  const { dialog, wiersze } = await otworzSpozycie(frame);
  const nr = await wiersze.evaluateAll((lista, w) => lista.findIndex(r => r.querySelector('.intake-ht').value === w), String(wzrost));
  const wiersz = wiersze.nth(nr), pole = wiersz.locator('input.intake-ht');
  if (nowy === null) await wiersz.getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
  else { await pole.fill(String(nowy)); await pole.blur(); }
  await zastosuj(dialog);
}
const OPIS = 'Wiek kostny z punktu leczenia GH: 9,5 (lata)';
const pole = (wpis, nr) => wpis.locator(`[data-growth-history-field="${nr}"]`);

async function sprawdzAnalize(frame, id, { kostny }) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(async () => (await stanAnalizy(frame)).tempo, { timeout: 30_000 }).toBeCloseTo(6.5, 6);
  const s = await stanAnalizy(frame);
  expect(s.wiersze).toEqual([[128, ''], [131.5, ''], [134.8, '']]);
  expect(s.odczyt).toEqual([[120, 128, null], [126, 131.5, null], [132, 134.8, kostny]]);
  expect(s.zapis).toEqual([null, null, null]);
  expect(s.basis).toBe(kostny ? 'boneAge' : 'generic');
  if (kostny) expect(s.norma).toBe(NORMA_KOSTNA);

  // Siatka centylowa rysuje wiek kostny przy tym pomiarze.
  const wykres = await frame.evaluate(async () => {
    const snapshot = await window.VildaCentileLiveData.getSnapshot(window.VildaSummaryTabs.getState());
    return snapshot.advanced.measurements.map(m => [m.ageMonths, m.boneAgeYears ?? null]);
  });
  expect(wykres).toEqual([[120, null], [126, null], [132, kostny]]);

  // „Dane i pomiary”: wartość przy wierszu, pole nadal puste.
  const dialog = await otworzDane(frame), wpisy = dialog.locator('.vhome-growth-entry');
  await expect(wpisy).toHaveCount(3);
  await expect(dialog.getByText(OPIS, { exact: true })).toHaveCount(kostny ? 1 : 0);
  if (kostny) {
    const wpis = wpisy.first(), opis = wpis.getByText(OPIS, { exact: true });
    await expect(opis).toBeVisible();
    await expect(pole(wpis, 4)).toHaveAttribute('placeholder', '9,5');
    // Podpowiedź nie może wyglądać jak wpisana wartość, także w „Wysokim kontraście”.
    expect(await pole(wpis, 4).evaluate((e) => getComputedStyle(e, '::placeholder').fontStyle)).toBe('italic');
    // Własny wiek kostny w szkicu ma pierwszeństwo, więc opis punktu znika do jego wyczyszczenia.
    await pole(wpis, 4).fill('10');
    await expect(opis).toBeHidden();
    await pole(wpis, 4).fill('');
    await expect(opis).toBeVisible();
  }
  await expect(pole(wpisy.first(), 4)).toHaveValue('');
  await expect(pole(wpisy.nth(1), 4)).not.toHaveAttribute('placeholder');
  await dialog.locator('.vhome-dialog-cancel').click();
  await expect(dialog).toBeHidden();
  // Sam odczyt wieku kostnego z punktu nie czyni otwartej wizyty zmienioną.
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state), { timeout: 30_000 }).toBe('saved');
}

test('wiek kostny punktu GH widać przy jego pomiarze w Karcie, Historii, Analizie, tabeli i na siatce', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  for (const p of PACJENTKI) {
    const id = await zapisz(frame, pacjentka(p));
    await sprawdzSejf(frame, id, p);
    await sprawdzAnalize(frame, id, p);
  }
});

test('zapis wizyty i F5: wiek kostny nadal przy pomiarze, a w zapisie tylko w punkcie GH', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const lista = [PACJENTKI[0], PACJENTKI[2]], ids = [];
  for (const p of lista) {
    const id = await zapisz(frame, pacjentka(p));
    ids.push(id);
    await openPatientOverview(frame, id);
    await openVisitAnalysis(frame, 'restore');
    await frame.locator('#weight').fill('29.6');
    await frame.locator('#weight').blur();
    await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
      window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
    const saved = await saveVisit(page, frame, id);
    expect(saved.payload.user.weight).toBe(29.6);
    expect(saved.payload.advanced.data.measurements.map(r => [r.ageMonths, r.uid, r.boneAgeYears ?? null]))
      .toEqual(WIERSZE.map(r => [r.ageMonths, r.uid, null]));
    expect(saved.payload.ghTherapyPoints.map(x => x.boneAge ?? null)).toEqual([null, null, 9.5]);
  }
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  for (const [i, p] of lista.entries()) {
    await sprawdzSejf(frame, ids[i], p);
    await sprawdzAnalize(frame, ids[i], p);
  }
});

// Poprawiony wiersz. Dawny punkt łączą z wierszem tylko wymiary, więc po zmianie wzrostu punkt od razu jest osobnym
// pomiarem ze swoim wiekiem kostnym. Punkt z identyfikatorem wiersza to ten sam pomiar także po poprawce; bez tego Analiza
// miała dwa pomiary z jednym identyfikatorem i po ponownym otwarciu wizyty traciła całe tempo.
for (const { osoba, poPoprawce } of [
  { osoba: PACJENTKI[0], poPoprawce: [[132, 134.8, 9.5], [132, 135.6, null]] },
  { osoba: PACJENTKI[2], poPoprawce: [[132, 135.6, 9.5]] },
]) test('wzrost poprawiony w „Dane i pomiary”: Analiza od razu, po zapisie i po F5 jak Karta (' + osoba.opis + ')', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka(osoba));
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  const sprawdz = () => expect.poll(async () => {
    const s = await stanAnalizy(frame);
    return { odczyt: s.odczyt.slice(2), tempo: s.tempo && Number(s.tempo.toFixed(6)), norma: s.norma };
  }, { timeout: 30_000 }).toEqual({ odczyt: poPoprawce, tempo: 6.5, norma: NORMA_KOSTNA });
  const dialog = await otworzDane(frame), wpis = dialog.locator('.vhome-growth-entry').first();
  await pole(wpis, 2).fill('135.6');
  await expect(wpis.getByText(OPIS, { exact: true })).toBeVisible({ visible: osoba.imie === 'Ela' });
  await zastosuj(dialog);
  await sprawdz();

  const saved = await saveVisit(page, frame, id);
  const tempo = await frame.evaluate(p => window.VildaGrowthHistory.tempoMeasurements(p).map(m => [m.ageMonths, m.height, m.boneAgeYears ?? null])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]), saved.payload);
  expect(tempo.slice(2)).toEqual(poPoprawce);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await sprawdz();
});

// Ta sama poprawka w „Szacowanym spożyciu energii”, a potem usunięcie wiersza. Dawny punkt ma w tabeli własny wiersz, więc
// jego pomiar i wiek kostny liczą się od razu. Punkt z identyfikatorem wiersza tabela chowa za nim przy otwarciu wizyty, jak
// przed tą regułą, dlatego po usunięciu wiersza wraca dopiero po ponownym otwarciu.
for (const { osoba, poPoprawce } of [
  { osoba: PACJENTKI[0], poPoprawce: [[132, 134.8, 9.5], [132, 135.6, null]] },
  { osoba: PACJENTKI[2], poPoprawce: [[132, 135.6, 9.5]] },
]) test('wzrost poprawiony i wiersz usunięty w „Szacowanym spożyciu energii”: pomiar punktu GH zostaje w Analizie (' + osoba.opis + ')', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka({ ...osoba, spozycie: true }));
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  const sprawdz = odczyt => expect.poll(async () => {
    const s = await stanAnalizy(frame);
    return { odczyt: s.odczyt, tempo: s.tempo && Number(s.tempo.toFixed(6)), norma: s.norma };
  }, { timeout: 30_000 }).toEqual({ odczyt: [[120, 128, null], [126, 131.5, null], ...odczyt], tempo: 6.5, norma: NORMA_KOSTNA });
  await sprawdz([[132, 134.8, 9.5]]);
  await zmienSpozycie(frame, 134.8, 135.6);
  await sprawdz(poPoprawce);
  await zmienSpozycie(frame, 135.6, null);
  if (osoba.imie !== 'Ela') await sprawdz([[132, 134.8, 9.5]]);
  await saveVisit(page, frame, id);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await sprawdz([[132, 134.8, 9.5]]);
});

// Pomiar punktu GH wpisany jeszcze raz ręcznie, a potem usunięty. Obie tabele mają wtedy wpisany wiersz i wiersz punktu,
// jak bez tej reguły, ale pomiar liczy się raz: tempo i kalorie zostają. Sprawdzamy też wizytę zapisaną w aplikacji,
// która ma dwie historie i niczego sama do „Spożycia” nie dopisuje.
test('wiersz dodany obok równego punktu GH i usunięty: tempo bez przerwy, pomiar punktu zostaje w obu historiach', async ({ page }) => {
  const frame = await createFictionalAccount(page), WARTOSCI = ['10', '6', '131.5', '26.5'];
  const id = await zapisz(frame, pacjentka({ ...PACJENTKI[0], wiersze: [] }));
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  const stan = () => frame.evaluate(() => {
    const lista = (rows, wzrost) => [...document.querySelectorAll(rows)].filter(r => r.dataset.locked !== 'true' && r.querySelector(wzrost).value)
      .map(r => [Number(r.querySelector(wzrost).value), !!r.dataset.ghId]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const tempo = window.advancedGrowthData?.tempo?.cmPerYear;
    return { wzrastanie: lista('#advMeasurements .measure-row', '.adv-height'), spozycie: lista('#intakeMeasurements .measure-row-intake', '.intake-ht'),
      tempo: tempo ? Number(tempo.toFixed(6)) : null };
  });
  const PUNKTY = [[128, true], [131.5, true], [134.8, true]], ZAPISANE = { wzrastanie: PUNKTY, spozycie: PUNKTY, tempo: 6.5 };
  const DWA = [[128, true], [131.5, false], [131.5, true], [134.8, true]], Z_KOPIA = { wzrastanie: DWA, spozycie: DWA, tempo: 6.5 };
  const sprawdz = oczekiwane => expect.poll(stan, { timeout: 30_000 }).toEqual(oczekiwane);
  const kalorie = () => frame.evaluate(() => window.intakeEstimatedKcalPerDay);
  const usun = async () => {
    const dialog = await otworzDane(frame), wpisy = dialog.locator('.vhome-growth-entry');
    const nr = await wpisy.evaluateAll(lista => lista.findIndex(r => {
      const wzrost = r.querySelector('[data-growth-history-field="2"]');
      return wzrost.value === '131.5' && !wzrost.disabled && !wzrost.readOnly;
    }));
    await wpisy.nth(nr).getByRole('button', { name: 'Usuń pomiar', exact: true }).click();
    await zastosuj(dialog);
  };
  await sprawdz(ZAPISANE);
  const przed = await kalorie();
  expect(przed).toBeGreaterThan(0);

  const dialog = await otworzDane(frame);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const nowy = dialog.locator('[data-growth-row^="new-"]').first();
  for (const [nr, wartosc] of WARTOSCI.entries()) await pole(nowy, nr).fill(wartosc);
  await zastosuj(dialog);
  await sprawdz(Z_KOPIA);
  await expect.poll(kalorie).toBe(przed);
  await usun();
  await sprawdz(ZAPISANE);
  await expect.poll(kalorie).toBe(przed);

  await frame.locator('#weight').fill('29.6');
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
    window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
  const saved = await saveVisit(page, frame, id);
  // Ostatni wiersz „Spożycia” to bieżący pomiar.
  expect(saved.payload.intake.history.map(r => r.height)).toEqual([128, 131.5, 134.8, 138]);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await sprawdz(ZAPISANE);
  const okno = await otworzSpozycie(frame);
  await okno.body.getByRole('button', { name: 'Dodaj pomiar', exact: true }).click();
  const dodany = okno.wiersze.last();
  for (const [nr, klasa] of ['ageY', 'ageM', 'ht', 'wt'].entries()) await dodany.locator('.intake-' + klasa).fill(WARTOSCI[nr]);
  await dodany.locator('.intake-wt').blur();
  await zastosuj(okno.dialog);
  await sprawdz(Z_KOPIA);
  await usun();
  await sprawdz(ZAPISANE);
});

// Historia rysuje wpis o leczeniu przy pomiarze z miesiąca punktu. Gdy lekarz poprawił dzień tego pomiaru, wpis zostawał
// sam z napisem „Brak zapisanego pomiaru”. Starsze wpisy tej samej dawki mają się nadal chować, a inne wpisy zostać.
test('Historia: po korekcie dnia pomiaru wpis o leczeniu stoi przy tym pomiarze', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka(PACJENTKI[2]));
  await frame.evaluate(async patientId => {
    const dawka = { action: 'change', doseNum: 0.029, doseUnit: 'mg/kg/d' };
    for (const [title, linkedAgeMonths] of [['Starszy wpis tej dawki', 132], ['Wizyta miesiąc później', 133]])
      await window.VildaVault.savePatientNote({ patientId, title, body: 'Dane fikcyjne.', category: 'treatment', linkedAgeMonths, medication: dawka });
  }, id);
  await openPatientOverview(frame, id);
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  const lista = frame.locator('.vilda-patient-timeline-list');
  const akcje = lista.getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  const leczenie = lista.getByText('Leczenie rhGH', { exact: true });
  const uklad = () => lista.evaluate(el => el.innerText.split('\n').map(x => x.trim())
    .filter(x => /^(Leczenie rhGH|Brak zapisanego pomiaru|Starszy wpis tej dawki|Wizyta miesiąc później)$/.test(x) || /^\d+ lat/.test(x)));
  await expect(leczenie).toHaveCount(3);
  const reszta = ['10 lat 6 mies. · brak daty pomiaru', 'Leczenie rhGH', '10 lat · brak daty pomiaru', 'Leczenie rhGH'];
  expect(await uklad()).toEqual(['11 lat 6 mies. · 17-06-2026', 'Brak zapisanego pomiaru', 'Wizyta miesiąc później',
    '11 lat · brak daty pomiaru', 'Leczenie rhGH', ...reszta]);
  await akcje.locator('..').filter({ hasText: '134.8' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const dialog = frame.locator('.vilda-quick-measure-overlay');
  await dialog.locator('input[type=date]').fill('2026-01-15');
  await dialog.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(uklad, { timeout: 30_000 }).toEqual(['11 lat 6 mies. · 17-06-2026',
    '11 lat 1 mies. · 15-01-2026', 'Wizyta miesiąc później', 'Leczenie rhGH', ...reszta]);
});

// Wiersz historii ma sam wzrost, a masę zapisano tylko w punkcie GH. To jeden pomiar z masą punktu: w obliczeniach, na siatkach,
// w porównaniu wizyt i przy wierszu w „Danych i pomiarach”. Pole masy zostaje puste, a w Historii punkt ma swój wpis.
const BEZ_MASY = [
  { imie: 'Maja', opis: 'wiersze z identyfikatorem', wierszyPomiaru: 2, wiersze: WIERSZE.map(({ weight: _, ...r }) => r) },
  { imie: 'Nela', opis: 'dawne wiersze bez identyfikatora', wierszyPomiaru: 1, wiersze: WIERSZE.map(({ weight: _, uid: __, ...r }) => r) },
];
for (const osoba of BEZ_MASY) test('masa zapisana tylko w punkcie GH jest w Karcie, porównaniu wizyt i Analizie, a pomiar liczy się raz (' + osoba.opis + ')', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const dane = pacjentka({ imie: osoba.imie, gh: ostatni({ boneAge: 9.5 }) });
  dane.advanced.data.measurements = structuredClone(osoba.wiersze);
  const id = await zapisz(frame, dane);
  const karta = await frame.evaluate(async pid => {
    const payload = (await window.VildaVault.getPatient(pid)).snapshots[0].payload, events = await window.VildaVault.listPatientTimelineEvents(pid);
    return { tempo: window.VildaGrowthHistory.tempoMeasurements(payload).map(p => [p.ageMonths, p.height, p.boneAgeYears ?? null]),
      masy: events.clinicalMeasurements.filter(e => e.weight != null).map(e => [e.ageMonths, e.height, e.weight]).sort((a, b) => a[0] - b[0]) };
  }, id);
  expect(karta.tempo).toEqual([[120, 128, null], [126, 131.5, null], [132, 134.8, 9.5]]);
  expect(karta.masy).toEqual([[120, 128, 25], [126, 131.5, 26.5], [132, 134.8, 28], [138, 138, 29.5]]);

  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  const stan = async () => {
    const s = await stanAnalizy(frame);
    const masy = await frame.evaluate(() => window.VildaBoneAge.measurementsForReading(window.advancedGrowthData?.measurements || []).map(m => m.weight).sort((a, b) => a - b));
    return { tempo: s.tempo && Number(s.tempo.toFixed(6)), norma: s.norma, wiersze: s.wiersze, odczyt: s.odczyt, masy };
  };
  const oczekiwane = { tempo: 6.5, norma: NORMA_KOSTNA, odczyt: [[120, 128, null], [126, 131.5, null], [132, 134.8, 9.5]], masy: [25, 26.5, 28],
    wiersze: [[128, ''], [131.5, ''], [134.8, '']] };
  await expect.poll(stan, { timeout: 30_000 }).toEqual(oczekiwane);
  const dialog = await otworzDane(frame);
  await expect(dialog.locator('.vhome-growth-entry')).toHaveCount(3);
  await expect(dialog.locator('[data-growth-therapy-note]')).toHaveText([OPIS, ...['28', '26,5', '25'].map(m => `Masa z punktu leczenia GH: ${m} kg`)]);
  await expect(pole(dialog.locator('.vhome-growth-entry').first(), 3)).toHaveValue('');
  await dialog.locator('.vhome-dialog-cancel').click();
  await expect(dialog).toBeHidden();
  // Analiza wiersza historii (i wiersza punktu, gdy tabela go nie chowa) opisuje ten sam pomiar: pełny i z tempem.
  const opisy = await frame.evaluate(() => [...document.querySelectorAll('#advMeasurements .measure-row')].filter(r => r.querySelector('.adv-height').value === '134.8')
    .map(r => window.buildHistoricalPointAnalysis(r).text.split('\n').filter(x => /^(Waga|Tempo|Wiek kostny)/.test(x)).map(x => x.replace(/ — .*/, ''))));
  expect(opisy).toHaveLength(osoba.wierszyPomiaru);
  expect(opisy.at(-1)).toEqual(opisy[0]);
  expect(opisy[0].join('\n')).toMatch(/28,0 kg[\s\S]*6,6 cm\/rok[\s\S]*9,5 lat/);
  // Porównanie wizyt: ostatni pomiar ma masę z punktu GH.
  const porownanie = frame.locator('#vhomeVisitComparison');
  await porownanie.getByRole('button', { name: 'Ostatni pomiar', exact: true }).click();
  await expect(porownanie).toContainText(/\+1,5\s*kg/);
  await expect(porownanie).toContainText(/\+3,2\s*cm/);
  // Otwarcie niczego nie zmienia, a zapis zostawia wiersze bez masy.
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state), { timeout: 30_000 }).toBe('saved');
  await frame.locator('#weight').fill('29.6');
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready && window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
  const saved = await saveVisit(page, frame, id);
  const historia = saved.payload.advanced.data.measurements;
  expect(historia.filter(r => !r.ghId && !r.ghSync).map(r => [r.ageMonths, r.height, r.weight ?? null, r.boneAgeYears ?? null]))
    .toEqual([[120, 128, null, null], [126, 131.5, null, null], [132, 134.8, null, null]]);
  expect(saved.payload.ghTherapyPoints.map(x => [x.weight, x.boneAge ?? null])).toEqual([[25, null], [26.5, null], [28, 9.5]]);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(stan, { timeout: 30_000 }).toEqual(oczekiwane);
});

// Pozostałe odczyty Analizy: przyrost wieku kostnego w TW2, profil pokwitania, porównanie prognoz i analiza wiersza.
// Lista punktów ma pusty wpis (P-GH-PUNKTY-USZKODZONE), a „Dane i pomiary” mają się mimo niego otworzyć.
test('obliczenia i analiza wiersza czytają wiek kostny punktów GH, także przy pustym wpisie na ich liście', async ({ page }) => {
  const bledy = [];
  page.on('pageerror', e => bledy.push(String(e?.message || e)));
  const frame = await createFictionalAccount(page), kostne = [8.5, 9.1, 9.5];
  const gh = [null, ...GH.map((p, i) => ({ ...p, boneAge: kostne[i], measurementUid: WIERSZE[i].uid }))];
  await openPatientOverview(frame, await zapisz(frame, pacjentka({ imie: 'Lena', gh })));
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(async () => (await stanAnalizy(frame)).tempo, { timeout: 30_000 }).toBeCloseTo(6.5, 6);

  const dialog = await otworzDane(frame);
  await expect(dialog.locator('.vhome-growth-entry')).toHaveCount(3);
  await expect(dialog.locator('[data-growth-therapy-note]').filter({ hasText: 'Wiek kostny' })).toHaveText(kostne.map(String).reverse()
    .map(v => `Wiek kostny z punktu leczenia GH: ${v.replace('.', ',')} (lata)`));
  await dialog.locator('.vhome-dialog-cancel').click();
  await expect(dialog).toBeHidden();

  // Dzisiejszy wiek kostny 10,5 roku. Podsłuch argumentów prawdziwych funkcji; wyniki liczy aplikacja.
  const odczyty = await frame.evaluate(() => {
    const wynik = {}, lista = rows => rows.map(m => [m.ageMonths, m.boneAgeYears ?? null]);
    const podsluch = (obiekt, nazwa, zapisz) => {
      const prawdziwa = obiekt[nazwa];
      obiekt[nazwa] = function (arg) { const r = prawdziwa.apply(this, arguments); zapisz(arg, r); return r; };
      return () => { obiekt[nazwa] = prawdziwa; };
    };
    const cofnij = [
      podsluch(window, 'calculateTW2Prediction', a => { wynik.tw2 = a.boneAgeIncrementYearsPerYear; }),
      podsluch(window.VildaPubertyProfile, 'ocenProfil', (a, r) => { wynik.profil = [lista(a.historia), r.wskazniki.dBAdCA]; }),
      podsluch(window.VildaPredictionDrift, 'analyze', a => { wynik.prognozy = lista(a.measurements); }),
    ];
    const pole = document.getElementById('advBoneAge');
    pole.value = '10.5';
    pole.dispatchEvent(new Event('input', { bubbles: true }));
    window.calculateGrowthAdvanced();
    window.VildaPatientNarrativeUI.describeCurrent();
    cofnij.forEach(f => f());
    wynik.analizaWiersza = [...document.querySelectorAll('#advMeasurements .measure-row')].map(r =>
      window.buildHistoricalPointAnalysis(r).text.match(/Wiek kostny: ([\d,]+) lat/)?.[1] ?? null);
    return wynik;
  });
  const historia = WIERSZE.map((w, i) => [w.ageMonths, kostne[i]]);
  expect(odczyty.tw2).toBeCloseTo(1.4, 6); // (10,5 − 9,1) roku na 12 miesięcy
  expect(odczyty.profil).toEqual([historia, 2]); // (10,5 − 9,5) roku na 6 miesięcy
  expect(odczyty.prognozy).toEqual(historia);
  expect(odczyty.analizaWiersza).toEqual(['8,5', '9,1', '9,5']);
  expect(bledy).toEqual([]);
});

test('DocPro po „Odtwórz zapis” i po F5: te same pomiary, tempo i wiek kostny co w Gabinecie', async ({ page }) => {
  await createFictionalAccount(page);
  const id = await zapisz(page, pacjentka(PACJENTKI[0])), kontrola = await zapisz(page, pacjentka(PACJENTKI[3]));
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  const potwierdz = page.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  const sprawdz = kostny => expect.poll(async () => {
    const { tempo, norma, basis, wiersze, odczyt, zapis } = await stanAnalizy(page);
    return { tempo: tempo && Number(tempo.toFixed(6)), norma: basis === 'boneAge' ? norma : basis, wiersze, odczyt, zapis };
  }, { timeout: 30_000 }).toEqual({ tempo: 6.5, norma: kostny ? NORMA_KOSTNA : 'generic', wiersze: [[128, ''], [131.5, ''], [134.8, '']],
    odczyt: [[120, 128, null], [126, 131.5, null], [132, 134.8, kostny]], zapis: [null, null, null] });
  await loadPatient(page, id, 'restore');
  await sprawdz(9.5);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await sprawdz(9.5);
  // Wiek kostny punktu nie przechodzi na następną osobę.
  await loadPatient(page, kontrola, 'restore');
  await sprawdz(null);
});
