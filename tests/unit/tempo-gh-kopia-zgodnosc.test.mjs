import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-TEMPO-GH-KOPIA ma dwa zapisy jednej reguły: ghTherapyCopies (Analiza i DocPro) i tempoMeasurements
// w sejfie (Karta pacjenta, Historia, porównanie wizyt). Sejf działa bez Analizy, więc nie może jej wołać.
// Test pilnuje, żeby dla tych samych danych oba dawały te same pomiary z tym samym wiekiem kostnym.
// Woła produkcyjne moduły. Dane wyłącznie fikcyjne, losowane z ustalonego ziarna.
const POLA = ['adv-age-years', 'adv-age-months', 'adv-height', 'adv-weight', 'adv-bone-age'];
const { win, doc } = utworzAtrapeMonitoraGh({ punkty: [], tylkoOdczyt: true, pola: { age: '11', ageMonths: '6', height: '138', weight: '29.5' } });
const kontener = doc.createElement('div');
kontener.id = 'advMeasurements';
doc.body.appendChild(kontener);
loadBrowserScript('vilda_advanced_growth.js', win);
const sejf = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } });

const lista = (pomiary) => pomiary.map((p) => JSON.stringify(p)).sort();
// Własny wiersz punktu, który nie jest kopią: mostek nie wpisuje do pola wartości, która nie jest liczbą (np. „9,5”).
const kostny = (v) => (v == null || isNaN(v) ? null : Number(v) || null);

function wezel(r, atrybuty) {
  const w = doc.createElement('div');
  w.className = 'measure-row';
  [Math.floor(r.ageMonths / 12), r.ageMonths % 12, r.height, r.weight, r.boneAgeYears].forEach((v, i) => {
    const pole = doc.createElement('input');
    pole.className = POLA[i];
    pole.value = v == null ? '' : String(v);
    w.appendChild(pole);
  });
  for (const [k, v] of Object.entries(atrybuty)) if (v) w.setAttribute(k, v);
  kontener.appendChild(w);
  return w;
}
// Lista pomiarów Analizy: wiersze ręczne i, jak w tabeli, własne wiersze punktów, których żaden wiersz nie zastępuje.
// Gabinet znakuje też wiersz punktu bez identyfikatora, DocPro zostawia go bez znacznika.
function analiza(wiersze, punkty, docpro = false) {
  const { ghTherapyCopies, ghCopyHidden, ghPointRowId } = win.VildaAdvancedGrowth, zwykle = (r) => ({ ...r, weight: r.weight ?? null, boneAgeYears: r.boneAgeYears ?? null });
  const wezly = wiersze.map((r) => wezel(r, { 'data-measurement-uid': r.uid, 'data-measurement-date': r.dateISO }));
  win.ghTherapyPoints = punkty;
  const kopie = ghTherapyCopies(punkty, wezly), rekordy = wiersze.map(zwykle);
  for (const p of punkty) {
    if (kopie.has(p) && ghCopyHidden(p, kopie.get(p))) continue;
    const r = zwykle({ ageMonths: p.ageYears * 12 + p.ageMonths, height: p.height, weight: p.weight, boneAgeYears: kostny(p.boneAge) });
    rekordy.push(r);
    wezly.push(wezel(r, { 'data-gh-sync': 'true', 'data-gh-id': docpro ? p.id : ghPointRowId(p), 'data-measurement-uid': p.measurementUid, 'data-measurement-date': p.dateISO }));
  }
  const zPunktu = win.VildaBoneAge.therapyReadings(wezly);
  wezly.forEach((w) => w.remove());
  return lista(win.VildaBoneAge.measurementsForReading(rekordy.map((r, i) => win.VildaBoneAge.noteTherapyReading(r, zPunktu.get(wezly[i]))))
    .map((r) => [r.ageMonths, r.height, r.weight, r.boneAgeYears]));
}
// Porównanie wizyt czyta masę, której wiersz nie ma, z pola ghWeight (tempoMeasurements zostawia wiersz bez niej).
function karta(wiersze, punkty) {
  const pomiary = sejf.VildaGrowthHistory.tempoMeasurements({
    visit: { visitId: 'fikcyjna-wizyta', clinicalDateISO: '2026-06-17' },
    user: { sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2026-06-17' },
    advanced: { data: { measurements: wiersze } }, ghTherapyPoints: punkty,
  });
  return lista(pomiary.map((p) => [p.ageMonths, p.height, p.weight ?? p.ghWeight ?? null, p.boneAgeYears ?? null]));
}

// Małe różnice wokół tolerancji 0,11, dwa miesiące wieku, wspólne i obce identyfikatory, dni, wiek kostny jako liczba i tekst.
// Co piąty układ ma dwie wersje punktu z jednym identyfikatorem („Scal pacjentów”, P-GH-NAPRAWA), co dziesiąty punkt nie ma żadnego.
function losuj(ziarno) {
  let s = ziarno * 7919 + 17;
  const los = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, z = (a) => a[Math.floor(los() * a.length)];
  const wymiary = () => ({ height: z([128, 128.05, 128.1, 128.2, 131.5]), weight: z([25, 25.1, 25.2, null]) });
  const dzien = () => (los() < 0.25 ? { dateISO: z(['2025-06-16', '2025-06-20']) } : {});
  const uidy = ['m-1', 'm-2', 'm-3'];
  const wiersze = Array.from({ length: 1 + Math.floor(los() * 3) }, (_, i) => ({
    ageMonths: z([126, 126, 127]), ...wymiary(), ...dzien(), ...(los() < 0.7 ? { uid: uidy[i] } : {}), ...(los() < 0.2 ? { boneAgeYears: z([7, 7.5, 95]) } : {}),
  }));
  const jeden = los() < 0.2;
  const punkty = Array.from({ length: 1 + Math.floor(los() * 3) }, (_, i) => ({
    ...(los() < 0.1 ? {} : { id: 'gh-' + (jeden ? 'a' : 'abc'[i]) }), type: i ? 'continue' : 'start', ageYears: 10, ageMonths: z([6, 6, 7]), ...wymiary(), ...dzien(),
    boneAge: z([null, 8, 9, 9.5, '9.5', '9,5', 95]), ...(los() < 0.35 ? { measurementUid: z([...uidy, 'm-9']) } : {}),
  }));
  return { wiersze, punkty };
}
// Granica sprzed tej reguły (ALGORITHMS.md, „Poza zakresem”): dwa punkty z jednym identyfikatorem, którego nie ma w historii.
const poza = ({ wiersze, punkty }) => punkty.some((p, i) => p.measurementUid && !wiersze.some((r) => r.uid === p.measurementUid) &&
  punkty.some((q, j) => j !== i && q.measurementUid === p.measurementUid));

describe('P-TEMPO-GH-KOPIA • Analiza i sejf liczą te same pomiary', () => {
  it('2000 losowych układów wierszy i punktów, także w odwrotnej kolejności', () => {
    let sprawdzone = 0, przeniesione = 0, ukryte = 0, masy = 0, wersje = 0;
    for (let ziarno = 1; sprawdzone < 2000; ziarno += 1) {
      const { wiersze, punkty } = losuj(ziarno);
      if (poza({ wiersze, punkty })) continue;
      const a = analiza(wiersze, punkty), opis = JSON.stringify({ ziarno, wiersze, punkty });
      expect(a, opis).toEqual(karta(wiersze, punkty));
      expect(analiza(wiersze, punkty, true), opis).toEqual(a);
      expect(analiza([...wiersze].reverse(), [...punkty].reverse()), opis).toEqual(a);
      expect(karta([...wiersze].reverse(), [...punkty].reverse()), opis).toEqual(a);
      sprawdzone += 1;
      ukryte += a.length < wiersze.length + punkty.length ? 1 : 0;
      wersje += a.length < wiersze.length + punkty.length && new Set(punkty.map((p) => p.id)).size < punkty.length ? 1 : 0;
      masy += a.length === wiersze.length && wiersze.some((r) => r.weight == null) && a.every((p) => JSON.parse(p)[2] != null) ? 1 : 0;
      przeniesione += wiersze.every((r) => r.boneAgeYears == null) && a.length === wiersze.length && a.some((p) => JSON.parse(p)[3] != null) ? 1 : 0;
    }
    // Losowanie naprawdę trafia w regułę: kopie i przeniesiony wiek kostny nie są rzadkie.
    expect(ukryte).toBeGreaterThan(500);
    expect(przeniesione).toBeGreaterThan(100);
    expect(masy).toBeGreaterThan(20);
    expect(wersje).toBeGreaterThan(50);
  });

  it('wiersz poprawiony po zapisie punktu z jego identyfikatorem: jeden pomiar z wymiarami wiersza', () => {
    const p = { id: 'gh-a', type: 'start', ageYears: 11, ageMonths: 0, height: 134.8, weight: 28, boneAge: 9.5, measurementUid: 'm-1' };
    for (const r of [{ ageMonths: 132, height: 135.6, weight: 28 }, { ageMonths: 129, height: 134.8, weight: 28 }, { ageMonths: 132, height: 134.8, weight: 31, dateISO: '2025-12-17' }]) {
      const wiersze = [{ ...r, uid: 'm-1' }], oczekiwane = lista([[r.ageMonths, r.height, r.weight, 9.5]]);
      expect(analiza(wiersze, [p])).toEqual(oczekiwane);
      expect(karta(wiersze, [p])).toEqual(oczekiwane);
    }
  });
});
