import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { kartaPoZmianiePlanu, chwila, KARTA, PACJENT, POPRZEDNI, SZKIC } from '../support/karta-po-zmianie-planu.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PRO-HISTORY: dane wpisane w innym planie lub przed zalogowaniem zostają odizolowane.
// Te testy pilnują samego odrzucenia: co wymaga pytania, co zostaje usunięte i kiedy
// można dokończyć wybraną czynność. Dane fikcyjne.

const poprzedniPlan = (dane, plan = 'free') => ({ version: 1, _vildaGrowthPlan: plan, user: {}, ...dane });

describe('czy jest co odrzucać', () => {
  const pusty = {
    timestampISO: '2026-12-22T10:00:00.000Z', name: '', visit: { version: 1, visitId: 'fikcyjna-wizyta' },
    user: { age: null, ageMonths: null, sex: 'M', weight: null, height: null },
    advanced: { name: '', data: { measurements: [] } }, growthBasic: { name: '', data: { measurements: [] } },
    intake: { pal: '1.4', history: [], estKcalPerDay: null }, foods: { snacks: [], meals: [] },
    plan: { palFactor: 1.4, palWybrany: false, dietaWybrana: false }, clcr: null, ghTherapyPoints: [], obesityTherapyPoints: [],
    bisphosTherapyPoints: [], birth: null, perinatal: null, puberty: null, chartCreator: null,
    doctor: { isDoctor: true, pwzNumber: null }, zscore: { resultsMode: true, dataSource: 'fikcyjne' }, bpDataToggle: true,
  };
  it('szkic z samymi ustawieniami i polami technicznymi jest pusty', () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    h.szkicWSesji(poprzedniPlan(pusty));
    expect(h.zapisy.readMainSession()).toBeNull();
    expect(h.api.growthConflictContent()).toBe('empty');
  });

  const historia = [{ ageMonths: 100, height: 130, weight: 28 }];
  for (const [opis, dane] of [
    ['nazwiskiem', { name: 'Fikcyjna Ewa' }],
    ['imieniem i nazwiskiem w danych pacjenta', { user: { firstName: 'Ewa', lastName: 'Fikcyjna' } }],
    ['datą urodzenia', { user: { dobISO: '2017-03-04' } }],
    ['wiekiem noworodka 0', { user: { age: 0 } }],
    ['historią z „Obliczeń wzrostowych”', { growthBasic: { data: { measurements: historia } } }],
    ['nazwiskiem z „Obliczeń wzrostowych”', { growthBasic: { name: 'Fikcyjna Ewa' } }],
    ['historią zaawansowaną', { advanced: { data: { measurements: historia } } }],
    ['wzrostem matki', { advanced: { motherHeight: 165 } }],
    ['wiekiem kostnym', { advanced: { boneAgeContext: { version: 1, current: { years: 8 } } } }],
    ['historią spożycia', { intake: { history: [{ ageMonths: 90, height: 120, weight: 22 }] } }],
    ['danymi urodzeniowymi', { birth: { weight: 2500 } }],
    ['danymi okołoporodowymi', { perinatal: { apgar: 9 } }],
    ['pokwitaniem', { puberty: { onsetAgeYears: 9 } }],
    ['punktem leczenia bisfosfonianami', { bisphosTherapyPoints: [{ ageMonths: 100 }] }],
    ['lekiem w karcie bisfosfonianów', { bisphos: { drug: 'fikcyjny' } }],
    ['punktem terapii GH', { ghTherapyPoints: [{ ageMonths: 100 }] }],
    ['punktem leczenia otyłości', { obesityTherapyPoints: [{ ageMonths: 100 }] }],
    ['ciśnieniem', { bp: { systolic: 110 } }],
    ['tętnem dorosłego', { adultVitals: { heartRate: 70 } }],
    ['liczbą oddechów', { respiratory: { rate: 20 } }],
    ['obwodem głowy', { circumference: { head: 45 } }],
    ['dawką steroidu', { steroid: { dose: '5' } }],
    ['przekąską', { foods: { snacks: [{ key: 'fikcyjna', qty: 1 }], meals: [] } }],
    ['adnotacją na siatce', { chartCreator: { note: 'fikcyjna' } }],
    ['masą docelową', { plan: { customGoalKg: 30 } }],
    ['klirensem', { clcr: { inputs: { creatinine: '0.6' } } }],
    ['nieznaną sekcją', { nowaSekcja: { wynik: 1 } }],
    ['identyfikatorem karty', { patientId: POPRZEDNI }],
  ]) it('szkic tylko z ' + opis + ' wymaga pytania w obu kierunkach', () => {
    for (const [stary, nowy] of [['free', 'pro'], ['pro', 'free']]) {
      const h = kartaPoZmianiePlanu({ plan: nowy });
      h.szkicWSesji(poprzedniPlan({ ...pusty, ...dane }, stary));
      expect(h.zapisy.readMainSession()).toBeNull();
      expect(h.api.growthConflictContent()).toBe('draft');
    }
  });

  it('nieznana wersja, uszkodzony zapis i błąd odczytu wymagają pytania', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro'); h.pola.weight.value = '';
    for (const zapis of [{ ...poprzedniPlan(pusty), version: 2 }, '{niepełny', '[]', 'null']) {
      h.szkicWSesji(zapis);
      expect(h.api.growthConflictContent()).toBe('draft');
    }
    h.session.removeItem(SZKIC);
    expect(h.api.growthConflictContent()).toBe('empty');
    h.session.getItem = () => { throw new Error('fikcyjny błąd odczytu'); };
    expect(h.api.growthConflictContent()).toBe('draft');
  });

  it('liczą się pola widoczne na stronie, także te, których nie ma jeszcze w szkicu', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro'); h.pola.weight.value = ''; h.session.removeItem(SZKIC);
    expect(h.api.growthConflictContent()).toBe('empty');
    h.pola.name.value = 'Fikcyjna Ewa';
    expect(h.api.growthConflictContent()).toBe('draft');
    h.pola.name.value = '';
    // Pole nieczynnego edytora Free pozostaje w dokumencie po przejściu na PRO.
    const nazwisko = h.pole('basicGrowthName'); nazwisko.value = 'Fikcyjna Ewa';
    expect(h.api.growthConflictContent()).toBe('draft');
    nazwisko.value = '';
    for (const id of ['basicGrowthMeasurements', 'advMeasurements', 'intakeMeasurements']) {
      const tabela = h.doc.body.appendChild(Object.assign(h.doc.createElement('div'), { id }));
      const wzrost = tabela.appendChild(Object.assign(h.doc.createElement('input'), { type: 'number', value: '' }));
      tabela.appendChild(Object.assign(h.doc.createElement('input'), { type: 'checkbox', value: 'on' }));
      expect(h.api.growthConflictContent()).toBe('empty');
      wzrost.value = '130';
      expect(h.api.growthConflictContent()).toBe('draft');
      wzrost.value = '';
    }
    h.win.vildaDocproKartyApi = { hasEntries: () => true };
    expect(h.api.growthConflictContent()).toBe('draft');
    h.win.vildaDocproKartyApi = { hasEntries: () => false };
    h.win.ClcrVisitSave = { hasUnsavedMeasurement: () => true };
    expect(h.api.growthConflictContent()).toBe('draft');
    h.win.ClcrVisitSave = { hasUnsavedMeasurement: () => false };
    expect(h.api.growthConflictContent()).toBe('empty');
  });

  // Pomiary dodatkowe i data urodzenia nie są danymi podstawowymi, a w blokadzie nie trafiają też do szkicu.
  const DODATKOWE = ['bpSystolic', 'bpDiastolic', 'heartRate', 'hrTemperature', 'adultBpSystolic', 'adultBpDiastolic', 'adultHeartRate',
    'respiratoryRateInput', 'respTemperature', 'headCircumference', 'chestCircumference', 'headCircumDS', 'waistCm', 'hipCm', 'customGoalKg'];
  it('liczy się każdy pomiar wpisany po zmianie planu, także gdy nie ma innych danych', () => {
    for (const [stary, nowy] of [['free', 'pro'], ['pro', 'free']]) {
      const h = kartaPoZmianiePlanu({ plan: stary });
      h.wpisz(); h.zmienPlan(nowy); h.pola.weight.value = ''; h.session.removeItem(SZKIC);
      for (const id of DODATKOWE) {
        const pole = h.pole(id);
        expect(h.api.growthConflictContent()).toBe('empty');
        pole.value = '37';
        expect([id, h.api.growthConflictContent()]).toEqual([id, 'draft']);
        pole.value = '';
      }
      let urodzenie = null;
      h.win.VildaDobAge = { readISO: () => urodzenie, restorePending: () => false };
      expect(h.api.growthConflictContent()).toBe('empty');
      urodzenie = '2026-12-01';
      expect(h.api.growthConflictContent()).toBe('draft');
    }
  });

  it('wartości domyślne list i ustawienia strony to nie dane', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro'); h.pola.weight.value = ''; h.session.removeItem(SZKIC);
    for (const [id, value] of Object.entries({ sex: 'F', intakePal: '1.4', palFactor: '1.4', hrPopulation: 'healthy', respState: 'awake',
      respPopulation: 'healthy', bisphosIndication: 'oi', bisphosDoseNumber: 'first', pwzNumber: '0000000' })) h.pole(id).value = value;
    for (const id of ['isDoctor', 'resultsModeToggle', 'bpDataToggle', 'adultBpGuidelineToggle']) h.pole(id).checked = true;
    expect(h.api.growthConflictContent()).toBe('empty');
  });

  it('gdy bieżących pól nie można odczytać, aplikacja pyta', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro'); h.pola.weight.value = ''; h.session.removeItem(SZKIC);
    h.win.VildaPubertyAssessmentState = { hasFormData: () => false, captureForUserReadOnly() { throw new Error('fikcyjny błąd odczytu'); } };
    expect(h.api.growthConflictContent()).toBe('draft');
  });

  // „Wyczyść” obejmuje też ukryte panele powłoki. W blokadzie ich pola nie trafiają do wspólnego szkicu.
  function panele() {
    const start = kartaPoZmianiePlanu({ plan: 'pro' }), klirens = kartaPoZmianiePlanu({ plan: 'pro', klirens: true, session: start.session });
    const ramki = [start, klirens].map(panel => ({ contentWindow: panel.win }));
    const powloka = { document: { querySelectorAll: selektor => selektor === '#appPanes > iframe.app-pane' ? ramki : [] } };
    start.szkicWSesji(poprzedniPlan(pusty, 'pro'));
    for (const panel of [start, klirens]) {
      panel.win.parent = powloka;
      panel.zmienPlan('free');
      expect(panel.zapisy.readMainSession()).toBeNull();
      expect(panel.api.growthConflictContent()).toBe('empty');
    }
    return { start, klirens, ramki };
  }

  it('w powłoce liczą się też pola ukrytych paneli', () => {
    const { start, klirens } = panele();
    start.pola.weight.value = '31';
    expect(klirens.api.growthConflictContent()).toBe('draft');
    start.pola.weight.value = '';
    expect(klirens.api.growthConflictContent()).toBe('empty');
    const cisnienie = start.pole('bpSystolic'); cisnienie.value = '110';
    expect(klirens.api.growthConflictContent()).toBe('draft');
    cisnienie.value = '';
    klirens.win.ClcrVisitSave = { hasUnsavedMeasurement: () => true };
    expect(start.api.growthConflictContent()).toBe('draft');
  });

  it('pusty Klirens nie wywołuje pytania, a jego pola pacjenta i oznaczenia tak', () => {
    const { start, klirens } = panele();
    klirens.win.ClcrVisitSave = { hasUnsavedMeasurement: () => false };
    for (const panel of [start, klirens]) expect(panel.api.growthConflictContent()).toBe('empty');
    for (const id of ['age', 'ageMonths', 'weight', 'height']) {
      klirens.pola[id].value = '0';
      for (const panel of [start, klirens]) expect(panel.api.growthConflictContent()).toBe('draft');
      klirens.pola[id].value = '';
    }
    for (const [id, wartosc] of [['fullName', 'Fikcyjna Ewa'], ['ageDays', '14']]) {
      const pole = klirens.pole(id); pole.value = wartosc;
      for (const panel of [start, klirens]) expect(panel.api.growthConflictContent()).toBe('draft');
      pole.value = '';
    }
    klirens.win.ClcrVisitSave = { hasUnsavedMeasurement: () => true };
    for (const panel of [start, klirens]) expect(panel.api.growthConflictContent()).toBe('draft');
  });

  it('wpis w ukrytym panelu nie znika bez pytania', async () => {
    const { start, klirens } = panele(), dalej = vi.fn();
    start.pola.weight.value = '31';
    klirens.straznik.run({ reason: 'load', onProceed: dalej });
    // Klirens otwarty po zmianie planu nie ma własnych danych: zatrzymuje go sam szkic.
    expect(klirens.przyciski()).toEqual(['Odrzuć szkic i przejdź dalej', 'Anuluj']);
    expect(klirens.okno().textContent).toContain('Usunie też dane wpisane w innych kalkulatorach.');
    klirens.nacisnij('Anuluj');
    // O pełne czyszczenie z Klirensu pyta menu boczne, tym samym oknem.
    klirens.straznik.run({ reason: 'clear', onProceed: dalej });
    expect(klirens.przyciski()).toEqual(['Odrzuć szkic i wyczyść', 'Anuluj']);
    klirens.nacisnij('Anuluj');
    await chwila();
    expect(dalej).not.toHaveBeenCalled();
    expect(klirens.wyczysc).not.toHaveBeenCalled();
    expect(klirens.blokada()).toBe(true);
  });

  it('panel bez dostępu nie dodaje pytania, a nieudane sprawdzenie panelu tak', () => {
    const { klirens, ramki } = panele();
    ramki.push({ get contentWindow() { throw new Error('fikcyjna strona błędu przeglądarki'); } }, { contentWindow: null }, { contentWindow: {} });
    expect(klirens.api.growthConflictContent()).toBe('empty');
    ramki.push({ contentWindow: { VildaDataImportExport: { pageHoldsEntries() { throw new Error('fikcyjny błąd odczytu'); } } } });
    expect(klirens.api.growthConflictContent()).toBe('draft');
  });

  it('bez konfliktu i przy potwierdzaniu planu nie ma odpowiedzi', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz();
    expect(h.api.growthConflictContent()).toBeNull();
    h.zmienPlan('pending');
    expect(h.api.growthConflictContent()).toBeNull();
    h.zmienPlan('free');
    expect(h.api.growthConflictContent()).toBeNull();
    h.zmienPlan('pro');
    expect(h.api.growthConflictContent()).toBe('draft');
    h.zmienPlan('pending');
    expect(h.api.growthConflictContent()).toBeNull();
  });
});

describe('odrzucenie danych', () => {
  for (const pacjent of [null, POPRZEDNI]) it(`usuwa szkic i pozwala wczytać wybranego pacjenta (${pacjent ? 'otwarta karta' : 'bez karty'})`, async () => {
    const h = kartaPoZmianiePlanu({ pacjent });
    expect(h.wpisz()).toBe(true); h.zmienPlan('pro');
    const wybor = h.wybierz();
    expect(wybor).toBeTruthy();
    expect(h.api.discardGrowthConflict(h.wyczysc, h.api.waitingPatientLoad())).toBe('done');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
    expect(h.pola.weight.value).toBe('');
    expect(h.session.getItem(SZKIC)).toBeNull();
    await chwila();
    expect(h.wczytaj(wybor)).toBe(true);
    expect(h.session.getItem(KARTA)).toBe(PACJENT);
    expect(String(h.session.getItem(SZKIC))).not.toContain('Fikcyjna Ewa');
  });

  it('w konflikcie wczytanie bez odrzucenia nadal jest niemożliwe', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    const przed = h.session.getItem(SZKIC);
    expect(h.wczytaj(h.wybierz())).toBe(false);
    expect(h.api.getSaveReadiness()).toEqual({ ready: false, reason: 'growth-plan-changed' });
    expect(h.session.getItem(SZKIC)).toBe(przed);
    expect(h.pola.weight.value).toBe('30');
  });

  it('czynność bez wyboru pacjenta (Szybka ścieżka) może być dokończona', () => {
    const h = kartaPoZmianiePlanu({ pacjent: POPRZEDNI });
    h.wpisz(); h.zmienPlan('pro');
    expect(h.api.waitingPatientLoad()).toBeNull();
    expect(h.api.discardGrowthConflict(h.wyczysc)).toBe('done');
    expect(h.blokada()).toBe(false);
  });

  it('nic nie usuwa bez konfliktu, przy potwierdzaniu planu i gdy wybór pacjenta stracił ważność', () => {
    for (const zmiana of [h => h.zmienPlan('free'), h => h.zmienPlan('pending')]) {
      const h = kartaPoZmianiePlanu();
      h.wpisz(); zmiana(h);
      expect(h.api.discardGrowthConflict(h.wyczysc)).toBe('refused');
      expect(h.wyczysc).not.toHaveBeenCalled();
      expect(h.pola.weight.value).toBe('30');
    }
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    h.wybierz();
    const czeka = h.api.waitingPatientLoad();
    h.wybierz(POPRZEDNI);
    expect(h.api.discardGrowthConflict(h.wyczysc, czeka)).toBe('refused');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).not.toBeNull();
  });

  it('nic nie ogłasza, gdy czyszczenie nie zdjęło blokady', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    expect(h.api.discardGrowthConflict(() => {})).toBe('refused');
    expect(h.api.discardGrowthConflict(() => { throw new Error('fikcyjny błąd czyszczenia'); })).toBe('refused');
    expect(h.api.discardGrowthConflict(null)).toBe('refused');
    expect(h.blokada()).toBe(true);
    expect(h.session.getItem(SZKIC)).not.toBeNull();
  });

  it('po usunięciu danych wybór innego konta lub z niepełnego czyszczenia trzeba powtórzyć', () => {
    for (const zmiana of [h => h.zmienKonto('inne-fikcyjne-konto'), h => h.session.setItem(KARTA, POPRZEDNI), () => { throw new Error('fikcyjny błąd'); }]) {
      const h = kartaPoZmianiePlanu();
      h.wpisz(); h.zmienPlan('pro');
      const wybor = h.wybierz();
      expect(h.api.discardGrowthConflict(() => { h.wyczysc(); zmiana(h); })).toBe('discarded');
      expect(h.api.isAcceptedPatientLoadCurrent(wybor)).toBe(false);
      expect(h.wczytaj(wybor)).toBe(false);
    }
  });

  it('odnawia się tylko ostatni wybór', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    const starszy = h.wybierz(POPRZEDNI), nowszy = h.wybierz();
    expect(h.api.discardGrowthConflict(h.wyczysc)).toBe('done');
    expect(h.api.isAcceptedPatientLoadCurrent(starszy)).toBe(false);
    expect(h.api.isAcceptedPatientLoadCurrent(nowszy)).toBe(true);
  });

  it('zwykłe „Wyczyść” nadal unieważnia czekający wybór', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    const wybor = h.wybierz();
    h.wyczysc();
    expect(h.blokada()).toBe(false);
    expect(h.api.isAcceptedPatientLoadCurrent(wybor)).toBe(false);
  });
});

describe('wybrany pacjent otwiera się w innym panelu', () => {
  // „Wyczyść” w jednym panelu każe pozostałym sprawdzić logowanie (vilda_frame_sync.js).
  // Ten sygnał może przyjść, gdy wybrany pacjent już się tam otwiera.
  function otwierany() {
    const h = kartaPoZmianiePlanu();
    let bilet = null;
    h.doc.addEventListener('vilda:patient-loaded', zdarzenie => { bilet = h.api.capturePatientLoadChoicePresentation(zdarzenie.detail); });
    h.win.VildaSession = { hasSessionKey: () => true, notifySessionChanged: () => h.doc.dispatchEvent({ type: 'vilda:session-changed' }) };
    loadBrowserScript('vilda_frame_sync.js', h.win);
    expect(h.wczytaj(h.wybierz())).toBe(true);
    const sygnaly = vi.fn();
    h.doc.addEventListener('vilda:session-changed', sygnaly);
    return { ...h, sygnaly, trwa: () => h.api.isPatientLoadChoicePresentationCurrent(bilet) };
  }

  it('sygnał z panelu, w którym odrzucono dane, nie przerywa otwierania', () => {
    const h = otwierany();
    expect(h.trwa()).toBe(true);
    h.win.VildaFrameSync.resync();
    expect(h.sygnaly).toHaveBeenCalledOnce();
    expect(h.trwa()).toBe(true);
  });

  it('zmiana konta nadal kończy otwieranie i odświeża jego oznaczenie w menu', () => {
    const h = otwierany(), menu = vi.fn();
    h.doc.addEventListener('vilda:patient-load-presentation', menu);
    h.zmienKonto('inne-fikcyjne-konto');
    h.win.VildaFrameSync.resync();
    expect(h.trwa()).toBe(false);
    expect(menu).toHaveBeenCalledOnce();
    h.zmienKonto('fikcyjne-konto');
    expect(h.trwa()).toBe(false);
  });
});

describe('komunikaty przy zapisie i pliku JSON', () => {
  const TEKST = 'Dane wpisano w innym planie lub przed zalogowaniem. Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.';
  it('zapis w konflikcie mówi, co można zrobić w tej karcie', () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    h.wpisz(); h.zmienPlan('free');
    const pokaz = vi.fn();
    expect(h.api.saveUserData({ showTooltip: pokaz })).toBeNull();
    expect(pokaz.mock.calls.flat()).toContain(TEKST);
    expect(h.blokada()).toBe(true);
    expect(h.pola.weight.value).toBe('30');
  });

  it('plik JSON nie jest wczytywany, a pole wyboru pliku wraca do stanu początkowego', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    const pokaz = vi.fn(), wczytaj = vi.fn(), czytaj = vi.fn();
    const przycisk = h.doc.body.appendChild(Object.assign(h.doc.createElement('button'), { id: 'loadDataBtn' }));
    const pole = { value: 'C:\\fikcyjny.json', files: [{ name: 'fikcyjny.json', type: 'application/json', size: 20 }] };
    const opcje = { applyLoadedData: wczytaj, readFileAsText: czytaj, showTooltip: pokaz, loadButton: przycisk };
    expect(h.api.handleFile({ target: pole }, opcje)).toBeNull();
    expect(pokaz.mock.calls.flat()).toContain(TEKST);
    expect(czytaj).not.toHaveBeenCalled();
    expect(wczytaj).not.toHaveBeenCalled();
    expect(pole.value).toBe('');
    expect(h.blokada()).toBe(true);
  });
});

describe('strona bez formularza po wyczyszczeniu w innym panelu', () => {
  const wyczyscGdzieIndziej = h => h.zapisy.dispatchUserStateCleared({ source: 'shell.clear-all' });
  it('zaczyna od nowa i czyta szkic obecnego planu', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    expect(h.blokada()).toBe(true);
    h.session.removeItem(SZKIC);
    // Nasłuch strony rejestruje się później niż moduł zapisu i widzi już nowy stan.
    const widziane = [];
    h.win.addEventListener('vilda:user-state-cleared', () => widziane.push(h.blokada()));
    wyczyscGdzieIndziej(h);
    expect(widziane).toEqual([false]);
    h.szkicWSesji({ version: 1, _vildaGrowthPlan: 'pro', user: { age: 6 } });
    expect(h.zapisy.readMainSession()).toEqual({ version: 1, user: { age: 6 } });
  });

  it('blokada zostaje, dopóki szkic istnieje albo nie można go sprawdzić', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz(); h.zmienPlan('pro');
    wyczyscGdzieIndziej(h);
    expect(h.zapisy.releaseClearedGrowthEditor()).toBe(false);
    expect(h.blokada()).toBe(true);
    const odczyt = h.session.getItem;
    h.session.getItem = () => { throw new Error('fikcyjny błąd odczytu'); };
    expect(h.zapisy.releaseClearedGrowthEditor()).toBe(false);
    h.session.getItem = odczyt;
    expect(h.blokada()).toBe(true);
    h.session.removeItem(SZKIC);
    expect(h.zapisy.releaseClearedGrowthEditor()).toBe(true);
    expect(h.blokada()).toBe(false);
  });

  it('bez poprzedniego edytora nie unieważnia trwającego zapisu', () => {
    const h = kartaPoZmianiePlanu();
    const wersja = h.zapisy.growthGeneration();
    expect(h.zapisy.releaseClearedGrowthEditor()).toBe(true);
    expect(h.zapisy.growthGeneration()).toBe(wersja);
  });
});

describe('karty DocPro spoza szkicu wizyty', () => {
  function karty(pola) {
    const wezly = pola.map(pole => ({ type: 'text', tagName: 'INPUT', value: '', defaultValue: '', ...pole }));
    const zapytania = [];
    const win = { addEventListener() {}, setTimeout() {}, vildaOnReady() {}, VildaPersistence: {} };
    const doc = { readyState: 'complete', addEventListener() {}, getElementById: () => null,
      querySelectorAll: selektor => { zapytania.push(selektor); return selektor.includes('#fluCard input') ? wezly : []; } };
    win.document = doc;
    const zrodlo = fs.readFileSync(new URL('../../docpro_state_persist.js', import.meta.url), 'utf8');
    new Function('window', 'document', 'MutationObserver', 'setTimeout', 'clearTimeout', zrodlo)(
      win, doc, class { observe() {} disconnect() {} }, () => 0, () => {});
    return { wynik: () => win.vildaDocproKartyApi.hasEntries(), zapytania };
  }
  const opcje = (...lista) => lista.map(([value, selected, domyslna]) => ({ value, selected: !!selected, defaultSelected: !!domyslna }));

  it('wartości ze strony to brak wpisu', () => {
    const { wynik, zapytania } = karty([
      { defaultValue: '5', value: '5' }, { type: 'checkbox', checked: true, defaultChecked: true },
      { tagName: 'SELECT', value: 'a', options: opcje(['a', true], ['b']) },
      { tagName: 'SELECT', value: 'b', options: opcje(['a'], ['b', true, true]) },
      { tagName: 'SELECT', multiple: true, options: opcje(['a'], ['b']) },
      { type: 'hidden', value: 'x', defaultValue: '' }, { type: 'button', value: 'Dalej', defaultValue: '' },
    ]);
    expect(wynik()).toBe(false);
    for (const karta of ['ghIgfTherapyCard', 'antibioticTherapyCard', 'sgaBirthCard', 'fluCard', 'obesityCard', 'hypertensionCard',
      'thyroidCancerKidsCard', 'bisphosCard', 'ghTherapyRetroContainer']) expect(zapytania.at(-1)).toContain('#' + karta + ' input');
  });

  it('każda zmiana względem strony jest wpisem', () => {
    for (const pole of [
      { value: '12' }, { tagName: 'TEXTAREA', type: 'textarea', value: 'fikcyjna notatka' }, { defaultValue: '5', value: '' },
      { type: 'checkbox', checked: true, defaultChecked: false }, { type: 'radio', checked: false, defaultChecked: true },
      { tagName: 'SELECT', value: 'b', options: opcje(['a'], ['b', true]) },
      { tagName: 'SELECT', multiple: true, options: opcje(['a', true], ['b']) },
    ]) expect(karty([pole]).wynik()).toBe(true);
  });
});
