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

  it('punkt z własnym dniem pasuje tylko do wiersza z tego dnia', () => {
    expect(uidy(ala([row('m-1', {dateISO:'2025-06-17'})], [point('a', {dateISO:'2025-06-16'})]))).toEqual(['m-1', 'gh-a']);
    expect(uidy(ala([row('m-1', {dateISO:'2025-06-17'})], [point('a', {dateISO:'2025-06-17'})]))).toEqual(['m-1']);
    expect(uidy(ala([row('m-1')], [point('a', {dateISO:'2025-06-17'})]))).toEqual(['m-1', 'gh-a']);
  });

  it('punkt z UID pasuje tylko do wiersza z tym UID', () => {
    expect(uidy(ala([row('m-pierwszy')], [point('a', {measurementUid:'m-drugi'})]))).toEqual(['m-pierwszy', 'm-drugi']);
    expect(uidy(ala([row('m-pierwszy')], [point('a', {measurementUid:'m-pierwszy'})]))).toEqual(['m-pierwszy']);
  });

  it('jeden wiersz historii odpowiada najwyżej jednemu punktowi GH', () => {
    expect(uidy(ala([row('m-1')], [point('a'), point('b')]))).toEqual(['m-1', 'gh-b']);
    expect(uidy(ala([row('m-1')], [point('a', {measurementUid:'m-1'}), point('b')]))).toEqual(['m-1', 'gh-b']);
    expect(uidy(ala([row('m-1'), row('m-2')], [point('a'), point('b')]))).toEqual(['m-1', 'm-2']);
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

  it('wiek kostny dawnego punktu przechodzi na wiersz, który go nie ma; wiersz z własnym go zachowuje', () => {
    const bone = list => tempoMeasurements(ala(list, [point('a', {boneAge:9.5})])).map(p => [p.uid, p.boneAgeYears ?? null]);
    expect(bone([row('m-1')])).toEqual([['m-1', 9.5]]);
    expect(bone([row('m-1', {boneAgeYears:10})])).toEqual([['m-1', 10]]);
    const linked = tempoMeasurements(ala([row('m-1')], [point('a', {boneAge:9.5, measurementUid:'m-1'})]));
    expect(linked.map(p => [p.uid, p.boneAgeYears ?? null])).toEqual([['m-1', null]]);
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
});
