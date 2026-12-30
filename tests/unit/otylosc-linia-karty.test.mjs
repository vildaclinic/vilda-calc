import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dziennikZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { dane, dodaj, gabinet, najnowsza, punkt, wizyta } from '../support/wizyta-listy-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: żółta linia w karcie „Leczenie otyłości”, jej odświeżanie bez zbędnych rysunków i pamięć
// widoku. Prawdziwy sejf, dziennik, vilda_otylosc_karta_ui.js i Kl_leczenie/Ob_dz/Ko_karta wycięte z vilda_auth_ui.js; atrapą
// są elementy strony i stan otwartej wizyty. Dane wyłącznie FIKCYJNE.
const AUTH = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  if (i < 0 || j < 0) throw new Error(`vilda_auth_ui.js: nie znaleziono ${od} … ${doTekstu}`);
  return AUTH.slice(i, j);
}
const KOD = [fragment('function e(t,a,n){', 'function un('), fragment('function Tt(', 'function Pl('),
  fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'), fragment('function bi(', 'function ro(')].join('\n');
const LISTA = [punkt('a', 'start', '2026-01-17', 82), punkt('b', 'continue', '2026-06-17', 78)];
const TA = 'Listy pacjentów zobaczą zmianę po zapisie tej wizyty.';
const STARSZA = 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026 albo nowej wizyty.';
const POZA = 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.';

beforeEach(() => ustawZegar());
afterEach(() => { vi.useRealTimers(); });

/** Strona z Kartą na urządzeniu U; `wizytaTeraz` — stan otwartej wizyty (VildaHomeEncounter.state). */
function stronaKarty(U, { modul = true, D = U.D } = {}) {
  const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div')), nasluch = new Map();
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  doc.head = doc.documentElement;
  const w = { document: doc, WeakMap, setTimeout, clearTimeout, VildaVault: U.vault, addEventListener: (t, f) => nasluch.set(t, [...(nasluch.get(t) || []), f]) };
  for (const plik of ['vilda_cykle_leczenia.js', 'vilda_tempo_wzrastania.js', 'vilda_gh_wskazniki.js', 'vilda_gh_response_b64.js', 'vilda_trajectory_analysis.js']) loadBrowserScript(plik, w);
  if (D !== U.D) w.VildaDziennikOtylosci = D;
  const S = { w, doc, wOknie: (typ) => nasluch.get(typ).forEach((f) => f({ type: typ })), bledy: [], wizyta: { mode: 'browse' } };
  w.VildaHomeEncounter = { state: () => S.wizyta };
  if (modul) loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie, Kg_nowePrzyjecie };`)(w, () => w.VildaVault, (gdzie, b) => S.bledy.push(`${gdzie}: ${b && b.message}`),
    (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
  S.K = K;
  S.karta = async (pid, opcje = {}) => {
    const n = await najnowsza(U, pid), punkty = n ? n.payload.obesityTherapyPoints : [];
    const r = K.Kl_leczenie({ patientId: pid, rekord: { name: 'Fikcyjna Lustrzana', user: {}, obesityTherapyPoints: punkty, ghTherapyPoints: [] }, plec: 'F', zaawansowane: {},
      siatka: null, notatki: await U.vault.listPatientNotesForPatient(pid), user: {}, zakladka: '<span></span>', prezentacja: 'gabinet', snapshotId: n && n.snapshotId,
      homeContext: { actorLifetimeVersion: 1, isCurrent: () => true, onDialog() {} }, notificationIsCurrent: () => true, ...opcje });
    const box = r && r.tresc.querySelector('.vilda-ob-dz');
    if (box) doc.body.appendChild(r.tresc);
    await vi.waitFor(() => expect(S.bledy).toEqual([]));
    return { box, karta: () => box.querySelector('.vilda-ko-karta'), zakladka: (id) => box.querySelectorAll('.vilda-ko-seg button').find((b) => b.getAttribute('data-widok') === id),
      widok: () => box.querySelectorAll('.vilda-ko-seg button').find((b) => b.getAttribute('aria-selected') === 'true').getAttribute('data-widok'),
      linia: () => { const l = box.querySelector('.vdo-listy'); return l && !l.hidden ? l.textContent : ''; } };
  };
  return S;
}
const spokoj = () => new Promise((r) => { setTimeout(r, 30); });

describe('żółta linia w karcie', () => {
  it('stoi pod nagłówkiem, w każdym widoku, i mówi o otwartej wizycie; zmiana wizyty nie czyta sejfu i nic nie rysuje', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    const n = await najnowsza(U, pid), k = await S.karta(pid);
    await vi.waitFor(() => expect(k.linia()).toBe(POZA));
    const dzieci = k.karta().children, linia = k.box.querySelector('.vdo-listy');
    expect(dzieci[0].className).toBe('vilda-gh-summary-head');
    expect(dzieci.indexOf(linia)).toBeLessThan(dzieci.indexOf(k.box.querySelector('.vilda-ko-seg')));
    expect(linia.className).toBe('vdo-msg vdo-zewn vdo-listy');
    expect([linia.getAttribute('role'), linia.getAttribute('aria-live')]).toEqual([null, null]);
    const odczyty = vi.spyOn(U.vault, 'getPatientVisits'), pierwszy = k.box.firstChild;
    for (const [stan, tekst] of [[{ mode: 'new', snapshotId: null }, TA], [{ mode: 'edit', snapshotId: n.snapshotId }, TA], [{ mode: 'edit', snapshotId: 'fikcyjna-starsza' }, STARSZA], [{ mode: 'browse', snapshotId: n.snapshotId }, POZA]]) {
      S.wizyta = stan;
      expect(S.w.VildaKartaOtylosci.przerysuj(k.box)).toBe(true);
      expect(k.linia()).toBe(tekst);
      for (const id of ['wpisy', 'analiza', 'przeglad']) { k.zakladka(id).click(); expect(k.linia()).toBe(tekst); }
    }
    expect(odczyty).not.toHaveBeenCalled();
    expect(k.box.firstChild).toBe(pierwszy);
  });

  it('Karta w oknie i klasyczna nie wiedzą o otwartej wizycie', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    S.wizyta = { mode: 'new', snapshotId: null };
    for (const prezentacja of ['okno', undefined]) {
      const k = await S.karta(pid, { prezentacja });
      await vi.waitFor(() => expect(k.linia()).toBe(POZA));
    }
  });

  it('nie ma jej: zgodne listy, wyłączony przełącznik, błąd odczytu, brak modułu', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA);
    await dodaj(U, pid, dane('continue', '2026-11-24', 74, { weightSource: 'pacjent', heightSource: 'pacjent' }));
    const zgodna = await stronaKarty(U).karta(pid);
    await spokoj();
    expect(zgodna.linia()).toBe('');
    await dodaj(U, pid, dane('end', '2026-11-25', 74));
    const wylaczony = await stronaKarty(U, { D: dziennikZWylaczonaLista(U.win) }).karta(pid), bez = await stronaKarty(U, { modul: false }).karta(pid);
    const S = stronaKarty(U), odczyt = vi.spyOn(U.vault, 'getPatientVisits').mockRejectedValue(new Error('fikcyjny błąd'));
    const blad = await S.karta(pid);
    await spokoj();
    expect([wylaczony.linia(), bez.linia(), blad.linia()]).toEqual(['', '', '']);
    expect(bez.box.querySelector('.vdo-listy')).toBeNull();
    odczyt.mockRestore();
    await S.w.VildaKartaOtylosci.odswiez(blad.box);
    expect(blad.linia()).toBe(POZA);
  });

  it('data wizyty: dwie z tą samą datą — z godziną; bez pewnej daty — dzień i godzina zapisu; reguła jak w porównaniu wizyt', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA);
    await wizyta(U, '2026-11-24', LISTA, pid);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    const S = stronaKarty(U), k = await S.karta(pid);
    await vi.waitFor(() => expect(k.linia()).toMatch(/^Listy pacjentów zobaczą zmianę po zapisie wizyty z 24\.11\.2026, zapisanej o \d\d:\d\d albo nowej wizyty\.$/));
    const okno = { VildaVault: U.vault, document: new EventTarget(), __VILDA_HOME_GABINET_PREVIEW__: true };
    for (const plik of ['vilda_visit_context.js', 'vilda_home_visit_comparison_model.js']) loadBrowserScript(plik, okno);
    const wzor = okno.VildaHomeVisitComparisonModel.clinicalDate, nasza = S.w.VildaOtyloscKartaUI.dataWizyty;
    for (const x of [{ dateSource: 'measuredAt', clinicalDateISO: '2026-11-24' }, { origin: 'explicit', clinicalDateISO: '2026-02-30' }, { origin: 'explicit', clinicalDateISO: '2026-11-24' },
      { origin: 'legacy', dateSource: 'savedAt', clinicalDateISO: '2026-11-24' }, { dateSource: 'measuredAt', clinicalDateISO: '2026-11-24T10:00:00Z' }, { origin: 'explicit' }]) expect(nasza(x), JSON.stringify(x)).toBe(wzor(x) || null);
    vi.spyOn(U.vault, 'getPatientVisits').mockImplementation(async () => []);
    await S.w.VildaKartaOtylosci.odswiez(k.box);
    expect(k.linia()).toMatch(/^Listy pacjentów zobaczą zmianę po zapisie wizyty zapisanej 18\.11\.2026 o \d\d:\d\d albo nowej wizyty\.$/);
  });

  it('jedyna wizyta w Koszu i pusty Kosz', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', []), S = stronaKarty(U);
    await dodaj(U, pid, dane('start', '2026-11-24', 74));
    vi.spyOn(U.vault, 'getNewestSnapshot').mockResolvedValue(null);
    const kosz = vi.spyOn(U.vault, 'listTrashedVisits').mockResolvedValue([{}]);
    const o = { patientId: pid, prezentacja: 'gabinet', vault: () => U.vault }, l = S.w.VildaOtyloscKartaUI.linia(o);
    await l.odczytaj();
    expect(l.wezel.textContent).toBe('Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty albo przywróceniu wizyty z kosza.');
    kosz.mockResolvedValue([]);
    await l.odczytaj();
    expect(l.wezel.textContent).toBe('Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty.');
  });

  // Znane ograniczenie: sejf nie mówi, co było na liście leczenia wizyty z Kosza, więc linia nie wie, czy przywrócenie wystarczy.
  it.each([['z leczeniem na liście: przywrócenie zwraca pacjenta na listy', LISTA, true], ['bez leczenia na liście: dopiero zapis wizyty', [], false]])('prawdziwy Kosz i przywrócenie wizyty %s', async (_, lista, wraca) => {
    const U = await gabinet(), v = U.vault, pid = await wizyta(U, '2026-11-24', lista), S = stronaKarty(U);
    await dodaj(U, pid, dane(lista.length ? 'continue' : 'start', '2026-11-24', 74));
    const l = S.w.VildaOtyloscKartaUI.linia({ patientId: pid, prezentacja: 'gabinet', vault: () => v });
    const naListach = async () => (await v.previewPatientListRule({ type: 'obesity', drugKey: '', scope: 'active' })).patientIds.includes(pid);
    const [w] = await v.getPatientVisits(pid);
    krok();
    const { trashId } = await v.moveVisitToTrash(pid, w.visitId, { snapshotId: w.snapshotId, revision: w.rev, contentDigest: v.visitContentDigest(w.payload), isCurrent: () => true });
    krok();
    await l.odczytaj();
    expect([l.wezel.textContent, await naListach()]).toEqual(['Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty albo przywróceniu wizyty z kosza.', false]);
    expect(JSON.stringify(await v.listTrashedVisits(pid))).not.toContain('obesityTherapyPoints');
    await v.restoreTrashedVisit(pid, w.visitId, { trashId, isCurrent: () => true });
    krok();
    await l.odczytaj();
    expect([await naListach(), l.wezel.textContent]).toEqual([wraca, wraca ? '' : POZA]);
  });

  it('zapis w trakcie odczytu: liczy się stan po zapisie, a do nowego odczytu zostaje dotychczasowe zdanie', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    S.wizyta = { mode: 'new', snapshotId: null };
    const l = S.w.VildaOtyloscKartaUI.linia({ patientId: pid, prezentacja: 'gabinet', vault: () => U.vault });
    await l.odczytaj();
    expect(l.wezel.textContent).toBe(TA);
    // pierwszy zapis nowej wizyty: jej stan już ma nowe snapshotId, a dane są jeszcze sprzed zapisu
    await wizyta(U, '2026-12-01', LISTA, pid);
    S.wizyta = { mode: 'edit', snapshotId: (await najnowsza(U, pid)).snapshotId };
    l.pokaz();
    expect(l.wezel.textContent).toBe(TA);
    const pierwotny = U.vault.getPatientVisits.bind(U.vault); let raz = true;
    vi.spyOn(U.vault, 'getPatientVisits').mockImplementation(async (id) => {
      if (raz) { raz = false; await wizyta(U, '2026-12-02', [...LISTA, punkt('z', 'end', '2026-11-24', 74)], pid); }
      return pierwotny(id);
    });
    await l.odczytaj();
    expect(l.wezel.hidden).toBe(true); // lista po zapisie zna już Zakończenie
  });
});

describe('odczyt do linii', () => {
  async function zLinia() {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    const nowa = () => S.w.VildaOtyloscKartaUI.linia({ patientId: pid, prezentacja: 'gabinet', vault: () => U.vault });
    return { U, pid, S, nowa };
  }

  it('dwa odczyty kończące się w odwrotnej kolejności: liczy się późniejszy', async () => {
    const { U, nowa } = await zLinia(), l = nowa(), pierwotny = U.vault.getPatientVisits.bind(U.vault);
    let zwolnij, ile = 0;
    // Pierwszy odczyt kończy się na samym końcu i niesie stan z innej chwili (wizyta z inną datą).
    vi.spyOn(U.vault, 'getPatientVisits').mockImplementation(async (id) => {
      const w = await pierwotny(id);
      if (ile++) return w;
      await new Promise((r) => { zwolnij = r; });
      return w.map((x) => ({ ...x, clinicalDateISO: '2026-01-02' }));
    });
    const pierwszy = l.odczytaj();
    await vi.waitFor(() => expect(zwolnij).toBeTypeOf('function'));
    await l.odczytaj();
    expect(l.wezel.textContent).toBe(POZA);
    zwolnij();
    await pierwszy;
    expect(l.wezel.textContent).toBe(POZA);
  });

  it('nowa Karta bez zmiany danych ma linię od razu; synchronizacja, wylogowanie i blokada sejfu unieważniają odczyt', async () => {
    const { U, S, nowa } = await zLinia(), blokady = [];
    vi.spyOn(U.vault, 'onLock').mockImplementation((fn) => { blokady.push(fn); });
    const l = nowa();
    expect(l.wezel.hidden).toBe(true);
    await l.odczytaj();
    expect(nowa().wezel.textContent).toBe(POZA);
    expect(blokady).toHaveLength(1);
    for (const [skad, zdarzenie] of [['sync-merged', () => S.doc.dispatchEvent({ type: 'vilda:sync-merged' })], ['wylogowanie', () => S.doc.dispatchEvent({ type: 'vilda:user-state-cleared' })],
      ['wylogowanie (okno)', () => S.wOknie('vilda:user-state-cleared')], ['blokada', () => blokady[0]()]]) {
      zdarzenie();
      expect(nowa().wezel.hidden, skad).toBe(true);
      await l.odczytaj();
      expect(nowa().wezel.textContent, skad).toBe(POZA);
    }
  });
});

describe('stan wizyty', () => {
  it('okno: brak; wczytywanie i zapis: blokada; starsza i nowa', async () => {
    const U = await gabinet(), S = stronaKarty(U), stan = S.w.VildaOtyloscKartaUI.stanWizyty;
    const o = (inne = {}) => ({ patientId: 'p', prezentacja: 'gabinet', captureVisitBinding: () => 'wiazanie', najnowsza: { snapshotId: 's', savedAtISO: new Date(Date.now() - 60e3).toISOString() }, ...inne });
    expect(stan(o())).toBeNull();
    S.wizyta = { mode: 'new', snapshotId: null, visitId: 'v' };
    expect(stan(o())).toEqual({ visitId: 'v', nowa: true, starsza: false, bezDaty: false, wiazanie: 'wiazanie' });
    expect(stan(o({ prezentacja: 'okno' }))).toBeNull();
    for (const captureVisitBinding of [null, () => null, () => ({ blocked: true }), () => { throw new Error('fikcyjny'); }]) expect(stan(o({ captureVisitBinding }))).toEqual({ blokada: true });
    S.wizyta = { mode: 'edit', snapshotId: 'dawna', visitId: 'd' };
    expect(stan(o())).toMatchObject({ nowa: false, starsza: true });
    S.wizyta.snapshotId = 's';
    expect(stan(o())).toMatchObject({ nowa: false, starsza: false });
  });
});

describe('odświeżanie karty', () => {
  it('powtórzone zdarzenie z tymi samymi danymi: 0 rysunków; nowy wpis: jeden', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U), k = await S.karta(pid);
    await spokoj();
    const pierwszy = k.box.firstChild, api = S.w.VildaKartaOtylosci;
    for (let n = 0; n < 5; n += 1) expect(await api.odswiez(k.box)).toBe(false);
    expect(k.box.firstChild).toBe(pierwszy);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    const rysunek = vi.fn((rysuj) => { rysuj(); return true; });
    // seria zdarzeń po jednym zapisie: wygrywa ostatni odczyt
    expect(await Promise.all([api.odswiez(k.box, rysunek), api.odswiez(k.box, rysunek), api.odswiez(k.box, rysunek)])).toEqual([false, false, true]);
    expect(rysunek).toHaveBeenCalledTimes(1);
    expect(k.box.firstChild).not.toBe(pierwszy);
    expect(k.linia()).toBe(POZA);
    expect(await api.odswiez(k.box, rysunek)).toBe(false);
    expect(rysunek).toHaveBeenCalledTimes(1);
    expect(await api.odswiez(S.doc.createElement('div'))).toBe(false);
  });

  it('odłożony rysunek (otwarte okno) zostaje do zrobienia', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U), k = await S.karta(pid);
    await dodaj(U, pid, dane('end', '2026-11-24', 74));
    const pierwszy = k.box.firstChild;
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box, () => false)).toBe(false);
    expect(k.box.firstChild).toBe(pierwszy);
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box)).toBe(true);
    expect(k.box.firstChild).not.toBe(pierwszy);
  });

  it('odłożony rysunek nie znika, gdy tymczasem karta przerysuje się sama (np. „Pokaż wszystkie wpisy”)', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA);
    await dodaj(U, pid, dane('continue', '2026-07-01', 77)); // wpis do usunięcia: przycisk „Usunięte wpisy” przerysowuje kartę
    const st = async () => U.D.zloz(await U.vault.listPatientNotesForPatient(pid), (await najnowsza(U, pid)).payload.obesityTherapyPoints);
    const s0 = await st(); krok();
    await U.D.zapisz(pid, U.D.planUsuniecia(s0, pid, s0.wpisy.find((x) => x.punkt?.dateISO === '2026-07-01').entryId).wersje, { vault: U.vault });
    const S = stronaKarty(U), k = await S.karta(pid);
    await dodaj(U, pid, dane('continue', '2026-11-24', 74, { weightSource: 'pacjent' }));
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box, () => false)).toBe(false);
    const pierwszy = k.box.firstChild;
    k.box.querySelectorAll('button').find((b) => /^Usunięte wpisy/.test(b.textContent)).click();
    expect(k.box.firstChild).not.toBe(pierwszy);
    expect(k.box.textContent).toContain('2 punkty kontrolne');
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box)).toBe(true);
    expect(k.box.textContent).toContain('3 punkty kontrolne');
  });

  it('po działaniu w karcie rysuje się raz jeszcze, choć zdarzenie z sejfu pokazało już te dane (komunikat z „Cofnij”)', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U), Ui = S.w.VildaDziennikOtylosciUI;
    let onZmiana = null;
    S.w.VildaDziennikOtylosciUI = { ...Ui, sekcja: (o) => { onZmiana = o.onZmiana; return Ui.sekcja(o); } };
    const k = await S.karta(pid);
    await spokoj();
    const pierwszy = k.box.firstChild;
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box)).toBe(false);
    expect(k.box.firstChild).toBe(pierwszy);
    onZmiana();
    await vi.waitFor(() => expect(k.box.firstChild).not.toBe(pierwszy));
    // Odczyt po działaniu wyprzedzony przez zdarzenie z sejfu: rysunek nadal się należy.
    const drugi = k.box.firstChild;
    onZmiana();
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box)).toBe(true);
    expect(k.box.firstChild).not.toBe(drugi);
  });

  it('po nowym wpisie karta przechodzi na „Wpisy”, po poprawce i usunięciu zostaje przy swoim widoku; sekcja zna wizytę', async () => {
    for (const prezentacja of ['gabinet', 'okno']) {
      const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U), Ui = S.w.VildaDziennikOtylosciUI, captureVisitBinding = () => null;
      let opcje = null;
      S.w.VildaDziennikOtylosciUI = { ...Ui, sekcja: (o) => { opcje = o; return Ui.sekcja(o); } };
      const k = await S.karta(pid, { prezentacja, captureVisitBinding });
      await spokoj();
      expect([opcje.prezentacja, opcje.captureVisitBinding]).toEqual([prezentacja, captureVisitBinding]);
      for (const [o, widok] of [[{ nowy: false }, 'przeglad'], [undefined, 'przeglad'], [{ nowy: true }, 'wpisy']]) {
        const przed = k.box.firstChild;
        opcje.onZmiana(o);
        await vi.waitFor(() => expect(k.box.firstChild).not.toBe(przed));
        expect(k.widok(), prezentacja).toBe(widok);
      }
    }
  });

  it('po zapisie pokazanej wizyty karta bierze jej nową listę; karta starszej wizyty zostaje przy swojej', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), n = await najnowsza(U, pid), S = stronaKarty(U);
    const k = await S.karta(pid), starsza = await S.karta(pid, { snapshotId: 'fikcyjna-starsza' });
    const wpisy = (x) => (x.box.textContent.match(/\d+ punkty kontrolne/) || [])[0];
    expect(wpisy(k)).toBe('2 punkty kontrolne');
    krok();
    await U.vault.updateSnapshotPayload(pid, n.snapshotId, { ...n.payload, obesityTherapyPoints: [...LISTA, punkt('c', 'continue', '2026-11-24', 74)] });
    expect(await S.w.VildaKartaOtylosci.odswiez(k.box)).toBe(true);
    expect(wpisy(k)).toBe('3 punkty kontrolne');
    expect(await S.w.VildaKartaOtylosci.odswiez(starsza.box)).toBe(false);
    expect(wpisy(starsza)).toBe('2 punkty kontrolne');
  });
});

describe('pamięć widoku', () => {
  it('Gabinet: przebudowa po zapisie zostawia widok; nowe wczytanie pacjenta i wylogowanie zaczynają od „Przeglądu”; zapis — nie', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U);
    (await S.karta(pid)).zakladka('wpisy').click();
    expect((await S.karta(pid)).widok()).toBe('wpisy');
    expect((await S.karta(pid, { tlo: true })).widok()).toBe('wpisy');
    S.K.Kg_nowePrzyjecie({ type: 'vilda:patient-loaded', detail: { source: 'save' } });
    expect((await S.karta(pid)).widok()).toBe('wpisy');
    S.K.Kg_nowePrzyjecie({ type: 'vilda:patient-loaded', detail: {} });
    expect((await S.karta(pid)).widok()).toBe('przeglad');
    (await S.karta(pid)).zakladka('analiza').click();
    S.K.Kg_nowePrzyjecie({ type: 'vilda:user-state-cleared' });
    expect((await S.karta(pid)).widok()).toBe('przeglad');
  });

  it('Karta w oknie zaczyna od „Przeglądu” i nie zmienia widoku Gabinetu; odświeżenie w tle zostawia jej widok', async () => {
    const U = await gabinet(), pid = await wizyta(U, '2026-11-24', LISTA), S = stronaKarty(U), okno = { prezentacja: 'okno' };
    (await S.karta(pid)).zakladka('wpisy').click();
    const o = await S.karta(pid, okno);
    expect(o.widok()).toBe('przeglad');
    o.zakladka('analiza').click();
    expect((await S.karta(pid, { ...okno, tlo: true })).widok()).toBe('analiza');
    expect((await S.karta(pid)).widok()).toBe('wpisy');
    expect((await S.karta(pid, okno)).widok()).toBe('przeglad');
  });
});
