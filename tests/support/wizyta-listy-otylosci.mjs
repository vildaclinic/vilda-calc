// Wizyta z listą leczenia otyłości (P-OTYLOSC-DO-KARTY, etap 4, PR B): PRAWDZIWY sejf, dziennik, kontekst wizyty i
// vilda_home_encounter.js (otwarcie, F5, „Zapisz zmiany”, „Zakończ wizytę”). Atrapą jest tylko formularz strony: trzyma
// ładunek w pamięci i porównuje go jako tekst, tak jak wskaźnik zapisu. Cały przebieg z prawdziwym formularzem
// należy do testów w przeglądarce. Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import { krok, urzadzenie } from './flota-dziennika.mjs';
import { loadBrowserScript } from './load-browser-script.mjs';

const ENCOUNTER = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');
export const kopia = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
export const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
export const BEZ_LEKU = { drug: '', substance: '' };
export const punkt = (id, type, dateISO, weight, inne = {}) => ({ id, type, dateISO, ageYears: 13, ageMonths: +dateISO.slice(5, 7) - 1, weight, height: 163,
  bmi: +(weight / 1.63 ** 2).toFixed(1), dose: '1 mg / tydz.', ...WEGOVY, ...inne });
export const dane = (type, dateISO, weight, inne = {}) => ({ ...punkt('', type, dateISO, weight), weightSource: 'gabinet', heightSource: 'gabinet', ...inne });
export const opis = (l) => (l || []).map((p) => `${p.type} ${p.dateISO} ${p.weight}`);

/** Zapis wizyty wprost w sejfie; zwraca patientId. */
export async function wizyta(U, dzien, lista, pid, inne = {}) {
  krok();
  const r = await U.vault.savePatient({ name: 'Fikcyjna Lustrzana', visit: { version: 1, visitId: crypto.randomUUID(), patientId: pid || null, createdAtISO: new Date().toISOString(), clinicalDateISO: dzien, origin: 'explicit' },
    user: { firstName: 'Lustrzana', lastName: 'Fikcyjna', sex: 'F', dobISO: '2013-01-05', age: 13, ageMonths: 9, measuredAtISO: dzien, height: 163, weight: 74 },
    advanced: { data: { measurements: [] } }, obesityTherapyPoints: lista, ...inne }, pid ? { patientId: pid, dedup: false } : { dedup: false });
  krok();
  return r.patientId;
}
/** Urządzenie z Gabinetem: profil kartoteki, bez którego nie ma nowej wizyty. */
export async function gabinet(nazwa = 'A') {
  const U = await urzadzenie(nazwa);
  U.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  return U;
}
export const notatki = (U, pid) => U.vault.listPatientNotesForPatient(pid);
export const najnowsza = (U, pid) => U.vault.getNewestSnapshot(pid);
export const stan = async (U, pid, lista) => U.D.zloz(await notatki(U, pid), lista ?? (await najnowsza(U, pid)).payload.obesityTherapyPoints);
export async function wykonaj(U, pid, plan) {
  if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
  krok();
  await U.D.zapisz(pid, plan.wersje, { vault: U.vault });
  krok();
  return plan.entryId;
}
export const dodaj = async (U, pid, d, lista) => wykonaj(U, pid, U.D.planNowego(await stan(U, pid, lista), pid, d));
/** Lista po zmianie w DocPro, której dziennik jeszcze nie przyjął (wersji nie ma w notatkach). */
export async function nieprzyjete(U, pid, lista, zaplanuj) {
  krok();
  const n = await notatki(U, pid), plan = zaplanuj(U.D.zloz(n, lista));
  if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
  return U.D.zloz([...plan.wersje.map((v) => U.D.zakoduj(pid, v)), ...n], lista).punkty;
}

/** Strona „Start” na urządzeniu U; `D` — moduł dziennika tej strony (null: strona bez modułu); `sesja` — wznowienie po F5. */
export async function strona(U, { D = U.D, sesja = null } = {}) {
  const doc = new EventTarget(); Object.assign(doc, { hidden: false, activeElement: null, getElementById: () => null, querySelector: () => null });
  const magazyn = sesja ? new Map(sesja.magazyn) : new Map(), win = Object.create(U.win), moduly = sesja ? new Map(sesja.moduly) : new Map();
  Object.assign(win, { window: win, self: win, top: win, parent: win, document: doc, CustomEvent, __VILDA_HOME_GABINET_PREVIEW__: true,
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, alert() {}, VildaDziennikOtylosci: D || undefined,
    sessionStorage: { getItem: (k) => magazyn.get(k) ?? null, setItem: (k, v) => magazyn.set(k, String(v)), removeItem: (k) => magazyn.delete(k) } });
  for (const plik of ['vilda_visit_context.js', 'vilda_ds_source.js', 'vilda_home_comparison_clinical.js', 'vilda_home_visit_comparison_model.js']) loadBrowserScript(plik, win);
  const vault = U.vault, S = { win, dymki: [], zapisy: 0, bladZapisu: null, formularz: sesja ? kopia(sesja.formularz) : null, zapisany: sesja ? sesja.zapisany : null };
  let intencja = sesja ? sesja.intencja : null;
  // Pola listy są w oknie, a kopia w module zapisu; pustą listę okna dopełnia niepusta kopia modułu, jak w mergeMainSessionOwnedFields.
  const zbierz = () => {
    const lista = win.obesityTherapyPoints || [], modul = moduly.get('OBESITY_THERAPY_POINTS') || [];
    return { ...kopia(S.formularz), visit: win.VildaVisitContext.capture(null, { patientId: magazyn.get('vildaCurrentPatientId'), readOnly: true }), obesityTherapyPoints: kopia(lista.length ? lista : modul) };
  };
  // Jak visitArchiveKey: kolejność pól i pola dopisane przez sejf nie są zmianą formularza.
  const uloz = (x) => (Array.isArray(x) ? x.map(uloz) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, uloz(x[k])])) : x);
  const tekst = (p) => JSON.stringify(uloz({ ...p, _contentAtISO: undefined, timestampISO: undefined }));
  const zastosuj = (p) => { S.formularz = kopia(p); win.obesityTherapyPoints = kopia(p.obesityTherapyPoints || []); moduly.set('OBESITY_THERAPY_POINTS', kopia(p.obesityTherapyPoints || [])); };
  win.VildaPersistence = { writeModuleJSON: (k, v) => { moduly.set(k, kopia(v)); return true; } };
  win.VildaDymek = { pokaz: (t) => { S.dymki.push(t); return { dataset: {} }; } };
  win.VildaUnsavedGuard = { run: ({ onProceed }) => onProceed() };
  win.VildaHomeGabinet = { isAvailable: () => true, capturePatientScreen: () => () => true };
  win.VildaUiIntents = { clear: () => { intencja = null; }, peek: () => intencja, prepare: async (_k, v, valid) => { if (valid()) intencja = kopia(v); },
    open: async (_k, value, valid) => ({ value, current: valid, discardExact() { intencja = null; } }) };
  win.VildaSaveStatusIndicator = { getCurrentDecision: () => { const t = tekst(zbierz()); return { ready: true, state: t === S.zapisany ? 'saved' : 'dirty', scope: { t } }; },
    isSubmittedFormCurrent: (s) => s?.t === tekst(zbierz()), isCurrentDecisionOwner: () => true };
  win.lastLoadedData = sesja ? kopia(sesja.wczytane) : null;
  win.applyLoadedData = (p) => { zastosuj(p); win.lastLoadedData = kopia(p); return true; };
  win.VildaDataImportExport = {
    captureAcceptedPatientLoad: ({ patientId }) => ({ patientId }), isAcceptedPatientLoadCurrent: () => true,
    runAcceptedPatientLoad: (_t, p, { apply, publish }) => { magazyn.set('vildaCurrentPatientId', _t.patientId); win.VildaVisitContext.load(p); apply(p); publish({}); return true; },
    getSaveReadiness: () => ({ ready: true }), prepareWorkingVisitIntake: () => true, getApplyLoadedDataSequence: () => 0, getCommittedSaveWitness: () => null,
    captureVisitArchiveSubmission: () => { const t = tekst(zbierz()); return { t, isCurrent: () => t === tekst(zbierz()), matches: (p) => tekst(p) === t, sameSubmission: (x) => x?.t === t }; },
    sameVisitArchiveContent: (a, b) => tekst(a) === tekst(b),
    getRestoredVisitReference: () => (sesja ? { ...kopia(sesja.formularz), visit: zbierz().visit, _vildaVisitDraft: { base: sesja.intencja?.draftId } } : null),
    restoredLabVisitDraft: () => () => zbierz(),
    saveUserDataWithReceipt: async () => {
      if (S.bladZapisu) return { saved: false, reason: 'not-confirmed' };
      const H = win.VildaHomeEncounter, p = zbierz(), pid = p.visit.patientId, cel = H.revisionTarget(p);
      krok();
      let id, rev = 0;
      if (cel) { const r = await vault.updateSnapshotPayload(pid, cel.snapshotId, p, { expectedVisit: cel }); id = cel.snapshotId; rev = r?.rev ?? cel.revision + 1; }
      else id = (await vault.savePatient(p, { patientId: pid, dedup: false })).snapshotId;
      krok(); S.zapisy++;
      const w = (await vault.getPatientVisits(pid)).find((x) => x.snapshotId === id);
      S.zapisany = tekst(zbierz()); H.saved(pid, id, p.visit.visitId, w.rev ?? rev, w.payload, null, vault.visitContentDigest(w.payload));
      return { saved: true, referenceVerified: true, patientId: pid, snapshotId: id };
    },
  };
  doc.addEventListener('vilda:patient-loaded', (e) => win.VildaHomeEncounter.consumeChoice(e.detail, () => {
    const pid = magazyn.get('vildaCurrentPatientId');
    win.VildaVisitContext.beginNew({ patientId: pid, clinicalDateISO: S.dzien || '2026-11-24' });
    delete S.formularz.user.weight; delete S.formularz.user.measuredAtISO; S.zapisany = tekst(zbierz()); return true;
  }, () => { S.zapisany = tekst(zbierz()); return true; }, () => true, () => {}));
  if (sesja) { win.VildaVisitContext.load({ visit: sesja.wizyta }); zastosuj(sesja.formularz); win.obesityTherapyPoints = kopia(sesja.lista); }
  new Function('window', 'document', ENCOUNTER)(win, doc);
  const H = win.VildaHomeEncounter;
  Object.assign(S, { H, moduly, tekst: () => tekst(zbierz()), lista: () => win.obesityTherapyPoints, modul: () => moduly.get('OBESITY_THERAPY_POINTS'),
    stan: () => win.VildaSaveStatusIndicator.getCurrentDecision().state, masa(kg) { S.formularz.user.weight = kg; },
    nowa: (pid) => H.start(pid),
    edytuj: async (pid, dzien) => H.load(pid, 'edit', (await vault.getPatientVisits(pid)).find((w) => w.clinicalDateISO === dzien)),
    /** Strona po F5: ta sama sesja, nowe okno. */
    async f5() {
      const p = zbierz(), nowa = await strona(U, { D, sesja: { magazyn, moduly, formularz: p, zapisany: S.zapisany, intencja, wizyta: p.visit, lista: p.obesityTherapyPoints, wczytane: win.lastLoadedData } });
      nowa.win.document.dispatchEvent(new CustomEvent('vilda:main-session-restored'));
      for (let i = 0; i < 200 && (nowa.H.state(p.visit.patientId).mode === 'browse' || nowa.H.state(p.visit.patientId).busy); i++) await new Promise((r) => { setTimeout(r, 5); });
      return nowa;
    } });
  return S;
}
export const wiersz = async (U, pid, dzien) => (await U.vault.getPatientVisits(pid)).find((w) => w.clinicalDateISO === dzien);
