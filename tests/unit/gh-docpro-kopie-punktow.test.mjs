import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// P-TEMPO-GH-KOPIA w mostku DocPro (gh_therapy_monitor.js, syncTherapyToAdvancedGrowth).
// therapyCopyPoints decyduje, które punkty terapii są kopiami ręcznych wierszy „Danych i pomiarów”.
// Test woła produkcyjną funkcję wyciętą ze źródła monitora. Dane wyłącznie fikcyjne.
const src = readFileSync(new URL('../../gh_therapy_monitor.js', import.meta.url), 'utf8');
const therapyCopyPoints = new Function(`return ${funkcjaZ(src, 'therapyCopyPoints')}`)();
const blisko = (a, b) => Math.abs(a - b) <= 0.11;
// Te same kryteria co w syncTherapyToAdvancedGrowth.
const pasuje = (pt, r) => r.age === pt.ageYears * 12 + pt.ageMonths &&
  (!pt.measurementUid || pt.measurementUid === r.uid) && (!pt.dateISO || pt.dateISO === r.dateISO) &&
  blisko(pt.height, r.height) && (pt.weight == null || !Number.isFinite(r.weight) || blisko(pt.weight, r.weight));
const wiersz = (uid, extra = {}) => ({ age: 126, uid, height: 131.5, weight: 26.5, ...extra });
const punkt = (id, extra = {}) => ({ id, ageYears: 10, ageMonths: 6, height: 131.5, weight: 26.5, ...extra });
const kopie = (punkty, wiersze) => [...therapyCopyPoints(punkty, wiersze, pasuje)].map((p) => p.id).sort();

describe('P-TEMPO-GH-KOPIA • mostek DocPro: które punkty GH są kopiami wierszy', () => {
  it('dawny punkt jest kopią jedynego pasującego wiersza, także z UID albo dniem', () => {
    expect(kopie([punkt('a')], [wiersz('m-review-fikc')])).toEqual(['a']);
    expect(kopie([punkt('a')], [wiersz(undefined, { dateISO: '2025-06-16' })])).toEqual(['a']);
    expect(kopie([punkt('a', { height: 131.7 })], [wiersz('m-1')])).toEqual([]);
  });

  it('wiersz z UID należy do punktu z tym UID; dawny punkt obok niego zostaje osobny', () => {
    const lista = [punkt('uid', { measurementUid: 'm-1' }), punkt('dawny')];
    expect(kopie(lista, [wiersz('m-1')])).toEqual(['uid']);
    expect(kopie([...lista].reverse(), [wiersz('m-1')])).toEqual(['uid']);
  });

  it('niejednoznaczne dopasowanie nie łączy niczego, w każdej kolejności', () => {
    for (const lista of [[punkt('a'), punkt('b')], [punkt('b'), punkt('a')]]) expect(kopie(lista, [wiersz('m-1')])).toEqual([]);
    for (const w of [[wiersz('m-1'), wiersz('m-2')], [wiersz('m-2'), wiersz('m-1')]]) expect(kopie([punkt('a')], w)).toEqual([]);
  });

  it('dwa punkty z UID tego samego wiersza są ukryte oba, w każdej kolejności', () => {
    const lista = [punkt('a', { measurementUid: 'm-1' }), punkt('b', { measurementUid: 'm-1' })];
    expect(kopie(lista, [wiersz('m-1')])).toEqual(['a', 'b']);
    expect(kopie([...lista].reverse(), [wiersz('m-1')])).toEqual(['a', 'b']);
  });

  it('punkty z różnych miesięcy dopasowują się niezależnie', () => {
    const lista = [punkt('a'), punkt('b', { ageYears: 11, ageMonths: 0, height: 134.8, weight: 28 })];
    const w = [wiersz('m-1'), wiersz('m-2', { age: 132, height: 134.8, weight: 28 })];
    expect(kopie(lista, w)).toEqual(['a', 'b']);
    expect(kopie([...lista].reverse(), [...w].reverse())).toEqual(['a', 'b']);
  });
});
