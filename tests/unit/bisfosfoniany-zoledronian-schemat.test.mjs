import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// P-ZOLEDRONIAN-PIERWSZY-ROK (docs/clinical/ALGORITHMS.md): dawka i odstęp do następnego podania w kalkulatorze DocPro
// oraz ta sama kolejność podań w monitorze. Test uruchamia całe pliki na zastępczej stronie; dane fikcyjne.
const plik = (nazwa) => fs.readFileSync(new URL(`../../${nazwa}`, import.meta.url), 'utf8');
const STRONA = plik('docpro.html');

function element(id) {
  const zdarzenia = {};
  return { id, value: '', style: {}, children: [], textContent: '', className: '', hidden: false, disabled: false, html: '',
    classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, options: {},
    get firstChild() { return this.children[0] || null; },
    appendChild(dziecko) { this.children.push(dziecko); return dziecko; },
    removeChild(dziecko) { this.children.splice(this.children.indexOf(dziecko), 1); },
    querySelector(selektor) { return this.options[/value="(\w+)"/.exec(selektor)?.[1]] || null; },
    addEventListener(nazwa, fn) { (zdarzenia[nazwa] ||= []).push(fn); },
    zmien(wartosc) { this.value = wartosc; for (const fn of [...(zdarzenia.change || []), ...(zdarzenia.input || [])]) fn.call(this); } };
}
function kalkulator() {
  const strona = new Map([...STRONA.matchAll(/id="(bisphos[A-Za-z]+|toggleBisphos)"/g)].map(([, id]) => [id, element(id)]));
  for (const id of ['weight', 'age', 'height']) strona.set(id, element(id));
  const numer = strona.get('bisphosDoseNumber');
  const lista = STRONA.slice(STRONA.indexOf('id="bisphosDoseNumber"')).split('</select>')[0];
  for (const [, wartosc, nazwa] of lista.matchAll(/<option value="(\w+)"[^>]*>([^<]+)</g)) numer.options[wartosc] = Object.assign(element(wartosc), { textContent: nazwa });
  numer.value = 'first';
  const window = { VildaHtml: { setTrustedHtml(cel, html) { cel.html = html; return true; } }, vildaOnReady: (_n, fn) => fn() };
  vm.runInNewContext(plik('bisphos_therapy.js'), { window, console, document: { getElementById: (id) => strona.get(id) || null }, requestAnimationFrame() {} });
  const wynik = ({ wskazanie, lek = 'zomikos', wiek, podanie, masa = 20 }) => {
    strona.get('weight').value = String(masa); strona.get('age').value = String(wiek);
    strona.get('bisphosIndication').zmien(wskazanie); strona.get('bisphosDrug').zmien(lek); numer.zmien(podanie);
    return strona.get('bisphosResult').html.replace(/<\/?[a-z][^>]*>/g, ' ').replace(/\s+/g, ' ');
  };
  return { wynik, numer, strona };
}
const schemat = (dane) => {
  const tekst = kalkulator().wynik(dane);
  const mg = Number(/Zalecana dawka: ([\d,]+) mg/.exec(tekst)[1].replace(',', '.'));
  const [, odstep] = /podana za (3 miesiące|6 miesięcy):/.exec(tekst);
  return [String(Number((mg / 20).toFixed(4))).replace('.', ','), parseInt(odstep, 10)];
};

describe('zoledronian: dawka i odstęp do następnego podania', () => {
  it.each([
    ['OI do 2 lat', 'oi', 1.5, ['0,0125', 3], ['0,025', 3]],
    ['OI 2 lata', 'oi', 2, ['0,0125', 6], ['0,05', 6]],
    ['OI 4,9 roku', 'oi', 4.9, ['0,0125', 6], ['0,05', 6]],
    ['OI od 5 lat', 'oi', 5, ['0,025', 6], ['0,05', 6]],
    ['osteoporoza do 2 lat', 'osteoporoza', 1.5, ['0,0125', 3], ['0,025', 3]],
    ['osteoporoza od 2 lat', 'osteoporoza', 2, ['0,025', 6], ['0,05', 6]],
    ['osteoporoza od 5 lat', 'osteoporoza', 9, ['0,025', 6], ['0,05', 6]],
    ['CRMO', 'crmo', 9, ['0,0125', 3], ['0,05', 6]],
  ])('%s', (_nazwa, wskazanie, wiek, pierwsza, kolejna) => {
    expect(schemat({ wskazanie, wiek, podanie: 'first' })).toEqual(pierwsza);
    expect(schemat({ wskazanie, wiek, podanie: 'subsequent' })).toEqual(kolejna);
    expect(schemat({ wskazanie, wiek, podanie: 'maintenance' })).toEqual(['0,025', 6]);
  });
  it('CRMO: druga dawka 0,025 i następna po 3 miesiącach', () => {
    expect(schemat({ wskazanie: 'crmo', wiek: 9, podanie: 'second' })).toEqual(['0,025', 3]);
  });
  it('0,1 mg/kg/rok to zwykła dawka, nie sztywne maksimum; pamidronian bez zmian', () => {
    const { wynik } = kalkulator();
    for (const wskazanie of ['oi', 'osteoporoza', 'crmo']) for (const wiek of [1.5, 3, 9]) {
      const tekst = wynik({ wskazanie, wiek, podanie: 'first' });
      expect(tekst).toContain('Zwykła pełna dawka roczna: 0,10 mg/kg/rok; część wytycznych traktuje ją jako maksimum.');
      expect(tekst).not.toMatch(/Maksymalna dawka roczna|nie przekraczaj 0,1/);
    }
    expect(wynik({ wskazanie: 'oi', wiek: 9, lek: 'pamifos', podanie: 'first' })).toContain('Maksymalna dawka roczna: 12,00 mg/kg/rok.');
  });
});

describe('jeden wlew i opis schematu', () => {
  const mg = (dane) => /Zalecana dawka: ([\d,]+) mg/.exec(kalkulator().wynik(dane))[1];
  it.each([['oi', 3, '2,000'], ['oi', 9, '4,000'], ['osteoporoza', 3, '2,000'], ['osteoporoza', 9, '4,000'], ['crmo', 3, '2,000'], ['crmo', 9, '4,000']])('%s, wiek %s: najwyżej %s mg', (wskazanie, wiek, dawka) => {
    expect(mg({ wskazanie, wiek, podanie: 'subsequent', masa: 100 })).toBe(dawka);
  });
  it('pamidronian bez zmian: OI i CRMO 0,5, potem 1 mg/kg, najwyżej 60 mg', () => {
    for (const wskazanie of ['oi', 'crmo']) expect(['first', 'subsequent'].map((podanie) => mg({ wskazanie, wiek: 9, lek: 'pamifos', podanie }))).toEqual(['10,000', '20,000']);
    expect(mg({ wskazanie: 'oi', wiek: 9, lek: 'pamifos', podanie: 'subsequent', masa: 100 })).toBe('60,000');
  });
  it.each([
    ['oi', 1.5, '<2 lat: następne dawki 0,025 mg/kg co 3 miesiące; 2–5 lat: druga dawka po 6 miesiącach i kolejne co 6 miesięcy po 0,05 mg/kg'],
    ['oi', 9, 'pierwsza dawka 0,025 mg/kg; druga dawka po 6 miesiącach i kolejne co 6 miesięcy po 0,05 mg/kg'],
    ['osteoporoza', 1.5, 'pierwsza dawka 0,0125 mg/kg, następne 0,025 mg/kg co 3 miesiące'],
    ['osteoporoza', 9, 'druga dawka po 6 miesiącach i kolejne co 6 miesięcy po 0,05 mg/kg'],
    ['crmo', 9, 'pierwsza dawka 0,0125 mg/kg; druga, po 3 miesiącach, 0,025 mg/kg; trzecia, 6 miesięcy od początku leczenia, i kolejne co 6 miesięcy po 0,05 mg/kg'],
  ])('opis %s, wiek %s', (wskazanie, wiek, opis) => { expect(kalkulator().wynik({ wskazanie, wiek, podanie: 'first' })).toContain(opis); });
});

describe('granica 2 lat i brak wieku', () => {
  const UWAGA = 'Uwaga: jeśli pierwszą dawkę podano przed 2. rokiem życia, druga po 3 miesiącach to nadal 0,025 mg/kg (0,300 mg).';
  const wynik = (dane) => kalkulator().wynik({ masa: 12, ...dane });
  it.each(['oi', 'osteoporoza'])('%s: uwaga przy kolejnej dawce w 3. roku życia', (wskazanie) => {
    for (const wiek of [2, 2.9]) expect(wynik({ wskazanie, wiek, podanie: 'subsequent' })).toContain(`Zalecana dawka: 0,600 mg . ${UWAGA}`);
    for (const [wiek, podanie] of [[1.9, 'subsequent'], [3, 'subsequent'], [2, 'first'], [2, 'maintenance']]) expect(wynik({ wskazanie, wiek, podanie })).not.toContain('jeśli pierwszą dawkę podano');
  });
  it('CRMO i pamidronian nie mają tej uwagi', () => {
    expect(wynik({ wskazanie: 'crmo', wiek: 2, podanie: 'subsequent' })).not.toContain('jeśli pierwszą dawkę podano');
    expect(wynik({ wskazanie: 'oi', wiek: 2, lek: 'pamifos', podanie: 'subsequent' })).not.toContain('jeśli pierwszą dawkę podano');
  });
  it.each(['oi', 'osteoporoza', 'crmo'])('zoledronian, %s bez wieku: prośba o wiek zamiast dawki', (wskazanie) => {
    const tekst = wynik({ wskazanie, wiek: '', podanie: 'first' });
    expect(tekst).toContain('Podaj wiek dziecka');
    expect(tekst).not.toContain('Zalecana dawka');
  });
  it('pamidronian w osteoporozie nadal nie wymaga wieku', () => {
    expect(wynik({ wskazanie: 'osteoporoza', wiek: '', lek: 'pamifos', podanie: 'first' })).toContain('Zalecana dawka: 12,000 mg');
  });
});

describe('wybór „Druga dawka”', () => {
  it('jest ukryta, zanim skrypt się uruchomi', () => { expect(STRONA).toContain('<option value="second" hidden disabled>Druga dawka</option>'); });
  it('jest tylko dla zoledronianu w CRMO, a „Kolejna” nazywa się tam „Trzecia i kolejna”', () => {
    const { wynik, numer } = kalkulator();
    const stan = () => [numer.options.second.hidden, numer.options.subsequent.textContent];
    expect(stan()).toEqual([true, 'Kolejna dawka']);
    wynik({ wskazanie: 'crmo', wiek: 9, podanie: 'second' });
    expect(stan()).toEqual([false, 'Trzecia i kolejna dawka']);
    expect(numer.value).toBe('second');
  });
  it.each([['wskazania', 'bisphosIndication', 'oi'], ['leku', 'bisphosDrug', 'pamifos']])('po zmianie %s wraca do „Kolejna dawka”', (_nazwa, pole, wartosc) => {
    const { wynik, numer, strona } = kalkulator();
    wynik({ wskazanie: 'crmo', wiek: 9, podanie: 'second' });
    strona.get(pole).zmien(wartosc);
    expect([numer.value, numer.options.second.disabled, numer.options.subsequent.textContent]).toEqual(['subsequent', true, 'Kolejna dawka']);
  });
});

describe('schemat z kalkulatora w monitorze: nigdy czerwony', () => {
  function kolory(wskazanie, podania) {
    const strona = new Map([...STRONA.matchAll(/id="(bisphos[A-Za-z]+)"/g)].map(([, id]) => [id, element(id)]));
    const window = { alert() {}, addEventListener() {}, vildaOnReady: (_n, fn) => fn() };
    vm.runInNewContext(plik('bisphos_therapy_monitor.js'), { window, console, setTimeout: () => 0,
      document: { getElementById: (id) => strona.get(id) || null, createElement: element, addEventListener() {}, dispatchEvent() {} } });
    window.bisphosTherapyMonitorSetPoints(podania.map(([dateISO, dosePerKg], i) => ({ id: String(i), type: 'continue', dateISO, ageYears: 9, ageMonths: 0,
      weight: 20, indication: wskazanie, drug: 'zomikos', dosePerKg, cycleDays: 1 })));
    return strona.get('bisphosTherapyTbody').children.map(({ children }) => children[7].children.map((e, i) => i ? e.textContent : e.className.replace('bpm-', '')).join(' | '));
  }
  it.each([
    ['OI i osteoporoza', 'oi', [['2026-01-10', 0.025], ['2026-07-10', 0.05], ['2027-01-10', 0.05], ['2027-07-10', 0.05]], ['good', 'good', 'good', 'good']],
    ['do 2 lat', 'oi', [['2026-01-10', 0.0125], ['2026-04-10', 0.025], ['2026-07-10', 0.025], ['2026-10-10', 0.025], ['2027-01-10', 0.025], ['2027-04-10', 0.025]], ['good', 'good', 'good', 'good', 'good', 'good']],
    ['CRMO', 'crmo', [['2026-01-10', 0.0125], ['2026-04-10', 0.025], ['2026-07-10', 0.05], ['2027-01-10', 0.05], ['2027-07-10', 0.05]], ['good', 'good', 'good', 'warn | powyżej zwykłej pełnej dawki rocznej; w schemacie CRMO do 0,125 w pierwszym roku', 'good']],
  ])('%s', (_nazwa, wskazanie, podania, oczekiwane) => { expect(kolory(wskazanie, podania)).toEqual(oczekiwane); });
});

describe('źródła zoledronianu', () => {
  it('praca o niemowlętach z OI ma właściwych autorów', () => {
    const kod = plik('bisphos_therapy.js');
    expect(kod).toContain('PMC10424114/",title:"Kumar A');
    expect(kod).not.toContain('Trejo');
  });
});
