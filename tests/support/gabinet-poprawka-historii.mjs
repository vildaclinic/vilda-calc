// K13: poprawka i usunięcie wiersza „Wzrastania” w oknie Gabinetu a kopia tego pomiaru w „Szacowanym spożyciu energii”.
// Zwykła wizyta zapisuje obie historie: wiersze 7;0, 9;0, 10;0 i 12;0 bez identyfikatora, a pomiar poprzedniej wizyty
// (13;5) z identyfikatorem i dniem tylko we „Wzrastaniu”. Następna wizyta wczytuje je jako niepowiązane. Osoby fikcyjne.
import { expect } from './test-czas.mjs';
import { openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from './gabinet-gh-wzrost.mjs';
import { HEADER, encounter, newVisit, point, quiet, setup } from './gh-punkty-karta-r3.mjs';

export const CHWILA = '2026-12-03T10:00:00Z';
export const LINIA = 'Poprawka obejmie też ten pomiar w historii pomiarów (Spożycie, wykresy).';
export const PUNKTY = [point('fikc-k13-1', 'start', 8, 0, 26, 130, 0.8), point('fikc-k13-2', 'continue', 8, 6, 28, 132.5, 0.85)];

export async function zakoncz(frame, id) {
  await expect.poll(async () => {
    const s = await encounter(frame, id);
    if (s.mode === 'browse' && !s.busy) return 'browse';
    if (!s.busy) await frame.locator(HEADER).getByRole('button', { name: /^(Zapisz zmiany|Zakończ wizytę)$/ }).click();
    return s.mode;
  }, { timeout: 60_000, intervals: [2_000] }).toBe('browse');
  await quiet(frame, id);
}

export async function edytujWizyte(frame, id, visitId) {
  await openVisitAnalysis(frame, 'restore');
  await quiet(frame, id);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'edit', visitId });
}

// Druga wizyta otwarta z historią zapisaną przez pierwszą. zapis — dodatkowe wiersze „Spożycia” w pierwszej wizycie,
// obie — pomiary dopisane do obu historii (bez identyfikatora, jak starsze wpisy), wzrastanie — tylko do „Wzrastania”.
// edycja — zamiast drugiej wizyty „Edytuj wizytę” pierwszej: te same dwie historie, też niepowiązane.
// bezSpozycia — pierwsza wizyta zapisana bez historii „Spożycia”; druga wizyta tworzy ją z „Wzrastania”.
// bezPierwszej — zamiast pierwszej wizyty sam zapis wyjściowy pacjenta (13;0, 158 cm, 46 kg), ostatni przed drugą wizytą.
export async function drugaWizyta(page, { shell = false, zapis = null, obie = [], wzrastanie = [], edycja = false, bezSpozycia = false, bezPierwszej = false, punkty = PUNKTY, firstName = 'Poprawka-Historii' } = {}) {
  const scena = await setup(page, { points: punkty, firstName, shell });
  const { frame, id } = scena;
  const pierwsza = bezPierwszej ? null : await newVisit(frame, id);
  if (pierwsza) await zakoncz(frame, id);
  if (zapis || obie.length || wzrastanie.length || bezSpozycia) {
    await frame.evaluate(async ({ patientId, wiersze, obie, wzrastanie, bezSpozycia }) => {
      const rows = await window.VildaVault.getPatientVisits(patientId);
      const row = window.VildaHomeVisitComparisonModel.latest(patientId, rows), payload = structuredClone(row.payload);
      if (bezSpozycia) delete payload.intake; else payload.intake.history.push(...wiersze, ...obie);
      payload.advanced.data.measurements.push(...obie, ...wzrastanie);
      await window.VildaVault.updateSnapshotPayload(patientId, row.snapshotId, payload,
        { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
          contentDigest: await window.VildaVault.visitContentDigest(row.payload), isCurrent: () => true } });
    }, { patientId: id, wiersze: zapis || [], obie, wzrastanie, bezSpozycia });
  }
  if (edycja) {
    await edytujWizyte(frame, id, pierwsza);
    return { ...scena, pierwsza, druga: pierwsza };
  }
  const druga = await newVisit(frame, id, '160.6', '47.8');
  return { ...scena, pierwsza, druga };
}

export async function analiza(frame) {
  const karta = frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true });
  await expect(karta).toBeVisible();
  if (await karta.getAttribute('aria-selected') !== 'true') await karta.click();
  await expect(karta).toHaveAttribute('aria-selected', 'true');
}
export async function oknoPomiarow(frame) {
  await analiza(frame);
  return otworzPomiaryWzrostu(frame);
}

// Jedyny edytowalny wiersz okna w podanym wieku: pola 0 lata, 1 miesiące, 2 wzrost, 3 masa, 4 wiek kostny; linia i „×”.
export async function wiersz(dialog, lata, miesiace) {
  const indeksy = await dialog.locator('[data-growth-source-index]').evaluateAll((rows, [l, m]) => rows.filter(row => {
    const pole = i => row.querySelector(`[data-growth-history-field="${i}"]`);
    return pole(0)?.value === l && pole(1)?.value === m && !pole(3).disabled;
  }).map(row => row.dataset.growthSourceIndex), [String(lata), String(miesiace)]);
  expect(indeksy).toHaveLength(1);
  const row = dialog.locator(`[data-growth-source-index="${indeksy[0]}"]`), key = await row.getAttribute('data-growth-row');
  return { indeks: Number(indeksy[0]), pole: i => row.locator(`[data-growth-history-field="${i}"]`),
    linia: dialog.locator(`[data-growth-row-tools="${key}"] .vhome-growth-copy-note`), usun: row.locator('.vhome-growth-remove') };
}

export async function zastosuj(frame, dialog) {
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}

// Pomiary w miesiącu wieku: wiersze tabel („Wzrastanie”, „Spożycie”) i historia kalkulatora spożycia.
export const pomiaryW = (frame, miesiac) => frame.evaluate(m => {
  const wiersze = (rows, [lata, mies, wzrost, masa]) => Array.from(document.querySelectorAll(rows)).map(row => ({
    m: Number(row.querySelector(lata).value) * 12 + Number(row.querySelector(mies).value || 0),
    h: Number(row.querySelector(wzrost).value), w: Number(row.querySelector(masa).value), row }))
    .filter(x => x.m === m && x.row.dataset.locked !== 'true')
    .map(({ h, w, row }) => ({ h, w, uid: row.dataset.measurementUid || '', dzien: row.dataset.measurementDate || '', gh: row.dataset.ghId || '' }));
  const krotko = r => ({ h: r.height, w: r.weight, uid: r.uid || '', dzien: r.dateISO || '', gh: r.ghId || '' });
  return { wzrastanie: wiersze('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight']),
    spozycie: wiersze('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt']),
    kalkulator: (window.intakeHistory || []).filter(r => Math.round(r.ageMonths) === m).map(krotko) };
}, miesiac);

// Zapisana wizyta: pomiary w miesiącu wieku w obu historiach i punkty leczenia.
export const zapisW = (frame, id, visitId, miesiac) => frame.evaluate(async ({ id, visitId, m }) => {
  const row = (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId);
  const lista = rows => (rows || []).filter(r => Math.round(r.ageMonths ?? r.ageYears * 12) === m)
    .map(r => ({ h: r.height, w: r.weight, uid: r.uid || '', gh: r.ghId || '' }));
  return { wzrastanie: lista(row.payload.advanced?.data?.measurements), spozycie: lista(row.payload.intake?.history) };
}, { id, visitId, m: miesiac });
