import {afterEach, describe, expect, it} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT w sejfie: Historia (wpis, kropka wykresu, automatyczna obserwacja) czyta wiek kostny ze wspólnej
// reguły badaniaZapisu, a pomiar poprawiony albo usunięty w Karcie zabiera swoje badanie ze sobą.
// Prawdziwy sejf z szyfrowaniem i prawdziwy silnik tempa. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
const st = (years, atAgeMonths, extra = {}) => ({years, atAgeMonths, dateISO:null, source:'measured', ...extra});
const legacy = (years, atAgeMonths) => st(years, atAgeMonths, {source:'legacy'});
const dni = {114:'2024-06-17', 120:'2024-12-17', 126:'2025-06-17', 130:'2025-10-17', 137:'2026-05-17', 138:'2026-06-17', 144:'2026-12-17'};
const row = (ageMonths, extra = {}) => ({uid:'m-' + ageMonths, ageMonths, height:133.5, weight:26.5, dateISO:dni[ageMonths], ...extra});
const gh = (id, m, boneAge, extra = {}) => ({id, type:'continue', ageYears:Math.floor(m / 12), ageMonths:m % 12,
  height:138, weight:29.5, boneAge, dose:0.7, ...extra});
const zUid = (id, boneAge, extra) => gh(id, 138, boneAge, {measurementUid:UID, ...extra});
const stadium = (stage, ageMonths = 138) => ({pubertyAssessment:{version:1, sex:'F',
  observations:{G:null, P:null, Th:{stage, ageMonths, observedAtISO:null, source:'clinician-entry'}}}});
// Dziewczynka 11 lat 6 mies., 138 cm; rok wcześniej 133,5 cm. Tempo 4,5 cm/rok: norma „≥5” przy wieku kostnym
// poniżej 10 lat daje „do oceny”, norma „≥4” (ogólna albo wg wieku kostnego 10 lat i więcej) nie.
const karta = ({rows = [row(126)], points = [], current = null, last = null, bez = false, advanced = {}, user = {}, payload = {}} = {}) => ({
  name:'Testowa Kostka',
  visit:{version:1, visitId:VID, patientId:null, clinicalDateISO:'2026-06-17', createdAtISO:new Date().toISOString(), origin:'explicit'},
  user:{firstName:'Kostka', lastName:'Testowa', sex:'F', age:11, ageMonths:6, height:138, weight:29.5, dobISO:'2014-12-10',
    measuredAtISO:'2026-06-17', ...user},
  advanced:{...(bez ? {} : {boneAgeYears:current?.years ?? null, boneAgeContext:{version:1, current, last}}), ...advanced,
    data:{...(bez ? {} : {boneAgeContext:{version:1, current, last}}), measurements:rows}},
  ghTherapyPoints:points, ...payload,
});
const wstecz = {age:10, ageMonths:6, height:133.5, weight:26.5, measuredAtISO:'2025-06-17'};

async function zapisz(opis, tryb = 'pro', bezReguly = false) {
  const d = await urzadzenie({krypto:false});
  const {patientId} = await d.v.savePatient(karta(opis), {dedup:false});
  d.win.VildaGrowthMode = mode(tryb);
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  loadBrowserScript('vilda_puberty_assessment.js', d.win);
  const T = d.win.VildaTempoWzrastania;
  if (bezReguly) d.win.VildaTempoWzrastania = {...T, badaniaZapisu:undefined};
  const glowa = async () => (await d.v.getPatient(patientId)).snapshots[0].payload;
  const historia = async () => {
    const all = await d.v.listPatientTimelineEvents(patientId), pomiary = all.filter(e => e.type === 'measurement');
    return {all, wpisy:pomiary.map(e => [e.ageMonths, e.height, e.boneAgeYears ?? null]),
      kropki:all.clinicalMeasurements.map(e => [e.ageMonths, e.height, e.boneAgeYears ?? null]),
      konflikty:pomiary.filter(e => e.boneAgeConflict).map(e => [e.uid, e.boneAgeConflict]),
      obserwacje:all.filter(e => e.type === 'observation').map(e => e.observationType),
      opis:all.find(e => e.observationType === 'growth-slowdown')?.description || null};
  };
  // Ta sama ocena, co w Karcie pacjenta: wspólna reguła i stadium wizyty.
  const ocena = async () => {
    const s = await glowa(), u = s.user, ageMonths = u.age * 12 + u.ageMonths;
    const etap = d.win.VildaPubertyAssessment.gonadalContext(u, {sex:u.sex, currentAgeMonths:ageMonths, measuredAtISO:u.measuredAtISO, scope:'growth'});
    return T.policz(d.win.VildaGrowthHistory.tempoMeasurements(s), {ageMonths, height:u.height, weight:u.weight, dateISO:u.measuredAtISO,
      uid:u.measurementUid || UID}, u.sex, {boneAge:T.badaniaZapisu(s).norma,
      ...(etap.usableForGrowth ? {tannerStage:etap.stage, tannerKind:etap.kind, tannerAtAgeMonths:etap.ageMonths} : {})});
  };
  const wpis = async uid => (await historia()).all.find(e => e.type === 'measurement' && e.rowRef && e.uid === uid);
  return {d, v:d.v, patientId, T, glowa, historia, ocena,
    popraw:async (uid, zmiany) => { const e = await wpis(uid);
      return d.v.updateMeasurementRow(patientId, e.rowRef, {ageMonths:e.ageMonths, height:e.height, weight:e.weight, dateISO:e.dateISO, ...zmiany}); },
    usun:async uid => d.v.deleteMeasurementRow(patientId, (await wpis(uid)).rowRef),
    kontekst:async () => (await glowa()).advanced.boneAgeContext,
    badanie:async () => { const b = T.badaniaZapisu(await glowa()).badanie; return b && [b.lata, b.atAgeMonths, b.zrodlo]; }};
}

describe('Historia: wiek kostny pomiaru tej wizyty', () => {
  it('pole wizyty widać we wpisie i na wykresie, a obserwacja zgadza się z oceną w Karcie', async () => {
    const k = await zapisz({current:st(9, 138)}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, 9], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.obserwacje).toEqual(['growth-slowdown']);
    expect(h.opis).toContain('≥5 cm/rok — wg wieku kostnego 9 lat');
    expect(await k.ocena()).toMatchObject({basis:'boneAge', slow:true});
  });

  it('pole 11, punkt GH tej wizyty 9,5: jeden wpis z 11, bez spowolnienia, z obiema wartościami do ostrzeżenia', async () => {
    const k = await zapisz({current:st(11, 138), points:[zUid('n', 9.5)]}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, 11], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.obserwacje).toEqual([]);
    expect(h.konflikty).toEqual([[UID, {liczona:11, wPunktach:[9.5]}]]);
    expect((await k.ocena()).slow).toBe(false);
  });

  it('dawny punkt GH równy pomiarowi wizyty nie jest drugim wpisem, a jego wiek kostny należy do wizyty', async () => {
    for (const extra of [{}, {height:138.05}]) {
      const k = await zapisz({points:[gh('o', 138, 9.5, extra)]}), h = await k.historia();
      expect(h.wpisy).toEqual([[138, 138, 9.5], [126, 133.5, null]]);
      expect(h.kropki).toEqual(h.wpisy);
      expect(h.obserwacje).toEqual(['growth-slowdown']);
      expect(h.konflikty).toEqual([]);
      await sprzatnij();
    }
  });

  it('dawny punkt GH zostaje osobnym wpisem, gdy ma masę, której wizyta nie ma, a równy wierszowi historii należy do wiersza', async () => {
    const masa = await zapisz({points:[gh('o', 138, 9.5)], user:{weight:null}});
    expect((await masa.historia()).wpisy).toEqual([[138, 138, 9.5], [138, 138, 9.5], [126, 133.5, null]]);
    await sprzatnij();
    const wiersz = await zapisz({points:[gh('o', 138, 9.5)], rows:[row(126), row(138, {height:138, weight:29.5, dateISO:undefined})]});
    const pomiary = (await wiersz.historia()).all.filter(e => e.type === 'measurement');
    expect(Object.fromEntries(pomiary.map(e => [e.uid, e.boneAgeYears ?? null]))).toEqual({[UID]:null, 'm-138':9.5, 'm-126':null});
  });

  it('po korekcie dzisiejszego pomiaru punkt GH tej wizyty nie zostawia starego wpisu, a jego notatka stoi przy pomiarze', async () => {
    const k = await zapisz({points:[zUid('n', 9.5)]});
    await k.popraw(UID, {height:138.4, ageMonths:137, dateISO:dni[137]});
    const h = await k.historia();
    expect(h.wpisy).toEqual([[137, 138.4, 9.5], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.all.filter(e => e._ghFromPoint).map(e => [e.linkedAgeMonths, e._ghPointAgeMonths])).toEqual([[137, 138]]);
  });

  it('punkty GH wizyty z różnym wynikiem: brak wartości i konflikt, a nie starsze badanie', async () => {
    const k = await zapisz({rows:[row(126, {boneAgeYears:8.5})], points:[zUid('a', 9), zUid('b', 11)]}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [126, 133.5, 8.5]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.konflikty).toEqual([[UID, {liczona:null, wPunktach:[9, 11]}]]);
    expect(h.obserwacje).toEqual([]);
  });

  it('pomiar, który przejął miejsce wizyty: wpis pokazuje wartość jego wiersza, także gdy punkty GH mają inny wynik', async () => {
    const rows = [row(114, {height:128.5}), {uid:'m-w', ageMonths:138, height:138, weight:29.5, dateISO:dni[138], boneAgeYears:9}];
    const punkt = (id, ba) => gh(id, 138, ba, {measurementUid:'m-w'});
    const sam = await zapisz({rows, user:{measurementUid:'m-w'}});
    expect((await sam.historia()).wpisy).toEqual([[138, 138, 9], [114, 128.5, null]]);
    await sprzatnij();
    const rozne = await zapisz({rows, user:{measurementUid:'m-w'}, points:[punkt('a', 9.5), punkt('b', 8)]});
    expect(await rozne.historia()).toMatchObject({wpisy:[[138, 138, 9], [114, 128.5, null]], konflikty:[['m-w', {liczona:9, wPunktach:[9.5, 8]}]]});
  });

  it('wiersz historii z identyfikatorem pomiaru wizyty: przy pustym polu jego wartość jest wiekiem kostnym wizyty', async () => {
    const rows = [row(126), {uid:UID, ageMonths:138, height:138, weight:29.5, dateISO:dni[138], boneAgeYears:9}];
    const pusty = await zapisz({rows}), h = await pusty.historia();
    expect(h.wpisy).toEqual([[138, 138, 9], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.obserwacje).toEqual(['growth-slowdown']);
    expect(await pusty.ocena()).toMatchObject({basis:'boneAge', slow:true});
    await sprzatnij();
    const wPolu = await zapisz({rows, current:st(11, 138)});
    expect(await wPolu.historia()).toMatchObject({wpisy:[[138, 138, 11], [126, 133.5, null]], obserwacje:[]});
    await sprzatnij();
    // Ta sama liczba bez daty badania, przepisana do tego wiersza z pomiaru sprzed dwóch lat, nie jest badaniem tej wizyty.
    const dawna = await zapisz({rows:[row(114, {height:128.5, boneAgeYears:9}), ...rows], current:legacy(9, 138)}), d = await dawna.historia();
    expect(d.wpisy).toEqual([[138, 138, null], [126, 133.5, null], [114, 128.5, 9]]);
    expect(d.kropki).toEqual(d.wpisy);
    expect(d.obserwacje).toEqual([]);
  });

  it('dawna wartość bez daty z pola wizyty jest jej badaniem, gdy ta liczba nie stoi przy wcześniejszym pomiarze', async () => {
    const k = await zapisz({current:legacy(9, 138)}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, 9], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.obserwacje).toEqual(['growth-slowdown']);
    await sprzatnij();
    // Kopia z pomiaru sprzed dwóch lat i wartość, o której nie wiadomo, w której wizycie ją zapisano.
    for (const [opis, wczesniej] of [[{rows:[row(114, {height:128.5, boneAgeYears:9}), row(126)], current:legacy(9, 138)}, 9],
      [{rows:[row(114, {height:128.5}), row(126)], last:legacy(9, null)}, null]]) {
      const inna = await zapisz(opis), i = await inna.historia();
      expect(i.wpisy).toEqual([[138, 138, null], [126, 133.5, null], [114, 128.5, wczesniej]]);
      expect(i.obserwacje).toEqual([]);
      await sprzatnij();
    }
  });
});

describe('Historia: różne wieki kostne wcześniejszego pomiaru', () => {
  const punkt = (id, ba, extra) => gh(id, 126, ba, {height:133.5, weight:26.5, ...extra});
  it('wpis pokazuje, która wartość się liczy i co jest w punktach GH', async () => {
    const k = await zapisz({rows:[row(126, {boneAgeYears:9})], points:[punkt('a', 9.5, {measurementUid:'m-126'})]});
    expect((await k.historia()).konflikty).toEqual([['m-126', {liczona:9, wPunktach:[9.5]}]]);
    await sprzatnij();
    // Wiersz bez identyfikatora i dawny punkt; pusty wiersz i dwa różne punkty; zgodne wartości.
    const bez = await zapisz({rows:[row(126, {boneAgeYears:9, uid:undefined})], points:[punkt('a', 9.5)]});
    expect((await bez.historia()).konflikty).toEqual([[null, {liczona:9, wPunktach:[9.5]}]]);
    await sprzatnij();
    const pusty = await zapisz({points:[punkt('a', 9.5, {measurementUid:'m-126'}), punkt('b', 8, {measurementUid:'m-126'})]});
    expect((await pusty.historia()).konflikty).toEqual([['m-126', {liczona:null, wPunktach:[9.5, 8]}]]);
    await sprzatnij();
    const zgodne = await zapisz({rows:[row(126, {boneAgeYears:9})], points:[punkt('a', '9,0', {measurementUid:'m-126'})]});
    expect((await zgodne.historia()).konflikty).toEqual([]);
  });

  it('dawna wartość bez daty: wiek kostny pokazuje jej pierwszy pomiar, a kopia nic albo wartość swojego punktu GH', async () => {
    const rows = [row(114, {boneAgeYears:8}), row(120, {boneAgeYears:12, height:130}), row(126, {boneAgeYears:12})];
    const k = await zapisz({rows, last:legacy(12, 138)}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [126, 133.5, null], [120, 130, 12], [114, 133.5, 8]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect((await k.glowa()).advanced.data.measurements.map(r => r.boneAgeYears)).toEqual([8, 12, 12]);
    await sprzatnij();
    const zPunktem = await zapisz({rows, last:legacy(12, 138), points:[punkt('a', 9.5, {measurementUid:'m-126'})]}), z = await zPunktem.historia();
    expect(z.wpisy).toEqual([[138, 138, null], [126, 133.5, 9.5], [120, 130, 12], [114, 133.5, 8]]);
    expect(z.kropki).toEqual(z.wpisy);
    expect(z.konflikty).toEqual([['m-126', {liczona:9.5, wPunktach:[9.5], wiersz:12}]]);
    await sprzatnij();
    // Kopia przy pomiarze późniejszym niż wizyta wpisana z datą wsteczną.
    const pozniejszy = await zapisz({rows:[row(120, {boneAgeYears:12, height:130}), row(138, {boneAgeYears:12})], user:wstecz, last:legacy(12, 138)});
    expect((await pozniejszy.historia()).wpisy).toEqual([[138, 133.5, null], [126, 133.5, null], [120, 130, 12]]);
    await sprzatnij();
    const free = await zapisz({rows, last:legacy(12, 138)}, 'free');
    expect((await free.d.v.listPatientTimelineEvents(free.patientId)).filter(e => e.boneAgeConflict)).toEqual([]);
  });

  it('dawna wartość bez daty w punktach GH bez wiersza: pokazuje ją pierwszy punkt, kopia nie, inna wartość zostaje', async () => {
    const pierwszy = punkt('a', 12, {ageYears:10, ageMonths:0, height:130, weight:25});
    const kolejny = ba => punkt('b', ba, {ageMonths:10, height:135, weight:27});
    const k = await zapisz({rows:[row(114, {boneAgeYears:8})], last:legacy(12, 138), points:[pierwszy, kolejny(12)]}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [130, 135, null], [120, 130, 12], [114, 133.5, 8]]);
    expect(h.kropki).toEqual(h.wpisy);
    await sprzatnij();
    const inny = await zapisz({rows:[row(114, {boneAgeYears:8})], last:legacy(12, 138), points:[pierwszy, kolejny(9.5)]});
    expect((await inny.historia()).wpisy).toEqual([[138, 138, null], [130, 135, 9.5], [120, 130, 12], [114, 133.5, 8]]);
  });

  it('pole wizyty i jej własny wiersz z inną wartością: wpis wizyty pokazuje obie', async () => {
    const k = await zapisz({rows:[row(126), {uid:UID, ageMonths:138, height:138, weight:29.5, dateISO:dni[138], boneAgeYears:9}], current:st(11, 138)});
    expect((await k.historia()).konflikty).toEqual([[UID, {liczona:11, wPunktach:[], wiersz:9}]]);
  });

  it('także przy pomiarze późniejszym niż wizyta wpisana z datą wsteczną', async () => {
    const k = await zapisz({user:wstecz, rows:[row(114, {height:128.5}), row(138, {height:138, weight:29.5, boneAgeYears:11})],
      points:[gh('a', 138, 9.5, {measurementUid:'m-138'})]});
    expect((await k.historia()).konflikty).toEqual([['m-138', {liczona:11, wPunktach:[9.5]}]]);
  });
});

describe('Historia: kilka punktów GH jednego pomiaru, który nie ma wiersza', () => {
  const para = lata => lata.map((ba, i) => gh('p' + i, 130, ba, {height:135, weight:27, measurementUid:'m-gh'}));
  it.each([[[9, 11]], [[11, 9]]])('różne wartości %j: wpis bez wartości i z konfliktem', async lata => {
    const k = await zapisz({points:para(lata), rows:[row(126, {boneAgeYears:8.5})]}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [130, 135, null], [126, 133.5, 8.5]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.konflikty).toEqual([['m-gh', {liczona:null, wPunktach:lata}]]);
    expect(h.obserwacje).toEqual([]);
  });

  it.each([[[null, 9]], [[9, null]], [['9,0', 9]]])('zgodne wartości %j: jeden wpis z 9', async lata => {
    const k = await zapisz({points:para(lata)}), h = await k.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [130, 135, 9], [126, 133.5, null]]);
    expect(h.kropki).toEqual(h.wpisy);
    expect(h.konflikty).toEqual([]);
  });
});

describe('Automatyczna obserwacja: badanie, które się liczy dla najnowszego pomiaru', () => {
  it.each([
    ['wiersz sprzed 12 miesięcy', {rows:[row(126, {boneAgeYears:9})]}, true],
    ['ostatni znany sprzed 12 miesięcy', {last:st(9, 126)}, true],
    ['ostatni znany sprzed 13 miesięcy', {last:st(9, 125)}, false],
    ['dawna wartość bez daty z wizyty sprzed 12 miesięcy', {last:legacy(9, 126)}, true],
    ['dawna wartość bez daty z wizyty sprzed 13 miesięcy', {last:legacy(9, 125)}, false],
    ['kopia sprzed 12 miesięcy, pierwszy pomiar sprzed 18', {rows:[row(120, {boneAgeYears:9, height:130}), row(126, {boneAgeYears:9})], last:legacy(9, 138)}, false],
    ['dawna wartość, o której nie wiadomo, w której wizycie ją zapisano', {last:legacy(9, null)}, false],
    ['badanie późniejsze niż pomiar', {last:st(9, 144)}, false],
  ])('%s', async (_, opis, wolne) => {
    const k = await zapisz(opis);
    expect((await k.historia()).obserwacje).toEqual(wolne ? ['growth-slowdown'] : []);
    expect((await k.ocena()).slow).toBe(wolne);
  });

  it('wizyta z datą wsteczną: najnowszy wiersz jest oceniany swoim badaniem, bez stadium i badania wizyty', async () => {
    const rows = extra => [row(114, {height:128.5}), row(138, {height:138, weight:29.5, ...extra})];
    const wlasne = await zapisz({user:{...wstecz, ...stadium(4, 126)}, current:st(9, 126), rows:rows({boneAgeYears:11})});
    expect((await wlasne.historia()).obserwacje).toEqual([]);
    await sprzatnij();
    // Bez własnego badania liczy się badanie sprzed 12 miesięcy, z wizyty. Stadium wizyty nie należy do tego pomiaru.
    const wizyty = await zapisz({user:{...wstecz, ...stadium(4, 126)}, current:st(9, 126), rows:rows({})});
    expect((await wizyty.historia()).opis).toContain('≥5 cm/rok — wg wieku kostnego 9 lat');
  });

  it('najnowszy wiersz z miesiąca wizyty jest oceniany własnym badaniem, a nie wartością z pola wizyty', async () => {
    const h = await (await zapisz({rows:[row(126, {height:131.5, dateISO:null}), row(138, {uid:'m-x', height:136.1, weight:28, boneAgeYears:9, dateISO:'2026-06-25'})],
      current:st(11, 138), user:{height:136, measuredAtISO:'2026-06-10'}})).historia();
    expect(h.wpisy).toEqual([[138, 136.1, 9], [138, 136, 11], [126, 131.5, null]]);
    expect(h.opis).toContain('≥5 cm/rok — wg wieku kostnego 9 lat');
  });

  it('wizyta z datą wsteczną, której punkty GH mają różny wynik: najnowszy pomiar nie dostaje starszego badania', async () => {
    const opis = lata => ({user:{age:10, ageMonths:10, height:135, weight:27, measuredAtISO:dni[130]},
      rows:[row(126, {boneAgeYears:9}), row(138, {height:138, weight:29.5})],
      points:lata.map((ba, i) => gh('p' + i, 130, ba, {height:135, weight:27, measurementUid:UID}))});
    const rozne = await zapisz(opis([9.5, 11])), h = await rozne.historia();
    expect(h.wpisy).toEqual([[138, 138, null], [130, 135, null], [126, 133.5, 9]]);
    expect(h.konflikty).toEqual([[UID, {liczona:null, wPunktach:[9.5, 11]}]]);
    expect(h.obserwacje).toEqual([]);
    await sprzatnij();
    const zgodne = await zapisz(opis([9.5, 9.5]));
    expect((await zgodne.historia()).opis).toContain('≥5 cm/rok — wg wieku kostnego 9 lat 6 mies.');
  });

  it('stadium pokwitania tej wizyty liczy się tak jak w Karcie', async () => {
    const trzy = await zapisz({current:st(9, 138), user:stadium(3)});
    expect((await trzy.historia()).obserwacje).toEqual([]);
    expect(await trzy.ocena()).toMatchObject({basis:'tanner23', slow:false});
    await sprzatnij();
    const cztery = await zapisz({user:{height:136.5, ...stadium(4)}});
    expect((await cztery.historia()).obserwacje).toEqual([]);
    expect(await cztery.ocena()).toMatchObject({basis:'tanner45', slow:false});
  });
});

describe('Granice odczytu', () => {
  it('otwarcie Historii nie zmienia zapisu', async () => {
    const k = await zapisz({current:legacy(12, 138), rows:[row(126, {boneAgeYears:12})], points:[gh('o', 138, 9.5), gh('w', 126, 9)]});
    const przed = await k.v.getPatient(k.patientId);
    await k.historia();
    expect(await k.v.getPatient(k.patientId)).toEqual(przed);
  });

  it('odczyt przypisuje dawną wartość do pierwszego pomiaru, ale niczego przy tym nie zapisuje', async () => {
    for (const opis of [{rows:[row(120, {boneAgeYears:9, height:130}), row(126, {boneAgeYears:9})], current:legacy(9, 138)}, {bez:true, advanced:{boneAgeYears:9}}]) {
      const k = await zapisz(opis), przed = await k.v.getPatient(k.patientId), wizyty = await k.v.getPatientVisits(k.patientId);
      const karta = await k.glowa(), kopia = JSON.stringify(karta);
      expect(k.T.badaniaZapisu(karta).badanie).toMatchObject({lata:9, atAgeMonths:opis.bez ? 138 : 120, przyjete:true});
      k.T.badaniaZapisu(karta, {ageMonths:130, height:135, weight:27});
      expect(JSON.stringify(karta)).toBe(kopia);
      await k.historia();
      await k.ocena();
      expect(await k.v.getPatient(k.patientId)).toEqual(przed);
      expect(await k.v.getPatientVisits(k.patientId)).toEqual(wizyty);
      expect(JSON.stringify(przed)).not.toContain('undated');
      await sprzatnij();
    }
  });

  it('Free i strona bez wspólnej reguły: wynik jak dotąd', async () => {
    const opis = {current:st(9, 138), points:[gh('o', 138, 9.5)], user:stadium(4)};
    const bez = await zapisz(opis, 'pro', true), h = await bez.historia();
    expect(h.wpisy).toEqual([[138, 138, 9.5], [138, 138, 9.5], [126, 133.5, null]]);
    expect(h.konflikty).toEqual([]);
    await sprzatnij();
    const free = await zapisz({current:st(9, 138), payload:{growthBasic:{data:{measurements:[row(126)]}}}}, 'free');
    expect(await free.historia()).toMatchObject({wpisy:[[138, 138, null], [126, 133.5, null]], konflikty:[], obserwacje:[]});
  });
});

describe('Poprawka pomiaru: wiek kostny tej wizyty', () => {
  it('wpisana liczba trafia do pola wizyty i od razu się liczy', async () => {
    const k = await zapisz({current:st(9, 138), last:st(8, 120)});
    await k.popraw(UID, {boneAgeYears:10});
    const {advanced} = await k.glowa(), kontekst = {version:1, current:st(10, 138, {id:expect.any(String)}), last:st(8, 120)};
    expect(advanced).toMatchObject({boneAgeYears:10, boneAgeContext:kontekst, data:{boneAgeContext:kontekst, boneAgeMonths:120}});
    expect(await k.historia()).toMatchObject({wpisy:[[138, 138, 10], [126, 133.5, null]], obserwacje:[]});
  });

  it('null usuwa wartość, a wiek kostny punktu GH tego pomiaru znów się liczy', async () => {
    const k = await zapisz({current:st(11, 138), points:[zUid('n', 9.5)]});
    await k.popraw(UID, {boneAgeYears:null});
    expect((await k.glowa()).advanced).toMatchObject({boneAgeYears:null, boneAgeContext:{current:null, last:null}, data:{boneAgeMonths:null}});
    expect(await k.historia()).toMatchObject({wpisy:[[138, 138, 9.5], [126, 133.5, null]], konflikty:[]});
  });

  it('ta sama liczba wpisana jeszcze raz pozostaje tym samym badaniem', async () => {
    const k = await zapisz({current:st(9, 138, {id:'b-1', dateISO:dni[138]}), last:st(8, 120)});
    await k.popraw(UID, {boneAgeYears:9, ageMonths:137, dateISO:dni[137]});
    expect(await k.kontekst()).toEqual({version:1, current:st(9, 137, {id:'b-1', dateISO:dni[137]}), last:st(8, 120)});
  });

  it('zmiana daty zabiera badanie wizyty, także dawną wartość bez daty, która jest badaniem tej wizyty', async () => {
    const k = await zapisz({current:st(9, 138, {id:'b-1', dateISO:dni[138]}), last:st(8, 120)});
    await k.popraw(UID, {ageMonths:137, dateISO:dni[137]});
    expect(await k.kontekst()).toEqual({version:1, current:st(9, 137, {id:'b-1', dateISO:dni[137]}), last:st(8, 120)});
    expect((await k.glowa()).advanced.boneAgeYears).toBe(9);
    expect((await k.historia()).opis).toContain('≥5 cm/rok — wg wieku kostnego 9 lat');
    await sprzatnij();
    const dawna = await zapisz({current:legacy(9, 138)});
    await dawna.popraw(UID, {ageMonths:137, dateISO:dni[137]});
    expect(await dawna.kontekst()).toEqual({version:1, current:legacy(9, 137), last:null});
    expect(await dawna.badanie()).toEqual([9, 137, 'wizyta']);
    expect((await dawna.historia()).wpisy).toEqual([[137, 138, 9], [126, 133.5, null]]);
  });

  it('zmiana daty wizyty, której pole ma tylko kopię: badaniem zostaje pierwszy pomiar', async () => {
    const k = await zapisz({rows:[row(114, {height:128.5, boneAgeYears:9}), row(126)], current:legacy(9, 138)});
    await k.popraw(UID, {ageMonths:137, dateISO:dni[137]});
    expect((await k.kontekst()).current).toEqual(legacy(9, 137));
    expect(await k.badanie()).toEqual([9, 114, 'historia']);
    expect((await k.historia()).wpisy).toEqual([[137, 138, null], [126, 133.5, null], [114, 128.5, 9]]);
  });

  it('nowe badanie zastępuje dawną wartość, którą miała tylko ta wizyta; gdy stoi też przy innym pomiarze, zostaje w karcie', async () => {
    for (const opis of [{current:legacy(12, 138)}, {bez:true, advanced:{boneAgeYears:12}}]) {
      const k = await zapisz(opis);
      await k.popraw(UID, {boneAgeYears:9});
      expect(await k.kontekst()).toEqual({version:1, current:st(9, 138, {id:expect.any(String)}), last:null});
      expect(await k.badanie()).toEqual([9, 138, 'wizyta']);
      await k.popraw(UID, {boneAgeYears:null});
      expect([await k.badanie(), (await k.historia()).wpisy]).toEqual([null, [[138, 138, null], [126, 133.5, null]]]);
      await sprzatnij();
      const obok = await zapisz({...opis, rows:[row(126, {boneAgeYears:12})]});
      await obok.popraw(UID, {boneAgeYears:9});
      expect(await obok.kontekst()).toEqual({version:1, current:st(9, 138, {id:expect.any(String)}), last:legacy(12, 138),
        undated:[{years:12, atAgeMonths:138, copies:[{uid:'m-126', atAgeMonths:126}, {uid:UID, atAgeMonths:138}], first:[{uid:'m-126', atAgeMonths:126}], named:[]}]});
      await obok.popraw(UID, {boneAgeYears:null});
      expect(await obok.badanie()).toEqual([12, 126, 'historia']);
      await sprzatnij();
    }
  });

  it('poprawka samego wzrostu nie rusza wieku kostnego', async () => {
    for (const opis of [{current:st(9, 138, {dateISO:dni[137]}), last:st(8, 126, {dateISO:dni[126]}), rows:[row(126, {boneAgeYears:8, dateISO:undefined})]},
      {bez:true, advanced:{boneAgeYears:12}}]) {
      const k = await zapisz(opis), {advanced} = await k.glowa(), bone = a => JSON.stringify([a.boneAgeYears, a.boneAgeContext, a.data.boneAgeContext, a.data.boneAgeMonths]);
      await k.popraw(UID, {height:138.4});
      await k.popraw('m-126', {height:133.6});
      const po = (await k.glowa()).advanced;
      expect(bone(po)).toBe(bone(advanced));
      expect(po.data.measurements[0].boneAgeYears).toBe(advanced.data.measurements[0].boneAgeYears);
      await sprzatnij();
    }
  });
});

describe('Poprawka i usunięcie wcześniejszego pomiaru: „ostatni znany” idzie za nim', () => {
  const opis = {rows:[row(114, {height:128.5}), row(126, {boneAgeYears:9})], last:st(9, 126, {id:'b-1', dateISO:dni[126]})};
  it('poprawiona wartość i data', async () => {
    const k = await zapisz(opis);
    await k.popraw('m-126', {boneAgeYears:10.5});
    expect((await k.glowa()).advanced).toMatchObject({boneAgeContext:{current:null, last:st(10.5, 126, {id:'b-1', dateISO:dni[126]})}, data:{boneAgeMonths:126}});
    expect(await k.badanie()).toEqual([10.5, 126, 'historia']);
    await k.popraw('m-126', {ageMonths:120, dateISO:dni[120]});
    expect((await k.kontekst()).last).toEqual(st(10.5, 120, {id:'b-1', dateISO:dni[120]}));
    expect(await k.badanie()).toEqual([10.5, 120, 'historia']);
  });

  it('badanie przeniesione na 18 miesięcy przed wizytą nie wchodzi już do normy tempa', async () => {
    const k = await zapisz(opis);
    await k.popraw('m-126', {ageMonths:120, dateISO:dni[120]});
    expect(k.T.badaniaZapisu(await k.glowa()).norma).toEqual({baMonths:108, atAgeMonths:120});
    expect((await k.kontekst()).last).toMatchObject({years:9, atAgeMonths:120});
  });

  it.each([['wyczyszczony wiek kostny', k => k.popraw('m-126', {boneAgeYears:null})], ['usunięty pomiar', k => k.usun('m-126')]])(
    '%s: badanie znika wszędzie', async (_, zmien) => {
      const k = await zapisz(opis);
      await zmien(k);
      expect(await k.kontekst()).toEqual({version:1, current:null, last:null});
      expect((await k.glowa()).advanced.data.boneAgeMonths).toBe(null);
      expect(await k.badanie()).toBe(null);
      expect((await k.historia()).wpisy.map(w => w[2])).not.toContain(9);
    });

  it('wartość z punktu GH pomiaru też zabiera „ostatni znany”', async () => {
    const k = await zapisz({rows:[row(126)], points:[gh('a', 126, 9, {height:133.5, weight:26.5, measurementUid:'m-126'})], last:st(9, 126)});
    await k.popraw('m-126', {ageMonths:120, dateISO:dni[120]});
    expect((await k.kontekst()).last).toEqual(st(9, 120));
    expect(await k.badanie()).toEqual([9, 120, 'historia']);
  });

  it('dawna kopia zasłonięta poprawionym wierszem nie wraca, gdy wiersz zmienia miesiąc albo traci wartość', async () => {
    const poprawiony = {...opis, rows:[row(114, {height:128.5}), row(126, {boneAgeYears:10.5})]};
    for (const zmien of [k => k.popraw('m-126', {ageMonths:120, dateISO:dni[120]}), k => k.popraw('m-126', {boneAgeYears:null}), k => k.usun('m-126')]) {
      const k = await zapisz(poprawiony);
      await zmien(k);
      expect((await k.kontekst()).last).toBe(null);
      await sprzatnij();
    }
  });

  it('dawna wartość bez daty i badanie innego miesiąca zostają w „ostatnim znanym” bez zmian', async () => {
    // Za pomiarem idzie odczyt dawnej wartości: poprawiony pomiar jest jej badaniem, a skasowana wszędzie już nie wraca.
    // Dochodzi tylko spis pomiarów z tą liczbą.
    for (const [last, po, spis] of [[legacy(9, 126), [[9, 120, 'historia'], null, null], {undated:[expect.objectContaining({years:9, copies:[{uid:'m-126', atAgeMonths:120}]})]}],
      [st(9, 130), [[9, 130, 'wczesniejsza-wizyta'], [9, 130, 'wczesniejsza-wizyta'], [9, 130, 'wczesniejsza-wizyta']], {}]]) {
      const k = await zapisz({...opis, last}), przed = await k.kontekst(), wyniki = [];
      for (const zmien of [() => k.popraw('m-126', {ageMonths:120, dateISO:dni[120]}), () => k.popraw('m-126', {boneAgeYears:null}), () => k.usun('m-126')]) {
        await zmien();
        wyniki.push(await k.badanie());
      }
      expect(wyniki).toEqual(po);
      expect(k.T.badaniaZapisu(await k.glowa()).bezCzasu).toBe(null);
      expect(await k.kontekst()).toEqual({...przed, ...spis});
      await sprzatnij();
    }
  });
});

describe('Usunięcie pomiaru tej wizyty', () => {
  it('badanie wizyty znika, a wiek kostny wcześniejszego wiersza jest wiekiem kostnym jego pomiaru', async () => {
    const k = await zapisz({current:st(11, 138), last:st(9, 126), rows:[row(114, {height:128.5, boneAgeYears:8}), row(126, {boneAgeYears:9})]});
    await k.usun(UID);
    const {advanced} = await k.glowa();
    expect(advanced).toMatchObject({boneAgeYears:9, boneAgeContext:{current:st(9, 126), last:null}, data:{boneAgeMonths:108}});
    expect(await k.badanie()).toEqual([9, 126, 'wizyta']);
    expect((await k.historia()).wpisy).toEqual([[126, 133.5, 9], [114, 128.5, 8]]);
  });

  it('bez wieku kostnego w wierszu nic nie zostaje z usuniętej wizyty', async () => {
    const k = await zapisz({current:st(11, 138)});
    await k.usun(UID);
    expect(await k.kontekst()).toEqual({version:1, current:null, last:null});
    expect((await k.glowa()).advanced).toMatchObject({boneAgeYears:null, data:{boneAgeMonths:null}});
  });

  it('dawna wartość w wierszu, który zajmuje miejsce wizyty: pierwszy pomiar jest badaniem, a kopia nie', async () => {
    const pierwszy = {boneAgeYears:12, height:130}, dawne = [{last:legacy(12, 126)}, {current:legacy(12, 138)}, {bez:true, advanced:{boneAgeYears:12}}];
    for (const opis of dawne) {
      const sam = await zapisz({...opis, rows:[row(126, {boneAgeYears:12})]});
      await sam.usun(UID);
      expect(sam.T.badaniaZapisu(await sam.glowa())).toMatchObject({badanie:{lata:12, atAgeMonths:126, przyjete:true}, wizyta:{lata:12}, bezCzasu:null});
      expect((await sam.historia()).wpisy).toEqual([[126, 133.5, 12]]);
      await sprzatnij();
      const k = await zapisz({...opis, rows:[row(120, pierwszy), row(126, {boneAgeYears:12})]});
      await k.usun(UID);
      expect(k.T.badaniaZapisu(await k.glowa())).toMatchObject({badanie:{lata:12, atAgeMonths:120, przyjete:true}, wizyta:null, bezCzasu:null});
      expect((await k.historia()).wpisy).toEqual([[126, 133.5, null], [120, 130, 12]]);
      await sprzatnij();
      // Liczba skasowana wcześniej przy pierwszym pomiarze: kopia, która zajmuje miejsce wizyty, nie staje się przez to badaniem.
      const bez = await zapisz({...opis, rows:[row(120, pierwszy), row(126, {boneAgeYears:12})]});
      await bez.popraw('m-120', {boneAgeYears:null});
      await bez.usun(UID);
      expect(bez.T.badaniaZapisu(await bez.glowa())).toMatchObject({badanie:null, wizyta:null, bezCzasu:12, doPrognozy:null});
      await sprzatnij();
    }
  });
});

describe('Wartości, których sejf nie przyjmuje, i tryb Free', () => {
  it('odmawia liczby spoza zakresu i tekstu, a zapis zostaje bez zmian', async () => {
    const k = await zapisz({current:st(9, 138), rows:[row(126, {boneAgeYears:8})]}), przed = await k.v.getPatient(k.patientId);
    for (const uid of [UID, 'm-126']) for (const boneAgeYears of [-3, 0, 20.5, NaN, '9'])
      await expect(k.popraw(uid, {boneAgeYears})).rejects.toThrow('Wiek kostny musi być większy od 0 i nie większy niż 20 lat.');
    expect(await k.v.getPatient(k.patientId)).toEqual(przed);
    await k.popraw(UID, {boneAgeYears:20});
    expect((await k.kontekst()).current.years).toBe(20);
  });

  it('Free nie rusza kontekstu wizyty', async () => {
    const k = await zapisz({current:st(9, 138), last:st(8, 126), rows:[row(126, {boneAgeYears:8})]}, 'free'), przed = await k.kontekst();
    await k.popraw('m-126', {ageMonths:120, dateISO:dni[120]});
    const uid = (await k.historia()).all.find(e => e.rowRef?.current).uid;
    await k.popraw(uid, {ageMonths:137, dateISO:dni[137]});
    expect(await k.kontekst()).toEqual(przed);
  });
});

// Decyzja właściciela z 23.12.2026: dawna wartość bez daty badania należy do pierwszego pomiaru z tą liczbą („Przypisz do pierwszego”).
// Inny pomiar może wskazać lekarz.
describe('Dawna wartość bez daty: pierwszy pomiar, kopie i pomiar wskazany przez lekarza', () => {
  const p = m => ({uid:'m-' + m, atAgeMonths:m});
  // copies — pomiary z tą liczbą, first — najwcześniejszy z nich, named — wskazane jako badanie.
  const znacznik = (copies, named = []) => [{years:9, atAgeMonths:132, copies:copies.map(p), first:copies.slice(0, 1).map(p), named:named.map(p)}];
  // Pierwszy pomiar (114 mies.) i dwie kopie.
  const kopie = () => [row(114, {boneAgeYears:9, height:128}), row(120, {boneAgeYears:9, height:130}), row(126, {boneAgeYears:9})];
  const przepisane = async k => k.T.badaniaZapisu(await k.glowa()).przepisane.map(r => r.ageMonths);
  const undated = async k => (await k.kontekst()).undated;
  const wskazana = () => ({rows:kopie(), advanced:{boneAgeContext:{version:1, current:null, last:legacy(9, 132), undated:znacznik([114, 120, 126], [126])}}});
  const stan = async k => [await k.badanie(), await przepisane(k)];
  const bezCzasu = async k => k.T.badaniaZapisu(await k.glowa()).bezCzasu;

  // „Edytuj” i „Usuń pomiar” przy pierwszym pomiarze.
  it('poprawiony wiek pierwszego pomiaru nie zabiera mu badania, także gdy nie jest już najwcześniejszy', async () => {
    for (const [ageMonths, dateISO] of [[116, '2024-08-17'], [130, dni[130]]]) {
      const k = await zapisz({rows:kopie(), last:legacy(9, 132)});
      await k.popraw('m-114', {ageMonths, dateISO});
      expect(await stan(k)).toEqual([[9, ageMonths, 'historia'], [120, 126]]);
      expect((await k.historia()).wpisy.filter(w => w[2] !== null)).toEqual([[ageMonths, 128, 9]]);
      await sprzatnij();
    }
  });

  it.each([['skasowany wiek kostny', k => k.popraw('m-114', {boneAgeYears:null})], ['usunięty pomiar', k => k.usun('m-114')]])(
    'pierwszy pomiar, %s, a kopie zostały: żadna nie staje się badaniem, a wartości nie da się przypisać', async (_, zmien) => {
      for (const opis of [{last:legacy(9, 132)}, {current:legacy(9, 138)}]) {
        const k = await zapisz({rows:kopie(), ...opis});
        await zmien(k);
        expect(k.T.badaniaZapisu(await k.glowa())).toMatchObject({badanie:null, wizyta:null, doPrognozy:null, bezCzasu:9});
        expect(await przepisane(k)).toEqual([120, 126]);
        expect((await k.historia()).wpisy.map(w => w[2]).filter(v => v !== null)).toEqual([]);
        expect((await k.ocena()).basis).not.toBe('boneAge');
        expect((await k.glowa()).advanced.data.measurements.filter(w => w.uid !== 'm-114').map(w => w.boneAgeYears)).toEqual([9, 9]);
        // Skasowana przy wszystkich pomiarach, także w polu wizyty, już nie wraca.
        await k.popraw('m-120', {boneAgeYears:null});
        await k.usun('m-126');
        if (opis.current) {
          expect([...await stan(k), await bezCzasu(k)]).toEqual([null, [], 9]);
          await k.popraw(UID, {boneAgeYears:null});
        }
        expect([...await stan(k), await bezCzasu(k)]).toEqual([null, [], null]);
        await sprzatnij();
      }
    });

  it('inny wynik wpisany przy pierwszym pomiarze zostaje przy nim, a kopie nie stają się badaniami', async () => {
    const k = await zapisz({rows:kopie(), last:legacy(9, 132)});
    await k.popraw('m-114', {boneAgeYears:8.5});
    expect([...await stan(k), await bezCzasu(k)]).toEqual([[8.5, 114, 'historia'], [120, 126], 9]);
  });

  it('nowe badanie wpisane w Historii nie zamienia jej kopii w badania', async () => {
    const k = await zapisz({rows:kopie(), current:legacy(9, 138)});
    expect(await stan(k)).toEqual([[9, 114, 'historia'], [120, 126]]);
    await k.popraw(UID, {boneAgeYears:10});
    expect(await k.badanie()).toEqual([10, 138, 'wizyta']);
    expect(await przepisane(k)).toEqual([120, 126]);
  });

  it('ta liczba wpisana w Historii przy pomiarze bez wieku kostnego jest jego badaniem', async () => {
    const k = await zapisz({rows:[...kopie().slice(0, 2), row(126)], last:legacy(9, 132)});
    await k.popraw('m-126', {boneAgeYears:9});
    expect(await k.badanie()).toEqual([9, 126, 'historia']);
    expect(await przepisane(k)).toEqual([120]);
    expect(await undated(k)).toEqual(znacznik([114, 120], [126]));
  });

  it('przepisana liczba nie jest pokazana w Historii, a wpisana tam przez lekarza wskazuje pomiar', async () => {
    const k = await zapisz({rows:kopie(), last:legacy(9, 132)}), wpisy = async () => (await k.historia()).wpisy.map(w => [w[0], w[2]]);
    expect(await wpisy()).toEqual([[138, null], [126, null], [120, null], [114, 9]]);
    await k.popraw('m-126', {boneAgeYears:9});
    expect([...await stan(k), await undated(k)]).toEqual([[9, 126, 'historia'], [120], znacznik([114, 120, 126], [126])]);
    // Wskazany pomiar jest nowszym badaniem, a pierwszy zostaje wcześniejszym.
    expect(await wpisy()).toEqual([[138, null], [126, 9], [120, null], [114, 9]]);
  });

  it('poprawienie jednej z kopii w Historii nie zamienia wcześniejszych w badania', async () => {
    const k = await zapisz({rows:kopie(), last:legacy(9, 132)});
    await k.popraw('m-126', {boneAgeYears:10});
    expect([await k.badanie(), await przepisane(k)]).toEqual([[10, 126, 'historia'], [120]]);
  });

  it('potwierdzenie idzie za poprawioną datą i znika z wyczyszczoną wartością albo usuniętym pomiarem', async () => {
    const k = await zapisz(wskazana());
    expect([...await stan(k), await bezCzasu(k)]).toEqual([[9, 126, 'historia'], [120], null]);
    await k.popraw('m-126', {ageMonths:130, dateISO:dni[130]});
    expect([...await stan(k), await bezCzasu(k)]).toEqual([[9, 130, 'historia'], [120], null]);
    await k.popraw('m-126', {ageMonths:130, dateISO:dni[130], boneAgeYears:null});
    // Badaniem jest znowu pierwszy pomiar.
    expect([...await stan(k), await bezCzasu(k)]).toEqual([[9, 114, 'historia'], [120], null]);
    const u = await zapisz(wskazana());
    await u.usun('m-126');
    expect([...await stan(u), await bezCzasu(u)]).toEqual([[9, 114, 'historia'], [120], null]);
    // Gdy pierwszy też stracił tę liczbę, dawna wartość nie ginie, ale nie wiadomo, z którego jest pomiaru.
    await u.popraw('m-114', {boneAgeYears:null});
    expect([...await stan(u), await bezCzasu(u)]).toEqual([null, [120], 9]);
  });

  it('ta liczba wpisana przy złym pomiarze i skasowana nie znika z karty', async () => {
    // Liczby nie ma przy żadnym pomiarze: jest badaniem z wizyty, w której ją zapisano. Bez miesiąca tej wizyty nie da się jej przypisać.
    for (const [miesiac, wynik] of [[132, [[9, 132, 'wczesniejsza-wizyta'], [], null]], [null, [null, [], 9]]]) {
      const k = await zapisz({rows:[row(120, {height:130}), row(126)], last:legacy(9, miesiac)});
      expect([...await stan(k), await bezCzasu(k)]).toEqual(wynik);
      await k.popraw('m-120', {boneAgeYears:9});
      expect([...await stan(k), await bezCzasu(k)]).toEqual([[9, 120, 'historia'], [], null]);
      await k.popraw('m-120', {boneAgeYears:null});
      expect((await k.kontekst()).last).toEqual(legacy(9, miesiac));
      expect([...await stan(k), await bezCzasu(k)]).toEqual(wynik);
      await sprzatnij();
    }
  });

  it('inna liczba wpisana w pustym pomiarze pośrodku nie zamienia wcześniejszych kopii w badania', async () => {
    const k = await zapisz({rows:[...kopie().slice(0, 2), row(126), row(130, {boneAgeYears:9, height:134})], last:legacy(9, 132)});
    expect(await przepisane(k)).toEqual([120, 130]);
    await k.popraw('m-126', {boneAgeYears:9.5});
    expect(await stan(k)).toEqual([[9.5, 126, 'historia'], [120, 130]]);
  });

  it('kopia z poprawioną datą zostaje kopią, także po miesiącu, w którym zapisano wartość', async () => {
    const k = await zapisz({rows:kopie(), last:legacy(9, 126)});
    await k.popraw('m-126', {ageMonths:137, dateISO:dni[137]});
    expect(await stan(k)).toEqual([[9, 114, 'historia'], [120, 137]]);
  });

  it('dwa pomiary jednego miesiąca: usunięcie jednego nie rusza wskazanego', async () => {
    const drugi = {...row(126, {boneAgeYears:9, height:134}), uid:'m-drugi', dateISO:'2025-06-20'}, opis = wskazana();
    const k = await zapisz({...opis, rows:[...opis.rows, drugi], advanced:{boneAgeContext:{...opis.advanced.boneAgeContext,
      undated:[{...znacznik([114, 120, 126], [126])[0], copies:[p(114), p(120), p(126), {uid:'m-drugi', atAgeMonths:126}]}]}}});
    expect(await stan(k)).toEqual([[9, 126, 'historia'], [120, 126]]);
    await k.usun('m-drugi');
    expect(await stan(k)).toEqual([[9, 126, 'historia'], [120]]);
  });

  it('starsze badanie z tą samą liczbą, oddzielone inną, zostaje badaniem po poprawce kopii', async () => {
    // 9; 9,5; 9; 9: dwa badania po 9 lat, pierwsze ze 114 mies. i dawna wartość od 126 mies.
    const k = await zapisz({rows:[row(114, {boneAgeYears:9, height:128}), row(120, {boneAgeYears:9.5, height:130}), row(126, {boneAgeYears:9}),
      row(130, {boneAgeYears:9, height:134})], last:legacy(9, 132)});
    expect(await stan(k)).toEqual([[9, 126, 'historia'], [130]]);
    await k.popraw('m-130', {boneAgeYears:10});
    expect(await stan(k)).toEqual([[10, 130, 'historia'], []]);
    // Bez liczby 9,5 ciąg wyglądałby na nieprzerwany. Ze spisu wiadomo, że to nadal dwa badania.
    await k.popraw('m-120', {boneAgeYears:null});
    expect((await k.historia()).wpisy.map(w => w[2])).toEqual([null, 10, 9, null, 9]);
  });

  it('wskazane badanie tej wizyty idzie za poprawioną datą wizyty i zostaje badaniem po następnym', async () => {
    const wizyta = {uid:null, atAgeMonths:138}, k = await zapisz({rows:kopie().slice(1), advanced:{boneAgeContext:{version:1, current:st(9, 138), last:null,
      undated:[{years:9, atAgeMonths:138, copies:[p(120), p(126), wizyta], first:[p(120)], named:[wizyta]}]}}});
    await k.popraw(UID, {ageMonths:137, dateISO:dni[137]});
    expect(await stan(k)).toEqual([[9, 137, 'wizyta'], [126]]);
    // Następna wizyta: pomiar tej stoi w historii ze swoim identyfikatorem i datą.
    const s = await k.glowa(), pozniej = {...s, user:{...s.user, age:12, ageMonths:0, measurementUid:'m-nowa', measuredAtISO:dni[144]}};
    pozniej.advanced = {...s.advanced, boneAgeContext:{...s.advanced.boneAgeContext, current:st(10, 144), last:st(9, 137)}};
    pozniej.advanced.data = {...s.advanced.data, boneAgeContext:null, measurements:[...s.advanced.data.measurements, {uid:UID, ageMonths:137, height:138, weight:29.5, boneAgeYears:9, dateISO:dni[137]}]};
    const r = k.T.badaniaZapisu(pozniej);
    expect([r.badanie.lata, r.poprzednie.atAgeMonths, r.przepisane.map(x => x.ageMonths)]).toEqual([10, 137, [126]]);
  });

  it('poprawka wzrostu wskazanego pomiaru niczego nie zmienia', async () => {
    const k = await zapisz(wskazana()), przed = await k.kontekst();
    await k.popraw('m-126', {height:134});
    expect(await stan(k)).toEqual([[9, 126, 'historia'], [120]]);
    expect(await k.kontekst()).toEqual(przed);
  });
});
