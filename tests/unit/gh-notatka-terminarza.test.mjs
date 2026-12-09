import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY, etap 2, krok 3 — notatka wizyty kontrolnej do Terminarza. Tytuł, treść, dawka i pola wpisu oraz dane
// wizyty z punktu albo z karty przeszły do VildaGhTerminarz (sekcja w vilda_gh_dawka_dane.js). Test różnicowy:
// - wyrocznia — funkcje wycięte dosłownie z gh_igf_therapy.js sprzed zmiany (tests/fixtures/gh-notatka-terminarza-przed.txt);
// - nowy kod — prawdziwy moduł i prawdziwe funkcje karty, które go wołają (_tzSaveVisit, _tzFmtNaPodanie, wycięte
//   parserem z bieżącego gh_igf_therapy.js), z prawdziwym VildaGhDawka i atrapą zapisu.
// Losowe, powtarzalne przypadki (także wartości spoza normalnego zakresu: brak, NaN, tekst, zero, ujemne) i przypadki
// wybrane ręcznie. Okno i cały wpis z prawdziwego DocPro sprawdza tests/e2e/gh-notatka-terminarza.spec.mjs.
// Jedna zamierzona różnica (P-GH-KONTROLA-DOWIAZANIE, decyzja właściciela 2026-12-09, pytanie 13, makieta P1–P3):
// punktZgodnyZKarta = dawna zgodność ORAZ ta sama masa (0,1 kg) i dawka w mg/d (0,01 mg) — reguła zgodnaMasaIDawka niżej,
// zapisana w teście wprost z decyzji, nie skopiowana z modułu.

const ZRODLO_MODULU = readFileSync(new URL('../../vilda_gh_dawka_dane.js', import.meta.url), 'utf8');
const ZRODLO_KARTY = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');
const WYROCZNIA = readFileSync(new URL('../fixtures/gh-notatka-terminarza-przed.txt', import.meta.url), 'utf8');

function okno() {
  const w = {};
  for (const plik of ['vilda_gh_programy_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js']) loadBrowserScript(plik, w);
  w.__zapisy = [];
  w.VildaVault = { savePatientNote: (p) => { w.__zapisy.push(p); return 'zapisano'; } };
  return w;
}
// Tabela programów karty (etykiety) — z danych programów, jak programyKalkulatora w karcie.
function programy(w) {
  const t = {};
  for (const p of w.VildaGhProgramyDane.programy) t[p.kod] = { label: p.etykieta };
  return t;
}

const wO = okno();
const PROGRAMY = programy(wO);
const O = new Function('window', 'PROGRAMS', `${WYROCZNIA}
  return { _tzFmtNum, _tzPointMatchesCard, _tzVisitFromPoint, _tzVisitFromCard, _tzSaveVisit, _tzDoseText, _tzDoseLine };`)(wO, PROGRAMY);

// Nowy kod: funkcje karty wycięte z bieżącego pliku (bez kopiowania ich treści do testu).
const POTRZEBNE = ['terminarz', 'ghDoseModule', 'isPerDoseDrug', '_tzFmtNaPodanie', '_tzSaveVisit'];
function wytnij(zrodlo, nazwy) {
  const znalezione = new Map();
  (function chodz(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'FunctionDeclaration' && nazwy.includes(n.id?.name)) znalezione.set(n.id.name, zrodlo.slice(...n.range));
    for (const [k, v] of Object.entries(n)) {
      if (k === 'range') continue;
      if (Array.isArray(v)) v.forEach(chodz); else if (v && typeof v === 'object') chodz(v);
    }
  })(parse(zrodlo, { ecmaVersion: 'latest', range: true }));
  return znalezione;
}
const FUNKCJE_KARTY = wytnij(ZRODLO_KARTY, POTRZEBNE);
const wN = okno();
const T = wN.VildaGhTerminarz;
const karta = (w) => ({ ...new Function('window', `${POTRZEBNE.map((n) => FUNKCJE_KARTY.get(n)).join('\n')}
  return { _tzSaveVisit, _tzFmtNaPodanie };`)(w), __okno: w });
const N = karta(wN);
wN.__karta = N;

// Wynik albo wyjątek (porównujemy też to, że obie wersje rzucają w tych samych przypadkach).
// Decyzja 2026-12-09 (13.1, 13.2): masa obu do 0,1 kg; dawka punktu w mg/d (doseAbs, a bez niego dose × masa, przy dawce
// tygodniowej dose / 7 × masa) i mgDay karty do 0,01 mg; punkt albo karta bez masy lub dawki w mg/d — niezgodne.
function zgodnaMasaIDawka(pt, st) {
  const liczba = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!liczba(pt.weight) || !liczba(st.weight) || pt.weight.toFixed(1) !== st.weight.toFixed(1)) return false;
  const tygodniowa = Boolean(pt.doseUnit) && /tydz/.test(pt.doseUnit);
  const mgPunktu = liczba(pt.doseAbs) ? pt.doseAbs : (tygodniowa ? pt.dose / 7 * pt.weight : pt.dose * pt.weight);
  return liczba(mgPunktu) && liczba(st.mgDay) && mgPunktu.toFixed(2) === st.mgDay.toFixed(2);
}
const zgodnoscOczekiwana = (pt, st) => {
  const dawna = wynik(() => O._tzPointMatchesCard(pt, st));
  return dawna.ok === true ? { ok: zgodnaMasaIDawka(pt, st) } : dawna;
};
function wynik(f) {
  try { return { ok: f() }; } catch (e) { return { wyjatek: e instanceof TypeError ? 'TypeError' : 'inny' }; }
}
function zapisO(...a) { wO.__zapisy.length = 0; const r = wynik(() => O._tzSaveVisit(...a)); return { r, wpis: wO.__zapisy[0] }; }
// toEqual nie widzi kolejności kluczy — porównujemy ją osobno (wpis trafia do sejfu i do synchronizacji).
const klucze = (o) => (o && typeof o === 'object' ? Object.keys(o) : null);

// Powtarzalny generator (mulberry32).
function losowy(ziarno) {
  let a = ziarno >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PREPARATY = [...new Set([...wO.VildaGhProgramyDane.programy.flatMap((p) => p.preparaty), ...Object.keys(wO.VildaGhDawkaDane.PREPARATY)])];
const PULE = {
  drug: [...PREPARATY, '', undefined, null, 'Increlex', 'Ngenla', 'increlex 40 mg', 'Fikcyjny lek 5 mg'],
  program: [...wO.VildaGhProgramyDane.programy.map((p) => p.kod), '', undefined, 'Fikcyjny'],
  liczba: [null, undefined, NaN, 0, -0.01, 0.0005, 0.0015, 0.025, 0.7 / 24.7, 0.033, 0.0335, 0.66, 0.6606060606060606, 0.08, 0.24,
    1, 1.005, 2.675, 16.302 / 7, 4.8, 24.7, 38, 130, 1e21, Infinity, '0.03', '', '12,5'],
  doseUnit: ['mg/kg/d', 'mg/kg/tydz', undefined, '', 'mg/kg/tydzień', 'mg/kg/dawkę'],
  pointType: ['start', 'end', 'continue', null, undefined, 'stop'],
  ghPointId: [null, undefined, '', 'gh-fikcyjny-1', 0, 123],
  ageMonths: [null, undefined, 0, 1, 108, 999, 1000],
  wiekLata: [undefined, 0, 9, 9.5, 12.25, 83, 84],
  // 83 l. 3 mies. = 999 i 83 l. 4 mies. = 1000: granica wieku punktu (t < 1000) w wizytaZPunktu.
  wiekMies: [undefined, 0, 6, 11, 0.4, 0.6, 3, 4],
  label: ['', undefined, 'SNP (fikcyjna etykieta)', 'IGF‑1 (fikcyjna)'],
  dueTime: [null, undefined, '', '08:15'],
  durationMin: [null, undefined, 0, 20, 45],
  patientId: ['pacjent-fikcyjny', '', null],
  dueDateISO: ['2026-09-15', null],
};

function przypadek(los) {
  const z = (pula) => pula[Math.floor(los() * pula.length)];
  const L = () => z(PULE.liczba);
  const v = { program: z(PULE.program), programLabel: z(PULE.label), drug: z(PULE.drug), mgKgDay: L(), mgDay: L(),
    weight: L(), height: L(), ageMonths: z(PULE.ageMonths), ghPointId: z(PULE.ghPointId), pointType: z(PULE.pointType),
    doseUnit: z(PULE.doseUnit) };
  const pt = { id: z(PULE.ghPointId), type: z(PULE.pointType), ageYears: z(PULE.wiekLata), ageMonths: z(PULE.wiekMies),
    weight: L(), height: L(), dose: L(), doseAbs: L(), doseUnit: z(PULE.doseUnit), drug: z(PULE.drug), program: z(PULE.program) };
  const st = { program: z(PULE.program), programLabel: z(PULE.label), drug: z(PULE.drug), mgKgDay: L(), mgKgWeek: L(), mgDay: L(),
    weight: L(), height: L(), ageMonths: z(PULE.ageMonths) };
  // Co trzeci przypadek: karta zgodna z punktem (ten sam preparat, program, dawka w jednostce punktu), żeby gałąź
  // „wizyta linkuje punkt” była częsta.
  // Dawka karty bywa przesunięta o mniej lub więcej niż połowę trzeciego miejsca po przecinku (granica zgodności).
  if (los() < 0.34) {
    st.drug = pt.drug; st.program = pt.program;
    const przesuniecie = z([0, 0, 0.0004, -0.0004, 0.0006, 0.004]);
    const dawka = typeof pt.dose === 'number' ? pt.dose + przesuniecie : pt.dose;
    if (pt.doseUnit && /tydz/.test(pt.doseUnit)) st.mgKgWeek = dawka; else st.mgKgDay = dawka;
    // Zwykle ta sama masa i dawka w mg/d co w punkcie (przesunięcia wokół granic 0,1 kg i 0,01 mg), czasem losowe.
    if (los() < 0.8) {
      const masa = z([0, 0, 0, 0.04, -0.04, 0.06, 0.3]);
      st.weight = typeof pt.weight === 'number' ? pt.weight + masa : pt.weight;
      const mg = typeof pt.doseAbs === 'number' ? pt.doseAbs
        : (typeof pt.dose === 'number' && typeof pt.weight === 'number' ? pt.dose * pt.weight : pt.doseAbs);
      const mgPrzesuniecie = z([0, 0, 0, 0.004, -0.004, 0.006, 0.03]);
      st.mgDay = typeof mg === 'number' ? mg + mgPrzesuniecie : mg;
    }
  }
  const termin = [z(PULE.patientId), z(PULE.dueDateISO), z(PULE.dueTime), z(PULE.durationMin)];
  return { v, pt, st, termin, typ: z(PULE.pointType) };
}

// Porównanie jednego przypadku; T i N domyślnie prawdziwe, w kontroli dodatniej — zmieniony moduł.
function porownaj(p, opis, T = wN.VildaGhTerminarz, N = wN.__karta) {
  const { v, pt, st, termin, typ } = p;
  const zapisN = (...a) => { const w = N.__okno; w.__zapisy.length = 0; const r = wynik(() => N._tzSaveVisit(...a)); return { r, wpis: w.__zapisy[0] }; };
  expect(wynik(() => T.punktZgodnyZKarta(pt, st)), `${opis} punktZgodnyZKarta`).toEqual(zgodnoscOczekiwana(pt, st));
  const zPunktuO = wynik(() => O._tzVisitFromPoint(pt)), zPunktuN = wynik(() => T.wizytaZPunktu(pt, PROGRAMY));
  const zKartyO = wynik(() => O._tzVisitFromCard(st, typ)), zKartyN = wynik(() => T.wizytaZKarty(st, typ));
  for (const [nazwa, a, b] of [['wizytaZPunktu', zPunktuO, zPunktuN], ['wizytaZKarty', zKartyO, zKartyN]]) {
    expect(b, `${opis} ${nazwa}`).toEqual(a);
    if (a.ok) expect(klucze(b.ok), `${opis} ${nazwa} kolejność`).toEqual(klucze(a.ok));
  }
  // Ta sama ścieżka co w oknie: v z punktu, v z karty i v z losowymi polami.
  for (const [nazwa, vv] of [['v', v], ['z punktu', zPunktuO.ok], ['z karty', zKartyO.ok]]) {
    if (!vv) continue;
    const a = zapisO(...termin, vv), b = zapisN(...termin, vv);
    expect(b.r, `${opis} ${nazwa} wynik zapisu`).toEqual(a.r);
    expect(b.wpis, `${opis} ${nazwa} wpis`).toEqual(a.wpis);
    expect(klucze(b.wpis), `${opis} ${nazwa} kolejność pól`).toEqual(klucze(a.wpis));
    expect(klucze(b.wpis?.medication), `${opis} ${nazwa} kolejność medication`).toEqual(klucze(a.wpis?.medication));
    const linia = wynik(() => T.liniaDawki(vv, N._tzFmtNaPodanie(vv)));
    expect(linia, `${opis} ${nazwa} linia dawki w oknie`).toEqual(wynik(() => O._tzDoseLine(vv)));
    expect(wynik(() => T.tekstDawki(vv, N._tzFmtNaPodanie(vv))), `${opis} ${nazwa} tekst dawki`).toEqual(wynik(() => O._tzDoseText(vv)));
  }
}

describe('VildaGhTerminarz = dawna notatka wizyty kontrolnej karty GH/IGF-1', () => {
  it('wyrocznia i nowy kod są kompletne (wycięte funkcje istnieją)', () => {
    expect([...FUNKCJE_KARTY.keys()].sort()).toEqual([...POTRZEBNE].sort());
    expect(typeof T.wpis).toBe('function');
    for (const f of Object.values(O)) expect(typeof f).toBe('function');
  });

  it('20 000 losowych przypadków: zgodność punktu (dawna ORAZ masa i mg/d), dane wizyty, cały wpis, linia dawki w oknie — bez różnic', () => {
    const los = losowy(20261202);
    let zgodnych = 0, zgodnychTeraz = 0;
    for (let i = 0; i < 20000; i++) {
      const p = przypadek(los);
      if (O._tzPointMatchesCard(p.pt, p.st)) zgodnych++;
      if (T.punktZgodnyZKarta(p.pt, p.st)) zgodnychTeraz++;
      porownaj(p, `#${i}`);
    }
    // Obie gałęzie wyboru (wizyta z punktu i z karty) występują licznie — także po dodaniu masy i mg/d.
    expect(zgodnych).toBeGreaterThan(1000);
    expect(zgodnych).toBeLessThan(19000);
    expect(zgodnychTeraz).toBeGreaterThan(300);
    expect(zgodnychTeraz).toBeLessThan(zgodnych);
  }, 120_000);

  it('liczba = _tzFmtNum dla liczb, braków, tekstu i wartości granicznych (0, 1, 2, 3 miejsca)', () => {
    for (const n of PULE.liczba.concat([-0, 0.005, 0.015, 1.255, 99.995, -1.5, true, [], {}, '1e3'])) {
      for (const dec of [0, 1, 2, 3]) expect(T.liczba(n, dec), `${String(n)} / ${dec}`).toBe(O._tzFmtNum(n, dec));
    }
  });

  it('przypadki wejście → oczekiwany wynik (dane fikcyjne)', () => {
    const fmtNaPodanie = (v) => N._tzFmtNaPodanie(v);
    // Omnitrope 10 mg, SNP, 38 kg, 1 mg/d z karty, 90 dni od 17.06.2026 → kontrola 15.09.2026, 08:15, 30 min.
    const omni = T.wizytaZKarty({ program: 'SNP', programLabel: PROGRAMY.SNP.label, drug: 'Omnitrope 10 mg', mgKgDay: 1 / 38,
      mgKgWeek: 7 / 38, mgDay: 1, weight: 38, height: 130, ageMonths: 108 }, null);
    expect(T.wpis('pacjent-fikcyjny', '2026-09-15', '08:15', 30, omni, fmtNaPodanie(omni))).toEqual({
      patientId: 'pacjent-fikcyjny', category: 'treatment', title: 'Leczenie rhGH',
      body: 'Kontrola leczenia hormonem wzrostu / IGF-1.\nPreparat: Omnitrope 10 mg.\nProgram: SNP (Somatotropinowa niedoczynność przysadki).\nDawka: 0,026 mg/kg/d (1,00 mg/d).\nMasa: 38,0 kg.\nWzrost: 130,0 cm.',
      dueDateISO: '2026-09-15', durationMin: 30, dueTime: '08:15',
      medication: { action: 'change', doseNum: 1 / 38, doseUnit: 'mg/kg/d', freq: 'dzień' }, linkedAgeMonths: 108,
    });
    // Ngenla 24 mg, 33 kg, punkt Włączenia 21,8 mg/tydz → dawka tygodniowa, wizyta linkuje punkt, domyślne 20 min.
    const ngenla = T.wizytaZPunktu({ id: 'gh-fikcyjny-n', type: 'start', ageYears: 9, ageMonths: 0, weight: 33, height: 130,
      dose: 21.8 / 33, doseAbs: 21.8 / 7, doseUnit: 'mg/kg/tydz', drug: 'Ngenla 24 mg', program: 'SNP' }, PROGRAMY);
    const wn = T.wpis('pacjent-fikcyjny', '2026-09-18', null, null, ngenla, fmtNaPodanie(ngenla));
    expect(wn.body).toContain('Dawka: 21,8 mg/tydz (0,661 mg/kg/tydz).');
    expect(wn).toMatchObject({ durationMin: 20, ghPointId: 'gh-fikcyjny-n', linkedAgeMonths: 108,
      medication: { action: 'start', doseUnit: 'mg/kg/tydz', freq: 'tydzień' } });
    expect('dueTime' in wn).toBe(false);
    expect(T.liniaDawki(ngenla, fmtNaPodanie(ngenla))).toBe('21,8 mg/tydz · 0,661 mg/kg/tydz');
    // Increlex 40 mg, IGF-1, 20 kg, 0,08 mg/kg/d (1,6 mg/d) → 2 × 0,8 mg na dobę, tytuł IGF-1.
    const igf = T.wizytaZKarty({ program: 'IGF-1', programLabel: PROGRAMY['IGF-1'].label, drug: 'Increlex 40 mg', mgKgDay: 0.08,
      mgKgWeek: 0.56, mgDay: 1.6, weight: 20, height: 130, ageMonths: 108 }, null);
    const wi = T.wpis('pacjent-fikcyjny', '2026-09-15', null, 20, igf, fmtNaPodanie(igf));
    expect(wi.title).toBe('Leczenie IGF-1 (mekasermina)');
    expect(wi.body).toContain('Dawka: 2 × 0,8 mg na dobę (0,04 mg/kg na podanie).');
    expect(T.liniaDawki(igf, fmtNaPodanie(igf))).toBe('2 × 0,8 mg na dobę · 0,04 mg/kg na podanie');
    // Zgodność punktu z kartą: dawka do 3 miejsc w jednostce punktu, masa do 0,1 kg, dawka w mg/d do 0,01 mg.
    expect(T.punktZgodnyZKarta({ drug: 'Ngenla 24 mg', program: 'SNP', dose: 0.6606, doseUnit: 'mg/kg/tydz', weight: 33,
      doseAbs: 0.6606 * 33 / 7 }, { drug: 'Ngenla 24 mg', program: 'SNP', mgKgDay: 0.094, mgKgWeek: 0.6609, weight: 33,
      mgDay: 0.6606 * 33 / 7 })).toBe(true);
    expect(T.punktZgodnyZKarta({ drug: 'Omnitrope 10 mg', program: 'SNP', dose: 0.026, doseUnit: 'mg/kg/d', weight: 38, doseAbs: 1 },
      { drug: 'Omnitrope 10 mg', program: 'SNP', mgKgDay: 0.0266, weight: 38, mgDay: 1 })).toBe(false);
    // Makieta P1 (pytanie 13): ta sama dawka na kg (0,029), inna masa i mg/d → bez punktu; ta sama masa i mg/d → punkt.
    const stary = { drug: 'Omnitrope 10 mg', program: 'SNP', dose: 1.1 / 38, doseUnit: 'mg/kg/d', weight: 38, doseAbs: 1.1 };
    const karta14 = { drug: 'Omnitrope 10 mg', program: 'SNP', mgKgDay: 1.4 / 47.6, mgKgWeek: 9.8 / 47.6, weight: 47.6, mgDay: 1.4 };
    expect(O._tzPointMatchesCard(stary, karta14)).toBe(true);
    expect(T.punktZgodnyZKarta(stary, karta14)).toBe(false);
    const nowy = { ...stary, dose: 1.4 / 47.6, weight: 47.6, doseAbs: 1.4 };
    expect(T.punktZgodnyZKarta(nowy, karta14)).toBe(true);
    // 13.2: punkt bez masy nie pasuje; punkt bez doseAbs — dawka w mg/d z dose × masa (tygodniowa: dose / 7 × masa).
    expect(T.punktZgodnyZKarta({ ...nowy, weight: null }, karta14)).toBe(false);
    expect(T.punktZgodnyZKarta({ ...nowy, doseAbs: undefined }, karta14)).toBe(true);
    expect(T.punktZgodnyZKarta({ ...nowy, doseAbs: undefined }, { ...karta14, mgDay: 1.5 })).toBe(false);
    expect(T.punktZgodnyZKarta({ ...nowy, weight: 47.64 }, karta14)).toBe(true);
    expect(T.punktZgodnyZKarta({ ...nowy, weight: 47.7 }, karta14)).toBe(false);
    expect(T.punktZgodnyZKarta(nowy, { ...karta14, mgDay: null })).toBe(false);
    expect(T.punktZgodnyZKarta({ drug: 'Ngenla 24 mg', program: 'SNP', dose: 21.8 / 33, doseUnit: 'mg/kg/tydz', weight: 33 },
      { drug: 'Ngenla 24 mg', program: 'SNP', mgKgWeek: 21.8 / 33, weight: 33, mgDay: 21.8 / 7 })).toBe(true);
  });

  it('porównanie wykrywa zmianę: zmieniony moduł (zdanie, dawka do 2 miejsc, masa, mg/d, długość, Increlex, ghPointId, granica wieku) nie przechodzi porownaj()', () => {
    for (const [stare, nowe] of [["'Masa: '", "'Masa ciała: '"], ['d1.toFixed(3) === d2.toFixed(3)', 'd1.toFixed(2) === d2.toFixed(2)'],
      ['w1.toFixed(1) === w2.toFixed(1)', 'w1.toFixed(0) === w2.toFixed(0)'], ['m1.toFixed(2) === m2.toFixed(2)', 'm1.toFixed(1) === m2.toFixed(1)'],
      ['(weekly ? d1 / 7 * w1 : d1 * w1)', '(d1 * w1)'],
      ['dlugoscMin: 20', 'dlugoscMin: 15'], ["' mg/kg na podanie'", "' mg/kg/podanie'"],
      ['payload.ghPointId = String(v.ghPointId)', 'payload.ghPointId = v.ghPointId'], ['(t > 0 && t < 1000)', '(t > 0 && t <= 1000)']]) {
      expect(ZRODLO_MODULU.split(stare).length - 1, stare).toBe(1);
      // Okno ze zmienionym modułem i tymi samymi funkcjami karty; ten sam realm, więc toEqual porównuje wprost.
      const w = {};
      loadBrowserScript('vilda_gh_programy_dane.js', w);
      new Function('window', 'globalThis', ZRODLO_MODULU.replace(stare, nowe))(w, w);
      loadBrowserScript('vilda_gh_dawka.js', w);
      w.__zapisy = [];
      w.VildaVault = { savePatientNote: (p) => { w.__zapisy.push(p); return 'zapisano'; } };
      const Nm = karta(w);
      const los = losowy(7);
      let wykrytych = 0;
      for (let i = 0; i < 3000; i++) {
        try { porownaj(przypadek(los), `mutant #${i}`, w.VildaGhTerminarz, Nm); } catch (_) { wykrytych++; }
      }
      expect(wykrytych, `${stare} → ${nowe}`).toBeGreaterThan(0);
    }
    // Ten sam przebieg z prawdziwym modułem: bez wykrytych różnic (porównanie nie zgłasza fałszywie).
    const los = losowy(7);
    for (let i = 0; i < 3000; i++) porownaj(przypadek(los), `kontrola #${i}`);
  }, 120_000);

  it('karta woła moduł, a dawnych funkcji notatki w niej nie ma', () => {
    for (const stara of ['function _tzFmtNum(', 'function _tzPointMatchesCard(', 'function _tzVisitFromPoint(', 'function _tzVisitFromCard(',
      'function _tzPerDoseParts(', 'function _tzDoseText(', 'function _tzDoseLine(', "'Kontrola leczenia hormonem wzrostu / IGF-1.'",
      "'Leczenie rhGH'", "'Leczenie IGF-1 (mekasermina)'"]) {
      expect(ZRODLO_KARTY, stara).not.toContain(stara);
    }
    for (const nowa of ['return V.savePatientNote(terminarz().wpis(patientId, dueDateISO, dueTime, durationMin, v, _tzFmtNaPodanie(v)));',
      'terminarz().punktZgodnyZKarta(latest, st)', 'terminarz().wizytaZPunktu(latest, PROGRAMS)', 'terminarz().wizytaZKarty(st, null)',
      "terminarz().liniaDawki(v, _tzFmtNaPodanie(v)) : '—'", '&& daty() != null && terminarz() != null;']) {
      expect(ZRODLO_KARTY, nowa).toContain(nowa);
    }
  });
});
