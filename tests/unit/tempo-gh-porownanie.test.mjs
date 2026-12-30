import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8');

// P-TEMPO etap 4 — leczenie GH, segmenty, panel porównania i dietetyka na tym samym silniku.
//
// Audyt 2026-09-15: monitor GH liczył tempo między dowolnie bliskimi wizytami bez minimum
// i zasilał nim kryterium B.64; segmenty wg preparatu miały dwie implementacje z różnym
// kluczem grupowania (pełna nazwa vs marka); panel porównania dawał pełne cm/rok z odstępu
// 4 tygodni; dietetyka miała kopię kaskady „przyrost roczny". Decyzje właściciela: krótkie
// odstępy z oznaczeniem bez werdyktu; B.64 < 180 dni — odmowa; segmenty po pełnej nazwie.

function segmenty() {
  const win = {};
  loadBrowserScript('vilda_tempo_wzrastania.js', win);
  loadBrowserScript('gh_therapy_segments.js', win);
  return win.VildaGhSegments;
}

const P = (id, type, lata, mies, wzrost, lek) => ({ id, type, ageYears: lata, ageMonths: mies, height: wzrost, drug: lek, dose: 0.03, doseUnit: 'mg/kg/d' });

describe('Segmenty wg preparatu — jedna implementacja, pełna nazwa, tempo z odcinek()', () => {
  it('„Omnitrope 5 mg" i „Omnitrope 10 mg" to dwa segmenty (dotąd zlewane po marce)', () => {
    const S = segmenty();
    const pkt = [
      P('a', 'start', 6, 0, 115, 'Omnitrope 5 mg'),
      P('b', 'continue', 6, 6, 118.5, 'Omnitrope 5 mg'),
      P('c', 'continue', 7, 0, 121, 'Omnitrope 10 mg'),
      P('d', 'continue', 8, 2, 128, 'Omnitrope 10 mg'),
    ];
    const r = S.ghSegmentByDrug(pkt, {});
    expect(r.segments.map((s) => s.drug)).toEqual(['Omnitrope 5 mg', 'Omnitrope 10 mg']);
    expect(r.switches).toBe(1);
    expect(S.ghHasDrugSwitch(pkt), 'zmiana preparatu po pełnej nazwie').toBe(true);
    // Tempo segmentu: 115 → 118,5 przez 6 mies. = 7,0 cm/rok, odstęp z flagi silnika.
    expect(r.segments[0].tempo).toBeCloseTo(7, 9);
    expect(r.segments[0].tempoOknoMies).toBe(6);
    expect(r.segments[0].tempoKrotki).toBe(false);
    expect(r.segments[1].tempo).toBeCloseTo(6, 9);
    expect(r.segments[1].tempoOknoMies).toBe(14);
  });

  it('segment z krótkiego odstępu niesie tempo z flagą, nie milczy', () => {
    const S = segmenty();
    const r = S.ghSegmentByDrug([
      P('a', 'start', 6, 0, 115, 'Genotropin'),
      P('b', 'continue', 6, 2, 116, 'Genotropin'),
    ], {});
    expect(r.segments).toHaveLength(1);
    expect(r.segments[0].tempo).toBeCloseTo(6, 9);
    expect(r.segments[0].tempoKrotki).toBe(true);
    expect(r.segments[0].tempoOknoMies).toBe(2);
  });

});

describe('Panel porównania i warstwa GH Karty pacjenta liczą przez odcinek()', () => {
  const src = zrodlo('vilda_auth_ui.js');

  it('panel porównania: wzrost przez odcinek(), krótki odstęp oznaczony', () => {
    expect(src).toContain('_Tq.odcinek(pointA,pointB)');
    expect(src).toContain('(_tk?" (kr\\u00F3tki odst\\u0119p)":"")');
  });

  it('kafelek „Tempo wzrastania" w warstwie GH: z modułu wskaźników (odcinek() w nim), bez zapasowego krótkiego odstępu', () => {
    // P-GH-WSKAZNIKI (etap 4c-2, decyzja 12b z 2026-12-09): kafel bierze tempo ostatniego punktu bieżącego kursu z czytelnego
    // modułu VildaGhWskazniki — od punktu wstecz do najbliższego punktu ≥ 6 mies. Zapasowe tempo z krótszego odcinka
    // („krótki odstęp”, P-TEMPO decyzja 1 z 2026-09-15) w kaflu znika: bez takiego punktu kafel pokazuje „—”.
    expect(src).toContain('var Kw=Kw_policz(t,a,n,o,Kp),Kt=Kw_kafelTempa(Kw),F=Kt.v,S=Kt.sub;');
    expect(src).toContain('k.push(fe(Kt.cls,"Tempo wzrastania",Kt.tekst,F!=null?"cm/rok":"",S));');
    expect(src, 'stara para F/S z zapasem „krótki odstęp” zniknęła').not.toContain('var Mk=null;if(!Fo){');
    expect(src).not.toContain('Fo&&Fo.krotki');
    expect(src, 'nota panelu mówi, jak liczone jest tempo').toContain('od ostatniego punktu wstecz do najbli\\u017Cszego punktu oddalonego o co najmniej 180 dni (program B.64). Bez obu dat wymagane jest 6 mies. według wieku.');
    expect(src, 'stare wywołanie adaptera app.js zniknęło').not.toContain('velocityCmPerYear(M.height');
    // Sprawdź faktyczne argumenty i wynik wspólnego silnika w obu ścieżkach.
    const win = loadBrowserScript('vilda_gh_wskazniki.js');
    loadBrowserScript('vilda_gh_response_b64.js', win);
    const licz = vi.spyOn(win.VildaTempoWzrastania, 'ostatniOdcinek');
    const punkty = [P('a', 'start', 10, 0, 130), P('b', 'continue', 10, 6, 131), P('c', 'continue', 10, 9, 132)];
    const W = win.VildaGhWskazniki;
    const karta = W.ostatni(W.policz({ punkty }));
    expect(licz).toHaveBeenLastCalledWith(
      [{ ageMonths: 120, height: 130, uid: 'gh:a' }, { ageMonths: 126, height: 131, uid: 'gh:b' }],
      { ageMonths: 129, height: 132, uid: 'gh:c' },
      { minDni: 180, minMies: 6, krotki: true }
    );
    expect(karta.tempo).toBe(licz.mock.results.at(-1).value.cmPerYear);
    const args = licz.mock.calls.at(-1);
    licz.mockClear();
    const docpro = win.VildaGhResponseB64.ocenPunktyGH(punkty);
    expect(licz).toHaveBeenCalledExactlyOnceWith(...args);
    expect(docpro.tempoCmRok).toBe(karta.tempo);
    expect(docpro.oknoMies).toBe(9);
    licz.mockRestore();
  });
});

describe('Analiza wiersza historii (app.js) — krótki odstęp pokazany, nie przemilczany', () => {
  it('liczy przez odcinek() i oznacza odstęp < 6 mies.', () => {
    const src = zrodlo('app.js');
    expect(src).toContain('window.VildaTempoWzrastania?.odcinekWiersza?.(R,P)');
    expect(src).toContain('Tk=Tq&&Tq.krotki?", kr\\u00F3tki odst\\u0119p":""');
    expect(src, 'stary komunikat „nie obliczono — odstęp" zniknął').not.toContain('nie obliczono \\u2014 odst\\u0119p od poprzedniego pomiaru');
  });
});

describe('Dietetyka — jedna kaskada prognozy wzrastania', () => {
  it('childGrowthOutlook bierze obserwowane tempo z modelu karty (tempo), w zapasie growthVelocity', () => {
    const LMS = { 'M-168': [-1.8, 19.2, 0.13] };
    globalThis.KCAL_PER_KG = 7700;
    globalThis.CHILD_AGE_MIN = 0.25;
    globalThis.getLMS = (sex, months) => LMS[`${sex}-${months}`] || null;
    globalThis.toNormalBMITarget = () => 22;
    try {
      const win = loadBrowserScript('vilda_diet_plan_ui.js', {});
      win.advancedGrowthData = { tempo: { cmPerYear: 5.3, gapM: 11 }, growthVelocity: 9.9 };
      const o = win.energyChildGrowthOutlook({ ageYears: 14, sex: 'M', heightCm: 160 });
      expect(o.annualGrowthCm).toBe(5.3);
      expect(o.observedGrowth).toBe(true);
      win.advancedGrowthData = { growthVelocity: 4.2 };
      expect(win.energyChildGrowthOutlook({ ageYears: 14, sex: 'M', heightCm: 160 }).annualGrowthCm).toBe(4.2);
    } finally {
      delete globalThis.KCAL_PER_KG; delete globalThis.CHILD_AGE_MIN; delete globalThis.getLMS; delete globalThis.toNormalBMITarget;
    }
  });

});
