import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY etap 4c, PR 4c-1 (P-GH-WSKAZNIKI; decyzje właściciela 2026-12-09, docs/GH_DO_KARTY_PLAN.md „4c — tabela
// i wskaźniki”). Czytelny moduł vilda_gh_wskazniki.js wobec PRAWDZIWEGO monitora DocPro (gh_therapy_monitor.js
// w atrapie tests/support/gh-monitor-atrapa.mjs, metryki: true) — test różnicowy:
//   • wizyty co co najmniej 6 mies.: każdy wskaźnik każdego punktu równy monitorowi (decyzja 7);
//   • wizyty nieregularne: różni się tylko tempo (decyzja 12b, wariant A — od punktu wstecz do najbliższego punktu
//     sprzed ≥ 6 mies.; krótszy odstęp bez tempa), reszta równa monitorowi.
// hSDS z atrapy liniowej siatki (jak tests/unit/gh-wznowienie-kursy.test.mjs): (wzrost − (77 + 6·wiek)) / 5,5.
// Dane wyłącznie FIKCYJNE.

const hsdsAtrapa = (h, _plec, wiek) => ({ sd: (h - (77 + 6 * wiek)) / 5.5 });
const MP = (id, type, lata, mies, height, nadpisania = {}) => ({
  id, type, ageYears: lata, ageMonths: mies, weight: 18 + 3 * (lata - 7), height, boneAge: null, dose: 0.03,
  doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SGA', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null,
  doseAbs: 0.03 * (18 + 3 * (lata - 7)), ...nadpisania,
});

function modul() {
  return loadBrowserScript('vilda_gh_wskazniki.js', {}).VildaGhWskazniki;
}

// Monitor DocPro z punktami (i mpSDS, gdy podany — jak z karty zaawansowanej: advancedGrowthData.targetStats).
function monitor(punkty, mpSds = null) {
  const a = utworzAtrapeMonitoraGh({ punkty, metryki: true, calcPercentileStats: hsdsAtrapa });
  if (mpSds !== null) {
    a.win.advancedGrowthData = { targetStats: { sd: mpSds } };
    a.win.refreshGHTherapyMonitor();
  }
  return a.win.ghTherapyMetrics;
}

// Wskaźniki modułu dla tych samych punktów, w nazwach pól monitora.
function wskazniki(punkty, mpSds = null) {
  const W = modul();
  const wynik = W.policz({ punkty, hsds: W.hsdsZRdzenia('M', hsdsAtrapa), mpSds });
  return { W, wynik, jakMonitor: wynik.wiersze.map((r) => jakMonitor(r, wynik.wiele)) };
}
function jakMonitor(r, wiele) {
  return {
    id: r.id,
    ageMonths: r.wiekMies,
    hSDS_abs: r.hsds,
    hSDS_deltaBase: r.hsdsOdWlaczenia,
    hSDS_deltaPrev: r.hsdsOdPoprzedniego,
    gv_abs: r.tempo,
    gvOknoLat: r.tempoZMies === null ? null : r.tempoZMies / 12,
    gv_deltaBase: r.tempoOdWlaczenia,
    gv_deltaPrev: r.tempoOdPoprzedniego,
    hDiff_abs: r.roznicaMp,
    hDiff_deltaBase: r.roznicaMpOdWlaczenia,
    hDiff_deltaPrev: r.roznicaMpOdPoprzedniego,
    ...(wiele ? { Gw_kurs: r.kurs } : {}),
  };
}
const POLA = ['id', 'ageMonths', 'hSDS_abs', 'hSDS_deltaBase', 'hSDS_deltaPrev', 'gv_abs', 'gvOknoLat', 'gv_deltaBase',
  'gv_deltaPrev', 'hDiff_abs', 'hDiff_deltaBase', 'hDiff_deltaPrev'];
function zMonitora(m, wiele) {
  const o = {};
  for (const k of POLA) o[k] = m[k];
  if (wiele) o.Gw_kurs = m.Gw_kurs;
  return o;
}
function porownaj(punkty, mpSds = null) {
  const docpro = monitor(punkty, mpSds);
  const { wynik, jakMonitor: karta, W } = wskazniki(punkty, mpSds);
  return { docpro: docpro.map((m) => zMonitora(m, wynik.wiele)), karta, wynik, W, surowe: docpro };
}

// Kursy fikcyjne. REG — wizyty co 6 mies.; KURSY — wznowienie (dwa kursy, co 12 mies.); BEZ_STARTU — bez Włączenia.
const REG = [MP('r1', 'start', 7, 0, 110), MP('r2', 'continue', 7, 6, 113.5), MP('r3', 'continue', 8, 0, 117),
  MP('r4', 'continue', 8, 6, 120), MP('r5', 'continue', 9, 0, 123), MP('r6', 'continue', 9, 6, 125.5)];
const KURSY = [MP('k1', 'start', 7, 0, 110), MP('k2', 'continue', 8, 0, 117), MP('k3', 'end', 9, 0, 123),
  MP('k4', 'start', 10, 0, 130, { program: 'ZT' }), MP('k5', 'continue', 11, 0, 137, { program: 'ZT' })];
const BEZ_STARTU = [MP('b1', 'continue', 8, 0, 117), MP('b2', 'continue', 9, 0, 123), MP('b3', 'continue', 10, 0, 128)];
// NIEREG — przykład z planszy N7: co 6 mies. do 11 l. 5 mies., potem 11 l. 11 mies. i 12 l. 2 mies. (3 mies. później).
const NIEREG = [MP('n1', 'start', 9, 5, 125.0), MP('n2', 'continue', 9, 11, 129.4), MP('n3', 'continue', 10, 5, 132.3),
  MP('n4', 'continue', 10, 11, 134.9), MP('n5', 'continue', 11, 5, 136.0), MP('n6', 'continue', 11, 11, 136.9),
  MP('n7', 'continue', 12, 2, 137.8)];
// KROTKA — pierwsza kontrola 4 mies. po Włączeniu (plansza N7, dół).
const KROTKA = [MP('s1', 'start', 9, 5, 125.0), MP('s2', 'continue', 9, 9, 127.4), MP('s3', 'continue', 10, 3, 130.0)];

describe('P-GH-WSKAZNIKI — wizyty co ≥ 6 mies.: każdy wskaźnik jak w monitorze DocPro (decyzja 7)', () => {
  it('jeden kurs z Włączeniem, wizyty co 6 mies., bez mpSDS', () => {
    const { docpro, karta } = porownaj(REG);
    expect(docpro).toHaveLength(6);
    expect(karta).toEqual(docpro);
    expect(docpro[1].gv_abs).toBeCloseTo(7, 9);
    expect(docpro.every((m) => m.hDiff_abs === null)).toBe(true);
  });

  it('ten sam kurs z mpSDS (hSDS − mpSDS i jego zmiany)', () => {
    const { docpro, karta } = porownaj(REG, -1.1);
    expect(docpro[0].hDiff_abs).not.toBeNull();
    expect(karta).toEqual(docpro);
  });

  it('wznowienie leczenia: dwa kursy, bazy od Włączenia każdego kursu, numer kursu', () => {
    const { docpro, karta, wynik, W } = porownaj(KURSY, -0.5);
    expect(wynik.wiele).toBe(true);
    expect(docpro.map((m) => m.Gw_kurs)).toEqual([1, 1, 1, 2, 2]);
    expect(karta).toEqual(docpro);
    // Kurs 2 (Włączenie 10;0) nie łączy tempa z Zakończeniem kursu 1.
    expect(karta[3].gv_abs).toBeNull();
    expect(W.ostatni(wynik).id).toBe('k5');
    expect(W.biezacyKurs(wynik).map((r) => r.id)).toEqual(['k4', 'k5']);
  });

  it('bez punktu Włączenia: bazy od pierwszego punktu', () => {
    const { docpro, karta } = porownaj(BEZ_STARTU, 0.2);
    expect(karta).toEqual(docpro);
    expect(karta[0].hSDS_deltaBase).toBe(0);
  });

  it('kolejność punktów w liście nie zmienia wyniku (moduł sortuje wg wieku jak monitor)', () => {
    const { jakMonitor: karta } = wskazniki(REG);
    expect(wskazniki([...REG].reverse()).jakMonitor).toEqual(karta);
  });
});

describe('P-GH-WSKAZNIKI — wizyty nieregularne: tempo wg decyzji 12b, reszta jak w monitorze', () => {
  it('N7: 12 l. 2 mies. 3 mies. po poprzedniej — tempo od 11 l. 5 mies. (2,4 z 9 mies.), DocPro 3,6 z 3 mies.', () => {
    const { docpro, karta, wynik, W, surowe } = porownaj(NIEREG);
    // Monitor: ostatnia para kolejnych wizyt, krótki odstęp.
    expect(surowe[6].gv_abs).toBeCloseTo(3.6, 9);
    expect(surowe[6].gvKrotki).toBe(true);
    // Moduł: od 12;2 wstecz do najbliższego punktu sprzed ≥ 6 mies. (11;5).
    const ost = W.ostatni(wynik);
    expect(ost.id).toBe('n7');
    expect(ost.tempo).toBeCloseTo(2.4, 9);
    expect(ost.tempoZMies).toBe(9);
    expect(ost.tempoOdId).toBe('n5');
    expect(ost.tempoBrakOdstepMies).toBeNull();
    // Wiersze 1–6 (odstępy 6 mies.) i wszystkie wskaźniki poza tempem ostatniego wiersza — jak w monitorze.
    expect(karta.slice(0, 6)).toEqual(docpro.slice(0, 6));
    const bezTempa = ({ gv_abs, gvOknoLat, gv_deltaBase, gv_deltaPrev, ...reszta }) => reszta;
    expect(bezTempa(karta[6])).toEqual(bezTempa(docpro[6]));
    // Zmiany tempa liczone od tempa wg 12b (baza: pierwsze tempo kursu 8,8; poprzednie: 1,8).
    expect(karta[6].gv_deltaBase).toBeCloseTo(2.4 - 8.8, 9);
    expect(karta[6].gv_deltaPrev).toBeCloseTo(2.4 - 1.8, 9);
    expect(docpro[6].gv_deltaPrev).toBeCloseTo(3.6 - 1.8, 9);
  });

  it('N7: zdanie B.64 z tempa „ta wizyta” — 2,4 cm/rok (z 9 mies.), powyżej progu w Karcie i DocPro', () => {
    const { wynik, W } = wskazniki(NIEREG);
    const g = loadBrowserScript('vilda_gh_response_b64.js', {});
    const ost = W.ostatni(wynik);
    const ocena = g.VildaGhResponseB64.ocen({ tempoCmRok: ost.tempo, oknoLat: ost.tempoZMies / 12, opisPary: ost.tempoOpisPary });
    expect(ocena.tekst).toContain('wynosi 2,4 cm/rok (z 9 mies.) — powyżej progu 2 cm/rok');
    expect(W.kolorTempa(ost.tempo)).toBe('warning');
    const a = utworzAtrapeMonitoraGh({ punkty: NIEREG, metryki: true, calcPercentileStats: hsdsAtrapa });
    expect(a.pole('ghB64ResponseNote').textContent).toBe(ocena.tekst);
    expect(a.pole('ghB64ResponseNote').textContent).toContain('wg wieku · 11 lat 5 mies. – 12 lat 2 mies.');
    expect(ost.tempoOpisPary).toContain('wg wieku · 11 lat 5 mies. – 12 lat 2 mies.');
  });

  it('pierwsza kontrola 4 mies. po Włączeniu: bez tempa (odstęp 4 mies.), następna wizyta liczy od tej kontroli', () => {
    const { docpro, karta, wynik, surowe } = porownaj(KROTKA);
    // Monitor: 7,2 cm/rok z 4 mies., krótki odstęp; jest bazą zmian tempa.
    expect(surowe[1].gv_abs).toBeCloseTo(7.2, 9);
    expect(surowe[1].gvKrotki).toBe(true);
    // Moduł: bez tempa, z odstępem do poprzedniego pomiaru.
    const [w1, w2, w3] = wynik.wiersze;
    expect(w1).toMatchObject({ tempo: null, tempoBrakOdstepMies: null });
    expect(w2).toMatchObject({ tempo: null, tempoZMies: null, tempoOdId: null, tempoBrakOdstepMies: 4, tempoOdWlaczenia: null });
    // 10;3: najbliższy punkt sprzed ≥ 6 mies. to kontrola 9;9 — ten sam odcinek co w monitorze.
    expect(w3.tempo).toBeCloseTo(5.2, 9);
    expect(w3).toMatchObject({ tempoZMies: 6, tempoOdId: 's2', tempoOdWlaczenia: 0, tempoOdPoprzedniego: null });
    expect(docpro[2].gv_abs).toBeCloseTo(5.2, 9);
    expect(docpro[2].gv_deltaBase).toBeCloseTo(5.2 - 7.2, 9);
    // hSDS i jego zmiany bez różnic.
    const sds = (r) => [r.hSDS_abs, r.hSDS_deltaBase, r.hSDS_deltaPrev];
    expect(karta.map(sds)).toEqual(docpro.map(sds));
  });

  it('samo Włączenie: bez tempa i bez odstępu', () => {
    const { wynik } = wskazniki([KROTKA[0]]);
    expect(wynik.wiersze[0]).toMatchObject({ tempo: null, tempoBrakOdstepMies: null, hsdsOdWlaczenia: 0 });
  });

  it('punkt bez wzrostu jest pomijany przy szukaniu początku odcinka', () => {
    const W = modul();
    const pts = [MP('p1', 'start', 9, 0, 125), MP('p2', 'continue', 9, 6, null), MP('p3', 'continue', 10, 0, 131)];
    const r = W.policz({ punkty: pts, hsds: W.hsdsZRdzenia('M', hsdsAtrapa) }).wiersze;
    expect(r[1]).toMatchObject({ tempo: null, hsds: null, tempoBrakOdstepMies: null });
    expect(r[2].tempo).toBeCloseTo(6, 9);
    expect(r[2]).toMatchObject({ tempoZMies: 12, tempoOdId: 'p1' });
  });
});

describe('P-GH-WSKAZNIKI — kolor kafla tempa (decyzja 12 i 12a: granice na liczbie widocznej)', () => {
  it.each([
    [1.5, 'danger'], [1.94, 'danger'], [1.96, 'warning'], [2.0, 'warning'], [2.6, 'warning'], [3.0, 'warning'],
    [3.04, 'warning'], [3.06, 'primary'], [5.0, 'primary'], [null, null], [Number.NaN, null],
  ])('%s cm/rok → %s', (v, kolor) => {
    expect(modul().kolorTempa(v)).toBe(kolor);
  });

  it('liczba widoczna to zapis z jednym miejscem po przecinku (toFixed(1)), jak „5,0”', () => {
    const W = modul();
    expect(W.tempoWidoczne(1.96)).toBe(2);
    expect(W.tempoWidoczne(3.04)).toBe(3);
    expect(W.tempoWidoczne(null)).toBeNull();
  });
});

describe('P-GH-WSKAZNIKI — moduł bez zależności nie udaje wyniku', () => {
  it('bez silnika tempa: wiersze bez tempa; bez reguły kursów: jedna grupa', () => {
    const g = {};
    loadBrowserScript('vilda_gh_wskazniki.js', g);
    delete g.VildaTempoWzrastania;
    delete g.VildaTrajectoryAnalysis;
    const W = g.VildaGhWskazniki;
    const w = W.policz({ punkty: KURSY, hsds: W.hsdsZRdzenia('M', hsdsAtrapa) });
    expect(w.wiele).toBe(false);
    expect(w.wiersze.every((r) => r.tempo === null && r.kurs === null)).toBe(true);
    expect(w.wiersze.map((r) => r.id)).toEqual(['k1', 'k2', 'k3', 'k4', 'k5']);
  });

  it('bez punktów: pusty wynik; bez rdzenia centyli: hsdsZRdzenia zwraca null', () => {
    const W = modul();
    expect(W.policz({ punkty: [] }).wiersze).toEqual([]);
    expect(W.policz({}).wiersze).toEqual([]);
    expect(W.ostatni(W.policz({}))).toBeNull();
    expect(W.hsdsZRdzenia('M')).toBeNull();
  });
});

describe('Pary pomiarów w Karcie, DocPro, odcinkach preparatów i B.64', () => {
  const terapia = (koniec, h = 149, m = 4) => [
    MP('p-1', 'start', 10, 7, 141, { dateISO: '2026-03-16', measurementUid: 'm-test-1' }),
    MP('p-2', 'continue', 11, m, h, { dateISO: koniec, measurementUid: 'm-test-2' })
  ];
  function odczyt(punkty) {
    const { W, wynik } = wskazniki(punkty);
    const a = utworzAtrapeMonitoraGh({ punkty, metryki: true, calcPercentileStats: hsdsAtrapa });
    const ost = W.ostatni(wynik);
    return { ost, metryka: a.win.ghTherapyMetrics.at(-1), nota: a.pole('ghB64ResponseNote')?.textContent,
      segment: a.win.VildaGhSegments.ghSegmentByDrug(punkty).segments[0] };
  }
  it('277 dni zamiast 9 miesięcy, zgodna para i liczba w każdym module', () => {
    const { ost, metryka, nota, segment } = odczyt(terapia('2026-12-18'));
    expect(ost.tempo).toBeCloseTo(8 * 365.25 / 277, 10);
    expect(ost.tempoOpisPary).toBe('16.03.2026 – 18.12.2026 · 277 dni');
    expect(metryka).toMatchObject({ gv_abs: ost.tempo, gvOknoDni: 277, gvOpisPary: ost.tempoOpisPary });
    expect(segment).toMatchObject({ tempo: ost.tempo, tempoOknoDni: 277, tempoOpisPary: ost.tempoOpisPary });
    expect(nota).toContain('wynosi 10,5 cm/rok (z 277 dni)');
    expect(nota).toContain(ost.tempoOpisPary);
  });
  it('179 dni nie wystarczy do oceny B.64 nawet gdy różnica wieku wynosi 6 miesięcy', () => {
    const { ost, nota } = odczyt(terapia('2026-09-11', 142, 1));
    expect(ost).toMatchObject({ tempo: null, tempoBrakOdstepDni: 179 });
    expect(nota).toContain('z 179 dni');
    expect(nota).toContain('kryterium 2 cm/rok nie zostało zastosowane');
  });
  it('180 dni wystarcza do monitorowania, a 1,97 po zaokrągleniu nie jest poniżej progu', () => {
    const { ost, nota } = odczyt(terapia('2026-09-12', 141.97, 0));
    expect(ost).toMatchObject({ tempoZDni: 180, tempoOdId: 'p-1' });
    expect(ost.tempo).toBeCloseTo(1.97, 2);
    expect(nota).toContain('wynosi 2,0 cm/rok (z 180 dni) — na poziomie progu 2 cm/rok');
    expect(nota).not.toContain('— poniżej');
  });
  it.each([[181, 13], [182, 14], [183, 15]])('kontrola po %i dniach wystarcza do monitorowania', (dni, dzien) => {
    const { ost, nota } = odczyt(terapia('2026-09-' + dzien, 142, 1));
    expect(ost.tempoZDni).toBe(dni);
    expect(ost.tempo).toBeCloseTo(365.25 / dni, 9);
    expect(nota).toContain('(z ' + dni + ' dni)');
    expect(nota).not.toContain('nie zostało zastosowane');
  });
  it('jedna data nie wystarcza do obliczeń z dni', () => {
    const { ost, metryka, nota } = odczyt(terapia(undefined));
    expect(ost.tempo).toBeCloseTo(8 * 12 / 9, 10);
    expect(metryka.gv_abs).toBe(ost.tempo);
    expect(nota).toContain('wg wieku');
  });
  it('brak wzrostu na końcu kursu — oba widoki bez oceny, bez powrotu do starego wyniku', () => {
    const { ost, nota } = odczyt([...terapia('2026-12-18'), MP('p-3', 'continue', 12, 0, null)]);
    expect(ost.tempo).toBeNull();
    expect(nota).toBeUndefined();
  });
  it('kontrole kwartalne — oba widoki wybierają najbliższą wystarczająco odległą kontrolę, tabela zachowuje sąsiednie', () => {
    const punkty = [
      MP('w', 'start', 10, 0, 130, { dateISO: '2026-01-01' }),
      MP('k1', 'continue', 10, 3, 131, { dateISO: '2026-04-01' }),
      MP('k2', 'continue', 10, 6, 132, { dateISO: '2026-07-01' }),
      MP('k3', 'continue', 10, 9, 132.4, { dateISO: '2026-10-01' })
    ];
    const { ost, metryka, nota } = odczyt(punkty.reverse());
    expect(ost).toMatchObject({ tempoOdId: 'k1', tempoZDni: 183, tempoOpisPary: '01.04.2026 – 01.10.2026 · 183 dni' });
    expect(ost.tempo).toBeCloseTo(2.79426, 4);
    expect(nota).toContain('wynosi 2,8 cm/rok (z 183 dni) — powyżej progu');
    expect(nota).toContain(ost.tempoOpisPary);
    expect(metryka).toMatchObject({ gvOknoDni: 92, gvKrotki: true, gvOpisPary: '01.07.2026 – 01.10.2026 · 92 dni' });
    expect(metryka.gv_abs).toBeCloseTo(1.58804, 4);
  });
  it('początek w tym samym wieku bez dat — brak jednoznacznej pary w obu widokach', () => {
    const a = MP('a', 'continue', 11, 0, 142);
    const b = MP('b', 'continue', 11, 0, 143);
    for (const para of [[a, b], [b, a]]) {
      const { ost, nota } = odczyt([MP('w', 'start', 10, 0, 139), ...para, MP('c', 'continue', 11, 6, 144)]);
      expect(ost.tempo).toBeNull();
      expect(nota).toBeUndefined();
    }
  });
  it('po wznowieniu krótki okres nie sięga do oceny ani pomiarów poprzedniego kursu', () => {
    const { ost, nota } = odczyt([
      MP('w1', 'start', 9, 0, 125), MP('z1', 'end', 10, 0, 130),
      MP('w2', 'start', 11, 0, 135), MP('k2', 'continue', 11, 3, 136)
    ]);
    expect(ost).toMatchObject({ tempo: null, tempoBrakOdstepMies: 3 });
    expect(nota).toContain('kryterium 2 cm/rok nie zostało zastosowane');
    expect(nota).toContain('wg wieku · 11 lat – 11 lat 3 mies.');
    expect(nota).not.toContain('powyżej progu');
  });
  it('nawet bez modułu kursów nie ma oceny przez przerwę między zakończeniem a wznowieniem', () => {
    const punkty = [MP('w1', 'start', 9, 0, 125), MP('z1', 'end', 10, 0, 130), MP('w2', 'start', 11, 0, 135)];
    const a = utworzAtrapeMonitoraGh({ punkty, metryki: true, modulKursow: false });
    const W = a.win.VildaGhWskazniki;
    expect(W.ostatni(W.policz({ punkty })).tempo).toBeNull();
    expect(a.pole('ghB64ResponseNote')).toBeNull();
  });
  it('dwa nierozróżnialne końcowe pomiary nie dają rozstrzygnięcia według kolejności wpisania', () => {
    const a = MP('a', 'continue', 11, 0, 142);
    const b = MP('b', 'continue', 11, 0, 143);
    for (const para of [[a, b], [b, a]]) {
      const { ost, nota } = odczyt([MP('w', 'start', 10, 0, 139), ...para]);
      expect(ost.tempo).toBeNull();
      expect(nota).toBeUndefined();
    }
  });
  it('starsze wpisy w tym samym miesiącu życia z dokładnymi dniami — decyduje dzień, także w wierszach DocPro', () => {
    const w = MP('w', 'start', 10, 0, 130, { dateISO: '2025-01-01' });
    const a = MP('a', 'continue', 11, 0, 131.5, { dateISO: '2026-01-02' });
    const b = MP('b', 'continue', 11, 0, 132.5, { dateISO: '2026-01-25' });
    for (const punkty of [[w, b, a], [w, a, b]]) {
      const przed = punkty.map(p => p.id);
      const { ost, nota, metryka } = odczyt(punkty);
      expect(ost).toMatchObject({ id: 'b', tempoOdId: 'w', tempoZDni: 389 });
      expect(nota).toContain('2,3 cm/rok (z 389 dni) — powyżej progu');
      expect(nota).toContain('01.01.2025 – 25.01.2026');
      expect(metryka).toMatchObject({ id: 'b', gvOknoDni: 23, gvOpisPary: '02.01.2026 – 25.01.2026 · 23 dni' });
      expect(punkty.map(p => p.id)).toEqual(przed);
    }
  });
  it('brak modułu wskaźników usuwa komunikat bez zastępowania go starszym okresem', () => {
    const a = utworzAtrapeMonitoraGh({ punkty: NIEREG, metryki: true });
    expect(a.pole('ghB64ResponseNote').textContent).toContain('2,4 cm/rok');
    delete a.win.VildaGhWskazniki;
    a.win.refreshGHTherapyMonitor();
    expect(a.pole('ghB64ResponseNote')).toBeNull();
    expect(a.win.ghTherapyMetrics.at(-1).gv_abs).toBeCloseTo(3.6, 9);
  });
});
