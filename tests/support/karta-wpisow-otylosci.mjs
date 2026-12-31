// Karta leczenia otyłości z otwartą wizytą albo bez niej (P-OTYLOSC-DO-KARTY, etap 4, PR C): PRODUKCYJNE moduły dziennika i karty,
// PRAWDZIWY sejf (flota-dziennika.mjs); atrapą są DOM, właściciel wizyty (stan i wiązanie) i formularz. Dane wyłącznie FIKCYJNE.
import { expect } from 'vitest';
import { atrapaDokumentu, teksty } from './atrapa-dom-lekka.mjs';
import { krok, urzadzenie } from './flota-dziennika.mjs';
import { loadBrowserScript } from './load-browser-script.mjs';

export const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.', SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
export const PID = 'fikcyjny-pacjent-1';
export const V1 = '11111111-1111-4111-8111-111111111111', V2 = '22222222-2222-4222-8222-222222222222';
export const dane = (nad = {}) => ({ type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 7, weight: 74.6, weightSource: 'gabinet',
  height: 163, heightSource: 'gabinet', drug: WEGOVY, dose: '1 mg / tydz.', ...nad });
export const punkt = (id, dateISO, nad = {}) => ({ id, type: 'continue', dateISO, ageYears: 13, ageMonths: 1, weight: 80, height: 160, drug: WEGOVY, dose: '1 mg / tydz.', ...nad });
export const START = punkt('fikcyjny-1', '2026-05-10', { type: 'start', dose: '0,25 mg / tydz.' });

const oknoModulu = {};
loadBrowserScript('vilda_cykle_leczenia.js', oknoModulu);
export const D = oknoModulu.VildaDziennikOtylosci;

export const wizytaZ = (visitId, pomiar, clinicalDateISO = '2026-11-10') => ({ visitId, clinicalDateISO, ...(pomiar ? { pomiar: true } : {}) });

export async function nowaWizyta(U, dzien, patientId, visitId = crypto.randomUUID(), lista = [START]) {
  krok();
  const visit = { version: 1, visitId, patientId: null, createdAtISO: `${dzien}T10:00:00.000Z`, clinicalDateISO: dzien, origin: 'explicit' };
  const r = await U.vault.savePatient({ name: 'Fikcyjna Zofia Próbna', visit, user: { firstName: 'Zofia', lastName: 'Fikcyjna Próbna', sex: 'F',
    dobISO: '2013-04-10', measuredAtISO: dzien, height: 163, weight: 74.6 }, obesityTherapyPoints: lista }, { dedup: false, patientId });
  return { pid: r.patientId, visitId, wizyta: { visitId, clinicalDateISO: dzien } };
}
export async function doKosza(U, w) {
  krok();
  const x = (await U.vault.getPatientVisits(w.pid)).find((v) => v.visitId === w.visitId);
  await U.vault.moveVisitToTrash(w.pid, w.visitId, { snapshotId: x.snapshotId, revision: x.rev, contentDigest: U.vault.visitContentDigest(x.payload), isCurrent: () => true });
}
export const notatki = (U, pid) => U.vault.listPatientNotesForPatient(pid);
export async function dopisz(U, pid, zmiany, wizyta, lista0 = [START]) {
  krok();
  const plan = D.planNowego(D.zloz(await notatki(U, pid), lista0), pid, dane(zmiany), { wizyta });
  await U.D.zapisz(pid, plan.wersje, { vault: U.vault });
  return plan.entryId;
}

function dokument() {
  const doc = atrapaDokumentu(), tworz = doc.createElement;
  doc.createElement = (...a) => Object.assign(tworz(...a), { value: '', style: {} });
  doc.createTextNode = (t) => { const x = doc.createElement('#text'); x.textContent = t; return x; };
  doc.removeEventListener = () => {};
  return doc;
}

function widoczne(x) { return x.hidden ? [] : [x, ...x.children.flatMap(widoczne)]; }

/**
 * Karta z prawdziwymi modułami na sejfie urządzenia U. `gdzie`: 'wizyta' | 'nowa' (jeszcze niezapisana) | 'zajeta' | 'bez' | 'okno' |
 * null (Karta, która nie podaje miejsca). Zwraca przyciski, komunikaty i to, co Karta zrobiła z wizytą (`slad`).
 * `nad.pomiar`: { weight, height, dateISO?, gotowy? } — masa i wzrost w formularzu wizyty, czytane przy każdym odczycie; bez niego
 * formularz nie jest gotowy; bezDaty: true — formularz nie zna dnia pomiaru. `nad.dataNiepewna` — dawna wizyta bez pewnej daty.
 * `nad.urodzenieISO` — data urodzenia; bez niej wiek wpisu jest z wcześniejszych wpisów.
 * `wyjscie()` — czy przy odświeżeniu strony zapyta przeglądarka. `nad.starsza` — otwarta wizyta nie jest tą, której zapis zmienia listy pacjentów.
 */
export async function karta(U, pid, gdzie, wizyta, nad = {}) {
  const doc = dokument(), slad = [], pytania = [], wyjscia = new Set();
  const okna = { add: (typ, fn) => typ === 'beforeunload' && wyjscia.add(fn), delete: (typ, fn) => typ === 'beforeunload' && wyjscia.delete(fn) };
  const w = { document: doc, WeakMap, VildaVault: U.vault, setTimeout: (...a) => setTimeout(...a), addEventListener: (typ, fn) => { okna.add(typ, fn); }, removeEventListener: (typ, fn) => { okna.delete(typ, fn); }, confirm: (t) => { pytania.push(t); return nad.zgoda !== false; } };
  const otwarta = () => gdzie === 'wizyta' || gdzie === 'nowa' || gdzie === 'zajeta';
  w.VildaHomeEncounter = {
    state: () => (otwarta() ? { mode: gdzie === 'nowa' ? 'new' : 'edit', snapshotId: gdzie === 'nowa' ? null : 'fikcyjny-zapis', visitId: wizyta.visitId, dateCertain: !nad.dataNiepewna } : { mode: 'browse' }),
    applyObesityEntry: async (...a) => { slad.push(['lista', ...a]); if (nad.lista) throw nad.lista; return !nad.starsza; },
  };
  const pamiec = new Map();
  w.sessionStorage = { getItem: (x) => pamiec.get(x) ?? null, setItem: (x, v) => { pamiec.set(x, String(v)); }, removeItem: (x) => { pamiec.delete(x); } };
  if (nad.pomiar) w.VildaDataImportExport = { getSaveReadiness: () => ({ ready: nad.pomiar.gotowy !== false }),
    captureCurrentUserDataReadOnly: () => ({ visit: { visitId: wizyta.visitId }, user: { weight: nad.pomiar.weight, height: nad.pomiar.height, measuredAtISO: nad.pomiar.bezDaty ? null : nad.pomiar.dateISO || wizyta.clinicalDateISO } }) };
  if (nad.kryteria) loadBrowserScript('obesity_response_criteria.js', w); // z nimi okno podpowiada wzrost do oceny wg ChPL
  loadBrowserScript('vilda_otylosc_leki_dane.js', w); // lista leków w „Popraw” jedynego wpisu cyklu
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_otylosc_karta_ui.js', w);
  if (otwarta()) w.VildaDziennikOtylosci = { ...w.VildaDziennikOtylosci, wlasciwa: () => !nad.starsza };
  const wiazanie = { visitContext: { version: 1, ...wizyta }, isCurrent: () => (nad.aktualna ? nad.aktualna() : true),
    ensureRecorded: async () => { slad.push(['wizyta']); return nad.zapisWizyty ? nad.zapisWizyty() : true; } };
  let sekcja = null;
  const k = { slad, pytania, doc, w,
    /** Lekarz otworzył albo zamknął wizytę, gdy Karta już stoi. */
    przejdz(teraz) { gdzie = teraz; },
    wyjscie() { let pyta = false; wyjscia.forEach((fn) => fn({ preventDefault() { pyta = true; } })); return pyta; },
    async rysuj() {
      if (sekcja) sekcja.remove();
      const stan = D.zloz(await notatki(U, pid), nad.lista0 || [START]);
      sekcja = w.VildaDziennikOtylosciUI.sekcja({ patientId: pid, stan: w.VildaDziennikOtylosci.zloz(await notatki(U, pid), nad.lista0 || [START]), migawka: nad.lista0 || [START],
        onZmiana: (zmiana) => { slad.push(['odśwież']); k.zmiana = zmiana; }, onRysuj() {}, homeContext: nad.homeContext, urodzenieISO: nad.urodzenieISO, prezentacja: gdzie === null ? undefined : gdzie === 'okno' ? 'okno' : 'gabinet',
        captureVisitBinding: () => (gdzie === 'zajeta' ? { blocked: true } : otwarta() ? wiazanie : null) });
      doc.body.appendChild(sekcja);
      return stan;
    },
    /** Dotyka wiersza wpisu (jeżeli nie jest otwarty) i zwraca jego szczegóły: tam stoją „Popraw”, „Usuń” i powód ich braku. */
    rozwin(data) {
      const wiersz = sekcja.querySelectorAll('.vdo-item').find((x) => x.getAttribute('data-date') === data), guzik = wiersz.querySelector('.vdo-rozwin');
      if (guzik.getAttribute('aria-expanded') === 'false') guzik.click();
      const szczegoly = wiersz.querySelector('.vdo-szcz');
      expect([guzik.getAttribute('aria-expanded'), szczegoly.hasAttribute('hidden'), guzik.getAttribute('aria-controls')], `wiersz ${data}`).toEqual(['true', false, szczegoly.id]);
      return szczegoly;
    },
    przyciski: (data) => k.rozwin(data).querySelectorAll('button').map((b) => b.textContent),
    /** Powód, dla którego otwarty wpis nie ma przycisków, albo null. */
    powod: (data) => k.rozwin(data).querySelector('.vdo-row-docpro')?.textContent ?? null,
    przycisk: (napis, data) => (data ? k.rozwin(data) : doc.documentElement).querySelectorAll('button').find((b) => b.textContent === napis),
    tekst: () => sekcja.textContent,
    podpowiedzi: () => teksty(sekcja, '.vdo-hint'),
    komunikat: () => sekcja.querySelectorAll('.vdo-msg').filter((m) => !m.hidden && m.textContent).map((m) => m.textContent).join('|'),
    sekcja: () => sekcja,
    dialog: () => doc.documentElement.querySelector('.vdo-dialog'),
    wDialogu: (napis) => doc.documentElement.querySelector('.vdo-dialog').querySelectorAll('button').find((b) => b.textContent.replace(/\u00a0/g, ' ') === napis),
    /** Widoczne teksty okna: podpowiedzi, wartości, notka i nazwy pól. */
    teksty: (s) => widoczne(doc.documentElement.querySelector('.vdo-dialog')).filter((x) => x.className.split(' ').includes(s)).map((x) => x.textContent.trim()).filter(Boolean),
    pole: (id) => doc.getElementById(id),
    wpisz(pola) { for (const [id, v] of Object.entries(pola)) { doc.getElementById(id).value = v; doc.getElementById(id).dispatch('input'); } },
    okno: () => doc.documentElement.querySelector('form'),
    /** „Zapisz zmiany” w oknie „Popraw”: zapisuje sam przycisk, bez wysłania formularza. */
    zapiszZmiany: () => k.okno().querySelector('.vilda-auth-btn-primary').click(),
    /** „Usuń” w wierszu i, jeżeli małe okno się otworzyło, zgoda w nim. Pytanie okna trafia do `pytania` razem z jego zdaniami. */
    usun(data, zgoda = true) {
      k.przycisk('Usuń', data).click();
      const okno = k.dialog();
      if (!okno) return null;
      pytania.push([okno.querySelector('.vdo-dialog-title').textContent, ...teksty(okno, '.vdo-male-t p')].join(' '));
      k.wDialogu(zgoda ? 'Usuń' : 'Wróć').click();
      return okno;
    },
    bladOkna: () => { const m = doc.documentElement.querySelector('form')?.querySelector('.vdo-msg'); return m && !m.hidden ? m.textContent : null; },
  };
  await k.rysuj();
  return k;
}

/** Pacjent z wizytą i czterema układami źródeł (ta sama lista we wszystkich miejscach). */
export async function pacjent() {
  const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
  const id = {
    gabinet: await dopisz(U, w.pid, {}, { ...w.wizyta, pomiar: true }),
    pacjent: await dopisz(U, w.pid, { dateISO: '2026-10-05', weightSource: 'pacjent', heightSource: 'pacjent' }),
    mieszany: await dopisz(U, w.pid, { dateISO: '2026-10-04', heightSource: 'pacjent' }),
    odwrotny: await dopisz(U, w.pid, { dateISO: '2026-10-03', weightSource: 'pacjent' }),
  };
  return { U, w, id, wersje: async (e) => (await notatki(U, w.pid)).map(D.odkoduj).filter((v) => v && v.entryId === e) };
}
export const DATY = { gabinet: '2026-11-10', pacjent: '2026-10-05', mieszany: '2026-10-04', odwrotny: '2026-10-03' };

