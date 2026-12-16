import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

// P-GABINET-OTWARCIE-KARTY (2026-12-03): otwarcie karty z Gabinetu przebudowywało karty wyników
// i podsumowanie kilkaset razy, każdorazowo z wymuszonym układem strony. Zakres prezentacji
// z odtwarzania sesji (VildaHtml.withResultRefreshBatch) obejmuje teraz także oba przebiegi
// wczytania w Gabinecie i przyjęcie daty urodzenia z wczytanego rekordu, a pomiar układu
// podsumowania wykonuje się raz, po prezentacji kart. Testy uruchamiają kod produkcyjny
// (vilda_html.js, vilda_dob_age.js, vilda_home_encounter.js) na atrapach DOM. Dane fikcyjne.

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('nagłówek potwierdza pacjenta bez porównywania formularza, a menu odczytuje aktualny powód blokady', () => {
  const manualSaveReason = vi.fn().mockReturnValueOnce('Uzupełnij dane').mockReturnValueOnce(null);
  const owns = vi.fn(() => true);
  const getHeaderPatient = vm.runInNewContext(funkcjaZ(zrodlo('vilda_home_gabinet.js'), 'getHeaderPatient') + '\ngetHeaderPatient', {
    selected: () => 'fikcyjny-pacjent', owns, registration: null, selecting: false,
    w: {
      VildaHomePatient: { getPatientPresentation: patientId => ({ patientId, firstName: 'Fikcyjna' }) },
      VildaHomeEncounter: { state: () => ({ mode: 'new', visitId: 'fikcyjna-wizyta' }), manualSaveReason },
    },
  });
  const patient = getHeaderPatient();
  expect(patient.firstName).toBe('Fikcyjna');
  expect(manualSaveReason).not.toHaveBeenCalled();
  expect(patient.finishReason).toBe('Uzupełnij dane');
  expect(patient.finishReason).toBe('');
  expect(manualSaveReason.mock.calls).toEqual([['fikcyjny-pacjent'], ['fikcyjny-pacjent']]);
  owns.mockReturnValue(false);
  expect(getHeaderPatient()).toBeNull();
});

function atrapa(id) {
  const el = { id, value: '', readOnly: false, hidden: false, textContent: '', dataset: {}, classList: { toggle() {} }, nasluchy: {} };
  el.addEventListener = (n, f) => { (el.nasluchy[n] = el.nasluchy[n] || []).push(f); };
  el.dispatchEvent = (ev) => { (el.nasluchy[ev.type] || []).forEach((f) => f(ev)); return true; };
  el.focus = () => {};
  return el;
}

function dataUrodzenia() {
  const d = new Date();
  const u = new Date(d.getFullYear() - 6, d.getMonth() - 2, 1);
  const z = (n) => String(n).padStart(2, '0');
  return `${u.getFullYear()}-${z(u.getMonth() + 1)}-${z(u.getDate())}`;
}

function srodowiskoDaty() {
  const pola = {};
  ['dobInput', 'dobNote', 'dobError', 'dobClear', 'age', 'ageMonths', 'ageWeeks', 'ageWeeksRow', 'ageWeeksNote', 'ageWeeksError', 'restoreStateBtn']
    .forEach((id) => { pola[id] = atrapa(id); });
  pola.restoreStateBtn.style = { display: 'inline-block' };
  const nasluchy = {}, kolejnosc = [], prezentacje = [];
  const document = {
    readyState: 'complete', getElementById: (id) => pola[id] || null,
    addEventListener: (n, f) => { (nasluchy[n] = nasluchy[n] || []).push(f); },
    dispatchEvent: (ev) => { (nasluchy[ev.type] || []).forEach((f) => f(ev)); return true; },
  };
  const win = {
    document, hasUserModifiedAfterLoad: false,
    Event: function (typ) { this.type = typ; },
    CustomEvent: function (typ, init) { this.type = typ; this.detail = init && init.detail; },
    setTimeout: (f) => f(),
  };
  loadBrowserScript('vilda_html.js', win);
  loadBrowserScript('vilda_dob_age.js', win);
  // Moduły kart odpowiadają na `input` pól wieku prośbą o prezentację wyniku.
  const karta = () => win.VildaHtml.refreshResult('fikcyjna-karta', () => {
    prezentacje.push(`${pola.age.value}/${pola.ageMonths.value}`);
    kolejnosc.push('karta');
  });
  pola.age.addEventListener('input', karta);
  pola.ageMonths.addEventListener('input', karta);
  document.addEventListener('vilda:dob-restored', () => kolejnosc.push('dob-restored'));
  return { win, pola, prezentacje, kolejnosc };
}

describe('przyjęcie daty urodzenia z wczytanego rekordu', () => {
  it('prezentuje karty raz, z końcowym wiekiem, przed ogłoszeniem vilda:dob-restored', () => {
    const { win, pola, prezentacje, kolejnosc } = srodowiskoDaty();
    win.lastLoadedData = { user: { dobISO: dataUrodzenia() } };
    win.document.dispatchEvent(new win.CustomEvent('vilda:patient-loaded'));
    expect(pola.age.value).toBe('6');
    expect(pola.ageMonths.value).toBe('2');
    expect(prezentacje).toEqual(['6/2']);
    expect(kolejnosc).toEqual(['karta', 'dob-restored']);
    expect(win.hasUserModifiedAfterLoad, 'programowy wpis nie jest edycją').toBe(false);
  });

  it('ręczny wpis daty prezentuje karty natychmiast, jak dotąd', () => {
    const { win, pola, prezentacje } = srodowiskoDaty();
    pola.dobInput.value = '01-01-2020';
    pola.dobInput.dispatchEvent(new win.Event('input'));
    expect(prezentacje.length).toBe(2);
    expect(prezentacje.at(-1)).toBe(`${pola.age.value}/${pola.ageMonths.value}`);
  });

  it('błąd prezentacji karty nie zatrzymuje przyjęcia daty ani ogłoszenia', () => {
    const { win, pola, kolejnosc } = srodowiskoDaty();
    const zgloszenia = [];
    win.vildaLogSwallowedCatch = (plik, blad, opis) => zgloszenia.push([plik, blad.message, opis.step]);
    globalThis.vildaLogSwallowedCatch = win.vildaLogSwallowedCatch;
    try {
      pola.age.addEventListener('input', () => win.VildaHtml.refreshResult('fikcyjna-awaria', () => { throw new Error('awaria karty'); }));
      win.lastLoadedData = { user: { dobISO: dataUrodzenia() } };
      win.document.dispatchEvent(new win.CustomEvent('vilda:patient-loaded'));
    } finally { delete globalThis.vildaLogSwallowedCatch; }
    expect(pola.age.value).toBe('6');
    expect(kolejnosc).toEqual(['karta', 'dob-restored']);
    expect(win.VildaDobAge.restorePending()).toBe(false);
    expect(zgloszenia).toEqual([['vilda_dob_age.js', 'awaria karty', 'prezentacja']]);
  });
});

function wyborWGabinecie() {
  vi.useFakeTimers();
  const document = new EventTarget();
  vi.stubGlobal('document', document);
  const storage = new Map([['vildaCurrentPatientId', 'fikcyjny-pacjent']]);
  const vault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne-konto' }),
    captureSyncOperationSession: () => 'sesja', assertSyncOperationSession: () => {} };
  const win = { __VILDA_HOME_GABINET_PREVIEW__: true, document, addEventListener: () => {},
    sessionStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
    CustomEvent, VildaVault: vault, VildaDobAge: { restorePending: () => false }, setTimeout };
  loadBrowserScript('vilda_html.js', win);
  loadBrowserScript('vilda_home_encounter.js', win);
  return win;
}

describe('natywne „Odtwórz” po wyborze karty w Gabinecie', () => {
  it('prezentuje wynik raz, po zakończeniu odtworzenia, z ostatnim modelem', () => {
    const win = wyborWGabinecie();
    const prezentacje = [];
    let model = 0;
    const restore = vi.fn(() => {
      for (let i = 1; i <= 50; i++) {
        model = i;
        win.VildaHtml.refreshResult('fikcyjne-podsumowanie', () => prezentacje.push(model));
      }
      expect(prezentacje, 'w trakcie odtwarzania nic nie jest rysowane').toEqual([]);
      return true;
    });
    const abandon = vi.fn();
    expect(win.VildaHomeEncounter.consumeChoice({ source: 'pick', patientId: 'fikcyjny-pacjent' }, () => false, restore, () => true, abandon)).toBe(true);
    vi.runOnlyPendingTimers();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(prezentacje).toEqual([50]);
    expect(abandon).not.toHaveBeenCalled();
    // Poza odtwarzaniem prezentacja pozostaje natychmiastowa.
    win.VildaHtml.refreshResult('fikcyjne-podsumowanie', () => prezentacje.push('zwykła'));
    expect(prezentacje).toEqual([50, 'zwykła']);
  });

  it('awaria rysowania karty po udanym odtworzeniu nie zamienia go w odmowę', () => {
    const win = wyborWGabinecie();
    const restore = vi.fn(() => {
      win.VildaHtml.refreshResult('fikcyjna-awaria', () => { throw new Error('awaria karty'); });
      return true;
    });
    const abandon = vi.fn();
    win.VildaHomeEncounter.consumeChoice({ source: 'pick', patientId: 'fikcyjny-pacjent' }, () => false, restore, () => true, abandon);
    vi.runOnlyPendingTimers();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(abandon).not.toHaveBeenCalled();
  });

  it('błąd samego odtworzenia nadal porzuca prezentację', () => {
    const win = wyborWGabinecie();
    const restore = vi.fn(() => { throw new Error('awaria odtworzenia'); });
    const abandon = vi.fn();
    win.VildaHomeEncounter.consumeChoice({ source: 'pick', patientId: 'fikcyjny-pacjent' }, () => false, restore, () => true, abandon);
    vi.runOnlyPendingTimers();
    expect(abandon).toHaveBeenCalledTimes(1);
  });
});
