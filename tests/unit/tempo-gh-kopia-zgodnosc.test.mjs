import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-TEMPO-GH-KOPIA ma dwa zapisy jednej reguły: ghTherapyCopies (Analiza i DocPro) i tempoMeasurements
// w sejfie (Karta pacjenta, Historia, porównanie wizyt). Sejf działa bez Analizy, więc nie może jej wołać.
// Test pilnuje, żeby dla tych samych danych oba dawały te same pomiary z tym samym wiekiem kostnym.
// Wiersze punktów wstawia do tabeli prawdziwy import Gabinetu i prawdziwy monitor DocPro.
// Dane wyłącznie fikcyjne, losowane z ustalonego ziarna.
const POLA = ['adv-age-years', 'adv-age-months', 'adv-height', 'adv-weight', 'adv-bone-age'];
const atrapa = utworzAtrapeMonitoraGh({ punkty: [], tylkoOdczyt: true, pola: { age: '11', ageMonths: '6', height: '138', weight: '29.5' } });
const { win, doc } = atrapa, kontener = doc.createElement('div');
kontener.id = 'advMeasurements';
doc.body.appendChild(kontener);
loadBrowserScript('vilda_advanced_growth.js', win);
const sejf = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } });

const lista = (pomiary) => pomiary.map((p) => JSON.stringify(p)).sort();
const wTabeli = () => kontener.querySelectorAll('.measure-row');

function wezel(wartosci = [], atrybuty = {}) {
  const w = doc.createElement('div');
  w.className = 'measure-row';
  POLA.forEach((klasa, i) => {
    const pole = doc.createElement('input');
    pole.className = klasa;
    pole.value = wartosci[i] == null ? '' : String(wartosci[i]);
    w.appendChild(pole);
  });
  for (const [k, v] of Object.entries(atrybuty)) if (v) w.setAttribute(k, v);
  kontener.appendChild(w);
  return w;
}
win.addAdvMeasurementRow = () => wezel();
// Import Gabinetu nie działa na docpro.html, a monitor DocPro tylko tam ma swoją tabelę.
const strona = (nazwa) => { win.location.pathname = '/' + nazwa; };
const gabinet = (punkty) => strona('index.html') || win.VildaAdvancedGrowth.importTherapyPointsToAdvancedGrowth({ isGhAdvancedImportSuppressed: () => false,
  readGhTherapyPointsFromModuleStorage: () => punkty, writeGhTherapyPointsToModuleStorage: () => true, addAdvMeasurementRow: win.addAdvMeasurementRow,
  updateRemoveButtons() {}, calculateGrowthAdvanced() {} });
const docpro = (punkty) => { strona('docpro.html'); atrapa.ustawModul(punkty); win.refreshGHTherapyMonitor(); };

// Lista pomiarów Analizy po imporcie punktów na podanej stronie i punkty, które nie mają w tabeli ani wiersza, ani wiersza historii.
async function analiza(wiersze, punkty, importuj) {
  wTabeli().forEach((w) => w.remove());
  wiersze.forEach((r) => wezel([Math.floor(r.ageMonths / 12), r.ageMonths % 12, r.height, r.weight, r.boneAgeYears], { 'data-measurement-uid': r.uid, 'data-measurement-date': r.dateISO }));
  await importuj(punkty);
  const wezly = wTabeli(), zPunktu = win.VildaBoneAge.therapyReadings(wezly), liczba = (w, k) => { const v = parseFloat(w.querySelector('.' + k).value); return Number.isNaN(v) ? null : v; };
  const pomiary = lista(win.VildaBoneAge.measurementsForReading(wezly.map((w) => {
    const [lata, mies, height, weight, boneAgeYears] = POLA.map((k) => liczba(w, k));
    return win.VildaBoneAge.noteTherapyReading({ ageMonths: lata * 12 + mies, height, weight, boneAgeYears }, zPunktu.get(w));
  })).map((r) => [r.ageMonths, r.height, r.weight, r.boneAgeYears]));
  const { ghTherapyCopies, ghPointsOfRow } = win.VildaAdvancedGrowth, wczytane = win.ghTherapyPoints, kopie = ghTherapyCopies(wczytane, wezly);
  const pokazane = new Set(wezly.flatMap((w) => ghPointsOfRow(w)));
  return { pomiary, pominiete: wczytane.filter((p) => !kopie.has(p) && !pokazane.has(p)) };
}
// Wiersz punktu, który nie jest liczbą (np. „9,5”), zostaje w tabeli pusty.
const kostny = (v) => (v == null || isNaN(v) ? null : Number(v) || null);
const jakoPomiar = (p) => [p.ageYears * 12 + p.ageMonths, p.height, p.weight ?? null, kostny(p.boneAge)];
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
// Granice sprzed tej reguły (ALGORITHMS.md, „Poza zakresem”): dwa punkty z jednym identyfikatorem pomiaru, którego nie ma
// w historii, i ten sam punkt zapisany na liście dwa razy, z tymi samymi wymiarami.
const jednakowe = (p, q) => ['id', 'ageMonths', 'height', 'weight', 'measurementUid', 'dateISO'].every((k) => p[k] === q[k]);
const poza = ({ wiersze, punkty }) => punkty.some((p, i) => punkty.some((q, j) => j !== i && (jednakowe(p, q) ||
  p.measurementUid && q.measurementUid === p.measurementUid && !wiersze.some((r) => r.uid === p.measurementUid))));

// Dwa miejsca, w których tabela ma mniej wierszy niż Karta pomiarów, od dawna i bez zmian: dopasowanie jest niejednoznaczne,
// a punkt i równy wiersz nie mają identyfikatora ani dnia (albo mają te same), oraz dwa punkty z jednym znacznikiem wiersza
// (dwie wersje punktu z jednym identyfikatorem albo dwa równe punkty bez identyfikatora).
const blisko = (a, b) => a != null && b != null && Math.abs(a - b) <= 0.11 + 1e-9;
const schowany = (p, wiersze) => wiersze.some((r) => r.ageMonths === p.ageYears * 12 + p.ageMonths && blisko(r.height, p.height) &&
  (p.weight == null || r.weight == null || blisko(r.weight, p.weight)) && (p.measurementUid ? r.uid === p.measurementUid : p.dateISO || !r.uid) && (p.dateISO ? r.dateISO === p.dateISO : p.measurementUid || !r.dateISO));
const znacznik = (p) => p.id ?? [p.ageMonths, p.height, p.weight, p.type].join(':');
const wersja = (p, punkty) => punkty.filter((q) => znacznik(q) === znacznik(p)).length > 1;

describe('P-TEMPO-GH-KOPIA • Analiza i sejf liczą te same pomiary', () => {
  it.each([['Gabinet', gabinet, 2000], ['DocPro', docpro, 500]])('%s: losowe układy wierszy i punktów, także w odwrotnej kolejności', async (_, importuj, ile) => {
    let sprawdzone = 0, kopie = 0, przeniesione = 0, masy = 0, wersje = 0, zPominietym = 0;
    for (let ziarno = 1; sprawdzone < ile; ziarno += 1) {
      const { wiersze, punkty } = losuj(ziarno);
      if (poza({ wiersze, punkty })) continue;
      const opis = JSON.stringify({ ziarno, wiersze, punkty }), oczekiwane = karta(wiersze, punkty);
      expect(karta([...wiersze].reverse(), [...punkty].reverse()), opis).toEqual(oczekiwane);
      for (const [w, p] of [[wiersze, punkty], [[...wiersze].reverse(), [...punkty].reverse()]]) {
        const { pomiary, pominiete } = await analiza(w, p, importuj);
        expect([...pomiary, ...lista(pominiete.map(jakoPomiar))].sort(), opis).toEqual(oczekiwane);
        for (const x of pominiete) expect(schowany(x, wiersze) || importuj === gabinet && wersja(x, punkty), opis).toBe(true);
        zPominietym += pominiete.length ? 1 : 0;
      }
      sprawdzone += 1;
      const mniej = oczekiwane.length < wiersze.length + punkty.length;
      kopie += mniej ? 1 : 0;
      wersje += mniej && new Set(punkty.map((p) => p.id)).size < punkty.length ? 1 : 0;
      masy += oczekiwane.length === wiersze.length && wiersze.some((r) => r.weight == null) && oczekiwane.every((p) => JSON.parse(p)[2] != null) ? 1 : 0;
      przeniesione += wiersze.every((r) => r.boneAgeYears == null) && oczekiwane.length === wiersze.length && oczekiwane.some((p) => JSON.parse(p)[3] != null) ? 1 : 0;
    }
    // Losowanie naprawdę trafia w regułę: kopie i przeniesiony wiek kostny nie są rzadkie, a pominięte punkty są.
    expect(kopie).toBeGreaterThan(ile / 4);
    expect(przeniesione).toBeGreaterThan(ile / 20);
    expect(masy).toBeGreaterThan(ile / 100);
    expect(wersje).toBeGreaterThan(ile / 40);
    expect(zPominietym).toBeLessThan(ile / 5);
  });

  it('wiersz poprawiony po zapisie punktu z jego identyfikatorem: jeden pomiar z wymiarami wiersza', async () => {
    const p = { id: 'gh-a', type: 'start', ageYears: 11, ageMonths: 0, height: 134.8, weight: 28, boneAge: 9.5, measurementUid: 'm-1' };
    for (const r of [{ ageMonths: 132, height: 135.6, weight: 28 }, { ageMonths: 129, height: 134.8, weight: 28 }, { ageMonths: 132, height: 134.8, weight: 31, dateISO: '2025-12-17' }]) {
      const wiersze = [{ ...r, uid: 'm-1' }], oczekiwane = lista([[r.ageMonths, r.height, r.weight, 9.5]]);
      for (const importuj of [gabinet, docpro]) expect(await analiza(wiersze, [p], importuj)).toEqual({ pomiary: oczekiwane, pominiete: [] });
      expect(karta(wiersze, [p])).toEqual(oczekiwane);
    }
  });
});
