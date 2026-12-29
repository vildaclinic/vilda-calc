// Dwa urządzenia jednego konta PRO: prawdziwy sejf, scalanie i archiwizacja poprzedniej wizyty. Dane fikcyjne.
import {randomUUID, webcrypto} from 'node:crypto';
import {vi} from 'vitest';
import {loadBrowserScript} from './load-browser-script.mjs';
import {utworzAtrapeWorkera} from './atrapa-workera-sync.mjs';
import {utworzUrzadzenie, sprzatnijUrzadzenia} from './urzadzenie-sync.mjs';
import {utworzIndexedDB, AtrapaIDBKeyRange} from './atrapa-indexeddb.mjs';

export const klon = v => JSON.parse(JSON.stringify(v));
export const tryb = name => ({pro: () => name === 'pro', free: () => name === 'free', pending: () => name === 'pending'});
export const zegar = minuta => vi.setSystemTime(new Date(Date.UTC(2026, 6, 3, 10, minuta)));
export async function koniec() {
  try { await sprzatnijUrzadzenia(); } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
}

// Moduly formularza: archiwizacja poprzedniej wizyty (_ensureCurrentMeasurementInHistory) i kontekst wieku kostnego.
export function formularz(plan) {
  const doc = {readyState: 'loading', addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => []};
  const mapa = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
  const win = {document: doc, localStorage: mapa(), sessionStorage: mapa(), location: {pathname: '/index.html', hash: ''},
    crypto: webcrypto, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, setTimeout: () => 1, clearTimeout() {},
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o?.detail; } }, vildaOnReady: (_k, fn) => fn(), VildaGrowthMode: tryb(plan)};
  win.window = win; win.self = win; win.parent = win; win.top = win;
  loadBrowserScript('vilda_vault.js', win); // VildaGrowthHistory: kiedy wiersz i punkt GH to jeden pomiar
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_data_import_export.js', win);
  return win;
}

export const WIZYTA = (id, dzien) => ({version: 1, visitId: id, clinicalDateISO: dzien, createdAtISO: new Date().toISOString(), origin: 'explicit'});
export const wiersz = (ageMonths, height, weight, reszta) => ({ageMonths, ageYears: ageMonths / 12, height, weight, uid: 'm-f-' + ageMonths, ...reszta});

// V1: ostatnia zapisana wizyta w wieku 11 l. 6 mies. (138 mies.), dwa starsze wiersze historii i jeden punkt GH.
export function v1(zmiany) {
  const p = {
    name: 'Testowa Kostka',
    user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', dobISO: '2014-12-10', age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2026-06-17'},
    visit: WIZYTA(randomUUID(), '2026-06-17'),
    advanced: {motherHeight: 165, boneAgeYears: null, boneAgeContext: {version: 1, current: null, last: null},
      data: {boneAgeContext: {version: 1, current: null, last: null}, boneAgeMonths: null,
        measurements: [wiersz(126, 131.5, 26.5), wiersz(132, 134.9, 28)]}},
    ghTherapyPoints: [{id: 'gh-1', type: 'start', ageYears: 11, ageMonths: 0, height: 134.9, weight: 28, boneAge: null,
      dose: '0.8', doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP'}]
  };
  zmiany?.(p);
  return p;
}

// `plan`: 'free' działa jak konto Free w dwóch oknach. `zrodla`: inny kod sejfu (free-jak-audyt.mjs).
export async function dwaUrzadzenia(zmianyV1, plan = 'pro', zrodla) {
  vi.useFakeTimers({toFake: ['Date']});
  zegar(0);
  vi.stubGlobal('IDBKeyRange', AtrapaIDBKeyRange);
  const opcje = {atrapa: utworzAtrapeWorkera({tryb: 'v37a'}), magazynSejfu: 'natywny', zrodla, dodatki: {crypto: webcrypto, VildaGrowthMode: tryb(plan), __VILDA_HOME_GABINET_PREVIEW__: true}};
  const A = await utworzUrzadzenie({...opcje, nazwa: 'A', indexedDB: utworzIndexedDB()});
  const {patientId, snapshotId} = await A.vault.savePatient(v1(zmianyV1), {dedup: false});
  const B = await utworzUrzadzenie({...opcje, nazwa: 'B', zBlizniaka: A});
  const a = A.vault, b = B.vault;
  const wiersze = v => v.getPatientVisits(patientId);
  const ostatnia = async v => (await wiersze(v))[0];
  const glowa = async v => (await v.getPatient(patientId)).snapshots[0].payload;
  const oczekiwana = async (v, row, resolve) => ({patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
    contentDigest: await v.visitContentDigest(row.payload), isCurrent: () => true, ...(resolve ? {resolveVisitConflict: true} : {})});
  // „Edytuj wizyte”: zapis w miejscu z rewizja, z ktorej otwarto formularz.
  const popraw = async (v, zmien, row) => {
    row ||= await ostatnia(v);
    const p = klon(row.payload); delete p._visitCorrection; zmien(p);
    return v.updateSnapshotPayload(patientId, row.snapshotId, p, {expectedVisit: await oczekiwana(v, row)});
  };
  // „Nowa wizyta”: formularz otwarty z ostatniej wizyty, jaka urzadzenie teraz zna (custom-fixes.js newVisit).
  const okno = formularz(plan);
  const otworzNowa = async v => {
    const row = await ostatnia(v), wczytane = klon(row.payload);
    delete wczytane._visitCorrection;
    const digest = await v.visitContentDigest(row.payload), profil = (await v.getPatient(patientId)).profile;
    const zrodlo = okno.VildaBoneAge.readPayload(klon(wczytane));
    okno.VildaDataImportExport._ensureCurrentMeasurementInHistory(wczytane); // window.lastLoadedData, baza bramy
    const f = klon(wczytane), visitId = randomUUID();
    f.visit = {...WIZYTA(visitId, '2026-09-20'), patientId};
    Object.assign(f.user, {age: 11, ageMonths: 9, height: 139.6, weight: 30.2, measuredAtISO: '2026-09-20'});
    delete f.user.measurementUid;
    const kontekst = {version: 1, current: null, last: zrodlo.current || zrodlo.last};
    Object.assign(f.advanced, {boneAgeYears: null, boneAgeContext: kontekst});
    Object.assign(f.advanced.data, {boneAgeContext: klon(kontekst), boneAgeMonths: kontekst.last ? Math.round(kontekst.last.years * 12) : null});
    const opcjeZapisu = {patientId, dedup: false, baselinePayload: wczytane, firstVisit: {patientId, visitId, isCurrent: () => true},
      zrodloWizyty: {snapshotId: row.snapshotId, rev: row.rev, updatedAtISO: row.updatedAtISO || row.savedAtISO, contentDigest: digest, versionId: await v.visitVersionId?.(row.payload), profileRevisionId: profil.revisionId}};
    return {f, visitId, opcje: opcjeZapisu, zapisz: () => v.savePatient(f, opcjeZapisu)};
  };
  const pytania = {a: [], b: []};
  let odpowiedz = 'scal';
  a.setSaveConflictResolver(i => { pytania.a.push(i.foreign); return odpowiedz; });
  b.setSaveConflictResolver(i => { pytania.b.push(i.foreign); return odpowiedz; });
  return {A, B, a, b, patientId, snapshotId, okno, wiersze, ostatnia, glowa, popraw, otworzNowa, oczekiwana, pytania,
    odpowiadaj: o => { odpowiedz = o; }, sync: async (z, d) => d.mergeSyncPayload(await z.exportSyncPayload())};
}
export const kostne = p => p.advanced.data.measurements.map(w => [w.ageMonths, w.height, w.weight, w.boneAgeYears ?? null]);
