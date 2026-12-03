import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';

// P-GH-DO-KARTY etap 4a, rata 1 (VildaGhPunkty wersja 5) — podawanaZPunktu(punkt, preparat): wartość pola „dawka
// podawana” z zapisanego punktu. Test różnicowy z ŻYWYM monitorem:
// - liczby = editDoseFieldValue + computeDoseAbs + isPerDoseDrug wycięte parserem z bieżącego gh_therapy_monitor.js (bez
//   kopiowania ich treści do testu) na prawdziwym VildaGhDawka; String(wynik API) = napis monitora;
// - na podzbiorze — pole #ghEditDose formularza edycji prawdziwego monitora w atrapie (tests/support/gh-monitor-atrapa.mjs);
// - reguła bezpieczeństwa (krytyk 4a B2): null, gdy schemat punktu jest nieznany albo różny od schematu preparatu okna
//   (preparat bez danych × jednostka d/tydz × program IGF-1/GH) — oczekiwania wypisane ręcznie z reguły w ALGORITHMS.md
//   (P-GH-PUNKTY-ZMIANA), nie liczone kodem API.
// Dane wyłącznie FIKCYJNE.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function okno() {
  const o = loadBrowserScript('vilda_gh_punkty.js', {});
  loadBrowserScript('vilda_trajectory_analysis.js', o);
  loadBrowserScript('vilda_gh_programy_dane.js', o);
  return o;
}
const w = okno();
const A = w.VildaGhPunkty;
const E = w.VildaGhDawka;

// Funkcje monitora wycięte z bieżącego pliku (deklaracje funkcji o tych nazwach; każda występuje raz).
const POTRZEBNE = ['ghDoseModule', 'isPerDoseDrug', 'editDoseFieldValue', 'computeDoseAbs'];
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
const ZRODLO_MONITORA = fs.readFileSync(path.join(korzen, 'gh_therapy_monitor.js'), 'utf8');
const F = wytnij(ZRODLO_MONITORA, POTRZEBNE);
const M = new Function('window', `${POTRZEBNE.map((n) => F.get(n)).join('\n')}\nreturn { editDoseFieldValue };`)(w);

const PREPARATY = Object.keys(w.VildaGhDawkaDane.PREPARATY);
const schemat = (lek) => E.preparat(lek).schemat;
const programyLeku = (lek) => w.VildaGhProgramyDane.programy.filter((p) => p.preparaty.includes(lek)).map((p) => p.kod);

// Punkt zapisany przez API (polaZPodawanej) z dawki podawanej — dokładnie to, co zapisuje dziś monitor i panel wiersza.
const zapisany = (lek, program, podawana, masa, nadpisania = {}) => {
  const r = A.polaZPodawanej({ typ: 'continue', lata: 9, miesiace: 0, masa, wzrost: 130, podawana, preparat: lek, program }, 'karta');
  expect(r.ok).toBe(true);
  return { ...A.punkt('fikc-1', r.pola), ...nadpisania };
};
const PODAWANE = { dobowy: [0.8, 0.95, 1.2, 2.25], tygodniowy: [4.9, 16.5, 20, 33.5], naPodanie: [0.8, 1.2, 2.4] };
const MASY = [24.7, 27.9, 30, 41.3];

describe('Wersja 5: podawanaZPunktu w API', () => {
  it('jest funkcją; monitor ma wycinane funkcje (editDoseFieldValue, computeDoseAbs, isPerDoseDrug, ghDoseModule)', () => {
    expect(A.wersja).toBe(5);
    expect(typeof A.podawanaZPunktu).toBe('function');
    expect([...F.keys()].sort()).toEqual([...POTRZEBNE].sort());
  });
});

describe('Schemat znany i zgodny — liczba = editDoseFieldValue monitora (siatka 7 preparatów × programy × dawki × masy)', () => {
  it('punkt z doseAbs, bez doseAbs (dose × masa) i z doseAbs null/napis — w preparacie tego samego schematu', () => {
    let porownan = 0;
    for (const lek of PREPARATY) {
      for (const program of programyLeku(lek)) {
        for (const podawana of PODAWANE[schemat(lek)]) {
          for (const masa of MASY) {
            const p = zapisany(lek, program, podawana, masa);
            const warianty = [p, { ...p, doseAbs: undefined }, { ...p, doseAbs: null }, { ...p, doseAbs: String(p.doseAbs) },
              (({ doseAbs, ...bez }) => bez)(p)];
            for (const pt of warianty) {
              for (const okno of PREPARATY) {
                const wynik = A.podawanaZPunktu(pt, okno);
                if (schemat(okno) !== schemat(lek)) {
                  expect(wynik, `${lek} → ${okno}`).toBeNull();
                  continue;
                }
                const monitor = M.editDoseFieldValue(pt);
                expect(monitor).not.toBe('');
                expect(String(wynik), `${lek} ${program} ${podawana} ${masa} → ${okno}`).toBe(monitor);
                porownan += 1;
              }
            }
          }
        }
      }
    }
    expect(porownan).toBeGreaterThan(1000);
  });

  it('powrót: dawka podawana → zapis → podawanaZPunktu w tym samym preparacie = dawka podawana (3 miejsca)', () => {
    for (const lek of PREPARATY) {
      for (const podawana of PODAWANE[schemat(lek)]) {
        for (const masa of MASY) {
          expect(A.podawanaZPunktu(zapisany(lek, programyLeku(lek)[0], podawana, masa), lek)).toBe(Number(podawana.toFixed(3)));
        }
      }
    }
  });

  it('przykłady: Omnitrope 0,8 mg/d; Ngenla 60 mg 20 mg/tydz (doseAbs 20/7); Increlex 1,6 mg/d → 0,8 na podanie; bez doseAbs', () => {
    const P = (nadpisania) => ({ id: 'fikc', type: 'continue', ageYears: 9, ageMonths: 0, weight: 30, height: 130, program: 'SNP', ...nadpisania });
    expect(A.podawanaZPunktu(P({ drug: 'Omnitrope 10 mg', doseUnit: 'mg/kg/d', dose: 0.8 / 30, doseAbs: 0.8 }), 'Omnitrope 5 mg')).toBe(0.8);
    expect(A.podawanaZPunktu(P({ drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz', dose: 20 / 30, doseAbs: 20 / 7 }), 'Ngenla 24 mg')).toBe(20);
    expect(A.podawanaZPunktu(P({ drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz', dose: 0.66 }), 'Ngenla 60 mg')).toBe(19.8);
    expect(A.podawanaZPunktu(P({ drug: 'Increlex 40 mg', program: 'IGF-1', doseUnit: 'mg/kg/d', dose: 1.6 / 30, doseAbs: 1.6 }), 'Increlex 40 mg')).toBe(0.8);
    expect(A.podawanaZPunktu(P({ drug: 'Genotropin 12 mg', doseUnit: 'mg/kg/d', dose: 0.033 }), 'Genotropin 12 mg')).toBe(0.99);
  });

  it('pole #ghEditDose formularza edycji prawdziwego monitora (atrapa) = String(podawanaZPunktu) dla każdego preparatu', () => {
    for (const lek of PREPARATY) {
      const p = zapisany(lek, programyLeku(lek)[0], PODAWANE[schemat(lek)][1], 27.9, { id: 'fikc-edycja' });
      for (const pt of [p, { ...p, doseAbs: undefined }]) {
        const atrapa = utworzAtrapeMonitoraGh({ punkty: [pt] });
        atrapa.edytuj('fikc-edycja');
        expect(atrapa.pole('ghEditDose').value, lek).toBe(String(A.podawanaZPunktu(pt, lek)));
      }
    }
  });
});

describe('Reguła bezpieczeństwa (krytyk 4a B2): schemat nieznany albo różny → null (pole puste)', () => {
  const baza = { id: 'fikc', type: 'continue', ageYears: 9, ageMonths: 0, weight: 30, height: 130, dose: 0.05, doseAbs: 1.6 };
  const PROGRAMY_GH = ['SNP', 'ZT', 'PWS', 'SGA', 'PNN'];
  const DOBOWE = PREPARATY.filter((l) => schemat(l) === 'dobowy');
  const TYGODNIOWE = PREPARATY.filter((l) => schemat(l) === 'tygodniowy');

  it('krytyk B2: IGF-1 bez preparatu, doseAbs 1,6 mg/d — monitor pokazałby „1.6”, a Increlex w oknie zapisałby 3,2 mg/d → null', () => {
    const p = { ...baza, drug: null, program: 'IGF-1', doseUnit: 'mg/kg/d' };
    expect(M.editDoseFieldValue(p)).toBe('1.6');
    for (const okno of PREPARATY) expect(A.podawanaZPunktu(p, okno), okno).toBeNull();
  });

  // Preparat punktu bez danych (null, '', nieznana nazwa) × jednostka × program → schemat (ręcznie, z reguły):
  //   jednostka tygodniowa + program GH → tygodniowy (wartość tylko w preparacie tygodniowym);
  //   jednostka dobowa (także brak jednostki) + program GH → dobowy (wartość tylko w preparacie dobowym);
  //   program IGF-1, program nieznany albo brak programu → nieznany (null w każdym oknie).
  const BEZ_PREPARATU = [null, undefined, '', 'Fikcyjny lek 5 mg', 'Increlex', 'Ngenla'];
  const JEDNOSTKI = [['mg/kg/tydz', 'tydz'], ['mg/kg/tydzień', 'tydz'], ['mg/kg/d', 'd'], [undefined, 'd'], ['', 'd']];
  for (const program of [...PROGRAMY_GH, 'IGF-1', null, 'Fikcyjny']) {
    for (const [doseUnit, rodzaj] of JEDNOSTKI) {
      it(`preparat bez danych, program ${program}, jednostka ${doseUnit}`, () => {
        const zgodne = !PROGRAMY_GH.includes(program) ? [] : rodzaj === 'tydz' ? TYGODNIOWE : DOBOWE;
        for (const drug of BEZ_PREPARATU) {
          const p = { ...baza, drug, program, doseUnit };
          for (const okno of PREPARATY) {
            const wynik = A.podawanaZPunktu(p, okno);
            if (zgodne.includes(okno)) expect(String(wynik), `${drug} → ${okno}`).toBe(M.editDoseFieldValue(p));
            else expect(wynik, `${drug} → ${okno}`).toBeNull();
          }
        }
      });
    }
  }

  it('preparat znany, jednostka niezgodna z jego schematem → null w każdym oknie', () => {
    for (const [drug, doseUnit] of [['Ngenla 60 mg', 'mg/kg/d'], ['Ngenla 24 mg', undefined], ['Omnitrope 10 mg', 'mg/kg/tydz'],
      ['Genotropin 12 mg', 'mg/kg/tydz'], ['Increlex 40 mg', 'mg/kg/tydz']]) {
      for (const okno of PREPARATY) expect(A.podawanaZPunktu({ ...baza, drug, program: 'SNP', doseUnit }, okno), `${drug} ${doseUnit} → ${okno}`).toBeNull();
    }
  });

  it('preparat okna nieznany, bez modułu dawki, punkt nie-obiekt, dawki nie da się policzyć → null', () => {
    const p = { ...baza, drug: 'Omnitrope 10 mg', program: 'SNP', doseUnit: 'mg/kg/d' };
    for (const okno of [null, undefined, '', 'Fikcyjny lek', 'omnitrope 10 mg']) expect(A.podawanaZPunktu(p, okno)).toBeNull();
    expect(A.podawanaZPunktu(p, 'Omnitrope 10 mg', { dawka: null })).toBeNull();
    expect(A.podawanaZPunktu(p, 'Omnitrope 10 mg', { dawka: {} })).toBeNull();
    expect(A.podawanaZPunktu(p, 'Omnitrope 10 mg', { dawka: E })).toBe(1.6);
    for (const x of [null, undefined, 0, 'punkt', 5]) expect(A.podawanaZPunktu(x, 'Omnitrope 10 mg')).toBeNull();
    for (const zle of [{ doseAbs: undefined, dose: null }, { doseAbs: undefined, weight: 'x' }, { doseAbs: NaN, dose: NaN }, { doseAbs: '' }]) {
      const pt = { ...p, ...zle };
      expect(M.editDoseFieldValue(pt)).toBe('');
      expect(A.podawanaZPunktu(pt, 'Omnitrope 10 mg')).toBeNull();
    }
  });

  it('wynik niedodatni (0, ujemny, 0 po zaokrągleniu do 3 miejsc) → null; monitor pokazałby tę liczbę (recenzja raty 1)', () => {
    const p = { ...baza, drug: 'Omnitrope 10 mg', program: 'SNP', doseUnit: 'mg/kg/d' };
    for (const [zle, monitor] of [[{ doseAbs: 0 }, '0'], [{ doseAbs: -0.5 }, '-0.5'], [{ doseAbs: undefined, dose: -0.03 }, '-0.9'],
      [{ doseAbs: 0.0004 }, '0'], [{ doseAbs: undefined, dose: 0 }, '0']]) {
      const pt = { ...p, ...zle };
      expect(M.editDoseFieldValue(pt), JSON.stringify(zle)).toBe(monitor);
      expect(A.podawanaZPunktu(pt, 'Omnitrope 10 mg'), JSON.stringify(zle)).toBeNull();
    }
    // Increlex: 0,0008 mg/d ÷ 2 = 0,0004 → 0 po zaokrągleniu → null; najmniejsza dodatnia wartość pola zostaje.
    const inc = { ...baza, drug: 'Increlex 40 mg', program: 'IGF-1', doseUnit: 'mg/kg/d' };
    expect(A.podawanaZPunktu({ ...inc, doseAbs: 0.0008 }, 'Increlex 40 mg')).toBeNull();
    expect(A.podawanaZPunktu({ ...inc, doseAbs: 0.002 }, 'Increlex 40 mg')).toBe(0.001);
  });

  it('bez tabeli programów (VildaGhProgramyDane) punkt bez preparatu ma schemat nieznany; z preparatem — bez zmian', () => {
    // Loader dokłada tabelę programów jako zależność vilda_gh_dawka.js (jak strony) — tu usuwamy ją jawnie.
    const o = loadBrowserScript('vilda_gh_punkty.js', {});
    delete o.VildaGhProgramyDane;
    expect(o.VildaGhProgramyDane).toBeUndefined();
    const B = o.VildaGhPunkty;
    expect(B.podawanaZPunktu({ ...baza, drug: null, program: 'SNP', doseUnit: 'mg/kg/d' }, 'Omnitrope 10 mg')).toBeNull();
    expect(B.podawanaZPunktu({ ...baza, drug: 'Omnitrope 5 mg', program: 'SNP', doseUnit: 'mg/kg/d' }, 'Omnitrope 10 mg')).toBe(1.6);
  });
});
