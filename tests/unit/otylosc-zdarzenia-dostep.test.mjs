// Zdarzenia przebiegu z Karty (P-OTYLOSC-DO-KARTY, etap 5, PR 5a): kto i gdzie może je zapisać, kilka wpisów z pomiarem jednej wizyty,
// ostrzeżenie o innym pomiarze i przed Koszem, wiek w „+ Kontynuacja”. PRODUKCYJNE moduły, prawdziwy sejf. Dane wyłącznie FIKCYJNE.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { D as DZIENNIK, SAXENDA, START, V1, dane, karta, notatki, nowaWizyta, punkt, wizytaZ } from '../support/karta-wpisow-otylosci.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

beforeEach(ustawZegar);
const PID = 'fikcyjny-pacjent-1', OSTATNI = { snapshotId: 'zapis-1', visitId: V1, savedAtISO: '2026-11-10T10:00:00.000Z' };
const PRZYSZLY = { ...OSTATNI, savedAtISO: '2099-01-01T10:00:00.000Z' };

/** Okno z modułem Karty; `wizyta` — stan VildaHomeEncounter. */
function modul(wizyta) {
  const w = { document: { addEventListener() {} }, addEventListener() {}, WeakMap, sessionStorage: { getItem: () => PID },
    VildaHomeEncounter: { state: () => wizyta || { mode: 'browse' } } };
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  return w;
}
const EDYCJA = { mode: 'edit', snapshotId: 'zapis-1', visitId: V1, dateCertain: true }, NOWA = { mode: 'new', snapshotId: null, visitId: V1, dateCertain: true };
const ctx = (nad = {}) => ({ patientId: PID, prezentacja: 'gabinet', captureVisitBinding: () => ({ visitContext: { visitId: V1 } }), ...nad });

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
    // Dawny wpis bez daty stoi na końcu; okno podpowiada lek z wpisu z datą.
    const bezDaty = [START, punkt('k', '', { drug: '', substance: '' })];
    expect([k(bezDaty), k(bezDaty, { drug: SAXENDA })]).toEqual([null, 'zmiana-leku']);
    expect(k([START, punkt('k', '', { type: 'end' })])).toBe('pierwszy-wpis');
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
    expect(D.wpisyWizyty(D.zloz(D.planNowego(D.zloz([], []), PID, dane(OD)).wersje.map((v) => D.zakoduj(PID, v)), []), V1)).toEqual([]);
  });
});

describe('„+ Kontynuacja”, wiek nowego wpisu', () => {
  async function wKarcie(lista0) {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista0);
    const k = await karta(U, w.pid, 'bez', w.wizyta, { lista0 });
    k.przycisk('+\u00a0Kontynuacja').click();
    const zapisy = async () => (await notatki(U, w.pid)).map(DZIENNIK.odkoduj).filter((v) => v?.op === 'zapis');
    return { k, zapisy, ile: async () => (await zapisy()).length };
  }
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
    const D = k.w.VildaDziennikOtylosci;
    k.przycisk('+\u00a0Kontynuacja').click();
    await D.zapisz(w.pid, D.planNowego(D.zloz(await notatki(U, w.pid), [START]), w.pid, dane({ type: 'end', dateISO: '2026-11-01' })).wersje, { vault: U.vault });
    const przed = (await notatki(U, w.pid)).length;
    k.wpisz({ vdoDate: '2026-11-05', vdoW: '71' });
    k.okno().dispatch('submit');
    await vi.waitFor(() => expect(k.bladOkna()).toBe('Ten wpis zaczyna leczenie albo zmienia lek. Dodasz go w Gabinecie, w otwartej wizycie.'));
    expect((await notatki(U, w.pid)).length).toBe(przed);
  });
});
