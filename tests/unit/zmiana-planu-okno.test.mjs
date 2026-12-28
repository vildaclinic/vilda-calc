import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { kartaPoZmianiePlanu, chwila, KARTA, PACJENT, POPRZEDNI, SZKIC } from '../support/karta-po-zmianie-planu.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): trwały konflikt planu daje okno
// „Odrzuć… / Anuluj”. Plan dopiero potwierdzany nadal zatrzymuje czynność. Dane fikcyjne.

const PRZEJDZ = 'Odrzuć dane i przejdź dalej', WYCZYSC = 'Odrzuć dane i wyczyść', ZAMKNIJ = 'Odrzuć dane i zamknij';
const CZEKAJ = 'Trwa przygotowanie lub zapis danych. Spróbuj ponownie za chwilę.';
const ZMIENIONY = 'Formularz zmienił się. Wykonaj tę czynność ponownie.';
const PONOW = 'Dane odrzucono. Wybierz pacjenta ponownie.';
const TRESC = 'Wpisano je w innym planie albo przed zalogowaniem na to konto. Nie można ich zapisać ani przenieść. ' +
  'Odrzucenie usunie wszystko z formularza. Zapisane karty pacjentów się nie zmienią.';
const teksty = h => ['vug-kicker', 'vug-ttl', 'vug-body'].map(klasa => h.okno().querySelector('.' + klasa).textContent);
const przeplanowana = (opcje, na = 'pro') => { const h = kartaPoZmianiePlanu(opcje); expect(h.wpisz()).toBe(true); h.zmienPlan(na); return h; };
const pusta = () => { const h = kartaPoZmianiePlanu({ plan: 'pro' }); h.szkicWSesji({ version: 1, _vildaGrowthPlan: 'free', name: 'Fikcyjna Ewa' });
  expect(h.zapisy.readMainSession()).toBeNull(); h.session.removeItem(SZKIC); return h; };
const komunikaty = h => h.win.alert.mock.calls.flat();

describe('decyzja o danych z innego planu', () => {
  it('pozostaje niegotowa i nie zawiera danych pacjenta', () => {
    const h = przeplanowana(), decyzja = h.stan.getCurrentDecision();
    expect(decyzja).toEqual({ ready: false, state: 'hidden', scope: {}, planConflict: 'draft' });
    expect(h.stan.isCurrentPlanConflict(decyzja.scope)).toBe(true);
    expect(h.stan.isCurrentDecision(decyzja.scope)).toBe(false);
    expect(h.stan.isCurrentDecisionOwner(decyzja.scope)).toBe(false);
  });

  it('bez konfliktu ma dotychczasową postać', () => {
    const h = kartaPoZmianiePlanu();
    h.wpisz();
    const decyzja = h.stan.getCurrentDecision();
    expect(Object.keys(decyzja)).toEqual(['ready', 'state', 'scope']);
    expect(h.stan.isCurrentPlanConflict(decyzja.scope)).toBe(false);
    expect(h.stan.isCurrentPlanConflict({})).toBe(false);
  });

  for (const [opis, ustaw] of [
    ['potwierdzaniu planu', h => h.zmienPlan('pending')],
    ['odtwarzaniu formularza', h => { h.win.__vildaPersistRestoring = true; }],
    ['wpisie z innego panelu', h => { h.win.__vildaLustroWpis = true; }],
    ['starcie logowania', h => { h.win.VildaAuthUI.isBootReady = () => false; }],
    ['zapisie w toku', h => { h.win.VildaDataImportExport = { ...h.api, isSaveUserDataPending: () => true }; }],
    ['odtwarzaniu szkicu', h => { h.win.VildaDataImportExport = { ...h.api, isMainSessionRestorePending: () => true }; }],
    ['odtwarzaniu daty urodzenia', h => { h.win.VildaDobAge = { restorePending: () => true }; }],
    ['nieaktualnym panelu', h => { h.win.VildaPanelPacjent = { ...h.panel, nieaktualny: () => true }; }],
  ]) it('przy ' + opis + ' nie proponuje odrzucenia: komunikat i nic więcej', () => {
    const h = przeplanowana(), dalej = vi.fn(), anuluj = vi.fn();
    ustaw(h);
    expect(h.stan.getCurrentDecision()).not.toHaveProperty('planConflict');
    h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
    const klik = h.klikWyczysc({ isTrusted: true });
    expect(klik.preventDefault).toHaveBeenCalled();
    expect(h.okno()).toBeNull();
    expect(komunikaty(h)).toEqual([CZEKAJ, CZEKAJ]);
    expect(dalej).not.toHaveBeenCalled();
    expect(anuluj).toHaveBeenCalledTimes(1);
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.pola.weight.value).toBe('30');
  });

  it('gość i zablokowany sejf nie dostają pytania o dane konta', () => {
    for (const ustaw of [h => { h.win.VildaGuestMode = true; }, h => { h.win.VildaVault.isUnlocked = () => false; }]) {
      const h = przeplanowana();
      ustaw(h);
      expect(h.stan.getCurrentDecision()).toEqual({ ready: true, state: 'hidden', scope: {} });
    }
  });
});

describe('okno „Odrzucić te dane…”', () => {
  for (const [z, na] of [['free', 'pro'], ['pro', 'free']]) for (const pacjent of [null, POPRZEDNI])
    it(`${z} → ${na}, ${pacjent ? 'otwarta karta' : 'bez karty'}: „Anuluj” nic nie zmienia, „Odrzuć” kończy wczytanie`, async () => {
      const h = przeplanowana({ plan: z, pacjent }, na);
      const przed = h.session.getItem(SZKIC), wybor = h.wybierz();
      expect(przed).toContain('Fikcyjna Ewa');
      const dalej = vi.fn(() => h.wczytaj(wybor)), anuluj = vi.fn();
      h.straznik.run({ reason: 'load', patientLabel: 'Fikcyjna Ewa', onProceed: dalej, onCancel: anuluj });
      expect(teksty(h)).toEqual(['Dane z innego planu lub sprzed zalogowania', 'Odrzucić te dane i przejść dalej?', TRESC]);
      expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']);
      expect(h.okno().textContent).not.toContain('Fikcyjna');
      expect(h.okno().querySelector('.vug-note')).toBeNull();

      h.nacisnij('Anuluj');
      expect(anuluj).toHaveBeenCalledTimes(1);
      expect(h.okno()).toBeNull();
      expect(h.wyczysc).not.toHaveBeenCalled();
      expect(h.session.getItem(SZKIC)).toBe(przed);
      expect(h.session.getItem(KARTA)).toBe(pacjent);
      expect(h.pola.weight.value).toBe('30');
      expect(h.blokada()).toBe(true);
      await chwila();
      expect(dalej).not.toHaveBeenCalled();

      h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
      h.nacisnij(PRZEJDZ);
      expect(h.wyczysc).toHaveBeenCalledTimes(1);
      expect(h.blokada()).toBe(false);
      expect(dalej).not.toHaveBeenCalled();
      await chwila();
      expect(dalej).toHaveBeenCalledTimes(1);
      expect(dalej.mock.results[0].value).toBe(true);
      expect(anuluj).toHaveBeenCalledTimes(1);
      expect(h.session.getItem(KARTA)).toBe(PACJENT);
      expect(String(h.session.getItem(SZKIC))).not.toContain('Fikcyjna Ewa');
      expect(h.win.alert).not.toHaveBeenCalled();
    });

  it('ponowne otwarcie tej samej osoby i czynność bez wyboru pacjenta pytają tak samo', async () => {
    const h = przeplanowana({ pacjent: PACJENT }), dalej = vi.fn();
    h.straznik.confirmSamePatientReload({ patientLabel: 'Fikcyjna Ewa', onProceed: dalej });
    expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']);
    h.nacisnij(PRZEJDZ);
    await chwila();
    expect(dalej).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
  });

  it('samo ciśnienie wpisane po zmianie planu nie znika bez pytania', async () => {
    const h = przeplanowana({ plan: 'pro' }, 'free'), dalej = vi.fn(), cisnienie = h.pole('bpSystolic');
    h.pola.weight.value = ''; h.session.removeItem(SZKIC);
    expect(h.stan.getCurrentDecision().planConflict).toBe('empty');
    cisnienie.value = '118';
    h.klikWyczysc({ isTrusted: true });
    expect(h.przyciski()).toEqual([WYCZYSC, 'Anuluj']);
    h.nacisnij('Anuluj');
    h.straznik.run({ reason: 'load', onProceed: dalej });
    expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']);
    h.nacisnij('Anuluj');
    await chwila();
    expect(dalej).not.toHaveBeenCalled();
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(cisnienie.value).toBe('118');
    expect(h.blokada()).toBe(true);
  });

  it('czynność z własną obsługą odrzucenia dostaje ją dopiero po usunięciu danych', async () => {
    const h = przeplanowana(), odrzucono = vi.fn(() => h.blokada()), dalej = vi.fn();
    h.straznik.run({ reason: 'load', onProceed: dalej, onDiscard: odrzucono });
    h.nacisnij(PRZEJDZ);
    await chwila();
    expect(odrzucono).toHaveBeenCalledTimes(1);
    expect(odrzucono.mock.calls[0][0]).toEqual({ changes: false, clcr: false });
    expect(odrzucono.mock.results[0].value).toBe(false);
    expect(dalej).not.toHaveBeenCalled();
  });

  it('okno otwarte, a plan, konto lub wybór pacjenta się zmieniły: nic nie znika', async () => {
    for (const zmiana of [h => h.zmienPlan('pending'), h => h.zmienPlan('free'), h => h.zmienKonto('inne-fikcyjne-konto'),
      h => h.session.setItem(KARTA, POPRZEDNI), h => h.wybierz(POPRZEDNI)]) {
      const h = przeplanowana(), dalej = vi.fn(), anuluj = vi.fn();
      h.wybierz();
      h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
      zmiana(h);
      h.nacisnij(PRZEJDZ);
      await chwila();
      expect(dalej).not.toHaveBeenCalled();
      expect(anuluj).toHaveBeenCalledTimes(1);
      expect(h.wyczysc).not.toHaveBeenCalled();
      expect(h.pola.weight.value).toBe('30');
      expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
      expect(komunikaty(h)).toEqual([ZMIENIONY]);
    }
  });

  it('dane usunięto, ale wyboru nie da się dokończyć: lekarz wie, że ma go powtórzyć', async () => {
    const h = przeplanowana(), dalej = vi.fn(), anuluj = vi.fn();
    h.wybierz();
    h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
    h.wyczysc.mockImplementationOnce(() => { h.pola.weight.value = ''; h.api.clearAllData(h.opcje); h.zmienKonto('inne-fikcyjne-konto'); });
    h.nacisnij(PRZEJDZ);
    await chwila();
    expect(komunikaty(h)).toEqual([PONOW]);
    expect(anuluj).toHaveBeenCalledTimes(1);
    expect(dalej).not.toHaveBeenCalled();
  });

  it('wybór traci ważność tuż po odrzuceniu danych: lekarz też wie, że ma go powtórzyć', async () => {
    for (const zmiana of [h => h.zmienKonto('inne-fikcyjne-konto'), h => h.wybierz(POPRZEDNI)]) {
      const h = przeplanowana(), dalej = vi.fn(), anuluj = vi.fn();
      h.wybierz();
      h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
      h.nacisnij(PRZEJDZ);
      expect(h.blokada()).toBe(false);
      zmiana(h);
      await chwila();
      expect(dalej).not.toHaveBeenCalled();
      expect(anuluj).toHaveBeenCalledTimes(1);
      expect(komunikaty(h)).toEqual([PONOW]);
    }
  });

  it('strona bez przycisku „Wyczyść” niczego nie ogłasza jako usunięte', async () => {
    const h = przeplanowana(), dalej = vi.fn(), anuluj = vi.fn();
    h.przyciskWyczysc.remove();
    h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
    h.nacisnij(PRZEJDZ);
    await chwila();
    expect(komunikaty(h)).toEqual([ZMIENIONY]);
    expect(anuluj).toHaveBeenCalledTimes(1);
    expect(dalej).not.toHaveBeenCalled();
    expect(h.blokada()).toBe(true);
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  it('gość → konto: konto nie przejmuje danych, także z planem Free', () => {
    const h = kartaPoZmianiePlanu();
    h.zmienKonto(null); h.wpisz(); h.zmienKonto('fikcyjne-konto');
    expect(h.zapisy.readMainSession()).toBeNull();
    h.straznik.run({ reason: 'load', onProceed() {} });
    expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']);
  });

  it('po odświeżeniu strony pyta o stary szkic mimo pustych pól', () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    h.szkicWSesji({ version: 1, _vildaGrowthPlan: 'free', growthBasic: { data: { measurements: [{ ageMonths: 100, height: 130 }] } } });
    expect(h.zapisy.readMainSession()).toBeNull();
    h.straznik.run({ reason: 'load', onProceed() {} });
    expect(h.przyciski()).toEqual(['Odrzuć szkic i przejdź dalej', 'Anuluj']);
  });
});

describe('„Wyczyść” i zamknięcie karty', () => {
  it('„Wyczyść” pyta raz, a potem czyści formularz zwykłą drogą', () => {
    const h = przeplanowana();
    expect(h.klikWyczysc({ isTrusted: true }).preventDefault).toHaveBeenCalled();
    expect(teksty(h)).toEqual(['Dane z innego planu lub sprzed zalogowania', 'Odrzucić te dane i wyczyścić formularz?', TRESC]);
    expect(h.przyciski()).toEqual([WYCZYSC, 'Anuluj']);
    h.nacisnij('Anuluj');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.blokada()).toBe(true);
    h.klikWyczysc({ isTrusted: true });
    h.nacisnij(WYCZYSC);
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
    expect(h.session.getItem(SZKIC)).toBeNull();
  });

  it('zamknięcie karty ma własny tekst i nie proponuje zapisu', () => {
    const h = przeplanowana({ plan: 'pro', pacjent: POPRZEDNI }, 'free'), zamknij = vi.fn();
    h.straznik.run({ reason: 'closePatient', patientLabel: 'Fikcyjna Ewa', confirmClean: true, onProceed: zamknij });
    expect(teksty(h)[1]).toBe('Odrzucić te dane i zamknąć kartę?');
    expect(h.przyciski()).toEqual([ZAMKNIJ, 'Anuluj']);
    h.nacisnij(ZAMKNIJ);
    // Kartę zamyka i czyści wywołujący; strażnik nie czyści jej drugi raz.
    expect(zamknij).toHaveBeenCalledTimes(1);
    expect(h.wyczysc).not.toHaveBeenCalled();
  });

  it('Szybkie wprowadzenie nie proponuje zapisu danych z innego planu', () => {
    for (const h of [przeplanowana(), pusta()]) {
      const zapisz = vi.fn(), czysc = vi.fn();
      h.straznik.run({ reason: 'clear', onProceed: czysc, onRapidSave: zapisz, rapidClear: { current: () => true, hasDraft: () => true } });
      expect(h.przyciski()).toEqual([WYCZYSC, 'Anuluj']);
      h.nacisnij(WYCZYSC);
      expect(czysc).toHaveBeenCalledTimes(1);
      expect(zapisz).not.toHaveBeenCalled();
    }
  });
});

describe('bez danych do odrzucenia', () => {
  it('wczytanie, ponowne otwarcie i „Wyczyść” idą dalej bez pytania, a blokada znika', async () => {
    for (const czynnosc of [(h, dalej) => h.straznik.run({ reason: 'load', onProceed: dalej }),
      (h, dalej) => h.straznik.confirmSamePatientReload({ onProceed: dalej })]) {
      const h = pusta(), wybor = h.wybierz(), dalej = vi.fn(() => h.wczytaj(wybor));
      expect(h.stan.getCurrentDecision().planConflict).toBe('empty');
      czynnosc(h, dalej);
      expect(h.okno()).toBeNull();
      await chwila();
      expect(dalej.mock.results.map(wynik => wynik.value)).toEqual([true]);
      expect(h.blokada()).toBe(false);
      expect(h.win.alert).not.toHaveBeenCalled();
    }
    const h = pusta();
    h.klikWyczysc({ isTrusted: true });
    expect(h.okno()).toBeNull();
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(false);
  });

  it('dane wpisane po otwarciu zwykłego okna wymagają osobnego pytania', async () => {
    const h = pusta(), dalej = vi.fn();
    const visit = { patientId: POPRZEDNI, draft: true, isCurrent: () => true, current: { name: 'Fikcyjna Anna' }, target: { name: 'Fikcyjny Jan' } };
    h.straznik.run({ reason: 'load', openVisit: visit, onProceed: dalej });
    h.pola.weight.value = '30';
    h.nacisnij('Zamknij szkic i przejdź');
    await chwila();
    expect(dalej).not.toHaveBeenCalled();
    expect(h.pola.weight.value).toBe('30');
    expect(komunikaty(h)).toEqual([ZMIENIONY]);
  });

  it('otwarta wizyta i zamknięcie karty zachowują swoje okna, bez zapisu', async () => {
    const h = pusta(), dalej = vi.fn(() => h.blokada()), zamknij = vi.fn();
    const visit = { patientId: POPRZEDNI, isCurrent: () => true, current: { name: 'Fikcyjna Anna' }, target: { name: 'Fikcyjny Jan' } };
    h.straznik.run({ reason: 'load', openVisit: visit, onProceed: dalej });
    expect(h.przyciski()).toEqual(['×', 'Zakończ wizytę i przejdź', 'Wróć do wizyty', 'Anuluj']);
    h.nacisnij('Zakończ wizytę i przejdź');
    await chwila();
    expect(dalej.mock.results.map(wynik => wynik.value)).toEqual([false]);

    const g = pusta();
    g.straznik.run({ reason: 'closePatient', confirmClean: true, onProceed: zamknij });
    expect(g.przyciski()).toEqual(['Wyczyść', 'Anuluj']);
    g.nacisnij('Wyczyść');
    expect(zamknij).toHaveBeenCalledTimes(1);
  });
});

describe('Klirens', () => {
  const zObliczeniem = h => { h.win.ClcrVisitSave = { hasUnsavedMeasurement: () => true }; return h; };

  it('niezapisany Klirens jest wymieniony w tym samym oknie', async () => {
    const h = zObliczeniem(przeplanowana({ klirens: true })), wybor = h.wybierz(), dalej = vi.fn(() => h.wczytaj(wybor));
    h.straznik.run({ reason: 'load', onProceed: dalej });
    expect(h.okno().querySelector('.vug-note').textContent).toBe('Odrzucenie usunie też niezapisane oznaczenia i wynik Klirensu.');
    expect(h.przyciski()).toEqual([PRZEJDZ, 'Anuluj']);
    h.nacisnij(PRZEJDZ);
    await chwila();
    // Strona Klirensu czyści pacjenta zdarzeniem „pełne czyszczenie”, nie samą kartę wyniku.
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(dalej.mock.results.map(wynik => wynik.value)).toEqual([true]);
  });

  it('„Wyczyść dane Klirensu” pyta tylko o Klirens i nie zdejmuje blokady', () => {
    const h = zObliczeniem(przeplanowana({ klirens: true })), przed = h.session.getItem(SZKIC);
    h.wyczysc.mockImplementation(() => {});
    h.klikWyczysc({ isTrusted: true });
    expect(teksty(h)[1]).toBe('Odrzucić obliczenie Klirensu?');
    h.nacisnij('Odrzuć obliczenie i wyczyść');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.blokada()).toBe(true);
    expect(h.session.getItem(SZKIC)).toBe(przed);
  });
});

describe('przycisk „Wyczyść” w menu i na stronie', () => {
  function odzyskiwanie(decyzja) {
    let nasluch;
    const otwarte = [], win = {
      addEventListener: (typ, funkcja) => { if (typ === 'click') nasluch = funkcja; },
      VildaChrome: { requestPatientClose() {} }, VildaUnsavedGuard: { isClearInstalled: () => true, run() {} },
      VildaSaveStatusIndicator: { getCurrentDecision: () => decyzja },
      VildaDataImportExport: { clearAllData() {}, isSaveUserDataPending: () => false }, vildaExport: { clearAllData() {} },
    };
    const doc = { getElementById: () => null, querySelector: () => null };
    new Function('window', 'document', fs.readFileSync(new URL('../../vilda_clear_recovery.js', import.meta.url), 'utf8'))(win, doc);
    win.VildaClearRecovery = { open: () => otwarte.push('Start') };
    const event = { isTrusted: true, target: { closest: () => ({}) }, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
    nasluch(event);
    return { otwarte, zatrzymane: event.preventDefault.mock.calls.length > 0 };
  }

  it('konflikt planu trafia do okna z pytaniem, a stan niegotowy nadal otwiera „Otworzyć czysty Start?”', () => {
    for (const planConflict of ['draft', 'empty']) {
      expect(odzyskiwanie({ ready: false, state: 'hidden', planConflict })).toEqual({ otwarte: [], zatrzymane: false });
    }
    expect(odzyskiwanie({ ready: true, state: 'saved' })).toEqual({ otwarte: [], zatrzymane: false });
    for (const decyzja of [{ ready: false, state: 'hidden' }, null, undefined]) {
      expect(odzyskiwanie(decyzja)).toEqual({ otwarte: ['Start'], zatrzymane: true });
    }
  });
});
