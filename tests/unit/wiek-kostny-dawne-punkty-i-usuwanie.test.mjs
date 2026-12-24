import {randomUUID} from 'node:crypto';
import {afterEach, describe, expect, it} from 'vitest';
import {badanie, formularz, kontekst, kopia, punkt, wiersz} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT: dawna wartość bez daty należy do pierwszego pomiaru z tą liczbą, przy pozostałych to kopia. Dawny punkt
// leczenia GH bez identyfikatora pomiaru łączy z jego pomiarem tylko wiek i wymiary, dlatego spis kopii zna go po numerze.
// „Usuń pomiar” zabiera badanie razem z pomiarem: ani wskazanie lekarza, ani skasowana liczba nie przechodzą na następny pomiar.
// Prawdziwy sejf, prawdziwy formularz następnej wizyty i prawdziwa poprawka punktu w Karcie. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const VID = '11111111-2222-4333-8444-555555555555', WIZYTA = 'm-visit-' + VID, DZIEN = '2025-12-17';
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const pelny = (id, miesiac, lata, inne) => punkt(id, miesiac, lata, {dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP',
  igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7, ...inne});
const zPunktem = (miesiac, inne) => [pelny('p-0', 96, null, {type: 'start'}), pelny('g', miesiac, 9, inne)];
const wiek = miesiac => ({age: Math.floor(miesiac / 12), ageMonths: miesiac % 12});
const wizyta = (visitId, clinicalDateISO) => ({version: 1, visitId, patientId: null, clinicalDateISO, createdAtISO: new Date().toISOString(), origin: 'explicit'});

// Co pokazuje karta: badanie, pomiary z samą kopią, liczba bez czasu i wieki kostne w Historii.
const przyjete = (miesiac, kopie, historia = [[miesiac, 9]]) => ({badanie: [9, miesiac, 'data przyjęta'], kopie, bezCzasu: null, historia});
const zData = (lata, miesiac, kopie, historia) => ({badanie: [lata, miesiac, 'z datą'], kopie, bezCzasu: null, historia});
const NIC = {badanie: null, kopie: [], bezCzasu: null, historia: []};
const skrot = r => ({badanie: r.badanie && [r.badanie.lata, r.badanie.atAgeMonths, r.badanie.przyjete ? 'data przyjęta' : 'z datą'],
  kopie: r.przepisane.map(x => x.ageMonths).sort((a, b) => a - b), bezCzasu: r.bezCzasu});

// Dziewczynka z wizytą w wieku 11 l. 6 mies. (138 mies.).
async function karta(rows, zapisany, ghTherapyPoints = []) {
  const d = await urzadzenie({krypto: false}), ctx = {...kontekst(), ...zapisany};
  d.win.VildaGrowthMode = {pro: () => true, free: () => false, pending: () => false};
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  const {patientId} = await d.v.savePatient({name: 'Testowa Kostka', visit: wizyta(VID, '2026-06-17'),
    user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', ...wiek(138), height: 138, weight: 29.5}, intake: {history: []}, ghTherapyPoints,
    advanced: {boneAgeYears: ctx.current?.years ?? null, boneAgeContext: ctx, data: {boneAgeContext: kopia(ctx), measurements: rows}}}, {dedup: false});
  const wiersze = () => d.v.getPatientVisits(patientId), glowa = async () => (await d.v.getPatient(patientId)).snapshots[0].payload;
  const pomiary = async () => (await d.v.listPatientTimelineEvents(patientId)).filter(e => e.type === 'measurement');
  // Pomiar według identyfikatora, a wiersz bez identyfikatora według wieku.
  const wpis = async uid => (await pomiary()).find(e => e.rowRef && (typeof uid === 'number' ? e.ageMonths : e.uid) === uid);
  // „Edytuj wizytę” i poprawka punktu w Karcie: zapis w miejscu.
  const zapiszPoprawke = async (row, payload) => d.v.updateSnapshotPayload(patientId, row.snapshotId, payload, {expectedVisit: {patientId, snapshotId: row.snapshotId,
    visitId: row.visitId, revision: row.rev, contentDigest: await d.v.visitContentDigest(row.payload), isCurrent: () => true}});
  const otworz = (p, user, uid, opcje) => {
    const {age, ageMonths, height, weight} = user, h = formularz({pola: {age, ageMonths, height, weight, advBoneAge: ''}, punkty: kopia(p.ghTherapyPoints)});
    h.win.VildaDataImportExport.currentMeasurementUid = () => uid;
    h.kosc.load(kopia(p), opcje);
    return h;
  };
  const doPoprawy = p => { const h = otworz(p, p.user, p.user.measurementUid || 'm-visit-' + p.visit.visitId, {restore: true}); h.tabela(...p.advanced.data.measurements); return h; };
  const k = {
    glowa,
    odczyt: async () => d.win.VildaTempoWzrastania.badaniaZapisu(await glowa()),
    // Karta i ta sama wizyta otwarta w formularzu mówią to samo.
    stan: async () => {
      const wKarcie = skrot(await k.odczyt()), h = doPoprawy(await glowa());
      expect(skrot(h.kosc.study())).toEqual(wKarcie);
      if (!wKarcie.badanie && !wKarcie.bezCzasu) expect(h.napis()).toBe('');
      return {...wKarcie, historia: (await pomiary()).filter(e => e.boneAgeYears != null).map(e => [e.ageMonths, e.boneAgeYears])};
    },
    popraw: async (uid, zmiany) => { const e = await wpis(uid); await d.v.updateMeasurementRow(patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiany}); },
    usun: async uid => d.v.deleteMeasurementRow(patientId, (await wpis(uid)).rowRef),
    edytujWizyte: async zmiana => {
      const row = (await wiersze())[0], p = kopia(row.payload), h = doPoprawy(p);
      zmiana(h);
      h.kosc.applyToAdvanced(p.advanced, p.user.age * 12 + p.user.ageMonths);
      await zapiszPoprawke(row, p);
    },
    // Następna wizyta z formularza Gabinetu; `lata` to wiek kostny wpisany w jej polu. Zwraca identyfikator jej pomiaru.
    nastepna: async (miesiac = 144, lata) => {
      const p = kopia((await wiersze())[0].payload), id = randomUUID(), user = {...wiek(miesiac), height: 100 + miesiac / 4, weight: 31};
      const h = otworz(p, user, 'm-visit-' + id);
      h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(p);
      h.tabela(...p.advanced.data.measurements);
      if (lata != null) h.wpisz('advBoneAge', lata);
      Object.assign(p.user, user, {measurementUid: undefined, measuredAtISO: undefined});
      p.visit = {...wizyta(id, '2026-12-17'), patientId};
      h.kosc.applyToAdvanced(p.advanced, miesiac);
      await d.v.savePatient(p, {patientId, dedup: false});
      return 'm-visit-' + id;
    },
    // „Usuń punkt” i „Popraw punkt” w Karcie pacjenta. Wiek kostny poprawiony w punkcie okno wpisuje też w wierszu jego pomiaru.
    odepnij: async id => k.punktKarty(id, () => ({rodzaj: 'usuniecie'})),
    poprawPunkt: async (id, wiekKostny) => k.punktKarty(id, (M, p, przed) => {
      const wybor = M.domyslneEdycji(p, przed);
      return {rodzaj: 'edycja', pomiar: M.pomiarZPol({...wybor, wiekKostny}), wybor};
    }),
    punktKarty: async (id, zmiana) => {
      const D = d.win.document;
      for (const nazwa of ['getElementById', 'querySelector']) D[nazwa] ||= () => null;
      D.querySelectorAll ||= () => [];
      ['vilda_bone_age.js', 'vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js', 'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js',
        'vilda_gh_punkt_z_wiersza.js', 'vilda_data_import_export.js', 'vilda_gh_punkty_karta.js'].forEach(plik => loadBrowserScript(plik, d.win));
      const M = d.win.VildaGhPunktyKarta.model, wizyty = await wiersze(), przed = wizyty[0].payload.ghTherapyPoints, p = przed.find(x => x.id === id);
      const r = M.zbudujPoprawke(wizyty[0], patientId, {id, odcisk: M.odciskPunktu(p), ...zmiana(M, p, przed)}, {przed, wizyty});
      expect(r.ok, r.komunikat).toBe(true);
      await zapiszPoprawke(wizyty[0], r.payload);
    }
  };
  return k;
}
// Ten sam stan dziś i po następnej wizycie.
async function takzePotem(k, po) {
  expect(await k.stan()).toEqual(po);
  await k.nastepna();
  expect(await k.stan()).toEqual(po);
}

describe('dawny punkt leczenia GH bez identyfikatora pomiaru', () => {
  it('przy wizycie z kopią: po następnej wizycie i po usunięciu punktu badaniem zostaje pierwszy pomiar', async () => {
    const k = await karta([wiersz(120, 9)], {current: dawna(9, 138)}, zPunktem(138, {height: 138, weight: 29.5}));
    expect(await k.stan()).toEqual(przyjete(120, []));
    await k.nastepna();
    expect(await k.stan()).toEqual(przyjete(120, [138]));
    expect((await k.odczyt()).doPrognozy).toBe(null); // badanie sprzed 24 miesięcy
    expect((await k.glowa()).advanced.boneAgeContext.undated).toMatchObject([{years: 9, copies: [{uid: 'm-120'}, {uid: WIZYTA}, {uid: 'gh-g', atAgeMonths: 138}], first: [{uid: 'm-120'}]}]);
    // Pomiar wizyty, który pokazywał punkt, wraca do historii bez przepisanej liczby.
    await k.odepnij('g');
    expect((await k.glowa()).advanced.data.measurements.map(r => [r.uid, r.boneAgeYears ?? null])).toEqual([['m-120', 9], [WIZYTA, null]]);
    expect(await k.stan()).toEqual(przyjete(120, []));
  });

  it('przy wizycie, która jest pierwszym pomiarem: jej badanie nadal ma przyjętą datę, także po usunięciu punktu', async () => {
    const k = await karta([wiersz(120)], {current: dawna(9, 138)}, zPunktem(138, {height: 138, weight: 29.5}));
    await takzePotem(k, przyjete(138, []));
    expect((await k.odczyt()).doPrognozy).toMatchObject({atAgeMonths: 138, przyjete: true});
    await k.odepnij('g');
    expect((await k.glowa()).advanced.data.measurements.map(r => [r.uid, r.boneAgeYears ?? null])).toEqual([['m-120', null], [WIZYTA, 9]]);
    expect(await k.stan()).toEqual(przyjete(138, []));
  });

  it.each([
    ['poprawiony wiek wizyty', k => k.popraw(WIZYTA, {ageMonths: 139}), [138]],
    ['usunięty pomiar wizyty', k => k.usun(WIZYTA), []] // punkt jest wtedy późniejszy niż oceniany pomiar
  ])('przy wizycie z kopią, %s: punkt zostaje kopią', async (_nazwa, zmiana, kopie) => {
    const k = await karta([wiersz(120, 9)], {current: dawna(9, 138)}, zPunktem(138, {height: 138, weight: 29.5}));
    await zmiana(k);
    expect(await k.stan()).toEqual(przyjete(120, kopie));
    await k.nastepna();
    expect(await k.stan()).toEqual(przyjete(120, [138]));
  });

  // Pierwszy pomiar: 120 mies. Wiersz 132 mies. i jego punkt mają kopię.
  it.each([
    ['wiek o miesiąc późniejszy', k => k.popraw('m-132', {ageMonths: 133}), [132, 133]],
    ['wiek sprzed pierwszego pomiaru', k => k.popraw('m-132', {ageMonths: 118}), [118, 132]],
    ['wzrost', k => k.popraw('m-132', {height: 134.2}), [132, 132]],
    ['data', k => k.popraw('m-132', {dateISO: '2025-12-20'}), [132, 132]],
    ['wzrost, a potem wiek', async k => { await k.popraw('m-132', {height: 134.2}); await k.popraw('m-132', {ageMonths: 133}); }, [132, 133]],
    ['skasowana liczba', k => k.popraw('m-132', {boneAgeYears: null}), [132]],
    ['usunięty wiersz', k => k.usun('m-132'), [132]],
    ['usunięty punkt', k => k.odepnij('g'), [132]],
    ['usunięty wiersz i punkt', async k => { await k.usun('m-132'); await k.odepnij('g'); }, []],
  ])('przy wierszu z kopią, %s: żadna część tego pomiaru nie staje się badaniem', async (_nazwa, zmiana, kopie) => {
    const k = await karta([wiersz(120, 9), wiersz(132, 9, {dateISO: DZIEN})], {last: dawna(9, 138)}, zPunktem(132, {dateISO: DZIEN}));
    expect(await k.stan()).toEqual(przyjete(120, [132]));
    await zmiana(k);
    await takzePotem(k, przyjete(120, kopie));
  });

  // Pierwszy pomiar: wiersz 127 mies. i jego punkt.
  it.each([
    ['wzrost', k => k.popraw('m-127', {height: 132.2}), [[127, 9], [127, 9]]],
    ['data', k => k.popraw('m-127', {dateISO: '2025-12-20'}), [[127, 9], [127, 9]]],
    ['skasowana liczba w wierszu, punkt ją ma', k => k.popraw('m-127', {boneAgeYears: null}), [[127, 9]]],
    ['usunięty wiersz, punkt ma liczbę', k => k.usun('m-127'), [[127, 9]]],
    ['usunięty punkt', k => k.odepnij('g'), [[127, 9]]],
  ])('przy pierwszym pomiarze, %s: badanie zostaje z przyjętą datą, a kopia kopią', async (_nazwa, zmiana, historia) => {
    const k = await karta([wiersz(127, 9, {dateISO: DZIEN}), wiersz(132, 9)], {last: dawna(9, 138)}, zPunktem(127, {dateISO: DZIEN}));
    await zmiana(k);
    await takzePotem(k, przyjete(127, [132], historia));
  });

  // Punkt zostaje przy dawnym wieku, więc liczba stoi przy obu. Żaden z nich nie ma zapisanej daty badania.
  it.each([124, 128, 135])('przy pierwszym pomiarze, nowy wiek wiersza %i mies.: data badania nadal jest przyjęta, a kopia zostaje kopią', async miesiac => {
    const k = await karta([wiersz(127, 9), wiersz(132, 9)], {last: dawna(9, 138)}, zPunktem(127));
    await k.popraw('m-127', {ageMonths: miesiac});
    for (const potem of [() => k.nastepna(), () => {}]) {
      const {badanie: [lata, zMiesiaca, data], kopie} = await k.stan();
      expect([lata, data]).toEqual([9, 'data przyjęta']);
      expect([127, miesiac]).toContain(zMiesiaca);
      expect(kopie).toContain(132);
      await potem();
    }
  });

  it('usunięty razem z pierwszym pomiarem nie robi badania z kopii, a bez kopii nic już nie zostaje', async () => {
    const k = await karta([wiersz(127, 9), wiersz(132, 9)], {last: dawna(9, 138)}, zPunktem(127));
    await k.usun('m-127');
    await k.odepnij('g');
    await takzePotem(k, {...NIC, kopie: [132], bezCzasu: 9});
    await k.usun('m-132');
    await takzePotem(k, NIC);
  });
});

describe('dawna liczba dopisana w punkcie leczenia wcześniejszego pomiaru', () => {
  // Kopie: wiersz 132 mies. i pole wizyty. Lekarz wpisuje 9 lat w punkcie GH, który jest pomiarem wiersza 120 mies.
  it.each([
    ['bez identyfikatora, wiersz bez wieku kostnego', null, {}],
    ['z identyfikatorem, wiersz bez wieku kostnego', null, {measurementUid: 'm-120'}],
    ['bez identyfikatora, wiersz z innym wynikiem', 10, {}],
    ['z identyfikatorem, wiersz z innym wynikiem', 10, {measurementUid: 'm-120'}],
  ])('punkt %s: badanie jest z tego pomiaru, dziś i na następnej wizycie', async (_nazwa, lata, inne) => {
    const k = await karta([wiersz(120, lata), wiersz(132, 9)], {current: dawna(9, 138)}, zPunktem(120, {boneAge: lata, ...inne}));
    expect((await k.stan()).badanie).toEqual([9, 132, 'data przyjęta']);
    await k.poprawPunkt('g', '9');
    for (const kopie of [[132], [132, 138]]) {
      expect(await k.stan()).toMatchObject({badanie: [9, 120, 'z datą'], bezCzasu: null});
      expect((await k.odczyt()).doPrognozy).toBe(null);
      if (kopie.length === 1) await k.nastepna();
    }
  });
});

describe('badanie wskazane przy wizycie, której pomiar pokazuje dawny punkt GH bez identyfikatora', () => {
  it.each([
    ['przyciskiem', h => h.kosc.confirmStudy(null)],
    ['tą samą liczbą wpisaną w polu jeszcze raz', h => { h.wpisz('advBoneAge', ''); h.wpisz('advBoneAge', '9'); }],
  ])('%s: zostaje badaniem także po skasowaniu następnego wyniku', async (_nazwa, wskaz) => {
    const k = await karta([wiersz(126, 9)], {current: dawna(9, 138)}, zPunktem(138, {height: 138, weight: 29.5}));
    expect((await k.stan()).badanie).toEqual([9, 126, 'data przyjęta']);
    await k.edytujWizyte(wskaz);
    expect((await k.stan()).badanie).toEqual([9, 138, 'z datą']);
    const nowa = await k.nastepna(144, '10');
    expect((await k.stan()).badanie).toEqual([10, 144, 'z datą']);
    await k.nastepna(147);
    await k.popraw(nowa, {boneAgeYears: null});
    expect((await k.stan()).badanie).toEqual([9, 138, 'z datą']);
  });
});

describe('dawna wartość wizyty zastąpiona nowym wynikiem w starszej wersji', () => {
  // Starsza wersja zostawiała ją jako „ostatni znany”, choć nie stoi przy żadnym pomiarze. Po skasowaniu nowego wyniku nie wraca.
  const PUSTY_SPIS = {undated: [{years: 9, atAgeMonths: 138, named: [], copies: []}]};
  it.each([
    ['skasowana liczba w Historii', k => k.popraw(WIZYTA, {boneAgeYears: null})],
    ['usunięty pomiar', k => k.usun(WIZYTA)],
    ['skasowana liczba w polu', k => k.edytujWizyte(h => h.wpisz('advBoneAge', ''))],
    ['poprawiony wiek, potem skasowana liczba', async k => { await k.popraw(WIZYTA, {ageMonths: 139}); await k.popraw(WIZYTA, {boneAgeYears: null}); }],
  ])('%s: karta nie ma wieku kostnego', async (_nazwa, zmiana) => {
    for (const spis of [{}, PUSTY_SPIS]) {
      const k = await karta([wiersz(126)], {current: badanie(10, 138), last: dawna(9, 138), ...spis});
      expect(await k.stan()).toEqual(zData(10, 138, [], [[138, 10]]));
      await zmiana(k);
      await takzePotem(k, NIC);
    }
  });

  it('ta sama liczba stoi też przy wcześniejszym pomiarze: wraca z niego', async () => {
    const k = await karta([wiersz(130, 9)], {current: badanie(10, 138), last: dawna(9, 138)});
    await k.popraw(WIZYTA, {boneAgeYears: null});
    await takzePotem(k, przyjete(130, []));
  });
});

describe('dawna wartość, której nie ma przy żadnym pomiarze', () => {
  // 9 lat z wizyty w wieku 132 mies., której pomiaru nie ma w historii. Wcześniejsze 9 lat (120 mies.) oddziela od niej wynik 8,5.
  it.each([
    ['usunięty', k => k.usun('m-126')],
    ['ze skasowaną liczbą', k => k.popraw('m-126', {boneAgeYears: null})],
    ['z wiekiem sprzed pierwszego pomiaru', k => k.popraw('m-126', {ageMonths: 118})],
  ])('wynik stojący pośrodku %s: badaniem zostaje tamta wizyta, a nie wcześniejszy pomiar', async (_nazwa, zmiana) => {
    const k = await karta([wiersz(120, 9), wiersz(126, 8.5)], {last: dawna(9, 132)});
    expect((await k.stan()).badanie).toEqual([9, 132, 'data przyjęta']);
    await zmiana(k);
    expect((await k.stan()).badanie).toEqual([9, 132, 'data przyjęta']);
    await k.nastepna();
    expect((await k.stan()).badanie).toEqual([9, 132, 'data przyjęta']);
  });
});

// Wiersze zapisane przed 16.12.2026 nie mają identyfikatora. Ich badanie zmienia się i znika razem z nimi tak samo jak przy
// wierszu z identyfikatorem: nie zostaje po nich badanie „z wizyty, której pomiaru karta nie ma”.
describe('dawna wartość przy wierszu bez identyfikatora', () => {
  it.each([
    ['skasowany wiek kostny', k => k.popraw(130, {boneAgeYears: null}), zData(8, 112, [], [[112, 8]])],
    ['usunięty pomiar', k => k.usun(130), zData(8, 112, [], [[112, 8]])],
    ['poprawiony wynik', k => k.popraw(130, {boneAgeYears: 8.5}), zData(8.5, 130, [], [[130, 8.5], [112, 8]])],
    ['poprawiony wiek pomiaru', k => k.popraw(130, {ageMonths: 122}), przyjete(122, [], [[122, 9], [112, 8]])],
  ])('%s: dawny wynik nie wraca, także po następnej wizycie', async (_nazwa, zmiana, po) => {
    for (const uid of [undefined, 'm-130']) {
      const k = await karta([wiersz(112, 8), wiersz(130, 9, {uid})], {last: dawna(9, 130)});
      expect(await k.stan()).toEqual(przyjete(130, [], [[130, 9], [112, 8]]));
      await zmiana(k);
      await takzePotem(k, po);
    }
  });
});

describe('poprawka wiersza bez punktu leczenia', () => {
  it('nowy wiek pierwszego pomiaru zostawia oznaczenie przyjętej daty', async () => {
    const k = await karta([wiersz(127, 9), wiersz(132, 9)], {last: dawna(9, 138)});
    await k.popraw('m-127', {ageMonths: 128});
    await takzePotem(k, przyjete(128, [132]));
  });

  // 9 wpisane przy 120 mies., wcześniej niż pierwszy pomiar (126 mies.): dotychczasowy pierwszy jest wtedy kopią.
  it.each([
    ['nowy wiek dotychczasowego pierwszego nie robi z niego badania', k => k.popraw('m-126', {ageMonths: 127}), zData(9, 120, [127, 132], [[120, 9]])],
    ['wskazany z późniejszym wiekiem: pierwszy pomiar znów jest wcześniejszym badaniem', k => k.popraw('m-120', {ageMonths: 130}), zData(9, 130, [132], [[130, 9], [126, 9]])],
    ['inna liczba w miejscu wskazanej: badaniem znów jest pierwszy pomiar', k => k.popraw('m-120', {boneAgeYears: 8}), przyjete(126, [132], [[126, 9], [120, 8]])],
  ])('wskazany wcześniejszy pomiar, %s', async (_nazwa, zmiana, po) => {
    const k = await karta([wiersz(120), wiersz(126, 9), wiersz(132, 9)], {last: dawna(9, 138)});
    await k.popraw('m-120', {boneAgeYears: 9});
    expect(await k.stan()).toEqual(zData(9, 120, [126, 132], [[120, 9]]));
    await zmiana(k);
    await takzePotem(k, po);
  });
});

describe('„Usuń pomiar” wizyty z dawną liczbą wskazaną jako jej badanie', () => {
  const historia = k => k.popraw(WIZYTA, {boneAgeYears: 9}), pole = k => k.edytujWizyte(h => h.wpisz('advBoneAge', '9'));
  const przycisk = k => k.edytujWizyte(h => h.kosc.confirmStudy(null));
  it.each([
    ['wpisana w Historii', {last: dawna(9, 132)}, historia],
    ['wpisana w polu „Edytuj wizytę”', {last: dawna(9, 132)}, pole],
    ['potwierdzona przyciskiem w formularzu', {current: dawna(9, 138)}, przycisk],
  ])('%s: wskazanie nie przechodzi na pomiar, który zajmuje jej miejsce', async (_nazwa, zapisany, wskaz) => {
    const zKopia = await karta([wiersz(120, 9), wiersz(132, 9)], zapisany);
    await wskaz(zKopia);
    expect(await zKopia.stan()).toEqual(zData(9, 138, [132], [[138, 9], [120, 9]]));
    await zKopia.usun(WIZYTA);
    expect((await zKopia.odczyt()).doPrognozy).toMatchObject({atAgeMonths: 120, przyjete: true}); // 12 miesięcy przed pomiarem, który został
    await takzePotem(zKopia, przyjete(120, [132]));
    await sprzatnij();
    const zPierwszym = await karta([wiersz(132, 9)], zapisany);
    await wskaz(zPierwszym);
    expect(await zPierwszym.stan()).toEqual(zData(9, 138, [], [[138, 9], [132, 9]]));
    await zPierwszym.usun(WIZYTA);
    await takzePotem(zPierwszym, przyjete(132, []));
  });

  // Dawna kopia bez identyfikatora z tego samego miesiąca co wskazany pomiar.
  it.each([
    ['wyczyszczeniu jego liczby', k => k.popraw('m-b', {boneAgeYears: null}), przyjete(120, [132])],
    ['usunięciu pomiaru', k => k.usun('m-b'), przyjete(120, [132])],
    ['poprawce wieku tamtej kopii', k => k.popraw(133, {ageMonths: 137, dateISO: '2026-05-17'}), zData(9, 132, [137], [[132, 9], [120, 9]])],
  ])('wskazany pomiar z historii: inny pomiar bez identyfikatora zostaje kopią po %s', async (nazwa, zmiana, wynik) => {
    const kopia133 = nazwa.startsWith('poprawce'), k = await karta([wiersz(120, 9), wiersz(kopia133 ? 133 : 132, 9, {uid: undefined}), wiersz(132, 9, {uid: 'm-b', height: 134.2})], {last: dawna(9, 133)});
    await k.popraw('m-b', {boneAgeYears: 9});
    expect((await k.odczyt()).badanie).toMatchObject({lata: 9, atAgeMonths: 132});
    await zmiana(k);
    expect(await k.stan()).toEqual(wynik);
  });

  it('miejsce wizyty zajmuje kopia z dawnym punktem GH: ani wiersz, ani punkt nie są badaniem', async () => {
    const k = await karta([wiersz(120, 9), wiersz(132, 9)], {last: dawna(9, 138)}, zPunktem(132));
    await historia(k);
    await k.usun(WIZYTA);
    await takzePotem(k, przyjete(120, [132]));
  });

  it('wpisana w następnej wizycie: po usunięciu tej i poprzedniej badaniem jest pierwszy pomiar', async () => {
    const k = await karta([wiersz(120, 9), wiersz(132, 9)], {last: dawna(9, 132)}), nowa = await k.nastepna(144, 9);
    expect(await k.stan()).toEqual(zData(9, 144, [132], [[144, 9], [120, 9]]));
    for (const uid of [nowa, WIZYTA]) {
      await k.usun(uid);
      expect(await k.stan()).toEqual(przyjete(120, [132]));
    }
  });

  it('wpisana w następnej wizycie: poprzednia, która jest pierwszym pomiarem, nie dostaje jej wskazania', async () => {
    const k = await karta([wiersz(132)], {current: dawna(9, 138)}), nowa = await k.nastepna(144, 9);
    expect(await k.stan()).toEqual(zData(9, 144, [], [[144, 9], [138, 9]]));
    await k.usun(nowa);
    await takzePotem(k, przyjete(138, []));
  });

  it('wizyta z datą wsteczną: pierwszy pomiar przestaje być kopią, a wizyta z innym wynikiem niczego nie dziedziczy', async () => {
    const k = await karta([wiersz(130, 9)], {last: dawna(9, 130)});
    await k.popraw(WIZYTA, {boneAgeYears: 9.5});
    const wsteczna = await k.nastepna(126, 9);
    expect(await k.stan()).toEqual(zData(9, 126, [], [[138, 9.5], [126, 9]]));
    await k.usun(wsteczna);
    await takzePotem(k, zData(9.5, 138, [], [[138, 9.5], [130, 9]]));
  });

  it('usunięty wskazany wiersz: badaniem jest pierwszy pomiar, także po usunięciu wizyty', async () => {
    const k = await karta([wiersz(120, 9), wiersz(126), wiersz(132, 9)], {last: dawna(9, 132)});
    await k.popraw('m-126', {boneAgeYears: 9});
    expect(await k.stan()).toEqual(zData(9, 126, [132], [[126, 9], [120, 9]]));
    for (const uid of ['m-126', WIZYTA]) {
      await k.usun(uid);
      expect(await k.stan()).toEqual(przyjete(120, [132]));
    }
  });
});

describe('dawna liczba skasowana przy wszystkich pomiarach nie wraca', () => {
  const skasuj = uid => k => k.popraw(uid, {boneAgeYears: null}), usun = uid => k => k.usun(uid);
  it.each([
    ['jedyny wiersz', [wiersz(132, 9)], {last: dawna(9, 132)}, [skasuj('m-132')]],
    ['trzy wiersze, od ostatniego', [wiersz(120, 9), wiersz(126, 9), wiersz(132, 9)], {last: dawna(9, 132)}, [skasuj('m-132'), skasuj('m-120'), skasuj('m-126'), usun('m-126')]],
    ['usunięty wiersz', [wiersz(120, 9), wiersz(132)], {last: dawna(9, 132)}, [usun('m-120')]],
    ['wiersz i pole wizyty', [wiersz(120, 9), wiersz(132)], {current: dawna(9, 138)}, [skasuj('m-120'), skasuj(WIZYTA)]],
    ['pole wizyty i wiersz', [wiersz(120, 9), wiersz(132)], {current: dawna(9, 138)}, [skasuj(WIZYTA), skasuj('m-120')]],
    ['wiersz i jego dawny punkt GH', [wiersz(120, 9), wiersz(132, 9)], {last: dawna(9, 132)}, [skasuj('m-120'), usun('m-132'), k => k.odepnij('g')], zPunktem(132)],
  ])('%s: także po usunięciu wizyty i na następnej', async (_nazwa, wiersze, zapisany, kroki, punkty) => {
    const k = await karta([wiersz(114), ...wiersze], zapisany, punkty);
    for (const krok of kroki) await krok(k);
    expect(await k.stan()).toEqual(NIC);
    await k.usun(WIZYTA);
    await takzePotem(k, NIC);
  });

  it.each([
    ['nietknięta', () => {}],
    ['zastąpiona nowym wynikiem w Historii', k => k.popraw(WIZYTA, {boneAgeYears: 9.5})],
    ['zastąpiona nowym wynikiem w polu', k => k.edytujWizyte(h => h.wpisz('advBoneAge', '9,5'))],
  ])('liczba, którą miała tylko ta wizyta, %s: znika razem z jej pomiarem', async (_nazwa, zmiana) => {
    const k = await karta([wiersz(132)], {current: dawna(9, 138)});
    await zmiana(k);
    await k.usun(WIZYTA);
    await takzePotem(k, NIC);
    expect((await k.glowa()).advanced.boneAgeContext).toEqual(kontekst());
  });

  // Liczba stoi nadal przy punkcie leczenia, a jej daty nadal nikt nie zapisał.
  describe.each([['z identyfikatorem jej pomiaru', {measurementUid: WIZYTA}], ['dawny, bez identyfikatora', {}]])('punkt GH tej wizyty %s', (_, inne) => {
    it.each([
      ['usunięty pomiar wizyty', k => k.usun(WIZYTA), {...NIC, historia: [[138, 9]]}],
      ['skasowana liczba wizyty', k => k.popraw(WIZYTA, {boneAgeYears: null}), przyjete(138, [])]
    ])('%s: badanie punktu ma przyjętą datę, także na następnej wizycie', async (_nazwa, zmiana, od_razu) => {
      const k = await karta([wiersz(120)], {current: dawna(9, 138)}, zPunktem(138, {height: 138, weight: 29.5, ...inne}));
      await zmiana(k);
      expect(await k.stan()).toEqual(od_razu);
      await k.nastepna();
      expect(await k.stan()).toEqual(przyjete(138, []));
      expect((await k.odczyt()).doPrognozy).toMatchObject({atAgeMonths: 138, przyjete: true});
    });
  });

  it('kopia w polu usuniętej wizyty była ostatnim pomiarem z tą liczbą', async () => {
    const k = await karta([wiersz(120, 9), wiersz(132)], {current: dawna(9, 138)});
    await k.popraw('m-120', {boneAgeYears: null});
    expect(await k.stan()).toEqual({...NIC, bezCzasu: 9}); // nie wiadomo, z którego pomiaru jest wynik
    await k.usun(WIZYTA);
    await takzePotem(k, NIC);
  });
});
