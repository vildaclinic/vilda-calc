import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';

// P-GH-DOCPRO. Monitor GH w DocPro buduje w ukrytej karcie wzrastania wiersze punktów terapii (lustra), a punkt równy
// bieżącemu pomiarowi pomija. Gdy formularz wypełnia się po starcie monitora, pierwsze lustra powstają przy pustych
// polach: bieżący pomiar miał wtedy drugi wiersz, a tabela „Średnie tempo wzrastania (wg okresów)” nie powstawała.
// Po odtworzeniu sesji i po „Odtwórz zapis” monitor porównuje lustra z wpisanym pomiarem jeszcze raz. Test uruchamia
// PRAWDZIWY gh_therapy_monitor.js w trybie produkcyjnym DocPro (tylko do odczytu); atrapa daje kartę, funkcję dodania
// wiersza i licznik przeliczeń. Wszystkie dane są fikcyjne.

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
// Dwie drogi, którymi zapisany pomiar trafia do formularza bez zdarzeń pól.
const ODTWORZENIA = [
  ['odtworzenie sesji (wejście, powrót, odświeżenie strony)', 'vilda:main-session-restored', 'main-session'],
  ['„Odtwórz zapis” po wczytaniu z kartoteki', 'vilda:state-restored', 'restoreLoadedState'],
];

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
    odtworzono: (zdarzenie, source) => doc.dispatchEvent(new win.CustomEvent(zdarzenie, { detail: { source } })),
    lustra: () => karta.querySelectorAll('.measure-row[data-gh-sync="true"]').map(w => w.getAttribute('data-gh-id')),
    metadaneLuster: () => karta.querySelectorAll('.measure-row[data-gh-sync="true"]')
      .map(w => ['data-gh-id', 'data-measurement-date', 'data-measurement-uid'].map(a => w.getAttribute(a))),
    // Węzły wierszy tabeli monitora: po ponownym rysowaniu są nowe, nawet gdy treść się nie zmienia.
    tabelaMonitora: () => atrapa.pole('ghTherapyTbody').querySelectorAll('tr'),
    wiersze: () => karta.querySelectorAll('.measure-row').map(w => [wartosc(w, '.adv-age-years') * 12 + wartosc(w, '.adv-age-months'),
      wartosc(w, '.adv-height'), wartosc(w, '.adv-weight'), w.getAttribute('data-gh-id')]),
    przeliczenia: () => przeliczenia,
  };
}

describe.each(ODTWORZENIA)('DocPro: lustra punktów GH, %s', (_opis, zdarzenie, source) => {
  const odtworz = d => d.odtworzono(zdarzenie, source);

  it('punkt bieżącej wizyty nie dostaje drugiego wiersza, gdy formularz wypełnia się po starcie monitora', () => {
    const d = docpro(EWA);
    d.dodajReczny([9, 0, 106, 33.6]);
    // applyLoadedData odświeża monitor przed polami formularza.
    d.win.refreshGHTherapyMonitor();
    expect(d.lustra(), 'pusty formularz: każdy punkt ma wiersz').toEqual(ids(EWA.gh));

    d.wpisz(EWA.formularz);
    d.wyczyscDziennik();
    const przed = { okno: d.stan().okno, tabela: d.tabelaMonitora(), przeliczenia: d.przeliczenia() };
    expect(przed.tabela.length).toBeGreaterThanOrEqual(EWA.gh.length);
    odtworz(d);

    expect(d.lustra(), 'bieżący pomiar jest tylko w formularzu').toEqual(ids(EWA.gh).slice(0, -1));
    expect(d.wiersze(), 'pomiar ręczny i wartości punktów bez zmian').toEqual([[108, 106, 33.6, null],
      ...EWA.gh.slice(0, -1).map(p => [p.ageYears * 12 + p.ageMonths, p.height, p.weight, p.id])]);
    expect(d.przeliczenia() - przed.przeliczenia, 'jedno przeliczenie karty').toBe(1);
    // Samo porównanie: lista punktów bez zmian, tabela monitora nie jest rysowana od nowa, bez zapisu i bez zgłoszenia
    // zmiany danych.
    expect(d.stan().okno).toEqual(przed.okno);
    const tabela = d.tabelaMonitora();
    expect(tabela.length === przed.tabela.length && tabela.every((w, i) => w === przed.tabela[i]),
      'te same wiersze tabeli monitora').toBe(true);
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
    odtworz(d);
    odtworz(d);
    expect(d.lustra(), 'powrót do tej samej osoby').toEqual(ids(EWA.gh).slice(0, -1));

    // Następna osoba: monitor czyta jej punkty, gdy w polach stoi jeszcze poprzedni pomiar.
    d.ustawModul(JAN.gh);
    d.win.refreshGHTherapyMonitor();
    expect(d.lustra()).toEqual(ids(JAN.gh));
    d.wpisz(JAN.formularz);
    odtworz(d);
    expect(d.lustra()).toEqual(ids(JAN.gh).slice(0, -1));

    d.ustawModul([]);
    d.win.refreshGHTherapyMonitor();
    d.wpisz({ age: '9', ageMonths: '0', height: '130', weight: '28' });
    odtworz(d);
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
    odtworz(d);
    expect(d.lustra()).toEqual(ids(gh).slice(0, -1));
  });

  it('wiersz punktu niesie dzień i identyfikator swojego pomiaru', () => {
    // Fikcyjna data urodzenia 2014-06-17: punkty co pół roku od 10. do 12. urodzin.
    const dni = ['2024-06-17', '2024-12-17', '2025-06-17', '2025-12-17', '2026-06-17'];
    const gh = EWA.gh.map((p, i) => ({ ...p,
      ...(i !== 1 && { dateISO: dni[i] }), ...(i !== 2 && { measurementUid: `fikcyjny-pomiar-${i}` }) }));
    const d = docpro({ gh });
    d.win.VildaDataImportExport = { currentMeasurementUid: () => 'fikcyjny-pomiar-4' };
    d.win.VildaDobAge = { measurementDayForVelocity: () => '2026-06-17' };
    d.win.refreshGHTherapyMonitor();
    d.wpisz(EWA.formularz);
    odtworz(d);
    expect(d.metadaneLuster(), 'brak dnia albo identyfikatora w punkcie nie jest uzupełniany').toEqual([
      ['fikc-ewa-0', '2024-06-17', 'fikcyjny-pomiar-0'], ['fikc-ewa-1', null, 'fikcyjny-pomiar-1'],
      ['fikc-ewa-2', '2025-06-17', null], ['fikc-ewa-3', '2025-12-17', 'fikcyjny-pomiar-3'],
    ]);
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
      odtworz(d);
      expect(d.lustra(), nazwa).toEqual(ids(gh));
    }
  });
});
