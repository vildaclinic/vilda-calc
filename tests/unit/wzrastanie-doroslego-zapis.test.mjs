// P-PRO-HISTORY: kolejny odczyt i zapis wizyty osoby dorosłej zachowuje pomiary z dzieciństwa, których formularz
// nie pokazuje. Prawdziwy moduł formularza i kontekst wizyty; sejf jest atrapą albo prawdziwy (dwa ostatnie bloki).
// Dane wyłącznie fikcyjne.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
let model;
beforeAll(async () => { const d = await urzadzenie({ krypto: false }); d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false }; model = d.win.VildaGrowthHistory; });
afterAll(sprzatnij);
const PID = 'fikcyjny-pacjent', OWNER = 'fikcyjne-konto';
const row = (uid, ageMonths, height, weight, over) => ({ uid, ageMonths, ageYears: ageMonths / 12, height, weight, dateISO: null, ...over });
const HIST = [row('m-1', 84, 123.6, 23.9, { dateISO: '2015-06-18' }), row('m-2', 108, 135, 29.9), row('m-3', 120, 141, 33, { boneAgeYears: 9.5, arrowEnabled: true, arrowComment: 'Uwaga fikcyjna' }), row('m-4', 144, 153, 40)];
const plain = ({ uid, ageMonths, ageYears, height, weight, dateISO }) => ({ uid, ageMonths, ageYears, height, weight, ...(dateISO ? { dateISO } : {}) });
const COPY = HIST.map(plain);

function env({ age = 42, ageMonths = 0, table = true, storage = new Map([['vildaCurrentPatientId', PID]]), user = OWNER, onLock = () => {}, gabinet = false } = {}) {
  const fields = new Map(), h = { alerts: [], mode: 'pro', account: { userId: user }, unlocked: true, table: [], intakeDom: [], storage };
  const cell = v => ({ value: v == null ? '' : String(v) });
  const intakeRow = r => ({ dataset: { measurementUid: r.uid }, querySelector: s => cell({ '.intake-ht': r.height, '.intake-wt': r.weight, '.intake-ageY': r.ageMonths == null ? null : Math.floor(r.ageMonths / 12), '.intake-ageM': r.ageMonths == null ? null : r.ageMonths % 12 }[s]) });
  const field = (id, value = '') => fields.set(id, { id, value, style: {}, dataset: {}, addEventListener() {}, dispatchEvent() {}, removeAttribute() {}, setAttribute() {}, getAttribute: () => null,
    classList: { add() {}, remove() {}, contains: () => false }, querySelector: () => null,
    querySelectorAll: s => id === 'intakeMeasurements' && s === '.measure-row-intake' ? h.intakeDom.map(intakeRow) : [] });
  for (const [k, v] of Object.entries({ name: 'Joanna Fikcyjny', age: String(age), ageMonths: String(ageMonths), sex: 'F', height: '165', weight: '60', advName: '', ...(table ? { advMeasurements: '' } : {}), intakeMeasurements: '' })) field(k, v);
  const win = {
    __VILDA_HOME_GABINET_PREVIEW__: gabinet,
    crypto: { randomUUID: () => webcrypto.randomUUID() },
    VildaGrowthHistory: model,
    VildaGrowthMode: { pro: () => h.mode === 'pro', free: () => h.mode === 'free', pending: () => h.mode === 'pending' },
    VildaVault: { getCurrentUser: () => h.account, isUnlocked: () => h.unlocked, onLock, normalizePatientName: v => String(v || '').trim().toLowerCase(), captureSyncOperationSession: () => ({}), assertSyncOperationSession: () => true },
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
const record = (h, over = {}) => ({ version: 1, name: 'Joanna Fikcyjny', user: { sex: 'F', age: 42, ageMonths: 0, height: 165, weight: 60, measuredAtISO: '2026-12-01' },
  visit: h.win.VildaVisitContext.create({ patientId: PID, clinicalDateISO: '2026-12-01' }),
  advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: clone(HIST), growthVelocity: 4.2, calculationFingerprint: 'dawny-odcisk', prediction: 171 } }, intake: { history: null }, ...over });
const adult = h => { h.win.advancedGrowthData = null; h.table = []; };
// Wczytanie wizyty z sejfu (Karta) albo szkicu (F5): ta sama funkcja, pola jak po „Edytuj wizytę”. Kalkulator od 18 lat zeruje model i zostawia pustą tabelę.
function open(h, rec, { session = true, saved = rec, child = false } = {}) {
  expect(h.api.applyLoadedData(clone(rec), { isSessionRestore: session, syncSharedUserDataFromLoadedData() {}, rehydrateAdvancedFromState() {}, rehydrateIntakeFromState() {} })).toBe(true);
  h.win.lastLoadedData = clone(saved);
  h.win.intakeHistory = clone(rec.intake?.history ?? null); h.intakeDom = clone(rec.intake?.history ?? []);
  if (child) { h.table = clone(rec.advanced.data.measurements).filter(r => !r.ghSync); h.win.advancedGrowthData = { ...clone(rec.advanced.data), measurements: clone(h.table) }; } else adult(h);
}
const f5 = (h, saved) => { const draft = clone(h.api.collectUserData()), n = env({ age: draft.user.age ?? '', ageMonths: draft.user.ageMonths ?? '' }); open(n, draft, { session: true, saved }); return n; };
const age = (h, y, m = 0) => { h.fields.get('age').value = String(y); h.fields.get('ageMonths').value = String(m); };
const adv = h => h.api.collectUserData().advanced?.data ?? null;
const uids = h => adv(h)?.measurements?.map(r => r.uid) ?? null;
const edit = (h, uid, change) => { for (const list of [h.win.intakeHistory, h.intakeDom]) for (const r of list) if (r.uid === uid) Object.assign(r, change); };
const remove = (h, uid) => { for (const k of ['intakeDom', 'table']) h[k] = h[k].filter(r => r.uid !== uid); h.win.intakeHistory = h.win.intakeHistory?.filter(r => r.uid !== uid) ?? null; if (h.win.advancedGrowthData?.measurements) h.win.advancedGrowthData.measurements = h.win.advancedGrowthData.measurements.filter(r => r.uid !== uid); h.api.forgetVisitGrowthRow(uid); };
const clear = (h, uid, change) => { h.win.intakeHistory = h.win.intakeHistory.filter(r => r.uid !== uid); for (const r of h.intakeDom) if (r.uid === uid) Object.assign(r, change); };
// „Usuń z obliczenia” i „Dodaj do obliczenia” w kolejności z app.js: moduł zapisu dostaje polecenie, gdy kopia jest jeszcze w formularzu.
const withdraw = (h, uid) => { h.api.keepVisitGrowthRow(uid); for (const k of ['intakeDom', 'table']) h[k] = h[k].filter(r => r.uid !== uid); h.win.intakeHistory = h.win.intakeHistory.filter(r => r.uid !== uid); };
const addBack = (h, uid) => { const r = plain(h.api.visitGrowthRows().find(x => x.uid === uid)); h.win.intakeHistory.push(clone(r)); h.intakeDom.push(clone(r)); };
function vault(h, onSave = p => p) {
  const committed = new WeakMap(), v = h.win.VildaVault, out = { saved: null };
  v.getCommittedSavePayload = r => clone(committed.get(r));
  v.savePatient = vi.fn(async p => { const r = { patientId: PID, snapshotId: 'fikcyjny-zapis', snapshotCount: 1, isNew: false }; const stored = await onSave(clone(p)); out.saved = clone(stored); committed.set(r, clone(stored)); return r; });
  out.save = async () => { const p = h.api.collectUserData(); return h.api.saveUserDataWithReceipt({ collectUserData: () => p }); };
  return out;
}
const withCopies = (h, over = {}) => record(h, { intake: { history: clone(COPY) }, ...over });

describe('kolejny odczyt i korekta tej samej wizyty', () => {
  it('P-SPOZYCIE-OBA-MIEJSCA: zapisany pomiar bez identyfikatora dostaje go raz, a poprawka i usunięcie kopii go obejmują', () => {
    const otworz = () => { const h = env(), rec = withCopies(h); delete rec.advanced.data.measurements.find(r => r.uid === 'm-2').uid; delete rec.intake.history.find(r => r.uid === 'm-2').uid; open(h, rec); return h; };
    const oznacz = h => { const zapisany = plain(h.api.visitGrowthRows().find(r => !r.uid)), kopia = h.win.intakeHistory.find(r => r.ageMonths === zapisany.ageMonths);
      const uid = h.api.nameVisitGrowthRow(zapisany); for (const r of [kopia, h.intakeDom.find(w => w.ageMonths === zapisany.ageMonths)]) r.uid = uid; return { uid, zapisany }; };
    const h = otworz(), { uid, zapisany } = oznacz(h);
    expect(uid).toMatch(/\S/);
    expect(h.api.nameVisitGrowthRow(zapisany), 'drugi raz nie ma już czego oznaczyć').toBeNull();
    expect(plain(h.api.visitGrowthRows().find(r => r.uid === uid))).toEqual({ ...zapisany, uid });
    edit(h, uid, { weight: 31.5 });
    expect(plain(h.api.visitGrowthRows().find(r => r.uid === uid))).toEqual({ ...zapisany, uid, weight: 31.5 });
    const u = otworz(), { uid: usuwany } = oznacz(u), ile = u.api.visitGrowthRows().length;
    remove(u, usuwany); u.api.forgetVisitGrowthRow(usuwany);
    expect(u.api.visitGrowthRows()).toHaveLength(ile - 1);
    // Korekta innego pomiaru w Karcie wczytuje wiersze z sejfu, gdzie tego identyfikatora jeszcze nie ma.
    for (const k of [h, u]) { const zSejfu = clone(k.win.lastLoadedData); zSejfu.advanced.data.measurements.find(r => r.uid === 'm-3').height = 142; k.api.refreshVisitGrowth(zSejfu); }
    expect(h.api.visitGrowthRows().map(r => [r.uid, r.height, r.weight])).toEqual(expect.arrayContaining([[uid, zapisany.height, 31.5], ['m-3', 142, 33]]));
    expect(h.api.visitGrowthRows()).toHaveLength(ile);
    expect(u.api.visitGrowthRows()).toHaveLength(ile - 1);
  });
  it('korekta masy: te same wiersze ze wszystkimi polami, bez dawnych wyników', () => {
    const h = env(), rec = record(h);
    rec.advanced.data.measurements.push(row('m-5', 150, 156, 43, { ghId: 'gh-obcy', visitId: 'v-dawna', snapshotId: 's-dawny', inne: { pole: 'fikcyjne' }, archiveFields: 'height' }));
    open(h, rec); h.fields.get('weight').value = '61'; h.win.intakeHistory = null;
    const out = h.api.collectUserData();
    expect(out.user.weight).toBe(61); expect(out.visit.visitId).toBe(rec.visit.visitId);
    expect(out.advanced.data).toEqual({ measurements: rec.advanced.data.measurements });
    expect(h.win.advancedGrowthData).toBeNull();
    out.advanced.data.measurements[0].height = 1; expect(adv(h)).toEqual({ measurements: rec.advanced.data.measurements });
    expect(h.api.captureCurrentUserDataReadOnly({ base: rec }).advanced.data).toEqual({ measurements: rec.advanced.data.measurements });
  });
  it('lustro punktu GH: bez zmian razem z punktem; znika z usuniętym lub zmienionym punktem; sierota zostaje', () => {
    const h = env(), rec = record(h), P = { id: 'g1', ageYears: 12, ageMonths: 6, height: 155, weight: 42 };
    rec.ghTherapyPoints = [P];
    rec.advanced.data.measurements.push({ ghSync: true, ghId: 'g1', ageMonths: 150, height: 155, weight: 42 }, { ghSync: true, ghId: 'g-dawny', ageMonths: 160, height: 158, weight: 45 });
    open(h, rec); const all = clone(rec.advanced.data.measurements);
    h.win.ghTherapyPoints = [P]; expect(adv(h)).toEqual({ measurements: all });
    h.win.ghTherapyPoints = [{ ...P, height: 156 }]; expect(adv(h).measurements).toEqual(all.filter(r => r.ghId !== 'g1'));
    h.win.ghTherapyPoints = []; expect(adv(h).measurements).toEqual(all.filter(r => r.ghId !== 'g1'));
  });
  it('zapis bez wierszy zostaje bez wierszy; pusta lista zostaje pustą listą', () => {
    const a = env(), r1 = record(a); r1.advanced.data = null; open(a, r1); expect(adv(a)).toBeNull();
    const b = env(), r2 = record(b); r2.advanced.data = { measurements: [] }; open(b, r2); expect(adv(b)).toEqual({ measurements: [] });
  });
  it('dwa wiersze bez identyfikatora i o tych samych liczbach zostają oba', () => {
    const h = env(), rec = record(h); rec.advanced.data.measurements = [row(undefined, 84, 120, 22), row(undefined, 84, 120, 22)]; open(h, rec);
    expect(adv(h).measurements).toHaveLength(2);
  });
});
describe('nic nie przechodzi poza tę samą wizytę', () => {
  it('nowa wizyta, inny pacjent, inne konto, zablokowany sejf, Free, plan nieustalony, „Wyczyść”', () => {
    const n = env(); open(n, record(n)); n.win.VildaVisitContext.beginNew({ patientId: PID }); expect(adv(n)).toBeNull();
    const o = env(); open(o, record(o)); o.fields.get('name').value = 'Inna Fikcyjna Osoba'; expect(adv(o)).toBeNull();
    const p = env(); open(p, record(p)); p.storage.set('vildaCurrentPatientId', 'inny-fikcyjny'); expect(adv(p)).toBeNull();
    const k = env(); open(k, record(k)); k.account = { userId: 'inne-konto' }; expect(adv(k)).toBeNull();
    const l = env(); open(l, record(l)); l.unlocked = false; expect(adv(l)).toBeNull();
    const f = env(); open(f, record(f)); f.mode = 'free'; expect(adv(f)).toBeNull();
    const w = env(); open(w, record(w)); w.api.clearAllData(); expect(adv(w)?.measurements ?? []).toEqual([]);
    const c = env(); open(c, record(c)); const second = record(c); second.advanced.data = null; open(c, second); expect(adv(c)).toBeNull();
    const klirens = env({ table: false }); open(klirens, record(klirens)); expect(adv(klirens)).toBeNull();
  });
  // P-SPOZYCIE-DOROSLY: same wiersze w tabeli nie wystarczają. Nowa wizyta bierze je tylko dla osoby otwartej w tej karcie
  // przeglądarki, a zapisana wizyta nie zastępuje nimi pomiarów, których w tej chwili nie może odczytać.
  it.each([['nowa wizyta', true], ['zapisana wizyta z dopisanym pomiarem', false]])('wiersze w tabeli formularza, %s: inne nazwisko i inny pacjent', (_, fresh) => {
    const start = () => {
      const h = env(), nowy = row('m-9', 500, 165, 57.5); open(h, withCopies(h));
      if (fresh) { h.win.VildaVisitContext.beginNew({ patientId: PID }); h.table = clone(HIST); } else { h.table = [nowy]; h.win.intakeHistory.push(clone(nowy)); h.intakeDom.push(clone(nowy)); }
      expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', ...fresh ? [] : ['m-9']]); return h;
    };
    const o = start(); o.fields.get('name').value = 'Inna Fikcyjna Osoba'; expect(o.api.collectUserData().visit?.patientId ?? null).toBeNull(); expect(adv(o)).toBeNull();
    const p = start(); p.storage.set('vildaCurrentPatientId', 'inny-fikcyjny'); expect(adv(p)).toBeNull();
    if (fresh) return;
    const l = start(); l.unlocked = false; expect(adv(l)).toBeNull(); l.unlocked = true; expect(uids(l)).toHaveLength(5);
  });
  it('pierwsza wizyta nowej osoby, jeszcze bez karty: dopisane starsze pomiary zostają', () => {
    const h = env({ storage: new Map() }); h.table = [row('m-1', 480, 165, 60)];
    expect(h.api.collectUserData().visit?.patientId ?? null).toBeNull(); expect(uids(h)).toEqual(['m-1']);
  });
  it('plan nieustalony i odnowienie PRO: po powrocie PRO wiersze są, w międzyczasie odczyt ich nie dodaje', () => {
    const h = env(); open(h, record(h)); h.mode = 'pending'; const during = adv(h); h.mode = 'pro';
    expect([during, uids(h)]).toEqual([null, ['m-1', 'm-2', 'm-3', 'm-4']]);
  });
});
// P-SPOZYCIE-WZRASTANIE, decyzja 3B: wycofanie z obliczenia zostawia pomiar we „Wzrastaniu” z ostatnią zatwierdzoną wartością.
describe('„Usuń z obliczenia” po poprawce, która nie jest jeszcze zapisana', () => {
  const m3 = h => adv(h).measurements.find(r => r.uid === 'm-3'), POPRAWIONY = { ...HIST[2], weight: 35 };
  const start = () => { const h = env(), rec = withCopies(h); open(h, rec); return { h, rec }; };
  it('poprawka zostaje w wierszu z wiekiem kostnym i komentarzem, także po F5 i zapisie', async () => {
    const { h, rec } = start(); edit(h, 'm-3', { weight: 35 }); expect(m3(h)).toEqual(POPRAWIONY);
    withdraw(h, 'm-3'); expect(m3(h)).toEqual(POPRAWIONY); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
    const n = f5(h, rec); expect(m3(n)).toEqual(POPRAWIONY);
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true });
    expect(v.saved.advanced.data.measurements[2]).toEqual(POPRAWIONY); expect(v.saved.intake.history.map(r => r.uid)).toEqual(['m-1', 'm-2', 'm-4']);
    expect(m3(h)).toEqual(POPRAWIONY);
  });
  it('poprawiony wiek i wzrost; pomiar bez poprawki zostaje bez zmian', () => {
    const { h } = start(); edit(h, 'm-3', { ageMonths: 122, ageYears: 122 / 12, height: 142 }); withdraw(h, 'm-3'); withdraw(h, 'm-2');
    const want = clone(HIST); Object.assign(want[2], { ageMonths: 122, ageYears: 122 / 12, height: 142 }); expect(adv(h)).toEqual({ measurements: want });
  });
  it('masa dopisana do samego wzrostu nie ginie', () => {
    const h = env(), rec = withCopies(h); rec.advanced.data.measurements[2].weight = null; rec.intake.history[2].weight = null; open(h, rec);
    edit(h, 'm-3', { weight: 33 }); withdraw(h, 'm-3'); expect(m3(h).weight).toBe(33);
  });
  it.each([['bez zapisu', false], ['z zapisem po wycofaniu', true]])('dodanie z powrotem i powrót do pierwotnej wartości, %s', async (_, zapis) => {
    const { h } = start(), v = vault(h); edit(h, 'm-3', { weight: 35 }); withdraw(h, 'm-3');
    if (zapis) expect(await v.save()).toMatchObject({ saved: true });
    addBack(h, 'm-3'); expect(m3(h).weight).toBe(35);
    edit(h, 'm-3', { weight: 33 }); expect(m3(h)).toEqual(HIST[2]);
    expect(await v.save()).toMatchObject({ saved: true });
    expect(v.saved.advanced.data.measurements[2]).toEqual(HIST[2]); expect(m3(h)).toEqual(HIST[2]);
    withdraw(h, 'm-3'); expect(m3(h)).toEqual(HIST[2]);
  });
  it('poprawka i wycofanie w trakcie zapisu nie giną po jego zakończeniu', async () => {
    const { h } = start(), v = vault(h, p => { edit(h, 'm-3', { weight: 35 }); withdraw(h, 'm-3'); return p; }); await v.save();
    expect(v.saved.advanced.data.measurements[2].weight).toBe(33); expect(m3(h)).toEqual(POPRAWIONY);
  });
  it('korekta w Karcie: innego pomiaru nie cofa poprawki, tego samego ma pierwszeństwo', () => {
    for (const back of [false, true]) {
      const { h, rec } = start(), next = clone(rec); edit(h, 'm-3', { weight: 35 }); withdraw(h, 'm-3'); if (back) addBack(h, 'm-3');
      next.advanced.data.measurements[1].height = 136; h.win.lastLoadedData = next; h.api.refreshVisitGrowth(next);
      expect(m3(h)).toEqual(POPRAWIONY);
      const last = clone(next); last.advanced.data.measurements[2].weight = 34; h.win.lastLoadedData = last; h.api.refreshVisitGrowth(last);
      expect(m3(h).weight).toBe(34);
      if (!back) addBack(h, 'm-3');
      edit(h, 'm-3', { weight: 33 }); expect(m3(h).weight).toBe(33);
    }
  });
});
describe('usunięcie i poprawka widocznej kopii', () => {
  it('„×” w „Spożyciu” usuwa też ukryty wiersz i nie wraca po dwóch F5; także ostatni wiersz', () => {
    let h = env(); const rec = withCopies(h); open(h, rec); remove(h, 'm-2'); expect(uids(h)).toEqual(['m-1', 'm-3', 'm-4']);
    h = f5(h, rec); expect(uids(h)).toEqual(['m-1', 'm-3', 'm-4']); h = f5(h, rec); expect(uids(h)).toEqual(['m-1', 'm-3', 'm-4']);
    for (const id of ['m-1', 'm-3', 'm-4']) remove(h, id);
    expect(adv(h)).toEqual({ measurements: [] }); h = f5(h, rec); expect(adv(h)).toEqual({ measurements: [] }); h = f5(h, rec); expect(adv(h)).toEqual({ measurements: [] });
  });
  it('poprawka kopii przechodzi na wiersz, zostawia wiek kostny, komentarz i dzień; cofnięcie i F5', () => {
    let h = env(); const rec = withCopies(h); open(h, rec); edit(h, 'm-3', { height: 142 }); edit(h, 'm-1', { weight: 24.4 });
    const want = clone(HIST); want[2].height = 142; want[0].weight = 24.4;
    expect(adv(h)).toEqual({ measurements: want }); h = f5(h, rec); expect(adv(h)).toEqual({ measurements: want });
    edit(h, 'm-3', { height: 141 }); edit(h, 'm-1', { weight: 23.9 }); expect(adv(h)).toEqual({ measurements: HIST });
    edit(h, 'm-2', { ageMonths: 110, ageYears: 110 / 12 }); expect(adv(h).measurements[1]).toMatchObject({ uid: 'm-2', ageMonths: 110, height: 135, weight: 29.9 });
  });
  it('wyczyszczone pola kopii: masa znika z wiersza; bez wzrostu i masy wiersz znika, chyba że ma wiek kostny', () => {
    let h = env(); const rec = withCopies(h); open(h, rec);
    clear(h, 'm-2', { weight: null }); expect(adv(h).measurements[1]).toMatchObject({ uid: 'm-2', height: 135, weight: null });
    clear(h, 'm-2', { height: null }); clear(h, 'm-3', { height: null, weight: null });
    expect(adv(h).measurements.map(r => [r.uid, r.height, r.weight, r.boneAgeYears ?? null])).toEqual([['m-1', 123.6, 23.9, null], ['m-3', null, null, 9.5], ['m-4', 153, 40, null]]);
    h = f5(h, rec); expect(uids(h)).toEqual(['m-1', 'm-3', 'm-4']);
  });
  it('wiersze usunięte z listy przez samą aplikację nie kasują zapisanych', () => {
    const h = env(); open(h, withCopies(h)); h.win.intakeHistory = null; h.intakeDom = []; expect(adv(h)).toEqual({ measurements: HIST });
  });
  it('rozbieżność zapisana wcześniej: korekta przechodzi, nic nie jest poprawiane po cichu', async () => {
    const h = env(), rec = withCopies(h); rec.intake.history[1].weight = 30.5; open(h, rec); h.fields.get('weight').value = '61';
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true });
    expect([v.saved.advanced.data.measurements[1].weight, v.saved.intake.history[1].weight]).toEqual([29.9, 30.5]);
  });
  it('poprawka kopii przy dawnej rozbieżności: obie wartości z formularza, dzień zostaje, zapis nie odmawia', async () => {
    const h = env(), rec = withCopies(h); delete rec.intake.history[0].dateISO; rec.intake.history[0].weight = 25; open(h, rec); edit(h, 'm-1', { height: 124 });
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true });
    expect(v.saved.advanced.data.measurements[0]).toMatchObject({ height: 124, weight: 25, dateISO: '2015-06-18' });
  });
  it('pomiar bez wspólnego identyfikatora: poprawka i usunięcie w „Spożyciu” nie zmieniają zachowanego wiersza, zapis przechodzi', async () => {
    const h = env(), rec = withCopies(h);
    for (const list of [rec.advanced.data.measurements, rec.intake.history]) for (const r of list) delete r.uid;
    open(h, rec);
    for (const list of [h.win.intakeHistory, h.intakeDom]) { list[2].height = 142; list.shift(); }
    expect(adv(h)).toEqual({ measurements: rec.advanced.data.measurements });
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true });
    expect(v.saved.advanced.data.measurements.map(r => [r.ageMonths, r.height])).toEqual([[84, 123.6], [108, 135], [120, 141], [144, 153]]);
    expect(v.saved.intake.history.map(r => [r.ageMonths, r.height])).toEqual([[108, 135], [120, 142], [144, 153]]);
  });
  it('ten sam identyfikator użyty dwa razy nie wskazuje wiersza', () => {
    const h = env(), rec = withCopies(h); rec.advanced.data.measurements[1].uid = 'm-1'; open(h, rec); edit(h, 'm-1', { height: 1 }); remove(h, 'm-1');
    expect(adv(h).measurements).toEqual(rec.advanced.data.measurements);
  });
});
describe('granica 18 lat i pusty wiek', () => {
  it('dorosły -> 17 lat: zapisane wiersze razem z nowymi z tabeli; poprawiony w tabeli wygrywa; z powrotem 18', () => {
    const h = env(), rec = withCopies(h); open(h, rec); age(h, 17, 11);
    h.win.advancedGrowthData = { measurements: [], growthVelocity: null };
    expect(adv(h)).toMatchObject({ measurements: HIST, growthVelocity: null });
    h.win.advancedGrowthData.measurements = [{ ...HIST[1], height: 136 }, row('m-nowy', 180, 160, 50)];
    expect(adv(h).measurements.map(r => [r.uid, r.height])).toEqual([['m-1', 123.6], ['m-3', 141], ['m-4', 153], ['m-2', 136], ['m-nowy', 160]]);
    remove(h, 'm-4'); expect(uids(h)).toEqual(['m-1', 'm-3', 'm-2', 'm-nowy']);
    age(h, 42); h.win.advancedGrowthData = null; h.table = []; expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3']);
  });
  it('dziecko -> 18 lat: wiersze z tabeli z poprawką i usunięciem; dziecko w tabeli bez zmian', () => {
    const h = env({ age: 17, ageMonths: 11 }), rec = withCopies(h, { user: { sex: 'F', age: 17, ageMonths: 11, height: 165, weight: 60 } }); open(h, rec, { child: true });
    const before = clone(h.win.advancedGrowthData); expect(adv(h)).toMatchObject(before);
    h.table[3].height = 154; edit(h, 'm-4', { height: 154 }); remove(h, 'm-2'); h.win.advancedGrowthData = null; age(h, 18);
    expect(adv(h)).toEqual({ measurements: [HIST[0], HIST[2], { ...HIST[3], height: 154 }] });
    const all = env({ age: 17, ageMonths: 11 }); open(all, withCopies(all, { user: rec.user }), { child: true }); for (const r of HIST) remove(all, r.uid); all.win.advancedGrowthData = null; age(all, 18);
    expect(adv(all)).toEqual({ measurements: [] });
  });
  it('dziecko -> 18 lat, tabela opróżniona przez aplikację: zapisane wiersze zostają', () => {
    const h = env({ age: 17, ageMonths: 11 }), rec = withCopies(h, { user: { sex: 'F', age: 17, ageMonths: 11, height: 165, weight: 60 } }); open(h, rec, { child: true });
    h.win.advancedGrowthData = null; h.table = []; age(h, 18); expect(adv(h)).toEqual({ measurements: HIST });
  });
  it('pusty wiek po wczytaniu dorosłego (kalkulator liczy wiek 0): wiersze zostają', () => {
    const h = env(); open(h, record(h)); h.fields.get('age').value = ''; h.fields.get('ageMonths').value = '';
    expect(adv(h)).toEqual({ measurements: HIST });
    h.win.advancedGrowthData = { measurements: [] }; expect(adv(h).measurements).toEqual(HIST);
  });
  it('zapis bez wieku, z datą urodzenia: wiek pomiaru według zasady Karty', () => {
    const h = env(); h.win.VildaDobAge = { ageAtMeasurement: (p, iso) => iso ? { totalMonths: 220 } : null, readISO: () => null, readWeeks: () => null, readMeasuredAtISO: () => null, clearAll() {} };
    const rec = record(h); delete rec.user.age; delete rec.user.ageMonths; rec.user.dobISO = '2008-06-10'; open(h, rec); expect(adv(h)).toEqual({ measurements: HIST });
    h.win.advancedGrowthData = { measurements: [] }; expect(adv(h).measurements).toEqual(HIST);
  });
  it('historia do uzgodnienia (model bez wyników także u dorosłego): wiersze i znacznik zostają', () => {
    const h = env(), rec = record(h, { growthHistoryReviewRequired: true }); open(h, rec); h.win.advancedGrowthData = { measurements: [], historyPending: true };
    expect(adv(h)).toMatchObject({ measurements: HIST, historyPending: true });
  });
});
describe('zapis, F5 i Karta', () => {
  it('własny zapis: odczyt przed i po jest identyczny; drugi zapis ma te same wiersze', async () => {
    const h = env(); open(h, withCopies(h)); const v = vault(h); const before = adv(h);
    expect(await v.save()).toMatchObject({ saved: true }); expect(v.saved.advanced.data).toEqual({ measurements: HIST });
    h.win.advancedGrowthData = null; expect(adv(h)).toEqual(before); h.fields.get('weight').value = '62'; expect(await v.save()).toMatchObject({ saved: true });
    expect([v.saved.user.weight, v.saved.advanced.data]).toEqual([62, { measurements: HIST }]);
  });
  it('nowa wizyta: wiersze dopisane przez sejf przy pierwszym zapisie zostają po „Zapisz” i „Zakończ”', async () => {
    const h = env(), prev = record(h); open(h, prev); h.win.VildaVisitContext.beginNew({ patientId: PID }); h.table = [...clone(HIST), row('m-5', 215, 165, 58)];
    const wiersze = clone(h.table); expect(adv(h)).toEqual({ measurements: wiersze });
    const v = vault(h, p => p.advanced.data ? p : { ...p, advanced: clone(prev.advanced) });
    expect(await v.save()).toMatchObject({ saved: true }); expect(v.saved.advanced.data.measurements).toEqual(wiersze);
    h.win.advancedGrowthData = null; expect(adv(h)).toEqual({ measurements: wiersze });
    expect(await v.save()).toMatchObject({ saved: true }); expect(v.saved.advanced.data).toEqual({ measurements: wiersze });
    age(h, 17, 11); h.win.advancedGrowthData = { measurements: clone(h.table) }; expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-5']);
  });
  // P-SPOZYCIE-DOROSLY: kolejność dwóch pomiarów z jednego miesiąca wieku zna tylko „Wzrastanie”, więc zostaje w zapisie wizyty.
  it.each([
    ['pomiar poprzedniej wizyty', [row('m-visit-1', 510, 165, 57.5)], 'pro', ['m-visit-1']],
    ['kopie punktów GH formularz odtwarza z samych punktów', [{ ...HIST[3], ghSync: true, ghId: 'g1' }, row('m-visit-1', 510, 165, 57.5)], 'pro', ['m-visit-1']],
    ['pusta tabela', [], 'pro', null],
    ['konto Free', [row('m-visit-1', 510, 165, 57.5)], 'free', null],
  ])('nowa wizyta zapisuje wiersze „Wzrastania” z formularza: %s', (_, table, mode, expected) => {
    const h = env({ age: 42, ageMonths: 7 }), prev = record(h); prev.advanced.data = null; open(h, prev);
    h.win.VildaVisitContext.beginNew({ patientId: PID }); h.table = clone(table); h.mode = mode;
    expect(uids(h)).toEqual(expected);
  });
  it('wiersze otwartej wizyty są dostępne po odświeżeniu strony i po otwarciu zapisu, a po zmianie wizyty i „Wyczyść” nie', () => {
    const wiersze = [row('m-visit-1', 510, 165, 60), row('m-visit-2', 510, 165, 57.5)];
    const h = env({ age: 42, ageMonths: 7 }), prev = record(h); prev.advanced.data = null; open(h, prev);
    expect(h.api.visitGrowthRows()).toBeNull();
    h.win.VildaVisitContext.beginNew({ patientId: PID }); h.table = clone(wiersze);
    expect(h.api.visitGrowthRows()).toBeNull(); // nowa wizyta ma je w tabeli
    const n = f5(h, prev); expect(n.table).toEqual([]); expect(n.api.visitGrowthRows()).toEqual(wiersze);
    n.win.VildaVisitContext.beginNew({ patientId: PID }); expect(n.api.visitGrowthRows()).toBeNull();
    const z = env(), rec = withCopies(z); open(z, rec); expect(z.api.visitGrowthRows()).toEqual(HIST);
    z.account = { userId: 'inne-konto' }; expect(z.api.visitGrowthRows()).toBeNull();
  });
  it('odczyt wierszy otwartej wizyty uwzględnia „×” i poprawkę lekarza, a formularza i zapisu nie zmienia', () => {
    const h = env(), rec = withCopies(h); open(h, rec); remove(h, 'm-1'); edit(h, 'm-3', { height: 142 });
    const odczyt = () => { const { advanced, intake, user } = clone(h.api.collectUserData()); return { advanced, intake, user }; }, przed = odczyt();
    expect(h.api.visitGrowthRows().map(r => [r.uid, r.height])).toEqual([['m-2', 135], ['m-3', 142], ['m-4', 153]]);
    expect(odczyt()).toEqual(przed); expect(h.win.advancedGrowthData).toBeNull();
  });
  // Wiersz dopisany przez lekarza ma nowy identyfikator i kopię w „Spożyciu”. Tabela pokazuje wtedy tylko jego.
  it.each([['nowej wizyty', true], ['zapisanej wizyty', false]])('pomiar dopisany po odświeżeniu strony zostaje w zapisie %s, także po kolejnym odświeżeniu', (_, fresh) => {
    const dopisz = (h, r) => { h.table.push(clone(r)); h.win.intakeHistory = [...h.win.intakeHistory || [], clone(r)]; h.intakeDom.push(clone(r)); };
    const nowy = row('m-9', 510, 165, 57.5), start = env({ age: 42, ageMonths: 7 }), rec = withCopies(start); open(start, rec);
    if (fresh) { start.win.VildaVisitContext.beginNew({ patientId: PID }); start.table = clone(HIST); }
    let h = f5(start, rec); expect([h.table, uids(h)]).toEqual([[], ['m-1', 'm-2', 'm-3', 'm-4']]);
    dopisz(h, nowy); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-9']); expect(h.api.visitGrowthRows().map(r => r.uid)).toEqual(uids(h));
    const z = f5(h, rec); expect([z.table, uids(z)]).toEqual([[], ['m-1', 'm-2', 'm-3', 'm-4', 'm-9']]);
    remove(z, 'm-9'); expect(uids(z)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
    remove(h, 'm-9'); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
  });
  // Wizyta sprzed P-SPOZYCIE-DOROSLY ma pomiary tylko w „Spożyciu”. Same dopisane dałyby Karcie niepełną listę.
  it('zapisana wizyta bez wierszy „Wzrastania”: otwarcie, odświeżenie i dopisane pomiary nie tworzą niepełnej listy', async () => {
    const h = env({ age: 42, ageMonths: 7 }), rec = withCopies(h); rec.advanced.data = null; open(h, rec);
    expect([adv(h), h.api.visitGrowthRows()]).toEqual([null, null]); expect(adv(f5(h, rec))).toBeNull();
    for (const r of [row('m-8', 510, 165, 60), row('m-9', 510, 165, 57.5)]) { h.table.push(clone(r)); h.win.intakeHistory.push(clone(r)); h.intakeDom.push(clone(r)); }
    expect([adv(h), h.api.visitGrowthRows()]).toEqual([null, null]);
    const z = f5(h, rec), v = vault(z); expect(await v.save()).toMatchObject({ saved: true });
    expect([v.saved.advanced.data, v.saved.intake.history.map(r => r.uid)]).toEqual([null, ['m-1', 'm-2', 'm-3', 'm-4', 'm-8', 'm-9']]);
  });
  it('pomiar dopisany po „Zapisz” zostaje w następnym zapisie; wiersz z tabeli bez kopii w „Spożyciu” nie wraca', async () => {
    const h = env(), prev = withCopies(h); open(h, prev); h.win.VildaVisitContext.beginNew({ patientId: PID }); h.table = clone(HIST);
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true });
    const nowy = row('m-9', 510, 165, 57.5); h.table.push(clone(nowy)); h.win.intakeHistory.push(clone(nowy)); h.intakeDom.push(clone(nowy));
    h.fields.get('weight').value = '57.3'; expect(await v.save()).toMatchObject({ saved: true });
    expect(v.saved.advanced.data.measurements.map(r => r.uid)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-9']); expect(uids(h)).toHaveLength(5);
    // Pomiar usunięty w Karcie znika z zapisu i ze „Spożycia”, a tabela formularza może go jeszcze mieć.
    const next = clone(v.saved); next.advanced.data.measurements.pop(); next.intake.history.pop();
    h.intakeDom = h.intakeDom.filter(r => r.uid !== 'm-9'); h.win.intakeHistory = h.win.intakeHistory.filter(r => r.uid !== 'm-9');
    h.win.lastLoadedData = next; h.api.refreshVisitGrowth(next); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
    expect(await v.save()).toMatchObject({ saved: true }); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
  });
  it('„×” w trakcie zapisu nie wraca po jego zakończeniu', async () => {
    const h = env(); open(h, withCopies(h)); const v = vault(h, p => { remove(h, 'm-2'); return p; }); await v.save();
    h.win.advancedGrowthData = null; expect(uids(h)).toEqual(['m-1', 'm-3', 'm-4']);
  });
  it('szkic z poprzedniej wersji aplikacji (null) po odświeżeniu: wiersze z zapisanej wizyty', () => {
    const h = env(), rec = withCopies(h); open(h, rec); const draft = clone(h.api.collectUserData()); draft.advanced.data = null;
    const n = env(); open(n, draft, { session: true, saved: rec }); expect(adv(n)).toEqual({ measurements: HIST });
    const other = record(h), m = env(); open(m, draft, { session: true, saved: other }); expect(adv(m)).toBeNull();
  });
  it('korekta i usunięcie pomiaru w Karcie przechodzą do otwartego formularza', () => {
    const h = env(), rec = withCopies(h); open(h, rec); const next = clone(rec);
    next.advanced.data.measurements[1].height = 136; next.intake.history[1].height = 136; next.advanced.data.measurements.splice(3, 1);
    h.win.lastLoadedData = next; h.api.refreshVisitGrowth(next);
    expect(adv(h).measurements.map(r => [r.uid, r.height])).toEqual([['m-1', 123.6], ['m-2', 136], ['m-3', 141]]);
    edit(h, 'm-3', { height: 142 }); expect(adv(h).measurements[2]).toMatchObject({ height: 142, boneAgeYears: 9.5 });
    h.api.refreshVisitGrowth(record(h)); expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3']);
  });
  it('wizyta otwarta ponownie z zapisu, w którym lekarz usunął pomiar, nie pokazuje go z poprzedniego otwarcia', () => {
    const h = env(), rec = withCopies(h); open(h, rec); const next = clone(rec); next.advanced.data.measurements.splice(0, 1); next.intake.history.splice(0, 1);
    open(h, next); expect(uids(h)).toEqual(['m-2', 'm-3', 'm-4']);
  });
  // Prawdziwy znacznik stanu zapisu i porównania, od których zależy zakończenie wizyty (vilda_home_encounter.js submitVisit).
  function stan(h, over = {}) {
    Object.assign(h.win, { setInterval: () => 0, clearInterval() {}, console: { debug() {}, warn() {}, error() {}, log() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      collectUserData: o => h.api.collectUserData(o), saveMainSessionNow() {}, requestAnimationFrame: () => 0 });
    Object.assign(h.win.VildaVault, { onPatientSaved() {}, onPatientDeleted() {}, getPatient: async () => null }, over); h.win.document.readyState = 'complete';
    loadBrowserScript('vilda_save_status_indicator.js', h.win);
    return h.win.VildaSaveStatusIndicator;
  }
  it('„Zakończ” bez wcześniejszego „Zapisz”: wiersze dopisane przez sejf nie są zmianą formularza', async () => {
    const h = env(), prev = record(h); open(h, prev); const visit = h.win.VildaVisitContext.beginNew({ patientId: PID });
    const s = stan(h), decision = s.getCurrentDecision(), archive = h.api.captureVisitArchiveSubmission(PID, visit.visitId);
    expect(decision.ready).toBe(true); expect(archive).toBeTruthy(); expect(s.isSubmittedFormCurrent(decision.scope)).toBe(true);
    const v = vault(h, p => p.advanced.data ? p : { ...p, advanced: { ...p.advanced, data: clone(prev.advanced.data) } });
    expect(await v.save()).toMatchObject({ saved: true }); h.win.advancedGrowthData = null; expect(v.saved.advanced.data.measurements).toEqual(HIST);
    expect([s.isSubmittedFormCurrent(decision.scope), archive.isCurrent(), archive.matches(v.saved)]).toEqual([true, true, true]);
    h.fields.get('weight').value = '63'; expect([s.isSubmittedFormCurrent(decision.scope), archive.isCurrent()]).toEqual([false, false]);
  });
  describe('zmiana w wierszu z pustym polem, którego historia „Spożycia” nie obejmuje', () => {
    const ZMIANY = [['„×”', h => { h.intakeDom = h.intakeDom.filter(r => r.uid !== 'm-2'); h.api.forgetVisitGrowthRow('m-2'); }], ['wyczyszczony wzrost', h => clear(h, 'm-2', { height: null })],
      ['poprawiony wzrost', h => clear(h, 'm-2', { height: 136 })], ['poprawiony wiek', h => clear(h, 'm-2', { ageMonths: 100 })]];
    // Wizyta zapisana bez masy w wierszu 108 miesięcy; `next` to szkic tej samej wizyty po F5.
    async function zapisana() {
      const h = env(), rec = withCopies(h); open(h, rec); clear(h, 'm-2', { weight: null });
      const v = vault(h); expect(await v.save()).toMatchObject({ saved: true }); h.win.advancedGrowthData = null; h.win.lastLoadedData = clone(v.saved);
      expect(v.saved.advanced.data.measurements[1]).toMatchObject({ uid: 'm-2', height: 135, weight: null });
      return { h, v, id: rec.visit.visitId, wizyta: () => h.api.captureVisitArchiveSubmission(PID, rec.visit.visitId) };
    }
    for (const [nazwa, rob] of ZMIANY) it(nazwa + ': wizyta nie uchodzi za zapisaną, także po F5; po zapisie znowu jest zapisana', async () => {
      const { h, v, id, wizyta } = await zapisana(), przed = wizyta(), stary = clone(v.saved), klucz = h.api.keptGrowthKey(stary);
      expect([przed.isCurrent(), przed.matches(stary), h.api.keptGrowthChanged(h.api.collectUserData(), klucz)]).toEqual([true, true, false]);
      rob(h); const teraz = h.api.collectUserData();
      expect([przed.isCurrent(), wizyta().matches(stary), wizyta().sameSubmission(przed), h.api.sameVisitArchiveContent(teraz, stary), h.api.keptGrowthChanged(teraz, klucz)]).toEqual([false, false, false, false, true]);
      const n = env(); open(n, clone(teraz), { session: true, saved: stary }); n.intakeDom = clone(h.intakeDom);
      expect([n.api.captureVisitArchiveSubmission(PID, id).matches(stary), n.api.keptGrowthChanged(n.api.collectUserData(), klucz)]).toEqual([false, true]);
      expect(await v.save()).toMatchObject({ saved: true }); h.win.advancedGrowthData = null; h.win.lastLoadedData = clone(v.saved);
      expect([wizyta().matches(v.saved), h.api.keptGrowthChanged(h.api.collectUserData(), h.api.keptGrowthKey(v.saved))]).toEqual([true, false]);
    });
    it('nie jest zmianą: brak listy przed pierwszym zapisem, lustro GH, wyniki i pola tylko do odczytu, Free i dziecko', () => {
      const h = env(), rec = withCopies(h); open(h, rec); const klucz = h.api.keptGrowthKey(rec), z = data => ({ ...rec, advanced: { ...rec.advanced, data } });
      const bezZmian = [null, { measurements: [...clone(HIST).reverse(), { ghSync: true, ghId: 'g1', ageMonths: 150, height: 155, weight: 42 }], growthVelocity: 5 }, { measurements: HIST.map(r => ({ ...r, ageYears: undefined, boneAgeYears: null })) }];
      for (const data of bezZmian) expect(h.api.keptGrowthChanged(z(data), klucz)).toBe(false);
      expect([h.api.keptGrowthChanged(z({ measurements: HIST.slice(1) }), null), h.api.keptGrowthChanged(z({ measurements: [] }), undefined)]).toEqual([false, false]);
      h.win.lastLoadedData = null; expect([h.api.keptGrowthChanged(z({ measurements: [] }), klucz), h.api.keptGrowthChanged(z({ measurements: HIST.slice(1) }), klucz)]).toEqual([true, true]);
      expect(h.api.keptGrowthKey({ ...rec, user: { ...rec.user, age: 17 } })).toBeNull(); h.mode = 'free'; expect(h.api.keptGrowthKey(rec)).toBeNull();
    });
    it('porównanie dwóch zapisów wizyty: u dziecka i dorosłego liczy się każdy wiersz „Wzrastania”', () => {
      const h = env(), zapis = (age, rows) => { const rec = record(h, { user: { sex: 'F', age, ageMonths: 0, height: 165, weight: 60, measuredAtISO: '2026-12-01' } }); Object.assign(rec.visit, { visitId: 'v-fikcyjna', createdAtISO: '2026-12-01T09:00:00.000Z' }); rec.advanced.data = { measurements: rows }; return rec; };
      const inne = HIST.map((r, i) => i ? r : { ...r, height: 124 });
      for (const wiek of [12, 42]) expect([h.api.sameVisitArchiveContent(zapis(wiek, HIST), zapis(wiek, HIST)), h.api.sameVisitArchiveContent(zapis(wiek, HIST), zapis(wiek, inne)),
        h.api.sameVisitArchiveContent(zapis(wiek, HIST), zapis(wiek, HIST.slice(1)))]).toEqual([true, false, false]);
    });
    it('korekta pomiaru w Karcie zmienia zapis i formularz razem, więc nie jest niezapisaną zmianą', () => {
      const h = env(), rec = withCopies(h); open(h, rec); const klucz = h.api.keptGrowthKey(rec), next = clone(rec); next.advanced.data.measurements[1].height = 136; next.intake.history[1].height = 136;
      h.win.lastLoadedData = next; h.api.refreshVisitGrowth(next); h.win.intakeHistory = clone(next.intake.history); h.intakeDom = clone(next.intake.history);
      expect(adv(h).measurements[1].height).toBe(136); expect(h.api.keptGrowthChanged(h.api.collectUserData(), klucz)).toBe(false);
      edit(h, 'm-1', { weight: 24 }); expect(h.api.keptGrowthChanged(h.api.collectUserData(), klucz)).toBe(true);
    });
  });
  it('dziecko: tabela opróżniona przez lekarza przed pierwszym zapisem decyduje także przy drugim (jak dotąd)', async () => {
    const h = env({ age: 12, ageMonths: 0 }), prev = record(h, { user: { sex: 'F', age: 12, ageMonths: 6, height: 155, weight: 42, measuredAtISO: '2026-12-01' } }); open(h, prev, { child: true }); h.win.VildaVisitContext.beginNew({ patientId: PID });
    h.table = []; h.win.advancedGrowthData = { measurements: [], growthVelocity: null };
    const v = vault(h, p => p.advanced.data?.measurements?.length ? p : { ...p, advanced: clone(prev.advanced) });
    expect(await v.save()).toMatchObject({ saved: true }); h.win.advancedGrowthData = { measurements: [], growthVelocity: null };
    expect(adv(h).measurements).toEqual([]);
  });
  it('nowa wizyta z dawnymi wierszami bez identyfikatora: po „Zapisz” wiek poprawiony na 17 lat nie podwaja wierszy z tabeli', async () => {
    const h = env(), prev = record(h), OLD = HIST.map(({ uid, dateISO, ...r }) => r); prev.advanced.data = { measurements: clone(OLD) }; open(h, prev, { child: true });
    h.win.VildaVisitContext.beginNew({ patientId: PID }); h.win.advancedGrowthData = null; h.table = [...clone(OLD), row('m-5', 215, 165, 58)];
    const v = vault(h, p => p.advanced.data ? p : { ...p, advanced: { ...p.advanced, data: clone(prev.advanced.data) } });
    expect(await v.save()).toMatchObject({ saved: true }); h.win.advancedGrowthData = null; expect(adv(h)).toEqual({ measurements: h.table });
    age(h, 17, 11); h.win.advancedGrowthData = { measurements: h.table.map(r => ({ ...clone(r), hvSds: -1.2 })) };
    expect(adv(h).measurements.map(r => [r.ageMonths, r.height, r.boneAgeYears ?? null])).toEqual([[84, 123.6, null], [108, 135, null], [120, 141, 9.5], [144, 153, null], [215, 165, null]]);
  });
  it('dorosły -> 17 lat z punktem GH: zapisane lustro raz, a po zmianie punktu znika (tabela dziecka nie zapisuje luster); ręczne wiersze zostają', () => {
    const h = env(), rec = record(h), P = { id: 'g1', ageYears: 12, ageMonths: 6, height: 155, weight: 42 }, mirror = { ghSync: true, ghId: 'g1', ageMonths: 150, height: 155, weight: 42 };
    rec.ghTherapyPoints = [P]; rec.advanced.data.measurements.push(mirror); open(h, rec); age(h, 17); h.win.ghTherapyPoints = [P];
    h.win.advancedGrowthData = { measurements: [clone(mirror)] };
    expect(adv(h).measurements.map(r => r.uid || r.ghId)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'g1']);
    h.win.ghTherapyPoints = [{ ...P, height: 156 }]; h.win.advancedGrowthData = { measurements: [{ ...mirror, height: 156 }] };
    expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
  });
  it('dziecko -> 18 lat: nowy wiersz, wiek kostny i komentarz wpisane tylko w tabeli „Wzrastania” przed zmianą wieku zostają', () => {
    const user = { sex: 'F', age: 17, ageMonths: 11, height: 165, weight: 60 };
    const h = env({ age: 17, ageMonths: 11 }), rec = record(h, { user }); open(h, rec, { child: true });
    h.table[1].boneAgeYears = 8.5; h.table.push(row('m-nowy', 200, 164, 57)); h.win.advancedGrowthData = null; age(h, 18);
    expect(adv(h)).toEqual({ measurements: [HIST[0], { ...HIST[1], boneAgeYears: 8.5 }, HIST[2], HIST[3], row('m-nowy', 200, 164, 57)] });
    age(h, 17, 11); h.win.advancedGrowthData = { measurements: clone(h.table) }; expect(uids(h)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-nowy']);
  });
  it('dorosły -> 17 lat z dawną rozbieżnością ukrytej kopii: zapis nie odmawia, obie wartości zostają', async () => {
    const h = env(), rec = withCopies(h); rec.intake.history[1].weight = 30.5; open(h, rec); age(h, 17, 11); h.win.advancedGrowthData = { measurements: [] };
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: true }); expect(h.alerts).toEqual(['Zapisano dane pacjenta Joanna Fikcyjny.']);
    expect([v.saved.advanced.data.measurements[1].weight, v.saved.intake.history[1].weight]).toEqual([29.9, 30.5]);
  });
  it('dziecko: sprzeczne kopie pomiaru w otwartym formularzu nadal zatrzymują zapis', async () => {
    const user = { sex: 'F', age: 12, ageMonths: 6, height: 155, weight: 42 };
    const h = env({ age: 12, ageMonths: 6 }), rec = withCopies(h, { user }); rec.intake.history[1].weight = 30.5; open(h, rec, { child: true });
    const v = vault(h); expect(await v.save()).toMatchObject({ saved: false }); expect(h.win.VildaVault.savePatient).not.toHaveBeenCalled();
  });
  it('zablokowanie sejfu usuwa zapamiętane wiersze; ten sam identyfikator wizyty bez ponownego wczytania ich nie przywraca', () => {
    const locks = [], h = env({ onLock: fn => locks.push(fn), gabinet: true }), rec = record(h); open(h, rec); expect(uids(h)).toHaveLength(4);
    for (const fn of locks) fn(); expect(adv(h)).toBeNull(); h.win.VildaVisitContext.load(rec); expect(adv(h)).toBeNull();
    h.table = [row('m-9', 500, 165, 57.5)]; expect(adv(h)).toBeNull(); // sam wiersz z tabeli nie zastępuje czterech zapisanych
  });
  it('dorosły -> 17 lat, „Zapisz” i kolejny zapis z tego samego formularza: ukryte wiersze zostają w obu', async () => {
    const h = env(); open(h, withCopies(h)); age(h, 17, 11); h.win.advancedGrowthData = { measurements: [row('m-nowy', 180, 160, 50)] };
    const v = vault(h), want = [...HIST, row('m-nowy', 180, 160, 50)];
    expect(await v.save()).toMatchObject({ saved: true }); expect(v.saved.advanced.data.measurements).toEqual(want);
    h.win.advancedGrowthData = { measurements: [row('m-nowy', 180, 160, 50)] }; h.fields.get('weight').value = '61';
    expect(await v.save()).toMatchObject({ saved: true }); expect(v.saved.advanced.data.measurements).toEqual(want);
  });
});

describe('„Przywróć tę wersję” na prawdziwym sejfie', () => {
  it('przywrócona wersja z pomiarami: formularz osoby dorosłej zachowuje je w kolejnym odczycie, także po F5', async () => {
    const d = await urzadzenie({ krypto: false }), v = d.v; d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false };
    const visit = { version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: '2026-12-01', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    const zapis = { name: 'Joanna Fikcyjny', user: { firstName: 'Joanna', lastName: 'Fikcyjny', sex: 'F', age: 18, ageMonths: 6, height: 165, weight: 58, dobISO: '2008-06-17', measuredAtISO: '2026-12-01' }, visit,
      advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: clone(HIST) } }, intake: { history: clone(COPY) }, zscore: { dataSource: 'WHO' } };
    const { patientId, snapshotId } = await v.savePatient(clone(zapis), { dedup: false });
    // Utrata sprzed poprawki: korekta zapisała null. Lekarz przywraca wersję z innej wizyty.
    const druga = { ...clone(zapis), visit: { ...visit, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: '2026-12-15' } }; druga.user.measuredAtISO = '2026-12-15'; druga.user.weight = 60; druga.advanced.data = null;
    await v.savePatient(druga, { patientId, dedup: false, skipAdvancedAntiClobber: true });
    expect((await v.getLatestSnapshot(patientId)).payload.advanced.data).toBeNull();
    await v.restoreSnapshotAsNew(patientId, snapshotId);
    const po = await v.getLatestSnapshot(patientId);
    expect(po.payload.advanced.data.measurements.map(m => m.height)).toEqual([123.6, 135, 141, 153]);
    for (const session of [false, true]) {
      const h = env({ age: 18, ageMonths: 6, storage: new Map([['vildaCurrentPatientId', patientId]]) });
      open(h, po.payload, { session });
      const out = h.api.collectUserData();
      expect(out.visit?.visitId).toBe(po.payload.visit.visitId);
      expect(out.advanced.data).toEqual({ measurements: po.payload.advanced.data.measurements });
      if (session) {
        const draft = clone(out), n = env({ age: 18, ageMonths: 6, storage: new Map([['vildaCurrentPatientId', patientId]]) }); open(n, draft, { session: true, saved: po.payload });
        expect(adv(n)).toEqual({ measurements: po.payload.advanced.data.measurements });
      }
    }
  });
});

const okna = () => [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40]].map(([ageMonths, height, weight], i) => ({ uid: 'm-fikcja-' + i, ageMonths, ageYears: ageMonths / 12, height, weight, dateISO: null }));
describe('dwa okna i dawna różnica kopii na prawdziwym sejfie', () => {
  it('okno A ma starszą kopię, okno B poprawiło i usunęło pomiar w Karcie', async () => {
    const d = await urzadzenie({ krypto: false }), v = d.v; d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false };
    const visit = { version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: '2026-12-21', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    const zapis = { name: 'Fikcyjny Joanna', user: { firstName: 'Joanna', lastName: 'Fikcyjny', sex: 'F', age: 18, ageMonths: 6, height: 165, weight: 58, dobISO: '2008-06-17', measuredAtISO: '2026-12-21' }, visit,
      advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: okna(), growthVelocity: 3 } }, intake: { history: okna() }, zscore: { dataSource: 'WHO' } };
    const { patientId, snapshotId } = await v.savePatient(zapis, { dedup: false });
    const czytaj = async () => (await v.getPatientVisits(patientId)).find(r => r.snapshotId === snapshotId);
    const cel = async r => ({ patientId, visitId: r.visitId, snapshotId, revision: r.rev || 0, contentDigest: await v.visitContentDigest(r.payload), isCurrent: () => true });
    const oknoA = await czytaj(), celA = await cel(oknoA);
    const oknoB = clone(oknoA.payload); oknoB.advanced.data.measurements = oknoB.advanced.data.measurements.filter(r => r.uid !== 'm-fikcja-0').map(r => r.uid === 'm-fikcja-2' ? { ...r, height: 142 } : r);
    await v.updateSnapshotPayload(patientId, snapshotId, oknoB, { expectedVisit: celA });
    const wynik = {};
    for (const [nazwa, dane] of [['z pomiarami', { measurements: okna() }], ['bez pomiarów', null]]) {
      const zA = clone(oknoA.payload); zA.user.weight = 61; zA.advanced.data = dane; let blad = null;
      try { await v.updateSnapshotPayload(patientId, snapshotId, zA, { expectedVisit: celA }); } catch (e) { blad = e.code || e.message; }
      const po = await czytaj(); wynik[nazwa] = { blad, rewizja: po.rev, wiersze: po.payload.advanced.data?.measurements.map(r => r.ageMonths + '/' + r.height) ?? null, masa: po.payload.user.weight };
    }
    for (const w of Object.values(wynik)) expect(w).toEqual({ blad: 'VISIT_REVISION_CHANGED', rewizja: 1, wiersze: ['108/135', '120/142', '144/153'], masa: 58 });
  });

  it('dawna rozbieżność kopii (141 i 142 cm): sejf przyjmuje korektę masy, obie wartości i pola zostają', async () => {
    const d = await urzadzenie({ krypto: false }), v = d.v; d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false };
    const visit = { version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: '2026-12-21', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    const adv = okna(); Object.assign(adv[2], { boneAgeYears: 9.5, arrowEnabled: true, arrowComment: 'Uwaga fikcyjna' });
    const zapis = { name: 'Fikcyjny Joanna', user: { firstName: 'Joanna', lastName: 'Fikcyjny', sex: 'F', age: 18, ageMonths: 6, height: 165, weight: 58, dobISO: '2008-06-17', measuredAtISO: '2026-12-21' }, visit,
      advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: adv } }, intake: { history: okna().map(r => r.uid === 'm-fikcja-2' ? { ...r, height: 142 } : r) }, zscore: { dataSource: 'WHO' } };
    const { patientId, snapshotId } = await v.savePatient(zapis, { dedup: false });
    const r0 = (await v.getPatientVisits(patientId))[0], nowy = clone(r0.payload); nowy.user.weight = 61;
    await v.updateSnapshotPayload(patientId, snapshotId, nowy, { expectedVisit: { patientId, visitId: r0.visitId, snapshotId, revision: r0.rev || 0, contentDigest: await v.visitContentDigest(r0.payload), isCurrent: () => true } });
    const r1 = (await v.getPatientVisits(patientId))[0];
    expect([r1.rev, r1.payload.user.weight, r1.payload.intake.history[2].height]).toEqual([1, 61, 142]);
    expect(r1.payload.advanced.data.measurements[2]).toMatchObject({ height: 141, boneAgeYears: 9.5, arrowComment: 'Uwaga fikcyjna' });
    expect(r1.payload.growthHistoryReviewRequired ?? null).toBeNull();
    expect(d.win.VildaGrowthHistory.tempoMeasurements(r1.payload).map(p => p.height)).toEqual([123.6, 135, 141, 153]);
  });
});
