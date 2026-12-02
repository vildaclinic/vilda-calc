import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY, etap 2, krok 3 — dawki odniesienia. gh_therapy_segments.js (odcinki leków i „% dawki zalecanej”
// w Karcie pacjenta) przepisany z jednej zminifikowanej linii na czytelny plik; dawki odniesienia (100%) przeszły do
// tabeli VildaGhProgramyDane.dawkiOdniesienia (vilda_gh_programy_dane.js, wersja 4). Test różnicowy: obok siebie
// nowy plik i DOSŁOWNA kopia poprzedniego (tests/fixtures/gh-therapy-segments-przed.txt), te same moduły pomocnicze
// (tempo, kursy GH), losowe i powtarzalne listy punktów — wszystkie funkcje API: ghSegmentByDrug (z kursami i bez,
// z opcjami), ghHasDrugSwitch, ghDosePercent, ghRecommendedDose, ghDrugBrand. Dane wyłącznie fikcyjne.

const STARY = readFileSync(new URL('../fixtures/gh-therapy-segments-przed.txt', import.meta.url), 'utf8');
const NOWY = readFileSync(new URL('../../gh_therapy_segments.js', import.meta.url), 'utf8');
const DANE = readFileSync(new URL('../../vilda_gh_programy_dane.js', import.meta.url), 'utf8');

// Okno z modułem odcinków. kursy/tempo — moduły pomocnicze jak na stronie; dane — plik danych programów (tekst, żeby
// kontrola dodatnia mogła podać zmieniony). Kolejność jak na index.html i docpro.html: najpierw odcinki, potem dane
// (moduł czyta tabelę przy wywołaniu); daneNajpierw — odwrotnie.
function modul(zrodlo, { kursy = true, tempo = true, dane = DANE, daneNajpierw = false } = {}) {
  const w = {};
  if (tempo) loadBrowserScript('vilda_tempo_wzrastania.js', w);
  if (kursy) loadBrowserScript('vilda_trajectory_analysis.js', w);
  if (dane && daneNajpierw) new Function('window', 'globalThis', dane)(w, w);
  new Function('window', 'globalThis', 'module', zrodlo)(w, w, undefined);
  if (dane && !daneNajpierw) new Function('window', 'globalThis', dane)(w, w);
  return w.VildaGhSegments;
}

function losowy(ziarno) {
  let a = ziarno >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const wDane = {};
new Function('window', 'globalThis', DANE)(wDane, wDane);
const PROG = wDane.VildaGhProgramyDane;
const PULE = {
  typ: ['start', 'continue', 'end', 'continue', 'start', 'stop', undefined, ''],
  lek: [...new Set(PROG.programy.flatMap((p) => p.preparaty)), ' Omnitrope 10 mg ', 'ngenla 24 mg', 'increlex', '', undefined, 'Fikcyjny lek 5 mg', 123,
    ' Ngenla 24 mg', ' Increlex 40 mg', 'Omnitrope\t10 mg', 'Genotropin\u00a012 mg', 'Omnitrope  10 mg'],
  program: [...PROG.programy.map((p) => p.kod), '', undefined, 'constructor', 'toString', '__proto__', 'Fikcyjny'],
  dawka: [0.025, 0.034, 0.05, 0.057, 0.046, 0.25 / 7, 0.66, 0.6606, 0.24, 0.08, 0.12, 0, -0.01, NaN, Infinity, '0.03', '0,03', '', null, undefined, 1e-9],
  jednostka: ['mg/kg/d', 'mg/kg/d', 'mg/kg/tydz', 'mg/kg/TYDZ', undefined, '', 'mg/kg/dzień', null],
  lata: [0, 3, 7, 7, 8, 9, 9, 10, 12, 15.5, 7.3, undefined],
  mies: [0, 0, 3, 6, 11, 0.4, 5.6, undefined],
  wzrost: [100, 112.5, 120, 125.3, 131, 140.2, '128,5', '130', null, undefined, NaN],
  hsds: [-2.5, -1.1, 0, 0.4, NaN, '0.5', null],
};

function przypadek(los) {
  const z = (pula) => pula[Math.floor(los() * pula.length)];
  const n = Math.floor(los() * 9);
  const lek = z(PULE.lek), program = z(PULE.program);
  const punkty = [];
  for (let i = 0; i < n; i++) {
    // Zwykle ten sam lek przez kilka punktów (odcinki), czasem zmiana preparatu lub programu.
    const p = { id: los() < 0.1 ? 'p0' : (los() < 0.15 ? i : 'p' + i), type: z(PULE.typ), ageYears: z(PULE.lata), ageMonths: z(PULE.mies),
      height: z(PULE.wzrost), weight: 30, dose: z(PULE.dawka), doseUnit: z(PULE.jednostka),
      drug: los() < 0.7 ? lek : z(PULE.lek), program: los() < 0.8 ? program : z(PULE.program) };
    if (los() < 0.1) delete p.type;
    punkty.push(los() < 0.04 ? null : p);
  }
  const hsdsById = {};
  for (const p of punkty) if (p && los() < 0.6) hsdsById[String(p.id)] = z(PULE.hsds);
  const opcje = z([undefined, {}, { poKursach: false }, { poKursach: true }, { hsdsById }, { hsdsById, poKursach: false }, 5]);
  const lista = los() < 0.03 ? z([null, undefined, {}, 'lista']) : punkty;
  return { lista, opcje };
}

function wynik(f) {
  try { return { ok: f() }; } catch (e) { return { wyjatek: e && e.constructor && e.constructor.name }; }
}
// Porównanie jednego przypadku: wynik, kolejność kluczy (JSON) i to, że wejście się nie zmienia.
function porownaj(S, N, p, opis) {
  const { lista, opcje } = p;
  const przed = JSON.stringify(lista);
  const a = wynik(() => S.ghSegmentByDrug(lista, opcje)), b = wynik(() => N.ghSegmentByDrug(lista, opcje));
  expect(b, `${opis} ghSegmentByDrug`).toEqual(a);
  expect(JSON.stringify(b), `${opis} ghSegmentByDrug — kolejność pól`).toBe(JSON.stringify(a));
  expect(JSON.stringify(lista), `${opis} wejście bez zmian`).toBe(przed);
  expect(N.ghHasDrugSwitch(lista), `${opis} ghHasDrugSwitch`).toBe(S.ghHasDrugSwitch(lista));
  for (const pt of Array.isArray(lista) ? lista : []) {
    expect(wynik(() => N.ghDosePercent(pt)), `${opis} ghDosePercent ${JSON.stringify(pt)}`).toEqual(wynik(() => S.ghDosePercent(pt)));
    if (!pt) continue;
    const r1 = wynik(() => S.ghRecommendedDose(pt.program, pt.drug, pt.doseUnit));
    const r2 = wynik(() => N.ghRecommendedDose(pt.program, pt.drug, pt.doseUnit));
    expect(r2, `${opis} ghRecommendedDose`).toEqual(r1);
    expect(JSON.stringify(r2), `${opis} ghRecommendedDose — kolejność pól`).toBe(JSON.stringify(r1));
    expect(N.ghDrugBrand(pt.drug), `${opis} ghDrugBrand`).toBe(S.ghDrugBrand(pt.drug));
  }
}

describe('gh_therapy_segments.js czytelny = poprzedni zminifikowany (odcinki i % dawki zalecanej)', () => {
  for (const [nazwa, opcjeOkna] of [['z modułem kursów i tempa', {}], ['bez modułu kursów', { kursy: false }], ['bez modułu tempa', { tempo: false }],
    ['dane wczytane przed odcinkami', { daneNajpierw: true }]]) {
    it(`15 000 losowych list punktów (${nazwa}): wszystkie funkcje API bez różnic`, () => {
      const S = modul(STARY, opcjeOkna), N = modul(NOWY, opcjeOkna);
      const los = losowy(20261203);
      let kursow = 0, odcinkow = 0, procentow = 0;
      for (let i = 0; i < 15000; i++) {
        const p = przypadek(los);
        porownaj(S, N, p, `#${i}`);
        const r = S.ghSegmentByDrug(p.lista, p.opcje);
        if (r.segments.some((s) => s.kurs != null)) kursow++;
        if (r.segments.length >= 2) odcinkow++;
        if (Array.isArray(p.lista) && p.lista.some((pt) => S.ghDosePercent(pt) != null)) procentow++;
      }
      // Gałęzie występują licznie: kilka kursów (gdy moduł jest), kilka odcinków, procent dawki.
      if (opcjeOkna.kursy !== false) expect(kursow).toBeGreaterThan(200);
      expect(odcinkow).toBeGreaterThan(2000);
      expect(procentow).toBeGreaterThan(5000);
    }, 180_000);
  }

  it('ghRecommendedDose i ghDrugBrand dla każdej pary program × preparat × jednostka (także nazwy z prototypu)', () => {
    const S = modul(STARY), N = modul(NOWY);
    for (const program of PULE.program) for (const lek of PULE.lek) for (const jedn of PULE.jednostka) {
      const a = wynik(() => S.ghRecommendedDose(program, lek, jedn)), b = wynik(() => N.ghRecommendedDose(program, lek, jedn));
      expect(b, `${program} | ${lek} | ${jedn}`).toEqual(a);
      expect(N.ghDrugBrand(lek)).toBe(S.ghDrugBrand(lek));
    }
    expect(N.ghRecommendedDose()).toEqual(S.ghRecommendedDose());
  });

  it('API: te same nazwy, obiekt zamrożony, window.VildaGhSegments i module.exports', () => {
    const S = modul(STARY), N = modul(NOWY);
    expect(Object.keys(N)).toEqual(Object.keys(S));
    expect(Object.isFrozen(N)).toBe(true);
    const m = { exports: {} }, okno = {};
    new Function('window', 'globalThis', 'module', NOWY)(okno, okno, m);
    expect(m.exports).toBe(okno.VildaGhSegments);
    expect(Object.keys(m.exports)).toEqual(Object.keys(S));
  });
});

describe('Dawki odniesienia jako dane (VildaGhProgramyDane.dawkiOdniesienia, wersja 4)', () => {
  it('liczby w danych = stałe T, A i N poprzedniego pliku, co do bitu; w nowym pliku nie ma stałych', () => {
    const T = /var T=\{([^}]*)\},A=([\d.]+),/.exec(STARY);
    const N = /N=([\d.]+);function E/.exec(STARY);
    expect(T && N).toBeTruthy();
    const stare = Object.fromEntries(T[1].split(',').map((kv) => { const [k, v] = kv.split(':'); return [k, Number(v)]; }));
    const D = PROG.dawkiOdniesienia;
    expect(Object.keys(D.programyMgKgDobe)).toEqual(Object.keys(stare));
    for (const k of Object.keys(stare)) expect(Object.is(D.programyMgKgDobe[k], stare[k]), k).toBe(true);
    expect(Object.is(D.ngenlaMgKgTydzien, Number(T[2]))).toBe(true);
    expect(Object.is(D.igf1MgKgDobe, Number(N[1]))).toBe(true);
    expect(D.programyMgKgDobe.SGA).toBe(0.25 / 7);
    expect(Object.isFrozen(D) && Object.isFrozen(D.programyMgKgDobe)).toBe(true);
    expect(D.zrodloKliniczne).toBeNull();
    expect(D.zrodloIgf1).toMatch(/ChPL Increlex, pkt 4\.2/);
    // D12: tabela osobna od dawek domyślnych kalkulatora (SNP 0,034 wobec 0,025) — bez scalania.
    expect(PROG.programy.find((p) => p.kod === 'SNP').dawkaDomyslnaGhMgKgDobe).toBe(0.025);
    expect(D.programyMgKgDobe.SNP).toBe(0.034);
    for (const stala of ['.034', '.057', '.046', '.66', '.24', '0.25 / 7', '0.03571428571428571']) expect(NOWY, stala).not.toContain(stala);
    expect(NOWY).toContain('w.VildaGhProgramyDane');
  });

  it('przypadki wejście → oczekiwany wynik (dane fikcyjne)', () => {
    const N = modul(NOWY);
    expect(N.ghDosePercent({ program: 'SNP', drug: 'Omnitrope 10 mg', dose: 0.034, doseUnit: 'mg/kg/d' })).toBeCloseTo(100, 9);
    expect(N.ghDosePercent({ program: 'SNP', drug: 'Omnitrope 10 mg', dose: 0.025, doseUnit: 'mg/kg/d' })).toBeCloseTo(73.529, 3);
    expect(N.ghDosePercent({ program: 'ZT', drug: 'Genotropin 12 mg', dose: 0.057, doseUnit: 'mg/kg/d' })).toBeCloseTo(100, 9);
    expect(N.ghDosePercent({ program: 'SNP', drug: 'Ngenla 24 mg', dose: 0.66, doseUnit: 'mg/kg/tydz' })).toBeCloseTo(100, 9);
    expect(N.ghDosePercent({ program: 'IGF-1', drug: 'Increlex 40 mg', dose: 0.08, doseUnit: 'mg/kg/d' })).toBeCloseTo(33.333, 3);
    expect(N.ghRecommendedDose('SGA', 'Omnitrope 10 mg', 'mg/kg/d')).toEqual({ target: 0.25 / 7, unit: 'mg/kg/d' });
    expect(N.ghRecommendedDose('Fikcyjny', 'Omnitrope 10 mg', 'mg/kg/d')).toBeNull();
  });

  it('bez pliku danych: procentu nie ma (null), odcinki, zmiana preparatu i marka liczą się jak dotąd', () => {
    const S = modul(STARY), N = modul(NOWY, { dane: null });
    expect(N.ghRecommendedDose('SNP', 'Omnitrope 10 mg', 'mg/kg/d')).toBeNull();
    expect(N.ghDosePercent({ program: 'SNP', drug: 'Omnitrope 10 mg', dose: 0.034 })).toBeNull();
    const los = losowy(11);
    for (let i = 0; i < 2000; i++) {
      const { lista, opcje } = przypadek(los);
      expect(wynik(() => N.ghSegmentByDrug(lista, opcje))).toEqual(wynik(() => S.ghSegmentByDrug(lista, opcje)));
      expect(N.ghHasDrugSwitch(lista)).toBe(S.ghHasDrugSwitch(lista));
    }
  });

  it('porównanie wykrywa zmianę: zmieniona dawka w danych albo zmieniona reguła w kodzie nie przechodzi porownaj()', () => {
    const S = modul(STARY);
    const mutanty = [
      ['dane: SNP 0,034 → 0,035', NOWY, DANE.replace('SNP: 0.034', 'SNP: 0.035')],
      ['dane: Ngenla 0,66 → 0,67', NOWY, DANE.replace('ngenlaMgKgTydzien: 0.66', 'ngenlaMgKgTydzien: 0.67')],
      ['kod: sortowanie malejąco', NOWY.replace('punkty.sort(function (a, b) { return wiekMiesiace(a) - wiekMiesiace(b); });',
        'punkty.sort(function (a, b) { return wiekMiesiace(b) - wiekMiesiace(a); });'), DANE],
      ['kod: poKursach', NOWY.replace("opcje.poKursach === false ? null", '!opcje.poKursach ? null'), DANE],
      ['kod: przyrost od 3 punktów', NOWY.replace('pkt.length >= 2 && isFinite(wzrostOd)', 'pkt.length > 2 && isFinite(wzrostOd)'), DANE],
      ['kod: zmiana preparatu', NOWY.replace('return Object.keys(leki).length >= 2;', 'return Object.keys(leki).length > 2;'), DANE],
      ['kod: Increlex bez /i', NOWY.replace("drug && /^Increlex/i.test(String(drug))", "drug && /^Increlex/.test(String(drug))"), DANE],
      ['kod: Increlex w środku nazwy', NOWY.replace("drug && /^Increlex/i.test(String(drug))", "drug && /Increlex/i.test(String(drug))"), DANE],
      ['kod: Ngenla w środku nazwy', NOWY.replace('return !!(drug && /^Ngenla/i.test(String(drug)));', 'return !!(drug && /Ngenla/i.test(String(drug)));'), DANE],
      ['kod: wiek w dół zamiast zaokrąglenia', NOWY.replace('return Math.round((point && point.ageYears || 0) * 12', 'return Math.floor((point && point.ageYears || 0) * 12'), DANE],
      ['kod: marka po spacji zamiast białych znaków', NOWY.replace("nazwa.split(/\\s+/)[0]", "nazwa.split(' ')[0]"), DANE],
      // Tabela odczytana przy ładowaniu: na stronie odcinki ładują się przed danymi, więc procentu by nie było.
      ['kod: tabela czytana przy ładowaniu', NOWY.replace('  function dawkiOdniesienia() {\n    var dane = w && w.VildaGhProgramyDane;',
        '  var ZALADOWANE = w && w.VildaGhProgramyDane;\n  function dawkiOdniesienia() {\n    var dane = ZALADOWANE;'), DANE],
    ];
    for (const [opis, kod, dane] of mutanty) {
      expect(kod !== NOWY || dane !== DANE, opis).toBe(true);
      const M = modul(kod, { dane });
      const los = losowy(5);
      let wykrytych = 0;
      for (let i = 0; i < 3000; i++) {
        try { porownaj(S, M, przypadek(los), `${opis} #${i}`); } catch (_) { wykrytych++; }
      }
      expect(wykrytych, opis).toBeGreaterThan(0);
    }
  }, 180_000);
});
