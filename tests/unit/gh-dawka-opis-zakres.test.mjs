import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { karta } from '../support/gh-karta-atrapa.mjs';

// P-GH-DO-KARTY etap 4a, rata 1 — VildaGhDawka.opisDawkiPunktu i VildaGhDawka.zakresProgramu: przeniesienia 1:1 (bez
// delegacji — monitor i kalkulator liczą dalej po swojemu). Testy różnicowe z kodem produkcyjnym:
// - opisDawkiPunktu = formatDoseForDisplay monitora (z fmtNum, doseDecimals, formatWeeklyDose, isPerDoseDrug,
//   ghDoseModule) wyciętymi parserem z bieżącego gh_therapy_monitor.js, na prawdziwym VildaGhDawka; siatka preparatów ×
//   jednostek × dawek × mas × doseAbs, także wartości spoza normalnego zakresu;
// - zakresProgramu = zakres w nawiasie notatki kalkulatora (#therDoseNote) z prawdziwej karty gh_igf_therapy.js w atrapie
//   (tests/support/gh-karta-atrapa.mjs) dla każdego programu × każdego preparatu programu.
// Dane wyłącznie FIKCYJNE.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const w = {};
for (const plik of ['vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_programy_dane.js']) loadBrowserScript(plik, w);
const E = w.VildaGhDawka;

const POTRZEBNE = ['fmtNum', 'ghDoseModule', 'isPerDoseDrug', 'formatWeeklyDose', 'formatDoseForDisplay', 'doseDecimals'];
function wytnij(zrodlo, nazwy) {
  const znalezione = new Map();
  (function chodz(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'FunctionDeclaration' && nazwy.includes(n.id?.name)) {
      expect(znalezione.has(n.id.name), `dwie deklaracje ${n.id.name}`).toBe(false);
      znalezione.set(n.id.name, zrodlo.slice(...n.range));
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'range') continue;
      if (Array.isArray(v)) v.forEach(chodz); else if (v && typeof v === 'object') chodz(v);
    }
  })(parse(zrodlo, { ecmaVersion: 'latest', range: true }));
  return znalezione;
}
const F = wytnij(fs.readFileSync(path.join(korzen, 'gh_therapy_monitor.js'), 'utf8'), POTRZEBNE);
const M = new Function('window', `${POTRZEBNE.map((n) => F.get(n)).join('\n')}\nreturn { formatDoseForDisplay };`)(w);
const polacz = (o) => (o.naKg === '' ? o.dawka : `${o.dawka}\n${o.naKg}`);

const PREPARATY = Object.keys(w.VildaGhDawkaDane.PREPARATY);

describe('opisDawkiPunktu = formatDoseForDisplay monitora', () => {
  it('funkcje monitora wycięte z bieżącego pliku; opisDawkiPunktu i zakresProgramu w API modułu dawki', () => {
    expect([...F.keys()].sort()).toEqual([...POTRZEBNE].sort());
    expect(typeof E.opisDawkiPunktu).toBe('function');
    expect(typeof E.zakresProgramu).toBe('function');
    expect(Object.isFrozen(E)).toBe(true);
  });

  it('przykłady makiety i preparatów: dobowy, Ngenla (tydz, wstrzyknięcia), Increlex (2 × podanie), brak danych', () => {
    const p = (nadpisania) => ({ weight: 27.9, ...nadpisania });
    expect(E.opisDawkiPunktu(p({ drug: 'Omnitrope 10 mg', doseUnit: 'mg/kg/d', dose: 0.8 / 27.9, doseAbs: 0.8 })))
      .toEqual({ dawka: '0,8 mg/d', naKg: '0,029 mg/kg/d' });
    expect(E.opisDawkiPunktu(p({ drug: 'Genotropin 12 mg', doseUnit: 'mg/kg/d', dose: 0.03, weight: 30 })))
      .toEqual({ dawka: '0,90 mg/d', naKg: '0,030 mg/kg/d' });
    expect(E.opisDawkiPunktu(p({ drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz', dose: 0.66, weight: 50, doseAbs: 33 / 7 })))
      .toEqual({ dawka: '33 mg/tydz · 2 wstrzyknięcia', naKg: '0,660 mg/kg/tydz' });
    expect(E.opisDawkiPunktu(p({ drug: 'Increlex 40 mg', doseUnit: 'mg/kg/d', dose: 1.6 / 27.9, doseAbs: 1.6 })))
      .toEqual({ dawka: '2 × 0,8 mg', naKg: '0,029 mg/kg na podanie' });
    expect(E.opisDawkiPunktu(p({ drug: null, doseUnit: 'mg/kg/d', dose: 0.03, weight: 30 })))
      .toEqual({ dawka: '0,900 mg/d', naKg: '0,030 mg/kg/d' });
    for (const brak of [null, undefined, {}, { dose: 0.03 }, { weight: 30 }, { dose: 'x', weight: 30 }, { dose: 0.03, weight: 'x' }]) {
      expect(E.opisDawkiPunktu(brak)).toEqual({ dawka: '—', naKg: '' });
    }
  });

  it('siatka: preparaty × jednostki × dawki × masy × doseAbs — złączony tekst = napis monitora', () => {
    const LEKI = [...PREPARATY, null, undefined, '', ' Omnitrope 10 mg ', 'Increlex', 'Fikcyjny lek 5 mg'];
    const JEDNOSTKI = ['mg/kg/d', 'mg/kg/tydz', 'MG/KG/TYDZ', 'mg/kg/tydzień', '', undefined, null];
    const DAWKI = [0.025, 0.7 / 24.7, 0.033, 0.0335, 0.66, 0.08, 0.24, '0.03', 0, -0.01, 1e-4, null, undefined, NaN, 'x'];
    const MASY = [24.7, 30, 41.3, '27.9', 0, null, NaN];
    const ABS = [undefined, null, 0.8, 0.85, 1.6, 33 / 7, 16.5 / 7, '0.9', '', NaN, 12.25];
    let n = 0;
    const bledy = [];
    for (const drug of LEKI) for (const doseUnit of JEDNOSTKI) for (const dose of DAWKI) for (const weight of MASY) for (const doseAbs of ABS) {
      const pt = { drug, doseUnit, dose, weight, doseAbs };
      const a = polacz(E.opisDawkiPunktu(pt));
      const m = M.formatDoseForDisplay(pt);
      n += 1;
      if (a !== m && bledy.length < 5) bledy.push({ pt, a, m });
    }
    expect(bledy).toEqual([]);
    expect(n).toBeGreaterThan(100000); // 13 × 7 × 15 × 7 × 11 = 105 105 (ALGORITHMS.md: „ponad 100 tys.”)
  });

  it('jedyna różnica: jednostka niebędąca napisem — monitor rzuca wyjątek, opisDawkiPunktu bierze String(jednostka)', () => {
    const pt = { drug: 'Omnitrope 10 mg', doseUnit: 7, dose: 0.03, weight: 30 };
    expect(() => M.formatDoseForDisplay(pt)).toThrow(TypeError);
    expect(E.opisDawkiPunktu(pt)).toEqual({ dawka: '0,9 mg/d', naKg: '0,030 mg/kg/d' });
  });
});

describe('zakresProgramu = zakres w notatce kalkulatora (prawdziwa karta gh_igf_therapy.js w atrapie)', () => {
  const programy = w.VildaGhProgramyDane.programy;
  // Notatka kończy się zakresem w nawiasie: „… (0,014–0,047, twarda spacja, mg/kg/d)”; bez zakresu (Ngenla) — bez nawiasu na końcu.
  const zakresNotatki = (tekst) => {
    const m = /\(([^()]*–[^()]*)\)$/.exec(tekst);
    return m ? m[1] : null;
  };
  for (const p of programy) {
    for (const lek of p.preparaty) {
      it(`${p.kod} × ${lek}`, () => {
        const h = karta({ masa: '30', program: p.kod, lek });
        const notatka = h.$('therDoseNote').textContent;
        const z = E.zakresProgramu(p.kod, lek);
        expect(z ? z.tekst : null, notatka).toBe(zakresNotatki(notatka));
        if (/^Ngenla/.test(lek) && p.kod !== 'IGF-1') expect(z).toBeNull();
        else expect(z).not.toBeNull();
      });
    }
  }

  it('liczby: GH = zakres tygodniowy / 7 (mg/kg/d), IGF-1 = zakres dobowy / 2 (mg/kg na podanie); SNP 0,014–0,047', () => {
    expect(E.zakresProgramu('SNP', 'Omnitrope 10 mg')).toEqual({ min: 0.10 / 7, max: 0.33 / 7, jednostka: 'mg/kg/d', tekst: '0,014–0,047\u00a0mg/kg/d' });
    expect(E.zakresProgramu('IGF-1', 'Increlex 40 mg')).toEqual({ min: 0.04, max: 0.12, jednostka: 'mg/kg na podanie', tekst: '0,04–0,12\u00a0mg/kg na podanie' });
    expect(E.zakresProgramu('PNN', 'Genotropin 5,3 mg').tekst).toBe('0,047–0,053\u00a0mg/kg/d');
    expect(E.zakresProgramu('ZT', 'Ngenla 24 mg')).toBeNull();
    // Jak kalkulator: IGF-1 bez względu na preparat; GH bez preparatu — zakres dobowy.
    expect(E.zakresProgramu('IGF-1', 'Ngenla 60 mg').tekst).toBe('0,04–0,12\u00a0mg/kg na podanie');
    expect(E.zakresProgramu('SGA', null).tekst).toBe('0,023–0,061\u00a0mg/kg/d');
  });

  it('nieznany program albo brak tabeli programów (plik danych czytany przy wywołaniu) → null', () => {
    expect(E.zakresProgramu('Fikcyjny', 'Omnitrope 10 mg')).toBeNull();
    expect(E.zakresProgramu(null, 'Omnitrope 10 mg')).toBeNull();
    // Loader dokłada tabelę programów jako zależność vilda_gh_dawka.js (jak strony) — tu usuwamy ją i przywracamy jawnie.
    const bez = {};
    for (const plik of ['vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js']) loadBrowserScript(plik, bez);
    const tabela = bez.VildaGhProgramyDane;
    expect(Array.isArray(tabela.programy)).toBe(true);
    delete bez.VildaGhProgramyDane;
    expect(bez.VildaGhDawka.zakresProgramu('SNP', 'Omnitrope 10 mg')).toBeNull();
    bez.VildaGhProgramyDane = tabela;
    expect(bez.VildaGhDawka.zakresProgramu('SNP', 'Omnitrope 10 mg').tekst).toBe('0,014–0,047\u00a0mg/kg/d');
  });
});
