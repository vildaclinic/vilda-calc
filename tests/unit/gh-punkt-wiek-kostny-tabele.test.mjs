// G10 — tabele Startu po „Nowym pomiarze”: „Zaawansowane obliczenia wzrostowe” (#advMeasurements) i „Szacowane spożycie
// energii” (#intakeMeasurements). Prawdziwe: archiwizacja (vilda_data_import_export.js), mostek punktów GH i parowanie
// (vilda_advanced_growth.js), wejście parowania dwóch zapisanych historii (app.js). Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

const appJs = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
const clone = v => JSON.parse(JSON.stringify(v));
const WIZYTA = '11111111-1111-4111-8111-111111111111', UID = 'm-visit-' + WIZYTA;
const ADV = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age'];
const INT = ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'];
const kebab = k => 'data-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

function wiersz(klasa, pola, wartosci = [], atrybuty = {}) {
  const attrs = { ...atrybuty }, inputs = {};
  pola.forEach((s, i) => { inputs[s] = { value: wartosci[i] == null ? '' : String(wartosci[i]), disabled: false, setAttribute() {}, removeAttribute() {} }; });
  const dataset = new Proxy({}, {
    get: (_, k) => (typeof k === 'string' ? attrs[kebab(k)] : undefined),
    set: (_, k, v) => { attrs[kebab(k)] = String(v); return true; },
    deleteProperty: (_, k) => { delete attrs[kebab(k)]; return true; },
    has: (_, k) => typeof k === 'string' && kebab(k) in attrs,
  });
  const r = { nodeType: 1, className: klasa, dataset, isConnected: false, parentElement: null,
    getAttribute: n => (n in attrs ? attrs[n] : null), setAttribute: (n, v) => { attrs[n] = String(v); },
    removeAttribute: n => { delete attrs[n]; }, hasAttribute: n => n in attrs,
    querySelector: sel => inputs[sel] || null, querySelectorAll: () => [],
    remove() { if (r.parentElement) r.parentElement.removeChild(r); }, matches: sel => sel === `.${klasa}`, _v: inputs };
  return r;
}
function kontener(id) {
  const c = { id, children: [],
    appendChild(n) { if (n.parentElement) n.parentElement.removeChild(n); n.parentElement = c; n.isConnected = true; c.children.push(n); return n; },
    removeChild(n) { const i = c.children.indexOf(n); if (i >= 0) c.children.splice(i, 1); n.parentElement = null; n.isConnected = false; return n; },
    querySelectorAll: sel => c.children.filter(r => !/data-gh/.test(sel) || r.hasAttribute('data-gh-id') || r.getAttribute('data-gh-sync') === 'true'),
    querySelector: () => c.children[0] || null };
  return c;
}
const magazyn = () => ({ getItem: () => null, setItem() {}, removeItem() {} });

// Strona Startu po wczytaniu zapisu `poprzednia` i wyborze „Nowy pomiar” (kolejność jak newVisit w custom-fixes.js).
async function nowyPomiar(poprzednia) {
  const payload = clone(poprzednia), dwieHistorie = !!payload.intake;
  const advC = kontener('advMeasurements'), intC = kontener('intakeMeasurements');
  const doc = { readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    getElementById: id => (id === 'advMeasurements' ? advC : id === 'intakeMeasurements' ? intC : null),
    querySelectorAll: sel => (sel.startsWith('#advMeasurements') ? advC.children.slice() : sel.startsWith('#intakeMeasurements') ? intC.children.slice() : []),
    querySelector: sel => doc.querySelectorAll(sel)[0] || null };
  const win = { document: doc, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    localStorage: magazyn(), sessionStorage: magazyn(), location: { pathname: '/index.html' }, crypto: globalThis.crypto,
    Event: class { constructor(t) { this.type = t; } }, CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
    VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } };
  win.window = win; win.self = win; win.globalThis = win;
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_vault.js', win); // VildaGrowthHistory: kiedy wiersz i punkt GH to jeden pomiar
  loadBrowserScript('vilda_data_import_export.js', win);
  loadBrowserScript('vilda_advanced_growth.js', win);
  win.VildaDataImportExport._ensureCurrentMeasurementInHistory(payload);
  for (const r of payload.advanced.data.measurements) {
    advC.appendChild(wiersz('measure-row', ADV, [Math.floor(r.ageMonths / 12), r.ageMonths % 12, r.height, r.weight, r.boneAgeYears],
      { ...(r.uid ? { 'data-measurement-uid': r.uid } : {}), ...(r.dateISO ? { 'data-measurement-date': r.dateISO } : {}) }));
  }
  for (const r of payload.intake?.history || []) intC.appendChild(wiersz('measure-row-intake', INT, [Math.floor(r.ageMonths / 12), r.ageMonths % 12, r.height, r.weight]));
  const opcje = { document: doc, addAdvancedRow: () => advC.appendChild(wiersz('measure-row', ADV)), addIntakeRow: () => intC.appendChild(wiersz('measure-row-intake', INT)) };
  const paruj = dwieHistorie ? () => new Function('vildaShouldPreserveRestoredGrowthSync', 'vildaCurrentGrowthHistoryRestore', '_callAdvIntakeHelper',
    '_getAdvIntakePairingOptions', '_refreshAdvIntakeRowUi', '_pairAdvancedAndIntakeRowsByOrderUntracked', '_intkRows', 'vildaNoteEmptyGrowthHistoryRows',
    `return (${funkcjaZ(appJs, '_pairAdvancedAndIntakeRowsByOrder')})();`)(() => true, () => ({ loading: false }),
    (nazwa, args, zapas) => (typeof win.VildaAdvancedGrowth[nazwa] === 'function' ? win.VildaAdvancedGrowth[nazwa](...args) : zapas()),
    () => opcje, () => {}, () => { throw new Error('dwóch zapisanych historii nie wolno parować po kolejności'); }, () => intC.children, () => {})
    : () => win.pairAdvancedIntakeRowsByOrder(opcje);
  const punkty = clone(payload.ghTherapyPoints);
  const most = { isGhAdvancedImportSuppressed: () => false, readGhTherapyPointsFromModuleStorage: () => clone(punkty), writeGhTherapyPointsToModuleStorage: () => true,
    addAdvMeasurementRow: () => advC.appendChild(wiersz('measure-row', ADV)), updateRemoveButtons() {}, calculateGrowthAdvanced() {},
    getUserBasics: () => ({ ageMonths: null, height: null, weight: null }) };
  paruj();
  await win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth(most);
  paruj(); paruj();
  const adv = () => advC.children.filter(r => r._v['.adv-height'].value).map(r => ({ m: r._v['.adv-age-years'].value * 12 + Number(r._v['.adv-age-months'].value),
    h: Number(r._v['.adv-height'].value), w: Number(r._v['.adv-weight'].value), ba: r._v['.adv-bone-age'].value ? Number(r._v['.adv-bone-age'].value) : null,
    gh: r.getAttribute('data-gh-id'), uid: r.getAttribute('data-measurement-uid'), dateISO: r.getAttribute('data-measurement-date') })).sort((a, b) => a.m - b.m);
  const intk = () => intC.children.filter(r => r._v['.intake-ht'].value).map(r => ({ m: r._v['.intake-ageY'].value * 12 + Number(r._v['.intake-ageM'].value),
    h: Number(r._v['.intake-ht'].value), w: Number(r._v['.intake-wt'].value), gh: r.getAttribute('data-gh-id') })).sort((a, b) => a.m - b.m);
  // Zapis nowej wizyty: collectUserData pomija w karcie wiersze ghSync, a tabelę spożycia zapisuje w całości razem z bieżącym pomiarem.
  function zapis(m, h, w, visitId) {
    return { visit: { version: 1, visitId }, user: { sex: 'M', age: Math.floor(m / 12), ageMonths: m % 12, height: h, weight: w, measuredAtISO: null },
      advanced: { boneAgeYears: null, boneAgeContext: { version: 1, current: null, last: null },
        data: { measurements: adv().filter(r => !r.gh).map(r => ({ uid: r.uid, dateISO: r.dateISO, ageMonths: r.m, ageYears: r.m / 12, height: r.h, weight: r.w, ...(r.ba == null ? {} : { boneAgeYears: r.ba }) })) } },
      intake: { history: [...intk().map(r => ({ ageMonths: r.m, height: r.h, weight: r.w })), { ageMonths: m, height: h, weight: w }] },
      ghTherapyPoints: clone(punkty) };
  }
  return { adv, intk, zapis };
}
const studium = (years, atAgeMonths) => ({ years, atAgeMonths, dateISO: null, source: 'measured' });
// Wizyta 1: 10 l. 3 mies. (123), 141 cm, 32 kg, wiek kostny 9 wpisany po dodaniu punktu; starszy wiersz ręczny 9 l. 9 mies. (117).
function wizyta1({ boneAge = null, spozycie = true } = {}) {
  const context = { version: 1, current: studium(9, 123), last: null };
  return { visit: { version: 1, visitId: WIZYTA }, user: { sex: 'M', age: 10, ageMonths: 3, height: 141, weight: 32, measuredAtISO: '2026-03-05' },
    advanced: { boneAgeYears: 9, boneAgeContext: context, data: { boneAgeContext: context, measurements: [{ uid: 'm-star', ageYears: 9.75, ageMonths: 117, height: 137.5, weight: 30 }] } },
    ...(spozycie ? { intake: { history: [{ ageMonths: 117, height: 137.5, weight: 30 }, { ageMonths: 123, height: 141, weight: 32 }] } } : {}),
    ghTherapyPoints: [{ id: 'g1', type: 'start', ageYears: 10, ageMonths: 3, height: 141, weight: 32, boneAge, dose: 0.033, measurementUid: UID, dateISO: '2026-03-05' }] };
}

describe('P-GH-NOWY-POMIAR — tabele Startu po „Nowym pomiarze”', () => {
  for (const [opis, spozycie] of [['zapis z obiema historiami', true], ['zapis bez historii spożycia', false]]) {
    for (const boneAge of [null, 8.5]) {
      it(`${opis}, wiek kostny punktu ${boneAge}: jeden wiersz pomiaru w każdej tabeli, wiek kostny 9; kolejne zapisy nie mnożą wierszy`, async () => {
        const s2 = await nowyPomiar(wizyta1({ boneAge, spozycie }));
        const v2 = s2.zapis(129, 144.5, 34, '22222222-2222-4222-8222-222222222222');
        const s3 = await nowyPomiar(v2);
        const s4 = await nowyPomiar(s3.zapis(135, 148.2, 36.5, '33333333-3333-4333-8333-333333333333'));
        expect(s2.adv().map(r => [r.m, r.ba, r.gh])).toEqual([[117, null, null], [123, 9, null]]);
        expect(s3.adv().map(r => [r.m, r.ba, r.gh])).toEqual([[117, null, null], [123, 9, null], [129, null, null]]);
        expect(s4.adv().map(r => [r.m, r.ba, r.gh])).toEqual([[117, null, null], [123, 9, null], [129, null, null], [135, null, null]]);
        expect(s2.intk().map(r => r.m)).toEqual([117, 123]);
        expect(s3.intk().map(r => r.m)).toEqual([117, 123, 129]);
        expect(s4.intk().map(r => r.m)).toEqual([117, 123, 129, 135]);
      });
    }
  }
});
