import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it} from 'vitest';
import {badanie, formularz, kontekst, kopia, punkt, wiersz} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {funkcjaZ} from '../support/silnik-bmi.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT, koniec wizyty: następną wizytę zaczyna się z Gabinetu albo z „Zapisz wizytę” na ekranie głównym
// („szybka ścieżka”). Obie zamykają poprzednią wizytę tak samo, także gdy zapisany wiek badania jest późniejszy niż wiek
// wizyty (wiek poprawiony po wpisaniu wyniku) i gdy wizyta nie ma wzrostu i masy. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const ID = nr => `${nr}2111111-2222-4333-8444-555555555555`;
const wiek = m => ({age: Math.floor(m / 12), ageMonths: m % 12, height: 100 + m / 4, weight: 29.5});
const wizyta = nr => ({version: 1, visitId: ID(nr), patientId: null, clinicalDateISO: `2026-0${nr}-17`, createdAtISO: `2026-0${nr}-17T08:00:00.000Z`, origin: 'explicit'});
const zapis = (m, boneAgeContext, wiersze = [], user = {}, punkty = []) => ({name: 'Testowa Kostka', visit: wizyta(1), user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', ...wiek(m), ...user},
  advanced: {boneAgeYears: boneAgeContext.current?.years ?? null, boneAgeContext, data: {boneAgeContext: kopia(boneAgeContext), measurements: wiersze}}, ghTherapyPoints: punkty});

// Karta zaraz po otwarciu następnej wizyty w wieku `m`. `lata`: wiek kostny wpisany w jej polu.
function gabinet(poprzednia, m, nr, lata) {
  const p = kopia(poprzednia), {age, ageMonths, height, weight} = wiek(m);
  const h = formularz({pola: {age, ageMonths, height, weight, advBoneAge: ''}, punkty: kopia(p.ghTherapyPoints)});
  h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-visit-' + ID(nr);
  h.kosc.load(kopia(p));
  h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(p);
  h.tabela(...p.advanced.data.measurements);
  if (lata != null) h.wpisz('advBoneAge', lata);
  Object.assign(p.user, wiek(m));
  p.visit = wizyta(nr);
  h.kosc.applyToAdvanced(p.advanced, m);
  return p;
}
const PRZEJMIJ = funkcjaZ(readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8'), 'retainPatientFacts');
function szybka(poprzednia, m, nr, lata) {
  const {win} = formularz(), current = lata == null ? null : badanie(lata, m), ctx = kontekst(current);
  const p = {name: 'Testowa Kostka', visit: wizyta(nr), user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', ...wiek(m)}, ghTherapyPoints: [],
    advanced: {boneAgeYears: lata ?? null, boneAgeContext: ctx, data: {boneAgeContext: kopia(ctx), measurements: []}}};
  new Function('w', `return ${PRZEJMIJ}`)(win)(p, kopia(poprzednia));
  return kopia(p);
}
const DROGI = [['Gabinet', gabinet], ['„Zapisz wizytę” na ekranie głównym', szybka]];
const T = formularz().win.VildaTempoWzrastania;
const krotko = b => b && [b.lata, b.atAgeMonths, !!b.przyjete];
const stan = p => { const r = T.badaniaZapisu(p); return [krotko(r.badanie), r.niepewne ? 'spór' : null, r.bezCzasu]; };

describe.each(DROGI)('następna wizyta: %s', (_nazwa, nastepna) => {
  // Wiek dziecka wpisany pomyłkowo jako 12 l. 6 mies., wynik wpisany, wiek poprawiony na 11 l. 6 mies.
  it('wiek poprawiony po wpisaniu wyniku: badanie nie wraca na późniejszej wizycie, gdy jest już nowszy wynik', () => {
    const v2 = nastepna(zapis(138, kontekst(badanie(9.5, 150))), 141, 2, 10);
    expect(stan(v2)).toEqual([[10, 141, false], null, null]);
    for (const [m, nr] of [[144, 3], [150, 3], [156, 3]]) expect([m, ...stan(nastepna(v2, m, nr))]).toEqual([m, [10, 141, false], null, null]);
  });

  it.each([
    ['wiersze 9 i 8,5', [wiersz(114, 9), wiersz(130, 8.5)], [9, 138, true]],
    ['wiersze 8 i 8,5', [wiersz(114, 8), wiersz(130, 8.5)], [9, 138, true]],
    ['wiersze 9 i 9', [wiersz(114, 9), wiersz(130, 9)], [9, 114, true]],
  ])('wizyta bez wzrostu i masy z dawną wartością w polu, wcześniej %s', (_opis, wiersze, wynik) => {
    const v1 = zapis(138, kontekst(dawna(9, 138)), wiersze, {height: null, weight: null});
    expect(stan(v1)).toEqual([wynik, null, null]);
    const v2 = nastepna(v1, 144, 2);
    expect(stan(v2)).toEqual([wynik, null, null]);
    expect(stan(nastepna(v2, 147, 3))).toEqual([wynik, null, null]);
  });
});

it('obie drogi zapisują ten sam wiek kostny karty', () => {
  const RZEDY = [wiersz(114, 9), wiersz(130, 8.5)];
  for (const [ctx, wiersze, user] of [
    [kontekst(badanie(9.5, 150)), [], {}], [kontekst(badanie(9.5, 138)), RZEDY, {}], [kontekst(dawna(9, 138)), RZEDY, {}], [kontekst(dawna(9, 138)), [wiersz(114, 9)], {}],
    [kontekst(dawna(9, 138)), RZEDY, {height: null, weight: null}], [kontekst(null, dawna(9, 134)), [], {}], [kontekst(dawna(9, 138), badanie(8, 134)), [], {}], [kontekst(), RZEDY, {}],
  ]) {
    const v1 = zapis(138, ctx, wiersze, user);
    expect(szybka(v1, 144, 2).advanced.boneAgeContext).toEqual(gabinet(v1, 144, 2).advanced.boneAgeContext);
  }
});

it('wskazane badanie na liście bez pierwszego pomiaru: odczyt działa, a wskazany pomiar zostaje badaniem', () => {
  const spis = [{years: 9, atAgeMonths: 138, named: [{uid: 'm-120', atAgeMonths: 120, przyjete: true}], copies: [{uid: 'm-120', atAgeMonths: 120}, {uid: 'm-132', atAgeMonths: 132}]}];
  for (const first of [undefined, []]) {
    const p = zapis(140, {...kontekst(null, dawna(9, 138)), undated: [{...spis[0], ...(first && {first})}]}, [wiersz(120, 9), wiersz(132, 9)]);
    expect(stan(p)).toEqual([[9, 120, true], null, null]);
  }
});

describe('wynik poprawiony w punkcie leczenia GH', () => {
  // Punkt bez identyfikatora pomiaru, zapisany przez starszą wersję. Okno punktu wpisuje jego wiek kostny także w wierszu.
  it.each([['z identyfikatorem pomiaru', 'm-108'], ['bez identyfikatora pomiaru', undefined]])('%s: po usunięciu punktu wynik zostaje przy swoim pomiarze', async (_nazwa, measurementUid) => {
    const d = await urzadzenie({krypto: false}), D = d.win.document;
    d.win.VildaGrowthMode = {pro: () => true, free: () => false, pending: () => false};
    for (const nazwa of ['getElementById', 'querySelector']) D[nazwa] ||= () => null;
    D.querySelectorAll ||= () => [];
    ['vilda_tempo_wzrastania.js', 'vilda_bone_age.js', 'vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js', 'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js',
      'vilda_gh_punkt_z_wiersza.js', 'vilda_data_import_export.js', 'vilda_gh_punkty_karta.js'].forEach(plik => loadBrowserScript(plik, d.win));
    const M = d.win.VildaGhPunktyKarta.model, staly = {dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7};
    const {patientId} = await d.v.savePatient(zapis(138, kontekst(dawna(9.5, 138)), [wiersz(108, 8), wiersz(122, 9.5), wiersz(132, 9.5)], {},
      [punkt('p-0', 96, null, {...staly, type: 'start'}), punkt('q', 108, 8, {...staly, ...(measurementUid && {measurementUid})})]), {dedup: false});
    const popraw = async zmiana => {
      const [row, ...reszta] = await d.v.getPatientVisits(patientId), przed = row.payload.ghTherapyPoints, p = przed.find(x => x.id === 'q');
      const r = M.zbudujPoprawke(row, patientId, {id: 'q', odcisk: M.odciskPunktu(p), ...zmiana(p, przed)}, {przed, wizyty: [row, ...reszta]});
      expect(r.ok, r.komunikat).toBe(true);
      await d.v.updateSnapshotPayload(patientId, row.snapshotId, r.payload, {expectedVisit: {patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
        contentDigest: await d.v.visitContentDigest(row.payload), isCurrent: () => true}});
      return stan((await d.v.getPatient(patientId)).snapshots[0].payload);
    };
    const poPoprawce = await popraw((p, przed) => { const wybor = M.domyslneEdycji(p, przed); return {rodzaj: 'edycja', pomiar: M.pomiarZPol({...wybor, wiekKostny: '9,5'}), wybor}; });
    // Liczba wpisana przy pomiarze 108 mies. jest jego badaniem, tak jak po „Edytuj” w Historii.
    expect(poPoprawce).toEqual([[9.5, 108, false], null, null]);
    expect(await popraw(() => ({rodzaj: 'usuniecie'}))).toEqual([[9.5, 108, false], null, null]);
    const {advanced: {boneAgeContext, data: {measurements}}} = (await d.v.getPatient(patientId)).snapshots[0].payload;
    expect(measurements.map(r => [r.ageMonths, r.boneAgeYears])).toEqual([[108, 9.5], [122, 9.5], [132, 9.5]]);
    expect(boneAgeContext.undated[0].named).toContainEqual(expect.objectContaining({uid: 'm-108', atAgeMonths: 108}));
  });
});
