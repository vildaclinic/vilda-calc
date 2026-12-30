import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WYLOGUJ-PYTANIE (docs/clinical/ALGORITHMS.md): „Wyloguj się” pyta o niezapisane zmiany.
// Prawdziwy strażnik vilda_unsaved_guard.js, atrapy stanu zapisu, sejfu i powłoki. Dane fikcyjne.
function lekkiDokument() {
  const doc = atrapaDokumentu();
  doc.head = doc.documentElement.insertBefore(doc.createElement('head'), doc.body);
  // Atrapa nie zdejmuje słuchaczy, więc zdjęty słuchacz przestaje tu odpowiadać.
  const zdjete = new Set(), dodaj = doc.addEventListener;
  doc.addEventListener = (typ, fn) => dodaj(typ, event => { if (!zdjete.has(fn)) fn(event); });
  doc.removeEventListener = (typ, fn) => { zdjete.add(fn); };
  doc.createTextNode = value => { const span = doc.createElement('span'); span.textContent = value; return span; };
  // Dokument atrapy nie zna list selektorów: ramki powłoki i otwarte edytory test podaje wprost.
  doc.edytory = [];
  doc.querySelector = () => null;
  doc.querySelectorAll = selector => /appPanes/.test(selector) ? [] : doc.edytory;
  return doc;
}

// Okna edycji: prawdziwa lista okien i prawdziwe zapamiętywanie pól z vilda_chrome.js.
const CHROME = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const ZRODLO_OKIEN = CHROME.match(/^var Cm_editors=[\s\S]*?^\["pointerdown".*$/m)[0];
function oknaStrony() {
  const sluchacze = {};
  const lista = new Function('r', `${ZRODLO_OKIEN}; return Cm_editors;`)({ addEventListener: (typ, fn) => { sluchacze[typ] = fn; } });
  return { lista, ruch: (typ, cel) => sluchacze[typ]({ type: typ, target: cel }) };
}

function srodowisko({ stan = 'dirty', gotowy = true, powloka = null, pamiec = {}, klirens = false, konflikt = null } = {}) {
  const doc = lekkiDokument(), strona = oknaStrony(), blokady = [], zapisy = [], magazyn = new Map(Object.entries(pamiec));
  const steruj = { stan, gotowy, trwaZapis: false, konflikt, klirens, zapisz: () => Promise.resolve({ saved: true, patientId: 'fikcyjna', snapshotId: 'fikcyjny-zapis' }) };
  let zakres = {};
  const indicator = {
    getCurrentDecision: () => ({ ready: steruj.gotowy, state: steruj.stan, scope: zakres, ...(steruj.konflikt ? { planConflict: steruj.konflikt } : {}) }),
    isCurrentDecision: scope => steruj.gotowy && scope === zakres,
    isCurrentDecisionOwner: () => true,
    isCurrentDecisionAfterSave: (scope, receipt) => receipt.saved === true && scope === zakres,
    getLastPatientName: () => 'Fikcyjna Lena',
  };
  const vault = { isUnlocked: () => true, onLock: fn => blokady.push(fn), isCloudOnlyMode: () => false, isEphemeralMode: () => false };
  const win = {
    document: doc, setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, alert: vi.fn(),
    VildaVault: vault, VildaSaveStatusIndicator: indicator,
    VildaDataImportExport: { saveUserDataWithReceipt: vi.fn(() => { zapisy.push('formularz'); return steruj.zapisz(); }), isSaveUserDataPending: () => steruj.trwaZapis },
    VildaPersistence: { readMainSession: () => null },
    ClcrVisitSave: { hasUnsavedMeasurement: () => steruj.klirens },
    sessionStorage: { getItem: key => magazyn.get(key) ?? null, setItem: vi.fn(), removeItem: vi.fn() },
    VildaChrome: { editors: strona.lista },
  };
  win.parent = win;
  if (powloka) win.VildaShell = { protokolPanelu: 1, isMenuSaving: () => false, getLabClearState: () => 'ready', getSignOutSource: () => powloka(win), ...powloka.dodatki };
  loadBrowserScript('vilda_unsaved_guard.js', win);
  const wynik = { wyloguj: vi.fn(), zostan: vi.fn() };
  return {
    win, doc, vault, steruj, wynik, zapisy, indicator, ruch: strona.ruch,
    kliknij: () => win.VildaUnsavedGuard.signOut({ vault, onProceed: wynik.wyloguj, onCancel: wynik.zostan }),
    okno: () => doc.body.querySelector('[role="dialog"]'),
    tresc: () => doc.body.querySelector('[role="dialog"]')?.textContent || '',
    przyciski: () => doc.body.querySelectorAll('button').filter(node => !node.hidden).map(node => node.textContent),
    nacisnij: tekst => doc.body.querySelectorAll('button').find(node => node.textContent === tekst && !node.hidden).click(),
    zablokuj: reason => blokady.forEach(fn => fn(reason)),
    nowyStan: (nowy, gotowosc = true) => { zakres = {}; steruj.stan = nowy; steruj.gotowy = gotowosc; },
  };
}
const chwila = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); for (let i = 0; i < 8; i += 1) await Promise.resolve(); };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('P-WYLOGUJ-PYTANIE — kiedy pyta', () => {
  it.each(['saved', 'hidden'])('stan %s: wylogowuje od razu, bez okna', stan => {
    const h = srodowisko({ stan });
    h.kliknij();
    expect(h.okno()).toBeNull();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('niezapisane zmiany: okno z zapisem, odrzuceniem i powrotem; drugie kliknięcie nie otwiera drugiego', () => {
    const h = srodowisko();
    h.kliknij(); h.kliknij();
    expect(h.doc.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(h.tresc()).toContain('Zapisać zmiany przed wylogowaniem?');
    expect(h.tresc()).toContain('Fikcyjna Lena');
    expect(h.przyciski()).toEqual(['Zapisz i wyloguj się', 'Odrzuć zmiany i wyloguj się', 'Wróć']);
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    h.nacisnij('Wróć');
    expect(h.okno()).toBeNull();
    expect([h.wynik.wyloguj.mock.calls.length, h.wynik.zostan.mock.calls.length, h.zapisy.length]).toEqual([0, 1, 0]);
    h.kliknij(); h.nacisnij('Odrzuć zmiany i wyloguj się');
    expect([h.wynik.wyloguj.mock.calls.length, h.zapisy.length]).toEqual([1, 0]);
  });

  it('nowy pacjent bez karty ma własne brzmienie', () => {
    const h = srodowisko({ stan: 'new_patient' });
    h.kliknij();
    expect(h.tresc()).toContain('Zapisać wpisane dane przed wylogowaniem?');
    expect(h.przyciski()).toEqual(['Zapisz nowego i wyloguj się', 'Odrzuć dane i wyloguj się', 'Wróć']);
  });

  it('samo obliczenie Klirensu: okno je nazywa i nie proponuje zapisu, którego nie ma', () => {
    const h = srodowisko({ stan: 'saved', klirens: true });
    h.kliknij();
    expect(h.tresc()).toContain('Do zapisania zostało: obliczenie Klirensu.');
    expect(h.przyciski()).toEqual(['Wyloguj się bez zapisu', 'Wróć']);
  });

  it('dane z innego planu: jedno pytanie, wyłącznie odrzucenie', () => {
    const h = srodowisko({ stan: 'hidden', gotowy: false, konflikt: 'draft' });
    h.kliknij();
    expect(h.tresc()).toContain('Odrzucić te dane i wylogować się?');
    expect(h.przyciski()).not.toContain('Zapisz i wyloguj się');
    expect(h.doc.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });
});

describe('P-WYLOGUJ-PYTANIE — szkic z innego planu', () => {
  it.each([
    [{ from: 'pro' }, 'W tej karcie przeglądarki czeka niezapisany szkic z planu PRO. Dopóki go nie odrzucisz, nie zapiszesz nowych danych. '],
    [{ from: 'free', returned: true }, 'W tej karcie przeglądarki czeka niezapisany szkic. Aby do niego wrócić, wybierz „Anuluj” i odśwież stronę. '],
  ])('%o: okno mówi o szkicu, a nie o danych w formularzu', (szkic, poczatek) => {
    const h = srodowisko({ stan: 'hidden', gotowy: false, konflikt: 'draft' });
    h.win.VildaPersistence.keptGrowthDraft = () => ({ id: 'fikcyjny', ...szkic });
    h.kliknij();
    expect(h.okno().getAttribute('aria-label')).toBe('Odrzucić szkic i wylogować się?');
    expect(h.tresc()).toContain(poczatek + 'Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. Zapisane karty pacjentów się nie zmienią.');
    expect(h.przyciski()).toEqual(['Odrzuć szkic i wyloguj się', 'Anuluj']);
    h.nacisnij('Anuluj');
    expect([h.wynik.zostan.mock.calls.length, h.wynik.wyloguj.mock.calls.length]).toEqual([1, 0]);
    h.kliknij(); h.nacisnij('Odrzuć szkic i wyloguj się');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });
});

describe('P-WYLOGUJ-PYTANIE — zapis', () => {
  it('wylogowuje dopiero po potwierdzonym zapisie', async () => {
    let potwierdz;
    const h = srodowisko();
    h.steruj.zapisz = () => new Promise(resolve => { potwierdz = resolve; });
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    await chwila(1000);
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    potwierdz({ saved: true, patientId: 'fikcyjna', snapshotId: 'fikcyjny-zapis' });
    await chwila();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    expect(h.okno()).toBeNull();
  });

  it.each([
    ['odmowa', () => Promise.resolve({ saved: false })],
    ['potwierdzenie z numerem pacjenta, ale bez zapisu', () => Promise.resolve({ saved: false, patientId: 'fikcyjna' })],
    ['błąd', () => Promise.reject(new Error('Fikcyjny błąd zapisu'))],
    ['brak odpowiedzi', () => new Promise(() => {})],
  ])('%s: lekarz zostaje z komunikatem i nadal może się wylogować', async (_, zapisz) => {
    const h = srodowisko();
    h.steruj.zapisz = zapisz;
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    await chwila(9000);
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    expect(h.doc.body.querySelector('[role="alert"]').textContent).not.toBe('');
    h.nacisnij('Odrzuć zmiany i wyloguj się');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('po odmowie ten sam przycisk od razu zapisuje jeszcze raz, a formularz zmieniony w międzyczasie pyta od nowa', async () => {
    const po = async zmieniony => {
      const h = srodowisko(), udany = h.steruj.zapisz;
      h.steruj.zapisz = async () => ({ saved: false });
      h.kliknij(); h.nacisnij('Zapisz i wyloguj się'); await chwila();
      // Nieudany zapis publikuje nowy stan wskaźnika, choć treść formularza jest ta sama.
      h.nowyStan('dirty'); h.steruj.zapisz = udany;
      h.indicator.getUnchangedDecisionAfterSaveError = () => zmieniony ? null : h.indicator.getCurrentDecision();
      h.nacisnij('Zapisz i wyloguj się'); await chwila(); return h;
    };
    const ten = await po(false);
    expect([ten.zapisy.length, ten.wynik.wyloguj.mock.calls.length]).toEqual([2, 1]);
    const inny = await po(true);
    expect([inny.zapisy.length, inny.wynik.wyloguj.mock.calls.length]).toEqual([1, 0]);
    expect(inny.przyciski()).toContain('Zapisz i wyloguj się');
  });

  it('nowy pacjent z Szybkiej ścieżki: zapis wylogowuje po potwierdzeniu, odmowa zostawia lekarza, a zapis bez odpowiedzi nie blokuje wylogowania', async () => {
    let zakoncz, odrzuc;
    const h = srodowisko({ stan: 'new_patient' });
    const szkic = { current: () => true, hasDraft: () => true, clear() {}, save: vi.fn(() => new Promise((resolve, reject) => { zakoncz = resolve; odrzuc = reject; })) };
    h.win.VildaHomeGabinet = { captureRapidClear: () => szkic };
    const zapisz = () => { h.kliknij(); h.nacisnij('Zapisz nowego i wyloguj się'); };
    zapisz(); expect(h.okno()).toBeNull();
    zakoncz(null); await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    zapisz(); odrzuc(new Error('Fikcyjny błąd')); await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    zapisz(); await chwila(60_000);
    h.kliknij(); expect(h.okno()).not.toBeNull();
    zakoncz({ saved: true }); await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    h.nacisnij('Odrzuć dane i wyloguj się');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    const drugi = srodowisko({ stan: 'new_patient' });
    drugi.win.VildaHomeGabinet = { captureRapidClear: () => ({ ...szkic, save: async () => ({ saved: true }) }) };
    drugi.kliknij(); drugi.nacisnij('Zapisz nowego i wyloguj się'); await chwila();
    expect(drugi.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('gdy zapis zadaje w formularzu własne pytanie, okno ustępuje i nie odlicza czasu', async () => {
    let potwierdz;
    const h = srodowisko();
    h.steruj.zapisz = () => new Promise(resolve => { potwierdz = resolve; });
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    h.doc.edytory = [{ getClientRects: () => [{}] }];
    await chwila(200);
    expect(h.doc.body.querySelector('[data-vilda-sign-out]').hidden).toBe(true);
    await chwila(60_000);
    expect(h.doc.body.querySelector('[role="alert"]').textContent).toBe('');
    h.doc.edytory = [];
    await chwila(200);
    expect(h.doc.body.querySelector('[data-vilda-sign-out]').hidden).toBe(false);
    potwierdz({ saved: true, patientId: 'fikcyjna', snapshotId: 'fikcyjny-zapis' });
    await chwila();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('formularz w innym panelu zapisuje polecenie powłoki, a nie schowany panel', async () => {
    const zapisz = vi.fn(async () => true);
    const h = srodowisko({ powloka: win => ({ win, visible: false, klirens: null, save: zapisz }) });
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    await chwila();
    expect(zapisz).toHaveBeenCalledTimes(1);
    expect(h.zapisy).toEqual([]);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('schowany formularz bez drogi zapisu: okno odsyła do formularza i pozwala się wylogować', () => {
    const h = srodowisko({ powloka: win => ({ win, visible: false, klirens: null, save: null }) });
    h.kliknij();
    expect(h.tresc()).toContain('wybierz „Wróć” i otwórz formularz');
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
  });

  it('wizyta, której nie da się tu zapisać: okno podaje powód i skutek wylogowania', () => {
    const h = srodowisko();
    h.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    h.win.VildaDataImportExport.getHomeVisitSaveAction = () => ({ reason: 'Wróć do Gabinetu i sprawdź wersję wizyty przed zapisem.' });
    h.kliknij();
    expect(h.tresc()).toContain('Wylogować się bez zapisania zmian?');
    expect(h.tresc()).toContain('Wróć do Gabinetu i sprawdź wersję wizyty przed zapisem. Wylogowanie usunie te zmiany.');
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
  });

  it('„Komputer w pracy”: po zapisie czeka na wysłanie do chmury, a awarię sieci pokazuje', async () => {
    const h = srodowisko();
    h.vault.isCloudOnlyMode = () => true;
    h.win.VildaSync = { syncPush: vi.fn().mockRejectedValueOnce(new Error('Brak sieci')).mockResolvedValue({ action: 'uploaded' }) };
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    expect(h.tresc()).toContain('Nie udało się wysłać danych do chmury');
    // Zapis w karcie już jest: okno nie mówi dłużej o „niezapisanych zmianach”.
    expect(h.okno().getAttribute('aria-label')).toBe('Dane czekają na wysłanie do chmury');
    expect(h.tresc()).not.toMatch(/nie zapisano w karcie|Zapisać zmiany/);
    expect(h.przyciski()).toContain('Wyloguj się mimo to');
    h.nacisnij('Wyślij ponownie i wyloguj się');
    await chwila();
    expect(h.zapisy).toHaveLength(1);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });
});

describe('P-WYLOGUJ-PYTANIE — niepewny stan', () => {
  it('trwający zapis: chwilę czeka, a potwierdzony zapis wylogowuje bez okna', async () => {
    const h = srodowisko({ stan: 'saving', gotowy: false });
    h.steruj.trwaZapis = true;
    h.kliknij();
    await chwila(300);
    expect(h.okno()).toBeNull();
    h.steruj.trwaZapis = false; h.nowyStan('saved');
    await chwila(200);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('długi zapis: okno ostrzega, znika po potwierdzeniu, a „mimo to” działa zawsze', async () => {
    const h = srodowisko({ stan: 'saving', gotowy: false });
    h.steruj.trwaZapis = true;
    h.kliknij();
    await chwila(1000);
    expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
    expect(h.przyciski()).toEqual(['Wyloguj się mimo to', 'Wróć']);
    h.steruj.trwaZapis = false; h.nowyStan('saved');
    await chwila(300);
    expect(h.okno()).toBeNull();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    const drugi = srodowisko({ stan: 'saving', gotowy: false });
    drugi.steruj.trwaZapis = true;
    drugi.kliknij(); await chwila(1000);
    drugi.nacisnij('Wyloguj się mimo to');
    expect(drugi.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('zamiana okna nie przyjmuje kliknięcia przeznaczonego dla poprzedniego', async () => {
    const h = srodowisko({ stan: 'saving', gotowy: false });
    h.steruj.trwaZapis = true;
    h.kliknij(); await chwila(1000);
    h.steruj.trwaZapis = false; h.nowyStan('dirty');
    await chwila(300);
    const odrzuc = h.doc.body.querySelectorAll('button').find(node => node.textContent === 'Odrzuć zmiany i wyloguj się');
    expect(odrzuc.disabled).toBe(true);
    await chwila(800);
    expect(odrzuc.disabled).toBe(false);
  });

  it('panel, którego nie da się odczytać: znacznik sesji wystarcza do pytania i do wylogowania', () => {
    const niezapisane = srodowisko({ powloka: () => ({ win: null, visible: false, klirens: null, save: null }), pamiec: { 'vilda-save-ref-v1': '{"dirty":true}' } });
    niezapisane.kliknij();
    expect(niezapisane.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
    niezapisane.nacisnij('Odrzuć zmiany i wyloguj się');
    expect(niezapisane.wynik.wyloguj).toHaveBeenCalledTimes(1);
    const czysto = srodowisko({ powloka: () => ({ win: null, visible: false, klirens: null, save: null }) });
    czysto.kliknij();
    expect(czysto.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('awaria powłoki przy odczycie nie pomija pytania i nie zamyka drogi do wylogowania', async () => {
    const h = srodowisko({ powloka: () => { throw new Error('Fikcyjna awaria'); }, pamiec: { vildaCurrentPatientId: 'fikcyjna' } });
    h.kliknij(); await chwila(1000);
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    h.nacisnij('Wyloguj się mimo to');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });
});

describe('P-WYLOGUJ-PYTANIE — kliknięcie tuż po odświeżeniu strony', () => {
  const otwarty = { vildaCurrentPatientId: 'fikcyjna', 'vilda-save-ref-v1': '{"fp":"x","dirty":false}' };
  // Formularz jest jeszcze pusty, a znacznik mówi „zapisano”.
  function poOdswiezeniu({ pamiec = otwarty, odtwarza = true, powloka = null } = {}) {
    const h = srodowisko({ stan: 'hidden', gotowy: false, pamiec, powloka });
    h.odtwarza = odtwarza;
    h.win.VildaDataImportExport.isMainSessionRestorePending = () => h.odtwarza;
    return h;
  }
  it.each([['strona', null], ['powłoka', win => ({ win, visible: true, klirens: null, save: null })]])(
    '%s: czeka na formularz, a gdy wrócił w nim niezapisany wpis, proponuje zapis', async (_, powloka) => {
      const h = poOdswiezeniu({ powloka });
      h.kliknij(); await chwila(1000);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
      h.odtwarza = false; h.nowyStan('dirty'); await chwila(300);
      expect(h.przyciski()).toEqual(['Zapisz i wyloguj się', 'Odrzuć zmiany i wyloguj się', 'Wróć']);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    });

  it('bez zmian: szybkie odtworzenie nie pokazuje okna, przy długim okno samo znika; niczego nie wysyła do chmury', async () => {
    for (const [ms, bylo] of [[300, false], [3000, true]]) {
      const h = poOdswiezeniu();
      h.vault.isCloudOnlyMode = () => true;
      h.win.VildaSync = { syncPush: vi.fn() };
      h.kliknij(); await chwila(ms);
      expect(h.okno() !== null).toBe(bylo);
      h.odtwarza = false; h.nowyStan('saved'); await chwila(300);
      expect([h.okno(), h.wynik.wyloguj.mock.calls.length, h.win.VildaSync.syncPush.mock.calls.length]).toEqual([null, 1, 0]);
    }
  });

  it('odtwarzanie, które się nie kończy, nie zamyka drogi do wylogowania', async () => {
    const h = poOdswiezeniu();
    h.kliknij(); await chwila(120_000);
    expect(h.przyciski()).toEqual(['Wyloguj się mimo to', 'Wróć']);
    h.nacisnij('Wyloguj się mimo to');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('bez otwartego pacjenta, po zakończonym odtwarzaniu i przy schowanym formularzu wylogowuje od razu', () => {
    for (const opcje of [{ pamiec: {} }, { odtwarza: false }, { powloka: win => ({ win, visible: false, klirens: null, save: null }) }]) {
      const h = poOdswiezeniu(opcje);
      h.kliknij();
      expect([h.okno(), h.wynik.wyloguj.mock.calls.length]).toEqual([null, 1]);
    }
  });

  // Zanim konto otworzy się w panelu, pusty formularz zgłasza gotowy odczyt „brak danych”.
  it.each(['konto w panelu jeszcze się otwiera', 'panel kończy uruchamianie'])('%s: pusty formularz nie jest odpowiedzią', async etap => {
    for (const [stan, pyta] of [['dirty', true], ['saved', false]]) {
      const panel = {};
      const h = poOdswiezeniu({ odtwarza: false, powloka: win => ({ win: Object.assign(panel, { ...win, ...panel }), visible: true, klirens: null, save: null }) });
      let otwarty = false;
      if (etap.startsWith('konto')) panel.VildaVault = { ...h.vault, isUnlocked: () => otwarty };
      else panel.VildaAuthUI = { isBootReady: () => otwarty };
      h.nowyStan('hidden'); h.kliknij(); await chwila(1000);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
      // Przejście do odtwarzania nie może zamknąć okna wylogowaniem.
      otwarty = true; h.odtwarza = true; h.nowyStan('hidden', false); await chwila(600);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      h.odtwarza = false; h.nowyStan(stan); await chwila(300);
      expect([h.przyciski().includes('Zapisz i wyloguj się'), h.wynik.wyloguj.mock.calls.length]).toEqual([pyta, pyta ? 0 : 1]);
    }
  });

  it('powłoka z Klirensem na ekranie: rozstrzyga formularz Klirensu, a nie schowany Start', async () => {
    for (const start of ['saved', 'hidden']) for (const [stan, pyta] of [['dirty', true], ['saved', false]]) {
      let odtwarza = true, gotowy = false;
      const klirens = { document: { readyState: 'complete', URL: 'https://vilda.test/kalkulator-klirens.html', getElementById: id => id === 'weight' ? { value: odtwarza ? '' : '31.5' } : null },
        VildaDataImportExport: { isMainSessionRestorePending: () => odtwarza },
        VildaSaveStatusIndicator: { getCurrentDecision: () => ({ ready: gotowy, state: gotowy ? stan : 'hidden', scope: {} }) } };
      const h = poOdswiezeniu({ odtwarza: false, powloka: win => ({ win, visible: false, klirens, save: null }) });
      h.vault.isCloudOnlyMode = () => true;
      h.nowyStan(start); h.kliknij(); await chwila(1000);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
      // Pola już wróciły, a porównanie z zapisem jeszcze trwa.
      odtwarza = false; await chwila(600);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      gotowy = true; await chwila(300);
      expect([h.okno() !== null, h.wynik.wyloguj.mock.calls.length]).toEqual([pyta, pyta ? 0 : 1]);
      if (pyta) expect(h.tresc()).toContain('Niezapisane zmiany');
    }
  });

  it('pola wypełnione tuż przed końcem odtwarzania to jeszcze nie zapis: bez zbędnego okna wysyłania do chmury', async () => {
    const h = poOdswiezeniu();
    h.vault.isCloudOnlyMode = () => true;
    h.win.VildaSync = { syncPush: vi.fn() };
    h.doc.getElementById = id => id === 'weight' ? { value: '29.5' } : null;
    h.kliknij(); await chwila(1000);
    h.odtwarza = false; await chwila(300);
    h.nowyStan('saved'); await chwila(300);
    expect([h.okno(), h.wynik.wyloguj.mock.calls.length, h.win.VildaSync.syncPush.mock.calls.length]).toEqual([null, 1, 0]);
  });

  it('strona z formularzem dopiero się wczytuje i nie ma jeszcze modułu zapisu: też czeka', async () => {
    const h = poOdswiezeniu();
    delete h.win.VildaSaveStatusIndicator; delete h.win.VildaDataImportExport; h.doc.readyState = 'loading';
    h.kliknij(); await chwila(1000);
    expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
    h.doc.readyState = 'complete'; h.win.VildaSaveStatusIndicator = h.indicator; h.nowyStan('dirty'); await chwila(300);
    expect(h.przyciski()).toContain('Zapisz i wyloguj się');
  });
});

describe('P-WYLOGUJ-PYTANIE — zapis wizyty już trwa', () => {
  it('okno czeka na jego wynik zamiast proponować drugi zapis, a potem pyta tylko o to, co zostało', async () => {
    for (const powloka of [null, win => ({ win, visible: true, klirens: null, save: null, busy: win.zajety })]) {
      const h = srodowisko({ powloka });
      const trwa = value => { h.win.zajety = value; h.win.VildaHomeEncounter = { state: () => ({ busy: powloka ? false : value }) }; };
      trwa(true); h.kliknij();
      expect(h.okno()).toBeNull();
      await chwila(1000);
      expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
      expect(h.przyciski()).toEqual(['Wyloguj się mimo to', 'Wróć']);
      trwa(false); await chwila(300);
      expect(h.tresc()).toContain('Zapisać zmiany przed wylogowaniem?');
      h.nacisnij('Wróć');
      trwa(true); h.kliknij(); await chwila(1000);
      trwa(false); h.nowyStan('saved'); await chwila(300);
      expect([h.wynik.wyloguj.mock.calls.length, h.zapisy.length]).toEqual([1, 0]);
    }
  });

  it('wczytywanie wizyty bez niezapisanych zmian nie otwiera okna', () => {
    const h = srodowisko({ stan: 'saved' });
    h.win.VildaHomeEncounter = { state: () => ({ busy: true }) }; h.kliknij();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('Szybka ścieżka w trakcie zapisu albo z niepotwierdzonym rozpoznaniem: okno nie mówi, że karty nie ma', async () => {
    const h = srodowisko({ stan: 'new_patient' }); let szkic = true;
    h.win.VildaHomeGabinet = { captureRapidClear: () => null, hasRapidDraft: () => szkic };
    h.kliknij(); await chwila(1000);
    expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
    expect(h.tresc()).not.toMatch(/Nowy pacjent|nie są jeszcze zapisane/);
    szkic = false; h.nowyStan('saved'); await chwila(300);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    // Zmiany w otwartej karcie nadal mają własne pytanie z zapisem.
    const karta = srodowisko();
    karta.win.VildaHomeGabinet = { captureRapidClear: () => null, hasRapidDraft: () => true };
    karta.kliknij();
    expect(karta.przyciski()).toContain('Zapisz i wyloguj się');
    // Schowany formularz odsyła do siebie, a dane z innego planu mają tylko odrzucenie.
    const schowana = srodowisko({ stan: 'new_patient', powloka: win => ({ win, visible: false, klirens: null, save: null }) });
    const plan = srodowisko({ stan: 'new_patient', gotowy: false, konflikt: 'context' });
    plan.steruj.trwaZapis = true;
    for (const inne of [schowana, plan]) { inne.win.VildaHomeGabinet = { captureRapidClear: () => null, hasRapidDraft: () => true }; inne.kliknij(); }
    expect(schowana.tresc()).toContain('wybierz „Wróć” i otwórz formularz');
    expect(plan.tresc()).toContain('Odrzucić te dane i wylogować się?');
  });
});

describe('P-WYLOGUJ-PYTANIE — „Usuń”, „Cofnij” i „Przywróć” wpisu leczenia otyłości', () => {
  // Prawdziwe VildaOtyloscKartaUI.naCzasZapisu. Zapis wpisu trwa, dopóki test go nie rozstrzygnie.
  function zapisWpisu(okno, patientId = 'fikcyjna') {
    const sluchacze = new Set(), zapis = {};
    Object.assign(okno, { addEventListener: (typ, fn) => { if (typ === 'beforeunload') sluchacze.add(fn); }, removeEventListener: (typ, fn) => { sluchacze.delete(fn); } });
    loadBrowserScript('vilda_otylosc_karta_ui.js', okno);
    zapis.zacznij = () => okno.VildaOtyloscKartaUI.naCzasZapisu({ patientId }, () => new Promise((ok, zle) => { Object.assign(zapis, { ok, zle }); })).catch(() => {});
    zapis.wyjscie = () => { const event = { preventDefault: vi.fn() }; sluchacze.forEach(fn => fn(event)); return event.preventDefault.mock.calls.length; };
    return zapis;
  }
  const wynik = h => [h.wynik.wyloguj.mock.calls.length, h.wynik.zostan.mock.calls.length, !!h.okno()];

  it('szybki zapis: wylogowuje bez okna, a po nieudanym lekarz zostaje', async () => {
    for (const udany of [true, false]) {
      const h = srodowisko({ stan: 'saved' }), zapis = zapisWpisu(h.win);
      zapis.zacznij(); await chwila(); h.kliknij();
      expect(wynik(h)).toEqual([0, 0, false]);
      if (udany) zapis.ok(); else zapis.zle(new Error('Fikcyjna odmowa'));
      await chwila(200);
      expect(wynik(h)).toEqual([udany ? 1 : 0, udany ? 0 : 1, false]);
    }
  });

  it('długi zapis: okno czeka; po udanym znika i wylogowuje, po nieudanym znika i nie wylogowuje, a następne kliknięcie działa', async () => {
    for (const udany of [true, false]) {
      const h = srodowisko({ stan: 'saved' }), zapis = zapisWpisu(h.win);
      zapis.zacznij(); await chwila(); h.kliknij(); await chwila(1000);
      expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
      expect(h.przyciski()).toEqual(['Wyloguj się mimo to', 'Wróć']);
      if (udany) zapis.ok(); else zapis.zle(new Error('Fikcyjna odmowa'));
      await chwila(5000);
      expect(wynik(h)).toEqual([udany ? 1 : 0, udany ? 0 : 1, false]);
      if (!udany) { h.kliknij(); expect(wynik(h)).toEqual([1, 1, false]); }
    }
  });

  it('po „Wróć” wynik zapisu niczego nie zmienia, a kolejne „Wyloguj się” czeka na ten sam zapis', async () => {
    const h = srodowisko({ stan: 'saved' }), zapis = zapisWpisu(h.win);
    zapis.zacznij(); await chwila(); h.kliknij(); await chwila(1000);
    h.nacisnij('Wróć');
    h.kliknij(); await chwila(1000);
    expect(wynik(h)).toEqual([0, 1, true]);
    zapis.zle(new Error('Fikcyjna odmowa')); await chwila(1000);
    expect(wynik(h)).toEqual([0, 2, false]);
  });

  it('zapis dla innego pacjenta i w innym panelu niż formularz też się liczy', async () => {
    const h = srodowisko({ stan: 'saved', powloka: win => ({ win, visible: true, klirens: null, save: null, busy: false }) });
    const panel = { document: { querySelector: () => null, querySelectorAll: () => [] }, VildaChrome: { editors: '' } }, zapis = zapisWpisu(panel, 'fikcyjny-inny');
    const szukaj = h.doc.querySelectorAll;
    h.doc.querySelectorAll = css => /appPanes/.test(css) ? [{ contentWindow: panel }] : szukaj(css);
    zapis.zacznij(); await chwila(); h.kliknij(); await chwila(1000);
    expect(wynik(h)).toEqual([0, 0, true]);
    zapis.ok(); await chwila(300);
    expect(wynik(h)).toEqual([1, 0, false]);
  });

  it('przy niezapisanych zmianach wizyty po zapisie wpisu okno pyta o nie', async () => {
    const h = srodowisko(), zapis = zapisWpisu(h.win);
    zapis.zacznij(); await chwila(); h.kliknij(); await chwila(1000);
    expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
    zapis.ok(); await chwila(300);
    expect(h.tresc()).toContain('Zapisać zmiany przed wylogowaniem?');
    expect(wynik(h)).toEqual([0, 0, true]);
  });

  it('„mimo to”: przeglądarka nie pyta drugi raz, a gdyby wylogowanie się nie udało, po 5 s znowu pyta', async () => {
    for (const wRamce of [false, true]) {
      const h = srodowisko({ stan: 'saved', powloka: wRamce ? win => ({ win, visible: true, klirens: null, save: null, busy: false }) : null });
      const okno = wRamce ? { parent: h.win, document: { querySelector: () => null, querySelectorAll: () => [] }, VildaChrome: { editors: '' } } : h.win, zapis = zapisWpisu(okno);
      const szukaj = h.doc.querySelectorAll;
      h.doc.querySelectorAll = css => /appPanes/.test(css) ? (wRamce ? [{ contentWindow: okno }] : []) : szukaj(css);
      zapis.zacznij(); await chwila(); h.kliknij(); await chwila(1000);
      expect(zapis.wyjscie()).toBe(1);
      h.nacisnij('Wyloguj się mimo to');
      expect([wynik(h), zapis.wyjscie()]).toEqual([[1, 0, false], 0]);
      vi.advanceTimersByTime(5100);
      expect(zapis.wyjscie()).toBe(1);
      zapis.zle(new Error('Fikcyjna odmowa')); await chwila();
      expect([wynik(h), zapis.wyjscie()]).toEqual([[1, 0, false], 0]);
    }
  });
});

describe('P-WYLOGUJ-PYTANIE — blokada i pamięć', () => {
  it('sejf zablokowany w trakcie pytania zamyka okno bez wyboru; niczego nie zapisano w pamięci przeglądarki', () => {
    const h = srodowisko();
    h.kliknij();
    h.zablokuj('idle');
    expect(h.okno()).toBeNull();
    expect([h.wynik.wyloguj.mock.calls.length, h.wynik.zostan.mock.calls.length, h.zapisy.length]).toEqual([0, 0, 0]);
    expect(h.win.sessionStorage.setItem).not.toHaveBeenCalled();
    // Po ponownym zalogowaniu pytanie działa od nowa.
    h.kliknij();
    expect(h.okno()).not.toBeNull();
  });

  it('po wyborze lekarza przeglądarka nie zadaje drugiego pytania o opuszczenie strony', () => {
    const h = srodowisko({ stan: 'saved', klirens: true });
    const wyjscie = () => { const event = { preventDefault: vi.fn(), returnValue: undefined }; h.win.VildaUnsavedGuard._onBeforeUnload(event); return event.preventDefault.mock.calls.length; };
    expect(wyjscie()).toBe(1);
    h.kliknij(); h.nacisnij('Wyloguj się bez zapisu');
    expect(wyjscie()).toBe(0);
    // Gdyby wylogowanie się nie udało, zwykłe zabezpieczenie wraca po 5 s.
    vi.advanceTimersByTime(5100);
    expect(wyjscie()).toBe(1);
  });

  it('pyta tylko kliknięcie „Wyloguj się”; bezczynność i wylogowanie wymuszone idą wprost przez sejf', () => {
    const chrome = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
    const konto = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
    const sejf = fs.readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8');
    expect(chrome.match(/Cm_signOut\(f,c\)/g)).toHaveLength(1);
    expect(chrome).not.toMatch(/f\.lock\("manual"\)/);
    for (const source of [konto, sejf]) expect(source).not.toMatch(/VildaUnsavedGuard[^;]{0,40}signOut|Cm_signOut/);
  });
});

describe('P-WYLOGUJ-PYTANIE — kliknięcia i ponowne pytanie', () => {
  it('drugie kliknięcie podwójnego „Wyloguj się” trafia w tło okna i go nie zamyka; późniejsze kliknięcie w tło to „Wróć”', async () => {
    const h = srodowisko();
    h.kliknij();
    const tlo = h.doc.body.querySelector('[data-vilda-sign-out]');
    for (const ms of [40, 200, 300]) { await chwila(ms); tlo.click(); }
    expect(h.okno()).not.toBeNull();
    expect(h.wynik.zostan).not.toHaveBeenCalled();
    await chwila(300); tlo.click();
    expect(h.okno()).toBeNull();
    expect([h.wynik.zostan.mock.calls.length, h.wynik.wyloguj.mock.calls.length]).toEqual([1, 0]);
  });

  it('gdy okno ustąpiło pytaniu formularza, kolejne „Wyloguj się” pyta od nowa, a „mimo to” wylogowuje', async () => {
    const h = srodowisko();
    h.steruj.zapisz = () => new Promise(() => {});
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    h.doc.edytory = [{ closest: () => null, querySelectorAll: () => [], getClientRects: () => [{}] }];
    await chwila(200);
    expect(h.doc.body.querySelector('[data-vilda-sign-out]').hidden).toBe(true);
    h.kliknij();
    const okna = h.doc.body.querySelectorAll('[data-vilda-sign-out]');
    expect([okna.length, okna[0].hidden]).toEqual([1, false]);
    h.nacisnij('Odrzuć zmiany i wyloguj się');
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('formularz zmieniony przy otwartym oknie: zapis pyta od nowa o bieżące zmiany zamiast zapisywać stare', () => {
    const h = srodowisko();
    h.kliknij(); h.nowyStan('dirty');
    h.nacisnij('Zapisz i wyloguj się');
    expect(h.zapisy).toEqual([]);
    expect(h.przyciski()).toEqual(['Zapisz i wyloguj się', 'Odrzuć zmiany i wyloguj się', 'Wróć']);
    expect([h.wynik.wyloguj.mock.calls.length, h.wynik.zostan.mock.calls.length]).toEqual([0, 0]);
    expect(h.win.alert).not.toHaveBeenCalled();
  });

  it('gdy na stronie stoi już inne okno strażnika, wylogowanie nie otwiera drugiego', () => {
    const h = srodowisko();
    h.win.VildaUnsavedGuard.run({ reason: 'clear', onProceed() {}, onCancel() {} });
    h.kliknij();
    expect(h.doc.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(h.tresc()).not.toContain('wylogowaniem');
    expect([h.wynik.wyloguj.mock.calls.length, h.wynik.zostan.mock.calls.length]).toEqual([0, 1]);
  });

  it('fokus stoi na bezpiecznej odpowiedzi, a po nieudanym zapisie wraca z formularza do okna', async () => {
    const h = srodowisko();
    h.kliknij();
    expect(h.doc.activeElement.textContent).toBe('Zapisz i wyloguj się');
    h.steruj.zapisz = () => Promise.resolve({ saved: false });
    h.nacisnij('Zapisz i wyloguj się'); h.doc.activeElement = h.doc.body; await chwila();
    expect(h.doc.activeElement.textContent).toBe('Zapisz i wyloguj się');
    const bezZapisu = srodowisko({ stan: 'saved', klirens: true });
    bezZapisu.kliknij();
    expect(bezZapisu.doc.activeElement.textContent).toBe('Wróć');
  });
});

describe('P-WYLOGUJ-PYTANIE — inne niezapisane rzeczy', () => {
  const pacjent = { vildaCurrentPatientId: 'fikcyjna', 'vilda-save-ref-v1': '{"fp":"x"}' };
  it('wyniki w Jednostkach lab. pytają tylko przy otwartym pacjencie; trwający zapis wyników wstrzymuje wylogowanie', async () => {
    const lab = (stan, pamiec) => {
      const h = srodowisko({ stan: 'saved', pamiec, powloka: win => ({ win, visible: true, klirens: null, save: null }) });
      h.win.VildaShell.getLabClearState = () => stan; h.kliknij(); return h;
    };
    expect(lab('pending', pacjent).tresc()).toContain('Do zapisania zostało: wyniki w „Jednostkach lab.”.');
    expect(lab('pending', {}).wynik.wyloguj).toHaveBeenCalledTimes(1);
    const zajete = lab('busy', pacjent);
    await chwila(1000);
    expect(zajete.wynik.wyloguj).not.toHaveBeenCalled();
    expect(zajete.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
  });

  it('zmiany pacjenta i obliczenie Klirensu: jedno okno wymienia oba i mówi, że zapis pacjenta obliczenia nie obejmuje', () => {
    const h = srodowisko({ klirens: true });
    h.kliknij();
    expect(h.tresc()).toContain('Do zapisania zostało też: obliczenie Klirensu. Zapis danych pacjenta tego nie obejmuje');
    expect(h.okno().getAttribute('aria-describedby')).toBe('vugSignOutBody vugSignOutNote');
    expect(h.doc.getElementById('vugSignOutNote')).not.toBeNull();
    const samo = srodowisko(); samo.kliknij();
    expect(samo.okno().getAttribute('aria-describedby')).toBe('vugSignOutBody');
  });

  // Okno edycji z polami; `zmiana` to stan pola po pierwszym ruchu lekarza w tym oknie.
  function okno(h, pola, { widok = false, ukryte = null } = {}) {
    const edytor = { otwarte: true, isConnected: true, pola: [], closest: () => ukryte, matches: lista => lista === h.win.VildaChrome.editors ? edytor.otwarte : widok, querySelectorAll: () => edytor.pola,
      dodaj: pole => { const caly = { localName: 'input', type: 'text', value: '', defaultValue: '', checked: false, defaultChecked: false, ukryte: false, okno: edytor,
        closest: lista => lista === '[hidden]' ? caly.ukryte ? {} : null : caly.okno, ...pole }; edytor.pola.push(caly); return caly; } };
    pola.forEach(edytor.dodaj); h.doc.edytory = [edytor];
    return edytor;
  }
  const pytaTeraz = h => { h.kliknij(); const jest = h.okno() !== null; if (jest) h.nacisnij('Wróć'); return jest; };
  const pyta = (pole, zmiana, opcje) => {
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, [pole], opcje);
    h.ruch('pointerdown', edytor.pola[0]); Object.assign(edytor.pola[0], zmiana);
    return pytaTeraz(h);
  };
  const lista = (value, dodatki) => ({ localName: 'select', type: 'select-one', value, options: [{ value: '' }, { value: '2' }, { value: '3' }], ...dodatki });
  it.each([
    ['wpisany tekst', {}, { value: 'Fikcyjny wpis' }],
    ['dłuższa treść', { localName: 'textarea', type: 'textarea' }, { value: 'Fikcyjna notatka' }],
    ['skasowany tekst', { value: 'Fikcyjny wpis' }, { value: '' }],
    ['wybór z listy', lista('2'), { value: '3' }],
    ['wyczyszczony wybór z listy', lista('2'), { value: '' }],
    ['data', { type: 'date', value: '2026-12-23' }, { value: '2026-12-24' }],
    ['godzina', { type: 'time', value: '10:00' }, { value: '10:15' }],
    ['zaznaczone pole wyboru', { type: 'checkbox', value: 'on' }, { checked: true }],
    ['odznaczone pole wyboru', { type: 'checkbox', value: 'on', checked: true }, { checked: false }],
  ])('okno edycji, %s: pyta po zmianie, a bez niej nie', (_, pole, zmiana) => {
    expect([pyta(pole, zmiana), pyta(pole, {}), pyta({ ...pole, ...zmiana }, { value: '', checked: false, ...pole })]).toEqual([true, false, true]);
    // Schowana zakładka i pole zablokowane na czas zapisu nadal trzymają wpis.
    expect([pyta(pole, { ...zmiana, ukryte: true }), pyta(pole, { ...zmiana, disabled: true })]).toEqual([true, true]);
    expect(pyta(pole, zmiana, { ukryte: {} })).toBe(false);
  });

  it('w oknie edycji nie liczą się same odstępy, wyszukiwarka i pole bez wartości', () => {
    expect([pyta({}, { value: '  ' }), pyta({ type: 'search' }, { value: 'Fikcyjny' }), pyta({ type: 'range', value: '1' }, { value: '2' })]).toEqual([false, false, false]);
  });

  it('Karta, kalkulator i wykres: lista, data i pole wyboru przełączają widok, liczy się wpisany tekst', () => {
    const widok = { widok: true };
    expect(pyta({}, { value: 'Fikcyjny wpis' }, widok)).toBe(true);
    expect([pyta(lista('2'), { value: '3' }, widok), pyta({ type: 'date' }, { value: '2026-12-24' }, widok), pyta({ type: 'checkbox' }, { checked: true }, widok)]).toEqual([false, false, false]);
    expect([pyta({ value: 'Fikcyjny wpis' }, { value: '' }, widok), pyta({}, { value: 'Fikcyjny wpis', ukryte: true }, widok)]).toEqual([false, false]);
  });

  // Przykłady: „Zalecenia dietetyczne” (PAL), „Dodaj termin” (daty), edycja zapisanej notatki (treść).
  const wypelnione = () => [lista('2'), { type: 'date', value: '2026-12-24' }, { type: 'checkbox', checked: true }, { localName: 'textarea', type: 'textarea', value: 'Fikcyjna zapisana notatka' }];
  it('okno wypełnione przez aplikację i nieruszone przez lekarza nie jest niezapisaną pracą, także gdy wypełniło się z opóźnieniem', () => {
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, wypelnione());
    expect(pytaTeraz(h)).toBe(false);
    edytor.pola[0].value = '3'; expect(pytaTeraz(h)).toBe(false);
    // Kliknięcie w oknie bez zmiany też nie, a kliknięcie obok niego niczego nie zapamiętuje.
    h.ruch('pointerdown', { closest: () => null }); edytor.pola[0].value = '2';
    h.ruch('pointerdown', edytor.pola[1]); expect(pytaTeraz(h)).toBe(false);
    edytor.pola[0].value = '3'; expect(pytaTeraz(h)).toBe(true);
    edytor.pola[0].value = '2'; expect(pytaTeraz(h)).toBe(false);
  });

  it('kolejny ruch w oknie nie uznaje wcześniejszej zmiany za stan wyjściowy', () => {
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, wypelnione());
    h.ruch('keydown', edytor.pola[3]); edytor.pola[3].value = 'Fikcyjna zmieniona notatka';
    h.ruch('input', edytor.pola[3]); h.ruch('pointerdown', edytor.pola[0]);
    expect(pytaTeraz(h)).toBe(true);
  });

  it.each(['input', 'change'])('zmiana bez wcześniejszego ruchu (dyktowanie, zdarzenie „%s”) też pyta', typ => {
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, wypelnione());
    edytor.pola[3].value = 'Fikcyjna zmieniona notatka'; h.ruch(typ, edytor.pola[3]);
    expect(pytaTeraz(h)).toBe(true);
  });

  it('pole dodane po pierwszym ruchu (nowy wiersz, przerysowany formularz) porównuje się ze stanem z dokumentu', () => {
    const dodane = pole => { const h = srodowisko({ stan: 'saved' }), edytor = okno(h, [{}]); h.ruch('pointerdown', edytor.pola[0]); edytor.dodaj(pole); h.ruch('pointerdown', edytor.pola[0]); return pytaTeraz(h); };
    const zaznaczona = { options: [{ value: '2' }, { value: '3', defaultSelected: true }] }, podpowiedz = { options: [{ value: '', disabled: true }, { value: '2' }, { value: '3' }] };
    expect([lista('3'), lista('2', zaznaczona), lista('3', podpowiedz), { value: 'Fikcyjny wpis' }, { type: 'date', value: '2026-12-24' }, { type: 'checkbox', checked: true }].map(dodane)).toEqual([true, true, true, true, true, true]);
    expect([lista(''), lista('3', zaznaczona), lista('2', podpowiedz), {}, { value: 'Fikcyjny wpis', defaultValue: 'Fikcyjny wpis' }, { type: 'checkbox', checked: true, defaultChecked: true }].map(dodane)).toEqual([false, false, false, false, false, false]);
    expect([{ disabled: true }, { readOnly: true }, { ukryte: true }].map(stan => dodane({ value: 'Fikcyjny wpis', ...stan }))).toEqual([false, false, false]);
  });

  it('to samo okno otwarte ponownie z inną treścią zaczyna od nowa', () => {
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, wypelnione());
    h.ruch('pointerdown', edytor.pola[0]); edytor.pola[0].value = '3'; expect(pytaTeraz(h)).toBe(true);
    edytor.otwarte = false; h.ruch('pointerdown', { closest: () => null }); edytor.otwarte = true;
    expect(pytaTeraz(h)).toBe(false);
    h.ruch('pointerdown', edytor.pola[0]); expect(pytaTeraz(h)).toBe(false);
    edytor.pola[0].value = '2'; expect(pytaTeraz(h)).toBe(true);
  });

  it('okno, które samo zna swój stan, rozstrzyga o sobie, a pole okna zagnieżdżonego liczy się tylko w nim', () => {
    let stan = false;
    const h = srodowisko({ stan: 'saved' }), edytor = okno(h, [{}]);
    edytor.vildaUnsaved = () => stan;
    h.ruch('pointerdown', edytor.pola[0]); edytor.pola[0].value = 'Fikcyjny wpis';
    expect(pytaTeraz(h)).toBe(false);
    stan = true; expect(pytaTeraz(h)).toBe(true);
    const karta = srodowisko({ stan: 'saved' }), zewnetrzne = okno(karta, [{}]);
    karta.ruch('pointerdown', zewnetrzne.pola[0]); zewnetrzne.dodaj({ value: 'Fikcyjna zapisana notatka', okno: {} });
    expect(pytaTeraz(karta)).toBe(false);
  });

  // Okno bez elementu <dialog> strażnik zna tylko z listy, więc nazwa z listy musi istnieć w kodzie okna.
  it.each([
    ['vilda_auth_ui.js', '.vilda-quick-measure-overlay'], ['vilda_auth_ui.js', '.vilda-kr-nakladka'], ['vilda_auth_ui.js', '.vb22-reminder-form'],
    ['vilda_auth_ui.js', '.vilda-patient-note-editor-overlay'], ['vilda_auth_ui.js', '.vilda-pl-overlay'], ['vilda_cykle_leczenia.js', '.vdo-dialog'],
    ['vilda_patients_list.js', '.pt-group-form'], ['vilda_publication_creator.js', '.pubc-edytor'], ['vilda_epicrisis_ui.js', '#vilda-epicrisis-overlay'],
    ['gh_igf_therapy.js', '#tzGhVisitOverlay'], ['vilda_gh_punkt_z_wiersza.js', '#ghZWierszaPanel'], ['lab_pin_result.js', '#labPinOverlay'], ['vilda_lab_packages.js', '#labPkgCreator'], ['vilda_terminarz.js', '#tzSchedOverlay'],
    ['obesity_therapy_monitor.js', '#obesityMonitorSection'], ['bisphos_therapy_monitor.js', '#bisphosMonitorSection'],
  ])('%s: okno %s jest na liście okien edycji', (plik, okno) => {
    expect(oknaStrony().lista.split(',')).toContain(okno);
    expect(fs.readFileSync(new URL(`../../${plik}`, import.meta.url), 'utf8')).toMatch(new RegExp(`(?<![\\w-])${okno.slice(1)}(?![\\w-])`));
  });

  it('samo otwarte okno Karty nie jest niezapisaną pracą, a o wyniki pyta tak samo przy otwartym kreatorze pakietu', () => {
    const h = srodowisko({ stan: 'saved', pamiec: pacjent, powloka: win => ({ win, visible: true, klirens: null, save: null }) });
    const lab = h.win.VildaShell.getLabClearState = vi.fn(() => 'ready');
    h.win.VildaHomePatientNative = { hasOpenInlineEditor: () => true };
    expect(pytaTeraz(h)).toBe(false);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    expect(lab.mock.calls.length).toBeGreaterThan(0);
    expect(lab.mock.calls.every(([wylogowanie]) => wylogowanie === true)).toBe(true);
  });

  it('błąd odczytu jednego okna nie wycisza pozostałych: to okno liczy się jak zmienione', () => {
    const h = srodowisko({ stan: 'saved' }), zepsute = okno(h, [{}]), zwykle = okno(h, [{}]);
    const drugie = vi.fn(() => false); zwykle.vildaUnsaved = drugie;
    zepsute.vildaUnsaved = () => { throw new Error('Fikcyjna awaria okna'); };
    h.doc.edytory = [zwykle, zepsute];
    expect(pytaTeraz(h)).toBe(true);
    expect(drugie).toHaveBeenCalled();
    // Okno schowane nie jest otwarte, więc jego błąd niczego nie zmienia.
    zepsute.closest = () => ({});
    expect(pytaTeraz(h)).toBe(false);
    h.doc.edytory = [zepsute, zwykle]; drugie.mockReturnValue(true);
    expect(pytaTeraz(h)).toBe(true);
  });

  it('notatka pacjenta sama oznacza niezapisaną treść', () => {
    const notatka = srodowisko({ stan: 'saved' });
    notatka.doc.querySelector = selector => /data-pne-dirty/.test(selector) ? {} : null;
    notatka.kliknij();
    expect(notatka.tresc()).toContain('zmiany w otwartym oknie edycji');
  });

  it('formularz Klirensu nie zapisuje wizyty: okno odsyła do jej formularza', () => {
    const h = srodowisko();
    h.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    h.win.VildaDataImportExport.getWorkingVisitSaveAction = () => ({ visitId: 'fikcyjna' });
    const formularz = h.doc.createElement('form'); formularz.id = 'clcrForm'; h.doc.body.appendChild(formularz);
    h.kliknij();
    expect(h.tresc()).toContain('Aby zapisać zmiany wizyty, wróć do jej formularza.');
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
  });
});

describe('P-WYLOGUJ-PYTANIE — formularz schowany lub niegotowy', () => {
  const schowany = (opcje = {}) => win => ({ win, visible: false, klirens: null, save: null, ...opcje });
  const DIRTY = { 'vilda-save-ref-v1': '{"dirty":true}' };
  it('schowany formularz twierdzi „zapisano”, a sesja pamięta zmiany: pyta i nie obiecuje zapisu', () => {
    const h = srodowisko({ stan: 'saved', pamiec: DIRTY, powloka: schowany({ save: async () => true }) });
    h.kliknij();
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
    // Samo obliczenie Klirensu też oznacza sesję jako zmienioną: okno nazywa je raz.
    const klirens = srodowisko({ stan: 'saved', pamiec: DIRTY, klirens: true, powloka: schowany() });
    klirens.kliknij();
    expect(klirens.przyciski()).toEqual(['Wyloguj się bez zapisu', 'Wróć']);
  });

  it('wizytę ze schowanego Gabinetu zapisuje polecenie z menu, choć sam formularz nie ma teraz drogi zapisu', () => {
    const h = srodowisko({ powloka: schowany({ save: async () => true }) });
    h.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    h.win.VildaDataImportExport.getWorkingVisitSaveAction = () => ({ reason: 'Fikcyjny powód.' });
    h.kliknij();
    expect(h.przyciski()).toContain('Zapisz i wyloguj się');
  });

  it('szkic Szybkiej ścieżki pyta, choć wskaźnik mówi „zapisano”; awaria jego odczytu nie pomija pytania', async () => {
    const szkic = current => ({ captureRapidClear: () => ({ current, hasDraft: () => true, clear() {}, save: async () => null }) });
    const h = srodowisko({ stan: 'saved' });
    h.win.VildaHomeGabinet = szkic(() => true); h.kliknij();
    expect(h.przyciski()).toContain('Zapisz nowego i wyloguj się');
    const awaria = srodowisko({ stan: 'new_patient' });
    awaria.win.VildaHomeGabinet = szkic(() => { throw new Error('Fikcyjna awaria'); }); awaria.kliknij();
    expect(awaria.wynik.wyloguj).not.toHaveBeenCalled();
    awaria.nacisnij('Wyloguj się mimo to');
    expect(awaria.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('formularz pacjenta z kartoteki bez otwartej karty i nowy pacjent z innego planu mają tylko odrzucenie', () => {
    const h = srodowisko({ stan: 'new_patient' });
    h.indicator.getUnboundForm = () => ({ name: 'Fikcyjna Lena' }); h.kliknij();
    expect(h.tresc()).toContain('Wylogowanie je usunie.');
    expect(h.przyciski()).toEqual(['Odrzuć formularz i wyloguj się', 'Wróć']);
    const plan = srodowisko({ stan: 'new_patient', gotowy: false, konflikt: 'context' });
    plan.kliknij();
    expect(plan.tresc()).toContain('Odrzucić te dane i wylogować się?');
  });
  it('odmowa albo brak odpowiedzi polecenia „Zapisz zmiany” zostawia lekarza z komunikatem', async () => {
    for (const zapisz of [async () => false, async () => undefined, () => Promise.reject(new Error('Fikcyjny błąd')), () => new Promise(() => {})]) {
      const h = srodowisko({ powloka: schowany({ save: zapisz }) });
      h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
      await chwila(8100);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      expect(h.doc.body.querySelector('[role="alert"]').textContent).toBe('Nie potwierdzono zapisu danych. Wybierz „Wróć”, sprawdź formularz i spróbuj ponownie.');
      h.nacisnij('Odrzuć zmiany i wyloguj się');
      expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    }
  });

  it('trwający zapis z menu wstrzymuje wylogowanie', async () => {
    const h = srodowisko({ stan: 'saved', powloka: win => ({ win, visible: true, klirens: null, save: null }) });
    h.win.VildaShell.isMenuSaving = () => true;
    h.kliknij(); await chwila(1000);
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    h.win.VildaShell.isMenuSaving = () => false; await chwila(300);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('formularz na wierzchu, którego nie da się teraz zapisać: okno nie każe go „otworzyć” i nie obiecuje zapisu', async () => {
    const h = srodowisko({ stan: 'hidden', gotowy: false, pamiec: { 'vilda-save-ref-v1': '{"dirty":true}' } });
    h.kliknij(); await chwila(1000);
    expect(h.tresc()).toContain('Formularz nie jest teraz gotowy do zapisu. Aby je zapisać, wybierz „Wróć” i spróbuj za chwilę.');
    expect(h.tresc()).not.toContain('otwórz formularz');
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
  });

  it('niegotowy pusty formularz bez zapisanej pracy nie wstrzymuje wylogowania, a wypełniony tak', async () => {
    const puste = srodowisko({ stan: 'hidden', gotowy: false });
    puste.kliknij();
    expect(puste.wynik.wyloguj).toHaveBeenCalledTimes(1);
    const pelne = srodowisko({ stan: 'hidden', gotowy: false });
    const masa = pelne.doc.createElement('input'); masa.id = 'weight'; masa.value = '31.5'; pelne.doc.body.appendChild(masa);
    pelne.kliknij(); await chwila(1000);
    expect(pelne.wynik.wyloguj).not.toHaveBeenCalled();
    expect(pelne.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
  });

  it('bez panelu z formularzem sesja rozstrzyga także o nowym pacjencie, a nieczytelna sesja nie pomija pytania', async () => {
    const brak = () => ({ win: null, visible: false, klirens: null, save: null });
    const nowy = srodowisko({ powloka: brak });
    nowy.win.VildaPersistence.readMainSession = () => ({ user: { weight: 31.5 } });
    nowy.kliknij();
    expect(nowy.przyciski()).toEqual(['Odrzuć dane i wyloguj się', 'Wróć']);
    const zepsuta = srodowisko({ powloka: brak, pamiec: { 'vilda-save-ref-v1': '{zepsuty' } });
    zepsuta.kliknij(); await chwila(1000);
    expect(zepsuta.wynik.wyloguj).not.toHaveBeenCalled();
    zepsuta.nacisnij('Wyloguj się mimo to');
    expect(zepsuta.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('zmiany zgłoszone tylko przez otwarty Klirens też pytają', () => {
    const klirens = { VildaSaveStatusIndicator: { getCurrentDecision: () => ({ ready: true, state: 'dirty', scope: {} }) }, document: null };
    const h = srodowisko({ stan: 'saved', powloka: schowany({ klirens }) });
    h.kliknij();
    expect(h.przyciski()).toEqual(['Odrzuć zmiany i wyloguj się', 'Wróć']);
  });
});

describe('P-WYLOGUJ-PYTANIE — pytanie formularza w trakcie zapisu', () => {
  async function zaslonione() {
    const h = srodowisko(); let odpowiedz;
    const klawisze = []; h.doc.addEventListener = (typ, fn) => { if (typ === 'keydown') klawisze.push(fn); };
    h.steruj.zapisz = () => new Promise(resolve => { odpowiedz = resolve; });
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    h.doc.edytory = [{ closest: () => null, querySelectorAll: () => [], getClientRects: () => [{}] }];
    await chwila(200);
    return { h, tlo: h.doc.body.querySelector('[data-vilda-sign-out]'), odpowiedz: () => odpowiedz({ saved: false }),
      escape: () => { const event = { key: 'Escape', stopPropagation: vi.fn(), preventDefault() {} }; klawisze.forEach(fn => fn(event)); return event.stopPropagation.mock.calls.length; } };
  }
  it('schowane okno nie przechwytuje Escape przeznaczonego dla formularza, a po odmowie znów jest widoczne', async () => {
    const { h, tlo, odpowiedz, escape } = await zaslonione();
    expect([tlo.hidden, escape()]).toEqual([true, 0]);
    odpowiedz(); await chwila();
    expect(tlo.hidden).toBe(false);
    expect(h.doc.body.querySelector('[role="alert"]').textContent).toContain('Nie potwierdzono zapisu danych');
    expect(escape()).toBe(1);
    expect([h.wynik.zostan.mock.calls.length, h.wynik.wyloguj.mock.calls.length]).toEqual([1, 0]);
  });
});

describe('P-WYLOGUJ-PYTANIE — zapis tylko w sesji', () => {
  const sesyjny = push => {
    const h = srodowisko();
    h.vault.isEphemeralMode = () => true; h.win.VildaSync = { syncPush: vi.fn(push) };
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się');
    return h;
  };
  it('logowanie jednorazowe: brak odpowiedzi chmury i odpowiedź inna niż potwierdzenie to brak wysłania', async () => {
    for (const push of [() => new Promise(() => {}), async () => ({ action: 'not-registered' }), async () => undefined]) {
      const h = sesyjny(push);
      await chwila(16_000);
      expect(h.wynik.wyloguj).not.toHaveBeenCalled();
      expect(h.tresc()).toContain('Nie udało się wysłać danych do chmury');
      h.nacisnij('Wyloguj się mimo to');
      expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    }
  });

  // Zwykłe „Zapisz” i zaraz potem „Wyloguj się”: zapis kończy się poza oknem.
  const poZapisie = (opcje, push = async () => ({ action: 'uploaded' })) => {
    const h = srodowisko(opcje);
    h.vault.isCloudOnlyMode = () => true; h.win.VildaSync = { syncPush: vi.fn(push) };
    return Object.assign(h, { stany: () => [h.win.VildaSync.syncPush.mock.calls.length, h.wynik.wyloguj.mock.calls.length, h.zapisy.length] });
  };
  it('zapis skończony przy otwartym pytaniu: „Zapisz i wyloguj się” wysyła dane do chmury, zanim wyloguje', async () => {
    let dotarlo; const h = poZapisie({}, () => new Promise(resolve => { dotarlo = resolve; }));
    h.kliknij(); h.nowyStan('saved'); h.nacisnij('Zapisz i wyloguj się'); await chwila();
    expect(h.stany()).toEqual([1, 0, 0]);
    expect(h.tresc()).toContain('Dane czekają na wysłanie do chmury');
    expect(h.doc.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    dotarlo({ action: 'uploaded' }); await chwila();
    expect(h.stany()).toEqual([1, 1, 0]);
  });

  it.each([['krótki, bez okna', 300], ['długi, z oknem', 1000]])('trwający zapis (%s): po potwierdzeniu najpierw wysyła, a awarię sieci pokazuje', async (_, czas) => {
    const h = poZapisie({ stan: 'saving', gotowy: false }, vi.fn().mockRejectedValueOnce(new Error('Brak sieci')).mockResolvedValue({ action: 'uploaded' }));
    h.steruj.trwaZapis = true; h.kliknij(); await chwila(czas);
    expect(h.okno() !== null).toBe(czas > 600);
    h.steruj.trwaZapis = false; h.nowyStan('saved'); await chwila(300);
    expect(h.stany()).toEqual([1, 0, 0]);
    expect(h.tresc()).toContain('Nie udało się wysłać danych do chmury');
    expect(h.przyciski()).toEqual(['Wyślij ponownie i wyloguj się', 'Wyloguj się mimo to', 'Wróć']);
    h.nacisnij('Wyślij ponownie i wyloguj się'); await chwila();
    expect(h.stany()).toEqual([2, 1, 0]);
  });

  it('zapis wizyty albo wyników, który skończył się w trakcie czekania, też jest wysyłany', async () => {
    const wizyta = poZapisie({ stan: 'saved' }); let zajety = true;
    wizyta.win.VildaHomeEncounter = { state: () => ({ busy: zajety }) };
    wizyta.kliknij(); await chwila(200); zajety = false; await chwila(200);
    expect(wizyta.stany()).toEqual([1, 1, 0]);
    let lab = 'busy';
    const wyniki = poZapisie({ stan: 'saved', pamiec: { vildaCurrentPatientId: 'fikcyjna', 'vilda-save-ref-v1': '{"fp":"x"}' }, powloka: win => ({ win, visible: true, klirens: null, save: null }) });
    wyniki.win.VildaShell.getLabClearState = () => lab;
    wyniki.kliknij(); await chwila(200); lab = 'ready'; await chwila(200);
    expect(wyniki.stany()).toEqual([1, 1, 0]);
    // Szybka ścieżka: formularz chwilę niegotowy, a po chwili już zapisany.
    const szybka = poZapisie({ stan: 'hidden', gotowy: false }); let szkic = true;
    szybka.win.VildaHomeGabinet = { captureRapidClear: () => ({ current: () => true, hasDraft: () => szkic, clear() {}, save: async () => null }) };
    szybka.kliknij(); await chwila(200); szkic = false; szybka.nowyStan('saved'); await chwila(200);
    expect(szybka.stany()).toEqual([1, 1, 0]);
    // Formularz niegotowy, a sesja pamięta zmiany, które po chwili są już zapisane.
    const sesja = poZapisie({ stan: 'hidden', gotowy: false, pamiec: { 'vilda-save-ref-v1': '{"dirty":true}' } });
    sesja.kliknij(); await chwila(200); sesja.nowyStan('saved'); await chwila(200);
    expect(sesja.stany()).toEqual([1, 1, 0]);
  });

  it('okno niepewnego stanu bez znacznika zapisu: gdy zapis się potwierdzi, dane idą do chmury przed wylogowaniem', async () => {
    const h = poZapisie({ stan: 'hidden', gotowy: false, pamiec: { vildaCurrentPatientId: 'fikcyjna' } });
    h.kliknij(); await chwila(1000);
    expect(h.tresc()).toContain('Nie można jeszcze potwierdzić zapisu');
    h.nowyStan('saved'); await chwila(300);
    expect(h.stany()).toEqual([1, 1, 0]);
  });

  it('po zapisie wizyty zostało samo obliczenie Klirensu: odrzucenie go nie gubi zapisanej wizyty', async () => {
    const h = poZapisie({ stan: 'saving', gotowy: false, klirens: true });
    h.steruj.trwaZapis = true; h.kliknij(); await chwila(1000);
    h.steruj.trwaZapis = false; h.nowyStan('saved'); await chwila(1200);
    expect(h.tresc()).toContain('Do zapisania zostało: obliczenie Klirensu.');
    expect(h.stany()).toEqual([0, 0, 0]);
    h.nacisnij('Wyloguj się bez zapisu'); await chwila();
    expect(h.stany()).toEqual([1, 1, 0]);
  });

  // Formularz jest schowany pod innym panelem, więc wizytę zapisuje polecenie „Zapisz zmiany” z menu.
  it.each(['isCloudOnlyMode', 'isEphemeralMode'])('zapis z innego panelu (%s) też czeka na chmurę, a awarię sieci pokazuje', async tryb => {
    const menu = vi.fn(async () => true);
    const h = poZapisie({ powloka: win => ({ win, visible: false, klirens: null, save: menu }) }, vi.fn().mockRejectedValueOnce(new Error('Brak sieci')).mockResolvedValue({ action: 'uploaded' }));
    h.vault.isCloudOnlyMode = () => false; h.vault[tryb] = () => true;
    h.kliknij(); h.nacisnij('Zapisz i wyloguj się'); await chwila();
    expect([menu.mock.calls.length, ...h.stany()]).toEqual([1, 1, 0, 0]);
    expect(h.tresc()).toContain('Nie udało się wysłać danych do chmury');
    h.nacisnij('Wyślij ponownie i wyloguj się'); await chwila();
    expect([menu.mock.calls.length, ...h.stany()]).toEqual([1, 2, 1, 0]);
  });

  it('bez zmian nie wysyła i nie otwiera okna, także gdy formularz chwilę nie był gotowy', async () => {
    const gotowy = poZapisie({ stan: 'saved' }); gotowy.kliknij();
    expect(gotowy.stany()).toEqual([0, 1, 0]);
    const chwilowo = poZapisie({ stan: 'hidden', gotowy: false, pamiec: { vildaCurrentPatientId: 'fikcyjna', 'vilda-save-ref-v1': '{"fp":"x"}' } });
    const masa = chwilowo.doc.createElement('input'); masa.id = 'weight'; masa.value = '29.5'; chwilowo.doc.body.appendChild(masa);
    chwilowo.kliknij(); await chwila(200); chwilowo.nowyStan('saved'); await chwila(200);
    expect(chwilowo.stany()).toEqual([0, 1, 0]);
    // Zwykłe logowanie trzyma dane na tym urządzeniu, więc wylogowanie nie czeka na chmurę.
    const zwykle = poZapisie(); zwykle.vault.isCloudOnlyMode = () => false;
    zwykle.kliknij(); zwykle.nowyStan('saved'); zwykle.nacisnij('Zapisz i wyloguj się');
    expect(zwykle.stany()).toEqual([0, 1, 0]);
  });

  it('„Wróć” po nieudanym wysłaniu: kolejne „Wyloguj się” znowu pyta, dopóki dane nie dotrą do chmury', async () => {
    let siec = false;
    const h = sesyjny(async () => { if (!siec) throw new Error('Brak sieci'); return { action: 'uploaded' }; });
    await chwila(); h.nowyStan('saved'); h.nacisnij('Wróć');
    h.kliknij(); await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    expect(h.tresc()).toContain('Dane czekają na wysłanie do chmury');
    expect(h.przyciski()).toEqual(['Wyślij ponownie i wyloguj się', 'Wyloguj się mimo to', 'Wróć']);
    siec = true; h.nacisnij('Wyślij ponownie i wyloguj się'); await chwila();
    expect(h.zapisy).toHaveLength(1);
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
    const zablokowany = sesyjny(async () => { throw new Error('Brak sieci'); });
    await chwila(); zablokowany.nowyStan('saved'); zablokowany.zablokuj('idle');
    zablokowany.kliknij();
    expect(zablokowany.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('nowy pacjent z Szybkiej ścieżki zapisany tylko w sesji też czeka na wysłanie', async () => {
    const h = srodowisko({ stan: 'new_patient' });
    let dotarlo; h.vault.isCloudOnlyMode = () => true; h.win.VildaSync = { syncPush: () => new Promise(resolve => { dotarlo = resolve; }) };
    h.win.VildaHomeGabinet = { captureRapidClear: () => ({ current: () => true, hasDraft: () => true, clear() {}, save: async () => ({ saved: true }) }) };
    h.kliknij(); h.nacisnij('Zapisz nowego i wyloguj się'); await chwila();
    expect(h.wynik.wyloguj).not.toHaveBeenCalled();
    dotarlo({ action: 'uploaded' }); await chwila();
    expect(h.wynik.wyloguj).toHaveBeenCalledTimes(1);
  });
});

describe('P-WYLOGUJ-PYTANIE — strona bez okna strażnika', () => {
  // Prawdziwe Cm_signOut z vilda_chrome.js, wycięte w całości; atrapa wczytywania skryptu.
  const zrodlo = CHROME.match(/^function Cm_signOut\(vault,load\)\{[\s\S]*?^\}/m)[0];
  function strona({ pamiec = {}, sesja = null, stan = null, wczytaj = () => Promise.reject(new Error('Brak sieci')), zgoda = true } = {}) {
    const magazyn = new Map(Object.entries(pamiec)), vault = { odblokowany: true, isUnlocked: () => vault.odblokowany, lock: vi.fn() };
    const okno = { setTimeout, clearTimeout, confirm: vi.fn(() => zgoda), VildaSaveStatusIndicator: stan && { getCurrentDecision: () => stan }, VildaPersistence: { readMainSession: () => sesja },
      sessionStorage: { getItem: key => magazyn.get(key) ?? null } };
    const skrypt = { remove: vi.fn() };
    const wyloguj = new Function('r', 'o', 'Cm_focus', 'Cm_visible', `${zrodlo}; return Cm_signOut;`)(okno, { querySelectorAll: () => [], querySelector: () => skrypt }, () => {}, () => true);
    return { okno, skrypt, vault, kliknij: () => wyloguj(vault, vi.fn(() => wczytaj(okno))) };
  }
  it('okno się nie wczytało: przy niezapisanej pracy pyta przeglądarka, bez niej wylogowuje od razu', async () => {
    const karta = { 'vilda-save-ref-v1': '{"fp":"x"}', vildaCurrentPatientId: 'fikcyjna' };
    for (const praca of [{ pamiec: { ...karta, 'vilda-save-ref-v1': '{"dirty":true}' } }, { pamiec: karta, stan: { ready: true, state: 'dirty' } }, { pamiec: karta, stan: { ready: false, state: 'hidden' } }, { pamiec: { vildaCurrentPatientId: 'fikcyjna' } }, { sesja: { user: { weight: 31.5 } } }, { pamiec: { 'vilda-save-ref-v1': '{zepsuty' } }]) {
      const nie = strona({ ...praca, zgoda: false }); nie.kliknij(); await chwila();
      expect([nie.okno.confirm.mock.calls.length, nie.vault.lock.mock.calls.length]).toEqual([1, 0]);
      const tak = strona(praca); tak.kliknij(); await chwila();
      expect(tak.vault.lock.mock.calls).toEqual([['manual']]);
      // Nieudany znacznik skryptu znika, więc następne kliknięcie pobiera okno od nowa.
      expect(tak.skrypt.remove).toHaveBeenCalledTimes(1);
    }
    const czysto = strona({ pamiec: karta, sesja: { user: { weight: 29.5 } }, stan: { ready: true, state: 'saved' } });
    czysto.kliknij(); await chwila();
    expect([czysto.okno.confirm.mock.calls.length, czysto.vault.lock.mock.calls.length]).toEqual([0, 1]);
    // Gotowy wskaźnik „zapisano” rozstrzyga także bez znacznika w sesji.
    const zapisane = strona({ pamiec: { vildaCurrentPatientId: 'fikcyjna' }, stan: { ready: true, state: 'saved' } });
    zapisane.kliknij(); await chwila();
    expect([zapisane.okno.confirm.mock.calls.length, zapisane.vault.lock.mock.calls.length]).toEqual([0, 1]);
  });

  it('wczytywanie bez odpowiedzi nie zatrzymuje wylogowania i spóźnione okno nie pyta drugi raz', async () => {
    let dotarlo; const pytanie = vi.fn();
    const h = strona({ wczytaj: () => new Promise(resolve => { dotarlo = resolve; }) });
    h.kliknij(); h.kliknij(); await chwila(3900);
    expect(h.vault.lock).not.toHaveBeenCalled();
    await chwila(200);
    expect(h.vault.lock).toHaveBeenCalledTimes(1);
    h.okno.VildaUnsavedGuard = { signOut: pytanie }; dotarlo(); await chwila();
    expect(pytanie).not.toHaveBeenCalled();
  });

  it('wczytane okno przejmuje pytanie, a sejf zablokowany w trakcie wczytywania niczego nie otwiera', async () => {
    const pytanie = vi.fn(), wczytaj = okno => { okno.VildaUnsavedGuard = { signOut: pytanie }; return Promise.resolve(); };
    const h = strona({ wczytaj }); h.kliknij(); await chwila();
    expect([pytanie.mock.calls.length, h.vault.lock.mock.calls.length]).toEqual([1, 0]);
    pytanie.mock.calls[0][0].onProceed();
    expect(h.vault.lock).toHaveBeenCalledWith('manual');
    const zablokowany = strona({ wczytaj }); zablokowany.kliknij(); zablokowany.vault.odblokowany = false; await chwila();
    expect(pytanie).toHaveBeenCalledTimes(1);
  });
});
