import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-LACZENIE-POMIAROW (decyzje właściciela z 2026-12-24 i 2026-12-28): takie same pomiary przy łączeniu dwóch kart
// jednej osoby i przy zapisie na zmienionej wersji. Prawdziwy sejf w pamięci, prawdziwa kryptografia
// i prawdziwe tempo wzrastania. Dane wyłącznie FIKCYJNE.

function pamiec() {
  const m = Object.create(null);
  return {
    getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; },
    key: i => Object.keys(m)[i] || null, get length() { return Object.keys(m).length; },
  };
}

let licznik = 0;
async function konto(tryb = 'pro') {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: pamiec(), sessionStorage: pamiec(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  for (const plik of ['vilda_crypto.js', 'vilda_vault.js', 'vilda_tempo_wzrastania.js']) loadBrowserScript(plik, win);
  const v = win.VildaVault;
  v.setStorageAdapter(v.createInMemoryAdapter());
  licznik += 1;
  await v.createUser(`Lacz#Pomiary2026!${licznik}`, { label: 'test', iterations: 10000 });
  win.VildaGrowthMode = { pro: () => tryb === 'pro', free: () => tryb === 'free' };
  return { v, win };
}

// Dwie wersje z tej samej milisekundy nie mają ustalonej kolejności (opis w scalanie-duplikatow.test.mjs).
const odstep = () => new Promise(r => { setTimeout(r, 5); });
const wiersz = (ageMonths, height, weight, reszta) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...reszta });
const D = wiersz(104, 129, 26);
const SERIA = [wiersz(80, 118, 21), D, wiersz(126, 137, 31)];
const zUid = przed => SERIA.map((row, k) => ({ ...row, uid: przed + k }));
const karta = (measurements, user) => ({
  name: 'Fikcyjna Ewa',
  user: { lastName: 'Fikcyjna', firstName: 'Ewa', sex: 'K', age: 11, ageMonths: 6, height: 140, weight: 34, ...user },
  advanced: { data: { measurements: structuredClone(measurements) } },
});
const pomiary = payload => payload.advanced.data.measurements;
const miesiace = payload => pomiary(payload).map(row => row.ageMonths);
const glowa = async (v, id) => (await v.getPatient(id)).snapshots[0].payload;
const tempo = (win, payload) => win.VildaTempoWzrastania.policz(win.VildaGrowthHistory.tempoMeasurements(payload),
  { ageMonths: 138, height: 140, uid: 'biezacy' }, 'K', {})?.cmPerYear ?? null;

// Łączy dwie zapisane karty tak jak „Zostaw ten, scal pozostałe”: `stara` znika, `zostaje` jest celem.
async function polacz(stara, zostaje, tryb) {
  const { v, win } = await konto(tryb);
  const a = await v.savePatient(karta(stara), { dedup: false });
  await odstep();
  const b = await v.savePatient(karta(zostaje, { dobISO: '2015-02-10' }), { dedup: false, forceNew: true });
  await odstep();
  expect(b.patientId).not.toBe(a.patientId);
  const wynik = await v.mergePatients(a.patientId, b.patientId);
  const osoba = await v.getPatient(b.patientId);
  return { v, win, wynik, id: b.patientId, wersje: osoba.snapshots.map(s => s.payload), po: osoba.snapshots[0].payload };
}
const wiersze = async (stara, zostaje) => pomiary((await polacz(stara, zostaje)).po);

describe('P-LACZENIE-POMIAROW • łączenie dwóch kart w PRO', () => {
  for (const [opis, stara, zostaje] of [
    ['bez identyfikatorów', SERIA, SERIA],
    ['po „Sprawdź pomiary” w obu kartach', zUid('m-review-a'), zUid('m-review-b')],
    ['z identyfikatorami nadanymi przy odczycie zgodnej kopii', zUid('m-para-a'), zUid('m-para-b')],
    ['sprawdzona tylko dawna karta', zUid('m-review-a'), SERIA],
    ['sprawdzona tylko karta, która zostaje', SERIA, zUid('m-review-b')],
    ['z tymi samymi identyfikatorami', zUid('m-a'), zUid('m-a')],
    ['w dawnej karcie wpisane ponownie lub poprawione', zUid('m-a'), SERIA],
    ['w karcie, która zostaje, wpisane ponownie lub poprawione', SERIA, zUid('m-b')],
    ['sprawdzone w dawnej, wpisane ponownie w tej, która zostaje', zUid('m-review-a'), zUid('m-b')],
  ]) {
    it(`80, 104 i 126 mies. w obu kartach, ${opis}: zostają trzy pomiary i tempo 3,0 cm/rok`, async () => {
      const { v, win, wynik, id, po, wersje } = await polacz(stara, zostaje);
      expect(miesiace(po)).toEqual([80, 104, 126]);
      expect(wynik.rowsAdded).toBe(0);
      expect(tempo(win, po)).toBe(tempo(win, karta(SERIA)));
      expect(tempo(win, po)).toBeCloseTo(3, 5);
      // Historia pokazuje każdy pomiar raz, a obie dawne wersje zostają w karcie bez zmian.
      const os = (await v.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement').map(e => e.ageMonths);
      expect(os).toEqual([138, 126, 104, 80]);
      expect(wersje).toHaveLength(3);
      for (const przed of [stara, zostaje]) {
        expect(wersje.slice(1).map(p => pomiary(p).map(row => row.uid))).toContainEqual(przed.map(row => row.uid));
      }
    });
  }

  it('pomiary, które są tylko w jednej karcie, przechodzą do wspólnej', async () => {
    const { po, wynik } = await polacz([...SERIA, wiersz(92, 124, 23)], [D, wiersz(115, 133, 28)]);
    expect(miesiace(po)).toEqual([80, 92, 104, 115, 126]);
    expect(wynik.rowsAdded).toBe(3);
  });

  for (const [ile, jedna, druga] of [[2, 2, 1], [2, 1, 2], [2, 2, 2], [3, 3, 1], [1, 1, 1]]) {
    it(`takie same pomiary ${jedna} i ${druga}: zostaje ${ile}`, async () => {
      expect(await wiersze(Array(jedna).fill(D), Array(druga).fill(D))).toEqual(Array(ile).fill(D));
      const uid = (n, przed) => Array.from({ length: n }, (_, k) => ({ ...D, uid: `m-review-${przed}${k}` }));
      expect(await wiersze(uid(jedna, 'a'), uid(druga, 'b'))).toHaveLength(ile);
    });
  }

  for (const [opis, inny] of [
    ['masa 26 i 26,1 kg', { weight: 26.1 }], ['wzrost 129 i 129,5 cm', { height: 129.5 }],
    ['masa tylko w jednej karcie', { weight: null }], ['dzień tylko w jednej karcie i inna masa', { dateISO: '2023-10-03', weight: 26.1 }],
    ['inny miesiąc', { ageMonths: 105, ageYears: 105 / 12 }], ['punkt leczenia tylko w jednej karcie', { ghId: 'gh-1' }],
  ]) {
    it(`${opis}: zostają oba pomiary`, async () => {
      expect(await wiersze([{ ...D, ...inny }], [D])).toHaveLength(2);
      expect(await wiersze([D], [{ ...D, ...inny }])).toHaveLength(2);
    });
  }

  it('dwa różne dni o tych samych wartościach zostają, ten sam dzień łączy się w jeden pomiar', async () => {
    const dnia = dateISO => ({ ...D, dateISO });
    expect(await wiersze([dnia('2023-10-03')], [dnia('2023-10-17')])).toEqual([dnia('2023-10-17'), dnia('2023-10-03')]);
    expect(await wiersze([dnia('2023-10-03')], [dnia('2023-10-03')])).toEqual([dnia('2023-10-03')]);
  });

  describe('dzień badania tylko w jednej karcie (decyzja właściciela z 2026-12-28)', () => {
    const d = (dateISO, reszta) => ({ ...D, ...(dateISO && { dateISO }), ...reszta });
    const [D1, D2] = ['2023-10-03', '2023-10-17'];
    const obraz = lista => lista.map(row => `${row.dateISO || '-'}/${row.boneAgeYears ?? '-'}/${row.uid || '-'}`).sort();
    const obie = async (jedna, druga, wynik) => {
      for (const a of [jedna, [...jedna].reverse()]) for (const b of [druga, [...druga].reverse()]) {
        expect(obraz(await wiersze(a, b))).toEqual(wynik);
        expect(obraz(await wiersze(b, a))).toEqual(wynik);
      }
    };

    it('jeden pomiar z zachowaną datą, a tempo liczy się jak przed połączeniem', async () => {
      await obie([d(D1)], [D], [`${D1}/-/-`]);
      const zDniem = SERIA.map((row, k) => ({ ...row, dateISO: ['2021-10-05', D1, '2025-08-12'][k] }));
      for (const [stara, zostaje] of [[zDniem, SERIA], [SERIA, zDniem]]) {
        const { win, po, wynik } = await polacz(stara, zostaje);
        expect(pomiary(po)).toEqual(zDniem);
        expect(wynik.rowsAdded).toBe(0);
        expect(tempo(win, po)).not.toBeNull();
        expect(tempo(win, po)).toBe(tempo(win, karta(zDniem)));
      }
    });

    it('dzień z jednej karty i wiek kostny z drugiej trafiają do jednego pomiaru', () =>
      obie([d(D1)], [d(null, { boneAgeYears: 8 })], [`${D1}/8/-`]));

    it('ten sam dzień po obu stronach ma pierwszeństwo, a liczba pomiarów jest sztuka za sztukę', async () => {
      await obie([d(D1)], [d(D1), D], ['-/-/-', `${D1}/-/-`]);
      // Dwa takie same pomiary w jednej karcie: nie wiadomo, którego dotyczy dzień, więc niczego nie łączy.
      await obie([d(D1), D], [D, D], ['-/-/-', '-/-/-', `${D1}/-/-`]);
      await obie([d(D1), d(D2)], [D], ['-/-/-', `${D1}/-/-`, `${D2}/-/-`]);
      await obie([d(D1), d(D2)], [D, D], ['-/-/-', '-/-/-', `${D1}/-/-`, `${D2}/-/-`]);
      await obie([d(D1), D], [d(null, { boneAgeYears: 8 }), D], ['-/-/-', '-/8/-', `${D1}/-/-`]);
    });

    it('wiek kostny nie dostaje jednego z dwóch różnych dni', () =>
      obie([d(D1), d(D2)], [d(null, { boneAgeYears: 8 })], ['-/8/-', `${D1}/-/-`, `${D2}/-/-`]));

    it('różny wiek kostny i dwa identyfikatory nadane przy wpisaniu nadal zostawiają oba', async () => {
      await obie([d(D1, { boneAgeYears: 8.5 })], [d(null, { boneAgeYears: 8 })], ['-/8/-', `${D1}/8.5/-`]);
      await obie([d(D1, { uid: 'm-1' })], [d(null, { uid: 'm-2' })], ['-/-/m-2', `${D1}/-/m-1`]);
    });
  });

  it('wiek kostny tylko w jednej karcie uzupełnia pomiar, dwa różne zostawiają oba', async () => {
    const wk = boneAgeYears => ({ ...D, boneAgeYears });
    expect(await wiersze([wk(8)], [D])).toEqual([wk(8)]);
    expect(await wiersze([D], [wk(8)])).toEqual([wk(8)]);
    expect((await wiersze([wk(8)], [wk(8.5)])).map(row => row.boneAgeYears)).toEqual([8.5, 8]);
    // Pełna zgodność ma pierwszeństwo, więc kolejność wierszy niczego nie zmienia.
    for (const stara of [[wk(8), D], [D, wk(8)]]) for (const zostaje of [[D, wk(8)], [wk(8), D]]) {
      expect((await wiersze(stara, zostaje)).map(row => row.boneAgeYears ?? null).sort()).toEqual([8, null]);
    }
  });

  it('komentarz tylko w jednej karcie zostaje przy pomiarze, dwa różne zostawiają oba', async () => {
    const opis = arrowComment => ({ ...D, arrowEnabled: true, arrowComment });
    expect(await wiersze([opis('Fikcyjny komentarz A')], [D])).toEqual([opis('Fikcyjny komentarz A')]);
    expect((await wiersze([opis('Fikcyjny komentarz A')], [opis('Fikcyjny komentarz B')])).map(row => row.arrowComment))
      .toEqual(['Fikcyjny komentarz B', 'Fikcyjny komentarz A']);
  });

  it('kolejność wierszy w tabelach nie zmienia wyniku, a żaden wiek kostny ani komentarz nie ginie', async () => {
    const wk = { ...D, boneAgeYears: 8 }, a = { ...D, arrowEnabled: true, arrowComment: 'A' }, b = { ...a, arrowComment: 'B' };
    const obraz = lista => lista.map(row => `${row.boneAgeYears ?? '-'}/${row.arrowComment || '-'}`).sort();
    const wynik = obraz(await wiersze([wk], [a, b]));
    expect(wynik).toEqual(['-/B', '8/A']);
    expect(obraz(await wiersze([wk], [b, a]))).toEqual(wynik);
    const odwrotnie = obraz(await wiersze([a, b], [wk]));
    expect(odwrotnie).toEqual(['-/B', '8/A']);
    expect(obraz(await wiersze([b, a], [wk]))).toEqual(odwrotnie);
  });

  it('dawny pomiar łączy się z taką samą kopią wpisaną ponownie lub poprawioną i przejmuje jej identyfikator', async () => {
    const u = uid => (uid ? { ...D, uid } : D);
    for (const wlasny of ['m-11111111-1111-4111-8111-111111111111', 'm-archive-22222222', 'm-visit-33333333']) {
      for (const dawny of [undefined, 'm-review-b', 'm-para-b']) {
        expect(await wiersze([u(wlasny)], [u(dawny)])).toEqual([u(wlasny)]);
        expect(await wiersze([u(dawny)], [u(wlasny)])).toEqual([u(wlasny)]);
        // Dzień może mieć tylko jedna z kopii.
        const dzien = { dateISO: '2023-10-03' };
        expect(await wiersze([{ ...u(wlasny), ...dzien }], [u(dawny)])).toEqual([{ ...u(wlasny), ...dzien }]);
        expect(await wiersze([u(wlasny)], [{ ...u(dawny), ...dzien }])).toEqual([{ ...u(wlasny), ...dzien }]);
        // Inny wzrost albo masa: zostają oba.
        for (const inny of [{ height: 129.5 }, { weight: 26.1 }]) {
          expect(await wiersze([{ ...u(wlasny), ...inny }], [u(dawny)])).toHaveLength(2);
        }
      }
    }
  });

  it('dwa różne identyfikatory nadane przy wpisaniu lub poprawce to nadal dwa pomiary', async () => {
    const po = await wiersze([{ ...D, uid: 'm-1' }], [{ ...D, uid: 'm-2' }]);
    expect(po.map(row => row.uid)).toEqual(['m-2', 'm-1']);
  });

  it('kopia wpisana ponownie też łączy się sztuka za sztukę', async () => {
    const u = uid => ({ ...D, uid });
    expect(await wiersze([u('m-1'), u('m-2')], [D])).toHaveLength(2);
    expect(await wiersze([D, D], [u('m-1')])).toHaveLength(2);
    // Każda karta ma dwa pomiary, więc zostają dwa, w dowolnej kolejności wierszy.
    for (const stara of [[D, u('m-1')], [u('m-1'), D]]) for (const zostaje of [[D, u('m-2')], [u('m-2'), D]]) {
      expect((await wiersze(stara, zostaje)).map(row => row.uid).sort()).toEqual(['m-1', 'm-2']);
    }
  });

  it('wiek kostny dopisany przy poprawce zostaje przy połączonym pomiarze', async () => {
    const poprawiony = { ...D, uid: 'm-1', boneAgeYears: 8 };
    expect(await wiersze([poprawiony], [D])).toEqual([poprawiony]);
    expect(await wiersze([D], [poprawiony])).toEqual([poprawiony]);
  });

  it('pomiar o tym samym identyfikatorze nie zabiera pary innemu', async () => {
    // „m-review-a” to ten sam pomiar w obu kartach, więc drugi wiersz bez identyfikatora nie ma pary.
    const u = { ...D, uid: 'm-review-a' };
    expect((await wiersze([u, D], [u])).map(row => row.uid)).toEqual(['m-review-a', undefined]);
    expect((await wiersze([D, u], [u, D])).map(row => row.uid)).toEqual(['m-review-a', undefined]);
  });

  it('w Free reguła się nie zmienia: takie same wiek, wzrost i masa to jeden pomiar', async () => {
    const { po } = await polacz([D, wiersz(80, 118, 21)], [D, D], 'free');
    expect(miesiace(po)).toEqual([80, 104, 104]);
    expect(miesiace((await polacz([D, D], [wiersz(80, 118, 21)], 'free')).po)).toEqual([80, 104]);
  });
});

describe('P-LACZENIE-POMIAROW • punkty leczenia, spożycie i bieżący pomiar po połączeniu', () => {
  const punkt = uid => ({ id: 'gh-fikcyjny-1', ageYears: 8, ageMonths: 8, height: 129, weight: 26, ...(uid && { measurementUid: uid }) });
  const zPunktem = (uid, punkty, user) => ({
    ...karta([SERIA[0], { ...D, ...(uid && { uid }) }, SERIA[2]], user), ghTherapyPoints: punkty.map(punkt),
  });
  async function para(stara, zostaje) {
    const { v, win } = await konto();
    const a = await v.savePatient(stara, { dedup: false });
    await odstep();
    const b = await v.savePatient(zostaje, { dedup: false, forceNew: true });
    await odstep();
    const wczytana = await glowa(v, a.patientId);
    await v.mergePatients(a.patientId, b.patientId);
    await odstep();
    return { v, win, a: a.patientId, b: b.patientId, wczytana };
  }
  // Historia i tempo pokazują każdy pomiar raz, a każdy punkt leczenia wskazuje wiersz tabeli.
  async function sprawdz(v, win, id) {
    const po = await glowa(v, id), uidy = pomiary(po).map(row => row.uid);
    expect(miesiace(po)).toEqual([80, 104, 126]);
    expect(win.VildaGrowthHistory.tempoMeasurements(po).map(row => row.ageMonths)).toEqual([80, 104, 126]);
    expect((await v.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement').map(e => e.ageMonths))
      .toEqual([138, 126, 104, 80]);
    expect(po.ghTherapyPoints).toHaveLength(1);
    const [{ measurementUid }] = po.ghTherapyPoints;
    if (measurementUid) expect(uidy).toContain(measurementUid);
    return po;
  }

  const UKLADY = [
    ['sprawdzone w obu, punkt w dawnej', 'm-review-a', 'm-review-b', ['m-review-a'], []],
    ['sprawdzone w obu, punkt w tej, która zostaje', 'm-review-a', 'm-review-b', [], ['m-review-b']],
    ['sprawdzone w obu, ten sam punkt w obu', 'm-review-a', 'm-review-b', ['m-review-a'], ['m-review-b']],
    ['poprawiony w dawnej, punkt w tej, która zostaje', 'm-1', 'm-review-b', [], ['m-review-b']],
    ['poprawiony w dawnej, ten sam punkt w obu', 'm-1', 'm-review-b', ['m-1'], ['m-review-b']],
    ['wpisany ponownie w tej, która zostaje, punkt w dawnej', 'm-review-a', 'm-2', ['m-review-a'], []],
    ['wpisany ponownie w tej, która zostaje, punkt tamże', undefined, 'm-2', [], ['m-2']],
  ];
  for (const [opis, stara, zostaje, wStarej, wZostaje] of UKLADY) {
    it(`${opis}: punkt wskazuje pomiar, który został`, async () => {
      const { v, win, b } = await para(zPunktem(stara, wStarej), zPunktem(zostaje, wZostaje, { dobISO: '2015-02-10' }));
      await sprawdz(v, win, b);
    });

    // Karta scalona w innym oknie: formularz, który ją trzymał, ponawia zapis do wspólnej karty (P-ZAPIS-USUNIETEJ).
    it(`${opis}: ponowiony zapis dawnej karty nie dopisuje połączonego pomiaru`, async () => {
      const dob = { dobISO: '2015-02-10' };
      const { v, win, a, b, wczytana } = await para(zPunktem(stara, wStarej, dob), zPunktem(zostaje, wZostaje, dob));
      const form = structuredClone(wczytana);
      form.user.weight = 34.5;
      await expect(v.savePatient(structuredClone(form), { patientId: a, dedup: false, baselinePayload: wczytana }))
        .rejects.toMatchObject({ code: 'PATIENT_DELETED', mergedIntoPatientId: b });
      const przed = structuredClone(wczytana);
      await v.savePatient(form, { patientId: b, dedup: false, baselinePayload: wczytana, dolaczPoScaleniu: a });
      expect(wczytana).toEqual(przed);
      expect((await sprawdz(v, win, b)).user.weight).toBe(34.5);
    });
  }

  async function ponow(stara, zostaje, zmien, wspolna) {
    const dob = { dobISO: '2015-02-10' };
    const { v, a, b, wczytana } = await para(karta(stara, dob), karta(zostaje, dob));
    if (wspolna) {
      const nowa = structuredClone(await glowa(v, b));
      wspolna(pomiary(nowa));
      await v.savePatient(nowa, { patientId: b, dedup: false });
      await odstep();
    }
    const form = structuredClone(wczytana);
    zmien(pomiary(form));
    await v.savePatient(form, { patientId: b, dedup: false, baselinePayload: wczytana, dolaczPoScaleniu: a });
    return pomiary(await glowa(v, b));
  }
  const a = { ...D, uid: 'm-review-a' }, b = { ...D, uid: 'm-review-b' };

  it('ponowiony zapis: poprawka i usunięcie z formularza zostają, a wspólna karta oddaje wiek kostny', async () => {
    for (const [stary, nowy] of [[a, b], [D, { ...D, uid: 'm-2' }], [a, { ...D, uid: 'm-2' }]]) {
      expect((await ponow([stary], [nowy], rows => { rows[0].height = 130; })).map(row => row.height)).toEqual([130]);
      expect(miesiace({ advanced: { data: { measurements: await ponow([stary, SERIA[2]], [nowy, SERIA[2]], rows => { rows.shift(); }) } } }))
        .toEqual([126]);
      const [zostal, ...wiecej] = await ponow([stary], [{ ...nowy, boneAgeYears: 8 }], () => {});
      expect([zostal.boneAgeYears, wiecej]).toEqual([8, []]);
    }
  });

  it('ponowiony zapis: inny wiek kostny wpisany w formularzu niczego nie nadpisuje', async () => {
    const po = await ponow([a], [{ ...b, boneAgeYears: 8 }], rows => { rows[0].boneAgeYears = 9; });
    expect(po.map(row => row.boneAgeYears).sort()).toEqual([8, 9]);
  });

  const M1 = { ...D, uid: 'm-1' }, WK9 = { boneAgeYears: 9, arrowEnabled: true, arrowComment: 'Fikcyjny komentarz' };
  const tresc = rows => rows.map(row => [row.height, row.boneAgeYears ?? null, row.arrowComment || '', row.uid || '']).sort();

  it('ponowiony zapis: wiek kostny i komentarz ze wspólnej karty zostają także przy tym samym identyfikatorze', async () => {
    for (const kopia of [D, b, M1]) {
      expect(tresc(await ponow([M1], [{ ...kopia, ...WK9 }], () => {}))).toEqual([[129, 9, 'Fikcyjny komentarz', 'm-1']]);
      // Poprawiony w formularzu wzrost nie usuwa wieku kostnego.
      expect(tresc(await ponow([M1], [{ ...kopia, ...WK9 }], rows => { rows[0].height = 130; })))
        .toEqual([[130, 9, 'Fikcyjny komentarz', 'm-1']]);
      // Inny wiek kostny wpisany w formularzu: zostają oba, a identyfikator ma tylko pomiar z formularza.
      expect(tresc(await ponow([M1], [{ ...kopia, ...WK9 }], rows => { rows[0].boneAgeYears = 10; })))
        .toEqual([[129, 10, '', 'm-1'], [129, 9, 'Fikcyjny komentarz', '']]);
      expect(tresc(await ponow([M1, SERIA[2]], [{ ...kopia, ...WK9 }, SERIA[2]], rows => { rows.shift(); }))).toEqual([[137, null, '', '']]);
    }
  });

  it('ponowiony zapis: różne dawne pomiary bez identyfikatora zostają oba', async () => {
    const wk = boneAgeYears => ({ ...D, boneAgeYears });
    expect(tresc(await ponow([wk(8)], [wk(8.5)], () => {}))).toEqual([[129, 8, '', ''], [129, 8.5, '', '']]);
    expect(tresc(await ponow([D], [D, D], () => {}))).toEqual([[129, null, '', ''], [129, null, '', '']]);
    // Uzupełniony ze wspólnej karty nie zabiera drugiego takiego samego.
    expect(tresc(await ponow([D], [{ ...wk(9), uid: 'm-2' }, wk(9)], () => {}))).toEqual([[129, 9, '', ''], [129, 9, '', 'm-2']]);
    // Usunięty w formularzu znika tylko swój pomiar.
    expect(tresc(await ponow([wk(8)], [wk(8.5)], rows => { rows.pop(); }))).toEqual([[129, 8.5, '', '']]);
    // Formularz poprawiony na to samo, co jest we wspólnej karcie: jeden pomiar.
    expect(tresc(await ponow([wk(8)], [wk(8.5)], rows => { rows[0].boneAgeYears = 8.5; }))).toEqual([[129, 8.5, '', '']]);
    expect(tresc(await ponow([D], [wk(8)], rows => { rows[0].boneAgeYears = 9; }))).toEqual([[129, 8, '', ''], [129, 9, '', '']]);
  });

  it('ponowiony zapis: poprawka na wspólnej karcie po scaleniu nie daje dwóch pomiarów z jednym identyfikatorem', async () => {
    const wzrost = height => rows => { rows[0].height = height; };
    expect(tresc(await ponow([M1], [D], () => {}, wzrost(130)))).toEqual([[130, null, '', 'm-1']]);
    expect(tresc(await ponow([M1], [D], wzrost(130), wzrost(130)))).toEqual([[130, null, '', 'm-1']]);
    expect(tresc(await ponow([M1], [D], rows => { rows[0].boneAgeYears = 8; }, wzrost(130)))).toEqual([[130, 8, '', 'm-1']]);
    // Poprawiony różnie w obu miejscach: zostają oba.
    expect(tresc(await ponow([M1], [D], wzrost(131), wzrost(130)))).toEqual([[130, null, '', ''], [131, null, '', 'm-1']]);
  });

  it('ponowiony zapis: dzień ze wspólnej karty zostaje, a dzień wpisany inaczej w formularzu zostawia oba', async () => {
    const d1 = '2023-10-03', d2 = '2023-10-17', dni = rows => rows.map(row => [row.height, row.dateISO || null]).sort();
    for (const [wczytany, kopia] of [[D, D], [a, b], [M1, D], [D, M1], [M1, M1]]) {
      const wspolny = { ...kopia, dateISO: d1 };
      expect(dni(await ponow([wczytany], [wspolny], () => {}))).toEqual([[129, d1]]);
      expect(dni(await ponow([wczytany], [wspolny], rows => { rows[0].dateISO = d1; }))).toEqual([[129, d1]]);
      expect(dni(await ponow([wczytany], [wspolny], rows => { rows[0].dateISO = d2; }))).toEqual([[129, d1], [129, d2]]);
      expect(dni(await ponow([wczytany, SERIA[2]], [wspolny, SERIA[2]], rows => { rows.shift(); }))).toEqual([[137, null]]);
      // Formularz miał dzień, a wspólna karta nie: zostaje dzień z formularza.
      expect(dni(await ponow([{ ...wczytany, dateISO: d1 }], [kopia === M1 && wczytany === M1 ? D : kopia], () => {}))).toEqual([[129, d1]]);
    }
    // Wzrost poprawiony w formularzu nie jest sprzeczny z dniem dopisanym przez scalenie.
    for (const kopia of [D, b, M1]) {
      expect(dni(await ponow([M1], [{ ...kopia, dateISO: d1 }], rows => { rows[0].height = 130; }))).toEqual([[130, d1]]);
    }
    // Dzień wpisany w formularzu inaczej niż na wspólnej karcie: wiek kostny z tym samym dniem w obu zostaje w obu.
    const obaDni = await ponow([{ ...M1, dateISO: d1, boneAgeYears: 8 }], [{ ...M1, dateISO: d1, boneAgeYears: 8 }],
      rows => { rows[0].dateISO = d2; }, rows => { rows[0].dateISO = '2023-10-24'; });
    expect(obaDni.map(row => [row.dateISO, row.boneAgeYears]).sort()).toEqual([[d2, 8], ['2023-10-24', 8]]);
  });

  const D1 = '2023-10-03', D2 = '2023-10-17', K = 'Fikcyjny komentarz';
  const pelna = rows => rows.map(row => [row.ageMonths, row.height, row.weight, row.dateISO || '', row.boneAgeYears ?? null, row.arrowComment || ''].join('/')).sort();

  it('ponowiony zapis: poprawka dawnego pomiaru w formularzu nie usuwa wieku kostnego ani komentarza z drugiej karty', async () => {
    const zmiany = [
      [rows => { rows[0].height = 130; }, `104/130/26/${D1}`], [rows => { rows[0].weight = 27; }, `104/129/27/${D1}`],
      [rows => { rows[0].ageMonths = 105; }, `105/129/26/${D1}`], [rows => { rows[0].dateISO = D2; }, `104/129/26/${D2}`],
      [rows => { delete rows[0].dateISO; }, '104/129/26/'],
    ];
    const formularz = { ...D, dateISO: D1 };
    // Poprawki dawnego pomiaru nie da się odróżnić od innego pomiaru wpisanego po usunięciu: zostają oba.
    for (const [zmien, wynik] of zmiany) {
      expect(pelna(await ponow([formularz], [{ ...D, boneAgeYears: 8 }], zmien))).toEqual([`104/129/26/${D1}/8/`, `${wynik}//`].sort());
      expect(pelna(await ponow([formularz], [{ ...D, uid: 'm-2', arrowEnabled: true, arrowComment: K }], zmien)))
        .toEqual([`104/129/26/${D1}//${K}`, `${wynik}//`].sort());
      // Gdy wspólna karta nic do niego nie dodała, zostaje sama poprawka.
      expect(pelna(await ponow([formularz], [{ ...D, dateISO: D1 }], zmien))).toEqual([`${wynik}//`]);
      expect(pelna(await ponow([formularz], [D], zmien))).toEqual([`${wynik}//`]);
    }
    // Usunięty w formularzu znika, gdy nie wpisano tam nic nowego.
    expect((await ponow([formularz, SERIA[2]], [{ ...D, boneAgeYears: 8 }, SERIA[2]], rows => { rows.shift(); })).map(row => row.ageMonths)).not.toContain(104);
  });

  it('ponowiony zapis: gdy nie wiadomo, który pomiar poprawiono, wiek kostny drugiej karty zostaje', async () => {
    const po = await ponow([{ ...D, dateISO: D1 }, { ...D, height: 130, dateISO: D2 }], [{ ...D, boneAgeYears: 8 }],
      rows => { rows[0].weight = 27; rows[1].weight = 28; });
    expect(po.filter(row => row.boneAgeYears === 8)).toHaveLength(1);
    expect(po.map(row => row.weight).sort()).toEqual([26, 27, 28]);
  });

  it('ponowiony zapis: dzień znany tylko wspólnej karcie nie znika przy zmianie miesiąca albo dnia i wzrostu', async () => {
    for (const [wczytany, kopia] of [[D, D], [a, b], [M1, D]]) {
      const wspolny = { ...kopia, dateISO: D1 };
      expect(pelna(await ponow([wczytany], [wspolny], rows => { rows[0].ageMonths = 105; }))).toEqual([`104/129/26/${D1}//`, '105/129/26///']);
      expect(pelna(await ponow([wczytany], [wspolny], rows => { Object.assign(rows[0], { dateISO: D2, height: 130 }); })))
        .toEqual([`104/129/26/${D1}//`, `104/130/26/${D2}//`]);
    }
  });

  it('ponowiony zapis: pomiar z innego dnia dopisany do wspólnej karty nie rozdziela połączonej pary', async () => {
    const po = await ponow([{ ...D, boneAgeYears: 8 }], [{ ...D, dateISO: D1 }], () => {}, rows => { rows.push({ ...D, uid: 'm-9', dateISO: D2 }); });
    expect(pelna(po)).toEqual([`104/129/26/${D1}/8/`, `104/129/26/${D2}//`]);
  });

  it('ponowiony zapis: poprawka jednego z dwóch takich samych dawnych pomiarów nie usuwa pomiaru drugiej karty', async () => {
    const druga = [{ ...D, dateISO: D1, boneAgeYears: 8 }, { ...D, dateISO: D2, boneAgeYears: 9 }];
    for (const kopia of [druga, druga.map(({ dateISO, ...row }) => row)]) for (const nr of [0, 1]) {
      for (const zmiana of [{ height: 129.5 }, { height: 129.5, uid: 'm-nowy' }, { boneAgeYears: 10 }]) {
        const po = await ponow([D, D], kopia, rows => { Object.assign(rows[nr], zmiana); });
        expect(po.map(row => row.boneAgeYears)).toEqual(expect.arrayContaining([8, 9]));
        for (const row of kopia) expect(po).toContainEqual(expect.objectContaining(row));
      }
    }
  });

  it('ponowiony zapis: po poprawce dawnego pomiaru punkt leczenia i spożycie wspólnej karty wskazują istniejący pomiar', async () => {
    const punkt = { ghTherapyPoints: [{ id: 'gh-fikcyjny-9', ageYears: 8, ageMonths: 8, height: 129, weight: 26, measurementUid: 'm-review-b' }] };
    const spozycie = { intake: { history: [{ months: 104, ageMonths: 104, height: 129, weight: 26, uid: 'm-review-b' }] } };
    for (const dane of [punkt, spozycie, { ...punkt, ...spozycie }]) {
      const { v, a: idA, b: idB, wczytana } = await para(karta([D]), { ...karta([{ ...D, uid: 'm-review-b' }]), ...structuredClone(dane) });
      const formularz = structuredClone(wczytana);
      pomiary(formularz).find(row => row.ageMonths === 104).height = 129.5;
      await v.savePatient(formularz, { patientId: idB, dedup: false, baselinePayload: wczytana, dolaczPoScaleniu: idA });
      const po = await glowa(v, idB), wiersze104 = pomiary(po).filter(row => row.ageMonths === 104);
      expect(wiersze104.map(row => `${row.height}/${row.uid || '-'}`).sort()).toEqual(['129.5/-', '129/m-review-b']);
      for (const wpis of [...(po.ghTherapyPoints || []).map(p => p.measurementUid), ...(po.intake?.history || []).map(p => p.uid)]) {
        expect(pomiary(po).some(row => row.uid === wpis)).toBe(true);
      }
    }
  });

  it('ponowiony zapis: komentarz z formularza nie trafia do pomiaru z innego dnia dopisanego po scaleniu', async () => {
    const po = await ponow([{ ...D, arrowEnabled: true, arrowComment: K }], [{ ...D, dateISO: D1, boneAgeYears: 9 }], () => {},
      rows => { rows.push({ ...D, dateISO: D2, boneAgeYears: 8 }); });
    expect(po.find(row => row.dateISO === D1)).toMatchObject({ boneAgeYears: 9, arrowComment: K });
    expect(po.find(row => row.dateISO === D2).arrowComment || '').toBe('');
  });

  it('ponowiony zapis: strona dostaje każdy pomiar uzupełniony ze wspólnej karty, żeby następny zapis go nie skasował', async () => {
    const dob = { dobISO: '2015-02-10' }, d1 = { ...D, dateISO: D1 };
    for (const [wczytany, kopia, wynik] of [
      [D, { ...d1, boneAgeYears: 9 }, [`104/129/26/${D1}/9/`]], [M1, { ...d1, boneAgeYears: 9 }, [`104/129/26/${D1}/9/`]],
      [d1, { ...D, uid: 'm-2', boneAgeYears: 9 }, [`104/129/26/${D1}/9/`]], [M1, { ...D, boneAgeYears: 9 }, ['104/129/26//9/']],
      [M1, { ...D, arrowEnabled: true, arrowComment: K }, [`104/129/26///${K}`]], [M1, D, []],
    ]) {
      const { v, a: idA, b: idB, wczytana } = await para(karta([wczytany], dob), karta([kopia], dob));
      const { przyjeteZBazy, scalonoZBazy } = await v.savePatient(structuredClone(wczytana),
        { patientId: idB, dedup: false, baselinePayload: wczytana, dolaczPoScaleniu: idA });
      expect(przyjeteZBazy.map(item => item.gdzie)).toEqual(wynik.map(() => 'advanced'));
      expect(pelna(przyjeteZBazy.map(item => item.pomiar)).map(row => row.replace('/null/', '//'))).toEqual(wynik);
      expect(scalonoZBazy).toBe(0);
    }
  });

  it('ponowiony zapis: pomiar z innego dnia dopisany po scaleniu nie przejmuje wieku kostnego z formularza', async () => {
    const po = await ponow([{ ...D, uid: 'm-review-a', boneAgeYears: 8 }], [{ ...D, uid: 'm-review-b', dateISO: D1 }], () => {}, rows => {
      rows.find(row => row.ageMonths === 104).height = 129.7;
      rows.push({ ...D, uid: 'm-inny', dateISO: D2 });
    });
    expect(po.find(row => row.uid === 'm-inny')).toMatchObject({ dateISO: D2 });
    expect(po.find(row => row.uid === 'm-inny').boneAgeYears ?? null).toBeNull();
  });

  it('ponowiony zapis: nowy pomiar wpisany po usunięciu dawnego nie przejmuje jego wieku kostnego, dnia ani komentarza', async () => {
    const d1 = { ...D, dateISO: D1 };
    for (const uid of ['m-nowy', undefined]) {
      for (const [nowy, wynik] of [
        [wiersz(104, 129.6, 26.4, { dateISO: D2 }), `104/129.6/26.4/${D2}//`], [wiersz(104, 129.6, 26.4), '104/129.6/26.4///'],
        [wiersz(119, 129, 26, { dateISO: '2025-01-15' }), '119/129/26/2025-01-15//'],
      ]) {
        const zamien = rows => { rows.splice(0, 1, { ...nowy, ...(uid && { uid }) }); };
        expect(pelna(await ponow([d1], [{ ...D, uid: 'm-2', boneAgeYears: 8 }], zamien))).toEqual([`104/129/26/${D1}/8/`, wynik].sort());
        expect(pelna(await ponow([D], [{ ...d1, arrowEnabled: true, arrowComment: K }], zamien))).toEqual([`104/129/26/${D1}//${K}`, wynik].sort());
      }
    }
  });

  it('ponowiony zapis: okno „Wzrastanie” nadaje poprawionemu pomiarowi identyfikator, a dane drugiej karty zostają', async () => {
    const zUidem = zmiana => rows => { Object.assign(rows[0], zmiana, { uid: 'm-nowy' }); }, d1 = { ...D, dateISO: D1 };
    for (const kopia of [D, { ...D, uid: 'm-2' }, b]) {
      expect(pelna(await ponow([d1], [{ ...kopia, boneAgeYears: 8 }], zUidem({ height: 130 })))).toEqual([`104/129/26/${D1}/8/`, `104/130/26/${D1}//`]);
      expect(pelna(await ponow([D], [{ ...kopia, dateISO: D1, boneAgeYears: 8 }], zUidem({ height: 130 })))).toEqual([`104/129/26/${D1}/8/`, '104/130/26///']);
      expect(pelna(await ponow([D], [{ ...kopia, dateISO: D1 }], zUidem({})))).toEqual([`104/129/26/${D1}//`]);
    }
    expect(pelna(await ponow([D], [{ ...D, dateISO: D1, boneAgeYears: 8 }], zUidem({ boneAgeYears: 9 }))))
      .toEqual(['104/129/26//9/', `104/129/26/${D1}/8/`]);
    expect(pelna(await ponow([d1], [{ ...D, arrowEnabled: true, arrowComment: K }], zUidem({ height: 130 })))).toEqual([`104/129/26/${D1}//${K}`, `104/130/26/${D1}//`]);
  });

  it('ponowiony zapis: punkt leczenia idzie za pomiarem, któremu okno „Wzrastanie” tylko nadało identyfikator', async () => {
    const dob = { dobISO: '2015-02-10' };
    for (const [zmiana, uidy, punkt] of [
      [{ uid: 'm-nowy' }, ['m-nowy'], 'm-nowy'],
      [{ height: 130, uid: 'm-nowy' }, ['m-nowy', 'm-review-b'], 'm-review-b'],
    ]) {
      const { v, a: idA, b: idB, wczytana } = await para(zPunktem(undefined, [], dob),
        zPunktem('m-review-b', ['m-review-b'], dob));
      const form = structuredClone(wczytana);
      const wspolna = await glowa(v, idB);
      pomiary(wspolna).find(row => row.uid === 'm-review-b').boneAgeYears = 8;
      await v.savePatient(wspolna, { patientId: idB, dedup: false });
      Object.assign(pomiary(form)[1], zmiana);
      await v.savePatient(form, { patientId: idB, dedup: false, baselinePayload: wczytana, dolaczPoScaleniu: idA });
      const po = await glowa(v, idB);
      expect(pomiary(po).map(row => row.uid).filter(Boolean).sort()).toEqual(uidy);
      expect(po.ghTherapyPoints.map(p => p.measurementUid)).toEqual([punkt]);
    }
  });

  it('ponowiony zapis: wiek kostny z formularza nie zostaje przy pomiarze z innego dnia ani po usunięciu', async () => {
    for (const [stary, nowy] of [[M1, D], [a, b], [D, D]]) {
      for (const [zmiana, wynik] of [
        [{ dateISO: D2 }, `104/129/26/${D2}/8/`], [{ dateISO: D2, boneAgeYears: null }, `104/129/26/${D2}//`],
        [{ ageMonths: 105, boneAgeYears: 9 }, '105/129/26//9/'], [{ ageMonths: 105, boneAgeYears: null }, '105/129/26///'],
      ]) {
        const po = await ponow([{ ...stary, boneAgeYears: 8 }], [{ ...nowy, dateISO: D1 }], rows => { Object.assign(rows[0], zmiana); });
        expect(pelna(po)).toEqual([`104/129/26/${D1}//`, wynik].sort());
      }
      const komentarz = await ponow([{ ...stary, arrowEnabled: true, arrowComment: K }], [{ ...nowy, dateISO: D1 }],
        rows => { rows[0].dateISO = D2; delete rows[0].arrowEnabled; delete rows[0].arrowComment; });
      expect(pelna(komentarz)).toEqual([`104/129/26/${D1}//`, `104/129/26/${D2}//`]);
    }
  });

  describe('dzień ostatniej wizyty dawnej karty, którego nie da się przypisać na pewno', () => {
    const W = wiersz(138, 140, 34), W1 = '2026-08-11', W2 = '2026-09-08', pozniej = { age: 12, ageMonths: 1, height: 143, weight: 35, dobISO: '2015-02-10' };
    const polaczW = async (stara, zostaje) => {
      const { v, b: id } = await para(stara, zostaje), po = await glowa(v, id);
      return { po, rows: pomiary(po).filter(row => row.ageMonths === 138).map(row => `${row.dateISO || '-'}/${row.boneAgeYears ?? '-'}`).sort() };
    };
    const punktW = uid => [{ id: 'gh-fikcyjny-1', ageYears: 11, ageMonths: 6, height: 140, weight: 34, dateISO: W1, measurementUid: uid }];

    it('punkt leczenia ma inny dzień: pomiar i wizyta zostają bez dnia', async () => {
      const stara = karta([], { measuredAtISO: W2 });
      expect((await polaczW(stara, { ...karta([{ ...W, uid: 'm-review-1' }], pozniej), ghTherapyPoints: punktW('m-review-1') })).rows).toEqual(['-/-']);
      expect((await polaczW(stara, { ...karta([], { measurementUid: 'm-w' }), ghTherapyPoints: punktW('m-w') })).po.user.measuredAtISO).toBeUndefined();
    });

    it('drugi możliwy dzień jest w wizycie: wiek kostny nie dostaje żadnego', async () => {
      const zDniami = user => karta([{ ...W, dateISO: W1 }], { measuredAtISO: W2, ...user });
      const { rows } = await polaczW(zDniami(), karta([{ ...W, boneAgeYears: 8 }], pozniej));
      expect(rows).toContain('-/8');
      expect((await polaczW(karta([{ ...W, boneAgeYears: 8 }], pozniej), zDniami({ dobISO: '2015-02-10' }))).rows).toContain('-/8');
      // Także wtedy, gdy ma własny identyfikator.
      expect((await polaczW(zDniami(), karta([{ ...W, uid: 'm-00', boneAgeYears: 8 }], pozniej))).rows).toContain('-/8');
    });

    const zWiekiem = { boneAgeYears: 8, boneAgeContext: { version: 1, current: { years: 8, atAgeMonths: 138, dateISO: null, source: 'measured', id: 'b1' }, last: null } };
    const zAdv = (payload, adv, com) => {
      Object.assign(payload.advanced, structuredClone(adv));
      if (com) Object.assign(payload.advanced.data, { currentArrowEnabled: true, currentArrowComment: com });
      return payload;
    };
    const jawna = dateISO => ({ visit: { version: 1, visitId: '00000002-0000-4000-8000-000000000002', patientId: null, clinicalDateISO: dateISO,
      createdAtISO: '2026-08-20T10:00:00.000Z', origin: 'explicit' } });

    it('ostatnia wizyta bez dnia równa dawnemu pomiarowi: dzień drugiej karty niczego nie łączy', async () => {
      const zDniem = { ...W, dateISO: W2 };
      // Wiek kostny wizyty bez dnia nie trafia do pomiaru z dniem.
      expect((await polaczW(zAdv(karta([zDniem]), zWiekiem), karta([W], pozniej))).rows).toEqual(['-/8', `${W2}/-`]);
      // Wizyta z innym dniem w punkcie leczenia zostaje osobnym pomiarem.
      const { po, rows } = await polaczW({ ...karta([{ ...zDniem, boneAgeYears: 9 }], { measurementUid: 'm-w' }), ghTherapyPoints: punktW('m-w') }, karta([W], pozniej));
      expect(rows).toEqual(['-/-', `${W2}/9`]);
      expect(pomiary(po).find(row => row.uid === po.ghTherapyPoints[0].measurementUid).dateISO).toBeUndefined();
      // Komentarz wizyty i komentarz dawnego pomiaru zostają oba.
      for (const [stary, nowy] of [[{ ...W, arrowEnabled: true, arrowComment: 'Y' }, zDniem], [{ ...zDniem, arrowEnabled: true, arrowComment: 'Y' }, W]]) {
        const lista = pomiary((await polaczW(zAdv(karta([stary]), {}, 'X'), karta([nowy], pozniej))).po);
        expect(lista.map(row => row.arrowComment || '').filter(Boolean).sort()).toEqual(['X', 'Y']);
      }
      // Tak samo, gdy wizyta bez dnia jest w karcie, która zostaje.
      expect((await polaczW(karta([{ ...W, boneAgeYears: 8 }], pozniej), { ...karta([zDniem]), ...jawna(W1) })).rows).toEqual(['-/8', `${W2}/-`]);
    });

    it('ostatnia wizyta z dniem równa dawnemu pomiarowi bez dnia: zostają oba, ze swoimi danymi', async () => {
      const zDniem = { ...W, dateISO: W2 };
      const komentarze = pomiary((await polaczW(zAdv(karta([{ ...W, arrowEnabled: true, arrowComment: 'Y' }], { measuredAtISO: W2 }), {}, 'X'), karta([zDniem], pozniej))).po);
      expect(komentarze.filter(row => row.ageMonths === 138).map(row => `${row.dateISO || '-'}/${row.arrowComment || ''}`).sort()).toEqual(['-/Y', `${W2}/X`]);
      const { rows } = await polaczW(zAdv(karta([{ ...W, boneAgeYears: 9 }], { measuredAtISO: W2 }), zWiekiem), karta([zDniem], pozniej));
      expect(rows).toEqual(['-/9', `${W2}/8`]);
    });

    it('wizyta, która zostaje, pasuje tak samo: dzień z dawnej karty nie trafia ani do niej, ani do pomiaru', async () => {
      const stara = karta([], { measuredAtISO: W2 });
      expect((await polaczW(stara, karta([{ ...W, boneAgeYears: 9 }], { measuredAtISO: W1 }))).rows).toContain('-/9');
      const { po, rows } = await polaczW(stara, karta([{ ...W, arrowEnabled: true, arrowComment: 'Y' }]));
      expect([po.user.measuredAtISO, rows]).toEqual([undefined, ['-/-']]);
    });

    it('wizyta nie dostaje dnia ani nie oddaje wieku kostnego innemu badaniu', async () => {
      const D13 = '2026-08-13', D20 = '2026-08-20';
      // Ten sam identyfikator, a inny dzień zna tylko wiersz dawnej karty.
      expect((await polaczW(karta([{ ...W, uid: 'm-x', dateISO: D20 }], { measuredAtISO: D13 }), karta([{ ...W, uid: 'm-x' }], pozniej))).rows).not.toContain(`${D13}/-`);
      // Dwa pomiary z dniami: wizyta bez dnia zostaje osobno, także gdy jeden nie ma masy albo ma inny wiek kostny.
      const { weight, ...bezMasy } = W;
      expect((await polaczW(zAdv(karta([]), zWiekiem), karta([{ ...bezMasy, dateISO: D13 }, { ...W, dateISO: D20 }], pozniej))).rows).toEqual(['-/8', `${D13}/-`, `${D20}/-`]);
      expect((await polaczW(zAdv(karta([]), zWiekiem), karta([{ ...W, dateISO: D13, boneAgeYears: 9 }, { ...W, dateISO: D20 }], pozniej))).rows).toEqual(['-/8', `${D13}/9`, `${D20}/-`]);
    });

    it('trzy karty: komentarz, wiek kostny i punkt leczenia wizyty bez dnia nie trafiają do pomiaru z innego badania', async () => {
      const trzy = async (zostaje, druga, trzecia) => {
        const { v, b: id } = await para(druga, zostaje);
        const { patientId } = await v.savePatient(trzecia, { dedup: false, forceNew: true });
        await odstep();
        await v.mergePatients(patientId, id);
        const po = await glowa(v, id);
        return { po, rows: pomiary(po).filter(row => row.ageMonths === 138).map(row => `${row.dateISO || '-'}/${row.boneAgeYears ?? '-'}/${row.arrowComment || ''}`).sort() };
      };
      const zDniem = { ...W, dateISO: W2, arrowEnabled: true, arrowComment: 'Y' };
      expect((await trzy(karta([W], pozniej), karta([zDniem], pozniej), zAdv(karta([]), {}, 'X'))).rows).toEqual(['-/-/X', `${W2}/-/Y`]);
      const { rows } = await trzy(karta([W, W], pozniej), karta([zDniem], pozniej), zAdv(karta([]), zWiekiem, 'X'));
      expect(rows).toContain('-/8/X');
      expect(rows).toContain(`${W2}/-/Y`);
      const { po } = await trzy(karta([W], pozniej), karta([{ ...W, dateISO: W2 }], pozniej), { ...karta([], { measurementUid: 'm-w' }), ghTherapyPoints: punktW('m-w') });
      const wskazany = pomiary(po).find(row => row.uid === po.ghTherapyPoints[0].measurementUid);
      expect(wskazany.dateISO).not.toBe(W2);
    });

    it('inny dzień w wierszu albo w wizycie, która zostaje: wizyta nie dostaje dnia z dawnej karty', async () => {
      const stara = karta([], { measuredAtISO: W2 });
      expect((await polaczW(stara, { ...karta([]), ...jawna(W1) })).po.user.measuredAtISO).toBeUndefined();
      expect((await polaczW(stara, zAdv(karta([{ ...W, dateISO: W1, arrowEnabled: true, arrowComment: 'Y' }]), zWiekiem))).po.user.measuredAtISO).toBeUndefined();
    });

    it('pomiar z własnym identyfikatorem albo komentarzem nie dostaje jednego z dwóch dni', async () => {
      const dwa = [{ ...W, dateISO: W1, boneAgeYears: 8 }, { ...W, dateISO: W2, boneAgeYears: 9 }];
      for (const wlasny of [{ uid: 'm-01' }, { arrowEnabled: true, arrowComment: 'Y' }]) {
        expect((await polaczW(karta(dwa, pozniej), karta([{ ...W, ...wlasny }], pozniej))).rows).toEqual(['-/-', `${W1}/8`, `${W2}/9`]);
      }
    });

    it('punkt leczenia dawnej karty ma inny dzień: jej pomiar zostaje osobno', async () => {
      const stara = { ...karta([{ ...W, uid: 'm-review-10' }], pozniej), ghTherapyPoints: punktW('m-review-10') };
      expect((await polaczW(stara, karta([{ ...W, dateISO: W2 }], pozniej))).rows).toEqual(['-/-', `${W2}/-`]);
    });

    it('kolejność dwóch takich samych pomiarów bez dnia nie decyduje o dniu', async () => {
      const para2 = [{ ...W, boneAgeYears: 8 }, W];
      for (const lista of [para2, [...para2].reverse()]) {
        expect((await polaczW(karta(lista, { measuredAtISO: W2 }), karta([], pozniej))).rows).toEqual(['-/-', '-/8']);
        expect((await polaczW(karta([], { measuredAtISO: W2 }), karta(lista, pozniej))).rows).toEqual(['-/-', '-/8']);
      }
    });
  });

  it('pomiar, którego punkt leczenia ma inny dzień, zostaje osobno', async () => {
    const zPunktu = { ...zPunktem('m-review-b', []), ghTherapyPoints: [{ ...punkt('m-review-b'), dateISO: D2 }] };
    for (const [dzien, ile] of [[D1, 2], [D2, 1]]) {
      const { v, b: id } = await para(karta([{ ...D, dateISO: dzien }]), { ...zPunktu, user: { ...zPunktu.user, dobISO: '2015-02-10' } });
      const po = pomiary(await glowa(v, id)).filter(row => row.ageMonths === 104);
      expect(po).toHaveLength(ile);
      expect(po.map(row => row.dateISO)).toContain(dzien);
    }
  });

  it('wiek kostny przypisany przez lekarza zostaje przy swoim pomiarze, gdy dzień zna tylko druga karta', async () => {
    const dzienA = '2025-08-12', [, , ostatni] = SERIA;
    for (const zostajeB of [false, true]) for (const uidA of ['m-1111', 'm-review-a3']) {
      const { v, win } = await konto(), T = win.VildaTempoWzrastania;
      const kartaA = await v.savePatient(karta([{ ...ostatni, dateISO: dzienA, uid: uidA }]), { dedup: false });
      await odstep();
      const zapis = karta([{ ...D, uid: 'm-review-b2', boneAgeYears: 9 }, { ...ostatni, uid: 'm-review-b3', boneAgeYears: 9 }], { dobISO: '2015-02-10' });
      zapis.advanced.boneAgeYears = 9;
      const kartaB = await v.savePatient(zapis, { dedup: false, forceNew: true });
      await odstep();
      const p = structuredClone(await glowa(v, kartaB.patientId)), kopie = T.badaniaZapisu(p).kopie;
      const kontekst = p.advanced.boneAgeContext || { version: 1, current: { years: 9, atAgeMonths: 138, dateISO: null, source: 'legacy' }, last: null };
      p.advanced.boneAgeContext = T.potwierdzBadanie(T.zapamietajKopie(kontekst, kopie), { years: 9, uid: 'm-review-b3', atAgeMonths: 126 }, kopie);
      p.advanced.data.boneAgeContext = structuredClone(p.advanced.boneAgeContext);
      await v.savePatient(p, { patientId: kartaB.patientId, dedup: false });
      await odstep();
      expect(T.badaniaZapisu(await glowa(v, kartaB.patientId)).badanie).toMatchObject({ lata: 9, atAgeMonths: 126 });
      const [cel, zrodlo] = zostajeB ? [kartaB, kartaA] : [kartaA, kartaB];
      await v.mergePatients(zrodlo.patientId, cel.patientId);
      const po = await glowa(v, cel.patientId), badania = T.badaniaZapisu(po), uidy = pomiary(po).map(row => row.uid);
      expect(pomiary(po).map(row => [row.ageMonths, row.dateISO || null])).toEqual([[104, null], [126, dzienA]]);
      expect(badania.badanie).toMatchObject({ lata: 9, atAgeMonths: 126 });
      expect(badania.doWskazania).toHaveLength(0);
      for (const wpis of po.advanced.boneAgeContext.undated[0].named) expect(uidy).toContain(wpis.uid);
    }
  });

  it('dzień ostatniej wizyty dawnej karty zostaje, gdy druga karta ma ten sam pomiar bez dnia', async () => {
    const dzien = '2026-08-20';
    for (const [jedna, druga] of [[{ measuredAtISO: dzien }, {}], [{}, { measuredAtISO: dzien }]]) {
      const { v, b: id } = await para(karta([D], jedna), karta([D], druga));
      expect((await glowa(v, id)).user.measuredAtISO).toBe(dzien);
    }
    const nowsza = karta([wiersz(138, 140, 34)], { age: 12, ageMonths: 0, height: 143, weight: 35, dobISO: '2015-02-10' });
    const { v, b: id } = await para(karta([], { measuredAtISO: dzien }), nowsza);
    expect(pomiary(await glowa(v, id)).map(row => [row.ageMonths, row.dateISO])).toEqual([[138, dzien]]);
  });

  it('historia spożycia i bieżący pomiar wskazują pomiar, który został', async () => {
    const intake = uid => ({ history: [{ months: 104, ageMonths: 104, height: 129, weight: 26, uid }] });
    const stara = { ...karta([{ ...D, uid: 'm-1' }]), intake: intake('m-1') };
    const zostaje = { ...karta([b], { dobISO: '2015-02-10' }), intake: intake('m-review-b') };
    const obie = await para(stara, zostaje);
    expect((await glowa(obie.v, obie.b)).intake.history.map(row => row.uid)).toEqual(['m-1']);
    // Historia spożycia przeniesiona z dawnej karty.
    const przeniesiona = await para({ ...karta([a]), intake: intake('m-review-a') }, karta([b], { dobISO: '2015-02-10' }));
    expect((await glowa(przeniesiona.v, przeniesiona.b)).intake.history.map(row => row.uid)).toEqual(['m-review-b']);
  });

  it('pomiar, który w drugiej karcie jest bieżący, nie zabiera pary innemu', async () => {
    // Karta, która zostaje, ma dwa pomiary: dawny i bieżący „m-1”. Wiersz „m-1” z dawnej karty to ten bieżący.
    const biezacy = { age: 8, ageMonths: 8, height: 129, weight: 26, dobISO: '2015-02-10', measurementUid: 'm-1' };
    const { v, b: id } = await para(karta([{ ...D, uid: 'm-1' }]), karta([D], biezacy));
    // Trzeci wiersz to pomiar ostatniej wizyty karty, która znika (P-WIEK-KOSTNY-ODCZYT, szczegół t).
    const po = pomiary(await glowa(v, id));
    expect(po.filter(row => row.ageMonths === 104).map(row => row.uid)).toEqual([undefined, 'm-1']);
    expect(po.filter(row => row.ageMonths !== 104).map(row => [row.ageMonths, row.height])).toEqual([[138, 140]]);
  });
});

describe('P-LACZENIE-POMIAROW • zapis na zmienionej wersji w PRO', () => {
  async function zapis(poprzednie, nowe, { baza = true, tryb = 'pro' } = {}) {
    const { v } = await konto(tryb);
    const pierwszy = await v.savePatient(karta([]), { dedup: false });
    await odstep();
    await v.savePatient(karta(poprzednie), { patientId: pierwszy.patientId, dedup: false });
    await odstep();
    await v.savePatient(karta(nowe), { patientId: pierwszy.patientId, dedup: false, ...(baza && { baseSnapshotId: pierwszy.snapshotId }) });
    return pomiary(await glowa(v, pierwszy.patientId));
  }

  it('dwa z trzech pomiarów bez identyfikatora: wraca tylko brakujący', async () => {
    const po = await zapis(SERIA, SERIA.slice(0, 2));
    expect(po).toEqual(SERIA);
  });

  it('ten sam pomiar zapisany dwa razy wraca do dwóch, a nie do trzech', async () => {
    expect(await zapis([D, D], [D])).toEqual([D, D]);
  });

  it('dzień badania znany tylko w bazie zostaje przy pomiarze z formularza', async () => {
    const zDniem = SERIA.map((row, k) => (k === 1 ? { ...row, dateISO: '2023-10-03' } : row));
    expect(await zapis(zDniem, SERIA.slice(0, 2))).toEqual(zDniem);
  });

  it('wiersz z leczenia GH uruchamia tę samą ochronę i nie zastępuje pomiaru', async () => {
    const gh = { ...D, ghSync: true, ghId: 'gh-1' };
    const po = await zapis(SERIA, [SERIA[0], gh], { baza: false });
    expect(po.filter(row => !row.ghSync)).toEqual(SERIA);
    expect(po.filter(row => row.ghSync)).toEqual([gh]);
  });

  it('punkt leczenia, historia spożycia i bieżący pomiar wskazują pomiar, który został', async () => {
    for (const [wBazie, wFormularzu, zostaje] of [['m-review-a', 'm-1', 'm-1'], ['m-1', 'm-review-a', 'm-1'], ['m-review-a', 'm-review-b', 'm-review-b']]) {
      const { v, win } = await konto();
      const pierwszy = await v.savePatient(karta([]), { dedup: false });
      const id = pierwszy.patientId, zapisz = (rows, uid, reszta) => v.savePatient({
        ...karta(rows), ghTherapyPoints: [{ id: 'gh-fikcyjny-1', ageYears: 8, ageMonths: 8, height: 129, weight: 26, measurementUid: uid }],
        intake: { history: [{ months: 104, ageMonths: 104, height: 129, weight: 26, uid }] },
      }, { patientId: id, dedup: false, ...reszta });
      await odstep();
      await zapisz([SERIA[0], { ...D, uid: wBazie }, SERIA[2]], wBazie);
      await odstep();
      // Formularz ma mniej wierszy i ten sam pomiar pod innym identyfikatorem, a wskazania jeszcze z bazy.
      await zapisz([{ ...D, uid: wFormularzu }], wBazie, { baseSnapshotId: pierwszy.snapshotId });
      const po = await glowa(v, id);
      expect(pomiary(po).map(row => row.uid)).toEqual([undefined, zostaje, undefined]);
      expect(po.ghTherapyPoints.map(p => p.measurementUid)).toEqual([zostaje]);
      expect(po.intake.history.map(row => row.uid)).toEqual([zostaje]);
      expect(win.VildaGrowthHistory.tempoMeasurements(po).map(row => row.ageMonths)).toEqual([80, 104, 126]);
    }
  });

  it('pomiar, który w bazie jest bieżący, nie łączy się z dawnym wierszem tej samej karty', async () => {
    // W bazie są dwa pomiary: dawny wiersz i bieżący „m-1”. Formularz ma „m-1” już w historii.
    const { v } = await konto();
    const pierwszy = await v.savePatient(karta([]), { dedup: false }), id = pierwszy.patientId;
    await odstep();
    await v.savePatient(karta(SERIA, { age: 8, ageMonths: 8, height: 129, weight: 26, measurementUid: 'm-1' }), { patientId: id, dedup: false });
    await odstep();
    await v.savePatient(karta([{ ...D, uid: 'm-1' }]), { patientId: id, dedup: false, baseSnapshotId: pierwszy.snapshotId });
    const po = pomiary(await glowa(v, id));
    expect(po.map(row => row.ageMonths)).toEqual([80, 104, 104, 126]);
    expect(po.filter(row => row.uid).map(row => [row.ageMonths, row.uid])).toEqual([[104, 'm-1']]);
  });

  it('usunięcie pomiaru na aktualnej wersji dalej działa', async () => {
    expect(await zapis(SERIA, SERIA.slice(0, 2), { baza: false })).toEqual(SERIA.slice(0, 2));
  });

  it('w Free bez zmian: decyduje wiek i wzrost', async () => {
    expect((await zapis([D, { ...D, weight: 27 }, SERIA[2]], [D], { tryb: 'free' })).map(row => [row.ageMonths, row.weight]))
      .toEqual([[104, 26], [126, 31]]);
  });
});
