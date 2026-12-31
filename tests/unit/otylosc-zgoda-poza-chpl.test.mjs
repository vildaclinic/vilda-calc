import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-ZGODA-CHPL (docs/clinical/ALGORITHMS.md; plan docs/OTYLOSC_DO_KARTY_PLAN.md, Z35): zgoda lekarza na lek poza
// ChPL trwa, dopóki ten preparat jest wybrany. Zmiana pacjenta czyści listy, więc przy następnym aplikacja pyta od nowa.
// Test uruchamia cały produkcyjny obesity_therapy.js z jego funkcją startową na lekkiej atrapie strony.
// Dane wyłącznie FIKCYJNE.

const ZRODLO = fs.readFileSync(new URL('../../obesity_therapy.js', import.meta.url), 'utf8');
const POLA = ['age', 'weight', 'height'];
const ELEMENTY = ['obesityButtonWrapper', 'toggleObesityTherapy', 'obesityCard', 'obesityEligibilityBox', 'obesityResult',
  'obesityCopyRec', 'obesityShowDosing', 'obesityDoseSection', 'obesityDoseContent', 'obesityInfoSection', 'obesityInfoList',
  'obesityShowSources', 'obesitySourcesSection', 'obesitySourcesList', 'obesityActionsRow', 'obesityShowExtras'];

function strona() {
  const doc = atrapaDokumentu();
  const zwykly = doc.createElement;
  doc.createElement = (tag) => Object.assign(zwykly(tag), { style: {}, dataset: {}, value: '' });
  const dodaj = (tag, id) => doc.body.appendChild(Object.assign(doc.createElement(tag), { id }));
  POLA.forEach((id) => dodaj('input', id));
  ELEMENTY.forEach((id) => dodaj('div', id));
  ['obesitySubstance', 'obesityBrand'].forEach((id) => dodaj('select', id));

  const odpowiedzi = [];
  const pytania = [];
  const okno = {
    vildaOnReady: (_nazwa, start) => start(),
    addEventListener() {},
    confirm(tekst) { pytania.push(tekst); return odpowiedzi.shift() ?? false; },
  };
  loadBrowserScript('obesity_response_criteria.js', okno);
  loadBrowserScript('vilda_otylosc_leki_dane.js', okno);
  new Function('window', 'document', 'navigator', 'setInterval', 'setTimeout', ZRODLO)(okno, doc, {}, () => 0, () => 0);

  const el = (id) => doc.getElementById(id);
  const ustaw = (id, wartosc) => { el(id).value = wartosc; el(id).dispatch('input'); el(id).dispatch('change'); };
  return {
    pytania,
    ustaw,
    dane: (wiek, masa, wzrost) => [wiek, masa, wzrost].forEach((v, i) => ustaw(POLA[i], v)),
    // Tak jak reset kart przy zmianie pacjenta (docpro_state_persist.js, Tr): puste pola ze zdarzeniami input i change.
    wyczysc: () => ['obesitySubstance', 'obesityBrand', ...POLA].forEach((id) => ustaw(id, '')),
    wybierz(substancja, preparat, zgoda) {
      if (zgoda !== undefined) odpowiedzi.push(zgoda);
      el('obesitySubstance').value = substancja; el('obesitySubstance').dispatch('change');
      el('obesityBrand').value = preparat; el('obesityBrand').dispatch('change');
    },
    wynik: () => el('obesityResult').textContent,
    uwagi: () => el('obesityEligibilityBox').textContent.replaceAll('&lt;', '<'),
    kopia: () => el('obesityCopyRec').dataset.copyText,
  };
}
const ZALECENIA = 'Zalecenia dla pacjenta – Wegovy (semaglutyd)';
const ODMOWA = 'Wybór poza ChPL dla tego wieku — zalecenia nie zostały wygenerowane.';

describe('zgoda na lek poza ChPL — „Zalecenia” leczenia otyłości', () => {
  it('następny pacjent poza wskazaniem dostaje pytanie, choć lek jest ten sam', () => {
    const s = strona();
    s.dane('10', '65', '145');
    s.wybierz('semaglutide', 'wegovy', true);
    expect(s.pytania).toHaveLength(1);
    expect(s.wynik()).toContain(ZALECENIA);

    s.wyczysc();
    s.dane('9', '58', '138');
    s.wybierz('semaglutide', 'wegovy', false);
    expect(s.pytania).toHaveLength(2);
    expect(s.pytania[1]).toContain('Wiek pacjenta (9 l.) jest poza wskazaniem rejestracyjnym ChPL');
    // Odmowa: bez zaleceń i bez tekstu do skopiowania.
    expect(s.wynik()).toContain(ODMOWA);
    expect(s.wynik()).not.toContain(ZALECENIA);
    expect(s.kopia()).toBe('');

    s.wyczysc();
    s.dane('11', '70', '150');
    s.wybierz('semaglutide', 'wegovy', true);
    expect(s.pytania).toHaveLength(3);
    expect(s.wynik()).toContain(ZALECENIA);
  });

  it('ten sam pacjent: zmiana masy, wzrostu i wieku przy wybranym leku nie pyta ponownie', () => {
    const s = strona();
    s.dane('10', '65', '145');
    s.wybierz('semaglutide', 'wegovy', true);
    s.dane('11', '66', '146');
    expect(s.pytania).toHaveLength(1);
    expect(s.wynik()).toContain(ZALECENIA);
    expect(s.kopia()).toContain('Stosowanie poza wskazaniami rejestracyjnymi ChPL dla wieku pacjenta — decyzja lekarza.');
  });

  it('ten sam pacjent: wyczyszczenie wyboru i ponowny wybór tego leku pyta jeszcze raz', () => {
    const s = strona();
    s.dane('10', '65', '145');
    s.wybierz('semaglutide', 'wegovy', true);
    s.ustaw('obesityBrand', '');
    s.wybierz('semaglutide', 'wegovy', true);
    expect(s.pytania).toHaveLength(2);
    expect(s.wynik()).toContain(ZALECENIA);
  });

  it('lek zgodny z ChPL dla wieku nie pyta', () => {
    const s = strona();
    s.dane('13', '70', '160');
    s.wybierz('semaglutide', 'wegovy');
    expect(s.pytania).toEqual([]);
    expect(s.wynik()).toContain(ZALECENIA);
  });
});

// Progi ChPL i pominięta dawka na tej samej prawdziwej drodze: pola formularza → uwagi i „Zalecenia”
// (dawniej siatka e2e otylosc-zalecenia-siatka).
describe('uwagi wg ChPL z pól formularza: progi masy i BMI', () => {
  it.each([
    ['liraglutide', 'saxenda', '8', '44,9', '150', '<45 kg', true],
    ['liraglutide', 'saxenda', '8', '45', '150', '<45 kg', false],
    ['liraglutide', 'saxenda', '14', '60', '160', '≤60 kg', true],
    ['liraglutide', 'saxenda', '14', '60,1', '160', '≤60 kg', false],
    ['semaglutide', 'wegovy', '14', '60', '160', '≤60 kg', true],
    ['semaglutide', 'wegovy', '14', '60,1', '160', '≤60 kg', false],
    ['semaglutide', 'wegovy', '40', '107,9', '200', 'BMI <27', true],
    ['semaglutide', 'wegovy', '40', '108', '200', 'BMI <27', false],
  ])('%s/%s, %s l., %s kg, %s cm: uwaga „%s” — %s', (substancja, preparat, wiek, masa, wzrost, prog, jest) => {
    const s = strona();
    s.dane(wiek, masa, wzrost);
    s.wybierz(substancja, preparat);
    const uwaga = `Uwaga: ${prog.startsWith('BMI') ? '' : 'masa ciała '}${prog}`;
    expect(s.uwagi().includes(uwaga)).toBe(jest);
  });

  it.each([
    ['liraglutide', 'saxenda', 'gdy przypomnienie nastąpi ≤12 h od zwykłej pory – podać; gdy >12 h – pominąć'],
    ['tirzepatide', 'mounjaro', 'podać jak najszybciej w ciągu 4 dni (96 h) od pominiętej dawki; jeśli minęło >4 dni – pominąć dawkę'],
  ])('%s/%s: pominięta dawka w tekście „Zaleceń” do skopiowania', (substancja, preparat, zdanie) => {
    const s = strona();
    s.dane('40', '120', '200');
    s.wybierz(substancja, preparat);
    expect(s.kopia()).toContain(zdanie);
  });
});
