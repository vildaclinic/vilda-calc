// G10 — cztery kolejne wizyty zapisane w prawdziwym sejfie (PRO): punkt GH dodany z wizyty 1 przed wpisaniem wieku kostnego,
// wizyta 3 z nowym badaniem. Odczyt z NAJNOWSZEGO zapisu: Karta (tempoMeasurements) i Historia. Dane wyłącznie FIKCYJNE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => { vi.useRealTimers(); await sprzatnij(); });
const clone = v => JSON.parse(JSON.stringify(v));
const mode = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => name === 'pending' });
const magazyn = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
function strona() {
  const pola = new Map([['advBoneAge', { id: 'advBoneAge', value: '' }]]);
  const doc = { readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    querySelector: () => null, querySelectorAll: () => [], getElementById: id => pola.get(id) || null };
  const win = { document: doc, localStorage: magazyn(), sessionStorage: magazyn(), location: { pathname: '/index.html', hash: '' },
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setTimeout: () => 1, clearTimeout() {}, crypto: globalThis.crypto,
    VildaGrowthMode: mode('pro'), advancedGrowthData: {} };
  win.window = win; win.self = win; win.globalThis = win;
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_vault.js', win); // VildaGrowthHistory: kiedy wiersz i punkt GH to jeden pomiar
  loadBrowserScript('vilda_data_import_export.js', win);
  return win;
}
const studium = (years, at) => ({ years, atAgeMonths: at, dateISO: null, source: 'measured' });
const LATA = m => ({ age: Math.floor(m / 12), ageMonths: m % 12 });
function wizyta(dzien, m, h, w, { punkty = [], wiersze = [], current = null, last = null }) {
  const context = { version: 1, current, last };
  return { name: 'Fikcyjny Test G10',
    visit: { version: 1, visitId: globalThis.crypto.randomUUID(), patientId: null, clinicalDateISO: dzien, createdAtISO: dzien + 'T10:00:00.000Z', origin: 'explicit' },
    user: { firstName: 'Test', lastName: 'Fikcyjny', sex: 'M', dobISO: '2015-12-05', ...LATA(m), height: h, weight: w, measuredAtISO: dzien },
    advanced: { boneAgeYears: current?.years ?? null, boneAgeContext: context, data: { boneAgeContext: clone(context), measurements: clone(wiersze) } },
    intake: { history: [] }, ghTherapyPoints: clone(punkty) };
}
// „Nowy pomiar”: archiwizacja poprzedniej wizyty (custom-fixes.js newVisit) + VildaBoneAge.load bez odtwarzania.
function nastepna(win, poprzednia, dzien, m, h, w, current = null) {
  const z = clone(poprzednia);
  win.VildaDataImportExport._ensureCurrentMeasurementInHistory(z);
  const last = win.VildaBoneAge.load(z).last;
  return wizyta(dzien, m, h, w, { punkty: z.ghTherapyPoints, wiersze: z.advanced.data.measurements, current, last });
}
async function lancuch({ boneAgePunktu, bezPunktu = false }) {
  vi.useFakeTimers({ toFake: ['Date'] });
  const win = strona(), d = await urzadzenie({ krypto: false });
  d.win.VildaGrowthMode = mode('pro');
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  let pid = null; const po = [];
  const zapisz = async payload => {
    vi.setSystemTime(new Date(payload.visit.clinicalDateISO + 'T10:00:00.000Z'));
    pid = (await d.v.savePatient(clone(payload), pid ? { patientId: pid, dedup: false } : { dedup: false })).patientId;
    const head = (await d.v.getPatient(pid)).snapshots[0].payload;
    const historia = (await d.v.listPatientTimelineEvents(pid)).filter(e => e.type === 'measurement');
    po.push({
      wiersze: head.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null]),
      karta: d.win.VildaGrowthHistory.tempoMeasurements(head).map(r => [r.ageMonths, r.height, r.boneAgeYears ?? null, r.ghId ?? null]).sort((a, b) => a[0] - b[0]),
      historia: historia.map(e => [e.ageMonths, e.height, e.boneAgeYears ?? null, e.ghId ?? null]).sort((a, b) => a[0] - b[0]),
      last: head.advanced.boneAgeContext.last?.years ?? null,
    });
    return head;
  };
  const v1 = wizyta('2026-03-05', 123, 141, 32, { current: studium(9, 123) });
  if (!bezPunktu) v1.ghTherapyPoints = [{ id: 'g1', type: 'start', ageYears: 10, ageMonths: 3, height: 141, weight: 32, boneAge: boneAgePunktu,
    dose: 0.033, doseUnit: 'mg/kg/d', doseAbs: 1.05, drug: 'Omnitrope 10 mg', program: 'SNP', measurementUid: 'm-visit-' + v1.visit.visitId, dateISO: '2026-03-05' }];
  let h = await zapisz(v1);
  h = await zapisz(nastepna(win, h, '2026-09-05', 129, 144.5, 34));
  h = await zapisz(nastepna(win, h, '2027-03-05', 135, 148.2, 36.5, studium(11, 135)));
  h = await zapisz(nastepna(win, h, '2027-09-05', 141, 151.4, 39));
  const starszy = (await d.v.getPatient(pid)).snapshots.find(s => s.payload.visit.clinicalDateISO === '2026-03-05').payload;
  return { po, starszy, punkty: h.ghTherapyPoints };
}

describe('P-GH-NOWY-POMIAR — wiek kostny wizyty z punktem GH w kolejnych zapisach', () => {
  it.each([['punkt bez wieku kostnego', null], ['punkt z wcześniejszą wartością', 8.5]])('%s: 9 lat zostaje przy pomiarze 10 l. 3 mies.', async (_, boneAgePunktu) => {
    const { po, starszy, punkty } = await lancuch({ boneAgePunktu });
    // Jeden wiersz na wizytę, bez narastania; punkt bez zmian.
    expect(po.map(p => p.wiersze)).toEqual([[], [[123, 9]], [[123, 9], [129, null]], [[123, 9], [129, null], [135, 11]]]);
    expect(punkty.map(p => [p.id, p.boneAge])).toEqual([['g1', boneAgePunktu]]);
    // Karta i Historia z najnowszego zapisu: jeden pomiar 10 l. 3 mies., z wiekiem kostnym 9.
    for (const p of po.slice(1)) {
      expect(p.karta.filter(x => x[0] === 123)).toEqual([[123, 141, 9, null]]);
      expect(p.historia.filter(x => x[0] === 123).map(x => x.slice(0, 3))).toEqual([[123, 141, 9]]);
    }
    expect(po[3].last).toBe(11);
  });
  it('kontrola: bez punktu GH te same wiersze i ten sam wiek kostny', async () => {
    const { po } = await lancuch({ bezPunktu: true });
    expect(po.map(p => p.wiersze)).toEqual([[], [[123, 9]], [[123, 9], [129, null]], [[123, 9], [129, null], [135, 11]]]);
    expect(po[3].karta.filter(x => x[0] === 123)).toEqual([[123, 141, 9, null]]);
  });
  it('kontrola: ten sam wiek kostny w punkcie — bez dodatkowego wiersza, jak dotąd', async () => {
    const { po } = await lancuch({ boneAgePunktu: 9 });
    expect(po.map(p => p.wiersze)).toEqual([[], [], [[129, null]], [[129, null], [135, 11]]]);
    expect(po[3].karta.filter(x => x[0] === 123)).toEqual([[123, 141, 9, 'g1']]);
  });
});
