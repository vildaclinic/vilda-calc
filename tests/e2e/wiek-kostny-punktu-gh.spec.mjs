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

function pacjentka({ imie, gh }) {
  const r = fictionalPatient({ firstName: imie, sex: 'F', age: 11, height: 138.0, weight: 29.5 });
  r.name = 'Testowa ' + imie;
  Object.assign(r.user, { lastName: 'Testowa', firstName: imie, ageMonths: 6, dobISO: '2014-12-10', measuredAtISO: '2026-06-17' });
  Object.assign(r.advanced.data, { name: r.name, currentAgeMonths: 138, currentHeight: 138.0, currentWeight: 29.5, measurements: structuredClone(WIERSZE) });
  r.advanced.name = r.name;
  // Zapis bez „ostatniego znanego” wieku kostnego: norma tempa może go wziąć tylko z pomiarów.
  r.advanced.boneAgeContext = { version: 1, current: null, last: null };
  r.advanced.data.boneAgeContext = { version: 1, current: null, last: null };
  r.ghTherapyPoints = structuredClone(gh);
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

// Analiza i DocPro: wynik tempa, wiersze pomiarów (wzrost, punkt GH, pole wieku kostnego), odczyt i dane do zapisu.
const stanAnalizy = frame => frame.evaluate(() => {
  const a = window.advancedGrowthData || {}, read = window.VildaBoneAge.measurementsForReading;
  const lista = rows => rows.map(m => [m.ageMonths, m.height, m.boneAgeYears ?? null]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return {
    tempo: a.tempo?.cmPerYear ?? null, basis: a.tempo?.basis ?? null, norma: a.tempo?.normLabel ?? null,
    wiersze: [...document.querySelectorAll('#advMeasurements .measure-row')].filter(r => r.querySelector('.adv-height').value).map(r =>
      [Number(r.querySelector('.adv-height').value), r.getAttribute('data-gh-id'), r.querySelector('.adv-bone-age').value]).sort((x, y) => x[0] - y[0]),
    odczyt: lista(read(a.measurements || [])), zapis: JSON.parse(JSON.stringify(a.measurements || [])).map(m => m.boneAgeYears ?? null),
  };
});
const otworzDane = async frame => {
  await frame.locator('#vhomeGrowthExpand').click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  return dialog;
};
const OPIS = 'Wiek kostny z punktu leczenia GH: 9,5 (lata)';
const pole = (wpis, nr) => wpis.locator(`[data-growth-history-field="${nr}"]`);

async function sprawdzAnalize(frame, id, { kostny }) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(async () => (await stanAnalizy(frame)).tempo, { timeout: 30_000 }).toBeCloseTo(6.5, 6);
  const s = await stanAnalizy(frame);
  expect(s.wiersze).toEqual([[128, null, ''], [131.5, null, ''], [134.8, null, '']]);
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

// Poprawiony wiersz. Dawny punkt łączą z wierszem tylko wymiary, więc po zmianie wzrostu punkt od razu wraca jako osobny
// pomiar ze swoim wiekiem kostnym. Punkt z identyfikatorem wiersza to ten sam pomiar także po poprawce; bez tego Analiza
// miała dwa pomiary z jednym identyfikatorem i po ponownym otwarciu wizyty traciła całe tempo.
for (const { osoba, oczekiwane } of [
  { osoba: PACJENTKI[0], oczekiwane: { wiersze: [[134.8, 'fikc-3', '9.5'], [135.6, null, '']], odczyt: [[132, 134.8, 9.5], [132, 135.6, null]] } },
  { osoba: PACJENTKI[2], oczekiwane: { wiersze: [[135.6, null, '']], odczyt: [[132, 135.6, 9.5]] } },
]) test('wzrost poprawiony w „Dane i pomiary”: Analiza od razu, po zapisie i po F5 jak Karta (' + osoba.opis + ')', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, pacjentka(osoba));
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  const sprawdz = async () => {
    await expect.poll(async () => {
      const s = await stanAnalizy(frame);
      return { wiersze: s.wiersze.slice(2), odczyt: s.odczyt.slice(2), tempo: s.tempo && Number(s.tempo.toFixed(6)), norma: s.norma };
    }, { timeout: 30_000 }).toEqual({ ...oczekiwane, tempo: 6.5, norma: NORMA_KOSTNA });
  };
  const dialog = await otworzDane(frame), wpis = dialog.locator('.vhome-growth-entry').first();
  await pole(wpis, 2).fill('135.6');
  await expect(wpis.getByText(OPIS, { exact: true })).toBeVisible({ visible: osoba.imie === 'Ela' });
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await sprawdz();

  const saved = await saveVisit(page, frame, id);
  const tempo = await frame.evaluate(p => window.VildaGrowthHistory.tempoMeasurements(p).map(m => [m.ageMonths, m.height, m.boneAgeYears ?? null])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]), saved.payload);
  expect(tempo.slice(2)).toEqual(oczekiwane.odczyt);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await sprawdz();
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
  }, { timeout: 30_000 }).toEqual({ tempo: 6.5, norma: kostny ? NORMA_KOSTNA : 'generic', wiersze: [[128, null, ''], [131.5, null, ''], [134.8, null, '']],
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
