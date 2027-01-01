// Zapis zdarzenia przebiegu z Karty (P-OTYLOSC-DO-KARTY, etap 5, PR 5a): dziennik, potem wizyta, a wynik z ponownego odczytu.
// PRAWDZIWY sejf, dziennik, reguły, kontekst wizyty i vilda_home_encounter.js; atrapą jest formularz strony (wizyta-listy-otylosci.mjs).
// Dane wyłącznie FIKCYJNE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dziennikBezUniewazniania } from '../support/przelacznik-listy-otylosci.mjs';
import { BEZ_LEKU, dane, gabinet, najnowsza, notatki, opis, punkt, strona, wizyta } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const MOU = { drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substance: 'Tirzepatyd', dose: '2,5 mg / tydz.' };
const DAWNE = [punkt('fikc-1', 'start', '2026-03-10', 80), punkt('fikc-2', 'continue', '2026-06-10', 76)];
const DZIEN = '2026-11-24', OD = { weightSource: 'pacjent', heightSource: 'pacjent' };
const KONIEC = { dane: dane('end', DZIEN, 74) }, NOWY_LEK = { dane: dane('start', DZIEN, 74, MOU) };
const gotowe = [...opis(DAWNE), `end ${DZIEN} 74`, `start ${DZIEN} 74`];

/**
 * Otwarta wizyta na Start: 'nowa' (jeszcze niezapisana), 'edycja' (ostatnia zapisana), 'starsza'. `S.awaria[nazwa]` — funkcja sejfu
 * podstawiona zamiast prawdziwej: (prawdziwa, ...argumenty).
 */
async function scena(gdzie = 'nowa', { lista = DAWNE } = {}) {
  const U = await gabinet(), pid = await wizyta(U, '2026-10-20', lista);
  if (gdzie !== 'nowa') await wizyta(U, DZIEN, lista, pid);
  const awaria = {}, prawdziwy = U.vault;
  U.win.VildaVault = U.vault = { ...prawdziwy };
  for (const nazwa of ['savePatientNoteOnce', 'listPatientNotesForPatient', 'getNewestSnapshot', 'isUnlocked']) {
    U.vault[nazwa] = (...a) => (awaria[nazwa] ? awaria[nazwa](prawdziwy[nazwa], ...a) : prawdziwy[nazwa](...a));
  }
  const S = await strona(U), w = S.win;
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  const wyjscia = new Set();
  Object.assign(w, { addEventListener: (t, f) => t === 'beforeunload' && wyjscia.add(f), removeEventListener: (t, f) => t === 'beforeunload' && wyjscia.delete(f), setTimeout: (f) => setTimeout(f, 0) });
  w.VildaDataImportExport.captureCurrentUserDataReadOnly = () => ({ visit: w.VildaVisitContext.capture(null, { patientId: pid, readOnly: true }), user: S.formularz.user });
  if (gdzie === 'nowa') await S.nowa(pid); else await S.edytuj(pid, gdzie === 'starsza' ? '2026-10-20' : DZIEN);
  const ctx = { patientId: pid, prezentacja: 'gabinet', homeContext: null, captureVisitBinding: S.H.captureDocumentationBinding, onZmiana: vi.fn() };
  const Wi = w.VildaOtyloscKartaUI, liczba = async () => (await notatki({ vault: prawdziwy }, pid)).length;
  const X = { U, S, w, pid, ctx, awaria, wyjscia, liczba, prawdziwy,
    akcja: (wpisy, nad) => w.VildaDziennikOtylosciUI.zdarzenie(ctx, { otwarta: Wi.stanWizyty({ ...ctx, najnowsza: null }), wpisy, ...nad }),
    wizyty: async () => (await prawdziwy.getPatientVisits(pid)).map((v) => [v.clinicalDateISO, v.rev, opis(v.payload.obesityTherapyPoints)]).sort(),
    lista: async () => opis((await prawdziwy.getNewestSnapshot(pid)).payload.obesityTherapyPoints),
    dziennik: async () => { const D = w.VildaDziennikOtylosci; return opis(D.zloz(await prawdziwy.listPatientNotesForPatient(pid), DAWNE).punkty); },
    leczony: async (drugKey = '') => (await prawdziwy.previewPatientListRule({ type: 'obesity', drugKey, scope: 'active' })).patientIds.includes(pid) };
  krok();
  return X;
}
/** Akcja, w której `zrob` dzieje się między pierwszym a drugim odczytem dziennika (zaraz po ensureRecorded). */
function zPrzerwa(X, wpisy, zrob) {
  const otwarta = X.w.VildaOtyloscKartaUI.stanWizyty({ ...X.ctx, najnowsza: null }), { wiazanie } = otwarta;
  return X.akcja(wpisy, { otwarta: { ...otwarta, wiazanie: { ...wiazanie, ensureRecorded: async () => { const r = await wiazanie.ensureRecorded(); await zrob(); return r; } } } });
}
/** Ponowny zapis: nic nie przybyło ani w wizytach, ani w dzienniku. */
async function bezZapisu(X, zrob) {
  const przed = [await X.wizyty(), await X.liczba()], r = await zrob();
  expect([await X.wizyty(), await X.liczba()]).toEqual(przed);
  return r;
}
/** n-ty nowy wpis (bez przenoszonych punktów) kończy się błędem: przed zapisem albo zaraz po nim. */
function psuj(X, ktory, kiedy) {
  let ile = 0;
  X.awaria.savePatientNoteOnce = async (f, n, ...a) => {
    const nowy = !n.id.startsWith('otylm-') && ++ile === ktory;
    if (nowy && kiedy === 'przed') throw new Error('fikcyjna awaria');
    const r = await f(n, ...a);
    if (nowy) throw new Error('fikcyjna awaria');
    return r;
  };
  return () => { delete X.awaria.savePatientNoteOnce; };
}
const pelny = async (a) => { const r = await a.zapisz(); return r.stan === 'nic' ? r : a.zakoncz(); };

describe('trzy czynności: dziennik, wizyta i listy pacjentów od razu', () => {
  it.each(['nowa', 'edycja'])('%s wizyta: Zakończenie, Włączenie, zmiana leku', async (gdzie) => {
    const Z = await scena(gdzie);
    expect(await Z.leczony('wegovy')).toBe(true);
    const a = Z.akcja([KONIEC]);
    expect(await a.zapisz()).toMatchObject({ stan: 'wpis', kod: null, pewne: true, wpisy: { brakujace: [] } });
    expect(await Z.leczony()).toBe(true); // listy zna dopiero zapis wizyty
    expect(Z.wyjscia.size).toBeGreaterThan(0);
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc', kod: null });
    expect([Z.wyjscia.size, Z.ctx.onZmiana.mock.calls]).toEqual([0, [[{ nowy: true }]]]);
    expect([await Z.leczony(), await Z.lista()]).toEqual([false, [...opis(DAWNE), `end ${DZIEN} 74`]]);
    expect(await pelny(Z.akcja([NOWY_LEK]))).toMatchObject({ stan: 'calosc' });
    expect([await Z.leczony('mounjaro'), await Z.leczony('wegovy'), await Z.lista()]).toEqual([true, false, gotowe]);

    const L = await scena(gdzie);
    expect(await pelny(L.akcja([KONIEC, NOWY_LEK]))).toMatchObject({ stan: 'calosc', wpisy: { brakujace: [] } });
    expect([await L.leczony('mounjaro'), await L.leczony('wegovy'), await L.lista()]).toEqual([true, false, gotowe]);
    expect(await L.liczba()).toBe(4);
  });

  it('pacjent bez wpisów, pusta wizyta, pomiar od pacjenta: Włączenie z datą wsteczną ma oznaczenie wizyty bez „pomiar”', async () => {
    const X = await scena('nowa', { lista: [] });
    expect(await pelny(X.akcja([{ dane: dane('start', '2026-09-01', 77, OD) }]))).toMatchObject({ stan: 'calosc' });
    expect([await X.leczony('wegovy'), await X.lista()]).toEqual([true, ['start 2026-09-01 77']]);
    const [v] = (await notatki(X.U, X.pid)).map(X.w.VildaDziennikOtylosci.odkoduj);
    expect(v.wizyta).toEqual({ visitId: X.S.H.state(X.pid).visitId, clinicalDateISO: DZIEN });
    expect((await X.wizyty()).map((x) => x[0])).toEqual(['2026-10-20', DZIEN]);
  });

  it.each([['bez Kontynuacji', false, {}], ['z Kontynuacją', true, {}], ['Włączenie bez leku', false, BEZ_LEKU]])('Włączenie i zmiana leku w jednej wizycie: %s', async (_opis, zKontynuacja, lek) => {
    const X = await scena('nowa', { lista: [] }), WEG = { dane: dane('start', DZIEN, 74, lek) };
    expect(await pelny(X.akcja([WEG]))).toMatchObject({ stan: 'calosc', wizytaZapisana: true });
    if (zKontynuacja) {
      const D = X.w.VildaDziennikOtylosci;
      krok();
      for (const v of D.planNowego(D.zloz(await notatki(X.U, X.pid), []), X.pid, dane('continue', DZIEN, 74)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    }
    krok();
    // Bez pytania o powtórkę, choć Włączenie ma tę samą datę i masę.
    expect(await pelny(X.akcja([{ ...KONIEC, cykl: 1 }, { ...NOWY_LEK, cykl: 2 }]))).toMatchObject({ stan: 'calosc', wizytaZapisana: false });
    expect(await X.lista()).toEqual([`start ${DZIEN} 74`, ...(zKontynuacja ? [`continue ${DZIEN} 74`] : []), `end ${DZIEN} 74`, `start ${DZIEN} 74`]);
    expect([await X.leczony('mounjaro'), await X.leczony('wegovy')]).toEqual([true, false]);
    // Ta sama zmiana z drugiego, starego okna: zatrzymują ją reguły albo numer cyklu.
    expect(['reguly', 'inny-cykl']).toContain((await bezZapisu(X, () => X.akcja([{ ...KONIEC, cykl: 1 }, { ...NOWY_LEK, cykl: 2 }]).zapisz())).kod);
  });

  it('Kontynuacja i zmiana leku z pomiarem tej samej wizyty; druga Kontynuacja bez znanej daty — odmowa', async () => {
    const X = await scena('edycja'), D = X.w.VildaDziennikOtylosci, wiz = { visitId: X.S.H.state(X.pid).visitId, clinicalDateISO: DZIEN };
    await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, D.planNowego(D.zloz([], DAWNE), X.pid, dane('continue', DZIEN, 74), { wizyta: { ...wiz, pomiar: true } }).wersje.at(-1)));
    krok();
    const zWizyty = [KONIEC, NOWY_LEK].map((x) => ({ ...x, zWizyty: true }));
    expect(await pelny(X.akcja(zWizyty))).toMatchObject({ stan: 'calosc' });
    expect(await X.lista()).toEqual([...opis(DAWNE), `continue ${DZIEN} 74`, `end ${DZIEN} 74`, `start ${DZIEN} 74`]);
    const r = await bezZapisu(X, () => X.akcja([{ dane: dane('continue', DZIEN, 74, MOU), bezWlaczenia: true, zWizyty: true }]).zapisz());
    expect(r).toMatchObject({ stan: 'nic', kod: 'drugi-wpis-wizyty' });
  });
});

describe('odmowa niczego nie zapisuje, nawet nowej wizyty', () => {
  it.each([['starsza', OD], ['starsza', {}]])('%s wizyta, źródło %o', async (gdzie, zrodlo) => {
    const X = await scena(gdzie);
    expect(await bezZapisu(X, () => X.akcja([{ dane: dane('end', DZIEN, 74, zrodlo) }]).zapisz())).toMatchObject({ stan: 'nic', kod: 'starsza', pewne: true });
    expect(X.wyjscia.size).toBe(0);
  });

  it('„Tylko odczyt”, Karta w oknie, zajęta wizyta, inna wizyta niż przy otwarciu okna — także przy pomiarze od pacjenta', async () => {
    const X = await scena(), wpis = [{ dane: dane('end', DZIEN, 74, OD) }], otwarta = X.w.VildaOtyloscKartaUI.stanWizyty({ ...X.ctx, najnowsza: null });
    const z = (nad, opcje) => bezZapisu(X, () => X.w.VildaDziennikOtylosciUI.zdarzenie({ ...X.ctx, ...nad }, { otwarta, wpisy: wpis, ...opcje }).zapisz());
    expect(await z({ prezentacja: 'okno' })).toMatchObject({ kod: 'okno' });
    expect(await z({ captureVisitBinding: () => ({ blocked: true }) })).toMatchObject({ kod: 'zajeta' });
    expect(await z({}, { otwarta: { ...otwarta, visitId: 'inna' } })).toMatchObject({ kod: 'wizyta-zmieniona' });
    // Okno otwarte w chwili zapisu wizyty albo bez wizyty: odmowa z tekstem, a nie błąd techniczny.
    const zajeta = X.w.VildaOtyloscKartaUI.stanWizyty({ ...X.ctx, captureVisitBinding: () => ({ blocked: true }) });
    expect(zajeta).toEqual({ blokada: true });
    expect(await z({}, { otwarta: zajeta })).toMatchObject({ stan: 'nic', kod: 'zajeta', tekst: 'Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.' });
    expect(await z({}, { otwarta: null })).toMatchObject({ kod: 'wizyta-zmieniona' });
    expect(await z({ homeContext: { actorLifetimeVersion: 1, isCurrent: () => false, onDialog() {} } })).toMatchObject({ kod: 'karta-zamknieta' });
    const B = await scena('edycja');
    await B.S.H.finish(B.pid);
    expect(await bezZapisu(B, () => B.akcja(wpis).zapisz())).toMatchObject({ kod: 'poza-wizyta' });
  });

  it('ostatni zapis z przyszłości: nowa wizyta nie zmieniłaby list', async () => {
    const X = await scena();
    X.awaria.getNewestSnapshot = async (f, ...a) => ({ ...(await f(...a)), savedAtISO: '2099-01-01T00:00:00.000Z' });
    expect(await bezZapisu(X, () => X.akcja([KONIEC]).zapisz())).toMatchObject({ kod: 'zegar' });
  });

  it('zły tylko drugi wpis, brak wieku, zły format, powtórka, inny pomiar, nieudany odczyt', async () => {
    const X = await scena(), z = (wpisy, nad) => bezZapisu(X, () => X.akcja(wpisy, nad).zapisz());
    expect(await z([KONIEC, { dane: { ...NOWY_LEK.dane, height: null } }])).toMatchObject({ kod: 'reguly', ktory: 1, odmowa: { kod: 'brak-wzrostu' } });
    expect(await z([KONIEC, { dane: { ...NOWY_LEK.dane, ageYears: null, ageMonths: null } }])).toMatchObject({ kod: 'wiek', ktory: 1 });
    expect(await z([{ dane: { ...KONIEC.dane, weight: 0 } }])).toMatchObject({ kod: 'dane', bledy: ['masa'] });
    expect(await z([{ ...KONIEC, cykl: 2 }])).toMatchObject({ kod: 'inny-cykl' });
    X.S.masa(73);
    X.S.formularz.user.measuredAtISO = DZIEN;
    expect(await z([{ ...KONIEC, zWizyty: true }])).toMatchObject({ kod: 'pomiar-zmieniony' });
    X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); };
    expect(await z([KONIEC])).toMatchObject({ stan: 'nic', kod: 'nie-wiadomo', pewne: true });
  });

  it('powtórka tego samego rodzaju pyta; „Zapisz mimo to” idzie dalej do reguł', async () => {
    const X = await scena('edycja');
    await pelny(X.akcja([KONIEC]));
    // Nowa akcja z tym samym Zakończeniem: reguły odmawiają wcześniej niż pytanie.
    expect(await bezZapisu(X, () => X.akcja([KONIEC]).zapisz())).toMatchObject({ kod: 'reguly', odmowa: { kod: 'drugie-zakonczenie' } });
    const K = await scena('nowa', { lista: [punkt('fikc-1', 'continue', DZIEN, 74)] }), dopisz = [{ dane: dane('continue', DZIEN, 74), bezWlaczenia: true }];
    expect(await bezZapisu(K, () => K.akcja(dopisz).zapisz())).toMatchObject({ kod: 'powtorka', odmowa: { punkt: { id: 'fikc-1' } } });
    expect(await K.akcja(dopisz, { powtorka: true }).zapisz()).toMatchObject({ stan: 'wpis' });
  });

  it('drugie okno kończy leczenie między odczytami: bez drugiego Zakończenia', async () => {
    const X = await scena('edycja'), D = X.w.VildaDziennikOtylosci;
    const a = zPrzerwa(X, [KONIEC], async () => {
      for (const v of D.planNowego(D.zloz([], DAWNE), X.pid, dane('end', '2026-11-20', 74.5)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    });
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'reguly', odmowa: { kod: 'drugie-zakonczenie' } });
    expect((await X.dziennik()).filter((x) => x.startsWith('end'))).toEqual(['end 2026-11-20 74.5']);
  });

  it('odmowa po zapisaniu nowej wizyty: „nic” o wpisie, a wizytaZapisana mówi o wizycie', async () => {
    const X = await scena(), D = X.w.VildaDziennikOtylosci, ile = async () => (await X.wizyty()).length;
    const a = zPrzerwa(X, [KONIEC], async () => {
      for (const v of D.planNowego(D.zloz([], DAWNE), X.pid, dane('end', '2026-11-20', 74.5)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    });
    expect(await ile()).toBe(1);
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'reguly', pewne: true, wizytaZapisana: true });
    expect(await ile()).toBe(2);
    expect(await X.akcja([KONIEC]).zapisz()).toMatchObject({ stan: 'nic', wizytaZapisana: false }); // wizyta nie jest już nowa
    // Wizyta zapisana mimo błędu z ensureRecorded.
    const Y = await scena(), b = zPrzerwa(Y, [KONIEC], async () => { throw new Error('fikcyjna awaria'); });
    expect(await b.zapisz()).toMatchObject({ stan: 'nic', kod: 'wizyta-niezapisana', wizytaZapisana: true });
    const Z = await scena();
    Z.S.bladZapisu = true;
    expect(await bezZapisu(Z, () => Z.akcja([KONIEC]).zapisz())).toMatchObject({ stan: 'nic', kod: 'wizyta-niezapisana', wizytaZapisana: false });
  });

  it('pomiar zmieniony w trakcie zapisu wizyty, formularz niegotowy, odmowa pomiarów z tekstem dla lekarza', async () => {
    const zWizyty = [{ ...KONIEC, zWizyty: true }], bezWpisow = async (X, a) => { const r = await a.zapisz(); expect(await X.liczba()).toBe(0); return r; };
    const X = await scena();
    X.S.masa(74);
    X.S.formularz.user.measuredAtISO = DZIEN;
    expect(await bezWpisow(X, zPrzerwa(X, zWizyty, () => X.S.masa(73)))).toMatchObject({ stan: 'nic', kod: 'pomiar-zmieniony', ktory: 0 });
    const Y = await scena(), czekaj = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (f, _ms, ...a) => czekaj(f, 0, ...a)); // limit gotowości trwa 8 s
    Y.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: false });
    expect(await bezZapisu(Y, () => Y.akcja(zWizyty).zapisz())).toMatchObject({ stan: 'nic', kod: 'pomiar-niegotowy', tekst: 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.' });
    const Z = await scena(), c = zPrzerwa(Z, [KONIEC], async () => { throw Object.assign(new Error('Pomiary w wizycie zmieniły się.'), { forUser: true }); });
    expect(await bezWpisow(Z, c)).toMatchObject({ stan: 'nic', kod: 'pomiary-zmienione', tekst: 'Pomiary w wizycie zmieniły się.' });
  });

  it('trwające „Usuń” albo „Cofnij”, inne konto, inna sesja: bez zapisu', async () => {
    const X = await scena('edycja');
    let koniec;
    const usuwanie = X.w.VildaOtyloscKartaUI.naCzasZapisu(X.ctx, () => new Promise((ok) => { koniec = ok; }));
    expect(await bezZapisu(X, () => X.akcja([KONIEC]).zapisz())).toMatchObject({ stan: 'nic', kod: 'zapis-trwa', pewne: true });
    koniec();
    await usuwanie;
    expect(await X.akcja([KONIEC]).zapisz()).toMatchObject({ stan: 'wpis' });
    for (const zmien of [(V) => { const u = V.getCurrentUser(); V.getCurrentUser = () => ({ ...u, userId: 'inne-konto' }); }, (V) => { V.assertSyncOperationSession = () => { throw new Error('inna sesja'); }; }]) {
      const Y = await scena('edycja'), a = Y.akcja([KONIEC]);
      zmien(Y.U.vault);
      expect(await bezZapisu(Y, () => a.zapisz())).toMatchObject({ stan: 'przerwano' });
    }
  });
});

describe('przerwany zapis dziennika', () => {
  it('wynik mówi dziennik, nie błąd: przed zapisem „nic”, po zapisie „wpis”; ponowienie bez powtórzeń', async () => {
    const X = await scena(), a = X.akcja([KONIEC]);
    let napraw = psuj(X, 1, 'przed');
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'blad-zapisu', tekst: 'fikcyjna awaria', pewne: true });
    expect(X.wyjscia.size).toBe(0);
    napraw(); napraw = psuj(X, 1, 'po');
    expect(await a.zapisz()).toMatchObject({ stan: 'wpis', pewne: true });
    napraw();
    for (let i = 0; i < 3; i++) expect(await a.zapisz()).toMatchObject({ stan: 'wpis' });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect([await X.liczba(), await X.dziennik()]).toEqual([3, [...opis(DAWNE), `end ${DZIEN} 74`]]);
  });

  it('nie da się odczytać dziennika po błędzie: pewne: false, a ponowienie rozstrzyga', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]), napraw = psuj(X, 1, 'po'), zapis = X.awaria.savePatientNoteOnce;
    X.awaria.savePatientNoteOnce = async (...x) => { try { return await zapis(...x); } catch (e) { X.awaria.listPatientNotesForPatient = async () => { throw new Error('brak odczytu'); }; throw e; } };
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'blad-zapisu', pewne: false });
    expect(await a.zapisz()).toMatchObject({ stan: 'nic', kod: 'nie-wiadomo', pewne: false }); // dalej nie wiadomo: pola zostają zablokowane
    napraw(); delete X.awaria.listPatientNotesForPatient;
    expect(await a.zapisz()).toMatchObject({ stan: 'wpis' });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect(await X.liczba()).toBe(3);
  });

  it('połowa zmiany leku: ponowienie tym samym planem daje całość', async () => {
    const X = await scena(), a = X.akcja([KONIEC, NOWY_LEK]), napraw = psuj(X, 2, 'przed'), r = await a.zapisz();
    expect(r).toMatchObject({ stan: 'polowa', kod: 'blad-zapisu', pewne: true });
    expect([r.wpisy.zapisane.length, r.wpisy.brakujace.length, X.wyjscia.size > 0]).toEqual([1, 1, true]);
    napraw();
    const po = await a.zapisz();
    expect(po).toMatchObject({ stan: 'wpis', wpisy: { zapisane: [...r.wpisy.zapisane, ...r.wpisy.brakujace], brakujace: [] } });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect([await X.liczba(), await X.lista()]).toEqual([4, gotowe]);
  });

  it('połowa i zamknięte okno: wizyta zna zakończenie, potem samo Włączenie dodaje się bez odmowy', async () => {
    const X = await scena(), a = X.akcja([KONIEC, NOWY_LEK]), napraw = psuj(X, 2, 'przed');
    await a.zapisz();
    const r = await a.zakoncz();
    expect(r.stan).toBe('calosc');
    expect(r.wpisy.brakujace).toHaveLength(1);
    expect([await X.leczony(), await X.lista(), X.wyjscia.size]).toEqual([false, [...opis(DAWNE), `end ${DZIEN} 74`], 0]);
    napraw();
    expect(await pelny(X.akcja([NOWY_LEK]))).toMatchObject({ stan: 'calosc' });
    expect(await X.lista()).toEqual(gotowe);
  });

  it('dwa kliknięcia naraz: jeden zapis', async () => {
    const X = await scena(), a = X.akcja([KONIEC]), b = X.akcja([KONIEC]);
    const [r1, r2, r3] = await Promise.all([a.zapisz(), a.zapisz(), b.zapisz()]);
    expect([r1.stan, r2.kod, r2.pewne, r3.kod, r3.pewne]).toEqual(['wpis', 'zapis-trwa', false, 'zapis-trwa', true]);
    expect(a.stan()).toBe(r1);
    expect(await X.liczba()).toBe(3);
  });

  it('blokada sejfu między wpisami i przed zapisem: przerwano, bez dalszych zapisów', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC, NOWY_LEK]);
    X.awaria.savePatientNoteOnce = async (f, n, ...x) => { const r = await f(n, ...x); if (!n.id.startsWith('otylm-')) X.awaria.isUnlocked = () => false; return r; };
    expect(await a.zapisz()).toMatchObject({ stan: 'przerwano', wpisy: { zapisane: [expect.any(String)] } });
    expect(X.wyjscia.size).toBe(0);
    expect((await X.dziennik()).slice(2)).toEqual([`end ${DZIEN} 74`]);
    expect((await X.wizyty()).map((v) => v[1] || 0)).toEqual([0, 0]);
    const Y = await scena();
    const b = Y.akcja([KONIEC]);
    Y.awaria.isUnlocked = () => false;
    expect(await bezZapisu(Y, () => b.zapisz())).toMatchObject({ stan: 'przerwano' });
    const Z = await scena('edycja'), c = zPrzerwa(Z, [KONIEC], async () => { Z.awaria.isUnlocked = () => false; });
    expect(await bezZapisu(Z, () => c.zapisz())).toMatchObject({ stan: 'przerwano', wpisy: { zapisane: [] } });
    const V = await scena('edycja'), d = V.akcja([KONIEC]);
    await d.zapisz();
    V.awaria.isUnlocked = () => false;
    expect(await bezZapisu(V, () => d.zakoncz())).toMatchObject({ stan: 'przerwano' });
  });

  it('zmiana wizyty w trakcie i wizyta w Koszu: „wizyta-zmieniona”, zero wpisów', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    X.awaria.savePatientNoteOnce = async () => { throw Object.assign(new Error('x'), { code: 'VISIT_DOCUMENT_STALE' }); };
    expect(await bezZapisu(X, () => a.zapisz())).toMatchObject({ stan: 'nic', kod: 'wizyta-zmieniona', pewne: true });
    const Y = await scena('edycja'), b = zPrzerwa(Y, [KONIEC], () => Y.S.edytuj(Y.pid, '2026-10-20'));
    expect(await bezZapisu(Y, () => b.zapisz())).toMatchObject({ stan: 'nic', kod: 'wizyta-zmieniona' });
  });
});

describe('zapis wizyty po wpisie', () => {
  it('nieudany: wpis zostaje, wynik „bez-wizyty”; po naprawie druga próba daje całość', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    await a.zapisz();
    X.S.bladZapisu = true;
    expect(await a.zakoncz()).toMatchObject({ stan: 'bez-wizyty', kod: 'wizyta-odmowa', wpisy: { zapisane: [expect.any(String)] } });
    expect([await X.leczony(), (await X.dziennik()).at(-1), X.wyjscia.size]).toEqual([true, `end ${DZIEN} 74`, 0]);
    X.S.bladZapisu = false;
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect(await X.leczony()).toBe(false);
  });

  it('o wyniku decyduje zapisana lista, nie wartość z save', async () => {
    const X = await scena('edycja'), save = X.S.H.save, H = X.w.VildaHomeEncounter;
    X.w.VildaHomeEncounter = { ...H, save: async (...x) => { await save(...x); throw new Error('fikcyjna przerwa'); } };
    expect(await pelny(X.akcja([KONIEC]))).toMatchObject({ stan: 'calosc' });
    const Y = await scena('edycja');
    Y.w.VildaHomeEncounter = { ...Y.w.VildaHomeEncounter, save: async () => true };
    expect(await pelny(Y.akcja([KONIEC]))).toMatchObject({ stan: 'bez-wizyty', kod: 'wizyta-odmowa' });
  });

  it('formularz niegotowy do końca limitu, wizyta zamknięta bez zapisu, nowsza wizyta z innego urządzenia', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    await a.zapisz();
    X.w.VildaDataImportExport.getSaveReadiness = () => ({ ready: false });
    expect(await a.zakoncz()).toMatchObject({ stan: 'bez-wizyty', kod: 'niegotowa' });

    const Y = await scena('edycja'), b = Y.akcja([KONIEC]);
    await b.zapisz();
    await Y.S.edytuj(Y.pid, '2026-10-20');
    expect(await b.zakoncz()).toMatchObject({ stan: 'bez-wizyty', kod: 'zamknieta' });

    const Z = await scena('edycja'), c = Z.akcja([KONIEC]);
    await c.zapisz();
    krok();
    await wizyta({ ...Z.U, vault: Z.prawdziwy }, '2026-11-25', DAWNE, Z.pid);
    expect(await c.zakoncz()).toMatchObject({ stan: 'bez-wizyty', kod: 'nowsza-wizyta' });
  });

  it('„Zakończ wizytę” kliknięte przed zapisem: bez drugiego zapisu, wynik z porównania', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    await a.zapisz();
    const koniec = X.S.H.finish(X.pid), r = await a.zakoncz();
    await koniec;
    expect(r).toMatchObject({ stan: 'calosc' });
    expect(X.S.zapisy).toBe(1);
  });

  it('długi zapis wizyty w toku: czeka do jego końca i dopiero wtedy zapisuje raz', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]), H = X.w.VildaHomeEncounter, zapisy = [];
    await a.zapisz();
    let zajete = 200; // dłużej niż limit na gotowość formularza (160 kroków)
    X.w.VildaHomeEncounter = { ...H, state: (p) => (zajete-- > 0 ? { ...H.state(p), busy: true } : H.state(p)), save: (p) => { zapisy.push(zajete); return H.save(p); } };
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect(zapisy).toHaveLength(1);
    expect(zapisy[0]).toBeLessThan(0);
  });

  it('otwarty edytor w Karcie: wizyta się nie zapisuje; po jego zamknięciu tak', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    let edytor = true;
    X.w.VildaHomePatientNative = { hasOpenInlineEditor: () => edytor };
    await a.zapisz();
    expect(await bezZapisu(X, () => a.zakoncz())).toMatchObject({ stan: 'bez-wizyty', kod: 'niegotowa' });
    edytor = false;
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
  });

  it('okno odrzucenia zmian wie o obu wpisach, a komunikatu o Kontynuacji nie ma', async () => {
    const X = await scena('edycja'), Wi = X.w.VildaOtyloscKartaUI, poDodaniu = vi.fn(Wi.poDodaniu);
    X.w.VildaOtyloscKartaUI = { ...Wi, poDodaniu };
    const r = await X.akcja([KONIEC, NOWY_LEK]).zapisz();
    expect(poDodaniu.mock.calls.map(([o]) => o)).toEqual(r.wpisy.zapisane.map((entryId) => ({ patientId: X.pid, entryId, bezKomunikatu: true })));
    expect(Wi.komunikat(X.pid)).toBeFalsy();
    expect(Wi.dodanyPoZapisie(X.pid)).toBeTruthy();
  });

  it('obcy wpis z synchronizacji w tej samej chwili i własny wpis usunięty gdzie indziej nie są błędem', async () => {
    const X = await scena('edycja'), D = X.w.VildaDziennikOtylosci, a = X.akcja([KONIEC]);
    await a.zapisz();
    const s = D.zloz(await notatki(X.U, X.pid), DAWNE);
    for (const v of D.planNowego(s, X.pid, dane('continue', '2026-08-10', 75)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    const Y = await scena('edycja'), b = Y.akcja([KONIEC]), { wpisy } = await b.zapisz();
    krok();
    for (const v of D.planUsuniecia(D.zloz(await notatki(Y.U, Y.pid), DAWNE), Y.pid, wpisy.zapisane[0]).wersje) await Y.prawdziwy.savePatientNoteOnce(D.zakoduj(Y.pid, v));
    expect(await b.zakoncz()).toMatchObject({ stan: 'calosc' });
  });

  it('inny pacjent przed zapisem wizyty: przerwano, żadna wizyta się nie zmienia', async () => {
    const X = await scena('edycja'), a = X.akcja([KONIEC]);
    await a.zapisz();
    const przed = await X.wizyty();
    X.w.sessionStorage.setItem('vildaCurrentPatientId', 'inny-fikcyjny-pacjent');
    expect(await a.zakoncz()).toMatchObject({ stan: 'przerwano' });
    expect([await X.wizyty(), X.wyjscia.size]).toEqual([przed, 0]);
  });
});

// Etap 6, PR 6a: poprawka, usunięcie, przywrócenie i unieważnienie tą samą drogą. Okna powstaną w 6b i 6c.
describe('zmiana zapisanych wpisów (etap 6)', () => {
  const stan = async (X) => X.w.VildaDziennikOtylosci.zloz(await X.prawdziwy.listPatientNotesForPatient(X.pid), (await X.prawdziwy.getNewestSnapshot(X.pid)).payload.obesityTherapyPoints);
  const kroki = (X, lista, nad) => X.akcja(undefined, { kroki: lista, ...nad });
  /** Krok na wpisie o rodzaju `typ` (ostatnim takim), z wersjami, które lekarz ma na ekranie. */
  async function krokNa(X, rodzaj, typ, nad = {}, zmiany) {
    const s = await stan(X), D = X.w.VildaDziennikOtylosci, d = (y) => y.punkt || y.biezaca.dane, pasuja = s.wpisy.filter((y) => d(y).type === typ).sort((a, b) => (d(a).dateISO < d(b).dateISO ? -1 : 1));
    const usuniete = pasuja.filter((y) => y.stan === 'usuniety'), x = (rodzaj === 'przywroc' && usuniete.length ? usuniete : pasuja).at(-1);
    return { rodzaj, id: x.punkt ? x.punkt.id : x.entryId, widziane: D.widzianeWersje(x), ...(zmiany ? { dane: { ...(x.punkt || x.biezaca.dane), weightSource: 'pacjent', heightSource: 'pacjent', ...zmiany } } : {}), ...nad };
  }
  /** Otwarta wizyta, w której zapisano już zmianę leku: Zakończenie i Włączenie. */
  async function poZmianieLeku(gdzie = 'edycja') {
    const X = await scena(gdzie);
    expect(await pelny(X.akcja([KONIEC, NOWY_LEK]))).toMatchObject({ stan: 'calosc' });
    krok();
    return X;
  }
  const para = async (X, rodzaj, z = {}, w = z) => [await krokNa(X, rodzaj, 'end', {}, rodzaj === 'popraw' ? z : null), await krokNa(X, rodzaj, 'start', {}, rodzaj === 'popraw' ? w : null)];
  const listy = async (X) => [await X.leczony('mounjaro'), await X.leczony('wegovy')];
  const wersje = async (X) => (await X.prawdziwy.listPatientNotesForPatient(X.pid)).map(X.w.VildaDziennikOtylosci.odkoduj);
  /** Żadna notatka nie zniknęła ani nie zmieniła treści; przybyło dokładnie `ile`. */
  async function dopisano(X, ile, zrob) {
    const przed = await X.prawdziwy.listPatientNotesForPatient(X.pid), r = await zrob(), po = await X.prawdziwy.listPatientNotesForPatient(X.pid);
    expect(po.length - przed.length).toBe(ile);
    for (const n of przed) expect(po.find((y) => y.id === n.id)).toEqual(n);
    return r;
  }

  it('usunięcie i przywrócenie Zakończenia: listy pacjentów od razu', async () => {
    const X = await scena('edycja');
    await pelny(X.akcja([KONIEC]));
    expect(await X.leczony()).toBe(false);
    krok();
    const usun = [await krokNa(X, 'usun', 'end')];
    expect(await dopisano(X, 1, () => pelny(kroki(X, usun)))).toMatchObject({ stan: 'calosc', kod: null, kroki: [{ ktory: 0, rodzaj: 'usun', zapisany: true }] });
    expect([await X.leczony('wegovy'), await X.lista()]).toEqual([true, opis(DAWNE)]);
    krok();
    expect(await dopisano(X, 1, async () => pelny(kroki(X, [await krokNa(X, 'przywroc', 'end')])))).toMatchObject({ stan: 'calosc' });
    expect([await X.leczony(), await X.lista()]).toEqual([false, [...opis(DAWNE), `end ${DZIEN} 74`]]);
    expect((await wersje(X)).filter((v) => v.op !== 'migracja').every((v) => v.wizyta.visitId === X.S.H.state(X.pid).visitId)).toBe(true);
  });

  it('zmiana leku jako całość: usunięcie, przywrócenie, poprawka wspólnej daty wcześniej i później; kolejność ustala dziennik', async () => {
    const X = await poZmianieLeku(), typy = (r) => r.kroki.map((k) => k.ktory); // 0 — Zakończenie, 1 — Włączenie
    let r = await dopisano(X, 2, async () => pelny(kroki(X, await para(X, 'usun'))));
    expect([r.stan, typy(r), await listy(X), await X.lista()]).toEqual(['calosc', [1, 0], [false, true], opis(DAWNE)]);
    krok();
    r = await dopisano(X, 2, async () => pelny(kroki(X, await para(X, 'przywroc'))));
    expect([r.stan, typy(r), await listy(X), await X.lista()]).toEqual(['calosc', [0, 1], [true, false], gotowe]);
    for (const [dateISO, kolejnosc] of [['2026-11-10', [0, 1]], ['2026-11-20', [1, 0]]]) {
      krok();
      r = await dopisano(X, 2, async () => pelny(kroki(X, await para(X, 'popraw', { dateISO, weight: 73.5 }))));
      expect([r.stan, typy(r), await X.lista()]).toEqual(['calosc', kolejnosc, [...opis(DAWNE), `end ${dateISO} 73.5`, `start ${dateISO} 73.5`]]);
    }
  });

  it('zmiana leku przerwana w połowie: dziennik bez niezgodności, ponowienie tym samym planem daje całość bez trzeciej wersji', async () => {
    const zmiany = [['usun'], ['przywroc'], ['popraw', { dateISO: '2026-11-10' }], ['popraw', { dateISO: '2026-11-25', ageMonths: 10 }], ['uniewaznij']];
    for (const [rodzaj, nowe] of zmiany) {
      const X = await poZmianieLeku(), C = X.w.VildaCykleLeczenia;
      if (rodzaj === 'przywroc') { await pelny(kroki(X, await para(X, 'usun'))); krok(); }
      if (rodzaj === 'uniewaznij') { await X.S.H.finish(X.pid); X.S.dzien = '2026-11-26'; await X.S.nowa(X.pid); krok(); }
      const lista = (await para(X, rodzaj, nowe)).map((k) => (rodzaj === 'uniewaznij' ? { ...k, przyczyna: { kod: 'omylkowy' } } : k));
      const a = kroki(X, lista), napraw = psuj(X, 2, 'przed'), r = await dopisano(X, 1, () => a.zapisz());
      expect(r, rodzaj).toMatchObject({ stan: 'polowa', kod: 'blad-zapisu', pewne: true, kroki: [{ zapisany: true }, { zapisany: false }] });
      const s = await stan(X);
      expect(C.podziel(s.punkty).niezgodnosci, `${rodzaj}: po pierwszym kroku`).toEqual([]);
      expect(s.konflikty).toEqual([]);
      if (rodzaj !== 'przywroc') expect(X.w.VildaDziennikOtylosci.zmianaLeku(s, lista[r.kroki[1].ktory].id, X.S.H.state(X.pid).visitId)).toBeNull();
      napraw();
      expect(await dopisano(X, 1, () => a.zapisz()), rodzaj).toMatchObject({ stan: 'wpis', kroki: [{ zapisany: true }, { zapisany: true }] });
      expect(await dopisano(X, 0, () => a.zapisz())).toMatchObject({ stan: 'wpis' });
      expect(await a.zakoncz(), rodzaj).toMatchObject({ stan: 'calosc' });
      expect(await listy(X), rodzaj).toEqual(rodzaj === 'usun' || rodzaj === 'uniewaznij' ? [false, true] : [true, false]);
    }
  });

  it('połowa i zamknięte okno: wizyta zna to, co jest w dzienniku, a drugi wpis usuwa się osobno', async () => {
    const X = await poZmianieLeku(), a = kroki(X, await para(X, 'usun')), napraw = psuj(X, 2, 'przed');
    expect(await a.zapisz()).toMatchObject({ stan: 'polowa' });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc', kroki: [{ rodzaj: 'usun', zapisany: true }, { zapisany: false }] });
    expect([await listy(X), await X.lista()]).toEqual([[false, false], [...opis(DAWNE), `end ${DZIEN} 74`]]);
    napraw(); krok();
    expect(await pelny(kroki(X, [await krokNa(X, 'usun', 'end')]))).toMatchObject({ stan: 'calosc' });
    expect(await listy(X)).toEqual([false, true]);
  });

  it('połowa, a drugi wpis zmieniono gdzie indziej: bez nadpisania', async () => {
    const X = await poZmianieLeku(), D = X.w.VildaDziennikOtylosci, lista = await para(X, 'usun'), a = kroki(X, lista), napraw = psuj(X, 2, 'przed');
    await a.zapisz();
    napraw(); krok();
    for (const v of D.planPoprawki(await stan(X), X.pid, lista[0].id, dane('end', DZIEN, 73)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    expect(await dopisano(X, 0, () => a.zapisz())).toMatchObject({ stan: 'polowa', kod: 'wpis-zmieniony', ktory: 0, pewne: true });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect(await X.lista()).toEqual([...opis(DAWNE), `end ${DZIEN} 73`]);
  });

  it('nieudany i niepewny zapis każdego działania: stan mówi numer wersji, a nie wpisu, który już tam był', async () => {
    for (const rodzaj of ['popraw', 'usun', 'przywroc']) {
      const X = await scena('edycja');
      await pelny(X.akcja([KONIEC]));
      krok();
      if (rodzaj === 'przywroc') { await pelny(kroki(X, [await krokNa(X, 'usun', 'end')])); krok(); }
      const a = kroki(X, [await krokNa(X, rodzaj, 'end', {}, rodzaj === 'popraw' ? { weight: 73 } : null)]), zakres = await X.liczba();
      let napraw = psuj(X, 1, 'przed');
      expect(await a.zapisz(), rodzaj).toMatchObject({ stan: 'nic', kod: 'blad-zapisu', pewne: true, kroki: [{ zapisany: false }] });
      expect(X.wyjscia.size).toBe(0);
      napraw(); napraw = psuj(X, 1, 'po');
      const zapis = X.awaria.savePatientNoteOnce;
      X.awaria.savePatientNoteOnce = async (...x) => { try { return await zapis(...x); } catch (e) { X.awaria.listPatientNotesForPatient = async () => { throw new Error('brak odczytu'); }; throw e; } };
      expect(await a.zapisz(), rodzaj).toMatchObject({ stan: 'nic', pewne: false });
      napraw(); delete X.awaria.listPatientNotesForPatient;
      // Lekarz zamyka okno: rozstrzyga dziennik, wizyta się zapisuje.
      expect(await a.zakoncz(), rodzaj).toMatchObject({ stan: 'calosc', kroki: [{ zapisany: true }] });
      expect(await X.liczba()).toBe(zakres + 1);
      expect(await X.leczony()).toBe(rodzaj === 'usun');
    }
  });

  it('stara lista nie uchodzi za zapisaną: poprawka samej masy, zmiana rodzaju i usunięcie', async () => {
    for (const [rodzaj, zmiany, lista] of [['popraw', { weight: 73 }, [...opis(DAWNE), `end ${DZIEN} 73`]], ['popraw', { type: 'continue' }, [...opis(DAWNE), `continue ${DZIEN} 74`]], ['usun', null, opis(DAWNE)]]) {
      const X = await scena('edycja');
      await pelny(X.akcja([KONIEC]));
      krok();
      const a = kroki(X, [await krokNa(X, rodzaj, 'end', { bezWlaczenia: true }, zmiany)]);
      expect(await a.zapisz()).toMatchObject({ stan: 'wpis' });
      X.S.bladZapisu = true;
      expect(await a.zakoncz()).toMatchObject({ stan: 'bez-wizyty', kod: 'wizyta-odmowa' });
      X.S.bladZapisu = false;
      expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
      expect(await X.lista()).toEqual(lista);
    }
  });

  it('poza wizytą, w starszej wizycie i w Karcie w oknie: odmowa każdego działania, zero zapisów', async () => {
    const X = await poZmianieLeku(), Wi = X.w.VildaOtyloscKartaUI, otwarta = Wi.stanWizyty({ ...X.ctx, najnowsza: null });
    const jeden = async (rodzaj, nad) => [await krokNa(X, rodzaj, 'start', nad, rodzaj === 'popraw' ? { weight: 73 } : null)];
    const dzialania = [await jeden('popraw'), await jeden('usun'), await jeden('uniewaznij', { przyczyna: { kod: 'omylkowy' } }), await para(X, 'usun'), await para(X, 'popraw', { dateISO: '2026-11-10' })];
    const Y = await poZmianieLeku();
    await pelny(kroki(Y, await para(Y, 'usun')));
    dzialania.push(await para(Y, 'przywroc'));
    const kazde = async (Z, zapisz, kod) => { for (const k of dzialania.slice(...(Z === Y ? [-1] : [0, -1]))) expect(await bezZapisu(Z, () => zapisz(k))).toMatchObject({ stan: 'nic', kod, pewne: true, wizytaZapisana: false }); };
    const wOknie = (Z) => (k) => Z.w.VildaDziennikOtylosciUI.zdarzenie({ ...Z.ctx, prezentacja: 'okno' }, { otwarta: Z === X ? otwarta : Z.w.VildaOtyloscKartaUI.stanWizyty({ ...Z.ctx, najnowsza: null }), kroki: k }).zapisz();
    await kazde(X, wOknie(X), 'okno'); await kazde(Y, wOknie(Y), 'okno');
    for (const Z of [X, Y]) {
      await Z.S.edytuj(Z.pid, '2026-10-20');
      await kazde(Z, (k) => kroki(Z, k).zapisz(), 'starsza');
      await Z.S.H.finish(Z.pid);
      await kazde(Z, (k) => kroki(Z, k).zapisz(), 'poza-wizyta');
      expect(Z.wyjscia.size).toBe(0);
    }
  });

  it('zasady DO3: dodane w tej wizycie się usuwa, wcześniejsze unieważnia, a przywraca tylko usunięte teraz', async () => {
    const X = await scena('edycja'), z = async (...a) => bezZapisu(X, async () => kroki(X, [await krokNa(X, ...a)]).zapisz());
    const przyczyna = { kod: 'omylkowy' };
    expect(await z('usun', 'start')).toMatchObject({ kod: 'wczesniejszy' });
    expect(await z('uniewaznij', 'start')).toMatchObject({ kod: 'przyczyna' });
    expect(await z('uniewaznij', 'start', { przyczyna: { kod: 'inna', opis: ' ' } })).toMatchObject({ kod: 'opis' });
    await pelny(X.akcja([KONIEC]));
    krok();
    expect(await z('uniewaznij', 'end', { przyczyna })).toMatchObject({ kod: 'z-tej-wizyty' });
    expect(await z('przywroc', 'end')).toMatchObject({ kod: 'wpis-zmieniony' }); // wpis nie jest usunięty
    await pelny(kroki(X, [await krokNa(X, 'usun', 'end')]));
    krok();
    expect(await z('popraw', 'end', {}, { weight: 70 })).toMatchObject({ kod: 'usuniety' });
    await X.S.H.finish(X.pid);
    X.S.dzien = '2026-11-26';
    await X.S.nowa(X.pid);
    expect(await z('przywroc', 'end')).toMatchObject({ kod: 'nie-z-tej-wizyty' });
  });

  it('unieważnienie wcześniejszego Zakończenia (przełącznik włączony): listy od razu, przywrócić nie można; wyłączony: zero odczytów i zapisów', async () => {
    const X = await scena('edycja');
    await pelny(X.akcja([KONIEC]));
    await X.S.H.finish(X.pid);
    X.S.dzien = '2026-11-26';
    await X.S.nowa(X.pid);
    krok();
    const k = [await krokNa(X, 'uniewaznij', 'end', { przyczyna: { kod: 'inna', opis: 'Fikcyjny powód' } })];
    const wlaczony = X.w.VildaDziennikOtylosci;
    X.w.VildaDziennikOtylosci = dziennikBezUniewazniania(X.w);
    // Odświeżanie strony w tle (odswiezWczytanego) też czyta dziennik, więc odczyty liczy osobny sejf, podany tylko tej akcji.
    const sejf = X.w.VildaVault, odczyt = vi.fn(sejf.listPatientNotesForPatient), migawka = vi.fn(sejf.getNewestSnapshot);
    let wAkcji = null;
    expect(await bezZapisu(X, async () => {
      X.w.VildaVault = { ...sejf, listPatientNotesForPatient: odczyt, getNewestSnapshot: migawka };
      const r = await kroki(X, k).zapisz();
      wAkcji = [odczyt.mock.calls.length, migawka.mock.calls.length];
      X.w.VildaVault = sejf;
      return r;
    })).toMatchObject({ stan: 'nic', kod: 'uniewaznianie-wylaczone', pewne: true });
    expect(wAkcji).toEqual([0, 0]);
    X.w.VildaDziennikOtylosci = wlaczony;
    expect(await dopisano(X, 1, () => pelny(kroki(X, k)))).toMatchObject({ stan: 'calosc' });
    expect([await X.leczony('wegovy'), await X.lista()]).toEqual([true, opis(DAWNE)]);
    expect((await stan(X)).wpisy.find((x) => x.stan === 'usuniety').uniewaznienie).toMatchObject({ kod: 'inna', opis: 'Fikcyjny powód' });
    expect(await bezZapisu(X, async () => kroki(X, [await krokNa(X, 'przywroc', 'end')]).zapisz())).toMatchObject({ kod: 'uniewazniony' });
  });

  it('dawne punkty z listy: para przenosi się raz, a poprzednia treść zostaje w dzienniku', async () => {
    const dawna = [...DAWNE, punkt('fikc-3', 'end', '2026-09-01', 75), punkt('fikc-4', 'start', '2026-09-01', 75, MOU)], X = await scena('edycja', { lista: dawna });
    const lista = await para(X, 'popraw', { dateISO: '2026-09-05' }), a = kroki(X, lista), napraw = psuj(X, 2, 'przed');
    expect(lista.map((k) => [k.id, k.widziane.length])).toEqual([['fikc-3', 1], ['fikc-4', 1]]);
    expect(await dopisano(X, 5, () => a.zapisz())).toMatchObject({ stan: 'polowa' }); // cztery przeniesienia i jedna wersja
    napraw();
    expect(await dopisano(X, 1, () => a.zapisz())).toMatchObject({ stan: 'wpis' });
    expect(await a.zakoncz()).toMatchObject({ stan: 'calosc' });
    expect(await X.lista()).toEqual([...opis(DAWNE), 'end 2026-09-05 75', 'start 2026-09-05 75']);
    expect((await wersje(X)).filter((v) => v.op === 'migracja' && v.dane.dateISO === '2026-09-01')).toHaveLength(2);
  });

  it('dawny punkt przeniesiony w tym czasie gdzie indziej: z tą samą treścią zapis przechodzi, z inną — „wpis-zmieniony”', async () => {
    for (const [masa, kod] of [[80, null], [85, 'wpis-zmieniony']]) {
      for (const [rodzaj, nad, zmiany] of [['popraw', {}, { comment: 'fikcyjny' }], ['uniewaznij', { przyczyna: { kod: 'omylkowy' } }]]) {
        const X = await scena('edycja'), D = X.w.VildaDziennikOtylosci, k = await krokNa(X, rodzaj, 'start', nad, zmiany);
        const pokazany = D.skutekZmian(await stan(X), [k]).klucz;
        for (const v of D.planMigracji(D.zloz([], [{ ...DAWNE[0], weight: masa }, DAWNE[1]]), X.pid)) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
        expect(await dopisano(X, kod ? 0 : 1, () => kroki(X, [k], { pokazany }).zapisz()), `${rodzaj} ${masa}`).toMatchObject({ stan: kod ? 'nic' : 'wpis', kod });
      }
    }
  });

  it('poprawka na dzień i masę innego wpisu: pytanie o powtórkę; bez zmiany treści i po zgodzie — zapis', async () => {
    const X = await scena('edycja');
    await X.prawdziwy.savePatientNoteOnce(X.w.VildaDziennikOtylosci.zakoduj(X.pid, X.w.VildaDziennikOtylosci.planNowego(await stan(X), X.pid, dane('continue', '2026-08-10', 75)).wersje.at(-1)));
    krok();
    const k = [await krokNa(X, 'popraw', 'continue', {}, { dateISO: '2026-06-10', weight: 76 })];
    expect(k[0].id).not.toBe('fikc-2');
    expect(await bezZapisu(X, () => kroki(X, k).zapisz())).toMatchObject({ stan: 'nic', kod: 'powtorka', ktory: 0, odmowa: { punkt: { dateISO: '2026-06-10', weight: 76 } } });
    expect(await kroki(X, k, { powtorka: true }).zapisz()).toMatchObject({ stan: 'wpis' });
    krok();
    expect(await kroki(X, [await krokNa(X, 'popraw', 'continue', {}, { comment: 'fikcyjny' })]).zapisz()).toMatchObject({ stan: 'wpis' });
  });

  it('naprawa zmiany leku (6c): najpierw brakujące Zakończenie, potem Kontynuacja z nowym lekiem jako Włączenie', async () => {
    const X = await scena('edycja', { lista: [DAWNE[0], punkt('fikc-2', 'continue', '2026-06-10', 76, MOU)] });
    const zmien = await krokNa(X, 'popraw', 'continue', {}, { type: 'start' }), koniec = { dane: dane('end', '2026-06-10', 76) };
    const r = await pelny(kroki(X, [zmien, koniec]));
    expect([r.stan, r.kroki.map((k) => [k.ktory, k.rodzaj])]).toEqual(['calosc', [[1, 'dodaj'], [0, 'popraw']]]);
    expect(await X.lista()).toEqual(['start 2026-03-10 80', 'end 2026-06-10 76', 'start 2026-06-10 76']);
    expect(X.w.VildaCykleLeczenia.podziel((await stan(X)).punkty).niezgodnosci).toEqual([]);
  });

  it('drugie okno: zmieniony wpis i zmieniony skutek zatrzymują zapis, zwykła Kontynuacja dodana gdzie indziej nie', async () => {
    const przerwa = (X, lista, pokazany, zrob) => {
      const otwarta = X.w.VildaOtyloscKartaUI.stanWizyty({ ...X.ctx, najnowsza: null }), { wiazanie } = otwarta;
      return kroki(X, lista, { pokazany, otwarta: { ...otwarta, wiazanie: { ...wiazanie, ensureRecorded: async () => { const r = await wiazanie.ensureRecorded(); await zrob(); return r; } } } });
    };
    const obok = async (X, zaplanuj) => { krok(); const D = X.w.VildaDziennikOtylosci, p = zaplanuj(D, await stan(X)); expect(p.ok).toBe(true); for (const v of p.wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v)); };
    const nowaScena = async () => { const X = await scena('edycja'); await pelny(X.akcja([KONIEC])); krok(); const lista = [await krokNa(X, 'usun', 'end')]; return { X, lista, klucz: X.w.VildaDziennikOtylosci.skutekZmian(await stan(X), lista).klucz }; };
    for (const zmien of [(D, s, id, pid) => D.planPoprawki(s, pid, id, dane('end', DZIEN, 72)), (D, s, id, pid) => D.planUsuniecia(s, pid, id), (D, s, id, pid) => D.planUniewaznienia(s, pid, id, { kod: 'omylkowy' })]) {
      const { X, lista, klucz } = await nowaScena(), ile = await X.liczba();
      expect(await przerwa(X, lista, klucz, () => obok(X, (D, s) => zmien(D, s, lista[0].id, X.pid))).zapisz()).toMatchObject({ stan: 'nic', kod: 'wpis-zmieniony', ktory: 0, pewne: true });
      expect(await X.liczba()).toBe(ile + 1);
    }
    const S = await nowaScena();
    // Drugie okno przesunęło Włączenie: to samo Zakończenie, ale inny cykl niż ten, o którym mówiło okno.
    const wl = (await stan(S.X)).punkty[0].id;
    expect(await przerwa(S.X, S.lista, S.klucz, () => obok(S.X, (D, s) => D.planPoprawki(s, S.X.pid, wl, dane('start', '2026-03-12', 80)))).zapisz()).toMatchObject({ stan: 'nic', kod: 'skutek-zmieniony' });
    const K = await nowaScena();
    expect(await przerwa(K.X, K.lista, K.klucz, () => obok(K.X, (D, s) => D.planNowego(s, K.X.pid, dane('continue', '2026-08-10', 75)))).zapisz()).toMatchObject({ stan: 'wpis' });
  });

  it('zmiana w chwili zapisu: obie wersje zostają, lista zna obie', async () => {
    const X = await scena('edycja'), D = X.w.VildaDziennikOtylosci;
    await pelny(X.akcja([KONIEC]));
    krok();
    const k = await krokNa(X, 'popraw', 'end', {}, { weight: 73 }), s = await stan(X);
    X.awaria.savePatientNoteOnce = async (f, n, ...a) => {
      delete X.awaria.savePatientNoteOnce;
      for (const v of D.planPoprawki(s, X.pid, k.id, dane('end', DZIEN, 72)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
      return f(n, ...a);
    };
    expect(await dopisano(X, 2, () => pelny(kroki(X, [k])))).toMatchObject({ stan: 'calosc' });
    expect((await stan(X)).konflikty).toHaveLength(1);
  });

  it('blokada sejfu między krokami, inny pacjent, dwa kliknięcia, wizyta w Koszu', async () => {
    const X = await poZmianieLeku(), a = kroki(X, await para(X, 'usun'));
    X.awaria.savePatientNoteOnce = async (f, ...x) => { const r = await f(...x); X.awaria.isUnlocked = () => false; return r; };
    expect(await dopisano(X, 1, () => a.zapisz())).toMatchObject({ stan: 'przerwano', kroki: [{ zapisany: true }, { zapisany: false }] });
    const Y = await poZmianieLeku(), b = kroki(Y, await para(Y, 'usun'));
    Y.w.sessionStorage.setItem('vildaCurrentPatientId', 'inny-fikcyjny-pacjent');
    expect(await bezZapisu(Y, () => b.zapisz())).toMatchObject({ stan: 'przerwano' });
    const Z = await poZmianieLeku(), c = kroki(Z, await para(Z, 'usun'));
    expect((await dopisano(Z, 2, () => Promise.all([c.zapisz(), c.zapisz()]))).map((r) => r.kod)).toEqual([null, 'zapis-trwa']);
    const V = await poZmianieLeku(), d = kroki(V, await para(V, 'usun'));
    V.awaria.savePatientNoteOnce = async () => { throw Object.assign(new Error('x'), { code: 'VISIT_DOCUMENT_STALE' }); };
    expect(await bezZapisu(V, () => d.zapisz())).toMatchObject({ stan: 'nic', kod: 'wizyta-zmieniona' });
  });

  it('poprawka daty dziecka bez wieku pyta o wiek, bez zmiany daty przechodzi; pola okna zmienione później nie zmieniają ponowienia', async () => {
    const X = await scena('edycja'), brak = { ageYears: null, ageMonths: null };
    await pelny(X.akcja([KONIEC]));
    krok();
    expect(await bezZapisu(X, async () => kroki(X, [await krokNa(X, 'popraw', 'end', {}, { dateISO: '2026-11-20', ...brak })]).zapisz())).toMatchObject({ kod: 'wiek', ktory: 0 });
    const k = await krokNa(X, 'popraw', 'end', {}, { weight: 73, ...brak }), a = kroki(X, [k]);
    k.dane.weight = 40;
    expect(await a.zapisz()).toMatchObject({ stan: 'wpis' });
    expect((await X.dziennik()).at(-1)).toBe(`end ${DZIEN} 73`);
  });

  it('okno odrzucenia zmian: usunięty wpis z tej wizyty znika ze znacznika i wraca po przywróceniu', async () => {
    const X = await scena('edycja'), Wi = X.w.VildaOtyloscKartaUI, wolania = [];
    X.w.VildaOtyloscKartaUI = { ...Wi, poUsunieciu: (...a) => { wolania.push(['usun', ...a]); Wi.poUsunieciu(...a); }, poPrzywroceniu: (...a) => { wolania.push(['przywroc', ...a]); Wi.poPrzywroceniu(...a); } };
    const { wpisy } = await X.akcja([KONIEC]).zapisz();
    krok();
    await kroki(X, [await krokNa(X, 'usun', 'end')]).zapisz();
    krok();
    await kroki(X, [await krokNa(X, 'przywroc', 'end')]).zapisz();
    expect(wolania).toEqual([['usun', X.pid, wpisy.zapisane[0]], ['przywroc', X.pid, wpisy.zapisane[0]]]);
  });
});
