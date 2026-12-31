import { expect, test } from '../support/test-czas.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { planPoOdswiezeniu, ustawPlan } from '../support/zmiana-planu-okno.mjs';

// P-FREE-PO-PRO. Konto Free zapisuje nową wizytę i poprawkę wizyty pacjenta, którego kartę zapisano na PRO.
// Po powrocie na PRO pomiary, leczenie i dziennik z PRO są takie jak przed zmianą planu. Dane fikcyjne.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce' });

const OSOBY = {
  dziecko: { dane: { age: 13, height: 158, weight: 46 }, pro: { height: '160', weight: '48' }, nowa: { height: '161', weight: '49.5' }, poprawka: '49' },
  'dorosły': { dane: { age: 40, height: 170, weight: 70 }, pro: { height: '170', weight: '72' }, nowa: { height: '170', weight: '71' }, poprawka: '73' },
};
function karta(dane) {
  const pacjent = fictionalPatient(dane);
  pacjent.advanced.data.measurements[3].boneAgeYears = 11;
  return { ...pacjent,
    ghTherapyPoints: [{ id: 'gh-fikcyjny', ageYears: 12, ageMonths: 6, height: 155, weight: 42, boneAge: 11.5, dateISO: '2025-12-17' }],
    obesityTherapyPoints: [{ id: 'otylosc-fikcyjna', dateISO: '2026-05-01', weight: 47 }],
    removedMeasurements: [{ uid: 'm-usuniety', ageMonths: 100, height: 130, weight: 28, step: 1 }] };
}
// Pełny zapis z sejfu, z dziennikiem, którego nie oddaje zwykły odczyt karty.
const sejf = (strona, id) => strona.evaluate(async id => (await window.VildaVault.exportSyncPayload()).patients
  .find(item => item.patientId === id).snapshots, id);
const wizyta = (zapisy, visitId) => zapisy.filter(item => item.payload.visit.visitId === visitId);
async function wpisz(strona, pola) {
  for (const [id, wartosc] of Object.entries(pola)) { await strona.locator(`#${id}`).fill(wartosc); await strona.locator(`#${id}`).blur(); }
  await strona.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
    window.VildaSaveStatusIndicator.getState() !== 'saved');
}
async function zapisz(strona) {
  const wynik = await strona.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt({ source: 'e2e' }));
  expect(wynik).toMatchObject({ saved: true, referenceVerified: true });
}
// Po kilku godzinach konto otwiera się ponownie po zalogowaniu, już w podanym planie.
async function odswiez(page, plan, chwila) {
  await page.clock.setSystemTime(new Date(chwila));
  await planPoOdswiezeniu(page, plan);
  await page.reload({ waitUntil: 'load' });
  await signIn(page);
  const strona = await shellFrame(page);
  // Bez ustalonego planu odtwarzanie sesji czeka, więc plan ustala także ta ramka.
  await ustawPlan(plan, page, strona);
  await readyForPatient(strona, { pro: plan === 'pro' });
  await expect.poll(() => strona.evaluate(nazwa => window.VildaGrowthMode[nazwa](), plan)).toBe(true);
  return strona;
}
// Pomiary PRO z najnowszego zapisu oraz to, co ma tylko PRO albo czego Free nie zmienia.
const zPro = payload => ({ pomiary: payload.advanced.data.measurements, gh: payload.ghTherapyPoints, otylosc: payload.obesityTherapyPoints,
  usuniete: payload.removedMeasurements, kostny: payload.advanced.boneAgeContext, rodzice: [payload.advanced.motherHeight, payload.advanced.fatherHeight] });
const punkt = row => [row.ageMonths, row.height, row.weight];

for (const [kto, osoba] of Object.entries(OSOBY)) {
  test(`${kto}: PRO → Free (poprawka, nowa wizyta) → PRO`, async ({ page }) => {
    test.setTimeout(300_000);
    page.on('dialog', okno => okno.accept());
    const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, pro: true, waitForAccountReadyBeforeReload: true },
      { a: karta(osoba.dane), b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
    await loadPatient(frame, id, 'new');
    await wpisz(frame, osoba.pro);
    await zapisz(frame);
    const pro = await sejf(frame, id), ostatnia = pro[1].payload;
    expect(pro).toHaveLength(2);
    expect(ostatnia._visitCorrection.growth).toEqual({ version: 1, originals: [] });
    expect(ostatnia.advanced.data.measurements).toHaveLength(5);

    let strona = await odswiez(page, 'free', '2026-12-21T19:00:00Z');
    await loadPatient(strona, id, 'restore');
    await wpisz(strona, { weight: osoba.poprawka });
    await zapisz(strona);
    const poprawione = await sejf(strona, id), poprawka = poprawione[2].payload;
    // Wersje z PRO zostają bez zmian. Poprawka to nowa wersja tej samej wizyty.
    expect(poprawione.slice(0, 2)).toEqual(pro);
    expect(poprawione).toHaveLength(3);
    expect(poprawka.visit).toEqual(ostatnia.visit);
    expect(poprawka.user).toEqual({ ...ostatnia.user, weight: Number(osoba.poprawka) });
    expect(zPro(poprawka)).toEqual(zPro(ostatnia));

    strona = await odswiez(page, 'free', '2027-03-22T12:00:00Z');
    await loadPatient(strona, id, 'new', { keepsHeight: kto === 'dorosły' });
    await wpisz(strona, osoba.nowa);
    await zapisz(strona);
    const free = await sejf(strona, id), nowa = free[3].payload;
    expect(free.slice(0, 3)).toEqual(poprawione);
    expect(free).toHaveLength(4);
    expect(nowa.visit).toMatchObject({ clinicalDateISO: '2027-03-22' });
    expect(nowa.user).toMatchObject({ height: Number(osoba.nowa.height), weight: Number(osoba.nowa.weight), measuredAtISO: '2027-03-22' });
    expect(zPro(nowa)).toEqual(zPro(ostatnia));
    // Pomiar z poprzedniej wizyty trafia tylko do tabeli Free.
    const poprzedni = [osoba.dane.age * 12 + 6, Number(osoba.pro.height), Number(osoba.poprawka)];
    expect(nowa.growthBasic.data.measurements.map(punkt)).toEqual([poprzedni]);

    strona = await odswiez(page, 'pro', '2027-03-23T12:00:00Z');
    expect(await sejf(strona, id)).toEqual(free);
    // Pomiar z Free nie przechodzi sam: PRO pyta o ten jeden. Po zgodzie jest w tabeli raz, obok pomiarów z PRO.
    const [pytania, po] = await strona.evaluate(async id => {
      const isCurrent = () => true, { ref, items } = await window.VildaVault.getGrowthReview(id, null, { isCurrent });
      await window.VildaVault.resolveGrowthHistory(id, ref, items.map(() => ({ action: 'import', target: null })), { isCurrent });
      return [items, (await window.VildaVault.getPatient(id)).snapshots[0].payload];
    }, id);
    expect(pytania.map(item => [punkt(item.source), item.candidates])).toEqual([[poprzedni, []]]);
    expect(po.growthHistoryReviewRequired).toBeUndefined();
    expect(po.advanced.data.measurements.map(punkt)).toEqual([...ostatnia.advanced.data.measurements.map(punkt), poprzedni]);
    expect((await sejf(strona, id)).slice(0, 3)).toEqual(free.slice(0, 3));
  });
}
