// Zdarzenia przebiegu z Karty (P-OTYLOSC-DO-KARTY, etap 5, PR 5a): kto i gdzie może je zapisać, kilka wpisów z pomiarem jednej wizyty,
// ostrzeżenie o innym pomiarze i przed Koszem, wiek w „+ Kontynuacja”. PRODUKCYJNE moduły, prawdziwy sejf. Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { D as DZIS, SAXENDA, START, V1, dane, karta, notatki, nowaWizyta, punkt, wizytaZ } from '../support/karta-wpisow-otylosci.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { LINIA_PRZELACZNIKA, trescZeZdarzeniami, wlaczZdarzenia } from '../support/przelacznik-zdarzen-otylosci.mjs';

beforeEach(ustawZegar);
const PID = 'fikcyjny-pacjent-1', OSTATNI = { snapshotId: 'zapis-1', visitId: V1, savedAtISO: '2026-11-10T10:00:00.000Z' };
const PRZYSZLY = { ...OSTATNI, savedAtISO: '2099-01-01T10:00:00.000Z' };

/** Okno z modułem Karty; `wizyta` — stan VildaHomeEncounter. */
function modul(wizyta, wlaczony = true) {
  const w = { document: { addEventListener() {} }, addEventListener() {}, WeakMap, sessionStorage: { getItem: () => PID },
    VildaHomeEncounter: { state: () => wizyta || { mode: 'browse' } } };
  if (wlaczony) wlaczZdarzenia(w); else loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  return w;
}
const EDYCJA = { mode: 'edit', snapshotId: 'zapis-1', visitId: V1, dateCertain: true }, NOWA = { mode: 'new', snapshotId: null, visitId: V1, dateCertain: true };
const ctx = (nad = {}) => ({ patientId: PID, prezentacja: 'gabinet', captureVisitBinding: () => ({ visitContext: { visitId: V1 } }), ...nad });

describe('przełącznik', () => {
  it('w aplikacji jest wyłączony i stoi w jednej linii', () => {
    expect(DZIS.ZDARZENIA_W_KARCIE).toBe(false);
    expect(readFileSync(new URL('../../vilda_cykle_leczenia.js', import.meta.url), 'utf8').split(LINIA_PRZELACZNIKA)).toHaveLength(2);
    expect(() => trescZeZdarzeniami('var x;')).toThrow('występuje 0 razy');
  });

  it('wyłączony: droga zdarzeń nie czyta sejfu ani wizyty', async () => {
    const w = modul(EDYCJA, false), dotkniete = vi.fn();
    w.VildaVault = new Proxy({}, { get: (_c, k) => { dotkniete(k); } });
    w.VildaHomeEncounter = { state: dotkniete };
    const a = w.VildaDziennikOtylosciUI.zdarzenie(ctx(), { wpisy: [{ dane: dane({ type: 'end' }) }] });
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'wylaczone', pewne: true });
    expect(await a.zakoncz()).toMatchObject({ stan: 'nic' });
    expect(w.VildaOtyloscKartaUI.wolnoZdarzenie(ctx(), OSTATNI)).toEqual({ ok: false, blokada: 'wylaczone', wizyta: null });
    expect(dotkniete).not.toHaveBeenCalled();
  });
});

describe('gdzie wolno zapisać zdarzenie', () => {
  const kod = (w, najnowsza, nad) => { const r = w.VildaOtyloscKartaUI.wolnoZdarzenie(ctx(nad), najnowsza); return r.ok ? r.wizyta.visitId : r.blokada; };
  it('nowa albo najpóźniej zapisana wizyta w Gabinecie; każda inna sytuacja to odmowa z powodem', () => {
    expect([kod(modul(EDYCJA), OSTATNI), kod(modul(NOWA), OSTATNI), kod(modul(NOWA), null)]).toEqual([V1, V1, V1]);
    expect(kod(modul(EDYCJA), { ...OSTATNI, snapshotId: 'zapis-2' })).toBe('starsza');
    expect(kod(modul(NOWA), PRZYSZLY)).toBe('zegar');
    expect(kod(modul(null), OSTATNI)).toBe('poza-wizyta');
    expect(kod(modul(EDYCJA), OSTATNI, { prezentacja: 'okno' })).toBe('okno');
    expect(kod(modul(EDYCJA), OSTATNI, { captureVisitBinding: () => ({ blocked: true }) })).toBe('zajeta');
  });

  it('bez odczytu nie ma zgody: starsza wizyta bez wcześniejszej żółtej linii wyglądałaby na najnowszą', () => {
    const w = modul({ ...EDYCJA, snapshotId: 'zapis-stary' });
    expect(w.VildaOtyloscKartaUI.stanWizyty(ctx()).starsza).toBe(false);
    expect(kod(w, undefined)).toBe('nie-wiadomo');
    expect(w.VildaOtyloscKartaUI.dostepZdarzen(ctx()).blokada).toBe('nie-wiadomo');
    expect(kod(w, OSTATNI)).toBe('starsza');
  });

  it('Kontynuacja od pacjenta poza wizytą: tylko w trwającym leczeniu i bez zmiany leku', () => {
    const D = modul().VildaDziennikOtylosci, k = (lista, nad) => D.kontynuacjaPozaWizyta(D.zloz([], lista), { id: 'kandydat', ...dane(nad), weightSource: 'pacjent' });
    expect(k([START])).toBeNull();
    expect(k([START], { dose: '1,7 mg / tydz.' })).toBeNull();
    expect(k([])).toBe('pierwszy-wpis');
    expect(k([START, punkt('k', '2026-08-01', { type: 'end' })])).toBe('pierwszy-wpis');
    expect(k([START], { drug: SAXENDA })).toBe('zmiana-leku');
  });
});

describe('wpisy jednej wizyty', () => {
  const zapisane = (D, lista) => D.zloz(lista.flatMap((d, i) => D.planNowego(D.zloz([], []), PID, dane(d), { wizyta: d.wizyta || wizytaZ(V1, true), teraz: new Date(1e12 + i) }).wersje).map((v) => D.zakoduj(PID, v)), []);
  const rodzaje = (l) => l.map((x) => x.punkt.type);

  it('z pomiarem wizyty: Kontynuacja, Włączenie i Zakończenie obok siebie; zakaz dotyczy drugiej Kontynuacji', () => {
    const D = modul().VildaDziennikOtylosci, zdarzenia = zapisane(D, [{ type: 'end' }, { type: 'start', drug: SAXENDA }]);
    expect(D.wpisZPomiaremWizyty(zdarzenia, V1, null, 'continue')).toBeNull();
    const zKontynuacja = zapisane(D, [{ type: 'end' }, { type: 'start', drug: SAXENDA }, {}]), k = D.wpisZPomiaremWizyty(zKontynuacja, V1, null, 'continue');
    expect(k.punkt.type).toBe('continue');
    expect(rodzaje(D.wpisyZPomiaremWizyty(zKontynuacja, V1))).toEqual(['continue', 'start', 'end']);
    expect(rodzaje(D.wpisyZPomiaremWizyty(zKontynuacja, V1, [k.entryId]))).toEqual(['start', 'end']);
    // Przełącznik wyłączony: jak dotąd jeden wpis, każdego rodzaju.
    expect(rodzaje(DZIS.wpisyZPomiaremWizyty(zdarzenia, V1))).toHaveLength(1);
    expect(DZIS.wpisZPomiaremWizyty(zdarzenia, V1, null, 'continue')).not.toBeNull();
  });

  it('ostrzeżenie o innym pomiarze: różni się tylko drugi wpis — tekst i przycisk o nim', () => {
    const w = modul(EDYCJA), stan = zapisane(w.VildaDziennikOtylosci, [{}, { type: 'end', weight: 73.9 }]), W = w.VildaOtyloscKartaUI;
    const formularz = (weight, height = 163, ready = true) => { w.VildaDataImportExport = { getSaveReadiness: () => ({ ready }), captureCurrentUserDataReadOnly: () => ({ visit: { visitId: V1 }, user: { weight, height, measuredAtISO: '2026-11-10' } }) }; };
    formularz(74.6);
    expect(W.wpisZInnymPomiarem(ctx(), stan).punkt.type).toBe('end');
    expect(W.ostrzezeniePomiaru(ctx(), stan).replace(/\u00a0/g, ' ')).toBe('W wizycie jest 74,6 kg, a we wpisie 73,9 kg.');
    formularz(75);
    expect(W.wpisZInnymPomiarem(ctx(), stan).punkt.type).toBe('continue');
    formularz(null);
    expect([W.wpisZInnymPomiarem(ctx(), stan), W.ostrzezeniePomiaru(ctx(), stan)]).toEqual([null, '']);
    formularz(75, 163, false);
    expect([W.wpisZInnymPomiarem(ctx(), stan), W.ostrzezeniePomiaru(ctx(), stan)]).toEqual([undefined, null]);
  });

  it('ostrzeżenie przed Koszem liczy zdarzenie od pacjenta po oznaczeniu wizyty; wpis bez oznaczenia — nie', () => {
    const D = modul().VildaDziennikOtylosci, OD = { weightSource: 'pacjent', heightSource: 'pacjent' };
    const stan = zapisane(D, [{ type: 'end', ...OD, wizyta: wizytaZ(V1) }]);
    expect(rodzaje(D.wpisyWizyty(stan, V1))).toEqual(['end']);
    expect(DZIS.wpisyWizyty(stan, V1)).toEqual([]);
    expect(D.wpisyWizyty(D.zloz(D.planNowego(D.zloz([], []), PID, dane(OD)).wersje.map((v) => D.zakoduj(PID, v)), []), V1)).toEqual([]);
  });
});

describe('„+ Kontynuacja”, wiek nowego wpisu', () => {
  async function wKarcie(lista0, wlaczony = true) {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista0);
    const k = await karta(U, w.pid, 'bez', w.wizyta, { lista0 });
    if (wlaczony) wlaczZdarzenia(k.w);
    await k.rysuj();
    k.przycisk('+\u00a0Kontynuacja').click();
    const zapisy = async () => (await notatki(U, w.pid)).map(DZIS.odkoduj).filter((v) => v?.op === 'zapis');
    return { k, zapisy, ile: async () => (await zapisy()).length };
  }
  it.each([
    ['wcześniejszy wpis bez wieku', '2026-05-20', { ...START, ageYears: 0, ageMonths: 0 }, [0, 0]],
    ['data sprzed pierwszego wpisu', '2026-04-10', { ...START, type: 'continue', ageMonths: 6 }, [13, 6]],
    ['żaden wpis nie ma daty', '2026-11-05', { ...START, dateISO: null, ageYears: 13, ageMonths: 1 }, [13, 1]],
  ])('przełącznik wyłączony, %s: zapisuje jak dotąd', async (_opis, dzien, wpis, wiek) => {
    const { k, zapisy } = await wKarcie([wpis], false);
    k.wpisz({ vdoDate: dzien, vdoW: '71' });
    k.okno().dispatch('submit');
    await vi.waitFor(async () => expect((await zapisy()).map((v) => [v.dane.dateISO, v.dane.ageYears, v.dane.ageMonths])).toEqual([[dzien, ...wiek]]));
  });

  it('bez pewnego wieku odmawia, z wiekiem wcześniejszego wpisu zapisuje', async () => {
    const { k, ile } = await wKarcie([{ ...START, ageYears: 0, ageMonths: 0 }]);
    k.wpisz({ vdoDate: '2026-11-05', vdoW: '71' });
    k.okno().dispatch('submit');
    expect(k.pole('vdoLataErr').hidden).toBe(false);
    expect(k.pole('vdoLataErr').textContent).toBe('Podaj wiek: lata i miesiące (0–11).');
    expect(await ile()).toBe(0);
    const z = await wKarcie([START]);
    z.k.wpisz({ vdoDate: '2026-11-05', vdoW: '71' });
    z.k.okno().dispatch('submit');
    await vi.waitFor(async () => expect(await z.ile()).toBe(1));
  });

  it('drugie okno zakończyło leczenie: wpis od pacjenta zacząłby je od nowa, więc odmowa', async () => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10'), k = await karta(U, w.pid, 'bez', w.wizyta);
    const D = wlaczZdarzenia(k.w);
    await k.rysuj();
    k.przycisk('+\u00a0Kontynuacja').click();
    await D.zapisz(w.pid, D.planNowego(D.zloz(await notatki(U, w.pid), [START]), w.pid, dane({ type: 'end', dateISO: '2026-11-01' })).wersje, { vault: U.vault });
    const przed = (await notatki(U, w.pid)).length;
    k.wpisz({ vdoDate: '2026-11-05', vdoW: '71' });
    k.okno().dispatch('submit');
    await vi.waitFor(() => expect(k.bladOkna()).toBe('Ten wpis zaczyna leczenie albo zmienia lek. Dodasz go w Gabinecie, w otwartej wizycie.'));
    expect((await notatki(U, w.pid)).length).toBe(przed);
  });
});
