import {afterEach, describe, expect, it} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// P-TEMPO-GH-KOPIA w sejfie: VildaGrowthHistory.tempoMeasurements zasila Kartę
// pacjenta, Historię i porównanie wizyt PRO. Dawny punkt GH bez własnego UID
// ustępuje jednemu wierszowi historii o tym samym pełnym miesiącu i wymiarach.
// Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
const gh = (id, type, ageYears, ageMonths, weight, height, extra = {}) =>
  ({id, type, ageYears, ageMonths, weight, height, boneAge:null, ...extra});
const GH = [gh('fikc-1','start',10,0,25,128.0), gh('fikc-2','continue',10,6,26.5,131.5), gh('fikc-3','continue',11,0,28,134.8)];
const ageM = p => p.ageYears * 12 + p.ageMonths;
const kopie = (extra = () => ({})) => GH.map(p => ({ageMonths:ageM(p), height:p.height, weight:p.weight, ...extra(p)}));
const ala = (rows, points = GH) => ({
  name:'Testowa Ala',
  visit:{version:1, visitId:globalThis.crypto.randomUUID(), patientId:null, clinicalDateISO:'2026-06-17',
    createdAtISO:new Date().toISOString(), origin:'explicit'},
  user:{firstName:'Ala', lastName:'Testowa', sex:'F', age:11, ageMonths:6, height:138.0, weight:29.5,
    dobISO:'2014-12-10', measuredAtISO:'2026-06-17'},
  advanced:{data:{measurements:rows}},
  ghTherapyPoints:points.map(p => ({...p})),
});
function silnik() {
  const win = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode('pro')});
  loadBrowserScript('vilda_tempo_wzrastania.js', win);
  return win;
}
const win = silnik();
const {tempoMeasurements} = win.VildaGrowthHistory;
const uidy = payload => tempoMeasurements(payload).map(p => p.uid);
// To samo wywołanie co patientVelocity() Karty pacjenta (vilda_auth_ui.js).
const karta = payload => win.VildaTempoWzrastania.policz(tempoMeasurements(payload),
  {ageMonths:138, height:138.0, weight:29.5, dateISO:'2026-06-17', uid:'m-visit-' + payload.visit.visitId}, 'F', {});

describe('P-TEMPO-GH-KOPIA • Karta pacjenta liczy tempo z jednego pomiaru na miesiąc', () => {
  it.each([
    ['kopia archiwalna wizyty', p => ({uid:'m-visit-fikc-' + p.id})],
    ['kopia po „To jeden pomiar”', p => ({uid:'m-review-' + p.id})],
    ['wiersz bez UID', () => ({})],
  ])('%s: dawny punkt GH znika, zostaje wiersz historii, tempo 6,5 cm/rok', (_, extra) => {
    const payload = ala(kopie(extra));
    const punkty = tempoMeasurements(payload);
    expect(punkty.map(p => p.ageMonths)).toEqual([120, 126, 132]);
    expect(punkty.some(p => p.ghId != null || /^gh-/.test(p.uid ?? ''))).toBe(false);
    const wynik = karta(payload);
    expect(wynik).toMatchObject({cmPerYear:6.5, gapM:12, metoda:'wiek'});
    expect(wynik.para.od.ageMonths).toBe(126);
    expect(win.VildaTempoWzrastania.formatuj(wynik)).toMatchObject({wartosc:'6,5 cm/rok', odstep:'z 12 mies.'});
  });

  it('wiersze z dniem pomiaru: ten sam wynik, liczony z dni', () => {
    const dni = {'fikc-1':'2024-12-17', 'fikc-2':'2025-06-17', 'fikc-3':'2025-12-17'};
    const payload = ala(kopie(p => ({uid:'m-review-' + p.id, dateISO:dni[p.id]})));
    expect(uidy(payload)).toEqual(['m-review-fikc-1', 'm-review-fikc-2', 'm-review-fikc-3']);
    const wynik = karta(payload);
    expect(wynik).toMatchObject({metoda:'dni', gapDays:365});
    expect(wynik.cmPerYear).toBeCloseTo(6.5, 1);
  });
});

describe('P-TEMPO-GH-KOPIA • granice reguły w sejfie', () => {
  const row = (uid, extra = {}) => ({uid, ageMonths:126, height:131.5, weight:26.5, ...extra});
  const point = (id, extra = {}) => gh(id, 'continue', 10, 6, 26.5, 131.5, extra);

  it('inny wzrost, inna masa albo inny miesiąc to osobne pomiary', () => {
    expect(uidy(ala([row('m-1')], [point('a', {height:131.7})]))).toEqual(['m-1', 'gh-a']);
    expect(uidy(ala([row('m-1')], [point('a', {weight:26.7})]))).toEqual(['m-1', 'gh-a']);
    expect(uidy(ala([row('m-1', {ageMonths:127})], [point('a')]))).toEqual(['m-1', 'gh-a']);
  });

  it('tolerancja 0,11 cm i 0,11 kg jak w obu mostkach GH; brak masy po jednej stronie nie rozdziela', () => {
    expect(uidy(ala([row('m-1', {height:131.6, weight:26.4})], [point('a')]))).toEqual(['m-1']);
    expect(uidy(ala([row('m-1', {weight:null})], [point('a')]))).toEqual(['m-1']);
    expect(uidy(ala([row('m-1')], [point('a', {weight:null})]))).toEqual(['m-1']);
  });

  it('masa tylko w punkcie: pomiar do tempa zostaje bez niej, porównanie wizyt dostaje ją obok; różne masy nie dają żadnej', () => {
    const bezMasy = [row('m-1', {weight:null})], jeden = points => tempoMeasurements(ala(bezMasy, points));
    expect(jeden([point('a')])).toEqual([{ageMonths:126, height:131.5, weight:null, uid:'m-1', dateISO:null, ghWeight:26.5}]);
    const zUid = (name, weight) => point(name, {measurementUid:'m-1', weight});
    expect(jeden([zUid('a', 26.5), zUid('b', 27)])[0].ghWeight).toBeUndefined();
    expect(jeden([zUid('a', 26.5), zUid('b', null)])[0].ghWeight).toBe(26.5);
    expect(tempoMeasurements(ala([row('m-1')], [point('a')]))[0]).not.toHaveProperty('ghWeight');
  });

  it('punkt z własnym dniem pasuje tylko do wiersza z tego dnia', () => {
    expect(uidy(ala([row('m-1', {dateISO:'2025-06-17'})], [point('a', {dateISO:'2025-06-16'})]))).toEqual(['m-1', 'gh-a']);
    expect(uidy(ala([row('m-1', {dateISO:'2025-06-17'})], [point('a', {dateISO:'2025-06-17'})]))).toEqual(['m-1']);
    expect(uidy(ala([row('m-1')], [point('a', {dateISO:'2025-06-17'})]))).toEqual(['m-1', 'gh-a']);
  });

  it('punkt z UID pasuje tylko do wiersza z tym UID', () => {
    expect(uidy(ala([row('m-pierwszy')], [point('a', {measurementUid:'m-drugi'})]))).toEqual(['m-pierwszy', 'm-drugi']);
    expect(uidy(ala([row('m-pierwszy')], [point('a', {measurementUid:'m-pierwszy'})]))).toEqual(['m-pierwszy']);
  });

  it('niejednoznaczne dopasowanie nie łączy niczego: dwa punkty do jednego wiersza albo punkt do dwóch wierszy', () => {
    expect(uidy(ala([row('m-1')], [point('a'), point('b')]))).toEqual(['m-1', 'gh-a', 'gh-b']);
    expect(uidy(ala([row('m-1'), row('m-2')], [point('a')]))).toEqual(['m-1', 'm-2', 'gh-a']);
    expect(uidy(ala([row('m-1'), row('m-2')], [point('a'), point('b')]))).toEqual(['m-1', 'm-2', 'gh-a', 'gh-b']);
    // Dwa różne miesiące to dwa jednoznaczne dopasowania.
    expect(uidy(ala([row('m-1'), row('m-2', {ageMonths:132, height:134.8, weight:28})],
      [point('a'), gh('b', 'continue', 11, 0, 28, 134.8)]))).toEqual(['m-1', 'm-2']);
  });

  it('wiersz, którego UID nosi punkt GH, należy do tego punktu; dawny punkt go nie zastępuje', () => {
    expect(uidy(ala([row('m-1')], [point('a', {measurementUid:'m-1'}), point('b')]))).toEqual(['m-1', 'gh-b']);
    // Także gdy wymiary punktu z UID różnią się od wiersza (wiersz poprawiono po zapisie punktu).
    expect(uidy(ala([row('m-1')], [point('a', {measurementUid:'m-1', height:131.9}), point('b')]))).toEqual(['m-1', 'gh-b']);
  });

  it('usunięty, unieważniony albo cudzy wiersz nie zastępuje punktu GH', () => {
    for (const extra of [{deletedAtISO:'2026-06-01'}, {invalidatedAtISO:'2026-06-01'}, {patientId:'inny'}]) {
      const payload = ala([row('m-1', extra)], [point('a')]);
      payload.visit.patientId = 'ala';
      expect(uidy(payload)).toEqual(['gh-a']);
    }
  });

  it('lustro GH w historii nadal zastępuje punkt leczenia, nie odwrotnie', () => {
    const lustro = row('m-lustro', {ghId:'a', ghSync:true});
    expect(tempoMeasurements(ala([lustro], [point('a')])).map(p => [p.uid, p.ghId])).toEqual([['gh-a', 'a']]);
  });

  // Jeden pomiar, jeden wiek kostny (decyzja właściciela 22.12.2026).
  const kostny = (list, points) => tempoMeasurements(ala(list, points)).map(p => [p.uid, p.boneAgeYears ?? null]);
  it('wiek kostny punktu GH przechodzi na wiersz, który ten punkt reprezentuje', () => {
    expect(kostny([row('m-1')], [point('a', {boneAge:9.5})])).toEqual([['m-1', 9.5]]);
    // Punkt z identyfikatorem wiersza, także po korekcie wymiarów wiersza.
    expect(kostny([row('m-1')], [point('a', {measurementUid:'m-1', boneAge:9.5})])).toEqual([['m-1', 9.5]]);
    expect(kostny([row('m-1')], [point('a', {measurementUid:'m-1', height:131.9, boneAge:9.5})])).toEqual([['m-1', 9.5]]);
    // Zapisany pomiar pozostaje nietknięty: to odczyt.
    const payload = ala([row('m-1')], [point('a', {boneAge:9.5})]), przed = JSON.stringify(payload);
    tempoMeasurements(payload);
    expect(JSON.stringify(payload)).toBe(przed);
  });

  it('własny wiek kostny wiersza ma pierwszeństwo; punkt, który nie jest kopią, zachowuje swój', () => {
    expect(kostny([row('m-1', {boneAgeYears:10})], [point('a', {boneAge:9.5})])).toEqual([['m-1', 10]]);
    expect(kostny([row('m-1', {height:131.7})], [point('a', {boneAge:9.5})])).toEqual([['m-1', null], ['gh-a', 9.5]]);
  });

  it('wartość wpisana w wierszu poza zakresem 0–20 lat nie zasłania wieku kostnego punktu; bez punktu zostaje, jak zapisano', () => {
    // Ten sam odczyt co w Analizie: 95 zamiast 9,5 to pomyłka, a nie wiek kostny.
    expect(kostny([row('m-1', {boneAgeYears:95})], [point('a', {boneAge:9.5})])).toEqual([['m-1', 9.5]]);
    expect(kostny([row('m-1', {boneAgeYears:95})], [point('a')])).toEqual([['m-1', 95]]);
    expect(kostny([row('m-1', {boneAgeYears:95})], [])).toEqual([['m-1', 95]]);
  });

  it('niepewne dopasowanie nie przenosi wieku kostnego', () => {
    // Dwa dawne punkty do jednego wiersza i jeden dawny punkt do dwóch wierszy.
    expect(kostny([row('m-1')], [point('a', {boneAge:9.5}), point('b', {boneAge:8})]))
      .toEqual([['m-1', null], ['gh-a', 9.5], ['gh-b', 8]]);
    expect(kostny([row('m-1'), row('m-2')], [point('a', {boneAge:9.5})]))
      .toEqual([['m-1', null], ['m-2', null], ['gh-a', 9.5]]);
    // Wiersz należy do punktu z jego UID; dawny punkt nie oddaje mu wieku kostnego.
    expect(kostny([row('m-1')], [point('uid', {measurementUid:'m-1'}), point('dawny', {boneAge:9.5})]))
      .toEqual([['m-1', null], ['gh-dawny', 9.5]]);
  });

  it('dwa punkty tego samego wiersza: zgodna wartość przechodzi, różne nie dają żadnej', () => {
    const para = (a, b) => [point('a', {measurementUid:'m-1', boneAge:a}), point('b', {measurementUid:'m-1', boneAge:b})];
    expect(kostny([row('m-1')], para(9.5, 9.5))).toEqual([['m-1', 9.5]]);
    expect(kostny([row('m-1')], para(9.5, null))).toEqual([['m-1', 9.5]]);
    for (const lista of [para(9.5, 8), para(8, 9.5)]) expect(kostny([row('m-1')], lista)).toEqual([['m-1', null]]);
  });

  // Ten sam odczyt co w Analizie (years() w vilda_bone_age.js, wiek-kostny-punktu-gh-odczyt.test.mjs).
  it.each([['9.5', 9.5], ['9,5', 9.5], [20, 20], [95, null], ['', null], ['?', null], [0, null], [-1, null]])(
    'wiek kostny kopii zapisany jako %j czyta się jak w Analizie', (boneAge, oczekiwany) => {
      expect(kostny([row('m-1')], [point('a', {boneAge})])).toEqual([['m-1', oczekiwany]]);
    });

  it('punkt, który nie jest kopią: liczba zapisana jako tekst działa jak w jego wierszu w Analizie', () => {
    expect(kostny([], [point('a', {boneAge:'9.5'})])).toEqual([['gh-a', 9.5]]);
    expect(kostny([], [point('a', {boneAge:'?'})])).toEqual([['gh-a', null]]);
  });

  it('dwa wiersze z jednym UID: żaden nie dostaje wieku kostnego punktu z tym UID', () => {
    expect(kostny([row('m-1'), row('m-1')], [point('a', {measurementUid:'m-1', boneAge:9.5})])).toEqual([['m-1', null], ['m-1', null]]);
  });

  it('norma tempa w Karcie korzysta z wieku kostnego punktu GH, jak przy wartości wpisanej w wierszu', () => {
    // Ten sam wybór najnowszego badania co w patientVelocity() (vilda_auth_ui.js), gdy brak „ostatniego znanego”.
    const wynik = payload => {
      const pomiary = tempoMeasurements(payload), badanie = pomiary.filter(p => p.boneAgeYears > 0).at(-1);
      return win.VildaTempoWzrastania.policz(pomiary, {ageMonths:138, height:138.0, weight:29.5, dateISO:'2026-06-17',
        uid:'m-visit-' + payload.visit.visitId}, 'F', badanie ? {boneAge:{baMonths:Math.round(badanie.boneAgeYears * 12), atAgeMonths:badanie.ageMonths}} : {});
    };
    const rows = kopie(p => ({uid:'m-visit-fikc-' + p.id}));
    const zPunktu = wynik(ala(rows, GH.map(p => p.id === 'fikc-3' ? {...p, boneAge:9.5} : p)));
    const zWiersza = wynik(ala(rows.map(r => r.ageMonths === 132 ? {...r, boneAgeYears:9.5} : r)));
    expect(zPunktu).toMatchObject({cmPerYear:6.5, basis:'boneAge', normLabel:'≥5 cm/rok — wg wieku kostnego 9 lat 6 mies.'});
    expect([zPunktu.basis, zPunktu.normLabel]).toEqual([zWiersza.basis, zWiersza.normLabel]);
    expect(wynik(ala(rows)).basis).toBe('generic');
  });

  it('dwa punkty z UID tego samego wiersza są reprezentowane przez ten wiersz', () => {
    expect(uidy(ala([row('m-1')], [point('a', {measurementUid:'m-1'}), point('b', {measurementUid:'m-1'})]))).toEqual(['m-1']);
  });

  it.each([
    ['punkt z UID i dawny punkt', [point('uid', {measurementUid:'m-1', boneAge:8}), point('dawny', {boneAge:9.5})]],
    ['dwa dawne punkty z różnym wiekiem kostnym', [point('a', {boneAge:9.5}), point('b', {boneAge:8})]],
    ['dawny punkt i punkt z innego miesiąca', [point('a', {boneAge:9.5}), gh('b', 'continue', 11, 0, 28, 134.8)]],
  ])('kolejność punktów GH i wierszy nie zmienia wyniku ani wieku kostnego: %s', (_, points) => {
    const rows = [row('m-1'), row('m-0', {ageMonths:120, height:128, weight:25}), row('m-2', {ageMonths:132, height:134.8, weight:28})];
    const widok = (r, p) => {
      const payload = ala(r, p);
      const punkty = tempoMeasurements(payload).map(x => [x.ageMonths, x.uid, x.ghId ?? null, x.boneAgeYears ?? null]).sort((x, y) =>
        x[0] - y[0] || String(x[1]).localeCompare(String(y[1])));
      return {punkty, tempo:karta(payload)?.cmPerYear ?? null};
    };
    const wzor = widok(rows, points);
    for (const [r, p] of [[rows, [...points].reverse()], [[...rows].reverse(), points], [[...rows].reverse(), [...points].reverse()]])
      expect(widok(r, p)).toEqual(wzor);
  });

  it('nie zmienia wyniku dla pomiaru bieżącej wizyty z jej UID', () => {
    const payload = ala([], [point('a', {measurementUid:'m-teraz'})]);
    payload.user.measurementUid = 'm-teraz';
    expect(uidy(payload)).toEqual([]);
  });
});

describe('P-TEMPO-GH-KOPIA • Historia po zapisie w sejfie', () => {
  it('jedna obserwacja na miesiąc, bez kopii „gh-”, z tempem przy każdym wierszu', async () => {
    const d = await urzadzenie({krypto:false});
    const {patientId} = await d.v.savePatient(ala(kopie(p => ({uid:'m-visit-fikc-' + p.id}))), {dedup:false});
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const head = (await d.v.getPatient(patientId)).snapshots[0].payload;
    expect(d.win.VildaGrowthHistory.tempoMeasurements(head).map(p => p.ageMonths)).toEqual([120, 126, 132]);
    const obs = (await d.v.listPatientTimelineEvents(patientId)).filter(e => e.type === 'measurement');
    expect(obs.map(e => e.ageMonths)).toEqual([138, 132, 126, 120]);
    expect(obs.some(e => /^gh-/.test(e.uid ?? ''))).toBe(false);
    expect(obs.slice(0, 3).every(e => Number.isFinite(e.growthVelocity))).toBe(true);
  });

  // Kopia w granicach 0,11 cm i 0,11 kg, ale o innym zapisie wymiarów niż wiersz, ma w Historii inny punkt
  // wykresu niż wiersz. Nie może wrócić jako osobny wpis tylko do odczytu; jej wiek kostny ma ten wiersz.
  it.each([
    ['punkt bez masy', {weight:null}],
    ['wzrost różni się o 0,05 cm', {height:131.55}],
    ['identyczne wymiary', {}],
    ['punkt z UID wiersza po korekcie wzrostu', {height:131.9, measurementUid:'m-visit-fikc-fikc-2'}],
  ])('kopia (%s) to w Historii tylko wiersz historii, z tempem i wiekiem kostnym', async (_, punkt) => {
    const d = await urzadzenie({krypto:false});
    const rows = kopie(p => ({uid:'m-visit-fikc-' + p.id}));
    const points = GH.map(p => p.id === 'fikc-2' ? {...p, boneAge:8, ...punkt} : p);
    const {patientId} = await d.v.savePatient(ala(rows, points), {dedup:false});
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const events = await d.v.listPatientTimelineEvents(patientId);
    const obs = events.filter(e => e.type === 'measurement');
    expect(obs.map(e => e.ageMonths)).toEqual([138, 132, 126, 120]);
    const w126 = obs.find(e => e.ageMonths === 126);
    expect(w126).toMatchObject({uid:'m-visit-fikc-fikc-2', height:131.5, boneAgeYears:8});
    expect(w126.rowRef).toBeTruthy();
    expect(Number.isFinite(w126.growthVelocity)).toBe(true);
    // Wykres i ocena trajektorii w Karcie dostają ten sam jeden pomiar z tym samym wiekiem kostnym.
    expect(events.clinicalMeasurements.filter(e => e.ageMonths === 126).map(e => [e.height, e.boneAgeYears])).toEqual([[131.5, 8]]);
    expect(events.clinicalMeasurements.filter(e => e.ageMonths !== 126).every(e => e.boneAgeYears == null)).toBe(true);
    // Zapis w sejfie nie zyskał wieku kostnego w wierszu historii.
    const head = (await d.v.getPatient(patientId)).snapshots[0].payload;
    expect(head.advanced.data.measurements.every(r => r.boneAgeYears == null)).toBe(true);
  });

  // Wymiar zapisany tylko w punkcie GH (np. masa, gdy wiersz ma sam wzrost) nie może zniknąć z Historii i wykresów masy i BMI.
  // Do tempa oba zapisy nadal liczą się raz, a wiek kostny punktu widać przy wierszu.
  it.each([
    ['masa, dawny punkt', {height:131.5}, {}, [131.5, null]],
    ['masa, punkt z UID wiersza', {height:131.5}, {measurementUid:'m-2'}, [131.5, null]],
    ['wzrost, punkt z UID wiersza', {weight:26.5}, {measurementUid:'m-2'}, [null, 26.5]],
  ])('wymiar, który ma tylko punkt GH (%s), zostaje w Historii jako osobny wpis; tempo liczy jeden pomiar', async (_, wymiar, punkt, [h, w]) => {
    const rows = kopie(p => ({uid:'m-' + p.id.slice(-1)}));
    rows[1] = {uid:'m-2', ageMonths:126, ...wymiar};
    const d = await urzadzenie({krypto:false});
    const {patientId} = await d.v.savePatient(ala(rows, GH.map(p => p.id === 'fikc-2' ? {...p, boneAge:9.5, ...punkt} : p)), {dedup:false});
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const events = await d.v.listPatientTimelineEvents(patientId);
    const wpisy = events.filter(e => e.type === 'measurement' && e.ageMonths === 126);
    expect(wpisy.map(e => [e.rowRef ? 'wiersz' : 'punkt', e.height, e.weight, e.boneAgeYears]).sort()).toEqual([
      ['punkt', 131.5, 26.5, 9.5], ['wiersz', h, w, 9.5]]);
    // Wykresy masy i BMI w Karcie dostają pełny pomiar, tak jak przed tą regułą.
    expect(events.clinicalMeasurements.filter(e => e.ageMonths === 126 && e.height === 131.5 && e.weight === 26.5)).toHaveLength(1);
    const head = (await d.v.getPatient(patientId)).snapshots[0].payload, do126 = d.win.VildaGrowthHistory.tempoMeasurements(head).filter(p => p.ageMonths === 126);
    expect(do126).toHaveLength(1);
    expect(do126[0]).toMatchObject({uid:'m-2', height:h, weight:w, boneAgeYears:9.5});
    // Tempo przy wierszu ze wzrostem i w Karcie; wpis punktu nie liczy drugiego odcinka z tego samego miesiąca.
    if (h) expect(wpisy.find(e => e.rowRef).growthVelocity).toBeCloseTo(7, 1);
    expect(wpisy.find(e => !e.rowRef).growthVelocity ?? null).toBeNull();
    expect(head.advanced.data.measurements[1]).toEqual({uid:'m-2', ageMonths:126, ...wymiar});
  });

  // Wiersz bez masy poprawiony po zapisie punktu z jego identyfikatorem. Historia pokazuje zapis punktu tak, jak go wpisano,
  // a wykres i trajektoria Karty mają jeden pomiar: wzrost i miesiąc wiersza, masę z punktu. Tak liczy Analiza.
  it.each([
    ['wzrost', {ageMonths:126, height:132.4}, {ageMonths:126, height:132.4, weight:26.5, bmi:15.1}],
    ['miesiąc', {ageMonths:125, height:131.5}, {ageMonths:125, height:131.5, weight:26.5, bmi:15.3}],
    ['masa, gdy wzrost ma tylko punkt', {ageMonths:126, weight:27.5}, {ageMonths:126, height:131.5, weight:27.5, bmi:15.9}],
  ])('wiersz poprawiony (%s), a drugi wymiar tylko w punkcie GH: kropki i trajektoria mają pomiar z wiersza', async (_, wiersz, kropka) => {
    const rows = kopie(p => ({uid:'m-' + p.id.slice(-1)})), dawne = {ageMonths:126, height:131.5, weight:26.5};
    rows[1] = {uid:'m-2', ...wiersz};
    const kropki = async (dodatkowe = []) => {
      const d = await urzadzenie({krypto:false});
      const punkty = GH.map(p => p.id === 'fikc-2' ? {...p, boneAge:9.5, measurementUid:'m-2'} : p);
      const {patientId} = await d.v.savePatient(ala([...rows, ...dodatkowe], punkty), {dedup:false});
      d.win.VildaGrowthMode = mode('pro');
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const events = await d.v.listPatientTimelineEvents(patientId);
      const widok = lista => lista.filter(e => e.type === 'measurement' && [125, 126].includes(e.ageMonths));
      expect(events.clinicalMeasurements.map(e => e.ageMonths)).toEqual(events.clinicalMeasurements.map(e => e.ageMonths).sort((x, y) => y - x));
      return {historia:widok(events), wykres:widok(events.clinicalMeasurements)};
    };
    const {historia, wykres} = await kropki();
    expect(historia.filter(e => !e.rowRef)).toEqual([expect.objectContaining({...dawne, boneAgeYears:9.5})]);
    expect(historia.filter(e => e.rowRef)).toEqual([expect.objectContaining({uid:'m-2', ...wiersz, boneAgeYears:9.5})]);
    expect(wykres).toHaveLength(2);
    expect(wykres.filter(e => e.height && e.weight)).toEqual([expect.objectContaining({...kropka, ageYears:kropka.ageMonths / 12, boneAgeYears:9.5})]);
    expect(wykres.find(e => !(e.height && e.weight))).toMatchObject(wiersz);
    // Osobne badanie o dawnych wymiarach punktu ma własną kropkę, której poprawka nie przesuwa.
    expect((await kropki([{uid:'m-9', ...dawne}])).wykres.filter(e => e.height === 131.5 && e.weight === 26.5)).toEqual([expect.objectContaining(dawne)]);
  });

  it.each([['jak zapisano', p => p], ['odwrócona', p => [...p].reverse()]])(
    'dwa dawne punkty z różnym wiekiem kostnym: wiersz Historii nie przejmuje żadnego (kolejność %s)', async (_, kolejnosc) => {
      const d = await urzadzenie({krypto:false});
      const points = kolejnosc([...GH, {...GH[1], id:'fikc-2b', boneAge:8}].map(p => p.id === 'fikc-2' ? {...p, boneAge:9.5} : p));
      const {patientId} = await d.v.savePatient(ala(kopie(p => ({uid:'m-visit-fikc-' + p.id})), points), {dedup:false});
      d.win.VildaGrowthMode = mode('pro');
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const events = await d.v.listPatientTimelineEvents(patientId);
      const w126 = events.filter(e => e.type === 'measurement' && e.ageMonths === 126);
      expect(w126.map(e => [e.uid, e.boneAgeYears ?? null]).sort()).toEqual([
        ['gh-fikc-2', 9.5], ['gh-fikc-2b', 8], ['m-visit-fikc-fikc-2', null]]);
      expect(events.clinicalMeasurements.filter(e => e.ageMonths === 126).map(e => e.boneAgeYears)).toEqual([null]);
    });

  // Kropka wykresu łączy pomiary o tym samym miesiącu i wymiarach, więc może dotyczyć kilku badań.
  const DWA = [{uid:'m-1', dateISO:'2025-06-17', boneAgeYears:10}, {uid:'m-2', dateISO:'2025-06-22'}].map(x => ({ageMonths:126, height:131.5, weight:26.5, ...x}));
  async function historia(rows, points) {
    const d = await urzadzenie({krypto:false});
    const {patientId} = await d.v.savePatient(ala(rows, points), {dedup:false});
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const events = await d.v.listPatientTimelineEvents(patientId);
    return {wpisy:Object.fromEntries(events.filter(e => e.type === 'measurement' && e.ageMonths === 126).map(e => [e.uid, e.boneAgeYears ?? null])),
      kropka:events.clinicalMeasurements.filter(e => e.ageMonths === 126).map(e => e.boneAgeYears ?? null)};
  }

  it('dwa pomiary o tych samych wymiarach: kropka ma wiek kostny późniejszego dnia, także z punktu GH', async () => {
    const punkt = [{...GH[1], measurementUid:'m-2', boneAge:9.5}], wpisy = {'m-1':10, 'm-2':9.5};
    for (const rows of [DWA, [...DWA].reverse()]) expect(await historia(rows, punkt)).toEqual({wpisy, kropka:[9.5]});
    // Późniejszy pomiar bez wieku kostnego nie zasłania wcześniejszego.
    expect(await historia(DWA, [{...punkt[0], boneAge:null}])).toEqual({wpisy:{'m-1':10, 'm-2':null}, kropka:[10]});
  });

  it('pacjent bez punktów GH: kropka z różnymi wiekami kostnymi zostaje jak dotąd', async () => {
    expect(await historia([DWA[0], {...DWA[1], boneAgeYears:9.5}], [])).toEqual({wpisy:{'m-1':10, 'm-2':9.5}, kropka:[10]});
  });

  // Kalkulator Free ma własną listę pomiarów. Wiek kostny z listy PRO nie może do niej przejść ani odwrotnie.
  it('Historia Free bez punktów GH i z nimi: wiersz nie przejmuje wieku kostnego z drugiej listy', async () => {
    for (const points of [[], [{...GH[1], boneAge:8}]]) {
      const d = await urzadzenie({krypto:false});
      const payload = ala([{uid:'m-1', ageMonths:126, height:131.5, weight:26.5}], points);
      payload.growthBasic = {data:{measurements:[{uid:'m-1', ageMonths:126, height:132.5, weight:26.5, boneAgeYears:9}]}};
      const {patientId} = await d.v.savePatient(payload, {dedup:false});
      d.win.VildaGrowthMode = mode('free');
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const w126 = (await d.v.listPatientTimelineEvents(patientId)).filter(e => e.type === 'measurement' && e.ageMonths === 126);
      expect(w126.map(e => [e.height, e.boneAgeYears ?? null]).sort()).toEqual([[131.5, points.length ? 8 : null], [132.5, 9]]);
    }
  });

  // Uszkodzony zapis: dwa wiersze z jednym UID. Sejf nie wie, którego dotyczy punkt; Historia pokazuje jak przed tą zmianą.
  it('dwa wiersze z jednym UID: Historia nie zależy od kolejności wierszy', async () => {
    const dwa = [{uid:'m-1', ageMonths:126, height:131.5, weight:26.5}, {uid:'m-1', ageMonths:126, height:131.5, weight:26.6}];
    const lista = async rows => {
      const d = await urzadzenie({krypto:false});
      const {patientId} = await d.v.savePatient(ala(rows, [{...GH[1], measurementUid:'m-1', boneAge:9.5}]), {dedup:false});
      d.win.VildaGrowthMode = mode('pro');
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const events = await d.v.listPatientTimelineEvents(patientId);
      const widok = l => l.filter(e => e.type === 'measurement' && e.ageMonths === 126).map(e => [e.uid ?? null, e.weight, e.boneAgeYears ?? null]).sort((x, y) => x[1] - y[1]);
      return {wpisy:widok(events), kropki:widok(events.clinicalMeasurements)};
    };
    const wynik = await lista(dwa);
    expect(wynik.wpisy).toEqual([['m-1', 26.5, 9.5], ['m-1', 26.6, null]]);
    expect(await lista([...dwa].reverse())).toEqual(wynik);
  });

  it('usunięty wiersz pod tym samym UID: wiek kostny zostaje przy punkcie GH w jego miesiącu, w każdej kolejności wierszy', async () => {
    const dwa = [{uid:'m-1', ageMonths:127, height:131.5, weight:26.5}, {uid:'m-1', ageMonths:126, height:131.5, weight:26.5, deletedAtISO:'2026-06-01T10:00:00.000Z'}];
    for (const rows of [dwa, [...dwa].reverse()]) {
      const d = await urzadzenie({krypto:false});
      const {patientId} = await d.v.savePatient(ala(rows, [{...GH[1], measurementUid:'m-1', boneAge:9.5}]), {dedup:false});
      d.win.VildaGrowthMode = mode('pro');
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const events = await d.v.listPatientTimelineEvents(patientId);
      for (const lista of [events.filter(e => e.type === 'measurement'), events.clinicalMeasurements])
        expect(lista.map(e => [e.ageMonths, e.boneAgeYears ?? null])).toEqual([[138, null], [127, null], [126, 9.5]]);
    }
  });

  // Wpis o leczeniu powstaje z punktu GH i stoi w Historii przy pomiarze z tego samego miesiąca. Po korekcie miesiąca
  // wiersza zostawał przy starym miesiącu jako „Brak zapisanego pomiaru”, choć pomiar był o miesiąc dalej.
  it('wpis o leczeniu stoi przy wierszu, do którego należy punkt, także po korekcie miesiąca wiersza', async () => {
    const d = await urzadzenie({krypto:false});
    const points = [{...GH[0], dose:0.7}, {...GH[1], dose:0.75, measurementUid:'m-2'}, {...GH[2], dose:0.8, height:134.85}];
    const {patientId} = await d.v.savePatient(ala(kopie(p => ({uid:'m-' + p.id.slice(-1)})), points), {dedup:false});
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const stan = async () => {
      const events = await d.v.listPatientTimelineEvents(patientId);
      const wiersze = new Set(events.filter(e => e.type === 'measurement').map(e => e.ageMonths));
      return {events, wpisy:events.filter(e => e._ghFromPoint).map(e => [e.ghPointId, e.linkedAgeMonths, wiersze.has(e.linkedAgeMonths), e._ghPointAgeMonths])};
    };
    const przed = await stan();
    expect(przed.wpisy).toEqual([['fikc-1', 120, true, undefined], ['fikc-2', 126, true, undefined], ['fikc-3', 132, true, undefined]]);
    await d.v.updateMeasurementRow(patientId, przed.events.find(e => e.uid === 'm-2').rowRef, {ageMonths:127, height:131.5, weight:26.5, dateISO:null});
    // Miesiąc punktu zostaje obok, żeby Historia nadal chowała starsze wpisy tej samej dawki.
    expect((await stan()).wpisy).toEqual([['fikc-1', 120, true, undefined], ['fikc-2', 127, true, 126], ['fikc-3', 132, true, undefined]]);
    // Bez wiersza punkt jest jedynym zapisem pomiaru i wpis wraca do swojego miesiąca.
    await d.v.deleteMeasurementRow(patientId, (await stan()).events.find(e => e.uid === 'm-2').rowRef);
    expect((await stan()).wpisy).toEqual(przed.wpisy);
  });

  it('punkt GH bez wieku kostnego nie pokazuje w Historii wieku kostnego innego pomiaru', async () => {
    const a = {...GH[1], id:'a', boneAge:9.5}, b = {...GH[1], id:'b'};
    for (const points of [[a, b], [b, a]]) expect(await historia([DWA[1]], points)).toEqual({wpisy:{'m-2':null, 'gh-a':9.5, 'gh-b':null}, kropka:[9.5]});
    expect((await historia([DWA[0]], [{...a, boneAge:null}, b])).wpisy).toEqual({'m-1':10, 'gh-a':null, 'gh-b':null});
  });
});
