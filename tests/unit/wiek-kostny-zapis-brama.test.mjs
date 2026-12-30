// P-WIEK-KOSTNY-ZAPIS: sama zmiana wieku kostnego w wierszu historii, zrobiona gdzie indziej, a zapis ze starszej kopii.
// Dane fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);
const klon = v => JSON.parse(JSON.stringify(v));
const tryb = name => ({pro: () => name === 'pro', free: () => name === 'free', pending: () => name === 'pending'});
const tik = () => new Promise(gotowe => {
  const start = Date.now();
  const sprawdz = () => (Date.now() > start ? gotowe() : setTimeout(sprawdz, 1));
  sprawdz();
});

// Trzy tryby: stary bez planu, Free (sekcja growthBasic) i PRO (wiersze z uid).
const TRYBY = [
  {nazwa: 'bez planu, advanced', plan: null, sekcja: 'advanced', uid: false},
  {nazwa: 'Free, growthBasic', plan: 'free', sekcja: 'growthBasic', uid: false},
  {nazwa: 'PRO, advanced z uid', plan: 'pro', sekcja: 'advanced', uid: true}
];

function karta(t, wiersze, reszta) {
  const p = {
    name: 'Testowa Kostka',
    user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', dobISO: '2014-12-10', age: 11, ageMonths: 6, height: 138, weight: 29.5}
  };
  p[t.sekcja] = {data: {measurements: wiersze.map(w => ({ageYears: w.ageMonths / 12, ...(t.uid ? {uid: 'm-' + w.ageMonths} : {}), ...w}))}};
  return Object.assign(p, reszta || {});
}
const W126 = {ageMonths: 126, height: 131.5, weight: 26.5};
const W132 = {ageMonths: 132, height: 134.9, weight: 28};

// Lekarz wczytal `wczytane`; na innym urzadzeniu zapisano `gdzieIndziej`; potem przychodzi zapis `formularz`.
async function zapisZeStarejKopii(t, {wczytane, gdzieIndziej, formularz, odpowiedz}) {
  const d = await urzadzenie({krypto: false});
  if (t.plan) d.win.VildaGrowthMode = tryb(t.plan);
  const v = d.v, pytania = [];
  const {patientId} = await v.savePatient(karta(t, wczytane), {dedup: false});
  await tik();
  const kopia = klon((await v.getPatient(patientId)).snapshots[0].payload);
  if (gdzieIndziej) { await v.savePatient(karta(t, gdzieIndziej), {patientId, dedup: false}); await tik(); }
  if (odpowiedz !== null) v.setSaveConflictResolver(info => { pytania.push(info.foreign); return odpowiedz || 'scal'; });
  const wynik = await v.savePatient(karta(t, formularz, {user: {...karta(t, []).user, weight: 29.9}}), {patientId, dedup: false, baselinePayload: kopia});
  const glowa = (await v.getPatient(patientId)).snapshots[0];
  expect(glowa.snapshotId).toBe(wynik.snapshotId);
  const wiersze = glowa.payload[t.sekcja].data.measurements;
  return {pytania, wynik, wiersze, skrot: wiersze.map(w => [w.ageMonths, w.height, w.weight, w.boneAgeYears ?? null])};
}

describe.each(TRYBY)('$nazwa', t => {
  it('wiek kostny DODANY gdzie indziej: jedno pytanie, przyjety zostaje', async () => {
    const {pytania, skrot, wynik} = await zapisZeStarejKopii(t, {
      wczytane: [W126, W132], gdzieIndziej: [{...W126, boneAgeYears: 9.5}, W132], formularz: [W126, W132]});
    expect(pytania.map(p => p.length)).toEqual([1]);
    expect(skrot).toEqual([[126, 131.5, 26.5, 9.5], [132, 134.9, 28, null]]);
    expect(wynik.przyjeteZBazy.map(p => [p.gdzie, p.pomiar.boneAgeYears])).toEqual([[t.sekcja, 9.5]]);
  });

  it('bez okna pytania (strona bez resolvera) wiek kostny z bazy zostaje', async () => {
    const {skrot} = await zapisZeStarejKopii(t, {odpowiedz: null,
      wczytane: [W126, W132], gdzieIndziej: [{...W126, boneAgeYears: 9.5}, W132], formularz: [W126, W132]});
    expect(skrot[0]).toEqual([126, 131.5, 26.5, 9.5]);
  });

  it('wiek kostny ZMIENIONY gdzie indziej (9 na 9,5): pytanie, przyjety nowszy; „Zapisz to, co w formularzu” zostawia 9', async () => {
    const dane = {wczytane: [{...W126, boneAgeYears: 9}, W132], gdzieIndziej: [{...W126, boneAgeYears: 9.5}, W132],
      formularz: [{...W126, boneAgeYears: 9}, W132]};
    const scal = await zapisZeStarejKopii(t, dane);
    expect(scal.pytania.map(p => p.length)).toEqual([1]);
    expect(scal.skrot[0]).toEqual([126, 131.5, 26.5, 9.5]);
    await sprzatnij();
    const nadpisz = await zapisZeStarejKopii(t, {...dane, odpowiedz: 'nadpisz'});
    expect(nadpisz.pytania.map(p => p.length)).toEqual([1]);
    expect(nadpisz.skrot[0]).toEqual([126, 131.5, 26.5, 9]);
  });
});

// --- przypadki graniczne ---
const zBa = v => (v === undefined ? {...W126} : {...W126, boneAgeYears: v});
describe.each(TRYBY)('bez falszywych pytan: $nazwa', t => {
  it.each([
    ['tekst „9,5” w bazie, liczba w kopii i formularzu', 9.5, '9,5', 9.5, 9.5],
    ['tekst „9,5” w kopii i formularzu, liczba w bazie', '9,5', 9.5, '9,5', 9.5],
    ['„9.50” i 9,5', 9.5, '9.50', 9.5, 9.5],
    ['null w bazie, brak pola w formularzu', undefined, null, undefined, null],
    ['brak pola w bazie, null w formularzu', undefined, undefined, null, null],
    ['pusty tekst w bazie, null w formularzu', null, '', null, null],
    ['0 w bazie (nie jest wiekiem kostnym), brak w formularzu', undefined, 0, undefined, null],
    ['25 w bazie (poza zakresem), brak w formularzu', undefined, 25, undefined, null]
  ])('%s: bez pytania', async (_n, wKopii, wBazie, wFormularzu, wynik) => {
    const {pytania, wiersze} = await zapisZeStarejKopii(t, {
      wczytane: [zBa(wKopii), W132], gdzieIndziej: [zBa(wBazie), W132], formularz: [zBa(wFormularzu), W132]});
    expect(pytania).toEqual([]);
    expect(wiersze.map(w => w.ageMonths)).toEqual([126, 132]);
    const b = wiersze[0].boneAgeYears, n = b == null || b === '' ? null : Number(String(b).replace(',', '.'));
    expect(n).toBe(wynik);
  });

  it.each([
    ['lekarz zmienia 9 na 10, gdzie indziej bez zmian', 9, 9, 10, 10],
    ['lekarz wpisuje 10, gdzie indziej ten sam wynik 10', undefined, 10, 10, 10],
    ['lekarz kasuje 9, gdzie indziej bez zmian', 9, 9, null, null]
  ])('%s: bez pytania', async (_n, wKopii, wBazie, wFormularzu, wynik) => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {
      wczytane: [zBa(wKopii), W132], gdzieIndziej: [zBa(wBazie), W132], formularz: [zBa(wFormularzu), W132]});
    expect(pytania).toEqual([]);
    expect(skrot).toEqual([[126, 131.5, 26.5, wynik], [132, 134.9, 28, null]]);
  });

  // PRO pyta od P-BRAMA-DWA-OKNA (C3, decyzja wlasciciela 2026-12-24). Free i sejf bez planu: wlasna zmiana wygrywa (K3).
  it('lekarz zmienia 9 na 10, gdzie indziej 9,5: PRO pyta, a bez PRO wygrywa wlasna zmiana', async () => {
    const dane = {wczytane: [zBa(9), W132], gdzieIndziej: [zBa(9.5), W132], formularz: [zBa(10), W132]}, pro = t.plan === 'pro';
    const scal = await zapisZeStarejKopii(t, dane);
    expect([scal.pytania.map(p => p.length), scal.skrot]).toEqual([pro ? [1] : [], [[126, 131.5, 26.5, pro ? 9.5 : 10], [132, 134.9, 28, null]]]);
    await sprzatnij();
    const nadpisz = await zapisZeStarejKopii(t, {...dane, odpowiedz: 'nadpisz'});
    expect([nadpisz.pytania.length, nadpisz.skrot[0]]).toEqual([pro ? 1 : 0, [126, 131.5, 26.5, 10]]);
  });

  it('wiersz skasowany przez lekarza nie wraca, choc gdzie indziej dopisano mu wiek kostny', async () => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {wczytane: [W126, W132], gdzieIndziej: [zBa(9.5), W132], formularz: [W132]});
    expect(pytania).toEqual([]);
    expect(skrot).toEqual([[132, 134.9, 28, null]]);
  });
});

describe.each(TRYBY)('zmiana po obu stronach: $nazwa', t => {
  it('wiek kostny USUNIETY gdzie indziej: pytanie, „Przyjmij” usuwa, „Zapisz to, co w formularzu” zostawia', async () => {
    const dane = {wczytane: [zBa(9), W132], gdzieIndziej: [zBa(null), W132], formularz: [zBa(9), W132]};
    const scal = await zapisZeStarejKopii(t, dane);
    expect(scal.pytania.map(p => p.length)).toEqual([1]);
    expect(scal.skrot[0]).toEqual([126, 131.5, 26.5, null]);
    await sprzatnij();
    expect((await zapisZeStarejKopii(t, {...dane, odpowiedz: 'nadpisz'})).skrot[0]).toEqual([126, 131.5, 26.5, 9]);
  });

  it('gdzie indziej wzrost, tutaj wlasny wiek kostny: jedno pytanie, po „Przyjmij” sa oba', async () => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {
      wczytane: [W126, W132], gdzieIndziej: [{...W126, height: 131.9}, W132], formularz: [zBa(9.5), W132]});
    expect(pytania.map(p => p.length)).toEqual([1]);
    expect(skrot).toEqual([[126, 131.9, 26.5, 9.5], [132, 134.9, 28, null]]);
  });

  it('gdzie indziej wiek kostny, tutaj wlasny wzrost: jedno pytanie, po „Przyjmij” sa oba', async () => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {
      wczytane: [W126, W132], gdzieIndziej: [zBa(9.5), W132], formularz: [{...W126, height: 131.9}, W132]});
    expect(pytania.map(p => p.length)).toEqual([1]);
    expect(skrot).toEqual([[126, 131.9, 26.5, 9.5], [132, 134.9, 28, null]]);
  });

  it('gdzie indziej wzrost i wiek kostny naraz: jedna pozycja, caly wiersz z bazy', async () => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {
      wczytane: [W126, W132], gdzieIndziej: [{...W126, height: 131.9, boneAgeYears: 9.5}, W132], formularz: [W126, W132]});
    expect(pytania.map(p => p.length)).toEqual([1]);
    expect(skrot[0]).toEqual([126, 131.9, 26.5, 9.5]);
  });

  it('drugi zapis po przyjeciu, z odswiezonego formularza: bez pytania i bez cofniecia', async () => {
    const d = await urzadzenie({krypto: false});
    if (t.plan) d.win.VildaGrowthMode = tryb(t.plan);
    const v = d.v, pytania = [];
    const {patientId} = await v.savePatient(karta(t, [W126, W132]), {dedup: false}); await tik();
    const kopia = klon((await v.getPatient(patientId)).snapshots[0].payload);
    await v.savePatient(karta(t, [zBa(9.5), W132]), {patientId, dedup: false}); await tik();
    v.setSaveConflictResolver(i => { pytania.push(i.foreign); return 'scal'; });
    const pierwszy = karta(t, [W126, W132]);
    const r = await v.savePatient(pierwszy, {patientId, dedup: false, baselinePayload: kopia}); await tik();
    // restoreAcceptedMergeHistory sklada tabele z zapisanej tresci; baza bramy to ten sam zapis.
    const drugi = karta(t, klon(pierwszy)[t.sekcja].data.measurements, {user: {...karta(t, []).user, weight: 30}});
    await v.savePatient(drugi, {patientId, dedup: false, baselinePayload: klon(pierwszy),
      przyjeteZBazy: {patientId, wiersze: r.przyjeteZBazy}});
    expect(pytania.length).toBe(1);
    const w = (await v.getPatient(patientId)).snapshots[0].payload[t.sekcja].data.measurements;
    expect(w.map(x => [x.ageMonths, x.boneAgeYears ?? null])).toEqual([[126, 9.5], [132, null]]);
  });
});

// Dwa wiersze jednego miesiaca (tozsamosc = miesiac): „bez planu” i Free. Dopasowanie jest niejednoznaczne.
describe.each(TRYBY.filter(t => !t.uid))('dwa wiersze jednego miesiaca: $nazwa', t => {
  const A = {ageMonths: 126, height: 131.5, weight: 26.5, boneAgeYears: 9}, B = {ageMonths: 126, height: 131.5, weight: 26.5};
  const C = {ageMonths: 126, height: 131.9, weight: 26.7};
  it.each([['A i B rozne tylko wiekiem kostnym', [A, B]], ['odwrotna kolejnosc', [B, A]]])('%s: bez pytania, oba wiersze zostaja', async (_n, para) => {
    const {pytania, skrot} = await zapisZeStarejKopii(t, {wczytane: [...para, W132], gdzieIndziej: [...para, W132], formularz: [...para, W132]});
    expect(pytania).toEqual([]);
    expect(skrot.filter(w => w[0] === 126).map(w => w[3]).sort()).toEqual([9, null].sort());
  });
  it.each([['zmieniony pierwszy', [{...B, boneAgeYears: 9.5}, C]], ['zmieniony drugi', [B, {...C, boneAgeYears: 9.5}]]])(
    'wiek kostny dopisany gdzie indziej jednemu z dwoch (%s): zaden pomiar nie ginie', async (_n, zBazy) => {
      const {skrot} = await zapisZeStarejKopii(t, {wczytane: [B, C, W132], gdzieIndziej: [...zBazy, W132], formularz: [B, C, W132]});
      expect(skrot.filter(w => w[0] === 126).map(w => w[1]).sort()).toEqual([131.5, 131.9]);
    });
});
