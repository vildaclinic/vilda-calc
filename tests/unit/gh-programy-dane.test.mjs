import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { karta, plik, strona } from '../support/gh-karta-atrapa.mjs';

// P-GH-DO-KARTY, etap 2, krok 3 — tabela programów (decyzja właściciela D8: przeniesienie 1:1 do pliku danych
// z testem „te same wyniki”). Wartości oczekiwane niżej to DOSŁOWNIE stałe kalkulatora gh_igf_therapy.js sprzed
// zmiany (audyt 435ec88: PROGRAMS, DEFAULT_DRUG_BY_PROGRAM, PROGRAM_ORDER). Porównanie Object.is — liczba musi być
// ta sama co do bitu (SGA: 0,25/7). Wynik całego kalkulatora na tych danych sprawdza siatka 651 przypadków
// (tests/e2e/gh-kalkulator-siatka.spec.mjs) bez zmiany wzorca.

const w = {};
loadBrowserScript('vilda_gh_programy_dane.js', w);
const D = w.VildaGhProgramyDane;

const SOMATOTROPINA = ['Omnitrope 5 mg', 'Omnitrope 10 mg', 'Genotropin 5,3 mg', 'Genotropin 12 mg', 'Ngenla 24 mg', 'Ngenla 60 mg'];
// Stała PROGRAMS kalkulatora przed zmianą (klucze i liczby przepisane z kodu).
const PRZED = {
// iuPerMg (wersja 3 danych): dawna stała 3 z wyrażeń `prog === 'IGF-1' ? null : x * 3` karty.
  SNP: { label: 'SNP (Somatotropinowa niedoczynność przysadki)', ghWeekRange: [0.10, 0.33], defaultDaily: 0.025, iuPerMg: 3, drugs: SOMATOTROPINA },
  PNN: { label: 'PNN (Przewlekła niewydolność nerek)', ghWeekRange: [0.33, 0.37], defaultDaily: 0.050, iuPerMg: 3, drugs: SOMATOTROPINA },
  ZT: { label: 'Zespół Turnera', ghWeekRange: [0.33, 0.47], defaultDaily: 0.057, iuPerMg: 3, drugs: SOMATOTROPINA },
  PWS: { label: 'Zespół PWS', ghWeekRange: [0.18, 0.47], defaultDaily: 0.046, iuPerMg: 3, drugs: SOMATOTROPINA },
  SGA: { label: 'SGA', ghWeekRange: [0.16, 0.43], defaultDaily: (0.25 / 7), iuPerMg: 3, drugs: SOMATOTROPINA },
  'IGF-1': { label: 'IGF‑1 (niedobór IGF‑1 – mekasermina)', igfDailyRange: [0.08, 0.24], drugs: ['Increlex 40 mg'] },
};
const DOMYSLNY_PREPARAT_PRZED = { SNP: 'Omnitrope 10 mg', PNN: 'Omnitrope 10 mg', SGA: 'Omnitrope 10 mg',
  ZT: 'Genotropin 12 mg', PWS: 'Genotropin 12 mg', 'IGF-1': 'Increlex 40 mg' };
const KOLEJNOSC_PRZED = ['SNP', 'ZT', 'PWS', 'SGA', 'PNN', 'IGF-1'];

// Ta sama budowa tabeli co programyKalkulatora() w gh_igf_therapy.js (kopia sprawdzana niżej z tekstem karty).
function tabelaZDanych(dane) {
  const tabela = {};
  for (const p of dane.programy) {
    const def = { label: p.etykieta };
    if (p.zakresGhMgKgTydzien) def.ghWeekRange = p.zakresGhMgKgTydzien;
    if (p.dawkaDomyslnaGhMgKgDobe != null) def.defaultDaily = p.dawkaDomyslnaGhMgKgDobe;
    if (p.zakresIgfMgKgDobe) def.igfDailyRange = p.zakresIgfMgKgDobe;
    if (p.jmNaMg != null) def.iuPerMg = p.jmNaMg;
    def.drugs = p.preparaty;
    tabela[p.kod] = def;
  }
  return tabela;
}

describe('VildaGhProgramyDane, od wersji 2 — tabela programów kalkulatora 1:1 (wersja 4: dawki odniesienia Karty, osobno)', () => {
  it('kolejność programów i preparat domyślny jak PROGRAM_ORDER i DEFAULT_DRUG_BY_PROGRAM przed zmianą', () => {
    expect(D.wersja).toBe(4);
    expect(D.programy.map((p) => p.kod)).toEqual(KOLEJNOSC_PRZED);
    for (const p of D.programy) expect(p.preparatDomyslny, p.kod).toBe(DOMYSLNY_PREPARAT_PRZED[p.kod]);
  });

  it('tabela zbudowana z danych ma te same klucze i te same liczby co do bitu', () => {
    const po = tabelaZDanych(D);
    expect(Object.keys(po)).toEqual(KOLEJNOSC_PRZED);
    for (const kod of KOLEJNOSC_PRZED) {
      const a = PRZED[kod]; const b = po[kod];
      expect(Object.keys(b).sort(), kod).toEqual(Object.keys(a).sort());
      expect(b.label).toBe(a.label);
      expect([...b.drugs]).toEqual(a.drugs);
      for (const pole of ['ghWeekRange', 'igfDailyRange']) {
        if (!a[pole]) continue;
        expect(b[pole].length).toBe(2);
        expect(Object.is(b[pole][0], a[pole][0]) && Object.is(b[pole][1], a[pole][1]), `${kod}.${pole}`).toBe(true);
      }
      if ('defaultDaily' in a) expect(Object.is(b.defaultDaily, a.defaultDaily), `${kod}.defaultDaily`).toBe(true);
      if ('iuPerMg' in a) expect(Object.is(b.iuPerMg, a.iuPerMg), `${kod}.iuPerMg`).toBe(true);
    }
    // Liczby pochodne pokazywane w karcie (zakres w mg/kg/d = tydzień / 7) też się nie zmieniają.
    expect(po.SGA.defaultDaily).toBe(0.03571428571428571);
    expect(po.SNP.ghWeekRange[1] / 7).toBe(0.33 / 7);
  });

  it('źródło kliniczne czeka na uzupełnienie przez właściciela (D8); dane zamrożone', () => {
    expect(D.zrodloKliniczne).toBeNull();
    expect(Object.isFrozen(D) && Object.isFrozen(D.programy)).toBe(true);
    for (const p of D.programy) {
      expect(Object.isFrozen(p), p.kod).toBe(true);
      if (p.zakresGhMgKgTydzien) expect(Object.isFrozen(p.zakresGhMgKgTydzien)).toBe(true);
      if (p.zakresIgfMgKgDobe) expect(Object.isFrozen(p.zakresIgfMgKgDobe)).toBe(true);
    }
  });
});

describe('gh_igf_therapy.js czyta tabelę programów z danych', () => {
  const karta = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');

  it('w karcie nie ma już stałej tabeli programów ani listy preparatów', () => {
    expect(karta).not.toMatch(/ghWeekRange\s*:\s*\[/);
    expect(karta).not.toMatch(/defaultDaily\s*:\s*\d/);
    expect(karta).not.toContain("const PROGRAM_ORDER = ['SNP'");
    expect(karta).not.toContain('const GH_DRUGS');
    expect(karta).toContain('programyKalkulatora(window.VildaGhProgramyDane)');
  });

  it('budowa tabeli w karcie jest tą samą co w teście (te same warunki i nazwy pól)', () => {
    const start = karta.indexOf('function programyKalkulatora(dane){');
    const koniec = karta.indexOf('return { PROGRAMS: tabela', start);
    const cialo = karta.slice(start, koniec);
    for (const linia of [
      "const def = { label: p.etykieta };",
      'if (p.zakresGhMgKgTydzien) def.ghWeekRange = p.zakresGhMgKgTydzien;',
      'if (p.dawkaDomyslnaGhMgKgDobe != null) def.defaultDaily = p.dawkaDomyslnaGhMgKgDobe;',
      'if (p.zakresIgfMgKgDobe) def.igfDailyRange = p.zakresIgfMgKgDobe;',
      'if (p.jmNaMg != null) def.iuPerMg = p.jmNaMg;',
      'def.drugs = p.preparaty;',
      'tabela[p.kod] = def;',
      'preparatDomyslny[p.kod] = p.preparatDomyslny;',
    ]) expect(cialo, linia).toContain(linia);
  });

  it('bez danych programów karta nie montuje się i zapisuje ostrzeżenie', () => {
    expect(karta).toContain('if (!wczytajProgramy()) {');
    expect(karta).toContain('Brak danych programów GH/IGF-1 (vilda_gh_programy_dane.js)');
  });

  it('docpro.html ładuje dane programów przed kartą', () => {
    const html = readFileSync(new URL('../../docpro.html', import.meta.url), 'utf8');
    const dane = html.indexOf('src="vilda_gh_programy_dane.js?v=');
    const kartaGh = html.indexOf('src="gh_igf_therapy.js?v=');
    expect(dane).toBeGreaterThan(-1);
    expect(dane).toBeLessThan(kartaGh);
  });
});

// Na index.html kalkulator doładowuje się dynamicznie i może wykonać się PRZED plikiem danych (defer). Prawdziwa karta
// w atrapie DOM (tests/support/gh-karta-atrapa.mjs).
describe('kolejność ładowania: kalkulator przed plikiem danych', () => {
  const ZRODLA_PO = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'gh_igf_therapy.js',
    'vilda_gh_programy_dane.js'].map(plik);

  it('dane wczytane po kalkulatorze — przy otwarciu karty pole „Program” ma sześć programów, SNP i Omnitrope 10 mg', () => {
    const h = karta({ masa: '33', zrodla: ZRODLA_PO });
    expect(h.$('therProg').options.map((o) => o.value)).toEqual(KOLEJNOSC_PRZED);
    expect(h.$('therProg').value).toBe('SNP');
    expect(h.$('therDrug').value).toBe('Omnitrope 10 mg');
    // Ten sam wynik co karta załadowana w kolejności strony (dane przed kalkulatorem).
    const wzor = karta({ masa: '33' });
    expect(h.stan()).toEqual(wzor.stan());
    expect(h.stan().podawana).not.toBe('');
  });

  it('bez pliku danych karta nie buduje listy programów', () => {
    const h = strona({ zrodla: ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'gh_igf_therapy.js'].map(plik) });
    h.otworz();
    expect(h.$('therProg').options).toEqual([]);
  });
});

// P-GH-DO-KARTY, etap 2, krok 3 — przeliczenia jednostek. Dawna stała DRUG_UNITS karty (audyt 5a1004d) przepisana
// dosłownie; karta buduje ją teraz z vilda_gh_opakowania_dane.js (drugUnit).
describe('zawartość sztuki leku: DRUG_UNITS karty = vilda_gh_opakowania_dane.js 1:1', () => {
  const o = {};
  loadBrowserScript('vilda_gh_opakowania_dane.js', o);
  const O = o.VildaGhOpakowaniaDane;
  const DRUG_UNITS_PRZED = {
    'Omnitrope 5 mg': { mgPerUnit: 5, type: 'somatotropina' },
    'Omnitrope 10 mg': { mgPerUnit: 10, type: 'somatotropina' },
    'Genotropin 5,3 mg': { mgPerUnit: 5.3, type: 'somatotropina' },
    'Genotropin 12 mg': { mgPerUnit: 12, type: 'somatotropina' },
    'Ngenla 24 mg': { mgPerUnit: 24, type: 'somatrogon', weekly: true },
    'Ngenla 60 mg': { mgPerUnit: 60, type: 'somatrogon', weekly: true },
    'Increlex 40 mg': { mgPerUnit: 40, type: 'mecasermin' },
  };
  const TYP = { somatotropina: 'somatotropina', somatrogon: 'somatrogon', mekasermina: 'mecasermin' };
  // Ta sama budowa co drugUnit() w gh_igf_therapy.js.
  function drugUnit(lek) {
    const p = O.PREPARATY[lek];
    if (!p) return null;
    const info = { mgPerUnit: p.mgNaSztuke, type: TYP[p.substancja] };
    if (p.schemat === 'tygodniowy') info.weekly = true;
    return info;
  }

  it('te same preparaty, liczby co do bitu, typ i schemat tygodniowy', () => {
    expect(O.WERSJA).toBe('2');
    expect(Object.keys(O.PREPARATY).sort()).toEqual(Object.keys(DRUG_UNITS_PRZED).sort());
    for (const [lek, przed] of Object.entries(DRUG_UNITS_PRZED)) {
      const po = drugUnit(lek);
      expect(po, lek).toEqual(przed);
      expect(Object.is(po.mgPerUnit, przed.mgPerUnit), lek).toBe(true);
    }
    expect(drugUnit('Nieznany 1 mg')).toBeNull();
  });

  it('karta nie ma już stałej DRUG_UNITS ani mnożnika 3 dla IU; budowa drugUnit jak w teście', () => {
    const karta = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');
    expect(karta).not.toContain('const DRUG_UNITS');
    expect(karta).not.toMatch(/DRUG_UNITS\[/);
    expect(karta).not.toMatch(/\* 3\)/);
    for (const linia of [
      "const TYP_SUBSTANCJI = { somatotropina: 'somatotropina', somatrogon: 'somatrogon', mekasermina: 'mecasermin' };",
      'const info = { mgPerUnit: p.mgNaSztuke, type: TYP_SUBSTANCJI[p.substancja] };',
      "if (p.schemat === 'tygodniowy') info.weekly = true;",
      'return p && p.iuPerMg != null ? p.iuPerMg : null;',
    ]) expect(karta, linia).toContain(linia);
  });
});

// P-GH-DO-KARTY, etap 2, krok 3 — dawki. Dawne stałe karty (audyt cff40b0): 0.66 mg/kg/tydz (Ngenla, 6 miejsc)
// i 0.08 mg/kg/d (IGF-1, 2 miejsca); teraz z vilda_gh_dawka_dane.js.
describe('dawka zalecana Ngenla i dawka początkowa IGF-1 z danych dawki', () => {
  const d = {};
  loadBrowserScript('vilda_gh_dawka_dane.js', d);
  const P = d.VildaGhDawkaDane.PREPARATY;
  const kartaTekst = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');

  it('Ngenla 24 i 60 mg: 0.66 mg/kg/tydzień co do bitu, źródło do uzupełnienia przez właściciela', () => {
    for (const lek of ['Ngenla 24 mg', 'Ngenla 60 mg']) {
      expect(Object.is(P[lek].dawkaZalecanaMgKgTydzien, 0.66), lek).toBe(true);
      expect(P[lek].zrodloDawkiZalecanej).toBe('NGENLA_DAWKA_KOD');
    }
    expect(d.VildaGhDawkaDane.ZRODLA.NGENLA_DAWKA_KOD.punkt).toMatch(/do uzupełnienia przez właściciela/);
    expect(d.VildaGhDawkaDane.WERSJA).toBe('3');
  });

  it('IGF-1: 0,04 mg/kg na podanie × 2 = 0.08 mg/kg/dobę co do bitu', () => {
    const inc = P['Increlex 40 mg'];
    expect(Object.is(inc.startMgKgNaPodanie * inc.podaniaNaDobe, 0.08)).toBe(true);
  });

  it('karta nie ma już stałych 0.66 i 0.08 w obliczeniach; bez danych dawki się nie montuje', () => {
    const kod = kartaTekst.split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    expect(kod).not.toMatch(/=\s*0\.66\b/);
    expect(kod).not.toMatch(/0\.66\s*\*/);
    expect(kod).not.toMatch(/=\s*0\.08\b/);
    expect(kod).not.toMatch(/-\s*0\.66\)/);
    expect(kartaTekst).toContain('if (!daneDawekGotowe()) {');
    expect(kartaTekst).toContain('return p && p.startMgKgNaPodanie > 0 && p.podaniaNaDobe > 0 ? p.startMgKgNaPodanie * p.podaniaNaDobe : null;');
  });

  it('kalkulator z danymi dawki: Ngenla 24 mg — pole mg/kg 0.66; IGF-1 — 0.08 (prawdziwa karta w atrapie)', () => {
    const ng = karta({ masa: '30', lek: 'Ngenla 24 mg' });
    expect(ng.$('therDailyDose').placeholder).toBe('0.66');
    const igf = karta({ masa: '30', program: 'IGF-1', lek: 'Increlex 40 mg' });
    expect(igf.$('therDailyDose').placeholder).toBe('0.08');
  });

  it('bez vilda_gh_dawka_dane.js karta nie buduje listy programów', () => {
    const h = strona({ zrodla: ['vilda_gh_opakowania_dane.js', 'vilda_gh_programy_dane.js', 'gh_igf_therapy.js'].map(plik) });
    h.otworz();
    expect(h.$('therProg').options).toEqual([]);
  });
});

// P-GH-DO-KARTY, etap 2, krok 3 — teksty. Zdania zaleceń i notatek składa VildaGhZalecenia (sekcja w
// vilda_gh_dawka_dane.js, wariant A); karta podaje sformatowane liczby. Teksty co do znaku zamraża siatka kalkulatora.
describe('VildaGhZalecenia — teksty zaleceń i notatek', () => {
  const z = {};
  loadBrowserScript('vilda_gh_dawka_dane.js', z);
  const Z = z.VildaGhZalecenia;
  const kartaTekst = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');

  it('somatotropina: cztery numerowane linie (dane fikcyjne)', () => {
    expect(Z.somatotropina({ marka: 'Omnitrope', dawkaNaDobe: '0,8', mgKgDobe: '0,029', mgKgTydzien: '0,2', dni: 90,
      ampulki: '8 wkładów', mgPreparatu: '10 mg', miesiace: '3 miesiące', data: '02/03/2027' })).toBe([
      '1. Omnitrope - 0,8 mg na dobę w codziennych wstrzyknięciach podskórnych.',
      '2. Aktualna dawka hormonu wzrostu to 0,029 mg/kg/d (0,2 mg/kg/tydz)',
      '3. Wydano lek na 90 dni (8 wkładów preparatu Omnitrope a 10 mg)',
      '4. Kontrola za 3 miesiące w dniu 02/03/2027',
    ].join('\n'));
  });

  it('Ngenla: linia podziału i dawka mg/kg tylko gdy podane; spacje nierozdzielające w zasadach', () => {
    const t = Z.ngenla({ marka: 'Ngenla', dawkaNaTydzien: '19,8', liniePodzialu: [], mgKgTydzien: null, dni: 90,
      wstrzykiwacze: '1 wstrzykiwacz', mgPreparatu: '24 mg', miesiace: '3 miesiące', data: '04/03/2027' }).split('\n');
    expect(t.length).toBe(5);
    expect(t[1]).toBe('2. Wydano lek na 90 dni (wydano 1 wstrzykiwacz preparatu Ngenla 24 mg)');
    expect(t[3]).toContain('w ciągu 3 dni');
    const z2 = Z.ngenla({ marka: 'Ngenla', dawkaNaTydzien: '26,5', liniePodzialu: ['LINIA'], mgKgTydzien: '0,7', dni: 90,
      wstrzykiwacze: '2 wstrzykiwacze', mgPreparatu: '60 mg', miesiace: '3 miesiące', data: '04/03/2027' }).split('\n');
    expect(z2.slice(1, 3)).toEqual(['2. LINIA', '3. Aktualna dawka hormonu wzrostu to 0,7 mg/kg/tydzień,']);
  });

  it('Increlex i notatki; notatki z liczbami z danych (0,66; 0,04 i 0,12)', () => {
    const t = Z.increlex({ naPodanie: '1,2', jednostki: 12, mgKgDobe: '0,08', mgKgPodanie: '0,04', dni: 90,
      fiolki: '3 fiolki', miesiace: '3 miesiące', data: '02/03/2027' }).split('\n');
    expect(t[0]).toBe('1. Increlex (mekasermina) - 2 × 1,2 mg na dobę w iniekcjach podskórnych (12 j. strzykawki insulinowej U-100 na podanie; 1 j. = 0,1 mg).');
    expect(t.length).toBe(7);
    expect(Z.notatkaNgenla('0,66')).toBe('Somatrogon (Ngenla): zalecana dawka <strong>0,66&nbsp;mg/kg/tydz</strong>.');
    expect(Z.notatkaIncrelex('0,04', '0,12')).toBe('IGF‑1 (mekasermina): dawka początkowa <strong>0,04&nbsp;mg/kg</strong> na podanie, <strong>2× na dobę</strong>; zwiększanie co 0,04&nbsp;mg/kg do <strong>0,12&nbsp;mg/kg</strong> na podanie — nie więcej (ChPL Increlex, pkt 4.2).');
  });

  it('karta nie ma już zdań zaleceń; notatki biorą liczby z danych', () => {
    for (const zdanie of ['mg na dobę w codziennych wstrzyknięciach podskórnych', 'Pominięta dawka: przyjmuj lek',
      'Objawy niedocukrzenia', 'zalecana dawka <strong>0,66', 'dawka początkowa <strong>0,04']) {
      expect(kartaTekst, zdanie).not.toContain(zdanie);
    }
    expect(kartaTekst).toContain('zalecenia().notatkaNgenla(fmt(defaultWeeklyMgPerKg,2))');
    expect(kartaTekst).toContain('zalecenia().notatkaIncrelex(fmt(inc.startMgKgNaPodanie,2), fmt(inc.maksMgKgNaPodanie,2))');
  });
});
