import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

// P-BISFO-PUSTE-POLA (docs/clinical/ALGORITHMS.md): monitor bisfosfonianów w DocPro czytał puste pole punktu (null) jak
// zero, bo isFinite(null) jest prawdą: „null min”, „null/10”, zielone „+2,4” bez drugiego badania. Wartość z minusem
// typograficznym („−2,4”, tak jak w podpowiedzi pola) przepadała po cichu. Test uruchamia cały plik monitora na
// zastępczej stronie. Dane fikcyjne.
const PLIK = new URL('../../bisphos_therapy_monitor.js', import.meta.url);
const STRONA = fs.readFileSync(new URL('../../docpro.html', import.meta.url), 'utf8');
const LICZBOWE = ['Age', 'AgeMonths', 'Weight', 'Dose', 'CycleDays', 'Infusion', 'LsZ', 'TblhZ', 'Fractures', 'HeightSds', 'Vas'];

function monitor(punkty = []) {
  const element = () => ({
    children: [], style: {}, className: '', textContent: '', value: '', listeners: {},
    get firstChild() { return this.children[0] || null; },
    appendChild(dziecko) { this.children.push(dziecko); return dziecko; },
    removeChild(dziecko) { this.children.splice(this.children.indexOf(dziecko), 1); },
    setAttribute() {}, addEventListener(typ, fn) { this.listeners[typ] = fn; },
  });
  const strona = new Map([...STRONA.matchAll(/id="(bisphos[A-Za-z]+)"/g)].map(([, id]) => [id, element()]));
  const window = { alert: vi.fn(), confirm: vi.fn(() => true), addEventListener() {}, bisphosTherapyPoints: [], vildaOnReady: (_n, fn) => fn() };
  const document = { getElementById: (id) => strona.get(id) || null, createElement: element, addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(PLIK, 'utf8'), { window, document, console, setTimeout: () => 0 });
  window.bisphosTherapyMonitorSetPoints(punkty);
  const wiersze = (id) => strona.get(id).children.map((wiersz) => wiersz.children);
  return {
    window,
    pole: (nazwa) => strona.get(`bisphosMon${nazwa}`),
    wpisz(wartosci) { for (const [nazwa, wartosc] of Object.entries(wartosci)) strona.get(`bisphosMon${nazwa}`).value = wartosc; },
    terapia: () => wiersze('bisphosTherapyTbody').map((komorki) => komorki.map((k) => k.textContent)),
    kosci: () => wiersze('bisphosBoneTbody').map((komorki) => komorki.slice(1).map((k) => k.textContent)),
    zmiana: () => wiersze('bisphosBoneTbody').map((komorki) => [komorki[3].textContent, komorki[3].className]),
    brakKosci: () => strona.get('bisphosBoneEmpty').style.display === '',
  };
}

const punkt = (dateISO, pola = {}) => ({ id: dateISO, type: 'continue', dateISO, ageYears: 9, ageMonths: 0, weight: 24, indication: 'oi', drug: 'pamifos',
  dosePerKg: 1, cycleDays: 3, infusionMin: null, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null, ...pola });

describe('monitor bisfosfonianów: puste pola punktu', () => {
  it('pusty wlew to „—”, a wpisane 0 i 180 zostają', () => {
    const m = monitor([punkt('2026-01-10'), punkt('2026-02-10', { infusionMin: 180 }), punkt('2026-03-10', { infusionMin: 0 })]);
    expect(m.terapia().map((w) => w[6])).toEqual(['—', '180 min', '0 min']);
  });

  it('punkt bez dawki i bez masy nie pokazuje dawki', () => {
    const m = monitor([punkt('2026-01-10', { dosePerKg: null }), punkt('2026-02-10', { weight: null })]);
    expect(m.terapia().map((w) => w[5])).toEqual(['—', '1 mg/kg (3 dni)']);
  });

  it('punkt bez parametrów kostnych nie trafia do trendu', () => {
    const m = monitor([punkt('2026-01-10')]);
    expect(m.kosci()).toEqual([]);
    expect(m.brakKosci()).toBe(true);
  });

  it('brak drugiego badania nie jest poprawą: bez „+2,4” na zielono, bez „null” i „null/10”', () => {
    const m = monitor([punkt('2026-01-10', { lsZ: -2.4 }), punkt('2026-07-10', { fractures: 0 }), punkt('2027-01-10', { vas: 3 })]);
    expect(m.zmiana()).toEqual([['0', ''], ['—', ''], ['—', '']]);
    expect(m.kosci()).toEqual([
      ['−2,4', '—', '0', '—', '—', '—'], ['—', '—', '—', '0', '—', '—'], ['—', '—', '—', '—', '—', '3/10'],
    ]);
  });

  it('gdy pierwszy punkt nie ma LS Z, zmiana liczy się od pierwszego badania', () => {
    const m = monitor([punkt('2026-01-10', { vas: 6 }), punkt('2026-07-10', { lsZ: -2.4 }), punkt('2027-01-10', { lsZ: -1.9 }), punkt('2027-07-10', { lsZ: -2.7 })]);
    expect(m.zmiana()).toEqual([['—', ''], ['0', ''], ['+0,5', 'bpm-good'], ['−0,3', 'bpm-bad']]);
    expect(STRONA).toContain('<th>Δ LS Z od 1. badania</th>');
  });

  it('Z-score 0 jest wynikiem, nie brakiem', () => {
    const m = monitor([punkt('2026-01-10', { lsZ: 0, tblhZ: 0 }), punkt('2026-07-10', { lsZ: -0.5 })]);
    expect(m.kosci().map((w) => w.slice(0, 3))).toEqual([['0,0', '0,0', '0'], ['−0,5', '—', '−0,5']]);
  });
});

describe('monitor bisfosfonianów: odczyt pól', () => {
  it('kolor zmiany zgadza się z pokazaną liczbą: „0,0” nie jest ani poprawą, ani pogorszeniem', () => {
    const m = monitor([punkt('2026-01-10', { lsZ: -2.4 }), punkt('2026-07-10', { lsZ: -2.44 }), punkt('2027-01-10', { lsZ: -2.36 }), punkt('2027-07-10', { lsZ: -2.3 })]);
    expect(m.zmiana()).toEqual([['0', ''], ['0,0', ''], ['0,0', ''], ['+0,1', 'bpm-good']]);
  });

  const podstawa = { Date: '2026-05-10', Age: '9', Weight: '24', Drug: 'pamifos', Dose: '1,0' };

  it.each([['−2,4', -2.4], ['–2,4', -2.4], ['-2.4', -2.4], ['− 2,4', -2.4], [' -2,4 ', -2.4], ['2,4', 2.4], ['0', 0]])('LS Z „%s” → %s', (wpis, wynik) => {
    const m = monitor();
    m.wpisz({ ...podstawa, LsZ: wpis, TblhZ: wpis, HeightSds: wpis });
    m.window.bisphosAddTherapyPoint('continue');
    expect(m.window.alert).not.toHaveBeenCalled();
    expect(m.window.bisphosTherapyPoints.map((p) => [p.lsZ, p.tblhZ, p.heightSds])).toEqual([[wynik, wynik, wynik]]);
    expect(m.pole('LsZ').value).toBe('');
  });

  it('puste pola nieobowiązkowe zapisują się jako brak', () => {
    const m = monitor();
    m.wpisz(podstawa);
    m.window.bisphosAddTherapyPoint('continue');
    expect(m.window.bisphosTherapyPoints[0]).toMatchObject({ infusionMin: null, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null });
  });

  it.each(LICZBOWE)('nieczytelny wpis w polu %s: punkt nie powstaje, a wpis zostaje', (nazwa) => {
    const m = monitor();
    m.wpisz({ ...podstawa, [nazwa]: 'abc' });
    m.window.bisphosAddTherapyPoint('continue');
    expect(m.window.alert).toHaveBeenCalledTimes(1);
    expect(m.window.alert.mock.calls[0][0]).toMatch(/^Nie rozpoznaję liczby w polu .+: „abc”\. Popraw wpis albo wyczyść pole, aby dodać punkt\.$/);
    expect(m.window.bisphosTherapyPoints).toEqual([]);
    expect([m.pole(nazwa).value, m.pole('Date').value]).toEqual(['abc', '2026-05-10']);
  });

  it.each([['LsZ', '−2, 4'], ['LsZ', '-2 ,4'], ['LsZ', '2,4-'], ['LsZ', '-2..4'], ['Weight', '1 8,5'], ['Weight', '18. 5'], ['Dose', '0 ,5'], ['Dose', '1/2'],
    ['Infusion', '3 h'], ['Infusion', '1:30'], ['Age', '9 6/12'], ['Vas', '5/10'],
    ['Vas', '−3'], ['Fractures', '-1'], ['Infusion', '–180'], ['Dose', '-1'], ['AgeMonths', '−6'], ['Weight', '-24']])('%s „%s”: nie zapisuje się po cichu inna liczba', (nazwa, wpis) => {
    const m = monitor();
    m.wpisz({ ...podstawa, [nazwa]: wpis });
    m.window.bisphosAddTherapyPoint('continue');
    expect(m.window.alert.mock.calls.map(([tresc]) => tresc)).toEqual([expect.stringContaining(`„${wpis}”`)]);
    expect(m.window.bisphosTherapyPoints).toEqual([]);
    expect(m.pole(nazwa).value).toBe(wpis);
  });

  it('pola, w których wpisuje się liczby ujemne, mają klawiaturę z minusem', () => {
    for (const nazwa of ['LsZ', 'TblhZ', 'HeightSds']) expect(STRONA).toContain(`id="bisphosMon${nazwa}" inputmode="text"`);
  });
});
