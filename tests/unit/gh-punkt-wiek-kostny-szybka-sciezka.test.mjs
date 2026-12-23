// G10 — „Szybka ścieżka”: nowa wizyta dopisana do istniejącej kartoteki (retainPatientFacts w vilda_home_encounter.js) używa tej
// samej archiwizacji poprzedniego pomiaru. Prawdziwy sejf i prawdziwa funkcja archiwizacji. Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const source = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');
function storage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key), key: index => [...data.keys()][index] ?? null, get length() { return data.size; } };
}
async function urzadzenie() {
  const doc = { readyState: 'complete', addEventListener() {}, removeEventListener() {}, hidden: false, querySelector: () => null, querySelectorAll: () => [],
    getElementById: () => null };
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, localStorage: storage(), sessionStorage: storage(), location: { pathname: '/index.html' },
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, document: doc, __VILDA_HOME_GABINET_PREVIEW__: true,
    VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } };
  win.window = win; win.self = win; win.top = win;
  win.localStorage.setItem('vildaRetention', '0');
  for (const script of ['vilda_crypto.js', 'vilda_retention.js', 'vilda_vault.js', 'vilda_visit_context.js', 'vilda_ds_source.js',
    'vilda_home_visit_comparison_model.js', 'vilda_bone_age.js', 'vilda_data_import_export.js', 'vilda_tempo_wzrastania.js']) loadBrowserScript(script, win);
  const vault = win.VildaVault; vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser('Fikcyjne#Szybka!2026Aa', { label: 'Fikcyjna szybka', iterations: 10000 });
  let draft = null;
  const archiwizuj = win.VildaDataImportExport._ensureCurrentMeasurementInHistory;
  win.VildaDataImportExport = { getSaveReadiness: () => ({ ready: true }), captureCurrentUserDataReadOnly: () => structuredClone(draft),
    _ensureCurrentMeasurementInHistory: archiwizuj };
  new Function('window', 'document', source)(win, doc);
  return { vault, win, zapisz: async (dane, dzien, choice) => {
    draft = dane;
    const visit = win.VildaVisitContext.beginNew({ clinicalDateISO: dzien });
    if (dane.ghTherapyPoints) dane.ghTherapyPoints.forEach(p => { p.measurementUid = 'm-visit-' + visit.visitId; });
    return win.VildaRapidPatientSave.save({ session: vault.captureSyncOperationSession(), visit, isCurrent: () => true, ...(choice ? { choice } : {}) });
  } };
}
const kontekst = (years, at) => ({ version: 1, current: years == null ? null : { years, atAgeMonths: at, dateISO: null, source: 'measured' }, last: null });
const dane = (m, height, weight, ba, punkty) => ({ name: 'Fikcyjna Osoba', user: { firstName: 'Osoba', lastName: 'Fikcyjna', age: Math.floor(m / 12), ageMonths: m % 12, height, weight, sex: 'M' },
  advanced: { boneAgeYears: ba, boneAgeContext: kontekst(ba, m), data: { boneAgeContext: kontekst(ba, m), measurements: [] } }, ...(punkty ? { ghTherapyPoints: punkty } : {}) });

it('wizyta z „Szybkiej ścieżki” zachowuje wiek kostny poprzedniej wizyty, gdy jej punkt GH go nie ma', async () => {
  const d = await urzadzenie();
  const { patientId } = await d.zapisz(dane(123, 141, 32, 9, [{ id: 'g1', type: 'start', ageYears: 10, ageMonths: 3, height: 141, weight: 32, boneAge: null, dose: 0.033 }]), '2026-03-05');
  const r2 = await d.zapisz(dane(129, 144.5, 34, null), '2026-09-05', { patientId });
  expect(r2).toMatchObject({ status: 'saved', patientId });
  // Trzecia wizyta z nowym badaniem 11 lat: „last” zmienia się na 11 dopiero w wizycie czwartej, wiersz zachowuje 9.
  await d.zapisz(dane(135, 148.2, 36.5, 11), '2027-03-05', { patientId });
  await d.zapisz(dane(141, 151.4, 39, null), '2027-09-05', { patientId });
  const wizyty = (await d.vault.getPatientVisits(patientId)).sort((a, b) => a.payload.user.age * 12 + a.payload.user.ageMonths - b.payload.user.age * 12 - b.payload.user.ageMonths);
  const wiersze = wizyty.map(v => (v.payload.advanced.data.measurements || []).map(x => [x.ageMonths, x.boneAgeYears ?? null]));
  expect(wiersze).toEqual([[], [[123, 9]], [[123, 9], [129, null]], [[123, 9], [129, null], [135, 11]]]);
  expect(wizyty.map(v => v.payload.ghTherapyPoints.map(p => p.boneAge))).toEqual([[null], [null], [null], [null]]);
  expect(d.win.VildaGrowthHistory.tempoMeasurements(wizyty[3].payload).filter(x => x.ageMonths === 123).map(x => [x.height, x.boneAgeYears])).toEqual([[141, 9]]);
});
