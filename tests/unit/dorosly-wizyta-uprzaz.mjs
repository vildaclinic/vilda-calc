// Uprząż: prawdziwy sejf, prawdziwy moduł formularza i atrapa sesji Gabinetu. Dane wyłącznie fikcyjne.
import { webcrypto } from 'node:crypto';
import { vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { urzadzenie } from './sesja-zapisu-uprzaz.mjs';
export const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
export const row = (uid, ageMonths, height, weight, over) => ({ ...(uid ? { uid } : {}), ageMonths, ageYears: ageMonths / 12, height, weight, dateISO: null, ...over });
export const HIST = [row('m-1', 84, 123.6, 23.9), row('m-2', 108, 135, 29.9), row('m-3', 120, 141, 33, { boneAgeYears: 9.5, arrowEnabled: true, arrowComment: 'Uwaga fikcyjna' }), row('m-4', 144, 153, 40)];
export const plain = ({ uid, ageMonths, ageYears, height, weight, dateISO }) => ({ ...(uid ? { uid } : {}), ageMonths, ageYears, height, weight, ...(dateISO ? { dateISO } : {}) });
export async function pro() { const d = await urzadzenie({ krypto: false }); d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false }; return d; }

export function env({ model, vault, patientId, user = 'fikcyjne-konto', age = 18, ageMonths = 6, table = true, gabinet = true, storage = new Map() } = {}) {
  if (patientId) storage.set('vildaCurrentPatientId', patientId);
  const fields = new Map(), h = { alerts: [], mode: 'pro', table: [], intakeDom: [], storage };
  const cell = v => ({ value: v == null ? '' : String(v) });
  const intakeRow = r => ({ dataset: { measurementUid: r.uid, ...(r.ghSync ? { ghSync: 'true' } : {}) }, querySelector: s => cell({ '.intake-ht': r.height, '.intake-wt': r.weight, '.intake-ageY': r.ageMonths == null ? null : Math.floor(r.ageMonths / 12), '.intake-ageM': r.ageMonths == null ? null : r.ageMonths % 12 }[s]) });
  const field = (id, value = '') => fields.set(id, { id, value, style: {}, dataset: {}, addEventListener() {}, dispatchEvent() {}, removeAttribute() {}, setAttribute() {}, getAttribute: () => null,
    classList: { add() {}, remove() {}, contains: () => false }, querySelector: () => null,
    querySelectorAll: s => id === 'intakeMeasurements' && s === '.measure-row-intake' ? h.intakeDom.map(intakeRow) : [] });
  for (const [k, v] of Object.entries({ name: 'Joanna Fikcyjny', firstName: 'Joanna', lastName: 'Fikcyjny', age: String(age), ageMonths: String(ageMonths), sex: 'F', height: '165', weight: '60', advName: '', ...(table ? { advMeasurements: '' } : {}), intakeMeasurements: '' })) field(k, v);
  const win = {
    __VILDA_HOME_GABINET_PREVIEW__: gabinet,
    crypto: { randomUUID: () => webcrypto.randomUUID() },
    VildaGrowthHistory: model,
    VildaGrowthMode: { pro: () => h.mode === 'pro', free: () => h.mode === 'free', pending: () => h.mode === 'pending' },
    VildaVault: vault,
    document: { readyState: 'loading', getElementById: id => fields.get(id) || null, querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {}, addEventListener() {},
      documentElement: { toggleAttribute() {}, hasAttribute: () => false } },
    sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    VildaPersistence: { updateShared: vi.fn(), readClcrSession: () => null, writeMainSession: () => true, readMainSession: () => null },
    alert: m => h.alerts.push(m), setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, dispatchEvent() {}, confirm: () => true,
    Event: class { constructor(t) { this.type = t; } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    collectAdvancedMeasurements: () => clone(h.table),
  };
  loadBrowserScript('vilda_visit_context.js', win);
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_data_import_export.js', win);
  return Object.assign(h, { win, fields, api: win.VildaDataImportExport });
}
export function open(h, rec, { session = true, saved = rec } = {}) {
  const ok = h.api.applyLoadedData(clone(rec), { isSessionRestore: session, syncSharedUserDataFromLoadedData() {}, rehydrateAdvancedFromState() {}, rehydrateIntakeFromState() {} });
  if (!ok) throw new Error('nie wczytano');
  h.win.lastLoadedData = clone(saved);
  h.win.intakeHistory = clone(rec.intake?.history ?? null); h.intakeDom = clone(rec.intake?.history ?? []);
  h.win.advancedGrowthData = null; h.table = [];
}
export const edit = (h, uid, change) => { for (const list of [h.win.intakeHistory, h.intakeDom]) for (const r of list || []) if (r.uid === uid) Object.assign(r, change); };
export const setAge = (h, y, m = 0) => { h.fields.get('age').value = String(y); h.fields.get('ageMonths').value = String(m); };
export const adv = h => h.api.collectUserData().advanced?.data ?? null;
// Atrapa sesji Gabinetu: nowa wizyta (pierwszy zapis) albo edycja zapisanej.
export async function encounter(h, v, patientId, { mode = 'new', source, visitId }) {
  const st = { mode, snapshotId: mode === 'edit' ? source.snapshotId : null, revision: mode === 'edit' ? source.rev || 0 : null, contentDigest: await v.visitContentDigest(source.payload), visitId };
  h.win.VildaHomeGabinet = { isAvailable: () => true };
  if (mode === 'edit') h.storage.set('vilda.test.historical', '1');
  h.win.VildaHomeEncounter = {
    state: () => ({ mode: st.mode, visitId: st.visitId, snapshotId: st.snapshotId, revision: st.revision, date: '2026-12-22' }),
    saved() {}, canSave: pid => pid === patientId, captureReceipt: () => () => true, optionalField: () => false,
    sourceVersion: () => st.mode !== 'new' || st.snapshotId ? null : { patientId, snapshotId: source.snapshotId, rev: source.rev || 0, updatedAtISO: source.updatedAtISO || source.savedAtISO, contentDigest: st.contentDigest },
    revisionTarget: () => st.snapshotId ? { patientId, visitId: st.visitId, snapshotId: st.snapshotId, contentDigest: st.contentDigest, revision: st.revision, isCurrent: () => true } : null,
  };
  // Po zapisie Gabinet przyjmuje nową wersję (jak vilda_home_encounter.js).
  h.adopt = async () => { const r = (await v.getPatientVisits(patientId)).find(x => x.visitId === st.visitId); st.snapshotId = r.snapshotId; st.revision = r.rev || 0; st.contentDigest = await v.visitContentDigest(r.payload); return r; };
  return st;
}
export const save = async h => { const p = h.api.collectUserData(); const r = await h.api.saveUserDataWithReceipt({ collectUserData: () => p }); return { ...r, alert: h.alerts.at(-1) ?? null }; };
export const saved = async (v, patientId, visitId) => (await v.getPatientVisits(patientId)).find(r => r.visitId === visitId)?.payload;
