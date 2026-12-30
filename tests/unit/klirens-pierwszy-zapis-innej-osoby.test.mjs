import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// P-KLIRENS-INNA-OSOBA: prawdziwe funkcje produkcyjne, wycięte z modułu zapisu. Dane fikcyjne.
const source = readFileSync(new URL('../../vilda_data_import_export.js', import.meta.url), 'utf8');
const defaults = source.slice(source.indexOf('const RENAL_DEFAULTS='), source.indexOf('\n', source.indexOf('const RENAL_DEFAULTS=')));
const start = source.indexOf('const renalPersonText=');
const body = source.slice(start, source.indexOf('// Start saves the renal draft without showing it.', start));
const pytania = [];
const { zmieniona, pytaj, badania, wyczysc } = vm.runInNewContext(`${defaults}\n${body}
  ({ zmieniona:renalPersonChanged, pytaj:confirmOtherRenalPerson, badania:hasRenalSpecimen, wyczysc:clearedRenalDraft })`,
{ r: { confirm: tekst => { pytania.push(tekst); return true; } } });

const ADAM = { fullName: 'Fikcyjny Adam', sex: 'M', age: '35', ageMonths: '0' };
const PUSTY = { fullName: 'Fikcyjny Adam', age: '35', ageMonths: '0', ageDays: '', sex: 'M', weight: '95', height: '180', formulaPicker: 'egfr',
  Scr: '', ScrUnit: 'mg/dl', suspectedAKI: false, creatinineState: 'unknown', CA_collectionHours: '24', CA_inputMode: 'concentration' };

describe('Klirens — wyniki poprzedniej osoby przy zapisie na innej stronie', () => {
  it('o osobie świadczy nazwisko, płeć i wiek, a puste pole nie jest zmianą', () => {
    expect(zmieniona(ADAM, { ...ADAM, fullName: ' fikcyjny  adam ', age: 35, ageMonths: 0 }, true)).toBe(false);
    expect(zmieniona(ADAM, { ...ADAM, fullName: 'Fikcyjna Ewa' }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, sex: 'F' }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, age: 60 }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, age: 60 }, false)).toBe(false);
    expect(zmieniona({ ...ADAM, fullName: '' }, ADAM, true)).toBe(false);
    expect(zmieniona(ADAM, { fullName: '', sex: 'M', age: 0, ageMonths: 0 }, true)).toBe(false);
  });

  it('sam wybrany wzór i wartości domyślne nie są badaniem', () => {
    expect(badania({ inputs: PUSTY })).toBe(false);
    expect(badania({ inputs: { ...PUSTY, Scr: '1' } })).toBe(true);
    expect(badania({ inputs: PUSTY, preservedInputs: { ACR_reported: '<0,5' } })).toBe(true);
  });

  it('czyszczenie zostawia osobę, wzór i jednostki; reszta pól wraca do wartości domyślnych', () => {
    const po = wyczysc({ version: 2, selectedFormula: 'egfr', summary: { clcr: [{ text: 'G1' }] },
      inputs: { ...PUSTY, Scr: '1', suspectedAKI: true, creatinineState: 'stable', ScrAssay: 'not_idms', ageDays: '3' }, preservedInputs: { S_Na: '140' } });
    expect(po).toEqual({ version: 2, selectedFormula: 'egfr', summary: { clcr: [], elec: [], stone: [], ktv: [] },
      inputs: { fullName: 'Fikcyjny Adam', age: '35', ageMonths: '0', sex: 'M', weight: '95', height: '180', formulaPicker: 'egfr',
        ScrUnit: 'mg/dl', CA_inputMode: 'concentration' }, preservedInputs: {} });
  });

  it('pytanie podaje obie osoby', () => {
    expect(pytaj(ADAM, { fullName: 'Zmyślona Ewa', sex: 'F', age: 2, ageMonths: 5 })).toBe(true);
    expect(pytania).toEqual(['Zmieniono dane osoby. W „Klirensie” są wyniki badań wpisane wcześniej.\n\n'
      + 'Wcześniej: Fikcyjny Adam, mężczyzna, 35 l.\nTeraz: Zmyślona Ewa, kobieta, 2 l. 5 mies.\n\n'
      + 'Czy wyczyścić te wyniki?\nOK – to inna osoba, wyczyść.\nAnuluj – to ta sama osoba, zostaw.']);
  });
});

// Zapis na Starcie: odpowiedź lekarza trafia naraz do wizyty, szkicu „Klirensu”, wspólnych kopii i głównego szkicu
// z jego dowodem. Pominięcie któregokolwiek miejsca przywraca cudze badania albo blokuje następny zapis.
describe('Klirens — odpowiedź przy pierwszym zapisie na Starcie', () => {
  const settle = source.slice(start, source.indexOf('\n}\n', source.indexOf('function settleRenalSpecimenForSave(', start)) + 3);
  const EWA = { name: 'Zmyślona Ewa', user: { sex: 'F', age: 60, ageMonths: 0, weight: 70, height: 160 } };
  const zapis = ({ inna, inputs }) => {
    const kopia = dane => JSON.parse(JSON.stringify(dane)), clcr = { version: 2, inputs, preservedInputs: { S_Na: '140' }, summary: { clcr: [{ text: '101 mL/min' }], elec: [], stone: [], ktv: [] } };
    const stan = { kolejnosc: [], klirens: clcr, glowny: { ...EWA, clcr }, wspolne: { byId: { ...inputs, S_Na: '140', obca: 'zostaje' } } };
    const adapter = {
      readMainSession: () => kopia(stan.glowny),
      writeClcrSession: dane => { stan.klirens = kopia(dane); return true; },
      updateShared: zmien => { stan.kolejnosc.push('wspolne'); zmien({}, stan.wspolne); return true; },
    };
    const r = { confirm: () => inna, lastLoadedData: { clcr: kopia(clcr) }, vildaPersistFlushNow: () => stan.kolejnosc.push('zapis oczekujących') };
    const { rozstrzygnij } = vm.runInNewContext(`${settle}\n({ rozstrzygnij:settleRenalSpecimenForSave })`, {
      r, f: () => null, mainSessionPatientId: () => null, de: kopia, writeMainDraft: (_adapter, dane) => { stan.glowny = kopia(dane); return true; } });
    const payload = { ...EWA, clcr: kopia(clcr) }, przed = JSON.stringify(stan.glowny);
    const fence = { adapter, payloadJSON: przed, witness: { payloadJSON: przed, appliedPayloadJSON: JSON.stringify({ znak: 1, clcr }) } };
    return { wynik: rozstrzygnij(payload, fence, {}, {}), stan, payload, fence, r };
  };
  const wszedzie = ({ stan, payload, fence, r }) => [payload.clcr, stan.klirens, stan.glowny.clcr, r.lastLoadedData.clcr,
    JSON.parse(fence.payloadJSON).clcr, JSON.parse(fence.witness.payloadJSON).clcr, JSON.parse(fence.witness.appliedPayloadJSON).clcr].map(dane => JSON.stringify(dane));

  it('„OK”: cudze badania znikają z każdej kopii, a dowód zapisu zgadza się ze szkicem', () => {
    const po = zapis({ inna: true, inputs: { ...PUSTY, Scr: '1' } });
    expect(po.wynik).toBe(true);
    expect(new Set(wszedzie(po)).size).toBe(1);
    expect(po.payload.clcr.inputs).toMatchObject({ fullName: 'Zmyślona Ewa', sex: 'F', age: '60', weight: '70', height: '160' });
    expect(po.payload.clcr.inputs).not.toHaveProperty('Scr');
    expect(po.fence.payloadJSON).toBe(JSON.stringify(po.stan.glowny));
    // Zmiana czekająca na zapis niesie stare kopie, więc najpierw ona, potem czyszczenie.
    expect(po.stan.kolejnosc).toEqual(['zapis oczekujących', 'wspolne']);
    expect(po.stan.wspolne.byId).not.toHaveProperty('Scr');
    expect(po.stan.wspolne.byId).not.toHaveProperty('S_Na');
    expect(po.stan.wspolne.byId.obca).toBe('zostaje');
  });

  it('„Anuluj”: badania zostają, znika dawny wynik i dni życia sprzed zmiany wieku', () => {
    const po = zapis({ inna: false, inputs: { ...PUSTY, age: '0', ageMonths: '0', ageDays: '5', Scr: '1' } });
    expect(po.wynik).toBe(true);
    expect(new Set(wszedzie(po)).size).toBe(1);
    expect(po.payload.clcr).toMatchObject({ inputs: { Scr: '1', age: '60', ageDays: '' }, preservedInputs: { S_Na: '140' }, summary: { clcr: [] } });
    expect(po.stan.wspolne.byId.Scr).toBe('1');
  });
});

// P-POWROT-SZKIC: po „OK – to inna osoba” w „Klirensie” szkic nowej osoby dostaje wyczyszczoną sekcję badań.
describe('Klirens — sekcja badań poprzedniej osoby w szkicu nowej', () => {
  const EWA = { fullName: 'Zmyślona Ewa', sex: 'F', age: '60', ageMonths: '0' };
  function zamien({ szkic = {}, kopia = {}, karta = null, uprawniony = true, swiadek = null } = {}) {
    const zapisane = [];
    const main = { version: 1, name: EWA.fullName, user: { sex: 'F', age: 60, ageMonths: 0, weight: 70 }, visit: { visitId: 'w1', patientId: null },
      advanced: { motherHeight: 165 }, clcr: { inputs: { ...PUSTY, Scr: '0.8' }, preservedInputs: {} }, ...szkic };
    const own = { inputs: { ...PUSTY, ...EWA }, preservedInputs: {}, ...kopia };
    const wynik = vm.runInNewContext(`${defaults}\n${body}\nreplaceFormerRenalDraft()`, {
      r: {}, vildaApplyLoadedDataSequence: 0, nativeSaveCarryWitness: swiadek === 'ten szkic' ? { payloadJSON: JSON.stringify(main) } : null,
      Z: () => ({ readMainSession: () => main, readClcrSession: () => own }), f: () => ({}), l: () => {}, de: structuredClone,
      mainSessionPatientId: () => karta, captureMainSessionWriteAuthority: () => ({}), mainSessionWriteAuthorityCurrent: () => uprawniony,
      captureSaveReceiptScope: () => ({}), saveReceiptScopeCurrent: () => true,
      writeMainDraft: (_adapter, dane) => { zapisane.push(dane); return true; },
    });
    return { wynik, zapisane, main, own };
  }
  it('zmienia tylko sekcję „Klirensu”', () => {
    const { wynik, zapisane, main, own } = zamien();
    expect(wynik).toBe(true);
    expect(JSON.stringify(zapisane)).toBe(JSON.stringify([{ ...main, clcr: own }]));
  });
  it.each([
    ['karta pacjenta', { karta: 'fikcyjna-karta' }],
    ['wizyta z kartą', { szkic: { visit: { visitId: 'w1', patientId: 'fikcyjna-karta' } } }],
    ['bez prawa zapisu', { uprawniony: false }],
    ['w „Klirensie” są nowe badania', { kopia: { inputs: { ...PUSTY, ...EWA, Scr: '1.1' } } }],
    ['szkic innej osoby niż formularz', { szkic: { name: 'Fikcyjny Adam' } }],
    ['inny wiek', { szkic: { user: { sex: 'F', age: 61, ageMonths: 0 } } }],
    ['bez wieku', { szkic: { user: { sex: 'F', age: null, ageMonths: null } } }],
    ['badania tej samej osoby', { szkic: { clcr: { inputs: { ...PUSTY, ...EWA, Scr: '0.8' } } } }],
    ['szkic należy do otwartego panelu', { swiadek: 'ten szkic' }],
  ])('nie zmienia szkicu: %s', (_nazwa, dane) => {
    const { wynik, zapisane } = zamien(dane);
    expect(wynik).toBe(false);
    expect(zapisane).toEqual([]);
  });
});

// Prawdziwa funkcja pytania z „Klirensu”, wycięta z modułu widoku.
describe('Klirens — odpowiedź na pytanie o osobę w samym „Klirensie”', () => {
  const widok = readFileSync(new URL('../../clcr_ui_workflow.js', import.meta.url), 'utf8');
  const od = widok.indexOf('  let specimenPerson = null');
  const pytanie = widok.slice(od, widok.indexOf('  // A guest has no main draft to restore', od));
  it.each([[true, ['pytanie', 'czyszczenie formularza', 'zmiana szkicu']], [false, ['pytanie']]])(
    'szkic zmienia się dopiero po wyczyszczeniu formularza i tylko po „OK” (%s)', (inna, kolejnosc) => {
      const kroki = [], pola = { fullName: 'Zmyślona Ewa', sex: 'F', age: '60', ageMonths: '0' };
      vm.runInNewContext(`${pytanie}\nnoteSpecimenPerson(${JSON.stringify(ADAM)}); askAboutSpecimen();`, {
        doc: { getElementById: id => ({ value: pola[id] }), documentElement: { classList: { contains: () => false } } },
        hasMeasurementInputs: () => true, sessionPatientId: () => null,
        newMeasurement: opcje => { expect(opcje.newPerson).toBe(true); kroki.push('czyszczenie formularza'); },
        global: { VildaDataImportExport: { renalPerson: { changed: zmieniona,
          confirmOther: () => { kroki.push('pytanie'); return inna; }, replaceDraft: () => kroki.push('zmiana szkicu') } } },
      });
      expect(kroki).toEqual(kolejnosc);
    });
});
