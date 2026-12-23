// P-PRO-HISTORY: pomiary zachowane w wizycie osoby dorosłej nie zmieniają punktu odniesienia ani wierszy porównania.
// Lista „Inny pomiar” ma w edycji te same pozycje co w podglądzie tej wizyty. Dane wyłącznie fikcyjne.
import { describe, expect, it } from 'vitest';
import { appSrc, funkcjaZ, oknoZSilnikiem, tablica, wczytajDoOkna } from '../support/silnik-bmi.mjs';
import { okno } from './sesja-zapisu-uprzaz.mjs';
function setup() {
  const win = oknoZSilnikiem({ __VILDA_HOME_GABINET_PREVIEW__: true });
  for (const f of ['vilda_dob_age.js', 'vilda_masa.js', 'vilda_sds_wzrostu.js', 'vilda_puberty_assessment.js',
    'vilda_trajectory_analysis.js', 'vilda_tempo_wzrastania.js', 'vilda_home_visit_projection.js',
    'vilda_home_visit_comparison_model.js', 'vilda_home_comparison_clinical.js']) wczytajDoOkna(win, f);
  for (const name of ['LMS_INFANT_HEIGHT_BOYS', 'LMS_HEIGHT_WHO_BOYS', 'LMS_HEIGHT_BOYS']) win[name] = tablica(name);
  win.BMI = new Function('CM_TO_M', 'return ' + funkcjaZ(appSrc, 'BMI'))(100);
  win.vildaWiekDoSiatek = new Function('window', 'return ' + funkcjaZ(appSrc, 'vildaWiekDoSiatek'))(win);
  win.VildaGrowthHistory = okno({ krypto: false, dodatki: { VildaGrowthMode: { pro: () => true, free: () => false } } }).win.VildaGrowthHistory;
  return win;
}
const W = [{ uid: 'w7', ageMonths: 84, height: 123.6, weight: 23.9 }, { uid: 'w12', ageMonths: 144, height: 153, weight: 40 }];
const wizyta = (id, dzien, wiek, kg, wiersze) => ({ patientId: 'A', visitId: id, snapshotId: 's-' + id, rev: 1, clinicalDateISO: dzien, origin: 'explicit',
  payload: { user: { sex: 'F', age: wiek[0], ageMonths: wiek[1], height: 165, weight: kg, measuredAtISO: dzien, measurementUid: 'm-' + id },
    visit: { patientId: 'A', visitId: id, clinicalDateISO: dzien, origin: 'explicit' }, zscore: { dataSource: 'WHO' }, clinical: {},
    advanced: { data: wiersze ? { measurements: wiersze } : null } } });
describe('porównanie wizyt osoby dorosłej', () => {
  for (const [nazwa, poprzednia] of [['jedyna wizyta', false], ['z poprzednią wizytą', true]]) it(nazwa, () => {
    const win = setup(), M = win.VildaHomeVisitComparisonModel, K = win.VildaHomeComparisonClinical;
    const zapis = wizyta('v2', '2026-12-21', [18, 6], 58, W), rows = [zapis, ...(poprzednia ? [wizyta('v1', '2026-06-21', [18, 0], 56, null)] : [])];
    const opis = (tryb, wiersze) => {
      const enc = { mode: tryb, visitId: 'v2', snapshotId: 's-v2', revision: 1, date: '2026-12-21' };
      const p = M.select('A', rows, enc, tryb === 'browse' ? null : wizyta('v2', '2026-12-21', [18, 6], 61, wiersze).payload);
      const r = p.reference ? K.compare(p.reference, p.current) : { rows: [] };
      return { tryb, szkicMaWiersze: !!wiersze, doWyboru: p.measurements.map(m => m.source + ' ' + m.ageMonths + ' mies. ' + m.height + '/' + m.weight),
        ostatni: p.latestMeasurement?.ageMonths ?? null, odniesienie: p.reference ? p.reference.visitId : null, porownane: r.rows.map(x => x.key) };
    };
    const wynik = [opis('browse', null), opis('edit', null), opis('edit', W)];
    expect(wynik[2].odniesienie).toBe(wynik[1].odniesienie);
    expect(wynik[2].porownane).toEqual(wynik[1].porownane);
    expect(wynik[2].doWyboru).toEqual(wynik[0].doWyboru);
  });
});
