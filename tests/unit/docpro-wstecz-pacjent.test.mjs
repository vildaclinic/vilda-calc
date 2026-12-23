import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// P-DOCPRO-WSTECZ — przeglądarka nie odtwarza pól kart DocPro po „Wstecz” i F5; odtwarza je tylko aplikacja, dla pacjenta,
// którego dotyczą. Prawdziwe docpro.html, gh_therapy_monitor.js i antibiotic_therapy.js (funkcje wycięte po nazwie).
// Przepływ w przeglądarce: tests/e2e/docpro-wstecz-pacjent.spec.mjs i -mobile. Dane wyłącznie FIKCYJNE.

const czytaj = plik => fs.readFileSync(new URL(`../../${plik}`, import.meta.url), 'utf8');
const strona = czytaj('docpro.html').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
const antybiotyk = czytaj('antibiotic_therapy.js');
const autocomplete = znacznik => /\sautocomplete="([^"]*)"/.exec(znacznik)?.[1] ?? null;

describe('pola kart nie są odtwarzane przez przeglądarkę', () => {
  const od = strona.indexOf('<form id="calcForm"');
  const formularz = strona.slice(od, strona.indexOf('</form>', od));

  it('formularz DocPro ma autocomplete="off" i zawiera wszystkie karty modułów', () => {
    expect(autocomplete(formularz.slice(0, formularz.indexOf('>') + 1))).toBe('off');
    for (const karta of ['fluCard', 'obesityCard', 'hypertensionCard', 'thyroidCancerKidsCard', 'bisphosCard', 'sgaBirthCard']) {
      expect(formularz, karta).toContain(`id="${karta}"`);
    }
  });

  it('żadne pole formularza nie włącza odtwarzania z powrotem (poza datą urodzenia, którą aplikacja ustawia z rekordu)', () => {
    const pola = formularz.match(/<(?:input|select|textarea)\b[^>]*>/g);
    expect(pola.length).toBeGreaterThan(90);
    const wlaczone = pola.filter(p => ![null, 'off'].includes(autocomplete(p))).map(p => /\sid="([^"]*)"/.exec(p)?.[1]);
    expect(wlaczone).toEqual(['dobInput']);
  });

  it('formularze edycji i punktu wstecznego monitora GH, które stoją poza formularzem, mają własne autocomplete="off"', () => {
    const pola = czytaj('gh_therapy_monitor.js').match(/<(?:input|select|textarea)\b[^>]*\sid="gh(?:Edit|Retro)\w*"[^>]*>/g);
    expect(pola.length).toBe(20);
    expect(pola.filter(p => autocomplete(p) !== 'off')).toEqual([]);
  });
});

/** Funkcja o podanej nazwie z prawdziwego pliku, razem z ciałem. */
function wytnij(nazwa) {
  const od = antybiotyk.indexOf(`function ${nazwa}(`);
  expect(od, nazwa).toBeGreaterThanOrEqual(0);
  let glebokosc = 0;
  for (let i = antybiotyk.indexOf('{', od); i < antybiotyk.length; i += 1) {
    if (antybiotyk[i] === '{') glebokosc += 1;
    else if (antybiotyk[i] === '}' && (glebokosc -= 1) === 0) return antybiotyk.slice(od, i + 1);
  }
  throw new Error(`brak końca funkcji ${nazwa}`);
}

/**
 * Prawdziwe nasłuchy karty antybiotyku, prawdziwy odczyt i odtworzenie jej stanu. Atrapami są pola i przeliczenia, które —
 * jak w karcie — ustawiają pierwszy lek z listy, pierwszą postać i domyślną dawkę.
 */
function karta({ leki = ['Lek pierwszy', 'Lek wybrany'], lekiPoWieku = leki, okno = {} } = {}) {
  const pola = {};
  const pole = (id, value = '', options = []) => {
    const nasluchy = {};
    pola[id] = {
      id, value, style: {}, options: options.map(v => ({ value: v })),
      addEventListener: (typ, f) => { (nasluchy[typ] ||= []).push(f); },
      zdarzenie: typ => (nasluchy[typ] || []).forEach(f => f()),
    };
  };
  pole('antibioticTherapyCard');
  pole('abxIndication', 'wskazanie', ['wskazanie']);
  pole('abxDrug', 'Lek wybrany', leki);
  pole('abxForm', 'postać druga', ['postać pierwsza', 'postać druga']);
  for (const [id, v] of [['abxDoseSlider', '40'], ['abxDoseInput', '40'], ['abxDuration', '9'], ['weight', '41'], ['age', '14'], ['ageMonths', '0'], ['sex', 'F']]) pole(id, v);
  const wywolania = [];
  const kontekst = vm.createContext({
    window: okno, console, document: { getElementById: id => pola[id] ?? null },
    logAbxWarn: (opis, blad) => { throw blad; },
    mountCard() {}, updateIndicationAvailability() {}, updateSliderValueLabel() {}, updateSliderUI() {}, updateSchemesButton() {},
    recalc: () => wywolania.push('recalc'),
    enableCustomDose: () => { kontekst.customDoseActive = true; },
    populateDrugs: () => { pola.abxDrug.options = lekiPoWieku.map(value => ({ value })); pola.abxDrug.value = lekiPoWieku[0]; },
    populateForms: () => { pola.abxForm.value = 'postać pierwsza'; },
    updateDoseControls: () => { pola.abxDoseInput.value = '10'; pola.abxDoseSlider.value = '10'; pola.abxDuration.value = '5'; },
    customDoseActive: false, schemesVisible: false, ABX_INDICATIONS: {}, readAntibioticPersistFallback: () => null,
  });
  vm.runInContext(['Aw_zachowajPrzyOdtwarzaniu', 'captureAntibioticPersistState', 'restoreAntibioticPersistState', 'attachEventListeners'].map(wytnij).join('\n'), kontekst);
  vm.runInContext('attachEventListeners()', kontekst);
  return { pola, wywolania, stan: () => ['abxDrug', 'abxForm', 'abxDoseInput', 'abxDuration'].map(id => pola[id].value) };
}

const WYBOR = ['Lek wybrany', 'postać druga', '40', '9'];

describe('karta antybiotyku: odtworzenie masy i wieku nie zmienia wybranego leku', () => {
  for (const znacznik of ['__vildaPersistRestoring', '__vildaSuspendIntakeUserReset']) {
    for (const id of ['weight', 'age', 'ageMonths']) {
      it(`${id} podczas odtwarzania (${znacznik}): lek, postać, dawka i czas zostają, a wynik jest przeliczony`, () => {
        const k = karta({ okno: { [znacznik]: true } });
        k.pola[id].zdarzenie('input');
        expect(k.stan()).toEqual(WYBOR);
        expect(k.wywolania.length).toBeGreaterThan(0);
      });
    }
  }

  it('zmiana masy przez użytkownika działa jak dotąd: pierwsza postać i domyślna dawka', () => {
    const k = karta();
    k.pola.weight.zdarzenie('input');
    expect(k.stan()).toEqual(['Lek wybrany', 'postać pierwsza', '10', '5']);
  });

  it('zmiana wieku przez użytkownika działa jak dotąd: pierwszy lek z listy', () => {
    for (const id of ['age', 'ageMonths']) {
      const k = karta({ okno: { __vildaPersistRestoring: false, __vildaSuspendIntakeUserReset: false } });
      k.pola[id].zdarzenie('input');
      expect(k.stan()).toEqual(['Lek pierwszy', 'postać pierwsza', '10', '5']);
    }
  });

  it('lek niedostępny w wieku pacjenta nie wraca także podczas odtwarzania', () => {
    const k = karta({ lekiPoWieku: ['Lek pierwszy'], okno: { __vildaPersistRestoring: true } });
    k.pola.age.zdarzenie('input');
    expect(k.stan()).toEqual(['Lek pierwszy', 'postać pierwsza', '10', '5']);
  });

  it('pusta karta zostaje pusta: nie ma wyboru do zachowania', () => {
    const k = karta({ okno: { __vildaPersistRestoring: true } });
    k.pola.abxIndication.value = '';
    k.pola.weight.zdarzenie('input');
    expect(k.stan()).toEqual(['Lek wybrany', 'postać pierwsza', '10', '5']);
  });
});
