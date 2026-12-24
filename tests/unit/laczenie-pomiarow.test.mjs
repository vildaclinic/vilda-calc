import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-LACZENIE-POMIAROW (decyzja właściciela z 2026-12-24): takie same pomiary przy łączeniu dwóch kart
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
    ['masa tylko w jednej karcie', { weight: null }], ['dzień badania tylko w jednej karcie', { dateISO: '2023-10-03' }],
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

  it('pomiar z identyfikatorem nadanym przy wpisaniu lub poprawce zostaje osobno', async () => {
    const u = uid => ({ ...D, uid });
    for (const wlasny of ['m-11111111-1111-4111-8111-111111111111', 'm-archive-22222222', 'm-visit-33333333']) {
      for (const drugi of [undefined, 'm-review-b', 'm-para-b', 'm-44444444-4444-4444-8444-444444444444']) {
        const drugiWiersz = drugi ? u(drugi) : D;
        expect((await wiersze([u(wlasny)], [drugiWiersz])).map(row => row.uid)).toEqual([drugi, wlasny]);
        expect((await wiersze([drugiWiersz], [u(wlasny)])).map(row => row.uid)).toEqual([wlasny, drugi]);
      }
    }
  });

  it('pomiar o tym samym identyfikacie nie zabiera pary innemu', async () => {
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

  it('wiersz z leczenia GH uruchamia tę samą ochronę i nie zastępuje pomiaru', async () => {
    const gh = { ...D, ghSync: true, ghId: 'gh-1' };
    const po = await zapis(SERIA, [SERIA[0], gh], { baza: false });
    expect(po.filter(row => !row.ghSync)).toEqual(SERIA);
    expect(po.filter(row => row.ghSync)).toEqual([gh]);
  });

  it('usunięcie pomiaru na aktualnej wersji dalej działa', async () => {
    expect(await zapis(SERIA, SERIA.slice(0, 2), { baza: false })).toEqual(SERIA.slice(0, 2));
  });

  it('w Free bez zmian: decyduje wiek i wzrost', async () => {
    expect((await zapis([D, { ...D, weight: 27 }, SERIA[2]], [D], { tryb: 'free' })).map(row => [row.ageMonths, row.weight]))
      .toEqual([[104, 26], [126, 31]]);
  });
});
