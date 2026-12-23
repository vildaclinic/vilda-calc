import { afterEach, describe, expect, it } from 'vitest';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT: zmiana punktu leczenia GH to zmiana jego pomiaru. Dawna wartość bez daty należy do pierwszego
// pomiaru z tą liczbą także po poprawce, dodaniu, usunięciu albo unieważnieniu punktu: żadna kopia nie staje się wtedy
// badaniem. Prawdziwe moduły formularza, prawdziwy zapis listy punktów i prawdziwy sejf. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const stan = b => [b.badanie && [b.badanie.lata, b.badanie.atAgeMonths], (b.kopie || []).filter(k => !k.pierwsza).map(k => k.atAgeMonths).sort((x, y) => x - y), b.bezCzasu];
const p = (id, miesiac, lata, inne) => punkt(id, miesiac, lata, { measurementUid: 'm-' + miesiac, ...inne });
const zmien = (id, zmiany) => lista => lista.map(x => x.id === id ? { ...x, ...zmiany } : x);

const TRZY = [wiersz(120, 9), wiersz(126, 9), wiersz(132, 9)];
const SAME_PUNKTY = [p('a', 120, 9), p('b', 126, 9), p('c', 132, 9)];
// [nazwa, wiersze, punkty, zmiana, stan po niej: badanie, kopie, wartość bez daty]
const ZMIANY = [
  // Wiersz zachowuje przepisane 9 lat, a liczy się wynik jego punktu.
  ['kopia: 9 na 8,5 w punkcie wiersza', TRZY, [p('c', 132, 9)], zmien('c', { boneAge: 8.5 }), [[8.5, 132], [126, 132, 138], null]],
  ['kopia: 9 na 8,5, same punkty', [], SAME_PUNKTY, zmien('c', { boneAge: 8.5 }), [[8.5, 132], [126, 138], null]],
  ['pierwszy pomiar: liczba skasowana', [], SAME_PUNKTY, zmien('a', { boneAge: null }), [null, [126, 132, 138], 9]],
  ['pierwszy pomiar: punkt usunięty', [], SAME_PUNKTY, lista => lista.slice(1), [null, [126, 132, 138], 9]],
  ['pierwszy pomiar: punkt unieważniony', [], SAME_PUNKTY, zmien('a', { invalidatedAtISO: '2026-06-10' }), [null, [126, 132, 138], 9]],
  ['pierwszy pomiar: wiek 10 l. 1 mies.', [], SAME_PUNKTY, zmien('a', { ageMonths: 1 }), [[9, 121], [126, 132, 138], null]],
  ['kopia: wiek 9 l. 10 mies., przed pierwszym pomiarem', [], SAME_PUNKTY, zmien('b', { ageYears: 9, ageMonths: 10 }), [[9, 120], [118, 132, 138], null]],
  ['punkt z wcześniejszą datą i innym wynikiem', TRZY, [], lista => [...lista, p('n', 129, 8.5)], [[8.5, 129], [126, 132, 138], null]],
  ['punkt z wcześniejszą datą i tą samą liczbą', [wiersz(120), wiersz(132, 9)], [], lista => [...lista, p('n', 114, 9)], [[9, 114], [132, 138], null]],
  ['sama dawka', TRZY, [p('c', 132, 9)], zmien('c', { dose: 0.7 }), [[9, 120], [126, 132, 138], null]]
];

function otworz(wiersze, punkty, ctx = kontekst(dawna(9, 138)), opcje = {}) {
  const h = formularz({ silniki: true, punkty: kopia(punkty), ...opcje });
  loadBrowserScript('vilda_gh_punkty.js', h.win);
  h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
  h.wczytaj(ctx, wiersze, { restore: true });
  // Punkt bez własnego wiersza ma w tabeli wiersz tylko do odczytu, jak w aplikacji.
  h.tabelaPunktow = () => h.tabela(...wiersze, ...h.win.ghTherapyPoints.filter(x => !x.invalidatedAtISO && !wiersze.some(w => w.uid === x.measurementUid))
    .map(x => wiersz(12 * x.ageYears + x.ageMonths, x.boneAge, { ghId: x.id, uid: x.measurementUid, height: x.height, weight: x.weight })));
  h.tabelaPunktow();
  return h;
}

describe('otwarta wizyta: zapis listy punktów leczenia', () => {
  it.each(ZMIANY)('%s', (_nazwa, wiersze, punkty, zmiana, po) => {
    const h = otworz(wiersze, punkty);
    expect(h.win.vildaBoneAgeContext).not.toHaveProperty('undated');
    h.win.VildaGhPunkty.zapisz(zmiana(kopia(h.win.ghTherapyPoints)));
    h.tabelaPunktow();
    expect(stan(h.kosc.study())).toEqual(po);
    // Ten sam wynik po zapisie wizyty i jej ponownym otwarciu.
    const zapis = { advanced: h.kosc.applyToAdvanced({ data: {} }, 138) }, drugi = otworz(wiersze, h.win.ghTherapyPoints, zapis.advanced.boneAgeContext);
    expect(stan(drugi.kosc.study())).toEqual(po);
  });

  it('monitor zmienia listę w miejscu: stan sprzed zmiany jest w pamięci modułu', () => {
    const h = otworz([], SAME_PUNKTY), pamiec = { lista: kopia(SAME_PUNKTY) };
    Object.assign(h.win.VildaPersistence, { readModuleJSON: () => kopia(pamiec.lista), writeModuleJSON: (_klucz, lista) => { pamiec.lista = kopia(lista); return true; } });
    h.win.ghTherapyPoints.shift();
    h.win.VildaGhPunkty.zapisz(h.win.ghTherapyPoints);
    h.tabelaPunktow();
    expect(stan(h.kosc.study())).toEqual([null, [126, 132, 138], 9]);
    expect(pamiec.lista.map(x => x.id)).toEqual(['b', 'c']);
  });

  it('nieudany zapis listy, tryb Free, przywracanie sesji i karta bez dawnej wartości: kontekst bez zmian', () => {
    const nieudany = h => { h.win.VildaPersistence.writeModuleJSON = () => false; }, przywracanie = h => { h.win.__vildaPersistRestoring = true; };
    for (const [ctx, opcje, przygotuj] of [[undefined, {}, nieudany], [undefined, {}, przywracanie], [undefined, { free: true }, () => {}], [kontekst(badanie(9, 138)), {}, () => {}]]) {
      const h = otworz(TRZY, [p('c', 132, 9)], ctx, opcje), przed = kopia(h.win.vildaBoneAgeContext);
      przygotuj(h);
      h.win.VildaGhPunkty.zapisz(zmien('c', { boneAge: 8.5 })(h.win.ghTherapyPoints));
      expect(h.win.vildaBoneAgeContext).toEqual(przed);
    }
  });
});

describe('zapisana karta: „Edytuj” punktu w Karcie pacjenta', () => {
  const VID = '11111111-2222-4333-8444-555555555555', DNI = { 114: '2024-06-17', 120: '2024-12-17', 121: '2025-01-17', 118: '2024-10-17', 126: '2025-06-17', 129: '2025-09-17', 132: '2025-12-17' };
  const pelny = x => ({ dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7, dateISO: DNI[12 * x.ageYears + x.ageMonths], ...x });
  const START = pelny(punkt('p-0', 96, null, { type: 'start', dateISO: undefined }));

  async function karta(wiersze, punkty, zModulem = true) {
    const d = await urzadzenie({ krypto: false }), D = d.win.document;
    d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false };
    for (const k of ['getElementById', 'querySelector']) D[k] ||= () => null;
    D.querySelectorAll ||= () => [];
    D.addEventListener ||= () => {};
    D.removeEventListener ||= () => {};
    D.readyState ||= 'complete';
    [...(zModulem ? ['vilda_bone_age.js'] : []), 'vilda_tempo_wzrastania.js', 'vilda_puberty_assessment.js', 'vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js',
      'vilda_gh_punkty.js', 'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_home_visit_comparison_model.js', 'vilda_gh_punkty_karta.js']
      .forEach(plik => loadBrowserScript(plik, d.win));
    const M = d.win.VildaGhPunktyKarta.model, boneAgeContext = kontekst(dawna(9, 138));
    const { patientId } = await d.v.savePatient({ name: 'Testowa Kostka',
      visit: { version: 1, visitId: VID, patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: new Date().toISOString(), origin: 'explicit' },
      user: { firstName: 'Kostka', lastName: 'Testowa', sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5, dobISO: '2014-12-10', measuredAtISO: '2026-06-17' },
      advanced: { boneAgeYears: 9, boneAgeContext, data: { boneAgeContext: kopia(boneAgeContext), measurements: wiersze.map(w => ({ ...w, dateISO: DNI[w.ageMonths] })) } },
      intake: { history: [] }, ghTherapyPoints: [START, ...punkty.map(pelny)] }, { dedup: false });
    const glowa = async () => (await d.v.getPatient(patientId)).snapshots[0].payload;
    return { glowa, stan: async () => stan(d.win.VildaTempoWzrastania.badaniaZapisu(await glowa())),
      historia: async () => (await d.v.listPatientTimelineEvents(patientId)).filter(e => e.type === 'measurement' && e.boneAgeYears != null).map(e => [e.ageMonths, e.boneAgeYears]),
      popraw: async (id, wpisy) => {
        const wizyty = await d.v.getPatientVisits(patientId), row = wizyty[0], przed = row.payload.ghTherapyPoints, pt = przed.find(x => x.id === id), pola = M.domyslneEdycji(pt, przed);
        const operacja = wpisy ? { rodzaj: 'edycja', id, odcisk: M.odciskPunktu(pt), pomiar: M.pomiarZPol({ ...pola, ...wpisy }), wybor: pola } : { rodzaj: 'usuniecie', id, odcisk: M.odciskPunktu(pt) };
        const r = M.zbudujPoprawke(row, patientId, operacja, { przed, wizyty });
        expect(r.ok, r.komunikat).toBe(true);
        await d.v.updateSnapshotPayload(patientId, row.snapshotId, r.payload, { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId,
          revision: row.rev, contentDigest: await d.v.visitContentDigest(row.payload), isCurrent: () => true } });
      } };
  }

  it.each([
    ['kopia: 9 na 8,5', TRZY, [p('c', 132, 9)], 'c', { wiekKostny: '8,5' }, [[8.5, 132], [126, 138], null], [[132, 8.5], [120, 9]]],
    ['pierwszy pomiar: liczba skasowana', TRZY, [p('a', 120, 9)], 'a', { wiekKostny: '' }, [null, [126, 132, 138], 9], []],
    ['pierwszy pomiar: punkt usunięty', [], SAME_PUNKTY, 'a', null, [null, [126, 132, 138], 9], []]
  ])('%s', async (_nazwa, wiersze, punkty, id, wpisy, po, historia) => {
    const k = await karta(wiersze, punkty);
    expect(await k.stan()).toEqual([[9, 120], [126, 132, 138], null]);
    await k.popraw(id, wpisy);
    expect(await k.stan()).toEqual(po);
    expect(await k.historia()).toEqual(historia);
    const { advanced } = await k.glowa();
    expect(advanced.boneAgeContext.undated[0].first).toEqual([{ uid: 'm-120', atAgeMonths: 120 }]);
    expect(advanced.data.boneAgeContext).toEqual(advanced.boneAgeContext);
  });

  it('poprawka samej dawki niczego nie dopisuje do wieku kostnego', async () => {
    const k = await karta(TRZY, [p('c', 132, 9)]), { advanced } = await k.glowa();
    await k.popraw('c', { dawka: '0,04' });
    const po = await k.glowa();
    expect(await k.stan()).toEqual([[9, 120], [126, 132, 138], null]);
    expect(po.advanced.boneAgeContext.current).toEqual(advanced.boneAgeContext.current);
  });
});
