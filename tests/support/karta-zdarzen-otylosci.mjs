// Karta leczenia otyłości ze zdarzeniami przebiegu (P-OTYLOSC-DO-KARTY, etap 5): PRAWDZIWY sejf, wizyta,
// dziennik, reguły i dane leków; atrapą są DOM i formularz strony (wizyta-listy-otylosci.mjs). Dane wyłącznie FIKCYJNE.
import { vi } from 'vitest';
import { atrapaDokumentu } from './atrapa-dom-lekka.mjs';
import { krok } from './flota-dziennika.mjs';
import { loadBrowserScript } from './load-browser-script.mjs';
import { dziennikBezUniewazniania } from './przelacznik-listy-otylosci.mjs';
import { gabinet, notatki, opis, strona, wizyta } from './wizyta-listy-otylosci.mjs';

export const DZIEN = '2026-10-28', POPRZEDNIA = '2026-10-20';
const czysty = (t) => t.replace(/\u00a0/g, ' ');
export const widoczny = (x) => { for (let y = x; y; y = y.parentNode) if (y.hidden) return false; return true; };

/**
 * `gdzie`: 'nowa' | 'edycja' (ostatnia zapisana) | 'starsza' | 'bez'. `lista` — wpisy sprzed dziennika; `masa`, `wzrost` — formularz
 * otwartej wizyty (null: bez pomiaru); `urodzenie` — data urodzenia w Karcie; `prezentacja`; `leki` — inne dane leków.
 * `naKarcie` — układ „karta” ze strony: przyciski, komunikat i pasek nad sekcją (Ko_karta); `uniewaznianie: false` — wyłączony przełącznik 6d.
 * `bezOdczytu` — pierwszy odczyt najpóźniej zapisanej wizyty się nie udaje. `awaria[nazwa]` — funkcja sejfu podstawiona zamiast prawdziwej: (prawdziwa, ...argumenty).
 */
export async function kartaZdarzen(gdzie, { lista = [], masa = 74, wzrost = 163, urodzenie = '2013-01-05', prezentacja = 'gabinet', leki, bezOdczytu, naKarcie = false, uniewaznianie = true, przedF5 } = {}) {
  const U = przedF5 ? przedF5.U : await gabinet(), pid = przedF5 ? przedF5.pid : await wizyta(U, POPRZEDNIA, lista), awaria = przedF5 ? przedF5.awaria : {}, prawdziwy = przedF5 ? przedF5.prawdziwy : U.vault;
  if (gdzie !== 'nowa' && !przedF5) await wizyta(U, DZIEN, lista, pid);
  if (!przedF5) U.win.VildaVault = U.vault = { ...prawdziwy };
  if (!przedF5) for (const nazwa of ['savePatientNoteOnce', 'listPatientNotesForPatient', 'getNewestSnapshot']) U.vault[nazwa] = (...a) => (awaria[nazwa] ? awaria[nazwa](prawdziwy[nazwa], ...a) : prawdziwy[nazwa](...a));
  const S = przedF5 ? await przedF5.S.f5() : await strona(U); S.dzien = DZIEN;
  const w = S.win, d = w.document, dom = atrapaDokumentu(), tworz = dom.createElement;
  dom.createElement = (...a) => Object.assign(tworz(...a), { value: '', style: {}, disabled: false, matches: () => false });
  Object.assign(d, { createElement: dom.createElement, createTextNode: (t) => Object.assign(dom.createElement('#text'), { textContent: t }), documentElement: dom.documentElement, body: dom.body,
    getElementById: dom.getElementById, querySelector: (s) => dom.documentElement.querySelector(s), querySelectorAll: (s) => dom.documentElement.querySelectorAll(s) });
  Object.defineProperty(d, 'activeElement', { configurable: true, get: () => dom.activeElement, set: (x) => { dom.activeElement = x; } });
  if (leki) w.VildaOtyloscLekiDane = leki; else loadBrowserScript('vilda_otylosc_leki_dane.js', w);
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  if (!uniewaznianie) w.VildaDziennikOtylosci = dziennikBezUniewazniania(w);
  const wyjscia = new Set();
  Object.assign(w, { addEventListener: (t, f) => t === 'beforeunload' && wyjscia.add(f), removeEventListener: (t, f) => t === 'beforeunload' && wyjscia.delete(f) });
  let gotowy = true;
  w.VildaDataImportExport.getSaveReadiness = () => ({ ready: gotowy });
  w.VildaDataImportExport.captureCurrentUserDataReadOnly = () => ({ visit: w.VildaVisitContext.capture(null, { patientId: pid, readOnly: true }), user: S.formularz.user });
  if (gdzie === 'nowa' && !przedF5) await S.nowa(pid); else if (gdzie !== 'bez' && !przedF5) await S.edytuj(pid, gdzie === 'starsza' ? POPRZEDNIA : DZIEN);
  const pomiar = (kg, cm = wzrost) => { if (S.formularz) Object.assign(S.formularz.user, { weight: kg, height: cm, measuredAtISO: DZIEN }); };
  if (!przedF5) pomiar(masa);
  krok();
  const Wi = w.VildaOtyloscKartaUI, D = w.VildaDziennikOtylosci, X = { U, S, w, pid, awaria, wyjscia, prawdziwy, dom, Wi, D, pomiar, urodzenie, prezentacja,
    formularzGotowy: (tak) => { gotowy = tak; }, karta: { sekcja: null }, zmiany: [], odmowy: [],
    wiazanie: () => S.H.captureDocumentationBinding(pid),
    async rysuj() {
      X.karta.sekcja?.remove();
      const lista0 = (await prawdziwy.getNewestSnapshot(pid)).payload.obesityTherapyPoints;
      const wyjscie = {};
      X.karta.sekcja = w.VildaDziennikOtylosciUI.sekcja({ ...(naKarcie ? { uklad: 'karta', wyjscie } : {}), patientId: pid, stan: D.zloz(await notatki({ vault: prawdziwy }, pid), lista0), migawka: lista0, urodzenieISO: X.urodzenie, nazwa: 'Fikcyjna Lustrzana',
        homeContext: null, prezentacja: X.prezentacja, captureVisitBinding: () => X.wiazanie(), onRysuj() {}, onZmiana: (z) => { X.zmiany.push(z); X.rysowanie = X.rysuj(); } });
      X.karta.porzadek = wyjscie.porzadek || null;
      if (naKarcie && X.karta.sekcja) {
        const karta = dom.createElement('div');
        for (const x of [wyjscie.akcje, wyjscie.komunikat, wyjscie.pasek, X.karta.sekcja]) if (x) karta.appendChild(x);
        X.karta.sekcja = karta;
      }
      if (X.karta.sekcja) dom.body.appendChild(X.karta.sekcja); // bez wpisów nie ma karty, jest pusta sekcja
    },
    /** Pasek porządkowania: [zdanie, …przyciski albo drugie zdanie]; null — nie ma go. */
    pasek: () => { const p = X.karta.sekcja.querySelector('.vdo-porzadek'); return p && p.querySelectorAll('p,button').filter(widoczny).map((x) => czysty(x.textContent) + (x.disabled ? ' (nieaktywny)' : '')); },
    /** Przycisk paska; oddaje treść okna: [tytuł, podtytuł, …zdania]. */
    napraw(napis) { X.przycisk(napis, X.karta.sekcja.querySelector('.vdo-porzadek')).click(); return X.okno() && [...X.teksty('vdo-dialog-title'), ...X.teksty('vdo-dialog-sub'), ...X.okno().querySelectorAll('.vdo-male-t p').map((x) => czysty(x.textContent))]; },
    przyciski: () => X.karta.sekcja.querySelector('.vdo-zdarzenia').querySelectorAll('button').filter(widoczny).map((b) => `${czysty(b.textContent)}${b.getAttribute('aria-disabled') === 'true' ? ' (nieaktywny)' : ''}`),
    powod: () => X.karta.sekcja.querySelector('.vdo-zdarzenia').querySelector('.vdo-hint')?.textContent ?? '',
    przycisk: (napis, gdzieSzukac = X.karta.sekcja) => gdzieSzukac.querySelectorAll('button').find((b) => czysty(b.textContent) === napis),
    okno: () => dom.documentElement.querySelector('.vdo-dialog'),
    wOknie: (napis) => X.przycisk(napis, X.okno()),
    /** Okno zdarzenia; Włączenie pacjenta bez wpisów — tak jak z pustej sekcji. */
    async otworz(co) {
      if (co === 'Włączenie' && !X.karta.sekcja) {
        await w.VildaDziennikOtylosciUI.wlaczenie({ patientId: pid, prezentacja, captureVisitBinding: () => X.wiazanie(), homeContext: null, blad: (t) => X.odmowy.push(t), onZmiana: (z) => { X.zmiany.push(z); X.rysowanie = X.rysuj(); } });
      } else if (co === 'Włączenie') X.przycisk('+ Włączenie').click(); else { X.przycisk('Więcej').click(); X.przycisk(co).click(); }
      return X.okno();
    },
    pole: (id) => X.okno().querySelector(`#${id}`),
    wpisz(pola) { for (const [id, v] of Object.entries(pola)) { const p = X.pole(id); if (typeof v === 'boolean') { p.checked = v; p.dispatch('change'); } else { p.value = v; p.dispatch(p.tagName === 'SELECT' ? 'change' : 'input'); } } },
    skad: (z) => X.okno().querySelector(`[data-skad="${z}"]`).click(),
    /** Widoczne pola okna po id. */
    pola: () => X.okno().querySelectorAll('input,select,textarea').filter(widoczny).map((p) => p.id),
    /** Widoczne błędy i komunikaty okna. */
    bledy: () => X.okno().querySelectorAll('.vdo-err,.vdo-msg-t').filter((x) => widoczny(x) && x.textContent).map((x) => czysty(x.textContent)).join('|'),
    teksty: (klasa) => X.okno().querySelectorAll(`.${klasa}`).filter((x) => widoczny(x) && x.textContent).map((x) => czysty(x.textContent)),
    zapisz: () => X.okno().querySelector('.vilda-auth-btn-primary').click(),
    komunikat: () => X.karta.sekcja.querySelectorAll('.vdo-msg-t').filter(widoczny).map((x) => czysty(x.textContent)).join('|'),
    /** Czeka, aż skończy się cały zapis: dziennik, wizyta i odświeżenie Karty. */
    async koniec() { await vi.waitFor(() => { if (Wi.trwaZdarzenie(pid)) throw new Error('trwa zapis'); }, { timeout: 5000 }); await X.rysowanie; },
    /** Przyciski przy wpisach po nazwie dostępnej, np. „Usuń Włączenie z 28.10.2026”; działają też w zwiniętym wierszu. */
    przyWpisie: (nazwa) => X.karta.sekcja.querySelectorAll('.vdo-item button').find((b) => b.getAttribute('aria-label') === nazwa),
    /** Co stoi w wierszu wpisu: przyciski (nieaktywny z powodem) albo zdanie zamiast nich. `rodzaj` — gdy tego dnia są dwa wpisy. */
    akcje(dateISO, rodzaj = '') {
      const w0 = X.karta.sekcja.querySelectorAll('.vdo-item').filter((x) => x.getAttribute('data-date') === dateISO && (!rodzaj || x.querySelectorAll('button').some((b) => (b.getAttribute('aria-label') || '').includes(rodzaj))));
      if (w0.length !== 1) throw new Error(`wierszy ${dateISO} ${rodzaj}: ${w0.length}`);
      return [...w0[0].querySelectorAll('.vdo-row-actions button').map((b) => czysty(b.textContent) + (b.disabled || b.getAttribute('aria-disabled') === 'true' ? ' (nieaktywny)' : '')), ...w0[0].querySelectorAll('.vdo-row-docpro').map((x) => czysty(x.textContent))];
    },
    /** Małe okno „Usuń”: [tytuł, podtytuł, …zdania]. */
    usun(nazwa) {
      X.przyWpisie(`Usuń ${nazwa}`).click();
      return [...X.teksty('vdo-dialog-title'), ...X.teksty('vdo-dialog-sub'), ...X.okno().querySelectorAll('.vdo-male-t p').map((x) => czysty(x.textContent))];
    },
    async popraw(nazwa) { X.przyWpisie(`Popraw ${nazwa}`).click(); return X.okno(); },
    pytanie: () => { const m = X.okno().querySelector('.vdo-msg-warn'); return m && widoczny(m) ? czysty(m.querySelector('.vdo-msg-t').textContent) : null; },
    cofnij: () => X.karta.sekcja.querySelector('.vdo-cofnij button'),
    /** Rozwinięta lista „Usunięte wpisy”: [opis, przycisk, powód?]. */
    async usuniete() {
      if (!X.karta.sekcja.querySelector('.vdo-list-deleted')) { X.karta.sekcja.querySelectorAll('.vdo-more').find((b) => b.textContent.startsWith('Usunięte wpisy'))?.click(); await X.rysuj(); }
      return X.karta.sekcja.querySelectorAll('.vdo-list-deleted .vdo-item').map((x) => [x.querySelector('span'), ...x.querySelectorAll('button'), ...x.querySelectorAll('.vdo-dop')].map((y) => czysty(y.textContent) + (y.disabled || y.hasAttribute('disabled') ? ' (nieaktywny)' : '')));
    },
    przywroc: () => X.przycisk('Przywróć', X.karta.sekcja.querySelector('.vdo-list-deleted')).click(),
    /** Ta sama karta po odświeżeniu strony (F5): nowe moduły, ten sam sejf i ta sama otwarta wizyta. */
    f5: () => kartaZdarzen(gdzie, { lista, urodzenie, prezentacja, leki, naKarcie, uniewaznianie, przedF5: X }),
    stan: async () => D.zloz(await notatki({ vault: prawdziwy }, pid), (await prawdziwy.getNewestSnapshot(pid)).payload.obesityTherapyPoints),
    wpisy: async () => opis((await X.stan()).punkty),
    /** Wpis dodany poza oknami: w otwartej wizycie (`teraz`) albo jak dawniej, w DocPro. */
    async dopisz(d, teraz = true) {
      const plan = D.planNowego(await X.stan(), pid, d, teraz ? { wizyta: { ...X.wiazanie().visitContext, pomiar: false } } : {});
      if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
      krok();
      await U.D.zapisz(pid, plan.wersje, { vault: prawdziwy });
      krok();
      await X.rysuj();
      return plan.entryId;
    },
    wersje: async () => (await notatki({ vault: prawdziwy }, pid)).map(D.odkoduj).filter((v) => v?.op === 'zapis'),
    lista: async () => opis((await prawdziwy.getNewestSnapshot(pid)).payload.obesityTherapyPoints),
    leczony: async (drugKey = '') => (await prawdziwy.previewPatientListRule({ type: 'obesity', drugKey, scope: 'active' })).patientIds.includes(pid) };
  if (bezOdczytu) awaria.getNewestSnapshot = async () => { throw new Error('fikcyjna awaria'); };
  await X.rysuj();
  if (bezOdczytu) return X;
  if (!X.karta.sekcja) Wi.poznajNajnowsza(pid); // jak pusta sekcja
  if (prezentacja === 'gabinet') await vi.waitFor(() => { if (Wi.dostepZdarzen({ patientId: pid, prezentacja, captureVisitBinding: X.wiazanie }).blokada === 'nie-wiadomo') throw new Error('odczyt'); });
  return X;
}
