// „Szybka ścieżka” z prawdziwym sejfem (jak tests/unit/home-rapid-visit-save.test.mjs). Dane fikcyjne.
import {readFileSync} from 'node:fs';
import {loadBrowserScript} from './load-browser-script.mjs';

const source = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');
function storage() {
  const data = new Map();
  return {getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key), key: index => [...data.keys()][index] ?? null, get length() { return data.size; }};
}
export async function szybka(plan) {
  const doc = {addEventListener() {}, removeEventListener() {}, hidden: false, getElementById: key => key === 'sex' ? {value: 'F'} : null};
  const win = {crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, localStorage: storage(), sessionStorage: storage(),
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, document: doc, __VILDA_HOME_GABINET_PREVIEW__: true};
  win.window = win; win.self = win; win.top = win;
  if (plan) win.VildaGrowthMode = {pro: () => plan === 'pro', free: () => plan === 'free', pending: () => false};
  win.localStorage.setItem('vildaRetention', '0');
  for (const script of ['vilda_crypto.js', 'vilda_retention.js', 'vilda_vault.js', 'vilda_visit_context.js', 'vilda_ds_source.js',
    'vilda_home_visit_comparison_model.js', 'vilda_bone_age.js']) loadBrowserScript(script, win);
  const vault = win.VildaVault; vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser('Fictional#Visits!2026Aa', {label: 'Fictional rapid intake', iterations: 10000});
  const draft = {name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', age: 11, ageMonths: 6, height: 138, weight: 29.5, sex: 'F'},
    advanced: {motherHeight: 165, data: {measurements: []}}};
  win.VildaDataImportExport = {getSaveReadiness: () => ({ready: true}), captureCurrentUserDataReadOnly: () => structuredClone(draft),
    _ensureCurrentMeasurementInHistory() {}};
  new Function('window', 'document', source)(win, doc);
  const begin = day => ({session: vault.captureSyncOperationSession(), visit: win.VildaVisitContext.beginNew({clinicalDateISO: day}), isCurrent: () => true});
  const save = (day, extra) => win.VildaRapidPatientSave.save({...begin(day), ...extra});
  const glowa = async id => (await vault.getPatientVisits(id))[0].payload;
  return {vault, win, draft, save, glowa};
}
