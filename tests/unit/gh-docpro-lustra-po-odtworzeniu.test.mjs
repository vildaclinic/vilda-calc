import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';

// P-GH-DOCPRO. Monitor GH w DocPro buduje w ukrytej karcie wzrastania wiersze punktów terapii (lustra), a punkt równy
// bieżącemu pomiarowi pomija. Gdy sesja karty odtwarza się po ustaleniu konta i planu, pierwsze lustra powstają przy
// pustym formularzu: bieżący pomiar miał wtedy drugi wiersz, a tabela „Średnie tempo wzrastania (wg okresów)” znikała
// do pierwszej zmiany w monitorze. Test uruchamia PRAWDZIWY gh_therapy_monitor.js w trybie produkcyjnym DocPro (tylko
// do odczytu); atrapa daje kartę, funkcję dodania wiersza i licznik przeliczeń. Wszystkie dane są fikcyjne.

const punkty = (prefiks, wiersze) => wiersze.map(([miesiace, height, weight, dodatkowe], i) => ({
  id: `fikc-${prefiks}-${i}`, type: i === 0 ? 'start' : 'continue', ageYears: Math.floor(miesiace / 12),
  ageMonths: miesiace % 12, height, weight, ...dodatkowe,
}));
// Ostatni punkt każdej osoby = pomiar bieżącej wizyty.
const EWA = {
  formularz: { age: '12', ageMonths: '0', height: '150', weight: '52', sex: 'F' },
  gh: punkty('ewa', [[120, 138, 40], [126, 141, 43], [132, 144, 46], [138, 147, 49], [144, 150, 52]]),
};
const JAN = {
  formularz: { age: '11', ageMonths: '6', height: '141', weight: '36', sex: 'M' },
  gh: punkty('jan', [[114, 126, 27], [126, 133.5, 31], [138, 141, 36]]),
};
const PUSTY = { age: '', ageMonths: '', height: '', weight: '' };
const ids = lista => lista.map(p => p.id);

function docpro(osoba, formularz = PUSTY) {
  const atrapa = utworzAtrapeMonitoraGh({ tylkoOdczyt: true, punkty: osoba.gh, pola: formularz });
  const { doc, win } = atrapa;
  const karta = doc.createElement('div');
  karta.id = 'advMeasurements';
  doc.body.appendChild(karta);
  let przeliczenia = 0;
  win.calculateGrowthAdvanced = () => { przeliczenia += 1; };
  win.addAdvMeasurementRow = () => {
    const wiersz = doc.createElement('div');
    wiersz.className = 'measure-row';
    for (const pole of ['adv-age-years', 'adv-age-months', 'adv-height', 'adv-weight', 'adv-bone-age']) {
      const input = doc.createElement('input');
      input.type = 'number';
      input.className = pole;
      wiersz.appendChild(input);
    }
    karta.appendChild(wiersz);
  };
  const wartosc = (wiersz, pole) => Number(wiersz.querySelector(pole).value);
  return {
    ...atrapa,
    // Pola formularza bez zdarzeń: odtworzenie sesji też wpisuje je po cichu.
    wpisz(pola) { for (const [id, v] of Object.entries(pola)) atrapa.pole(id).value = v; },
    dodajReczny([lata, miesiace, wzrost, masa]) {
      win.addAdvMeasurementRow();
      const wiersz = karta.querySelectorAll('.measure-row').at(-1);
      for (const [pole, v] of Object.entries({ '.adv-age-years': lata, '.adv-age-months': miesiace,
        '.adv-height': wzrost, '.adv-weight': masa })) wiersz.querySelector(pole).value = String(v);
    },
    odtworzonoSesje: () => doc.dispatchEvent(new win.CustomEvent('vilda:main-session-restored', { detail: { source: 'main-session' } })),
    lustra: () => karta.querySelectorAll('.measure-row[data-gh-sync="true"]').map(w => w.getAttribute('data-gh-id')),
    wiersze: () => karta.querySelectorAll('.measure-row').map(w => [wartosc(w, '.adv-age-years') * 12 + wartosc(w, '.adv-age-months'),
      wartosc(w, '.adv-height'), wartosc(w, '.adv-weight'), w.getAttribute('data-gh-id')]),
    przeliczenia: () => przeliczenia,
  };
}

describe('DocPro: lustra punktów GH po odtworzeniu sesji', () => {
  it('punkt bieżącej wizyty nie dostaje drugiego wiersza, gdy formularz wypełnia się po starcie monitora', () => {
    const d = docpro(EWA);
    d.dodajReczny([9, 0, 106, 33.6]);
    // applyLoadedData odświeża monitor przed polami formularza.
    d.win.refreshGHTherapyMonitor();
    expect(d.lustra(), 'pusty formularz: każdy punkt ma wiersz').toEqual(ids(EWA.gh));

    d.wpisz(EWA.formularz);
    d.wyczyscDziennik();
    const przed = { okno: d.stan().okno, tabela: d.idWierszy(), przeliczenia: d.przeliczenia() };
    d.odtworzonoSesje();

    expect(d.lustra(), 'bieżący pomiar jest tylko w formularzu').toEqual(ids(EWA.gh).slice(0, -1));
    expect(d.wiersze(), 'pomiar ręczny i wartości punktów bez zmian').toEqual([[108, 106, 33.6, null],
      ...EWA.gh.slice(0, -1).map(p => [p.ageYears * 12 + p.ageMonths, p.height, p.weight, p.id])]);
    expect(d.przeliczenia() - przed.przeliczenia, 'jedno przeliczenie karty').toBe(1);
    // Samo porównanie: lista punktów i tabela monitora bez zmian, bez zapisu i bez zgłoszenia zmiany danych.
    expect({ okno: d.stan().okno, tabela: d.idWierszy() }).toEqual({ okno: przed.okno, tabela: przed.tabela });
    expect(d.stan().dziennik).toEqual([]);
    expect(d.stan().powiadomienia).toEqual([]);
    expect(d.ostrzezenia).toEqual([]);

    const poOdtworzeniu = d.wiersze();
    d.win.refreshGHTherapyMonitor();
    expect(d.wiersze(), 'późniejsze odświeżenie monitora niczego już nie zmienia').toEqual(poOdtworzeniu);
  });

  it('zmiana pacjenta między odtworzeniami: wiersze tylko bieżącej osoby, także po powrocie do otwartej karty', () => {
    const d = docpro(EWA);
    d.win.refreshGHTherapyMonitor();
    d.wpisz(EWA.formularz);
    d.odtworzonoSesje();
    d.odtworzonoSesje();
    expect(d.lustra(), 'powrót do tej samej osoby').toEqual(ids(EWA.gh).slice(0, -1));

    // Następna osoba: monitor czyta jej punkty, gdy w polach stoi jeszcze poprzedni pomiar.
    d.ustawModul(JAN.gh);
    d.win.refreshGHTherapyMonitor();
    expect(d.lustra()).toEqual(ids(JAN.gh));
    d.wpisz(JAN.formularz);
    d.odtworzonoSesje();
    expect(d.lustra()).toEqual(ids(JAN.gh).slice(0, -1));

    d.ustawModul([]);
    d.win.refreshGHTherapyMonitor();
    d.wpisz({ age: '9', ageMonths: '0', height: '130', weight: '28' });
    d.odtworzonoSesje();
    expect(d.lustra(), 'osoba bez leczenia GH').toEqual([]);
  });

  it('punkt z identyfikatorem i dniem bieżącego pomiaru nie dostaje drugiego wiersza', () => {
    const gh = EWA.gh.map((p, i) => (i === EWA.gh.length - 1
      ? { ...p, measurementUid: 'fikcyjny-biezacy-pomiar', dateISO: '2026-06-17' } : p));
    const d = docpro({ gh });
    d.win.refreshGHTherapyMonitor();
    expect(d.lustra()).toEqual(ids(gh));
    // Identyfikator i dzień pomiaru są znane dopiero po odtworzeniu sesji, razem z polami formularza.
    d.win.VildaDataImportExport = { currentMeasurementUid: () => 'fikcyjny-biezacy-pomiar' };
    d.win.VildaDobAge = { measurementDayForVelocity: () => '2026-06-17' };
    d.wpisz(EWA.formularz);
    d.odtworzonoSesje();
    expect(d.lustra()).toEqual(ids(gh).slice(0, -1));
  });

  it('punkt różny od bieżącego pomiaru zachowuje swój wiersz', () => {
    for (const [nazwa, pola, metadane] of [
      ['inny wzrost', { height: '151' }, {}],
      ['inna masa', { weight: '51' }, {}],
      ['inny miesiąc życia', { ageMonths: '1' }, {}],
      ['inny dzień pomiaru', {}, { dateISO: '2026-05-04' }],
      ['inny identyfikator pomiaru', {}, { measurementUid: 'fikcyjny-inny-pomiar' }],
    ]) {
      const gh = EWA.gh.map((p, i) => (i === EWA.gh.length - 1 ? { ...p, ...metadane } : p));
      const d = docpro({ gh });
      d.win.VildaDataImportExport = { currentMeasurementUid: () => 'fikcyjny-biezacy-pomiar' };
      d.win.VildaDobAge = { measurementDayForVelocity: () => '2026-06-17' };
      d.win.refreshGHTherapyMonitor();
      d.wpisz({ ...EWA.formularz, ...pola });
      d.odtworzonoSesje();
      expect(d.lustra(), nazwa).toEqual(ids(gh));
    }
  });
});
