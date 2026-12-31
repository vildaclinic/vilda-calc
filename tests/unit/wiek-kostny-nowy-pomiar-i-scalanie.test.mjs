import {afterEach, describe, expect, it} from 'vitest';
import {badanie, formularz, kontekst, kopia, punkt, wiersz} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie, zrodlo} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT: „+ Nowy pomiar” (DocPro, Terminarz, Notatnik) kończy poprzednią wizytę, a „Scal pacjentów” przejmuje
// ostatnią wizytę drugiej karty. Jej wiek kostny nie ma wtedy jeszcze własnego wiersza, więc musi zostać ze swoim wiekiem:
// dawna wartość bez daty przy pierwszym pomiarze z tą liczbą, badanie z datą przy swoim. Sama liczba nie przechodzi na nową
// wizytę ani na wizytę karty docelowej. Prawdziwe okno (hi z vilda_auth_ui.js), sejf i formularz. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const tryb = nazwa => ({pro: () => nazwa === 'pro', free: () => nazwa === 'free', pending: () => false});
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const wizytaId = nr => `${nr}1111111-2222-4333-8444-555555555555`;
const UID = 'm-visit-' + wizytaId(1);
const gh = (lata, inne) => punkt('g', 138, lata, {weight: 29.5, measurementUid: UID, ...inne});

// Karta z jedną wizytą w wieku `miesiac`. `skalar`: sama liczba, zapis sprzed boneAgeContext; `ctx`: kontekst wieku kostnego.
function karta(miesiac, {skalar = null, ctx = null, wiersze = [], punkty = [], nr = 1, user = {}} = {}) {
  const zapisany = skalar ?? (ctx?.current || ctx?.last)?.years, boneAgeContext = ctx && {boneAgeContext: ctx};
  return kopia({name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', age: Math.floor(miesiac / 12), ageMonths: miesiac % 12, height: 100 + miesiac / 4, weight: 29.5, ...user},
    visit: {version: 1, visitId: wizytaId(nr), patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit'},
    advanced: {boneAgeYears: skalar ?? ctx?.current?.years ?? null, ...boneAgeContext, data: {...boneAgeContext, boneAgeMonths: zapisany ? zapisany * 12 : null, measurements: wiersze}},
    ghTherapyPoints: punkty});
}

// Najnowszą wersję karty wskazuje chwila zapisu. Dwa zapisy w tej samej milisekundzie dawały losowo wersję sprzed scalenia.
const odstep = () => new Promise(r => { setTimeout(r, 5); });

async function sejf(plan = 'pro') {
  const d = await urzadzenie({krypto: false});
  d.win.VildaGrowthMode = tryb(plan);
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  loadBrowserScript('vilda_visit_context.js', d.win);
  const pomiary = async id => (await d.v.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement');
  return {
    d, T: d.win.VildaTempoWzrastania,
    zapisz: async p => { await odstep(); return (await d.v.savePatient(p, {dedup: false, forceNew: true})).patientId; },
    scal: async (zrodlowa, docelowa) => { await odstep(); await d.v.mergePatients(zrodlowa, docelowa); await odstep(); },
    glowa: async id => (await d.v.getPatient(id)).snapshots[0].payload,
    historia: async id => Object.fromEntries((await pomiary(id)).map(e => [e.ageMonths, e.boneAgeYears ?? null])),
    popraw: async (id, miesiac, zmiany) => {
      const e = (await pomiary(id)).find(x => x.rowRef && x.ageMonths === miesiac);
      await d.v.updateMeasurementRow(id, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiany});
    },
    usun: async (id, miesiac) => d.v.deleteMeasurementRow(id, (await pomiary(id)).find(x => x.rowRef && x.ageMonths === miesiac).rowRef),
  };
}

// Okno „+ Nowy pomiar” wycięte z vilda_auth_ui.js, tak jak w auth-patient-load-authority: kontrolki są atrapą, zapis robi sejf.
function wycinek(od, doTekstu) {
  const kod = zrodlo('vilda_auth_ui.js'), start = kod.indexOf(od), koniec = kod.indexOf(doTekstu, start);
  if (start < 0 || koniec < 0) throw new Error(`vilda_auth_ui.js: brak wycinka ${od}`);
  return kod.slice(start, koniec);
}
const OKNO = `${wycinek('function patientLoadCapture(', 'var ws=')}\n${wycinek('async function hi(', 'var Zr=')}\nreturn hi;`;
async function nowyPomiar({d}, patientId, miesiac) {
  const wezly = [], bledy = [], komunikaty = [], nic = () => {};
  function e(tag, opis) {
    const wezel = {...opis, tag, value: opis?.value || '', textContent: opis?.text || '', style: {setProperty: nic}, children: [], isConnected: true,
      addEventListener: nic, setAttribute: nic, focus: nic, appendChild(x) { this.children.push(x); return x; }, remove() { this.isConnected = false; }};
    wezly.push(wezel);
    return wezel;
  }
  Object.assign(d.win.document, {body: e('body'), getElementById: () => null, querySelectorAll: () => []});
  d.win.alert = tekst => komunikaty.push(tekst);
  const zaleznosci = {i: d.win, jt: () => d.v, e, openPatientInHome: () => null, Ot: (...x) => bledy.push(x.map(String).join(' ')), Bzw_blad: String, Bzw_usunieta: () => false,
    Bzw_czekaj: nic, Bzw_koniec: nic, Kt: nic, tr: nic, fr: nic, vr: nic, hr: nic, tl: nic, Le: String};
  await new Function(...Object.keys(zaleznosci), OKNO)(...Object.values(zaleznosci))(patientId, {});
  const pola = [...wezly.filter(w => w.inputmode === 'decimal'), ...wezly.filter(w => w.inputmode === 'numeric')];
  [100 + miesiac / 4, 31, Math.floor(miesiac / 12), miesiac % 12].forEach((wartosc, i) => { pola[i].value = String(wartosc); });
  await wezly.find(w => w.textContent === 'Zapisz pomiar').onclick();
  expect(bledy).toEqual([]);
  return komunikaty;
}

const krotko = b => b && [b.lata, b.atAgeMonths, !!b.przyjete];
const odczyt = r => ({badanie: krotko(r.badanie), prognoza: krotko(r.doPrognozy), kopie: r.przepisane.map(x => x.ageMonths), bezCzasu: r.bezCzasu});
const wiersze = p => Object.fromEntries(p.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null]));
const zapisany = ({advanced: a}) => [a.boneAgeYears ?? null, a.boneAgeContext?.current ?? null, a.boneAgeContext?.last ?? null];
// Zapisana wizyta otwarta w formularzu: ten sam odczyt i pole „Wiek kostny” tej wizyty.
function otwarta(p) {
  const {age, ageMonths, height, weight, measurementUid} = p.user, h = formularz({pola: {age, ageMonths, height, weight}, punkty: kopia(p.ghTherapyPoints)});
  h.win.VildaDataImportExport.currentMeasurementUid = () => measurementUid || 'm-visit-' + p.visit.visitId;
  h.win.VildaBoneAge.load(kopia(p), {restore: true});
  h.tabela(...p.advanced.data.measurements);
  return h;
}
const wFormularzuStudium = p => otwarta(p).kosc.study();
function wFormularzu(p) {
  const h = otwarta(p);
  return {...odczyt(h.kosc.study()), pole: h.pola.get('advBoneAge').value};
}

describe('„+ Nowy pomiar”', () => {
  // Wizyta w wieku 138 mies. [nazwa, karta, badanie: lata, miesiąc i czy data jest przyjęta, wiersze po nowym pomiarze, reszta].
  const DAWNA = kontekst(dawna(9, 138)), Z_DATA = kontekst(badanie(9, 138)), KOPIA_132 = {132: 9, 138: null};
  const BEZ_PUNKTOW = [
    ['sama liczba, bez kontekstu', {skalar: 9}, [9, 138, true], {138: 9}],
    ['dawna wartość w polu', {ctx: DAWNA}, [9, 138, true], {138: 9}],
    ['badanie z datą', {ctx: Z_DATA}, [9, 138, false], {138: 9}, {ostatni: badanie(9, 138)}],
    ['sama liczba, ta sama we wcześniejszym wierszu', {skalar: 9, wiersze: [wiersz(132, 9)]}, [9, 132, true], KOPIA_132],
    ['dawna wartość w polu, ta sama we wcześniejszym wierszu', {ctx: DAWNA, wiersze: [wiersz(132, 9)]}, [9, 132, true], KOPIA_132],
    ['dawna wartość jako „ostatni znany”, ta sama we wcześniejszym wierszu', {ctx: kontekst(null, dawna(9, 138)), wiersze: [wiersz(132, 9)]}, [9, 132, true], KOPIA_132],
    ['dawna wartość w polu, wcześniej przerwana innym wynikiem', {ctx: DAWNA, wiersze: [wiersz(126, 9), wiersz(132, 8.5)]}, [9, 138, true], {126: 9, 132: 8.5, 138: 9}],
    ['badanie z datą, ta sama liczba we wcześniejszym wierszu', {ctx: Z_DATA, wiersze: [wiersz(132, 9)]}, [9, 138, false], {132: 9, 138: 9}, {ostatni: badanie(9, 138)}],
  ];
  // Wynik punktu GH zostaje przy punkcie: wiersz jego wizyty go nie powtarza, a Historia pokazuje go przy tym pomiarze.
  const Z_PUNKTEM = [
    ['wynik tylko w punkcie GH wizyty', {punkty: [gh(9.5)]}, [9.5, 138, false], {138: null}, {ostatni: null, historia: {138: 9.5}}],
    ['kopia w polu, inny wynik w punkcie GH wizyty', {ctx: DAWNA, wiersze: [wiersz(132, 9)], punkty: [gh(9.5)]}, [9.5, 138, false], KOPIA_132, {historia: {132: 9, 138: 9.5}}],
    ['kopia w polu i w punkcie GH wizyty', {ctx: DAWNA, wiersze: [wiersz(132, 9)], punkty: [gh(9)]}, [9, 132, true], KOPIA_132, {kopie: [138]}],
    ['kopia w polu i w dawnym punkcie GH bez identyfikatora pomiaru', {ctx: DAWNA, wiersze: [wiersz(132, 9)], punkty: [gh(9, {measurementUid: null})]}, [9, 132, true], KOPIA_132, {kopie: [138]}],
    ['dawna wartość w polu i w punkcie GH wizyty', {ctx: DAWNA, punkty: [gh(9)]}, [9, 138, true], {138: 9}],
    ['badanie z datą w polu, inna liczba w punkcie GH wizyty', {ctx: Z_DATA, punkty: [gh(9.5)]}, [9, 138, false], {138: 9}, {ostatni: badanie(9, 138)}],
  ];
  const KARTY = [...BEZ_PUNKTOW, ...Z_PUNKTEM];

  it.each(KARTY)('%s: badanie zostaje przy swoim pomiarze po jednym i po dwóch nowych pomiarach', async (_nazwa, opis, wynik, poNowym, {ostatni = dawna(9, 138), historia = poNowym, kopie = []} = {}) => {
    const s = await sejf(), id = await s.zapisz(karta(138, opis));
    expect(krotko(s.T.badaniaZapisu(await s.glowa(id)).badanie)).toEqual(wynik);
    // 144 mies.: badanie ma 6 albo równo 12 miesięcy. 151 mies.: 13 albo 19, więc nie wchodzi już do prognozy.
    for (const [miesiac, prognoza, puste] of [[144, wynik, {}], [151, null, {144: null}]]) {
      await nowyPomiar(s, id, miesiac);
      const p = await s.glowa(id), oczekiwany = {badanie: wynik, prognoza, kopie, bezCzasu: null};
      expect(odczyt(s.T.badaniaZapisu(p))).toEqual(oczekiwany);
      expect(wFormularzu(p)).toEqual({...oczekiwany, pole: ''});
      expect(wiersze(p)).toEqual({...poNowym, ...puste});
      expect(p.advanced.data.measurements.find(r => r.ageMonths === 138).uid).toBe(UID);
      expect(await s.historia(id)).toEqual({...historia, ...puste, [miesiac]: null});
      expect(zapisany(p)).toEqual([null, null, ostatni]);
      expect(p.advanced.data.boneAgeContext).toEqual(p.advanced.boneAgeContext);
    }
  });

  // Po „Usuń pomiar” omyłkowej wizyty 144 mies. wizyta 138 mies. ma w historii własny wiersz z dawną liczbą. Lekarz wskazuje
  // wcześniejszy pomiar, a w tabeli wpisuje przy 138 mies. nowy wynik.
  it('nowy wynik z własnego wiersza wizyty zostaje, choć w jej polu stoi dawna liczba', async () => {
    const s = await sejf(), id = await s.zapisz(karta(138, {ctx: DAWNA, wiersze: [wiersz(120)]}));
    await nowyPomiar(s, id, 144);
    await s.usun(id, 144);
    await s.popraw(id, 120, {boneAgeYears: 9});
    const p = await s.glowa(id), h = otwarta(p), i = p.advanced.data.measurements.findIndex(r => r.uid === UID), [w] = await s.d.v.getPatientVisits(id);
    h.kosc.study();
    h.popraw(h.wiersze[i], {'.adv-bone-age': 10});
    h.kosc.rowsEdited(true);
    h.kosc.applyToAdvanced(p.advanced, 138);
    p.advanced.data.measurements[i].boneAgeYears = 10;
    await s.d.v.updateSnapshotPayload(id, w.snapshotId, p, {expectedVisit: {patientId: id, snapshotId: w.snapshotId, visitId: w.visitId, revision: w.rev,
      contentDigest: await s.d.v.visitContentDigest(w.payload), isCurrent: () => true}});
    const stan = x => [krotko(s.T.badaniaZapisu(x).badanie), wiersze(x)], wynik = [[10, 138, false], {120: 9, 138: 10}];
    const przed = await s.glowa(id), gabinet = kopia(przed);
    expect(stan(przed)).toEqual(wynik);
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(gabinet);
    expect(stan(gabinet)).toEqual(wynik);
    await nowyPomiar(s, id, 146);
    expect(stan(await s.glowa(id))).toEqual(wynik);
  });

  it.each(BEZ_PUNKTOW)('%s: karta wygląda tak samo jak po następnej wizycie w Gabinecie', async (_nazwa, opis) => {
    const s = await sejf(), id = await s.zapisz(karta(138, opis)), zapis = kopia(await s.glowa(id));
    await nowyPomiar(s, id, 144);
    const p = await s.glowa(id), h = formularz({pola: {age: 12, ageMonths: 0, height: 136, weight: 31}, punkty: []});
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-nowa';
    h.win.VildaBoneAge.load(zapis);
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(zapis);
    h.tabela(...zapis.advanced.data.measurements);
    expect(wiersze(p)).toEqual(wiersze(zapis));
    expect(odczyt(s.T.badaniaZapisu(p))).toEqual(odczyt(h.kosc.study()));
    expect(p.advanced.boneAgeContext).toEqual(h.kosc.applyToAdvanced({data: {}}, 144).boneAgeContext);
  });

  it('spis kopii powstaje tylko wtedy, gdy dawną liczbę ma też inny pomiar niż ta wizyta, i zna numer dawnego punktu GH', async () => {
    const s = await sejf(), pomiar = (uid, atAgeMonths) => ({uid, atAgeMonths});
    const sama = await s.zapisz(karta(138, {ctx: DAWNA})), zKopia = await s.zapisz(karta(138, {ctx: DAWNA, wiersze: [wiersz(132, 9)], punkty: [gh(9, {measurementUid: null})], nr: 1}));
    for (const id of [sama, zKopia]) await nowyPomiar(s, id, 144);
    expect((await s.glowa(sama)).advanced.boneAgeContext).not.toHaveProperty('undated');
    expect((await s.glowa(zKopia)).advanced.boneAgeContext.undated).toEqual([{years: 9, atAgeMonths: 138, named: [], first: [pomiar('m-132', 132)],
      copies: [pomiar('m-132', 132), pomiar(UID, 138), pomiar('gh-g', 138)]}]);
  });

  it.each([
    ['poprawiony wiek poprzedniej wizyty', 138, {ageMonths: 139}, [9, 132, true], null, [['132', 9]]],
    ['liczba skasowana przy pierwszym pomiarze', 132, {boneAgeYears: null}, null, 9, []],
  ])('%s po nowym pomiarze nie robi badania z kopii w punkcie GH', async (_nazwa, miesiac, zmiany, wynik, bezCzasu, zWiekiemKostnym) => {
    for (const measurementUid of [UID, null]) {
      const s = await sejf(), id = await s.zapisz(karta(138, {ctx: DAWNA, wiersze: [wiersz(132, 9)], punkty: [gh(9, {measurementUid})]}));
      await nowyPomiar(s, id, 144);
      await s.popraw(id, miesiac, zmiany);
      const p = await s.glowa(id);
      expect(odczyt(s.T.badaniaZapisu(p))).toMatchObject({badanie: wynik, bezCzasu});
      expect(wFormularzu(p)).toMatchObject({badanie: wynik, bezCzasu, pole: ''});
      expect(Object.entries(await s.historia(id)).filter(([, lata]) => lata != null)).toEqual(zWiekiemKostnym);
    }
  });

  // Kończona wizyta bez wzrostu i masy nie zostawia wiersza, a z własnym wierszem nie dostaje drugiego. Wynik jest ten sam co w Gabinecie.
  const BEZ_WYMIAROW = {height: null, weight: null}, SWOJ = lata => [wiersz(138, lata, {uid: UID, height: 134.5, weight: 29.5})];
  it.each([
    ['bez wzrostu i masy, sama liczba', {skalar: 9, user: BEZ_WYMIAROW}, [9, 138, true], {}],
    ['bez wzrostu i masy, dawna wartość w polu', {ctx: DAWNA, user: BEZ_WYMIAROW}, [9, 138, true], {}],
    ['bez wzrostu i masy, badanie z datą', {ctx: Z_DATA, user: BEZ_WYMIAROW}, [9, 138, false], {}],
    ['z własnym wierszem bez wieku kostnego, dawna wartość w polu', {ctx: DAWNA, wiersze: SWOJ(null)}, [9, 138, true], {138: 9}],
    ['z własnym wierszem bez wieku kostnego, badanie z datą', {ctx: Z_DATA, wiersze: SWOJ(null)}, [9, 138, false], {138: 9}],
    ['z własnym wierszem z 8,5 roku, poprawiona w polu na 9', {ctx: Z_DATA, wiersze: SWOJ(8.5)}, [9, 138, false], {138: 9}],
  ])('kończona wizyta %s: badanie zostaje przy niej, tak samo jak w Gabinecie', async (_nazwa, opis, wynik, poNowym) => {
    const s = await sejf(), id = await s.zapisz(karta(138, opis)), zapis = kopia(await s.glowa(id));
    for (const [miesiac, prognoza, puste] of [[144, wynik, {}], [151, null, {144: null}]]) {
      await nowyPomiar(s, id, miesiac);
      const p = await s.glowa(id), oczekiwany = {badanie: wynik, prognoza, kopie: [], bezCzasu: null};
      expect(odczyt(s.T.badaniaZapisu(p))).toEqual(oczekiwany);
      expect(wFormularzu(p)).toEqual({...oczekiwany, pole: ''});
      expect(wiersze(p)).toEqual({...poNowym, ...puste});
    }
    const h = formularz({pola: {age: 12, ageMonths: 0, height: 136, weight: 31}, punkty: []});
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-nowa';
    h.win.VildaBoneAge.load(zapis);
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(zapis);
    h.tabela(...zapis.advanced.data.measurements);
    expect(odczyt(h.kosc.study())).toEqual({badanie: wynik, prognoza: wynik, kopie: [], bezCzasu: null});
    expect(wiersze(zapis)).toEqual(poNowym);
  });

  it('kończona wizyta bez zapisanego wieku dziecka: liczba zostaje bez czasu, nie przechodzi na nową wizytę', async () => {
    const s = await sejf(), id = await s.zapisz(karta(138, {skalar: 9, user: {age: null, ageMonths: null}}));
    await nowyPomiar(s, id, 144);
    const p = await s.glowa(id), oczekiwany = {badanie: null, prognoza: null, kopie: [], bezCzasu: 9};
    expect(odczyt(s.T.badaniaZapisu(p))).toEqual(oczekiwany);
    expect(wFormularzu(p)).toEqual({...oczekiwany, pole: ''});
  });

  it.each(KARTY)('%s: nowy pomiar z tego samego miesiąca nie przejmuje wieku kostnego', async (_nazwa, opis, wynik, poNowym) => {
    const s = await sejf(), id = await s.zapisz(karta(138, opis));
    await nowyPomiar(s, id, 138);
    const p = await s.glowa(id);
    expect(krotko(s.T.badaniaZapisu(p).badanie)).toEqual(wynik);
    expect(wFormularzu(p)).toMatchObject({badanie: wynik, prognoza: wynik, pole: ''});
    expect(wiersze(p)).toEqual(poNowym);
  });

  it.each(KARTY)('%s: pomiar historyczny nie zmienia wieku kostnego karty', async (_nazwa, opis, wynik) => {
    const s = await sejf(), id = await s.zapisz(karta(138, opis)), przed = await s.glowa(id);
    expect(await nowyPomiar(s, id, 129)).toEqual([expect.stringContaining('Dodano wpis historyczny')]);
    const p = await s.glowa(id);
    expect(p.user).toEqual(przed.user);
    expect([p.advanced.boneAgeYears, p.advanced.boneAgeContext, p.advanced.data.boneAgeContext, p.advanced.data.boneAgeMonths])
      .toEqual([przed.advanced.boneAgeYears, przed.advanced.boneAgeContext, przed.advanced.data.boneAgeContext, przed.advanced.data.boneAgeMonths]);
    expect(wiersze(p)).toEqual({...wiersze(przed), 129: null});
    expect(odczyt(s.T.badaniaZapisu(p))).toEqual(odczyt(s.T.badaniaZapisu(przed)));
    expect(wFormularzu(p)).toEqual(wFormularzu(przed));
    expect(wFormularzu(p)).toMatchObject({badanie: wynik, prognoza: wynik});
  });

  it.each(BEZ_PUNKTOW)('Free, %s: wiek kostny zostaje w karcie bez zmian, a wiersz go nie dostaje', async (_nazwa, opis) => {
    const s = await sejf('free'), id = await s.zapisz(karta(138, opis)), przed = await s.glowa(id);
    await nowyPomiar(s, id, 144);
    const p = await s.glowa(id);
    expect(zapisany(p)).toEqual(zapisany(przed));
    expect(p.advanced.boneAgeContext).toEqual(przed.advanced.boneAgeContext);
    expect(wiersze(p)).toEqual(wiersze(przed));
    expect(p.growthBasic.data.measurements).toEqual([{uid: expect.any(String), ageMonths: 138, ageYears: 11.5, height: 134.5, weight: 29.5, dateISO: null}]);
  });
});

describe('„Scal pacjentów”', () => {
  // Karta źródłowa ma jedną wizytę w wieku 130 mies. z 9 latami, docelowa w wieku 138 mies.
  const ZRODLA = [
    ['sama liczba', {skalar: 9}, dawna(9, 130)],
    ['dawna wartość', {ctx: kontekst(dawna(9, 130))}, dawna(9, 130)],
    ['badanie z datą', {ctx: kontekst(badanie(9, 130))}, badanie(9, 130)],
  ];
  // [nazwa, karta, jej własne badanie, które jest nowsze (null: liczy się badanie źródła), kopie].
  const BEZ_POLA = [
    ['bez kontekstu', {}, null, []],
    ['z pustym kontekstem', {ctx: kontekst()}, null, []],
    ['z nowszym badaniem w wierszu', {ctx: kontekst(), wiersze: [wiersz(134, 10)]}, [10, 134, false], []],
    ['ze starszym badaniem w wierszu', {ctx: kontekst(), wiersze: [wiersz(126, 8)]}, null, []],
  ];
  const Z_POLEM = [
    ['z własnym badaniem wizyty', {ctx: kontekst(badanie(10, 138))}, [10, 138, false], []],
    ['z tą samą dawną liczbą w polu', {ctx: kontekst(dawna(9, 138))}, null, []],
    ['z tą samą dawną liczbą w polu i w późniejszym wierszu', {ctx: kontekst(dawna(9, 138)), wiersze: [wiersz(134, 9)]}, null, [134]],
    ['z tą samą liczbą bez kontekstu i w późniejszym wierszu', {skalar: 9, wiersze: [wiersz(134, 9)]}, null, [134]],
  ];
  const pary = cele => ZRODLA.flatMap(([z, opisZrodla, przejete]) => cele.map(([c, ...cel]) => [z, c, opisZrodla, przejete, ...cel]));
  const zeZrodla = przejete => [9, 130, przejete.source === 'legacy'];
  // Po odwrotnym scaleniu wizyta karty docelowej jest wierszem. Gdy ma w polu tę samą dawną liczbę, ten wiersz też jest jej kopią.
  const zKopiaWizyty = (kopie, {skalar, ctx}, odwrotnie) =>
    odwrotnie && [skalar, ctx?.current].some(w => w === 9 || w?.source === 'legacy' && w.years === 9) ? [...kopie, 138] : kopie;
  // Te same dwie karty scalone w obu kolejnościach: najpierw źródło do celu, potem cel do źródła.
  async function obieKolejnosci(s, opisZrodla, opisCelu) {
    const wynik = [];
    for (const odwrotnie of [false, true]) {
      const zrodlowa = await s.zapisz(karta(130, {...opisZrodla, nr: 2})), docelowa = await s.zapisz(karta(138, opisCelu));
      const [z, c] = odwrotnie ? [docelowa, zrodlowa] : [zrodlowa, docelowa];
      await s.scal(z, c);
      wynik.push(c);
    }
    return wynik;
  }

  it.each(pary([...BEZ_POLA, ...Z_POLEM]))('%s, karta docelowa %s: to samo badanie w obu kolejnościach', async (_z, _c, opisZrodla, przejete, opisCelu, wlasne, kopie) => {
    const s = await sejf(), wynik = wlasne || zeZrodla(przejete), glowy = [];
    for (const id of await obieKolejnosci(s, opisZrodla, opisCelu)) glowy.push(await s.glowa(id));
    for (const [i, p] of glowy.entries()) {
      // Na dzień późniejszej z obu wizyt, bo po odwrotnym scaleniu otwarta jest wcześniejsza.
      expect(odczyt(s.T.badaniaZapisu(p, {ageMonths: 138, height: 134.5, weight: 29.5}))).toEqual({badanie: wynik, prognoza: wynik, kopie: zKopiaWizyty(kopie, opisCelu, i === 1), bezCzasu: null});
      expect(wFormularzu(p)).toMatchObject(odczyt(s.T.badaniaZapisu(p)));
    }
    const [doCelu, odwrotnie] = glowy, pole = opisCelu.skalar ?? opisCelu.ctx?.current?.years ?? null;
    expect(krotko(s.T.badaniaZapisu(doCelu).badanie)).toEqual(wynik);
    expect(krotko(s.T.badaniaZapisu(odwrotnie).badanie)).toEqual(zeZrodla(przejete));
    // Liczba z karty źródłowej nie staje się wynikiem wizyty karty docelowej: zostaje „ostatnim znanym” ze swoim wiekiem.
    expect([doCelu.advanced.boneAgeYears, wFormularzu(doCelu).pole]).toEqual([pole, pole == null ? '' : String(pole)]);
    expect(doCelu.advanced.boneAgeContext.last).toEqual(przejete);
    expect(doCelu.advanced.data.boneAgeContext).toEqual(doCelu.advanced.boneAgeContext);
  });

  // Następna wizyta po scaleniu, w wieku 144 mies.: okno „+ Nowy pomiar” i formularz Gabinetu.
  async function poNastepnej(s, id, oczekiwany) {
    const zapis = kopia(await s.glowa(id)), h = formularz({pola: {age: 12, ageMonths: 0, height: 136, weight: 31}, punkty: []});
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-nowa';
    h.win.VildaBoneAge.load(zapis);
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(zapis);
    h.tabela(...zapis.advanced.data.measurements);
    expect(odczyt(h.kosc.study())).toEqual(oczekiwany);
    await nowyPomiar(s, id, 144);
    const p = await s.glowa(id);
    expect(odczyt(s.T.badaniaZapisu(p))).toEqual(oczekiwany);
    expect(wFormularzu(p)).toEqual({...oczekiwany, pole: ''});
  }

  it.each(pary([...BEZ_POLA, ...Z_POLEM]))('%s, karta docelowa %s: następna wizyta liczy to samo badanie', async (_z, _c, opisZrodla, przejete, opisCelu, wlasne, kopie) => {
    const s = await sejf(), wynik = wlasne || zeZrodla(przejete);
    // Badanie ze 134 albo 138 mies. ma wtedy do 10 miesięcy, a ze 130 mies. 14, więc nie wchodzi do prognozy.
    const [doCelu, odwrotnie] = await obieKolejnosci(s, opisZrodla, opisCelu);
    await poNastepnej(s, doCelu, {badanie: wynik, prognoza: wlasne, kopie, bezCzasu: null});
    await poNastepnej(s, odwrotnie, {badanie: wynik, prognoza: wlasne, kopie: zKopiaWizyty(kopie, opisCelu, true), bezCzasu: null});
  });

  // Karta docelowa ma już swój „ostatni znany” albo inną liczbę w polu, a miejsce na badanie bez wiersza jest jedno.
  const Z_DATA_130 = {ctx: kontekst(badanie(9, 130))}, DAWNA_130 = {ctx: kontekst(dawna(9, 130))};
  it.each([
    ['starsze badanie w wierszu', Z_DATA_130, {ctx: kontekst(null, badanie(8, 126)), wiersze: [wiersz(126, 8)]}, [9, 130, false]],
    ['starsza dawna wartość bez wiersza', DAWNA_130, {ctx: kontekst(null, dawna(8, 126))}, [9, 130, true]],
    ['ta sama dawna liczba w późniejszym wierszu', DAWNA_130, {ctx: kontekst(null, dawna(9, 138)), wiersze: [wiersz(134, 9)]}, [9, 130, true], [134]],
    ['ta sama dawna liczba we wcześniejszym wierszu', DAWNA_130, {ctx: kontekst(null, dawna(9, 138)), wiersze: [wiersz(126, 9)]}, [9, 126, true], [], [130]],
    ['ta sama dawna liczba wcześniej, a z karty źródłowej badanie z datą', Z_DATA_130, {ctx: kontekst(null, dawna(9, 138)), wiersze: [wiersz(126, 9)]}, [9, 130, false]],
    ['ta sama dawna liczba w polu i wcześniej, a z karty źródłowej badanie z datą', Z_DATA_130, {ctx: kontekst(dawna(9, 138)), wiersze: [wiersz(126, 9)]}, [9, 130, false]],
    ['nowszy wynik z datą w polu, źródło zna swój tylko jako „ostatni znany”', {ctx: kontekst(null, badanie(9, 130))}, {ctx: kontekst(badanie(10, 138))}, [10, 138, false]],
    ['nowszy dawny wynik w polu', DAWNA_130, {ctx: kontekst(dawna(8, 138))}, [8, 138, true]],
    ['nowszy dawny wynik w polu, a z karty źródłowej badanie z datą', Z_DATA_130, {ctx: kontekst(dawna(8, 138))}, [8, 138, true]],
    ['ta sama dawna liczba w polu i w późniejszym wierszu, źródło zna ją jako „ostatni znany”', {ctx: kontekst(null, dawna(9, 130))}, {ctx: kontekst(dawna(9, 138)), wiersze: [wiersz(134, 9)]}, [9, 130, true], [134]],
  ])('karta docelowa ma już swój wynik (%s): to samo badanie w obu kolejnościach i na następnej wizycie', async (_nazwa, opisZrodla, opisCelu, wynik, kopie = [], kopiaZrodla = []) => {
    const s = await sejf();
    for (const [i, id] of (await obieKolejnosci(s, opisZrodla, opisCelu)).entries()) {
      const przepisane = i ? zKopiaWizyty(kopie, opisCelu, true) : [...kopie, ...kopiaZrodla];
      expect(odczyt(s.T.badaniaZapisu(await s.glowa(id), {ageMonths: 138, height: 134.5, weight: 29.5}))).toEqual({badanie: wynik, prognoza: wynik, kopie: przepisane, bezCzasu: null});
      await poNastepnej(s, id, {badanie: wynik, prognoza: wynik[1] < 132 ? null : wynik, kopie: przepisane, bezCzasu: null});
    }
  });

  // Dwie karty: [wiek ostatniej wizyty, opis]. Wynik ma być ten sam w obu kolejnościach, na dzień późniejszej z wizyt i na następnej.
  async function scalone(s, [mA, a], [mB, b]) {
    const wynik = [];
    for (const [z, c] of [[[mA, {...a, nr: 2}], [mB, b]], [[mB, b], [mA, {...a, nr: 2}]]]) {
      const zrodlowa = await s.zapisz(karta(...z)), docelowa = await s.zapisz(karta(...c));
      await s.scal(zrodlowa, docelowa);
      wynik.push(docelowa);
    }
    return wynik;
  }
  const kosci = p => [krotko(p.badanie), p.przepisane.map(x => x.ageMonths), p.bezCzasu];
  const pGh = (miesiac, uid) => punkt('g', miesiac, 9, {weight: 29.5, height: 100 + miesiac / 4, ...(uid && {measurementUid: uid})});
  const UID2 = 'm-visit-' + wizytaId(2), DWA = [wiersz(120, 9), wiersz(126, 9)];
  it.each([
    // Punkt leczenia GH ostatniej wizyty przechodzi do drugiej karty razem z liczbą. Jest tam kopią, a nie nowym badaniem.
    ['9 lat w dwóch wierszach, w polu i w punkcie GH wizyty', [134, {ctx: kontekst(dawna(9, 134)), wiersze: DWA, punkty: [pGh(134, UID2)]}], [138, {ctx: kontekst()}], [9, 120, true]],
    ['to samo, punkt GH bez identyfikatora pomiaru', [134, {ctx: kontekst(dawna(9, 134)), wiersze: DWA, punkty: [pGh(134)]}], [138, {ctx: kontekst()}], [9, 120, true]],
    ['to samo, dawna wartość jako „ostatni znany”', [134, {ctx: kontekst(null, dawna(9, 134)), wiersze: DWA, punkty: [pGh(134, UID2)]}], [138, {ctx: kontekst()}], [9, 120, true]],
    ['sama liczba w obu kartach i w punkcie GH późniejszej', [134, {skalar: 9, punkty: [pGh(134, UID2)]}], [132, {skalar: 9}], [9, 132, true]],
    // Między pomiarami z tą samą liczbą stoi inny wynik: to dwa badania, liczy się późniejsze.
    ['9; 10; 9: dawne wartości w polach obu wizyt', [120, {ctx: kontekst(dawna(9, 120))}], [134, {ctx: kontekst(dawna(9, 134)), wiersze: [wiersz(126, 10)]}], [9, 134, true]],
    ['9; 10; 9: same liczby', [120, {skalar: 9}], [134, {skalar: 9, wiersze: [wiersz(126, 10)]}], [9, 134, true]],
    ['9 z datą; 10; dawne 9', [120, {ctx: kontekst(badanie(9, 120))}], [134, {ctx: kontekst(dawna(9, 134)), wiersze: [wiersz(126, 10)]}], [9, 134, true]],
    ['9; 9; 10; 9; 9: pierwszy pomiar późniejszego badania', [122, {ctx: kontekst(dawna(9, 122)), wiersze: [wiersz(118, 9)]}], [134, {ctx: kontekst(dawna(9, 134)), wiersze: [wiersz(126, 10), wiersz(130, 9)]}], [9, 130, true]],
    ['9; 8,5; 9 w jednej karcie, druga bez wieku kostnego', [134, {ctx: kontekst(dawna(9, 134)), wiersze: [wiersz(120, 9), wiersz(126, 8.5)]}], [138, {ctx: kontekst()}], [9, 134, true]],
    // Dawna wartość bez własnego pomiaru: ciąg z drugiej karty mówi, przy którym pomiarze stanęła pierwszy raz.
    ['„ostatni znany” bez pomiaru, w drugiej karcie 9; 10; 9', [144, {ctx: kontekst(null, dawna(9, 144))}], [134, {ctx: kontekst(), wiersze: [wiersz(117, 9), wiersz(123, 10), wiersz(127, 9)]}], [9, 127, true]],
  ])('%s: to samo badanie w obu kolejnościach i na następnej wizycie', async (_nazwa, a, b, wynik) => {
    const s = await sejf(), pozniejsza = Math.max(a[0], b[0]);
    for (const id of await scalone(s, a, b)) {
      const p = await s.glowa(id), naDzien = s.T.badaniaZapisu(p, {ageMonths: pozniejsza, height: 100 + pozniejsza / 4, weight: 29.5});
      expect([krotko(naDzien.badanie), naDzien.bezCzasu]).toEqual([wynik, null]);
      expect(kosci(wFormularzuStudium(p))).toEqual(kosci(s.T.badaniaZapisu(p)));
      await nowyPomiar(s, id, 147);
      const potem = s.T.badaniaZapisu(await s.glowa(id));
      expect([krotko(potem.badanie), potem.bezCzasu]).toEqual([wynik, null]);
    }
  });

  it.each([
    ['usunięty', (s, id) => s.usun(id, 126)],
    ['ze skasowaną liczbą', (s, id) => s.popraw(id, 126, {boneAgeYears: null})],
    ['z wiekiem sprzed pierwszego pomiaru', (s, id) => s.popraw(id, 126, {ageMonths: 118})],
  ])('po scaleniu wynik stojący między dwoma badaniami, %s: późniejsze nadal jest badaniem', async (_nazwa, zmiana) => {
    const s = await sejf(), A = [134, {ctx: kontekst(dawna(9, 134)), wiersze: [wiersz(120, 9), wiersz(126, 8.5)]}];
    for (const id of await scalone(s, A, [138, {ctx: kontekst()}])) {
      await zmiana(s, id);
      expect(krotko(s.T.badaniaZapisu(await s.glowa(id), {ageMonths: 138, height: 134.5, weight: 29.5}).badanie)).toEqual([9, 134, true]);
    }
  });

  it('badanie, które nie zmieściło się w karcie, zostaje w zapisie swojej wizyty', async () => {
    const s = await sejf();
    for (const id of await obieKolejnosci(s, Z_DATA_130, {ctx: kontekst(badanie(10, 138), badanie(8, 134))})) {
      const {badanie: liczone} = odczyt(s.T.badaniaZapisu(await s.glowa(id), {ageMonths: 138, height: 134.5, weight: 29.5}));
      const wizyty = (await s.d.v.getPatientVisits(id)).map(({payload: {user, advanced}}) => [user.age * 12 + user.ageMonths, advanced.boneAgeYears]);
      expect([liczone, wizyty.sort()]).toEqual([[10, 138, false], [[130, 9], [138, 10]]]);
    }
  });
});

// P-STRATEGIA-ZAPIS: „+ Nowy pomiar” kopiuje ostatni zapis, ale strategii i „Wzrost zakończony” nie przenosi na nową wizytę.
describe('„+ Nowy pomiar” a strategia żywieniowa', () => {
  const plan = {palFactor: 1.8, palWybrany: true, strategia: 'reduction', wzrostZakonczony: true};
  it.each([['następna wizyta', 142, {palFactor: 1.8, palWybrany: true}], ['wcześniejszy pomiar dopisany do tej wizyty', 120, plan]])('%s', async (_, miesiac, oczekiwany) => {
    const s = await sejf(), id = await s.zapisz({...karta(130), plan: {...plan}});
    await odstep();
    await nowyPomiar(s, id, miesiac);
    expect((await s.glowa(id)).plan).toEqual(oczekiwany);
  });
});
