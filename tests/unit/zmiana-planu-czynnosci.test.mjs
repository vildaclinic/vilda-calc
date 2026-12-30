import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { installUiIntentFixture } from '../fixtures/ui-intent-unit-fixture.mjs';
import { kartaPoZmianiePlanu, chwila, KARTA, PACJENT, POPRZEDNI, SZKIC } from '../support/karta-po-zmianie-planu.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): czynność wybrana po zmianie planu w otwartej
// karcie przeglądarki pyta o odrzucenie danych i dochodzi do końca albo mówi, że trzeba ją
// powtórzyć. Moduły aplikacji są prawdziwe, strona i sejf to atrapy. Dane fikcyjne.

const PRZEJDZ = 'Odrzuć dane i przejdź dalej', SZKIC_DALEJ = 'Odrzuć szkic i przejdź dalej';
const PONOW_PACJENTA = 'Dane odrzucono. Wybierz pacjenta ponownie.', PONOW_WIZYTE = 'Dane odrzucono. Wybierz wizytę ponownie.';
const KONTO = 'fikcyjne-konto', WIZYTA = '11111111-2222-4333-8444-555555555555';
const komunikaty = h => h.win.alert.mock.calls.flat();
// Funkcji dodanej przez tę zmianę nie ma w starszej wersji pliku; test ma wtedy pokazać objaw.
const jesliJest = (plik, nazwa) => plik.includes(`function ${nazwa}(`) ? funkcjaZ(plik, nazwa) : '';
afterEach(() => vi.unstubAllGlobals());

function przeplanowana(opcje, na = 'pro') {
  const h = kartaPoZmianiePlanu(opcje);
  expect(h.wpisz()).toBe(true);
  h.zmienPlan(na);
  expect(h.blokada()).toBe(true);
  return h;
}
// Po odświeżeniu strony: szkic z innego planu jest w sesji, a pola są puste.
function poOdswiezeniu({ zeSzkicem = true } = {}) {
  const h = kartaPoZmianiePlanu({ plan: 'pro' });
  h.szkicWSesji({ version: 1, _vildaGrowthPlan: 'free', name: 'Fikcyjna Ewa', user: { weight: 30 } });
  expect(h.zapisy.readMainSession()).toBeNull();
  if (!zeSzkicem) h.session.removeItem(SZKIC);
  expect(h.stan.getCurrentDecision().planConflict).toBe(zeSzkicem ? 'draft' : 'empty');
  return h;
}

const wizytaPacjenta = (patientId = PACJENT) => ({
  patientId, visitId: WIZYTA, snapshotId: 'fikcyjny-zapis', rev: 2, revisionCount: 1, clinicalDateISO: '2026-12-01',
  savedAtISO: '2026-12-01T10:00:00Z',
  payload: { version: 1, name: 'Fikcyjny Jan', user: { firstName: 'Jan', lastName: 'Fikcyjny', age: 10, weight: 40 },
    visit: { version: 1, visitId: WIZYTA, patientId, clinicalDateISO: '2026-12-01', createdAtISO: '2026-12-01T10:00:00Z', origin: 'explicit' } },
});

// Gabinet na karcie `h`: prawdziwa wizyta (vilda_home_encounter.js) i prawdziwe funkcje ekranu.
function gabinet(h, { dostep = KONTO, ekran = 'overview' } = {}) {
  const { win, doc, session } = h;
  Object.assign(win, {
    __VILDA_HOME_GABINET_PREVIEW__: true, VildaICD10Picker: {}, VildaDymek: { pokaz: vi.fn() },
    VildaHomePatient: { isInlineOpen: () => true, closeInline: () => true },
    applyLoadedData: dane => h.api.applyLoadedData(dane, h.opcje),
    VildaHomeVisitComparisonModel: { latest: (_id, rows) => rows[0] || null, clinicalDate: row => row.clinicalDateISO, measurementDate: row => row.clinicalDateISO },
  });
  Object.assign(win.VildaVault, { getPatientVisits: vi.fn(async id => [wizytaPacjenta(id)]), getPatient: vi.fn(async () => null),
    getLatestSnapshot: async () => null, visitContentDigest: async () => 'fikcyjny-skrot', restoreTrashedVisit: vi.fn() });
  vi.stubGlobal('document', doc);
  loadBrowserScript('vilda_visit_context.js', win);
  loadBrowserScript('vilda_home_encounter.js', win);
  // Jak na stronie: wczytanie przypisuje kartę, a jego dalszy krok wykonuje Gabinet.
  doc.addEventListener('vilda:patient-loaded', event => {
    session.setItem(KARTA, event.detail.patientId);
    win.VildaHomeEncounter.consumeChoice(event.detail, () => true, () => true, () => true, () => {});
  });
  const plik = zrodlo('vilda_home_gabinet.js');
  const ekrany = { showOverview: vi.fn(() => true), showAnalysis: vi.fn(() => true), resetRapidForm: vi.fn(() => true), showMessage: vi.fn() };
  const kontekst = vm.createContext({
    w: win, d: doc, account: KONTO, access: () => dostep, selecting: false, sequence: 0, screen: ekran, pendingOfficeRecord: null,
    target: session.getItem(KARTA), selected: () => session.getItem(KARTA), owns: id => !!id && dostep === KONTO && session.getItem(KARTA) === id,
    displayedVisit: null, historyView: null, setVisitMenu() {}, capturePatientScreen: () => () => true,
    header: { querySelector: () => ({ focus() {} }) }, detach: () => true, leaveRapidIntake: () => true, clearRegistration() {}, patientName: () => 'Fikcyjna Ewa',
    clearDirectoryReturn() {}, schedule() {}, ...ekrany,
  });
  vm.runInContext([jesliJest(plik, 'planBlocked'), funkcjaZ(plik, 'visitUnknown'), funkcjaZ(plik, 'openCard'),
    'async ' + funkcjaZ(plik, 'openPatient'), 'async ' + funkcjaZ(plik, 'editDisplayed'), 'async ' + funkcjaZ(plik, 'enterRapid')].join('\n'), kontekst);
  win.VildaHomeGabinet = { capturePatientScreen: () => () => true, openVisitHistory: vi.fn(() => true), openOverview: vi.fn() };
  return { ...ekrany, wizyta: win.VildaHomeEncounter,
    otworzKarte: sekcja => kontekst.openCard(sekcja), otworzPacjenta: (id, opcje) => kontekst.openPatient(id, opcje),
    szybkaSciezka: () => kontekst.enterRapid(),
    edytujPokazana(po) {
      kontekst.displayedVisit = { patientId: PACJENT, visitId: WIZYTA, snapshotId: 'fikcyjny-zapis', revision: 2 };
      return kontekst.editDisplayed(PACJENT, po);
    },
    historia() {
      expect(win.VildaHomeEncounter.history(session.getItem(KARTA), 'Fikcyjna Ewa')).toBe(true);
      return win.VildaHomeGabinet.openVisitHistory.mock.lastCall[1];
    } };
}
const niezmieniona = (h, karta) => {
  expect(h.wyczysc).not.toHaveBeenCalled();
  expect(h.blokada()).toBe(true);
  expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  expect(h.session.getItem(KARTA)).toBe(karta);
  expect(h.pola.weight.value).toBe('30');
  expect(komunikaty(h)).toEqual([]);
};
const wczytana = (h, g, id = PACJENT) => {
  expect(h.wyczysc).toHaveBeenCalledTimes(1);
  expect(h.okno()).toBeNull();
  expect(h.blokada()).toBe(false);
  expect(h.session.getItem(KARTA)).toBe(id);
  expect(g.wizyta.state(id)).toMatchObject({ visitId: WIZYTA, snapshotId: 'fikcyjny-zapis' });
  expect(komunikaty(h)).toEqual([]);
};

describe('Gabinet po zmianie planu', () => {
  it('„Otwórz kartę” pyta raz: „Anuluj” nic nie zmienia, „Odrzuć” pokazuje kartę z zapisaną wizytą', async () => {
    const h = przeplanowana({ pacjent: PACJENT }), g = gabinet(h);
    expect(g.otworzKarte('treatment')).toBe(true);
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    h.nacisnij('Anuluj');
    await chwila();
    niezmieniona(h, PACJENT);
    expect(g.showOverview).not.toHaveBeenCalled();

    expect(g.otworzKarte('treatment')).toBe(true);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    await vi.waitFor(() => expect(g.showOverview).toHaveBeenCalledWith('treatment', undefined));
    wczytana(h, g);
    expect(g.wizyta.state(PACJENT).mode).toBe('browse');
  });

  for (const [opis, pacjent, opcje] of [
    ['innego pacjenta z listy', POPRZEDNI, {}],
    ['pacjenta z listy bez otwartej karty', null, {}],
    ['dokumentu w otwartej karcie', PACJENT, { focusNoteId: 'fikcyjna-notatka' }],
  ]) it('otwarcie ' + opis + ' po odrzuceniu kończy się wczytaniem', async () => {
    const h = przeplanowana({ pacjent }), g = gabinet(h);
    const otwarcie = g.otworzPacjenta(PACJENT, opcje);
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    h.nacisnij(PRZEJDZ);
    expect(await otwarcie).toBe(true);
    wczytana(h, g);
    expect(g.showOverview).toHaveBeenCalledTimes(1);
  });

  for (const [opis, wczesniej, teraz] of [
    ['wizyta w edycji', { intent: 'edit', savedRow: wizytaPacjenta() }, {}],
    ['karta otwarta ponownie z menu', {}, { keepOpenChart: true }],
  ]) it(opis + ' nie zostaje na ekranie bez pytania, także po powrocie poprzedniego planu', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro', pacjent: PACJENT }), g = gabinet(h);
    h.win.VildaUnsavedGuard = { run: opcje => opcje.onProceed() };
    expect(await g.otworzPacjenta(PACJENT, wczesniej)).toBe(true);
    h.win.VildaUnsavedGuard = h.straznik;
    h.pola.weight.value = '30';
    expect(h.wpisz()).toBe(true);
    h.zmienPlan('free');
    h.zmienPlan('pro');
    expect(h.blokada()).toBe(true);
    g.showOverview.mockClear();

    const otwarcie = g.otworzPacjenta(PACJENT, teraz);
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    expect(g.showOverview).not.toHaveBeenCalled();
    h.nacisnij(PRZEJDZ);
    expect(await otwarcie).toBe(true);
    wczytana(h, g);
    expect(g.wizyta.state(PACJENT).mode).toBe('browse');
  });

  it('bez konfliktu otwarta karta nie jest wczytywana ponownie i nic nie pyta', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro', pacjent: PACJENT }), g = gabinet(h);
    expect(await g.otworzPacjenta(PACJENT)).toBe(true);
    h.win.VildaVault.getPatientVisits.mockClear();
    expect(await g.otworzPacjenta(PACJENT, { keepOpenChart: true })).toBe(true);
    expect(g.otworzKarte('antro')).toBe(true);
    expect(h.win.VildaVault.getPatientVisits).not.toHaveBeenCalled();
    expect(h.okno()).toBeNull();
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(komunikaty(h)).toEqual([]);
  });

  it('w planie bez Gabinetu „Otwórz kartę” nie przejmuje czynności', async () => {
    const h = przeplanowana({ plan: 'pro', pacjent: PACJENT }, 'free'), g = gabinet(h, { dostep: null });
    g.showOverview.mockReturnValue(false);
    expect(g.otworzKarte('antro')).toBe(false);
    await chwila();
    expect(h.okno()).toBeNull();
    niezmieniona(h, PACJENT);
  });

  it('Szybka ścieżka po odświeżeniu strony pyta o stary szkic, a bez szkicu nie pyta', async () => {
    const h = poOdswiezeniu(), g = gabinet(h, { ekran: 'start' });
    let wejscie = g.szybkaSciezka();
    await vi.waitFor(() => expect(h.przyciski()).toEqual([SZKIC_DALEJ, 'Anuluj']));
    h.nacisnij('Anuluj');
    expect(await wejscie).toBe(false);
    expect(g.resetRapidForm).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');

    wejscie = g.szybkaSciezka();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(SZKIC_DALEJ);
    expect(await wejscie).toBe(true);
    expect(g.resetRapidForm).toHaveBeenCalledTimes(1);
    expect(String(h.session.getItem(SZKIC))).not.toContain('Fikcyjna Ewa');
    expect(h.blokada()).toBe(false);
    expect(komunikaty(h)).toEqual([]);

    const pusta = poOdswiezeniu({ zeSzkicem: false }), bezSzkicu = gabinet(pusta, { ekran: 'start' });
    expect(await bezSzkicu.szybkaSciezka()).toBe(true);
    expect(pusta.okno()).toBeNull();
    expect(bezSzkicu.resetRapidForm).toHaveBeenCalledTimes(1);
  });

  for (const [opis, trwa, koniec] of [
    ['formularza', h => { h.win.__vildaPersistRestoring = true; }, h => { h.win.__vildaPersistRestoring = false; }],
    ['daty urodzenia', h => { h.win.VildaDobAge = { restorePending: () => true }; }, h => { h.win.VildaDobAge = { restorePending: () => false }; }],
  ]) it('Szybka ścieżka w czasie odtwarzania ' + opis + ' niczego nie usuwa i prosi o chwilę cierpliwości', async () => {
    const h = poOdswiezeniu(), g = gabinet(h, { ekran: 'start' });
    trwa(h);
    expect(await g.szybkaSciezka()).toBe(false);
    expect(h.okno()).toBeNull();
    expect(g.resetRapidForm).not.toHaveBeenCalled();
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
    expect(komunikaty(h)).toEqual(['Trwa przygotowanie lub zapis danych. Spróbuj ponownie za chwilę.']);
    koniec(h);
    const wejscie = g.szybkaSciezka();
    await vi.waitFor(() => expect(h.przyciski()).toEqual([SZKIC_DALEJ, 'Anuluj']));
    h.nacisnij(SZKIC_DALEJ);
    expect(await wejscie).toBe(true);
    expect(g.resetRapidForm).toHaveBeenCalledTimes(1);
  });

  it('„Edytuj wizytę” w otwartej karcie pyta o dane, a po odrzuceniu otwiera tę wizytę do edycji', async () => {
    const h = przeplanowana({ pacjent: PACJENT }), g = gabinet(h);
    const pierwsza = g.edytujPokazana();
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    h.nacisnij('Anuluj');
    expect(await pierwsza).toBe(false);
    niezmieniona(h, PACJENT);
    const druga = g.edytujPokazana('treatment');
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    expect(await druga).toBe(true);
    wczytana(h, g);
    expect(g.wizyta.state(PACJENT).mode).toBe('edit');
    expect(g.showAnalysis).toHaveBeenCalledTimes(1);
    expect(g.showOverview).toHaveBeenLastCalledWith('treatment');
    expect(g.showMessage.mock.calls.flat().filter(Boolean)).toEqual([]);
  });

  it('nowa wizyta otwarta przed zmianą planu nie każe czekać, tylko mówi, co zrobić', () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro', pacjent: PACJENT });
    const kontekst = vm.createContext({ w: h.win, active: () => true, working: { mode: 'new', snapshotId: null }, conflictSourceMessage: '' });
    vm.runInContext(funkcjaZ(zrodlo('vilda_home_encounter.js'), 'manualSaveReason'), kontekst);
    const powod = () => kontekst.manualSaveReason(PACJENT);
    expect(h.wpisz()).toBe(true);
    h.zmienPlan('free');
    h.zmienPlan('pro');
    expect(powod()).toBe('Dane wpisano w innym planie lub przed zalogowaniem. Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.');
    h.win.__vildaPersistRestoring = true;
    expect(powod()).toBe('Poczekaj na wczytanie danych wizyty.');
  });

  it('zapis i zakończenie wizyty w edycji podają powód zamiast rady, by sprawdzić formularz', () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro', pacjent: PACJENT });
    const kontekst = vm.createContext({});
    vm.runInContext(funkcjaZ(zrodlo('vilda_home_encounter.js'), 'unconfirmedVisitMessage'), kontekst);
    const komunikat = () => kontekst.unconfirmedVisitMessage(h.win.VildaDataImportExport);
    expect(h.wpisz()).toBe(true);
    expect(komunikat()).toBe('Nie można potwierdzić danych tej wizyty. Sprawdź formularz przed kolejną próbą.');
    h.zmienPlan('free');
    h.zmienPlan('pro');
    expect(komunikat()).toBe('Dane wpisano w innym planie lub przed zalogowaniem. Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.');
  });
});

describe('czynność, której po odrzuceniu nie da się dokończyć', () => {
  for (const [opis, wybierz] of [
    ['„Edytuj” w historii wizyt', historia => historia.onEdit(wizytaPacjenta(), () => true)],
    ['„Nowa wizyta” w historii wizyt', historia => historia.onStart(() => true)],
  ]) it(opis + ' mówi raz, że trzeba wybrać wizytę ponownie', async () => {
    const h = przeplanowana({ pacjent: PACJENT }), g = gabinet(h), historia = g.historia();
    let wynik = wybierz(historia);
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    h.nacisnij('Anuluj');
    expect(await wynik).toBe(false);
    niezmieniona(h, PACJENT);

    wynik = wybierz(historia);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    expect(await wynik).toBe(false);
    expect(h.session.getItem(KARTA)).toBeNull();
    expect(komunikaty(h)).toEqual([PONOW_WIZYTE]);
  });

  it('przywrócenie wizyty z kosza nie rusza kosza i mówi, że trzeba wybrać ponownie', async () => {
    const h = przeplanowana({ pacjent: PACJENT }), g = gabinet(h);
    const kosz = { patientId: PACJENT, visitId: WIZYTA, trashId: 'fikcyjny-kosz' };
    let wynik = g.wizyta.restoreTrashedVisit(PACJENT, kosz, () => true);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij('Anuluj');
    expect(await wynik).toBe(false);
    niezmieniona(h, PACJENT);

    wynik = g.wizyta.restoreTrashedVisit(PACJENT, kosz, () => true);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    expect(await wynik).toBe(false);
    expect(h.win.VildaVault.restoreTrashedVisit).not.toHaveBeenCalled();
    expect(komunikaty(h)).toEqual([PONOW_WIZYTE]);
  });

  it('okno związane z zamkniętą kartą i błąd odczytu mówią, że trzeba wybrać pacjenta ponownie', async () => {
    for (const psuj of [
      h => ({ isCurrent: () => h.session.getItem(KARTA) === POPRZEDNI }),
      h => { h.win.VildaVault.getPatientVisits.mockRejectedValue(new Error('fikcyjny błąd odczytu')); return {}; },
    ]) {
      const h = przeplanowana({ pacjent: POPRZEDNI }), g = gabinet(h);
      const otwarcie = g.otworzPacjenta(PACJENT, psuj(h));
      await vi.waitFor(() => expect(h.okno()).not.toBeNull());
      h.nacisnij(PRZEJDZ);
      expect(await otwarcie).toBe(false);
      expect(h.session.getItem(KARTA)).toBeNull();
      expect(komunikaty(h)).toEqual([PONOW_PACJENTA]);
    }
  });

  it('nie mówi o odrzuceniu, gdy nic nie odrzucono albo zmieniło się konto', async () => {
    const pusta = poOdswiezeniu({ zeSzkicem: false }), a = gabinet(pusta, { ekran: 'start' });
    pusta.win.VildaVault.getPatientVisits.mockRejectedValue(new Error('fikcyjny błąd odczytu'));
    expect(await a.otworzPacjenta(PACJENT)).toBe(false);
    expect(pusta.okno()).toBeNull();
    expect(komunikaty(pusta)).toEqual([]);

    const h = przeplanowana({ pacjent: POPRZEDNI }), b = gabinet(h);
    h.win.VildaVault.getPatientVisits.mockImplementation(async () => { h.zmienKonto('fikcyjne-inne-konto'); return [wizytaPacjenta()]; });
    const otwarcie = b.otworzPacjenta(PACJENT);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    expect(await otwarcie).toBe(false);
    expect(h.session.getItem(KARTA)).toBeNull();
    expect(komunikaty(h)).toEqual([]);
  });
});

// Podpowiedź pod polem nazwiska: wybór wczytuje zapisanego pacjenta (vilda_auth_ui.js).
function podpowiedz(h) {
  const { win } = h, plik = zrodlo('vilda_auth_ui.js'), od = plik.indexOf('function patientLoadCapture(');
  win.VildaVault.getPatient = vi.fn(async id => ({ patientId: id, snapshotCount: 1, snapshots: [{ savedAtISO: '2026-12-01T10:00:00Z', payload: wizytaPacjenta(id).payload }] }));
  win.applyLoadedData = vi.fn(dane => h.api.applyLoadedData(dane, h.opcje));
  // Wpisano tylko nazwisko: bez konfliktu taki wybór nie pyta o niezapisane dane.
  win.collectUserData = () => ({ name: h.pola.name.value, user: {} });
  win.VildaSaveStatusIndicator = { ...h.stan, getState: () => 'new_patient' };
  h.doc.addEventListener('vilda:patient-loaded', event => h.session.setItem(KARTA, event.detail.patientId));
  h.pola.name.value = 'Fikcyjny';
  const { ks, ko } = new Function('i', 'jt', 'bo', 'wo', 'currentPatientSuggestions', 'patientSuggestionDirectory', 'Ha', 'Bz0', 'Ua',
    `${plik.slice(od, plik.indexOf('var ws=', od))}\n${funkcjaZ(plik, 'ko')}\n${funkcjaZ(plik, 'ks')}\nreturn { ks, ko };`)(
    win, () => win.VildaVault, () => false, () => { throw new Error('To nie jest ta sama osoba.'); },
    () => true, {}, { includes: () => true }, () => false, () => {});
  return Object.assign(ks, { zListy: () => ko({ patientId: PACJENT, header: { name: 'Fikcyjny Jan' } }, { id: 'lastName' }) });
}

describe('podpowiedź po wpisaniu samego nazwiska', () => {
  it('w konflikcie planu pyta o dane z innego planu, a po odrzuceniu wczytuje wybraną osobę', async () => {
    const h = poOdswiezeniu(), wybierz = podpowiedz(h);
    wybierz(PACJENT, 'Fikcyjny Jan');
    await vi.waitFor(() => expect(h.przyciski()).toEqual([SZKIC_DALEJ, 'Anuluj']));
    h.nacisnij('Anuluj');
    await chwila();
    expect(h.win.applyLoadedData).not.toHaveBeenCalled();
    expect(h.pola.name.value).toBe('Fikcyjny');
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');

    wybierz(PACJENT, 'Fikcyjny Jan');
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(SZKIC_DALEJ);
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.win.applyLoadedData).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
    expect(String(h.session.getItem(SZKIC))).not.toContain('Fikcyjna Ewa');
    expect(komunikaty(h)).toEqual([]);
  });

  it('bez konfliktu nadal wczytuje od razu', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    podpowiedz(h)(PACJENT, 'Fikcyjny Jan');
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.okno()).toBeNull();
    expect(h.wyczysc).not.toHaveBeenCalled();
  });

  it('w konflikcie wybór z listy nie wpisuje nazwiska przed odpowiedzią na pytanie', async () => {
    const h = poOdswiezeniu(), wybierz = podpowiedz(h);
    wybierz.zListy();
    await vi.waitFor(() => expect(h.przyciski()).toEqual([SZKIC_DALEJ, 'Anuluj']));
    h.nacisnij('Anuluj');
    await chwila();
    expect(h.pola.name.value).toBe('Fikcyjny');
    expect(h.win.applyLoadedData).not.toHaveBeenCalled();

    wybierz.zListy();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(SZKIC_DALEJ);
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.win.applyLoadedData.mock.lastCall[0]).toMatchObject({ name: 'Fikcyjny Jan' });
  });

  it('bez konfliktu nazwisko z listy też wpisuje dopiero wczytanie karty', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    podpowiedz(h).zListy();
    expect(h.pola.name.value).toBe('Fikcyjny');
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.okno()).toBeNull();
    expect(h.win.applyLoadedData.mock.lastCall[0]).toMatchObject({ name: 'Fikcyjny Jan' });
  });
});

// „↗ Pokaż punkt leczenia” z Notatek (vilda_auth_ui.js). Wskazany punkt pamięta moduł leczenia
// (vilda_patient_treatment_ui.js) i zapomina go przy każdym wyczyszczeniu formularza.
function pokazPunkt(h, g) {
  const { win, doc } = h, leczenie = zrodlo('vilda_patient_treatment_ui.js');
  const pamiec = vm.createContext({ ghJump: null, GH_JUMP_MS: 20_000, ghOpened: new Map(), redrawGh: vi.fn() });
  vm.runInContext(['forgetGhOpened', 'showGhPoint'].map(nazwa => funkcjaZ(leczenie, nazwa)).join('\n'), pamiec);
  doc.addEventListener('vilda:patient-loaded', pamiec.forgetGhOpened);
  win.addEventListener('vilda:user-state-cleared', pamiec.forgetGhOpened);
  const popros = vi.fn((...dane) => pamiec.showGhPoint(...dane));
  win.VildaPatientTreatment = { showGhPoint: popros };
  const skocz = new Function('i', 'se', 'remSearchDropReturn', `${funkcjaZ(zrodlo('vilda_auth_ui.js'), 'Gr')}\nreturn Gr;`)(
    win, id => g.otworzPacjenta(id, { intent: 'browse', section: 'treatment' }), () => {});
  return { skocz: () => skocz(PACJENT, 'fikcyjny-punkt'), popros, punkt: () => pamiec.ghJump?.pointId ?? null };
}

describe('„Pokaż punkt leczenia” z notatki', () => {
  it('po odrzuceniu danych Karta właściwego pacjenta dalej wie, który punkt pokazać', async () => {
    const h = przeplanowana(), g = gabinet(h), skok = pokazPunkt(h, g);
    skok.skocz();
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    h.nacisnij(PRZEJDZ);
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    await chwila();
    expect(h.blokada()).toBe(false);
    expect(skok.punkt()).toBe('fikcyjny-punkt');
    expect(komunikaty(h)).toEqual([]);
  });

  it('„Anuluj” nie prosi o punkt drugi raz i niczego nie zmienia', async () => {
    const h = przeplanowana(), karta = h.session.getItem(KARTA), g = gabinet(h), skok = pokazPunkt(h, g);
    skok.skocz();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij('Anuluj');
    await chwila();
    expect(skok.popros).toHaveBeenCalledTimes(1);
    niezmieniona(h, karta);
  });

  it('bez konfliktu punkt jest wskazany raz, jak dotąd', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' }), g = gabinet(h), skok = pokazPunkt(h, g);
    skok.skocz();
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    await chwila();
    expect(skok.popros).toHaveBeenCalledTimes(1);
    expect(skok.punkt()).toBe('fikcyjny-punkt');
  });
});

// Pacjent wybrany na innej stronie: ta strona wczytuje go po otwarciu (vilda_chrome.js).
async function wybranyNaInnejStronie(h) {
  const { win } = h, plik = zrodlo('vilda_chrome.js');
  h.win.VildaVault.getPatient = vi.fn(async id => ({ patientId: id, snapshotCount: 1, snapshots: [{ savedAtISO: '2026-12-01T10:00:00Z', payload: wizytaPacjenta(id).payload }] }));
  win.applyLoadedData = vi.fn(dane => h.api.applyLoadedData(dane, h.opcje));
  win.VildaDataImportExport = { ...h.api, whenInitialMainSessionRestoreSettled: async () => ({ ready: true }) };
  h.doc.addEventListener('vilda:patient-loaded', event => h.session.setItem(KARTA, event.detail.patientId));
  const wybor = await installUiIntentFixture(win, win.VildaVault)('pending-patient-load', { patientId: PACJENT });
  expect(h.session.getItem('vilda:pendingPatientLoad')).toBe(wybor);
  const od = plik.indexOf('var re=!1,Gv_initialWait='), koniec = plik.indexOf('}var Ne=0;function ae(){', od);
  expect(od).toBeGreaterThan(0);
  expect(koniec).toBeGreaterThan(od);
  const wczytaj = new Function('r', 'o', 'Gv_dclDone', 'setTimeout', plik.slice(od, koniec + 1) + ';function ae(){return Ot()}return Ot;')(win, h.doc, () => true, setTimeout);
  wczytaj();
}

describe('pacjent wybrany na innej stronie', () => {
  it('w konflikcie planu wczytuje się dopiero po odrzuceniu danych', async () => {
    const h = przeplanowana();
    await wybranyNaInnejStronie(h);
    await vi.waitFor(() => expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']));
    expect(h.win.applyLoadedData).not.toHaveBeenCalled();
    niezmieniona(h, null);
    h.nacisnij(PRZEJDZ);
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.win.applyLoadedData).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
    expect(String(h.session.getItem(SZKIC))).not.toContain('Fikcyjna Ewa');
    expect(komunikaty(h)).toEqual([]);
  });

  it('„Anuluj” zostawia dane i nie wczytuje pacjenta', async () => {
    const h = przeplanowana();
    await wybranyNaInnejStronie(h);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij('Anuluj');
    await chwila();
    niezmieniona(h, null);
    expect(h.win.applyLoadedData).not.toHaveBeenCalled();
    expect(h.session.getItem('vilda:pendingPatientLoad')).toBeNull();
  });

  it('nowszy wybór po odrzuceniu danych przerywa wczytanie z komunikatem', async () => {
    const h = przeplanowana();
    await wybranyNaInnejStronie(h);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull());
    h.nacisnij(PRZEJDZ);
    expect(h.wybierz('fikcyjny-pacjent-nowszy')).toBeTruthy();
    await chwila();
    expect(h.win.applyLoadedData).not.toHaveBeenCalled();
    expect(h.session.getItem(KARTA)).toBeNull();
    expect(komunikaty(h)).toEqual([PONOW_PACJENTA]);
  });

  it('bez konfliktu wczytuje się jak dotąd, bez pytania', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    h.straznik.run = vi.fn();
    await wybranyNaInnejStronie(h);
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT));
    expect(h.straznik.run).not.toHaveBeenCalled();
    expect(h.wyczysc).not.toHaveBeenCalled();
  });
});

// Powłoka ma własny moduł szkicu, a czyści się w jej panelach (vilda_shell.js).
// Pacjent wybrany w panelu narzędzia (np. Klirens): pyta ten panel, a wczytuje Start (vilda_shell.js).
async function wybranyWNarzedziu(decyzja, wczytany) {
  const plik = zrodlo('vilda_shell.js'), konto = { userId: KONTO }, uwagi = vi.fn();
  const panel = { VildaSaveStatusIndicator: { getCurrentDecision: () => decyzja }, document: { querySelector: () => null },
    VildaUnsavedGuard: { run: vi.fn(opcje => opcje.onDiscard({ changes: false, clcr: false })) } };
  // Pokazany Start kończy odtwarzanie daty urodzenia dopiero w następnym zadaniu (vilda_dob_age.js).
  // Wcześniej jego strażnik odmawia, bo formularz jeszcze się przygotowuje.
  let odtwarzanie = false;
  const start = { document: { querySelector: () => ({}) }, VildaDobAge: { restorePending: () => odtwarzanie },
    VildaHomeGabinet: { openPatient: vi.fn(async () => wczytany && !odtwarzanie) } };
  const powloka = vm.createContext({
    a: { setTimeout, clearTimeout }, c: 'klirens', b: null, C: 1, ht: 20, Sn_request: null, Sn_pendingBack: null, Sn_homeReturn: null,
    Sm_leaveLab: () => true, Sn_hasHomeNavigation: () => true, Gp_w: () => panel, mt: () => start, Ss_patientId: () => null,
    Sp_account: () => konto, Sp_sameAccount: () => true, Sn_patientSourceAccount: () => () => true, Sw_capture: () => ({}), Sw_current: () => true,
    Sn_cancelRequest() {}, Sn_keepChartAddress() {}, Sn_visitSwitch: async () => null, Sn_homeNotice: uwagi,
    pokazano() { odtwarzanie = true; setTimeout(() => { odtwarzanie = false; }, 0); },
  });
  vm.runInContext(`${funkcjaZ(plik, 'Sn_keepDirectoryHere')}\n${funkcjaZ(plik, 'Sn_homePatient')}
    function P(trasa,_historia,_cel,prosba){c=trasa;prosba.activationReady=true;pokazano()} function Ft(){c='klirens'}`, powloka);
  const wynik = await powloka.Sn_homePatient('card', PACJENT, { intent: 'browse' });
  expect(start.VildaHomeGabinet.openPatient).toHaveBeenCalledTimes(1);
  return { wynik, uwagi: uwagi.mock.calls.flat(), panel: powloka.c };
}

describe('pacjent wybrany w panelu narzędzia', () => {
  const konflikt = { ready: false, state: 'hidden', planConflict: 'draft' };
  it('gdy po odrzuceniu danych karta się nie otworzy, lekarz wie, że ma wybrać ponownie', async () => {
    expect(await wybranyWNarzedziu(konflikt, false)).toEqual({ wynik: false, uwagi: [PONOW_PACJENTA], panel: 'klirens' });
  });

  it('Start otwiera kartę dopiero po odtworzeniu daty urodzenia, więc wybór dochodzi do końca', async () => {
    expect(await wybranyWNarzedziu(konflikt, true)).toEqual({ wynik: true, uwagi: [], panel: 'start' });
  });

  it('wybór bez odrzuconych danych nie daje komunikatu', async () => {
    for (const decyzja of [{ ready: false, state: 'hidden', planConflict: 'empty' }, { ready: true, state: 'dirty' }])
      expect(await wybranyWNarzedziu(decyzja, false)).toEqual({ wynik: false, uwagi: [], panel: 'klirens' });
  });
});

describe('powłoka po wyczyszczeniu panelu', () => {
  function powloka() {
    const h = przeplanowana(), dokument = new EventTarget(), okno = new EventTarget();
    const panel = { frame: { contentDocument: dokument, contentWindow: okno } };
    const kontekst = vm.createContext({ a: h.win, l: { docpro: panel, start: {} }, c: 'docpro', Sp_loadStamp: null, Sc_sync: vi.fn(), Sw_storeDraftProof: vi.fn() });
    vm.runInContext(funkcjaZ(zrodlo('vilda_shell.js'), 'Sc_watch'), kontekst);
    kontekst.Sc_watch(panel, dokument);
    kontekst.Sc_sync.mockClear();
    return { h, dokument, okno, kontekst };
  }

  it('też przestaje blokować szkic, a kontekst pacjenta zmienia się jak dotąd', () => {
    for (const cel of ['dokument', 'okno']) {
      const p = powloka();
      p.h.session.removeItem(SZKIC);
      p[cel].dispatchEvent(new Event('vilda:user-state-cleared'));
      expect(p.h.blokada()).toBe(false);
      expect(p.kontekst.Sc_sync.mock.calls).toEqual([[true, null]]);
    }
  });

  it('blokuje dalej, gdy szkic z innego planu nadal jest w sesji albo panel nie jest widoczny', () => {
    const zeSzkicem = powloka();
    zeSzkicem.dokument.dispatchEvent(new Event('vilda:user-state-cleared'));
    expect(zeSzkicem.h.blokada()).toBe(true);
    const ukryty = powloka();
    ukryty.h.session.removeItem(SZKIC);
    ukryty.kontekst.c = 'start';
    ukryty.dokument.dispatchEvent(new Event('vilda:user-state-cleared'));
    expect(ukryty.h.blokada()).toBe(true);
    expect(ukryty.kontekst.Sc_sync).not.toHaveBeenCalled();
  });
});
