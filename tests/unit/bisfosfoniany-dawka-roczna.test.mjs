import fs from 'node:fs';
import vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';

// P-BISFO-DAWKA-ROCZNA (docs/clinical/ALGORITHMS.md): dawka roczna liczona osobno dla leku. Test uruchamia cały plik
// monitora na zastępczej stronie. Dane fikcyjne; oczekiwane sumy policzone ręcznie.
const PLIK = new URL('../../bisphos_therapy_monitor.js', import.meta.url);
const STRONA = fs.readFileSync(new URL('../../docpro.html', import.meta.url), 'utf8');

function skumulowana(punkty) {
  const element = () => ({ children: [], style: {}, className: '', textContent: '', value: '',
    get firstChild() { return this.children[0] || null; },
    appendChild(dziecko) { this.children.push(dziecko); return dziecko; },
    removeChild(dziecko) { this.children.splice(this.children.indexOf(dziecko), 1); },
    setAttribute() {}, addEventListener() {} });
  const strona = new Map([...STRONA.matchAll(/id="(bisphos[A-Za-z]+)"/g)].map(([, id]) => [id, element()]));
  const window = { alert() {}, addEventListener() {}, vildaOnReady: (_n, fn) => fn() };
  vm.runInNewContext(fs.readFileSync(PLIK, 'utf8'), { window, console, setTimeout: () => 0,
    document: { getElementById: (id) => strona.get(id) || null, createElement: element, addEventListener() {}, dispatchEvent() {} } });
  window.bisphosTherapyMonitorSetPoints(punkty);
  return strona.get('bisphosTherapyTbody').children.map(({ children }) => {
    const [suma, ...uwagi] = children[7].children;
    return [suma.textContent, suma.className.replace('bpm-', ''), ...uwagi.map((u) => u.textContent)];
  });
}
const ostatni = (punkty) => skumulowana(punkty).at(-1);
const podanie = (drug) => (dateISO, dosePerKg, cycleDays = 1, indication = 'oi', pola = {}) => ({ id: `${dateISO}-${drug}-${dosePerKg}`, type: 'continue', dateISO,
  ageYears: 9, ageMonths: 0, weight: 20, indication, drug, dosePerKg, cycleDays, ...pola });
const pam = podanie('pamifos'), zol = podanie('zomikos');
const NIEPELNA = 'suma niepełna: podanie bez daty, dawki lub preparatu';
const ZWYKLA = 'powyżej zwykłej pełnej dawki rocznej; maks. 12';

describe('dawka roczna bisfosfonianów: każdy lek osobno', () => {
  it('zoledronian po pamidronianie ma własną sumę i limit, a drugi lek jest w dopisku', () => {
    expect(ostatni([pam('2026-01-10', 1, 3), pam('2026-05-10', 1, 3), zol('2026-09-10', 0.05)]))
      .toEqual(['0,05 mg/kg ✓ ≤0,1', 'good', 'w ciągu 365 dni także pamidronian 6 mg/kg']);
  });
  it('zoledronian nie podnosi sumy pamidronianu ponad 12', () => {
    expect(ostatni([pam('2026-01-10', 1, 3), pam('2026-04-10', 1, 3), pam('2026-07-10', 1, 3), zol('2026-08-10', 0.05), pam('2026-10-10', 1, 3)]))
      .toEqual(['12 mg/kg ⚠ >9', 'warn', ZWYKLA, 'w ciągu 365 dni także zoledronian 0,05 mg/kg']);
  });
  it('drugi lek bez dawki lub daty: jego suma w dopisku jest niepełna, a własna suma wiersza bez zmian', () => {
    const wlasna = ['0,05 mg/kg ✓ ≤0,1', 'good'];
    expect(ostatni([pam('2026-01-10', 1, 3), pam('2026-05-10', null, 3), zol('2026-09-10', 0.05)])).toEqual([...wlasna, 'w ciągu 365 dni także pamidronian 3 mg/kg (suma niepełna)']);
    expect(ostatni([pam('2026-05-10', null, 3), zol('2026-09-10', 0.05)])).toEqual([...wlasna, 'pamidronian: podanie bez daty lub dawki']);
  });
  it('nieznany klucz leku to brak leku, a nie drugi lek', () => {
    expect(ostatni([podanie('Pamifos')('2026-01-10', 3, 3), pam('2026-05-10', 3, 3)])).toEqual(['9 mg/kg', '', NIEPELNA]);
  });
  it('późniejsze podanie nie wchodzi do wcześniejszego wiersza', () => {
    expect(skumulowana([pam('2026-01-10', 1, 3), pam('2026-05-10', 1, 3)]).map(([tekst]) => tekst)).toEqual(['3 mg/kg ✓ ≤9', '6 mg/kg ✓ ≤9']);
  });
  it('drugi lek sprzed ponad roku nie jest wspominany', () => {
    expect(ostatni([pam('2025-01-10', 1, 3), zol('2026-09-10', 0.05)])).toEqual(['0,05 mg/kg ✓ ≤0,1', 'good']);
  });
});

describe('dawka roczna bisfosfonianów: limity', () => {
  it.each([
    ['pamifos', 'oi', 9, 'good'], ['pamifos', 'oi', 9.01, 'warn'], ['pamifos', 'oi', 12, 'warn'], ['pamifos', 'oi', 12.01, 'bad'],
    ['pamifos', 'osteoporoza', 9, 'good'], ['pamifos', 'osteoporoza', 9.01, 'bad'],
    ['pamifos', 'crmo', 11.5, 'good'], ['pamifos', 'crmo', 11.51, 'warn'], ['pamifos', 'crmo', 12, 'warn'], ['pamifos', 'crmo', 12.01, 'bad'],
    ['zomikos', 'oi', 0.1, 'good'], ['zomikos', 'oi', 0.101, 'warn'], ['zomikos', 'oi', 0.125, 'warn'], ['zomikos', 'oi', 0.1251, 'bad'], ['zomikos', 'osteoporoza', 0.1, 'good'], ['zomikos', 'osteoporoza', 0.101, 'warn'], ['zomikos', 'osteoporoza', 0.125, 'warn'], ['zomikos', 'osteoporoza', 0.1251, 'bad'],
    ['zomikos', 'crmo', 0.1, 'good'], ['zomikos', 'crmo', 0.101, 'warn'], ['zomikos', 'crmo', 0.125, 'warn'], ['zomikos', 'crmo', 0.1251, 'bad'],
  ])('%s, %s: %s mg/kg/rok → %s', (lek, wskazanie, suma, kolor) => {
    expect(ostatni([podanie(lek)('2026-05-10', suma, 1, wskazanie)])[1]).toBe(kolor);
  });
  it('próg 11,5 i suma tuż nad progiem nie są zaokrąglane', () => {
    expect(ostatni([pam('2026-05-10', 11.5, 1, 'crmo')])[0]).toBe('11,5 mg/kg ✓ ≤11,5');
    expect(ostatni([pam('2026-05-10', 12, 1, 'crmo')])).toEqual(['12 mg/kg ⚠ >11,5', 'warn', 'zwykle do 11,5; część protokołów dopuszcza 12']);
    expect(ostatni([pam('2026-05-10', 4.01, 3)])[0]).toBe('12,03 mg/kg ⚠ >12');
    expect(ostatni([pam('2026-05-10', 3.001, 3)])[0]).toBe('9,003 mg/kg ⚠ >9');
    expect(ostatni([pam('2026-05-10', 4.001, 3)])[0]).toBe('12,003 mg/kg ⚠ >12');
    expect(ostatni([pam('2026-05-10', 4.50002, 2, 'osteoporoza')])[0]).toBe('9,00004 mg/kg ⚠ >9');
    expect(ostatni(['01', '03', '05'].map((m) => zol(`2026-${m}-10`, 0.03334)))).toEqual(['0,10002 mg/kg ⚠ >0,1', 'warn', 'powyżej zwykłej pełnej dawki rocznej']);
  });
  it('suma ułamków równa limitowi nie jest przekroczeniem', () => {
    expect(ostatni(Array.from({ length: 10 }, (_, i) => pam(`2026-05-${10 + i}`, 0.9, 1, 'osteoporoza')))).toEqual(['9 mg/kg ✓ ≤9', 'good']);
  });
  it('punkt bez liczby dni liczy się jako 1 dzień', () => {
    expect(ostatni([pam('2026-05-10', 2, null)])[0]).toBe('2 mg/kg ✓ ≤9');
  });
  it('pierwszy rok CRMO: 0,5 + 1 + 1 i trzy cykle po 3 mg/kg to 11,5', () => {
    expect(ostatni([pam('2026-01-10', 0.5, 1, 'crmo'), pam('2026-01-11', 1, 2, 'crmo'), pam('2026-04-10', 1, 3, 'crmo'), pam('2026-07-10', 1, 3, 'crmo'), pam('2026-10-10', 1, 3, 'crmo')]))
      .toEqual(['11,5 mg/kg ✓ ≤11,5', 'good']);
  });
});

describe('dawka roczna bisfosfonianów: braki', () => {
  it.each([['daty', { dateISO: '' }], ['dawki', { dosePerKg: null }], ['preparatu', { drug: '' }]])('podanie bez %s: suma niepełna, bez „✓”', (_nazwa, brak) => {
    const wiersze = skumulowana([{ ...pam('2026-01-10', 1, 3), ...brak }, pam('2026-04-10', 1, 3), pam('2026-07-10', 1, 3)]);
    expect(wiersze.at(-1)).toEqual(['6 mg/kg', '', NIEPELNA]);
  });
  it('znana część ponad maksimum: czerwone zostaje także przy brakach', () => {
    expect(ostatni([pam('', 1, 3), pam('2026-04-10', 5, 3)])).toEqual(['15 mg/kg ⚠ >12', 'bad', NIEPELNA]);
  });
  it('podanie bez dawki sprzed roku nie psuje sumy', () => {
    expect(ostatni([pam('2025-01-10', null, 3), pam('2026-04-10', 1, 3)])).toEqual(['3 mg/kg ✓ ≤9', 'good']);
  });
  it('sama densytometria, dawka 0 i zakończenie bez dawki to nie podania', () => {
    expect(ostatni([pam('2026-01-10', null, 1, 'oi', { drug: '' }), pam('2026-02-10', 0, 3), pam('', 0, 3), pam('2026-03-10', null, 3, 'oi', { type: 'end' }), pam('2026-04-10', 1, 3)]))
      .toEqual(['3 mg/kg ✓ ≤9', 'good']);
  });
  it('wiersz bez daty albo bez preparatu nie ma sumy i mówi dlaczego', () => {
    expect(skumulowana([pam('', 1, 3)])).toEqual([['—', '', 'brak daty']]);
    expect(skumulowana([podanie('')('2026-04-10', 1, 3)])).toEqual([['—', '', 'brak preparatu']]);
  });
});

describe('dawka roczna bisfosfonianów: granica roku', () => {
  const trzeci = (data) => ostatni([zol('2026-01-10', 0.05), zol('2026-07-10', 0.05), zol(data, 0.05)]);
  it('trzeci wlew 2 dni przed rokiem: żółte z datą, a nie czerwone', () => {
    expect(trzeci('2027-01-08')).toEqual(['0,15 mg/kg ⚠ >0,125', 'warn', 'tylko z podaniem z 10.01.2026 (sprzed 363 dni); bez niego 0,1 mg/kg']);
  });
  it('14 dni przed rokiem jeszcze żółte, 15 dni już czerwone, po roku zielone', () => {
    expect(trzeci('2026-12-27').slice(0, 2)).toEqual(['0,15 mg/kg ⚠ >0,125', 'warn']);
    expect(trzeci('2026-12-26')).toEqual(['0,15 mg/kg ⚠ >0,125', 'bad']);
    expect(trzeci('2027-01-10')).toEqual(['0,1 mg/kg ✓ ≤0,1', 'good']);
  });
  it('dwa podania z pierwszego cyklu: dopisek w liczbie mnogiej', () => {
    const cykl = (data) => pam(data, 1, 3, 'crmo');
    expect(ostatni([pam('2026-01-10', 0.5, 1, 'crmo'), pam('2026-01-11', 1, 2, 'crmo'), cykl('2026-04-10'), cykl('2026-07-10'), cykl('2026-10-10'), cykl('2027-01-07')]))
      .toEqual(['14,5 mg/kg ⚠ >12', 'warn', 'tylko z podaniami z 10.01.2026 (sprzed 362 dni) i 11.01.2026 (sprzed 361 dni); bez nich 12 mg/kg']);
  });
  it('trzy podania w dopisku: przecinek i „i” przed ostatnim', () => {
    expect(ostatni([pam('2026-01-10', 1), pam('2026-01-11', 1), pam('2026-01-12', 1), pam('2026-04-10', 1, 3), pam('2026-07-10', 1, 3), pam('2026-10-10', 1, 3), pam('2027-01-08', 1, 3)])[2])
      .toBe('tylko z podaniami z 10.01.2026 (sprzed 363 dni), 11.01.2026 (sprzed 362 dni) i 12.01.2026 (sprzed 361 dni); bez nich 12 mg/kg');
  });
  it('gdy maksimum przekracza też suma bez najstarszego podania albo suma jest niepełna, zostaje czerwone', () => {
    expect(ostatni([zol('2026-01-10', 0.05), zol('2026-07-10', 0.1), zol('2027-01-08', 0.05)])[1]).toBe('bad');
    expect(ostatni([zol('', 0.05), zol('2026-01-10', 0.05), zol('2026-07-10', 0.05), zol('2027-01-08', 0.05)])[1]).toBe('bad');
  });
  describe('zmiana czasu', () => {
    const strefa = process.env.TZ; afterEach(() => { if (strefa === undefined) delete process.env.TZ; else process.env.TZ = strefa; });
    it('365 dni od 30.03.2025 to rok także wtedy, gdy zmienia się czas', () => {
      process.env.TZ = 'Europe/Warsaw';
      expect(ostatni([pam('2025-03-30', 3, 3), pam('2026-03-30', 1, 3)])).toEqual(['3 mg/kg ✓ ≤9', 'good']);
    });
  });
});

describe('źródła kalkulatora bisfosfonianów', () => {
  const kalkulator = fs.readFileSync(new URL('../../bisphos_therapy.js', import.meta.url), 'utf8');
  it('Miettunen 2009 i Ward 2020 mają właściwe odnośniki', () => {
    expect(kalkulator).toContain('19138427/",title:"Miettunen P.');
    expect(kalkulator).not.toContain('19925649');
    expect(kalkulator).toContain('https://doi.org/10.3389/fendo.2020.00576",title:"Ward LM.');
    expect(kalkulator).not.toMatch(/konsensus(u dla osteoporozy|: pamidronian| GIO)/);
  });
});
